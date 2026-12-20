# Slothy! 1.0.0-beta.1 requirement audit

The baseline was clean main at `3ab9e42`. The beta candidate began at `cb9872e`. Newer instructions govern conflicting requests. A check below verifies only the stated scope. See the [verification record](BETA-VERIFICATION.md) for the final candidate.

| Area | Baseline status | Evidence and release scope |
| --- | --- | --- |
| Transparent frameless always-on-top desktop overlay, no taskbar entry, single instance, tray, launch at login, hide and show | Partly done | main.js and login.js. Electron smoke verified tray reopen and stationary cursor. Check actual login and task switcher on each OS. |
| One full display overlay, bounds, work area, DPI, click-through, active display selection | Partly done | main.js and display.test.js. Physical DPI and hot-plug still need hardware. The full display overlay supersedes the early 128px window. |
| Resize and recover position | Broken | Reproduced off-screen after reducing the work area from 3840×2160 to 1280×720. Fixed in 812b922 and tested on the first frame. |
| Surfaces, obstacle discovery, foreground arch, fullscreen fallback, corner transitions, attached furniture | Partly done | patrol.test.js, world.test.js, windowWatcher.test.js. Test window for the tour. Native window observation remains OS-specific. |
| Hand, foot contact, hang, head inversion and directional changes | Broken | Window turn probe observed a loss of three-point support in 297 of 480 turn frames. In 812b922 two angular thresholds agree, with a real geometric contact assertion. The final test checks the grip contacts during every sampled turn. |
| Slow hand transfers, damped swing, release, fall, pickup, corner, secondary motion and bounded acceleration | Done and verified in simulation | physics.test.js, desktop-rig.test.js and 20,000 seeded ticks in world.test.js. The newer deliberate pace supersedes prototype screen crossing times. |
| Anatomy, Canvas IK, joint limits, coat and face, postures and reactions | Partly done | Inspect desktop-rig.js, study-rig.js, coat.js, portrait.js and study-art.js. The captures show the real procedural 2D renderer. Photorealism and anatomical accuracy remain visual judgments. No stock imagery. |
| Optional Blender pipeline, Cycles, stride and VP9 clips | Partly done | tools/render_clips.py and tools/clips.json. No licensed production sloth.blend supplied in this checkout. No substitute model made or final fur renders verified. |
| Upper-left proximity bubble, touch, pin, edit button, E, keyboard, visibility, tray and developer controls | Partly done | reveal.test.js, renderer.js, index.html and desktop smoke. Physical touch and global OS behavior unverified. |
| Notes, Stats, settings, feeding, grooming, washcloth, rest, water and medicine | Done and verified for tested flows | stats.test.js, wellness.test.js, desktop and browser tests. Care is optional, there is no backlog, time away is capped and no offline coins accrue. |
| Personality, custom name, 10 traits, prestige, DNA, Sanctuary, inventory and outfit attachment | Partly done | economy.test.js, recovery.test.js, stats.test.js and desktop try-on. Visual inspection of every possible outfit combination is outstanding. |
| Items, placement, rotation, flip, duplication, inventory and undo | Partly done | shop.test.js, stats.test.js and Build capture. Physical touch and exhaustive multi-monitor drag testing remain. |
| Audio and reduced motion | Partly done | Procedural Web Audio, demo mute migration, reduced-motion media handling and paused-video checks. Speaker and user-perceived comfort unverified. |
| Recovery Code, certificate, QR, local identity, journal, import/export, migration, backups and corrupt-disk recovery | Broken | Post-rename write error could overwrite a newer state. Modern corruption could enter legacy migration. Fixed in 8da54b0. Focused suite passed 37 tests including 10,000 actions and the pre-rename fixture. No real power loss was simulated. |
| Signed content and shell update policy, health window, safe activation, rollback | Partly done | 31 focused tests and forced renderer rollback passed. Trial cancellation and rechecking displays fixed in 0feb84d. Production public key and endpoints absent. Actual signed N to N+1 upgrades unverified. |
| Opt-in diagnostics, local report queue, redaction, screenshot approval, backup opt-in and server | Partly done | problem-reports.test.js and reporting/server.test.js. Live recipient, digest and external services unverified. No private credentials used. |
| Naming, old profile, installer ID and app settings | Partly done | Slothy! UI, technical slothy. Kept stable com.slothdesktop.pet and the Sloth Desktop Pet data directory. GitHub repo stays sapkan/SLOTHTAMA. Domain purchase and trademark clearance are outside the approved work. |
| Installers, platform packaging, signing, release and promotion | Partly done | electron-builder and .github/workflows/release.yml. Requires real OS runners. The unsigned beta is distinct from stable. No public downloads existed at baseline. |
| Site, subpath, 404, SEO, dark mode, accessibility, keyboard, no JS, real footage and limited demo | Broken live | GitHub served its own 404 before site scripts could run. Historical Electron-page incident is separate. New desktop captures and demo still in baf7b67. Verify delivery separately. |
| OS downloads, mobile copy, missing release, link fallback, sizes and SHA-256 verification | Partly done | Three-engine synthetic downloads and release selection tests. Empty Releases list cannot establish public downloads. |
| Pages from Actions in the same repo, limits, privacy and terms | Partly done | GitHub API lists public repo, Pages workflow source and URL. See site/README.md and docs/PAGES-QA.md. No analytics, commerce, SSR or installers in site output. Legal drafts need owner review. |
| Code hygiene, documentation, changelog, asset notices and dependency audits | Partly done | Added Biome and CHANGELOG.md. Replaced uncertain images, bundled dependency notices and audited runtime dependencies. Full strict type checking and long-duration testing remain separate checks. |
| Clean-clone verification | Not started at baseline | See the [beta verification report](BETA-VERIFICATION.md). Local green checks do not establish hosted CI. |

## Exclusions and decisions

- The app remains a desktop companion with no accounts, cloud sync, store, real payments or mobile client. Earlier web storage, multi-tab writer and mobile wrapper instructions do not apply to a deliberately temporary browser preview.
- A project name, profile folder and GitHub repository slug have different compatibility requirements. Keep old interoperable technical IDs and never relocate existing saves casually.
- Keep publishing free under GitHub Pages. Move paid offers, checkout, billing and any commercial storefront to a suitable commerce host before charging.
- The user retains approval for stable promotion. Signing keys, service onboarding and the legal terms belong to the owner.
