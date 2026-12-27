'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  isPlaceholder,
  inspectSecretValue,
  findSecretsInExample,
} = require('../lib/secrets');
const {
  fakeStripeLive,
  fakeOpenAiStyle,
  fakeGitHubPat,
  fakeGitHubOauth,
  fakeAwsKey,
  fakeSlackBot,
  fakeSlackUser,
  fakeJwt,
  fakePrivateKey,
} = require('./fake-secrets');

describe('isPlaceholder', () => {
  const placeholders = [
    '',
    'your_key_here',
    'your-api-key-here',
    'changeme',
    'change_me',
    'example',
    'xxx',
    'XXXX',
    '<API_KEY>',
    '[TOKEN]',
    '{SECRET}',
    'TODO',
    'todo',
    'true',
    'false',
    '1',
    '0',
    '3000',
    'http://localhost:3000',
    'postgres://user:pass@localhost:5432/db',
    'https://example.com/callback',
  ];

  for (const value of placeholders) {
    it(`treats "${value}" as placeholder`, () => {
      assert.equal(isPlaceholder(value), true);
    });
  }
});

describe('inspectSecretValue — true positives', () => {
  const cases = [
    ['STRIPE', fakeStripeLive(), 'Stripe live key'],
    ['OPENAI', fakeOpenAiStyle(), 'Stripe / OpenAI-style secret'],
    ['GH', fakeGitHubPat(), 'GitHub PAT'],
    ['GHO', fakeGitHubOauth(), 'GitHub OAuth token'],
    ['AWS', fakeAwsKey(), 'AWS access key'],
    ['SLACK', fakeSlackBot(), 'Slack bot token'],
    ['SLACK_USER', fakeSlackUser(), 'Slack user token'],
    ['JWT', fakeJwt(), 'JWT'],
    ['KEY', fakePrivateKey(), 'Private key block'],
    [
      'DATABASE_URL',
      'postgres://app:SuperSecretPassw0rd!@db.example.com:5432/prod',
      'database URL',
    ],
  ];

  for (const [key, value, expectReason] of cases) {
    it(`detects ${expectReason}`, () => {
      const result = inspectSecretValue(key, value);
      assert.equal(result.secret, true, `expected secret for ${value}`);
      assert.match(result.reason, new RegExp(expectReason.split(' ')[0], 'i'));
    });
  }

  it('detects high-entropy token in secret-like key', () => {
    const token = 'a8f3c9e2b1d04765a9c8e7f6b5d4a3c2e1f0b9a8c7d6e5f4';
    const result = inspectSecretValue('API_SECRET', token);
    assert.equal(result.secret, true);
  });
});

describe('inspectSecretValue — false negatives (placeholders)', () => {
  const safe = [
    ['API_KEY', 'your_key_here'],
    ['API_KEY', 'changeme'],
    ['API_KEY', 'xxx'],
    ['API_KEY', '<SECRET>'],
    ['API_KEY', 'TODO'],
    ['API_KEY', ''],
    ['DEBUG', 'true'],
    ['PORT', '8080'],
    ['URL', 'http://localhost:3000'],
    ['DATABASE_URL', 'postgres://user:password@localhost:5432/mydb'],
    ['CALLBACK', 'https://example.com/oauth'],
    ['NAME', 'example'],
  ];

  for (const [key, value] of safe) {
    it(`does not flag ${key}=${JSON.stringify(value)}`, () => {
      const result = inspectSecretValue(key, value);
      assert.equal(result.secret, false);
    });
  }
});

describe('findSecretsInExample', () => {
  it('returns sorted findings', () => {
    const findings = findSecretsInExample({
      Z_KEY: fakeStripeLive(),
      A_KEY: 'your_key_here',
      M_KEY: fakeGitHubPat(),
    });
    assert.equal(findings.length, 2);
    assert.equal(findings[0].key, 'M_KEY');
    assert.equal(findings[1].key, 'Z_KEY');
    assert.ok(findings[0].valuePreview.includes('…'));
  });
});
