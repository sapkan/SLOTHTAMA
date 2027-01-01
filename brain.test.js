// Copyright (c) 2026 sapkan. All rights reserved.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const { sanitizeClips, chooseClip, speedForClip } = require('./clips');
const { perimeter, fromPlaced } = require('./surfaces');

const walk = { fps: 24, frame_count: 48, width: 768, height: 768, loop: true, stride_px: 192 };

test('only usable manifest entries produce clip paths and stride speed', () => {
  const clips = sanitizeClips({
    walk,
    climb: { ...walk, stride_px: -1 },
    sleep: { ...walk, width: 0 },
    '../outside': walk,
  });
  assert.deepEqual(Object.keys(clips), ['walk', 'climb']);
  assert.equal(chooseClip(clips, 'walk').name, 'walk');
  assert.equal(chooseClip(clips, 'hang').name, 'climb');
  assert.equal(chooseClip(clips, 'sleep'), null);
  assert.equal(chooseClip(clips, 'toString'), null);
  assert.equal(speedForClip(clips.walk, 1920, 6), 16);
  assert.equal(speedForClip(clips.walk, 3840, 6), 32);
  assert.equal(speedForClip(clips.climb, 1920, 6), 6);
  assert.equal(speedForClip({ ...clips.walk, loop: false }, 1920, 6), 6);
});

test('perimeter connects around an offset work area and placed branches project locally', () => {
  const sides = perimeter({ x: 10, y: 24, width: 400, height: 300 });
  assert.deepEqual(
    sides.map(item => item.kind),
    ['floor', 'wall', 'ceiling', 'wall']
  );
  for (let index = 0; index < sides.length; index++) {
    const current = sides[index];
    assert.deepEqual(current.point(current.length), sides[(index + 1) % sides.length].start);
  }

  const branch = { id: 'branch-1', start: { x: 100, y: 140 }, end: { x: 180, y: 140 }, angle: 0 };
  const [surface, ...extras] = fromPlaced([branch, branch, { ...branch, id: 'floor' }]);
  assert.equal(extras.length, 0);
  assert.equal(surface.kind, 'branch');
  assert.equal(surface.project({ x: 133, y: 105 }), 33);
  assert.deepEqual(surface.point(33), { x: 133, y: 140 });
});

function contextWith(overrides) {
  const context = vm.createContext(overrides);
  for (const name of [
    'config.js',
    'behavior.js',
    'clips.js',
    'surfaces.js',
    'physics.js',
    'pose.js',
    'patrol.js',
    'study-rig.js',
    'coat.js',
    'portrait.js',
    'study-art.js',
    'desktop-rig.js',
    'pet.js',
  ]) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, name), 'utf8'), context);
  }
  return context;
}

test('distance drives gait frames and a pending seek retains the last usable frame', () => {
  const video = { readyState: 2, currentTime: 0, pause() {}, addEventListener() {} };
  const cache = { getContext: () => ({ clearRect() {}, drawImage() {} }) };
  const context = contextWith({ document: { createElement: tag => (tag === 'video' ? video : cache) } });
  const player = context.SlothClips.createPlayer({ walk });
  const compositor = {
    drawImage(source) {
      assert.equal(source, cache);
    },
  };
  player.select('walk');
  assert.equal(video.src, 'app/assets/sloth/walk.webm');
  assert.equal(player.draw(compositor, { x: 0, y: 0, width: 128, height: 128 }, 8), true);
  assert.equal(video.currentTime, 0.5);
  video.readyState = 1;
  video.seeking = true;
  assert.equal(player.draw(compositor, { x: 0, y: 0, width: 128, height: 128 }, 12), true);
  player.stop();
  assert.equal(player.draw(compositor, { x: 0, y: 0, width: 128, height: 128 }, 12), false);
});

test('brain mounts procedural art, pets once, climbs a placed branch, then drops when removed', () => {
  let now = 0;
  let timerId = 0;
  let rect;
  let captured;
  let petCount = 0;
  let pointerId;
  let branches = [{ id: 'branch-1', start: { x: 150, y: 170 }, end: { x: 240, y: 170 }, angle: 0 }];
  const timers = new Map();
  const listeners = new Map();
  const windowListeners = new Map();
  const ctx = new Proxy(
    {},
    {
      get(target, name) {
        if (name === 'createLinearGradient' || name === 'createRadialGradient')
          return () => ({ addColorStop() {} });
        return target[name] ?? (() => {});
      },
    }
  );
  const canvas = {
    style: {},
    dataset: {},
    getContext: () => ctx,
    addEventListener: (name, callback) => listeners.set(name, callback),
    removeEventListener: name => listeners.delete(name),
    hasPointerCapture: id => pointerId === id,
    setPointerCapture: id => {
      pointerId = id;
    },
    releasePointerCapture: () => {
      pointerId = undefined;
    },
  };
  const context = contextWith({
    window: {
      innerWidth: 420,
      innerHeight: 350,
      devicePixelRatio: 2,
      addEventListener: (name, callback) => windowListeners.set(name, callback),
      removeEventListener: name => windowListeners.delete(name),
    },
    innerWidth: 420,
    innerHeight: 350,
    OffscreenCanvas: class {
      getContext() {
        return ctx;
      }
    },
    performance: { now: () => now },
    setTimeout: (callback, delay) => {
      timers.set(++timerId, { callback, time: now + delay });
      return timerId;
    },
    clearTimeout: id => timers.delete(id),
  });
  const advance = ms => {
    const target = now + ms;
    while (true) {
      const [id, entry] = [...timers].sort((a, b) => a[1].time - b[1].time)[0] || [];
      if (!entry || entry.time > target) break;
      timers.delete(id);
      now = entry.time;
      entry.callback();
    }
    now = target;
  };
  const pointer = (type, x, y) =>
    listeners.get(type)({
      type,
      button: 0,
      pointerId: 1,
      clientX: x,
      clientY: y,
    });

  const brain = context.SlothBrain.createBrain({
    canvas,
    clips: {},
    getPlacedSurfaces: () => branches,
    setRect: next => {
      rect = next;
    },
    setCapture: next => {
      captured = next;
    },
    onPet: () => {
      petCount++;
    },
  });
  brain.setLayout({ active: true, scaleFactor: 1, area: { x: 0, y: 20, width: 400, height: 300 } });
  advance(80);
  assert.equal(canvas.width, 840);
  assert.equal(brain.snapshot().point.y, 320);
  assert.ok(rect.width > 0);
  pointer('pointerdown', brain.snapshot().point.x, 290);
  assert.equal(captured, true);
  pointer('pointerup', brain.snapshot().point.x, 290);
  assert.equal(captured, false);
  assert.equal(petCount, 1);

  advance(45);
  pointer('pointerdown', brain.snapshot().point.x, 290);
  pointer('pointermove', 190, 170);
  advance(50);
  pointer('pointerup', 190, 170);
  advance(850);
  assert.equal(brain.snapshot().point.y, 170);
  assert.ok(brain.snapshot().point.x >= 190);
  branches = [];
  brain.refreshSurfaces();
  advance(1500);
  assert.equal(brain.snapshot().point.y, 320);
  assert.equal(petCount, 1);

  // A stale silhouette (for instance during a pickup) is smaller than the
  // region the renderer actually painted on its last frame. Exercise that
  // mismatch at fractional scaling using the normal desktop draw loop.
  const cleared = [];
  ctx.clearRect = (...rect) => cleared.push(rect);
  context.window.devicePixelRatio = 1.25;
  context.SlothyPlayable = {
    configure() {},
    paint(_ctx, _rig, options) {
      options.paintRegion = { x: 80.5, y: 25.5, width: 149, height: 129 };
      return [{ x: 0, y: 30 }];
    },
  };
  brain.setLayout({ active: true, desktop3D: true, area: { x: 0, y: 20, width: 400, height: 300 } });
  advance(125);
  assert.ok(
    cleared.some(([x, y, width, height]) => x === 100 && y === 31 && width === 187 && height === 163),
    'clear the entire previous bitmap footprint, rounded out to device pixels'
  );
  assert.ok(rect.width < 149, 'clearing bounds must not enlarge the sloth input region');
  brain.setLayout({ active: false });
  assert.equal(canvas.width, 1, 'hiding releases the full-size backing store');

  brain.destroy();
  assert.equal(rect, null);
  assert.equal(timers.size, 0);
  assert.equal(listeners.size, 0);
  assert.equal(windowListeners.size, 0);
});
