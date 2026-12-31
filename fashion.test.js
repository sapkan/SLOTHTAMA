// Copyright (c) 2026 sapkan. All rights reserved.
const test = require('node:test');
const assert = require('node:assert/strict');
const catalog = require('./items.json');
require('./fashion');
const { collections, pieces, look, slots, change } = globalThis.SlothFashion;

test('the fitting room covers every higher-tier ID once and has six separate pieces per look', () => {
  const ranked = catalog.filter(i => ['Rare', 'Epic', 'Mythic'].includes(i.rarity)).map(i => i.id);
  assert.deepEqual(collections.flatMap(c => c.catalog).sort(), ranked.sort());
  assert.equal(collections.length, 8);
  assert.equal(pieces.size, 48);
  for (const group of collections)
    for (const slot of Object.keys(slots)) {
      const p = group.pieces[slot];
      assert.equal(p.slot, slot);
      assert.equal(pieces.get(p.id).tile, group.tile);
      assert.ok(!catalog.some(i => i.id === p.id));
    }
});
test('changing or removing one piece preserves every other fitting choice', () => {
  for (const from of collections) {
    const before = Object.freeze(look(from));
    for (const to of collections)
      for (const slot of Object.keys(slots)) {
        const id = to.pieces[slot].id;
        const after = change(before, slot, id);
        assert.deepEqual(after, { ...before, [slot]: id });
        const stripped = change(after, slot, '');
        assert.equal(stripped[slot], undefined);
        assert.deepEqual(change(stripped, slot, before[slot]), before);
      }
  }
});
