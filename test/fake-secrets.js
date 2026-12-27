'use strict';

/**
 * Build clearly-fake credential-shaped strings without embedding
 * scanner-triggering literals as contiguous constants in source.
 *
 * Bodies intentionally use mixed alphanumeric characters so they are not
 * treated as masked/repeated-character placeholders by secret detection.
 */

function fakeStripeLive() {
  return ['sk', 'live', '51TeStOnLy9f8e7d6c5b'].join('_');
}

function fakeOpenAiStyle() {
  return ['sk', 'test', 'AbCdEfGhIjKlMnOpQrStUv'].join('-');
}

function fakeGitHubPat() {
  return 'ghp_' + 'aB1cD2eF3gH4iJ5kL6mN7oP8qR9sT0uV1w';
}

function fakeGitHubOauth() {
  return 'gho_' + 'Zy9xWv8uTs7rQp6oNm5lKj4iHg3fEd2cBa';
}

function fakeAwsKey() {
  return 'AKIA' + 'T3ST0NLYK3Y9F8E7';
}

function fakeSlackBot() {
  return ['xoxb', '1357924680', 'AbCdEfGhIjKlMn'].join('-');
}

function fakeSlackUser() {
  return ['xoxp', '2468013579', 'ZyXwVuTsRqPoNm'].join('-');
}

function fakeJwt() {
  const h = Buffer.from('{"alg":"none"}', 'utf8').toString('base64url');
  const p = Buffer.from('{"sub":"test"}', 'utf8').toString('base64url');
  const s = 'sIg' + 'Ab1Cd2Ef3Gh4Ij5Kl6';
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
