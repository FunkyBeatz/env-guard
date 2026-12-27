'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { runCheck } = require('../lib/run');
const { makeTempDir, writeFile, rmrf, initGitRepo } = require('./helpers');

describe('runCheck', () => {
  it('reports missing and unused keys', () => {
    const dir = makeTempDir();
    try {
      writeFile(dir, '.env.example', 'A=\nB=\n');
      writeFile(dir, '.env', 'A=1\nC=3\n');
      writeFile(dir, '.gitignore', '.env\n');
      initGitRepo(dir);

      const result = runCheck({ cwd: dir });
      assert.deepEqual(result.missing, ['B']);
      assert.deepEqual(result.unused, ['C']);
      assert.equal(result.envExists, true);
      assert.equal(result.exampleExists, true);
    } finally {
      rmrf(dir);
    }
  });

  it('detects secrets in example', () => {
    const dir = makeTempDir();
    try {
      const { fakeStripeLive } = require('./fake-secrets');
      const value = fakeStripeLive();
      writeFile(dir, '.env.example', `STRIPE_KEY=${value}\n`);
      writeFile(dir, '.env', `STRIPE_KEY=${value}\n`);
      writeFile(dir, '.gitignore', '.env\n');
      initGitRepo(dir);

      const result = runCheck({ cwd: dir, skipGit: true });
      assert.ok(result.secrets.length >= 1);
      assert.equal(result.secrets[0].key, 'STRIPE_KEY');
    } finally {
      rmrf(dir);
    }
  });

  it('supports custom paths', () => {
    const dir = makeTempDir();
    try {
      writeFile(dir, 'config/env.example', 'ONLY=\n');
      writeFile(dir, 'config/env', 'ONLY=1\n');
      const result = runCheck({
        cwd: dir,
        envPath: 'config/env',
        examplePath: 'config/env.example',
        skipGit: true,
      });
      assert.deepEqual(result.missing, []);
      assert.equal(result.exampleExists, true);
    } finally {
      rmrf(dir);
    }
  });
});
