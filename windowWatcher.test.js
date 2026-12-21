// Copyright (c) 2026 sapkan. All rights reserved.
const test = require('node:test');
const assert = require('node:assert/strict');
const { localWindows } = require('./windowWatcher');

test('watcher normalizes pixel bounds before translating and strips excluded windows', () => {
  const raw = {
    id: 1,
    bounds: { x: 2500, y: 250, width: 800, height: 400 },
    owner: { processId: 5 },
    foreground: true,
  };
  const output = localWindows(
    [
      { ...raw, owner: { processId: 7 } },
      { ...raw, minimized: true },
      { ...raw, title: 'Taskbar' },
      { ...raw, visible: false },
      raw,
    ],
    { x: 1000, y: 0 },
    r => ({
      x: r.x / 2,
      y: r.y / 2,
      width: r.width / 2,
      height: r.height / 2,
    }),
    7
  );
  assert.deepEqual(output, [
    { id: '1', x: 250, y: 125, width: 400, height: 200, foreground: true, visible: true },
  ]);
});
