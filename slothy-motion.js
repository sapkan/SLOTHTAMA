// Copyright (c) 2026 sapkan. All rights reserved.

export const motion = `
uniform vec4 movement;
uniform vec4 expression;
uniform vec4 gesture;
uniform vec3 coatTint;
uniform float gameplay;

// Local axes of the approved sculpt from tools/slothy3d/sculpt.py.
const vec3 crown = vec3(2.26, -24.3, 15.84);
const mat3 faceBasis = mat3(
  vec3(.95910, .26238, .10626),
  vec3(-.26476, .96428, .00868),
  vec3(-.10019, -.03646, .99430)
);

float headBlend(vec3 p, int material) {
  if (material == 8 || (material >= 1 && material <= 4)) return 1.;
  if (material == 5 || material == 9) return 0.;
  vec3 local = transpose(faceBasis) * (p - crown);
  return (1.-smoothstep(2.5, 11., local.y))
       * (1.-smoothstep(10.2, 15., abs(local.x)))
       * (1.-smoothstep(10.2, 14.8, local.z));
}

mat2 turnFace() {
  // Keep enough of the second eye and smile visible at desktop size.
  float cameraSide = clamp(eye.x*1.15, -1., 1.);
  float yaw = mix(.67, .75, movement.x) * cameraSide - .265 + expression.y;
  return mat2(cos(yaw), sin(yaw), -sin(yaw), cos(yaw));
}

vec3 faceVolume() {
  return vec3(1.25, .91, mix(1.23, 1.30, movement.x));
}

float torsoMass(vec3 rest, float head) {
  // Put the extra volume through the chest, abdomen and high haunches.
  // Leave the lower arms and the painted claw contacts in their rest rig.
  float ends = 1.-smoothstep(17., 30., abs(rest.y+1.));
  float paw = 1.-smoothstep(23., 40., rest.z);
  return ends*paw*(1.-head);
}

vec3 facePose(vec3 rest, int material) {
  vec3 local = transpose(faceBasis) * (rest - crown);
  vec2 eye = vec2(local.x < 0. ? -3.86 : 3.86, 1.29);
  vec2 socket = local.xz - eye;
  float lids = 1.-smoothstep(1., 3.4, length(socket));
  float mask = 1.-smoothstep(-7.1, -5.8, local.y);
  local.xz += socket * (.30 * lids * mask);
  if (material == 1 || material == 2) local.z = mix(local.z, eye.y, expression.w * .83);

  // Full cheeks, a taller brow and a short, rounded muzzle.
  local *= faceVolume();
  local.z -= gesture.w * (1.-smoothstep(-7., -4., local.y)) * (1.-smoothstep(-3.5, -1., local.z));
  vec3 shape = faceBasis * local;
  shape.xy = turnFace() * shape.xy;
  vec3 pivot = crown;
  pivot.z = mix(crown.z, (44.-crown.z) * .69, movement.x);
  pivot.z += expression.z + expression.x - .95*movement.x;
  pivot.y += gesture.z + movement.w * 1.3;
  return pivot + shape;
}

vec3 movePoint(vec3 p, int material) {
  if (gameplay < .5 || material == 6 || material == 10) return p;
  vec3 rest = p;
  float head = headBlend(rest, material);
  if (head >= .999) return facePose(rest, material);

  float floorPose = movement.x;
  float limb = smoothstep(19.,43.,rest.z) * (1. - head * (1.-smoothstep(28.,38.,rest.z)));
  bool front = rest.y < 0.;
  bool nearSide = rest.x > 0.;
  float foot = (front ? 1. : 0.) + (nearSide ? 2. : 0.);
  float cycle = fract(movement.y - foot*.25);
  float swing = smoothstep(0.,.12,cycle) * (1.-smoothstep(.12,.25,cycle));
  float stride = movement.z * mix(-.5, .5, smoothstep(0.,.25,cycle));
  stride *= 1.-smoothstep(.25,1.,cycle);
  p.y += limb * (stride + (front && nearSide ? gesture.x : 0.));
  p.y *= 1. - movement.w*.13;
  p.x += expression.x*.32*(1.-limb);
  p.z -= movement.w * (1.-limb) * (1.+abs(p.y)*.047);

  // Give the sloth a deep barrel chest, full belly and tucked shoulders.
  // Ground inversion puts this extra belly volume nearer the support.
  float body = torsoMass(rest, head);
  float ribcage = 15.4 + clamp(rest.y*.19,-2.8,3.8);
  p.x *= 1.+.43*body;
  p.y = mix(p.y, p.y*.93, body);
  float crouch = floorPose * (1.2 + .8*smoothstep(-4., 18., rest.y));
  p.z += ((rest.z-ribcage)*.48 + 4.6 + crouch)*body;
  p.x = mix(p.x, -p.x, floorPose);
  p.z = mix(p.z, (44.-p.z)*.69, floorPose);
  p.z += mix(-1.,1.,floorPose) * limb * (swing*movement.z*.8 + (front && nearSide ? gesture.y : 0.));
  p.z += expression.x*(1.-limb)*.8;
  if (head <= .001) return p;
  return mix(p, facePose(rest, material), head);
}

vec3 moveNormal(vec3 normal, vec3 rest, int material) {
  if (gameplay < .5 || material == 6 || material == 10) return normal;
  float head = headBlend(rest, material);
  float body = torsoMass(rest, head);
  vec3 shaped = normal / vec3(1.+.43*body,1.-.07*body,1.+.48*body);
  vec3 torso = mix(shaped, vec3(-shaped.x,shaped.y,-shaped.z/.69), movement.x);
  if (head <= .001) return normalize(torso);
  vec3 face = faceBasis * (transpose(faceBasis)*normal / faceVolume());
  face.xy = turnFace() * face.xy;
  vec3 result = mix(torso, face, head);
  return dot(result,result) > .0001 ? normalize(result) : normalize(face);
}

`;

const reactions = new Map([
  ['feed', [2, 1.2]],
  ['stretch', [4, 2]],
  ['reach', [5, 2]],
  ['scratch', [2, -1]],
  ['pet', [1.5, 2]],
  ['happy', [2, 2]],
  ['yawn', [1, 3]],
  ['wake', [1, 2]],
  ['lick', [1, -1]],
  ['rake', [2, -1]],
  ['sniff', [0, 2]],
  ['cling', [2, -2]],
  ['dig', [3, -1]],
  ['shy', [1, -2]],
  ['look', [0, 1]],
]);

export function gamePose(rig, options, planted, faceTurn) {
  const { activity, sleepBlend = 0, blink = 0 } = rig.view;
  const progress = options.intent?.progress ?? 0;
  const envelope = Math.sin(Math.PI * Math.max(0, Math.min(1, progress)));
  const [reach, lift] = reactions.get(activity) ?? [0, 0];
  const extension = ['reach', 'idleReach', 'stretch', 'dig'].includes(activity) ? -reach : reach;
  const scratch = activity === 'scratch' || activity === 'rake';
  const jaw = activity === 'yawn' ? envelope * 1.2 : activity === 'feed' ? envelope * 0.35 : 0;
  const reduced = options.reducedMotion;
  const tints = {
    Cocoa: [0.74, 0.64, 0.58],
    Honey: [1.13, 1.03, 0.81],
    Ash: [0.82, 0.88, 0.99],
    Cinnamon: [1.16, 0.85, 0.66],
  };
  return {
    movement: [planted ? 1 : 0, options.time / 10.4, activity === 'move' ? 4 : 0, 1.5 * sleepBlend],
    expression: [
      reduced ? 0 : Math.sin(options.time * (sleepBlend ? 1.7 : 2.8)) * 0.8,
      faceTurn * 0.2 * (1 - sleepBlend),
      lift * envelope - 1.7 * sleepBlend,
      Math.max(blink, sleepBlend),
    ],
    gesture: [
      extension * envelope,
      envelope * (scratch ? 1.8 + Math.sin(options.time * 4) : reach * 0.55),
      sleepBlend * 2.6,
      jaw,
    ],
    fineryTime: reduced ? 0 : options.time,
    equipped: options.equipped,
    dye: options.dye,
    coatTint: tints[options.fur] ?? [1, 1, 1],
  };
}
