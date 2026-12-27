# Copyright (c) 2026 sapkan. All rights reserved.
"""Check the saved stage-one sculpture and optionally export a static review GLB."""
import argparse
from collections import Counter
import json
from pathlib import Path
import struct
import sys

import bmesh
import bpy
from mathutils.bvhtree import BVHTree


def require(ok, explanation):
    if not ok:
        raise ValueError(explanation)


def topology(obj, graph):
    """Check the actual evaluated mesh, including any smoothing modifier."""
    bm = bmesh.new()
    try:
        bm.from_object(obj, graph)
        require(all(e.is_manifold and e.is_contiguous for e in bm.edges),
                obj.name+' has an open, pinched or reversed edge')
        require(all(v.is_manifold for v in bm.verts), obj.name+' contains a pinched vertex')
        require(bm.calc_volume(signed=True) > 0, obj.name+' has inward normals')
        require(len(bm.verts)-len(bm.edges)+len(bm.faces) == 2, obj.name+' has unexpected topology')
        bm.verts.ensure_lookup_table()
        stack = [bm.verts[0]]
        while stack:
            v = stack.pop()
            if v.tag:
                continue
            v.tag = True
            stack.extend(e.other_vert(v) for e in v.link_edges if not e.other_vert(v).tag)
        require(all(v.tag for v in bm.verts), obj.name+' has disconnected islands')
        return len(bm.verts), len(bm.faces)
    finally:
        bm.free()


def verify(objects):
    graph = bpy.context.evaluated_depsgraph_get()
    body = objects['Slothy']
    skin = BVHTree.FromObject(body, graph)
    branch = BVHTree.FromObject(bpy.data.objects['Review perch'], graph)
    require(not skin.overlap(branch), 'The body intersects the perch')
    counts = Counter()
    contacts = {}
    for obj in objects:
        require(obj.type == 'MESH', 'Unexpected object in character collection')
        verts, faces = topology(obj, graph)
        if obj == body:
            print(f'Continuous body: {verts} vertices, {faces} faces')
            continue
        part = BVHTree.FromObject(obj, graph)
        require(skin.overlap(part), obj.name+' detached from body')
        if '.hook' in obj.name:
            counts[obj.name.split('.hook')[0]] += 1
            # Test the actual support surface, including its bark relief. The
            # tolerance is in millimetres and accounts for polygonal curvature.
            gap = 1000*min(branch.find_nearest(v.co)[3] for v in obj.evaluated_get(graph).data.vertices)
            require(gap < .1, f'{obj.name} is {gap:.4f} mm clear of the perch')
            require(not branch.overlap(part), obj.name+' crosses the perch')
            contacts[obj.name] = round(gap, 4)
    require(counts == {'Hand.L': 3, 'Hand.R': 3, 'Foot.L': 3, 'Foot.R': 3}, 'Expected 3 hooks per paw')
    print(f'{len(objects)} connected, closed meshes. Minimum hook-to-perch distances (mm):')
    print(json.dumps(contacts, indent=2, sort_keys=True))


def export(objects, output):
    require(output.suffix.lower() == '.glb', 'Specify a .glb path')
    output.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.object.select_all(action='DESELECT')
    for obj in objects:
        obj.select_set(True)
    result = bpy.ops.export_scene.gltf(
        filepath=str(output.resolve()), export_format='GLB', use_selection=True,
        export_apply=True, export_yup=True, export_animations=False, export_cameras=False,
        export_lights=False, export_vertex_color='ACTIVE',
    )
    require('FINISHED' in result, 'glTF export failed')
    with output.open('rb') as f:
        magic, version, size, length, kind = struct.unpack('<4s3I4s', f.read(20))
        require((magic, version, size, kind) == (b'glTF', 2, output.stat().st_size, b'JSON'),
                'Invalid GLB header')
        doc = json.loads(f.read(length))
    require({n['name'] for n in doc['nodes']} == {o.name for o in objects},
            'Unexpected objects or missing parts in exported model')
    prims = [p for m in doc['meshes'] for p in m['primitives']]
    require(sum('COLOR_0' in p['attributes'] for p in prims) >= 4, 'Missing vertex pigments')
    triangles = sum(doc['accessors'][p['indices']]['count']//3 for p in prims)
    print(f'Checked {len(prims)} primitives, {triangles} triangles, {size} bytes in {output}')


if __name__ == '__main__':
    require(bpy.app.version[:2] == (5, 3), 'Use Blender 5.3.x')
    parser = argparse.ArgumentParser()
    parser.add_argument('--glb', type=Path, help='Optional standalone review export')
    args = parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    parts = bpy.data.collections['Slothy'].objects
    verify(parts)
    if args.glb:
        export(parts, args.glb)
