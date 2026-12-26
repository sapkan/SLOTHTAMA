// Copyright (c) 2026 sapkan. All rights reserved.
'use strict';
const fs = require('node:fs');
const { createHash } = require('node:crypto');

const repo =
  process.env.GITHUB_REPOSITORY ||
  new URL(require('../package.json').repository.url).pathname.slice(1).replace(/\.git$/, '');
const releases = 'https://github.com/' + repo + '/releases';
const platforms = {
  windows: { label: 'Windows', suffix: /-win-x64\.exe$/i, format: 'x64 installer' },
  macos: {
    label: 'macOS',
    suffix: /-mac-universal\.dmg$/i,
    format: 'Universal DMG for Apple silicon and Intel',
  },
  linux: { label: 'Linux', suffix: /-linux-x64\.AppImage$/i, format: 'x64 AppImage' },
};
const empty = () => ({ version: null, downloads: { windows: null, macos: null, linux: null } });
function validate(manifest) {
  if (
    !manifest?.downloads ||
    Array.isArray(manifest.downloads) ||
    typeof manifest.downloads !== 'object' ||
    (manifest.version !== null && !/^\d+\.\d+\.\d+(?:-[\w.-]+)?$/.test(manifest.version))
  ) {
    throw Error('Use a release version and a downloads object.');
  }
  for (const [key, platform] of Object.entries(platforms)) {
    const item = manifest.downloads[key];
    if (item == null) continue;
    if (
      !manifest.version ||
      !item ||
      typeof item.name !== 'string' ||
      !/^Slothy-[\w.-]+$/.test(item.name) ||
      !platform.suffix.test(item.name) ||
      !Number.isSafeInteger(item.bytes) ||
      item.bytes < 1 ||
      !/^[a-f0-9]{64}$/.test(item.sha256) ||
      !Number.isFinite(Date.parse(item.date))
    ) {
      throw Error('Invalid release asset metadata for ' + key + '.');
    }
    const url = new URL(item.url);
    if (
      url.origin !== 'https://github.com' ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      !['v' + manifest.version, manifest.version].some(
        tag => url.pathname === '/' + repo + '/releases/download/' + tag + '/' + item.name
      ) ||
      !item.name.startsWith('Slothy-' + manifest.version + '-')
    )
      throw Error('Invalid GitHub asset URL for ' + key + '.');
  }
  const fallback = manifest.macosFallback;
  if (fallback != null) {
    if (typeof fallback.version !== 'string' || fallback.version === manifest.version)
      throw Error('The Mac fallback needs its own release version.');
    validate({ version: fallback.version, downloads: { macos: fallback } });
  }
  return manifest;
}
function downloadOffers(manifest) {
  return {
    windows: manifest.downloads.windows ?? null,
    macos: manifest.downloads.macos ?? manifest.macosFallback ?? null,
    linux: manifest.downloads.linux ?? null,
  };
}
async function latest(fetcher = fetch) {
  try {
    const api = 'https://api.github.com/repos/' + repo + '/releases';
    const headers = { accept: 'application/vnd.github+json' };
    if (process.env.GITHUB_ACTIONS === 'true' && process.env.GITHUB_TOKEN)
      headers.authorization = 'Bearer ' + process.env.GITHUB_TOKEN;
    const request = path =>
      fetcher(api + path, {
        headers,
        redirect: 'error',
        signal: AbortSignal.timeout(12000),
      });
    const response = await request('/latest');
    let release;
    if (response.status === 404) {
      // GitHub excludes prereleases from /latest. Only the explicitly
      // approved, public Slothy beta is eligible before the first stable.
      const candidates = await request('?per_page=30');
      if (candidates.status === 404) return { ...empty(), status: 'empty' };
      if (!candidates.ok) return { ...empty(), status: 'unavailable' };
      release = (await candidates.json()).find(
        entry =>
          entry.prerelease &&
          !entry.draft &&
          /^v\d+\.\d+\.\d+-beta\.\d+$/.test(entry.tag_name) &&
          entry.name === 'Slothy! ' + entry.tag_name + ' (unsigned beta)'
      );
    } else {
      if (!response.ok) return { ...empty(), status: 'unavailable' };
      release = await response.json();
      if (release.prerelease) return { ...empty(), status: 'empty' };
    }
    if (!release || release.draft || !Array.isArray(release.assets)) return { ...empty(), status: 'empty' };
    const manifest = empty();
    manifest.version = String(release.tag_name).replace(/^v/, '');
    if (release.prerelease) manifest.status = 'unsigned-beta';
    for (const [key, platform] of Object.entries(platforms)) {
      const asset = release.assets.find(
        asset =>
          /^Slothy-/.test(asset.name) &&
          platform.suffix.test(asset.name) &&
          /^sha256:[a-f0-9]{64}$/.test(asset.digest)
      );
      if (asset)
        manifest.downloads[key] = {
          id: asset.id,
          name: asset.name,
          url: asset.browser_download_url,
          bytes: asset.size,
          sha256: asset.digest.slice(7),
          date: release.published_at,
        };
    }
    if (!Object.values(manifest.downloads).some(Boolean)) return { ...empty(), status: 'empty' };
    return validate(manifest);
  } catch {
    return { ...empty(), status: 'unavailable' };
  }
}
async function verifyAsset(asset, fetcher = fetch, token) {
  // Private release URLs require a browser login. CI reads the same file
  // from GitHub's asset API. Never forward credentials to a redirect.
  const authenticated = token && Number.isSafeInteger(asset.id) && asset.id > 0;
  let url = authenticated
    ? new URL('https://api.github.com/repos/' + repo + '/releases/assets/' + asset.id)
    : new URL(asset.url);
  const options = { redirect: 'manual', signal: AbortSignal.timeout(180000) };
  const digest = createHash('sha256');
  for (let i = 0; i <= 6; i++) {
    const response = await fetcher(
      url.href,
      i === 0 && authenticated
        ? { ...options, headers: { accept: 'application/octet-stream', authorization: 'Bearer ' + token } }
        : options
    );
    if (response.status >= 300 && response.status < 400) {
      const next = response.headers.get('location');
      await response.body?.cancel();
      if (!next) throw Error('Missing redirect destination.');
      url = new URL(next, url);
      if (url.protocol !== 'https:' || url.username || url.password) throw Error('Untrusted asset redirect.');
      continue;
    }
    if (response.status !== 200 || !response.body) throw Error('Asset returned HTTP ' + response.status);
    const disposition = response.headers.get('content-disposition');
    const advertised = disposition?.match(/filename="?([^";]+)"?/i)?.[1]?.trim();
    if (advertised && advertised !== asset.name) throw Error('Unexpected download filename.');
    let bytes = 0;
    for await (const chunk of response.body) {
      bytes += chunk.byteLength;
      if (bytes > asset.bytes) throw Error('Download exceeds the published size.');
      digest.update(chunk);
    }
    if (bytes !== asset.bytes || digest.digest('hex') !== asset.sha256)
      throw Error('Asset size or SHA-256 mismatch.');
    return bytes;
  }
  throw Error('Too many redirects.');
}
if (require.main === module) {
  (async () => {
    const path = process.argv[2];
    const manifest =
      path === '--latest'
        ? await latest()
        : validate(JSON.parse(fs.readFileSync(path || 'site/downloads.json', 'utf8')));
    if (manifest.status === 'unavailable') throw Error('GitHub Releases is unavailable.');
    const assets = Object.values(manifest.downloads).filter(Boolean);
    const token =
      path === '--latest' && process.env.GITHUB_ACTIONS === 'true' ? process.env.GITHUB_TOKEN : undefined;
    for (const asset of assets)
      console.log(asset.name + ' · ' + (await verifyAsset(asset, fetch, token)) + ' verified bytes');
    console.log(
      assets.length
        ? assets.length + ' matching downloads'
        : 'No matching published Slothy installers to verify.'
    );
  })().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
module.exports = { validate, latest, verifyAsset, platforms, releases, repo, downloadOffers };
