// Copyright (c) 2026 sapkan. All rights reserved.
const test = require('node:test');
const assert = require('node:assert/strict');
const { STEP, pendulum, swing, neck, stepNeck, fall, drag, gripImpulse, nearestGrip } = require('./physics');

test('pendulum reacts to torque and damps at 120 Hz', () => {
  assert.equal(STEP, 1 / 120);
  const sway = pendulum();
  swing(sway, 6);
  assert.ok(sway.angle > 0 && sway.velocity > 0);
  for (let tick = 0; tick < 1200; tick++) swing(sway);
  assert.ok(Math.abs(sway.angle) < 0.001);
  assert.ok(Math.abs(sway.velocity) < 0.001);
});

test('Verlet neck pins its root and limits both segment lengths', () => {
  const chain = neck({ x: 0, y: 0 });
  for (let tick = 0; tick < 120; tick++) {
    const root = { x: Math.sin(tick * 0.08) * 4, y: 1 };
    stepNeck(chain, root, { x: 0, y: 1 });
    assert.equal(chain[0].x, root.x);
    assert.equal(chain[0].y, root.y);
    for (let index = 1; index < chain.length; index++) {
      const a = chain[index - 1];
      const b = chain[index];
      assert.ok(Math.abs(Math.hypot(a.x - b.x, a.y - b.y) - 9) < 0.05);
    }
  }
  assert.ok(chain[2].y > chain[0].y);
});

test('fall bounces without sinking through the floor and comes to rest', () => {
  const body = { x: 3, y: 20, vx: 10, vy: 0 };
  let bounced = false;
  let settled = false;
  for (let tick = 0; tick < 360 && !settled; tick++) {
    settled = fall(body, 230, 140);
    bounced ||= body.vy < 0;
    assert.ok(body.y <= 140);
  }
  assert.ok(bounced && settled);
  assert.ok(body.x > 3);
  assert.deepEqual({ y: body.y, vx: body.vx, vy: body.vy }, { y: 140, vx: 0, vy: 0 });
});

test('drag follows the pointer while retaining smoothed release velocity and sway', () => {
  const grab = { vx: 0, vy: 0 };
  const sway = pendulum();
  const pointer = { x: 30, y: 10 };
  const position = drag(grab, { x: 20, y: 15 }, pointer, sway);
  assert.ok(position.x > 20 && position.x < pointer.x && position.y < 15);
  assert.ok(Math.hypot(grab.vx, grab.vy) <= require('./config').MAX_ACCELERATION * STEP + 1e-6);
  assert.notEqual(position, pointer);
  assert.ok(grab.vx > 0 && grab.vx < 10 / STEP);
  assert.ok(grab.vy < 0 && grab.vy > -5 / STEP);
  assert.ok(sway.velocity < 0);
  const movingVelocity = grab.vx;
  drag(grab, position, position, sway);
  assert.ok(grab.vx > 0 && grab.vx < movingVelocity);
});

test('alternating releases and grips apply opposing impulses only at phase boundaries', () => {
  const left = pendulum();
  const right = pendulum();
  const idle = pendulum();
  gripImpulse(left, 64, 2, 100);
  gripImpulse(right, 14, 2, 100);
  gripImpulse(idle, 20, 2, 100);
  assert.ok(left.velocity > 0);
  assert.equal(right.velocity, -left.velocity);
  assert.equal(idle.velocity, 0);
  gripImpulse(left, 99, 2, 100);
  assert.ok(left.velocity > 0 && left.velocity < -right.velocity);
});

test('nearest grip respects finite surfaces, inclusive range and tie order', () => {
  const edge = (id, y) => ({
    id,
    project({ x }) {
      return Math.max(0, Math.min(10, x));
    },
    point(x) {
      return { x, y };
    },
  });
  const first = edge('first', 0);
  const second = edge('second', 8);
  const point = { x: 13, y: 4 };
  assert.deepEqual(nearestGrip([first, second], point, 5), {
    surface: first,
    point: { x: 10, y: 0 },
    gap: 5,
  });
  assert.equal(nearestGrip([first, second], point, 4.99), null);
  assert.equal(nearestGrip([], point, 10), null);
  assert.equal(nearestGrip([first, second], { x: 5, y: 7 }, 9).surface, second);
});
