// Copyright (c) 2026 sapkan. All rights reserved.
const test = require('node:test');
const assert = require('node:assert/strict');
const { redact } = require('./friends-redact');

const token = 'ab'.repeat(32);

test('redacts Friends install credentials from logs and test output', () => {
  const raw = {
    authorization: 'Bearer ' + token,
    body: { op: 'sync' },
    key: { local: token },
  };
  const cleaned = redact(raw);
  assert.equal(JSON.parse(cleaned).authorization, '[redacted]');
  assert.doesNotMatch(cleaned, /[a-f0-9]{64}/i);
  assert.doesNotMatch(cleaned, new RegExp(token));
  assert.equal(redact('Authorization: Bearer ' + token), 'Authorization: Bearer [redacted]');
});

test('redaction removes a Bearer token from a log line', () => {
  assert.equal(redact('log Bearer ' + token + ' end'), 'log Bearer [redacted] end');
});
