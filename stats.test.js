// Copyright (c) 2026 sapkan. All rights reserved.
const assert = require('node:assert/strict');
const test = require('node:test');
const config = require('./config');
const { advance, applyAction, initialSave, normalizeSave } = require('./stats');

const items = [{ id: 'branch', price: 30 }];
const HOUR = 3600000;

test('offline catch-up is capped and neither offline time nor ticks mint coins', () => {
  const initial = initialSave(0);
  const capped = advance(initial, config.OFFLINE_CAP_MS + 2 * HOUR);
  const limit = advance(initial, config.OFFLINE_CAP_MS);
  assert.deepEqual(capped.stats, limit.stats);
  assert.equal(capped.updatedAt, config.OFFLINE_CAP_MS + 2 * HOUR);

  let ticked = initial;
  for (let now = 30000; now <= HOUR; now += 30000) ticked = advance(ticked, now);
  assert.equal(ticked.stats.coins, initial.stats.coins);
  assert.equal(capped.stats.coins, initial.stats.coins);
  assert.ok(Math.abs(ticked.stats.hunger - (config.START_HUNGER + config.HUNGER_PER_HOUR)) < 1e-9);
});

test('social actions cap affection and feeding charges coins while reducing hunger', () => {
  const initial = initialSave(0);
  initial.stats.affection = 98;
  const petted = applyAction(initial, { type: 'pet' }, items);
  assert.equal(petted.stats.affection, 100);
  assert.equal(initial.stats.affection, 98);
  const fed = applyAction(petted, { type: 'feed' }, items);
  assert.equal(fed.stats.hunger, 0);
  assert.equal(fed.stats.coins, config.START_COINS + 15 - config.FEED_COST);
  assert.throws(() => applyAction(fed, { type: 'feed' }, items), /already full/);
});

test('purchase, placement, movement and removal retain quantities and fractional coordinates', () => {
  const initial = initialSave(0);
  const purchased = applyAction(initial, { type: 'buy', itemId: 'branch' }, items);
  assert.equal(purchased.stats.coins, initial.stats.coins - 30);
  assert.deepEqual(purchased.inventory, { branch: 1 });
  assert.throws(
    () => applyAction(purchased, { type: 'place', itemId: 'branch', x: 2, y: 0 }, items, () => 'one'),
    /work area/
  );
  const placed = applyAction(
    purchased,
    { type: 'place', itemId: 'branch', x: 0.25, y: 0.75 },
    items,
    () => 'one'
  );
  assert.deepEqual(placed.inventory, {});
  assert.deepEqual(placed.placed, [{ id: 'one', itemId: 'branch', x: 0.25, y: 0.75 }]);
  const moved = applyAction(placed, { type: 'move', id: 'one', x: 1, y: 0 }, items);
  assert.deepEqual(moved.placed, [{ id: 'one', itemId: 'branch', x: 1, y: 0 }]);
  const removed = applyAction(moved, { type: 'remove', id: 'one' }, items);
  assert.deepEqual(removed.placed, []);
  assert.deepEqual(removed.inventory, { branch: 1 });
});

test('save normalization cleans invalid data and has no shared mutable references', () => {
  const raw = {
    version: 1,
    updatedAt: 1700,
    stats: { energy: 130, hunger: -15, affection: NaN, coins: -1 },
    inventory: { branch: 2, invalid: 5 },
    placed: [
      { id: 'one', itemId: 'branch', x: 0.2, y: 0.5 },
      { id: 'one', itemId: 'branch', x: 0.1, y: 0.1 },
      { id: 'two', itemId: 'missing', x: 0.8, y: 0.5 },
      { id: 'three', itemId: 'branch', x: 4, y: 0.4 },
    ],
  };
  const result = normalizeSave(raw, 2000, items);
  assert.equal(result.updatedAt, 1700);
  assert.deepEqual(result.stats, {
    energy: 100,
    hunger: 0,
    affection: config.START_AFFECTION,
    coins: config.START_COINS,
  });
  assert.deepEqual(result.inventory, { branch: 2 });
  assert.deepEqual(result.placed, [{ id: 'one', itemId: 'branch', x: 0.2, y: 0.5 }]);
  result.placed[0].x = 0.9;
  assert.equal(raw.placed[0].x, 0.2);
});

test('wearing and swapping clothes preserves available units, other slots and coins', () => {
  const catalog = [
    ...items,
    { id: 'felt-hat', slot: 'hat', price: 10 },
    { id: 'knit-scarf', slot: 'scarf', price: 10 },
    { id: 'second-hat', slot: 'hat', price: 10 },
  ];
  const owned = initialSave(0);
  owned.inventory = { 'felt-hat': 2, 'knit-scarf': 1, 'second-hat': 1, branch: 1 };
  const hat = applyAction(owned, { type: 'equip', itemId: 'felt-hat' }, catalog);
  const dressed = applyAction(hat, { type: 'equip', itemId: 'knit-scarf' }, catalog);
  const swapped = applyAction(dressed, { type: 'equip', itemId: 'second-hat' }, catalog);
  assert.deepEqual(owned.equipped, {});
  assert.deepEqual(dressed.equipped, { hat: 'felt-hat', scarf: 'knit-scarf' });
  assert.deepEqual(swapped.equipped, { hat: 'second-hat', scarf: 'knit-scarf' });
  assert.deepEqual(swapped.inventory, { 'felt-hat': 2, branch: 1 });
  assert.throws(() => applyAction(swapped, { type: 'equip', itemId: 'branch' }, catalog));
  assert.throws(() => applyAction(swapped, { type: 'unequip', slot: '__proto__' }, catalog));
  assert.throws(() => applyAction(hat, { type: 'equip', itemId: 'felt-hat' }, catalog));
  assert.throws(() => applyAction(initialSave(0), { type: 'equip', itemId: 'felt-hat' }, catalog));
  assert.throws(
    () =>
      applyAction(
        owned,
        { type: 'place', itemId: 'felt-hat', x: 0.5, y: 0.5 },
        catalog,
        () => 'hat-placement'
      ),
    /Wear/
  );
  const bare = applyAction(
    applyAction(swapped, { type: 'unequip', slot: 'hat' }, catalog),
    { type: 'unequip', slot: 'scarf' },
    catalog
  );
  assert.deepEqual(bare, owned);
  assert.throws(() => applyAction(bare, { type: 'unequip', slot: 'scarf' }, catalog));
});

test('rotation accepts both limits, removes zero, and rejects malformed actions', () => {
  const owned = initialSave(0);
  owned.inventory.branch = 1;
  const place = { type: 'place', itemId: 'branch', x: 0.2, y: 0.6, rotation: -45 };
  const placed = applyAction(owned, place, items, () => 'one');
  assert.equal(placed.placed[0].rotation, -45);
  const move = { type: 'move', id: 'one', x: 0.8, y: 0.6, rotation: 45 };
  const moved = applyAction(placed, move, items);
  assert.equal(moved.placed[0].rotation, 45);
  const reset = applyAction(moved, { ...move, rotation: 0 }, items);
  assert.deepEqual(reset.placed, [{ id: 'one', itemId: 'branch', x: 0.8, y: 0.6 }]);
  for (const rotation of [null, NaN, '45', Infinity, 46, -45.1]) {
    assert.throws(() => applyAction(owned, { ...place, rotation }, items, () => 'one'), /rotation/);
    assert.throws(() => applyAction(placed, { ...move, rotation }, items), /rotation/);
  }
  assert.equal(placed.placed[0].rotation, -45);
});

test('malformed equipment and invalid angles do not erase unrelated saved progress', () => {
  const catalog = [...items, { id: 'felt-hat', slot: 'hat', price: 10 }];
  const raw = initialSave(0);
  raw.equipped = { hat: 'felt-hat', scarf: 'felt-hat', coat: 'branch' };
  raw.placed = [
    { id: 'one', itemId: 'branch', x: 0.3, y: 0.4, rotation: 90 },
    { id: 'two', itemId: 'felt-hat', x: 0.5, y: 0.5 },
  ];
  const normalized = normalizeSave(raw, 10, catalog);
  assert.deepEqual(normalized.equipped, { hat: 'felt-hat' });
  assert.deepEqual(normalized.placed, [{ id: 'one', itemId: 'branch', x: 0.3, y: 0.4 }]);
  assert.deepEqual(normalized.stats, raw.stats);
});

test('v1 settings, quirk identity and live drives persist with validation', () => {
  const animal = initialSave(201);
  const patch = { personality: 'Shy', baby: false, weather: 'rain', sound: true, weekly: true };
  const configured = applyAction(animal, { type: 'settings', settings: patch }, items);
  const active = applyAction(configured, { type: 'drives', energy: 0.67, affection: 0.55 }, items);
  const loaded = normalizeSave(active, 303, items);
  assert.deepEqual(loaded, active);
  assert.equal(loaded.stats.energy, 67);
  assert.equal(loaded.preferences, animal.preferences);
  assert.equal(animal.settings.personality, 'Curious');
  assert.throws(() =>
    applyAction(active, { type: 'settings', settings: { personality: '__proto__' } }, items)
  );
  assert.throws(() => applyAction(active, { type: 'drives', energy: Infinity, affection: 0.5 }, items));
});

test('duplicate purchases are atomic and flipped items round-trip in a v1 save', () => {
  const save = initialSave(0);
  const copy = { type: 'place', itemId: 'branch', x: 0.5, y: 0.7, flipped: true, buyFor: 30 };
  const next = applyAction(save, copy, items, () => 'dup');
  assert.equal(next.stats.coins, 30);
  assert.deepEqual(normalizeSave(next, 0, items).placed, next.placed);
  assert.equal(next.placed[0].flipped, true);
  assert.throws(() => applyAction(next, { ...copy, buyFor: 1 }, items, () => 'dup2'), /price/);
  assert.throws(() => applyAction(next, { ...copy, restoreId: 'dup' }, items), /unique/);
  assert.throws(() => applyAction(next, { ...copy, flipped: 'yes' }, items), /flip/);
  assert.equal(next.stats.coins, 30);
  assert.equal(next.placed.length, 1);
});

test('all wardrobe slots can be worn simultaneously and survive a reload', () => {
  const slots = ['hat', 'scarf', 'eyes', 'held', 'aura', 'outfit', 'pants', 'shoes'];
  const catalog = slots.map(slot => ({ id: 'test-' + slot, slot, price: 1 }));
  let save = initialSave(0);
  for (const { id } of catalog) {
    save = applyAction(save, { type: 'buy', itemId: id }, catalog);
    save = applyAction(save, { type: 'equip', itemId: id }, catalog);
  }
  assert.deepEqual(Object.keys(save.equipped), slots);
  assert.deepEqual(normalizeSave(save, 100, catalog), save);
  for (const slot of slots) save = applyAction(save, { type: 'unequip', slot }, catalog);
  assert.equal(Object.keys(save.inventory).length, slots.length);
});

test('saved looks round-trip and random outfits never spend or duplicate clothes', () => {
  const catalog = require('./items.json');
  let save = initialSave(0);
  save.inventory = { 'garden-cargos': 1, 'trail-boots': 1 };
  const act = action => {
    save = applyAction(save, action, catalog);
  };
  act({ type: 'equip', itemId: 'garden-cargos' });
  act({ type: 'equip', itemId: 'trail-boots' });
  act({ type: 'appearance', room: 'Seaside' });
  act({ type: 'appearance', fur: 'Honey' });
  act({ type: 'dye', color: 'Ocean' });
  act({ type: 'save-look', name: 'Beach walk' });
  const original = structuredClone(save);
  for (let i = 0; i < 25; i++) {
    act({ type: 'randomize' });
    assert.equal(save.stats.coins, original.stats.coins);
    for (const item of catalog.filter(item => item.slot)) {
      const copies = (save.inventory[item.id] || 0) + Number(save.equipped[item.slot] === item.id);
      assert.ok(copies <= 1);
      if (item.price) assert.equal(copies, Number(original.equipped[item.slot] === item.id));
    }
  }
  save = normalizeSave(save, 0, catalog);
  act({ type: 'wear-look', name: 'Beach walk' });
  assert.deepEqual(save.equipped, original.equipped);
  assert.equal(save.dye, 'Ocean');
  assert.equal(save.fur, 'Honey');
  assert.equal(save.room, 'Seaside');
  assert.throws(() => act({ type: 'save-look', name: 'Beach walk' }));
  assert.throws(() => act({ type: 'appearance', room: 'invalid' }));
  assert.throws(() => act({ type: 'appearance', fur: 'invalid' }));
  act({ type: 'forget-look', name: 'Beach walk' });
  assert.deepEqual(save.looks, []);
  assert.deepEqual(save.equipped, original.equipped);
  const tampered = normalizeSave(
    { ...save, looks: [{ name: 'Missing', equipped: { hat: 'crown' } }] },
    0,
    catalog
  );
  assert.throws(() => applyAction(tampered, { type: 'wear-look', name: 'Missing' }, catalog));
  assert.deepEqual(tampered.equipped, original.equipped);
});

test('the free Harbor tee is collected once and all new clothes can swap, dye and reload', () => {
  const catalog = require('./items.json');
  const outfits = ['harbor', 'clover', 'cloud', 'alpine', 'sunflower', 'koi'];
  const hats = ['watch-cap', 'boater'];
  let save = initialSave(0);
  save.stats.coins = 0;
  const act = action => applyAction(save, action, catalog);
  for (const itemId of [...outfits, ...hats]) {
    const item = catalog.find(item => item.id === itemId);
    assert.equal(item.slot, hats.includes(itemId) ? 'hat' : 'outfit');
    if (itemId !== 'harbor') save.stats.coins = item.price;
    save = act({ type: 'buy', itemId });
    assert.equal(save.stats.coins, 0);
    assert.throws(() => act({ type: 'buy', itemId }), /already/);
    save = act({ type: 'equip', itemId });
    assert.throws(() => act({ type: 'buy', itemId }), /already/);
    save = act({ type: 'dye', color: 'Ocean' });
    const restored = normalizeSave(JSON.parse(JSON.stringify(save)), 100, catalog);
    assert.deepEqual(restored, save);
    assert.equal(restored.equipped[item.slot], itemId);
  }
  assert.deepEqual(save.equipped, { outfit: 'koi', hat: 'boater' });
  assert.equal(save.inventory.harbor, 1);
  assert.equal(save.inventory['watch-cap'], 1);
});

test('retiring the hammock keeps ownership and leaves saved outfits wearable', () => {
  const catalog = require('./items.json');
  const id = 'velvet-hammock';
  const raw = initialSave(0);
  raw.equipped = { habitat: id, outfit: 'harbor', aura: 'fireflies' };
  raw.looks = [{ name: 'Night', equipped: { ...raw.equipped } }];
  assert.equal(
    catalog.some(item => item.id === id),
    false
  );
  for (const keepUnavailable of [false, true]) {
    const save = normalizeSave(raw, 0, catalog, { keepUnavailable });
    assert.equal(save.inventory[id], 1);
    assert.equal(save.stats.coins, raw.stats.coins);
    assert.deepEqual(save.equipped, { outfit: 'harbor', aura: 'fireflies' });
    assert.deepEqual(save.looks[0].equipped, save.equipped);
    const again = normalizeSave(save, 0, catalog, { keepUnavailable });
    assert.equal(again.inventory[id], 1);
    assert.throws(() => applyAction(again, { type: 'buy', itemId: id }, catalog));
    assert.throws(() => applyAction(again, { type: 'equip', itemId: id }, catalog));
    const changed = applyAction(again, { type: 'unequip', slot: 'aura' }, catalog);
    const restored = applyAction(changed, { type: 'wear-look', name: 'Night' }, catalog);
    assert.deepEqual(restored.equipped, save.equipped);
    assert.equal(restored.inventory[id], 1);
  }
});
