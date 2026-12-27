# Copyright (c) 2026 sapkan. All rights reserved.
"""Comb a coat on the reduced mesh. Run in Blender 5.3 after runtime.py."""
from pathlib import Path
import struct
import sys

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build
import runtime
import sculpt as s

GUIDES = 56_000
LOCK = np.dtype([
    ('root', '<i2', 3), ('normal', 'i1', 3), ('width', 'u1'),
    ('delta', '<i2', 3), ('pigment', 'u1', 3), ('ao', 'u1')
])


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=1, keepdims=True), .00001)


def blend(a, b, weight):
    return a + (b-a)*weight[:, None]


def surface():
    data = runtime.OUTPUT.read_bytes()
    magic, n, count = struct.unpack_from('<4sII', data)
    assert magic == b'SLT2' and len(data) == 12 + 16*n + 2*count
    vertices = np.frombuffer(data, runtime.VERTEX, n, 12)
    faces = np.frombuffer(data, '<u2', count, 12 + 16*n).reshape(-1, 3)
    return vertices, faces


def roots(vertices, faces, rng):
    skin = faces[vertices['material'][faces[:, 0]] == 0]
    points = vertices['position'].astype(float)/500
    a, b, c = points[skin].transpose(1, 0, 2)
    area = np.linalg.norm(np.cross(b-a, c-a), axis=1)
    # More, much smaller tufts on the portrait and wrists.
    u, v, h = s.local(*((a+b+c)/3).T)
    area *= 1 + 3.8*s.ease((-v+1)/8)*s.ease((10-np.abs(h))/4) + s.ease((a[:, 2]-36)/7)
    triangle = skin[rng.choice(len(area), GUIDES, p=area/area.sum())]
    t, f = rng.random((2, GUIDES))
    r = np.sqrt(t)
    w = np.stack([1-r, r*f, r*(1-f)], axis=1)
    def sample(values):
        return np.einsum('ij,ijk->ik', w, values[triangle])
    return (sample(points), unit(sample(vertices['normal'])),
            np.sum(w*vertices['ao'][triangle], axis=1))


def comb(p, n, rng):
    x, y, z = p.T
    u, v, h = s.local(x, y, z)
    # The part runs along the belly, which is uppermost when hanging.
    ripple = s.variation(x*.49, y*.42, z*.33)
    part = np.tanh((x+.56*ripple)/.58)
    flow = unit(np.stack([part*(.74+n[:, 2]), .48+.21*ripple, -1.13+.3*ripple], axis=1))
    # Blend directions on either side of the elbow instead of switching at a ring.
    tendons = np.zeros_like(n)
    near = np.zeros(len(x))
    for name, path in s.LIMBS.items():
        for a, b in zip(np.array(path[:-1]), np.array(path[1:])):
            d = b[:3]-a[:3]
            t = np.clip((p-a[:3]) @ d / (d @ d), 0, 1)
            distance = np.linalg.norm(p-a[:3]-t[:, None]*d, axis=1)
            influence = np.exp(-.055*distance**2)
            tendons += influence[:, None]*d/np.linalg.norm(d)
            near = np.maximum(near, s.ease((a[3]+3-distance)/3.5) *
                              s.ease((z-(15 if name.startswith('Hand') else 23))/7))
    flow = blend(flow, unit(tendons), near)
    head = s.ease((2-v)/5) * s.ease((11-np.abs(h))/4)
    face = head*s.ease((-v+1)/9)
    cheeks = unit(np.stack([u, .47*u*u+3, h*1.46-1], axis=1) @ s.HEAD.T)
    # Sweep from the bridge of the nose out along the mask, away from the lids.
    band = s.spot(np.abs(u)-5.3, h-.5, 4.8, 1.9)
    radial = unit(np.stack([u*1.36, 2.6+.26*np.abs(u), h-.12-3.5*band], axis=1) @ s.HEAD.T)
    flow = blend(flow, blend(cheeks, radial, face), head)
    palm = s.ease((z-31.2)/13.2)
    eye = np.hypot((np.abs(u)-s.EYE_X)/1.35, (h-s.EYE_Z)/1.13)
    lip = np.hypot(np.maximum(0, np.abs(u)-2.77), h-s.lip(u))
    snout = np.hypot(u/2.1, (h+1.44)/1.34)
    safe = np.minimum.reduce([s.ease((eye-.85)/.87), s.ease((lip-.22)/.74),
                              s.ease((snout-.78)/.66)])
    guard = rng.random(len(p)) > .60
    length = (3.62 - .97*near) * (1-.72*palm) * (1-.44*head) * (1-.74*face)
    length *= (1-face*(1-safe))*(1+.21*ripple)*rng.uniform(.69, 1.21, len(p))
    length *= np.where(guard, 1.21, .77)
    length = np.maximum(.04, length)
    flow += rng.normal(0, .095, p.shape) + .23*np.stack([
        s.variation(*(p.T*.86+offset)) for offset in (0, 11, 23)], axis=1)
    tangent = unit(flow-(flow*n).sum(axis=1)[:, None]*n)
    lift = .36 + .12*head + .09*guard + rng.uniform(-.14, .14, len(p))
    delta = unit(tangent + lift[:, None]*n)*length[:, None]
    # Keep a little air at the bends. Shorten strands entering the bark.
    for t in (.5, 1):
        end = p + delta*t
        blocked = np.hypot(end[:, 0], end[:, 2]-s.BRANCH_Z) < 2.85
        delta[blocked] *= t*.42
    width = (.68-.15*near)*(1-.66*face)*(1-.48*palm)*(1-.42*guard)
    width *= rng.uniform(.72, 1.25, len(p))*(1-.66*face*(1-safe))
    # A mixture of darker wool, silver tips and warm ochre guard hairs.
    value = rng.normal(0, .096, len(p)) + .075*ripple + .067*guard
    pigment = s.pigment(p)*(1+value[:, None]) + rng.normal(0, 3, (len(p), 1))*[.8, .1, -1]
    return delta, width, np.clip(pigment, 7, 254)


def groom(vertices, faces):
    rng = np.random.default_rng(20371)
    p, n, ao = roots(vertices, faces, rng)
    delta, width, pigment = comb(p, n, rng)
    locks = np.zeros(len(p), LOCK)
    locks['root'] = np.rint(p*500)
    locks['normal'] = np.rint(n*127)
    locks['width'] = np.maximum(1, np.rint(width*255))
    locks['delta'] = np.rint(delta*1000)
    locks['pigment'] = np.rint(pigment)
    locks['ao'] = np.rint(ao)
    assert np.isfinite(delta).all() and width.max() < 1
    out = runtime.OUTPUT.with_name('groom.bin')
    out.write_bytes(struct.pack('<4sI', b'SLF2', len(locks)) + locks.tobytes())
    print(f'{len(p)} hair guides, {out.stat().st_size} bytes in {out}')
    return p, n, delta, pigment


def editable(vertices, faces, p, n, delta, pigment):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    build.character = bpy.data.collections.new('Slothy · coat study')
    scene.collection.children.link(build.character)
    for name, (index, _) in runtime.SURFACES.items():
        if index == 6:  # studio() builds the full-resolution perch
            continue
        tri = faces[vertices['material'][faces[:, 0]] == index]
        keep, local = np.unique(tri, return_inverse=True)
        data = vertices[keep]
        mat = build.material(name, [.82, .154, .54, .4, .8, .41][index],
                             nap=.23 if index == 0 else 0, specular=.52 if index == 1 else .28)
        build.mesh(name, data['position']/500, local.reshape(-1, 3), mat, data['pigment'])
    curves = bpy.data.hair_curves.new('Combed guard hairs and undercoat')
    obj = bpy.data.objects.new('Coat guides', curves)
    build.character.objects.link(obj)
    curves.add_curves([4]*len(p))
    lengths = np.linalg.norm(delta, axis=1, keepdims=True)
    strands = np.stack([p + delta*t + n*lengths*(.66*t*(1-t)-.006)
                        for t in (0, 1/3, 2/3, 1)], axis=1)
    curves.position_data.foreach_set('vector', (strands*.01).astype('f').ravel())
    radius = curves.attributes.new('radius', 'FLOAT', 'POINT')
    radius.data.foreach_set('value', (np.clip(lengths, .52, 2.4)*[.00031, .00023, .00014, .000015]).astype('f').ravel())
    color = curves.attributes.new('Fibre', 'FLOAT_COLOR', 'CURVE')
    rgba = np.ones((len(p), 4), np.float32)
    rgba[:, :3] = (pigment/255)**2.2
    color.data.foreach_set('color', rgba.ravel())
    mat = build.material('Buff wool and silver tips', .75, (.3, .24, .14), nap=.42)
    tree = mat.node_tree
    source = tree.nodes.new('ShaderNodeAttribute')
    source.attribute_name = 'Fibre'
    source.location = (-470, 270)
    tree.links.new(source.outputs['Color'], tree.nodes['Principled BSDF'].inputs['Base Color'])
    curves.materials.append(mat)
    build.studio(scene)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(build.MODEL.with_name('Slothy-coat.blend')), compress=True)


if __name__ == '__main__':
    assert bpy.app.version[:2] == (5, 3)
    mesh = surface()
    hair = groom(*mesh)
    if '--binary-only' not in sys.argv:
        editable(*mesh, *hair)
