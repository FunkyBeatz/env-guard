'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { parseEnv } = require('./parse-env');
const { compareKeys } = require('./compare');
const { findSecretsInExample } = require('./secrets');
const { checkGitSafety } = require('./git');

/**
 * Run the full env-guard check.
 *
 * @param {{
 *   cwd?: string,
 *   envPath?: string,
 *   examplePath?: string,
 *   strict?: boolean,
 *   treatEmptyAsMissing?: boolean,
 *   skipGit?: boolean,
 *   fs?: typeof fs,
 *   execGit?: Function,
 * }} [options]
 */
function runCheck(options = {}) {
  const cwd = options.cwd || process.cwd();
  const fsp = options.fs || fs;
  const envPath = path.resolve(cwd, options.envPath || '.env');
  const examplePath = path.resolve(cwd, options.examplePath || '.env.example');
  const strict = Boolean(options.strict);
  const treatEmptyAsMissing = options.treatEmptyAsMissing !== false;

  const envExists = fsp.existsSync(envPath);
  const exampleExists = fsp.existsSync(examplePath);

  let envKeys = new Map();
  let exampleKeys = new Map();

  if (envExists) {
    envKeys = parseEnv(fsp.readFileSync(envPath, 'utf8')).keys;
  }
  if (exampleExists) {
    exampleKeys = parseEnv(fsp.readFileSync(examplePath, 'utf8')).keys;
  }

  let missing = [];
  let unused = [];
  let empty = [];

  if (envExists && exampleExists) {
    ({ missing, unused, empty } = compareKeys(envKeys, exampleKeys, {
      treatEmptyAsMissing,
    }));
  }

  const secrets = exampleExists ? findSecretsInExample(exampleKeys) : [];

  let gitIssues = [];
  if (!options.skipGit) {
    const git = checkGitSafety(cwd, {
      envFile: path.relative(cwd, envPath) || '.env',
      execGit: options.execGit,
    });
    gitIssues = git.issues || [];
  }

  return {
    envPath: path.relative(cwd, envPath) || '.env',
    examplePath: path.relative(cwd, examplePath) || '.env.example',
    missing,
    unused,
    empty,
    secrets,
    gitIssues,
    strict,
    envExists,
    exampleExists,
    envKeyCount: envKeys.size,
    exampleKeyCount: exampleKeys.size,
  };
}

module.exports = {
  runCheck,
};
