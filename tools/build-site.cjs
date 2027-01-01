// Copyright (c) 2026 sapkan. All rights reserved.
// Build the static site and the isolated demo without requiring a live API.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { validate, latest, platforms, downloadOffers } = require('./site-downloads.cjs');
const project = path.resolve(__dirname, '..');
const source = path.join(project, 'site');
const target = path.resolve(process.argv[2] || path.join(project, 'dist', 'site'));
const option = process.argv[3];
const deployment = !process.argv[2];
const html = text =>
  String(text).replace(
    /[&<>"']/g,
    ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]
  );
function card(key, platform, asset, version) {
  const assetVersion = asset?.version || version;
  const older = asset && assetVersion !== version;
  const control = asset
    ? `<a class="button primary" data-download="${key}" href="${html(asset.url)}">Download for ${platform.label}${older ? ' (older beta)' : ''}</a>`
    : '<button class="button" type="button" disabled>Download unavailable</button>';
  const metadata = asset
    ? `<dl><dt>Version</dt><dd>${html(assetVersion)}</dd><dt>Size</dt><dd>${Math.ceil(asset.bytes / 1_000_000)} MB</dd><dt>Released</dt><dd>${new Date(asset.date).toISOString().slice(0, 10)}</dd></dl><details><summary>Check file integrity (SHA-256)</summary><code>${asset.sha256}</code></details>`
    : '';
  const note = older
    ? `<p>This is an earlier build. Version ${html(version)} is not yet available for Mac.</p>`
    : '';
  const instructions = {
    windows:
      'Open the downloaded .exe and follow the installer. Look for the little portrait in the upper left.',
    macos: 'Open the .dmg, drag Slothy! into Applications, then open it from there.',
    linux: 'In file properties, allow the AppImage to run as a program. Double-click it to start Slothy!',
  };
  const help = asset ? `<p class="install-help">${instructions[key]}</p>` : '';
  return `<li><h3>${platform.label}</h3><p>${platform.format}</p>${control}${note}${help}${metadata}</li>`;
}
function page(title, body, code, base) {
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="${code ? 'noindex' : 'index,follow'}"><title>${html(title)} · Slothy!</title>
${base ? `<base href="${html(base)}">` : ''}<link rel="stylesheet" href="style.css"><link rel="icon" href="favicon.png"></head>
<body><main class="wrap legal"><a href="./">Slothy! home</a><h1>${html(title)}</h1>${body}</main></body></html>`;
}
async function run() {
  if (target === project || target === source || target.startsWith(source + path.sep))
    throw Error('Choose a separate output directory.');
  const manifest =
    option === '--latest'
      ? await latest()
      : validate(JSON.parse(fs.readFileSync(option || path.join(source, 'downloads.json'), 'utf8')));
  const canon = process.env.SLOTHY_SITE_URL ? new URL(process.env.SLOTHY_SITE_URL) : null;
  if (
    canon &&
    (canon.protocol !== 'https:' ||
      canon.search ||
      canon.hash ||
      canon.username ||
      canon.password ||
      !canon.pathname.endsWith('/'))
  ) {
    throw Error('SLOTHY_SITE_URL must be an HTTPS URL ending in a slash.');
  }
  if (deployment) fs.rmSync(target, { recursive: true, force: true });
  fs.mkdirSync(target, { recursive: true });
  for (const name of ['showcase', 'site.js', 'style.css'])
    fs.cpSync(path.join(source, name), path.join(target, name), { recursive: true });
  fs.copyFileSync(path.join(source, 'showcase/icon.png'), path.join(target, 'favicon.png'));
  fs.copyFileSync(path.join(source, 'showcase/icon.png'), path.join(target, 'apple-touch-icon.png'));
  const relativeMeta =
    '<meta property="og:image" content="showcase/social.jpg"><meta name="twitter:image" content="showcase/social.jpg">';
  const absoluteMeta = canon
    ? `<link rel="canonical" href="${html(canon.href)}"><meta property="og:url" content="${html(canon.href)}">
<meta property="og:image" content="${html(new URL('showcase/social.jpg', canon))}"><meta name="twitter:image" content="${html(new URL('showcase/social.jpg', canon))}">`
    : relativeMeta;
  const downloadBase = process.env.SLOTHY_DOWNLOAD_BASE_URL
    ? new URL(process.env.SLOTHY_DOWNLOAD_BASE_URL)
    : null;
  if (
    downloadBase &&
    (downloadBase.protocol !== 'https:' ||
      downloadBase.username ||
      downloadBase.password ||
      downloadBase.search ||
      downloadBase.hash ||
      !downloadBase.pathname.endsWith('/') ||
      /(^|[.])(?:github[.]com|githubusercontent[.]com|github[.]io)$/i.test(downloadBase.hostname))
  ) {
    throw Error('SLOTHY_DOWNLOAD_BASE_URL must be a public HTTPS download directory ending in a slash.');
  }
  const restricted = process.env.SLOTHY_PRIVATE_SITE === 'true';
  const downloads = Object.fromEntries(
    Object.entries(downloadOffers(manifest)).map(([key, asset]) => [
      key,
      downloadBase && asset ? { ...asset, url: new URL(asset.name, downloadBase).href } : null,
    ])
  );
  const published = Object.values(downloads).some(Boolean);
  const beta = published && manifest.status === 'unsigned-beta';
  const status = beta
    ? 'These are early test builds. Your computer may warn you about the installer. See the help below.'
    : published
      ? 'Choose the kind of computer you use.'
      : 'Desktop downloads are currently unavailable. You can still watch Slothy or try the browser sample.';
  const index = fs
    .readFileSync(path.join(source, 'index.html'), 'utf8')
    .replace(
      '<!-- canonical metadata -->',
      restricted ? '<meta name="robots" content="noindex,nofollow">' : absoluteMeta
    )
    .replace(
      '        <!-- release badge -->',
      beta ? '        <span class="beta">Unsigned beta · ' + html(manifest.version) + '</span>' : ''
    )
    .replace(
      '<!-- hero media -->',
      '<video controls muted playsinline loop preload="none" poster="showcase/bare.webp" width="3840" height="2880" aria-label="Slothy in 3D, first in natural fur, then in stripes, a starry cloak and royal robes"><source media="(min-width: 1100px) and (min-resolution: 2dppx), (min-width: 1800px)" src="showcase/slothy-4k.mp4" type="video/mp4"><source src="showcase/slothy.mp4" type="video/mp4"><source src="showcase/slothy.webm" type="video/webm"></video>'
    )
    .replace('<!-- release status -->', status)
    .replace('<!-- footer version -->', html(published ? 'Version ' + manifest.version : 'Release pending'))
    .replace(
      '<!-- download cards -->',
      Object.entries(platforms)
        .map(([key, value]) => card(key, value, downloads[key], manifest.version))
        .join('\n')
    );
  if (/<!--(?!\s*Copyright\b)[^>]*-->/.test(index)) throw Error('Unfilled landing page placeholder.');
  fs.writeFileSync(path.join(target, 'index.html'), index);
  fs.writeFileSync(
    path.join(target, '404.html'),
    page(
      'Page not found',
      '<p>That page may have moved. <a href="./#download">Find the downloads</a> or <a href="demo/">open the demo</a>.</p>',
      404,
      canon?.pathname || '/'
    )
  );
  for (const [name, title, file] of [
    ['privacy', 'Privacy draft', 'docs/PRIVACY-DRAFT.md'],
    ['terms', 'Terms draft', 'docs/TERMS-DRAFT.md'],
    ['license', 'License notices', 'THIRD_PARTY_LICENSES.md'],
  ]) {
    let document = fs.readFileSync(path.join(project, file), 'utf8').replace(/^# .*\n+/, '');
    if (name === 'license') {
      const terms = fs.readFileSync(path.join(project, 'LICENSE'), 'utf8');
      document =
        terms +
        '\nThird-party notices and asset provenance\n\n' +
        document.replace(/^No project-wide redistribution license was found\..*\n/m, '');
    }
    fs.writeFileSync(
      path.join(target, name + '.html'),
      page(title, '<pre>' + html(document) + '</pre>', name !== 'license')
    );
  }
  fs.writeFileSync(
    path.join(target, 'robots.txt'),
    restricted
      ? 'User-agent: *\nDisallow: /\n'
      : 'User-agent: *\nAllow: /\n' + (canon ? 'Sitemap: ' + new URL('sitemap.xml', canon) + '\n' : '')
  );
  const loc = canon ? '<url><loc>' + html(canon.href) + '</loc></url>' : '';
  fs.writeFileSync(
    path.join(target, 'sitemap.xml'),
    '<?xml version="1.0" encoding="utf-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
      loc +
      '</urlset>\n'
  );
  execFileSync(process.execPath, [path.join(__dirname, 'build-preview.js'), path.join(target, 'demo')], {
    stdio: 'inherit',
  });
  const outputFiles = fs
    .readdirSync(target, { recursive: true })
    .map(file => path.join(target, file))
    .filter(file => fs.statSync(file).isFile());
  if (outputFiles.length > 20000) throw Error('Site exceeds 20,000 files.');
  for (const file of outputFiles) {
    if (fs.statSync(file).size > 25 * 1024 * 1024) throw Error('Asset exceeds 25 MiB: ' + file);
    if (file.endsWith('.html') && /<!--(?!\s*Copyright\b)[\s\S]*?-->/.test(fs.readFileSync(file, 'utf8')))
      throw Error('Unfilled HTML placeholder: ' + file);
  }
  console.log('Built landing page and browser demo at ' + target);
}
run().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
