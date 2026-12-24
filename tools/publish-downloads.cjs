// Copyright (c) 2026 sapkan. All rights reserved.
'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { setTimeout: delay } = require('node:timers/promises');
const { validate, verifyAsset } = require('./site-downloads.cjs');

async function main() {
  const { CLOUDFLARE_API_TOKEN: token, CLOUDFLARE_ACCOUNT_ID: account, GITHUB_ENV: envFile } = process.env;
  if (!token || !/^[a-f0-9]{32}$/.test(account || '') || !envFile)
    throw Error('Run in the deploy workflow with Cloudflare R2 credentials configured.');
  const manifest = validate(JSON.parse(fs.readFileSync(path.join(__dirname, '../site/downloads.json'))));
  const assets = Object.values(manifest.downloads).filter(Boolean);
  if (!assets.length) throw Error('The release manifest contains no installers.');

  const bucket = 'slothy-public-installers';
  const endpoint = 'https://api.cloudflare.com/client/v4/accounts/' + account + '/r2/buckets';
  async function api(method, suffix, body) {
    const response = await fetch(endpoint + suffix, {
      method,
      headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(30000),
    });
    const data = await response.json();
    if (!response.ok || !data.success) {
      const errors = data.errors?.map(error => error.code + ' ' + error.message).join('; ');
      throw Error('R2 ' + method + ' ' + suffix + ' returned HTTP ' + response.status + ': ' + errors);
    }
    return data.result;
  }

  const listing = await api('GET', '?name_contains=' + bucket);
  if (!listing.buckets.some(item => item.name === bucket)) await api('POST', '', { name: bucket });

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'slothy-installers-'));
  try {
    execFileSync(
      'gh',
      [
        'release',
        'download',
        'v' + manifest.version,
        '--dir',
        dir,
        ...assets.flatMap(asset => ['--pattern', asset.name]),
      ],
      { stdio: 'inherit' }
    );
    for (const asset of assets) {
      const file = path.join(dir, asset.name);
      const digest = createHash('sha256');
      for await (const chunk of fs.createReadStream(file)) digest.update(chunk);
      if (fs.statSync(file).size !== asset.bytes || digest.digest('hex') !== asset.sha256)
        throw Error('Release file failed verification: ' + asset.name);
    }
    for (const asset of assets) {
      execFileSync(
        'npm',
        [
          'exec',
          '--no',
          '--',
          'wrangler',
          'r2',
          'object',
          'put',
          bucket + '/' + asset.name,
          '--remote',
          '--file',
          path.join(dir, asset.name),
          '--content-type',
          'application/octet-stream',
          '--content-disposition',
          'attachment; filename="' + asset.name + '"',
        ],
        { stdio: 'inherit' }
      );
    }
    const managedDomain = '/' + bucket + '/domains/managed';
    const current = await api('GET', managedDomain);
    const result = current.enabled ? current : await api('PUT', managedDomain, { enabled: true });
    if (!result.enabled || !/^pub-[a-f0-9]+\.r2\.dev$/i.test(result.domain))
      throw Error('R2 did not return an enabled public download domain.');
    const base = 'https://' + result.domain + '/';
    console.log('Checking public download base:', base);
    for (const asset of assets) {
      const publicAsset = { ...asset, url: new URL(asset.name, base).href };
      for (let attempt = 1; ; attempt++) {
        try {
          await verifyAsset(publicAsset);
          break;
        } catch (error) {
          if (attempt >= 7 || !/^Asset returned HTTP (401|403|404|429|50[0234])$/.test(error.message))
            throw error;
          console.log(asset.name + ': ' + error.message + '. Retrying public verification in 10 seconds.');
          await delay(10000);
        }
      }
      console.log('Verified public installer:', asset.name, asset.bytes, 'bytes', asset.sha256);
    }
    fs.appendFileSync(envFile, 'SLOTHY_DOWNLOAD_BASE_URL=' + base + '\n');
    console.log('Public download base:', base);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
