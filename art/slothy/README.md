# Slothy, stage 1

[Owner's brief](../../docs/SLOTH_SPEC.md) · [Progress and review](../../docs/PROGRESS.md)

`Slothy-study.blend` is a static, high-resolution proportion study. It lives
outside the Electron and website asset lists. The app still uses the original
Canvas renderer. The file is separate from the legacy clip pipeline's
`sloth.blend`.

## Open the study

Use Blender 5.3.x. The original was built with Blender 5.3.1 on Linux x64.
The saved camera is the three-quarter view. Use **F12** to see the Cycles
lighting, glossy eyes and contact shadows over transparency. The studio has
four body cameras plus a portrait, a grip close-up and an overhead camera.
All seven show the same mesh in one pose. Only the `Slothy` collection is
character geometry. The perch is a separate prop, and the open scene has no
external images, scripts, rigs or actions.

## Reproduce from the repo root

The geometry and paint are authored in Python with Blender's bundled NumPy.
No online services, community scripts or outside models are required.

1. To rebuild in a scratch location, run
   `blender -b --factory-startup --python-exit-code 1 -P tools/slothy3d/build.py -- --output build/slothy3d/Slothy-study.blend`.
   Without `--output` the script replaces the tracked sculpture. Work on a copy
   if you have made manual edits.
2. Check the **saved** file and export a static GLB for inspection with
   `blender -b art/slothy/Slothy-study.blend --python-exit-code 1 -P tools/slothy3d/export.py -- --glb build/slothy3d/Slothy-study.glb`.
   Omit the final `-- --glb …` for validation alone. Checks cover connected
   components, oriented closed meshes, attached details, three claws per paw,
   clearance from the actual branch and exported object names and colors.
3. Render the review images with
   `blender -b art/slothy/Slothy-study.blend --python-exit-code 1 -P tools/slothy3d/build.py -- --render-only --render build/slothy3d --size 832 --samples 8`.
4. With the project's Playwright and Chromium installed, run
   `node tools/slothy3d/review.cjs build/slothy3d` for the two comparison sheets.
   Set `PREVIEW_BROWSER` to a local Chromium executable if needed.

## What to review

- Compare the tilted face, pale cheeks, eyes, tapered mask and small smile with
  the Canvas references. The body has a matte color block to judge form before
  strand length affects the silhouette.
- Check the shoulders, elbows, knee tucks and length of the reach. The arms,
  legs, neck and head share one continuous skin. The eyes, lids, nose, lip
  crease and twelve keratin hooks are separate fitted meshes.
- The hanging posture deliberately staggers the four grips. The head turns
  toward the viewer. This is a sculpt pose. Do not fit clothes to it.

## Scope

The GLB is a dense review export. It omits the studio, branch and procedural
bump detail. It must not be loaded as the desktop pet. Real-time topology,
groom, battery and frame timing, rig lock, breathing and clothing checks all
belong to subsequent approved stages.

## Stage 1 review

[Four angles and the Canvas references](review/slothy-stage-1.png) ·
[Portrait and grip](review/slothy-details.png) ·
[All four grips from above](review/overhead.png)

![Slothy hanging beneath the review branch, seen from a three-quarter angle](review/three-quarter.png)

## Stage 2 coat preview

Run `npm start` to open the 3D preview. Drag the model or use the arrow keys
while its canvas has focus. Use **Face** to inspect the fur around the eyes
and muzzle. **Desktop view** switches to a compact transparent window.
Close the startup preview to return to the tray. Choose **Show sloth**
to reopen it. To use the existing animated pet and its care and outfit
controls, choose **Show 2D pet** or run `npm start -- --slothy-2d`.

Rebuild both runtime assets with Blender 5.3.x from the repository root.

```sh
blender -b art/slothy/Slothy-study.blend --python-exit-code 1 -P tools/slothy3d/runtime.py
blender -b --factory-startup --python-exit-code 1 -P tools/slothy3d/groom.py
```

The second command also writes the editable `Slothy-coat.blend`. Blender is
only needed to edit or export the art. The preview reads the bundled mesh
and groom data and creates its own WebGL texture atlas. It renders when the
view changes and stops drawing when hidden. The preview shows one hanging pose.

On a compositor that cannot present a transparent WebGL window, add
`--slothy-3d-opaque` to open the studio in an opaque window.
