// Copyright (c) 2026 sapkan. All rights reserved.
const { app, BrowserWindow, dialog, Menu } = require('electron');
const path = require('node:path');
const os = require('node:os');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { setTimeout: delay } = require('node:timers/promises');
const failures = [];
const project = process.env.PET_PROJECT || path.resolve(__dirname, '../../..');
app.setAppPath(project);
const check3D = !process.argv.includes('--slothy-2d');
app.on('browser-window-created', (_event, win) => {
  win.webContents.on('console-message', event => {
    if (event.level === 'error') failures.push(event.message);
    console.log('renderer:', event.message);
  });
});
const mockHome = fs.mkdtempSync(path.join(os.tmpdir(), 'sloth-electron-qa-'));
app.setPath('userData', mockHome);
process.on('exit', () => fs.rmSync(mockHome, { force: true, recursive: true }));
const saveFile = mockHome + '/sloth-save.json';
const initTime = Date.now() - 2 * 3600000;
fs.writeFileSync(
  saveFile,
  JSON.stringify({
    version: 1,
    updatedAt: initTime,
    wellness: { leaves: 3 },
    stats: { energy: 95, hunger: 20, affection: 0, coins: 305 },
  })
);
require(project + '/save').openSave(saveFile, { now: initTime });
const backupPath = path.join(mockHome, 'exported.sloth');
dialog.showSaveDialog = async () => ({ canceled: false, filePath: backupPath });
dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [backupPath] });
dialog.showMessageBox = async () => ({ response: 1 });
let trayMenu;
const buildMenu = Menu.buildFromTemplate;
Menu.buildFromTemplate = function (template) {
  const menu = buildMenu.call(this, template);
  if (menu.items.some(item => item.label === 'Show sloth')) trayMenu = menu;
  return menu;
};
require(project + '/main.js');

async function until(check, ms = 12500) {
  for (let end = Date.now() + ms; Date.now() < end; ) {
    const result = await check();
    if (result) return result;
    await delay(45);
  }
  throw new Error('Timed out: ' + check);
}
const upgraded = fs.existsSync(path.join(project, 'recovery-ui.js'));
const started = performance.now();
app
  .whenReady()
  .then(async () => {
    const win = await until(() => BrowserWindow.getAllWindows().find(w => w.isVisible()));
    const run = code => win.webContents.executeJavaScript(code);
    await until(() => run('!!document.querySelector(".care-view canvas")'));
    if (check3D) {
      await until(() => run('window.SlothyPlayable?.isReady() && !!SlothyPlayable.grab({x:0,y:0})'), 45000);
      console.log('default desktop launch rendered the interactive 3D pet');
    }
    console.log('startup_ms', Math.round(performance.now() - started));
    await run(`{
      const box=document.querySelector('#pet-launcher').getBoundingClientRect();
      window.dispatchEvent(new PointerEvent('pointermove', {
        clientX:box.x+box.width/2, clientY:box.y+box.height/2, pointerType:'mouse'
      }));
    }`);
    await delay(650);
    assert.equal(await run('document.querySelector("#pet-panel").classList.contains("open")'), false);
    console.log('hovering the portrait leaves controls closed');
    await run(`window.frameSamples=[];
  const canvas=document.querySelector("body > canvas");
  const original=CanvasRenderingContext2D.prototype.clearRect;
  window.stopSampling=()=>{CanvasRenderingContext2D.prototype.clearRect=original;return frameSamples};
  CanvasRenderingContext2D.prototype.clearRect=function(...args) {
    if(this.canvas===canvas && performance.now() - (frameSamples.at(-1) ?? -Infinity)>4) frameSamples.push(performance.now());
    return original.apply(this,args);
  }; void 0;`);
    // Cold fur caches can take longer than the sample window on software graphics.
    await until(() => run('frameSamples.length >= 2'), 30000);
    await delay(4200);
    const samples = await run('stopSampling()');
    const gaps = samples
      .slice(1)
      .map((t, i) => t - samples[i])
      .filter(t => t > 4)
      .sort((a, b) => a - b);
    assert.ok(gaps.length, 'Expected distinct painted frames');
    console.log(
      'frames',
      gaps.length + 1,
      'fps',
      1000 / gaps[Math.floor(gaps.length / 2)],
      'p95_ms',
      gaps[Math.floor(gaps.length * 0.95)]
    );
    if (upgraded) {
      await run('document.querySelector("#pet-launcher").click()');
      await until(() => run('document.querySelector("#pet-panel").classList.contains("open")'));
      const click = selector => run('document.querySelector(' + JSON.stringify(selector) + ').click()');
      // Synthetic clicks leave the native pointer in another window.
      // Pin the dock for this multi-step session, then test hiding separately.
      await click('#pin');
      await until(() => run('document.querySelector("#pet-panel").classList.contains("open")'));
      const snapshot = () => run('petHost.getData().then(data=>data.save)');
      const initial = await snapshot();
      assert.equal(initial.wellness.moment, 'brush');
      await click('.care-brush');
      await click('.care-view');
      await until(async () => (await snapshot()).wellness.moment === null);
      assert.equal((await snapshot()).wellness.bond, 1);
      assert.equal((await snapshot()).stats.coins, initial.stats.coins + 15);
      await until(() => run('document.querySelector(".care-brush small").textContent==="For fun"'));
      await click('.care-brush');
      await click('.care-view');
      await until(() =>
        run('document.querySelector(".care-thought").textContent.includes("relaxes under the brush")')
      );
      assert.equal((await snapshot()).wellness.bond, 1);
      await click('.care-actions button');
      await until(() =>
        run(
          'document.querySelector(".care-thought").textContent.includes(document.querySelector(".care-name").textContent) && !document.querySelector(".care-thought").textContent.includes("under the brush")'
        )
      );
      await click('.care-progress summary');
      assert.equal(await run('document.querySelector(".care-progress").open'), true);
      await click('#boutique-tab');
      if (check3D) {
        const before = await snapshot();
        const result = await run(`(()=>{
          const select = document.querySelector('.bt-studio select');
          const pick=(field,value)=>{
            field.value=value;
            field.dispatchEvent(new Event('change'));
          };
          const controls=[...document.querySelectorAll('.bt-mix select')];
          for(const group of SlothFashion.collections){
            pick(select,group.key);
            const button=document.querySelector('.bt-studio button');
            if(button.hidden) throw Error('Hidden 3D try-on');
            button.click();
            if(controls.some(input=>!input.value.startsWith(group.key+'-')))throw Error('Incomplete '+group.name);
          }
          pick(controls[0],'briar-outfit');
          pick(controls[4],'crown');
          return controls.map(input=>input.value);
        })()`);
        assert.deepEqual(result, [
          'briar-outfit',
          'snow-layer',
          'snow-pants',
          'snow-shoes',
          'crown',
          'snow-accessory',
        ]);
        await delay(1400);
        assert.ok(
          await run("SlothyPlayable.isReady() && document.querySelector('.bt-save-form button').disabled")
        );
        await click('.bt-studio button:last-child');
        await run(
          "document.querySelector('.bt-studio select').selectedIndex=0;document.querySelector('.bt-studio select').dispatchEvent(new Event('change'))"
        );
        const after = await snapshot();
        assert.deepEqual(after.inventory, before.inventory);
        assert.deepEqual(after.equipped, before.equipped);
        assert.deepEqual(after.looks, before.looks);
        assert.equal(after.stats.coins, before.stats.coins);
        console.log('Eight 3D collections, six independent slots and no try-on purchases verified');
      }
      await click('.bt-shortcuts .bt-fast');
      const preview = '[aria-label="Preview Harbor tee"]';
      await click(preview);
      await until(() => run('!!document.querySelector(".bt-preview .fitting")'));
      await click('[aria-label="Collect free Harbor tee"]');
      await until(() => run('!!document.querySelector(\'[aria-label="Equip Harbor tee"]\')'));
      await click('[aria-label="Equip Harbor tee"]');
      await until(async () => (await snapshot()).equipped.outfit === 'harbor');
      await click('[aria-label="Ocean dye"]');
      await until(async () => (await snapshot()).dye === 'Ocean');
      await click('[aria-label="Buy Clover checks for 125 coins"]');
      await until(() => run('!!document.querySelector(\'[aria-label="Equip Clover checks"]\')'));
      await click('[aria-label="Equip Clover checks"]');
      await until(async () => (await snapshot()).equipped.outfit === 'clover');
      const dressed = await snapshot();
      assert.equal(dressed.stats.coins, initial.stats.coins + 15 - 125);
      assert.equal(dressed.inventory.harbor, 1);
      console.log('single-tap care, pet feedback, free gift, try-on, dye and outfit swap verified');
      assert.equal(await run('document.querySelector(".bt-code") === null'), true);
      const denied = await run('petHost.dispatch({type:"redeem-code",code:"example"})');
      assert.equal(denied.ok, false);
      assert.equal((await snapshot()).stats.coins, dressed.stats.coins);
      console.log('Boutique test credits are unavailable');
      await run(
        'document.querySelector("#dna-tab").click(); document.querySelector(".recovery-code").open=true'
      );
      await until(() => run('document.querySelector(".recovery-code code").textContent.length>20'));
      const before = await run('petHost.getData().then(d=>d.save.dna)');
      const typeName = value =>
        run(`{
          const field = document.querySelector('.rename-sloth input');
          field.focus();
          field.value = ${JSON.stringify(value)};
          field.dispatchEvent(new Event('input', { bubbles: true }));
        }`);
      const submitName = () => click('.rename-sloth button[type=submit]');
      const readName = () => run('document.querySelector(".rename-sloth input").value');
      await typeName('');
      await submitName();
      assert.equal(await run('document.querySelector(".rename-sloth input").ariaInvalid'), 'true');
      assert.ok(await run('document.querySelector(".rename-feedback").textContent'));
      assert.equal((await snapshot()).dna.name, before.name);
      await typeName('Unsaved');
      await click('.rename-sloth button[type=button]');
      assert.equal(await readName(), before.name);
      assert.equal((await snapshot()).dna.name, before.name);
      const longName = 'W'.repeat(36);
      await typeName(longName);
      await submitName();
      await until(async () => (await snapshot()).dna.name === longName);
      await until(() => run('!document.querySelector(".rename-sloth input").readOnly'));
      // Constrain the scrollport as a short display with the on-screen keyboard up would.
      const clearOfActions = await run(`(() => {
        const panel = document.querySelector('#pet-panel');
        const form = panel.querySelector('.rename-sloth');
        const previous = panel.style.cssText;
        try {
          if (!panel.classList.contains('open')) return false;
          panel.style.width = '242px';
          panel.style.maxHeight = '180px';
          form.scrollIntoView({block: 'center'});
          const field = form.querySelector('input').getBoundingClientRect();
          const dock = panel.getBoundingClientRect();
          return field.width > 0 && field.left >= dock.left && field.right <= dock.right &&
            [...form.querySelectorAll('button')].every(button => {
              const bounds = button.getBoundingClientRect();
              return bounds.top >= field.bottom && bounds.left >= dock.left &&
                bounds.right <= dock.right && bounds.height >= 44;
            });
        } finally {
          panel.style.cssText = previous;
        }
      })()`);
      assert.ok(clearOfActions, 'The name and both actions must fit without overlap');
      await typeName('Almond');
      await submitName();
      await until(() => run('document.querySelector(".sloth-name").textContent==="Almond"'));
      await until(() => run('!document.querySelector(".rename-sloth input").readOnly'));
      const after = await run('petHost.getData().then(d=>d.save.dna)');
      assert.equal(before.slothId, after.slothId);
      assert.ok(fs.readdirSync(saveFile + '.journal').length >= 2);
      const reopened = require(project + '/save').openSave(saveFile, {
        items: require(project + '/items.json'),
      });
      assert.equal(reopened.get().dna.name, 'Almond');
      assert.deepEqual(reopened.get().equipped, dressed.equipped);
      console.log('certificate, QR, empty and long names, layout, cancel, rename and reopened save verified');
      await click('.backup-out');
      await until(() =>
        run('document.querySelector(".recovery-feedback").textContent==="Backup downloaded."')
      );
      const { readBundle } = require(project + '/save');
      assert.equal(readBundle(fs.readFileSync(backupPath, 'utf8')).state.dna.name, 'Almond');
      await run('petHost.dispatch({type:"rename",name:"Juniper"})');
      await click('.backup-in');
      await until(() =>
        run('document.querySelector(".recovery-feedback").textContent==="Your sloth is ready."')
      );
      assert.equal((await snapshot()).dna.name, 'Almond');
      console.log('backup exported and restored through Electron IPC');
      assert.equal(
        await run('document.querySelector("#hide-slothy").getBoundingClientRect().height >= 44'),
        true
      );
      await click('#pin');
      await click('#hide-slothy');
      await until(() =>
        run('document.querySelector("#pet-launcher").getAttribute("aria-label")==="Show Slothy"')
      );
      assert.ok(win.isVisible());
      assert.equal(await run('document.querySelector("body > canvas").hidden'), true);
      await click('#pet-launcher');
      await until(() => run('!document.querySelector("body > canvas").hidden'));
      assert.equal((await snapshot()).dna.name, 'Almond');
      console.log('Hide Slothy keeps the portrait available to restore the same pet');
      await run('window.cursorUpdates=0; petHost.onCursor(()=>window.cursorUpdates++); void 0;');
      await delay(120);
      const updates = await run('window.cursorUpdates');
      win.close();
      await until(() =>
        run('document.querySelector("#pet-launcher").getAttribute("aria-label")==="Show Slothy"')
      );
      assert.ok(win.isVisible());
      assert.equal(await run('petHost.dispatch({type:"pet"}).then(result=>result.ok)'), false);
      trayMenu.items.find(item => item.label === 'Show sloth').click();
      await until(() => run('!document.querySelector("body > canvas").hidden'));
      await until(() => run('window.cursorUpdates > ' + updates));
      console.log('close-to-portrait and stationary-cursor tracking after reopening verified');
      win.focus();
      await click('#pet-close');
      const portraitBounds = () =>
        run('document.querySelector("#pet-launcher").getBoundingClientRect().toJSON()');
      const start = await portraitBounds();
      assert.ok(start.width >= 44 && start.width <= 45 && start.height === start.width);
      const x = Math.round(start.x + start.width / 2);
      const y = Math.round(start.y + start.height / 2);
      const endX = win.getContentBounds().width - 35;
      const endY = win.getContentBounds().height - 65;
      win.webContents.sendInputEvent({ type: 'mouseMove', x, y });
      win.webContents.sendInputEvent({ type: 'mouseDown', x, y, button: 'left', clickCount: 1 });
      await until(() => run('document.querySelector("#pet-launcher").matches(":active")'));
      await delay(210);
      assert.deepEqual(await portraitBounds(), start, 'pressing the launcher must preserve its input region');
      win.webContents.sendInputEvent({
        type: 'mouseMove',
        x: endX,
        y: endY,
        button: 'left',
        modifiers: ['leftButtonDown'],
      });
      await until(async () => (await portraitBounds()).x > start.x + 50);
      win.webContents.sendInputEvent({ type: 'mouseUp', x: endX, y: endY, button: 'left', clickCount: 1 });
      await until(() => run('!!JSON.parse(localStorage.getItem("sloth-ui-v1")).portraitPosition'));
      assert.equal(await run('document.querySelector("#pet-panel").classList.contains("open")'), false);
      const moved = await portraitBounds();
      await click('#pet-launcher');
      await until(() =>
        run(`(() => {
          const panel = document.querySelector('#pet-panel');
          const dock = panel.getBoundingClientRect();
          const bubble = document.querySelector('#pet-launcher').getBoundingClientRect();
          return panel.classList.contains('open') && dock.bottom <= bubble.top &&
            dock.left >= 0 && dock.right <= innerWidth && dock.top >= 0;
        })()`)
      );
      console.log('portrait drag leaves the dock closed, and clicking opens it in bounds above the portrait');
      await click('#settings-tab');
      const petSize = () => run('document.querySelector("#pet-size").valueAsNumber');
      assert.equal(await petSize(), 100);
      await run(`{
        const size = document.querySelector('#pet-size');
        size.value = '135';
        size.dispatchEvent(new Event('input', { bubbles: true }));
        size.dispatchEvent(new Event('change', { bubbles: true }));
      }`);
      assert.equal(await petSize(), 135);
      assert.equal(await run('JSON.parse(localStorage.getItem("sloth-ui-v1")).size'), 135);
      const loaded = new Promise(resolve => win.webContents.once('did-finish-load', resolve));
      const stopped = new Promise(resolve => win.webContents.once('render-process-gone', resolve));
      const waitForStage = (event, message) =>
        Promise.race([
          event,
          delay(12500).then(() => {
            throw Error(message);
          }),
        ]);
      win.webContents.forcefullyCrashRenderer();
      await waitForStage(stopped, 'Renderer did not stop after the crash request');
      await waitForStage(loaded, 'Renderer did not reload after stopping');
      await until(() => run('!!document.querySelector(".care-view canvas")'));
      await until(() => run('!document.querySelector("#pet-ui").hidden'));
      assert.deepEqual(await portraitBounds(), moved);
      assert.equal(await petSize(), 135);
      await click('#reset-size');
      assert.equal(await petSize(), 100);
      console.log('pet size survives renderer reload and can be reset');
      await run('document.querySelector("#reset-portrait").click()');
      assert.deepEqual(await portraitBounds(), start);
      console.log('portrait position survives renderer reload and can be reset');
      assert.equal(await run('petHost.getData().then(d=>d.save.dna.name)'), 'Almond');
      const restored = await snapshot();
      assert.equal(restored.wellness.bond, 1);
      assert.equal(restored.wellness.moment, null);
      assert.equal(restored.dye, 'Ocean');
      assert.deepEqual(restored.equipped, dressed.equipped);
      assert.deepEqual(restored.inventory, dressed.inventory);
      assert.equal(restored.stats.coins, dressed.stats.coins);
      console.log('forced renderer crash recovered the renamed sloth, care and wardrobe');
      await click('#boutique-tab');
      await click('.bt-looks summary');
      await run(`{
        const form = document.querySelector('.bt-save-form');
        form.querySelector('input').value = 'Almond at sea';
        form.requestSubmit();
      }`);
      await until(() =>
        run(
          '!!document.querySelector(".bt-saved .bt-fast") && !document.querySelector(".bt-wardrobe button").disabled'
        )
      );
      await click('.bt-wardrobe button');
      await until(async () => (await snapshot()).fur !== restored.fur);
      const mixed = await snapshot();
      assert.ok(mixed.equipped.pants && mixed.equipped.shoes);
      assert.equal(mixed.stats.coins, restored.stats.coins);
      await until(() => run('!document.querySelector(".bt-wardrobe button").disabled'));
      await click('[aria-label="Wear Almond at sea"]');
      await until(async () => (await snapshot()).fur === restored.fur);
      const worn = await snapshot();
      assert.deepEqual(worn.equipped, restored.equipped);
      assert.equal(worn.dye, restored.dye);
      assert.equal(worn.stats.coins, restored.stats.coins);
      console.log('named outfit, free randomization and restoring the original clothes and dye verified');
    }
    const hours = Number(process.env.SLOTH_SOAK_HOURS || 0);
    if (hours > 0) {
      const baseline = await run('performance.memory.usedJSHeapSize');
      const until = Date.now() + hours * 3600000;
      let peak = baseline;
      while (Date.now() < until) {
        // Exercise the dock with saves in progress and check that JS heap
        // remains bounded after GC cycles during a long session.
        await run('document.querySelector("#pet-launcher").click()');
        const state = await run('petHost.getData().then(data=>data.save.dna.slothId)');
        assert.match(state, /^[a-f0-9-]{36}$/);
        const bytes = await run('performance.memory.usedJSHeapSize');
        peak = Math.max(bytes, peak);
        console.log('heap_bytes', bytes, 'peak', peak);
        await delay(Math.min(30000, Math.max(0, until - Date.now())));
      }
      assert.ok(peak - baseline < 96 * 1024 * 1024, 'Heap grew more than 96 MiB');
    }
    assert.deepEqual(failures, []);
    app.quit();
  })
  .catch(e => {
    console.error(e);
    app.exit(1);
  });
