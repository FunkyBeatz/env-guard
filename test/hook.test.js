'use strict';

const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  installHook,
  removeHook,
  hasEnvGuardBlock,
  MARKER_BEGIN,
} = require('../lib/hook');
const { makeTempDir, rmrf, initGitRepo } = require('./helpers');

describe('hook install/remove', () => {
  let dir;

  beforeEach(() => {
    dir = makeTempDir();
    initGitRepo(dir);
  });

  afterEach(() => {
    rmrf(dir);
  });

  it('creates a new pre-commit hook with env-guard block', () => {
    const result = installHook(dir);
    assert.equal(result.created, true);
    assert.ok(fs.existsSync(result.hookPath));
    const content = fs.readFileSync(result.hookPath, 'utf8');
    assert.ok(content.startsWith('#!'));
    assert.ok(hasEnvGuardBlock(content));
    assert.ok(content.includes('env-guard'));

    // executable bit where supported
    try {
      const mode = fs.statSync(result.hookPath).mode;
      assert.ok(mode & 0o111);
    } catch {
      // ignore on exotic FS
    }
  });

  it('does not clobber an existing custom hook', () => {
    const hookPath = path.join(dir, '.git', 'hooks', 'pre-commit');
    fs.mkdirSync(path.dirname(hookPath), { recursive: true });
    fs.writeFileSync(hookPath, '#!/bin/sh\necho custom-hook\n', 'utf8');

    installHook(dir);
    const content = fs.readFileSync(hookPath, 'utf8');
    assert.ok(content.includes('echo custom-hook'));
    assert.ok(hasEnvGuardBlock(content));
  });

  it('refreshes an existing env-guard block without duplicating', () => {
    installHook(dir);
    installHook(dir);
    const content = fs.readFileSync(path.join(dir, '.git', 'hooks', 'pre-commit'), 'utf8');
    const matches = content.split(MARKER_BEGIN).length - 1;
    assert.equal(matches, 1);
  });

  it('removes the env-guard block and keeps other content', () => {
    const hookPath = path.join(dir, '.git', 'hooks', 'pre-commit');
    fs.mkdirSync(path.dirname(hookPath), { recursive: true });
    fs.writeFileSync(hookPath, '#!/bin/sh\necho keep-me\n', 'utf8');
    installHook(dir);

    const result = removeHook(dir);
    assert.equal(result.removed, true);
    assert.equal(result.deleted, false);
    const content = fs.readFileSync(hookPath, 'utf8');
    assert.ok(content.includes('echo keep-me'));
    assert.ok(!hasEnvGuardBlock(content));
  });

  it('deletes the hook file when only env-guard content remains', () => {
    installHook(dir);
    const result = removeHook(dir);
    assert.equal(result.removed, true);
    assert.equal(result.deleted, true);
    assert.equal(fs.existsSync(result.hookPath), false);
  });

  it('throws when .git is missing', () => {
    const bare = makeTempDir();
    try {
      assert.throws(() => installHook(bare), /Not a git repository/);
    } finally {
      rmrf(bare);
    }
  });

  it('remove is a no-op when block is absent', () => {
    const hookPath = path.join(dir, '.git', 'hooks', 'pre-commit');
    fs.mkdirSync(path.dirname(hookPath), { recursive: true });
    fs.writeFileSync(hookPath, '#!/bin/sh\necho hi\n', 'utf8');
    const result = removeHook(dir);
    assert.equal(result.removed, false);
  });
});
