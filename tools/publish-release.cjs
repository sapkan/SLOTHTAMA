// Copyright (c) 2026 sapkan. All rights reserved.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');

async function main() {
  const {
    GH_REPO: repo,
    SLOTH_RELEASE_ID: id,
    SLOTH_RELEASE_TAG: tag,
    SLOTH_RELEASE_PLATFORM: platform,
  } = process.env;
  const version = require(path.resolve('package.json')).version;
  const beta = version.includes('-beta.');
  const targets = {
    win: { files: ['win-x64.exe'], update: '' },
    mac: { files: ['mac-universal.dmg', 'mac-universal.zip'], update: '-mac' },
    linux: { files: ['linux-x64.AppImage'], update: '-linux' },
  };
  const target = targets[platform];
  if (!repo || !/^\d+$/.test(id || '') || tag !== 'v' + version || !target)
    throw Error('A matching release tag, release ID and platform are required.');

  const gh = args => execFileSync('gh', args, { encoding: 'utf8' });
  const endpoint = 'repos/' + repo + '/releases/' + id;
  const release = JSON.parse(gh(['api', endpoint]));
  if (release.tag_name !== tag || release.prerelease !== beta)
    throw Error('The existing release does not match this tag and release channel.');

  const directory = path.resolve('dist');
  const installers = target.files.map(suffix => 'Slothy-' + version + '-' + suffix);
  const latest = 'latest' + target.update + '.yml';
  const betaFile = 'beta' + target.update + '.yml';
  // GitHub builds may emit the default channel filename even for prereleases.
  // Keep the generated update data intact and publish it under the beta channel.
  if (beta && !fs.existsSync(path.join(directory, betaFile)))
    fs.copyFileSync(path.join(directory, latest), path.join(directory, betaFile), fs.constants.COPYFILE_EXCL);
  const channelFile = beta ? betaFile : latest;
  const names = [...installers, channelFile];
  for (const installer of installers) {
    const blockmap = installer + '.blockmap';
    if (fs.existsSync(path.join(directory, blockmap))) names.push(blockmap);
  }

  async function hashFile(name) {
    const filename = path.join(directory, name);
    const stat = fs.lstatSync(filename);
    if (!stat.isFile() || stat.size === 0) throw Error('Expected a regular nonempty file: ' + name);
    const hash = createHash('sha256');
    for await (const chunk of fs.createReadStream(filename)) hash.update(chunk);
    return { name, bytes: stat.size, sha256: hash.digest('hex') };
  }

  const assets = await Promise.all(names.map(hashFile));
  // Per-platform records let two publishing jobs attach files to the same
  // release without racing to overwrite a shared checksum file.
  const metadata = 'release-assets-' + platform + '.json';
  const checksums = 'SHA256SUMS-' + platform + '.txt';
  fs.writeFileSync(path.join(directory, metadata), JSON.stringify({ version, assets }, null, 2) + '\n');
  fs.writeFileSync(
    path.join(directory, checksums),
    assets.map(asset => asset.sha256 + '  ' + asset.name).join('\n') + '\n'
  );
  const expected = [...assets, ...(await Promise.all([metadata, checksums].map(hashFile)))];
  const list = () => JSON.parse(gh(['api', endpoint + '/assets?per_page=100']));
  const matches = (local, remote) =>
    remote?.state === 'uploaded' && remote.size === local.bytes && remote.digest === 'sha256:' + local.sha256;

  const existing = new Map(list().map(asset => [asset.name, asset]));
  const missing = [];
  for (const asset of expected) {
    const remote = existing.get(asset.name);
    if (!remote) missing.push(path.join(directory, asset.name));
    else if (!matches(asset, remote))
      throw Error('Refusing to replace a different release asset: ' + asset.name);
  }
  if (missing.length) gh(['release', 'upload', tag, '--repo', repo, ...missing]);

  const uploaded = new Map(list().map(asset => [asset.name, asset]));
  for (const asset of expected) {
    if (!matches(asset, uploaded.get(asset.name))) throw Error('Uploaded digest mismatch: ' + asset.name);
    console.log(asset.name + ' · ' + asset.bytes + ' bytes · SHA-256 ' + asset.sha256);
  }

  // An installer is ready only after this job has verified every uploaded digest.
  // Keep the release private until all three platform checks have completed.
  const marker = 'verified-' + platform + '.txt';
  fs.writeFileSync(path.join(directory, marker), tag + '\n');
  if (!uploaded.has(marker)) gh(['release', 'upload', tag, '--repo', repo, path.join(directory, marker)]);
  const complete = new Set(
    list()
      .filter(a => a.state === 'uploaded')
      .map(a => a.name)
  );
  if (release.draft && !Object.keys(targets).every(key => complete.has('verified-' + key + '.txt'))) {
    console.log('Verified ' + platform + '. Waiting for the other platforms before publishing.');
    return;
  }
  if (release.draft)
    gh([
      'release',
      'edit',
      tag,
      '--repo',
      repo,
      '--draft=false',
      '--prerelease=' + beta,
      '--latest=' + !beta,
    ]);
  console.log('Published ' + platform + ' assets for ' + tag + ': ' + release.html_url);
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
