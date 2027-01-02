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
  return { side, yaw, step, grounded, pose: [opposite, lean, transfer, pivot] };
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

// Leave the normal stride alone. Ease into a short reach instead of
// spreading the wrist vertices over the longer, flat rig's gesture arc.
function soften(delta, free, limit) {
  const excess = Math.abs(delta) - free;
  if (excess <= 0) return delta;
  return Math.sign(delta) * (free + (limit - free) * Math.tanh(excess / (limit - free)));
}

export function visibleWrist(pose, index) {
  const [x, y, z] = APPROVED_WRISTS[index];
  const angle = (pose.yaw * Math.PI) / 180;
  const { paws } = pose.game;
  return {
    x: APPROVED_ZOOM * (x * Math.cos(angle) + y * Math.sin(angle) + paws[index * 2]),
    y: APPROVED_ZOOM * (z - 12.5 + paws[index * 2 + 1]),
  };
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
    const dx = root + reachX - (rightX * tipX + rightY * tipY);
    const dz = rootZ + reachZ - tipZ;
    if (!airborne && view.grounded && i % 2 && (!normal || Math.abs(normal.x) < 0.001)) {
      // Fade out through the pivot. Preserve the floor height of planted toes.
      const profile = smoothstep(0.55, 0.96, Math.abs(rightY));
      return [
        dx + profile * (soften(dx, 2, 3.8) - dx),
        normal ? dz : dz + profile * (soften(dz, 2.5, 5.6) - dz),
      ];
    }
    if (!airborne && !normal) {
      // The 2D rig still aims 50×27 px cartoon stretches. Keep the approved
      // forearm plump and beside the ribs on hang, wall, and ceiling poses.
      const front = i % 2;
      return [
        soften(dx, front ? 0.85 : 1.1, front ? 1.8 : 2.6),
        soften(dz, front ? 0.7 : 0.9, front ? 2.4 : 2.8),
      ];
    }
    return [dx, dz];
  });
}

// The held body lags the cursor like a short pendulum, then settles.
export function createCarrySway() {
  let angle = 0;
  let speed = 0;
  let lastX;
  return (x, elapsed, reduced) => {
    const dt = Math.min(0.12, Math.max(0, elapsed / 1000));
    if (reduced) {
      angle = speed = 0;
      lastX = x;
      return 0;
    }
    const vx = lastX == null || dt === 0 ? 0 : (x - lastX) / dt;
    lastX = x;
    const target = Math.max(-0.42, Math.min(0.42, -vx * 0.00062));
    const steps = Math.max(1, Math.ceil(dt * 120));
    const h = dt / steps;
    for (let i = 0; i < steps; i++) {
      speed += h * (32 * (target - angle) - 7.2 * speed);
      angle += h * speed;
    }
    return angle;
  };
}

// The cursor owns the torso. Each free paw trails it like a short, damped
// pendulum. Keep the axes in the captured view, even when the patrol changes
// its support while the user carries the pet across a corner.
export function createCarryPose(start, pointer, d, n) {
  const legs = CLAW_TIPS.map((_, i) => ({
    angle: 0,
    speed: 0,
    bob: 0,
    lift: 0,
    rate: [6.4, 4.9, 5.8, 5.3][i],
  }));
  let last = { ...pointer };
  let age = 0;
  const projected = (x, y, axis) => axis.x * x + axis.y * y;
  const yaw = (start.yaw * Math.PI) / 180;
  const rest = CLAW_TIPS.map(([x, y, z], i) => {
    const [sx, sy, sz] = SHOULDERS[i];
    const along = (x - sx) * Math.cos(yaw) + (y - sy) * Math.sin(yaw);
    const height = sz - z;
    const length = Math.hypot(along, height);
    // Fold the extended arms down in an arc. A small amount of elbow
    // extension releases the crouch while keeping both heels tucked in.
    const hang = Math.atan2(along, height) * (i % 2 ? 0.73 : 0.44);
    return { along, height, hang, length: length + [2.9, 0.8, 2.7, 2.6][i] };
  });
  return (point, elapsed, reduced) => {
    const dt = Math.min(0.12, Math.max(0, elapsed / 1000));
    const dx = point.x - last.x,
      dy = point.y - last.y;
    last = { ...point };
    age += dt;
    const blend = reduced ? 1 : smoothstep(0, 0.52, age);
    const velocity = axis => (reduced ? 0 : Math.tanh(projected(dx, dy, axis) / (560 * Math.max(dt, 0.001))));
    const drift = velocity(d);
    const bounce = velocity(n);
    const paws = [];
    for (const [i, p] of legs.entries()) {
      const { along, height, hang, length } = rest[i];
      const amplitude = i % 2 ? 0.18 : 0.23;
      const target = amplitude * (0.68 * d.y - drift);
      const vertical = -1.65 * bounce;
      const steps = Math.max(1, Math.ceil(dt * 120));
      const h = dt / steps;
      if (reduced) {
        p.angle = target;
        p.bob = p.lift = p.speed = 0;
      } else
        for (let j = 0; j < steps; j++) {
          const w = p.rate;
          p.speed += h * (w * w * Math.sin(target - p.angle) - 1.24 * w * p.speed);
          p.angle += h * p.speed;
          p.lift += h * (1.6 * w * w * (vertical - p.bob) - 1.8 * w * p.lift);
          p.bob += h * p.lift;
        }
      const angle = hang + p.angle;
      const x = length * Math.sin(angle) - along;
      const z = height - length * Math.cos(angle) + p.bob;
      const from = start.game.paws;
      paws.push(from[2 * i] + (x - from[2 * i]) * blend, from[2 * i + 1] + (z - from[2 * i + 1]) * blend);
    }
    return {
      yaw: start.yaw,
      paws,
      crawlPose: start.game.crawlPose.map((v, i) => (i === 0 ? v : v * (1 - blend))),
      limbFlex: start.game.limbFlex.map((v, i) => v * (1 - blend) + (i % 2 ? -0.7 : -0.32) * blend),
    };
  };
}

export function approvedFlex(limbs, view) {
  const { step } = view;
  return limbs.map((limb, i) => {
    if (!limb.planted && (limb.lift || 0) > 0.04) {
      // Stretch and scratch fold the elbow instead of thinning the forearm.
      const front = i % 2;
      return (front ? 0.72 : 0.34) + limb.lift * (front ? 1.12 : 0.52);
    }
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
  const fore = leg % 2;
  // The two rear feet are staggered by 15 cm. Cut a separate, nearly
  // horizontal cuff around each ankle, clear of the underside of the belly.
  const [footX, footY, footZ] = APPROVED_WRISTS[x > 0 ? 0 : 2];
  const ankle = Math.min(footZ + 1.65 - z, 4.55 - Math.hypot(x - footX, y - footY));
  const collar = 1.4 + 0.981627 * (x + 8.8) + 0.190809 * (y + 20.8);
  // The hem drops over the rump and scoops up around the forward thigh.
  // Maintain a lap under the shirt even during a long reaching step.
  const thigh = smoothstep(2, 10, x) * (1 - smoothstep(6, 14, z));
  const waist = y - (11.6 + 0.16 * (z - 12) + 1.2 * Math.cos((z - 3) * 0.27) - 4.1 * thigh);
  const h = 0.190809 * (x + 8.8) - 0.981627 * (y + 20.8);
  const shortHem = y + 14.2 + Math.max(0, z - 8) * 0.33;
  const wrist = fore ? (0.84 - t) * 18 + Math.max(0, distance - 4) * 2 : 50;
  // The lower jaw is flatter than an ellipsoid. Reserve the front of
  // the muzzle through the full rotation, including the lowered sleep pose.
  const chin = Math.max(collar + 4.5, Math.abs(h) - 6.5, 6.3 - z);
  const neck = Math.min(chin, 9 * (Math.hypot(h / 10.15, (collar - 1.4) / 11.8, (z - 13.2) / 8.55) - 1.08));
  const bodice = Math.min(1.15 - waist, neck);
  const blouse = Math.min(bodice, wrist);
  const jacket = Math.min(blouse, y + 7.5 + 0.35 * (z - 10));
  const trousers = Math.min(waist + 0.65, -ankle);
  return [
    blouse,
    Math.min(bodice, shortHem),
    trousers,
    ankle,
    -100, // Neckwear is independent of the torso and never cuts away fur.
    blouse,
    trousers,
    jacket,
  ];
}

const garments = ['outfit', 'outfit-short', 'pants', 'shoes', 'scarf', 'blouse', 'trousers', 'jacket'];
export function approvedCut([x, y, z], slot) {
  return garmentCuts(x, y, z)[garments.indexOf(slot)];
}

// Groom roots never change garment regions as the pet moves. Store the cuts
// once per guide instead of searching all of the bones in every hair vertex.
function coverageMasks(view, count, hair) {
  const masks = new Uint8Array(count);
  for (let i = 0; i < count; i++) {
    const offset = hair ? 8 + i * 20 : 12 + i * 16;
    const cuts = garmentCuts(
      view.getInt16(offset, true) / 500,
      view.getInt16(offset + 2, true) / 500,
      view.getInt16(offset + 4, true) / 500
    );
    // Pull the fur under the edge but keep the skin behind the hem.
    masks[i] = cuts.reduce(
      (flags, cut, bit) => (cut > (hair ? -0.84 : 0.55) ? flags | (1 << bit) : flags),
      0
    );
  }
  return masks;
}
export const approvedGroomMasks = (hair, count) => coverageMasks(hair, count, true);
export const approvedBodyMasks = (body, count) => coverageMasks(body, count, false);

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
        const px = ((x + 0.5) * 48) / width - 25;
        const py = ((y + 0.5) * 80) / height - 42;
        const pz = ((z + 0.5) * 37) / depth - 5;
        const [distance, progress, leg] = closestLeg(px, py, pz);
        let influence = smoothstep(0.13, 0.98, progress) * (1 - smoothstep(3.5, 7.3, distance));
        // Keep the hem and foot together. A radial falloff by itself
        // pulls the outer edge of the cuff back into the belly mid-step.
        if (leg % 2 === 0) {
          const [fx, fy, fz] = APPROVED_WRISTS[leg];
          const grip =
            (1 - smoothstep(2.3, 6.8, pz - fz)) * (1 - smoothstep(4.1, 6.2, Math.hypot(px - fx, py - fy)));
          influence = Math.max(influence, grip);
        } else {
          // Carry the fluffy wrist and its cuff as one rounded volume.
          const [fx, fy, fz] = APPROVED_WRISTS[leg];
          const core = 1 - smoothstep(3.7, 6.7, Math.hypot(px - fx, py - fy, pz - fz));
          influence = Math.max(influence, core);
        }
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
  // Keep the facial surface with the eyes and nose. A radial falloff alone
  // pulls the base of the muzzle behind the far sleeve during a reversal.
  float muzzle = smoothstep(3.,6.5,-h.y)*(1.-smoothstep(5.,8.,abs(h.x)))
                 *smoothstep(-7.5,-4.9,h.z);
  return max(muzzle,(1.-smoothstep(.90,1.37,radius))*(1.-smoothstep(2.,8.6,h.y)));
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
  if (material==11) {
    // The study hangs upside down. Stand the prop upright and carry it
    // with the visible wrist as the sloth turns through the front view.
    float side = crawlPose.x;
    vec3 anchor = mix(vec3(-18.4,-14.8,4.75),vec3(11.2,-27.,4.75),side);
    anchor.y -= 14.5 * 4. * side * (1.-side);
    p = anchor + (p-vec3(12.7,-17.05,38.4))*.81;
    if (usePaws) {
      vec2 target = mix(pawTargets[3],pawTargets[1],side);
      float lift = smoothstep(2.,8.,target.y);
      p += eye * lift * 9.;
      p.xy += right.xy*target.x;
      p.z += target.y - lift*3.9;
    }
    return p;
  }
  if (material==8) {
    p = crown + headFrame*(transpose(studyHead)*(p-vec3(2.26,-24.3,15.84))*headSize);
  }
  float head = headInfluence(p,material);
  vec3 local = headLocal(p);
  if (material==1 || material==2) {
    float centerX=sign(local.x)*3.27;
    local.x=centerX+(local.x-centerX)*1.18;
    local.z=1.12+(local.z-1.12)*1.17*(1.-.94*expression.w);
    local.y-=.10;
  }
  local*=1.+.055*smoothstep(.55,1.,head);
  local.xy = headTurn()*local.xy;
  local.z -= gesture.w*.49*(1.-smoothstep(-7.,-4.,local.y))*smoothstep(-.4,2.5,-local.z);
  vec3 face = crown + headFrame*local;
  face.x += 17.6*crawlPose.x;
  face.z += expression.z*.40 + expression.x*.36 - .48*crawlPose.z + crawlPose.w*1.25;
  face.y += gesture.z*.41;
  // Make room for the shorter raised forearm without lengthening it.
  // Move the head back and up as the elbow folds beside the muzzle.
  if (usePaws) {
    float tuck=smoothstep(2.,9.,pawTargets[3].y)*smoothstep(4.,10.,abs(pawTargets[3].x));
    face.y+=tuck*4.2;
    face.z+=tuck*3.4;
  }
  if (head>.999) return face;
  float limb = 0.;
  if (usePaws) {
    // A lifted hand passes in front of the cheek. Translating on the view
    // axis preserves the target in screen space and the contact point.
    vec2 raised = smoothstep(vec2(3.),vec2(9.),vec2(pawTargets[1].y,pawTargets[3].y));
    raised *= smoothstep(vec2(.45),vec2(.98),vec2(eye.x,-eye.x));
    // Stretch travels along the ribs. Keep that paw beside the face.
    raised *= 1.-smoothstep(vec2(1.4),vec2(2.6),abs(vec2(pawTargets[1].x,pawTargets[3].x)));
    vec4 clearance=vec4(0.,raised.x*5.2,0.,raised.y*3.6);
    if (material==5 || material==9) {
      int paw=int(legAt(p).z);
      vec2 target = pawTargets[paw];
      p+=eye*clearance[paw];
      p.xy += right.xy*target.x;
      p.z += target.y;
      limb = 1.;
    } else {
      vec4 weights = texture(limbField,(p+vec3(25.,42.,5.))/vec3(48.,80.,37.));
      vec2 target = pawTargets[0]*weights.x + pawTargets[1]*weights.y + pawTargets[2]*weights.z + pawTargets[3]*weights.w;
      p+=eye*dot(clearance,smoothstep(vec4(.02),vec4(.83),weights));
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
  if (material==11) return n;
  float head = headInfluence(rest,material);
  vec3 h = material==8 ? transpose(studyHead)*n/headSize : transpose(headFrame)*n;
  h.xy = headTurn()*h.xy;
  return normalize(mix(n,headFrame*h,head));
}
`;

export const approvedCoverage = `
uniform vec4 coverage;
layout(location=5) in float garmentMask;
bool covered(vec3 p,int material,bool hair) {
  if (material==5) return coverage.z>.5 && mod(legAt(p).z,2.)<.5;
  if (material!=0) return false;
  int activeMask = (coverage.x>2.5 ? 128 : coverage.x>1.5 ? 32 : coverage.x>.75 ? 1 : coverage.x>0. ? 2 : 0)
      | (coverage.y>1.5 ? 64 : coverage.y>.5 ? 4 : 0) | (coverage.z>.5 ? 8 : 0);
  return (activeMask & int(garmentMask)) != 0;
}
`;

export const approvedProjection = `
vec2 pawCorrection(vec3 point,int material) { return vec2(0.); }
`;
