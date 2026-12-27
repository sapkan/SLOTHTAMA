# Slothy 3D

Stage 1 only. The owner's decision is pending. No deployment.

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

## Failed or pending

- First seated sculpt rejected after image review. The braced shoulders, mirrored elbows and flared knees hid the hind grips and made the posture too rigid. A few ambiguous grid cells caused pinched mesh edges. Reworked the field sampling and changed to a suspended study with staggered contacts.
- Original chat images unavailable as files. Preserved the later clothing sheet, clearly labeled. Optional Blender MCP page returned 403.
- Early suspended studies had a dark underside, regular ridges and a grazing intersection on a hook. Changed the fill light, replaced the repeating relief and increased the curve sampling and clearance. Rechecked the exported geometry.
- Runtime 3D performance, battery draw, pausing, animation and garment checks have not been measured or approved. The 2D renderer remains active.

## Next

- Wait for the owner to approve the silhouette and face or request changes to stage 1.
- Stage 2, only after approval, is a furred, textured real-time preview inside the app. Preserve the 2D renderer. Test transparency, visible and hidden frame time, CPU and energy on representative hardware. Record screenshots and document unavailable states.
- Wait again before stage 3 rigging and animation. The hanging review pose is not the bind pose. Lock the rig before measuring for stage 4. Get separate approvals before the three trial garments and before extending their fit to the rest of the catalog.
