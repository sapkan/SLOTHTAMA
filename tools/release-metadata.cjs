// Copyright (c) 2026 sapkan. All rights reserved.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { platforms, validate, repo } = require('./site-downloads.cjs');
const project = path.resolve(__dirname, '..');

function metadata(release, privateRepo, version) {
  if (release.tag_name !== 'v' + version || release.draft)
    throw Error('Release must be published and match package.json.');
  if (!Number.isFinite(Date.parse(release.published_at))) throw Error('Missing release publication date.');
  const downloads = {};
  for (const [platform, definition] of Object.entries(platforms)) {
    const matches = release.assets.filter(asset => definition.suffix.test(asset.name));
    if (platform === 'macos' && matches.length === 0) {
      downloads.macos = null;
      continue;
    }
    if (matches.length !== 1) throw Error('Expected exactly one installer for ' + platform);
    const asset = matches[0];
    if (!/^sha256:[a-f0-9]{64}$/.test(asset.digest)) throw Error('Missing SHA-256 for ' + asset.name);
    downloads[platform] = {
      version,
      name: asset.name,
      url: asset.browser_download_url,
      bytes: asset.size,
      date: release.published_at,
      sha256: asset.digest.slice(7),
      status: version.includes('-beta.') ? 'unsigned-beta' : 'released',
    };
  }
  return validate({
    version,
    status: version.includes('-beta.') ? 'unsigned-beta' : 'released',
    ...(privateRepo ? { access: 'github' } : {}),
    downloads,
  });
}

async function main() {
  const args = process.argv.slice(2);
  const version = require('../package.json').version;
  const tagIndex = args.indexOf('--tag');
  const tag = tagIndex < 0 ? 'v' + version : args[tagIndex + 1];
  if (tag !== 'v' + version) throw Error('Tag must match package.json version.');
  if (args.includes('--dry-run')) {
    const current = validate(JSON.parse(fs.readFileSync(path.join(project, 'site/downloads.json'), 'utf8')));
    if (current.version !== version) throw Error('Download manifest version differs from package.json.');
    for (const platform of ['windows', 'linux']) {
      if (!current.downloads[platform]) throw Error('Missing installer for ' + platform);
    }
    console.log('Offline dry run passed. Existing metadata is valid; live release was not queried.');
    return;
  }
  const headers = { accept: 'application/vnd.github+json' };
  if (process.env.GITHUB_TOKEN) headers.authorization = 'Bearer ' + process.env.GITHUB_TOKEN;
  async function get(endpoint) {
    const response = await fetch('https://api.github.com/repos/' + repo + endpoint, {
      headers,
      redirect: 'error',
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) throw Error('GitHub returned HTTP ' + response.status + ' for ' + endpoint);
    return response.json();
  }
  const release = await get('/releases/tags/' + encodeURIComponent(tag));
  // The API embeds only the first page of assets on a release.
  release.assets = [];
  for (let page = 1; ; page++) {
    const assets = await get('/releases/' + release.id + '/assets?per_page=100&page=' + page);
    release.assets.push(...assets);
    if (assets.length < 100) break;
  }
  const repository = await get('');
  const destination = path.join(project, 'site/downloads.json');
  const manifest = metadata(release, repository.private, version);
  if (!manifest.downloads.macos && fs.existsSync(destination)) {
    const { macosFallback } = JSON.parse(fs.readFileSync(destination, 'utf8'));
    if (macosFallback) manifest.macosFallback = macosFallback;
  }
  const output = JSON.stringify(validate(manifest), null, 2) + '\n';
  // Validation and all network calls finish before replacing the old manifest.
  const temporary = destination + '.tmp-' + process.pid;
  try {
    fs.writeFileSync(temporary, output, { flag: 'wx' });
    fs.renameSync(temporary, destination);
  } finally {
    fs.rmSync(temporary, { force: true });
  }
  console.log('Updated site/downloads.json for ' + tag);
}
if (require.main === module)
  main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
module.exports = { metadata };
