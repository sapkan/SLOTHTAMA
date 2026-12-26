// Copyright (c) 2026 sapkan. All rights reserved.
(() => {
  'use strict';

  const HOUR = 3600000;
  const RECOVERY = 60000;
  const colors = [
    { name: 'Original', value: '#c39265', unlock: 0 },
    { name: 'Sage', value: '#739778', unlock: 0 },
    { name: 'Ocean', value: '#487b9b', unlock: 0 },
    { name: 'Rose', value: '#c67874', unlock: 3 },
    { name: 'Mulberry', value: '#79597f', unlock: 10 },
    { name: 'Honey', value: '#d59936', unlock: 24 },
  ];
  const tools = {
    brush: { label: 'Brush', prompt: 'Brush away a leaf', done: 'All brushed out.' },
    cloth: { label: 'Washcloth', prompt: 'Wipe away a spot', done: 'Clean and cozy.' },
    water: { label: 'Water', prompt: 'Offer a sip', done: 'That hit the spot.' },
    medicine: { label: 'Medicine', prompt: 'Give medicine', done: 'Resting now. Thank you.' },
  };
  // Only active, unlocked desktop time can create a care opportunity.
  // There is room for one at a time. The sloth handles it after a rest.
  const INTERVAL_SECONDS = 12 * 3600;
  const SELF_CARE_MS = 4 * HOUR;
  const rotation = ['brush', 'water', 'cloth', 'water', 'brush', 'water', 'cloth', 'medicine'];

  function clean(value, max) {
    return Number.isFinite(value) ? Math.max(0, Math.min(max, value)) : 0;
  }
  function normalize(data, updatedAt = 0) {
    const timestamp = value => Math.floor(clean(value, Number.MAX_SAFE_INTEGER));
    // Older profiles could carry eight chores at once. Keep at most one
    // opportunity and its original age, without losing bond or recovery.
    const legacy = data && !Object.hasOwn(data, 'moment');
    const moment = legacy
      ? clean(data.strain, 1) === 1
        ? 'medicine'
        : clean(data.spots, 3) >= 1
          ? 'cloth'
          : clean(data.leaves, 3) >= 1
            ? 'brush'
            : clean(data.thirst, 100) >= 25
              ? 'water'
              : null
      : typeof data?.moment === 'string' && Object.hasOwn(tools, data.moment)
        ? data.moment
        : null;
    return {
      moment,
      settleAt: moment ? timestamp(legacy ? updatedAt + SELF_CARE_MS : data.settleAt) : 0,
      activeSeconds: clean(data?.activeSeconds, INTERVAL_SECONDS) % INTERVAL_SECONDS,
      phase: Math.floor(clean(data?.phase, rotation.length - 1)),
      recoveringUntil: timestamp(data?.recoveringUntil),
      bond: Math.floor(clean(data?.bond, 1000000)),
    };
  }

  function advance(w, now) {
    if (now >= w.recoveringUntil) w.recoveringUntil = 0;
    if (w.moment && now >= w.settleAt) {
      w.moment = null;
      w.settleAt = 0;
    }
  }

  function presence(w, seconds, now) {
    if (!Number.isFinite(seconds) || seconds <= 0) return;
    w.activeSeconds += seconds;
    const count = Math.floor(w.activeSeconds / INTERVAL_SECONDS);
    if (!count) return;
    w.activeSeconds %= INTERVAL_SECONDS;
    w.phase = (w.phase + count) % rotation.length;
    w.moment = rotation[(w.phase + rotation.length - 1) % rotation.length];
    w.settleAt = now + SELF_CARE_MS;
  }

  function needs(w) {
    return {
      brush: Number(w.moment === 'brush'),
      cloth: Number(w.moment === 'cloth'),
      water: Number(w.moment === 'water'),
      medicine: Number(w.moment === 'medicine'),
    };
  }
  function connect(w) {
    w.bond = Math.min(1000000, w.bond + 1);
  }
  function tend(w, tool, now) {
    if (!Object.hasOwn(tools, tool) || w.moment !== tool)
      throw new Error('That tool is not needed right now.');
    w.moment = null;
    w.settleAt = 0;
    if (tool === 'medicine') w.recoveringUntil = now + RECOVERY;
    connect(w);
  }
  const api = {
    colors,
    furs: ['Natural', 'Honey', 'Ash', 'Cocoa', 'Cinnamon'],
    rooms: ['Glade', 'Seaside', 'Sunset', 'Starlight'],
    tools,
    normalize,
    advance,
    presence,
    needs,
    tend,
    connect,
    RECOVERY,
    INTERVAL_SECONDS,
    SELF_CARE_MS,
  };
  if (typeof module === 'object') module.exports = api;
  else globalThis.SlothWellness = api;
})();
