// Copyright (c) 2026 sapkan. All rights reserved.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const version = require('../package.json').version;
const tag = 'v' + version;
const beta = version.includes('-beta.');
if (process.env.GITHUB_REF !== 'refs/tags/' + tag) throw Error('Tag must match package.json.');
const gh = args => execFileSync('gh', args, { encoding: 'utf8' });
const directory = path.resolve('candidate');
const names = fs
  .readdirSync(directory)
  .filter(
    name =>
      /^Slothy-[\w.-]+\.(exe|dmg|zip|AppImage|blockmap)$/.test(name) || /^(latest|beta).*\.yml$/.test(name)
  );
for (const suffix of ['-win-x64.exe', '-mac-universal.dmg', '-mac-universal.zip', '-linux-x64.AppImage']) {
  if (!names.includes('Slothy-' + version + suffix)) throw Error('Missing installer ' + suffix);
}
const channel = beta ? 'beta' : 'latest';
for (const name of [channel + '.yml', channel + '-mac.yml', channel + '-linux.yml']) {
  if (!names.includes(name)) throw Error('Missing update metadata ' + name);
}
const assets = [];
for (const name of names.sort()) {
  if (name.startsWith('Slothy-') && !name.startsWith('Slothy-' + version + '-'))
    throw Error('Mixed artifact versions.');
  const filename = path.join(directory, name);
  const stat = fs.lstatSync(filename);
  if (!stat.isFile() || stat.size === 0) throw Error('Expected regular nonempty file ' + name);
  const hash = createHash('sha256');
  const descriptor = fs.openSync(filename, 'r');
  try {
    const buffer = Buffer.alloc(1024 * 1024);
    let bytes = fs.readSync(descriptor, buffer);
    while (bytes > 0) {
      hash.update(buffer.subarray(0, bytes));
      bytes = fs.readSync(descriptor, buffer);
    }
  } finally {
    fs.closeSync(descriptor);
  }
  assets.push({ name, bytes: stat.size, sha256: hash.digest('hex') });
}
fs.writeFileSync(
  path.join(directory, 'release-assets.json'),
  JSON.stringify({ version, assets }, null, 2) + '\n'
);
fs.writeFileSync(
  path.join(directory, 'SHA256SUMS.txt'),
  assets.map(a => a.sha256 + '  ' + a.name).join('\n') + '\n'
);
const files = [...names, 'release-assets.json', 'SHA256SUMS.txt'].map(name => path.join(directory, name));
const existing = JSON.parse(gh(['api', 'repos/{owner}/{repo}/releases?per_page=100'])).find(
  r => r.tag_name === tag
);
if (existing && !existing.draft)
  throw Error('Published release already exists. Refusing to replace its files.');
if (existing) gh(['release', 'upload', tag, ...files, '--clobber']);
else
  gh([
    'release',
    'create',
    tag,
    ...files,
    '--verify-tag',
    '--draft',
    '--title',
    'Slothy! ' + tag + (beta ? ' (unsigned beta)' : ''),
    '--generate-notes',
    ...(beta ? ['--prerelease'] : []),
  ]);
const uploaded = JSON.parse(gh(['api', 'repos/{owner}/{repo}/releases/tags/' + tag]));
const remote = JSON.parse(
  gh(['api', 'repos/{owner}/{repo}/releases/' + uploaded.id + '/assets?per_page=100'])
);
for (const file of files) {
  const bytes = fs.readFileSync(file);
  const digest = 'sha256:' + createHash('sha256').update(bytes).digest('hex');
  if (!remote.some(a => a.name === path.basename(file) && a.size === bytes.length && a.digest === digest))
    throw Error('Uploaded digest mismatch for ' + path.basename(file));
}
gh(['release', 'edit', tag, '--draft=false', '--prerelease=' + beta, '--latest=' + !beta]);
console.log('Published ' + tag + ' with verified installers, update metadata and checksums.');
