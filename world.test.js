// Copyright (c) 2026 sapkan. All rights reserved.
const test = require('node:test');
const assert = require('node:assert/strict');
const F = require('./physics');
const C = require('./config');
const { initialSave } = require('./stats');
const area = { x: 0, y: 0, width: 1920, height: 1080 };
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const radians = degrees => (degrees * Math.PI) / 180;
function seeded(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
test('quaternion paths cross the signed-angle seam and respect double cover', () => {
  const q = F.quat(radians(179));
  const end = F.quat(radians(-179));
  const mid = F.slerp(q, end, 0.5);
  assert.ok(Math.abs(F.angleBetween(q, mid) - radians(1)) < 1e-10);
  const opposite = { w: -q.w, z: -q.z };
  assert.ok(Math.abs(F.angleBetween(q, F.slerp(q, opposite, 0.8))) < 1e-10);
});

test('window corner rotation keeps three planted claws on the actual support', () => {
  const bounds = { x: 0, y: 0, width: 1280, height: 960 };
  const obstacles = [{ x: 175, y: 550, width: 720, height: 240, id: '1', foreground: true }];
  const world = F.createWorld({ area: bounds, random: () => 0.5, save: {} });
  world.restore(
    { support: { edge: 'window-top', fraction: 0.9999, direction: 1, state: 'travel', windowId: '1' } },
    obstacles
  );
  let turns = 0;
  for (let i = 0; i < 1300; i++) {
    const frame = world.advance(1 / 60, { save: {}, obstacles });
    if (frame.route.state !== 'turn') continue;
    turns++;
    assert.ok(frame.grips >= 3, 'lost support at frame ' + i);
    for (const limb of frame.rig.limbs) {
      if (!limb.planted) continue;
      const p = frame.toWorld(limb.contact.point);
      assert.ok(
        frame.route.gripSurfaces.some(surface => distance(p, surface.point(surface.project(p))) < 0.1)
      );
    }
  }
  assert.ok(turns > 60);
});

test('the first frame after shrinking a screen stays on the new work area', () => {
  const world = F.createWorld({
    area: { x: 0, y: 0, width: 3840, height: 2160 },
    random: () => 0.5,
    save: {},
  });
  world.restore({ support: { edge: 'floor', fraction: 0.91, direction: 1, state: 'travel' } });
  assert.ok(world.advance(0.5).point.x > 3000);
  world.setArea({ x: 0, y: 0, width: 1280, height: 720 });
  const frame = world.advance(0);
  assert.ok(frame.point.x <= 1280 && frame.point.y <= 720);
  assert.ok(frame.grips >= 3);
});

test('20,000 seeded ticks bound transfers, gravity, turn rate, grip and head motion', t => {
  const random = seeded(3490);
  const save = initialSave(7);
  const world = F.createWorld({ area, random, save });
  const branch = { id: 'oak', start: { x: 780, y: 390 }, end: { x: 930, y: 435 } };
  world.setBranches([branch]);
  const states = new Set();
  let previous;
  const max = { speed: 0, spin: 0, roll: 0, accel: 0, limb: 0 };
  const spots = [
    { x: 1740, y: 30 },
    { x: 1920, y: 555 },
    { x: 814, y: 400 },
    { x: 420, y: 570 },
    { x: 0, y: 350 },
  ];
  for (let i = 0; i < 20000; i++) {
    const j = i % 1350;
    if (j === 10) world.hold(spots[Math.floor(i / 1350) % spots.length]);
    if (j === 100) world.release(spots[Math.floor(i / 1350) % spots.length]);
    if (i > 7000 && i % 193 === 0) {
      const p = { x: random() * 1920, y: random() * 1080 };
      world.hold(p);
      if (random() < 0.65) world.release(p);
    }
    if (i > 7000 && i % 193 === 37) world.release({ x: random() * 1920, y: random() * 1080 });
    if (i % 509 === 0) world.signal(['pet', 'approach', 'item', 'feed'][i % 4], spots[i % 5]);
    if (i % 751 === 0) world.hold({ x: Infinity, y: NaN });
    if (i % 963 === 0) world.setBranches(random() < 0.8 ? [branch] : []);
    world.advance(F.STEP, { save });
    const p = world.snapshot();
    states.add(p.support);
    const label = i + ' ' + p.support;
    const face = F.faceFrame(p.rig.view, p.d, p.n);
    const headAxis = F.quat(face.angle);
    assert.ok(Math.abs(p.rig.view.roll) <= C.MAX_HEAD_TILT, label);
    if (Math.abs(p.rig.view.transferRoll) < 0.001) {
      assert.ok(
        Math.sin(face.angle) * p.n.x - Math.cos(face.angle) * p.n.y >= Math.cos(C.MAX_HEAD_TILT),
        label
      );
    }
    if (previous) {
      const prior = F.faceFrame(previous.rig.view, previous.d, previous.n);
      assert.ok(Math.abs(F.angleBetween(F.quat(prior.angle), headAxis)) < 0.056, label + ' head continuity');
    }
    const ground = ['floor', 'window-top'].includes(p.route.edge.kind);
    assert.ok(p.speed <= (ground ? C.MAX_GROUND_BLPS : C.MAX_TREE_BLPS) * C.BODY_LENGTH + 1e-6, label);
    if (['ON_GROUND', 'HANGING_BELOW', 'VERTICAL_CLIMB', 'CURLED_REST'].includes(p.support)) {
      assert.ok(p.grips >= 3, label);
      for (const limb of p.rig.limbs)
        if (limb.contact) {
          const grip = p.toWorld(limb.contact.point);
          assert.ok(
            p.route.surfaces.some(s => distance(grip, s.point(s.project(grip))) < 0.01),
            label
          );
          assert.ok(distance(limb.target, limb.end.position) < 0.04, label);
        }
    }
    for (const node of [...p.rig.spine, ...p.rig.limbs.flatMap(l => [l.hinge, l.end, l.shoulder])]) {
      assert.ok(Number.isFinite(node.position.x + node.position.y), label);
    }
    if (previous) {
      max.speed = Math.max(max.speed, distance(previous.point, p.point) / F.STEP);
      max.accel = Math.max(max.accel, distance(p.velocity, previous.velocity) / F.STEP);
      max.spin = Math.max(max.spin, Math.abs(F.angleBetween(previous.orientation, p.orientation)) / F.STEP);
      max.roll = Math.max(max.roll, Math.abs(previous.rig.view.roll - p.rig.view.roll) / F.STEP);
      max.limb = Math.max(
        max.limb,
        ...p.rig.limbs.map((l, k) =>
          distance(p.toWorld(l.end.position), previous.toWorld(previous.rig.limbs[k].end.position))
        )
      );
      assert.ok(max.speed <= C.MAX_CARRY_SPEED + 0.0001, label);
      assert.ok(max.accel <= C.MAX_ACCELERATION + 0.0001, label);
      assert.ok(max.spin <= C.MAX_SPIN + 0.0001, label);
      assert.ok(Math.abs(previous.spin - p.spin) <= C.MAX_ANGULAR_ACCEL * F.STEP + 1e-8, label);
      assert.ok(max.roll <= C.MAX_HEAD_RATE + 0.0001, label);
    }
    previous = p;
  }
  t.diagnostic(JSON.stringify(max));
  for (const state of ['ON_GROUND', 'HELD', 'FALLING', 'VERTICAL_CLIMB', 'HANGING_BELOW'])
    assert.ok(states.has(state), state);
  world.hold({ x: 600, y: 450 });
  world.release({ x: 600, y: 450 });
  for (let i = 0; i < 4; i++) world.advance(1);
  assert.equal(world.snapshot().support, 'ON_GROUND');
});

test('fixed-step state agrees across frame rates, sleep and wake on the floor keep the face upright', () => {
  const save = initialSave(1, { dna: { seed: '00112233445566778899aabbccddeeff', born: 1 } });
  save.stats.energy = 6;
  const outcomes = [24, 60].map(fps => {
    const world = F.createWorld({ area, save, random: seeded(10) });
    world.signal('nap');
    let sleep = false,
      awake = false;
    for (let i = 0; i < 35 * fps; i++) {
      if (i === 23 * fps) world.signal('pet');
      const p = world.advance(1 / fps, { save });
      assert.ok(p.worldUp);
      sleep ||= p.support === 'CURLED_REST' && p.intent.activity === 'sleep';
      awake ||= sleep && p.intent.activity === 'wake';
    }
    assert.ok(sleep && awake);
    return world.snapshot().rig.spine.map(p => p.position);
  });
  assert.deepEqual(outcomes[0], outcomes[1]);
});

test('an isolated perch connects to the ground and back without a free fall', () => {
  const { createPatrol } = require('./patrol');
  const route = createPatrol({ area, random: seeded(2) });
  const perch = { id: 'oak', start: { x: 320, y: 850 }, end: { x: 480, y: 865 } };
  const hand = { x: 413, y: 860 };
  route.setBranches([perch]);
  route.hold(hand);
  route.release(hand);
  let weekly = true;
  const visited = [];
  for (let i = 0; i < 1800; i++) {
    const v = route.step(i * 100, 0.1, [], { speed: 8, weekly, sign: weekly === true ? 1 : -1 });
    assert.notEqual(v.state, 'fall');
    assert.ok(Number.isFinite(v.d.x + v.n.y));
    if (v.edge.id !== visited.at(-1)) visited.push(v.edge.id);
    if (v.edge.kind === 'floor' && v.distance > 56) weekly = 'return';
    if (weekly === 'return' && v.edge.kind === 'branch') weekly = false;
    if (!weekly && !v.trip) break;
  }
  assert.deepEqual(visited, ['oak', 'vine', 'vine-floor', 'vine', 'oak']);
});

test('head follows both directions on every surface without mirroring the eyes', () => {
  const { perimeter, fromPlaced } = require('./surfaces');
  const surfaces = [
    ...perimeter(area),
    ...fromPlaced([{ id: 'test', start: { x: 5, y: 90 }, end: { x: 135, y: 135 } }]),
  ];
  for (const { d, n } of surfaces)
    for (const direction of [-1, 1]) {
      const forward = { x: direction * d.x, y: direction * d.y };
      const face = F.faceFrame({ yaw: 0.5 }, forward, n);
      const crown = { x: Math.sin(face.angle), y: -Math.cos(face.angle) };
      assert.ok(distance(crown, n) < 1e-8);
      const facing = forward.x * Math.cos(face.angle) + forward.y * Math.sin(face.angle);
      assert.ok(facing * face.bearing > 0);
    }
});

test('floor pickup keeps a compact silhouette, a branch inverts the face and landing restores it', () => {
  const save = initialSave(5);
  const world = F.createWorld({ area, save, random: seeded(2) });
  world.setBranches([{ id: 'oak', start: { x: 410, y: 390 }, end: { x: 590, y: 390 } }]);
  const point = { x: 500, y: 390 };
  let last;
  function run(seconds, up) {
    for (let f = 0; f < seconds * 60; f++) {
      const p = world.advance(1 / 60, { save });
      const face = F.faceFrame(p.rig.view, p.d, p.n);
      if (last) assert.ok(Math.abs(F.angleBetween(last, F.quat(face.angle))) < 0.067);
      last = F.quat(face.angle);
      if (up) assert.equal(p.worldUp, true);
      if (p.support === 'HELD' && f > 42) {
        const x = p.rig.limbs.map(l => l.end.position.x);
        assert.ok(Math.max(...x) - Math.min(...x) < 118);
        assert.equal(p.grips, 0);
      }
    }
    return world.snapshot();
  }
  run(1, true);
  world.hold(point);
  run(2, true);
  world.release(point);
  const below = run(3);
  assert.equal(below.route.edge.id, 'oak');
  assert.ok(below.grips >= 3);
  assert.equal(below.worldUp, false);
  assert.ok(Math.cos(F.faceFrame(below.rig.view, below.d, below.n).angle) < -0.96);
  world.hold({ x: 500, y: 610 });
  run(2);
  world.release({ x: 500, y: 610 });
  assert.equal(run(3, true).support, 'ON_GROUND');
  const top = { x: 600, y: 1 };
  world.hold(top);
  world.release(top);
  const ceiling = run(3);
  assert.equal(ceiling.route.edge.kind, 'ceiling');
  assert.equal(ceiling.worldUp, false);
  assert.ok(Math.cos(F.faceFrame(ceiling.rig.view, ceiling.d, ceiling.n).angle) < -0.96);
});

test('a rapid 3D pickup hands the visible pet to the drop surface without crossing the desktop again', () => {
  for (const [width, height] of [
    [1280, 1024],
    [1920, 1080],
    [3840, 2160],
  ]) {
    const save = initialSave(13);
    const world = F.createWorld({ area: { x: 0, y: 0, width, height }, save, random: seeded(42) });
    const input = { save, windowPickup: true, scale: 0.5, pointerDriven: true };
    world.advance(0.3, input);
    for (const ceiling of [true, false]) {
      const spot = { x: width * (ceiling ? 0.65 : 0.43), y: ceiling ? 12 : height - 18 };
      world.hold({ x: spot.x, y: height / 2 });
      world.advance(0.016, input);
      world.hold(spot);
      world.release(spot);
      for (let i = 0; i < 72; i++) {
        const pose = world.advance(1 / 60, input);
        const torso = pose.toWorld(pose.rig.spine[2].position);
        assert.ok(Math.abs(torso.x - spot.x) < 85, `lost horizontal contact at ${width}: ${torso.x}`);
        assert.ok(Math.abs(torso.y - spot.y) < 85, `lost vertical contact at ${height}: ${torso.y}`);
      }
      assert.equal(world.snapshot().route.edge.kind, ceiling ? 'ceiling' : 'floor');
    }
  }
});
