'use strict';

/**
 * Compare .env keys against .env.example keys.
 */

/**
 * @param {Map<string, string>|Record<string, string>} envKeys
 * @param {Map<string, string>|Record<string, string>} exampleKeys
 * @param {{ treatEmptyAsMissing?: boolean }} [options]
 */
function compareKeys(envKeys, exampleKeys, options = {}) {
  const treatEmptyAsMissing = options.treatEmptyAsMissing === true;
  const env = toMap(envKeys);
  const example = toMap(exampleKeys);

  const missing = [];
  const unused = [];
  const empty = [];

  for (const key of example.keys()) {
    if (!env.has(key)) {
      missing.push(key);
      continue;
    }
    const value = env.get(key);
    if (treatEmptyAsMissing && (value == null || String(value).trim() === '')) {
      empty.push(key);
    }
  }

  for (const key of env.keys()) {
    if (!example.has(key)) {
      unused.push(key);
    }
  }

  missing.sort();
  unused.sort();
  empty.sort();

  return { missing, unused, empty };
}

function toMap(input) {
  if (input instanceof Map) return input;
  return new Map(Object.entries(input || {}));
}

module.exports = {
  compareKeys,
};
