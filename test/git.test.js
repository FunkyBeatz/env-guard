'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const {
  isSensitiveEnvFile,
  checkGitSafety,
  listTrackedEnvFiles,
  listStagedEnvFiles,
  isIgnoredByGit,
} = require('../lib/git');
const { makeTempDir, writeFile, rmrf, git, initGitRepo } = require('./helpers');

describe('isSensitiveEnvFile', () => {
  it('flags .env and .env.* except templates', () => {
    assert.equal(isSensitiveEnvFile('.env'), true);
    assert.equal(isSensitiveEnvFile('.env.local'), true);
    assert.equal(isSensitiveEnvFile('.env.production'), true);
    assert.equal(isSensitiveEnvFile('.env.example'), false);
    assert.equal(isSensitiveEnvFile('.env.sample'), false);
    assert.equal(isSensitiveEnvFile('.env.template'), false);
    assert.equal(isSensitiveEnvFile('README.md'), false);
  });
});

describe('checkGitSafety (integration)', () => {
  let dir;

  before(() => {
    dir = makeTempDir();
    initGitRepo(dir);
  });

  after(() => {
    rmrf(dir);
  });

  it('reports when .env is not ignored', () => {
    writeFile(dir, '.env', 'A=1\n');
    writeFile(dir, '.env.example', 'A=\n');
    // no gitignore
    const result = checkGitSafety(dir);
    assert.equal(result.isRepo, true);
    assert.equal(result.envIgnored, false);
    assert.ok(result.issues.some((i) => i.type === 'not-ignored'));
  });

  it('detects tracked .env files', () => {
    writeFile(dir, '.gitignore', 'node_modules/\n');
    writeFile(dir, '.env.local', 'SECRET=1\n');
    // force-add to simulate accidental tracking
    git(dir, ['add', '-f', '.env.local']);
    git(dir, ['commit', '-m', 'track env by mistake']);

    const tracked = listTrackedEnvFiles(dir);
    assert.ok(tracked.includes('.env.local'));

    const result = checkGitSafety(dir);
    assert.ok(result.issues.some((i) => i.type === 'tracked' && i.file === '.env.local'));
  });

  it('detects staged .env files', () => {
    writeFile(dir, '.env.staging', 'X=1\n');
    git(dir, ['add', '-f', '.env.staging']);
    const staged = listStagedEnvFiles(dir);
    assert.ok(staged.includes('.env.staging'));
  });

  it('recognizes .env ignored by gitignore', () => {
    // Fresh sub-scenario: rewrite gitignore to ignore .env
    writeFile(dir, '.gitignore', '.env\n.env.*\n!.env.example\n');
    writeFile(dir, '.env', 'A=1\n');
    assert.equal(isIgnoredByGit(dir, '.env'), true);
  });

  it('does not flag .env.example as sensitive tracked file', () => {
    writeFile(dir, '.env.example', 'A=\n');
    git(dir, ['add', '.env.example', '.gitignore']);
    git(dir, ['commit', '-m', 'add example']);
    const tracked = listTrackedEnvFiles(dir);
    assert.ok(!tracked.includes('.env.example'));
  });
});

describe('checkGitSafety outside a repo', () => {
  it('returns isRepo false with no issues', () => {
    const dir = makeTempDir();
    try {
      const result = checkGitSafety(dir);
      assert.equal(result.isRepo, false);
      assert.deepEqual(result.issues, []);
    } finally {
      rmrf(dir);
    }
  });
});
