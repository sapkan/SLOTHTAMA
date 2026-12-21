// Copyright (c) 2026 sapkan. All rights reserved.
'use strict';

const assert = require('node:assert/strict');
const os = require('node:os');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { createReports } = require('./problem-reports');

const endpoint = 'https://reports.invalid/v1/reports';
const accepted = () => new Response(null, { status: 202 });
const png = {
  data: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jQQgAAAAASUVORK5CYII=',
};

function fixture(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'sloth-reports-test-'));
  const services = [];
  t.after(() => {
    for (const service of services) service.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });
  return {
    directory,
    open(options = {}) {
      const service = createReports({ directory, endpoint, ...options });
      services.push(service);
      return service;
    },
  };
}

test('automatic capture starts off, diagnostics and attachments require explicit input', t => {
  const { open } = fixture(t);
  const service = open({
    diagnostics: () => ({ os: 'Linux', appVersion: '1.0.1', contentVersion: '1.0.0' }),
  });
  assert.equal(service.status().automatic, false);
  assert.equal(service.capture(new Error('Expected')), false);
  assert.equal(service.status().pending, 0);
  const simple = service.prepare({ description: 'Overlay lost focus' });
  assert.equal(simple.diagnostics, null);
  assert.equal(simple.screenshot, null);
  assert.equal(simple.backup, null);
  const reviewed = service.prepare({
    description: 'Overlay lost focus',
    includeDiagnostics: true,
    screenshot: png,
  });
  assert.equal(reviewed.diagnostics.os, 'Linux');
  assert.equal(reviewed.appVersion, '1.0.1');
  assert.deepEqual(reviewed.screenshot, png);
});

test('manual reports queue offline and retry after restarting with the same id', async t => {
  const { directory, open } = fixture(t);
  let first;
  const original = open({
    fetchImpl: async (url, options) => {
      assert.equal(url, endpoint);
      assert.equal(options.redirect, 'error');
      first = JSON.parse(options.body);
      throw new Error('Offline');
    },
  });
  const { id } = original.submit({ description: 'The dock was clipped on a small screen' });
  assert.equal((await original.retry()).pending, 1);
  assert.match(original.status().lastError, /internet connection/);
  original.close();

  const reopened = open({
    fetchImpl: async (_url, options) => {
      assert.deepEqual(JSON.parse(options.body), first);
      return accepted();
    },
  });
  assert.equal(fs.existsSync(path.join(directory, 'queue', id + '.json')), true);
  assert.equal((await reopened.retry()).pending, 0);
  assert.equal(reopened.status().lastError, '');
});

test('opt-out persists, clears queued automatic reports and retains manual reports', async t => {
  const { open } = fixture(t);
  const service = open();
  service.setAutomatic(true);
  assert.equal(service.capture('Error at /home/alex/secret.js'), true);
  assert.equal(service.capture('Error at /home/alex/secret.js'), false);
  service.submit({ description: 'Manual report' });
  service.setAutomatic(false);
  service.close();
  const received = [];
  const reopened = open({
    fetchImpl: async (_url, options) => {
      received.push(JSON.parse(options.body));
      return accepted();
    },
  });
  assert.equal(reopened.status().automatic, false);
  await reopened.retry();
  assert.equal(received.length, 1);
  assert.equal(received[0].kind, 'manual');
});

test('preparation redacts paths, accounts and sensitive fields from both text and diagnostics', t => {
  const { open } = fixture(t);
  const user = os.userInfo().username;
  const service = open({
    diagnostics: () => ({
      os: 'Linux',
      saveIntegrity: 'verified',
      displays: [{ width: 1280, height: 800, scaleFactor: 2, serial: 'private' }],
      recentErrors: [
        'Crash at C:\\Users\\angela\\private folder\\xyz.js',
        'username=Alex token=confidential',
      ],
    }),
  });
  const report = service.prepare({
    description: `Read failed for ${user}\n('/home/alex/secret folder/key')\nnotify alex@example.org`,
    includeDiagnostics: true,
  });
  const output = JSON.stringify(report);
  for (const word of ['angela', 'secret folder', 'alex@example.org', 'confidential', 'private']) {
    assert.equal(output.toLowerCase().includes(word), false, word);
  }
  assert.match(report.description, /\[path\]/);
  assert.deepEqual(report.diagnostics.displays, [{ width: 1280, height: 800, scaleFactor: 2 }]);
  assert.equal(report.diagnostics.saveIntegrity, 'verified');
});

test('invalid endpoints and attachments fail closed without leaking paths', t => {
  const { directory, open } = fixture(t);
  const unavailable = open({ endpoint: 'http://reports.invalid' });
  assert.equal(unavailable.status().available, false);
  assert.throws(() => unavailable.submit({ description: 'Test' }), /unavailable/);

  const service = open();
  assert.throws(() => service.prepare({ description: 'Test', screenshot: { data: 'dGVzdA==' } }), /PNG/);
  assert.throws(() => service.prepare({ description: 'Test', backup: { data: 'dGVzdA==' } }), /\.sloth/);
  fs.writeFileSync(path.join(directory, 'queue'), 'not a directory');
  assert.throws(() => service.submit({ description: 'Test' }), /queue could not be read/);
});
