// Copyright (c) 2026 sapkan. All rights reserved.
'use strict';
const { chromium, firefox, webkit } = require('playwright');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const assert = require('node:assert/strict');
const { latest, releases, verifyAsset } = require('../site-downloads.cjs');
const { siteHeaders } = require('../site-headers.cjs');
const root = path.resolve(__dirname, '../..');
const types = {
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.html': 'text/html',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.webm': 'video/webm',
  '.mp4': 'video/mp4',
  '.bin': 'application/octet-stream',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
};
const agents = {
  windows: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
  macos: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
  linux: 'Mozilla/5.0 (X11; Linux x86_64)',
  mobile: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)',
};
async function run() {
  const engine = process.env.PREVIEW_ENGINE || 'chromium';
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'slothy-site-'));
  const payload = Buffer.from('Download verification fixture for Slothy!');
  const assetByOS = {};
  for (const [osName, suffix] of Object.entries({
    windows: 'win-x64.exe',
    macos: 'mac-universal.dmg',
    linux: 'linux-x64.AppImage',
  })) {
    const name = 'Slothy-1.2.3-' + suffix;
    assetByOS[osName] = {
      name,
      url: releases + '/download/v1.2.3/' + name,
      bytes: payload.length,
      date: '2026-01-01T12:00:00Z',
      sha256: createHash('sha256').update(payload).digest('hex'),
    };
  }
  const deliveryBase = 'https://downloads.example.test/slothy/';
  const deliveryUrl = asset => deliveryBase + asset.name;
  const manifest = path.join(temp, 'downloads.json');
  fs.writeFileSync(manifest, JSON.stringify({ version: '1.2.3', downloads: assetByOS }));
  const pendingManifest = path.join(temp, 'pending.json');
  fs.writeFileSync(pendingManifest, JSON.stringify({ version: null, downloads: {} }));
  const unavailableManifest = path.join(temp, 'unavailable.json');
  fs.writeFileSync(
    unavailableManifest,
    JSON.stringify({
      version: null,
      status: 'unavailable',
      downloads: { windows: null, macos: null, linux: null },
    })
  );
  for (const [site, args] of [
    ['pending', [pendingManifest]],
    ['private', [manifest]],
    ['approved', [manifest]],
    ['unavailable', [unavailableManifest]],
  ]) {
    execFileSync(
      process.execPath,
      [path.join(root, 'tools/build-site.cjs'), path.join(temp, site), ...args],
      {
        env: {
          ...process.env,
          SLOTHY_PRIVATE_SITE: String(site === 'private'),
          SLOTHY_DOWNLOAD_BASE_URL: site === 'approved' ? deliveryBase : '',
        },
      }
    );
  }
  const server = http.createServer((req, res) => {
    const pathname = new URL(req.url, 'http://localhost/').pathname;
    const filename = pathname.split('/').pop();
    if (Object.values(assetByOS).some(asset => asset.name === filename)) {
      if (pathname.startsWith('/redirect/')) {
        res.writeHead(302, { location: '/asset/' + filename });
        res.end();
        return;
      }
      if (pathname.startsWith('/asset/')) {
        res.writeHead(200, {
          'content-type': 'application/octet-stream',
          'content-disposition': 'attachment; filename="' + filename + '"',
          'content-length': payload.length,
        });
        res.end(payload);
        return;
      }
    }
    const file = path.join(temp, pathname, pathname.endsWith('/') ? 'index.html' : '');
    fs.readFile(file, (error, data) => {
      if (error) {
        res.writeHead(404);
        res.end();
        return;
      }
      res.writeHead(200, {
        'content-type': types[path.extname(file)] || 'application/octet-stream',
        ...siteHeaders(pathname),
      });
      // Serve fixture bytes over HTTP so browser download managers see a real redirect.
      res.end(
        pathname === '/approved/' && new URL(req.url, 'http://localhost/').searchParams.has('fixtures')
          ? Object.values(assetByOS).reduce(
              (html, asset) => html.replaceAll(deliveryUrl(asset), '/redirect/' + asset.name),
              data.toString()
            )
          : data
      );
    });
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  let browser;
  try {
    const rateLimited = await latest(async () => new Response('', { status: 429 }));
    assert.equal(rateLimited.status, 'unavailable');
    assert.equal((await latest(async () => new Response('', { status: 404 }))).status, 'empty');
    const asset = assetByOS.linux;
    assert.equal(
      await verifyAsset(asset, async url =>
        url === asset.url
          ? Response.redirect('https://cdn.example.com/asset')
          : new Response(payload, {
              headers: { 'Content-Disposition': 'attachment; filename="' + asset.name + '"' },
            })
      ),
      payload.length
    );
    await assert.rejects(
      () => verifyAsset({ ...asset, sha256: '0'.repeat(64) }, async () => new Response(payload)),
      /mismatch/
    );
    browser = await { chromium, firefox, webkit }[engine].launch({
      executablePath: process.env.PREVIEW_BROWSER || undefined,
    });
    const context = await browser.newContext({ reducedMotion: 'reduce' });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => {
      if (message.type() === 'error') errors.push(message.text());
    });
    for (const width of [360, 768, 1280, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(base + '/pending/');
      assert.equal(await page.title(), 'Slothy! · A sloth for your desktop');
      assert.equal(await page.locator('.platforms button:disabled').count(), 3);
      assert.equal(await page.locator('a[href^="https://github.com/"]').count(), 0);
      assert.equal(await page.locator('a[href="#faq-title"]').count(), 1);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
      assert.equal(
        await page
          .locator('video')
          .evaluateAll(videos => videos.length === 1 && videos.every(video => video.paused && video.muted)),
        true
      );
      const paths = await page
        .locator('a[href], iframe[src], img[src], video[poster], source[src]')
        .evaluateAll(nodes =>
          nodes.map(
            node =>
              new URL(
                node.getAttribute('href') || node.getAttribute('src') || node.getAttribute('poster'),
                location.href
              ).href
          )
        );
      for (const url of new Set(paths.filter(url => url.startsWith(base))))
        assert.equal((await page.request.get(url)).status(), 200, url);
      if (process.env.SLOTH_SITE_SHOTS)
        await page.screenshot({
          path: path.join(process.env.SLOTH_SITE_SHOTS, engine + '-' + width + '.png'),
          fullPage: true,
        });
    }
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.className), 'skip');
    await page.keyboard.press('Enter');
    assert.ok(page.url().endsWith('#main'));
    const localAssets = page
      .frames()
      .flatMap(frame => [frame.url()])
      .filter(url => url.startsWith('http'));
    assert.ok(localAssets.every(url => url.startsWith(base)));
    if (process.env.SLOTH_AXE) {
      for (const scheme of ['light', 'dark']) {
        await page.emulateMedia({ colorScheme: scheme });
        await page.evaluate(fs.readFileSync(process.env.SLOTH_AXE, 'utf8'));
        const results = await page.evaluate(() => axe.run(document, { exclude: [['iframe']] }));
        assert.deepEqual(
          results.violations.map(v => ({ id: v.id, targets: v.nodes.map(n => n.target) })),
          []
        );
      }
    }
    assert.equal(await context.cookies().then(cookies => cookies.length), 0);
    assert.equal(await page.locator('iframe').count(), 0);
    for (const look of ['harbor', 'stargazer', 'crown', 'bare']) {
      const button = page.locator('[data-look="' + look + '"]');
      await button.click();
      assert.equal(await button.getAttribute('aria-pressed'), 'true');
      assert.equal(await page.locator('#look').getAttribute('src'), 'showcase/' + look + '.webp');
      assert.equal(
        await page.locator('#look').evaluate(async img => {
          await img.decode();
          return img.naturalWidth;
        }),
        1536
      );
    }
    await page.locator('main img').evaluateAll(images =>
      Promise.all(
        images.map(async img => {
          img.loading = 'eager';
          await img.decode();
        })
      )
    );
    await page.evaluate(() => localStorage.setItem('silent', 'true'));
    await page.locator('#load-demo').click();
    const frame = page.locator('#demo-frame iframe');
    assert.equal(await frame.getAttribute('sandbox'), 'allow-scripts');
    const demo = page.frameLocator('#demo-frame iframe');
    await demo.getByRole('button', { name: 'Pet', exact: true }).waitFor({ timeout: 60000 });
    assert.equal(await demo.locator('body').evaluate(() => SlothAudio.muted), true);
    await assert.rejects(
      () => demo.locator('body').evaluate(() => localStorage.getItem('silent')),
      /sandboxed|SecurityError|localStorage/
    );
    assert.deepEqual(errors, []);
    for (const [osName, userAgent] of Object.entries(agents)) {
      const client = await browser.newContext({ userAgent, reducedMotion: 'reduce', acceptDownloads: true });
      try {
        const current = await client.newPage();
        if (osName === 'mobile') {
          await current.goto(base + '/approved/');
          assert.equal(await current.locator('#mobile-note').isVisible(), true);
          assert.equal(await current.locator('#primary-download').getAttribute('href'), '#download');
          await current.getByRole('button', { name: 'Copy page link' }).click();
          await current
            .getByRole('status')
            .filter({ hasText: /Page link copied|Copy the address/ })
            .waitFor();
        } else {
          const expected = assetByOS[osName];
          await current.goto(base + '/approved/?fixtures');
          assert.equal(
            await current.locator('#primary-download').getAttribute('href'),
            base + '/redirect/' + expected.name
          );
          for (const selector of ['#primary-download', '[data-download="' + osName + '"]']) {
            const event = current.waitForEvent('download');
            await current.locator(selector).click();
            const download = await event;
            assert.equal(download.suggestedFilename(), expected.name);
            const file = await download.path();
            assert.equal(createHash('sha256').update(fs.readFileSync(file)).digest('hex'), expected.sha256);
          }
        }
      } finally {
        await client.close();
      }
    }
    await page.goto(base + '/private/');
    assert.equal(await page.locator('meta[name="robots"]').getAttribute('content'), 'noindex,nofollow');
    assert.equal(await page.locator('[data-download]').count(), 0);
    assert.equal(await page.locator('.platforms button:disabled').count(), 3);
    assert.match(await page.locator('.platform-line').textContent(), /Windows, macOS and Linux/);
    await page.goto(base + '/unavailable/');
    assert.equal(await page.locator('.platforms button:disabled').count(), 3);
    assert.ok(await page.getByText(/Desktop downloads are currently unavailable/).isVisible());
    for (const route of ['', 'privacy.html', 'terms.html', 'license.html', 'demo/']) {
      const response = await page.request.get(base + '/private/' + route);
      assert.equal(response.status(), 200);
      assert.doesNotMatch(await response.text(), /github/i, route);
    }
    assert.deepEqual(errors, []);
    const noJS = await browser.newContext({ javaScriptEnabled: false });
    const staticPage = await noJS.newPage();
    await staticPage.goto(base + '/approved/');
    assert.deepEqual(
      await staticPage.locator('[data-download]').evaluateAll(links => links.map(link => link.href)),
      Object.values(assetByOS).map(deliveryUrl)
    );
    assert.equal(await staticPage.getByText('A sloth for your desktop', { exact: true }).isVisible(), true);
    await noJS.close();
    const broken = await browser.newPage();
    await broken.route('**/items.json', route => route.fulfill({ status: 200, body: 'missing' }));
    await broken.goto(base + '/pending/demo/');
    await broken.locator('#preview-loading span').filter({ hasText: 'unavailable' }).waitFor();
    assert.ok(
      await broken.locator('#preview-loading img').evaluate(img => img.complete && img.naturalWidth > 0)
    );
    await broken.close();
  } finally {
    await browser?.close();
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(temp, { recursive: true, force: true });
  }
  console.log(
    engine +
      ' checked 4 widths, keyboard navigation, assets, fallback, JS-off, mobile, and 6 download events with fixture hashes.'
  );
}
run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
