// Copyright (c) 2026 sapkan. All rights reserved.
(() => {
  'use strict';
  const { createRig } = typeof module === 'object' ? require('./study-rig') : SlothRig;
  const { STEP_SECONDS, SETTLE_SECONDS, BODY_LENGTH, GROUND_BLPS, TREE_BLPS } =
    typeof module === 'object' ? require('./config') : SlothConfig;
  const SCALE = 0.48;
  const WRIST_OFFSET = 12;
  const STRIDE_ORDER = [0, 1, 2, 3];
  const GESTURES = new Set([
    'wave',
    'reach',
    'idleReach',
    'stretch',
    'scratch',
    'rake',
    'dig',
    'cling',
    'feed',
  ]);
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const smooth = t => t * t * t * (10 + t * (-15 + 6 * t));
  const lerp = (a, b, t) => a + (b - a) * t;

  const ease = (t, start, end) => smooth(clamp((t - start) / (end - start), 0, 1));
  const blend = (a, b, t) => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) });
  const pulse = (t, a, b, c, d) => ease(t, a, b) * (1 - ease(t, c, d));

  // Each foot stays on the rail while unloading and curling the claws.
  // The two halves of the air path meet at low velocity to feel for the bark.
  function strideTarget(contact, end, from, to, t, fore, ground) {
    const travel = clamp((t - 0.2) / 0.43, 0, 1);
    const midpoint = travel < 0.5 ? 0.5 * smooth(2 * travel) : 0.5 + 0.5 * smooth(2 * travel - 1);
    const arc = lerp(smooth(travel), midpoint, 0.68);
    const lift = Math.sin(arc * Math.PI);
    const load = 1 - pulse(t, 0, 0.1, 0.74, 0.82);
    const hook = 1 - pulse(t, 0.09, 0.2, 0.66, 0.76);
    const planted = t <= 0.2 ? contact : t >= 0.63 ? end : null;
    const reachNormal = blend(contact.normal, end.normal, arc);
    const target = blend(from, to, arc);
    const clearance = fore ? 19 : ground ? 6 : 12;
    target.x += reachNormal.x * lift * clearance;
    target.y += reachNormal.y * lift * clearance;
    return {
      target,
      load,
      hook,
      contact: planted,
      reaching: !planted,
      reachNormal,
      lift,
      advance: Math.sin(Math.PI * ease(t, 0.1, 0.64)),
    };
  }

  function gestureTarget(action, from, rig, t, look, down) {
    const chest = rig.spine[3].position;
    const head = rig.spine[5].position;
    const wave = Math.sin(t * Math.PI * 6);
    let lift = pulse(t, 0.08, 0.4, 0.59, 0.94);
    let goal = { x: chest.x + 146, y: chest.y - 5 };
    switch (action) {
      case 'reach': {
        // The behavior clock already stretches the .46–.65 hold
        // interval to match this individual's patience.
        lift = pulse(t, 0.12, 0.46, 0.65, 1);
        const dx = clamp((look?.x ?? goal.x) - chest.x, 50, 156);
        const dy = clamp((look?.y ?? goal.y) - chest.y, -78, 106);
        const scale = 157 / Math.hypot(dx, dy);
        goal = { x: chest.x + dx * scale, y: Math.max(23, chest.y + dy * scale) };
        break;
      }
      case 'wave':
        goal = {
          x: chest.x + 105 + Math.sin(t * Math.PI * 4) * 17,
          y: chest.y + 35 + Math.cos(t * Math.PI * 4) * 12,
        };
        break;
      case 'idleReach':
        goal = { x: from.x + 45, y: from.y + 39 };
        break;
      case 'scratch':
      case 'rake': {
        const length = action === 'rake' ? 38 : 8;
        goal = { x: chest.x - 30 + wave * length, y: chest.y - 10 + Math.cos(t * Math.PI * 6) * 7 };
        break;
      }
      case 'dig':
        goal = { x: chest.x + 64 + wave * 16, y: 18 + Math.cos(t * Math.PI * 6) * 6 };
        break;
      case 'cling':
        lift = pulse(t, 0.03, 0.31, 0.78, 0.99);
        goal = { x: chest.x + 22, y: chest.y - 38 };
        break;
      case 'feed': {
        lift = pulse(t, 0.03, 0.25, 0.8, 1);
        const mouth = { x: head.x + 44 + down.x * 14, y: head.y + down.y * 14 };
        goal = blend(goal, mouth, ease(t, 0.25, 0.55));
        break;
      }
    }
    const target = blend(from, goal, lift);
    target.y += Math.sin(lift * Math.PI) * 14;
    return { target, lift, hook: 1 - lift * 0.67, load: 1 - clamp(lift * 4, 0, 1), advance: lift };
  }

  function samePoint(a, b) {
    return distance(a, b) < 0.01;
  }

  // Walk outward from the patrol point along joined edges. The references
  // are surface-relative, so window motion also moves the planted claws.
  function along(route, index, position) {
    for (let i = 0; i < route.length; i++) {
      const edge = route[index];
      if (position >= 0 && position <= edge.length) break;
      const before = position < 0;
      const otherIndex = (index + (before ? -1 : 1) + route.length) % route.length;
      const other = route[otherIndex];
      if (!samePoint(before ? edge.start : edge.end, before ? other.end : other.start)) break;
      position += before ? other.length : -edge.length;
      index = otherIndex;
    }
    const edge = route[index];
    return { id: edge.id, s: clamp(position, 0, edge.length) };
  }

  // Start rounding an inside corner before the muzzle reaches the edge.
  // The patrol point still follows the rails. This moves only the
  // skeleton origin and basis, leaving each grip fixed in world space.
  function cornerPose(view, route, position, point, profile, d, n, scale) {
    let anticipation;
    if (view.corner != null) {
      const t = view.corner;
      anticipation = 1 - 2 * t * t * (3 - 2 * t);
    } else {
      const clearance = 156 * scale;
      anticipation =
        view.direction *
        (smooth(clamp(1 - (view.edge.length - position) / clearance, 0, 1)) -
          smooth(clamp(1 - position / clearance, 0, 1)));
    }
    if (!anticipation && view.corner == null) return { point, d, n };
    const angle = (anticipation * Math.PI) / 6;
    const cos = Math.cos(angle),
      sin = Math.sin(angle);
    const forward = { x: d.x * cos + n.x * sin, y: d.y * cos + n.y * sin };
    const dorsal = { x: n.x * cos - d.x * sin, y: n.y * cos - d.y * sin };
    const origin = { ...point };
    const depth = dorsal.y <= 0 ? lerp(85, 43, -dorsal.y) : lerp(85, 109, dorsal.y);
    for (const axis of ['x', 'y']) {
      const limits = route.map(edge => edge.start[axis]);
      const hip = (-55 * profile * forward[axis] + depth * dorsal[axis]) * scale;
      const head = (94 * profile * forward[axis] + depth * dorsal[axis]) * scale;
      const min = Math.min(hip - 43 * scale, head - 41 * scale);
      const max = Math.max(hip + 43 * scale, head + 41 * scale);
      origin[axis] = clamp(origin[axis], Math.min(...limits) - min, Math.max(...limits) - max);
    }
    return { point: origin, d: forward, n: dorsal };
  }

  function createDesktopRig(random = Math.random) {
    const rig = createRig(random);
    let lastGait;
    let aim;
    let routeKey;
    let contacts = [];
    let reach;
    let order = 0;
    let previousTravel;
    let lastSpeed = 0;
    let lastAnchor;
    let lastScale;
    let clock = 0;
    let restTime = 0;
    let previousState;
    let previousGesture;
    let curlProgress = 0;
    let settleUntil = 0;
    let gestured = false;

    function reset() {
      lastGait = aim = undefined;
      routeKey = undefined;
      contacts = [];
      reach = undefined;
      previousTravel = undefined;
      lastSpeed = 0;
      lastAnchor = undefined;
      previousState = previousGesture = undefined;
      curlProgress = restTime = settleUntil = 0;
    }

    function step(
      view,
      dt,
      { cursor, sway = 0, pleased = false, reducedMotion = false, stats, intent, gait, scale = SCALE } = {}
    ) {
      clock += dt;
      const { edge, state, direction } = view;
      let { d, n } = view;
      const profile = view.reversing == null ? 1 : Math.abs(Math.cos(view.reversing * Math.PI));
      if (state !== previousState || view.gesture !== previousGesture) {
        previousState = state;
        previousGesture = view.gesture;
        restTime = 0;
        gestured = false;
      }
      restTime += dt;
      const accent = intent?.accent;
      const gesture =
        accent?.gesture &&
        !gait?.moving &&
        ['happy', 'look', 'blink', 'sniff', 'nod', 'bask', 'idleReach'].includes(intent.activity);
      const cue = gesture ? accent.gesture : intent?.activity;
      const progress = clamp((gesture ? accent.progress : intent?.progress) || 0, 0, 1);
      const sleepy = cue === 'sleep' || state === 'sleep';
      const tuck = sleepy || cue === 'curl' ? 1 : cue === 'shy' ? 0.57 : cue === 'cling' ? 0.39 : 0;
      curlProgress += clamp(tuck - curlProgress, -dt * 0.39, dt * (intent ? 0.33 : 0.45));
      const curl = smooth(curlProgress);
      const inAir = state === 'held' || state === 'fall';
      const hanging = edge?.kind === 'branch' || edge?.kind === 'ceiling';
      const ground = edge?.kind === 'floor' || edge?.kind === 'window-top';
      let suspension = inAir ? 0 : hanging ? 1 : ground ? 0 : 0.63;
      if (state === 'turn' && view.corner != null) {
        suspension = n.y > 0 ? lerp(0.63, 1, n.y) : lerp(0.63, 0, -n.y);
      }
      const windowRoute = view.mode === 'WINDOW';
      const route =
        view.trip ||
        (windowRoute
          ? view.gripSurfaces
          : view.surfaces.filter(surface =>
              edge?.kind === 'branch' ? surface.id === edge.id : surface.kind !== 'branch'
            ));
      const activeIndex = route.findIndex(surface => surface.id === edge?.id);
      const attached = activeIndex >= 0 && state !== 'fall' && state !== 'held';
      const speed = Math.max(0, (view.travel - (previousTravel ?? view.travel)) / dt);
      previousTravel = view.travel;
      if (speed > 0.01) lastSpeed = speed;
      const active = route[activeIndex];
      const position = attached ? active.length * clamp(view.distance / edge.length, 0, 1) : 0;
      let point = attached ? active.point(position) : view.point;
      if (attached && !windowRoute && edge.kind !== 'branch' && route.length === 4) {
        ({ point, d, n } = cornerPose(view, route, position, point, profile, d, n, scale));
        suspension = n.y > 0 ? lerp(0.63, 1, n.y) : lerp(0.63, 0, -n.y);
      }
      const key =
        attached &&
        (view.trip ? view.trip[0].id : windowRoute ? 'window' : edge.kind === 'branch' ? edge.id : 'desktop');
      const acquired =
        key !== routeKey ||
        (attached &&
          (!lastAnchor ||
            (!windowRoute && distance(point, lastAnchor) > 75) ||
            contacts.some(ref => !route.some(surface => surface.id === ref.id)) ||
            (reach && !route.some(surface => surface.id === reach.next.id))));
      if (acquired) {
        routeKey = key;
        settleUntil = clock;
        reach = undefined;
        order = 0;
        lastGait = undefined;
      }
      lastAnchor = point;
      const local = v => ({ x: (v.x * d.x + v.y * d.y) / scale, y: (v.x * n.x + v.y * n.y) / scale });
      const toLocal = v => local({ x: v.x - point.x, y: v.y - point.y });
      const toWorld = v => ({
        x: point.x + scale * (v.x * d.x + v.y * n.x),
        y: point.y + scale * (v.x * d.y + v.y * n.y),
      });
      function resolve(ref) {
        const surface = route.find(candidate => candidate.id === ref.id);
        return {
          point: toLocal(surface.point(ref.s)),
          normal: local({
            x: surface.n.x * scale,
            y: surface.n.y * scale,
          }),
        };
      }
      function restGrip(limb, lead = 0, projection = profile * direction) {
        // Gather the feet at outside corners, where the grips are on
        // opposite sides of a convex angle. Reach out again after the pivot.
        const cornerDistance = Math.min(position, active.length - position);
        const gather = windowRoute ? 0.53 + 0.47 * smooth(clamp(cornerDistance / (142 * scale), 0, 1)) : 1;
        const spread = (limb.offset + (limb.fore ? 13 * (1 - suspension) : 0)) * projection;
        return along(route, activeIndex, position + spread * scale * gather + lead);
      }
      function wrist(contact) {
        const { point, normal } = contact;
        return { x: point.x + normal.x * WRIST_OFFSET, y: point.y + normal.y * WRIST_OFFSET };
      }

      if (attached && acquired) contacts = rig.limbs.map(limb => restGrip(limb));
      else if (attached && scale !== lastScale) {
        // Resize the stance along the actual rail, including a foot across
        // a corner. Preserve the current stride phase and any lifted paw.
        const offsets = new Map();
        let length = 0;
        for (const surface of route) {
          offsets.set(surface.id, length);
          length += surface.length;
        }
        const center = offsets.get(active.id) + position;
        const closed = samePoint(route[0].start, route.at(-1).end);
        function resizeGrip(ref) {
          let gap = offsets.get(ref.id) + ref.s - center;
          if (closed && Math.abs(gap) > length / 2) gap -= Math.sign(gap) * length;
          return along(route, activeIndex, position + (gap * scale) / lastScale);
        }
        contacts = contacts.map(resizeGrip);
        if (reach) reach.next = resizeGrip(reach.next);
      }
      lastScale = scale;
      const target = intent?.target || cursor;
      const tracking = target && Number.isFinite(target.x) && Number.isFinite(target.y);
      if (tracking) aim = aim ? blend(aim, target, 1 - Math.exp(-dt * 3)) : { ...target };
      const gaze = tracking && (intent?.target || distance(aim, point) < 280) ? toLocal(aim) : undefined;
      if (intent) {
        if (reach?.gesture && reach.pose?.lift === 0 && (cue !== reach.gesture || gait?.moving)) {
          reach = undefined;
        }
        // A command can change during a swing. Finish the outstanding
        // transfer or retract a gesture before unlocking a second hand.
        const eligible = attached && !reach && clock >= settleUntil;
        const newStep = gait?.moving && (lastGait?.index !== gait.index || gait.phase < lastGait.phase);
        if (eligible && newStep && gait.phase < 0.12) {
          const index = gait.index;
          const lead = BODY_LENGTH * (ground ? GROUND_BLPS : TREE_BLPS) * STEP_SECONDS * 1.25;
          const limb = rig.limbs[index];
          const facing = view.reversing < 0.5 ? -direction : direction;
          const next =
            view.reversing != null
              ? restGrip(limb, 0, facing)
              : restGrip(limb, view.corner != null ? 0 : lead * direction);
          reach = { index, next, age: 0, duration: STEP_SECONDS, walking: true };
        } else if (eligible && !gait?.moving && GESTURES.has(cue) && progress < 0.4) {
          const index = intent.quirks?.hand === 'right' ? 1 : 3;
          reach = { index, next: contacts[index], gesture: cue, pose: null, age: 0, look: gaze };
        }
        lastGait = gait?.moving ? { index: gait.index, phase: gait.phase } : undefined;
        if (reach?.gesture && (cue !== reach.gesture || gait?.moving) && !reach.returning) {
          reach.returning = true;
          reach.age = 0;
        }
      } else if (attached && !reach && clock >= settleUntil && ['travel', 'turn'].includes(state)) {
        // Only advance one limb at a time. A planted limb keeps its exact
        // anchor until the next release, regardless of torso motion.
        for (let i = 0; i < STRIDE_ORDER.length; i++) {
          const index = STRIDE_ORDER[(order + i) % STRIDE_ORDER.length];
          const grip = contacts[index];
          const goal = restGrip(rig.limbs[index]);
          // A planted foot leads its shoulder at the start of stance.
          // Wait for the shoulder to overtake it before lifting again.
          if (state === 'travel' && grip.id === goal.id && (goal.s - grip.s) * direction <= 0) continue;
          const current = resolve(grip);
          const rest = resolve(goal);
          if (distance(current.point, rest.point) * scale <= (state === 'turn' ? 3 : 7)) continue;
          const next = state === 'turn' ? goal : restGrip(rig.limbs[index], 13 * direction);
          const duration = state === 'turn' ? 0.32 : clamp(4.3 / Math.max(1, lastSpeed), 0.025, 1.15);
          reach = { index, next, age: 0, duration };
          order = (order + i + 1) % STRIDE_ORDER.length;
          break;
        }
      } else if (
        attached &&
        !reach &&
        !reducedMotion &&
        state === 'pause' &&
        !gestured &&
        restTime > 0.35 &&
        ['stretch', 'scratch'].includes(view.gesture)
      ) {
        const index = view.gesture === 'stretch' ? 1 : 3;
        reach = { index, next: contacts[index], age: 0, duration: 4, gesture: view.gesture };
        gestured = true;
      }

      if (intent && reach) {
        reach.age += dt;
        if (
          (reach.walking && reach.age >= reach.duration - SETTLE_SECONDS) ||
          (reach.returning && reach.age >= 1.7)
        ) {
          contacts[reach.index] = reach.next;
          settleUntil = clock + 0.32;
          reach = undefined;
        }
      } else if (reach) {
        // A moving surface can interrupt rest. Shorten the return phase
        // enough to finish replanting before starting the next stride.
        if (state === 'travel' && lastSpeed > 0) {
          const remaining = Math.max(dt, reach.duration - reach.age);
          reach.age += dt * Math.max(1, (remaining * lastSpeed) / 5);
        } else reach.age += dt;
        if (reach.age >= reach.duration) {
          contacts[reach.index] = reach.next;
          settleUntil = clock + Math.min(0.14, 0.6 / Math.max(1, lastSpeed));
          reach = undefined;
        }
      }
      const targets = rig.limbs.map((limb, index) => {
        if (!attached) {
          // Relax the wrists toward the belly instead of reaching for
          // four imaginary supports. Unfold forward to brace for landing.
          const held = state === 'held';
          const x = limb.fore ? (limb.far ? 50 : 13) : limb.far ? -23 : -40;
          const y = limb.fore ? (limb.far ? 2 : 7) : limb.far ? 15 : 11;
          const target = held
            ? { x: x + sway * 0.62, y }
            : { x: lerp(x, limb.offset, 0.72), y: limb.far ? 17 : 13 };
          return { target, hook: 0.96, folded: held };
        }
        const contact = resolve(contacts[index]);
        const from = wrist(contact);
        if (reach?.index !== index) return { target: from, contact };
        const end = resolve(reach.next);
        const to = wrist(end);
        if (intent && reach.walking) {
          return strideTarget(contact, end, from, to, reach.age / reach.duration, limb.fore, ground);
        }
        if (intent) {
          if (reach.returning) {
            const t = ease(reach.age, 0, 1.7);
            const previous = reach.pose;
            return {
              target: blend(toLocal(previous.world), from, t),
              load: lerp(previous.load, 1, t),
              hook: lerp(previous.hook, 1, t),
              lift: previous.lift * (1 - t),
              reachNormal: contact.normal,
            };
          }
          const pose = gestureTarget(cue, from, rig, progress, reach.look, { x: d.y, y: n.y });
          // A gesture can be accepted after its request began. Ramp in
          // from the planted contact even when its clock is mid-gesture.
          const enter = ease(reach.age, 0, 1.8);
          pose.target = blend(from, pose.target, enter);
          pose.lift *= enter;
          pose.advance *= enter;
          pose.hook = lerp(1, pose.hook, enter);
          pose.load = lerp(1, pose.load, enter);
          reach.pose = { ...pose, world: toWorld(pose.target) };
          if (pose.lift === 0) pose.contact = contact;
          return { ...pose, reachNormal: contact.normal };
        }
        const t = clamp(reach.age / reach.duration, 0, 1);
        const lift = Math.sin(Math.PI * t) ** 2;
        const reachNormal = {
          x: lerp(contact.normal.x, end.normal.x, smooth(t)),
          y: lerp(contact.normal.y, end.normal.y, smooth(t)),
        };
        if (reach.gesture === 'stretch') {
          return { reachNormal, lift, target: { x: from.x + 50 * lift, y: from.y + 27 * lift } };
        }
        if (reach.gesture === 'scratch') {
          const chest = rig.spine[3].position;
          return {
            reachNormal,
            lift,
            target: {
              x: lerp(from.x, chest.x - 21 + Math.sin(t * 29) * 5, lift),
              y: lerp(from.y, chest.y - 12 + Math.cos(t * 29) * 4, lift),
            },
          };
        }
        return {
          reaching: true,
          reachNormal,
          lift: lift * 0.35,
          target: {
            x: lerp(from.x, to.x, smooth(t)) + lerp(contact.normal.x, end.normal.x, t) * lift * 13,
            y: lerp(from.y, to.y, smooth(t)) + lerp(contact.normal.y, end.normal.y, t) * lift * 13,
          },
        };
      });
      const depth =
        (state === 'held' ? 54 : state === 'fall' ? 49 : lerp(43, 109, suspension)) -
        view.squash * 4 +
        (accent?.bob || 0) * (0.4 + 0.6 * suspension) -
        suspension * curl * 28 -
        (cue === 'bask' ? 7 * Math.sin(progress * Math.PI) : 0);
      const yawn = accent?.yawn
        ? accent.yawn
        : cue === 'yawn'
          ? pulse(progress, 0.02, 0.43, 0.56, 0.98)
          : view.gesture === 'yawn'
            ? Math.sin(Math.PI * clamp((restTime - 0.4) / 4.5, 0, 1)) ** 2
            : 0;
      const travelActivity = hanging ? 'hang' : ground ? 'crawl' : 'climb';
      const activity =
        cue && cue !== 'move'
          ? cue
          : state === 'travel'
            ? travelActivity
            : state === 'pause'
              ? view.gesture || 'look'
              : state;

      // Paw release shifts a little weight onto the other three limbs.
      const unloaded = reach ? 1 - (targets[reach.index].load ?? 1) : 0;
      const balance = reach ? (rig.limbs[reach.index].fore ? -1 : 1) * unloaded : 0;
      for (const [index, target] of targets.entries()) {
        if (index !== reach?.index && target.contact) target.load = 1 + unloaded / 3;
      }
      const interest = clamp((stats?.affection ?? 30) / 100, 0, 1);
      rig.step(dt, {
        targets,
        depth,
        reducedMotion,
        gaze,
        suspension,
        curl,
        yawn,
        profile,
        progress,
        intent,
        activity: !intent && pleased && !sleepy ? 'look' : activity,
        sway: reducedMotion
          ? 0
          : (sway * 0.5 + (accent?.sway || 0) + balance * 3 + Number(pleased) * interest * 2) * profile,
        landed: acquired && state === 'land',
      });
      return { rig, point, d, n, toWorld };
    }

    return { step, reset };
  }

  const api = { createDesktopRig, SCALE };
  if (typeof module === 'object') module.exports = api;
  else globalThis.SlothDesktopRig = api;
})();
