'use strict';

const fs = require('node:fs');
const path = require('node:path');

const MARKER_BEGIN = '# >>> env-guard >>>';
const MARKER_END = '# <<< env-guard <<<';

/**
 * Managed hook block. Runs env-guard once (PATH or a single npx path) and
 * propagates the exit code without falling through to a second invocation.
 */
const HOOK_SNIPPET = `${MARKER_BEGIN}
# Managed by env-guard — do not edit this block manually
if command -v env-guard >/dev/null 2>&1; then
  env-guard || exit $?
elif [ -x ./node_modules/.bin/env-guard ]; then
  ./node_modules/.bin/env-guard || exit $?
elif command -v npx >/dev/null 2>&1; then
  # Single npx invocation — do not chain into a second run on failure
  npx --yes github:FunkyBeatz/env-guard || exit $?
else
  echo "env-guard: not found on PATH; skipping env check" >&2
fi
${MARKER_END}
`;

/**
 * @param {string} repoRoot
 */
function getHookPath(repoRoot) {
  return path.join(repoRoot, '.git', 'hooks', 'pre-commit');
}

/**
 * @param {string} content
 */
function hasEnvGuardBlock(content) {
  return content.includes(MARKER_BEGIN) && content.includes(MARKER_END);
}

/**
 * Remove the managed env-guard block from hook content.
 * @param {string} content
 */
function stripEnvGuardBlock(content) {
  const begin = content.indexOf(MARKER_BEGIN);
  if (begin === -1) return content;

  const end = content.indexOf(MARKER_END, begin);
  if (end === -1) {
    // Malformed — remove from begin marker to EOF cautiously by line
    return content.slice(0, begin).replace(/\n+$/, '\n');
  }

  const after = end + MARKER_END.length;
  let next = after;
  if (content[next] === '\r') next += 1;
  if (content[next] === '\n') next += 1;

  const before = content.slice(0, begin);
  const rest = content.slice(next);
  return `${before}${rest}`.replace(/\n{3,}/g, '\n\n');
}

/**
 * Ensure hook starts with a shebang.
 * @param {string} content
 */
function ensureShebang(content) {
  const trimmed = content.replace(/^\uFEFF/, '');
  if (trimmed.startsWith('#!')) return trimmed;
  return `#!/bin/sh\n${trimmed}`;
}

/**
 * Insert the env-guard block immediately after the shebang line (or at the
 * top when no shebang is present) so it runs before any later `exit`.
 * @param {string} content
 * @param {string} snippet
 */
function insertHookSnippet(content, snippet = HOOK_SNIPPET) {
  const block = snippet.endsWith('\n') ? snippet : `${snippet}\n`;
  const text = content.replace(/^\uFEFF/, '');

  if (text.startsWith('#!')) {
    const nl = text.indexOf('\n');
    if (nl === -1) {
      return `${text}\n${block}`;
    }
    const head = text.slice(0, nl + 1);
    let rest = text.slice(nl + 1);
    // Avoid stacking blank lines between shebang and block
    rest = rest.replace(/^\n+/, '');
    return `${head}${block}${rest}`;
  }

  return `${block}${text}`;
}

/**
 * Install (or refresh) the env-guard pre-commit hook without clobbering
 * unrelated existing hook content.
 *
 * @param {string} repoRoot
 * @param {{ fs?: typeof fs }} [options]
 */
function installHook(repoRoot, options = {}) {
  const fsp = options.fs || fs;
  const gitDir = path.join(repoRoot, '.git');
  if (!fsp.existsSync(gitDir)) {
    const err = new Error('Not a git repository (.git directory missing)');
    err.code = 'NOT_GIT';
    throw err;
  }

  const hooksDir = path.join(gitDir, 'hooks');
  if (!fsp.existsSync(hooksDir)) {
    fsp.mkdirSync(hooksDir, { recursive: true });
  }

  const hookPath = path.join(hooksDir, 'pre-commit');
  let existing = '';
  let created = false;

  if (fsp.existsSync(hookPath)) {
    existing = fsp.readFileSync(hookPath, 'utf8');
  } else {
    created = true;
    existing = '#!/bin/sh\n';
  }

  let next;
  if (hasEnvGuardBlock(existing)) {
    next = ensureShebang(stripEnvGuardBlock(existing));
  } else {
    next = ensureShebang(existing);
  }

  if (!next.endsWith('\n')) next += '\n';
  next = insertHookSnippet(next, HOOK_SNIPPET);

  fsp.writeFileSync(hookPath, next, 'utf8');

  // Best-effort executable bit (no-op semantics on Windows where mode is limited)
  try {
    fsp.chmodSync(hookPath, 0o755);
  } catch {
    // ignore — Windows or restricted FS
  }

  return {
    hookPath,
    created,
    updated: true,
  };
}

/**
 * Remove the env-guard block from the pre-commit hook.
 * Leaves other hook content intact. Deletes the file if it becomes empty/shebang-only.
 *
 * @param {string} repoRoot
 * @param {{ fs?: typeof fs }} [options]
 */
function removeHook(repoRoot, options = {}) {
  const fsp = options.fs || fs;
  const hookPath = getHookPath(repoRoot);

  if (!fsp.existsSync(hookPath)) {
    return { hookPath, removed: false, deleted: false, message: 'No pre-commit hook found' };
  }

  const existing = fsp.readFileSync(hookPath, 'utf8');
  if (!hasEnvGuardBlock(existing)) {
    return {
      hookPath,
      removed: false,
      deleted: false,
      message: 'env-guard hook block not present',
    };
  }

  let next = stripEnvGuardBlock(existing).trim();

  // If only shebang remains, remove the file entirely
  if (!next || /^#!\/bin\/(sh|bash)\s*$/.test(next)) {
    fsp.unlinkSync(hookPath);
    return { hookPath, removed: true, deleted: true };
  }

  if (!next.endsWith('\n')) next += '\n';
  fsp.writeFileSync(hookPath, next, 'utf8');
  try {
    fsp.chmodSync(hookPath, 0o755);
  } catch {
    // ignore
  }

  return { hookPath, removed: true, deleted: false };
}

module.exports = {
  MARKER_BEGIN,
  MARKER_END,
  HOOK_SNIPPET,
  getHookPath,
  hasEnvGuardBlock,
  stripEnvGuardBlock,
  ensureShebang,
  insertHookSnippet,
  installHook,
  removeHook,
};
