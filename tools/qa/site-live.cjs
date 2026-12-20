// Check a deployed Pages build. The local harness can use the same checks.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const playwright = require('playwright');
const { latest, releases, verifyAsset } = require('../site-downloads.cjs');

const userAgents = {
  windows: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
  macos: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
  linux: 'Mozilla/5.0 (X11; Linux x86_64)',
};

async function run() {
  const url = new URL(process.argv[2]);
  assert.ok(url.pathname.endsWith('/'), 'Use the project URL with its trailing slash.');
  const canonical = process.env.SLOTH_SITE_CANONICAL || url.href;
  const release = await latest();
  assert.notEqual(release.status, 'unavailable', 'GitHub Releases could not be verified.');
  const published = Object.values(release.downloads).filter(Boolean);
  // Verify every file over HTTPS independently of the browser click.
  for (const asset of published) await verifyAsset(asset);
  const engine = process.env.PREVIEW_ENGINE || 'chromium';
  const browser = await playwright[engine].launch({ executablePath: process.env.PREVIEW_BROWSER });
  try {
    const context = await browser.newContext({ reducedMotion: 'reduce' });
    const page = await context.newPage();
    const issues = [];
    page.on('pageerror', error => issues.push(error.message));
    page.on('response', response => {
      if (response.status() >= 400) issues.push(response.status() + ' ' + response.url());
    });
    page.on('requestfailed', request => issues.push(request.url() + ' ' + request.failure()?.errorText));
    page.on('console', message => {
      if (message.type() === 'error') issues.push(message.text());
    });
    page.on('request', request => {
      const resource = request.url();
      if (/^https?:/.test(resource) && !resource.startsWith(url.href))
        issues.push('Unexpected request: ' + resource);
    });
    for (const width of [360, 768, 1280, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      const navigation = await page.goto(url.href);
      assert.ok([200, 304].includes(navigation.status()), 'The project page could not be loaded.');
      assert.ok(
        await page.getByRole('heading', { name: 'A sloth for your desktop', exact: true }).isVisible()
      );
      assert.ok(
        (await page.locator('main').innerText()).trim().length > 250,
        'The landing page has no useful visible text.'
      );
      await page
        .locator('img:visible')
        .evaluateAll(images => Promise.all(images.map(image => image.decode())));
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
      assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'), canonical);
      assert.equal(await page.locator('[data-download]').count(), published.length);
      assert.equal(await page.locator('.platforms button:disabled').count(), 3 - published.length);
      if (process.env.SLOTH_SITE_SHOTS) {
        await page.screenshot({
          path: path.join(process.env.SLOTH_SITE_SHOTS, engine + '-' + width + '.png'),
          fullPage: true,
        });
      }
    }
    const assets = await page
      .locator('a[href], link[href]:not([rel=canonical]), img[src], script[src], source[src], video[poster]')
      .evaluateAll(nodes =>
        nodes.map(
          node =>
            new URL(
              node.getAttribute('href') || node.getAttribute('src') || node.getAttribute('poster'),
              location.href
            ).href
        )
      );
    for (const link of new Set(assets.filter(link => link.startsWith(url.origin)))) {
      assert.ok(link.startsWith(url.href), 'Resource leaves the project subpath: ' + link);
      assert.equal((await fetch(link)).status, 200, link);
    }
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.className), 'skip');
    await page.keyboard.press('Enter');
    assert.equal(new URL(page.url()).hash, '#main');
    for (let index = 0; index < 35; index++) {
      if ((await page.evaluate(() => document.activeElement.id)) === 'load-demo') break;
      await page.keyboard.press('Tab');
    }
    assert.equal(await page.evaluate(() => document.activeElement.id), 'load-demo');
    await page.keyboard.press('Enter');
    await page
      .frameLocator('#demo-frame iframe')
      .getByRole('button', { name: 'Pet', exact: true })
      .waitFor({ timeout: 60000 });
    const animal = page.frameLocator('#demo-frame iframe').locator('#animal');
    await animal.evaluate(
      canvas =>
        new Promise((resolve, reject) => {
          const deadline = performance.now() + 5000;
          function sample() {
            const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
            if (pixels.some((value, index) => index % 4 === 3 && value > 0)) return resolve();
            if (performance.now() > deadline) return reject(Error('Blank demo canvas'));
            requestAnimationFrame(sample);
          }
          sample();
        })
    );
    assert.equal((await context.cookies()).length, 0);
    assert.deepEqual(issues, []);
    const missing = await context.newPage();
    assert.equal((await missing.goto(new URL('missing-for-verification/nested/', url).href)).status(), 404);
    assert.ok(await missing.getByRole('heading', { name: 'Page not found', exact: true }).isVisible());
    assert.equal(
      await missing.getByRole('link', { name: 'Slothy! home' }).evaluate(link => link.href),
      url.href
    );
    assert.equal((await fetch(new URL('robots.txt', url))).status, 200);
    const sitemap = await fetch(new URL('sitemap.xml', url));
    assert.equal(sitemap.status, 200);
    assert.ok((await sitemap.text()).includes('<loc>' + canonical + '</loc>'));
    const noJS = await browser.newContext({ javaScriptEnabled: false });
    const staticPage = await noJS.newPage();
    await staticPage.goto(url.href);
    assert.deepEqual(
      await staticPage.locator('[data-download]').evaluateAll(links => links.map(link => link.href)),
      published.map(asset => asset.url)
    );
    assert.equal(
      await staticPage.getByText('Browse GitHub Releases', { exact: true }).getAttribute('href'),
      releases
    );
    await noJS.close();
    for (const [platform, userAgent] of Object.entries(userAgents)) {
      const asset = release.downloads[platform];
      const client = await browser.newContext({ userAgent, acceptDownloads: true, reducedMotion: 'reduce' });
      try {
        const visitor = await client.newPage();
        await visitor.goto(url.href);
        const primary = visitor.locator('#primary-download');
        assert.equal(await primary.getAttribute('href'), asset?.url || '#download');
        if (!asset) continue;
        for (const selector of ['#primary-download', '[data-download="' + platform + '"]']) {
          const [download] = await Promise.all([
            visitor.waitForEvent('download', { timeout: 60000 }),
            visitor.locator(selector).click(),
          ]);
          assert.equal(download.suggestedFilename(), asset.name);
          const hash = createHash('sha256');
          for await (const chunk of fs.createReadStream(await download.path())) hash.update(chunk);
          assert.equal(hash.digest('hex'), asset.sha256);
          await download.delete();
        }
      } finally {
        await client.close();
      }
    }
  } finally {
    await browser.close();
  }
  console.log(
    engine +
      ' checked the project URL, four widths, local assets, keyboard, demo, custom 404, metadata and JS-off. Published downloads verified: ' +
      published.length +
      '.'
  );
}
run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
