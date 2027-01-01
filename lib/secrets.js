'use strict';

/**
 * Detect likely real secrets accidentally committed to .env.example.
 */

const PLACEHOLDER_PATTERNS = [
  /^$/i,
  /^your[_-]?.*here$/i,
  /^changeme$/i,
  /^change[_-]?me$/i,
  /^example$/i,
  /^xxx+$/i,
  /^<.*>$/i,
  /^\[.*\]$/i,
  /^\{.*\}$/i,
  /^todo$/i,
  /^fix_me$/i,
  /^replace[_-]?me$/i,
  /^insert[_-]?.*$/i,
  /^dummy$/i,
  /^placeholder$/i,
  /^secret$/i,
  /^password$/i,
  /^passwd$/i,
  /^token$/i,
  /^api[_-]?key$/i,
  /^test$/i,
  /^testing$/i,
  /^null$/i,
  /^undefined$/i,
  /^n\/?a$/i,
  /^none$/i,
  /^\.+$/,
  /^\*+$/,
];

const BOOL_VALUES = new Set(['true', 'false', 'yes', 'no', 'on', 'off', '0', '1']);

const SECRET_PREFIX_PATTERNS = [
  { name: 'Stripe live key', re: /\bsk_live_[A-Za-z0-9]+/, body: /^sk_live_(.+)$/i },
  { name: 'Stripe / OpenAI-style secret', re: /\bsk-[A-Za-z0-9_-]{16,}/, body: /^sk-(.+)$/i },
  { name: 'GitHub PAT', re: /\bghp_[A-Za-z0-9]{20,}/, body: /^ghp_(.+)$/i },
  { name: 'GitHub OAuth token', re: /\bgho_[A-Za-z0-9]{20,}/, body: /^gho_(.+)$/i },
  { name: 'GitHub user-to-server token', re: /\bghu_[A-Za-z0-9]{20,}/, body: /^ghu_(.+)$/i },
  { name: 'GitHub server-to-server token', re: /\bghs_[A-Za-z0-9]{20,}/, body: /^ghs_(.+)$/i },
  { name: 'GitHub refresh token', re: /\bghr_[A-Za-z0-9]{20,}/, body: /^ghr_(.+)$/i },
  { name: 'AWS access key', re: /\bAKIA[0-9A-Z]{16}\b/, body: /^AKIA(.+)$/ },
  { name: 'Slack bot token', re: /\bxoxb-[0-9A-Za-z-]{10,}/, body: /^xoxb-(.+)$/i },
  { name: 'Slack user token', re: /\bxoxp-[0-9A-Za-z-]{10,}/, body: /^xoxp-(.+)$/i },
  { name: 'Slack app token', re: /\bxapp-[0-9A-Za-z-]{10,}/, body: /^xapp-(.+)$/i },
  { name: 'JWT', re: /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/ },
  { name: 'Private key block', re: /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/ },
];

/** Characters commonly used to mask secrets in docs / screenshots */
const MASK_CHARS = new Set(['x', 'X', '*', '#', '0', '•', '·']);

/**
 * @param {string} value
 * @returns {boolean}
 */
function isPlaceholder(value) {
  if (value == null) return true;
  const v = String(value).trim();
  if (v === '') return true;

  if (BOOL_VALUES.has(v.toLowerCase())) return true;

  // Pure numeric ports / small integers
  if (/^\d{1,5}$/.test(v)) return true;

  for (const re of PLACEHOLDER_PATTERNS) {
    if (re.test(v)) return true;
  }

  // Masked / repeated-character placeholder credentials
  if (isMaskedSecretValue(v)) return true;

  // Filesystem paths are never credentials
  if (isFilesystemPath(v)) return true;

  // Connection / HTTP URLs: evaluate host + credentials carefully
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(v)) {
    return isPlaceholderUrl(v);
  }

  // Placeholder-ish substrings commonly used in bare example values
  if (
    /your[_-]?[a-z0-9_-]+/i.test(v) ||
    /changeme/i.test(v) ||
    /<[^>]+>/.test(v) ||
    /\bTODO\b/i.test(v) ||
    /\bFIXME\b/i.test(v)
  ) {
    return true;
  }

  return false;
}

/**
 * True when a value looks like a redacted / masked credential rather than a
 * real secret (e.g. sk_live_xxxx..., ghp_****..., AKIA0000...).
 * @param {string} value
 */
function isMaskedSecretValue(value) {
  const v = String(value).trim();
  if (!v) return true;

  for (const { body } of SECRET_PREFIX_PATTERNS) {
    if (!body) continue;
    const m = v.match(body);
    if (m && isRepeatedPlaceholderBody(m[1])) return true;
  }

  // Whole-value masked bodies (no recognizable prefix)
  if (isRepeatedPlaceholderBody(v)) return true;

  return false;
}

/**
 * @param {string} body
 */
function isRepeatedPlaceholderBody(body) {
  if (body == null) return true;
  const cleaned = String(body).replace(/[-_\s./]/g, '');
  if (cleaned.length < 4) return false;

  // Entire body is the same character
  if (/^(.)\1+$/.test(cleaned)) return true;

  // Only mask alphabet characters (x/X/*/0/#/…)
  if ([...cleaned].every((ch) => MASK_CHARS.has(ch))) return true;

  // Dominant mask character (≥85% of body)
  const counts = new Map();
  for (const ch of cleaned) {
    counts.set(ch, (counts.get(ch) || 0) + 1);
  }
  let topChar = '';
  let topCount = 0;
  for (const [ch, n] of counts) {
    if (n > topCount) {
      topChar = ch;
      topCount = n;
    }
  }
  if (MASK_CHARS.has(topChar) && topCount / cleaned.length >= 0.85) {
    return true;
  }

  // Very low unique-character diversity on longer bodies
  if (cleaned.length >= 8 && counts.size <= 2 && [...counts.keys()].every((ch) => MASK_CHARS.has(ch) || /^[a-z0-9]$/i.test(ch))) {
    // e.g. aaaaaaaa / 0000ffff-style demo fillers that are still low entropy
    if (entropy(cleaned) < 1.2) return true;
  }

  return false;
}

/**
 * True for Unix/Windows filesystem paths (not URL schemes).
 * Only matches values that genuinely look like paths - not base64/token
 * strings that merely happen to contain `/` or `+`.
 * @param {string} value
 */
function isFilesystemPath(value) {
  const v = String(value).trim();
  if (!v) return false;

  // URLs with schemes are not filesystem paths for this check
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(v)) return false;

  // Base64 padding / alphabet markers are not path characters
  if (/[=+]/.test(v)) return false;

  // Prefixed Unix / home-relative paths
  if (
    v.startsWith('/') ||
    v.startsWith('./') ||
    v.startsWith('../') ||
    v.startsWith('~/')
  ) {
    return hasPathLikeSegments(v);
  }

  // Windows drive path (C:\... or C:/...)
  if (/^[A-Za-z]:[\\/]/.test(v)) {
    return hasPathLikeSegments(v);
  }

  // UNC path
  if (/^\\\\[^\\/]+[\\/]/.test(v)) {
    return hasPathLikeSegments(v);
  }

  // Bare relative path with a file extension (e.g. usr/local/.../settings.json).
  // Require path-safe segments only - never treat slash-containing tokens as paths.
  if (
    /^[A-Za-z0-9._~-]+(?:[\\/][A-Za-z0-9._~-]+)+\.[A-Za-z0-9]{1,10}$/.test(v)
  ) {
    return true;
  }

  return false;
}

/**
 * Path bodies use path-safe segments (letters, digits, ._~- and separators).
 * @param {string} value
 */
function hasPathLikeSegments(value) {
  const normalized = String(value).replace(/\\/g, '/');
  // Strip drive / UNC / home / relative prefixes for segment checks
  let body = normalized
    .replace(/^[A-Za-z]:/, '')
    .replace(/^\/\//, '/')
    .replace(/^~(?=\/)/, '');
  if (!body.includes('/')) return false;
  // Empty segments (aside from a leading absolute slash) are not path-like
  const parts = body.split('/').filter((p, idx) => !(idx === 0 && p === ''));
  if (parts.length === 0) return false;
  return parts.every((part) => part === '.' || part === '..' || /^[A-Za-z0-9._~-]+$/.test(part));
}

function isLocalHost(host) {
  const h = (host || '').toLowerCase();
  return h === 'localhost' || h === '127.0.0.1' || h === '0.0.0.0' || h === '::1';
}

function isExampleHost(host) {
  const h = (host || '').toLowerCase();
  return h === 'example.com' || h === 'example.org' || h.endsWith('.example.com') || h.endsWith('.example.org');
}

/**
 * True when a URL looks like documentation / local-dev scaffolding rather than a live secret.
 * Credentialed URLs with non-placeholder passwords are NOT placeholders.
 */
function isPlaceholderUrl(value) {
  try {
    const u = new URL(value);
    const password = u.password ? decodeURIComponent(u.password) : '';
    const hasRealPassword =
      Boolean(password) &&
      !isPlaceholderPassword(password) &&
      password.length >= 8;

    if (hasRealPassword) {
      return false;
    }

    if (isLocalHost(u.hostname) || isExampleHost(u.hostname)) {
      return true;
    }

    // Non-local URL without a real password - still treat as example-ish if path/host looks demo
    if (/example/i.test(u.hostname) || /example/i.test(u.pathname)) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

function isPlaceholderPassword(password) {
  const v = String(password).trim();
  if (!v) return true;
  for (const re of PLACEHOLDER_PATTERNS) {
    if (re.test(v)) return true;
  }
  if (isRepeatedPlaceholderBody(v)) return true;
  if (
    /^(user|pass|password|passwd|pwd|secret|changeme|change_me|your[_-].*|<.*>)$/i.test(v)
  ) {
    return true;
  }
  return false;
}

/** @deprecated use isPlaceholderUrl - kept for callers/tests that referenced local-only checks */
function isLocalUrl(value) {
  try {
    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) return false;
    const u = new URL(value);
    if (!isLocalHost(u.hostname)) return false;
    const password = u.password ? decodeURIComponent(u.password) : '';
    if (!password || isPlaceholderPassword(password) || password.length < 8) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Shannon entropy estimate for a string.
 * @param {string} str
 */
function entropy(str) {
  if (!str || str.length === 0) return 0;
  const freq = new Map();
  for (const ch of str) {
    freq.set(ch, (freq.get(ch) || 0) + 1);
  }
  let h = 0;
  const len = str.length;
  for (const count of freq.values()) {
    const p = count / len;
    h -= p * Math.log2(p);
  }
  return h;
}

/**
 * Detect database / connection URLs that embed a real-looking password.
 * @param {string} value
 */
function detectDbUrlSecret(value) {
  try {
    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) return null;
    const u = new URL(value);
    const proto = u.protocol.replace(':', '').toLowerCase();
    if (!/^(postgres|postgresql|mysql|mongodb|mongodb\+srv|redis|amqp|mssql|sqlserver)$/.test(proto)) {
      return null;
    }
    if (!u.password) return null;
    const password = decodeURIComponent(u.password);
    if (isPlaceholderPassword(password)) return null;

    // Local URLs with weak/demo passwords are fine
    if (isLocalHost(u.hostname) && (password.length < 12 || entropy(password) < 3.3)) {
      return null;
    }

    if (password.length >= 6) {
      return 'database URL with embedded password';
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * High-entropy token heuristic (base64/hex-like secrets).
 * @param {string} value
 */
function looksLikeHighEntropyToken(value) {
  const v = value.trim();
  if (v.length < 24) return false;
  if (isPlaceholder(v)) return false;
  if (isFilesystemPath(v)) return false;

  // Token-like: alphanumeric / base64 alphabet (includes + / =) / hex / ._ -
  // Backslashes are not part of base64; Windows paths are handled above.
  if (!/^[A-Za-z0-9_+\/=.-]+$/.test(v)) return false;
  if (/\\/.test(v)) return false;

  // Avoid plain sentences / words
  if (/\s/.test(v)) return false;
  if (/^[a-z]+(_[a-z]+)+$/i.test(v) && v.length < 40) return false;

  // Low-diversity / masked bodies are not real tokens
  if (isRepeatedPlaceholderBody(v)) return false;

  const h = entropy(v);
  const hexLike = /^[0-9a-f]+$/i.test(v);

  // Hex strings top out near 4.0 bits/char; accept slightly below for long values
  if (hexLike && v.length >= 32 && h >= 3.5) return true;
  if (v.length >= 32 && h >= 3.8) return true;
  if (v.length >= 24 && h >= 4.5) return true;

  return false;
}

/**
 * @param {string} key
 * @param {string} value
 * @returns {{ secret: boolean, reason?: string }}
 */
function inspectSecretValue(key, value) {
  if (value == null) return { secret: false };
  const v = String(value).trim();
  if (isPlaceholder(v)) return { secret: false };
  if (isFilesystemPath(v)) return { secret: false };

  for (const { name, re, body } of SECRET_PREFIX_PATTERNS) {
    if (re.test(v)) {
      if (body) {
        const m = v.match(body);
        if (m && isRepeatedPlaceholderBody(m[1])) {
          continue;
        }
      }
      return { secret: true, reason: name };
    }
  }

  const dbReason = detectDbUrlSecret(v);
  if (dbReason) {
    return { secret: true, reason: dbReason };
  }

  // Key-name hint + high entropy value
  if (
    /(secret|password|passwd|token|api[_-]?key|private[_-]?key|access[_-]?key|auth)/i.test(key) &&
    looksLikeHighEntropyToken(v)
  ) {
    return { secret: true, reason: 'high-entropy value in secret-like key' };
  }

  if (looksLikeHighEntropyToken(v) && v.length >= 40) {
    return { secret: true, reason: 'high-entropy token value' };
  }

  return { secret: false };
}

/**
 * Scan example env map for accidental real secrets.
 * @param {Map<string, string>|Record<string, string>} exampleKeys
 * @returns {Array<{ key: string, reason: string, valuePreview: string }>}
 */
function findSecretsInExample(exampleKeys) {
  const map = exampleKeys instanceof Map ? exampleKeys : new Map(Object.entries(exampleKeys || {}));
  const findings = [];

  for (const [key, value] of map.entries()) {
    const result = inspectSecretValue(key, value);
    if (result.secret) {
      findings.push({
        key,
        reason: result.reason || 'likely secret',
        valuePreview: redact(value),
      });
    }
  }

  findings.sort((a, b) => a.key.localeCompare(b.key));
  return findings;
}

function redact(value) {
  const v = String(value);
  if (v.length <= 8) return '********';
  return `${v.slice(0, 4)}…${v.slice(-2)}`;
}

module.exports = {
  isPlaceholder,
  isMaskedSecretValue,
  isFilesystemPath,
  isRepeatedPlaceholderBody,
  inspectSecretValue,
  findSecretsInExample,
  looksLikeHighEntropyToken,
  entropy,
  redact,
};
