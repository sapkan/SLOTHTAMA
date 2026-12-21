// Copyright (c) 2026 sapkan. All rights reserved.
const test = require('node:test');
const assert = require('node:assert/strict');
const { MAX_REGIONS } = require('./config');
const { layoutFor, windowBoundsFor, clipRegions } = require('./display');

const display = {
  id: 43,
  scaleFactor: 2,
  bounds: { x: -1440, y: -300, width: 1440, height: 900 },
  workArea: { x: -1428, y: -280, width: 1428, height: 840 },
};

test('layout uses content origin and intersects work area', () => {
  const contentBounds = { x: -1430, y: -275, width: 1420, height: 880 };
  assert.deepEqual(layoutFor(display, contentBounds, true), {
    active: true,
    displayId: '43',
    scaleFactor: 2,
    area: { x: 2, y: 0, width: 1418, height: 835 },
  });
});

test('only X11 needs the overscan column', () => {
  assert.deepEqual(windowBoundsFor(display, false), display.bounds);
  assert.deepEqual(windowBoundsFor(display, true), { ...display.bounds, width: 1441 });
  assert.equal(display.bounds.width, 1440);
});

test('clips shape rectangles to local bounds and rounds outward', () => {
  const contentBounds = { x: -100, y: 60, width: 100, height: 60 };
  const regions = [
    { x: -10.2, y: -2.1, width: 30.3, height: 18.7 },
    { x: 88.4, y: 41.1, width: 100, height: 30 },
    { x: 100, y: 20, width: 2, height: 2 },
    { x: 10, y: 10, width: -2, height: 5 },
    { x: 10, y: 10, width: 2, height: Infinity },
    null,
  ];
  assert.deepEqual(clipRegions(regions, contentBounds), [
    { x: 0, y: 0, width: 21, height: 17 },
    { x: 88, y: 41, width: 12, height: 19 },
  ]);
});

test('caps the number of native regions', () => {
  const region = { x: 0, y: 0, width: 1, height: 1 };
  assert.equal(clipRegions(Array(MAX_REGIONS + 1).fill(region), region).length, MAX_REGIONS);
});
