// Copyright (c) 2026 sapkan. All rights reserved.
// Build the isolated web fitting room with the same rig and item painters
// as Electron. No IPC, desktop permissions, wallets or live saves.
const { mkdirSync, copyFileSync, writeFileSync, readFileSync } = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const target = path.resolve(process.argv[2] || path.join(root, 'build/preview'));
if (target === root) throw Error('Choose a separate preview directory.');
const scripts = [
  'config',
  'behavior',
  'item-physics',
  'physics',
  'surfaces',
  'pose',
  'patrol',
  'shop',
  'study-rig',
  'desktop-rig',
  'wellness',
  'wardrobe',
  'accessories',
  'tending',
  'audio',
];
mkdirSync(path.join(target, 'assets'), { recursive: true });
for (const file of ['assets/glade.svg', 'items.json', ...scripts.map(name => name + '.js')]) {
  copyFileSync(path.join(root, file), path.join(target, file));
}
for (const name of ['preview.css', 'preview.js'])
  copyFileSync(path.join(__dirname, 'preview', name), path.join(target, name));
copyFileSync(path.join(root, 'site/showcase/bare.webp'), path.join(target, 'preview-poster.webp'));
for (const file of [
  'fashion',
  'slothy-playable',
  'slothy-fur',
  'slothy-clothes',
  'slothy-placement',
  'slothy-motion',
  'slothy-approved',
  'slothy-render-worker',
]) {
  copyFileSync(path.join(root, file + '.js'), path.join(target, file + '.js'));
}
const model = 'assets/slothy3d/approved';
mkdirSync(path.join(target, model), { recursive: true });
for (const file of ['animal.bin', 'animal-lite.bin', 'groom.bin', 'textiles.webp'])
  copyFileSync(path.join(root, model, file), path.join(target, model, file));
copyFileSync(path.join(root, 'site/showcase/icon.png'), path.join(target, 'tray.png'));
const hammock = 'assets/accessories/hammock-3d.webp';
mkdirSync(path.dirname(path.join(target, hammock)), { recursive: true });
copyFileSync(path.join(root, hammock), path.join(target, hammock));
const html = readFileSync(path.join(__dirname, 'preview/index.html'), 'utf8');
writeFileSync(
  path.join(target, 'index.html'),
  html.replace(
    '<!-- renderer scripts -->',
    scripts.map(name => '<script defer src="' + name + '.js"></script>').join('\n')
  )
);
