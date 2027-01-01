# Third-party notices and asset provenance

This inventory covers the checked-in app and its landing page. Review the actual packaged files for every platform before distribution. An asset being present in the repository does not establish redistribution permission.

## Bundled software notices

| Component | License and notice | Where used |
| --- | --- | --- |
| qrcode-generator 1.4.4 by Kazuhiko Arase | MIT. The full copyright and license are in [vendor/README.md](vendor/README.md) and reproduced below. | [vendor/qrcode.js](vendor/qrcode.js), used locally to draw the Adoption Certificate QR code. |
| Electron and its Chromium, Node.js and other components | Electron is MIT. Retain the Electron distribution's `LICENSE` and `LICENSES.chromium.html`. The Chromium notice covers many separate components and licenses. | Desktop runtime only. |
| get-windows 10.0.0 by Sindre Sorhus and contributors | MIT, as declared by the pinned package. Retain its packaged license file. | Optional Windows and macOS window discovery. The release audit must include every executable or binding copied outside the app archive. |
| electron-updater 6.8.11 and its runtime dependencies | electron-updater is MIT. Retain dependency notices from the production dependency tree. The lockfile specifies each exact package and its declared license. | Packaged desktop updater. |
| electron-builder and Playwright | Build and verification tools. Their licenses travel with their own distributions if those tools are distributed. | Release and test tooling. Exclude from desktop installers. |

The packaging check writes `THIRD-PARTY-NOTICES.txt` to the app's resources directory from the production dependency tree, including optional dependencies. The published tarballs for lazy-val 1.0.5 and tr46 0.0.3 declare MIT without a separate notice file. The generated notices use their author metadata and the MIT text below. Verify those attributions during legal review. Preserve this file and `vendor/README.md` with the app and source distribution.

## Visual, sound and content inventory

| Asset | Evidence | Release disposition |
| --- | --- | --- |
| Tray images and installer icon | Rendered from this project's `SlothPortrait.draw` on a green disk using the same expression as the upper-left portrait. The earlier PNG files of unknown origin were replaced. | Project artwork. Sizes are 20, 40 and 512 pixels. |
| `assets/glade.svg` | Original landscape made from local SVG gradients, foliage paths and hills for this release. | Project artwork, with no external textures, photo sources or fonts. |
| Sloth, rig, fur, clothes, furniture, patches, and UI symbols | Drawn in the tracked JavaScript, CSS and inline SVG paths. No external texture or model file was found. | Included in the project's own source. The owner decides the distribution license. |
| Website media and favicon | Rendered from the desktop model using project shaders, groom and clothing on neutral backgrounds. | Project artwork. No private desktop content. |
| Audio | Synthesized by the app using Web Audio. The optional WAV paths can be used by the owner in future builds. No WAV, OGG or MP3 files were found in this checkout. | Record the source and grant for each supplied audio file before bundling it. |
| Fonts | System families are referenced by CSS. No font file or external font request is part of the app or landing page. | Include notices for any later distributed font file. |
| Desktop model and fur | The browser sample uses the same assets under `assets/slothy3d/approved/` as the app. | Check rights before substituting any external model or texture. |
| Optional content additions | The runtime supports local asset overrides and future content bundles. No additional approved third-party sprite or media was identified. | Add each source URL, copyright holder, license and required attribution to this inventory before release. |

No project-wide redistribution license was found. The owner needs to select the license for the project's own code and art or document the terms under which the binaries will ship.

## qrcode-generator license

Copyright (c) 2009 Kazuhiko Arase

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
