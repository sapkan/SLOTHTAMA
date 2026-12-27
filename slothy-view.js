// Copyright (c) 2026 sapkan. All rights reserved.
import { coatRenderer } from './slothy-fur.js';

const angles = {
  front: { yaw: 0, pitch: 5, face: false },
  quarter: { yaw: 45, pitch: 9, face: false },
  side: { yaw: 90, pitch: 5, face: false },
  back: { yaw: 180, pitch: 5, face: false },
  face: { yaw: 15, pitch: 2, face: true },
};
const bridge = window.slothyView;
const canvas = document.querySelector('#sloth');
const surface = document.createElement('canvas');
const status = document.querySelector('#status');
const bubbleSize = document.querySelector('#size');
const sizeValue = document.querySelector('#size-value');
const angleButtons = document.querySelectorAll('[data-view]');
const view = { ...angles.quarter, size: Number(bubbleSize.value) };
let draw;
let frame = 0;
let settle = 0;
let visible = true;
let drag;
let moving = false;
let frames = 0;
let generation = 0;

function stop() {
  cancelAnimationFrame(frame);
  clearTimeout(settle);
  frame = settle = 0;
}

function redraw(preview = false) {
  if (!draw || !visible || document.hidden) return;
  moving = preview;
  if (!frame) {
    frame = requestAnimationFrame(() => {
      frame = 0;
      draw(view, moving);
      canvas.dataset.frames = String(++frames);
      canvas.dataset.quality = moving ? 'interactive' : 'full';
      status.hidden = true;
    });
  }
  clearTimeout(settle);
  if (preview) settle = setTimeout(() => redraw(), 200);
}

function select(name) {
  const next = angles[name];
  for (const button of angleButtons) {
    button.setAttribute('aria-pressed', String(button.dataset.view === name));
  }
  if (next) {
    Object.assign(view, next);
    redraw();
  }
}

function setSize(preview) {
  view.size = Number(bubbleSize.value);
  sizeValue.value = `${view.size}%`;
  redraw(preview);
}

function turn(yaw, pitch) {
  view.yaw = (view.yaw + yaw) % 360;
  view.pitch = Math.max(-70, Math.min(85, view.pitch + pitch));
  select(null);
  redraw(true);
}

for (const button of angleButtons) {
  button.addEventListener('click', () => select(button.dataset.view));
}
bubbleSize.addEventListener('input', () => setSize(true));
bubbleSize.addEventListener('change', () => setSize(false));
document.querySelector('#reset').addEventListener('click', () => {
  bubbleSize.value = bubbleSize.defaultValue;
  setSize(false);
});
canvas.addEventListener('pointerdown', event => {
  if (drag || event.button !== 0) return;
  canvas.setPointerCapture(event.pointerId);
  drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
});
canvas.addEventListener('pointermove', event => {
  if (drag?.id !== event.pointerId) return;
  turn((drag.x - event.clientX) * 0.43, (event.clientY - drag.y) * 0.4);
  drag.x = event.clientX;
  drag.y = event.clientY;
});
canvas.addEventListener('lostpointercapture', event => {
  if (drag?.id !== event.pointerId) return;
  drag = undefined;
  redraw();
});
canvas.addEventListener('keydown', event => {
  const directions = { ArrowLeft: [-7, 0], ArrowRight: [7, 0], ArrowUp: [0, 5], ArrowDown: [0, -5] };
  const offset = directions[event.key];
  if (!offset) return;
  event.preventDefault();
  turn(...offset);
});

const desktop = document.querySelector('#desktop');
desktop.hidden = new URLSearchParams(location.search).has('opaque');
desktop.addEventListener('click', () => {
  const enabled = document.body.classList.toggle('desktop');
  desktop.setAttribute('aria-pressed', String(enabled));
  desktop.textContent = enabled ? 'Studio view' : 'Desktop view';
  bridge?.desktop(enabled);
});
document.querySelector('#close').addEventListener('click', () => bridge?.close());
document.querySelector('#minimize').addEventListener('click', () => bridge?.minimize());
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') bridge?.close();
});
function onVisibilityChanged() {
  if (visible && !document.hidden) redraw();
  else stop();
}
bridge?.onVisible(next => {
  visible = next;
  onVisibilityChanged();
});
document.addEventListener('visibilitychange', onVisibilityChanged);
new ResizeObserver(() => redraw(true)).observe(canvas);

async function openCoat() {
  const request = ++generation;
  try {
    const render = await coatRenderer(canvas, surface);
    if (request !== generation) return;
    draw = render;
    redraw();
  } catch (error) {
    if (request !== generation) return;
    console.error('Slothy preview:', error);
    status.textContent = 'The 3D preview could not start. Close this window to return to Slothy.';
  }
}
surface.addEventListener('webglcontextlost', event => {
  event.preventDefault();
  ++generation;
  draw = undefined;
  stop();
  status.textContent = 'The graphics renderer paused. Waiting for it to recover…';
  status.hidden = false;
});
surface.addEventListener('webglcontextrestored', openCoat);
openCoat();
