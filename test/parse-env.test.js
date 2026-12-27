'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { parseEnv, unquote } = require('../lib/parse-env');

describe('parseEnv', () => {
  it('parses basic KEY=value pairs', () => {
    const { keys, order } = parseEnv('FOO=bar\nBAZ=qux\n');
    assert.equal(keys.get('FOO'), 'bar');
    assert.equal(keys.get('BAZ'), 'qux');
    assert.deepEqual(order, ['FOO', 'BAZ']);
  });

  it('ignores blank lines and full-line comments', () => {
    const { keys } = parseEnv('# comment\n\nFOO=1\n  # another\n');
    assert.equal(keys.size, 1);
    assert.equal(keys.get('FOO'), '1');
  });

  it('supports export prefix', () => {
    const { keys } = parseEnv('export DATABASE_URL=postgres://localhost/db\n');
    assert.equal(keys.get('DATABASE_URL'), 'postgres://localhost/db');
  });

  it('supports double and single quotes', () => {
    const { keys } = parseEnv(`FOO="hello world"\nBAR='keep "quotes"'\n`);
    assert.equal(keys.get('FOO'), 'hello world');
    assert.equal(keys.get('BAR'), 'keep "quotes"');
  });

  it('unescapes common sequences in double quotes', () => {
    const { keys } = parseEnv('FOO="a\\nb\\t\\"c\\\\d"\n');
    assert.equal(keys.get('FOO'), 'a\nb\t"c\\d');
  });

  it('supports empty values', () => {
    const { keys } = parseEnv('EMPTY=\nEMPTY2=""\nEMPTY3=\'\'\n');
    assert.equal(keys.get('EMPTY'), '');
    assert.equal(keys.get('EMPTY2'), '');
    assert.equal(keys.get('EMPTY3'), '');
  });

  it('strips unquoted inline comments', () => {
    const { keys } = parseEnv('PORT=3000 # local port\nURL=http://x.com#frag\n');
    assert.equal(keys.get('PORT'), '3000');
    // hash without preceding whitespace is part of the value
    assert.equal(keys.get('URL'), 'http://x.com#frag');
  });

  it('does not strip hashes inside quotes', () => {
    const { keys } = parseEnv('TAG="#cool"\n');
    assert.equal(keys.get('TAG'), '#cool');
  });

  it('skips invalid keys and lines without =', () => {
    const { keys } = parseEnv('not a key\n123BAD=1\nGOOD=yes\n');
    assert.equal(keys.size, 1);
    assert.equal(keys.get('GOOD'), 'yes');
  });

  it('last duplicate key wins but order keeps first occurrence', () => {
    const { keys, order } = parseEnv('FOO=1\nFOO=2\n');
    assert.equal(keys.get('FOO'), '2');
    assert.deepEqual(order, ['FOO']);
  });

  it('handles CRLF and BOM', () => {
    const { keys } = parseEnv('\uFEFFFOO=bar\r\nBAZ=qux\r\n');
    assert.equal(keys.get('FOO'), 'bar');
    assert.equal(keys.get('BAZ'), 'qux');
  });

  it('records line numbers in raw map', () => {
    const { raw } = parseEnv('# c\nFOO=1\n\nBAR=2\n');
    assert.equal(raw.get('FOO').line, 2);
    assert.equal(raw.get('BAR').line, 4);
  });
});

describe('unquote', () => {
  it('returns bare values unchanged', () => {
    assert.equal(unquote('abc'), 'abc');
  });
});
