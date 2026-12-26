// Copyright (c) 2026 sapkan. All rights reserved.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createDesktopRig, SCALE } = require('./desktop-rig');
const { createPatrol } = require('./patrol');
const { perimeter, windowSurfaces } = require('./surfaces');

const area = { x: 8, y: 28, width: 3840, height: 2160 };
const dt = 1 / 120;
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function verify(animation, surfaces) {
  const { rig, toWorld } = animation;
  const planted = rig.limbs.filter(limb => limb.planted);
  assert.ok(planted.length >= 3, 'One limb at most should be released');
  for (const limb of planted) {
    const point = toWorld(limb.contact.point);
    assert.ok(
      surfaces.some(edge => gap(point, edge.point(edge.project(point))) < 0.001),
      'The claw must hook the actual bounded surface'
    );
    assert.ok(SCALE * gap(limb.end.position, limb.target) < 0.02, 'The wrist must meet its claw');
    assert.ok(limb.hinge.rotation >= limb.limits[0] - 1e-8 && limb.hinge.rotation <= limb.limits[1] + 1e-8);
    assert.ok(Math.abs(limb.wrist) <= limb.wristLimit);
  }
  return planted.length;
}

test('desktop gait keeps planted claws fixed while stepping and turning a corner', () => {
  const patrol = createPatrol({ area, random: () => 0.8 });
  const driver = createDesktopRig();
  const edges = perimeter(area);
  const grip = edges[1].point(edges[1].length - 10);
  patrol.hold(grip);
  patrol.release(grip);
  let prior = [];
  let reachedCeiling = false;
  let sawLift = false;
  let sawTurn = false;
  for (let i = 0; i < 950; i++) {
    const view = patrol.step(i * dt * 1000, dt);
    const animation = driver.step(view, dt);
    sawLift ||= verify(animation, edges) === 3;
    sawTurn ||= view.state === 'turn';
    reachedCeiling ||= view.edge.kind === 'ceiling';
    const current = animation.rig.limbs.map(limb => limb.planted && animation.toWorld(limb.contact.point));
    for (const [index, point] of current.entries()) {
      if (point && prior[index])
        assert.ok(gap(point, prior[index]) < 0.001, 'An unreleased claw must stay put');
    }
    prior = current;
  }
  assert.ok(sawLift && sawTurn && reachedCeiling);
});

test('window corners track the latest geometry with three or more grips', () => {
  const driver = createDesktopRig();
  const patrol = createPatrol({ area, random: () => 0.8, speedFor: () => 120 });
  const base = { id: 'window', foreground: true, x: 700, y: 650, width: 490, height: 500 };
  let reached = false;
  let sawWindowCorner = false;
  for (let i = 0; i < 120 * 65; i++) {
    const window = { ...base, x: base.x + Math.cos(i * 0.017) * 14, y: base.y + Math.sin(i * 0.017) * 19 };
    const view = patrol.step(i * dt * 1000, dt, [window]);
    const animation = driver.step(view, dt);
    if (view.state === 'fall') assert.equal(animation.rig.limbs.filter(limb => limb.planted).length, 0);
    if (view.mode === 'WINDOW') {
      reached = true;
      sawWindowCorner ||= view.state === 'turn';
      verify(animation, windowSurfaces(window, area));
    }
  }
  assert.ok(reached && sawWindowCorner);
});

test('crawl stays low and turns through a frontal view before moving back', () => {
  const driver = createDesktopRig();
  const patrol = createPatrol({ area, random: () => 0.1 });
  const edges = perimeter(area);
  let previous;
  let frontal = false;
  let turned = false;
  for (let i = 0; i < 120 * 15; i++) {
    const view = patrol.step(i * dt * 1000, dt);
    const pose = driver.step(view, dt);
    const { rig, toWorld } = pose;
    verify(pose, edges);
    const head = toWorld(rig.spine[5].position);
    const hips = toWorld(rig.spine[0].position);
    if (previous) assert.ok(gap(previous, head) < 1, 'Head crosses the shoulders gradually');
    previous = head;
    if (view.state === 'turn') {
      frontal ||= Math.abs(head.x - hips.x) < 1 && Math.abs(rig.view.yaw) < 0.02;
    } else {
      assert.ok((head.x - hips.x) * view.direction > 0);
      assert.ok(rig.spine[0].position.y < 51);
      turned ||= view.direction < 0;
    }
  }
  assert.ok(frontal && turned);
});

test('rotated branch supports stretching, scratching, yawning, sleep and waking', () => {
  const driver = createDesktopRig();
  const patrol = createPatrol({ area, random: () => 0.5 });
  const branch = { id: 'oak', start: { x: 440, y: 400 }, end: { x: 555, y: 430 } };
  const midpoint = { x: 498, y: 415 };
  patrol.setBranches([branch]);
  patrol.hold(midpoint);
  patrol.release(midpoint);
  const visited = new Set();
  let woke = false;
  let previous = [];
  for (let i = 0; i < 120 * 80; i++) {
    const now = i * dt * 1000;
    const view = patrol.step(now, dt);
    assert.equal(view.edge.id, 'oak');
    const pose = driver.step(view, dt);
    const { rig, toWorld } = pose;
    const count = verify(pose, [view.edge]);
    const current = rig.limbs.map(limb => limb.planted && toWorld(limb.contact.point));
    for (const [j, point] of current.entries()) {
      if (point && previous[j]) assert.ok(gap(point, previous[j]) < 0.001);
    }
    previous = current;
    if (view.state === 'travel') {
      assert.ok(rig.spine[0].position.y > 85);
      visited.add('hang');
    }
    if (count === 3 && ['stretch', 'scratch'].includes(view.gesture)) visited.add(view.gesture);
    if (rig.view.yawn > 0.9) visited.add('yawn');
    if (rig.view.curl > 0.95 && !woke) {
      assert.equal(view.state, 'sleep');
      assert.ok(rig.view.blink > 0.95);
      assert.equal(count, 4);
      patrol.wake(now);
      assert.equal(patrol.snapshot().state, 'pause');
      woke = true;
    } else if (woke && rig.view.curl === 0) visited.add('awake');
    if (visited.size === 5) break;
  }
  assert.deepEqual(visited, new Set(['hang', 'stretch', 'scratch', 'yawn', 'awake']));
});

const { STEP_SECONDS, TREE_BLPS, BODY_LENGTH } = require('./config');
const ticks = Math.round(STEP_SECONDS / dt);

function support(surface, position, direction = 1, reversing) {
  return {
    mode: 'DESKTOP',
    state: reversing == null ? 'travel' : 'turn',
    edge: surface,
    point: surface.point(position),
    distance: position,
    surfaces: [surface],
    n: surface.n,
    d: { x: surface.d.x * direction, y: surface.d.y * direction },
    direction,
    reversing,
    travel: position,
    squash: 0,
  };
}

test('a complete lateral cycle unloads, unhooks, advances and reloads each grip separately', () => {
  const ceiling = perimeter(area)[2];
  const solver = createDesktopRig(() => 0.5);
  const lifts = [];
  let last;
  let previous = [];
  for (let i = 0; i < 4 * ticks; i++) {
    const phase = (i % ticks) / ticks;
    const index = Math.floor(i / ticks);
    const view = support(ceiling, 600 + BODY_LENGTH * TREE_BLPS * i * dt);
    const pose = solver.step(view, dt, {
      intent: { activity: 'move' },
      gait: { index, phase, moving: true },
    });
    const count = verify(pose, [ceiling]);
    const limb = pose.rig.limbs[index];
    if (count === 3 && last !== index) {
      lifts.push(index);
      last = index;
    }
    if (phase > 0.25 && phase < 0.6) {
      assert.equal(limb.hook, 0);
      assert.equal(limb.load, 0);
      assert.equal(count, 3);
    }
    if (phase > 0.85) {
      assert.equal(count, 4);
      assert.equal(limb.hook, 1);
      assert.ok(limb.load > 0.5);
    }
    previous = pose.rig.limbs.map((leg, j) => {
      const hand = pose.toWorld(leg.end.position);
      if (previous[j]) {
        const change = gap(hand, previous[j].hand);
        assert.ok(change < 1.3, 'no wrist jump in swing');
        if (leg.planted && previous[j].fixed) assert.ok(change < 0.001);
      }
      return { hand, fixed: leg.planted };
    });
  }
  assert.deepEqual(lifts, [0, 1, 2, 3]);
});

test('rotating through a frontal view changes support one foot at a time', () => {
  const ceiling = perimeter(area)[2];
  const solver = createDesktopRig(() => 0.5);
  let previous = [];
  for (let i = 0; i < ticks * 4; i++) {
    const turn = i / (4 * ticks);
    const view = support(ceiling, 700, turn < 0.5 ? 1 : -1, turn);
    const gait = { index: Math.floor(i / ticks), phase: (i % ticks) / ticks, moving: true };
    const pose = solver.step(view, dt, { intent: { activity: 'move' }, gait });
    verify(pose, [ceiling]);
    previous = pose.rig.limbs.map((limb, j) => {
      const hand = pose.toWorld(limb.end.position);
      if (previous[j]) {
        const delta = gap(previous[j].hand, hand);
        if (previous[j].fixed && limb.planted) assert.ok(delta < 0.001);
        assert.ok(delta < 2.5, 'turn keeps even a released hand continuous');
      }
      return { hand, fixed: limb.planted };
    });
  }
});

test('interrupted social reach returns smoothly while all other grips hold', () => {
  const floor = perimeter(area)[0];
  const solver = createDesktopRig(() => 0.5);
  let prior;
  for (let i = 0; i < 120 * 11; i++) {
    const time = i * dt;
    const activity = time < 9 ? 'reach' : 'happy';
    const view = support(floor, 800);
    const pose = solver.step(view, dt, {
      intent: { activity, progress: time / 16, quirks: { hand: 'left', hold: 3 } },
    });
    const count = verify(pose, [floor]);
    const hand = pose.toWorld(pose.rig.limbs[3].end.position);
    if (prior) assert.ok(gap(hand, prior) < 1);
    if (time > 7 && time < 9) {
      assert.equal(count, 3);
      assert.ok(hand.x > view.point.x + 80);
    }
    if (time > 10.75) assert.equal(count, 4);
    prior = hand;
  }
});

test('resizing keeps all four grips on the rail even when the stance crosses a corner', () => {
  const edges = perimeter(area);
  const floor = edges[0];
  const driver = createDesktopRig(() => 0.5);
  const view = { ...support(floor, floor.length - 30), surfaces: edges };
  for (let i = 0; i < 240; i++) {
    const scale = SCALE * (1.1 + 0.4 * Math.sin(Math.PI * dt * i));
    const pose = driver.step(view, dt, { scale, intent: { activity: 'look' } });
    assert.equal(verify(pose, edges), 4);
    assert.ok(Math.abs(gap(pose.point, pose.toWorld({ x: 100, y: 0 })) - 100 * scale) < 1e-6);
    const head = pose.toWorld(pose.rig.spine[5].position);
    assert.ok(head.x < area.x + area.width - 36 * scale);
  }
});

test('sleep slows and deepens the breath, closes the eyes and keeps paws planted through a dream', () => {
  const floor = perimeter(area)[0];
  const view = support(floor, 400);
  const driver = createDesktopRig(() => 0.5);
  function sample(activity) {
    const chest = [];
    const chin = [];
    let nose = 0;
    let inhales = 0;
    let previous = 0;
    for (let i = 0; i < 30 / dt; i++) {
      const pose = driver.step(view, dt, { intent: { activity } });
      if (i < 4 / dt) continue;
      const { rig } = pose;
      if (activity === 'sleep') {
        assert.equal(rig.view.blink, 1);
        assert.equal(rig.view.sleepBlend, 1);
        assert.equal(verify(pose, [floor]), 4);
      }
      nose = Math.max(nose, rig.view.noseTwitch);
      chest.push(rig.spine[3].position.y);
      chin.push(rig.spine[5].position.y);
      if (previous < 0 && rig.view.breath >= 0) inhales++;
      previous = rig.view.breath;
    }
    const span = list => Math.max(...list) - Math.min(...list);
    return { nose, inhales, chest: span(chest), chin: span(chin), clearance: Math.min(...chin) };
  }
  const awake = sample('look');
  const asleep = sample('sleep');
  assert.ok(awake.nose > 0.9 && awake.chest > 3);
  assert.ok(asleep.nose === 0 && asleep.chin > 4 && asleep.clearance > 36);
  assert.ok(asleep.inhales > 0 && asleep.inhales < awake.inhales);
  assert.ok(asleep.chest > awake.chest);
  const wake = driver.step(view, dt, { intent: { activity: 'wake' } }).rig.view;
  assert.ok(wake.sleepBlend < 1 && wake.sleepBlend > 0.98);
  const reduced = driver.step(view, dt, { reducedMotion: true, intent: { activity: 'look' } }).rig.view;
  assert.equal(reduced.breath, 0);
  assert.equal(reduced.noseTwitch, 0);
});
