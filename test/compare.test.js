'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { compareKeys } = require('../lib/compare');

describe('compareKeys', () => {
  it('finds missing keys', () => {
    const result = compareKeys({ A: '1' }, { A: '', B: '', C: '' });
    assert.deepEqual(result.missing, ['B', 'C']);
    assert.deepEqual(result.unused, []);
  });

  it('finds unused/extra keys', () => {
    const result = compareKeys({ A: '1', EXTRA: 'x' }, { A: '' });
    assert.deepEqual(result.unused, ['EXTRA']);
    assert.deepEqual(result.missing, []);
  });

  it('optionally treats empty values as missing', () => {
    const result = compareKeys(
      { A: '', B: 'ok' },
      { A: 'placeholder', B: 'placeholder' },
      { treatEmptyAsMissing: true }
    );
    assert.deepEqual(result.empty, ['A']);
    assert.deepEqual(result.missing, []);
  });

  it('does not flag empty when treatEmptyAsMissing is false', () => {
    const result = compareKeys(
      { A: '' },
      { A: 'x' },
      { treatEmptyAsMissing: false }
    );
    assert.deepEqual(result.empty, []);
  });

  it('works with Map inputs', () => {
    const env = new Map([['A', '1']]);
    const example = new Map([
      ['A', ''],
      ['B', ''],
    ]);
    const result = compareKeys(env, example);
    assert.deepEqual(result.missing, ['B']);
  });
});
