# 3D desktop playtest

The development playtest uses the existing desktop overlay, action
dispatcher, save store, movement controller and menus. The 3D renderer
replaces the body paint in the overlay. The original model viewer remains
available separately.

Run from the study branch with Node 24 and Electron installed. Quit an existing
Slothy instance. Copy the entire profile directory to a different location,
including journal and backup files. Create an empty `.slothy-playtest-copy`
file inside the copy, then run:

```sh
npm start -- --user-data-dir=/absolute/path/to/profile-copy --slothy-playtest
```

Click the portrait to open the dock. Try the existing Care, DNA, Boutique,
Settings and Build controls. In Settings, **Preview test controls** advances
the copied save's wall clock using the ordinary save updater. Choose a
behavior and select **Trigger behavior** to inspect its transition. The
Feed, Pet, Nap and Groom buttons use the regular game actions. Start subsequent
sessions with a fresh copy if you want to repeat timing tests from the same
baseline. The time jumps do not simulate active presence.

The VM launch uses a copy of the existing film test profile. The owner's
personal profile was not identified in this checkout.

| Mechanic | Original behavior | 3D playtest | Verification |
| --- | --- | --- | --- |
| Hunger, energy and affection | 1.5 hunger gain and 3 energy loss per hour, up to 8 hours away. Petting adds 5 affection. Feeding costs 5 coins and removes 25 hunger. | Same state updater. | Shared test suite |
| Presence and rewards | 5 coins per 30 active minutes, at most 8 payments per day. First shared action gives 15 coins and 1 bond daily. Hidden, absent and locked time do not count. | Same state updater and native presence signal. | Shared test suite |
| Care and sleep | Pet, feed, groom, handoff, brush, cloth, water, medicine, nap and wake. Care prompts alternate every 12 active hours and expire after 4 wall-clock hours. | Same actions and timing. 3D poses are preliminary. | Shared test suite. Full 3D action coverage pending |
| Personality | DNA, quirks, moods and gestures, idles and reactions selected by the existing timers. | Same scheduler. Motion only covers a subset of actions. | Shared test suite. Full 3D action coverage pending |
| Shop and world | Inventory, placement, rotate, remove, undo, redo, planted grips, drag/release, patrol, climb, multi-display and click-through. | Same route, placement and input handling. 3D mesh does not yet match all grip contacts. | Fitted 3D contact pending |
| Wardrobe | Buy and equip, try on, dyes, fur and room, randomize, save/wear/delete looks. | Same inventory and controls. Fur tint is rendered in 3D. The wardrobe uses the current 3D frame. Prototype mesh outfits follow the body deformation. | Fit across poses and combinations still needs correction and verification |
| Name and account | Rename, DNA certificate and QR, rebirth at 3,000 coins, Sanctuary restore, notes and reports. | Original menus and actions. | Shared test suite |
| Window and preferences | Portrait drag and reveal, pin, hide, restore, size 70–150%, accessibility and reduced motion. | Original overlay and preferences. | Shared test suite. Native 3D checks in progress |
| Save and restore | Atomic journal, backups, repair, import, export, migration, recovery and per-pet state. | Same store, isolated copy for playtest. | Shared test suite |
| New art | Canvas body. | Live furred 3D mesh and first procedural deformation pass. | Blender bind rig, fitted garments and all-pose review pending |


The original checkout and the playtest passed the 161-case Node suite. The
updated build also passed the four-width Chromium site check and validated
59 deployable files and 51 static URLs. In the Linux VM I opened Settings,
rendered the size preview, triggered a behavior, advanced the copied save by
15 minutes, and verified feeding lowered hunger by about 25 and granted the
first shared action bonus. These checks do not establish exact visual parity
for every action, grip and clothing combination.

A separate geometry check built all 47 wearable IDs and validated finite
vertices and in-range indices. The WebGL gallery exercised 16 mixed looks.
Ground poses still compress some head shapes and can make boots overlap.
The runtime garments share the vertex deformation with the body. They still
need Blender-authored weights and shape keys. In the native playtest, the
free Harbor tee was collected and equipped without spending coins, and the
shirt appeared both on the desktop model and in Care.

## Contact and controls retest

| Scenario | Original 2D behavior | Repaired 3D behavior | Result |
| --- | --- | --- | --- |
| Pickup | Physics held pose follows the pointer. | The visible body keeps the picked position, pose and direction while dragging. | Pass on Linux. Held-center offset stayed below 3 px across the sampled drops. |
| Window frame | Automatic window patrol uses the detected frame. | Dropping near an eligible foreground frame lands on its top, left or right surface. | Pass in Mousepad on X11. |
| Desktop border | Physics computes planted contact points. | The 3D claws follow the corresponding points. | Pass for floor, ceiling and both walls in the VM. Corners and all garment combinations have not been visually certified. |
| Coin codes | Boutique submits the regular save action. | An expandable, labeled field sits beside the live balance. | Pass. Invalid input kept the balance. The valid code added exactly 3,000 coins. |
| Startup | The original desktop overlay includes all game controls. | Startup opens the full game overlay with 3D art. The studio is a separate tray choice. | The Linux playtest showed Care, Boutique, DNA and Settings. The Linux 2D smoke run also passed. |
| Appearance | The original soft face, larger eyes and compact body geometry. | Rounded cheeks and crown, less compressed head pose, shorter muzzle and more visible eyes. | WebGL views reviewed. The torso, joints and some clothing poses still use the preliminary runtime rig. |
