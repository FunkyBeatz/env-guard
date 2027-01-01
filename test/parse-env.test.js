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

  it('supports backtick-quoted values', () => {
    const { keys } = parseEnv('FOO=`bar`\n');
    assert.equal(keys.get('FOO'), 'bar');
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

  it('strips trailing comments after double-quoted values', () => {
    const { keys } = parseEnv('A="bar" # note\n');
    assert.equal(keys.get('A'), 'bar');
  });

  it('strips trailing comments after single-quoted values', () => {
    const { keys } = parseEnv("B='baz' # trailing\n");
    assert.equal(keys.get('B'), 'baz');
  });

  it('keeps hashes that are inside the quoted value', () => {
    const { keys } = parseEnv('C="bar # not a comment"\nD=\'x # y\'\n');
    assert.equal(keys.get('C'), 'bar # not a comment');
    assert.equal(keys.get('D'), 'x # y');
  });

  it('supports escaped newlines inside double quotes on one line', () => {
    const { keys } = parseEnv('A="line1\\nline2"\n');
    assert.equal(keys.get('A'), 'line1\nline2');
  });

  it('supports multiline double-quoted values', () => {
    const { keys, raw } = parseEnv('A="line1\nline2"\nB=ok\n');
    assert.equal(keys.get('A'), 'line1\nline2');
    assert.equal(keys.get('B'), 'ok');
    assert.equal(raw.get('A').line, 1);
    assert.equal(raw.get('B').line, 3);
  });

  it('supports multiline single-quoted values', () => {
    const { keys } = parseEnv("MSG='hello\nworld'\n");
    assert.equal(keys.get('MSG'), 'hello\nworld');
  });

  it('supports multiline quoted values with a trailing comment after close', () => {
    const { keys } = parseEnv('A="line1\nline2" # note\nNEXT=1\n');
    assert.equal(keys.get('A'), 'line1\nline2');
    assert.equal(keys.get('NEXT'), '1');
  });

  it('handles escaped quotes spanning continued double-quoted lines', () => {
    const { keys } = parseEnv('A="say \\"hi\\"\nthere"\n');
    assert.equal(keys.get('A'), 'say "hi"\nthere');
  });

  it('unclosed double quote does not swallow following keys', () => {
    const { keys, order } = parseEnv('BROKEN="no-close\nNEXT=ok\nTHIRD=1\n');
    assert.equal(keys.get('BROKEN'), '"no-close');
    assert.equal(keys.get('NEXT'), 'ok');
    assert.equal(keys.get('THIRD'), '1');
    assert.deepEqual(order, ['BROKEN', 'NEXT', 'THIRD']);
  });

  it('unclosed single quote does not swallow following keys', () => {
    const { keys } = parseEnv("BROKEN='no-close\nNEXT=ok\n");
    assert.equal(keys.get('BROKEN'), "'no-close");
    assert.equal(keys.get('NEXT'), 'ok');
  });

  it('unclosed backtick quote does not swallow following keys', () => {
    const { keys } = parseEnv('BROKEN=`no-close\nNEXT=ok\n');
    assert.equal(keys.get('BROKEN'), '`no-close');
    assert.equal(keys.get('NEXT'), 'ok');
  });

  it('valid multiline quoted values still work after unclosed-quote fix', () => {
    const { keys } = parseEnv('A="line1\nline2"\nB=\'x\ny\'\nC=`p\nq`\nD=after\n');
    assert.equal(keys.get('A'), 'line1\nline2');
    assert.equal(keys.get('B'), 'x\ny');
    assert.equal(keys.get('C'), 'p\nq');
    assert.equal(keys.get('D'), 'after');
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
