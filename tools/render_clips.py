# Copyright (c) 2026 sapkan. All rights reserved.
"""Render clips from the open Blender file without saving changes to it."""

import argparse
import json
import math
from pathlib import Path
import re
import shutil
import subprocess
import sys
import traceback
from tempfile import TemporaryDirectory

import bpy
from mathutils import Vector

SAMPLES = 64
TEST_SAMPLES = 4
FPS = 24
SIZE = 768
CAMERA_PADDING = 1.35
CAMERA_SIDE = Vector((1, 0, 0))
ROOT = Path(__file__).resolve().parents[1]
MANIFEST = ROOT / "tools" / "clips.json"


def read_manifest():
    config = json.loads(MANIFEST.read_text(encoding="utf-8"))
    if not isinstance(config, dict) or not isinstance(config.get("clips"), list) or not config["clips"]:
        raise ValueError("tools/clips.json needs a nonempty clips list.")
    names = set()
    for clip in config["clips"]:
        name = clip.get("name") if isinstance(clip, dict) else None
        if not isinstance(name, str) or not re.fullmatch(r"[a-z0-9][a-z0-9_-]*", name):
            raise ValueError("Clip names must use lowercase letters, digits, hyphens or underscores.")
        if name in names:
            raise ValueError(f"Duplicate clip name: {name}")
        names.add(name)
        if not isinstance(clip.get("action"), str) or not clip["action"]:
            raise ValueError(f"{name}: action must be a Blender action name.")
        start, end = clip.get("start"), clip.get("end")
        if type(start) is not int or type(end) is not int or end < start:
            raise ValueError(f"{name}: start and end must be integers in ascending order.")
        if type(clip.get("loop")) is not bool:
            raise ValueError(f"{name}: loop must be true or false.")
    return config


def select_rig(scene, name):
    rigs = [obj for obj in scene.objects if obj.type == "ARMATURE"]
    if name:
        rig = scene.objects.get(name)
        if rig in rigs:
            return rig
        raise ValueError(f"No armature named {name!r} in the current scene.")
    if len(rigs) != 1:
        raise ValueError("Set rig in tools/clips.json to the armature object's name.")
    return rigs[0]


def resolve_clips(config, rig, test):
    available = ", ".join(sorted(bpy.data.actions.keys())) or "(none)"
    for clip in config["clips"]:
        action = bpy.data.actions.get(clip["action"])
        if action is None:
            raise ValueError(f"Action {clip['action']!r} was not found. Available actions: {available}")

        slot = None
        slots = getattr(action, "slots", ())
        if slots:
            candidates = [item for item in slots if item.target_id_type == "OBJECT"]
            specified = clip.get("slot")
            if specified:
                candidates = [item for item in candidates if item.identifier == specified]
            elif len(candidates) > 1:
                rig_slot = [item for item in candidates if item.name_display == rig.name]
                if rig_slot:
                    candidates = rig_slot
            if len(candidates) != 1:
                raise ValueError(f"{clip['name']}: set slot to the exact identifier of the rig's action slot.")
            slot = candidates[0]

        metadata = {
            "fps": FPS, "frame_count": clip["end"] - clip["start"] + 1,
            "width": SIZE, "height": SIZE, "loop": clip["loop"],
        }
        movement_clip = re.search(r"walk|climb", clip["name"] + " " + clip["action"], re.IGNORECASE)
        if movement_clip and not test:
            stride = action.get("stride_px")
            if type(stride) not in (int, float) or not math.isfinite(stride) or stride < 0:
                raise ValueError(f"{action.name!r} needs a nonnegative numeric stride_px custom property.")
            metadata["stride_px"] = stride
        yield clip, action, slot, metadata


def rig_bounds(scene, rig, depsgraph):
    corners = []
    descendants = set(rig.children_recursive)
    for obj in scene.objects:
        if obj.type != "MESH" or obj.hide_render:
            continue
        related = obj in descendants or any(
            mod.type == "ARMATURE" and mod.object == rig for mod in obj.modifiers
        )
        if related:
            evaluated = obj.evaluated_get(depsgraph)
            corners.extend(evaluated.matrix_world @ Vector(corner) for corner in evaluated.bound_box)
    if not corners:
        raise ValueError("No visible mesh linked to the rig. Specify an orthographic camera in tools/clips.json.")
    lower = Vector(tuple(min(point[i] for point in corners) for i in range(3)))
    upper = Vector(tuple(max(point[i] for point in corners) for i in range(3)))
    return (lower + upper) / 2, upper - lower


def fixed_camera(scene, rig, name):
    depsgraph = bpy.context.evaluated_depsgraph_get()
    source = scene.objects.get(name) if name else scene.camera
    use_source = source and source.type == "CAMERA" and source.data.type == "ORTHO"
    if name and not use_source:
        raise ValueError(f"{name!r} is not an orthographic camera in the current scene.")

    data = bpy.data.cameras.new("Sloth Clip Camera")
    data.type = "ORTHO"
    camera = bpy.data.objects.new("Sloth Clip Camera", data)
    scene.collection.objects.link(camera)

    if use_source:
        evaluated = source.evaluated_get(depsgraph)
        camera.matrix_world = evaluated.matrix_world.copy()
        for key in ("ortho_scale", "shift_x", "shift_y", "clip_start", "clip_end"):
            setattr(data, key, getattr(evaluated.data, key))
    else:
        center, span = rig_bounds(scene, rig, depsgraph)
        extent = max(span.length, 0.01)
        camera.location = center + CAMERA_SIDE.normalized() * (extent * 3)
        camera.rotation_euler = (-CAMERA_SIDE).to_track_quat("-Z", "Y").to_euler()
        projected = max(span.y, span.z)
        data.ortho_scale = max(projected * CAMERA_PADDING, .01)
        data.clip_start = max(extent * .001, .00001)
        data.clip_end = extent * 10

    # Scene timeline markers can otherwise switch the render camera during a clip.
    for marker in scene.timeline_markers:
        if marker.camera:
            marker.camera = camera
    scene.camera = camera


def configure(scene, test):
    render = scene.render
    render.engine = "CYCLES"
    render.film_transparent = True
    render.resolution_x = render.resolution_y = SIZE
    render.resolution_percentage = 100
    render.pixel_aspect_x = render.pixel_aspect_y = 1
    render.fps, render.fps_base = FPS, 1
    render.use_border = False
    render.use_compositing = False
    render.use_sequencer = False
    render.image_settings.file_format = "PNG"
    render.image_settings.color_mode = "RGBA"
    render.image_settings.color_depth = "8"
    render.use_file_extension = True
    scene.cycles.samples = TEST_SAMPLES if test else SAMPLES
    scene.cycles.use_denoising = True


def render_frames(scene, rig, clip, action, slot, directory, test):
    animation = rig.animation_data_create()
    animation.use_nla = False
    animation.action = action
    animation.action_blend_type = "REPLACE"
    animation.action_influence = 1.0
    if slot is not None:
        animation.action_slot = slot
    directory.mkdir()
    last = clip["start"] if test else clip["end"]
    print(f"Rendering {clip['name']}: frames {clip['start']}–{last}", flush=True)
    for number, frame in enumerate(range(clip["start"], last + 1), 1):
        scene.frame_set(frame)
        scene.render.filepath = str(directory / f"{number:06d}.png")
        result = bpy.ops.render.render(write_still=True)
        if "FINISHED" not in result:
            raise RuntimeError(f"Render failed for {clip['name']} at frame {frame}.")


def encode(ffmpeg, frames, output, frame_count):
    subprocess.run([
        ffmpeg, "-hide_banner", "-loglevel", "error", "-nostdin", "-y",
        "-framerate", str(FPS), "-start_number", "1", "-i", str(frames / "%06d.png"),
        "-frames:v", str(frame_count), "-an", "-c:v", "libvpx-vp9",
        "-pix_fmt", "yuva420p", "-b:v", "0", "-crf", "24",
        "-auto-alt-ref", "0", str(output),
    ], check=True)


def publish_frames(staged, destination):
    destination.mkdir(exist_ok=True)
    names = {frame.name for frame in staged.iterdir()}
    for name in names:
        (staged / name).replace(destination / name)
    for old in destination.glob("*.png"):
        if old.name not in names and re.fullmatch(r"\d{6,}\.png", old.name):
            old.unlink()


def run(test):
    if not bpy.data.filepath:
        raise ValueError("Open sloth.blend before running the pipeline.")
    ffmpeg = shutil.which("ffmpeg") if not test else None
    if not test and not ffmpeg:
        raise ValueError("FFmpeg with libvpx-vp9 must be available on PATH.")

    config = read_manifest()
    scene = bpy.context.scene
    rig = select_rig(scene, config.get("rig"))
    clips = list(resolve_clips(config, rig, test))
    fixed_camera(scene, rig, config.get("camera"))
    configure(scene, test)

    frames = ROOT / "build" / ("test-frames" if test else "frames")
    frames.mkdir(parents=True, exist_ok=True)
    assets = ROOT / "app" / "assets" / "sloth"
    with TemporaryDirectory(prefix=".render-", dir=frames) as temp:
        staged = Path(temp)
        metadata = {}
        for clip, action, slot, info in clips:
            name = clip["name"]
            render_frames(scene, rig, clip, action, slot, staged / name, test)
            metadata[name] = info
        if not test:
            assets.mkdir(parents=True, exist_ok=True)
            with TemporaryDirectory(prefix=".encode-", dir=assets) as encoded:
                encoded = Path(encoded)
                for name, info in metadata.items():
                    encode(ffmpeg, staged / name, encoded / f"{name}.webm", info["frame_count"])
                manifest = encoded / "clips.json"
                manifest.write_text(json.dumps(metadata, indent=2) + "\n", encoding="utf-8")
                for name in metadata:
                    (encoded / f"{name}.webm").replace(assets / f"{name}.webm")
                manifest.replace(assets / "clips.json")
        for name in metadata:
            publish_frames(staged / name, frames / name)


if __name__ == "__main__":
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument("--test", action="store_true", help="Render the first frame of every clip at low samples.")
    params = args.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
    try:
        run(params.test)
    except (OSError, RuntimeError, ValueError, subprocess.CalledProcessError) as error:
        print(f"Render pipeline: {error}", file=sys.stderr, flush=True)
        raise SystemExit(1) from None
    except Exception:
        traceback.print_exc()
        raise SystemExit(1) from None
