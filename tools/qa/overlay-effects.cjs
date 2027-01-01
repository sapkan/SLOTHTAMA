// Copyright (c) 2026 sapkan. All rights reserved.
// Test the installed renderer with actual pointer events through Chromium.
// This checks app hit testing, not delivery to a separate native window.
const assert = require('node:assert/strict');
const { setTimeout: delay } = require('node:timers/promises');

module.exports = async function verifyEffects(page) {
  await page.waitForFunction(() => window.SlothyPlayable?.isReady() && SlothyPlayable.grab({ x: 0, y: 0 }));
  await page.evaluate(() => {
    const paint = SlothyPlayable.paint;
    SlothyPlayable.paint = function (...args) {
      const bounds = paint.apply(this, args);
      const [, , options, , frame, drag] = args;
      const center = this.grab({ x: 0, y: 0 })?.offset;
      if (center && bounds) {
        window.overlaySample = {
          center,
          area: options.clipArea,
          footprint: options.paintRegion,
          lights: options.lightRegion,
          kind: options.kind,
          held: !!drag?.dragging,
          corners: bounds.map(point => frame.toWorld(point)),
        };
      }
      return bounds;
    };
  });
  await page.waitForFunction(() => window.overlaySample?.kind === 'floor');
  const corner = await page.evaluate(() => {
    const ctx = document.querySelector('body > canvas').getContext('2d');
    const { corners, area } = window.overlaySample;
    return corners.some(
      p =>
        p.x >= 0 &&
        p.x < innerWidth &&
        p.y >= 0 &&
        p.y < innerHeight &&
        ctx.getImageData(p.x * area.rx, p.y * area.ry, 1, 1).data[3] === 0 &&
        !SlothyPlayable.hit(p)
    );
  });
  assert.ok(corner, 'clear corners of an unadorned pet must pass through clicks');
  const change = async action => {
    const result = await page.evaluate(action => petHost.dispatch(action), action);
    assert.ok(result.ok, result.error);
  };
  const start = await page.evaluate(() => window.overlaySample.area);
  async function drag(ceiling) {
    const body = await page.evaluate(() => {
      const { center } = window.overlaySample;
      return [0, -6, 6, 12, -12]
        .map(dy => ({ x: center.x, y: center.y + dy }))
        .find(p => SlothyPlayable.hit(p));
    });
    assert.ok(body, 'a visible 3D torso is grabbable');
    // Keep the shaped X11 window away from the native cursor parked at
    // the middle of the display. It can cancel a separate CDP pointer.
    const x = start.x + start.width * (ceiling ? 0.72 : 0.3);
    const y = start.y + (ceiling ? 12 : start.height - 16);
    await page.mouse.move(body.x, body.y);
    await page.mouse.down();
    try {
      await page.mouse.move(x, start.y + start.height / 2, { steps: 5 });
      await page.waitForFunction(() => window.overlaySample.held);
      assert.equal(
        await page.evaluate(() => window.overlaySample.lights),
        undefined,
        'decorations while held'
      );
      await page.mouse.move(x, y, { steps: 5 });
    } finally {
      await page.mouse.up();
    }
    const kind = ceiling ? 'ceiling' : 'floor';
    await page.waitForFunction(kind => {
      const { held, kind: surface, lights, center, area } = window.overlaySample;
      return (
        !held &&
        surface === kind &&
        lights &&
        (kind === 'floor' ? center.y > area.y + area.height * 0.72 : center.y < area.y + area.height * 0.28)
      );
    }, kind);
    await delay(350);
    const pixels = await page.evaluate(ceiling => {
      const { footprint, lights, corners, area } = window.overlaySample;
      const canvas = document.querySelector('body > canvas');
      const { width, height } = canvas;
      const data = canvas.getContext('2d').getImageData(0, 0, width, height).data;
      let visible = 0,
        stale = 0;
      for (let i = 3; i < data.length; i += 4) {
        if (!data[i]) continue;
        const top = i < width * height * 1.4;
        const bottom = i > width * height * 2.6;
        if (ceiling ? bottom : top) stale++;
        if ((ceiling ? top : bottom) && data[i] > 100) visible++;
      }
      return {
        visible,
        stale,
        enclosed: corners.every(
          p =>
            p.x >= area.x - 0.01 &&
            p.x <= area.x + area.width + 0.01 &&
            p.y >= area.y - 0.01 &&
            p.y <= area.y + area.height + 0.01
        ),
        bounds: [footprint, lights].every(
          rect => rect && Object.values(rect).every(Number.isFinite) && rect.width > 0 && rect.height > 0
        ),
      };
    }, ceiling);
    console.log(kind, pixels);
    assert.ok(pixels.enclosed, '3D paws must stay inside the work area');
    assert.ok(pixels.bounds, 'full paint and effect footprints required');
    assert.ok(pixels.visible > 100, '3D pet must still be visible');
    assert.equal(pixels.stale, 0, 'pixels left on the vacated edge');
  }
  for (const [itemId, slot] of [
    ['velvet-hammock', 'habitat'],
    ['fireflies', 'aura'],
  ]) {
    await change({ type: 'equip', itemId });
    await page.waitForFunction(() => !!window.overlaySample.lights);
    console.log('Checking', itemId);
    await drag(true);
    await drag(false);
    await change({ type: 'unequip', slot });
    await page.waitForFunction(() => !window.overlaySample.lights);
  }
};
