// Copyright (c) 2026 sapkan. All rights reserved.
(() => {
  'use strict';

  const defaults = Object.freeze({
    REVEAL_RADIUS_PX: 140,
    HIDE_RADIUS_PX: 190,
    DWELL_MS: 100,
    GRACE_MS: 900,
    FADE_MS: 200,
    TOUCH_IDLE_MS: 8000,
  });
  const clamp = (n, min, max) => Math.max(min, Math.min(n, max));
  const number = (value, fallback) => (Number.isFinite(value) ? value : fallback);
  const padding = 14;

  // Does the ray from the bubble through the pointer intersect this padded
  // control at or beyond the pointer? This includes both the control and
  // the diagonal path to it, without opening a large rectangular dead zone.
  function inCorridor(center, point, rect) {
    if (!rect || rect.width <= 0 || rect.height <= 0) return false;
    let enter = 1;
    let leave = Infinity;
    for (const axis of ['x', 'y']) {
      const delta = point[axis] - center[axis];
      const start = rect[axis] - center[axis] - padding;
      const end = start + rect[axis === 'x' ? 'width' : 'height'] + 2 * padding;
      if (delta === 0) {
        if (start > 0 || end < 0) return false;
        continue;
      }
      const first = start / delta;
      const last = end / delta;
      enter = Math.max(enter, Math.min(first, last));
      leave = Math.min(leave, Math.max(first, last));
      if (leave < enter) return false;
    }
    return true;
  }

  function createReveal() {
    let state = 'HIDDEN';
    let deadline = Infinity;
    let touchUntil = Infinity;
    let suppressed = false;
    let explicitlyClosed = false;
    let near = false;
    let revealRadius = defaults.REVEAL_RADIUS_PX;
    let hideRadius = defaults.HIDE_RADIUS_PX;

    function snapshot() {
      const shown = state !== 'HIDDEN' && state !== 'HIDING';
      return { state, shown, interactive: shown, near, revealRadius, hideRadius };
    }

    function enter(next, until = Infinity) {
      state = next;
      deadline = until;
      return snapshot();
    }

    function update(now, event) {
      const { point, center, rects = [], touch, command, blurred } = event;
      const short = Math.min(number(event.width, 900), number(event.height, 900));
      const scale = Math.sqrt(Math.max(1, short) / 900);
      revealRadius = clamp(Math.round(number(event.radius, defaults.REVEAL_RADIUS_PX) * scale), 100, 220);
      const gap = defaults.HIDE_RADIUS_PX - defaults.REVEAL_RADIUS_PX;
      hideRadius = Math.max(revealRadius + 10, number(event.hideRadius, revealRadius + gap));
      const grace = Math.max(0, number(event.graceMs, defaults.GRACE_MS));
      // Reduced motion still fades. The renderer omits the transform.
      const fade = Math.max(0, number(event.fadeMs, defaults.FADE_MS));
      const mouse = point && center && !touch && !blurred;
      const distance2 = mouse ? (point.x - center.x) ** 2 + (point.y - center.y) ** 2 : Infinity;
      near = distance2 <= revealRadius ** 2;
      if (!near && !event.focused) suppressed = false;

      if (state === 'HIDING' && now >= deadline) enter('HIDDEN');
      if (state === 'REVEALING' && now >= deadline) enter('VISIBLE');
      const explicit = command === 'focus' || command === 'show' || command === 'toggle';
      if (command === 'escape' || command === 'hide') {
        explicitlyClosed = true;
        touchUntil = Infinity;
        if (state !== 'HIDDEN' && state !== 'HIDING') return enter('HIDING', now + fade);
        return snapshot();
      }
      if (explicit) explicitlyClosed = false;
      if (explicitlyClosed) return snapshot();

      if (event.always || event.pinned) return enter('PINNED');
      if (state === 'PINNED') enter('VISIBLE');

      const visible = state !== 'HIDDEN' && state !== 'HIDING';
      const dismiss = command === 'outside' || (command === 'toggle' && visible);
      const locked = event.editing || event.dragging || event.dialog;
      if (dismiss && !locked) {
        suppressed = near || Boolean(event.focused);
        touchUntil = Infinity;
        if (visible) return enter('HIDING', now + fade);
        if (state === 'HIDDEN') deadline = Infinity;
        return snapshot();
      }

      if (explicit) suppressed = false;
      const engaged = locked || (!blurred && event.focused && !suppressed);
      if (!touch || blurred) touchUntil = Infinity;
      else if (explicit || engaged || (visible && touchUntil === Infinity)) {
        touchUntil = now + defaults.TOUCH_IDLE_MS;
      }

      // Only an explicit action or active keyboard/edit session opens the dock.
      // Pointer movement over other applications cannot capture their tabs.
      if (!visible) {
        if (!explicit && !engaged) {
          if (state === 'HIDDEN') deadline = Infinity;
          return snapshot();
        }
        return enter('REVEALING', now + fade);
      }

      const inside =
        distance2 <= hideRadius ** 2 || (mouse && rects.some(rect => inCorridor(center, point, rect)));
      if (explicit || engaged || inside || (touch && !blurred && now < touchUntil)) {
        if (state === 'REVEALING') return snapshot();
        return enter('VISIBLE', engaged ? Infinity : touchUntil);
      }
      if (touch && !blurred && now >= touchUntil) return enter('HIDING', now + fade);
      if (state !== 'GRACE') enter('GRACE', now + grace);
      return now >= deadline ? enter('HIDING', now + fade) : snapshot();
    }

    return { update, nextAt: () => deadline, snapshot };
  }

  const api = { createReveal, defaults };
  if (typeof module === 'object') module.exports = api;
  else globalThis.SlothReveal = api;
})();
