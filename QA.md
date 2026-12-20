# SLOTHTAMA release QA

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
