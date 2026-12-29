// Copyright (c) 2026 sapkan. All rights reserved.

// Centimetres in Slothy-original-approved.blend. The four landmarks are the
// middle claw tips in desktop-rig order (far rear, far front, near rear, near front).
export const APPROVED_ZOOM = 3.8;
const CLAW_TIPS = [
  [9.64, 11.05, 1.02],
  [7.04, -33.45, 1.22],
  [-11.76, 25.85, 1.62],
  [-13.66, -20.45, 1.32],
];

export function approvedView(frame, grounded, reducedMotion) {
  // Use the support's fixed tangent for the screen. The route's forward
  // tangent flips halfway through a reversal, but the camera does not.
  const side = frame.d.y * frame.n.x - frame.d.x * frame.n.y < 0 ? -1 : 1;
  const progress = frame.route?.reversing;
  const start = progress >= 0.5 ? -side : side;
  const turn = progress == null ? 0 : smoothstep(0, 1, progress);
  const step = grounded && frame.gait?.moving && !reducedMotion ? frame.gait : null;
  const transfer = step ? Math.sin(Math.PI * step.phase) ** 2 : 0;
  const lean = step ? (step.index < 2 ? 1 : -1) * transfer : 0;
  const yaw = 90 * start * (2 * turn - 1) + (progress == null ? lean * 4.5 : 0);
  // At the opposite profile the head looks back toward the viewer.
  // Shift the crown across the nape as it turns, with no change to the bind mesh.
  const opposite = (Math.sin((yaw * Math.PI) / 180) + 1) / 2;
  const pivot = grounded && !reducedMotion ? 4 * turn * (1 - turn) : 0;
  return { side, yaw, step, pose: [opposite, lean, transfer, pivot] };
}

// The patrol's torso offset includes room for the flat rig. The 3D model
// needs a shorter distance from the grip plane on walls and ceilings.
export function approvedGripInset(limbs, center) {
  let total = 0;
  let height = 0;
  for (const { contact } of limbs) {
    if (!contact) continue;
    const weight = smoothstep(0.45, 0.93, contact.normal.y);
    total += weight;
    height += weight * (center.y - contact.point.y);
  }
  if (!total) return 0;
  return clamp((height / total - 58) / 86) * 86 * clamp(total / 2);
}

function limitGrip(x, z, radiusX, radiusZ, normal) {
  const u = x / radiusX;
  const v = z / radiusZ;
  const length = Math.hypot(u, v);
  if (length <= 1) return [x, z];

  if (normal) {
    // If the requested grip is beyond the mesh's reach, keep the claw on
    // the support by finding the nearest reachable point along its tangent.
    const tangentX = normal.y / radiusX;
    const tangentZ = -normal.x / radiusZ;
    const lengthT = Math.hypot(tangentX, tangentZ);
    if (lengthT > 0) {
      const a = tangentX / lengthT;
      const b = tangentZ / lengthT;
      const along = u * a + v * b;
      const across = u * b - v * a;
      if (Math.abs(across) < 1) {
        const end = Math.sign(along) * Math.sqrt(1 - across * across);
        return [(a * end + b * across) * radiusX, (b * end - a * across) * radiusZ];
      }
    }
  }
  return [x / length, z / length];
}

export function approvedPaws(limbs, center, view, airborne = false) {
  const angle = (view.yaw * Math.PI) / 180;
  const rightX = Math.cos(angle);
  const rightY = Math.sin(angle);
  return limbs.flatMap((limb, i) => {
    const { point, normal } = limb.contact ?? {};
    if (airborne && !point) {
      // Catch and release can leave a faraway wrist on the previous
      // surface for a frame. Fold the paws in while the body is airborne.
      return [(rightX * CLAW_TIPS[i][0] + rightY * CLAW_TIPS[i][1]) * -0.16, 2.1];
    }
    const x = point?.x ?? limb.end.position.x;
    const y = point?.y ?? limb.end.position.y - 8;
    const along = x + (normal?.x ?? 0) * 0.75;
    const above = y + (normal?.y ?? 1) * 0.75;
    const [tipX, tipY, tipZ] = CLAW_TIPS[i];
    const [rootX, rootY, rootZ] = SHOULDERS[i];
    const root = rightX * rootX + rightY * rootY;
    const span = LIMB_REACH[i];
    const [reachX, reachZ] = limitGrip(
      (view.side * (along - center.x)) / APPROVED_ZOOM - root,
      (above - center.y) / APPROVED_ZOOM + 12.5 - rootZ,
      span * (0.62 + 0.38 * Math.abs(rightY)),
      span,
      normal && { x: normal.x * view.side, y: normal.y }
    );
    return [root + reachX - (rightX * tipX + rightY * tipY), rootZ + reachZ - tipZ];
  });
}

export function approvedFlex(limbs, view) {
  const { step } = view;
  return limbs.map((limb, i) => {
    if (!step || step.index !== i || limb.planted) return 0;
    // As the wrist travels, flex the elbow without moving the shoulder or claw.
    const arc = Math.sin(Math.PI * clamp(step.phase / 0.74)) ** 2;
    const jointLift = limb.hinge.position.y - limb.end.position.y;
    return arc * (0.85 + 1.3 * clamp(jointLift / 34));
  });
}

const SHOULDERS = [
  [6.1, 16.5, 10.7],
  [6, -7.6, 13.2],
  [-6, 20.2, 12.5],
  [-6, -6.4, 13.2],
];
const ELBOWS = [
  [8, 14.4, 9],
  [8.1, -17.7, 5.8],
  [-11, 28.1, 9],
  [-12, -8, 5.6],
];
export const APPROVED_WRISTS = [
  [9.5, 13.4, 3.1],
  [6.9, -31.1, 3.3],
  [-11.9, 28.2, 3.7],
  [-13.8, -18.1, 3.4],
];

// Preserve the sculpt's individual forearm and hind-leg proportions.
const LIMB_REACH = SHOULDERS.map((root, i) => {
  const elbow = ELBOWS[i];
  const tip = CLAW_TIPS[i];
  const length = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  return length(root, elbow) + length(elbow, tip) + (i % 2 ? 1.6 : 1);
});

const glslVector = a => 'vec3(' + a.map(n => n.toFixed(2)).join(',') + ')';
const clamp = t => Math.min(1, Math.max(0, t));
function smoothstep(lo, hi, value) {
  const t = clamp((value - lo) / (hi - lo));
  return t * t * (3 - 2 * t);
}
const segments = SHOULDERS.map((root, i) =>
  [
    [root, ELBOWS[i]],
    [ELBOWS[i], APPROVED_WRISTS[i]],
  ].map(([a, b], j) => {
    const [dx, dy, dz] = b.map((value, axis) => value - a[axis]);
    return [
      a[0],
      a[1],
      a[2],
      dx,
      dy,
      dz,
      1 / (dx * dx + dy * dy + dz * dz),
      j === 0 ? 0 : 0.43,
      j === 0 ? 0.43 : 0.57,
    ];
  })
);
function closestLeg(x, y, z) {
  let closest = Infinity,
    progress = 0,
    leg = 0;
  for (const [i, pair] of segments.entries()) {
    for (const [px, py, pz, dx, dy, dz, inv, start, span] of pair) {
      const u = x - px,
        v = y - py,
        w = z - pz;
      const t = clamp((dx * u + dy * v + dz * w) * inv);
      const xGap = u - dx * t,
        yGap = v - dy * t,
        zGap = w - dz * t;
      const d = xGap * xGap + yGap * yGap + zGap * zGap;
      if (d < closest) {
        closest = d;
        progress = start + span * t;
        leg = i;
      }
    }
  }
  return [Math.sqrt(closest), progress, leg];
}

function garmentCuts(x, y, z) {
  const [distance, t, leg] = closestLeg(x, y, z);
  const close = 1 - smoothstep(3.2, 6, distance);
  const fore = leg % 2;
  const ankle = -20 + ((t - 0.78) * 20 + 20) * (1 - fore) * close;
  const collar = 1.4 + 0.981627 * (x + 8.8) + 0.190809 * (y + 20.8);
  const waist = y - 4.8;
  const cuff = end => 60 + ((end - t) * 20 - 60) * fore * close;
  const h = 0.190809 * (x + 8.8) - 0.981627 * (y + 20.8);
  const skull = 8 * (Math.hypot(h / 10.4, (collar - 1.4) / 12, (z - 13.2) / 9.1) - 1.1);
  const shortHem = y + 14.2 + Math.max(0, z - 8) * 0.33;
  const bodice = Math.min(-waist, collar, skull);
  return [
    Math.min(bodice, cuff(0.92)),
    Math.min(bodice, cuff(0.54), shortHem),
    Math.min(waist, -ankle),
    ankle,
    Math.min(collar, 4.9 - collar, skull),
  ];
}

const garments = ['outfit', 'outfit-short', 'pants', 'shoes', 'scarf'];
export function approvedCut([x, y, z], slot) {
  return garmentCuts(x, y, z)[garments.indexOf(slot)];
}

// Groom roots never change garment regions as the pet moves. Store the cuts
// once per guide instead of searching all of the bones in every hair vertex.
export function approvedGroomMasks(hair, count) {
  const masks = new Uint8Array(count);
  for (let i = 0; i < count; i++) {
    const offset = 8 + i * 20;
    const cuts = garmentCuts(
      hair.getInt16(offset, true) / 500,
      hair.getInt16(offset + 2, true) / 500,
      hair.getInt16(offset + 4, true) / 500
    );
    masks[i] = cuts.reduce((flags, cut, bit) => (cut > -0.84 ? flags | (1 << bit) : flags), 0);
  }
  return masks;
}

// Bake the continuous four-limb weight field at startup. WebGL interpolates
// the weights once per vertex so the CPU renderer can reuse the whole groom.
export function approvedSkinWeights() {
  const width = 40,
    height = 64,
    depth = 32;
  const data = new Uint8Array(width * height * depth * 4);
  let offset = 0;
  for (let z = 0; z < depth; z++) {
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++, offset += 4) {
        const [distance, progress, leg] = closestLeg(
          ((x + 0.5) * 48) / width - 25,
          ((y + 0.5) * 80) / height - 42,
          ((z + 0.5) * 37) / depth - 5
        );
        const influence = smoothstep(0.13, 0.98, progress) * (1 - smoothstep(3.5, 7.3, distance));
        data[offset + leg] = Math.round(influence * 255);
      }
    }
  }
  return { width, height, depth, data };
}

export const approvedMotion = `
uniform vec4 movement, expression, gesture, crawlPose, limbFlex;
uniform vec3 coatTint;
uniform float gameplay;
uniform bool usePaws;
uniform vec2 pawTargets[4];

const vec3 crown = vec3(-8.8,-20.8,12.8);
const mat3 headFrame = mat3(
  vec3(.190809,-.981627,0.),
  vec3(.981627,.190809,0.),
  vec3(0.,0.,1.)
);
const mat3 studyHead = mat3(
  vec3(.95910,.26238,.10626),
  vec3(-.26476,.96428,.00868),
  vec3(-.10019,-.03646,.99430)
);
const vec3 headSize = vec3(.85,.91,.87);
const vec3 shoulders[4] = vec3[4](${SHOULDERS.map(glslVector).join(',')});
const vec3 elbows[4] = vec3[4](${ELBOWS.map(glslVector).join(',')});
const vec3 wrists[4] = vec3[4](${APPROVED_WRISTS.map(glslVector).join(',')});
uniform highp sampler3D limbField;

vec3 headLocal(vec3 p) {
  return transpose(headFrame)*(p-crown);
}

float headInfluence(vec3 p, int material) {
  if (material==8 || (material>=1 && material<=4)) return 1.;
  if (material==5 || material==9 || material==11) return 0.;
  vec3 h = headLocal(p);
  float radius = length(h/vec3(10.,9.6,9.1));
  return (1.-smoothstep(.90,1.37,radius))*(1.-smoothstep(2.,8.6,h.y));
}

vec2 nearestOnBone(vec3 p, vec3 a, vec3 b) {
  vec3 d = b-a;
  float t = clamp(dot(p-a,d)/dot(d,d),0.,1.);
  return vec2(length(p-(a+t*d)),t);
}

vec3 legAt(vec3 p) {
  vec3 result = vec3(80.,0.,0.);
  for (int i=0;i<4;++i) {
    vec2 upper = nearestOnBone(p,shoulders[i],elbows[i]);
    vec2 lower = nearestOnBone(p,elbows[i],wrists[i]);
    vec2 fit = upper.x < lower.x ? vec2(upper.x,.43*upper.y)
                                 : vec2(lower.x,.43+.57*lower.y);
    if (fit.x<result.x) result = vec3(fit,float(i));
  }
  return result;
}

mat2 headTurn() {
  // Azimuth in model space; the head stays visible from either profile.
  float angle = 2.75762*crawlPose.x + .16*expression.y + .10*gesture.z;
  return mat2(cos(angle),sin(angle),-sin(angle),cos(angle));
}

vec3 movePoint(vec3 p, int material) {
  if (gameplay < .5 || material==6 || material==10) return p;
  if (material==11) p = vec3(-15.,-19.,6.5) + (p-vec3(12.7,-17.05,38.4))*vec3(-1.,1.,-1.);
  if (material==8) {
    p = crown + headFrame*(transpose(studyHead)*(p-vec3(2.26,-24.3,15.84))*headSize);
  }
  float head = headInfluence(p,material);
  vec3 local = headLocal(p);
  if (material==1 || material==2) local.z = mix(local.z,1.12,expression.w*.81);
  local.xy = headTurn()*local.xy;
  local.z -= gesture.w*.49*(1.-smoothstep(-7.,-4.,local.y))*smoothstep(-.4,2.5,-local.z);
  vec3 face = crown + headFrame*local;
  face.x += 17.6*crawlPose.x;
  face.z += expression.z*.40 + expression.x*.36 - .48*crawlPose.z + crawlPose.w*1.25;
  face.y += gesture.z*.41;
  if (head>.999) return face;
  float limb = 0.;
  if (usePaws) {
    if (material==5 || material==9 || material==11) {
      vec2 target = pawTargets[material==11 ? 3 : int(legAt(p).z)];
      p.xy += right.xy*target.x;
      p.z += target.y;
      limb = 1.;
    } else {
      vec4 weights = texture(limbField,(p+vec3(25.,42.,5.))/vec3(48.,80.,37.));
      vec2 target = pawTargets[0]*weights.x + pawTargets[1]*weights.y + pawTargets[2]*weights.z + pawTargets[3]*weights.w;
      p.xy += right.xy*target.x;
      vec4 bends = 4.*weights*(1.-weights)*smoothstep(vec4(.075),vec4(.26),weights);
      // Roll the elbows under the shoulders through the turn. At a fully
      // weighted paw, bends are zero and the planted claw stays put.
      p.z += target.y + dot(bends, limbFlex + crawlPose.w*vec4(.82,2.35,.82,2.35));
      p.x += dot(bends,limbFlex*vec4(.47,.47,-.47,-.47));
      limb = dot(weights,vec4(1.));
    }
  }
  p.z += (1.-limb)*(expression.x*.69 + expression.w*.34 - gesture.z*.37);
  p.x *= 1. + (1.-limb)*expression.x*.027;
  p.x += (1.-limb)*crawlPose.y*.072*(p.z-5.);
  p.z += (1.-limb)*(.043*crawlPose.y*p.x - crawlPose.z*.47 + crawlPose.w*1.25);
  return mix(p,face,head);
}

vec3 moveNormal(vec3 n, vec3 rest, int material) {
  if (gameplay < .5 || material==6 || material==10) return n;
  if (material==11) return n*vec3(-1.,1.,-1.);
  float head = headInfluence(rest,material);
  vec3 h = material==8 ? transpose(studyHead)*n/headSize : transpose(headFrame)*n;
  h.xy = headTurn()*h.xy;
  return normalize(mix(n,headFrame*h,head));
}
`;

export const approvedCoverage = `
uniform vec4 coverage;
vec4 cutDistances(vec3 p) {
  vec3 leg = legAt(p);
  float frontLeg = mod(leg.z,2.);
  float closeLeg = 1.-smoothstep(3.2,6.,leg.x);
  float cuffEnd = coverage.x < .75 ? .54 : .92;
  float cuff = mix(60.,(cuffEnd-leg.y)*20.,frontLeg*closeLeg);
  if (coverage.x < .75) cuff = min(cuff,p.y+14.2+max(0.,p.z-8.)*.33);
  float ankle = mix(-20.,(leg.y-.78)*20.,(1.-frontLeg)*closeLeg);
  float collar = 1.4 + (transpose(headFrame)*(p-crown)).y;
  float waist = p.y - 4.8;
  vec3 face = transpose(headFrame)*(p-vec3(-8.8,-20.8,13.2));
  float skull = 8.*(length(face/vec3(10.4,12.,9.1))-1.10);
  return vec4(min(min(-waist,min(collar,skull)),cuff),min(waist,-ankle),ankle,min(skull,min(collar,4.9-collar)));
}
bool covered(vec3 p,int material,bool hair) {
  if (!any(greaterThan(coverage,vec4(0.)))) return false;
  if (material==5) {
    return coverage.z>.5 && mod(legAt(p).z,2.)<.5;
  }
  if (material!=0) return false;
  vec4 edge = cutDistances(p) + (hair ? .84 : -.37);
  return any(greaterThan(edge*coverage,vec4(0.)));
}
`;

export const approvedProjection = `
vec2 pawCorrection(vec3 point,int material) { return vec2(0.); }
`;
