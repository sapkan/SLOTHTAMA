# Slothy! 1.0.0-beta.1 verification

This record covers the public desktop test build. Start with the [requirement audit](REQUIREMENT-AUDIT.md) for the baseline, the [changelog](../CHANGELOG.md) for the changes, and [QA](../QA.md) for manual checks.

## Source and local verification

The baseline was `3ab9e42` with 139 tests. Persistence fixes landed in `8da54b0`, update safeguards in `0feb84d`, movement corrections in `812b922` and the landing page in `baf7b67`. The first packaging pass was `cb9872e`. Follow-up commits corrected Windows extraction, universal Mac packaging and the Linux test process lifecycle. [Bug details](../BUGS_FIXED.md)

The [candidate source checks](https://github.com/sapkan/SLOTHTAMA/actions/runs/50664512547) run in clean GitHub Actions checkouts. A separate `git clone --single-branch --branch main https://github.com/sapkan/SLOTHTAMA.git` produced `f1cb9be60bd411c94902f43d37d6174b80b1ed5d`. The local environment used Node 24.22.3, npm 11.19.1 and Electron 45.8.1.

| Command | Observed result |
| --- | --- |
| `npm ci --prefer-offline` | 305 packages installed with a workspace npm cache. See dependency notes below. |
| `npm run lint` and `npm run format:check` | Both passed on 84 JavaScript files. Lint treats warnings as errors. |
| `npm test` | 150 passed, 0 failed, 0 skipped in 202.28 s. Includes 10,000 actions replayed from the journal, crash injection across four write stages, migration, bad data, preserved identity and backup restore. |
| `electron --no-sandbox --disable-gpu tools/qa/desktop` | Passed on an isolated X11 display. Verified care, wardrobe, import and export, restoring from the tray and recovery after an intentional renderer crash. |
| `electron --no-sandbox --disable-gpu tools/qa/live-update` | Passed. A pinned dock delayed activation. The sloth kept its save after a signed content reload. An injected crash restored bundled content. |
| `node packaging/native.cjs`, `SLOTH_RELEASE_CHANNEL=beta node packaging/public-config.cjs`, `npm run dist:linux -- --config.electronDist=/workspace/work/verified-node-modules/electron/dist` | Built x64 AppImage from the local Electron distribution and bundled notices for 42 runtime dependency entries. This was a local build. The public artifacts are built on GitHub. |
| `node tools/qa/packaged.cjs dist/Slothy-*.AppImage` | Exit 0. Transparent canvas with visible pet, upper-left dock, and matching saved DNA, inventory and outfit. |

The sandbox exception is for isolated Linux test processes only. The local shared X server emitted OS integration warnings and sometimes lacked a window list. The intentional crash tests log a child-process fatal message. Desktop performance varied with contention. The local smoke sampled 18.7 fps and 393.6 ms p95 during concurrent checks. The [dedicated runner](https://github.com/sapkan/SLOTHTAMA/actions/runs/50664512547/job/156334521985) sampled 62.9 fps and 16.9 ms p95. The harness measures intervals between canvas clears. User hardware and load affect the result.

The first Mac run that launched the DMG timed out waiting for the dock. Its test clicked the portrait without checking whether hover had already opened it. On an isolated Linux desktop, parking the cursor at the portrait reproduced an initially expanded dock. Commit `1a668e1` changed only `tools/qa/packaged.cjs`. The revised test checks the initial state, closes an open dock and requires a fresh opening with a visible care button. Both initial states passed on Linux.

A separate X11 check used XTest pointer events and a temporary Tk window with the locally packaged AppImage on a 1280 × 960 virtual display. One center click reached the window below. Hovering over the top-left portrait revealed the dock and a click on Pin changed its pressed state. This check used a disposable test harness.

## Dependencies and licenses

`npm audit --omit=dev --json` reported zero issues after updating the affected runtime transitive versions. `npm audit --json` reported 11 moderate development dependency entries via the packaging stack's glob and minimatch versions. The suggested fix downgrades electron-builder across a major version. The remaining advisories need a compatible packaging toolchain update and another native build matrix.

npm printed upstream deprecations for boolean, glob, inflight, lodash.isequal and rimraf. It also flagged install scripts for electron-winstaller and get-windows. Native CI installs with `npm ci --ignore-scripts` and explicitly checks the needed binding. A clean lint run does not remove those upstream notices. See [notices](../THIRD_PARTY_LICENSES.md) and the packaged `THIRD-PARTY-NOTICES.txt`. Rights and legal terms need owner review before a stable release.

## Native verification at the release commit

A fresh clone at [1a668e1](https://github.com/sapkan/SLOTHTAMA/commit/1a668e1e37d98247ac41482ad622a7a481c926f4) passed `npm ci --prefer-offline`, `npm run lint`, `npm run format:check` and `npm test` with 150 passed, zero failed and zero skipped in 147.73 s. The working tree remained clean. The [source workflow](https://github.com/sapkan/SLOTHTAMA/actions/runs/50665375911) passed all five jobs. The [distribution run](https://github.com/sapkan/SLOTHTAMA/actions/runs/50665376673) built on each target OS.

| Runner | Source tests | Installer and launch evidence |
| --- | --- | --- |
| [Windows x64](https://github.com/sapkan/SLOTHTAMA/actions/runs/50665376673/job/156337246448) | 149 passed, 1 skipped because SIGKILL is Unix-only | `npm run dist:win`. Loaded the native window helper, ran NSIS with a temporary destination and launched the installed Slothy.exe. |
| [macOS 15](https://github.com/sapkan/SLOTHTAMA/actions/runs/50665376673/job/156337246470) | 150 passed | `npm run dist:mac`. Checked x86_64 and arm64 in the app and window helper with lipo. Verified the ad hoc signature, mounted the DMG and launched the app inside it. The initial dock was already expanded with the pointer near it. The test closed and reopened it. |
| [Ubuntu 22.04 x64](https://github.com/sapkan/SLOTHTAMA/actions/runs/50665376673/job/156337246152) | 150 passed | `npm run dist:linux`. Started the AppImage in an isolated X11 session using extract-and-run. |

All three runners called `node tools/qa/packaged.cjs` on the native executable. The test requires a painted transparent overlay, the correct version, a working upper-left dock and a pre-rename save with matching DNA, clothes and inventory. None of these runs establishes trust by Windows SmartScreen or Apple Gatekeeper.
