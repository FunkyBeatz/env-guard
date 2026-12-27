'use strict';

/**
 * Build clearly-fake credential-shaped strings without embedding
 * scanner-triggering literals as contiguous constants in source.
 */

function fakeStripeLive() {
  return ['sk', 'live', '51TESTONLY00000000'].join('_');
}

function fakeOpenAiStyle() {
  return ['sk', 'test', 'abcdefghijklmnopqrstuvwx'].join('-');
}

function fakeGitHubPat() {
  return 'ghp_' + 'a'.repeat(36);
}

function fakeGitHubOauth() {
  return 'gho_' + 'b'.repeat(36);
}

function fakeAwsKey() {
  return 'AKIA' + '0'.repeat(16);
}

function fakeSlackBot() {
  return ['xoxb', '0'.repeat(12), 'TESTONLY00TEST'].join('-');
}

function fakeSlackUser() {
  return ['xoxp', '0'.repeat(12), 'TESTONLY00TEST'].join('-');
}

function fakeJwt() {
  const h = Buffer.from('{"alg":"none"}', 'utf8').toString('base64url');
  const p = Buffer.from('{"sub":"test"}', 'utf8').toString('base64url');
  const s = 'sig' + '0'.repeat(20);
  return [h, p, s].join('.');
}

function fakePrivateKey() {
  return [
    '-----BEGIN RSA PRIVATE KEY-----',
    'TESTONLY_NOT_A_REAL_KEY',
    '-----END RSA PRIVATE KEY-----',
  ].join('\n');
}

module.exports = {
  fakeStripeLive,
  fakeOpenAiStyle,
  fakeGitHubPat,
  fakeGitHubOauth,
  fakeAwsKey,
  fakeSlackBot,
  fakeSlackUser,
  fakeJwt,
  fakePrivateKey,
};
