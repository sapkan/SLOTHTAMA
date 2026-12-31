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
