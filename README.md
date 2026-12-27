# Slothy!

Formerly Slothtama.

Copyright (c) 2026 sapkan. All rights reserved. Slothy! is proprietary and confidential. See the [project license](LICENSE) and [third-party notices](THIRD_PARTY_LICENSES.md).

A plain JavaScript Electron app with one transparent canvas overlay per display. The sloth lives on the primary display by default. It crawls the floor, climbs the walls and hangs upside down from the ceiling of that display's work area.

For the landing page and limited demo, follow the [local site instructions](site/README.md). A private repository can restrict access to Pages and Releases. The preview has its own browser save. The desktop app stores your pet locally.

See the [beta changes](CHANGELOG.md), [verification report](docs/BETA-VERIFICATION.md) and [QA steps](QA.md).

## Run

Use Node.js 24. Open a terminal in the folder containing `package.json` and run the following commands.

```sh
npm ci --ignore-scripts
node packaging/native.cjs
npm start
```

The native helper prepares optional window discovery on Windows x64. The first run can download Electron. Slothy opens in the [3D coat preview](art/slothy/README.md#stage-2-coat-preview). In the tray, **Show sloth** reopens it and **Show 2D pet** opens the animated desktop companion. Run `npm start -- --slothy-2d` to start directly in the animated mode. When running from source, disable **Launch at login** before moving or deleting the app folder.

## Try the controls

Choose **Show 2D pet** from the tray to use the animated pet controls. Click or tap the little portrait at the upper left to open the dock. Sound starts off. Use the speaker to turn on UI taps and quiet snores. Baby whistles also require the setting in Stats. Pin keeps the dock open. The **•••** menu includes Notes, Stats, Items, Build and Settings. Hovering keeps the dock closed. The default hide radius is 190 px, with 900 ms grace and a 200 ms fade. Touch times out after eight seconds. Settings includes reduced motion, pinned and always-visible controls.

Choose **Hide Slothy** in the dock to hide the pet, portrait, and controls together. Slothy! stays running in the system tray. Choose **Show 2D pet** from the tray menu to bring it back.

Drag the portrait anywhere within the display’s work area, or focus it and use the arrow keys. The app remembers the position and opens the dock beside the portrait. To return it to the upper left, open **••• → Settings → Reset portrait position**.

Use **••• → Settings → Sloth size** to try sizes from 70% to 150%. The pet and preview change together. **Reset** returns to the size chosen for your display. To rename your sloth, open **DNA**, edit the name and choose **Rename** or **Cancel**.

- **Care** lets you pet, feed, brush or tuck in your sloth. Tap the sloth directly or use the close-up. The first shared action each UTC day earns one bond and 15 coins. Feeding costs five coins and leaves the coat clean. Petting alone can unlock every dye. Open **Time together** for age and coin progress. No streak is required.
- **Groom** clears a leaf or a muddy spot in one tap. For hands-on care, select the brush or washcloth and touch the coat. You can brush for comfort even when clean. Offer water or medicine when available. Press **Escape** to put a tool away.
- Only active desktop time creates care moments. One appears every 12 active hours, alternating coat care with water or occasional sniffles. Brushing and washing alternate, so each appears every 48 active hours. Your sloth handles any missed moment within four real hours, even while away. Bond, clothes and coins are safe. Older saves keep at most one outstanding care moment.
- Active desktop time earns five coins per 30 minutes, up to eight times a day. With the daily care bonus the maximum is 55 coins per UTC day. The app checks presence every 15 seconds. Hidden, locked, closed and idle time earn nothing and add no care moments. After five minutes of system inactivity the pet can settle to sleep.
- **Boutique** lets you try a piece on the live pet before buying. Open **Outfits**, choose **Collect free** under the Harbor tee and then **Equip**. Also try Clover checks, Cloud pajamas, Alpine knit, Sunflower bib and Koi brocade. Use the swatches to dye an outfit. The Dockside beanie and Straw boater are in Headwear. Switch tabs or leave the dock to clear a preview. Use **Owned** to remove or swap a piece. No payment service is used.
- In **Boutique → Wardrobe**, mix tops, pants, shoes, headwear, glasses and accessories. **Randomize** uses only free or collected pieces. Choose a fur color and a background for the dock previews. **Save an outfit** remembers up to 12 named combinations. Click a saved name to put it back on. Deleting a look keeps the clothes.
- **DNA** shows ten traits, generation, age and rarity. Traits come from a saved random seed and guide the choice of existing gestures. Rarity measures how unusual the combined trait extremes are. Adopting a new sloth costs 3,000 coins and requires two confirmations. The previous sloth moves to the Sanctuary and can be restored there.
- Choose **Edit** or press **E** when focused. Use **Items** to buy furniture and **Build** to change placed items. Confirm saves fractional screen positions, Cancel discards changes and Done exits. Undo and Redo are available while editing. **Escape** closes an unpinned dock.

The animated desktop pet uses an illustrated Canvas 2D rig with a small pale face, dark eye stripes, long forelimbs, shaded fur and three hooked claws per foot. It crawls with its belly low, turns through a front-facing pose and moves one limb at a time. During rests it looks around, blinks, yawns, scratches, stretches or curls up to sleep. Pet it to wake it. Reduced motion limits decorative idles and reactions.


- Drag the sloth near an oak branch to let it grip the branch. Drag it near a wall or the ceiling and release to grab the edge. An open-air release settles on the floor. When hanging, the sloth can stretch or scratch during a pause. Tap for a slow dance, tap twice for a victory wiggle or touch a reaching paw for a high-five. Sleep and reduced motion take precedence.
- Pick a monitor under **Sloth lives on:**. Move or resize a display to check that overlays and placements adapt. Click through an empty region of the overlay. X11 uses native rectangular input regions, so the transparent pixels immediately around artwork may still receive your click. Chromium's X11 overlay uses one clipped overscan column to preserve all drawable edges.

Each planted paw stays anchored to its surface while the body shifts or another limb reaches. Use **Debug: surfaces** in the tray to see the contacts, skeleton and joint angles.

## Personality and movement

Your sloth’s inherited traits weight 48 slow animation variations: curious scans, shy glances, affectionate gestures, sleepy stretches and playful sways. Recent moves are excluded from selection, and individual cooldowns keep them from repeating too often. Automatic handshakes wait at least five minutes after launch; autonomous grooming has a three-minute cooldown. Quiet mode and reduced motion suppress decorative accents.

Open **••• → Stats** to set weather or enable weekly visits. Pet a sleeping sloth to wake it. Baby whistles are off by default. The UI uses soft, low-pass filtered tones with up to 5% pitch variation. To override a sound, supply a licensed WAV in `assets/audio/` named `hover.wav`, `tap.wav`, `tab.wav` or `purchase.wav`. For new overlay accessories, set the matching entry's `sprite` in `items.json` to a transparent PNG or WebP such as `assets/accessories/crown.png`. The original felt hat and knit scarf use their existing rig drawings.

The **Adoption Certificate** in **DNA** shows your Sloth ID and offers a Recovery Code and QR. Keep a **Download my sloth** backup if you want to move the full profile. Import shows the sloth's name, age, and coin balance before switching, and writes a rescue copy of the current profile first. A Recovery Code restores the generated identity, with a new inventory and progress. Renames and other edits are included in full backups.

The desktop app keeps its journal, alternating snapshots, pointer and four rotating backups in Electron's user data folder. It resumes from the newest verified copy. To make a raw copy, quit the app and copy the entire folder together. Every record has a checksum for corruption detection. There is no cloud sync. If the app cannot find a valid save, the Recovery screen lets you restore a backup or an identity. The original files are preserved.

Use **Items** to place a sun patch, toy or branch. The patch and branch stay mounted. Loose objects fall, slide and stack using their rotated bounding boxes. Put a patch near the sloth's current path to see it bask. A weekly visit from an isolated branch uses a temporary vine. One simulated week is 84 minutes of active app time. Travel and sleep can delay a visit.

Press **D** with the overlay focused or choose **Debug: surfaces** in the tray. The arrow points down with gravity. The label shows support, activity, decision reason, six drives, travel speed in CSS pixels per second, head roll and joint angles. Green marks locate actual contacts. Head angle is measured in screen coordinates. The head and its accessories rotate with the body on walls and inverted surfaces. Forced transfers have separate speed and acceleration limits.

### Tuning

- In `config.js`, `BODY_LENGTH` is 105 CSS pixels for a roughly 60 cm adult reference. `TREE_BLPS` and `GROUND_BLPS` are .028 and .016 body lengths per second, with .042 and .025 hard caps. These are movement targets. Stops, forelimb-only ground pulls and temperament reduce the average.
- `STEP_SECONDS` is 3.8 including `SETTLE_SECONDS` of .8. Four sequential limb transfers take 15.2 seconds. `PIVOT_SECONDS` is 8 and `REVERSE_SECONDS` is 15.2. `PHYSICS_STEP` is 1/120 seconds with interpolated rendering. The desktop aims for 60 fps when drawing is cheap, 30 fps under load or with reduced motion, and slower updates during sleep.
- `TIME_SCALE` is 120, giving a 12-minute day. Behavior timings, attention reaches and the slow hunger and coin clocks use real seconds. See `behavior.js` for the temperament presets, gesture durations and utility scores.
- Run `npm test` to check seeded motion, individual grips and frame-rate independence, plus 10,000 simulated hours per temperament.

The [limb kinetics study](https://pmc.ncbi.nlm.nih.gov/articles/PMC10263148/) describes lateral-sequence diagonal couplets. The rig spaces four swings evenly so three grips can always support the body while walking. The [wild sleep study](https://pubmed.ncbi.nlm.nih.gov/18482903/) measured 9.63 hours per day. [Field observations](https://doi.org/10.7717/peerj.15430) support day and night activity. The [two-toed sloth ethogram](https://pmc.ncbi.nlm.nih.gov/articles/PMC10936293/table/tab1/) inspired social reaches and grooming. Weather presets, the ±135° yaw allowance, individual preferences and the weekly visit are simulation choices. Further reading covers [neck motion](https://doi.org/10.1098/rspb.2023.1592), [warm microhabitats in B. tridactylus](https://doi.org/10.1016/j.jtherbio.2022.103387) and [ground visits](https://news.wisc.edu/whats-with-sloths-dangerous-bathroom-breaks-maybe-hunger/).

## Blender assets

The live Electron preview uses the procedural Canvas renderer. For photorealistic source art, use a licensed, rigged brown-throated three-toed sloth with a fur groom, facial controls and markers at each paw contact. Pack fur and skin materials, including color, roughness and normal textures, into `sloth.blend` next to `package.json`. Add the model's action names in `tools/clips.json`. The pipeline in `tools/README.md` writes its assets to `app/assets/sloth/`. Live model integration would need to bind the paw markers to the surface contacts.

Run `npm test` for the Node tests. Run `npx electron tools/qa/desktop` in a desktop session for an isolated smoke test. See `QA.md` for verified platforms and `CONTRACTS.md` for the module boundaries, IPC and data schemas.

## Window-aware patrol

The sloth patrols the full work-area perimeter on the desktop. When a window
is selected, it climbs to the ceiling, drops onto the window, then patrols
the top and whichever outside sides have room. Maximized windows use desktop
patrol. Open the tray's **Debug: surfaces** to inspect surface normals, the skeleton, and current grips.
**Debug: fake window** creates a draggable rectangle with a resize handle in
the lower-right corner. Toggle **Debug: fake fullscreen** to test returning
to the desktop.

X11 window discovery uses EWMH via `xprop` and `xwininfo` (usually in the
`x11-utils` package). Windows and macOS use the optional `get-windows`
library. On macOS the watcher requests neither screen recording nor
Accessibility permission for window titles or URLs. If an OS policy blocks
enumeration or the optional library is unavailable, desktop patrol and the
debug window still work. Wayland does not expose other apps' windows.

## Browser preview

Build with `node tools/build-preview.js` and serve `build/preview` with any local static web server. Use **Branch**, **Ground** and **Pick up** to compare poses. Focus the sloth and press **Enter** or **Space** to pet it or use the selected tool. The browser remembers the preview bond, wardrobe, sound toggle and greeting. Reset clears the bond and wardrobe. Switch tabs to pause the simulation. Tune movement durations and weights in the `moves` table in `behavior.js`.

## Distribution and beta builds

Use `npm run pack` for an unpacked development bundle. Run `npm run dist:linux` on Linux, `npm run dist:win` on Windows, or `npm run dist:mac` on macOS. The build writes an AppImage, NSIS installer, or universal DMG and updater ZIP into `dist/`. The profile remains in the operating system's Electron user-data directory. See [packaging and signing instructions](docs/PACKAGING.md) for platform requirements and verified costs.

The Linux overlay uses X11. On a Wayland desktop with XWayland, start a raw AppImage with `./Slothy-1.0.0-beta.1-linux-x64.AppImage --ozone-platform=x11` if the compositor selects the native Wayland backend. An X11 session supports window-aware patrol. Under Wayland, Settings explains the fallback.

Developer tools are available with **Ctrl+Shift+D** (**Command+Shift+D** on macOS) on the focused overlay, or with `--sloth-developer` at launch. Use **D** to toggle the surface display once developer tools are enabled.

In Settings, **Report a problem** opens the review form. **Ctrl+Shift+R** or **Command+Shift+R** opens the same form while the overlay is focused. Reports require an owner-configured endpoint. Diagnostics, screenshots, backups, and automatic reports each have explicit consent controls. Native crash dumps stay local. See the [reporting deployment and review instructions](reporting/README.md).

### How to ship an update

1. Run `npm test` and exercise the packaged app on each supported OS. Review the [release checklist](docs/RELEASE-CHECKLIST.md).
2. For renderer-only changes, set the compatible shell range and build a signed content candidate with the owner-gated **Signed content candidate** workflow. See [content signing and key custody](docs/CONTENT.md).
3. For shell changes, update the package version and lockfile together. The owner authorizes a matching beta tag for native packaging, signing, and the unpublished GitHub Release draft. Verify the signed installers and the updater metadata before releasing that draft.
4. Upload reviewed artifacts, then sign the channel policy with the exact content version and installer hashes. Serve the policy and renderer bundles over HTTPS. Use a small beta rollout, verify live reload and rollback, and increase the percentage after reviewing results. See [feed format and controls](docs/UPDATE-FEED.md).
5. Codex can prepare and test code, document failures, and, with authorization, open a beta PR. The owner holds the private keys, configures GitHub Secrets and hosting, publishes signed policies and releases, and approves promotion to stable.

Build the landing page with `npm run build:site`. See the [Cloudflare deployment guide](docs/DEPLOY.md). It includes the browser demo and has a separate [GitHub Pages workflow](.github/workflows/pages.yml). Use the `--latest` option after the output path for published release metadata. The [privacy draft](docs/PRIVACY-DRAFT.md), [terms draft](docs/TERMS-DRAFT.md), and [asset notices](THIRD_PARTY_LICENSES.md) are ready for owner review.
