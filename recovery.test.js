// Copyright (c) 2026 sapkan. All rights reserved.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { openSave, readBundle } = require('./save');
const { profile } = require('./economy');
const { recoveryCode, readCode } = require('./identity');
const items = require('./items.json');

function file(t, name = 'save') {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'sloth-recovery-'));
  t.after(() => fs.rmSync(directory, { force: true, recursive: true }));
  return path.join(directory, name);
}

test('generator v1 golden traits, identity, and checksummed code', () => {
  const seed = '00112233445566778899aabbccddeeff';
  const dna = profile(1700, { seed });
  assert.equal(dna.slothId, 'e3082d92-1a83-889e-a489-d47843e65740');
  assert.equal(dna.name, 'Moss');
  assert.deepEqual(dna.traits, {
    calmness: 67,
    grumpiness: 94,
    sleepiness: 90,
    boujee: 63,
    clumsiness: 57,
    affection: 4,
    curiosity: 44,
    stubbornness: 95,
    playfulness: 13,
    charisma: 67,
  });
  const code = recoveryCode(dna);
  assert.equal(readCode(code).seed, seed);
  assert.equal(readCode(code).quirks, dna.quirks);
  assert.throws(() => readCode((code[0] === '7' ? '8' : '7') + code.slice(1)));
  dna.traits.calmness = 25;
  assert.deepEqual(profile(9900, dna), dna, 'A stored personality document stays authoritative');
});

test('a backup round trips, catches changed bytes, and protects the current profile', t => {
  const first = openSave(file(t), { items, now: 6000 });
  first.dispatch({ type: 'rename', name: 'Almond' });
  first.dispatch({ type: 'pet' });
  first.dispatch({ type: 'buy', itemId: 'oak-branch' });
  const download = first.bundle();
  assert.throws(() => readBundle(download.replace('Almond', 'Saffron')));
  const secondPath = file(t);
  const second = openSave(secondPath, { items, now: 6000 });
  const before = second.get();
  assert.deepEqual(second.importState(readBundle(download).state), first.get());
  const protectedFile = fs.readdirSync(path.dirname(secondPath)).find(name => name.endsWith('.sloth'));
  assert.deepEqual(
    readBundle(fs.readFileSync(path.join(path.dirname(secondPath), protectedFile), 'utf8')).state,
    before
  );
  second.restoreIdentity(recoveryCode(first.get().dna));
  assert.equal(second.get().dna.slothId, first.get().dna.slothId);
  assert.deepEqual(second.get().dna.traits, first.get().dna.traits);
  assert.deepEqual(second.get().inventory, {});
});

test('crash injection at write, fsync, rename and verify for each record', t => {
  if (process.platform === 'win32') return t.skip('Uses SIGKILL.');
  const script = `
  const [filepath,stage,target]=process.argv.slice(1);
  const store=require('./save').openSave(filepath,{now:()=>6000,fault(s,file) {
    if(s===stage && file.includes(target)) process.kill(process.pid,'SIGKILL');
  }});
  store.flush();
  `;
  for (const stage of ['write', 'fsync', 'rename', 'verify']) {
    for (const target of ['.journal', '.slot-b', '.current', '.backups']) {
      const filename = file(t);
      const original = openSave(filename, { now: 5000 });
      const state = original.dispatch({ type: 'rename', name: 'Survivor' }).save;
      const child = spawnSync(process.execPath, ['-e', script, filename, stage, target], { cwd: __dirname });
      assert.equal(child.signal, 'SIGKILL', stage + ' ' + target);
      const loaded = openSave(filename, { now: 6000 });
      assert.equal(loaded.status().readOnly, false);
      assert.deepEqual(loaded.get().dna, state.dna, stage + ' ' + target);
    }
  }
});

test('filesystem write failure does not confirm or change a care action', t => {
  let full = false;
  const filename = file(t);
  const store = openSave(filename, {
    now: 6000,
    fault(stage, name) {
      if (full && stage === 'write' && name.includes('.journal'))
        throw Object.assign(Error('No space'), { code: 'ENOSPC' });
    },
  });
  const before = store.get();
  full = true;
  assert.equal(store.dispatch({ type: 'pet' }).ok, false);
  assert.ok(store.status().issue);
  assert.deepEqual(store.get(), before);
  assert.deepEqual(openSave(filename, { now: 6000 }).get(), before);
  full = false;
  store.flush();
  assert.equal(store.status().issue, '');
});

test('clock rollback preserves journal order and future catch-up is capped', t => {
  let now = 6000;
  const filename = file(t);
  const store = openSave(filename, { now: () => now });
  const before = store.get();
  now = 3000;
  const action = store.dispatch({ type: 'pet' });
  assert.equal(action.save.updatedAt, before.updatedAt);
  now = 86400000 * 150;
  const next = openSave(filename, { now: () => now }).get();
  assert.equal(next.stats.coins, action.save.stats.coins);
  assert.ok(next.stats.energy >= 25 && next.stats.hunger < 100);
});

test('archived sloths can be restored and the switch can be undone', t => {
  const save = openSave(file(t), { now: 25000 });
  const original = save.get();
  const seedState = structuredClone(original);
  seedState.stats.coins = 3000;
  save.importState(seedState);
  const adopted = save.dispatch({ type: 'rebirth', seed: original.dna.seed, confirmed: true });
  assert.ok(adopted.ok);
  assert.equal(adopted.save.sanctuary[0].dna.slothId, original.dna.slothId);
  const back = save.dispatch({ type: 'sanctuary-restore', id: original.dna.slothId, confirmed: true });
  assert.ok(back.ok);
  assert.equal(back.save.sanctuary[0].dna.slothId, adopted.save.dna.slothId);
  assert.equal(back.save.dna.slothId, original.dna.slothId);
});

test('10,000 seeded actions reproduce the live save from journal with snapshots removed', t => {
  const filename = file(t);
  const store = openSave(filename, { now: 8000 });
  let seed = 619;
  for (let i = 0; i < 10000; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const actions = [
      { type: 'pet' },
      { type: 'groom' },
      { type: 'nap' },
      { type: 'notes', text: 'Note ' + i },
      { type: 'rename', name: 'Fern ' + (seed % 13) },
    ];
    assert.ok(store.dispatch(actions[seed % actions.length]).ok);
  }
  const expected = store.get();
  for (const suffix of ['', '.slot-b', '.current', '.backups'])
    fs.rmSync(filename + suffix, { force: true, recursive: true });
  const reopened = openSave(filename, { now: 8000 });
  assert.deepEqual(reopened.get(), expected);
});

test('legacy signed profiles migrate from the mirror and preserve prior traits and quirks', t => {
  const { createHmac } = require('node:crypto');
  const filename = file(t);
  const key = Buffer.alloc(32, 7);
  const dna = profile(1000, { seed: '42'.repeat(32) });
  const oldDna = {
    seed: dna.seed,
    traits: dna.traits,
    born: dna.born,
    generation: 1,
    score: dna.score,
    tier: dna.tier,
  };
  const old = {
    version: 1,
    updatedAt: 1000,
    dna: oldDna,
    preferences: 11,
    extra: { keep: true },
    stats: { energy: 81, hunger: 17, affection: 50, coins: 700 },
    inventory: { 'oak-branch': 1 },
    placed: [],
  };
  const signed = { ...old, checksum: createHmac('sha256', key).update(JSON.stringify(old)).digest('hex') };
  fs.writeFileSync(filename + '.key', key);
  fs.writeFileSync(filename + '.bak', JSON.stringify(signed));
  fs.writeFileSync(filename, 'invalid');
  const store = openSave(filename, { now: 1000, items });
  assert.deepEqual(JSON.parse(fs.readFileSync(filename + '.legacy', 'utf8')), signed);
  assert.equal(store.status().readOnly, false);
  assert.deepEqual(store.get().dna.traits, dna.traits);
  assert.equal(store.get().dna.quirks, 11);
  assert.deepEqual(store.get().extra, old.extra);
  assert.equal(store.get().stats.coins, 700);
  assert.equal(store.get().inventory['oak-branch'], 1);
});

test('a failure after journal rename cannot roll a saved action back on the next flush', t => {
  for (const failAt of ['rename', 'verify']) {
    const filename = file(t);
    let active = false;
    const store = openSave(filename, {
      now: 7000,
      fault(stage, name) {
        if (active && stage === failAt && name.includes('.journal')) throw Error('Transient storage error');
      },
    });
    active = true;
    const result = store.dispatch({ type: 'rename', name: 'Willow' });
    assert.equal(result.ok, true);
    assert.deepEqual(result.save, openSave(filename, { now: 7000 }).get());
    active = false;
    store.flush();
    assert.equal(openSave(filename, { now: 7000 }).get().dna.name, 'Willow');
  }
});

test('a journal record that cannot be verified stops subsequent writes', t => {
  const filename = file(t);
  let active = false;
  const store = openSave(filename, {
    now: 7000,
    fault(stage, name) {
      if (active && stage === 'rename' && name.includes('.journal')) fs.writeFileSync(name, 'broken');
    },
  });
  const before = store.get();
  active = true;
  assert.equal(store.dispatch({ type: 'pet' }).ok, false);
  assert.equal(store.status().readOnly, true);
  const files = fs.readdirSync(filename + '.journal');
  store.flush();
  assert.deepEqual(fs.readdirSync(filename + '.journal'), files);
  assert.deepEqual(openSave(filename, { now: 7000 }).get(), before);
});

test('damaged profiles stay intact even with a valid but stale legacy mirror', t => {
  const legacy = { version: 1, updatedAt: 1000, stats: { energy: 84, hunger: 6, affection: 32, coins: 2 } };
  for (const mode of ['malformed', 'modern', 'unreadable']) {
    const filename = file(t);
    if (mode === 'modern') fs.writeFileSync(filename + '.current', 'corrupt pointer');
    if (mode === 'unreadable') fs.writeFileSync(filename + '.journal', 'wrong file type');
    fs.writeFileSync(
      filename + '.bak',
      JSON.stringify(mode === 'malformed' ? { version: 1, stats: {} } : legacy)
    );
    const store = openSave(filename, { now: 2000 });
    assert.equal(store.status().readOnly, true, mode);
    assert.equal(fs.existsSync(filename), false);
  }
});

test('an invalid stored personality or Sanctuary entry cannot be silently regenerated on import', t => {
  const store = openSave(file(t), { now: 1000 });
  const original = store.get();
  const damaged = structuredClone(original);
  delete damaged.dna.traits.calmness;
  assert.throws(() => store.importState(damaged), /unsupported/);
  assert.throws(() => store.importState({ ...original, sanctuary: [damaged] }), /unsupported/);
  assert.deepEqual(store.get(), original);
});

test('rotating backups restore a profile when both snapshots and the journal are lost', t => {
  const filename = file(t);
  const store = openSave(filename, { now: 3000 });
  for (let i = 0; i < 8; i++) {
    assert.ok(store.dispatch({ type: 'notes', text: 'Entry ' + i }).ok);
    store.flush();
  }
  assert.equal(fs.readdirSync(filename + '.backups').length, 4);
  for (const suffix of ['', '.slot-b', '.current', '.journal'])
    fs.rmSync(filename + suffix, { force: true, recursive: true });
  assert.deepEqual(openSave(filename, { now: 3000 }).get(), store.get());
});

test('the newest verified backup wins when a stale snapshot is still readable', t => {
  const filename = file(t);
  const store = openSave(filename, { items, now: 6000 });
  store.dispatch({ type: 'rename', name: 'Clover' });
  const expected = store.flush();
  const pointer = JSON.parse(fs.readFileSync(filename + '.current', 'utf8'));
  const latestSlot = pointer.slot === 0 ? filename : filename + '.slot-b';
  fs.rmSync(latestSlot);
  fs.rmSync(filename + '.journal', { recursive: true });
  assert.deepEqual(openSave(filename, { items, now: 6000 }).get(), expected);
});

test('a large backup keeps the full profile and fits the import limit', t => {
  const filename = file(t);
  const store = openSave(filename, { items, now: 6000 });
  const current = store.get();
  // Large but valid after-images stress the history budget. Multibyte
  // text verifies that the export limit counts UTF-8 bytes.
  current.sanctuary = Array.from({ length: 28 }, () => ({
    ...current,
    notes: '🌿'.repeat(1400),
    sanctuary: [],
  }));
  for (const entry of current.sanctuary) delete entry.sanctuary;
  store.importState(current);
  for (let i = 0; i < 55; i++) assert.ok(store.dispatch({ type: 'notes', text: 'Entry ' + i }).ok);
  const content = store.bundle();
  const parsed = readBundle(content + '\n');
  assert.deepEqual(parsed.state, store.get());
  assert.ok(parsed.journal.length > 0 && parsed.journal.length < 55);
  assert.equal(parsed.journal.at(-1).state.notes, 'Entry 54');
  assert.ok(parsed.journal.every((record, index) => !index || record.seq > parsed.journal[index - 1].seq));
});

test('delayed notes cannot be applied to a different sloth after switching profiles', t => {
  const store = openSave(file(t), { items, now: 6000 });
  const previous = store.get();
  const current = openSave(file(t), { items, now: 6000 }).get();
  store.importState(current);
  const delayed = store.dispatch({
    type: 'notes',
    text: 'Draft for the first sloth',
    slothId: previous.dna.slothId,
  });
  assert.equal(delayed.ok, false);
  assert.equal(store.get().notes, undefined);
  assert.ok(store.dispatch({ type: 'notes', text: 'A shared moment', slothId: current.dna.slothId }).ok);
});
