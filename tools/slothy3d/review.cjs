// Copyright (c) 2026 sapkan. All rights reserved.
'use strict';

// Lay out the unretouched PNGs on contact sheets. No application or network access.
const { chromium } = require('playwright');
const path = require('node:path');
const fs = require('node:fs');

const directory = path.resolve(process.argv[2] || 'build/slothy3d');
const reference = path.resolve(__dirname, '../../docs/reference');

function image(name, caption) {
  const source = name.startsWith('canvas-') ? reference : directory;
  const file = fs.readFileSync(path.join(source, name + '.png'));
  return '<img alt="' + caption + '" src="data:image/png;base64,' + file.toString('base64') + '">';
}

const style = `
*{box-sizing:border-box}
body{background:#fbf8f1;color:#34291f;margin:0;font:26px 'Open Sans',sans-serif;padding:0 60px 44px}
header,footer{display:flex;justify-content:space-between;align-items:center}
header{height:145px;border-bottom:2px solid #a6937c}
h1,h2,figure,p{margin:0}
h1{font:normal 55px 'Bitstream Charter',Georgia,serif}
h1 b{font-style:italic;color:#963e22;padding-right:22px}
header p{color:#615544;text-align:right;line-height:1.48}
footer{padding-top:26px;border-top:2px solid #a6937c;color:#564432;font-size:23px}
main{display:grid;grid-template-columns:510px 1fr 1fr;padding:30px 0}
aside{grid-row:span 2;background:#eee8db;border-radius:16px;padding:32px 22px 10px;text-align:center;
display:flex;flex-direction:column;align-items:center;justify-content:space-around}
aside h2{font:normal 38px 'Bitstream Charter',Georgia,serif}
aside p{font-size:23px;color:#675947}
aside img{max-width:100%;max-height:340px}
figure{position:relative;display:flex;justify-content:center;align-items:center;flex-direction:column}
figure img{display:block;object-fit:contain;width:612px;height:590px}
figcaption{font-size:27px;font-weight:600;color:#3e523c;text-align:center;margin-bottom:12px}
figure:nth-of-type(odd){border-right:1px solid #d9d0c2}
figure:nth-of-type(-n+2){border-bottom:1px solid #d9d0c2;padding-bottom:7px}
.detail{grid-template-columns:repeat(3,1fr);gap:25px;padding:42px 0 26px}
.detail figure{border:0;padding:0}
.detail img{background:#f0eade;width:566px;height:566px;border-radius:12px}
.detail figcaption{margin-top:19px}
`;

async function review() {
  const browser = await chromium.launch({ executablePath: process.env.PREVIEW_BROWSER || undefined });
  try {
    const page = await browser.newPage({ viewport: { width: 1932, height: 840 } });
    const sheet = async (file, title, body, note) => {
      await page.setContent(`<!doctype html><html lang="en"><style>${style}</style><body>
        <header><h1><b>Slothy!</b> ${title}</h1>
        <p>Brown-throated three-toed sloth<br>Stage 1 &nbsp;·&nbsp; Blender 5.3.1</p></header>
        ${body}
        <footer><span>${note}</span><span>Form and color study &nbsp;·&nbsp; Before fur</span></footer></body></html>`);
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all(Array.from(document.images, el => el.decode()));
      });
      await page.screenshot({ path: path.join(directory, file + '.png'), fullPage: true });
    };
    const figure = (name, label) =>
      '<figure>' + image(name, label) + '<figcaption>' + label + '</figcaption></figure>';
    await sheet(
      'slothy-stage-1',
      'Hanging study',
      `<main>
      <aside><h2>Original 2D art</h2>
        ${image('canvas-portrait', 'The face from the app')}<p>Face and markings</p>
        ${image('canvas-forward', 'Natural coat')}<p>Resting on the floor</p>
        ${image('canvas-hang', 'Hanging upside down')}<p>Four-point grip</p>
      </aside>
      ${figure('three-quarter', 'Three-quarter')}${figure('front', 'Front')}
      ${figure('side', 'Side')}${figure('back', 'Back')}</main>`,
      'One hanging pose, seen from four angles. The head turns slightly toward the viewer.'
    );
    await sheet(
      'slothy-details',
      'Face and grip',
      `<main class="detail">
      ${figure('canvas-portrait', '2D portrait')}${figure('portrait', '3D portrait')}${figure('grip', 'Three curved claws')}
    </main>`,
      'The sloping mask, low nose and small smile follow the original portrait.'
    );
  } finally {
    await browser.close();
  }
}

review().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
