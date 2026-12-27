'use strict';

/**
 * Minimal .env parser (zero deps).
 * Supports KEY=value, quotes, comments, export prefix, empty values.
 */

/**
 * @param {string} content
 * @returns {{ keys: Map<string, string>, order: string[], raw: Map<string, { value: string, line: number }> }}
 */
function parseEnv(content) {
  const keys = new Map();
  const order = [];
  const raw = new Map();

  if (content == null) {
    return { keys, order, raw };
  }

  const text = String(content).replace(/^\uFEFF/, '');
  const lines = text.split(/\r?\n/);

  for (let i = 0; i < lines.length; i++) {
    const lineNumber = i + 1;
    let line = lines[i];

    // Trim BOM leftovers / leading whitespace for export detection
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    // Strip optional `export ` prefix
    let working = trimmed;
    if (/^export\s+/i.test(working)) {
      working = working.replace(/^export\s+/i, '');
    }

    const eq = working.indexOf('=');
    if (eq === -1) continue;

    const key = working.slice(0, eq).trim();
    if (!key || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;

    let value = working.slice(eq + 1);

    // Inline comments for unquoted values: KEY=value # comment
    value = stripInlineComment(value);
    value = unquote(value.trim());

    if (!keys.has(key)) {
      order.push(key);
    }
    keys.set(key, value);
    raw.set(key, { value, line: lineNumber });
  }

  return { keys, order, raw };
}

function stripInlineComment(value) {
  const trimmedStart = value.replace(/^\s*/, '');
  if (
    trimmedStart.startsWith('"') ||
    trimmedStart.startsWith("'") ||
    trimmedStart.startsWith('`')
  ) {
    return value;
  }

  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < value.length; i++) {
    const ch = value[i];
    if (ch === "'" && !inDouble) inSingle = !inSingle;
    else if (ch === '"' && !inSingle) inDouble = !inDouble;
    else if (ch === '#' && !inSingle && !inDouble) {
      // Only treat as comment if preceded by whitespace or start
      if (i === 0 || /\s/.test(value[i - 1])) {
        return value.slice(0, i);
      }
    }
  }
  return value;
}

function unquote(value) {
  if (value.length < 2) return value;

  const first = value[0];
  const last = value[value.length - 1];
  if ((first === '"' || first === "'") && first === last) {
    const inner = value.slice(1, -1);
    if (first === '"') {
      return inner
        .replace(/\\n/g, '\n')
        .replace(/\\r/g, '\r')
        .replace(/\\t/g, '\t')
        .replace(/\\"/g, '"')
        .replace(/\\\\/g, '\\');
    }
    // Single quotes: mostly literal (common dotenv behavior)
    return inner;
  }
  return value;
}

/**
 * @param {string} filePath
 * @param {typeof import('node:fs')} [fs]
 */
function parseEnvFile(filePath, fs = require('node:fs')) {
  const content = fs.readFileSync(filePath, 'utf8');
  return parseEnv(content);
}

module.exports = {
  parseEnv,
  parseEnvFile,
  unquote,
  stripInlineComment,
};
