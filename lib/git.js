'use strict';

const path = require('node:path');
const { spawnSync } = require('node:child_process');

/** Env filenames that are allowed to be tracked / are documentation templates. */
const ALLOWED_ENV_TEMPLATES = new Set([
  '.env.example',
  '.env.sample',
  '.env.template',
]);

/**
 * @param {string} cwd
 * @param {string[]} args
 * @param {{ execGit?: Function }} [options]
 */
function runGit(cwd, args, options = {}) {
  if (typeof options.execGit === 'function') {
    return options.execGit(cwd, args);
  }

  const result = spawnSync('git', args, {
    cwd,
    encoding: 'utf8',
    windowsHide: true,
  });

  return {
    status: result.status == null ? 1 : result.status,
    stdout: result.stdout || '',
    stderr: result.stderr || '',
    error: result.error || null,
  };
}

/**
 * @param {string} cwd
 * @param {{ execGit?: Function }} [options]
 */
function isGitRepo(cwd, options = {}) {
  const result = runGit(cwd, ['rev-parse', '--is-inside-work-tree'], options);
  return result.status === 0 && result.stdout.trim() === 'true';
}

/**
 * Return tracked env-like files under the repo (paths relative to cwd).
 * @param {string} cwd
 * @param {{ execGit?: Function }} [options]
 */
function listTrackedEnvFiles(cwd, options = {}) {
  if (!isGitRepo(cwd, options)) return [];

  const result = runGit(cwd, ['ls-files', '--', '.env', '.env.*'], options);
  if (result.status !== 0) return [];

  return result.stdout
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .filter((f) => isSensitiveEnvFile(f));
}

/**
 * Return staged (cached) env-like files.
 * @param {string} cwd
 * @param {{ execGit?: Function }} [options]
 */
function listStagedEnvFiles(cwd, options = {}) {
  if (!isGitRepo(cwd, options)) return [];

  const result = runGit(
    cwd,
    ['diff', '--cached', '--name-only', '--diff-filter=ACMR', '--', '.env', '.env.*'],
    options
  );
  if (result.status !== 0) return [];

  return result.stdout
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .filter((f) => isSensitiveEnvFile(f));
}

/**
 * Check whether a path is ignored by gitignore rules.
 * @param {string} cwd
 * @param {string} filePath relative or absolute
 * @param {{ execGit?: Function }} [options]
 */
function isIgnoredByGit(cwd, filePath, options = {}) {
  if (!isGitRepo(cwd, options)) return false;

  const rel = path.isAbsolute(filePath) ? path.relative(cwd, filePath) : filePath;
  const normalized = rel.split(path.sep).join('/');

  const result = runGit(cwd, ['check-ignore', '-q', '--', normalized], options);
  // exit 0 = ignored, 1 = not ignored, 128 = error
  return result.status === 0;
}

/**
 * @param {string} fileName
 */
function isSensitiveEnvFile(fileName) {
  const base = path.basename(fileName);
  if (ALLOWED_ENV_TEMPLATES.has(base)) return false;
  if (base === '.env') return true;
  if (base.startsWith('.env.')) return true;
  return false;
}

/**
 * Run all git safety checks relevant to env files.
 * @param {string} cwd
 * @param {{ envFile?: string, execGit?: Function }} [options]
 */
function checkGitSafety(cwd, options = {}) {
  const envFile = options.envFile || '.env';
  const issues = [];

  if (!isGitRepo(cwd, options)) {
    return {
      isRepo: false,
      tracked: [],
      staged: [],
      envIgnored: null,
      issues,
    };
  }

  const tracked = listTrackedEnvFiles(cwd, options);
  const staged = listStagedEnvFiles(cwd, options);
  const envIgnored = isIgnoredByGit(cwd, envFile, options);

  for (const file of tracked) {
    issues.push({
      type: 'tracked',
      severity: 'error',
      file,
      message: `${file} is tracked by git (should not be committed)`,
    });
  }

  for (const file of staged) {
    // Avoid duplicate messaging when already tracked finding covers it,
    // but staged-for-commit is still critical even for new files.
    if (!tracked.includes(file)) {
      issues.push({
        type: 'staged',
        severity: 'error',
        file,
        message: `${file} is staged for commit`,
      });
    } else {
      issues.push({
        type: 'staged',
        severity: 'error',
        file,
        message: `${file} is staged for commit`,
      });
    }
  }

  if (!envIgnored) {
    issues.push({
      type: 'not-ignored',
      severity: 'error',
      file: envFile,
      message: `${envFile} is not ignored by .gitignore`,
    });
  }

  return {
    isRepo: true,
    tracked,
    staged,
    envIgnored,
    issues,
  };
}

module.exports = {
  ALLOWED_ENV_TEMPLATES,
  runGit,
  isGitRepo,
  listTrackedEnvFiles,
  listStagedEnvFiles,
  isIgnoredByGit,
  isSensitiveEnvFile,
  checkGitSafety,
};
