const fs = require('node:fs');
const path = require('node:path');

function findWindowsBinding(directory) {
  return fs.readdirSync(directory, { recursive: true }).some(name =>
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
  const entries = new Set(asar.listPackage(archive).map(name => name.replaceAll('\\', '/').replace(/^\//, '')));
  const required = [
    'package.json', 'main.js', 'preload.js', 'index.html', 'renderer.js', 'pet.css',
    'items.json', 'tray.png', 'assets/glade.svg', 'release-public.json', 'vendor/qrcode.js',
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
  console.info('Verified packaged application assets for ' + electronPlatformName);
};
