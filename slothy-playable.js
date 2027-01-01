// Copyright (c) 2026 sapkan. All rights reserved.
import { coatRenderer } from './slothy-fur.js';
import { gamePose } from './slothy-motion.js';
import {
  APPROVED_ZOOM,
  createCarryPose,
  approvedFlex,
  approvedGripInset,
  approvedPaws,
  approvedView,
  visibleWrist,
} from './slothy-approved.js';
import {
  PAINT_WIDTH,
  PAINT_HEIGHT,
  HIT_WIDTH,
  HIT_HEIGHT,
  sampleHitMask,
  maskBounds,
  fitToArea,
  hitAt,
  joinFootprints,
  paintFootprint,
  pointInFrame,
} from './slothy-placement.js';

const image = document.createElement('canvas');
const closeups = new WeakMap();
let bitmap;
let worker, workerReady, pending;
let software = false;
let epoch = 0;
let holding = false;
let painted, carry, releasePose;
let lightTime, lightKind, hammockEquipped;
let hammock;
let revision = 0;
let draw;
let nextFrame = 0;
let ready = false;
let visible = [0.05, 0.08, 0.95, 0.92];
let failed = false;
let enabled = false;
let loading = false;
let resets = [];
let displayed;
let heldCenter;
let releasedAt;
let renderedSupport;
let gripInset, lastPaint;

// The transparent texture travels in the same rotated desktop frame as the
// rendered mesh. It never enters the worker's silhouette / pickup bounds.
let feather, hitMask, maskTransform, fallbackMask;
export function paintLights(context, pose, time, area) {
  const m = context.getTransform();
  const sky = globalThis.SlothAccessories.sky(time, !!area && Math.hypot(m.a, m.b) < 0.65);
  const profile = Math.abs(Math.sin((pose.yaw * Math.PI) / 180));
  const w = 183 + 149 * profile,
    h = 171;
  const x = -w / 2,
    y = -h / 2 - 8;
  if (!area) {
    context.drawImage(sky, x, y, w, h);
    return;
  }
  // Convert the clip edges to texture space, so that the light dissolves
  // before touching a work-area edge even on a wall or an inverted perch.
  const ax = m.a / area.rx,
    bx = m.c / area.rx,
    ay = m.b / area.ry,
    by = m.d / area.ry;
  const cx = m.e / area.rx - 8 * bx,
    cy = m.f / area.ry - 8 * by;
  const left = area.x,
    right = left + area.width,
    top = area.y,
    bottom = top + area.height;
  let masked;
  function fade(distance, ux, uy) {
    const reach = (Math.abs(ux) * w) / 2 + (Math.abs(uy) * h) / 2;
    const width = Math.max(5, Math.hypot(ux, uy) * 26);
    if (distance > reach + width) return;
    if (!masked) {
      feather ??= document.createElement('canvas');
      if (feather.width !== sky.width || feather.height !== sky.height) {
        feather.width = sky.width;
        feather.height = sky.height;
      }
      masked = feather.getContext('2d');
      masked.globalCompositeOperation = 'copy';
      masked.drawImage(sky, 0, 0);
      masked.globalCompositeOperation = 'destination-in';
    }
    const nx = (ux * w) / sky.width,
      ny = (uy * h) / sky.height;
    const k = nx * nx + ny * ny;
    const startX = sky.width / 2 - (nx * (distance - 2)) / k,
      startY = sky.height / 2 - (ny * (distance - 2)) / k;
    const grad = masked.createLinearGradient(
      startX,
      startY,
      startX + (nx * width) / k,
      startY + (ny * width) / k
    );
    grad.addColorStop(0, 'transparent');
    grad.addColorStop(1, 'black');
    masked.fillStyle = grad;
    masked.fillRect(0, 0, sky.width, sky.height);
  }
  fade(cx - left, ax, bx);
  fade(right - cx, -ax, -bx);
  fade(cy - top, ay, by);
  fade(bottom - cy, -ay, -by);
  context.drawImage(masked ? feather : sky, x, y, w, h);
  return paintFootprint(m, x, y, w, h, area);
}

const flies = [
  { x: -102, y: -38, phase: 0.8 },
  { x: -58, y: -61, phase: 2.4 },
  { x: 15, y: -66, phase: 4.9 },
  { x: 97, y: -44, phase: 6.5 },
];

export function paintFireflies(context, time, area) {
  const matrix = context.getTransform();
  for (const { x, y, phase } of flies) {
    const px = x + 6 * Math.sin(time * 0.56 + phase);
    const py = y + 4 * Math.cos(time * 0.7 + phase);
    const pulse = 0.35 + 0.45 * Math.sin(time * 0.9 + phase) ** 2;
    let edge = 1;
    if (area) {
      const sx = (matrix.a * px + matrix.c * py + matrix.e) / area.rx;
      const sy = (matrix.b * px + matrix.d * py + matrix.f) / area.ry;
      edge = Math.max(
        0,
        Math.min(
          1,
          (Math.min(sx - area.x, sy - area.y, area.x + area.width - sx, area.y + area.height - sy) - 5) / 12
        )
      );
    }
    if (edge === 0) continue;
    context.save();
    context.globalAlpha *= pulse * edge;
    const glow = context.createRadialGradient(px, py, 0, px, py, 8);
    glow.addColorStop(0, '#fff6bb');
    glow.addColorStop(0.23, '#ffe49cbb');
    glow.addColorStop(1, '#ffe49c00');
    context.fillStyle = glow;
    context.fillRect(px - 8, py - 8, 16, 16);
    context.restore();
  }
  if (area) return paintFootprint(matrix, -116, -78, 227, 52, area);
}

const paintAmbient = (context, pose, kind, time, area) =>
  kind === 'aurora' ? paintLights(context, pose, time, area) : paintFireflies(context, time, area);

// The velvet is the existing 3D hammock mesh rendered on its own, with
// faded rope tips. Anchor it in screen coordinates, separate from pet roll.
function paintHammock(context, pose, area) {
  if (!hammock?.naturalWidth) return;
  const m = context.getTransform();
  const rx = area?.rx ?? 1;
  const ry = area?.ry ?? 1;
  const scale = Math.hypot(m.a / rx, m.b / ry);
  const cx = m.e / rx;
  const cy = m.f / ry;
  const profile = Math.abs(Math.sin((pose.yaw * Math.PI) / 180));
  const width = Math.min(176 + 88 * profile, area ? Math.max(0, area.width - 4) / scale : Infinity);
  if (width <= 0) return;
  const basinHeight = 53;
  const hem = Math.min(0, area ? (area.y + area.height - 1 - cy) / scale - basinHeight : 0);
  const ropeHeight = Math.max(0, Math.min(104, area ? hem + (cy - area.y - 1) / scale : 104));
  const left = area
    ? Math.max(
        (area.x + 2 - cx) / scale,
        Math.min(-width / 2, (area.x + area.width - 2 - cx) / scale - width)
      )
    : -width / 2;
  const ropeRows = 174;
  context.save();
  context.setTransform(scale * rx, 0, 0, scale * ry, m.e, m.f);
  const matrix = context.getTransform();
  if (ropeHeight > 0)
    context.drawImage(hammock, 0, 0, hammock.width, ropeRows, left, hem - ropeHeight, width, ropeHeight);
  context.drawImage(
    hammock,
    0,
    ropeRows,
    hammock.width,
    hammock.height - ropeRows,
    left,
    hem,
    width,
    basinHeight
  );
  context.restore();
  if (area) return paintFootprint(matrix, left, hem - ropeHeight, width, ropeHeight + basinHeight, area);
}

// Both lights stay inside the headpiece's silhouette bounds. The jewel and
// tip move with the rig, so light travels with the same camera and head yaw.
export function paintFinery(context, pose, bounds) {
  const { game, yaw } = pose;
  const hat = game.equipped?.hat;
  if (hat !== 'witch' && hat !== 'crown') return;
  const royal = hat === 'crown',
    t = game.fineryTime ?? 0;
  const side = game.crawlPose[0],
    angle = (yaw * Math.PI) / 180;
  const x = (-8.8 + 17.6 * side) * Math.cos(angle) - 20.8 * Math.sin(angle);
  const cx = x * APPROVED_ZOOM;
  const y =
    -APPROVED_ZOOM *
    (0.3 +
      (game.expression?.[2] ?? 0) * 0.4 +
      (game.expression?.[0] ?? 0) * 0.36 +
      game.crawlPose[3] * 1.25 -
      game.crawlPose[2] * 0.48);
  const pulse = 0.5 + 0.5 * Math.sin(t * 1.9);
  function glow(x, z, radius, color) {
    if (bounds) {
      const [l, t, r, b] = bounds;
      radius = Math.min(
        radius,
        x - (l - 0.5) * PAINT_WIDTH,
        (r - 0.5) * PAINT_WIDTH - x,
        z - (t - 0.5) * PAINT_HEIGHT,
        (b - 0.5) * PAINT_HEIGHT - z
      );
      if (radius < 1) return;
    }
    const fill = context.createRadialGradient(x, z, 0, x, z, radius);
    fill.addColorStop(0, color);
    fill.addColorStop(1, color.slice(0, 7) + '00');
    context.fillStyle = fill;
    context.fillRect(x - radius, z - radius, radius * 2, radius * 2);
  }
  if (royal) {
    glow(cx, y - 55, 31 + 4 * pulse, '#ffc87b44');
    for (const sign of [-1, 1]) glow(cx + sign * 24, y - 45, 20, '#ffc47b30');
  } else {
    const turn = angle - 2.75762 * side - 0.16 * (game.expression?.[1] ?? 0) - 0.1 * (game.gesture?.[2] ?? 0);
    const across = 0.190809 * Math.cos(turn) - 0.981627 * Math.sin(turn);
    const along = 0.981627 * Math.cos(turn) + 0.190809 * Math.sin(turn);
    glow(cx + across * 44 - along * 3.6, y - 54, 12 + 4 * pulse, '#ffda7155');
  }
}

function readyFrame(bounds, nextBitmap, pose, mask) {
  if (!mask && !nextBitmap) {
    // Only needed when OffscreenCanvas is unavailable. The worker supplies
    // alpha from the readback it already uses for the visible bounds.
    if (!fallbackMask) {
      const surface = document.createElement('canvas');
      surface.width = HIT_WIDTH;
      surface.height = HIT_HEIGHT;
      fallbackMask = surface.getContext('2d', { willReadFrequently: true });
      fallbackMask.globalCompositeOperation = 'copy';
    }
    fallbackMask.drawImage(image, 0, 0, HIT_WIDTH, HIT_HEIGHT);
    mask = sampleHitMask(fallbackMask.getImageData(0, 0, HIT_WIDTH, HIT_HEIGHT).data, HIT_WIDTH, HIT_HEIGHT);
    bounds ??= maskBounds(mask);
  }
  hitMask = mask;
  painted = pose;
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

function submit(view) {
  pending = view;
  worker.postMessage({ view, epoch });
}
function discardPending() {
  epoch++;
}

function startRenderer() {
  if (!enabled || worker || loading || draw || failed) return;
  if (typeof OffscreenCanvas === 'function' && typeof Worker === 'function') {
    try {
      startWorker();
      return;
    } catch {}
  }
  startFallback();
}

// Keep painting the last good pose during a graphics reset. A broken
// driver must never cause an unbounded worker / context creation loop.
function recoverGraphics(reason) {
  window.petHost?.rendererError?.('3D renderer: ' + reason);
  draw = undefined;
  const now = performance.now();
  resets = resets.filter(at => now - at < 60000);
  if (resets.length >= 2) {
    failed = true;
    document.documentElement.dataset.slothy3d = 'unavailable';
    displayed = maskTransform = undefined;
    return;
  }
  resets.push(now);
  document.documentElement.dataset.slothyBackend = 'recovering';
  nextFrame = 0;
  startRenderer();
}

function startFallback() {
  if (!enabled || loading || draw || failed) return;
  loading = true;
  const surface = document.createElement('canvas');
  coatRenderer(image, surface, { approved: true })
    .then(render => {
      draw = render;
      surface.addEventListener('webglcontextlost', () => {
        if (draw === render) recoverGraphics('WebGL context lost.');
      });
      document.documentElement.dataset.slothyBackend = 'canvas';
    })
    .catch(error => {
      failed = true;
      document.documentElement.dataset.slothy3d = 'unavailable';
      window.petHost?.rendererError?.('3D renderer: ' + error.message);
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
    if (ready && reason === 'WebGL context lost.') {
      recoverGraphics(reason);
      return;
    }
    if (reason) window.petHost?.rendererError?.('3D worker: ' + reason);
    startFallback();
  }
  renderer.onerror = event => {
    event.preventDefault();
    fallback(event.message);
  };
  renderer.onmessage = ({ data }) => {
    if (worker !== renderer) {
      data.bitmap?.close();
      return;
    }
    if (data.error) {
      fallback(data.error);
    } else if (data.ready) {
      workerReady = true;
      software = data.software;
      document.documentElement.dataset.slothyBackend = software ? 'worker-software' : 'worker';
    } else {
      const pose = pending;
      pending = false;
      if (data.epoch !== epoch || !enabled) {
        data.bitmap?.close();
        return;
      }
      let mask = data.alpha;
      if (data.pixels) {
        if (image.width !== data.width || image.height !== data.height) {
          image.width = data.width;
          image.height = data.height;
        }
        const pixels = new Uint8ClampedArray(data.pixels);
        mask = sampleHitMask(pixels, data.width, data.height);
        image.getContext('2d').putImageData(new ImageData(pixels, data.width, data.height), 0, 0);
      }
      readyFrame(data.visible, data.bitmap, pose, mask);
      if (software) nextFrame = performance.now() + Math.min(24, Math.max(8, data.renderMs * 0.45));
    }
  };
}

window.SlothyPlayable = {
  configure(active) {
    enabled = active;
    if (!active) {
      discardPending();
      holding = false;
      carry = releasePose = undefined;
      displayed = heldCenter = releasedAt = gripInset = lastPaint = maskTransform = undefined;
      lightKind = lightTime = hammockEquipped = undefined;
      revision++;
      return;
    }
    startRenderer();
  },
  isReady() {
    return enabled && ready && !failed;
  },
  closeup(canvas, zoom, fitting = false) {
    if (!enabled || failed || !ready) return false;
    const previous = closeups.get(canvas);
    if (
      previous?.revision === revision &&
      previous.fitting === fitting &&
      previous.zoom === zoom &&
      previous.w === canvas.width &&
      previous.h === canvas.height
    )
      return true;
    closeups.set(canvas, { revision, zoom, fitting, w: canvas.width, h: canvas.height });
    const context = canvas.getContext('2d');
    context.resetTransform();
    context.clearRect(0, 0, canvas.width, canvas.height);
    if (ready) {
      const current = bitmap ?? image;
      context.imageSmoothingQuality = 'high';
      // Frame the entire effect on narrow try-on cards. Leave the size
      // preview's requested zoom and other items alone.
      let scale = Math.min(canvas.width / PAINT_WIDTH, canvas.height / PAINT_HEIGHT) * zoom;
      let dy = 0;
      if (lightKind === 'aurora' || hammockEquipped) {
        scale = Math.min(scale, canvas.width / 340, canvas.height / 196);
        dy = 8 * scale;
      } else if (fitting) {
        const [l, t, r, b] = visible;
        scale = Math.min(
          scale,
          canvas.width / (PAINT_WIDTH * Math.max(0.5 - l, r - 0.5) * 2 + 6),
          canvas.height / (PAINT_HEIGHT * (b - t) + 12)
        );
        dy = (1 - t - b) * PAINT_HEIGHT * 0.5 * scale;
      }
      context.save();
      context.translate(canvas.width / 2, canvas.height / 2 + dy);
      context.scale(scale, scale);
      if (lightKind) paintAmbient(context, painted, lightKind, lightTime);
      if (hammockEquipped) paintHammock(context, painted);
      paintFinery(context, painted, visible);
      context.drawImage(current, -PAINT_WIDTH / 2, -PAINT_HEIGHT / 2, PAINT_WIDTH, PAINT_HEIGHT);
      context.restore();
    }
    return true;
  },
  // Sample only the pet, before the aura and the desktop are composited.
  // A point above the back or in the gap between the legs must pass through.
  hit(point) {
    if (!displayed || !ready || !maskTransform || !hitMask) return false;
    const { x, y } = maskTransform.transformPoint(point);
    return hitAt(hitMask, x, y);
  },
  wrist(index, scale) {
    if (!displayed || !ready || !painted?.game?.paws || failed || !enabled) return;
    const { center, d, n } = displayed;
    const p = visibleWrist(painted, index);
    return {
      x: center.x + scale * (d.x * p.x + n.x * p.y),
      y: center.y + scale * (d.y * p.x + n.y * p.y),
    };
  },
  grab(pointer) {
    if (!enabled || failed || !displayed || !ready) return undefined;
    return {
      offset: { x: displayed.center.x - pointer.x, y: displayed.center.y - pointer.y },
      d: displayed.d,
      n: displayed.n,
    };
  },
  drop(pointer, grab) {
    // The last move and button-up can both arrive between animation frames.
    if (!enabled || failed || !ready) return;
    heldCenter = { x: pointer.x + grab.offset.x, y: pointer.y + grab.offset.y };
    releasedAt = undefined;
    releasePose = painted;
    discardPending();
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
    let carried, releaseBlend;
    if (!!grabbed !== holding) {
      holding = !!grabbed;
      if (grabbed) {
        carry = createCarryPose(painted, drag.pointer, grabbed.d, grabbed.n);
        releasePose = undefined;
      } else {
        carry = undefined;
        releasePose = painted;
      }
      discardPending();
    }
    if (grabbed) {
      carried = carry(drag.pointer, elapsed, options.reducedMotion);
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
      const blend = options.reducedMotion ? 1 : Math.min(1, (now - releasedAt) / 180);
      releaseBlend = blend * blend * (3 - 2 * blend);
      const local = pointInFrame(heldCenter, frame);
      center = {
        x: local.x + (center.x - local.x) * blend,
        y: local.y + (center.y - local.y) * blend,
      };
      if (blend === 1) heldCenter = releasePose = undefined;
    }

    const support = options.surface + ':' + options.state + ':' + view.side;
    const request = workerReady && !pending && (!software || now >= nextFrame || renderedSupport !== support);
    if (request || (draw && (now > nextFrame || renderedSupport !== support))) {
      const game = gamePose(rig, options, onFloor, cursorX);
      if (game.equipped?.habitat === 'velvet-hammock') {
        game.equipped = { ...game.equipped, habitat: undefined };
      }
      let yaw = view.yaw;
      if (carried) {
        yaw = carried.yaw;
        game.paws = carried.paws;
        game.limbFlex = carried.limbFlex;
        game.crawlPose = carried.crawlPose;
      } else {
        game.paws = approvedPaws(
          rig.limbs,
          center,
          view,
          options.state === 'fall' || options.state === 'held'
        );
        game.crawlPose = view.pose;
        game.limbFlex = approvedFlex(rig.limbs, view);
        if (releasePose && releaseBlend !== undefined) {
          const blend = (from, to) => from + (to - from) * releaseBlend;
          yaw = blend(releasePose.yaw, yaw);
          for (const key of ['paws', 'crawlPose', 'limbFlex']) {
            game[key] = game[key].map((v, i) => blend(releasePose.game[key][i], v));
          }
        }
      }
      const frameView = { yaw, pitch: 0, size: 145, game, pixelRatio: window.devicePixelRatio };
      if (request) submit(frameView);
      else {
        try {
          const bounds = draw(frameView, true);
          bitmap?.close();
          bitmap = undefined;
          readyFrame(bounds, undefined, frameView);
          nextFrame = performance.now() + Math.max(8, performance.now() - now);
        } catch (error) {
          recoverGraphics(error.message);
        }
      }
      renderedSupport = support;
    }
    if (!ready || failed) return false;

    // Image X follows the support tangent. The camera selects the direction of travel.
    const flip = -1;
    const [l, t, r, b] = visible;
    const corners = [l, r].flatMap(x =>
      [t, b].map(y => {
        const along = (x - 0.5) * PAINT_WIDTH;
        const normal = (y - 0.5) * PAINT_HEIGHT * flip;
        return { x: along * d.x + normal * n.x, y: along * d.y + normal * n.y };
      })
    );
    const area = options.clipArea;
    if (area) center = fitToArea(center, corners, frame, area);
    context.save();
    context.translate(center.x, center.y);
    context.transform(d.x, d.y, n.x * flip, n.y * flip, 0, 0);
    if (area)
      options.paintRegion = paintFootprint(
        context.getTransform(),
        -PAINT_WIDTH / 2,
        -PAINT_HEIGHT / 2,
        PAINT_WIDTH,
        PAINT_HEIGHT,
        area
      );
    const aura = options.equipped?.aura;
    const kind = aura === 'aurora' || aura === 'fireflies' ? aura : undefined;
    const time = kind ? (options.reducedMotion ? 0 : Math.floor(options.time * 20) / 20) : undefined;
    const furnished = options.equipped?.habitat === 'velvet-hammock';
    if (furnished && !hammock) {
      hammock = new Image();
      hammock.onload = () => revision++;
      hammock.src = new URL('./assets/accessories/hammock-3d.webp', import.meta.url).href;
    }
    if (kind !== lightKind || time !== lightTime || furnished !== hammockEquipped) {
      lightKind = kind;
      lightTime = time;
      hammockEquipped = furnished;
      revision++;
    }
    let ambient;
    if (kind && !(kind === 'fireflies' && (grabbed || options.state === 'fall'))) {
      ambient = paintAmbient(context, painted, kind, time, area);
    }
    const supported =
      !grabbed &&
      !['held', 'fall'].includes(options.state) &&
      ['floor', 'window-top', 'ceiling', 'branch'].includes(options.kind) &&
      Math.abs(frame.n.y) > 0.92;
    const furnishedArea = furnished && supported ? paintHammock(context, painted, area) : undefined;
    options.lightRegion = joinFootprints(ambient, furnishedArea);
    if (area) {
      maskTransform = context.getTransform().inverse().scaleSelf(area.rx, area.ry);
      options.inputMask = hitMask;
    }
    paintFinery(context, painted, visible);
    context.drawImage(bitmap ?? image, -PAINT_WIDTH / 2, -PAINT_HEIGHT / 2, PAINT_WIDTH, PAINT_HEIGHT);
    context.restore();
    displayed = {
      center: frame.toWorld(center),
      d: grabbed ? grabbed.d : { x: frame.d.x * view.side, y: frame.d.y * view.side },
      n: grabbed ? grabbed.n : frame.n,
    };
    return corners.map(offset => ({ x: center.x + offset.x, y: center.y + offset.y }));
  },
};
