// Copyright (c) 2026 sapkan. All rights reserved.
(() => {
  'use strict';

  const GRAVITY = 650; // CSS px/s²
  const MAX_SPEED = 420;
  const FRICTION = 0.48;
  const RESTITUTION = 0.34;
  const BOUNCE_SPEED = 70;
  const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

  // Fixed-step accessory solver. The shop supplies the rotated bounds and the
  // solid top edge of each mount. Light patches have no collision geometry.
  function createItemPhysics() {
    let bodies = new Map();
    let loose = [];
    let mounts = [];
    let awake = false;
    let heldId;

    function railFrom(body) {
      const spec = body.railSpec;
      if (!spec) return undefined;
      return {
        left: body.x - spec.half * spec.cos - spec.offset * spec.sin,
        right: body.x + spec.half * spec.cos - spec.offset * spec.sin,
        top: body.y - spec.half * spec.sin + spec.offset * spec.cos,
        slope: Math.tan(spec.radians),
      };
    }

    function reset(descriptors) {
      const next = new Map();
      for (const item of descriptors) {
        const old = bodies.get(item.id);
        // Keep settled objects in place when a different item changes.
        // A save that only records the drop point must not erase a throw.
        const nearby = old && old.itemId === item.itemId && Math.hypot(old.x - item.x, old.y - item.y) < 4;
        const body =
          old && old.key === item.key
            ? old
            : nearby
              ? { ...item, x: old.x, y: old.y, vx: old.vx, vy: old.vy, held: old.held }
              : { ...item, vx: 0, vy: 0 };
        if (body.railSpec) body.rail = railFrom(body);
        next.set(item.id, body);
      }
      bodies = next;
      if (heldId && !bodies.has(heldId)) heldId = undefined;
      loose = [...bodies.values()].filter(b => !b.fixed);
      mounts = [...bodies.values()].filter(b => b.rail);
      awake = loose.length > 0;
    }

    function hold(id) {
      const body = bodies.get(id);
      if (!body) return;
      heldId = id;
      body.held = true;
      body.vx = 0;
      body.vy = 0;
      awake = true;
    }

    function moveHeld(id, x, y, dt) {
      const body = bodies.get(id);
      if (!body || heldId !== id || !Number.isFinite(dt) || dt <= 0) return;
      body.vx = clamp((x - body.x) / dt, -MAX_SPEED, MAX_SPEED);
      body.vy = clamp((y - body.y) / dt, -MAX_SPEED, MAX_SPEED);
      body.x = x;
      body.y = y;
      if (body.railSpec) body.rail = railFrom(body);
      awake = true;
    }

    function release(id) {
      const body = bodies.get(id);
      if (body) body.held = false;
      if (heldId === id) heldId = undefined;
      awake = true;
    }

    function step(dt, area) {
      if (!awake || !Number.isFinite(dt) || dt <= 0) return false;
      const gravity = GRAVITY * dt;
      // Resolve the lower body first so gravity propagates through stacks
      // in a single pass, independent of creation order.
      loose.sort((a, b) => b.y - a.y);
      awake = false;
      for (const mount of mounts) {
        if (mount.railSpec) mount.rail = railFrom(mount);
      }
      for (let i = 0; i < loose.length; i++) {
        const b = loose[i];
        if (b.held || b.id === heldId) {
          awake = true;
          continue;
        }
        const min = area.x + b.hw;
        const max = area.x + area.width - b.hw;
        let x = clamp(b.x + b.vx * dt, min, max);
        // A sliding object can strike the side of a stack. Stop its leading
        // edge at the wall of the stack instead of lifting it onto the top.
        if (b.vx) {
          for (const other of loose) {
            if (b === other || Math.abs(b.y - other.y) >= b.hh + other.hh) continue;
            const span = b.hw + other.hw;
            if (b.x <= other.x - span) x = Math.min(x, other.x - span);
            if (b.x >= other.x + span) x = Math.max(x, other.x + span);
          }
          if (x !== b.x + b.vx * dt) b.vx = 0;
        }
        if (x === min || x === max) b.vx = 0;
        let support = area.y + area.height;
        let slope = 0;
        for (const { rail } of mounts) {
          if (x < rail.left || x > rail.right) continue;
          const y = rail.top + (x - rail.left) * rail.slope;
          if (b.y <= y && y < support && y >= area.y + b.hh * 2) {
            support = y;
            slope = rail.slope;
          }
        }
        for (let j = 0; j < i; j++) {
          const lower = loose[j];
          if (Math.abs(x - lower.x) >= b.hw + lower.hw) continue;
          const y = lower.y - lower.hh;
          if (y < support && y >= area.y + b.hh * 2) {
            support = y;
            slope = 0;
          }
        }
        b.vy = Math.min(MAX_SPEED, b.vy + gravity);
        const y = b.y + b.vy * dt;
        // Horizontal velocity along an incline changes the height of contact.
        // Retain contact down a slope while the feet remain on the same rail.
        const gap = support - (y + b.hh);
        if (gap <= 1e-6 + Math.max(0, (x - b.x) * slope)) {
          const impulse = gravity / (1 + slope * slope);
          const velocity = b.vx + slope * impulse;
          const speed = Math.max(0, Math.abs(velocity) - FRICTION * impulse);
          b.vx = Math.sign(velocity) * Math.min(MAX_SPEED, speed);
          if ((x <= min && b.vx < 0) || (x >= max && b.vx > 0)) b.vx = 0;
          if (b.vy > BOUNCE_SPEED) {
            b.vy = -b.vy * RESTITUTION;
            b.y = support - b.hh;
          } else {
            b.vy = 0;
            b.y = support - b.hh;
          }
        } else {
          b.y = y;
        }
        b.x = x;
        if (b.railSpec) b.rail = railFrom(b);
        awake ||= b.vx !== 0 || b.vy !== 0;
      }
      return true;
    }

    return { reset, step, get: id => bodies.get(id), hold, moveHeld, release };
  }

  const api = { createItemPhysics };
  if (typeof module === 'object') module.exports = api;
  else globalThis.SlothItemPhysics = api;
})();
