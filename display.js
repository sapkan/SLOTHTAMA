// Copyright (c) 2026 sapkan. All rights reserved.
const { MAX_REGIONS } = require('./config');

function layoutFor(display, contentBounds, active) {
  const { workArea } = display;
  const left = Math.max(workArea.x, contentBounds.x);
  const top = Math.max(workArea.y, contentBounds.y);
  const right = Math.min(workArea.x + workArea.width, contentBounds.x + contentBounds.width);
  const bottom = Math.min(workArea.y + workArea.height, contentBounds.y + contentBounds.height);
  return {
    active,
    displayId: String(display.id),
    scaleFactor: display.scaleFactor,
    area: {
      x: left - contentBounds.x,
      y: top - contentBounds.y,
      width: Math.max(0, right - left),
      height: Math.max(0, bottom - top),
    },
  };
}

function windowBoundsFor(display, linux) {
  const bounds = { ...display.bounds };
  // Chromium shrinks exact monitor-sized X11 windows to avoid implicit fullscreen.
  if (linux) bounds.width += 1;
  return bounds;
}

function clipRegions(rectangles, contentBounds) {
  if (!Array.isArray(rectangles)) return [];
  const clipped = [];
  for (const rect of rectangles.slice(0, MAX_REGIONS)) {
    if (!rect || typeof rect !== 'object') continue;
    const { x, y, width, height } = rect;
    if (![x, y, width, height].every(Number.isFinite) || width <= 0 || height <= 0) continue;
    const left = Math.max(0, Math.floor(x));
    const top = Math.max(0, Math.floor(y));
    const right = Math.min(contentBounds.width, Math.ceil(x + width));
    const bottom = Math.min(contentBounds.height, Math.ceil(y + height));
    if (right > left && bottom > top) {
      clipped.push({ x: left, y: top, width: right - left, height: bottom - top });
    }
  }
  return clipped;
}

module.exports = { layoutFor, windowBoundsFor, clipRegions };
