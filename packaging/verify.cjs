// Copyright (c) 2026 sapkan. All rights reserved.
const fs = require('node:fs');
const path = require('node:path');
const { MODEL_CONTENT } = require('../content-update');

function writeNotices(resources) {
  const project = path.resolve(__dirname, '..');
  const { packages } = require('../package-lock.json');
  const notices = [];
  const mit = fs
    .readFileSync(path.join(project, 'THIRD_PARTY_LICENSES.md'), 'utf8')
    .split('## qrcode-generator license')[1];
  for (const [key, info] of Object.entries(packages)) {
    if (!key || info.dev) continue;
    const folder = path.join(project, key);
    const name = key.split('node_modules/').at(-1);
    const files = fs.readdirSync(folder).filter(file => /^(licen[cs]e|notice|copying)(\..*)?$/i.test(file));
    const texts = files.map(file => fs.readFileSync(path.join(folder, file), 'utf8'));
    if (!texts.length && info.license === 'MIT' && ['lazy-val', 'tr46'].includes(name)) {
      // These two published tarballs declare MIT but omit the license file.
      const author = require(path.join(folder, 'package.json')).author;
      const credit = typeof author === 'string' ? author.split('<')[0].trim() : author.name;
      texts.push(
        'Attribution from package metadata: ' +
          credit +
          '\n\n' +
          mit.slice(mit.indexOf('Permission is hereby granted'))
      );
    }
    if (!info.license || !texts.length) throw Error('Missing license notice for ' + key);
    notices.push(name + ' ' + info.version + ' (' + info.license + ')\n' + texts.join('\n'));
  }
  fs.writeFileSync(
    path.join(resources, 'THIRD-PARTY-NOTICES.txt'),
    notices.join('\n\n--------------------\n\n')
  );
  console.info('Included notices for ' + notices.length + ' production dependency entries.');
}

function findWindowsBinding(directory) {
  return fs
    .readdirSync(directory, { recursive: true })
    .some(
      name =>
        /^lib[/\\]binding[/\\]napi-v9-win32-[^/\\]+-x64[/\\]node-get-windows\.node$/.test(name) ||
        /^lib[/\\]binding[/\\]napi-9-win32-[^/\\]+-x64[/\\]node-get-windows\.node$/.test(name)
    );
}

module.exports = async ({ appOutDir, electronPlatformName, packager }) => {
  let resources = path.join(appOutDir, 'resources');
  if (electronPlatformName === 'darwin') {
    resources = path.join(appOutDir, packager.appInfo.productFilename + '.app', 'Contents', 'Resources');
  }
  const archive = path.join(resources, 'app.asar');
  const asar = await import('@electron/asar');
  const entries = new Set(
    asar.listPackage(archive).map(name => name.replaceAll('\\', '/').replace(/^\//, ''))
  );
  const required = [
    'package.json',
    'main.js',
    'preload.js',
    'index.html',
    'renderer.js',
    'pet.css',
    'items.json',
    'tray.png',
    'assets/glade.svg',
    'release-public.json',
    'LICENSE',
    'THIRD_PARTY_LICENSES.md',
    'vendor/qrcode.js',
    ...MODEL_CONTENT,
    'node_modules/electron-updater/package.json',
  ];
  for (const name of required) {
    if (!entries.has(name)) throw new Error('Packaged file is missing: ' + name);
  }
  const getWindows = path.join(resources, 'app.asar.unpacked', 'node_modules', 'get-windows');
  if (electronPlatformName === 'darwin') {
    fs.accessSync(path.join(getWindows, 'main'), fs.constants.X_OK);
  } else if (electronPlatformName === 'win32' && !findWindowsBinding(getWindows)) {
    throw new Error('Windows N-API x64 binding is missing from app.asar.unpacked.');
  }
  writeNotices(resources);
  console.info('Verified packaged application assets for ' + electronPlatformName);
};
