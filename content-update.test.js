// Copyright (c) 2026 sapkan. All rights reserved.
'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { generateKeyPairSync } = require('node:crypto');
const {
  openContentStore,
  createContentBundle,
  canonicalManifest,
  compareVersions,
  REQUIRED_CONTENT,
  MODEL_CONTENT,
} = require('./content-update');
const { openSave } = require('./save');

function fixture(t) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'sloth-content-qa-'));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const source = path.join(folder, 'source');
  for (const name of REQUIRED_CONTENT) {
    const file = path.join(source, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, name);
  }
  const { publicKey, privateKey } = generateKeyPairSync('ed25519'); // ephemeral test key
  const root = path.join(folder, 'versions');
  const options = { root, bundledPath: source, shellVersion: '1.0.0', publicKey };
  return {
    root,
    source,
    folder,
    publicKey,
    privateKey,
    open: extra => openContentStore({ ...options, ...extra }),
    bundle: (contentVersion = '1.0.1', extra) =>
      createContentBundle({
        source,
        contentVersion,
        minShellVersion: '1.0.0',
        maxShellVersion: '1.0.0',
        buildDate: '2026-01-01T00:00:00.000Z',
        privateKey,
        ...extra,
      }),
  };
}

test('signed content stages, activates on demand, and keeps the previous trusted copy', t => {
  const data = fixture(t);
  const store = data.open();
  assert.deepEqual(store.select(), { version: '1.0.0', path: data.source, pending: false });
  for (const version of ['1.0.1', '1.0.2', '1.0.3']) {
    const before = store.select();
    assert.equal(store.stage(JSON.stringify(data.bundle(version))), version);
    assert.deepEqual(store.select(), before);
    assert.equal(store.activate(version).pending, true);
    assert.deepEqual(store.accept(), { version, path: path.join(data.root, version), pending: false });
    assert.deepEqual(data.open().select(), store.select());
  }
  assert.equal(fs.existsSync(path.join(data.root, '1.0.1')), false);
  assert.deepEqual(fs.readdirSync(data.root).sort(), ['1.0.2', '1.0.3', 'pointer.json']);
  assert.throws(() => store.stage(data.bundle('1.0.2')), /newer/);
});

test('3D content includes the worker and mesh together and accepts older manifests without them', t => {
  const data = fixture(t);
  assert.ok(!Object.hasOwn(data.bundle().files, MODEL_CONTENT[0]));
  for (const name of MODEL_CONTENT) {
    const file = path.join(data.source, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, name);
  }
  const store = data.open();
  const complete = data.bundle();
  assert.ok(MODEL_CONTENT.every(name => Object.hasOwn(complete.files, name)));
  assert.equal(store.stage(complete), '1.0.1');
  fs.unlinkSync(path.join(data.source, 'slothy-render-worker.js'));
  assert.throws(() => data.bundle(), /incomplete desktop 3D model/);
});

test('wardrobe content travels with its textile atlas and 3D model', t => {
  const data = fixture(t);
  for (const name of [...MODEL_CONTENT, 'fashion.js']) {
    const file = path.join(data.source, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, name);
  }
  assert.throws(() => data.bundle(), /Incomplete wardrobe/);
  const sheet = 'assets/slothy3d/approved/textiles.webp';
  fs.writeFileSync(path.join(data.source, sheet), 'painted fabrics');
  const { files } = data.bundle();
  assert.ok(files['fashion.js'] && files[sheet]);
});

test('invalid signatures, hashes, versions, and paths fail before touching disk', t => {
  const data = fixture(t);
  const store = data.open();
  const signature = data.bundle();
  signature.signature = Buffer.alloc(64).toString('base64');
  assert.throws(() => store.stage(signature), /signature/);

  const badHash = data.bundle();
  badHash.files['index.html'] = Buffer.from('corrupted by transit').toString('base64');
  assert.throws(() => store.stage(badHash), /hash/);

  const extra = data.bundle();
  extra.files['main.js'] = extra.files['index.html'];
  assert.throws(() => store.stage(extra), /signed manifest/);

  const forbidden = data.bundle();
  forbidden.manifest.files['assets/audio/../fake.wav'] = 'a'.repeat(64);
  assert.throws(() => store.stage(forbidden), /disallowed/);

  const wrongShell = data.bundle('1.0.1', { minShellVersion: '1.1.0', maxShellVersion: '1.2.0' });
  assert.throws(() => store.stage(wrongShell), /incompatible/);
  assert.throws(() => store.stage(JSON.stringify(data.bundle()).slice(0, -25)), SyntaxError);
  assert.throws(() => data.open({ publicKey: null }).stage(data.bundle()), /not configured/);
  assert.equal(fs.existsSync(data.root), false);
});

test('interrupted activation rolls back on startup and refuses the rejected version', t => {
  const data = fixture(t);
  const first = data.open();
  first.activate(first.stage(data.bundle()));
  first.accept();
  first.activate(first.stage(data.bundle('1.0.2')));
  assert.equal(first.select().version, '1.0.2');

  const restarted = data.open();
  assert.equal(restarted.select().version, '1.0.1');
  assert.match(restarted.select().reason, /interrupted/);
  assert.throws(() => restarted.stage(data.bundle('1.0.2')), /rejected/);
  restarted.activate(restarted.stage(data.bundle('1.0.3')));
  assert.equal(restarted.rollback().version, '1.0.1');
  assert.match(restarted.select().reason, /rolled back/);
  const again = data.open();
  assert.equal(again.select().version, '1.0.1');
  assert.throws(() => again.stage(data.bundle('1.0.3')), /rejected/);
});

test('disk-full during staging or pointer write leaves the previous selection intact', t => {
  const data = fixture(t);
  let failingStage = 'content-write';
  const store = data.open({
    fault(step) {
      if (step === failingStage) throw Object.assign(new Error('disk full'), { code: 'ENOSPC' });
    },
  });
  const input = data.bundle();
  assert.throws(() => store.stage(input), { code: 'ENOSPC' });
  assert.deepEqual(fs.readdirSync(data.root), []);
  assert.equal(store.select().version, '1.0.0');
  failingStage = 'pointer-write';
  assert.throws(() => store.activate(store.stage(input)), { code: 'ENOSPC' });
  assert.equal(store.select().version, '1.0.0');
  assert.equal(data.open().select().version, '1.0.0');
  failingStage = null;
  assert.equal(store.activate('1.0.1').pending, true);
});

test('local corruption triggers previous-good fallback on next startup', t => {
  const data = fixture(t);
  const store = data.open();
  for (const version of ['1.0.1', '1.0.2']) {
    store.activate(store.stage(data.bundle(version)));
    store.accept();
  }
  fs.writeFileSync(path.join(data.root, '1.0.2', 'index.html'), 'damaged local asset');
  const boot = data.open();
  assert.equal(boot.select().version, '1.0.1');
  assert.match(boot.select().reason, /verified/);
  fs.writeFileSync(path.join(data.root, '1.0.1', 'additional.js'), '');
  assert.equal(data.open().select().version, '1.0.0');
});

test('the same content version cannot be republished with different bytes', t => {
  const data = fixture(t);
  const store = data.open();
  assert.equal(store.stage(data.bundle()), '1.0.1');
  fs.writeFileSync(path.join(data.source, 'items.json'), 'updated');
  assert.throws(() => store.stage(data.bundle()), /reused/);
  assert.equal(store.activate('1.0.1').pending, true);
  assert.equal(fs.readFileSync(path.join(store.select().path, 'items.json'), 'utf8'), 'items.json');
});

test('content switches never rewrite the save or its recovery journal', t => {
  const data = fixture(t);
  const saveFile = path.join(data.folder, 'save', 'sloth-save.json');
  const save = openSave(saveFile);
  const before = save.flush();
  const journal = saveFile + '.journal';
  const files = fs.readdirSync(journal);
  const initial = files.map(name => fs.readFileSync(path.join(journal, name), 'utf8'));
  const store = data.open();
  store.activate(store.stage(data.bundle()));
  store.accept();
  store.activate(store.stage(data.bundle('1.0.2')));
  store.rollback();
  assert.deepEqual(save.get(), before);
  assert.deepEqual(fs.readdirSync(journal), files);
  assert.deepEqual(
    files.map(name => fs.readFileSync(path.join(journal, name), 'utf8')),
    initial
  );
});

test('manifest serialization is stable and prereleases sort before the matching release', t => {
  const { manifest } = fixture(t).bundle();
  assert.deepEqual(
    canonicalManifest(manifest),
    canonicalManifest({
      ...manifest,
      files: Object.fromEntries(Object.entries(manifest.files).reverse()),
    })
  );
  assert.ok(compareVersions('2.1.0-beta.10', '2.1.0-beta.2') > 0);
  assert.ok(compareVersions('2.1.0-beta.10', '2.1.0') < 0);
  assert.ok(compareVersions('2.1.0', '2.0.10') > 0);
  assert.throws(() => compareVersions('1.0.0-beta.01', '1.0.0'), /prerelease/);
});

test('rollback restores trusted content even if disk fills during the health window', t => {
  const data = fixture(t);
  let full = false;
  const store = data.open({
    fault(step) {
      if (full && step === 'pointer-write') throw Object.assign(new Error('disk full'), { code: 'ENOSPC' });
    },
  });
  store.activate(store.stage(data.bundle()));
  store.accept();
  store.activate(store.stage(data.bundle('1.0.2')));
  full = true;
  assert.equal(store.rollback().version, '1.0.1');
  assert.equal(data.open().select().version, '1.0.1');
});
