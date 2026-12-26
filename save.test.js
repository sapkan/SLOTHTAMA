// Copyright (c) 2026 sapkan. All rights reserved.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { openSave } = require('./save');

function testFile(t) {
  const directory = fs.mkdtempSync(path.join(process.cwd(), '.save-check-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  return path.join(directory, 'sloth-save.json');
}

test('commits valid actions, detaches snapshots, and reloads inventory', t => {
  const file = testFile(t);
  const options = { items: [{ id: 'branch', price: 20 }], now: () => 10 };
  const store = openSave(file, options);
  assert.deepEqual(openSave(file, options).get().dna, store.get().dna);
  const result = store.dispatch({ type: 'buy', itemId: 'branch' });
  assert.equal(result.ok, true);
  result.save.inventory.branch = 50;
  assert.equal(store.get().inventory.branch, 1);
  const placement = store.dispatch({ type: 'place', itemId: 'branch', x: 0.21, y: 0.73 });
  assert.equal(placement.ok, true);
  assert.match(placement.save.placed[0].id, /^[\da-f-]{36}$/);
  assert.deepEqual(openSave(file, options).get(), placement.save);
  assert.ok(fs.existsSync(file + '.journal'));
  assert.ok(fs.existsSync(file + '.current'));
});

test('startup and invalid requests preserve the saved bytes, and flush updates time', t => {
  const file = testFile(t);
  let now = 100;
  const clock = () => now;
  const first = openSave(file, { now: clock });
  first.flush();
  const original = fs.readFileSync(file, 'utf8');
  now += 3600000;
  const reopened = openSave(file, { now: clock });
  assert.ok(reopened.get().stats.hunger > first.get().stats.hunger);
  assert.deepEqual(reopened.dispatch({ type: 'move', id: 'unknown', x: 0, y: 1 }), {
    ok: false,
    error: 'That placed item could not be found.',
    save: reopened.get(),
  });
  assert.equal(fs.readFileSync(file, 'utf8'), original);
  reopened.flush();
  assert.equal(openSave(file, { now: clock }).get().lastSimTimestamp, now);
});

test('unreadable saves remain in read-only recovery without replacement', t => {
  const file = testFile(t);
  fs.writeFileSync(file, '{bad json');
  const restored = openSave(file, { now: 50 });
  assert.equal(restored.status().readOnly, true);
  assert.equal(restored.dispatch({ type: 'pet' }).ok, false);
  assert.equal(fs.readFileSync(file, 'utf8'), '{bad json');
});

test('v1 saves upgrade on first open and preserve wardrobe and rotation across restarts', t => {
  const file = testFile(t);
  const options = {
    items: [
      { id: 'branch', price: 20 },
      { id: 'felt-hat', slot: 'hat', price: 10 },
      { id: 'knit-scarf', slot: 'scarf', price: 10 },
    ],
    now: 10,
  };
  const legacy = {
    version: 1,
    updatedAt: 10,
    stats: { hunger: 12, affection: 32, energy: 64, coins: 77 },
    inventory: { branch: 2 },
    placed: [{ id: 'one', itemId: 'branch', x: 0.2, y: 0.3 }],
  };
  fs.writeFileSync(file, JSON.stringify(legacy));
  const store = openSave(file, options);
  const { dna, economy, lastSimTimestamp, ...rest } = store.get();
  assert.deepEqual(rest, {
    ...legacy,
    equipped: {},
    wellness: require('./wellness').normalize(),
    dye: 'Original',
    fur: 'Natural',
    room: 'Glade',
    looks: [],
    settings: require('./behavior').defaultSettings,
    preferences: dna.quirks,
  });
  assert.equal(lastSimTimestamp, 10);
  assert.deepEqual(openSave(file, options).get().dna, dna);
  assert.equal(economy.checkins, 0);
  for (const itemId of ['felt-hat', 'knit-scarf']) {
    assert.ok(store.dispatch({ type: 'buy', itemId }).ok);
    assert.ok(store.dispatch({ type: 'equip', itemId }).ok);
  }
  const moved = store.dispatch({ type: 'move', id: 'one', x: 0.3, y: 0.4, rotation: 22.5 });
  assert.ok(moved.ok);
  assert.deepEqual(moved.save.equipped, { hat: 'felt-hat', scarf: 'knit-scarf' });
  assert.equal(moved.save.stats.coins, 57);
  assert.deepEqual(moved.save.inventory, { branch: 2 });
  const reopened = openSave(file, options);
  assert.deepEqual(reopened.get(), moved.save);
  const bytes = fs.readFileSync(file, 'utf8');
  assert.equal(reopened.dispatch({ type: 'move', id: 'one', x: 0.8, y: 0.4, rotation: -88 }).ok, false);
  assert.equal(fs.readFileSync(file, 'utf8'), bytes);
  assert.deepEqual(reopened.get(), moved.save);
  const returned = reopened.dispatch({ type: 'unequip', slot: 'hat' });
  assert.deepEqual(returned.save.inventory, { branch: 2, 'felt-hat': 1 });
  assert.deepEqual(openSave(file, options).get(), returned.save);
});

test('a corrupted journal entry recovers from the verified snapshot', t => {
  const file = testFile(t);
  const store = openSave(file, { now: 1 });
  store.dispatch({ type: 'pet' });
  const expected = store.flush();
  const folder = file + '.journal';
  const last = path.join(folder, fs.readdirSync(folder).sort().at(-1));
  const modified = JSON.parse(fs.readFileSync(last));
  modified.state.stats.coins = 999999;
  fs.writeFileSync(last, JSON.stringify(modified));
  assert.deepEqual(openSave(file, { now: 1 }).get(), expected);
});

test('only main presence earns passive income, with fractions surviving restart', t => {
  const file = testFile(t);
  let time = 0;
  const options = { now: () => time };
  let store = openSave(file, options);
  const initial = store.get();
  assert.equal(store.dispatch({ type: 'presence', seconds: 1800 }).ok, false);
  time += 1799000;
  store.presence(1799);
  time += 7200000;
  store = openSave(file, options);
  assert.equal(store.get().stats.coins, initial.stats.coins);
  time += 1000;
  assert.equal(store.presence(1).stats.coins, initial.stats.coins + 5);
});

test('active care time survives the coin cap and restart without counting the weekend', t => {
  const file = testFile(t);
  let time = 0;
  const options = { now: () => time };
  let store = openSave(file, options);
  function active(seconds) {
    time += seconds * 1000;
    return store.presence(seconds);
  }
  active(4 * 3600);
  const before = active(8 * 3600 - 1);
  assert.equal(before.wellness.moment, null);
  assert.equal(before.economy.checkins, 8);
  time += 72 * 3600000;
  store = openSave(file, options);
  assert.deepEqual(store.get().wellness, before.wellness);
  assert.equal(active(1).wellness.moment, 'brush');
  const groomed = store.dispatch({ type: 'groom' }).save;
  assert.equal(groomed.wellness.bond, 1);
  assert.deepEqual(openSave(file, options).get().wellness, groomed.wellness);
  assert.equal(active(12 * 3600).wellness.moment, 'water');
  time += 24 * 3600000;
  assert.equal(openSave(file, options).get().wellness.moment, null);
});
