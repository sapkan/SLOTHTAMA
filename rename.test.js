// Copyright (c) 2026 sapkan. All rights reserved.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { openSave, readBundle } = require('./save');
const { normalizeReport } = require('./reporting/protocol');
const { randomUUID } = require('node:crypto');

test('pre-rename Slothy backup and Recovery Code can still be restored and reported', t => {
  const fixture = path.join(__dirname, 'tools/qa/fixtures');
  const contents = fs.readFileSync(path.join(fixture, 'pre-slothy.sloth'), 'utf8');
  const old = readBundle(contents).state;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'slothy-rename-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const options = { items: require('./items.json'), now: old.updatedAt };
  const file = path.join(dir, 'sloth-save.json');
  const store = openSave(file, options);
  const imported = store.importState(old);
  assert.deepEqual(imported.dna, old.dna);
  assert.deepEqual(imported.equipped, { outfit: 'harbor' });
  assert.deepEqual(openSave(file, options).get(), imported);
  const restored = store.restoreIdentity(
    fs.readFileSync(path.join(fixture, 'pre-slothy.code'), 'utf8').trim()
  );
  assert.equal(restored.dna.slothId, old.dna.slothId);
  const attachment = { data: Buffer.from(contents).toString('base64') };
  assert.deepEqual(
    normalizeReport({
      id: randomUUID(),
      kind: 'manual',
      description: 'Legacy attachment',
      backup: attachment,
    }).backup,
    attachment
  );
});
