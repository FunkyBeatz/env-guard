'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { summarize, formatReport, formatJson } = require('../lib/report');

function base(overrides = {}) {
  return {
    envPath: '.env',
    examplePath: '.env.example',
    missing: [],
    unused: [],
    empty: [],
    secrets: [],
    gitIssues: [],
    strict: false,
    envExists: true,
    exampleExists: true,
    ...overrides,
  };
}

describe('summarize', () => {
  it('is ok when clean', () => {
    const s = summarize(base());
    assert.equal(s.ok, true);
    assert.equal(s.errorCount, 0);
  });

  it('treats missing keys as errors', () => {
    const s = summarize(base({ missing: ['API_KEY'] }));
    assert.equal(s.ok, false);
    assert.ok(s.errors.some((e) => e.includes('API_KEY')));
  });

  it('treats unused as warnings unless strict', () => {
    const soft = summarize(base({ unused: ['EXTRA'] }));
    assert.equal(soft.ok, true);
    assert.equal(soft.warningCount, 1);

    const hard = summarize(base({ unused: ['EXTRA'], strict: true }));
    assert.equal(hard.ok, false);
    assert.equal(hard.errorCount, 1);
  });

  it('flags secrets and git issues as errors', () => {
    const s = summarize(
      base({
        secrets: [{ key: 'K', reason: 'JWT', valuePreview: '****' }],
        gitIssues: [{ type: 'tracked', severity: 'error', file: '.env', message: '.env is tracked' }],
      })
    );
    assert.equal(s.ok, false);
    assert.ok(s.errorCount >= 2);
  });
});

describe('formatReport / formatJson', () => {
  it('formats a passing report', () => {
    const out = formatReport(base(), { noColor: true });
    assert.match(out, /All checks passed/);
  });

  it('report header uses a plain hyphen (no em dash)', () => {
    const out = formatReport(base(), { noColor: true });
    const header = out.split('\n')[0];
    assert.equal(header.includes('\u2014'), false);
    assert.match(header, /^env-guard - \.env safety check$/);
    assert.match(out, /^env-guard - \.env safety check\nenv: \.env {2}\| {2}example: \.env\.example/m);
  });

  it('quiet mode is minimal on failure', () => {
    const out = formatReport(base({ missing: ['X'] }), { noColor: true, quiet: true });
    assert.match(out, /error/);
  });

  it('emits JSON with expected shape', () => {
    const json = JSON.parse(formatJson(base({ unused: ['Z'] })));
    assert.equal(json.ok, true);
    assert.deepEqual(json.unused, ['Z']);
    assert.equal(json.warnings.length, 1);
  });
});
