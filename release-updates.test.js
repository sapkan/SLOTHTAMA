// Copyright (c) 2026 sapkan. All rights reserved.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHash, generateKeyPairSync, sign } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { createUpdates, policyBytes } = require('./release-updates');

const keys = generateKeyPairSync('ed25519');
const publicKey = keys.publicKey.export({ format: 'pem', type: 'spki' });
const time = Date.parse('2026-06-10T00:00:00.000Z');
const feedUrl = 'https://releases.sloth.invalid/feed.json';
const bundleUrl = 'https://releases.sloth.invalid/bundle.json';

function payload(changes = {}) {
  return {
    channel: 'stable',
    issuedAt: new Date(time - 1000).toISOString(),
    expiresAt: new Date(time + 60 * 1000).toISOString(),
    rollout: 100,
    disabled: false,
    ...changes,
  };
}

function signed(policy, privateKey = keys.privateKey) {
  return { payload: policy, signature: sign(null, policyBytes(policy), privateKey).toString('base64') };
}

function fixture(t, options = {}) {
  const profilePath = fs.mkdtempSync(path.join(os.tmpdir(), 'sloth-updates-'));
  t.after(() => fs.rmSync(profilePath, { force: true, recursive: true }));
  const calls = { requests: [], ready: [], statuses: [], staged: [] };
  const configuration = { publicKey, feedUrl, channel: 'stable' };
  const contentOffer = { version: '1.1.0', url: bundleUrl };
  let feed = signed(payload({ content: contentOffer }));
  let bundle = { manifest: { contentVersion: '1.1.0' } };
  const create = (overrides = {}) => {
    const instance = createUpdates({
      configuration,
      profilePath,
      appVersion: '1.0.0',
      content: {
        select: () => ({ version: '1.0.0' }),
        stage(candidate) {
          calls.staged.push(candidate);
          return candidate.manifest.contentVersion;
        },
      },
      now: () => time,
      onStatus: state => calls.statuses.push(state),
      onContentReady: (version, metadata) => calls.ready.push({ version, ...metadata }),
      async fetchImpl(url, init) {
        calls.requests.push(url.href);
        assert.equal(init.redirect, 'error');
        assert.equal(init.credentials, 'omit');
        const response = url.href === feedUrl ? feed : bundle;
        if (response instanceof Error) throw response;
        return response instanceof Response ? response : Response.json(response);
      },
      ...options,
      ...overrides,
    });
    t.after(instance.close);
    return instance;
  };
  return {
    create,
    calls,
    profilePath,
    contentOffer,
    feed: value => {
      feed = value;
    },
    bundle: value => {
      bundle = value;
    },
  };
}

test('missing owner configuration disables all outbound requests', async t => {
  const f = fixture(t);
  const updates = f.create({ configuration: {} });
  assert.match((await updates.check()).message, /disabled/);
  assert.equal(await updates.restart(), false);
  assert.deepEqual(f.calls.requests, []);
});

test('a signed next release stages the bound content once and reports its apply deadline', async t => {
  const f = fixture(t);
  const updates = f.create();
  await Promise.all([updates.check(), updates.check()]);
  assert.deepEqual(f.calls.ready, [{ version: '1.1.0', expiresAt: time + 60 * 1000 }]);
  assert.deepEqual(f.calls.requests, [feedUrl, bundleUrl]);
  await updates.check();
  assert.deepEqual(f.calls.requests, [feedUrl, bundleUrl, feedUrl]);
  assert.equal(f.calls.staged.length, 1);
});

test('a signed bundle version must match the signed feed before staging', async t => {
  const f = fixture(t);
  f.bundle({ manifest: { contentVersion: '1.0.1' } });
  const status = await f.create().check();
  assert.match(status.message, /could not be prepared/);
  assert.deepEqual(f.calls.staged, []);
});

test('an interrupted response with valid JSON must still match its announced size', async t => {
  const f = fixture(t);
  const body = JSON.stringify({ manifest: { contentVersion: '1.1.0' } });
  f.bundle(new Response(body, { headers: { 'content-length': String(Buffer.byteLength(body) + 10) } }));
  assert.match((await f.create().check()).message, /could not be prepared/);
  assert.deepEqual(f.calls.staged, []);
});

test('wrong signatures and changed policies block network staging', async t => {
  const f = fixture(t);
  const wrong = generateKeyPairSync('ed25519');
  const updates = f.create();
  f.feed(signed(payload({ content: f.contentOffer }), wrong.privateKey));
  assert.match((await updates.check()).message, /unavailable/);
  const changed = signed(payload({ content: f.contentOffer }));
  changed.payload.rollout = 1;
  f.feed(changed);
  assert.match((await updates.check()).message, /unavailable/);
  assert.deepEqual(f.calls.requests, [feedUrl, feedUrl]);
});

test('rollout, content flag, and kill switch gate delivery and invalidate staging', async t => {
  const f = fixture(t);
  const updates = f.create();
  f.feed(signed(payload({ rollout: 0, content: f.contentOffer })));
  assert.match((await updates.check()).message, /stages/);
  assert.deepEqual(f.calls.requests, [feedUrl]);

  f.feed(signed(payload({ issuedAt: new Date(time - 800).toISOString(), content: f.contentOffer })));
  await updates.check();
  assert.equal(f.calls.staged.length, 1);
  f.feed(
    signed(
      payload({
        issuedAt: new Date(time - 600).toISOString(),
        flags: { content: false },
        content: f.contentOffer,
      })
    )
  );
  await updates.check();
  assert.equal(
    f.calls.statuses.some(state => state.invalidateContent),
    true
  );

  f.feed(
    signed(payload({ issuedAt: new Date(time - 400).toISOString(), disabled: true, content: f.contentOffer }))
  );
  assert.match((await updates.check()).message, /paused updates/);
  assert.equal(f.calls.requests.filter(url => url === bundleUrl).length, 1);
});

test('beta releases stay in beta and old signed offers cannot undo a newer policy across restarts', async t => {
  const f = fixture(t);
  const previous = signed(payload({ content: f.contentOffer }));
  f.feed(signed(payload({ issuedAt: new Date(time - 100).toISOString(), disabled: true })));
  await f.create().check();
  f.feed(previous);
  assert.match((await f.create().check()).message, /unavailable/);
  assert.deepEqual(f.calls.requests, [feedUrl, feedUrl]);

  f.feed(signed(payload({ channel: 'beta', content: { ...f.contentOffer, version: '1.1.0-beta.1' } })));
  f.bundle({ manifest: { contentVersion: '1.1.0-beta.1' } });
  await f.create().check();
  assert.equal(f.calls.staged.length, 0);
  await f.create({ configuration: { publicKey, feedUrl, channel: 'beta' } }).check();
  assert.equal(f.calls.staged.length, 1);
});

test('a critical minimum explains why the installed shell needs to be updated', async t => {
  const f = fixture(t);
  const minimumShellVersion = '1.0.1';
  const minimumReason = 'Update to receive the critical security fix.';
  f.feed(
    signed(
      payload({ minimumShellVersion, minimumReason, minimumSeverity: 'critical', content: f.contentOffer })
    )
  );
  const result = await f.create().check();
  assert.deepEqual(result.minimum, { version: minimumShellVersion, reason: minimumReason });
  assert.deepEqual(f.calls.staged, []);
});

test('content must stay on the HTTPS origin and bounded streams must finish', async t => {
  const f = fixture(t);
  const updates = f.create();
  f.feed(signed(payload({ content: { ...f.contentOffer, url: 'https://other.invalid/content.json' } })));
  assert.match((await updates.check()).message, /could not be prepared/);
  assert.deepEqual(f.calls.requests, [feedUrl]);

  f.feed(signed(payload({ issuedAt: new Date(time - 500).toISOString(), content: f.contentOffer })));
  f.bundle(new Response('', { headers: { 'content-length': '104857600' } }));
  assert.match((await updates.check()).message, /could not be prepared/);
  f.bundle(
    new Response(
      new ReadableStream({
        pull(stream) {
          stream.error(new Error('connection interrupted'));
        },
      })
    )
  );
  assert.match((await updates.check()).message, /could not be prepared/);
  f.feed(new Error('offline'));
  assert.match((await updates.check()).message, /unavailable/);
  assert.deepEqual(f.calls.staged, []);
});

test('unwritable update storage prevents any candidate from being staged', async t => {
  const f = fixture(t);
  const file = path.join(f.profilePath, 'not-a-directory');
  fs.writeFileSync(file, 'fixture');
  assert.match((await f.create({ profilePath: file }).check()).message, /unavailable/);
  assert.deepEqual(f.calls.requests, [feedUrl]);
  assert.deepEqual(f.calls.staged, []);
});

function shellFixture(t, platform = 'win32') {
  const f = fixture(t);
  const suffix = { win32: 'exe', darwin: 'zip', linux: 'AppImage' }[platform];
  const fileName = 'Slothy-Installer.' + suffix;
  const file = path.join(f.profilePath, fileName);
  const bytes = Buffer.from('signed release installer fixture');
  fs.writeFileSync(file, bytes);
  const offer = { version: '1.1.0', sha256: createHash('sha256').update(bytes).digest('hex'), fileName };
  f.feed(signed(payload({ shell: offer })));
  const autoUpdater = new EventEmitter();
  const calls = { check: 0, download: 0, restart: 0, signature: 0 };
  Object.assign(autoUpdater, {
    configOnDisk: {
      value: Promise.resolve({
        provider: 'github',
        owner: 'sapkan',
        repo: 'SLOTHTAMA',
        publisherName: 'Fixture',
      }),
    },
    async checkForUpdates() {
      calls.check++;
      return {
        isUpdateAvailable: true,
        updateInfo: { version: offer.version, files: [{ url: fileName, size: bytes.length }] },
      };
    },
    async downloadUpdate() {
      calls.download++;
      if (platform === 'darwin') {
        this.emit('update-downloaded', { version: offer.version, downloadedFile: file });
        return [];
      }
      return [file];
    },
    async verifyUpdateCodeSignature(publishers) {
      calls.signature++;
      assert.deepEqual(publishers, ['Fixture']);
      return null;
    },
    quitAndInstall() {
      calls.restart++;
    },
  });
  const create = overrides =>
    f.create({
      configuration: { publicKey, feedUrl, channel: 'stable', shellUpdates: true },
      autoUpdater,
      isPackaged: true,
      platform,
      execPath: file,
      ...overrides,
    });
  return { f, create, file, offer, autoUpdater, calls };
}

for (const platform of ['win32', 'darwin', 'linux']) {
  test(`${platform} installer is independently bound to the signed feed before restart`, async t => {
    const s = shellFixture(t, platform);
    const updates = s.create();
    assert.equal(s.autoUpdater.autoInstallOnAppQuit, false);
    assert.equal((await updates.check()).shellReady, true);
    assert.equal(await updates.restart(), true);
    assert.deepEqual(s.calls, { check: 1, download: 1, restart: 1, signature: platform === 'win32' ? 1 : 0 });
  });
}

test('Windows publisher metadata and the matching platform offer are mandatory', async t => {
  const s = shellFixture(t);
  s.autoUpdater.configOnDisk = {
    value: Promise.resolve({ provider: 'github', owner: 'sapkan', repo: 'SLOTHTAMA' }),
  };
  const updates = s.create();
  assert.equal((await updates.check()).shellReady, false);
  assert.equal(s.calls.download, 0);
  assert.equal(await updates.restart(), false);
});

test('a stale metadata version or changed installer cannot be installed', async t => {
  const s = shellFixture(t, 'linux');
  const updates = s.create();
  const realCheck = s.autoUpdater.checkForUpdates;
  s.autoUpdater.checkForUpdates = async () => {
    const result = await realCheck.call(s.autoUpdater);
    result.updateInfo.version = '2.0.0';
    return result;
  };
  assert.equal((await updates.check()).shellReady, false);
  assert.equal(s.calls.download, 0);

  s.autoUpdater.checkForUpdates = realCheck;
  assert.equal((await updates.check()).shellReady, true);
  fs.appendFileSync(s.file, 'changed');
  assert.equal(await updates.restart(), false);
  assert.equal(s.calls.restart, 0);
});
