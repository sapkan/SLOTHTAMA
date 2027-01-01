// Copyright (c) 2026 sapkan. All rights reserved.
import './wellness.js';
import { coatRenderer } from './slothy-fur.js';
import { HIT_WIDTH as width, HIT_HEIGHT as height, sampleHitMask } from './slothy-placement.js';

const surface = new OffscreenCanvas(1, 1);

const mask = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true });
let sampleAt = 0;
let silhouette;

function measure(bitmap) {
  mask.clearRect(0, 0, width, height);
  mask.drawImage(bitmap, 0, 0, width, height);
  const { data } = mask.getImageData(0, 0, width, height);
  let left = width,
    right = -1,
    top = height,
    bottom = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] < 24) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  if (right < 0) return;
  // A cell is only a few screen pixels. Include its neighbors for wisps.
  return {
    visible: [(left - 1) / width, (top - 1) / height, (right + 2) / width, (bottom + 2) / height],
    alpha: sampleHitMask(data, width, height),
  };
}

try {
  surface.addEventListener('webglcontextlost', () => postMessage({ error: 'WebGL context lost.' }));
  const draw = await coatRenderer(null, surface, { approved: true, direct: true });
  addEventListener('message', ({ data: { view, epoch } }) => {
    try {
      const started = performance.now();
      const result = draw(view, true);
      if (result.pixels) {
        postMessage({ ...result, epoch, renderMs: performance.now() - started }, [result.pixels]);
        return;
      }
      const { bitmap } = result;
      const now = performance.now();
      if (now >= sampleAt) {
        silhouette = measure(bitmap) ?? silhouette;
        sampleAt = now + 90;
      }
      postMessage({ bitmap, ...silhouette, epoch }, [bitmap]);
    } catch (error) {
      postMessage({ error: error.message });
    }
  });
  postMessage({ ready: true, software: draw.software });
} catch (error) {
  postMessage({ error: error.message });
}
