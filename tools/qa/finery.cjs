// Copyright (c) 2026 sapkan. All rights reserved.
// electron tools/qa/finery.cjs [--write-cards]
// Render the shop's small loops with the same pose, shaders and accessories
// as the desktop. Never open a save or start a second rig inside the shop.
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '../..');
const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'slothy-finery-'));
app.setPath('userData', folder);
const write = process.argv.includes('--write-cards');
const out = write ? path.join(root, 'assets/accessories') : path.join(root, 'build/finery');
const samples = ['witch', 'crown', 'aurora'];

async function capture(url, items) {
  const { coatRenderer } = await import(url + 'slothy-fur.js');
  await import(url + 'accessories.js');
  const { paintLights, paintFinery } = await import(url + 'slothy-playable.js');
  const canvas = document.createElement('canvas');
  const draw = await coatRenderer(canvas, document.createElement('canvas'), { approved: true });
  const strip = document.createElement('canvas');
  const frames = 24,
    w = 248,
    h = 148;
  strip.width = w * frames;
  strip.height = h;
  const ctx = strip.getContext('2d');
  const cards = [];
  for (const id of items) {
    ctx.clearRect(0, 0, strip.width, h);
    const sky = id === 'aurora';
    const equipped = sky ? { aura: id } : { hat: id };
    for (let frame = 0; frame < frames; frame++) {
      const progress = frame / (frames - 1),
        t = progress * 3.25;
      const game = {
        movement: [1, t / 10.4, 0, 0],
        expression: [0.78 * Math.sin(2.8 * t), 0.18 * Math.sin(1.7 * t), 0, 0],
        fineryTime: t,
        equipped,
        crawlPose: [0, 0, 0, 0],
        limbFlex: [0, 0, 0, 0],
        paws: [2, -1, -2, -1.2, -2, -1.6, 1.8, -1.3],
      };
      const view = { yaw: -90, pitch: 0, size: 145, pixelRatio: 1, game };
      const bounds = draw(view, false);
      ctx.save();
      ctx.translate(w * (frame + 0.5), h * (sky ? 0.54 : 0.6));
      const zoom = sky ? 0.72 : 0.81;
      ctx.scale(zoom, zoom);
      if (sky) paintLights(ctx, view, t);
      paintFinery(ctx, view, bounds);
      ctx.drawImage(canvas, -182, -128, 364, 256);
      ctx.restore();
    }
    const still = ctx.getImageData(0, 0, w, h).data;
    const later = ctx.getImageData(w * 12, 0, w, h).data;
    if (!still.some((v, i) => i % 4 === 3 && v > 200) || !still.some((v, i) => Math.abs(v - later[i]) > 40))
      throw Error('Missing or frozen render for ' + id);
    cards.push(strip.toDataURL('image/webp', 0.91).split(',')[1]);
  }
  // Isolate the aura, rotate its frame into every edge and check the
  // actual alpha at the clip boundary, including fractional display scales.
  const mask = document.createElement('canvas');
  const pen = mask.getContext('2d', { willReadFrequently: true });
  for (const scale of [0.7, 1, 1.5])
    for (const dpr of [1, 1.25, 1.5]) {
      mask.width = mask.height = 240 * dpr;
      const area = { x: 0, y: 0, width: 240, height: 240, rx: dpr, ry: dpr };
      const centers = [
        [120, 12],
        [228, 120],
        [120, 228],
        [12, 120],
        [8, 8],
        [232, 8],
        [232, 232],
        [8, 232],
      ];
      for (const [i, [x, y]] of centers.entries()) {
        pen.resetTransform();
        pen.clearRect(0, 0, mask.width, mask.height);
        pen.setTransform(dpr, 0, 0, dpr, 0, 0);
        pen.translate(x, y);
        pen.rotate(((i + 0.25) * Math.PI) / 2);
        pen.scale(scale * 0.48, scale * 0.48);
        const rect = paintLights(pen, { yaw: -90 }, 1 + i, area);
        const { data, width, height } = pen.getImageData(0, 0, mask.width, mask.height);
        let visible = false;
        for (let k = 3; k < data.length; k += 4) {
          if (!data[k]) continue;
          const u = (k >> 2) % width,
            v = Math.floor((k >> 2) / width);
          if (u === 0 || v === 0 || u === width - 1 || v === height - 1)
            throw Error('Light clipped at the edge');
          if (
            u / dpr < rect.x - 1 ||
            v / dpr < rect.y - 1 ||
            u / dpr > rect.x + rect.width ||
            v / dpr > rect.y + rect.height
          )
            throw Error('Light escaped the clearing rectangle');
          visible = true;
        }
        if (!visible) throw Error('Light vanished near the edge');
      }
    }
  return cards;
}

app
  .whenReady()
  .then(async () => {
    const html = path.join(folder, 'finery.html');
    fs.writeFileSync(html, '<!doctype html><meta charset="utf-8"><title>Slothy wardrobe check</title>');
    const win = new BrowserWindow({
      show: false,
      webPreferences: {
        backgroundThrottling: false,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        webSecurity: true,
        allowRunningInsecureContent: false,
      },
    });
    await win.loadFile(html);
    const source = JSON.stringify(pathToFileURL(root + path.sep).href);
    const cards = await win.webContents.executeJavaScript(
      '(' + capture.toString() + ')(' + source + ',' + JSON.stringify(samples) + ')'
    );
    fs.mkdirSync(out, { recursive: true });
    samples.forEach((id, i) => {
      const file = path.join(out, id + '-preview.webp');
      const data = Buffer.from(cards[i], 'base64');
      if (data.toString('ascii', 8, 12) !== 'WEBP') throw Error('Expected WebP');
      fs.writeFileSync(file, data);
      console.log(file, data.length);
    });
    app.exit(0);
  })
  .catch(err => {
    console.error(err);
    app.exit(1);
  });
