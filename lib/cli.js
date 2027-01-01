'use strict';

const path = require('node:path');
const { runCheck } = require('./run');
const { formatReport, formatJson, summarize } = require('./report');
const { installHook, removeHook } = require('./hook');

const VERSION = require('../package.json').version;

const EXIT_OK = 0;
const EXIT_ERRORS = 1;
const EXIT_USAGE = 2;

const HELP = `env-guard - check .env against .env.example before commits

Usage:
  env-guard [options]
  env-guard init [--remove]
  env-guard uninstall

Without installing:
  npx github:FunkyBeatz/env-guard [options]
  npx github:FunkyBeatz/env-guard init
  npx github:FunkyBeatz/env-guard uninstall

Options:
  --env <path>       Path to env file (default: .env)
  --example <path>   Path to example file (default: .env.example)
  --strict           Treat warnings (unused keys) as errors
  --json             Machine-readable JSON output
  --quiet            Minimal output
  --no-color         Disable ANSI colors
  --skip-git         Skip git tracking / gitignore checks
  --allow-empty      Do not treat empty .env values as missing
  -h, --help         Show help
  -v, --version      Show version

Exit codes:
  0  All checks passed
  1  Errors found (or warnings under --strict)
  2  Usage / configuration error

Commands:
  init               Install a safe git pre-commit hook
  init --remove      Remove the env-guard pre-commit hook block
  uninstall          Alias for init --remove
`;

/**
 * @param {string[]} argv
 */
function parseArgs(argv) {
  const args = {
    command: null,
    envPath: '.env',
    examplePath: '.env.example',
    strict: false,
    json: false,
    quiet: false,
    noColor: false,
    skipGit: false,
    treatEmptyAsMissing: true,
    remove: false,
    help: false,
    version: false,
  };

  const tokens = argv.slice();
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];

    if (t === 'init' || t === 'uninstall' || t === 'check') {
      if (args.command) {
        throw usageError(`Unexpected command: ${t}`);
      }
      args.command = t === 'check' ? null : t;
      continue;
    }

    if (t === '-h' || t === '--help') {
      args.help = true;
      continue;
    }
    if (t === '-v' || t === '--version') {
      args.version = true;
      continue;
    }
    if (t === '--strict') {
      args.strict = true;
      continue;
    }
    if (t === '--json') {
      args.json = true;
      continue;
    }
    if (t === '--quiet') {
      args.quiet = true;
      continue;
    }
    if (t === '--no-color') {
      args.noColor = true;
      continue;
    }
    if (t === '--skip-git') {
      args.skipGit = true;
      continue;
    }
    if (t === '--allow-empty') {
      args.treatEmptyAsMissing = false;
      continue;
    }
    if (t === '--remove') {
      args.remove = true;
      continue;
    }
    if (t === '--env') {
      const next = tokens[++i];
      if (!next || next.startsWith('-')) throw usageError('--env requires a path');
      args.envPath = next;
      continue;
    }
    if (t.startsWith('--env=')) {
      args.envPath = t.slice('--env='.length);
      continue;
    }
    if (t === '--example') {
      const next = tokens[++i];
      if (!next || next.startsWith('-')) throw usageError('--example requires a path');
      args.examplePath = next;
      continue;
    }
    if (t.startsWith('--example=')) {
      args.examplePath = t.slice('--example='.length);
      continue;
    }

    throw usageError(`Unknown argument: ${t}`);
  }

  if (args.command === 'uninstall') {
    args.command = 'init';
    args.remove = true;
  }

  return args;
}

function usageError(message) {
  const err = new Error(message);
  err.code = 'USAGE';
  return err;
}

/**
 * CLI entry used by bin and tests.
 *
 * @param {string[]} argv process.argv.slice(2)
 * @param {{
 *   cwd?: string,
 *   stdout?: NodeJS.WritableStream,
 *   stderr?: NodeJS.WritableStream,
 *   fs?: typeof import('node:fs'),
 *   execGit?: Function,
 * }} [io]
 * @returns {Promise<number>|number} exit code
 */
function runCli(argv, io = {}) {
  const cwd = io.cwd || process.cwd();
  const stdout = io.stdout || process.stdout;
  const stderr = io.stderr || process.stderr;

  let args;
  try {
    args = parseArgs(argv);
  } catch (err) {
    if (err && err.code === 'USAGE') {
      stderr.write(`Error: ${err.message}\n\n${HELP}`);
      return EXIT_USAGE;
    }
    throw err;
  }

  if (args.help) {
    stdout.write(`${HELP}\n`);
    return EXIT_OK;
  }
  if (args.version) {
    stdout.write(`${VERSION}\n`);
    return EXIT_OK;
  }

  if (args.command === 'init') {
    return runInit(args, { cwd, stdout, stderr, fs: io.fs });
  }

  // Default: run checks
  try {
    const result = runCheck({
      cwd,
      envPath: args.envPath,
      examplePath: args.examplePath,
      strict: args.strict,
      treatEmptyAsMissing: args.treatEmptyAsMissing,
      skipGit: args.skipGit,
      fs: io.fs,
      execGit: io.execGit,
    });

    // Config errors: missing example (or both) → exit 2 when nothing useful can be checked
    if (!result.exampleExists) {
      const msg = `Example file not found: ${path.resolve(cwd, args.examplePath)}\n`;
      if (args.json) {
        stdout.write(
          `${JSON.stringify({ ok: false, error: msg.trim(), code: EXIT_USAGE }, null, 2)}\n`
        );
      } else if (!args.quiet) {
        stderr.write(msg);
      }
      return EXIT_USAGE;
    }

    const summary = summarize(result);
    if (args.json) {
      stdout.write(formatJson(result));
    } else {
      const out = formatReport(result, {
        noColor: args.noColor,
        quiet: args.quiet,
        stream: stdout,
      });
      if (out) stdout.write(out);
    }

    return summary.ok ? EXIT_OK : EXIT_ERRORS;
  } catch (err) {
    stderr.write(`Error: ${err.message || err}\n`);
    return EXIT_USAGE;
  }
}

function runInit(args, io) {
  const { cwd, stdout, stderr } = io;
  const fsp = io.fs || require('node:fs');

  if (!fsp.existsSync(path.join(cwd, '.git'))) {
    stderr.write('Error: not a git repository\n');
    return EXIT_USAGE;
  }

  try {
    if (args.remove) {
      const result = removeHook(cwd, { fs: io.fs });
      if (result.removed) {
        stdout.write(
          result.deleted
            ? `Removed env-guard pre-commit hook (${result.hookPath})\n`
            : `Removed env-guard block from ${result.hookPath}\n`
        );
      } else {
        stdout.write(`${result.message}\n`);
      }
      return EXIT_OK;
    }

    const result = installHook(cwd, { fs: io.fs });
    stdout.write(
      `${result.created ? 'Created' : 'Updated'} pre-commit hook: ${result.hookPath}\n`
    );
    return EXIT_OK;
  } catch (err) {
    stderr.write(`Error: ${err.message || err}\n`);
    return EXIT_USAGE;
  }
}

module.exports = {
  VERSION,
  EXIT_OK,
  EXIT_ERRORS,
  EXIT_USAGE,
  HELP,
  parseArgs,
  runCli,
};
