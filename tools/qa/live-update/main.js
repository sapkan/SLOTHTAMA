// Copyright (c) 2026 sapkan. All rights reserved.
const { app, BrowserWindow } = require('electron');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { generateKeyPairSync, sign } = require('node:crypto');
const { setTimeout: delay } = require('node:timers/promises');
const root = path.resolve(__dirname, '../../..');
app.setAppPath(root);
const profile = fs.mkdtempSync(path.join(app.getPath('temp'), 'sloth-live-update-qa-'));
process.on('exit', () => fs.rmSync(profile, { recursive: true, force: true }));
app.setPath('userData', profile);
const { policyBytes } = require(root + '/release-updates');
const { createContentBundle } = require(root + '/content-update');
const keys = generateKeyPairSync('ed25519');
const version = require(root + '/package.json').version;
const bundle = createContentBundle({
  source: root,
  contentVersion: '1.1.0',
  minShellVersion: version,
  maxShellVersion: version,
  privateKey: keys.privateKey,
});
const payload = {
  channel: 'beta',
  issuedAt: new Date(Date.now() - 500).toISOString(),
  expiresAt: new Date(Date.now() + 180000).toISOString(),
  rollout: 100,
  disabled: false,
  content: { version: '1.1.0', url: 'https://test.invalid/content.json' },
};
const policy = { payload, signature: sign(null, policyBytes(payload), keys.privateKey).toString('base64') };
const read = fs.readFileSync;
fs.readFileSync = function (filename, ...params) {
  if (filename === root + '/release-public.json')
    return JSON.stringify({
      channel: 'beta',
      feedUrl: 'https://test.invalid/feed.json',
      publicKey: keys.publicKey.export({ type: 'spki', format: 'pem' }),
    });
  return read.call(this, filename, ...params);
};
globalThis.fetch = async url => Response.json(url.pathname === '/feed.json' ? policy : bundle);
require(root + '/main.js');
async function until(fn, ms = 18000) {
  const start = Date.now();
  while (Date.now() - start < ms) {
    const result = await fn().catch(() => false);
    if (result) return result;
    await delay(80);
  }
  throw Error('Timed out: ' + fn);
}
app
  .whenReady()
  .then(async () => {
    const win = await until(async () => BrowserWindow.getAllWindows().find(w => w.isVisible()));
    const run = code => win.webContents.executeJavaScript(code);
    const snap = () => run('petHost.getData()');
    await until(() => run('!!document.querySelector(".care-view canvas")'));
    const before = await snap();
    await run('petHost.update({type:"check"})');
    await until(async () => (await snap()).release.available === '1.1.0');
    await run(
      'document.querySelector("#pet-launcher").click(); document.querySelector("#settings-tab").click(); document.querySelector("#pin").click(); document.querySelector("#apply-update").click()'
    );
    await delay(250);
    assert.equal((await snap()).release.version, version);
    await run('document.querySelector("#pin").click(); document.querySelector("#apply-update").click()');
    await until(() =>
      run(
        'document.querySelector("#release-status")?.textContent.includes("Content 1.1.0") && !!document.querySelector(".care-view canvas")'
      )
    );
    assert.equal((await snap()).save.dna.slothId, before.save.dna.slothId);
    assert.ok(fs.existsSync(path.join(profile, 'content-backups', '1.1.0.sloth')));
    console.log(
      'Signed content verified, pinned dock blocked activation, and overlay reloaded with save preserved.'
    );
    win.webContents.forcefullyCrashRenderer();
    await until(() =>
      run(
        `document.querySelector("#release-status")?.textContent.includes("Content ${version}") && !!document.querySelector(".care-view canvas")`
      )
    );
    assert.equal((await snap()).save.dna.slothId, before.save.dna.slothId);
    console.log('A renderer crash during the health window rolled back to bundled content.');
    app.quit();
  })
  .catch(e => {
    console.error(e);
    app.exit(1);
  });
