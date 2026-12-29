// Copyright (c) 2026 sapkan. All rights reserved.
import { coatRenderer } from './slothy-fur.js';
import { gamePose } from './slothy-motion.js';
import { approvedFlex, approvedGripInset, approvedPaws, approvedView } from './slothy-approved.js';
import { PAINT_WIDTH, PAINT_HEIGHT, pointInFrame } from './slothy-placement.js';

const image = document.createElement('canvas');
const closeups = new WeakMap();
let bitmap;
let worker, workerReady, pending;
let software = false;
let epoch = 0;
let holding = false;
let revision = 0;
let draw;
let nextFrame = 0;
let ready = false;
let visible = [0.05, 0.08, 0.95, 0.92];
let failed = false;
let enabled = false;
let loading = false;
let displayed;
let heldCenter;
let releasedAt;
let renderedSupport;
let gripInset, lastPaint;

function readyFrame(bounds, nextBitmap) {
  if (nextBitmap) {
    bitmap?.close();
    bitmap = nextBitmap;
  }
  if (bounds) visible = bounds;
  revision++;
  if (!ready) {
    ready = true;
    document.documentElement.dataset.slothy3d = 'ready';
  }
}

function discardPending() {
  epoch++;
}

function startFallback() {
  if (loading || draw || failed) return;
  loading = true;
  coatRenderer(image, document.createElement('canvas'), { approved: true })
    .then(render => {
      draw = render;
      document.documentElement.dataset.slothyBackend = 'canvas';
    })
    .catch(error => {
      failed = true;
      window.petHost.rendererError('3D renderer: ' + error.message);
    })
    .finally(() => {
      loading = false;
    });
}

function startWorker() {
  const renderer = new Worker(new URL('./slothy-render-worker.js', import.meta.url), { type: 'module' });
  worker = renderer;
  function fallback(reason) {
    renderer.terminate();
    if (worker !== renderer) return;
    worker = undefined;
    workerReady = pending = false;
    if (reason) window.petHost.rendererError('3D worker: ' + reason);
    startFallback();
  }
  renderer.onerror = event => {
    event.preventDefault();
    fallback(event.message);
  };
  renderer.onmessage = ({ data }) => {
    if (data.error) {
      fallback(data.error);
    } else if (data.ready) {
      workerReady = true;
      software = data.software;
      document.documentElement.dataset.slothyBackend = software ? 'worker-software' : 'worker';
    } else {
      pending = false;
      if (data.epoch !== epoch || !enabled || holding) {
        data.bitmap?.close();
        return;
      }
      if (data.pixels) {
        nextFrame = performance.now() + Math.min(32, Math.max(4, data.renderMs * 0.26));
        if (image.width !== data.width || image.height !== data.height) {
          image.width = data.width;
          image.height = data.height;
        }
        image
          .getContext('2d', { willReadFrequently: true })
          .putImageData(new ImageData(new Uint8ClampedArray(data.pixels), data.width, data.height), 0, 0);
      }
      readyFrame(data.visible, data.bitmap);
    }
  };
}

window.SlothyPlayable = {
  configure(active) {
    enabled = active;
    if (!active) {
      discardPending();
      holding = false;
      displayed = heldCenter = releasedAt = gripInset = lastPaint = undefined;
      return;
    }
    if (worker || loading || draw || failed) return;
    if (typeof OffscreenCanvas === 'function' && typeof Worker === 'function') {
      try {
        startWorker();
        return;
      } catch {}
    }
    startFallback();
  },
  isReady() {
    return enabled && ready && !failed;
  },
  closeup(canvas, zoom) {
    if (!enabled || failed || !ready) return false;
    const previous = closeups.get(canvas);
    if (
      previous?.revision === revision &&
      previous.zoom === zoom &&
      previous.w === canvas.width &&
      previous.h === canvas.height
    )
      return true;
    closeups.set(canvas, { revision, zoom, w: canvas.width, h: canvas.height });
    const context = canvas.getContext('2d');
    context.resetTransform();
    context.clearRect(0, 0, canvas.width, canvas.height);
    if (ready) {
      const current = bitmap ?? image;
      context.imageSmoothingQuality = 'high';
      const width = Math.min(canvas.width, (canvas.height * current.width) / current.height) * zoom;
      const height = (width * current.height) / current.width;
      context.drawImage(current, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height);
    }
    return true;
  },
  grab(pointer) {
    if (!enabled || failed || !displayed || !ready) return undefined;
    return {
      offset: { x: displayed.center.x - pointer.x, y: displayed.center.y - pointer.y },
      d: displayed.d,
      n: displayed.n,
    };
  },
  paint(context, rig, options, cursorX, frame, drag) {
    if (!enabled || failed) return false;
    const onFloor = options.kind === 'floor' || options.kind === 'window-top' || options.state === 'fall';
    const view = approvedView(frame, onFloor, options.reducedMotion);
    const anchor = 9 * Math.abs(Math.sin((view.yaw * Math.PI) / 180));
    let center = { x: rig.spine[2].position.x - anchor, y: rig.spine[2].position.y };
    let d = { x: view.side, y: 0 };
    let n = { x: 0, y: 1 };
    const grabbed = drag?.dragging && drag.visual;
    const now = performance.now();
    const inset = approvedGripInset(rig.limbs, center);
    const elapsed = now - (lastPaint ?? now);
    gripInset =
      gripInset == null || options.reducedMotion
        ? inset
        : gripInset + (inset - gripInset) * (1 - Math.exp(-elapsed / 105));
    lastPaint = now;
    center.y -= gripInset;
    if (!!grabbed !== holding) {
      holding = !!grabbed;
      discardPending();
    }
    if (grabbed) {
      heldCenter = { x: drag.pointer.x + grabbed.offset.x, y: drag.pointer.y + grabbed.offset.y };
      center = pointInFrame(heldCenter, frame);
      const localDirection = v => ({
        x: v.x * frame.d.x + v.y * frame.d.y,
        y: v.x * frame.n.x + v.y * frame.n.y,
      });
      d = localDirection(grabbed.d);
      n = localDirection(grabbed.n);
      releasedAt = undefined;
    } else if (heldCenter) {
      releasedAt ??= now;
      const blend = Math.min(1, (now - releasedAt) / 180);
      const local = pointInFrame(heldCenter, frame);
      center = {
        x: local.x + (center.x - local.x) * blend,
        y: local.y + (center.y - local.y) * blend,
      };
      if (blend === 1) heldCenter = undefined;
    }

    const support = options.surface + ':' + options.state + ':' + view.side;
    const request = workerReady && !pending && (!software || now >= nextFrame);
    if (!grabbed && (request || (draw && (now > nextFrame || renderedSupport !== support)))) {
      const game = gamePose(rig, options, onFloor, cursorX);
      game.paws = approvedPaws(rig.limbs, center, view, options.state === 'fall' || options.state === 'held');
      game.crawlPose = view.pose;
      game.limbFlex = approvedFlex(rig.limbs, view);
      const frameView = { yaw: view.yaw, pitch: 0, size: 145, game, pixelRatio: window.devicePixelRatio };
      if (request) {
        pending = true;
        if (software) nextFrame = now + 1000 / 45;
        worker.postMessage({ view: frameView, epoch });
      } else {
        const bounds = draw(frameView, true);
        bitmap?.close();
        bitmap = undefined;
        readyFrame(bounds);
        nextFrame = performance.now() + Math.max(8, performance.now() - now);
      }
      renderedSupport = support;
    }
    if (!ready) return false;

    // Image X follows the support tangent. The camera selects the direction of travel.
    const flip = -1;
    context.save();
    context.translate(center.x, center.y);
    context.transform(d.x, d.y, n.x * flip, n.y * flip, 0, 0);
    context.drawImage(bitmap ?? image, -PAINT_WIDTH / 2, -PAINT_HEIGHT / 2, PAINT_WIDTH, PAINT_HEIGHT);
    context.restore();
    displayed = {
      center: frame.toWorld(center),
      d: grabbed ? grabbed.d : { x: frame.d.x * view.side, y: frame.d.y * view.side },
      n: grabbed ? grabbed.n : frame.n,
    };
    const [l, t, r, b] = visible;
    return [l, r].flatMap(x =>
      [t, b].map(y => {
        const along = (x - 0.5) * PAINT_WIDTH;
        const normal = (y - 0.5) * PAINT_HEIGHT * flip;
        return { x: center.x + along * d.x + normal * n.x, y: center.y + along * d.y + normal * n.y };
      })
    );
  },
};
