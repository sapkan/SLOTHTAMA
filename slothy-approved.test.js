// Copyright (c) 2026 sapkan. All rights reserved.
const test = require('node:test');
const assert = require('node:assert/strict');

const { readFileSync } = require('node:fs');

// The renderer loads this file as a browser module in a CommonJS package.
const source = readFileSync(require.resolve('./slothy-approved.js'), 'utf8');
const model = import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
const frame = (direction, reversing) => ({
  d: { x: direction, y: 0 },
  n: { x: 0, y: -1 },
  route: { reversing },
});

test('3D reversal retains a continuous world-facing angle when the route flips', async () => {
  const { approvedView } = await model;
  for (const start of [1, -1]) {
    const before = approvedView(frame(start, 0.499), true, false);
    const after = approvedView(frame(-start, 0.501), true, false);
    assert.ok(Math.abs(after.yaw - before.yaw) < 1);
    assert.equal(approvedView(frame(start), true, false).yaw, -90 * start);
    assert.equal(approvedView(frame(-start), true, false).yaw, 90 * start);
  }
});

test('a camera turn keeps a planted claw on the same projected grip', async () => {
  const { APPROVED_ZOOM, approvedPaws, approvedView } = await model;
  const center = { x: 25, y: 48 };
  const grip = { x: -11, y: 5 };
  const limb = { contact: { point: grip, normal: { x: 0, y: 1 } } };
  for (const progress of [0, 0.25, 0.5, 0.75, 1]) {
    const view = approvedView(frame(progress < 0.5 ? 1 : -1, progress), true, false);
    const [dx, dz] = approvedPaws([limb], center, view);
    const azimuth = (view.yaw * Math.PI) / 180;
    const claw = 9.64 * Math.cos(azimuth) + 11.05 * Math.sin(azimuth);
    const x = view.side * (claw + dx) * APPROVED_ZOOM + center.x;
    const y = (1.02 + dz - 12.5) * APPROVED_ZOOM + center.y;
    assert.ok(Math.abs(x - grip.x) < 1e-9);
    assert.ok(Math.abs(y - grip.y - 0.75) < 1e-9);
  }
});

test('hanging brings the body toward the grip plane while floor and released poses stay put', async () => {
  const { approvedGripInset } = await model;
  const grip = { contact: { point: { x: 0, y: 0 }, normal: { x: 0, y: 1 } } };
  const planted = [grip, grip, grip, grip];
  assert.equal(approvedGripInset(planted, { x: 0, y: 49 }), 0);
  assert.equal(approvedGripInset(planted, { x: 0, y: 128 }), 70);
  assert.equal(approvedGripInset([grip, {}], { x: 0, y: 128 }), 35);
  assert.equal(approvedGripInset([{}, {}], { x: 0, y: 128 }), 0);
});

test('forearm reach stays bounded throughout the turn and keeps contact on a reachable plane', async () => {
  const { APPROVED_ZOOM, approvedPaws, approvedView } = await model;
  const center = { x: 0, y: 58 };
  const farGrip = { point: { x: 240, y: 0 }, normal: { x: 0, y: 1 } };
  const rear = { contact: { point: { x: 0, y: 0 }, normal: farGrip.normal } };
  for (const progress of [0, 0.25, 0.5, 0.75, 1]) {
    const view = approvedView(frame(progress < 0.5 ? 1 : -1, progress), true, false);
    const azimuth = (view.yaw * Math.PI) / 180;
    const [sin, cos] = [Math.sin(azimuth), Math.cos(azimuth)];
    const claw = 7.04 * cos - 33.45 * sin;
    const shoulder = 6 * cos - 7.6 * sin;
    const [, , dx, dz] = approvedPaws([rear, { contact: farGrip }], center, view);
    const reach = Math.hypot(claw + dx - shoulder, 1.22 + dz - 13.2);
    assert.ok(reach < 31, `forearm reach ${reach} at turn progress ${progress}`);
    assert.ok(Math.abs(center.y + (1.22 + dz - 12.5) * APPROVED_ZOOM - 0.75) < 1e-9);
  }
});

test('loose paws fold close to the body even if the last wrist target was far away', async () => {
  const { approvedPaws, approvedView } = await model;
  const center = { x: 0, y: 58 };
  for (const direction of [-1, 1]) {
    const view = approvedView(frame(direction), false, false);
    const result = approvedPaws(
      Array.from({ length: 4 }, () => ({ end: { position: { x: 850, y: -600 } } })),
      center,
      view,
      true
    );
    for (let i = 0; i < result.length; i += 2) {
      assert.ok(Math.abs(result[i]) < 6);
      assert.ok(result[i + 1] > 0);
    }
  }
});

test('crawl adds flex only to the moving, released limb', async () => {
  const { approvedView, approvedFlex } = await model;
  const gait = { moving: true, index: 1, phase: 0.36 };
  const limbs = [
    { planted: true },
    { planted: false, hinge: { position: { y: 32 } }, end: { position: { y: 14 } } },
    { planted: true },
    { planted: true },
  ];
  const result = approvedFlex(limbs, approvedView({ ...frame(1), gait }, true, false));
  assert.ok(result[1] > 1);
  assert.deepEqual([result[0], result[2], result[3]], [0, 0, 0]);
  assert.deepEqual(approvedFlex(limbs, approvedView({ ...frame(1), gait }, true, true)), [0, 0, 0, 0]);
});
