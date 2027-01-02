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

## Boutique fitting • design/classic-fashion-review

- Approved direction and research are in [FASHION.md](FASHION.md). The owner requested 3D after the Classic concept pass. Front paws always stay free. Footwear is rear-only.
- Built a try-on sample per collection with six independently replaceable pieces, using painted textiles on the existing WebGL model. The collection filter also groups the existing Rare, Epic and Mythic catalog items. The 28 legacy items retain their original artwork and IDs.
- Found and corrected coverage over the muzzle, an open sleeve when trying a jacket alone, and a raised paw obscured by the cheek. Checked rendered samples in Electron and tried a mixed outfit in the Boutique. The strongest hand poses can still partially cover the lower cheek.
- Next, review the eight fits before adding more looks. Persistence of independent outerwear needs a slot decision. Fitting samples never enter the inventory or saves. Remaining checks include continuous pose transitions, exhaustive combinations, and native Windows and macOS. No deployment.

The [fit check](fashion/fit-check.png) shows the actual 3D renderer with sampled rig states. Each row follows the collection order in FASHION.md. Columns show sleep from each side, a high-five and a high-five wearing the existing Golden crown with Briar Hour outerwear. The sheet uses a common display size and a neutral background to compare coverage. It does not certify every frame.

### 3D fit follow-up

- Reproduced the Silk bow tie coloring the flank and rear leg on the VM with the Harbor tee, Plum pants and Golden crown. The approved model was cutting neckwear across the entire body. All four neck pieces now attach at the jaw without changing the skin or fur masks. The cup and lantern now face up and follow the visible wrist.
- Moved the waistband toward the hips, extended the tops and curved the hem over the forward thigh. Added a separate folded cuff at each rear ankle, reduced fabric bulk and shared one cut calculation across skin, groom and garments. Front paws stay free.
- Verified both profiles in Electron, sampled steps, a raised paw and a turn, and compared awake and sleep renders of all eight collection fits. Reopened the full Linux preview with the original equipped pieces. All 176 tests, lint and the isolated desktop smoke test passed.
- A high hand can momentarily cover the bow and lower muzzle. Continuous transitions, every mixed combination and native Mac and Windows checks remain open. No deployment or save migration.

### Rounded haunches and rear stance

- The trailing ankle extended beyond the pelvis in the original mesh. The front-to-back difference between the rear ankles was 14.8 cm. Rebuilt the seat and folded thighs in Blender, reduced that difference to 8.9 cm and combed the guard hairs around the rump. Preserved the original study. The matching full mesh, lightweight mesh and 66,000 hair guides are in the app.
- The first narrow stance displaced an existing grip during a turn. Allowed for the projected width of the pelvis, shortened the trailing track and directed knee flexion inward. Verified the projected grip again. The garment patterns and saves did not change.
- Inspected both profiles and rear views undressed, in the Harbor tee with Plum pants and in Last Bus. Sampled the gait, pivot and suspended poses in Electron. Inspected the running Linux overlay with the saved outfit. The isolated desktop smoke test, lint and all 178 tests passed, including both mesh checks.
- Built with the available Blender 4.3.2. Native Windows, macOS, Blender 5.3, hardware graphics and exhaustive outfit transitions remain unverified. Awaiting feedback on the new proportions. No deployment.

### Original proportions, garment grain and pickup

- Restored the user's preferred pre-study 3D mesh, lightweight mesh, groom and associated joint landmarks. Both meshes and the groom match the original binaries byte for byte. The alternate rear stance remains a separate Blender study.
- The lightweight mesh interpolated print colors over large triangles. Painted pockets and trim also stretched from a side view across the seat. The renderer now samples patterns per pixel on the undeformed garment, blends fabric over curved areas and keeps closures on the appropriate panel. Checked ten outfits from both sides, behind, at an angle and suspended. Corrected an extra pocket reflection on the denim seat after inspection.
- The old pickup path requested zero new 3D frames while held. It now starts from the last displayed pose, eases into four independently damped limb swings and blends into the release. Reduced motion uses a still hanging pose. Reviewed a nine-frame pickup sheet and a native mouse drag on an isolated Linux desktop.
- All 178 unit tests and lint passed. Linux Electron smoke passed. Synthetic mouse injection lost capture when X11 delivered an extra move with no buttons pressed. Verified holding with native X11 input instead. Windows, macOS, hardware rendering and exhaustive pose and wardrobe combinations remain untested. No deployment or changes to the save format.

### Aurora and two headwear samples • design/aurora-tier-review

- Reproduced the original colored tube intersecting the flank and crossing the face in 3D. Replaced it with a cached curtain of green, teal and violet rays drawn behind the pet. The effect follows the pet frame and feathers at the work-area boundary. Its clearing rectangle is separate from the input mask. The X11 overlay polls for cursor changes while passing through clicks over the light.
- Reworked only the Stargazer hat (Epic, witch), Golden crown (Mythic, crown) and Aurora (Mythic, aurora). The two hats use the head transform, with a moving pendant and a travelling fan of gold sparks respectively. The Boutique plays three WebP strips exported from the desktop renderer and shows the remaining coin gap. Live try-on uses the actual pet. The catalog is unchanged.
- Verified the three cards in Electron, including reduced motion, unchanged inventory, saved looks and coins after try-on. In a separate Linux X11 profile a native click on Aurora reached a window underneath and a drag on the body moved the pet. Inspected desktop, lifted, both profiles, edge and combined headwear samples. The 72 edge/corner cases had zero alpha on the outermost pixels. The compact texture alone averaged about 1.2–1.5 ms per generated frame on this VM, capped at 20 updates/s.
- Ran 178 tests, lint, the desktop smoke test and tools/qa/finery.cjs. Run the latter with Electron and --write-cards to regenerate these three shelf previews. The Linux smoke test logs GPU mailbox messages around its deliberate renderer crash and recovered the saved pet. Native macOS, Windows, hardware battery draw, and exhaustive combinations remain unverified.
- Waiting for visual approval before the catalog-wide type assignment, exclusivity rules, remaining designs and tier sheets. No deployment.

### Boutique type badges and softer finery

- Added a parenthesized type badge below rarity on all 47 cards. The accessible description includes both labels. Display types leave purchases, prices, saves and the original equipment slots alone. The slicker, vest, cape, cloak and mantle display as Outerwear even though the legacy slot is outfit.
- The old high-opacity aurora and dense rays drew attention away from the face. Smaller, slower veils and fewer gold motes now fade into the background. Angled hat bands and updated fabric and metal lighting make the rounded shape visible. A small clothing depth pass casts shadows onto the groom. The first pass darkened a distant paw, so shadow strength now drops off with distance.
- Regenerated all three Boutique loops. Inspected the three models from several views, 41 catalog wearables, 48 mix-and-match collection pieces and eight complete looks. The individual item sheets use one pose. Exhaustive pose and outfit combinations, native Windows and macOS and battery impact remain untested.
- The isolated Linux Electron checks found all 47 type badges within the cards in both modes. Previewing the three samples kept inventory, equipment, coins and looks unchanged. Saw an X11 click reach the window under the glow and verified dragging the body. All 72 boundary tests, 178 unit tests, lint and the desktop smoke test passed, including recovery from the intentional renderer crash.
- Awaiting review before changing equip rules, category filters or other tier designs. No deployment.

### Beta 9 follow-up — front paw during a step

- Reproduced a long, narrow forearm in the previous clip and captured a more extreme reach in Electron. The near paw could move 19.65 cm sideways from its sculpted position while the wrist fur lagged. The old patrol rig and the 3D mesh have different reach.
- Softened forepaw travel in floor and window-top profiles. The wrist core now carries the coat and sleeve. Project the high-five hit point from the rendered wrist. The same bare profile replay stayed within 3.8 cm horizontally. Height of planted toes is preserved.
- Inspected both new Linux Electron recordings and the combined 22-second clip, including 24 samples of the first three seconds. Tested both facing directions numerically. 179 unit tests, lint, desktop smoke and built-site verification passed.
- Next: check live high-five taps on other hardware and rebuild installers from this branch before release. The previous AppImage predates this correction.

### Desktop overlay repair after Beta 9 feedback

- Reproduced the flipped hammock in the released Linux AppImage. The same texture as the sloth contained the hammock, so the pet's ceiling rotation flipped both. The hammock now uses its own upright render of the existing 3D mesh. Its rope tips fade and the sling stays out of pickup, fall and wall poses.
- Fireflies now use four softly moving lights close to the pet. The lights and hammock have separate paint and input bounds, and the desktop clears the entire previous model frame in device pixels. The new regression check simulates a delayed silhouette sample and fails on the Beta 9 source.
- Moved the Preview background selector next to its result. All four rooms applied in Wardrobe, with the selection saved and inventory and coins unchanged. Hiding frees the large scene canvas and leaves the portrait available.
- The isolated Linux VM reproduced the hammock rotation and verified the changes with packaged software WebGL. The original long desktop trails did not recur in the Linux baseline. Native Windows, macOS and hardware GPU confirmation are still open. See [the beta report](BETA_REPORT.md).

### Graphics reset and transparent hit areas

- Done. The worker supplies a sloth-only alpha grid with or without effects. A lost WebGL context no longer replaces the last visible pose with transparent pixels. Automatic recovery is limited to two restarts in a minute to avoid a loop.
- Reproduced a blocked native click over a clear corner and a blank pet after simulated graphics losses. Rechecked the click and recovery in Linux. Packaged smoke now requires visible 3D motion through the effects tests. See [Beta report](BETA_REPORT.md).
- Next. Verify the packages on other operating systems and separately test native desktop compositors and graphics hardware.

### Rapid 3D drops and platform checks

- Done. The 3D carrier now follows the grabbed pet through the last pointer sample. The visible fur and paws stay in the work area on handoff. The pressed portrait retains its 44-pixel hit area. A six-drop Linux replay kept all measured corners within the display.
- Failed checks on c0ac600. Windows launched the installed 3D app. Linux lost the pet on a fast ceiling drop. The Intel macOS runner mounted the DMG and timed out waiting for 3D. Headless Firefox reported WebGL 2 disabled in the local reproduction.
- Next. Repeat installer checks on the updated branch. The macOS runner requests software ANGLE for the isolated test. Physical GPUs and native click delivery on Windows and macOS remain separate checks.

### Velvet hammock retirement and Friends design review

- Removed the Velvet hammock from the catalog, outfit slots, rendering and browser preview. The original image is archived outside the runtime assets. Existing ownership stays in inventory for save compatibility. Restoring an old look skips the retired item and keeps the other pieces.
- Tested 183 cases plus lint, formatting, site checks and packaged Linux overlay checks. Reopened a copied desktop profile with Aurora and the hammock equipped. The next save retained the same purchases and only Aurora in the active outfit. Windows and macOS were not tested in this pass.
- Next, review the [Friends list](mockups/friends.png) and [Playdate](mockups/playdate.png) concepts. These are static mockups with sample names, codes and outfits. Friends would be off by default. No social code or online resources have been added.

### Friends and Playdates candidate · 1.0.0-beta.10

- Added optional Friends under More. The service lives under social/ and uses independent test and production Workers and databases. The main process owns the credential and private notes. The desktop renders both sloths from their outfits without importing the visitor's save. A completed visit earns one shared point per UTC day. Bond 1 adds matching heart pins during visits and bond 3 adds a synchronized movement.
- Two Linux Electron test profiles connected to the Worker through a local D1 emulator. Verified adding, accepting, requesting a visit, accepting the visit, hiding the sender, both sloths on the host, and Call Home. Rechecked restarts and offline recovery with two clients. Time, expiry, and bond tests use a controlled clock. The desktop receives changes on refresh, so the other side may display stale presence or a departing guest until the next poll.
- Cloudflare D1 on the staging job now succeeds. Workers Scripts deploy still returns “No access to the specified resource.” The public site and download manifest still point at beta 9. Grant Workers Scripts Edit on the Actions token, verify a real online visit and the operating system keystores, and check all three installers before releasing. Only OS-encrypted keys are included in portable backups. On Linux, Friends requires gnome-keyring, kwallet, or another libsecret backend. On a system without one, Friends is unavailable.

### 3D stretch and limb volume

- The desktop 2D rig still aims 50×27 px cartoon stretches. Mapping that onto the approved mesh thinned the forearms and slid a paw across the face. Free hanging, wall, and ceiling paws now stay within 1.8×2.4 cm on the front limbs. Stretch folds the elbow instead of lengthening the arm. View-axis cheek clearance only runs for a short high-five, not a stretch along the ribs.
- Next: inspect a live hanging stretch on the approved 3D pet after this pass. No deployment.

### Friends outfits both ways

- Each Friends sync now publishes the current wearable look, including outerwear and accessories. Wardrobe, dye, fur and name changes push immediately. An active visit refreshes every 20 seconds so the other desktop is not five minutes behind. Playdate and friend portraits render that look on the approved 3D mesh, with the host on the left of the leaf.
- Next: grant Workers Scripts Edit so the isolated service can deploy. No website deploy from this pass.

### Friends list and playdate layout

- Matched the [Friends list](mockups/friends.png) and [Playdate](mockups/playdate.png) copy and structure: on/off switch, grouped friend code, incoming request cards, online count, bond ticks, private-note lock, visit timer, and a named two-sloth playdate on the host desktop. Host stays on the left of the leaf. Protocol, saves and the isolated Worker tests are unchanged.
- Chromium 132+ blocks SwiftShader unless `--enable-unsafe-swiftshader` is set. The macOS packaged smoke test now requests that flag so the Intel runner can load WebGL 2. Physical GPUs are still a separate check.
- Grouped friend codes (`XXXXX XXXXX`) now paste and add. Incomplete codes explain the ten-character rule instead of failing silently in IPC. Drop Off is disabled while a friend is away. Visit timers treat missing times as zero. The host visit card no longer repeats the remaining minutes.

### Desktop pickup sway and placed-item handling

- The approved 3D body now rolls with the pickup drag and settles when the pointer stops. Loose desktop items bounce on landing and keep the existing incline and stack rules. Every placed item can be dragged without opening Edit. A double click shows a small put-away control that returns the item to inventory.
- The software worker had been drawing every desktop pose at the moving half resolution. Idle and sleeping poses now use the still render size, so the approved fur and face stay readable on this VM. A released item keeps its throw after the drop is saved, then the resting place is written back.
- Linux playtest rechecked the idle coat, held sway, item drag and throw, and the double-click put-away control. The software coat keeps the approved fur, a held drag leans the body with the pointer, a released item stays visible while it falls, and the put-away control returns the item to inventory.
- A double click on Slothy stays with him, even when a placed item rectangle covers that spot. Put-away still applies only to items.
- An active playdate hides the roaming desktop sloth and the duplicate visit notice. The two hangout sloths stay in separate halves of the stage.
- Next: confirm the same desktop handling on a hardware GPU. No deployment.
