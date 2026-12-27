'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { createColors, shouldColorize } = require('../lib/colors');

describe('colors', () => {
  it('disables colors when noColor option is set', () => {
    const c = createColors({ noColor: true, stream: { isTTY: true } });
    assert.equal(c.enabled, false);
    assert.equal(c.red('x'), 'x');
  });

  it('disables colors for non-TTY streams', () => {
    const prev = process.env.FORCE_COLOR;
    delete process.env.FORCE_COLOR;
    try {
      assert.equal(shouldColorize({ stream: { isTTY: false } }), false);
    } finally {
      if (prev !== undefined) process.env.FORCE_COLOR = prev;
    }
  });

  it('respects NO_COLOR', () => {
    const prev = process.env.NO_COLOR;
    process.env.NO_COLOR = '1';
    try {
      assert.equal(shouldColorize({ stream: { isTTY: true } }), false);
    } finally {
      if (prev === undefined) delete process.env.NO_COLOR;
      else process.env.NO_COLOR = prev;
    }
  });

  it('wraps with ANSI when enabled', () => {
    const prevNo = process.env.NO_COLOR;
    const prevForce = process.env.FORCE_COLOR;
    delete process.env.NO_COLOR;
    process.env.FORCE_COLOR = '1';
    try {
      const c = createColors({ stream: { isTTY: false } });
      assert.equal(c.enabled, true);
      assert.ok(c.green('ok').includes('ok'));
      assert.ok(c.green('ok').includes('\u001b['));
    } finally {
      if (prevNo === undefined) delete process.env.NO_COLOR;
      else process.env.NO_COLOR = prevNo;
      if (prevForce === undefined) delete process.env.FORCE_COLOR;
      else process.env.FORCE_COLOR = prevForce;
    }
  });
});
