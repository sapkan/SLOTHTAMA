// Copyright (c) 2026 sapkan. All rights reserved.

// The draw rectangle includes room for a lifted limb or a tall hat.
export const PAINT_WIDTH = 364;
export const PAINT_HEIGHT = 256;

// Alpha is sampled before the room, lights or hammock are painted. Both
// software frames and the worker's small WebGL readback use the same grid.
export const HIT_WIDTH = 64;
export const HIT_HEIGHT = 45;
export function sampleHitMask(pixels, width, height) {
  const mask = new Uint8Array(HIT_WIDTH * HIT_HEIGHT);
  for (let y = 0; y < HIT_HEIGHT; y++) {
    const row = Math.floor(((y + 0.5) * height) / HIT_HEIGHT) * width;
    for (let x = 0; x < HIT_WIDTH; x++) {
      const col = Math.floor(((x + 0.5) * width) / HIT_WIDTH);
      mask[y * HIT_WIDTH + x] = pixels[(row + col) * 4 + 3];
    }
  }
  return mask;
}

// Expand by one cell around the small alpha readback for wisps of fur.
export function maskBounds(alpha) {
  const width = HIT_WIDTH,
    height = HIT_HEIGHT;
  let left = width,
    right = -1,
    top = height,
    bottom = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (alpha[y * width + x] < 24) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  if (right < 0) return;
  return [(left - 1) / width, (top - 1) / height, (right + 2) / width, (bottom + 2) / height];
}

export function hitAt(mask, x, y) {
  const col = Math.floor(HIT_WIDTH * (x / PAINT_WIDTH + 0.5));
  const row = Math.floor(HIT_HEIGHT * (y / PAINT_HEIGHT + 0.5));
  return col >= 0 && col < HIT_WIDTH && row >= 0 && row < HIT_HEIGHT && mask[row * HIT_WIDTH + col] > 18;
}

// Keep the fur and paws inside the work area during a handoff. A grip
// point on the edge can still put part of the rendered coat beyond it.
// The corners are offsets in rig space, independent of the light or sling.
export function fitToArea(center, corners, frame, area) {
  let left = Infinity,
    right = -Infinity,
    top = Infinity,
    bottom = -Infinity;
  for (const offset of corners) {
    const p = frame.toWorld({ x: center.x + offset.x, y: center.y + offset.y });
    left = Math.min(left, p.x);
    right = Math.max(right, p.x);
    top = Math.min(top, p.y);
    bottom = Math.max(bottom, p.y);
  }
  const shift = (min, max) => (min > max ? (min + max) / 2 : Math.max(min, Math.min(0, max)));
  const x = shift(area.x - left, area.x + area.width - right);
  const y = shift(area.y - top, area.y + area.height - bottom);
  if (!x && !y) return center;
  return {
    x: center.x + (x * frame.d.x + y * frame.d.y) / frame.scale,
    y: center.y + (x * frame.n.x + y * frame.n.y) / frame.scale,
  };
}

// Project the whole texture, including low-alpha pixels outside a sampled silhouette.
export function paintFootprint(matrix, x, y, width, height, clip) {
  const ax = matrix.a / clip.rx;
  const ay = matrix.b / clip.ry;
  const bx = matrix.c / clip.rx;
  const by = matrix.d / clip.ry;
  const cx = matrix.e / clip.rx + ax * (x + width / 2) + bx * (y + height / 2);
  const cy = matrix.f / clip.ry + ay * (x + width / 2) + by * (y + height / 2);
  const dx = (Math.abs(ax) * width + Math.abs(bx) * height) / 2;
  const dy = (Math.abs(ay) * width + Math.abs(by) * height) / 2;
  const left = Math.floor(cx - dx) - 2;
  const top = Math.floor(cy - dy) - 2;
  const right = Math.ceil(cx + dx) + 2;
  const bottom = Math.ceil(cy + dy) + 2;
  return { x: left, y: top, width: right - left, height: bottom - top };
}

export function joinFootprints(a, b) {
  if (!a || !b) return a ?? b;
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return {
    x,
    y,
    width: Math.max(a.x + a.width, b.x + b.width) - x,
    height: Math.max(a.y + a.height, b.y + b.height) - y,
  };
}

export function pointInFrame(point, frame) {
  const x = (point.x - frame.point.x) / frame.scale;
  const y = (point.y - frame.point.y) / frame.scale;
  return { x: frame.d.x * x + frame.d.y * y, y: frame.n.x * x + frame.n.y * y };
}

export function projectPaws(limbs, center, floor) {
  return limbs.flatMap(limb => {
    const point = limb.contact?.point ?? limb.end.position;
    return [
      (-2 * (point.x - center.x)) / PAINT_WIDTH,
      ((floor ? 2 : -2) * (point.y - center.y)) / PAINT_HEIGHT,
    ];
  });
}

// Solver order is far rear, far front, near rear, near front. Use the
// middle claws at the upper arc of the original Blender perch.
export const pawProjection = `
uniform bool usePaws;
uniform vec2 pawTargets[4];

vec2 pawCorrection(vec3 rest, int material) {
  if (!usePaws || (material != 0 && material != 5 && material != 7 && material != 9)) return vec2(0.);
  if (rest.z <= 21.) return vec2(0.);
  vec4 atY = vec4(24.1, -32.7, 14.25, -15.2);
  vec4 gaps = abs(atY - rest.y);
  // Use the side of the elbow below the wrist. Claws curl across the
  // branch center, so their position along the branch separates them.
  float elbow = 1.-smoothstep(38.,43.,rest.z);
  gaps += mix(vec4(0.,0.,12.,12.),vec4(12.,12.,0.,0.),step(0.,rest.x))*elbow;
  int paw = 0;
  if (gaps.y < gaps[paw]) paw = 1;
  if (gaps.z < gaps[paw]) paw = 2;
  if (gaps.w < gaps[paw]) paw = 3;
  vec3 claw = vec3(0.,atY[paw],46.25);
  return (pawTargets[paw]-project(movePoint(claw,5)).xy)*smoothstep(22.,43.5,rest.z);
}
`;
