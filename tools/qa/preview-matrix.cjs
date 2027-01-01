// Copyright (c) 2026 sapkan. All rights reserved.
const assert = require('node:assert/strict');
const playwright = require('playwright');

async function check() {
  const engine = process.env.PREVIEW_ENGINE || 'chromium';
  const browser = await playwright[engine].launch({
    executablePath: process.env.PREVIEW_BROWSER || undefined,
    headless: process.env.PREVIEW_HEADED !== '1',
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const errors = [];
    page.setDefaultTimeout(60000);
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await page.goto(process.env.PREVIEW_URL || 'http://127.0.0.1:3000/');
    await page.getByRole('button', { name: /Brush A stray leaf/ }).waitFor();
    assert.equal(await page.evaluate(() => SlothAudio.muted), true);
    await page.locator('#preview-loading').waitFor({ state: 'hidden' });
    const tapSloth = async () => {
      // Find an opaque part of the torso below the branch. Its exact
      // position varies with the viewport, startup timing and gait.
      const painted = await page.waitForFunction(() => {
        const canvas = document.querySelector('#animal');
        const box = canvas.getBoundingClientRect();
        const { width, height } = canvas;
        const start = Math.floor(height * 0.44);
        const rows = Math.floor(height * 0.27);
        const { data } = canvas.getContext('2d').getImageData(0, start, width, rows);
        let best;
        for (let y = 4; y < rows - 4; y += 4) {
          let run = 0;
          for (let x = 0; x < width; x += 4) {
            run = data[(y * width + x) * 4 + 3] > 235 ? run + 4 : 0;
            if (run >= 36 && run > (best?.run || 0)) best = { x: x - run / 2, y: y + start, run };
          }
        }
        if (!best) return false;
        return { x: box.x + (best.x * box.width) / width, y: box.y + (best.y * box.height) / height };
      });
      const { x, y } = await painted.jsonValue();
      await painted.dispose();
      await page.mouse.click(x, y);
    };
    const tap = name => page.getByRole('button', { name, exact: typeof name === 'string' }).click();
    assert.equal(await page.locator('#health').textContent(), 'Bond 0');
    await tap('Pet');
    await tap('Feed');
    assert.equal(await page.locator('#health').textContent(), 'Bond 1');
    await tap(/Brush A stray leaf/);
    await tapSloth();
    assert.equal(await page.locator('#health').textContent(), 'Bond 2');
    await tap(/Washcloth A muddy spot/);
    await tap('Groom');
    assert.equal(await page.locator('#health').textContent(), 'Bond 3');
    await tap(/Water A cool sip/);
    await page.getByRole('button', { name: 'Offer a sip', exact: true }).press('Enter');
    assert.equal(await page.locator('#health').textContent(), 'Bond 4');
    await tap(/Medicine Sniffles/);
    await tapSloth();
    await page.waitForFunction(() => document.querySelector('#health').textContent === 'Recovering');
    await page.getByRole('button', { name: 'Wardrobe' }).click();
    await page.getByRole('button', { name: /Moss pullover/ }).click();
    await page.getByRole('button', { name: 'Rose', exact: true }).click();
    assert.equal(
      await page.getByRole('button', { name: /Moss pullover/ }).getAttribute('aria-pressed'),
      'true'
    );
    const wear = async name => {
      const button = page.getByRole('button', { name: new RegExp(name) });
      await button.click();
      assert.equal(await button.getAttribute('aria-pressed'), 'true');
      const painted = await button
        .locator('canvas')
        .evaluate(canvas =>
          canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data.some(Boolean)
        );
      assert.equal(painted, true, name);
    };
    const tryCollection = async () => {
      await page.selectOption('#category', 'outfit');
      for (const name of [
        'Harbor tee',
        'Clover checks',
        'Cloud pajamas',
        'Alpine knit',
        'Sunflower bib',
        'Koi brocade',
      ]) {
        await wear(name);
      }
      await page.selectOption('#category', 'hat');
      await wear('Dockside beanie');
      await wear('Straw boater');
    };
    assert.equal(
      await page.getByRole('button', { name: 'Rose', exact: true }).getAttribute('aria-pressed'),
      'true'
    );
    await tap('Original');
    await tryCollection();
    await page.getByRole('button', { name: 'Ground', exact: true }).click();
    await page.waitForFunction(
      () => document.querySelector('[data-place="ground"]').getAttribute('aria-pressed') === 'true'
    );
    await page.setViewportSize({ width: 390, height: 844 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    await tryCollection();
    await page.getByRole('button', { name: 'Care', exact: true }).click();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    await page.setViewportSize({ width: 320, height: 680 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    assert.deepEqual(errors, []);
    console.log(engine + ' preview passed at 1280, 390 and 320 CSS pixels.');
  } finally {
    await browser.close();
  }
}
check().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
