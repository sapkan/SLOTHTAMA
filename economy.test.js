// Copyright (c) 2026 sapkan. All rights reserved.
const test = require('node:test');
const assert = require('node:assert/strict');
const { initialSave, advance, applyAction, normalizeSave } = require('./stats');
const { presence } = require('./economy');
const DAY = 86400000;

test('traits reproduce from the permanent seed and reset only for a confirmed paid generation', () => {
  const original = initialSave(0);
  assert.equal(Object.keys(original.dna.traits).length, 10);
  for (const value of Object.values(original.dna.traits)) assert.ok(value >= 0 && value <= 100);
  const altered = structuredClone(original);
  altered.dna.traits = {};
  assert.deepEqual(normalizeSave(altered, DAY).dna, original.dna);
  const action = { type: 'rebirth', seed: original.dna.seed, confirmed: true };
  assert.throws(() => applyAction(original, action), /3,000/);
  original.stats.coins = 6000;
  assert.throws(() => applyAction(original, { ...action, confirmed: false }), /Confirm/);
  const result = applyAction(original, action);
  assert.equal(result.stats.coins, 3000);
  assert.equal(result.dna.generation, 2);
  assert.notEqual(result.dna.seed, original.dna.seed);
  assert.throws(() => applyAction(result, action), /Confirm/);
  assert.throws(() => applyAction(result, { type: 'adopt' }), /Unknown/);
});

test('daily maximum is 55 and streak breaks on missed care days', () => {
  const initial = initialSave(0);
  let next = advance(initial, DAY / 2);
  presence(next, 20000, DAY / 2);
  assert.equal(presence(next, 1800, DAY / 2), false);
  for (const type of ['nap', 'groom', 'pet']) next = applyAction(next, { type });
  assert.equal(next.stats.coins, initial.stats.coins + 55);
  assert.deepEqual(next.economy, { bonus: true, streak: 1, checkins: 8, seconds: 0 });
  next = applyAction(advance(next, DAY), { type: 'pet' });
  assert.equal(next.economy.streak, 2);
  assert.equal(next.economy.checkins, 0);
  assert.equal(applyAction(advance(next, 0), { type: 'pet' }).stats.coins, next.stats.coins);
  assert.equal(applyAction(advance(next, DAY * 3), { type: 'pet' }).economy.streak, 1);
});
