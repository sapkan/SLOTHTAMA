(() => {
  const config = typeof module === 'object' ? require('./config') : globalThis.SlothConfig;
  const STEP = config.PHYSICS_STEP;
  const PENDULUM_LENGTH = 38;
  const PENDULUM_GRAVITY = 570;
  const NECK_SEGMENT_LENGTH = 9;
  const NECK_CONSTRAINT_PASSES = 6;
  const DRAG_RESPONSE = .14;
  const DRAG_SPEED_LIMIT = 1400;
  const RELEASE_PHASE = .65;
  const HAND_PHASES = [[0, 1], [.5, -1]];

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
      point.x += (x - point.oldX) * .87 + down.x * 90 * STEP ** 2;
      point.y += (y - point.oldY) * .87 + down.y * 90 * STEP ** 2;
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
        const correctionX = distance ? dx * stretch / distance : stretch;
        const correctionY = distance ? dy * stretch / distance : 0;
        const weight = index === 1 ? 1 : .5;
        b.x -= correctionX * weight;
        b.y -= correctionY * weight;
        if (index > 1) {
          a.x += correctionX * .5;
          a.y += correctionY * .5;
        }
      }
    }
  }

  function fall(body, height, floor, dt = STEP) {
    body.vy += height * 1.65 * dt;
    body.x += body.vx * dt;
    body.y += body.vy * dt;
    if (body.y < floor) return false;
    body.y = floor;
    if (body.vy > 50) {
      body.vy *= -.13;
      body.vx *= .25;
      return false;
    }
    body.vx = 0;
    body.vy = 0;
    return true;
  }

  function drag(grab, anchor, pointer, sway, dt = STEP) {
    const vx = (pointer.x - anchor.x) / dt;
    const vy = (pointer.y - anchor.y) / dt;
    const response = 1 - (1 - DRAG_RESPONSE) ** (dt / STEP);
    grab.vx += (vx - grab.vx) * response;
    grab.vy += (vy - grab.vy) * response;
    const swingSpeed = Math.max(-DRAG_SPEED_LIMIT, Math.min(DRAG_SPEED_LIMIT, vx));
    swing(sway, -.028 * swingSpeed, 1.8, dt);
    return { x: pointer.x, y: pointer.y };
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
      sway.velocity += sign * (.34 * releases - .21 * grips);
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

  const api = { STEP, pendulum, swing, neck, stepNeck, fall,
    drag, gripImpulse, nearestGrip,
  };
  if (typeof module === 'object') module.exports = api;
  else globalThis.SlothPhysics = api;
})();
