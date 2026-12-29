// Copyright (c) 2026 sapkan. All rights reserved.
const test = require('node:test');
const assert = require('node:assert/strict');
const { poseFor, clipPose } = require('./pose');
const S = require('./surfaces');
const { createPatrol, shortestDirection } = require('./patrol');

const area = { x: 10, y: 30, width: 900, height: 640 };
const display = { x: 0, y: 0, width: 940, height: 690 };
const window = { id: 'one', foreground: true, x: 230, y: 210, width: 400, height: 310 };
const force = 3500;

test('maps the back, forward and contact for every normal and both tangents', () => {
  const edges = [...S.perimeter(area), ...S.windowSurfaces(window, area).filter(s => s.kind === 'wall')];
  assert.equal(edges.length, 6);
  for (const edge of edges)
    for (const sign of [1, -1]) {
      const name = edge.kind === 'wall' ? 'climb_wall' : edge.kind === 'ceiling' ? 'hang_move' : 'walk';
      const clip = { name, width: 768, height: 768 };
      const { rendered_back: b, rendered_forward: f, contact } = clipPose(clip);
      const d = { x: edge.d.x * sign, y: edge.d.y * sign };
      const [x, y] = poseFor(edge.n, d, clip);
      const vector = point =>
        [x[0] * point.x + x[1] * point.y, y[0] * point.x + y[1] * point.y].map(v => v || 0);
      assert.deepEqual(vector(b), [edge.n.x, edge.n.y]);
      assert.deepEqual(vector(f), [d.x || 0, d.y || 0]);
      assert.deepEqual(
        vector(contact).map((v, i) => v + [x, y][i][2]),
        [0, 0]
      );
      assert.equal(Math.abs(x[0] * y[1] - x[1] * y[0]), 1);
    }
  assert.deepEqual(poseFor(S.UP, S.LEFT, { width: 20, height: 20 }), [
    [-1, 0, 10],
    [0, 1, -20],
  ]);
});

test('filters windows, handles maximized bounds, and skips obstructed sides', () => {
  assert.equal(S.fullscreenLike(area, display, area), true);
  assert.equal(S.fullscreenLike(window, display, area), false);
  assert.equal(S.fullscreenLike({ ...display, width: 880 }, display, area), true);
  const blockedTop = { ...window, y: area.y + 50 };
  assert.equal(S.windowSurfaces(blockedTop, area).length, 0);
  const tight = { ...window, x: area.x, width: 600, height: 1000 };
  const arch = S.windowSurfaces(tight, area);
  assert.deepEqual(
    arch.map(edge => edge.id),
    ['window-top', 'window-right']
  );
  assert.equal(arch[1].end.y, area.y + area.height);
  assert.equal(
    S.selectTarget(
      [
        { ...window, id: 'tiny', width: 100 },
        { ...window, id: 'min', minimized: true },
        { ...window, id: 'dock', system: true },
        { ...window, id: 'pet', overlay: true },
        { ...window, id: 'remote', x: 940 },
        { ...window, id: 'bigger', width: 490, foreground: false },
        window,
      ],
      display
    ).id,
    'one'
  );
  assert.equal(
    S.selectTarget(
      [
        { ...window, id: 'big', foreground: false, height: 350 },
        { ...window, foreground: false },
      ],
      display
    ).id,
    'big'
  );
  const top = S.windowSurfaces(window, area)[1];
  assert.deepEqual([S.dropX(top, -10), S.dropX(top, 400), S.dropX(top, 999)], [290, 400, 570]);
});

function runner() {
  let now = 0;
  const machine = createPatrol({ area, display, random: () => 0.8, speedFor: () => force, hasAlert: true });
  function advance(obstacles, ms) {
    const snapshots = [];
    for (let i = 0; i < ms / 10; i++) {
      now += 10;
      snapshots.push(machine.step(now, 0.01, obstacles));
    }
    return snapshots;
  }
  return { machine, advance };
}

test('desktop reaches all four edges, with an intermediate corner pose', () => {
  const { advance } = runner();
  const frames = advance([], 8000);
  assert.deepEqual(new Set(frames.map(f => f.edge.id)), new Set(['floor', 'right', 'ceiling', 'left']));
  assert.ok(frames.some(f => f.state === 'turn' && Math.abs(f.n.x) > 0.1 && Math.abs(f.n.y) > 0.1));
  assert.ok(frames.every(f => f.mode === 'DESKTOP'));
  const route = S.perimeter(area);
  assert.equal(shortestDirection(route, route[0], 15, route[2], route[2].length - 15), -1);
});

test('stable window causes alert, urgent climb, straight drop and arch; closing returns to floor', () => {
  const { advance } = runner();
  assert.ok(advance([window], 1490).every(f => f.mode === 'DESKTOP'));
  const frames = advance([window], 20000);
  assert.ok(frames.some(f => f.mode === 'URGENT_CLIMB' && f.state === 'alert'));
  assert.ok(frames.some(f => f.mode === 'URGENT_CLIMB' && f.edge.id === 'ceiling'));
  assert.equal(new Set(frames.filter(f => f.mode === 'DROP').map(f => f.point.x)).size, 1);
  const patrol = frames.filter(f => f.mode === 'WINDOW');
  assert.ok(patrol.some(f => f.edge.id === 'window-right'));
  assert.ok(patrol.some(f => f.edge.id === 'window-left'));
  assert.ok(patrol.every(f => f.n.y < 0.001 && f.point.y <= window.y + window.height));
  const closed = advance([], 5000);
  assert.equal(closed[0].mode, 'RETURN');
  assert.ok(closed.some(f => f.mode === 'DESKTOP' && f.state === 'land'));
});

test('fullscreen and foreground switches use the return path rather than snapping', () => {
  const one = runner();
  assert.equal(one.advance([window], 20000).at(-1).mode, 'WINDOW');
  const full = one.advance([{ ...window, ...display }], 4500);
  assert.equal(full[0].mode, 'RETURN');
  assert.equal(full.at(-1).mode, 'DESKTOP');

  const two = runner();
  two.advance([window], 20000);
  const other = { ...window, id: 'two', x: 420 };
  const candidates = [other, { ...window, foreground: false }];
  assert.ok(two.advance(candidates, 2990).every(f => f.mode === 'WINDOW'));
  assert.ok(two.advance(candidates, 120).some(f => f.mode === 'RETURN'));
  const landed = two.advance(candidates, 20000);
  assert.ok(landed.some(f => f.mode === 'URGENT_CLIMB'));
  assert.equal(landed.at(-1).mode, 'WINDOW');
});

test('moving the window changes the anchor gradually', () => {
  const { advance } = runner();
  const before = advance([window], 20000).at(-1);
  const after = advance([{ ...window, x: window.x + 55 }], 10)[0];
  assert.equal(after.mode, 'WINDOW');
  assert.ok(Math.abs(after.point.x - before.point.x) < 55);
});

test('an explicit window drop can take the foreground frame from a floor pickup', () => {
  for (const [at, edge] of [
    [{ x: window.x + 110, y: window.y - 16 }, 'window-top'],
    [{ x: window.x - 10, y: window.y + 125 }, 'window-left'],
    [{ x: window.x + window.width + 12, y: window.y + 125 }, 'window-right'],
  ]) {
    const patrol = createPatrol({ area, display });
    patrol.hold(at, -1);
    patrol.release(at, {}, 1, [window]);
    const view = patrol.snapshot();
    assert.equal(view.mode, 'WINDOW');
    assert.equal(view.edge.id, edge);
    assert.equal(view.obstacle.id, window.id);
  }
  const patrol = createPatrol({ area, display });
  const at = { x: 340, y: 200 };
  patrol.hold(at, -1);
  patrol.release(at, {}, 1, [{ ...window, minimized: true }]);
  assert.equal(patrol.snapshot().state, 'fall');
});
