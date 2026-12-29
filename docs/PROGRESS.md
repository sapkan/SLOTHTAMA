# Slothy 3D

The owner approved the stage 1 proportions and requested fur and a VM preview. Stage 2 is ready for coat review in the app. The owner requested 3D at startup. The 2D pet is available from the tray. Stage 3 still requires approval.

[Brief](SLOTH_SPEC.md) · [Model and reproduction steps](../art/slothy/README.md)

## Done

- Created `feature/slothy-3d-study` from `f3bac5b`. Retained the existing website and wardrobe edits. The production renderer and saves remain in place.
- Saved the full brief and [reference inventory](reference/README.md). Inspected four new captures of the existing Canvas character. The README and the three hooks per limb in `study-rig.js` and `coat.js` identify a brown-throated three-toed sloth.
- Verified the official Blender 5.3.1 Linux x64 archive against its SHA-256 and ran it in an isolated tool directory. Build hash `6dba84d904e6`.
- Reviewed the owner's references. Holdrege describes a mid-belly part, a double coat and three clustered hooks on every limb. The zoo article covers a two-toed species, relevant here for curled sleep posture only. Read the rescue account, sweater measurements, clothing and rigging guidance, the fur demo notes, the shells and fins paper and the AGENTS guide. No community scripts or Blender MCP used.
- Reviewed the Blender manual's [Data Transfer](https://projects.blender.org/blender/blender-manual/src/branch/main/manual/modeling/modifiers/modify/data_transfer.rst) and [glTF](https://projects.blender.org/blender/blender-manual/src/branch/main/manual/addons/scene_gltf2.rst) source after the supplied manual links returned 403. Transfer normalized weights and matching morphs only after the rest mesh and skeleton are locked.
- Built an original [Blender study](../art/slothy/Slothy-study.blend) from the Canvas colors and proportions. The head, torso, arms and legs share a continuous surface. The two eye meshes, four lids, nose, lip crease and twelve hooks fit into this skin. No third-party models or textures.
- The Canvas head is 72 × 64 units, with eyes about 26 units apart. Its arm-to-leg ratio is 190/143. In this suspended pose, the control paths average 39.57 cm in front and 27.86 cm behind, about 1.42×. These are construction paths, not garment measurements or a locked skeleton.
- Original body mesh has 184,646 vertices and 184,644 quads. Reopened the compressed study in Blender 5.3.1 and ran `tools/slothy3d/export.py`. All 21 character meshes are closed, consistently oriented and individually connected. All details meet the skin. The twelve hooks clear the branch without crossing it, with nearest sampled gaps of 0.041–0.0468 mm. These checks apply only to this pose.
- Exported the static character without the perch as a GLB. Checked 21 primitives, 441,244 triangles, valid normals, vertex pigments and 11,651,868 bytes. This dense proof mesh needs new deformation topology and optimization before real-time use.
- Visually inspected seven Cycles PNGs from the reopened study and both comparison sheets. [Original versus four angles](../art/slothy/review/slothy-stage-1.png) · [Face and grip](../art/slothy/review/slothy-details.png) · [Twelve hooks](../art/slothy/review/overhead.png).
- Independent image review accepted the front, side, back and three-quarter views for proportion review. The wrists still look cylindrical. Shape the transition with the groom after approval.
- Regression checks passed on Linux. `npm test` passed 161/161, `npm run lint` checked 90 files, `npm run test:site` exercised four widths and six fixture downloads in Chromium, and `npm run verify:site` checked 59 files and 51 local URLs. Electron 45.8.1 ran the 2D desktop smoke test on isolated X11 data, including the deliberate renderer crash, save recovery, name, inventory, clothing, dyes, size and hide/restore. X11 window discovery was unavailable on the first dummy display.
- With Blender paused, the isolated second smoke test also passed. The existing 2D renderer logged 129 frames, median interval equivalent to 30.49 fps, and a 46.6 ms 95th-percentile interval. The simultaneous site test and offline rendering had reduced the first result to 9.13 fps. These figures describe the software-rendered Linux VM only.

- Stage 2 exports an editable Blender coat and a 2.12 MiB combined runtime mesh and groom. The runtime mesh keeps 39,433 vertices and 78,778 triangles. All twelve claws clear the branch by 0.0498–0.0660 mm during the hanging pose. The groom uses 56,000 guides with shorter hair at the eyes, snout and paws, following a mid-belly part.
- Added a native 3D preview through the app tray, Settings and `--slothy-3d`. Reviewed the full sloth and face close-up in Electron. Shortened and thinned the face hairs, softened the wrist transition and reduced rim light after the first review.

## Failed or pending

- First seated sculpt rejected after image review. The braced shoulders, mirrored elbows and flared knees hid the hind grips and made the posture too rigid. A few ambiguous grid cells caused pinched mesh edges. Reworked the field sampling and changed to a suspended study with staggered contacts.
- Original chat images unavailable as files. Preserved the later clothing sheet, clearly labeled. Optional Blender MCP page returned 403.
- Early suspended studies had a dark underside, regular ridges and a grazing intersection on a hook. Changed the fill light, replaced the repeating relief and increased the curve sampling and clearance. Rechecked the exported geometry.
- Representative GPU performance and battery draw need hardware testing. Animation and clothes await their own stages. The 2D renderer remains active.

## Next

- Review the fur in the VM before starting the rig. Test frame time and energy on representative hardware.
- Wait again before stage 3 rigging and animation. The hanging review pose is not the bind pose. Lock the rig before measuring for stage 4. Get separate approvals before the three trial garments and before extending their fit to the rest of the catalog.

## Stage 2 verification

- `npm test` passed 161/161 on the rerun. The first run crossed the reporting
  test's wall-clock rate-limit boundary. That standalone suite also passed.
- `npm run lint`, `npm run test:site` and `npm run verify:site` passed.
- The isolated Electron X11 smoke test verified the existing 2D care, wardrobe,
  name, backup, tray, size and crash recovery. Shared VM review uses software
  WebGL and takes longer to render than a GPU-backed desktop.

## Desktop playtest

- The timing, economy, saves and desktop controls now run with a 3D body in the
  existing game overlay when launched with the development playtest flag and
  an explicitly marked copy of a save. See [controls and parity checks](SLOTH_PLAYTEST.md).
- The first runtime motion pass uses the existing behavior state and separate
  3D vertex motion for the coat, eyes, head and limbs. The bound Blender rig,
  per-paw surface contacts and animation tuning remain open.
- The developer panel calls the original actions, selects behavior states
  for review and advances wall-clock save time on the copy. Active presence
  and offline time remain separate.

## Desktop contact and controls repair

- Wired the rendered claw landmarks to the game's wrist and grip points in the
  same coordinate frame. Fur, body and fitted runtime clothing use that
  projection. Picking up the 3D pet retains the point grabbed and the pose
  displayed just before it moved.
- Explicit drops near an eligible application frame can attach at its top or
  either side in 3D. The original physics and click controls still run beneath
  the overlay.
- Updated the desktop face and muzzle shape with a rounder portrait, slightly
  larger eyes and less head compression. Reviewed ground and hanging views,
  eye closure, a mixed outfit and different camera angles.
- Startup opens the desktop game. The tray can switch between 2D and 3D and
  still offers the inspection studio. Settings is on the first row of controls.
  Redeem coin code sits by the balance at the top of Boutique.
- Linux VM checks include native pickup, desktop and window contacts, and
  a valid code credit of exactly 3,000 coins with invalid-code rejection.
  The VM uses a copied test profile. This pass does not certify every cause
  of claw or clothing intersection, or platform behavior outside Linux.

## Fuller silhouette pass

- Compared the desktop model with the original Canvas profile and portrait.
  The exposed upper legs and arched back were making the 3D silhouette read
  too thin. Added volume across the ribcage, belly, shoulders and upper
  haunches, lowered the ground posture, and broadened the head while
  preserving the eye stripes, nose and smile.
- Applied the shared shape to the body, fur and garment vertices. Reviewed
  matching ground, front, hanging and dressed WebGL views. Verified the four
  paw and footwear landmarks were unchanged through the pose blend.

## Appearance approval study

- Done: Rendered three isolated baby-sloth looks from the existing 3D model
  beside the original 2D ground pose. Checked them enlarged and at the default
  desktop scale. The wrist groom and the software-renderer limit of 18% of fur
  guides both contributed to bare-looking paws.
- Failed: In the first round, long fur covered part of the face. The second
  round cleared the eyes and softened the coat. Individual claw tips still do
  not read reliably at desktop size, and the pose hides some of the limbs.
- Next: Wait for the owner's appearance approval before applying a look to the
  app or building on it.

## Approved original Slothy in 3D

- The owner rejected A, B and C apart from the face. The new model follows
  the original Canvas silhouette, including the long torso, tucked rear legs
  and side-by-side resting forearms. The owner approved the first comparison.
- Saved that exact study as `art/slothy/Slothy-original-approved.blend`.
  Verified it reopens in the VM's Blender 4.3.2. The comparison uses three
  WebGL renders of the same mesh, with 66,000 fur guides and 12 claw meshes.
- Next: Fit the approved appearance to the existing desktop rig and check it
  in motion. The approved Blender model is a static appearance reference.

## Approved model desktop preview

- The desktop overlay renders the approved mesh and groom. The desktop rig's
  world contacts drive the four claw groups. In the Linux VM, picked up the
  live pet and moved it from the floor to the ceiling and back.
- Cut tops away from the head and gave tees shorter sleeves. Verified the
  Harbor tee and Tide cap together in the live Boutique. Outfit actions now
  reach the overlay after the model's files load.
- The approved model renders at twice the prior width and height. In the VM,
  confirmed a 370 × 260 source frame against the previous 185 × 130 frame.
- Left the Electron preview running with a separate copied save and a visible
  balance of 10,000 coins. Further clothing combinations and desktop testing
  outside Linux remain open.

## 3D crawl and turnaround

- Aligned the approved model to the desktop rig's planted grips while the
  3D view rotates through the turn. Forelimbs bend during their reach and
  the torso shifts weight between steps.
- Added Crawl left and Crawl right to the VM-only preview controls.
- Checked both profiles and the turn in the Electron desktop overlay. Added
  regression coverage for the turn, claw projection and released-limb flex.

## High-refresh beta pass

- The desktop overlay presents movement on the display clock while physics
  keeps its 120 Hz fixed timestep. A dedicated worker renders the 3D pose and
  coalesces requests. Software graphics use a lighter mesh exported from the
  approved Blender model, at the same render resolution.
- Fixed the narrow dock header and kept a focused name editor usable through
  an overlay focus change. The desktop smoke test verified the long-name
  layout, care, clothing and dyes, coin redemption, save and backup restore,
  overlay controls, and recovery from a deliberately crashed renderer.
- The content packager now carries the worker, modules and mesh data together.
  Tested acceptance of existing manifests and rejection of a partial model.
- Linux VM QA exercised both crawl directions and caught all four claws on a
  real X11 window top. The packaged Linux app loaded its 3D worker from the
  application archive and opened a fresh save. At a virtual
  120 Hz display setting, a 5.5-second software-rendering sample recorded 210
  display callbacks and 18 fresh 3D poses. UI-side paint took 2 ms at the 95th
  percentile. A sustained 100 fps on GPU hardware remains unverified.

## 3D limb reach repair

- Done: The approved mesh, face and groom stay in place. The desktop rig's
  larger 2D reach could pull the 3D forearms into long, thin shapes. The body
  eases closer to the support when hanging. Each claw stays within the reach
  of its arm or leg, keeping reachable grips on the contact plane. Released
  paws tuck in during a fall.
- Verified: Reviewed native Linux desktop captures on the floor, during
  pickup, on a window top, on the wall and on the ceiling. Also checked the
  equipped outfit on the floor, wall and ceiling. The 169 Node tests, lint
  and the Electron desktop smoke test passed.
- Next: Verify the pose changes on Windows and macOS and across a wider set
  of wardrobe combinations.

## 2D release-candidate repair

- Done: Startup uses the 2D companion. Returning OS focus no longer reopens a
  closed dock. The 2D torso retains its original visual offset while held,
  and a direct release can catch a window edge in either desktop art mode.
  The Harbor tee has joint-aligned short sleeves, matte cloth shading, and
  a smaller stitched badge. Outfit IDs and save schema are unchanged.
- Verified: Native Linux clicks and drag at 100%, 125%, and 150% forced
  display scale. In the shared desktop, the pet caught a real window ledge
  and landed after close or minimize. The window was also moved and resized.
- Next: Verify Windows and macOS native window behavior, mixed-DPI monitors,
  covered edges, fullscreen games and Wayland. The 3D rig and additional
  wardrobe fitting still need review. The Linux build is a local test build.

## 1.0 desktop direction — 3D by default

The approved furred 3D pet is the release target. Beta 8 is the reference for
gameplay, UI and reliability. The original art remains an explicit tray option.
This supersedes the earlier 2D candidate decision.

- The Linux VM opened the full desktop overlay and Care with the approved 3D
  pet. Native hover produced zero panel transitions. Two clicks opened and
  closed the dock once each. Dragging moved the rendered 3D pet.
- The desktop smoke test now requires a visible, grabbable 3D pet at default
  startup. Previously the test forced the original style.
- Pending for 1.0: 3D turn and rig review, clothing through all poses, two
  monitors, and native Windows and macOS testing. No deployment.
