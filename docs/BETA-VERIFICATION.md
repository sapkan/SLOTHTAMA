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

## Public beta

The [release job](https://github.com/sapkan/SLOTHTAMA/actions/runs/50665376673/job/156338599471) ran with `gh workflow run release.yml --ref main -f channel=beta -f publish_beta=true`. The public tag [v1.0.0-beta.1](https://github.com/sapkan/SLOTHTAMA/releases/tag/v1.0.0-beta.1) resolves to `1a668e1e37d98247ac41482ad622a7a481c926f4`. The GitHub API returned `draft=false` and `prerelease=true`. No stable release was promoted. The Windows installer has no publisher signature and the Mac build has no Developer ID signature or notarization.

`node tools/site-downloads.cjs --latest` followed the public redirects, fetched all three files and verified the byte counts and SHA-256 values below. They also matched the published [SHA256SUMS.txt](https://github.com/sapkan/SLOTHTAMA/releases/download/v1.0.0-beta.1/SHA256SUMS.txt). Check a download with `Get-FileHash -Algorithm SHA256 <path>` on Windows, `shasum -a 256 <path>` on macOS or `sha256sum <path>` on Linux.

| Installer | Bytes | SHA-256 |
| --- | ---: | --- |
| Windows x64 EXE | 123,747,810 | `310189e905b2bb6bd1c8fa1461d045ffcd9d3e2a342e974e4074b143ea3e21ef` |
| macOS universal DMG | 229,662,437 | `8cbddef08515816deec8b2ed3445ceab80830d5c0cc0280379d3579720c401c7` |
| Linux x64 AppImage | 129,139,145 | `0a43df4060853065f3c88d8321e0ad335c79c7592cbc3c5191b67dd192c7ceec` |

## GitHub Pages

[Deployment 50665907163](https://github.com/sapkan/SLOTHTAMA/actions/runs/50665907163) published the [landing page](https://sapkan.github.io/SLOTHTAMA/) and [limited browser preview](https://sapkan.github.io/SLOTHTAMA/demo/) with the official [Pages workflow](../.github/workflows/pages.yml). [Source checks](https://github.com/sapkan/SLOTHTAMA/actions/runs/50665907161) passed again. The `8cea767` changes after the release tag were confined to the website and documentation.

- `SLOTHY_SITE_URL=https://sapkan.github.io/SLOTHTAMA/ node tools/build-site.cjs build/site --latest` produced a 1.5 MiB site including the isolated demo. The deployment excludes desktop installers. The root and demo returned HTTP 200. Both public HTML documents matched the locally built files byte for byte.
- `html-validate build/site/*.html build/site/demo/index.html` passed. `cspell --config site/cspell.json site/index.html site/README.md` reported zero issues. Biome checked 84 files for lint and formatting.
- The separate local `/slothy/` rehearsal at 360 px used Chromium with 400 ms latency and 800 kbit/s. It rendered the landing page, loading still and painted demo, with zero errors. The repository name and live URL are unchanged.
- [Before and after evidence](front-door/README.md) distinguishes the earlier Electron preload error from the later GitHub 404. [Pages guidance](../site/README.md) covers the service limits, product restrictions and destinations for future paid features.

### Live download and browser checks

`gh workflow run verify-pages.yml --ref main` launched the [live matrix](https://github.com/sapkan/SLOTHTAMA/actions/runs/50666037862). It used `PREVIEW_ENGINE=<engine> SLOTH_REQUIRE_DOWNLOADS=1 node tools/qa/site-live.cjs https://sapkan.github.io/SLOTHTAMA/`. Each browser used desktop OS user agents, clicked the primary link and each matching platform link, and checked the filename and SHA-256 of every downloaded file. The live run tested all 18 download events. A Chromium run against the local subpath with the public release also passed all six.

| Engine | Download events | Unique links | Page, console, HTTP and request errors |
| --- | ---: | ---: | ---: |
| [Chromium](https://github.com/sapkan/SLOTHTAMA/actions/runs/50666037862/job/156339299451) | 6/6 | 28 | 0 |
| [Firefox](https://github.com/sapkan/SLOTHTAMA/actions/runs/50666037862/job/156339299771) | 6/6 | 28 | 0 |
| [WebKit](https://github.com/sapkan/SLOTHTAMA/actions/runs/50666037862/job/156339299908) | 6/6 | 28 | 0 |

The live tests also exercised keyboard-only navigation, JS disabled, canonical and sitemap URLs, an intentional missing-page request, and non-empty demo pixels. The expected 404 was verified separately. An earlier rehearsal received one transient 503 from the sitemap. A direct repeat and all three final browsers got 200.

Chromium with axe-core found zero violations on the landing page in light and dark modes. This automated check does not certify full WCAG conformance. Mobile emulation confirmed the copy-link action. The four [public screenshots](front-door/README.md) cover 360, 768, 1280 and 1920 px. All nine gallery images decoded. The embedded and standalone previews painted at all four widths.

`lighthouse https://sapkan.github.io/SLOTHTAMA/ --only-categories=performance,accessibility,best-practices,seo --output=json` ran against the release page in local headless Chromium. Lighthouse 13.9.1 scored **94 performance, 100 accessibility, 100 best practices and 100 SEO**. First contentful paint and largest contentful paint were both 1.4 s, total blocking time was 290 ms, and cumulative layout shift was 0. Lighthouse flagged a slower-than-expected test CPU. A pre-release check under heavier load scored 65, 100, 96 and 100. A higher-resolution portrait resolved the responsive image finding. The two performance results are sensitive to system load.

All ten checks on the deployed commit `8cea767` completed successfully with zero check annotations. The package matrix at `1a668e1` had a GitHub capacity notice for Mac runners and no warning or error annotations. The tag-only draft job was intentionally skipped for manual beta publication.

On the live site, Chromium also played and paused the 8.4 s limited preview and the 36.15 s desktop tour by keyboard at 360 and 1280 px. Reduced motion kept them paused on entry. The live 360 px check with 400 ms latency and 800 kbit/s reached the loading still and painted canvas without console or HTTP errors.

## Remaining limits and owner decisions

- This is an unsigned beta. Keep OS security protections enabled. Publisher signing, Apple notarization, production update keys and explicit stable-release approval belong to the owner.
- Use the [manual checklist](../QA.md) on real hardware for login, physical monitors, mixed display scaling, sleep and wake, touch, and compositor differences. The Mac architecture inspection does not prove both processors were tested in person. Linux testing used X11. The eight-hour soak, physical power loss and exhaustive wardrobe combinations remain unverified.
- The shipped character uses the procedural 2D rig. No production Blender footage was generated. To use the optional pipeline, put a licensed, rigged, furred `sloth.blend` at the repository root with the actions in `tools/clips.json`, textures and the required stride properties.
- The app uses local saves. There is no configured public report server, remote rollback service or active shell update feed in this beta. Tests used isolated keys and test data. No customer data, account or payment processing was added.
- Review the project code and art license, privacy and terms drafts before a wider launch. See the [release checklist](RELEASE-CHECKLIST.md). The remaining build advisories, upstream deprecations, strict type checking and real-device coverage prevent a completely warning-free production claim.
