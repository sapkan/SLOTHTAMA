// Copyright (c) 2026 sapkan. All rights reserved.
(() => {
  'use strict';
  const RAD = Math.PI / 180;
  const { MAX_HEAD_RATE, PHYSICS_STEP: STEP } =
    typeof module === 'object' ? require('./config') : SlothConfig;
  const mix = (a, b, t) => a + (b - a) * t;
  const add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y });
  const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y });
  const mul = (a, k) => ({ x: a.x * k, y: a.y * k });
  const length = a => Math.hypot(a.x, a.y);
  const unit = a => mul(a, 1 / (length(a) || 1));
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  function forwardLimb(root, heading, flexion, upper, lower) {
    const joint = add(root, { x: upper * Math.cos(heading), y: upper * Math.sin(heading) });
    const angle = heading + flexion;
    return { joint, end: add(joint, { x: lower * Math.cos(angle), y: lower * Math.sin(angle) }) };
  }

  // Flexion is zero for a straight limb; the side argument selects its bend plane.
  function solveIK(root, target, upper, lower, side, limits) {
    const delta = sub(target, root);
    const direction = length(delta) > 1e-8 ? unit(delta) : { x: 0, y: -1 };
    const atFlexion = f => Math.sqrt(upper * upper + lower * lower + 2 * upper * lower * Math.cos(f));
    const distance = clamp(length(delta), atFlexion(limits[1]), atFlexion(limits[0]));
    const along = (upper * upper - lower * lower + distance * distance) / (2 * distance);
    const across = Math.sqrt(Math.max(0, upper * upper - along * along));
    const joint = add(
      root,
      add(mul(direction, along), mul({ x: -direction.y, y: direction.x }, side * across))
    );
    const flexion = Math.acos(
      clamp((distance * distance - upper * upper - lower * lower) / (2 * upper * lower), -1, 1)
    );
    const heading = Math.atan2(joint.y - root.y, joint.x - root.x);
    return { ...forwardLimb(root, heading, -side * flexion, upper, lower), heading, flexion };
  }

  function node(name, parent, x, y) {
    return { name, parent, position: { x, y }, rotation: 0, velocity: 0 };
  }

  // Rest grips are in the same local units as the skeleton. The near/far
  // offset keeps the two sets of hooks readable in profile.
  const specs = [
    { id: 'far rear', fore: false, far: true, side: 1, offset: -42, upper: 73, lower: 70 },
    { id: 'far front', fore: true, far: true, side: -1, offset: 125, upper: 96, lower: 94 },
    { id: 'near rear', fore: false, far: false, side: 1, offset: -104, upper: 73, lower: 70 },
    { id: 'near front', fore: true, far: false, side: -1, offset: 74, upper: 96, lower: 94 },
  ];

  function createRig(random = Math.random) {
    const pelvis = node('Pelvis', null, -55, 43);
    const spine = [pelvis];
    const rest = [
      [-23, 46],
      [10, 47],
      [42, 45],
      [67, 48],
      [94, 52],
    ];
    const names = ['Lower spine', 'Mid spine', 'Upper spine', 'Neck', 'Head'];
    for (const [i, name] of names.entries()) {
      spine.push(node(name, spine.at(-1), ...rest[i]));
    }
    const links = [32, 33, 32, 26, 27];
    const particles = spine.map(joint => ({ ...joint.position, old: { ...joint.position } }));
    const limbs = specs.map(spec => {
      const root = node(spec.fore ? 'Clavicle' : 'Hip', spine[spec.fore ? 3 : 0], 0, 0);
      const shoulder = node(spec.fore ? 'Shoulder' : 'Thigh', root, 0, 0);
      const upperBone = spec.fore ? node('Upper arm', shoulder, 0, 0) : shoulder;
      const hinge = node(spec.fore ? 'Elbow' : 'Knee', upperBone, 0, 0);
      const lowerBone = node(spec.fore ? 'Forearm' : 'Shin', hinge, 0, 0);
      const end = node(spec.fore ? 'Wrist' : 'Ankle', lowerBone, 0, 0);
      const claws = Array.from({ length: 3 }, (_, i) => node('Hook claw ' + (i + 1), end, 0, 0));
      return {
        ...spec,
        root,
        shoulder,
        upperBone,
        hinge,
        lowerBone,
        end,
        claws,
        limits: spec.fore ? [12 * RAD, 146 * RAD] : [18 * RAD, 143 * RAD],
        wristLimit: (spec.fore ? 72 : 58) * RAD,
        target: { x: spec.offset, y: 0 },
        planted: false,
        wrist: 0,
        wristVelocity: 0,
      };
    });
    for (const limb of limbs) {
      const angle = limb.limits[0];
      limb.maxReach = Math.hypot(limb.upper + limb.lower * Math.cos(angle), limb.lower * Math.sin(angle));
    }
    let clock = 0;
    let progress = 0;
    let eyeLead = 0;
    let chew = 0;
    let breathing = 0;
    let sleepTime = 0;
    let sleepBlend = 0;
    let twitchAt;
    let twitchLimb;
    let twitch = 0;
    let noseAt = 5 + random() * 8;
    let noseTwitch = 0;
    let tuckStrength = 1;
    let fidget = 0;
    let bodyX = 0;
    let bodyVX = 0;
    let bodyY = 43;
    let bodyVY = 0;
    let blinkAt = 3.5;
    let blink = 0;
    let yaw = 0.55;
    let yawVelocity = 0;
    let pitch = 0;
    let pitchVelocity = 0;
    let impact = 0;
    let breath = 0,
      accent,
      eyeY = 0;
    let curl = 0;
    let yawn = 0;
    let activity = 'crawl';
    let profile = 1;
    let suspension = 0;
    let initialized = false;

    function breathe(dt, reducedMotion, traits) {
      const asleep = activity === 'sleep';
      sleepTime = asleep ? sleepTime + dt : 0;
      sleepBlend = clamp(sleepBlend + (asleep ? dt : -dt) / 1.5, 0, 1);

      // Keep one continuous phase through a nap. The chest leads the
      // belly and chin, and each inhale is a little shorter than the sigh.
      const tempo = mix(1.14 - (traits?.calmness ?? 0.5) * 0.17, 0.65, sleepBlend);
      breathing += dt * tempo * (1 + 0.085 * Math.sin(clock * 0.31) + 0.06 * Math.sin(clock * 0.17));
      const wave = Math.sin(breathing + 0.17 * Math.sin(breathing));
      breath = reducedMotion ? 0 : clamp(wave * mix(0.78, 1, sleepBlend) - (accent?.bob || 0) * 0.1, -1, 1);

      if (clock > noseAt + 1.6) noseAt = clock + 9 + random() * 14;
      noseTwitch =
        reducedMotion || clock <= noseAt || curl > 0.5
          ? 0
          : Math.sin(((clock - noseAt) / 1.6) * Math.PI) ** 2;
      if (!asleep) {
        twitchAt = undefined;
        twitch *= Math.exp(-dt * 6);
        return;
      }
      if (twitchAt === undefined || sleepTime > twitchAt + 1.8) {
        twitchAt = sleepTime + (twitchAt === undefined ? 14 : 22) + random() * 20;
        twitchLimb = limbs[random() < 0.5 ? 2 : 3];
      }
      twitch =
        reducedMotion || sleepTime < twitchAt ? 0 : Math.sin(((sleepTime - twitchAt) / 1.8) * Math.PI) ** 2;
    }

    function updateSpine(dt, depth, sway, reducedMotion) {
      const movement = reducedMotion ? 0 : 1 - curl * 0.92;
      const drift = 2.8 * Math.sin(clock * 0.54) + 1.6 * Math.sin(clock * 0.27 + 1.8);
      const restX = movement * drift + sway + fidget;
      bodyVX = clamp(bodyVX + clamp((restX - bodyX) * 18 - bodyVX * 7.5, -225, 225) * dt, -54, 54);
      bodyX += bodyVX * dt;
      const inhale = breath * mix(1.8, 3.1, sleepBlend);
      const restY = depth + movement * (impact * 1.6 + Math.sin(clock * 0.65) * 0.9) + inhale * 0.42;
      bodyVY = clamp(bodyVY + clamp((restY - bodyY) * 17 - bodyVY * 7.8, -440, 440) * dt, -96, 96);
      bodyY += bodyVY * dt;
      // In suspension the hind legs keep the hips nearer the branch.
      // Let the shoulders hang lower on the longer upper limbs.
      const slope = suspension * suspension * (1 - curl * 0.6);
      const anchor = { x: bodyX - 55, y: bodyY - 11 * slope };
      // The belly settles near the floor, but gravity bows the lumbar
      // region down from the hooks during suspension. Sleep tucks the chin.
      const sag = 13 * suspension;
      const arch = (1 - suspension) * 10 * curl;
      const guides = [
        [0, 0],
        [32, 3 + sag * 0.7 + arch + slope * 9 + inhale * 0.52],
        [65, 4 + sag + arch + slope * 17 + inhale],
        [97, 2 + sag * 0.4 + slope * 24 + inhale * 1.2],
        [122 - 4 * curl, 5 - 8 * suspension + slope * 24 + pitch * 12 - 13 * curl + inhale * 0.86],
        [149 - 13 * curl, 9 - 15 * suspension + slope * 21 + pitch * 24 - 23 * curl + inhale * 0.6],
      ];
      if (!initialized) {
        for (const [i, p] of particles.entries()) {
          p.x = anchor.x + guides[i][0];
          p.y = anchor.y + guides[i][1];
          p.old = { x: p.x, y: p.y };
        }
        initialized = true;
      }
      particles[0].x = anchor.x;
      particles[0].y = anchor.y;
      for (let i = 1; i < particles.length; i++) {
        const p = particles[i];
        const current = { x: p.x, y: p.y };
        const guide = guides[i];
        const lag = bodyVX * i * 0.016;
        p.x += (p.x - p.old.x) * 0.9 + (anchor.x + guide[0] - lag - p.x) * 43 * dt * dt;
        p.y += (p.y - p.old.y) * 0.9 + ((anchor.y + guide[1] - p.y) * 43 + 18 * suspension) * dt * dt;
        p.old = current;
      }
      for (let pass = 0; pass < 5; pass++)
        for (let i = 1; i < particles.length; i++) {
          const a = particles[i - 1],
            b = particles[i];
          const delta = sub(b, a);
          let angle = Math.atan2(delta.y, delta.x);
          const guideAngle = Math.atan2(guides[i][1] - guides[i - 1][1], guides[i][0] - guides[i - 1][0]);
          const previousAngle =
            i > 1 ? Math.atan2(a.y - particles[i - 2].y, a.x - particles[i - 2].x) : guideAngle;
          const limit = i >= 4 ? 29 * RAD : 44 * RAD;
          angle = clamp(angle, previousAngle - limit, previousAngle + limit);
          angle = clamp(angle, guideAngle - limit, guideAngle + limit);
          const correction = sub(
            add(a, { x: Math.cos(angle) * links[i - 1], y: Math.sin(angle) * links[i - 1] }),
            b
          );
          const share = i === 1 ? 0 : 0.19;
          b.x += correction.x * (1 - share);
          b.y += correction.y * (1 - share);
          a.x -= correction.x * share;
          a.y -= correction.y * share;
        }
      for (let i = 0; i < spine.length; i++) {
        const p = particles[i];
        // Project the turn through a frontal view, preserving full link
        // lengths in the underlying spine even at mid-turn.
        const tuck = (i / 5) ** 2 * curl * tuckStrength * 0.64;
        spine[i].position = {
          x: p.x * profile * (1 - tuck),
          y: p.y + (i === 5 ? 23 * curl * (1 - suspension) : 0),
        };
        if (i) spine[i].rotation = Math.atan2(p.y - particles[i - 1].y, p.x - particles[i - 1].x);
      }
    }

    function limbRoot(limb) {
      const body = spine[limb.fore ? 3 : 0].position;
      const along = limb.fore ? (limb.far ? 8 : 1) : limb.far ? 10 : -5;
      // The shoulder starts forward while the claws are unloading.
      const lead = (limb.fore ? 11 : 4) * limb.advance;
      return add(body, { x: (along + lead) * profile, y: (limb.far ? -7 : 2) - lead * 0.35 });
    }

    function translateBody(error) {
      bodyX += error.x;
      bodyY += error.y;
      for (const [i, joint] of spine.entries()) {
        joint.position = add(joint.position, error);
        const p = particles[i];
        p.x += error.x;
        p.y += error.y;
        p.old = add(p.old, error);
      }
    }

    function resolveReach() {
      // An out-of-plane bend can shorten a projected limb, but cannot
      // increase its reach. Move the spine only for overextended grips.
      for (let pass = 0; pass < 24; pass++) {
        let maxError = 0;
        for (const limb of limbs) {
          if (!limb.planted && !limb.reaching) continue;
          const delta = sub(limb.target, limbRoot(limb));
          const excess = length(delta) - limb.maxReach;
          if (excess > 0.001) {
            translateBody(mul(unit(delta), excess));
            maxError = Math.max(maxError, excess);
          }
        }
        if (maxError < 0.001) return;
      }
    }

    function projectLimb(limb, root) {
      // The forearms splay out of the drawing plane while crawling. Solve
      // analytically in the bend plane, then project the elbow or knee.
      const delta = sub(limb.target, root);
      const span = length(delta);
      const { upper, lower, limits } = limb;
      const minReach = Math.hypot(upper + lower * Math.cos(limits[1]), lower * Math.sin(limits[1]));
      const reach = clamp(span, minReach, limb.maxReach);
      const along = (upper * upper - lower * lower + reach * reach) / (2 * reach);
      const across = Math.sqrt(Math.max(0, upper * upper - along * along));
      const crawl = Math.tanh(delta.x / 28) * 0.46;
      const lateral = limb.far ? 0.19 : limb.fore ? 0.63 : 0.69;
      const bend = mix(crawl, limb.side * lateral * profile, suspension);
      const normal = mul({ x: -delta.y, y: delta.x }, 1 / Math.hypot(span, 5));
      const end = span > limb.maxReach ? add(root, mul(delta, reach / span)) : limb.target;
      const joint = add(add(root, mul(sub(end, root), along / reach)), mul(normal, across * bend));
      // The sloth leans on bent elbows on the ground. As the arm
      // reaches, the elbow swings out of plane and the forearm pulls in.
      if (limb.fore) {
        const support = (1 - suspension) ** 2;
        const extension = clamp(delta.x / 145, 0, 1);
        const elbowX = root.x + profile * (-31 + extension * 55);
        joint.x = mix(joint.x, elbowX, support);
        joint.y = mix(joint.y, 18 + (limb.far ? 4 : 0) + Math.max(0, end.y - 12) * 0.5, support);
      }
      if (limb.folded) {
        // Elbows cradle the chest. A relaxed paw curls back underneath
        // the shoulder, with a softer, shorter projection on the far side.
        const offset = limb.fore ? (limb.far ? 24 : 18) : limb.far ? -9 : -13;
        joint.x = root.x + offset;
        joint.y = mix(root.y, end.y, 0.63);
      }
      // Flex in the projected bend plane, leaving the hooked paw fixed.
      if (limb === twitchLimb) {
        joint.x += limb.side * 4 * twitch;
        joint.y += 3.5 * twitch;
      }
      const flexion = Math.acos(
        clamp((reach * reach - upper * upper - lower * lower) / (2 * upper * lower), -1, 1)
      );
      const heading = Math.atan2(joint.y - root.y, joint.x - root.x);
      return { joint, end, flexion, heading };
    }

    function solveLimbs(dt) {
      resolveReach();
      for (const limb of limbs) {
        const root = limbRoot(limb);
        limb.root.position = limb.root.parent.position;
        limb.shoulder.position = root;
        limb.upperBone.position = root;
        const solved = projectLimb(limb, root);
        limb.hinge.position = limb.lowerBone.position = solved.joint;
        limb.end.position = solved.end;
        limb.shoulder.rotation = solved.heading;
        limb.upperBone.rotation = solved.heading;
        limb.hinge.rotation = solved.flexion;
        const forearm = Math.atan2(solved.end.y - solved.joint.y, solved.end.x - solved.joint.x);
        const normal = limb.contact?.normal || limb.reachNormal;
        const hookAngle = normal ? Math.atan2(-normal.y, -normal.x) : -Math.PI / 2;
        const desired = hookAngle - forearm;
        const relative = Math.atan2(Math.sin(desired), Math.cos(desired));
        const limit = limb.wristLimit;
        const target = clamp(relative, -limit, limit);
        limb.wristVelocity += ((target - limb.wrist) * 28 - limb.wristVelocity * 11) * dt;
        limb.wrist = clamp(limb.wrist + limb.wristVelocity * dt, -limit, limit);
        limb.end.rotation = limb.wrist;
        const freeAngle = forearm + limb.wrist;
        // Uncurl a little at the top of the arc, matching the supporting
        // normal exactly on release and just before re-attachment.
        // A bounded flex in the forward direction avoids crossing the
        // atan2 seam when an elbow folds past the tip of the wrist.
        limb.handAngle = normal ? hookAngle + limb.lift * (limb.fore ? 0.48 : 0.22) * profile : freeAngle;
        for (const [i, claw] of limb.claws.entries()) {
          claw.position = add(solved.end, { x: (i - 1) * 5, y: 0 });
          claw.rotation = limb.handAngle;
        }
      }
    }

    function step(dt, pose) {
      const { targets, depth, sway, gaze, landed, reducedMotion } = pose;
      clock += dt;
      activity = pose.activity;
      accent = pose.intent?.accent;
      progress = pose.progress || 0;
      const traits = pose.intent?.traits;
      const quirks = pose.intent?.quirks;
      tuckStrength = quirks?.nap === 'loose' ? 0.7 : 1;
      const envelope = Math.sin(progress * Math.PI) ** 2;
      const sniff = activity === 'sniff' ? envelope * Math.sin(progress * Math.PI * 6) : 0;
      const wiggle = activity === 'dig' ? envelope * Math.sin(progress * Math.PI * 8) : 0;
      const lean = activity === 'bask' ? envelope * 4 : 0;
      fidget = reducedMotion ? 0 : sniff * 3 + wiggle * 4 + lean;
      chew =
        activity === 'feed' && progress > 0.55 && progress < 0.8
          ? Math.sin((progress - 0.55) * Math.PI * 12) ** 2
          : 0;
      profile = pose.profile;
      suspension = pose.suspension;
      if (!initialized) bodyY = depth;
      curl = pose.curl;
      yawn += clamp((!reducedMotion ? pose.yawn : 0) - yawn, -dt * 1.6, dt * 1.6);
      for (let i = 0; i < limbs.length; i++) {
        const limb = limbs[i];
        const { target, contact } = targets[i];
        if (contact && !limb.planted) impact = 0.7;
        limb.folded = targets[i].folded;
        limb.hook = targets[i].hook ?? (contact ? 1 : 0.45);
        limb.load = (targets[i].load ?? (contact ? 1 : 0)) * 0.75;
        limb.advance = targets[i].advance || 0;
        limb.reaching = targets[i].reaching;
        limb.reachNormal = targets[i].reachNormal;
        limb.lift = targets[i].lift || 0;
        limb.target = target;
        limb.contact = contact;
        limb.planted = Boolean(contact);
      }
      if (landed) impact = 1;
      impact *= Math.exp(-dt * 5);
      breathe(dt, reducedMotion, traits);
      updateSpine(dt, depth, sway, reducedMotion);
      solveLimbs(dt);
      const head = spine[5].position;
      const looking = ['look', 'sniff', 'reach', 'happy', 'shy'].includes(activity);
      const look = gaze ? clamp(1.65 * Math.atan2(gaze.x - head.x, 95), -135 * RAD, 135 * RAD) : 0.55;
      const pitchGoal = gaze ? Math.atan2(gaze.y - head.y, Math.hypot(gaze.x - head.x, 200)) : 0.02;
      const glance = looking || activity === 'scratch' ? 0.05 : 0.62;
      const curious = traits?.curiosity ?? 0.5;
      const nervous = 1 - (traits?.boldness ?? 0.5);
      const idleTurn = reducedMotion
        ? 0
        : (0.12 + 0.12 * curious) * Math.sin(clock * 0.44) + 0.08 * Math.sin(clock * 0.81);
      const attention = looking ? 0.76 + 0.24 * curious : 0.12;
      const focus = activity === 'shy' ? -0.65 : mix(glance, look, gaze && !reducedMotion ? attention : 0);
      const desiredYaw = clamp(
        (focus + idleTurn + wiggle * nervous * 0.72 + (accent?.look || 0)) *
          (1 - curl) *
          (1 - (accent?.face || 0)),
        -135 * RAD,
        135 * RAD
      );
      const tracking = gaze && !reducedMotion ? (1 - curl) * (1 - (accent?.face || 0)) : 0;
      eyeY += clamp(-pitchGoal * tracking - eyeY, -dt * 3, dt * 3);
      eyeLead += clamp(desiredYaw - yaw + tracking * (look - yaw) * 0.55 - eyeLead, -dt * 3, dt * 3);
      eyeLead = clamp(eyeLead, -1, 1);
      yawVelocity = clamp(
        yawVelocity + clamp((desiredYaw - yaw) * 4 - yawVelocity * 4.2, -1.7, 1.7) * dt,
        -MAX_HEAD_RATE,
        MAX_HEAD_RATE
      );
      yaw = clamp(yaw + yawVelocity * dt, -135 * RAD, 135 * RAD);
      const nod = activity === 'nod' ? -0.29 * Math.sin(progress * Math.PI * 2) ** 2 : 0;
      const bob = sleepBlend * Math.sin(breathing - 0.44) * 0.098;
      const lift = activity === 'wake' ? 0.21 * envelope : activity === 'happy' ? 0.14 * envelope : 0;
      const desiredPitch = clamp(
        (reducedMotion ? 0 : 0.48 * pitchGoal * (1 - curl) + bob + lift) +
          0.14 * yawn -
          0.22 * curl +
          nod +
          sniff * 0.08 +
          (accent?.bob || 0) * 0.047,
        -0.34,
        0.3
      );
      pitchVelocity = clamp(
        pitchVelocity + clamp((desiredPitch - pitch) * 8 - pitchVelocity * 5, -1.8, 1.8) * dt,
        -MAX_HEAD_RATE,
        MAX_HEAD_RATE
      );
      pitch += pitchVelocity * dt;
      for (let i = 3; i <= 5; i++) {
        spine[i].pitch = pitch * [0.18, 0.29, 0.53][i - 3];
        spine[i].yaw = yaw * profile * [0.23, 0.35, 0.42][i - 3];
      }
      const blinkRate = quirks?.blinkRate || 1;
      if (clock > blinkAt + blinkRate) blinkAt = clock + (5 + random() * 6) / blinkRate;
      const eyelids =
        clock >= blinkAt ? Math.sin(clamp((clock - blinkAt) / blinkRate, 0, 1) * Math.PI) ** 2 : 0;
      const slowBlink =
        activity === 'reach'
          ? Math.sin(Math.PI * clamp(progress / 0.12, 0, 1)) ** 2
          : ['happy', 'blink', 'nod', 'wake'].includes(activity)
            ? envelope
            : 0;
      const closed = Math.max(
        curl,
        accent?.blink || 0,
        yawn * 0.85,
        reducedMotion ? 0 : Math.max(eyelids, slowBlink)
      );
      blink += clamp(closed - blink, -dt * 3.6, dt * 3.6);
    }

    return {
      spine,
      limbs,
      step,
      get view() {
        return {
          breath,
          sleepBlend,
          noseTwitch,
          blink,
          yaw: yaw * profile,
          pitch,
          curl,
          yawn,
          activity,
          profile,
          progress,
          eyeLead,
          eyeY,
          accent,
          chew,
        };
      },
    };
  }

  const api = { STEP, RAD, solveIK, createRig };
  if (typeof module === 'object') module.exports = api;
  else globalThis.SlothRig = api;
})();
