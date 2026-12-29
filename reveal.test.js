// Copyright (c) 2026 sapkan. All rights reserved.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createReveal, defaults } = require('./reveal');

const center = { x: 1400, y: 40 };
const away = { x: 740, y: 670 };
const sample = { center, width: 1440, height: 900, point: center };
const rect = { x: 1010, y: 490, width: 280, height: 280 };
function path() {
  const machine = createReveal();
  const at = (now, event) => machine.update(now, { ...sample, ...event });
  return { machine, at };
}

test('hover stays click-through until the portrait is explicitly activated', () => {
  const { machine, at } = path();
  assert.equal(at(0, { point: away }).state, 'HIDDEN');
  assert.equal(at(20, { point: { x: 1261, y: 40 } }).state, 'HIDDEN');
  assert.equal(machine.nextAt(), Infinity);
  for (const t of [119, 120, 1000, 10000]) assert.equal(at(t).shown, false);
  assert.equal(at(120, { command: 'toggle' }).state, 'REVEALING');
  assert.equal(at(320).state, 'VISIBLE');
  for (let t = 321; t < 1600; t += 10) {
    assert.equal(at(t, { point: { x: 1260 + Math.sin(t) * 12, y: 40 } }).state, 'VISIBLE');
  }
  assert.equal(at(1600, { point: null }).state, 'GRACE');
  assert.equal(machine.nextAt(), 2500);
  assert.equal(at(2499).state, 'VISIBLE');
  assert.equal(at(2600, { blurred: true }).state, 'GRACE');
  assert.equal(at(3500, { blurred: true }).state, 'HIDING');
  assert.equal(machine.snapshot().interactive, false);
  assert.equal(at(3700, { point: null }).state, 'HIDDEN');
  assert.equal(machine.nextAt(), Infinity);
});

test('a quick pass or stale hidden panel cannot reveal or intercept a pet click', () => {
  const { machine, at } = path();
  at(0);
  assert.equal(at(60, { point: away }).shown, false);
  assert.equal(machine.nextAt(), Infinity);
  const point = { x: 1100, y: 550 };
  const pick = state => (state.interactive ? 'dock' : 'sloth');
  assert.equal(pick(at(900, { point, rects: [rect] })), 'sloth');
  assert.equal(pick(at(950)), 'sloth');
  assert.equal(at(1050, { point: away }).state, 'HIDDEN');
  assert.equal(at(1100).state, 'HIDDEN');
  assert.equal(at(1200).interactive, false);
});

test('diagonal travel to a distant panel and its padded edges stays open beyond grace', () => {
  const { at } = path();
  at(0, { command: 'show' });
  for (let i = 1; i <= 40; i++) {
    const point = { x: center.x - (390 * i) / 40, y: center.y + (450 * i) / 40 };
    assert.equal(at(i * 250, { point, rects: [rect] }).state, 'VISIBLE');
  }
  assert.equal(at(11000, { point: { x: 1000, y: 600 }, rects: [rect] }).state, 'VISIBLE');
  assert.equal(at(12000, { point: away, rects: [rect] }).state, 'GRACE');
  assert.equal(at(12900, { point: away }).state, 'HIDING');
  assert.equal(at(12925).state, 'HIDING');
});

test('dragging, typing, modal confirmation and edit mode lock out automatic hiding', () => {
  for (const reason of ['dragging', 'focused', 'dialog', 'editing']) {
    const { machine, at } = path();
    at(0, { command: 'show' });
    assert.equal(at(300, { point: away, [reason]: true }).state, 'VISIBLE');
    assert.equal(at(15000, { point: null, [reason]: true }).state, 'VISIBLE');
    assert.equal(machine.nextAt(), Infinity);
    assert.equal(at(15001, { point: away }).state, 'GRACE');
    assert.equal(at(15901, { point: away }).shown, false);
  }
  for (const override of ['pinned', 'always']) {
    const { at } = path();
    assert.equal(at(0, { point: null, [override]: true }).state, 'PINNED');
    assert.equal(at(5000, { point: null, blurred: true, [override]: true }).state, 'PINNED');
    assert.equal(at(6000, { point: away }).state, 'GRACE');
  }
});

test('Tab focus, Enter and Escape allow explicit dismissal under the pointer', () => {
  const { at } = path();
  assert.equal(at(0, { point: null, command: 'focus' }).shown, true);
  assert.equal(at(90, { command: 'toggle' }).shown, false);
  assert.equal(at(500).state, 'HIDDEN');
  assert.equal(at(1000).state, 'HIDDEN');
  assert.equal(at(2000, { command: 'toggle' }).shown, true);
  assert.equal(at(2010, { command: 'escape' }).interactive, false);
  at(2300, { point: away });
  assert.equal(at(2500).state, 'HIDDEN');
  assert.equal(at(2600).shown, false);
});

test('returning OS focus with the pointer over the portrait cannot reopen a dismissed dock', () => {
  const { at } = path();
  assert.equal(at(0, { command: 'toggle' }).shown, true);
  assert.equal(at(220, { focused: true }).state, 'VISIBLE');
  assert.equal(at(300, { focused: true, blurred: true }).state, 'GRACE');
  assert.equal(at(1200, { focused: true, blurred: true }).state, 'HIDING');
  assert.equal(at(1300, { focused: true }).shown, false);
  assert.equal(at(1400, { focused: true }).state, 'HIDDEN');
  assert.equal(at(2800, { focused: true }).state, 'HIDDEN');
  assert.equal(at(2810, { focused: true, command: 'toggle' }).shown, true);
});

test('explicit close releases the dock even while pinned, always visible or locked', () => {
  for (const preference of ['pinned', 'always', 'editing', 'dragging', 'dialog']) {
    const { machine, at } = path();
    const flags = { [preference]: true, focused: true };
    assert.equal(at(0, { ...flags, command: 'show' }).shown, true);
    assert.equal(at(300, { ...flags, command: 'escape' }).interactive, false);
    assert.equal(at(320, flags).state, 'HIDING');
    assert.equal(at(550, flags).state, 'HIDDEN');
    assert.equal(at(800, { ...flags, point: away, blurred: true }).shown, false);
    assert.equal(machine.nextAt(), Infinity);
    assert.equal(at(1000, { ...flags, command: 'toggle' }).interactive, true);
  }
});

test('touch has no hover, renews its timeout on use and dismisses outside', () => {
  const { machine, at } = path();
  const tap = (now, command) => at(now, { touch: true, command });
  assert.equal(tap(200).shown, false);
  assert.equal(tap(400, 'toggle').shown, true);
  assert.equal(tap(600).state, 'VISIBLE');
  assert.equal(machine.nextAt(), 400 + defaults.TOUCH_IDLE_MS);
  assert.equal(tap(8100, 'show').shown, true);
  assert.equal(tap(8400).shown, true);
  assert.equal(tap(16100).shown, false);
  tap(16500, 'toggle');
  assert.equal(tap(16550, 'outside').interactive, false);
});

test('reduced motion retains the fade deadline and resize recomputes bounded radii', () => {
  const { machine, at } = path();
  const state = at(0, { command: 'focus', reduced: true });
  assert.equal(state.state, 'REVEALING');
  assert.equal(machine.nextAt(), defaults.FADE_MS);
  assert.equal(state.revealRadius, 140);
  assert.equal(state.hideRadius, 190);
  assert.equal(at(200, { reduced: true }).state, 'VISIBLE');
  const small = at(300, { center: { x: 280, y: 40 }, width: 320, height: 690, point: { x: 30, y: 80 } });
  assert.equal(small.revealRadius, 100);
  assert.equal(small.state, 'GRACE');
  const wide = at(450, { width: 3840, height: 2400 });
  assert.equal(wide.revealRadius, 220);
  assert.ok(wide.hideRadius > wide.revealRadius);
  assert.equal(at(500, { radius: 110 }).revealRadius, 110);
});
