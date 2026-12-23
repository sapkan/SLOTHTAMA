# Slothy! release QA

## Scope

Slothy! is a plain JavaScript Electron desktop overlay. Automated runners launched the Windows x64 installation, the mounted universal Mac app and the Linux x64 AppImage on X11. Each check required the correct saved profile, a visible sloth on a transparent canvas and a working upper-left dock. See the [verification report](docs/BETA-VERIFICATION.md). A simulated user agent only tests web download selection.

The Mac check inspects the Intel and Apple silicon slices and runs the app on the hosted Mac. Direct execution from a mounted DMG on a runner does not represent Gatekeeper on a downloaded file. SmartScreen, real login, physical multi-monitor setups, touch and Wayland behavior need hands-on checks.

## Repeatable checks

| Command | What to inspect |
| --- | --- |
| `npm ci`, `npm run lint`, `npm run format:check`, `npm test` | Install the lockfile, check JavaScript and run the full Node suite on Node.js 24. |
| `node --test recovery.test.js save.test.js rename.test.js` | Golden profile, identity and items, export, restore, corrupt copies, crash injection and replay of 10,000 actions. SIGKILL injection runs on Unix. |
| `npm run test:desktop` | Isolated Electron profile, care, outfit, save, restore, hide to tray, reveal and forced renderer recovery. An intentional crash produces a child-process fatal log. |
| `npm run test:updates` | Ephemeral test keys, staged content, dock pin, reload, preserved identity and rollback during health checks. Production endpoints stay disabled without owner configuration. |
| `npm run dist:linux`, `npm run dist:win`, `npm run dist:mac` | Run on each target OS. See [packaging](docs/PACKAGING.md) for optional bindings and signing. |
| `node tools/qa/packaged.cjs PATH_TO_APP` | CI-only test on a disposable runner. Supply the Linux AppImage, installed Windows executable or mounted Mac executable. Uses an isolated pre-rename fixture and loopback debugging. The Linux runner uses Chromium's test-only sandbox exception. |
| `npm audit --omit=dev`, `npm audit` | Check shipped dependencies separately from build tooling. Review warnings in both inventories. |
| [Pages checks](docs/PAGES-QA.md) | Verify release assets, keyboard and no-JS navigation, responsive screenshots, demo canvas, limited-preview fallback and current public deployment. |

## Manual desktop checks

1. Launch twice. Expect one sloth, an upper-left portrait and a working system tray. Confirm typing and clicking through empty areas still work.
2. Click or tap the portrait. Feed or brush, try a free outfit, place and rotate a branch, exit Edit and reopen Stats. Try keyboard navigation and reduced motion.
3. Drag near each edge and let go. Check three or more grips during turns. Release in open space to see a short fall. Resize the display while the sloth is far from the origin.
4. Export a backup from DNA, restart and compare the name, Sloth ID, outfit and items. Import the same backup. A Recovery Code restores identity only.
5. Use Ctrl+W or Cmd+W, then Show sloth in the tray. Verify login registration after a real sign-out, display hotplug with mixed DPI and the Wayland fallback on appropriate systems.

## Limits

The eight-hour heap check is opt-in with `SLOTH_SOAK_HOURS=8 npm run test:desktop`. A short smoke test does not establish long-term memory use, physical power-loss durability or performance across hardware. Windows directory sync differs from Unix. The limited browser demo uses a temporary pet. No account, cloud backup, payment service, live reporting endpoint or production signing credential is included.
