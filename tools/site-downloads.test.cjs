const { test } = require('node:test');
const assert = require('node:assert/strict');
const { latest, releases, validate } = require('./site-downloads.cjs');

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

test('before stable, only a public and clearly labeled unsigned beta can supply downloads', async () => {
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
