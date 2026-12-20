# Slothy! release QA

## Platform and recovery behavior

This is a plain JavaScript Electron app. Electron's user-data folder holds the save. The browser preview uses a temporary session and does not participate in persistence. There is no account service or cloud backend.

The previous store could replace both copies in succession and start a new profile after losing both. The new store acknowledges an action after a checksummed record has been flushed, renamed, and read back. The journal stores complete after-images so playback cannot re-roll a personality or repeat a purchase. The pointer and alternating snapshots are updated separately. Startup picks the newest verified record across the journal, both snapshots and four local checkpoints. If every copy fails validation, the app opens in recovery mode and preserves the original files. An explicit import backs up the current sloth first. The journal retains a recent tail after verified checkpoints.

The Adoption Certificate has a Sloth ID, a Base32 Recovery Code with a checksum, and a generated QR. Normal loads keep the stored identity document. A Recovery Code restores identity and its creation time to the nearest second. A complete backup carries inventory, care, placements, coins, notes and the Sanctuary. Exports preserve the complete current profile and shorten the included journal tail to fit the import limit. Offline catch-up remains capped at eight hours, uses elapsed UTC time, and applies an energy floor.

## Pre-distribution baseline

| Command | Result |
| --- | --- |
| `npm test` | 101 passed, zero failures. Included 16 process-kill injections, replay after 10,000 actions, storage write failure, backup round trip, altered bytes, seeded identity and legacy signed migration, rollback, rotating backup recovery, Sanctuary restore and existing overlay tests. |
| `git diff --check` and `node --check` for project JavaScript | No whitespace or syntax errors reported. |
| `npx electron tools/qa/desktop` | Linux Electron with X11. Verified one-tap and comfort brushing, pet feedback, try-on, free collection, dye, paid swap, rename and Recovery Code display. Verified backup export and import using fixture file paths, close-to-tray and cursor tracking after reopening. The outfit, dye, inventory, bond and name survived a forced renderer crash. |
| `PREVIEW_BROWSER=/usr/bin/chromium node tools/qa/preview-matrix.cjs` | Passed in Chromium and Firefox at 1280 and 390 CSS pixels. Verified all four tools, keyboard activation, six new outfits, two new hats, dye and a change of surface in the temporary browser preview. |

The Electron check has a repo entry point after `npm ci`. Run `npx electron tools/qa/desktop` with a desktop session. Set `SLOTH_SOAK_HOURS=8` to opt into long-running heap sampling. It uses an isolated profile.

The care tests simulate an eight-hour workday for all four temperaments, 90 days of absence in each weather preset, a weekend away, the active-time clock after the coin cap and the full rotation of optional care moments. They check self-care after four hours, no duplicate charges or rewards, pet-only dye unlocks, legacy profile migration and comfort brushing during sleep. Regression tests also exercise exports with a large Sanctuary, the newest checkpoint winning over a stale snapshot, and a delayed note arriving after a profile switch.

The isolated X11 session sometimes reported an unavailable window list. The separate shared desktop returned live X11 windows. A virtual XRandR test passed resizing the overlay and canvas, adding a second monitor, moving the sloth there through the tray, and returning to the primary display on disconnect. The test harness used the Electron binary directly with a temporary profile and software graphics.

## Performance

A short 1280×960 Linux Electron run with software graphics measured time between canvas draws. The benchmark collected 96 baseline draws and 180 upgraded draws. The 60 fps target applies while active. Rendering falls back toward 30 fps when drawing is expensive or reduced motion is enabled. The pet draws less frequently while asleep and pauses animation work while the page is hidden.

| Metric | Before | After |
| --- | ---: | ---: |
| Median canvas draw rate | 28.6 fps | 60.6 fps |
| 95th percentile draw interval | 72.7 ms | 33.1 ms |
| First Care panel ready in the benchmark | 663 ms | 575 ms |

The repeat with crash recovery measured 60.2 fps median and 33.3 ms at the 95th percentile, with a 1.33 s startup under concurrent tests. Startup and frame pacing vary with load. These figures do not establish an FPS guarantee on other machines.

## Remaining verification and infrastructure

- WebKit is configured in the browser CI matrix. The local WebKit runtime requires system libraries missing from the test environment. The full eight-hour soak, physical low-end mobile performance, Windows and macOS desktop behavior, QR scanning on a physical phone, and a comprehensive keyboard and contrast audit remain unverified.
- Syntax checks passed. A strict project-wide type check and lint migration were outside this pass. The native QA renderer reported no JavaScript console errors during the successful test. The headless Linux runtime produced DBus and graphics diagnostics, plus the expected fatal log for the intentionally crashed child.
- Local crash tests simulate process death. Physical power loss and hardware failure were not tested. On Windows, only file fsync is available through this implementation. Backup files on the same disk share its failure risk. Store an exported backup on another disk to protect against loss of the original drive.
- Account sync would need authenticated account storage, a versioned snapshot and journal endpoint, revision checks that preserve both concurrent edits, and account-level Sanctuary, export and deletion operations. None is configured. Before offering accounts to children, send the proposed consent and data flows to human legal review for COPPA applicability. IndexedDB, quota persistence and cross-tab write locks do not apply to the temporary preview.

## Distribution candidate verification

| Command or check | Result |
| --- | --- |
| `npm test` | 138 passed, zero failures or skips on the final local tree. |
| `npm run pack -- --linux --x64 --config.electronDist=/workspace/work/verified-node-modules/electron/dist` | Built the unpacked Electron 45.8.1 app and checked its ASAR assets and GitHub updater metadata. |
| `npm run dist:linux -- --config.electronDist=/workspace/work/verified-node-modules/electron/dist` | Built the unsigned x64 AppImage. The local Electron distribution came from the matching checksum-verified Electron archive. |
| AppImage with `APPIMAGE_EXTRACT_AND_RUN=1` and `--ozone-platform=x11` | Launched in isolated X11 with a temporary profile and a simulated Wayland session flag. Care and catalog loaded, the first-run hint and Wayland notice appeared, and the save landed in the temporary profile. The report window displayed an overlay screenshot and left attachment and automatic collection disabled. |
| `npx electron tools/qa/desktop` | Source Electron smoke passed care, wardrobe, backup export and restore, close-to-tray, stationary-cursor reopening, and forced renderer crash recovery. |
| `npx electron tools/qa/live-update` | The Linux Electron fixture uses an ephemeral signing key, mocked HTTPS responses, and a temporary profile. It staged signed content, waited for the dock to be unpinned, reloaded the renderer with the same sloth and a pre-update backup, then restored the bundled content after a forced renderer crash. |
| `node --test desktop-content.test.js content-update.test.js release-updates.test.js` | Covers supported-surface pose handoff, preserved inventory across rollback, readiness and commit, interrupted writes, bad signatures and hashes, expiry, incompatible versions, disk full, rollout controls, and signed installer digests. The installer adapters use test doubles. |
| `node --test problem-reports.test.js reporting/server.test.js` | Passed private loopback and mock-provider checks for opt-in, redaction, retry, limits, dedupe, and retention. |
| `node tools/build-site.cjs` | Builds a responsive landing page and the existing browser demo. Preview and demo responded to HTTP checks. Download links require an approved artifact manifest. |

The Linux test environment uses virtual X11 displays and software graphics. The AppImage required extract-and-run here. Its native permissions, compositor support and startup behavior should be checked on a normal Linux desktop. Windows NSIS builds, universal macOS DMGs, signing, notarization, delivery through real provider accounts, and updates between installed signed versions require the target OS and owner configuration. The native workflow is prepared locally and has not run for these distribution commits.

## Slothy! rename verification

| Command or check | Result |
| --- | --- |
| `git clone --no-local /workspace/SLOTHTAMA <scratch-directory>`, then `npm ci` and `npm test` | Clean install added 308 packages. 139 tests passed with zero failures or skips. npm reported transitive deprecations and install-script notices |
| `node --test rename.test.js problem-reports.test.js reporting/server.test.js release-updates.test.js content-update.test.js` | 33 tests passed. Covered old backup and Recovery Code, signed content, mocked native installer offers, report delivery fixtures, attachment validation and opt-in behavior |
| `electron --no-sandbox --disable-gpu tools/qa/desktop` | Isolated Linux X11. Passed one-tap care, wardrobe and dye, identity, backup IPC, tray reopening, and recovery from a forced renderer crash |
| `electron --no-sandbox --disable-gpu tools/qa/live-update` | The Linux Electron fixture verified signed content, paused activation while the dock was pinned, preserved the save on reload, and rolled back after a forced crash |
| `npm run dist:linux -- --config.electronDist=/workspace/work/verified-node-modules/electron/dist` | Built the unsigned x64 AppImage. Launched it with `APPIMAGE_EXTRACT_AND_RUN=1`, from a shell-quoted path containing `!`. The pre-rename profile, backup and Recovery Code worked. An existing XDG autostart entry was updated in place |
| `curl -fL http://127.0.0.1:3382/Slothy-1.0.0-linux-x64.AppImage`, `sha256sum`, `cmp` | Local HTTP 200, 129,799,007 bytes. Both files matched SHA-256 `29d22da4e021f70111dd63adb481c9fdcdbdd361a9120888ee82163824e2623f` and compared byte-for-byte |
| `node tools/build-preview.js`, `node tools/build-site.cjs` | Produced the standalone demo and distribution site with embedded demo. The private web server returned 200 for the site, demo, legal pages, 404 file, robots and sitemap |
| `PREVIEW_ENGINE=<engine> node tools/qa/site.cjs` | Chromium, Firefox and Linux WPE WebKit passed 360, 768, 1280 and 1920 px layout, keyboard navigation, local links and media, mobile copy-link UI, disabled-JavaScript links, and 3 browser download events per engine. Download fixtures followed genuine local HTTP redirects and matched filenames and digests |
| `SLOTH_AXE=<axe-core path> PREVIEW_BROWSER=/usr/bin/chromium node tools/qa/site.cjs` | Zero axe violations in light and dark mode on the landing page. No browser console errors or missing local assets in the run. Captured screenshots at all four widths |
| `html-validate 'build/site/*.html' 'build/site/demo/index.html'`, `cspell --config site/cspell.json site/index.html site/README.md` | No generated HTML validation errors and no spelling issues in the two source files checked |
| Chromium CDP slow-network check | At a 360 px viewport, 180 ms simulated latency and 148,000 B/s downstream, the first run reached the page and decoded its hero poster in 4.1 seconds. Six requests were same-origin and no cookies were set. The demo loaded after an explicit click |
| `NODE_USE_ENV_PROXY=1 node tools/site-downloads.cjs --latest` | GitHub had no published matching installers. Real public asset URLs and their hashes await a Release. The site shows Coming soon |

Lighthouse mobile against the production-root layout on the loopback server scored **70 performance, 100 accessibility, 100 best practices, and 100 SEO**. The run measured 2.1 s Largest Contentful Paint and 1.57 s Total Blocking Time. Lighthouse flagged CPU speed on this host. The latter timing remains a performance item to verify outside the shared environment.

`node tools/qa/preview-matrix.cjs` passed at 1280 and 390 CSS pixels in Chromium, Firefox and Linux WPE WebKit. It exercised petting, tool-based care, native keyboard activation, costume and dye changes, and switching to ground movement.

Browser download tests use emulated Windows, macOS and Linux user agents. They verify browser behavior, while the Linux package and the native test exercise actual desktop behavior. GitHub release and issue navigation returned HTTP 200. The private preview requires an authenticated owner session.

### Still to verify

- Windows and macOS native builds and installers, install paths with punctuation, native login registration, signing and notarization, and signed upgrades between installed releases. The release workflow is configured and remains unrun on GitHub for these local commits.
- The public deployment, public release-asset downloads, live report delivery to an owner-configured service, native Wayland behavior, physical device coverage, and the optional eight-hour soak.
- Lighthouse throughput on representative user hardware and a public host. The private environment shares a CPU quota with the browser and desktop tests. Linux desktop launcher window association also needs a check on a physical desktop following an electron-builder desktop-entry warning.
