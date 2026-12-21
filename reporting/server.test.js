// Copyright (c) 2026 sapkan. All rights reserved.
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { randomUUID } = require('node:crypto');
const { once } = require('node:events');
const { createReceiver } = require('./server');
const { review } = require('./review.cjs');
const { MAX_REQUEST } = require('./protocol');

const DAY = 24 * 60 * 60 * 1000;
function makeReport(fields = {}) {
  return {
    id: randomUUID(),
    kind: 'manual',
    description: 'Error at /home/user/private/profile\nPlace tool jitter',
    appVersion: '1.0.0',
    contentVersion: '1.1.0',
    ...fields,
  };
}

async function fixture(t, extra = {}) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'sloth-inbox-test-'));
  const receiver = createReceiver({ directory, automaticDelivery: false, ...extra });
  t.after(async () => {
    await receiver.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });
  receiver.server.listen(0, '127.0.0.1');
  await once(receiver.server, 'listening');
  const endpoint = 'http://127.0.0.1:' + receiver.server.address().port + '/v1/reports';
  const post = (report, headers = { 'content-type': 'application/json' }) =>
    fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(report),
    });
  return { directory, receiver, post };
}

test('server deduplicates retries, groups symptoms, and forwards summaries only', async t => {
  const sent = [];
  const { directory, receiver, post } = await fixture(t, {
    discordWebhook: 'https://discord.com/api/webhooks/123/fixture',
    issueRepo: 'example/repo',
    issueToken: 'configured-in-test',
    fetchImpl: async (url, options) => {
      sent.push({ url, body: JSON.parse(options.body) });
      return new Response(null, { status: 204 });
    },
  });
  const report = makeReport();
  for (const entry of [report, report, makeReport()]) assert.equal((await post(entry)).status, 202);
  assert.equal(review(directory, 'list').length, 2);
  assert.match(review(directory, 'show', report.id).description, /\[path\]/);
  assert.doesNotMatch(review(directory, 'show', report.id).description, /profile/);
  await receiver.flush();
  await receiver.flush();
  assert.equal(sent.length, 2);
  for (const item of sent) {
    const body = JSON.stringify(item.body);
    assert.match(body, /2 reports/);
    assert.match(body, /1 distinct network sources/);
    assert.match(body, /1\.0\.0.*1\.1\.0/);
    assert.doesNotMatch(body, /jitter|private\/profile/);
  }
});

test('server validates media, caps input size and rate limits requests', async t => {
  const { post } = await fixture(t);
  assert.equal((await post(makeReport(), { 'content-type': 'text/plain' })).status, 415);
  assert.equal((await post(makeReport({ kind: 'automatic', screenshot: { data: 'x' } }))).status, 400);
  assert.equal((await post(makeReport({ description: 'x'.repeat(MAX_REQUEST) }))).status, 413);
  for (let index = 0; index < 5; index++) assert.equal((await post(makeReport())).status, 202);
  assert.equal((await post(makeReport())).status, 429);
});

test('notification failures retry and the digest reports the previous UTC week', async t => {
  const sent = [];
  let failed = true;
  let clock = Date.UTC(2026, 11, 20, 12);
  const { receiver, post } = await fixture(t, {
    discordWebhook: 'https://discord.com/api/webhooks/123/fixture',
    now: () => clock,
    log: { warn() {}, error() {} },
    fetchImpl: async (_url, options) => {
      if (failed) throw new Error('Offline');
      sent.push(JSON.parse(options.body).content);
      return new Response(null, { status: 204 });
    },
  });
  await post(makeReport());
  await receiver.flush();
  failed = false;
  await receiver.flush();
  assert.equal(sent.length, 1);
  clock += DAY;
  await receiver.flush();
  await receiver.flush();
  assert.equal(sent.length, 2);
  assert.match(sent[1], /weekly digest.*2026-12-21/);
});

test('opted-in backups stay in the private inbox and expire', async t => {
  let clock = Date.UTC(2026, 11, 12);
  const sent = [];
  const { directory, receiver, post } = await fixture(t, {
    issueRepo: 'example/repo',
    issueToken: 'configured-in-test',
    now: () => clock,
    fetchImpl: async (_url, options) => {
      sent.push(options.body);
      return new Response(null, { status: 204 });
    },
  });
  const payload = JSON.stringify({
    type: 'SLOTHTAMA',
    version: 1,
    state: { private: 'treasure' },
    checksum: 'fixture',
  });
  const report = makeReport({ backup: { data: Buffer.from(payload).toString('base64') } });
  assert.equal((await post(report)).status, 202);
  assert.equal(review(directory, 'show', report.id).hasBackup, true);
  const extracted = path.join(directory, 'approved.sloth');
  review(directory, 'backup', report.id, extracted);
  assert.equal(fs.readFileSync(extracted, 'utf8'), payload);
  await receiver.flush();
  assert.doesNotMatch(sent[0], /treasure|SLOTHTAMA.*checksum/);
  clock += 31 * DAY;
  await receiver.flush();
  assert.throws(() => review(directory, 'show', report.id), /past its retention limit/);
});
