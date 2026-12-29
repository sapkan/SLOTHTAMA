// Copyright (c) 2026 sapkan. All rights reserved.

// The draw rectangle includes room for a lifted limb or a tall hat.
export const PAINT_WIDTH = 364;
export const PAINT_HEIGHT = 256;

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
