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

export function hitAt(mask, x, y) {
  const col = Math.floor(HIT_WIDTH * (x / PAINT_WIDTH + 0.5));
  const row = Math.floor(HIT_HEIGHT * (y / PAINT_HEIGHT + 0.5));
  return col >= 0 && col < HIT_WIDTH && row >= 0 && row < HIT_HEIGHT && mask[row * HIT_WIDTH + col] > 18;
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
