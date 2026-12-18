# SLOTHTAMA

A plain JavaScript Electron app with one transparent canvas overlay per display. The sloth lives on the primary display by default. It crawls the floor, climbs the walls and hangs upside down from the ceiling of that display's work area.

## Run

Install Node.js 22.12 or later. Extract the ZIP, open a terminal in the `sloth-pet` folder, and run:

```sh
npm ci
npm start
```

The first run can download Electron. The tray menu has **Show sloth**, **Sloth lives on:**, **Launch at login**, and **Quit**. With an overlay focused, Ctrl+W (Command+W on macOS) hides the overlays. Launching a second instance restores them. When running from source, disable **Launch at login** before moving or deleting the app folder.

## Try the controls

Use the **✎ Edit** button at the upper left to open item editing. Tap a placed item to move it, or choose Place in Shop. Confirm commits the change. Cancel discards the preview. **Done** exits edit mode in one tap. **E** toggles editing while the pet is focused. **Escape** exits. The button has a 44px minimum hit area.

The sloth is an illustrated Canvas 2D rig with a small pale face, dark eye stripes, long forelimbs, shaded fur and three hooked claws per foot. It crawls with its belly low, turns through a front-facing pose and moves one limb at a time. During rests it looks around, blinks, yawns, scratches, stretches or curls up to sleep. Pet it to wake it. Reduced motion limits decorative idles and reactions.


- Open **Stats** from the tray or the **Sloth** button. Feed lowers hunger and costs coins. Pet raises affection. Elapsed time updates the stats and earns coins, including up to eight hours while closed. A save file in Electron's user data directory keeps stats, inventory, and placements.
- Open **Shop**, buy an item, and select **Place**. Click or drag to position it, adjust the angle with **Rotation**, then choose **Confirm** or **Cancel**. For clothes, buy the hat or scarf and choose **Wear**. Choose **Remove** to return it to inventory. The **Move** and **Put away** actions also require confirmation. Placement centers are stored as fractions of the work area, so items follow the sloth to its chosen display.
- Drag the sloth near an oak branch to let it grip the branch. Drag it near a wall or the ceiling and release to grab the edge. An open-air release falls and bounces gently. When hanging, the sloth can stretch or scratch during a pause.
- Pick a monitor under **Sloth lives on:**. Move or resize a display to check that overlays and placements adapt. Click through an empty region of the overlay. X11 uses native rectangular input regions, so the transparent pixels immediately around artwork may still receive your click. Chromium's X11 overlay uses one clipped overscan column to preserve all drawable edges.

Each planted paw stays anchored to its surface while the body shifts or another limb reaches. Use **Debug: surfaces** in the tray to see the contacts, skeleton and joint angles.

## Blender assets

The live Electron preview uses the procedural Canvas renderer. For photorealistic source art, use a licensed, rigged brown-throated three-toed sloth with a fur groom, facial controls and markers at each paw contact. Pack fur and skin materials, including color, roughness and normal textures, into `sloth.blend` next to `package.json`. Add the model's action names in `tools/clips.json`. The pipeline in `tools/README.md` writes its assets to `app/assets/sloth/`. Live model integration would need to bind the paw markers to the surface contacts.

Run `npm test` for the Node tests. See `CONTRACTS.md` for the module boundaries, IPC, and data schemas.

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
