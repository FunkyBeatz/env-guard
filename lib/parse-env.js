'use strict';

/**
 * Minimal .env parser (zero deps).
 * Supports KEY=value, quotes, comments, export prefix, empty values,
 * trailing comments after quoted values, and multiline quoted values.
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

    let valuePart = working.slice(eq + 1);
    const parsed = readValue(valuePart, lines, i);
    i = parsed.endLine;
    const value = parsed.value;

    if (!keys.has(key)) {
      order.push(key);
    }
    keys.set(key, value);
    raw.set(key, { value, line: lineNumber });
  }

  return { keys, order, raw };
}

/**
 * Read a .env value starting on `startLine`, consuming extra lines when a
 * quoted value spans multiple lines. Strips trailing `#` comments outside
 * quotes (including after a closed quoted value).
 *
 * @param {string} initial
 * @param {string[]} lines
 * @param {number} startLine
 * @returns {{ value: string, endLine: number }}
 */
function readValue(initial, lines, startLine) {
  const leadingWs = initial.match(/^\s*/)[0];
  const body = initial.slice(leadingWs.length);

  if (!body) {
    return { value: '', endLine: startLine };
  }

  const quote = body[0];
  if (quote !== '"' && quote !== "'" && quote !== '`') {
    const stripped = stripInlineComment(initial);
    return { value: unquote(stripped.trim()), endLine: startLine };
  }

  // Accumulate lines until the opening quote is closed (respecting escapes
  // inside double quotes), then drop any trailing `# ...` comment.
  let combined = initial;
  let endLine = startLine;

  while (!findClosingQuote(combined, quote)) {
    endLine += 1;
    if (endLine >= lines.length) {
      // Unclosed quote: keep only this line so later keys still parse
      return { value: unquote(initial.trim()), endLine: startLine };
    }
    combined += `\n${lines[endLine]}`;
  }

  const closed = findClosingQuote(combined, quote);
  if (closed) {
    const after = combined.slice(closed.index + 1);
    if (/^\s+#/.test(after) || /^\s*$/.test(after)) {
      combined = combined.slice(0, closed.index + 1);
    }
  }

  return { value: unquote(combined.trim()), endLine };
}

/**
 * Locate the closing quote matching an opening quote at the first non-space
 * character. For double quotes, `\` escapes the next character.
 *
 * @param {string} value
 * @param {string} quote
 * @returns {{ index: number } | null}
 */
function findClosingQuote(value, quote) {
  const start = value.search(/\S/);
  if (start === -1 || value[start] !== quote) return null;

  for (let i = start + 1; i < value.length; i++) {
    const ch = value[i];
    if (quote === '"' && ch === '\\' && i + 1 < value.length) {
      i += 1;
      continue;
    }
    if (ch === quote) {
      return { index: i };
    }
  }
  return null;
}

function stripInlineComment(value) {
  const trimmedStart = value.replace(/^\s*/, '');
  if (
    trimmedStart.startsWith('"') ||
    trimmedStart.startsWith("'") ||
    trimmedStart.startsWith('`')
  ) {
    // Quoted values are handled by readValue (including comments after close)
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
  if ((first === '"' || first === "'" || first === '`') && first === last) {
    const inner = value.slice(1, -1);
    if (first === '"') {
      return inner
        .replace(/\\n/g, '\n')
        .replace(/\\r/g, '\r')
        .replace(/\\t/g, '\t')
        .replace(/\\"/g, '"')
        .replace(/\\\\/g, '\\');
    }
    // Single quotes / backticks: mostly literal (common dotenv behavior)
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
  readValue,
  findClosingQuote,
};
