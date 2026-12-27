'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

function makeTempDir(prefix = 'env-guard-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function writeFile(dir, name, content) {
  const full = path.join(dir, name);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content, 'utf8');
  return full;
}

function rmrf(dir) {
  fs.rmSync(dir, { recursive: true, force: true });
}

function git(cwd, args) {
  const result = spawnSync('git', args, {
    cwd,
    encoding: 'utf8',
    windowsHide: true,
  });
  if (result.status !== 0) {
    const err = new Error(
      `git ${args.join(' ')} failed: ${result.stderr || result.stdout || result.status}`
    );
    err.result = result;
    throw err;
  }
  return result;
}

function initGitRepo(dir) {
  git(dir, ['init']);
  git(dir, ['config', 'user.email', 'test@example.com']);
  git(dir, ['config', 'user.name', 'Test User']);
  // Avoid noisy default branch warnings across git versions
  try {
    git(dir, ['checkout', '-b', 'main']);
  } catch {
    // already on a branch
  }
  return dir;
}

function captureStream() {
  let data = '';
  return {
    isTTY: false,
    write(chunk) {
      data += String(chunk);
      return true;
    },
    get output() {
      return data;
    },
  };
}

module.exports = {
  makeTempDir,
  writeFile,
  rmrf,
  git,
  initGitRepo,
  captureStream,
};
