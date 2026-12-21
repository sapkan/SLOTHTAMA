// Copyright (c) 2026 sapkan. All rights reserved.
(() => {
  const config = typeof module === 'object' ? require('./config') : globalThis.SlothConfig;
  const { FLOOR_CROSS_SECONDS, WALL_CROSS_SECONDS, CEILING_CROSS_SECONDS, BODY_THICKNESS } = config;
  const UP = Object.freeze({ x: 0, y: -1 });
  const DOWN = Object.freeze({ x: 0, y: 1 });
  const LEFT = Object.freeze({ x: -1, y: 0 });
  const RIGHT = Object.freeze({ x: 1, y: 0 });
  const clamp = (value, lo, hi) => Math.min(hi, Math.max(lo, value));

  function surface(id, start, end, n, seconds, kind = 'branch') {
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const length = Math.hypot(dx, dy);
    const d = length ? { x: dx / length, y: dy / length } : { x: 0, y: 0 };
    return {
      id,
      start,
      end,
      n,
      d,
      kind,
      length,
      speed: length / seconds,
      point(distance) {
        const s = clamp(distance, 0, length);
        return { x: start.x + d.x * s, y: start.y + d.y * s };
      },
      project(point) {
        return clamp((point.x - start.x) * d.x + (point.y - start.y) * d.y, 0, length);
      },
    };
  }

  function perimeter({ x, y, width, height }) {
    const bl = { x, y: y + height };
    const br = { x: x + width, y: y + height };
    const tr = { x: x + width, y };
    const tl = { x, y };
    return [
      surface('floor', bl, br, UP, FLOOR_CROSS_SECONDS, 'floor'),
      surface('right', br, tr, LEFT, WALL_CROSS_SECONDS, 'wall'),
      surface('ceiling', tr, tl, DOWN, CEILING_CROSS_SECONDS, 'ceiling'),
      surface('left', tl, bl, RIGHT, WALL_CROSS_SECONDS, 'wall'),
    ].filter(segment => segment.length > 0);
  }

  function windowSurfaces(window, area, thickness = BODY_THICKNESS) {
    const topClearance = typeof thickness === 'number' ? thickness : thickness.top;
    const sideClearance = typeof thickness === 'number' ? thickness : thickness.side;
    const left = window.x;
    const right = left + window.width;
    const top = window.y;
    const bottom = Math.min(window.y + window.height, area.y + area.height);
    const clipLeft = Math.max(left, area.x);
    const clipRight = Math.min(right, area.x + area.width);
    if (top - area.y < topClearance || top >= bottom || clipLeft >= clipRight) return [];
    const tl = { x: clipLeft, y: top };
    const tr = { x: clipRight, y: top };
    const arch = [];
    if (left - area.x >= sideClearance) {
      arch.push(
        surface(
          'window-left',
          { x: left, y: bottom },
          tl,
          LEFT,
          (WALL_CROSS_SECONDS * (bottom - top)) / area.height,
          'wall'
        )
      );
    }
    arch.push(
      surface(
        'window-top',
        tl,
        tr,
        UP,
        (FLOOR_CROSS_SECONDS * (clipRight - clipLeft)) / area.width,
        'window-top'
      )
    );
    if (area.x + area.width - right >= sideClearance) {
      arch.push(
        surface(
          'window-right',
          tr,
          { x: right, y: bottom },
          RIGHT,
          (WALL_CROSS_SECONDS * (bottom - top)) / area.height,
          'wall'
        )
      );
    }
    return arch;
  }

  function fromPlaced(descriptors = []) {
    const used = new Set(['floor', 'right', 'ceiling', 'left']);
    return descriptors.flatMap(item => {
      if (!item?.id || used.has(item.id)) return [];
      const { id, start, end } = item;
      if (![start?.x, start?.y, end?.x, end?.y].every(Number.isFinite)) return [];
      const length = Math.hypot(end.x - start.x, end.y - start.y);
      if (!length) return [];
      used.add(id);
      return [
        surface(
          id,
          start,
          end,
          { x: (start.y - end.y) / length, y: (end.x - start.x) / length },
          Math.max(2, length / 11)
        ),
      ];
    });
  }

  function overlap(rect, bounds) {
    return (
      Math.max(0, Math.min(rect.x + rect.width, bounds.x + bounds.width) - Math.max(rect.x, bounds.x)) *
      Math.max(0, Math.min(rect.y + rect.height, bounds.y + bounds.height) - Math.max(rect.y, bounds.y))
    );
  }

  function fullscreenLike(rect, display, area) {
    return (
      overlap(rect, display) >= display.width * display.height * 0.9 ||
      (rect.x <= area.x &&
        rect.y <= area.y &&
        rect.x + rect.width >= area.x + area.width &&
        rect.y + rect.height >= area.y + area.height)
    );
  }

  function selectTarget(obstacles, display) {
    return (
      obstacles
        .filter(
          rect =>
            rect &&
            rect.visible !== false &&
            !rect.minimized &&
            !rect.overlay &&
            !rect.system &&
            rect.width >= 200 &&
            rect.height >= 120 &&
            rect.x + rect.width / 2 >= display.x &&
            rect.x + rect.width / 2 < display.x + display.width &&
            rect.y + rect.height / 2 >= display.y &&
            rect.y + rect.height / 2 < display.y + display.height
        )
        .sort(
          (a, b) =>
            Number(Boolean(b.foreground)) - Number(Boolean(a.foreground)) ||
            b.width * b.height - a.width * a.height
        )[0] || null
    );
  }

  function dropX(top, x) {
    const inset = top.length * 0.15;
    return clamp(x, top.start.x + inset, top.end.x - inset);
  }

  const api = {
    UP,
    DOWN,
    LEFT,
    RIGHT,
    surface,
    perimeter,
    windowSurfaces,
    fromPlaced,
    fullscreenLike,
    selectTarget,
    dropX,
  };
  if (typeof module === 'object') module.exports = api;
  else globalThis.SlothSurfaces = api;
})();
