'use strict';

const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  installHook,
  removeHook,
  hasEnvGuardBlock,
  insertHookSnippet,
  HOOK_SNIPPET,
  MARKER_BEGIN,
  MARKER_END,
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

    // executable bit where POSIX modes are meaningful (not Windows)
    if (process.platform !== 'win32') {
      const mode = fs.statSync(result.hookPath).mode;
      assert.ok(mode & 0o111);
    }
  });

  it('inserts env-guard block immediately after the shebang', () => {
    const hookPath = path.join(dir, '.git', 'hooks', 'pre-commit');
    fs.mkdirSync(path.dirname(hookPath), { recursive: true });
    fs.writeFileSync(
      hookPath,
      '#!/bin/sh\necho custom-hook\nexit 0\n',
      'utf8'
    );

    installHook(dir);
    const content = fs.readFileSync(hookPath, 'utf8');
    const shebangEnd = content.indexOf('\n');
    const afterShebang = content.slice(shebangEnd + 1);
    assert.ok(
      afterShebang.startsWith(MARKER_BEGIN),
      'env-guard block must start right after shebang'
    );
    assert.ok(content.includes('echo custom-hook'));
    // Block must appear before the existing exit so it still runs
    const blockPos = content.indexOf(MARKER_BEGIN);
    const exitPos = content.indexOf('exit 0');
    assert.ok(blockPos > -1 && exitPos > -1);
    assert.ok(blockPos < exitPos);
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

  it('migrates a previously appended block to after the shebang on refresh', () => {
    const hookPath = path.join(dir, '.git', 'hooks', 'pre-commit');
    fs.mkdirSync(path.dirname(hookPath), { recursive: true });
    // Simulate old installer that appended at EOF after an exit
    const legacy = [
      '#!/bin/sh',
      'echo legacy',
      'exit 0',
      MARKER_BEGIN,
      'echo old-block',
      MARKER_END,
      '',
    ].join('\n');
    fs.writeFileSync(hookPath, legacy, 'utf8');

    installHook(dir);
    const content = fs.readFileSync(hookPath, 'utf8');
    assert.equal(content.split(MARKER_BEGIN).length - 1, 1);
    const shebangEnd = content.indexOf('\n');
    assert.ok(content.slice(shebangEnd + 1).startsWith(MARKER_BEGIN));
    assert.ok(content.includes('echo legacy'));
    assert.ok(!content.includes('echo old-block'));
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

  it('remove works for both new (top) and legacy (bottom) block positions', () => {
    const hookPath = path.join(dir, '.git', 'hooks', 'pre-commit');
    fs.mkdirSync(path.dirname(hookPath), { recursive: true });

    // Top-inserted (new style)
    fs.writeFileSync(hookPath, '#!/bin/sh\necho keep\n', 'utf8');
    installHook(dir);
    assert.equal(removeHook(dir).removed, true);
    assert.ok(fs.readFileSync(hookPath, 'utf8').includes('echo keep'));
    assert.ok(!hasEnvGuardBlock(fs.readFileSync(hookPath, 'utf8')));

    // Bottom-appended (legacy style)
    const legacy = `#!/bin/sh\necho keep2\n${HOOK_SNIPPET}`;
    fs.writeFileSync(hookPath, legacy, 'utf8');
    assert.ok(hasEnvGuardBlock(fs.readFileSync(hookPath, 'utf8')));
    assert.equal(removeHook(dir).removed, true);
    const after = fs.readFileSync(hookPath, 'utf8');
    assert.ok(after.includes('echo keep2'));
    assert.ok(!hasEnvGuardBlock(after));
  });

  it('removeHook cleans previous-version blocks that used npx env-guard', () => {
    const hookPath = path.join(dir, '.git', 'hooks', 'pre-commit');
    fs.mkdirSync(path.dirname(hookPath), { recursive: true });
    const oldBlock = [
      '#!/bin/sh',
      'echo keep-old',
      MARKER_BEGIN,
      '# Managed by env-guard - do not edit this block manually',
      'if command -v env-guard >/dev/null 2>&1; then',
      '  env-guard || exit $?',
      'elif [ -x ./node_modules/.bin/env-guard ]; then',
      '  ./node_modules/.bin/env-guard || exit $?',
      'elif command -v npx >/dev/null 2>&1; then',
      '  npx env-guard || exit $?',
      'else',
      '  echo "env-guard: not found on PATH; skipping env check" >&2',
      'fi',
      MARKER_END,
      '',
    ].join('\n');
    fs.writeFileSync(hookPath, oldBlock, 'utf8');

    assert.ok(hasEnvGuardBlock(fs.readFileSync(hookPath, 'utf8')));
    assert.ok(fs.readFileSync(hookPath, 'utf8').includes('npx env-guard'));

    const result = removeHook(dir);
    assert.equal(result.removed, true);
    const after = fs.readFileSync(hookPath, 'utf8');
    assert.ok(after.includes('echo keep-old'));
    assert.ok(!hasEnvGuardBlock(after));
    assert.ok(!after.includes('npx env-guard'));
  });
});

describe('HOOK_SNIPPET single-invocation semantics', () => {
  it('does not chain npx into a second run on failure and uses GitHub fallback', () => {
    // Old buggy form: `npx --no-install … || npx env-guard` re-ran the check on failure
    assert.ok(!HOOK_SNIPPET.includes('npx --no-install env-guard 2>/dev/null || npx env-guard'));
    assert.ok(!/npx --no-install.*\|\|.*\bnpx\b/.test(HOOK_SNIPPET.replace(/\n/g, ' ')));

    // Must not use the npm-registry form
    assert.ok(!/\bnpx(?:\s+--yes)?\s+env-guard\b/.test(HOOK_SNIPPET));

    // Each invocation path must propagate exit without falling through
    assert.match(HOOK_SNIPPET, /(?:^|\n)\s*env-guard \|\| exit \$\?/);
    assert.match(HOOK_SNIPPET, /\.\/node_modules\/\.bin\/env-guard \|\| exit \$\?/);
    assert.match(
      HOOK_SNIPPET,
      /npx --yes github:FunkyBeatz\/env-guard \|\| exit \$\?/
    );

    // Only one npx *run* of env-guard (command -v npx may also appear)
    const npxRuns =
      HOOK_SNIPPET.match(/\bnpx\s+(?:--yes\s+)?github:FunkyBeatz\/env-guard\b/g) || [];
    assert.equal(npxRuns.length, 1);
  });

  it('insertHookSnippet places the block after shebang or at top', () => {
    const withShebang = insertHookSnippet('#!/bin/bash\necho hi\n');
    assert.ok(withShebang.startsWith('#!/bin/bash\n' + MARKER_BEGIN));

    const noShebang = insertHookSnippet('echo hi\n');
    assert.ok(noShebang.startsWith(MARKER_BEGIN));
  });
});
