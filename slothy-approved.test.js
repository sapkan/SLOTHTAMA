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

test('front paws and chin clear the clothing cuts while both rear feet have shoes', async () => {
  const { approvedCut, APPROVED_WRISTS, approvedGroomMasks } = await model;
  for (const [index, point] of APPROVED_WRISTS.entries()) {
    const hind = index === 0 || index === 2;
    assert.equal(approvedCut(point, 'shoes') > 0, hind);
    if (!hind) assert.ok(approvedCut(point, 'blouse') < 0);
  }
  for (const point of [
    [-18, -23, 9],
    [-18, -23, 11],
    [-18, -20, 9],
  ]) {
    assert.ok(approvedCut(point, 'blouse') < 0);
    assert.ok(approvedCut(point, 'jacket') < 0);
  }
  const roots = [[0, -1, 22], [0, 12, 21], [-18, -23, 9], ...APPROVED_WRISTS];
  const hair = new DataView(new ArrayBuffer(8 + roots.length * 20));
  for (const [i, p] of roots.entries())
    for (const [j, v] of p.entries()) hair.setInt16(8 + 20 * i + 2 * j, Math.round(v * 500), true);
  const flags = approvedGroomMasks(hair, roots.length);
  assert.equal(flags[0] & 160, 160);
  assert.equal(flags[1] & 64, 64);
  assert.equal(flags[2] & 160, 0);
  assert.deepEqual(
    Array.from(flags.slice(3), v => v & 8),
    [8, 0, 8, 0]
  );
});

test('shirt overlaps the high hip, keeping pants clear of the middle of the belly', async () => {
  const { approvedCut } = await model;
  for (const x of [-10, 0, 10]) {
    for (const z of [8, 12, 19]) {
      for (let y = 4; y <= 18; y += 0.25) {
        const point = [x, y, z];
        const waist = approvedCut(point, 'pants');
        assert.equal(waist, approvedCut(point, 'trousers'));
        for (const top of ['outfit', 'outfit-short', 'blouse', 'jacket']) {
          assert.ok(Math.max(approvedCut(point, top), waist) > 0.55);
        }
      }
    }
  }
  assert.ok(approvedCut([-11, 8, 13], 'pants') < 0);
  assert.ok(approvedCut([-11, 8, 13], 'outfit-short') > 0);
});

test('a collar cannot clip or recolor body or paw fur and each rear ankle has its own cuff', async () => {
  const { APPROVED_WRISTS, approvedGroomMasks, approvedBodyMasks, approvedCut } = await model;
  const points = [[-12, 0, 12], [-11, 27, 8], ...APPROVED_WRISTS];
  for (const [mask, start, stride] of [
    [approvedGroomMasks, 8, 20],
    [approvedBodyMasks, 12, 16],
  ]) {
    const input = new DataView(new ArrayBuffer(start + stride * points.length));
    for (const [i, point] of points.entries()) {
      for (const [j, v] of point.entries())
        input.setInt16(start + stride * i + j * 2, Math.round(v * 500), true);
    }
    const flags = mask(input, points.length);
    assert.ok(flags.every(bits => (bits & 16) === 0));
    assert.deepEqual(
      Array.from(flags.slice(2), bits => bits & 8),
      [8, 0, 8, 0]
    );
  }
  for (const limb of [0, 2]) {
    const [x, y, z] = APPROVED_WRISTS[limb];
    for (const offset of [-3, 0, 3]) {
      assert.ok(approvedCut([x, y + offset, z], 'pants') < 0);
      assert.ok(approvedCut([x, y + offset, z + 3], 'pants') > 0);
    }
  }
});

const carryStart = yaw => ({
  yaw,
  game: {
    crawlPose: [yaw === 90 ? 1 : 0, 0, 0, 0],
    limbFlex: [0, 0, 0, 0],
    paws: [0, -1, 0, -1, 0, -1, 0, -1],
  },
});

test('held body sway follows the drag and settles when the pointer stops', async () => {
  const { createCarrySway } = await model;
  const sway = createCarrySway();
  assert.equal(sway(40, 0, false), 0);
  let angle = 0;
  for (let i = 0; i < 18; i++) angle = sway(40 + i * 18, 16, false);
  assert.ok(angle < -0.04);
  for (let i = 0; i < 90; i++) angle = sway(40 + 17 * 18, 16, false);
  assert.ok(Math.abs(angle) < 0.02);
  const still = createCarrySway();
  still(10, 0, true);
  assert.equal(still(80, 16, true), 0);
});

test('pickup blends from the rendered step, lets four paws drop, then settles after a reversal', async () => {
  const { createCarryPose } = await model;
  for (const yaw of [-90, 90]) {
    const start = carryStart(yaw);
    const hand = { x: 0, y: 0 };
    const pose = createCarryPose(start, hand, { x: 1, y: 0 }, { x: 0, y: -1 });
    assert.deepEqual(pose(hand, 0, false).paws, start.game.paws);
    let rest;
    for (let i = 0; i < 75; i++) rest = pose(hand, 16, false);
    assert.equal(rest.yaw, yaw);
    for (let i = 1; i < 8; i += 2) assert.ok(rest.paws[i] < -2);
    let left, right;
    for (let i = 0; i < 30; i++) {
      hand.x += 16;
      left = pose(hand, 16, false);
    }
    for (let i = 0; i < 38; i++) {
      hand.x -= 16;
      right = pose(hand, 16, false);
    }
    for (let i = 0; i < 8; i += 2) {
      assert.ok(left.paws[i] < rest.paws[i] && right.paws[i] > rest.paws[i]);
    }
    let final;
    for (let i = 0; i < 240; i++) final = pose(hand, 16, false);
    assert.ok(final.paws.every((v, i) => Math.abs(v - rest.paws[i]) < 0.001));
  }
});

test('carried limbs stay bounded with fast pointer changes and reduced motion suppresses swinging', async () => {
  const { createCarryPose } = await model;
  for (const yaw of [-90, 0, 90]) {
    const pose = createCarryPose(carryStart(yaw), { x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: -1 });
    for (let i = 0; i < 100; i++) {
      const p = pose(
        { x: 2000 * Math.sin(i * 0.3), y: 3000 * Math.cos(i * 0.4) },
        i % 3 === 0 ? 700 : 10,
        false
      );
      assert.ok(p.paws.every(v => Number.isFinite(v) && Math.abs(v) < 13));
    }
    const a = pose({ x: -50, y: 300 }, 16, true),
      b = pose({ x: 350, y: -300 }, 16, true);
    assert.deepEqual(a, b);
  }
});

test('hanging stretch keeps plump forearms and stays off the face', async () => {
  const { approvedPaws, approvedView, approvedFlex, approvedMotion } = await model;
  const center = { x: 0, y: 58 };
  const grip = { x: 12, y: 6 };
  const planted = { contact: { point: grip, normal: { x: 0, y: 1 } }, planted: true, lift: 0 };
  const stretched = {
    end: { position: { x: grip.x + 50, y: grip.y + 27 } },
    planted: false,
    lift: 1,
  };
  for (const side of [-1, 1]) {
    const view = approvedView(frame(side), false, false);
    const paws = approvedPaws([planted, stretched, planted, planted], center, view);
    assert.ok(Math.abs(paws[2]) <= 1.801, `along ${paws[2]}`);
    assert.ok(Math.abs(paws[3]) <= 2.401, `lift ${paws[3]}`);
    assert.ok(Math.hypot(paws[2], paws[3]) < 3.1);
  }
  const flex = approvedFlex([planted, stretched, planted, planted], approvedView(frame(1), false, false));
  assert.ok(flex[1] > 1.5);
  assert.deepEqual([flex[0], flex[2], flex[3]], [0, 0, 0]);
  assert.match(approvedMotion, /raised \*= 1\.-smoothstep\(vec2\(1\.4\),vec2\(2\.6\)/);
  assert.match(approvedMotion, /raised\.x\*5\.2/);
});

test('floor gestures keep both wrists compact and clickable in either profile', async () => {
  const { approvedPaws, approvedView, visibleWrist, APPROVED_ZOOM } = await model;
  const center = { x: 0, y: 44 };
  for (const side of [-1, 1]) {
    const view = approvedView(frame(side), true, false);
    for (const index of [1, 3]) {
      for (const x of [-108, 65, 130, 220]) {
        const limbs = Array.from({ length: 4 }, () => ({ end: { position: { x, y: 88 } } }));
        const paws = approvedPaws(limbs, center, view);
        assert.ok(Math.abs(paws[index * 2]) <= 3.801);
        assert.ok(Math.abs(paws[index * 2 + 1]) <= 5.601);
        const wrist = visibleWrist({ yaw: view.yaw, game: { paws } }, index);
        const rest = index === 1 ? 31.1 : 18.1;
        assert.ok(Math.abs(wrist.x / APPROVED_ZOOM - side * rest) <= 3.801);
        const contact = { point: { x, y: 0 }, normal: { x: 0, y: 1 } };
        const planted = approvedPaws(
          limbs.map(() => ({ contact })),
          center,
          view
        );
        const toe = index === 1 ? 1.22 : 1.32;
        assert.ok(Math.abs(center.y + APPROVED_ZOOM * (toe + planted[index * 2 + 1] - 12.5) - 0.75) < 1e-8);
      }
    }
  }
});

test('transparent space around the 3D pet stays click-through without an aura', async () => {
  const placement = readFileSync(require.resolve('./slothy-placement.js'), 'utf8');
  const { HIT_WIDTH, HIT_HEIGHT, PAINT_WIDTH, PAINT_HEIGHT, hitAt, maskBounds, sampleHitMask } = await import(
    'data:text/javascript;base64,' + Buffer.from(placement).toString('base64')
  );
  for (const [width, height] of [
    [HIT_WIDTH, HIT_HEIGHT],
    [280, 197],
    [700, 493],
  ]) {
    const pixels = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        pixels[(y * width + x) * 4 + 3] = Math.hypot(x / width - 0.5, y / height - 0.5) < 0.35 ? 255 : 7;
      }
    }
    const mask = sampleHitMask(pixels, width, height);
    const [left, top, right, bottom] = maskBounds(mask);
    assert.ok(left < 0.15 && top < 0.15 && right > 0.85 && bottom > 0.85);
    assert.equal(maskBounds(new Uint8Array(mask.length)), undefined);
    assert.equal(hitAt(mask, 0, 0), true);
    for (const sign of [-1, 1]) {
      assert.equal(hitAt(mask, sign * PAINT_WIDTH * 0.32, sign * PAINT_HEIGHT * 0.32), false);
      assert.equal(hitAt(mask, sign * PAINT_WIDTH, 0), false);
      assert.equal(hitAt(mask, 0, sign * PAINT_HEIGHT), false);
    }
  }
});

test('the measured 3D silhouette stays on screen through grabs, turns and edge handoffs', async () => {
  const placement = readFileSync(require.resolve('./slothy-placement.js'), 'utf8');
  const { fitToArea } = await import(
    'data:text/javascript;base64,' + Buffer.from(placement).toString('base64')
  );
  const area = { x: 32, y: 27, width: 1280, height: 960 };
  // Include the measured ceiling overshoot of a rapid drop, with an offset working area.
  for (const angle of [0, Math.PI / 2, Math.PI, Math.PI * 1.5, 0.63]) {
    const d = { x: Math.cos(angle), y: Math.sin(angle) };
    const n = { x: -d.y, y: d.x };
    for (const scale of [0.35, 0.49574, 0.75]) {
      const point = { x: 32, y: 27 };
      const frame = {
        d,
        n,
        scale,
        toWorld: p => ({
          x: point.x + scale * (d.x * p.x + n.x * p.y),
          y: point.y + scale * (d.y * p.x + n.y * p.y),
        }),
      };
      const original = { x: 0, y: 0 };
      const corners = [-126, 132].flatMap(x => [-67, 44].map(y => ({ x, y })));
      for (const [x, y] of [
        [0, 0],
        [1277, 959],
        [640, 480],
      ]) {
        point.x = area.x + x;
        point.y = area.y + y;
        const result = fitToArea(original, corners, frame, area);
        if (x === 640) assert.deepEqual(result, original);
        for (const corner of corners) {
          const p = frame.toWorld({ x: result.x + corner.x, y: result.y + corner.y });
          assert.ok(p.x >= area.x - 1e-6 && p.x <= area.x + area.width + 1e-6);
          assert.ok(p.y >= area.y - 1e-6 && p.y <= area.y + area.height + 1e-6);
        }
      }
    }
  }
});
