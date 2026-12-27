'use strict';

/**
 * Zero-dependency ANSI color helpers.
 * Disabled when NO_COLOR is set, --no-color is requested, or stdout is not a TTY.
 */

function shouldColorize(options = {}) {
  if (options.noColor === true) return false;
  if (process.env.NO_COLOR != null && process.env.NO_COLOR !== '') return false;
  if (process.env.FORCE_COLOR != null && process.env.FORCE_COLOR !== '' && process.env.FORCE_COLOR !== '0') {
    return true;
  }
  const stream = options.stream || process.stdout;
  return Boolean(stream && stream.isTTY);
}

const ANSI = {
  reset: '\u001b[0m',
  bold: '\u001b[1m',
  dim: '\u001b[2m',
  red: '\u001b[31m',
  green: '\u001b[32m',
  yellow: '\u001b[33m',
  blue: '\u001b[34m',
  cyan: '\u001b[36m',
  gray: '\u001b[90m',
};

function createColors(options = {}) {
  const enabled = shouldColorize(options);

  function wrap(code, text) {
    if (!enabled) return String(text);
    return `${code}${text}${ANSI.reset}`;
  }

  return {
    enabled,
    bold: (t) => wrap(ANSI.bold, t),
    dim: (t) => wrap(ANSI.dim, t),
    red: (t) => wrap(ANSI.red, t),
    green: (t) => wrap(ANSI.green, t),
    yellow: (t) => wrap(ANSI.yellow, t),
    blue: (t) => wrap(ANSI.blue, t),
    cyan: (t) => wrap(ANSI.cyan, t),
    gray: (t) => wrap(ANSI.gray, t),
  };
}

module.exports = {
  shouldColorize,
  createColors,
  ANSI,
};
