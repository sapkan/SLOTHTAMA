// Copyright (c) 2026 sapkan. All rights reserved.
// Check a deployed Pages build. The local harness can use the same checks.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const playwright = require('playwright');
const { validate, verifyAsset, downloadOffers } = require('../site-downloads.cjs');

const userAgents = {
  windows: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
  macos: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
  linux: 'Mozilla/5.0 (X11; Linux x86_64)',
};

async function run() {
  const url = new URL(process.argv[2]);
  assert.ok(url.pathname.endsWith('/'), 'Use the project URL with its trailing slash.');
  const canonical = process.env.SLOTH_SITE_CANONICAL || url.href;
  const downloadBase = process.env.SLOTHY_DOWNLOAD_BASE_URL;
  const manifest = validate(JSON.parse(fs.readFileSync(path.join(__dirname, '../../site/downloads.json'))));
  const release = {
    downloads: Object.fromEntries(
      Object.entries(downloadOffers(manifest)).map(([platform, asset]) => [
        platform,
        downloadBase && asset ? { ...asset, url: new URL(asset.name, downloadBase).href } : null,
      ])
    ),
  };
  const published = Object.values(release.downloads).filter(Boolean);
  if (process.env.SLOTH_REQUIRE_DOWNLOADS === '1')
    assert.equal(published.length, 3, 'Expected a public installer for each desktop platform.');
  // Verify every file over HTTPS independently of the browser click.
  for (const asset of published) {
    const bytes = await verifyAsset(asset);
    console.log('Verified', asset.name, bytes, 'bytes', asset.sha256);
  }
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
    const links = new Set(assets.map(link => link.split('#')[0]));
    for (const link of links) {
      if (published.some(asset => asset.url === link)) continue;
      if (link.startsWith(url.origin))
        assert.ok(link.startsWith(url.href), 'Resource leaves the project subpath: ' + link);
      else assert.fail('Unexpected external link: ' + link);
      const result = await fetch(link, { signal: AbortSignal.timeout(60000) });
      await result.body?.cancel();
      assert.equal(result.status, 200, link);
    }
    console.log('Checked', links.size, 'unique page and media links.');
    if (process.env.SLOTH_AXE) {
      for (const colorScheme of ['light', 'dark']) {
        await page.emulateMedia({ colorScheme });
        await page.evaluate(fs.readFileSync(process.env.SLOTH_AXE, 'utf8'));
        const findings = await page.evaluate(async () =>
          (await axe.run(document)).violations.map(v => [v.id, v.nodes.map(node => node.target)])
        );
        assert.deepEqual(findings, []);
        console.log('axe:', colorScheme, '0 violations');
      }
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
    console.log(
      '0 page errors, console errors, HTTP errors or failed requests on the landing page and demo.'
    );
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
    assert.doesNotMatch(await staticPage.content(), /github/i);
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
            visitor.waitForEvent('download', { timeout: 120000 }),
            visitor.locator(selector).click({ timeout: 120000 }),
          ]);
          assert.equal(download.suggestedFilename(), asset.name);
          const hash = createHash('sha256');
          for await (const chunk of fs.createReadStream(await download.path())) hash.update(chunk);
          assert.equal(hash.digest('hex'), asset.sha256);
          console.log('Verified browser download', selector, asset.name);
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
