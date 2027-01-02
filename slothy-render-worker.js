// Copyright (c) 2026 sapkan. All rights reserved.
import './wellness.js';
import { coatRenderer } from './slothy-fur.js';
import { HIT_WIDTH as width, HIT_HEIGHT as height, maskBounds, sampleHitMask } from './slothy-placement.js';

const surface = new OffscreenCanvas(1, 1);

const mask = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true });
let sampleAt = 0;
let silhouette;

function measure(bitmap) {
  mask.clearRect(0, 0, width, height);
  mask.drawImage(bitmap, 0, 0, width, height);
  const { data } = mask.getImageData(0, 0, width, height);
  const alpha = sampleHitMask(data, width, height);
  const visible = maskBounds(alpha);
  if (visible) return { visible, alpha };
}

try {
  surface.addEventListener('webglcontextlost', () => postMessage({ error: 'WebGL context lost.' }));
  const draw = await coatRenderer(null, surface, { approved: true, direct: true });
  addEventListener('message', ({ data: { view, epoch } }) => {
    try {
      const started = performance.now();
      const result = draw(view, !!view.moving);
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
