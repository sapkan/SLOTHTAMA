// Copyright (c) 2026 sapkan. All rights reserved.
// Run against a CI installer in an isolated profile. No real user data is read.
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const { chromium } = require('playwright');
const { openSave, readBundle } = require('../../save');
const items = require('../../items.json');
const verifyEffects = require('./overlay-effects.cjs');

function terminateGroup(pid) {
  try {
    process.kill(-pid, 'SIGTERM');
  } catch (error) {
    if (error.code !== 'ESRCH') throw error;
  }
}

async function run() {
  const executable = path.resolve(process.argv[2]);
  fs.accessSync(executable);
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'slothy-packaged-'));
  const profile = path.join(root, 'profile');
  const file = path.join(profile, 'sloth-save.json');
  const fixture = fs.readFileSync(path.join(__dirname, 'fixtures/pre-slothy.sloth'), 'utf8');
  const golden = readBundle(fixture).state;
  // Keep the retired purchase in this fixture to test upgrades.
  golden.inventory = { ...golden.inventory, fireflies: 1, 'velvet-hammock': 1 };
  openSave(file, { items }).importState(golden);
  const linux = process.platform === 'linux';
  const args = ['--user-data-dir=' + profile, '--remote-debugging-port=0'];
  if (linux) args.push('--no-sandbox', '--ozone-platform=x11');
  if (process.env.SLOTH_QA_SOFTWARE === '1' || (linux && process.env.CI)) {
    args.push('--use-gl=angle', '--use-angle=gl', '--ignore-gpu-blocklist', '--disable-gpu-compositing');
  }
  if (process.platform === 'darwin' && process.env.CI) {
    // Hosted Intel Macs can lack a Metal device. Exercise the shipped shaders
    // with ANGLE software rendering only in the isolated package test.
    args.push(
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist'
    );
    console.log('macOS CI requested ANGLE SwiftShader');
  }
  const child = spawn(executable, args, {
    detached: linux,
    env: { ...process.env, APPIMAGE_EXTRACT_AND_RUN: '1', XDG_CONFIG_HOME: root, TMPDIR: root },
    stdio: ['ignore', 'ignore', 'pipe'],
  });
  let browser;
  let output = '';
  child.stderr.on('data', data => {
    output = (output + data).slice(-8192);
  });
  try {
    const portFile = path.join(profile, 'DevToolsActivePort');
    let port;
    for (let i = 0; i < 240 && child.exitCode == null; i++) {
      try {
        const [candidate] = fs.readFileSync(portFile, 'utf8').split(/\r?\n/);
        if (/^\d+$/.test(candidate) && Number(candidate) > 0 && Number(candidate) <= 65535) {
          port = candidate;
          break;
        }
      } catch (error) {
        // On Windows the file can be visible before Chromium releases the write handle.
        if (!['ENOENT', 'EBUSY', 'EPERM'].includes(error.code)) throw error;
      }
      await delay(200);
    }
    if (!port) throw Error('No readable DevTools endpoint from packaged app. ' + output);
    browser = await chromium.connectOverCDP('http://127.0.0.1:' + port);
    const context = browser.contexts()[0];
    const page = context.pages()[0] || (await context.waitForEvent('page', { timeout: 20000 }));
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.waitForFunction(() => document.querySelector('#care-panel canvas') && window.petHost);
    assert.equal(await page.title(), 'Slothy!');
    const state = await page.evaluate(() => window.petHost.getData());
    assert.deepEqual(state.save.dna, golden.dna);
    assert.deepEqual(state.save.equipped, golden.equipped);
    assert.deepEqual(state.save.inventory, golden.inventory);
    assert.equal(state.status.readOnly, false);
    assert.equal(await page.locator('#playtest-controls, .bt-code, #open-3d').count(), 0);
    try {
      await page.waitForFunction(
        () => window.SlothyPlayable?.isReady() || document.documentElement.dataset.slothy3d === 'unavailable',
        null,
        { timeout: 60000 }
      );
      assert.equal(await page.evaluate(() => !!window.SlothyPlayable?.isReady()), true);
    } catch (error) {
      const status = await page.evaluate(() => ({
        renderer: document.documentElement.dataset.slothy3d,
        backend: document.documentElement.dataset.slothyBackend,
        hidden: document.hidden,
        canvas: document.querySelector('body > canvas')?.width,
        webgl2: !!document.createElement('canvas').getContext('webgl2'),
      }));
      console.error('Packaged 3D startup failed', status, errors);
      throw error;
    }
    console.log(
      '3D renderer ready',
      await page.evaluate(() => document.documentElement.dataset.slothyBackend)
    );
    assert.equal(state.release.version, require('../../package.json').version);
    const launcher = page.locator('#pet-launcher');
    const box = await launcher.boundingBox();
    assert.ok(box && box.x < 100 && box.y < 100);
    await page.waitForFunction(() => {
      const canvas = document.querySelector('body > canvas');
      if (!canvas?.width || !canvas.height) return false;
      const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
      return data.some((v, i) => i % 4 === 3 && v > 150) && data[3] === 0;
    });
    // An OS cursor parked at the origin can reveal the dock during startup.
    // A blind toggle would then close it. Exercise the same closed-to-open
    // transition regardless of the runner's initial cursor position.
    const panel = page.locator('#pet-panel.open');
    const action = panel.locator('.care-actions button').first();
    const initiallyOpen = await launcher.getAttribute('aria-expanded');
    console.log(
      'Initial dock expanded:',
      initiallyOpen,
      'launcher class:',
      await launcher.getAttribute('class')
    );
    if (initiallyOpen === 'true') {
      await action.waitFor();
      await page.locator('#pet-close').evaluate(button => button.click());
      await panel.waitFor({ state: 'detached' });
    }
    assert.equal(await launcher.getAttribute('aria-expanded'), 'false');
    await launcher.click();
    await action.waitFor();
    assert.equal(await launcher.getAttribute('aria-expanded'), 'true');
    await page.locator('#pin').click();
    await page.waitForFunction(() => document.querySelector('#pin').getAttribute('aria-pressed') === 'true');
    await page.locator('#pet-close').click();
    await panel.waitFor({ state: 'detached' });
    assert.equal(await launcher.getAttribute('aria-expanded'), 'false');
    await launcher.click();
    await action.waitFor();
    assert.equal(await page.locator('#pin').getAttribute('aria-pressed'), 'true');
    await page.locator('#boutique-tab').click();
    assert.equal(await page.getByText('Velvet hammock', { exact: true }).count(), 0);
    const background = page.getByLabel('Preview background');
    const viewport = page.getByLabel('Live outfit preview');
    const rooms = [];
    for (const name of ['Seaside', 'Sunset', 'Starlight', 'Glade']) {
      await background.selectOption(name);
      await page.waitForFunction(room => document.querySelector('#pet-ui').dataset.room === room, name);
      const scenery = await viewport.evaluate(canvas => getComputedStyle(canvas).backgroundImage);
      assert.notEqual(scenery, 'none');
      assert.equal(
        await page.locator('.care-view').evaluate(view => getComputedStyle(view).backgroundImage),
        scenery
      );
      rooms.push(scenery);
      assert.equal(await page.evaluate(() => window.petHost.getData().then(data => data.save.room)), name);
      assert.equal(await page.locator('.bt-notice').textContent(), name + ' background applied.');
    }
    assert.equal(new Set(rooms).size, rooms.length, 'each saved background must paint differently');
    const dressed = await page.evaluate(() => window.petHost.getData().then(data => data.save));
    assert.deepEqual(dressed.equipped, state.save.equipped);
    assert.deepEqual(dressed.inventory, state.save.inventory);
    assert.equal(dressed.stats.coins, state.save.stats.coins);
    console.log(
      'All four preview backgrounds changed and saved without changing inventory, outfits or coins.'
    );
    await page.locator('#hide-slothy').click();
    await page.waitForFunction(() => document.querySelector('body > canvas').width === 1);
    assert.equal(await launcher.isVisible(), true);
    assert.equal(await launcher.evaluate(button => getComputedStyle(button).animationName), 'none');
    await launcher.click();
    await page.waitForFunction(() => document.querySelector('body > canvas').width > 1);
    console.log('Hiding released the overlay backing store. The portrait restored the canvas.');
    await verifyEffects(page);
    const after = await page.evaluate(() => petHost.getData().then(data => data.save));
    assert.deepEqual(after.inventory, state.save.inventory);
    assert.deepEqual(after.equipped, state.save.equipped);
    assert.equal(after.stats.coins, state.save.stats.coins);
    assert.deepEqual(errors, []);
    console.log(
      'Packaged overlay painted on transparent canvas, closed and reopened the pinned dock and retained the golden profile.'
    );
  } finally {
    if (browser) await browser.close().catch(() => {});
    // The AppImage launcher forks Electron. Terminate only the test's own
    // detached group so its descendants cannot keep the output pipe open.
    if (linux && child.pid) terminateGroup(child.pid);
    else if (child.exitCode === null) child.kill();
    child.stderr.destroy();
    for (let i = 0; i < 25 && child.exitCode === null && !child.signalCode; i++) await delay(200);
    fs.rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 250 });
  }
}
run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
