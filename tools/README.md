# Render sloth clips

Put your `sloth.blend` in the project root and edit `tools/clips.json`.
Its action names and ranges are examples. Each range includes its end frame.
Set the numeric `stride_px` custom property on each walk or climb action in Blender.
It is the distance traveled over one loop at the 768 × 768 output size.

If the scene has multiple armatures, add a top-level `"rig"` with the
armature object's name. For a multi-slot action, add `"slot"` to its clip with
the rig's slot identifier if automatic selection is ambiguous.

For exact framing, set a top-level `"camera"` to the name of an orthographic
side camera in the scene. Otherwise the script uses the active orthographic
camera, or creates a temporary side camera looking from +X and frames the rig
once in its saved pose. Leave room for fur and large movements. Camera framing
is fixed throughout the run. The pipeline uses the scene's existing lighting
and does not save changes to the blend file.

Use a Blender build with Cycles and OpenImageDenoise, such as the official Blender release. Run the framing check first. Blender passes script arguments after `--`.

```sh
blender -b sloth.blend -P tools/render_clips.py -- --test
```

This writes `build/test-frames/<clip>/000001.png` for each clip, using its first
configured action frame. It leaves production outputs available.

For the full render, install FFmpeg with the `libvpx-vp9` encoder on PATH and run:

```sh
blender -b sloth.blend -P tools/render_clips.py
```

The script writes numbered RGBA PNGs to `build/frames/<clip>/` and alpha VP9
WebMs to `app/assets/sloth/`. The generated `clips.json` is keyed by clip name
and records FPS, frame count, dimensions, loop, and stride where applicable.
Adjust `SAMPLES` and `TEST_SAMPLES` at the top of `render_clips.py`.
