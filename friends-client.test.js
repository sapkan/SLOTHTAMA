// Copyright (c) 2026 sapkan. All rights reserved.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { client } = require('./friends-client');
const { redact } = require('./friends-redact');

const HEX = /^[a-f0-9]{64}$/;
const digest = value => createHash('sha256').update(value).digest('hex');
function tmp() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'friends-'));
}
function vault({ available = true, backend = 'gnome_libsecret' } = {}) {
  return {
    isEncryptionAvailable: () => available,
    getSelectedStorageBackend: () => backend,
    encryptString(value) {
      return Buffer.from('os:' + value);
    },
    decryptString(buf) {
      const text = Buffer.from(buf).toString();
      if (!text.startsWith('os:')) throw Error('locked');
      return text.slice(3);
    },
  };
}
function profile() {
  return { dna: { name: 'Pip' }, equipped: { hat: 'tide-cap' }, fur: 'Honey', dye: 'Rose' };
}
function transport(secretHolder) {
  return async (_url, init) => {
    secretHolder.authorization = init.headers.Authorization;
    secretHolder.body = JSON.parse(init.body);
    return {
      ok: true,
      status: 200,
      json: async () => ({ code: 'A2XKW6VKQR', now: 1, people: [] }),
    };
  };
}

test('stores the install credential as OS-encrypted cipher, never a plaintext hex file', async () => {
  const dir = tmp();
  const file = path.join(dir, 'friends.json');
  const seen = {};
  const social = client(file, vault(), profile, transport(seen));
  const state = await social.request({ op: 'enable' });
  assert.equal(state.enabled, true);
  assert.equal(redact(seen.authorization), 'Bearer [redacted]');
  assert.equal(seen.authorization.length, 71);
  const stored = JSON.parse(fs.readFileSync(file, 'utf8'));
  const backup = JSON.parse(fs.readFileSync(file + '.key', 'utf8'));
  assert.equal(stored.key.local, undefined);
  assert.equal(backup.local, undefined);
  assert.equal(typeof stored.key.cipher, 'string');
  assert.equal(backup.cipher, stored.key.cipher);
  assert.doesNotMatch(fs.readFileSync(file, 'utf8'), HEX);
  assert.doesNotMatch(fs.readFileSync(file + '.key', 'utf8'), HEX);
  assert.match(Buffer.from(stored.key.cipher, 'base64').toString(), /^os:[a-f0-9]{64}$/);
});

test('refuses Friends when the OS keystore is unavailable and writes no credential file', async () => {
  const dir = tmp();
  const file = path.join(dir, 'friends.json');
  const social = client(file, vault({ available: false, backend: 'basic_text' }), profile, async () => {
    throw Error('network must not run');
  });
  const state = await social.request({ op: 'enable' });
  assert.equal(state.enabled, false);
  assert.match(state.error, /OS keystore/);
  assert.equal(fs.existsSync(file), false);
  assert.equal(fs.existsSync(file + '.key'), false);
});

test('Windows and macOS vaults without a Linux backend still encrypt', async () => {
  const dir = tmp();
  const file = path.join(dir, 'friends.json');
  const seen = {};
  const windowsVault = {
    isEncryptionAvailable: () => true,
    encryptString(value) {
      return Buffer.from('dpapi:' + value);
    },
    decryptString(buf) {
      return Buffer.from(buf).toString().slice(6);
    },
  };
  const social = client(file, windowsVault, profile, transport(seen));
  assert.equal((await social.request({ op: 'enable' })).enabled, true);
  assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).key.local, undefined);
  assert.doesNotMatch(fs.readFileSync(file, 'utf8'), HEX);
});

test('migrates a leftover plaintext key into the OS keystore and strips it from disk', async () => {
  const dir = tmp();
  const file = path.join(dir, 'friends.json');
  const leftover = 'ab'.repeat(32);
  fs.writeFileSync(file, JSON.stringify({ enabled: true, notes: {}, key: { local: leftover } }) + '\n');
  fs.writeFileSync(file + '.key', JSON.stringify({ local: leftover }) + '\n');
  const seen = {};
  const social = client(file, vault({ backend: 'kwallet6' }), profile, transport(seen));
  const state = await social.request({ op: 'sync' });
  assert.equal(state.enabled, true);
  assert.equal(redact(seen.authorization), 'Bearer [redacted]');
  assert.equal(digest(seen.authorization), digest('Bearer ' + leftover));
  const stored = JSON.parse(fs.readFileSync(file, 'utf8'));
  const backup = JSON.parse(fs.readFileSync(file + '.key', 'utf8'));
  assert.equal(stored.key.local, undefined);
  assert.equal(backup.local, undefined);
  assert.doesNotMatch(fs.readFileSync(file, 'utf8'), HEX);
  assert.doesNotMatch(fs.readFileSync(file + '.key', 'utf8'), HEX);
});

test('turning Friends off retries D1 deletion until the API accepts it', async () => {
  const dir = tmp();
  const file = path.join(dir, 'friends.json');
  let attempts = 0;
  const social = client(file, vault(), profile, async (_url, init) => {
    const body = JSON.parse(init.body);
    if (body.op === 'off') {
      attempts += 1;
      if (attempts === 1)
        return { ok: false, status: 503, json: async () => ({ error: 'Friends unavailable' }) };
      return { ok: true, status: 200, json: async () => ({ off: true }) };
    }
    return { ok: true, status: 200, json: async () => ({ code: 'A2XKW6VKQR', now: 1, people: [] }) };
  });
  await social.request({ op: 'enable' });
  const off = await social.request({ op: 'off' });
  assert.equal(off.enabled, false);
  assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).pendingOff, true);
  await social.request({ op: 'sync' });
  assert.equal(attempts, 2);
  assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).pendingOff, undefined);
});
