// Copyright (c) 2026 sapkan. All rights reserved.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { metadata } = require('./release-metadata.cjs');
const { repo } = require('./site-downloads.cjs');
function release() {
  return {
    tag_name: 'v1.0.0-beta.1',
    published_at: '2026-01-01T00:00:00Z',
    assets: ['win-x64.exe', 'mac-universal.dmg', 'linux-x64.AppImage'].map(suffix => {
      const name = 'Slothy-1.0.0-beta.1-' + suffix;
      return {
        name,
        size: 100,
        digest: 'sha256:' + 'a'.repeat(64),
        browser_download_url: 'https://github.com/' + repo + '/releases/download/v1.0.0-beta.1/' + name,
      };
    }),
  };
}
test('release metadata is deterministic and rejects missing required installers, wrong versions and Worker URLs', () => {
  const value = release();
  assert.deepEqual(metadata(value, true, '1.0.0-beta.1'), metadata(value, true, '1.0.0-beta.1'));
  assert.equal(metadata(value, true, '1.0.0-beta.1').access, 'github');
  assert.throws(() => metadata(value, true, '2.0.0'));
  const bad = release();
  delete bad.assets[0].digest;
  assert.throws(() => metadata(bad, true, '1.0.0-beta.1'));
  bad.assets.shift();
  assert.throws(() => metadata(bad, true, '1.0.0-beta.1'));
  value.assets[0].browser_download_url = 'https://slothy.jcarkana.workers.dev/installer.exe';
  assert.throws(() => metadata(value, true, '1.0.0-beta.1'));
});

test('release metadata marks an absent Mac build unavailable and rejects a Mac build without a checksum', () => {
  const partial = release();
  const [mac] = partial.assets.splice(1, 1);
  const result = metadata(partial, true, '1.0.0-beta.1');
  assert.equal(result.downloads.macos, null);
  assert.match(result.downloads.windows.name, /\.exe$/);
  assert.match(result.downloads.linux.name, /\.AppImage$/);
  delete mac.digest;
  partial.assets.push(mac);
  assert.throws(() => metadata(partial, true, '1.0.0-beta.1'), /Missing SHA-256/);
});
