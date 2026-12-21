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
  'coat',
  'portrait',
  'study-art',
  'desktop-rig',
  'wellness',
  'wardrobe',
  'accessories',
  'tending',
  'audio',
];
mkdirSync(path.join(target, 'assets'), { recursive: true });
for (const file of ['assets/glade.svg', 'tray.png', 'items.json', ...scripts.map(name => name + '.js')]) {
  copyFileSync(path.join(root, file), path.join(target, file));
}
for (const name of ['preview.css', 'preview.js'])
  copyFileSync(path.join(__dirname, 'preview', name), path.join(target, name));
copyFileSync(
  path.join(root, 'site/screenshots/slothy-poster.webp'),
  path.join(target, 'preview-poster.webp')
);
const html = readFileSync(path.join(__dirname, 'preview/index.html'), 'utf8');
writeFileSync(
  path.join(target, 'index.html'),
  html.replace(
    '<!-- renderer scripts -->',
    scripts.map(name => '<script defer src="' + name + '.js"></script>').join('\n')
  )
);
