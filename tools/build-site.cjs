// Build a static landing page and the isolated browser demo.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const project = path.resolve(__dirname, '..');
const source = path.join(project, 'site');
const target = path.resolve(process.argv[2] || path.join(project, 'build', 'site'));
const manifestFile = path.resolve(process.argv[3] || path.join(source, 'downloads.json'));
const platforms = [
  { key: 'windows', name: 'Windows', format: 'Windows installer' },
  { key: 'macos', name: 'macOS', format: 'Universal DMG for Apple silicon and Intel' },
  { key: 'linux', name: 'Linux', format: 'AppImage · X11 session recommended' },
];

function html(text) {
  return text.replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
}

function readDownloads(file) {
  const manifest = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!manifest || !manifest.downloads || typeof manifest.downloads !== 'object' || Array.isArray(manifest.downloads)) {
    throw new Error('The manifest must contain a downloads object.');
  }
  const approved = {};
  for (const { key } of platforms) {
    const address = manifest.downloads[key];
    if (address == null) continue;
    if (typeof address !== 'string') throw new Error(`Invalid ${key} download URL.`);
    const url = new URL(address);
    if (url.protocol !== 'https:' || url.username || url.password || url.pathname === '/' || url.hash) {
      throw new Error(`Use an HTTPS artifact URL for ${key} without credentials or fragments.`);
    }
    approved[key] = url.href;
  }
  const version = manifest.version;
  if (version !== null && (typeof version !== 'string' || !/^\d+\.\d+\.\d+(?:-[A-Za-z0-9.]+)?$/.test(version))) {
    throw new Error('Provide an approved release version such as 1.0.0 or 1.1.0-beta.1.');
  }
  if (version === null && Object.keys(approved).length) {
    throw new Error('Approved downloads must have a version.');
  }
  return { version, approved };
}

function card({ key, name, format }, approved) {
  const url = approved[key];
  const control = url
    ? `<a class="button primary" href="${html(url)}">Download for ${name}</a>`
    : `<button class="button" type="button" disabled aria-label="${name} download pending release approval">Pending release approval</button>`;
  return `<li class="platform"><h3>${name}</h3><p>${format}</p>${control}</li>`;
}

if (target === project || target === source || target.startsWith(source + path.sep)) {
  throw new Error('Choose a separate output directory.');
}

const { version, approved } = readDownloads(manifestFile);
const status = Object.keys(approved).length
  ? `Approved downloads for version ${html(version)}. Choose your system below.`
  : 'Desktop downloads will appear after release approval. The browser demo is available now.';
const template = fs.readFileSync(path.join(source, 'index.html'), 'utf8');
fs.mkdirSync(target, { recursive: true });
fs.cpSync(path.join(source, 'screenshots'), path.join(target, 'screenshots'), { recursive: true });
fs.copyFileSync(path.join(project, 'tray@2x.png'), path.join(target, 'favicon.png'));
fs.copyFileSync(path.join(source, 'style.css'), path.join(target, 'style.css'));
fs.writeFileSync(path.join(target, 'index.html'), template
  .replace('<!-- release status -->', status)
  .replace('<!-- download cards -->', platforms.map(platform => card(platform, approved)).join('\n        ')));
execFileSync(process.execPath, [path.join(__dirname, 'build-preview.js'), path.join(target, 'demo')], { stdio: 'inherit' });
console.log(`Landing page and browser demo built to ${target}`);
