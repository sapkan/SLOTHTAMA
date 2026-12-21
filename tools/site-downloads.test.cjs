// Copyright (c) 2026 sapkan. All rights reserved.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { latest, releases, validate, verifyAsset } = require('./site-downloads.cjs');

function candidate(version = '1.0.0-beta.1') {
  const name = 'Slothy-' + version + '-linux-x64.AppImage';
  return {
    name: 'Slothy! v' + version + ' (unsigned beta)',
    tag_name: 'v' + version,
    published_at: '2026-01-01T00:00:00Z',
    prerelease: version.includes('-beta.'),
    assets: [
      {
        name,
        size: 1000,
        digest: 'sha256:' + '1'.repeat(64),
        browser_download_url: releases + '/download/v' + version + '/' + name,
      },
    ],
  };
}

test('before stable, only a published and clearly labeled unsigned beta can supply downloads', async () => {
  const beta = candidate();
  const list = [{ ...beta, draft: true }, { ...beta, name: 'Internal candidate' }, beta];
  const manifest = await latest(async url =>
    url.endsWith('/latest') ? new Response('', { status: 404 }) : Response.json(list)
  );
  assert.equal(manifest.status, 'unsigned-beta');
  assert.equal(manifest.downloads.linux.url, beta.assets[0].browser_download_url);
  assert.equal(manifest.downloads.windows, null);
  manifest.downloads.linux.url = manifest.downloads.linux.url.replace('v1.0.0', 'v0.1.0');
  assert.throws(() => validate(manifest), /Invalid GitHub/);
});

test('prefer a stable release and never offer a file missing its published checksum', async () => {
  const release = candidate('1.0.0');
  const manifest = await latest(async () => Response.json(release));
  assert.equal(manifest.version, '1.0.0');
  assert.equal(manifest.downloads.linux.sha256, '1'.repeat(64));
  delete release.assets[0].digest;
  assert.equal((await latest(async () => Response.json(release))).status, 'empty');
});

test('private release checks authenticate only to the GitHub asset API', async () => {
  const beta = candidate();
  const body = Buffer.from('test installer');
  const digest = require('node:crypto').createHash('sha256').update(body).digest('hex');
  Object.assign(beta.assets[0], { id: 42, size: body.length, digest: 'sha256:' + digest });
  const manifest = await latest(async url =>
    url.endsWith('/latest') ? new Response('', { status: 404 }) : Response.json([beta])
  );
  const requests = [];
  const bytes = await verifyAsset(
    manifest.downloads.linux,
    async (url, options) => {
      requests.push({ url, headers: options.headers });
      return requests.length === 1
        ? Response.redirect('https://cdn.example.com/installer')
        : new Response(body);
    },
    'fixture'
  );
  assert.equal(bytes, body.length);
  assert.equal(requests.length, 2);
  assert.equal(new URL(requests[0].url).origin, 'https://api.github.com');
  assert.ok(requests[0].url.endsWith('/releases/assets/42'));
  assert.equal(requests[0].headers.authorization, 'Bearer fixture');
  assert.equal(requests[1].headers, undefined);
});
