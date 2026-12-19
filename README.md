# SLOTHTAMA

A plain JavaScript Electron app with one transparent canvas overlay per display. The sloth lives on the primary display by default. It crawls the floor, climbs the walls and hangs upside down from the ceiling of that display's work area.

## Run

Install Node.js 22.12 or later. Open a terminal in the folder containing `package.json` and run the following commands.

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
- Drag the sloth near an oak branch to let it grip the branch. Drag it near a wall or the ceiling and release to grab the edge. An open-air release settles on the floor. When hanging, the sloth can stretch or scratch during a pause.
- Pick a monitor under **Sloth lives on:**. Move or resize a display to check that overlays and placements adapt. Click through an empty region of the overlay. X11 uses native rectangular input regions, so the transparent pixels immediately around artwork may still receive your click. Chromium's X11 overlay uses one clipped overscan column to preserve all drawable edges.

Each planted paw stays anchored to its surface while the body shifts or another limb reaches. Use **Debug: surfaces** in the tray to see the contacts, skeleton and joint angles.

## Personality and movement

Open **Sloth → Stats** to switch between Curious, Cheerful, Sleepy and Shy, set the weather or enable weekly visits. A temperament change starts a different gesture. Changing temperament preserves the same individual's preferred paw, perch, plush and nap pose. A sleeping sloth wakes when petted. Try **Cheerful** and wait about half a minute for a soft reach. Tap the extended paw for a slow blink. **Feed** buys young leaves. Baby whistles are muted by default and play as quiet synthesized rising tones. Sound cues come from the app.

Use **Shop** to place a sun patch, toy or branch. The patch and branch stay mounted. Loose objects fall, slide and stack using their rotated bounding boxes. Put a patch near the sloth's current path to see it bask. A weekly visit from an isolated branch uses a temporary vine. One simulated week is 84 minutes of active app time. Travel and sleep can delay a visit.

Press **D** with the overlay focused or choose **Debug: surfaces** in the tray. The arrow points down with gravity. The label shows support, activity, decision reason, six drives, travel speed in CSS pixels per second, head roll and joint angles. Green marks locate actual contacts. The head check uses the world-space face axis and a 30° tolerance. Forced transfers have separate speed and acceleration limits.

### Tuning

- In `config.js`, `BODY_LENGTH` is 105 CSS pixels for a roughly 60 cm adult reference. `TREE_BLPS` and `GROUND_BLPS` are .062 and .036 body lengths per second, with .10 and .06 hard caps. These are movement targets. Stops, forelimb-only ground pulls and temperament reduce the average.
- `STEP_SECONDS` is 2.6 including `SETTLE_SECONDS` of .5. Four sequential limb transfers take 10.4 seconds. `PIVOT_SECONDS` is 6 and `REVERSE_SECONDS` is 10.4. `PHYSICS_STEP` is 1/120 seconds with interpolated rendering at 30 fps.
- `TIME_SCALE` is 120, giving a 12-minute day. Behavior timings, attention reaches and the slow hunger and coin clocks use real seconds. See `behavior.js` for the temperament presets, gesture durations and utility scores.
- Run `npm test` to check seeded motion, individual grips and frame-rate independence, plus 10,000 simulated hours per temperament.

The [limb kinetics study](https://pmc.ncbi.nlm.nih.gov/articles/PMC10263148/) describes lateral-sequence diagonal couplets. The game spaces four swings evenly so three grips can always support the body while walking. The [wild sleep study](https://pubmed.ncbi.nlm.nih.gov/18482903/) measured 9.63 hours per day. [Field observations](https://doi.org/10.7717/peerj.15430) support day and night activity. The [two-toed sloth ethogram](https://pmc.ncbi.nlm.nih.gov/articles/PMC10936293/table/tab1/) inspired social reaches and grooming. Weather presets, the ±135° yaw allowance, individual preferences and the weekly visit are gameplay choices. Further reading covers [neck motion](https://doi.org/10.1098/rspb.2023.1592), [warm microhabitats in B. tridactylus](https://doi.org/10.1016/j.jtherbio.2022.103387) and [ground visits](https://news.wisc.edu/whats-with-sloths-dangerous-bathroom-breaks-maybe-hunger/).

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
