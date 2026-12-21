// Copyright (c) 2026 sapkan. All rights reserved.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { initialSave, advance, applyAction, normalizeSave } = require('./stats');
const { needs, presence, RECOVERY, INTERVAL_SECONDS, SELF_CARE_MS } = require('./wellness');
const items = require('./items.json');
const hour = 3600000;
const act = (save, tool) => applyAction(save, { type: 'tend', tool }, items);
const clear = { brush: 0, cloth: 0, water: 0, medicine: 0 };

test('a clean start, snacks and months away never generate a backlog', () => {
  const first = initialSave(0);
  assert.deepEqual(needs(first.wellness), clear);
  for (const weather of ['rain', 'sunny', 'cold', 'mild']) {
    let next = applyAction(first, { type: 'settings', settings: { weather } });
    for (let i = 1; i <= 90; i++) {
      next = advance(next, i * 24 * hour);
      assert.deepEqual(needs(next.wellness), clear);
      assert.ok(next.stats.hunger <= 55);
    }
    const fed = applyAction(next, { type: 'feed' });
    assert.deepEqual(needs(fed.wellness), clear);
    assert.equal(fed.wellness.activeSeconds, 0);
  }
});

test('at most one moment every 12 active hours, alternating coat care and drinks or rest', () => {
  const save = initialSave(0);
  assert.equal(INTERVAL_SECONDS, 12 * 3600);
  assert.equal(SELF_CARE_MS, 4 * hour);
  let now = 0;
  for (const tool of ['brush', 'water', 'cloth', 'water', 'brush', 'water', 'cloth', 'medicine', 'brush']) {
    now += 12 * hour;
    presence(save.wellness, INTERVAL_SECONDS - 1, now - 1000);
    assert.deepEqual(needs(save.wellness), clear);
    presence(save.wellness, 1, now);
    assert.deepEqual(needs(save.wellness), { ...clear, [tool]: 1 });
    const waiting = advance(save, now + SELF_CARE_MS - 1);
    assert.equal(waiting.wellness.moment, tool);
    const rested = advance(waiting, now + SELF_CARE_MS);
    assert.deepEqual(needs(rested.wellness), clear);
    assert.equal(rested.stats.coins, save.stats.coins);
    assert.equal(rested.wellness.bond, save.wellness.bond);
    Object.assign(save, rested);
  }
});

test('each tool takes a single tap, credits one bond and prevents duplicate usage', () => {
  let save = initialSave(100);
  for (const [i, tool] of [
    'brush',
    'water',
    'cloth',
    'water',
    'brush',
    'water',
    'cloth',
    'medicine',
  ].entries()) {
    presence(save.wellness, INTERVAL_SECONDS, save.updatedAt);
    assert.equal(save.wellness.moment, tool);
    assert.throws(() => act(save, tool === 'brush' ? 'cloth' : 'brush'));
    const treated = act(save, tool);
    assert.equal(save.wellness.moment, tool);
    assert.deepEqual(needs(treated.wellness), clear);
    assert.equal(treated.wellness.bond, i + 1);
    for (const id of ['brush', 'cloth', 'water', 'medicine', 'unknown', '__proto__'])
      assert.throws(() => act(treated, id));
    save = treated;
  }
  assert.equal(save.wellness.recoveringUntil, save.updatedAt + RECOVERY);
  const loaded = normalizeSave(save, save.updatedAt, items);
  assert.deepEqual(loaded, save);
  assert.equal(advance(loaded, save.updatedAt + RECOVERY).wellness.recoveringUntil, 0);
  assert.equal(save.stats.coins, initialSave(0).stats.coins + 15);
});

test('Groom clears either kind of mess and cannot repeatedly earn bond or coins', () => {
  for (const moment of ['brush', 'cloth']) {
    const save = initialSave(0);
    Object.assign(save.wellness, { moment, settleAt: hour });
    const groomed = applyAction(save, { type: 'groom' });
    assert.deepEqual(needs(groomed.wellness), clear);
    assert.equal(groomed.wellness.bond, 1);
    const repeated = applyAction(groomed, { type: 'groom' });
    assert.equal(repeated.wellness.bond, 1);
    assert.equal(repeated.stats.coins, save.stats.coins + 15);
  }
});

test('petting alone unlocks dyes and time away never takes bond away', () => {
  let save = initialSave(0);
  assert.throws(() => applyAction(save, { type: 'dye', color: 'Rose' }));
  for (const day of [0, 4, 20]) {
    save = advance(save, day * 24 * hour);
    save = applyAction(applyAction(save, { type: 'pet' }), { type: 'pet' });
  }
  assert.equal(save.wellness.bond, 3);
  const dyed = applyAction(save, { type: 'dye', color: 'Rose' });
  assert.deepEqual(normalizeSave(dyed, dyed.updatedAt, items), dyed);
  assert.equal(advance(dyed, 1000 * hour).wellness.bond, 3);
});

test('legacy coat, dyes and malformed values migrate without stacking care', () => {
  const old = initialSave(100);
  old.wellness = { leaves: 3, spots: 3, thirst: 100, strain: 1, bond: 28 };
  old.dye = 'Honey';
  old.inventory = { 'moss-knit': 1 };
  const save = normalizeSave(old, 200, items);
  assert.deepEqual(needs(save.wellness), { ...clear, medicine: 1 });
  assert.equal(save.wellness.bond, 28);
  assert.equal(save.dye, 'Honey');
  assert.deepEqual(save.inventory, old.inventory);
  assert.deepEqual(needs(advance(save, 100 + SELF_CARE_MS).wellness), clear);
  old.wellness = { bond: -3, leaves: 100, spots: -1, thirst: NaN };
  assert.deepEqual(needs(normalizeSave(old, 200, items).wellness), { ...clear, brush: 1 });
  assert.equal(normalizeSave(old, 200, items).dye, 'Original');
  delete old.wellness;
  assert.deepEqual(needs(normalizeSave(old, 200, items).wellness), clear);
});
