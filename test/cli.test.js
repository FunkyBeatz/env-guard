'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { runCli, parseArgs, EXIT_OK, EXIT_ERRORS, EXIT_USAGE, VERSION } = require('../lib/cli');
const { makeTempDir, writeFile, rmrf, initGitRepo, captureStream, git } = require('./helpers');

const BIN = path.join(__dirname, '..', 'bin', 'env-guard.js');

function runBin(args, cwd, env = {}) {
  return spawnSync(process.execPath, [BIN, ...args], {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, NO_COLOR: '1', ...env },
    windowsHide: true,
  });
}

describe('parseArgs', () => {
  it('parses flags', () => {
    const args = parseArgs([
      '--env',
      '.env.local',
      '--example=.env.example',
      '--strict',
      '--json',
      '--quiet',
      '--no-color',
      '--skip-git',
      '--allow-empty',
    ]);
    assert.equal(args.envPath, '.env.local');
    assert.equal(args.examplePath, '.env.example');
    assert.equal(args.strict, true);
    assert.equal(args.json, true);
    assert.equal(args.quiet, true);
    assert.equal(args.noColor, true);
    assert.equal(args.skipGit, true);
    assert.equal(args.treatEmptyAsMissing, false);
  });

  it('maps uninstall to init --remove', () => {
    const args = parseArgs(['uninstall']);
    assert.equal(args.command, 'init');
    assert.equal(args.remove, true);
  });

  it('throws on unknown args', () => {
    assert.throws(() => parseArgs(['--nope']), /Unknown argument/);
  });
});

describe('runCli (in-process)', () => {
  it('prints help and version', () => {
    const out = captureStream();
    assert.equal(runCli(['--help'], { stdout: out, stderr: captureStream() }), EXIT_OK);
    assert.match(out.output, /Usage:/);
    assert.match(out.output, /npx github:FunkyBeatz\/env-guard/);
    assert.ok(!/\bnpx env-guard\b/.test(out.output));

    const out2 = captureStream();
    assert.equal(runCli(['--version'], { stdout: out2, stderr: captureStream() }), EXIT_OK);
    assert.equal(out2.output.trim(), VERSION);
  });

  it('returns exit 2 on usage errors', () => {
    const err = captureStream();
    const code = runCli(['--env'], { stdout: captureStream(), stderr: err });
    assert.equal(code, EXIT_USAGE);
    assert.match(err.output, /requires a path/);
  });

  it('returns exit 2 when example file is missing', () => {
    const dir = makeTempDir();
    try {
      const err = captureStream();
      const code = runCli(['--skip-git'], {
        cwd: dir,
        stdout: captureStream(),
        stderr: err,
      });
      assert.equal(code, EXIT_USAGE);
      assert.match(err.output, /not found/i);
    } finally {
      rmrf(dir);
    }
  });

  it('returns exit 1 when missing keys', () => {
    const dir = makeTempDir();
    try {
      writeFile(dir, '.env.example', 'A=\nB=\n');
      writeFile(dir, '.env', 'A=1\n');
      writeFile(dir, '.gitignore', '.env\n');
      initGitRepo(dir);

      const out = captureStream();
      const code = runCli(['--no-color'], {
        cwd: dir,
        stdout: out,
        stderr: captureStream(),
      });
      assert.equal(code, EXIT_ERRORS);
      assert.match(out.output, /Missing key/);
    } finally {
      rmrf(dir);
    }
  });

  it('returns exit 0 when clean', () => {
    const dir = makeTempDir();
    try {
      writeFile(dir, '.env.example', 'A=\n');
      writeFile(dir, '.env', 'A=1\n');
      writeFile(dir, '.gitignore', '.env\n');
      initGitRepo(dir);

      const out = captureStream();
      const code = runCli(['--no-color'], {
        cwd: dir,
        stdout: out,
        stderr: captureStream(),
      });
      assert.equal(code, EXIT_OK);
      assert.match(out.output, /passed/i);
    } finally {
      rmrf(dir);
    }
  });

  it('--strict fails on unused keys', () => {
    const dir = makeTempDir();
    try {
      writeFile(dir, '.env.example', 'A=\n');
      writeFile(dir, '.env', 'A=1\nEXTRA=2\n');
      writeFile(dir, '.gitignore', '.env\n');
      initGitRepo(dir);

      const codeSoft = runCli(['--no-color'], {
        cwd: dir,
        stdout: captureStream(),
        stderr: captureStream(),
      });
      assert.equal(codeSoft, EXIT_OK);

      const codeStrict = runCli(['--strict', '--no-color'], {
        cwd: dir,
        stdout: captureStream(),
        stderr: captureStream(),
      });
      assert.equal(codeStrict, EXIT_ERRORS);
    } finally {
      rmrf(dir);
    }
  });

  it('--json emits parseable output', () => {
    const dir = makeTempDir();
    try {
      writeFile(dir, '.env.example', 'A=\n');
      writeFile(dir, '.env', 'A=1\n');
      writeFile(dir, '.gitignore', '.env\n');
      initGitRepo(dir);

      const out = captureStream();
      const code = runCli(['--json', '--skip-git'], {
        cwd: dir,
        stdout: out,
        stderr: captureStream(),
      });
      assert.equal(code, EXIT_OK);
      const data = JSON.parse(out.output);
      assert.equal(data.ok, true);
      assert.deepEqual(data.missing, []);
    } finally {
      rmrf(dir);
    }
  });

  it('init installs and uninstall removes hook', () => {
    const dir = makeTempDir();
    try {
      initGitRepo(dir);
      const out = captureStream();
      assert.equal(
        runCli(['init'], { cwd: dir, stdout: out, stderr: captureStream() }),
        EXIT_OK
      );
      assert.match(out.output, /pre-commit/);
      const hookPath = path.join(dir, '.git', 'hooks', 'pre-commit');
      assert.ok(fs.existsSync(hookPath));

      const out2 = captureStream();
      assert.equal(
        runCli(['init', '--remove'], { cwd: dir, stdout: out2, stderr: captureStream() }),
        EXIT_OK
      );
      assert.match(out2.output, /Removed/);
      assert.equal(fs.existsSync(hookPath), false);

      // uninstall alias
      runCli(['init'], { cwd: dir, stdout: captureStream(), stderr: captureStream() });
      assert.equal(
        runCli(['uninstall'], { cwd: dir, stdout: captureStream(), stderr: captureStream() }),
        EXIT_OK
      );
    } finally {
      rmrf(dir);
    }
  });
});

describe('CLI binary (spawn)', () => {
  it('runs end-to-end with npx-style node invocation', () => {
    const dir = makeTempDir();
    try {
      writeFile(
        dir,
        '.env.example',
        [
          'PORT=3000',
          'API_KEY=your_key_here',
          'DEBUG=false',
          'DATABASE_URL=postgres://user:password@localhost:5432/app',
          '',
        ].join('\n')
      );
      writeFile(
        dir,
        '.env',
        [
          'PORT=3000',
          'API_KEY=actual-but-local-only',
          'DEBUG=true',
          'DATABASE_URL=postgres://user:password@localhost:5432/app',
          '',
        ].join('\n')
      );
      writeFile(dir, '.gitignore', '.env\n.env.*\n!.env.example\n');
      initGitRepo(dir);
      git(dir, ['add', '.gitignore', '.env.example']);
      git(dir, ['commit', '-m', 'init']);

      const result = runBin(['--no-color'], dir);
      assert.equal(result.status, 0, result.stdout + result.stderr);
      assert.match(result.stdout, /passed/i);
    } finally {
      rmrf(dir);
    }
  });

  it('fails when secrets leak into .env.example', () => {
    const dir = makeTempDir();
    try {
      const { fakeGitHubPat } = require('./fake-secrets');
      const token = fakeGitHubPat();
      writeFile(dir, '.env.example', `TOKEN=${token}\n`);
      writeFile(dir, '.env', `TOKEN=${token}\n`);
      writeFile(dir, '.gitignore', '.env\n');
      initGitRepo(dir);

      const result = runBin(['--skip-git', '--json'], dir);
      assert.equal(result.status, 1);
      const data = JSON.parse(result.stdout);
      assert.equal(data.ok, false);
      assert.ok(data.secrets.length >= 1);
    } finally {
      rmrf(dir);
    }
  });

  it('exit 2 for bad flags', () => {
    const result = runBin(['--not-a-real-flag'], process.cwd());
    assert.equal(result.status, 2);
  });
});
