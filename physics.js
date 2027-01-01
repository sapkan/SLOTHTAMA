// Copyright (c) 2026 sapkan. All rights reserved.
(() => {
  const config = typeof module === 'object' ? require('./config') : globalThis.SlothConfig;
  const STEP = config.PHYSICS_STEP;
  const PENDULUM_LENGTH = 38;
  const PENDULUM_GRAVITY = 570;
  const NECK_SEGMENT_LENGTH = 9;
  const NECK_CONSTRAINT_PASSES = 6;
  const DRAG_RESPONSE = 0.14;
  const DRAG_SPEED_LIMIT = config.MAX_CARRY_SPEED;
  const RELEASE_PHASE = 0.65;
  const HAND_PHASES = [
    [0, 1],
    [0.5, -1],
  ];

  function pendulum() {
    return { angle: 0, velocity: 0 };
  }

  function swing(state, acceleration = 0, damping = 2.7, dt = STEP) {
    const gravity = -(PENDULUM_GRAVITY / PENDULUM_LENGTH) * Math.sin(state.angle);
    state.velocity += (gravity - damping * state.velocity + acceleration) * dt;
    state.angle += state.velocity * dt;
  }

  function neck(root) {
    return Array.from({ length: 3 }, (_, index) => {
      const x = root.x + index * NECK_SEGMENT_LENGTH;
      return { x, y: root.y, oldX: x, oldY: root.y };
    });
  }

  function stepNeck(points, root, down) {
    Object.assign(points[0], root);
    for (let index = 1; index < points.length; index++) {
      const point = points[index];
      const { x, y } = point;
      point.x += (x - point.oldX) * 0.87 + down.x * 90 * STEP ** 2;
      point.y += (y - point.oldY) * 0.87 + down.y * 90 * STEP ** 2;
      point.oldX = x;
      point.oldY = y;
    }
    for (let pass = 0; pass < NECK_CONSTRAINT_PASSES; pass++) {
      for (let index = 1; index < points.length; index++) {
        const a = points[index - 1];
        const b = points[index];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const distance = Math.hypot(dx, dy);
        const stretch = distance - NECK_SEGMENT_LENGTH;
        // Use a consistent direction if the two centers coincide exactly.
        const correctionX = distance ? (dx * stretch) / distance : stretch;
        const correctionY = distance ? (dy * stretch) / distance : 0;
        const weight = index === 1 ? 1 : 0.5;
        b.x -= correctionX * weight;
        b.y -= correctionY * weight;
        if (index > 1) {
          a.x += correctionX * 0.5;
          a.y += correctionY * 0.5;
        }
      }
    }
  }

  function fall(body, height, floor, dt = STEP, bounce = true) {
    body.vy = Math.min(
      config.MAX_CARRY_SPEED,
      body.vy + Math.min(config.MAX_ACCELERATION, height * 1.65) * dt
    );
    body.x += body.vx * dt;
    body.y += body.vy * dt;
    if (body.y < floor) return false;
    body.y = floor;
    if (bounce && body.vy > 50) {
      body.vy *= -0.13;
      body.vx *= 0.25;
      return false;
    }
    body.vx = 0;
    body.vy = 0;
    return true;
  }

  function drag(grab, anchor, pointer, sway, dt = STEP) {
    if (!finite(pointer) || !Number.isFinite(dt) || dt <= 0) return { ...anchor };
    const desired = bounded(scale(difference(pointer, anchor), 1 / dt), DRAG_SPEED_LIMIT);
    const prior = { x: grab.vx, y: grab.vy };
    const change = bounded(
      scale(difference(desired, prior), 1 - (1 - DRAG_RESPONSE) ** (dt / STEP)),
      config.MAX_ACCELERATION * dt
    );
    const v = add(prior, change);
    grab.vx = v.x;
    grab.vy = v.y;
    swing(sway, -0.028 * v.x, 5, dt);
    return add(anchor, scale(v, dt));
  }

  function gripImpulse(sway, travel, step, stride) {
    if (!(step > 0 && stride > 0)) return;
    const progress = travel / stride;
    const update = step / stride;

    // Each hand has its own stance cycle, offset by half a stride.
    for (const [offset, sign] of HAND_PHASES) {
      const phase = progress + offset;
      const end = phase + update;
      const grips = Math.floor(end) - Math.floor(phase);
      const releases = Math.floor(end - RELEASE_PHASE) - Math.floor(phase - RELEASE_PHASE);
      sway.velocity += sign * (0.34 * releases - 0.21 * grips);
    }
  }

  function nearestGrip(surfaces, position, maxDistance) {
    let nearest = null;
    for (const surface of surfaces) {
      const point = surface.point(surface.project(position));
      const gap = Math.hypot(point.x - position.x, point.y - position.y);
      if (gap <= maxDistance && (!nearest || gap < nearest.gap)) {
        nearest = { surface, point, gap };
      }
    }
    return nearest;
  }

  // Rotations in the canvas plane are unit quaternions (0,0,z,w).
  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  const finite = p => Number.isFinite(p?.x) && Number.isFinite(p?.y);
  const length = p => Math.hypot(p.x, p.y);
  const difference = (a, b) => ({ x: a.x - b.x, y: a.y - b.y });
  const scale = (a, k) => ({ x: a.x * k, y: a.y * k });
  const add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y });
  const bounded = (v, max) => (length(v) > max ? scale(v, max / length(v)) : v);
  const blend = (a, b, t) => add(a, scale(difference(b, a), t));
  const quat = angle => ({ w: Math.cos(angle / 2), z: Math.sin(angle / 2) });
  const rotation = v => quat(Math.atan2(v.y, v.x));
  const vector = q => ({ x: q.w * q.w - q.z * q.z, y: 2 * q.w * q.z });
  function angleBetween(a, b) {
    const sign = a.w * b.w + a.z * b.z < 0 ? -1 : 1;
    return 2 * Math.atan2(sign * (a.w * b.z - a.z * b.w), sign * (a.w * b.w + a.z * b.z));
  }
  function slerp(a, b, t) {
    const r = quat(angleBetween(a, b) * clamp(t, 0, 1));
    return { w: a.w * r.w - a.z * r.z, z: a.w * r.z + a.z * r.w };
  }

  function rotateToward(axis, delta, t) {
    const start = rotation(axis);
    const end = quat(Math.atan2(axis.y, axis.x) + delta);
    return vector(slerp(start, end, t));
  }

  function angularSpring(rate, stiffness, limit, acceleration) {
    let q = quat(0),
      velocity = 0;
    return target => {
      const delta = angleBetween(q, quat(target));
      const torque = stiffness * delta - rate * velocity;
      velocity = clamp(velocity + STEP * clamp(torque, -acceleration, acceleration), -limit, limit);
      const next = quat(Math.atan2(vector(q).y, vector(q).x) + velocity * STEP);
      q = slerp(q, next, 1);
      return Math.atan2(vector(q).y, vector(q).x);
    };
  }

  // Track forced changes (a grab, moved support or collision) with a limited
  // acceleration servo. Normal rail motion is followed exactly.
  function carrier(initial) {
    let point = initial,
      velocity = { x: 0, y: 0 };
    return goal => {
      const delta = difference(goal, point);
      const direct = scale(delta, 1 / STEP);
      const impulse = config.MAX_ACCELERATION * STEP;
      const max = config.MAX_CARRY_SPEED;
      if (length(direct) <= impulse && length(difference(direct, velocity)) <= impulse) {
        point = goal;
        velocity = direct;
      } else {
        const braking = Math.sqrt(2 * config.MAX_ACCELERATION * length(delta));
        const target = bounded(scale(delta, 18), Math.min(max, Math.max(0, braking - impulse)));
        velocity = add(velocity, bounded(difference(target, velocity), impulse));
        point = add(point, scale(velocity, STEP));
      }
      return { point, velocity };
    };
  }

  const supportFor = view => {
    if (view.state === 'held') return 'HELD';
    if (view.state === 'fall') return 'FALLING';
    if (['ceiling', 'branch'].includes(view.edge.kind)) return 'HANGING_BELOW';
    return view.edge.kind === 'wall' ? 'VERTICAL_CLIMB' : 'ON_GROUND';
  };
  const side = (d, n) => Math.sign(d.x * n.y - d.y * n.x);
  const tangent = (n, sign) => ({ x: sign * n.y, y: -sign * n.x });
  // The crown points away from the support. Direction changes reverse
  // the yaw, never the roll. The same frame is used for the face, clothes,
  // feeding and every secondary view of the live sloth.
  function faceFrame(view, d, n) {
    const forward = -side(d, n);
    const angle = Math.atan2(n.x, -n.y) + (view.transferRoll || 0) + (view.roll || 0);
    return {
      angle,
      bearing: view.bearing ?? (view.yaw || 0) * forward,
      elevation: view.elevation ?? -(view.pitch || 0),
    };
  }

  function frameAt(point, n, sign, size) {
    const d = tangent(n, sign);
    return {
      scale: size,
      point,
      d,
      n,
      toWorld: v => ({
        x: point.x + size * (d.x * v.x + n.x * v.y),
        y: point.y + size * (d.y * v.x + n.y * v.y),
      }),
      local: v => {
        const p = difference(v, point);
        return { x: (p.x * d.x + p.y * d.y) / size, y: (p.x * n.x + p.y * n.y) / size };
      },
    };
  }

  // Allow the orientation spring to lag by half a degree around a corner.
  // The wrist still has to meet the actual grip point before it can plant.
  const SUPPORT_ANGLE = 0.01;
  // Snapshots own their positions. The mutable solver runs ahead by one tick.
  function projectRig(raw, frame, view, previous, alpha = 1, solving = false) {
    const transferred =
      length(difference(frame.point, raw.point)) < 0.25 && length(difference(frame.n, raw.n)) < SUPPORT_ANGLE;
    const world = v => (solving && !transferred ? frame.toWorld(v) : raw.toWorld(v));
    function position(p, old) {
      const next = world(p);
      if (!old) return frame.local(next);
      const flipped = side(frame.d, frame.n) !== side(previous.d, previous.n);
      const before = solving && !flipped ? frame.toWorld(old) : previous.toWorld(old);
      const delta = difference(next, before);
      const shift = solving ? bounded(delta, 220 * STEP) : delta;
      return frame.local(add(before, scale(shift, alpha)));
    }
    function joint(node, old) {
      return { position: position(node.position, old?.position), rotation: node.rotation };
    }
    const spine = raw.rig.spine.map((j, i) => joint(j, previous?.rig.spine[i]));
    const limbs = raw.rig.limbs.map((l, i) => {
      const old = previous?.rig.limbs[i];
      const end = joint(l.end, old?.end);
      // The planted wrist and hook use the original support coordinate.
      // Do not count a catch until the moving skeleton actually meets it.
      let contact = null;
      if (l.contact && (!solving || transferred)) {
        const exact = raw.toWorld(l.end.position);
        if (!solving || length(difference(frame.toWorld(end.position), exact)) < 0.001) {
          const normal = l.contact.normal;
          const axis = add(scale(raw.d, normal.x), scale(raw.n, normal.y));
          contact = {
            point: solving
              ? frame.local(raw.toWorld(l.contact.point))
              : position(l.contact.point, old?.contact?.point),
            normal: {
              x: axis.x * frame.d.x + axis.y * frame.d.y,
              y: axis.x * frame.n.x + axis.y * frame.n.y,
            },
          };
        }
      }
      const hand = old ? vector(slerp(quat(old.handAngle), quat(l.handAngle), alpha)) : null;
      return {
        id: l.id,
        fore: l.fore,
        far: l.far,
        limits: l.limits,
        wristLimit: l.wristLimit,
        wrist: l.wrist,
        handAngle: hand ? Math.atan2(hand.y, hand.x) : l.handAngle,
        load: l.load,
        hook: l.hook,
        root: joint(l.root, old?.root),
        shoulder: joint(l.shoulder, old?.shoulder),
        hinge: joint(l.hinge, old?.hinge),
        end,
        contact,
        planted: !!contact,
        target: position(l.target, old?.target),
      };
    });
    return { spine, limbs, view };
  }

  function createWorld({ area, display = area, random = Math.random, save, stepItems, onWhistle }) {
    const node = typeof module === 'object';
    const routes = node ? require('./patrol') : SlothPatrol;
    const driver = node ? require('./desktop-rig') : SlothDesktopRig;
    const behavior = node ? require('./behavior') : SlothBehavior;
    const route = routes.createPatrol({ area, display, random });
    const rig = driver.createDesktopRig(random);
    let expression = behavior.createExpression(random);
    let mind = behavior.createBehavior({ random, save });
    const swingBody = pendulum();
    let follow = carrier(route.snapshot().point);
    const roll = angularSpring(8, 17, config.MAX_HEAD_RATE, 1.4);
    const bearing = angularSpring(7, 13, 0.76, 1.8);
    const elevation = angularSpring(7, 13, 0.65, 1.8);
    const hat = angularSpring(10, 35, 0.55, 2);
    const scarf = angularSpring(6, 14, 0.72, 2);
    const fur = angularSpring(8, 21, 0.6, 2);
    let pending,
      grab,
      current,
      previous,
      time = 0,
      accumulator = 0;
    let slot = 0,
      index = 0,
      moving = false,
      pace = 0,
      swayForce = 0,
      orientation,
      spin = 0;
    let polarity = 1,
      inversion = 0;
    let requestedTurn,
      intent = mind.snapshot(),
      cursor;
    let input = {};
    function hold(p) {
      if (!finite(p)) return;
      pending = null;
      grab = { x: p.x, y: p.y };
    }
    function release(p) {
      if (!grab) return;
      pending = finite(p) ? { ...p } : grab;
      grab = null;
    }
    function signFor(v) {
      if (intent.activity !== 'move' || !v.edge || v.state !== 'travel') return 0;
      if (v.trip) return intent.weekly === true ? 1 : -1;
      if (intent.weekly) {
        if (v.edge.kind === 'wall') return Math.sign(v.edge.d.y) * (intent.weekly === true ? 1 : -1);
        if (v.edge.kind === 'ceiling' || v.edge.kind === 'floor')
          return v.distance < v.edge.length / 2 ? -1 : 1;
      }
      if (!finite(intent.target)) return 0;
      const gap = v.edge.project(intent.target) - v.distance;
      return Math.abs(gap) > 12 ? Math.sign(gap) : 0;
    }
    function oneStep() {
      time += STEP;
      const targetScale = Number.isFinite(input.scale) && input.scale > 0 ? input.scale : driver.SCALE;
      const size =
        current && !input.reducedMotion
          ? current.scale + (targetScale - current.scale) * (1 - Math.exp(-STEP * 16))
          : targetScale;
      stepItems?.(STEP);
      const old = route.snapshot();
      const held = !!(grab || pending);
      const turning = old.state === 'turn';
      const airborne = old.state === 'fall' || old.state === 'land';
      if (finite(input.cursor)) cursor = input.cursor;
      intent = mind.step(STEP, {
        save: input.save || save,
        kind: old.edge?.kind,
        mode: old.mode,
        held,
        turning: turning || airborne,
        point: old.point,
        cursor,
        items: input.items || [],
      });
      intent.accent = expression.step(STEP, {
        traits: intent.traits,
        hanging: !turning && ['branch', 'ceiling'].includes(old.edge?.kind),
        quiet:
          held ||
          airborne ||
          ['feed', 'wake', 'curl', 'sleep', 'yawn', 'stretch', 'scratch'].includes(intent.activity),
        reducedMotion: input.reducedMotion,
      });
      if (intent.whistle) onWhistle?.();
      if (held) {
        route.hold(grab || pending, current ? side(current.d, current.n) : -1, size / driver.SCALE);
        if (pending) {
          route.release(
            pending,
            {},
            size / driver.SCALE,
            input.windowPickup ? input.obstacles || [] : undefined
          );
          pending = null;
        }
      }
      const ground = ['floor', 'window-top'].includes(old.edge?.kind);
      const active = !held && !airborne && !current?.acquiring;
      // Start a new step only after the last commanded gesture has returned.
      const unhooked = current?.rig.limbs.some(l => !l.planted);
      const waiting = !moving && unhooked && !turning;
      const arrived = intent.weekly === true && old.edge.kind === 'floor' && (!old.trip || old.distance > 56);
      const walk = active && !waiting && (turning || (!arrived && intent.activity === 'move'));
      if (walk && !moving) {
        moving = true;
        slot = 0;
      }
      if (held || airborne) moving = false;
      const phase = slot / config.STEP_SECONDS;
      const gait = { index, phase, moving };
      // On the ground only a planted forelimb pulls. During suspension
      // other limbs share load, with peak advance as each new hook sets.
      const pulling = index % 2 === 1;
      const load = Math.sin(Math.PI * clamp((phase - 0.58) / 0.4, 0, 1)) ** 2;
      const cap = config.BODY_LENGTH * (ground ? config.MAX_GROUND_BLPS : config.MAX_TREE_BLPS);
      const base = config.BODY_LENGTH * (ground ? config.GROUND_BLPS : config.TREE_BLPS);
      const opposite = current?.rig.limbs[index === 1 ? 3 : 1];
      const brace = opposite?.planted ? Math.min(1, opposite.load) : 0;
      const factor = ground ? (pulling ? brace * (1.35 + 0.45 * load) : 0) : 0.68 + 0.88 * load;
      const desired = walk && !turning ? Math.min(cap, base * factor * intent.speedFactor) : 0;
      pace += clamp(desired - pace, -STEP * 12, STEP * 12);
      if (!active || turning) pace = 0;
      const sign = signFor(old);
      if (sign && sign !== old.direction) requestedTurn = sign;
      if (!walk || turning) requestedTurn = 0;
      const v = route.step(time * 1000, STEP, input.obstacles || [], {
        speed: pace,
        sign: requestedTurn,
        weekly: intent.weekly,
      });
      if (v.state === 'turn' && !turning) {
        slot = 0;
        moving = false;
        index = 0;
      } else if (moving) {
        slot += STEP;
        if (slot >= config.STEP_SECONDS - 1e-7) {
          slot = 0;
          index = (index + 1) % 4;
          moving = false;
        }
      }
      const speed = (v.travel - old.travel) / STEP;
      const walking = v.state === 'travel' || v.state === 'turn';
      const command = walking && !turning ? intent : { ...intent, activity: 'move', progress: 0 };
      if (moving && phase < STEP / config.STEP_SECONDS) swingBody.velocity += pulling ? 0.021 : -0.021;
      if (moving && phase >= 0.74 && phase < 0.74 + STEP / config.STEP_SECONDS) {
        swingBody.velocity += pulling ? -0.013 : 0.013;
      }
      swing(swingBody, input.reducedMotion ? 0 : 0.032 * Math.sin(time * 1.12) + swayForce, 5);
      const raw = rig.step(v, STEP, {
        scale: size,
        intent: command,
        gait,
        cursor,
        stats: input.save?.stats,
        reducedMotion: input.reducedMotion,
        sway: clamp(swingBody.angle, -0.25, 0.25) * 49,
      });
      // In a direct pickup the 3D pet is already at the pointer. Translate both
      // interpolation samples together, including the tick that consumes the
      // drop. The free-motion speed limit must not pull it back across the screen.
      if (held && input.pointerDriven) {
        follow = carrier(raw.point);
        if (current)
          current = {
            ...current,
            ...frameAt(raw.point, current.n, side(current.d, current.n), current.scale),
          };
      }
      follow ??= carrier(raw.point);
      const { point, velocity } = follow(raw.point);
      // On transfer between a back hold and a hanging grip, the
      // support normal reverses but the muzzle still faces forward.
      // Track the continuous body axis independently of that sign.
      if (
        current &&
        (held || current.route.state === 'held') &&
        current.n.x * raw.n.x + current.n.y * raw.n.y < -0.05
      )
        polarity *= -1;
      const target = rotation(scale(raw.n, polarity));
      orientation ??= target;
      const error = angleBetween(orientation, target);
      const change = config.MAX_ANGULAR_ACCEL * STEP;
      const stoppingRate = Math.sqrt(2 * config.MAX_ANGULAR_ACCEL * Math.abs(error));
      const limit = Math.min(config.MAX_SPIN, Math.max(change, stoppingRate - change));
      const wanted = clamp(error / STEP, -limit, limit);
      spin += clamp(wanted - spin, -change, change);
      if (spin * error > 0 && Math.abs(spin * STEP) <= Math.abs(error)) {
        orientation = slerp(orientation, target, (spin * STEP) / error);
      } else {
        // Residual momentum on a command reversal must brake first.
        const axis = vector(orientation);
        orientation = quat(Math.atan2(axis.y, axis.x) + spin * STEP);
      }
      const n = scale(vector(orientation), polarity);
      const frame = frameAt(point, n, side(raw.d, raw.n), size);
      const mismatch =
        length(difference(point, raw.point)) >= 0.25 ||
        Math.abs(angleBetween(orientation, target)) >= SUPPORT_ANGLE;
      const support = supportFor(v);
      swayForce = held ? clamp(-velocity.x * 0.003, -2, 2) : 0;
      const pose = raw.rig.view;
      // Ordinary corners rotate with the support. On a direct handoff
      // between opposite normals, ease the missing half-turn through a
      // frontal glance. Retracing a partial transfer never adds a spin.
      const inverted = polarity === -1 ? 1 : 0;
      inversion += clamp(inverted - inversion, -STEP / 1.5, STEP / 1.5);
      const transferRoll = Math.PI * (inversion * inversion * (3 - 2 * inversion) - inverted);
      const forward = -side(frame.d, n) * Math.cos(transferRoll);
      const lateral = pose.yaw * forward;
      const vertical = -pose.pitch;
      const lean = frame.d.x * frame.d.y * 0.45 + pose.curl * 0.17 * forward;
      const tilt = roll(clamp(lean + (intent.accent?.tilt || 0) * forward + 0.075 * spin, -0.41, 0.41));
      const lag = clamp(spin * 0.06 + velocity.x * 0.00015, -0.19, 0.19);
      const view = {
        ...pose,
        roll: tilt,
        transferRoll,
        bearing: bearing(lateral),
        elevation: elevation(vertical),
        eyeLead: (pose.eyeLead || 0) * forward,
        hatLag: hat(-lag - tilt * 0.08),
        scarfLag: scarf(-lag + n.x * 0.09),
        furLag: fur(lag + (intent.accent?.sway || 0) * 0.006 + swingBody.angle * 0.12),
      };
      const body = projectRig(raw, frame, view, current, 1, true);
      const grips = body.limbs.filter(l => l.planted).length;
      const acquiring = mismatch || (grips < 3 && !held && v.state !== 'fall');
      const state =
        acquiring && !['held', 'fall'].includes(v.state)
          ? 'TRANSITION'
          : pose.curl > 0.82 && walking
            ? 'CURLED_REST'
            : support;
      const animation = {
        ...frame,
        rig: body,
        spin,
        orientation,
        polarity,
        speed,
        acquiring,
        velocity,
        intent,
        gait,
        support: state,
        worldUp: Math.cos(faceFrame(view, frame.d, n).angle) >= Math.cos(config.MAX_HEAD_TILT),
        grips,
        route: v,
        time,
      };
      previous = current;
      current = animation;
      return current;
    }
    function sample(alpha) {
      if (!previous || alpha >= 1) return current;
      const q = slerp(previous.orientation, current.orientation, alpha);
      const frame = frameAt(
        blend(previous.point, current.point, alpha),
        scale(vector(q), current.polarity),
        side(current.d, current.n),
        previous.scale + (current.scale - previous.scale) * alpha
      );
      const view = { ...current.rig.view };
      for (const key of ['roll', 'bearing', 'elevation', 'hatLag', 'scarfLag', 'furLag']) {
        const value = vector(slerp(quat(previous.rig.view[key]), quat(view[key]), alpha));
        view[key] = Math.atan2(value.y, value.x);
      }
      // Interpolate the rendered axis, not the raw normal sign. A
      // handoff may occur between the two samples of one display frame.
      const start = faceFrame(previous.rig.view, previous.d, previous.n).angle;
      const end = faceFrame(current.rig.view, current.d, current.n).angle;
      const head = slerp(quat(start), quat(end), alpha);
      view.transferRoll = angleBetween(quat(Math.atan2(frame.n.x, -frame.n.y) + view.roll), head);
      return {
        ...current,
        ...frame,
        orientation: q,
        rig: projectRig(current, frame, view, previous, alpha),
        worldUp: vector(head).x >= Math.cos(config.MAX_HEAD_TILT),
      };
    }
    function advance(seconds, context = {}) {
      input = context;
      accumulator += Number.isFinite(seconds) ? clamp(seconds, 0, 1) : 0;
      while (accumulator >= STEP - 1e-10) {
        oneStep();
        accumulator -= STEP;
      }
      return sample(clamp(accumulator / STEP, 0, 1));
    }
    return {
      advance,
      hold,
      release,
      signal(type, p) {
        expression.signal(type);
        mind.signal(type, p);
      },
      adopt(next) {
        expression = behavior.createExpression(random);
        mind = behavior.createBehavior({ random, save: next });
      },
      snapshot: () => current,
      checkpoint() {
        const support = route.checkpoint();
        return support && current ? { support, behavior: mind.checkpoint() } : null;
      },
      restore(checkpoint, obstacles = []) {
        if (!checkpoint) return;
        if (route.restore(checkpoint.support, obstacles)) follow = carrier(route.snapshot().point);
        mind.restore(checkpoint.behavior);
      },
      setArea(next, nextDisplay) {
        route.setArea(next, nextDisplay);
        const p = current?.point;
        if (
          !p ||
          (p.x >= next.x &&
            p.y >= next.y &&
            p.x <= next.x + next.width &&
            p.y <= next.y + next.height &&
            length(difference(current.route.point, route.snapshot().point)) < 0.25)
        )
          return;
        // A removed part of the desktop cannot be crossed by the normal
        // acceleration-limited carrier. Drop both old interpolation frames.
        rig.reset();
        follow = undefined;
        previous = current = orientation = undefined;
        spin = 0;
        accumulator = STEP;
      },
      setBranches: route.setBranches,
    };
  }

  const api = {
    createWorld,
    faceFrame,
    quat,
    angleBetween,
    slerp,
    rotateToward,
    STEP,
    pendulum,
    swing,
    neck,
    stepNeck,
    fall,
    drag,
    gripImpulse,
    nearestGrip,
  };
  if (typeof module === 'object') module.exports = api;
  else globalThis.SlothPhysics = api;
})();
