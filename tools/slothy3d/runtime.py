# Copyright (c) 2026 sapkan. All rights reserved.
"""Pack the approved static study for WebGL 2.

From the repository root:
blender -b art/slothy/Slothy-study.blend --python-exit-code 1 -P tools/slothy3d/runtime.py

This only modifies the scene in memory. Each indexed surface stays closed.
SLT2 uses the original Blender axes and 500 position steps per centimetre.
"""
from pathlib import Path
import struct

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import numpy as np


OUTPUT = Path(__file__).resolve().parents[2] / 'assets/slothy3d/animal.bin'
# Packed material number and target fraction of the original triangles.
SURFACES = {
    'Warm umber study': (0, .135),
    'Chestnut iris': (1, .17),
    'Lids': (2, .42),
    'Nose': (3, .16),
    'Mouth': (4, .56),
    'Worn horn': (5, .41),
    'Hazel': (6, None),
}
SCALE = 50_000
VERTEX = np.dtype([
    ('position', '<i2', 3), ('normal', 'i1', 3), ('material', 'u1'),
    ('pigment', 'u1', 3), ('ao', 'u1'), ('reserved', '<u2'),
])


def require(condition, explanation):
    if not condition:
        raise ValueError(explanation)


def pack_mesh(mesh, material):
    n = len(mesh.vertices)
    vertices = np.zeros(n, VERTEX)
    data = np.empty((n, 3), np.float32)
    mesh.vertices.foreach_get('co', data.ravel())
    xyz = np.rint(data*SCALE)
    require(np.abs(xyz).max() < 32768, mesh.name+' exceeds SLT2 position range')
    vertices['position'] = xyz
    mesh.vertices.foreach_get('normal', data.ravel())
    vertices['normal'] = np.rint(data*127)
    vertices['material'] = material
    vertices['ao'] = 255
    paint = mesh.color_attributes.get('Pigment')
    if paint is not None:
        require(paint.domain == 'POINT', mesh.name+' needs per-vertex colours')
        rgba = np.empty((n, 4), np.float32)
        paint.data.foreach_get('color_srgb', rgba.ravel())
        rgb = rgba[:, :3]
    else:
        shader = mesh.materials[0].node_tree.nodes['Principled BSDF']
        linear = np.array(shader.inputs['Base Color'].default_value[:3])
        rgb = np.where(linear <= .0031308, linear*12.92, 1.055*linear**(1/2.4)-.055)
    vertices['pigment'] = np.rint(np.clip(rgb, 0, 1)*255)
    mesh.calc_loop_triangles()
    indices = np.empty((len(mesh.loop_triangles), 3), np.int32)
    mesh.loop_triangles.foreach_get('vertices', indices.ravel())
    return vertices, indices


def face_vectors(vertices, triangles):
    a, b, c = vertices['position'][triangles].astype(np.float64).transpose(1, 0, 2)
    return np.cross(b-a, c-a)


def relax_skin(vertices, triangles):
    """Remove isolated sliver folds left by collapsing the high-density field."""
    normal = vertices['normal'].astype(float)
    facing = (face_vectors(vertices, triangles)*normal[triangles].mean(1)).sum(1)
    folds = triangles[facing < 0]
    if not len(folds):
        return
    # Only move the three-valent tip of each pinched triangle. Its neighbours
    # form a complete fan, so their centroid is inside the surrounding surface.
    degree = np.bincount(triangles.ravel())
    for tri in folds:
        tip, = tri[degree[tri] == 3]
        neighbors = np.roll(triangles, -1, axis=1)[triangles == tip]
        vertices['position'][tip] = np.rint(vertices['position'][neighbors].mean(0))
        n = normal[neighbors].mean(0)
        vertices['normal'][tip] = np.rint(n*127/np.linalg.norm(n))


def reduce_bough(vertices):
    """Sample existing rings to keep round contact surfaces and a clean cut end.

    A free edge-collapse decimator tends to fold the closely spaced growth
    rings into the bark. Keep every other spoke and a subset of whole rings.
    """
    require(len(vertices) == 274*132, 'Unexpected perch topology')
    cuts = np.array([6, 17, 24, 28])
    rows = np.r_[cuts, np.arange(29, 244, 3), 244, 273-cuts[::-1]]
    rings = vertices.reshape(274, 132)[rows, ::2]
    caps = np.zeros(2, VERTEX)
    for name in VERTEX.names:
        caps[name] = np.rint(rings[[0, -1]][name].mean(1))
    result = np.r_[rings.ravel(), caps]
    ids = np.arange(rings.size, dtype=np.int32).reshape(rings.shape)
    nxt = np.roll(ids, -1, axis=1)
    a, b, c, d = ids[:-1], ids[1:], nxt[1:], nxt[:-1]
    sides = np.stack([a, b, c, a, c, d], axis=-1).reshape(-1, 3)
    start = np.stack([ids[0], nxt[0], np.full_like(ids[0], rings.size)], axis=1)
    end = np.stack([nxt[-1], ids[-1], np.full_like(ids[0], rings.size+1)], axis=1)
    faces = np.vstack([sides, start, end])
    directions = face_vectors(result, faces)
    directions /= np.linalg.norm(directions, axis=1)[:, None]
    smooth = np.zeros((len(result), 3), float)
    for column in faces.T:
        np.add.at(smooth, column, directions)
    result['normal'] = np.rint(smooth*127/np.linalg.norm(smooth, axis=1)[:, None])
    return result, faces


def verify_contacts(parts):
    """Confirm the packed geometry still meets the skin and the support."""
    trees = {
        name: BVHTree.FromPolygons((v['position']/SCALE).tolist(), t.tolist(), all_triangles=True)
        for name, (v, t) in parts.items()
    }
    body, wood = trees['Slothy'], trees['Review perch']
    gaps = []
    for name, tree in trees.items():
        if tree is wood:
            continue
        require(not wood.overlap(tree), name+' intersects the support')
        if tree is not body:
            require(body.overlap(tree), name+' is detached from the skin')
        if '.hook' in name:
            points = parts[name][0]['position']/SCALE
            gap = 1000*min(wood.find_nearest(Vector(p))[3] for p in points)
            gaps.append(gap)
            require(gap < .1, f'{name} misses its grip by {gap:.4f} mm')
    require(len(gaps) == 12, 'Expected 12 hooks')
    print(f'12 grip clearances: {min(gaps):.4f}–{max(gaps):.4f} mm')


def geometry():
    objects = [*bpy.data.collections['Slothy'].objects, bpy.data.objects['Review perch']]
    objects.sort(key=lambda obj: (SURFACES[obj.active_material.name][0], obj.name))
    for obj in objects:
        require(obj.matrix_world.is_identity, obj.name+' has an unapplied transform')
        ratio = SURFACES[obj.active_material.name][1]
        if ratio is None:
            continue
        mod = obj.modifiers.new('Runtime triangle budget', 'DECIMATE')
        mod.ratio = ratio
        mod.use_collapse_triangulate = True
    graph = bpy.context.evaluated_depsgraph_get()
    parts = {}
    for obj in objects:
        material = SURFACES[obj.active_material.name][0]
        v, t = pack_mesh(obj.evaluated_get(graph).data, material)
        if material == 0:
            relax_skin(v, t)
        if material == 6:
            v, t = reduce_bough(v)
        print(f'{obj.name}: {len(v)} vertices, {len(t)} triangles')
        parts[obj.name] = v, t
    verify_contacts(parts)
    count, triangles = 0, []
    for v, t in parts.values():
        triangles.append(t+count)
        count += len(v)
    return np.concatenate([v for v, _ in parts.values()]), np.concatenate(triangles)


def validate(vertices, triangles):
    require(VERTEX.itemsize == 16 and len(vertices) < 65536, 'SLT2 layout or index overflow')
    require(triangles.min() == 0 and triangles.max() < len(vertices), 'Invalid triangle index')
    require(set(vertices['material']) == set(range(7)), 'Missing surface')
    require(len(np.unique(vertices['position'], axis=0)) == len(vertices),
            'Coincident packed vertices')
    vectors = face_vectors(vertices, triangles)
    area = np.linalg.norm(vectors, axis=1)
    require(area.min() > 0, 'Degenerate quantized triangle')
    facing = (vertices['normal'][triangles].mean(1)*vectors).sum(1)
    require(facing.min() > 0, 'Folded surface after reduction')
    length = np.linalg.norm(vertices['normal'].astype(float), axis=1)
    require((np.abs(length-127) < 1).all(), 'Invalid smooth normals')
    # Each directed edge occurs once and has exactly one reverse.
    ends = np.roll(triangles, -1, axis=1)
    edges = (triangles << 16) | ends
    reverse = (ends << 16) | triangles
    require(len(np.unique(edges)) == edges.size and
            np.array_equal(np.sort(edges.ravel()), np.sort(reverse.ravel())),
            'Mesh contains an open, repeated or reversed edge')


def bake_contacts(vertices, triangles):
    """Deterministic short-range occlusion baked on the final packed geometry."""
    points = vertices['position'].astype(float)/SCALE
    normals = vertices['normal'].astype(float)/127
    tree = BVHTree.FromPolygons(points.tolist(), triangles.tolist(), all_triangles=True)
    # Project an equal-area Fibonacci sphere onto each outward hemisphere.
    origins = [Vector(p) for p in points+normals*.0003]
    blocked, weight = np.zeros((2, len(vertices)))
    samples, radius = 64, .043
    for i in range(samples):
        z = (2*i+1)/samples - 1
        angle = i*np.pi*(3-np.sqrt(5))
        r = np.sqrt(1-z*z)
        direction = Vector((r*np.cos(angle), r*np.sin(angle), z))
        cosine = np.maximum(0, normals @ direction)
        weight += cosine
        for j in np.flatnonzero(cosine):
            distance = tree.ray_cast(origins[j], direction, radius)[3]
            if distance is not None:
                blocked[j] += cosine[j]*(1-distance/radius)**2
    vertices['ao'] = np.rint(255*(1-.38*blocked/weight))


def main():
    require(bpy.app.version[:2] == (5, 3), 'Use Blender 5.3.x')
    vertices, triangles = geometry()
    validate(vertices, triangles)
    bake_contacts(vertices, triangles)
    header = struct.pack('<4sII', b'SLT2', len(vertices), triangles.size)
    data = header + vertices.tobytes() + triangles.astype('<u2').tobytes()
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_bytes(data)
    print(f'{len(vertices)} vertices, {len(triangles)} triangles, {len(data)} bytes in {OUTPUT}')


if __name__ == '__main__':
    main()
