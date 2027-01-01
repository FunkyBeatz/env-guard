'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  isPlaceholder,
  isMaskedSecretValue,
  isFilesystemPath,
  inspectSecretValue,
  findSecretsInExample,
  looksLikeHighEntropyToken,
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

describe('masked / repeated-character placeholders', () => {
  const masked = [
    'sk_live_xxxxxxxxxxxxxxxx',
    'sk_live_XXXXXXXXXXXXXXXX',
    'ghp_' + 'x'.repeat(36),
    'ghp_' + '*'.repeat(36),
    'gho_' + '0'.repeat(36),
    'AKIA' + '0'.repeat(16),
    'AKIA' + 'X'.repeat(16),
    'sk-' + 'x'.repeat(20),
    'xoxb-' + '0'.repeat(20),
  ];

  for (const value of masked) {
    it(`treats masked value as placeholder: ${value.slice(0, 24)}…`, () => {
      assert.equal(isMaskedSecretValue(value), true);
      assert.equal(isPlaceholder(value), true);
      assert.equal(inspectSecretValue('SECRET', value).secret, false);
    });
  }

  it('still detects mixed-character real-looking secrets', () => {
    assert.equal(isMaskedSecretValue(fakeStripeLive()), false);
    assert.equal(inspectSecretValue('STRIPE', fakeStripeLive()).secret, true);
    assert.equal(inspectSecretValue('GH', fakeGitHubPat()).secret, true);
    assert.equal(inspectSecretValue('AWS', fakeAwsKey()).secret, true);
  });
});

describe('filesystem paths are not secrets', () => {
  const paths = [
    '/usr/local/share/application/config/settings.json',
    '/etc/app/secrets/config.yaml',
    './config/settings.json',
    '../shared/config/app.json',
    '~/config/settings.json',
    'C:/Users/app/local/share/config/settings.json',
    'C:\\Users\\app\\local\\share\\config\\settings.json',
    'usr/local/share/application/config/settings.json',
  ];

  for (const value of paths) {
    it(`does not flag path ${value}`, () => {
      assert.equal(isFilesystemPath(value), true, `expected path: ${value}`);
      assert.equal(looksLikeHighEntropyToken(value), false);
      assert.equal(inspectSecretValue('CONFIG_PATH', value).secret, false);
      assert.equal(inspectSecretValue('API_SECRET', value).secret, false);
    });
  }

  it('does not treat URLs as filesystem paths', () => {
    assert.equal(isFilesystemPath('https://example.com/a/b/c.json'), false);
    assert.equal(isFilesystemPath('postgres://u:p@localhost/db'), false);
  });

  it('does not treat localhost URLs as secrets', () => {
    assert.equal(inspectSecretValue('URL', 'http://localhost:3000').secret, false);
    assert.equal(
      inspectSecretValue('DATABASE_URL', 'postgres://user:password@localhost:5432/mydb').secret,
      false
    );
  });
});

describe('base64 / high-entropy tokens with / or +', () => {
  // Crafted standard-base64-looking secret that includes both `/` and `+`
  // (random bytes often omit those alphabet chars; keep the fixture deterministic).
  const base64WithSlash =
    'k8/Qm2+Vx9Lp4Zs7Yc1Rd0Tg3Wh6Uj5Nk2Bm8Fa4Xe9Pc7Hs1=';

  it('builds a fixture that contains / or +', () => {
    assert.ok(base64WithSlash.includes('/'), base64WithSlash);
    assert.ok(base64WithSlash.includes('+'), base64WithSlash);
    assert.equal(isFilesystemPath(base64WithSlash), false);
  });

  it('flags a realistic base64 secret containing /', () => {
    assert.equal(looksLikeHighEntropyToken(base64WithSlash), true);
    const result = inspectSecretValue('API_SECRET', base64WithSlash);
    assert.equal(result.secret, true, `expected secret for ${base64WithSlash}`);
  });

  it('still ignores masked placeholders that contain /', () => {
    assert.equal(inspectSecretValue('STRIPE_KEY', 'sk_live_xxxxxxxxxxxxxxxx').secret, false);
    assert.equal(inspectSecretValue('TOKEN', 'xxxx/xxxx/xxxx/xxxx/xxxx/xxxx').secret, false);
  });
});

describe('inspectSecretValue - true positives', () => {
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

describe('inspectSecretValue - false negatives (placeholders)', () => {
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
    ['STRIPE_KEY', 'sk_live_xxxxxxxxxxxxxxxx'],
    ['GH_TOKEN', 'ghp_' + '*'.repeat(36)],
    ['AWS_KEY', 'AKIA' + '0'.repeat(16)],
    ['CONFIG', '/usr/local/share/application/config/settings.json'],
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
      PATH_KEY: '/usr/local/share/application/config/settings.json',
      MASKED: 'sk_live_xxxxxxxxxxxxxxxx',
    });
    assert.equal(findings.length, 2);
    assert.equal(findings[0].key, 'M_KEY');
    assert.equal(findings[1].key, 'Z_KEY');
    assert.ok(findings[0].valuePreview.includes('…'));
  });
});
