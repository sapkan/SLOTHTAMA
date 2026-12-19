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
  const placement = store.dispatch({ type: 'place', itemId: 'branch', x: .21, y: .73 });
  assert.equal(placement.ok, true);
  assert.match(placement.save.placed[0].id, /^[\da-f-]{36}$/);
  assert.deepEqual(openSave(file, options).get(), placement.save);
  assert.deepEqual(fs.readdirSync(path.dirname(file)), ['sloth-save.json', 'sloth-save.json.bak', 'sloth-save.json.key']);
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
    ok: false, error: 'That placed item could not be found.', save: reopened.get(),
  });
  assert.equal(fs.readFileSync(file, 'utf8'), original);
  reopened.flush();
  assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).updatedAt, now);
});

test('recovers an unreadable JSON save when a valid action is recorded', t => {
  const file = testFile(t);
  fs.writeFileSync(file, '{bad json');
  const restored = openSave(file, { now: 50 });
  assert.ok(fs.readdirSync(path.dirname(file)).some(f => f.includes('.rejected-')));
  assert.equal(restored.dispatch({ type: 'pet' }).ok, true);
  assert.deepEqual(openSave(file, { now: 50 }).get(), restored.get());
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
    version: 1, updatedAt: 10,
    stats: { hunger: 12, affection: 32, energy: 64, coins: 77 },
    inventory: { branch: 2 },
    placed: [{ id: 'one', itemId: 'branch', x: .2, y: .3 }],
  };
  fs.writeFileSync(file, JSON.stringify(legacy));
  const store = openSave(file, options);
  const { dna, economy, ...rest } = store.get();
  assert.deepEqual(rest, { ...legacy, equipped: {}, wellness: require('./wellness').normalize(), dye: 'Original',
    settings: require('./behavior').defaultSettings, preferences: 10 });
  assert.deepEqual(openSave(file, options).get().dna, dna);
  assert.equal(economy.checkins, 0);
  for (const itemId of ['felt-hat', 'knit-scarf']) {
    assert.ok(store.dispatch({ type: 'buy', itemId }).ok);
    assert.ok(store.dispatch({ type: 'equip', itemId }).ok);
  }
  const moved = store.dispatch({ type: 'move', id: 'one', x: .3, y: .4, rotation: 22.5 });
  assert.ok(moved.ok);
  assert.deepEqual(moved.save.equipped, { hat: 'felt-hat', scarf: 'knit-scarf' });
  assert.equal(moved.save.stats.coins, 57);
  assert.deepEqual(moved.save.inventory, { branch: 2 });
  const reopened = openSave(file, options);
  assert.deepEqual(reopened.get(), moved.save);
  const bytes = fs.readFileSync(file, 'utf8');
  assert.equal(reopened.dispatch({ type: 'move', id: 'one', x: .8, y: .4, rotation: -88 }).ok, false);
  assert.equal(fs.readFileSync(file, 'utf8'), bytes);
  assert.deepEqual(reopened.get(), moved.save);
  const returned = reopened.dispatch({ type: 'unequip', slot: 'hat' });
  assert.deepEqual(returned.save.inventory, { branch: 2, 'felt-hat': 1 });
  assert.deepEqual(openSave(file, options).get(), returned.save);
});

test('edited wallet and stripped signatures restore the verified mirror', t => {
  const file = testFile(t);
  const store = openSave(file, { now: 1 });
  const expected = store.dispatch({ type: 'pet' }).save;
  const modified = JSON.parse(fs.readFileSync(file));
  modified.stats.coins = 999999;
  fs.writeFileSync(file, JSON.stringify(modified));
  assert.deepEqual(openSave(file, { now: 1 }).get(), expected);
  delete modified.checksum;
  delete modified.dna;
  delete modified.economy;
  fs.writeFileSync(file, JSON.stringify(modified));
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
