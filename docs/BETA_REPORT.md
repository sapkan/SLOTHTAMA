# Slothy! 1.0.0-beta.9 • Local release check

**Hold for platform testing.** The candidate is unsigned. No release, tag, public push or Cloudflare deployment was made.

The recovered application commit is 220a14e. The previous temporary VM checkout was lost. This build combines the surviving worktree (including uncommitted files) and recovered fixes. It cannot be certified identical to the lost checkout.

## Linux x64, X11, software graphics

- `TMPDIR=/dev/shm npm test` passed 178 of 178 including journal recovery, clock rollback, duplicate wearable purchases and pose constraints. These are automated simulations.
- `npm run dist:linux` used the local Electron 45.8.1 distribution, verified packaged assets and included notices for 42 production dependency entries. AppImage size 135104919 bytes. SHA-256 `b9ec9188bca336a2ad9c497e24a8452f5028286783e86dd177b40ce70623fc14`.
- `SLOTH_QA_SOFTWARE=1 node tools/qa/packaged.cjs <AppImage>` passed with AppImage extraction on an isolated display. Verified 3D initialization, transparency, actual portrait clicks, close, pin and reopen, preserved fixture data, version and absence of test controls. The first test started before packaging had made the file executable and returned EACCES. Retested the finished file.
- `npm run test:desktop` using PET_PROJECT pointing at packaged resources/app.asar passed twice. Hover stayed closed. Hide retained the portrait. Drag, reopening, text entry, cancel, saved name, size reset, care, Boutique previews across eight collections, outfit swaps, saving a look, backup restore and deliberate renderer crash recovery passed. First run during compression saw 66.9 ms median redraw intervals. Repeat saw 19 ms median and 56.8 ms p95. These are main canvas redraws, not distinct 3D frames. Cold start was 8.6 seconds in the repeat. High-refresh smoothness remains unproven.
- Downloaded and checksum-verified beta 8 Linux, launched its extracted executable, named a test pet Willow and equipped Harbor. Copying only sloth-save.json missed the active slot. Repeated with all save files including the slot selector, journal and backups in a fresh profile. The packaged beta 9 executable matched name, 60 coins, equipped Harbor tee, settings, empty inventory and empty saved looks. This does not prove migration of populated named outfits. Always use the built-in backup or copy the whole profile with the app closed.

## Ten-minute check per real machine

1. Minutes 0–2. Export a beta 8 backup. Install over a populated test profile. Launch twice. Confirm one pet, the correct name, coins, settings and a saved mixed outfit.
2. Minutes 2–4. Hover, click, pin and close the portrait. Click through clear space. Hide, show from the portrait, then hide and restore from the tray.
3. Minutes 4–6. Drag between two screens at different scales. Drop on a window, resize it, minimize it and enter full screen. Watch for jumps and blocked clicks.
4. Minutes 6–8. Try a mixed outfit, double-click a purchase, check the exact coin balance, change size, feed and put the sloth to sleep.
5. Minutes 8–10. Quit, reopen, confirm progress, then check uninstall and reinstall on the disposable test machine. Keep a backup copy before rollback.

## Outstanding before stable release

No native Windows or macOS build or installation test here. Check SmartScreen, Gatekeeper, mixed DPI, full-screen games, graphics performance, suspension and repeated installs on actual machines. No extended soak, exhaustive visual clothing review, native Wayland test, or signed update test. The unsigned candidate has no trusted automatic shell updates. Keep beta 8 installers available. Restore the exported beta 8 profile when rolling back. Do not overwrite a newer profile.

## Public downloads

Fetched all three beta 8 installers directly from the public R2 download origin using curl with redirects. Each returned HTTP 200, and its byte length and SHA-256 matched site/downloads.json. This only checks delivery of existing files. No beta 9 files were uploaded. Windows and macOS installers were not executed.

## Local website

- The landing page distinguishes the upcoming 3D version from the public classic version. Install instructions sit next to each download, and checksums expand on request. The new hero is two real cropped captures of the Linux app canvas, composited over a neutral background and cut together at normal speed. The 22.125-second WebM is 376,985 bytes. It shows the sloth with and without the Harbor tee. This is not a continuous recording of a live shirt change. Older screenshots, tour and browser sample still illustrate classic Slothy.
- `npm run verify:site` on the final site verified 61 files, 51 local asset and page URLs, three download offers, and demo pet, persistence and reset. Largest asset was the hero video. `npm run lint` checked 103 files with no warnings.
- Browser matrix uses synthetic installers to check the button destinations and download events. Public installer checks above are separate. Chromium passed the four-width matrix including keyboard, fallback, JavaScript off, mobile and six fixture downloads. The final two-shot video replaced the first cut during this matrix. Built-site verification ran again after the replacement.
- Firefox also passed all four widths (360, 768, 1280 and 1920 px), keyboard, fallback, JS off, mobile and six fixture downloads. Desktop and phone screenshots were inspected. Playwright browsers on Linux do not certify native Safari, iOS or physical phones.
- WebKitGTK passed the same four-width and six-download matrix on X11 with screenshots disabled. Headless WPE failed in this VM. Local GTK libraries were supplied through the runtime environment. A separate GTK capture produced four screenshots but failed the console check because Playwright injects an inline stylesheet during WebKit screenshots. The site policy rejected it. No CSP exceptions were added, and the interaction-only run passed all assertions. Lighthouse scores and native Safari are unverified.

## Desktop effects follow-up to public Beta 9

| Report | Evidence and change |
| --- | --- |
| Velvet hammock flips and ropes end in open air | Reproduced the inversion in the public Linux AppImage. The uploaded mesh was composited in the pet frame. The independent render now stays upright, fades the rope tips and disappears while held or falling and on walls. Its velvet and hardware come from the existing 3D mesh. |
| Trails after moving or rotating near an edge | The clear path used the estimated silhouette for both pointer input and repainting. The fix tracks the full paint footprint and clears its pixels with outward rounding at fractional DPI. A simulated stale-silhouette regression fails on Beta 9 and passes on this branch. The VM did not reproduce the reported persistent marks in its baseline software-rendered runs. |
| Fireflies scatter | The old effect welded 13 luminous points into the rotating WebGL model. There are now four local lights on a separately bounded paint layer, with edge fading and a pause during pickup or a drop. |
| Background selection is easy to miss | All four room gradients were present before the fix. The control is now directly above the live preview and confirms the choice. Backgrounds appear in the dock previews. Selecting a room leaves saves, outfits and inventory compatible. |
| Concern about blocking or hanging | The hidden desktop canvas drops to one pixel and background rendering stops. Software WebGL waits briefly after a completed frame, leaving time for input. |

- Public Linux baseline AppImage SHA-256 matched the site's Beta 9 manifest.
- All 179 unit tests, lint, format, desktop smoke, packaged Linux smoke, Chromium site QA and built-site verification passed. The desktop smoke explicitly forced one renderer crash and then verified recovery of the name, wardrobe, painted portrait position and size.
- Native X11 drag and release from floor to ceiling and back at 100% and 150% on the packaged build left zero alpha in the vacated top region for both Velvet hammock and Fireflies. Checked the hammock visually in both orientations and while held.
- This is a Linux validation. Native Windows, macOS, hardware compositing, multi-monitor and long-running stability still need separate checks. Public downloads have not been replaced.

The 125% X11 run passed native clicks through both effects to a separate window and completed ten additional Fireflies drag and drop cycles. A paint counter recorded zero new 3D paints after hiding. Profiling still found a continuously animating CSS shadow on the restore portrait. Stopping that animation reduced the test process group's rounded CPU time from 7 seconds to 2 seconds over comparable 18-second hidden samples in the Linux VM. The portrait stays visible and restores the pet. These short samples are not a long-duration or hardware performance result.

### Graphics reset and input regression on the effects branch

- At 100% scale the previous Linux test package intercepted a native X11 click at a fully transparent corner with no effect equipped. The underlying target received the same click after applying the sloth-only alpha mask to every 3D frame. The opaque torso still accepted a drag.
- Forced loss of the WebGL worker context and then the old main-thread fallback context. The earlier build still reported a ready renderer with zero painted pixels on the floor. Two forced losses on the repaired worker path left 5,357 and 5,441 visible pixels in the sampled region. This exercises context recovery in software. It does not establish the cause of a reported machine hang.
- The prior packaged smoke test disabled graphics and could pass without rendering a 3D sloth. The new test requires 3D, switches all four room backgrounds, checks Care and Wardrobe, hides and restores, then drags the hammock and Fireflies separately from floor to ceiling and back using Chromium pointer input. Linux packaged results showed zero residual pixels on each vacated edge. The test uses a disposable profile and checks that coins, inventory and equipment survive.
- Local checks passed for 180 unit tests, lint, formatting, Chromium site tests, the built site and Electron desktop smoke including its deliberate renderer crash. The VM uses Mesa software graphics.

### Desktop effects follow-up

[Initial package jobs](https://github.com/sapkan/SLOTHTAMA/actions/runs/53100400004) checked c0ac600. The Windows installer passed. Ubuntu reported zero visible pixels after a rapid ceiling drop. macOS mounted the universal DMG but timed out waiting for 3D. [Initial QA](https://github.com/sapkan/SLOTHTAMA/actions/runs/53100400277) also exposed an unstable portrait measurement and a Firefox demo timeout.

- A 1920 × 1080 physics replay put the body about 800 pixels down the screen 417 ms after a ceiling release. The visible pose followed the pointer while a speed-limited carrier lagged behind. The 3D pickup now translates both samples and includes the pointer-up coordinate. Added 1280 × 1024, 1920 × 1080 and 3840 × 2160 regression cases.
- Measured about four pixels of overshoot on a 1280 × 960 Linux display. The new edge correction uses painted corners, including rotated and upside-down poses. The actual X11 desktop replay landed three times on the ceiling and three times on the floor inside the work area. The CDP path avoids the native cursor parked in the middle of the X display, which emitted an unrelated button-up move during synthetic drags.
- A press transform shrank a 44-pixel portrait to 42.24 pixels. The launcher now keeps its size during the press. The test holds the left button through the move and checks the hit area and saved position after renderer recovery.
- Headless Firefox reported AllowWebgl2:false here. Firefox on an isolated X display rendered the 3D preview and passed at 1280, 390 and 320 CSS pixels. The macOS package check requests SwiftShader in CI and reports renderer diagnostics on a failure. Customer graphics settings are unchanged.
