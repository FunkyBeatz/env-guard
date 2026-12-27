'use strict';

const { parseEnv, parseEnvFile } = require('./parse-env');
const { compareKeys } = require('./compare');
const {
  isPlaceholder,
  inspectSecretValue,
  findSecretsInExample,
} = require('./secrets');
const { checkGitSafety, isSensitiveEnvFile } = require('./git');
const { installHook, removeHook } = require('./hook');
const { runCheck } = require('./run');
const { summarize, formatReport, formatJson } = require('./report');
const { createColors } = require('./colors');
const { runCli, parseArgs } = require('./cli');

module.exports = {
  parseEnv,
  parseEnvFile,
  compareKeys,
  isPlaceholder,
  inspectSecretValue,
  findSecretsInExample,
  checkGitSafety,
  isSensitiveEnvFile,
  installHook,
  removeHook,
  runCheck,
  summarize,
  formatReport,
  formatJson,
  createColors,
  runCli,
  parseArgs,
};
