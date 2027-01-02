// Copyright (c) 2026 sapkan. All rights reserved.
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { createServer } = require('node:http');
const { createReadStream, readdirSync, readFileSync, statSync } = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { downloadOffers } = require('../site-downloads.cjs');
const { siteHeaders } = require('../site-headers.cjs');

const repo = path.resolve(__dirname, '../..');
const root = path.join(repo, 'dist/site');
const types = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.webm': 'video/webm',
  '.mp4': 'video/mp4',
  '.bin': 'application/octet-stream',
  '.xml': 'application/xml',
  '.txt': 'text/plain',
};

async function verify() {
  execFileSync(process.execPath, [path.join(repo, 'tools/build-site.cjs')], { stdio: 'inherit' });
  const files = new Set(
    readdirSync(root, { recursive: true }).filter(file => statSync(path.join(root, file)).isFile())
  );
  assert.ok(files.size <= 20000);
  for (const file of files)
    assert.doesNotMatch(file, /^(screenshots[/\\]|demo[/\\](study-art|coat|portrait)\.js$)/);
  for (const required of [
    'demo/slothy-playable.js',
    'demo/assets/slothy3d/approved/animal.bin',
    '_headers',
    'showcase/slothy-4k.mp4',
    'showcase/slothy.mp4',
    'showcase/slothy.webm',
  ])
    assert.ok(files.has(required.split('/').join(path.sep)), required);
  const privateSources = /^(main|preload|save|identity|economy|stats|renderer|web-host-shim)\.js$/;
  for (const file of files) {
    const fullPath = path.join(root, file);
    assert.ok(
      (types[path.extname(file)] || path.basename(file) === '_headers') &&
        !privateSources.test(path.basename(file)),
      'Unexpected asset: ' + file
    );
    assert.ok(statSync(fullPath).size <= 25 * 1024 * 1024, 'Oversize asset: ' + file);
    if (file.endsWith('.html')) {
      const html = readFileSync(fullPath, 'utf8');
      assert.doesNotMatch(html, /<!--(?!\s*Copyright\b)[\s\S]*?-->/, file);
      assert.doesNotMatch(html, /github/i, file);
    }
  }
  const server = createServer((req, res) => {
    const pathname = new URL(req.url, 'http://localhost').pathname;
    const file = pathname.slice(1) + (pathname.endsWith('/') ? 'index.html' : '');
    if (!files.has(file)) return res.writeHead(404).end();
    res.writeHead(200, {
      'Content-Type': types[path.extname(file)] || 'text/plain',
      ...siteHeaders(pathname),
    });
    createReadStream(path.join(root, file)).pipe(res);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = 'http://127.0.0.1:' + server.address().port;
  let browser;
  try {
    browser = await chromium.launch({ executablePath: process.env.PREVIEW_BROWSER || undefined });
    const page = await browser.newPage({ reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('response', response => {
      if (response.status() >= 400) errors.push(response.status() + ' ' + response.url());
    });
    const references = new Set();
    for (const file of files) {
      if (!file.endsWith('.html')) continue;
      await page.goto(origin + '/' + file.replace(/(^|\/)index\.html$/, '$1'));
      const links = await page
        .locator('[href], [src], [poster]')
        .evaluateAll(nodes =>
          nodes.map(
            node => node.getAttribute('href') ?? node.getAttribute('src') ?? node.getAttribute('poster')
          )
        );
      for (const href of links) {
        const url = new URL(href, page.url());
        if (url.origin === origin) references.add(new URL(url.pathname + url.search, origin).href);
      }
    }
    for (const file of files) {
      if (!file.endsWith('.css')) continue;
      for (const [, ref] of readFileSync(path.join(root, file), 'utf8').matchAll(
        /url\(['"]?([^)'"]+)['"]?\)/g
      )) {
        const url = new URL(ref, origin + '/' + file);
        if (url.origin === origin) references.add(url.href);
      }
    }
    for (const url of references) {
      const response = await page.request.get(url);
      assert.equal(response.status(), 200, url);
      await response.dispose();
    }
    await page.goto(origin + '/');
    const manifest = JSON.parse(readFileSync(path.join(repo, 'site/downloads.json'), 'utf8'));
    const expected = process.env.SLOTHY_DOWNLOAD_BASE_URL
      ? Object.values(downloadOffers(manifest)).filter(Boolean).length
      : 0;
    assert.equal(await page.locator('[data-download]').count(), expected);
    assert.equal(await page.locator('.platforms button:disabled').count(), 3 - expected);
    if (process.env.SLOTHY_DOWNLOAD_BASE_URL && !manifest.downloads.macos && manifest.macosFallback) {
      const fallback = page.locator('[data-download="macos"]');
      assert.match(await fallback.textContent(), /older beta/);
      assert.equal(
        await fallback.getAttribute('href'),
        new URL(manifest.macosFallback.name, process.env.SLOTHY_DOWNLOAD_BASE_URL).href
      );
    }
    await page.locator('#load-demo').click();
    const demo = page.frameLocator('iframe');
    await demo.locator('#preview-loading').waitFor({ state: 'hidden', timeout: 60000 });
    assert.equal(await demo.locator('html').getAttribute('data-slothy3d'), 'ready');
    await demo.getByRole('button', { name: 'Pet', exact: true }).click();
    assert.equal(await demo.locator('#health').textContent(), 'Bond 1');
    await page.goto(origin + '/demo/');
    await page.locator('#preview-loading').waitFor({ state: 'hidden', timeout: 60000 });
    assert.equal(await page.locator('#health').textContent(), 'Bond 0');
    await page.getByRole('button', { name: 'Pet', exact: true }).click();
    assert.equal(await page.locator('#health').textContent(), 'Bond 1');
    await page.getByRole('button', { name: 'Reset', exact: true }).click();
    await page.locator('#preview-loading').waitFor({ state: 'hidden', timeout: 60000 });
    assert.equal(await page.locator('#health').textContent(), 'Bond 0');
    assert.deepEqual(errors, []);
    console.log(
      'Verified',
      files.size,
      'deployable files and',
      references.size,
      'local asset and page URLs.'
    );
  } finally {
    await browser?.close();
    server.close();
  }
}

verify().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
