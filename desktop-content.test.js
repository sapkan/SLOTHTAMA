// Copyright (c) 2026 sapkan. All rights reserved.
'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { setTimeout: delay } = require('node:timers/promises');
const { createContentSession } = require('./desktop-content');
const { createWorld } = require('./physics');
const { initialSave, normalizeSave } = require('./stats');
const bundledItems = require('./items.json');

function trial(overrides = {}) {
  const operations = [];
  const checkpoint = { support: { edge: 'floor' }, behavior: { activity: 'sleep' } };
  const session = createContentSession({
    store: {
      activate(version) {
        operations.push(['activate', version]);
      },
      accept() {
        operations.push(['accept']);
      },
      rollback() {
        operations.push(['rollback']);
      },
    },
    beforeSwitch(version) {
      operations.push(['backup', version]);
    },
    reload(snapshot, options) {
      operations.push(['reload', snapshot, options]);
    },
    windows: () => [1, 2],
    notify: () => {},
    readyTimeout: 80,
    trialTime: 20,
    ...overrides,
  });
  return { session, operations, checkpoint };
}

test('content activates after backup, waits for all displays, then commits', async t => {
  const { session, operations, checkpoint } = trial({ readyTimeout: 1000 });
  t.after(session.close);
  session.offer('1.1.0');
  assert.equal(session.apply('1.1.0', checkpoint), true);
  assert.deepEqual(operations, [
    ['backup', '1.1.0'],
    ['activate', '1.1.0'],
    ['reload', checkpoint, undefined],
  ]);
  session.ready(1, '1.1.0');
  assert.equal(operations.length, 3);
  session.ready(2, '1.0.0');
  assert.equal(operations.length, 3);
  session.ready(2, '1.1.0');
  await delay(35);
  assert.deepEqual(operations.at(-1), ['accept']);
  assert.equal(session.status().testing, false);
});

test('a failed candidate rolls back and an expired offer cannot activate', t => {
  const { session, operations, checkpoint } = trial();
  t.after(session.close);
  session.offer('1.1.0', { expiresAt: Date.now() - 1 });
  assert.equal(session.apply('1.1.0', checkpoint), false);
  session.offer('1.2.0');
  session.apply('1.2.0', checkpoint);
  assert.equal(session.failed('1.0.0'), false);
  assert.equal(session.failed('1.2.0'), true);
  assert.deepEqual(operations.slice(-2), [['rollback'], ['reload', checkpoint, { fallback: true }]]);
});

test('a signed withdrawal cancels the trial even after every display reported ready', async t => {
  const { session, operations, checkpoint } = trial();
  t.after(session.close);
  session.offer('1.1.0');
  session.apply('1.1.0', checkpoint);
  session.ready(1, '1.1.0');
  session.ready(2, '1.1.0');
  session.invalidate();
  await delay(40);
  assert.equal(session.status().testing, false);
  assert.deepEqual(operations.slice(-2), [['rollback'], ['reload', checkpoint, { fallback: true }]]);
});

test('recheck the actual displays at the end of the content health window', async t => {
  const displays = [1];
  const { session, operations, checkpoint } = trial({ windows: () => displays });
  t.after(session.close);
  session.offer('1.1.0');
  session.apply('1.1.0', checkpoint);
  session.ready(1, '1.1.0');
  displays.push(2);
  await delay(40);
  assert.deepEqual(operations.slice(-2), [['rollback'], ['reload', checkpoint, { fallback: true }]]);
});

test('a backup write failure aborts before the content pointer or windows change', t => {
  const { session, operations, checkpoint } = trial({
    beforeSwitch() {
      throw Error('Disk full');
    },
  });
  t.after(session.close);
  session.offer('1.1.0');
  assert.throws(() => session.apply('1.1.0', checkpoint), /Disk full/);
  assert.deepEqual(operations, []);
});

test('a live checkpoint restores a planted perch and the current behavior', () => {
  const area = { x: 0, y: 0, width: 900, height: 600 };
  const branches = [{ id: 'example', start: { x: 270, y: 180 }, end: { x: 630, y: 180 } }];
  const save = initialSave(0);
  const old = createWorld({ area, save, random: () => 0.5 });
  old.setBranches(branches);
  old.hold({ x: 450, y: 180 });
  old.release({ x: 450, y: 180 });
  old.advance(1, { save });
  const checkpoint = JSON.parse(JSON.stringify(old.checkpoint()));
  assert.ok(checkpoint.support.edge.includes('example'));
  const next = createWorld({ area, save, random: () => 0.5 });
  next.setBranches(branches);
  next.restore(checkpoint);
  const resumed = next.advance(1 / 60, { save });
  assert.equal(resumed.route.edge.id, old.snapshot().route.edge.id);
  assert.equal(resumed.intent.activity, old.snapshot().intent.activity);
  assert.ok(Math.abs(resumed.point.x - old.snapshot().point.x) < 0.4);
});

test('a rollback retains inventory, equipment and placements from a newer catalog', () => {
  const save = initialSave(1);
  save.inventory['future-outfit'] = 2;
  save.equipped.outfit = 'future-outfit';
  save.placed.push({ id: 'one', itemId: 'future-perch', x: 0.3, y: 0.8 });
  const restored = normalizeSave(save, 2, bundledItems, { keepUnavailable: true });
  assert.deepEqual(restored.inventory, save.inventory);
  assert.deepEqual(restored.equipped, save.equipped);
  assert.deepEqual(restored.placed, save.placed);
});
