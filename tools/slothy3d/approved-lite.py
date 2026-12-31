# Copyright (c) 2026 sapkan. All rights reserved.
"""Export the approved sloth's software-rendering mesh without changing its coat.

blender -b art/slothy/Slothy-original-approved.blend -P tools/slothy3d/approved-lite.py
"""
from pathlib import Path
import struct
import sys

import bpy
import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import runtime

parts = []
graph = bpy.context.evaluated_depsgraph_get()
objects = [obj for obj in bpy.context.scene.objects if obj.type == 'MESH']
for obj in objects:
    surface, ratio = runtime.SURFACES[obj.active_material.name]
    reduction = obj.modifiers.get('Review mesh reduction')
    if reduction is None:
        reduction = obj.modifiers.new('Software triangle budget', 'DECIMATE')
    reduction.ratio = .045 if surface == 0 else ratio * .16
    reduction.use_collapse_triangulate = True
    parts.append((obj, surface))

graph.update()
offset = 0
packed = []
faces = []
for obj, surface in parts:
    vertices, triangles = runtime.pack_mesh(obj.evaluated_get(graph).data, surface)
    packed.append(vertices)
    faces.append(triangles + offset)
    offset += len(vertices)
vertices, triangles = np.concatenate(packed), np.concatenate(faces)
assert 0 < len(vertices) < 65536 and triangles.max() < len(vertices)
runtime.bake_contacts(vertices, triangles)
header = struct.pack('<4sII', b'SLT2', len(vertices), triangles.size)
out = HERE.parents[1] / 'assets/slothy3d/approved/animal-lite.bin'
out.write_bytes(header + vertices.tobytes() + triangles.astype('<u2').tobytes())
print(f'{len(vertices)} vertices, {len(triangles)} triangles: {out}')
