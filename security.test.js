// Copyright (c) 2026 sapkan. All rights reserved.
const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const {
  validateFriendsInput,
  validateDispatch,
  validateUpdate,
  validateRecovery,
  validateReport,
} = require('./friends-ipc');
const { siteHeaders } = require('./tools/site-headers.cjs');
const { redact } = require('./friends-redact');

test('IPC friends handler rejects malformed input', () => {
  assert.equal(validateFriendsInput(null).error, 'Request unavailable.');
  assert.equal(validateFriendsInput({ op: 'sync', extra: true }).error, 'Request unavailable.');
  assert.equal(validateFriendsInput({ op: 'explode' }).error, 'Request unavailable.');
  assert.equal(validateFriendsInput({ op: 'add', code: 12 }).error, 'Check the ten characters.');
  assert.equal(validateFriendsInput({ op: 'add', code: 'A'.repeat(17) }).error, 'Check the ten characters.');
  assert.equal(
    validateFriendsInput({ op: 'note', code: 'A2XKW6VKQR', note: 'n'.repeat(81) }).error,
    'Request unavailable.'
  );
  assert.equal(validateFriendsInput({ op: 'sync' }).ok, true);
  assert.equal(validateFriendsInput({ op: 'add', code: 'A2XKW6VKQR' }).ok, true);
  assert.equal(validateDispatch({ type: 'pet' }), true);
  assert.equal(validateDispatch({ type: 1 }), false);
  assert.equal(validateDispatch(['pet']), false);
  assert.equal(validateUpdate({ type: 'explode' }), false);
  assert.equal(validateRecovery({ type: 'identity', code: 'x'.repeat(101) }), false);
  assert.equal(validateReport({ type: 'submit', description: 'n'.repeat(3001) }), false);
});

test('website headers deny framing except the sandboxed demo', () => {
  const home = siteHeaders('/');
  const demo = siteHeaders('/demo/');
  assert.match(home['Content-Security-Policy'], /frame-ancestors 'none'/);
  assert.equal(home['X-Frame-Options'], 'DENY');
  assert.match(demo['Content-Security-Policy'], /frame-ancestors 'self'/);
  assert.equal(demo['X-Frame-Options'], 'SAMEORIGIN');
  assert.equal(demo['Access-Control-Allow-Origin'], '*');
});

test('redaction removes a Bearer token from a log line', () => {
  const line = 'Authorization: Bearer ' + 'cd'.repeat(32);
  assert.equal(redact(line), 'Authorization: Bearer [redacted]');
  assert.doesNotMatch(redact(line), /[a-f0-9]{64}/);
});

test('Linux overlay hits follow the window shape', () => {
  const main = readFileSync(require.resolve('./main.js'), 'utf8');
  assert.match(main, /if \(isLinux\) return;\n {2}overlay\.win\.setIgnoreMouseEvents\(!interactive/);
  assert.match(main, /overlay\.win\.setShape\(shape\)/);
  assert.doesNotMatch(main, /setIgnoreMouseEvents\(passThrough/);
});

test('every BrowserWindow blocks navigation and new windows', () => {
  const main = readFileSync(require.resolve('./main.js'), 'utf8');
  const reports = readFileSync(require.resolve('./desktop-reports.js'), 'utf8');
  assert.match(main, /webPreferences: \{[\s\S]*?nodeIntegration: false/);
  assert.match(main, /contextIsolation: true/);
  assert.match(main, /sandbox: true/);
  assert.match(main, /webSecurity: true/);
  assert.match(main, /allowRunningInsecureContent: false/);
  assert.equal((main.match(/will-navigate/g) || []).length >= 2, true);
  assert.equal(
    (main.match(/setWindowOpenHandler\(\(\) => \(\{ action: 'deny' \}\)\)/g) || []).length >= 2,
    true
  );
  assert.match(reports, /will-navigate/);
  assert.match(reports, /action: 'deny'/);
  const html = readFileSync(require.resolve('./index.html'), 'utf8');
  assert.match(html, /default-src 'none'/);
  assert.match(html, /script-src 'self'/);
  assert.doesNotMatch(html, /unsafe-inline|unsafe-eval/);
});
