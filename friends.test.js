// Copyright (c) 2026 sapkan. All rights reserved.
const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');

const source = readFileSync(require.resolve('./friends.js'), 'utf8');
const model = import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));

test('friend codes stay grouped for copying without changing the stored value', async () => {
  const { groupedCode } = await model;
  assert.equal(groupedCode('3D7JKMNPQR'), '3D7JK MNPQR');
  assert.equal(groupedCode('short'), 'SHORT');
  assert.equal(groupedCode(), '');
});

test('visit timers round remaining time up and never go negative', async () => {
  const { hoursLeft, minutesLeft } = await model;
  const now = Date.parse('2027-01-01T20:00:00Z');
  assert.equal(minutesLeft(now + 1, now), 1);
  assert.equal(minutesLeft(now + 59_000, now), 1);
  assert.equal(minutesLeft(now + 1_800_000, now), 30);
  assert.equal(minutesLeft(now - 1000, now), 0);
  assert.equal(hoursLeft(now + 1, now), 1);
  assert.equal(hoursLeft(now + 86_400_000, now), 24);
});
