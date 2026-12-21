// Copyright (c) 2026 sapkan. All rights reserved.
(() => {
  const config = typeof module === 'object' ? require('./config') : globalThis.SlothConfig;
  const { DEFAULT_CLIP_POSES: defaults } = config;
  const vector = value => (Array.isArray(value) ? { x: value[0], y: value[1] } : value);
  const finite = value => value && Number.isFinite(value.x) && Number.isFinite(value.y);
  const unit = value => finite(value) && Math.abs(Math.hypot(value.x, value.y) - 1) < 1e-5;

  function clipPose(clip = {}) {
    const fallback =
      clip.name === 'climb_wall'
        ? defaults.wall
        : clip.name?.startsWith('hang_')
          ? defaults.hang
          : defaults.walk;
    let b = vector(clip.rendered_back ?? fallback.rendered_back);
    let f = vector(clip.rendered_forward ?? fallback.rendered_forward);
    if (!unit(b) || !unit(f) || Math.abs(b.x * f.x + b.y * f.y) > 1e-5) {
      b = vector(fallback.rendered_back);
      f = vector(fallback.rendered_forward);
    }
    const contact = vector(clip.contact);
    return {
      rendered_back: b,
      rendered_forward: f,
      contact: finite(contact)
        ? contact
        : {
            x: (clip.width || 0) * fallback.contact[0],
            y: (clip.height || 0) * fallback.contact[1],
          },
    };
  }

  function poseFor(n, d, clip) {
    n = vector(n);
    d = vector(d);
    const { rendered_back: b, rendered_forward: f, contact } = clipPose(clip);
    const a = n.x * b.x + d.x * f.x;
    const c = n.x * b.y + d.x * f.y;
    const yx = n.y * b.x + d.y * f.x;
    const yy = n.y * b.y + d.y * f.y;
    return [
      [a, c, -a * contact.x - c * contact.y],
      [yx, yy, -yx * contact.x - yy * contact.y],
    ].map(row => row.map(value => value || 0));
  }

  function rotate(vector, angle) {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    return { x: vector.x * cos - vector.y * sin, y: vector.x * sin + vector.y * cos };
  }

  const api = { poseFor, clipPose, rotate };
  if (typeof module === 'object') module.exports = api;
  else globalThis.SlothPose = api;
})();
