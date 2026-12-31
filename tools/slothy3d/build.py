# Copyright (c) 2026 sapkan. All rights reserved.
"""Create the standalone Slothy sculpture with Blender 5.3 in background mode."""
import argparse
from pathlib import Path
import sys
from math import pi, sin, cos, radians

import bpy
import numpy as np
from mathutils import Vector

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import sculpt as s

ROOT = HERE.parents[1]
MODEL = ROOT / 'art/slothy/Slothy-study.blend'
VIEWS = {'front': 0, 'side': 90, 'back': 180, 'three-quarter': 44, 'grip': 49, 'portrait': 16, 'overhead': 90}
CM = .01


def material(name, roughness, color=None, nap=0, grain=0, specular=.28):
    mat = bpy.data.materials.new(name)
    if bpy.app.version < (5, 0, 0):
        mat.use_nodes = True
    tree = mat.node_tree
    bsdf = tree.nodes.get('Principled BSDF')
    bsdf.inputs['Roughness'].default_value = roughness
    bsdf.inputs['Specular IOR Level'].default_value = specular
    bsdf.inputs['Sheen Weight'].default_value = nap
    if color is None:
        paint = tree.nodes.new('ShaderNodeVertexColor')
        paint.layer_name = 'Pigment'
        paint.location = (-500, 310)
        tree.links.new(paint.outputs['Color'], bsdf.inputs['Base Color'])
    else:
        bsdf.inputs['Base Color'].default_value = (*color, 1)
        mat.diffuse_color = (*color, 1)
    if grain:
        noise = tree.nodes.new('ShaderNodeTexNoise')
        noise.location = (-750, -220)
        noise.inputs['Scale'].default_value = 164
        noise.inputs['Detail'].default_value = 2.3
        bump = tree.nodes.new('ShaderNodeBump')
        bump.location = (-390, -100)
        bump.inputs['Strength'].default_value = grain
        bump.inputs['Distance'].default_value = .00067
        tree.links.new(noise.outputs['Fac'], bump.inputs['Height'])
        tree.links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
    return mat


def mesh(name, points, faces, mat, paint=None, smooth=0, studio=False):
    data = bpy.data.meshes.new(name)
    data.from_pydata((np.asarray(points)*CM).tolist(), [], faces.tolist() if isinstance(faces, np.ndarray) else faces)
    data.update()
    if data.validate():
        raise RuntimeError('Invalid mesh: '+name)
    data.shade_smooth()
    obj = bpy.data.objects.new(name, data)
    collection = bpy.context.scene.collection if studio else character
    collection.objects.link(obj)
    data.materials.append(mat)
    if paint is not None:
        attr = data.color_attributes.new(name='Pigment', type='BYTE_COLOR', domain='POINT')
        rgba = np.ones((len(points), 4), np.float32)
        rgba[:, :3] = np.clip(paint / 255, 0, 1)
        attr.data.foreach_set('color_srgb', rgba.ravel())
        data.color_attributes.active_color = attr
    if name == 'Slothy':
        normals = np.empty((len(points), 3), np.float32)
        data.vertices.foreach_get('normal', normals.ravel())
        coords = points + s.sculpt_relief(points)[:, None]*normals
        data.vertices.foreach_set('co', (coords*CM).astype(np.float32).ravel())
        data.update()
    if smooth:
        mod = obj.modifiers.new('Relax the surface', 'SMOOTH')
        mod.factor, mod.iterations = .57, smooth
    return obj


def tube(name, centers, radii, across, mat, sides=12, oval=1):
    """Sweep an oval around a curve with consistently oriented sections."""
    axis = np.gradient(centers, axis=0)
    axis /= np.linalg.norm(axis, axis=1)[:, None]
    e2 = np.cross(axis, across)
    e2 /= np.linalg.norm(e2, axis=1)[:, None]
    e1 = np.cross(e2, axis)
    ring = np.arange(sides)*(2*pi/sides)
    p = centers[:, None, :] + radii[:, None, None] * (
        np.cos(ring)[None, :, None]*e1[:, None, :] +
        oval*np.sin(ring)[None, :, None]*e2[:, None, :])
    faces = []
    for i in range(len(centers)-1):
        for j in range(sides):
            a, b = i*sides+j, i*sides+(j+1)%sides
            faces.append((a, b, b+sides, a+sides))
    faces.extend([tuple(reversed(range(sides))), tuple(range(p.size//3-sides, p.size//3))])
    return mesh(name, p.reshape(-1, 3), faces, mat)


def eyes():
    # Rotate each cornea around the brow. The real softboxes give the wet
    # reflection. The iris and pupil are pigmented on the globe itself.
    glass = material('Chestnut iris', .154, specular=.52)
    rim = material('Lids', .54, (.055, .029, .016))
    for side, label in [(-1, 'R'), (1, 'L')]:
        normal = np.array([side*.363, -.910, .201])
        normal /= np.linalg.norm(normal)
        right = np.cross([0, 0, 1], normal)
        right /= np.linalg.norm(right)
        up = np.cross(normal, right)
        c = np.array([side*s.EYE_X, -8.68, s.EYE_Z-side*.067])
        segments, steps = 72, 68
        th = np.arange(segments) * 2*pi/segments
        lat = np.arange(1, steps)*pi/steps
        xx = np.outer(np.sin(lat), np.cos(th)).ravel()
        yy = np.outer(np.sin(lat), np.sin(th)).ravel()
        zz = np.repeat(np.cos(lat), segments)
        u, v, d = np.r_[0, xx, 0], np.r_[0, yy, 0], np.r_[1, zz, -1]
        pts = c + (1.19*u[:, None]*right + 1.025*v[:, None]*up + .91*d[:, None]*normal)
        n = len(pts)-1
        faces = []
        for j in range(segments):
            k = (j+1)%segments
            faces.append((0, 1+j, 1+k))
            for i in range(steps-2):
                a, b = i*segments+1+j, i*segments+1+k
                faces.append((a, a+segments, b+segments, b))
            faces.append((n-segments+k, n-segments+j, n))
        r = np.hypot(u+side*.105, v-.015)
        stripe = np.sin(29*np.arctan2(v, u+side*.105))
        tone = (.58-.13*v+.07*stripe) * s.ease((r-.51)*6) * s.ease((1-r)*6) * s.ease(d*4)
        paint = np.array([24, 17, 13]) + tone[:, None]*np.array([125, 79, 42])
        mesh('Eye.'+label, s.on_head(pts), faces, glass, paint)
        for sign, kind in ((1, 'upper'), (-1, 'lower')):
            t = np.linspace(0, pi, 38)
            arc = (c + np.outer(np.cos(t)*1.218, right) +
                   np.outer(sign*np.sin(t)*(.94 if sign > 0 else .972), up) +
                   np.outer(.24+.11*np.sin(t), normal))
            radius = (.072 if sign < 0 else .105) * (.32+.68*np.sin(t))
            tube('Lid.'+label+'.'+kind, s.on_head(arc), radius, s.HEAD @ normal, rim)


def snout():
    leather = material('Nose', .4, grain=.23, specular=.37)
    def nostril(x, y, z):
        h = z+.31 - .46*(np.abs(x)-1.05)
        return s.lobe(np.abs(x), y, h, (1.07, -.92, 0), (.56, .48, .308))
    def nose(x, y, z):
        oval = s.lobe(x, y, z, (0, 0, 0), (1.98+.235*z, 1.31, 1.275))
        return -s.union(-oval, nostril(x, y, z), .139)
    xyz = [np.arange(-r, r, .057) for r in (2.34, 1.79, 1.56)]
    p, q = s.isosurface(xyz, nose)
    x, y, z = p.T
    cavity = s.ease((y+1.11)/.43)*s.ease((.13-nostril(x, y, z))/.18)
    pigment = (1-.88*cavity)[:, None] * (np.array([66, 51, 41]) + 6*z[:, None])
    mesh('Rhinarium', s.on_head(p+[0, -11.15, -1.44]), q, leather, pigment, 2)
    crease = material('Mouth', .8, (.073, .032, .017))
    t = np.linspace(-1, 1, 56)
    x = 2.83*t
    z = s.lip(x)
    y = s.front(x, z) - .038
    tube('Lip crease', s.on_head(np.stack([x, y, z], axis=1)),
         .018+.09*(1-t*t)**.78, s.HEAD @ [0, 1, 0], crease)


def hooks():
    nail = material('Worn horn', .58, (.109, .082, .061), grain=.058)
    for name, path in s.LIMBS.items():
        dx, y, _, _ = path[-1]
        for digit in (-1, 0, 1):
            t = np.linspace(0, 1, 53)
            theta = .175 + (2.30-.155*abs(digit))*t
            radius = (.685-.39*t)*(.99-.7*s.ease((t-.89)/.11))
            # Bring the inside arc into contact with the same cylindrical
            # support on all 12 hooks. Recess the thick root into the palm.
            arc = s.BARK_RADIUS + .0032 + .882*radius + 1.17*(1-t)**5
            p = np.stack([np.sign(dx)*arc*np.cos(theta),
                          y+digit*(1.34+.27*t),
                          s.BRANCH_Z+arc*np.sin(theta)], axis=1)
            tube(name+'.hook'+str(digit+2), p, radius, [0, 1, 0], nail, 16, .88)


def perch():
    """Carve a short bough with relief restricted to the spaces between paws."""
    bark = material('Hazel', .94, grain=.34)
    sides = 132
    theta = np.linspace(0, 2*pi, sides, endpoint=False)
    depth = np.linspace(-39.3, 30.7, 216)
    y, angle = np.meshgrid(depth, theta, indexing='ij')
    wave = angle+.023*np.sin(y*1.37+2*angle)+.035*np.cos(.47*y+5*angle)
    flute = np.sin(wave*23+.69*np.cos(y*.76))+.39*np.sin(wave*41-y*.3)
    fissure = np.maximum(0, np.cos(wave*18+.43*y))**5
    clear = s.rise(y)
    radius = s.BARK_RADIUS+(.1*flute+.22*np.cos(3*angle)+.17)*clear
    grain = 1+.095*flute-.23*fissure+.09*np.sin(15*angle+.77*y)
    p = np.stack([np.cos(angle)*radius, y, s.BRANCH_Z+np.sin(angle)*radius+.38*clear], axis=-1)
    # The cut ends follow the grain instead of terminating in perfectly flat discs.
    for row in (0, -1):
        p[row, :, 1] += .37*np.cos(theta)+.12*flute[row]
    paint = grain[:, :, None]*[128, 96, 69]
    rings = list(p)
    inks = list(paint)
    for row in (0, -1):
        edge = p[row]
        center = np.mean(edge, axis=0)
        for r in np.linspace(.96, .04, 29):
            pos = center+(edge-center)*r
            color = (1+.077*np.sin(34*r+np.cos(3*theta)*.43))[:, None]*[182, 141, 99]
            if row == 0:
                rings.insert(0, pos)
                inks.insert(0, color)
            else:
                rings.append(pos)
                inks.append(color)
    points = np.vstack(rings)
    faces = []
    for i in range(len(rings)-1):
        for j in range(sides):
            a, b = i*sides+j, i*sides+(j+1)%sides
            faces.append((a, a+sides, b+sides, b))
    faces.extend([tuple(range(sides)), tuple(reversed(range(len(points)-sides, len(points))))])
    mesh('Review perch', points, faces, bark, np.vstack(inks), studio=True)


def studio(scene):
    def aim(obj, target):
        obj.rotation_euler = (Vector(target) - obj.location).to_track_quat('-Z', 'Y').to_euler()

    def softbox(name, position, size, watts, color):
        lamp = bpy.data.lights.new(name, 'AREA')
        lamp.energy, lamp.color = watts, color
        lamp.shape, lamp.size = 'DISK', size
        source = bpy.data.objects.new(name, lamp)
        scene.collection.objects.link(source)
        source.location = position
        aim(source, (0, 0, .26))

    scene.world = bpy.data.worlds.new('Studio')
    scene.world.color = (.32, .33, .34)
    softbox('Window', (-.53, -.85, .99), .69, 18, (1, .92, .83))
    softbox('Bounce', (.75, -.54, .46), .84, 8, (.83, .91, 1))
    softbox('Edge', (.37, .54, .91), .51, 20, (1, .9, .76))
    softbox('Reflected light', (.12, -.46, -.62), 1.25, 6.8, (1, .89, .76))
    softbox('Rear fill', (-.39, .82, .21), .85, 6.6, (.9, .94, 1))
    perch()

    for label, degrees in VIEWS.items():
        data = bpy.data.cameras.new(label)
        camera = bpy.data.objects.new(label, data)
        scene.collection.objects.link(camera)
        data.type = 'ORTHO'
        data.ortho_scale = {'front': .614, 'side': .791, 'back': .608, 'three-quarter': .709, 'grip': .174, 'portrait': .309, 'overhead': .81}[label]
        angle = radians(degrees)
        center = Vector((0, -.028, .238))
        elevation = {'front': .15, 'side': .324, 'back': .142, 'three-quarter': .31,
                     'grip': 2.4, 'portrait': .07, 'overhead': 28.0}[label]
        if label == 'grip':
            center = Vector((0, -.152, .436))
        elif label == 'portrait':
            center = Vector(s.CROWN*CM)
        camera.location = center + Vector((2*sin(angle), -2*cos(angle), elevation))
        aim(camera, center)
    scene.camera = bpy.data.objects['three-quarter']
    scene.render.engine = 'CYCLES'
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.render.resolution_percentage = 100
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 2
    scene.cycles.diffuse_bounces = 1
    scene.cycles.glossy_bounces = 2
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.seed = 12
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
    scene.view_settings.exposure = -.34


def make():
    global character
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = 'METRIC'
    scene.unit_settings.length_unit = 'CENTIMETERS'
    character = bpy.data.collections.new('Slothy')
    scene.collection.children.link(character)
    p, q = s.isosurface(s.field_grid(), s.anatomy)
    print('Continuous body:', len(p), 'vertices,', len(q), 'quads', flush=True)
    clay = material('Warm umber study', .83, nap=.12, grain=.33, specular=.12)
    body = mesh('Slothy', p, q, clay, s.pigment(p), 4)
    eyes()
    snout()
    hooks()
    studio(scene)
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.view_layer.objects.active = body
    for area in bpy.context.screen.areas:
        if area.type == 'VIEW_3D':
            view = area.spaces.active
            view.overlay.show_overlays = False
            view.shading.color_type = 'VERTEX'
            view.region_3d.view_perspective = 'CAMERA'
    scene.render.resolution_x = scene.render.resolution_y = 1080
    scene.cycles.samples = 24
    return scene


def render(scene, folder, views, size, samples):
    folder.mkdir(exist_ok=True, parents=True)
    scene.render.resolution_x = scene.render.resolution_y = size
    scene.cycles.samples = samples
    for name in views:
        scene.camera = bpy.data.objects[name]
        scene.render.filepath = str(folder.resolve() / (name+'.png'))
        bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    if bpy.app.version[:2] != (5, 3):
        raise SystemExit('Use Blender 5.3.x for this study.')
    args = argparse.ArgumentParser()
    args.add_argument('--output', type=Path, default=MODEL)
    args.add_argument('--render', type=Path)
    args.add_argument('--views', choices=list(VIEWS), nargs='+', default=list(VIEWS))
    args.add_argument('--size', type=int, default=1080)
    args.add_argument('--samples', type=int, default=24)
    args.add_argument('--render-only', action='store_true', help='Use the open study as-is')
    opts = args.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    if opts.render_only:
        scene = bpy.context.scene
    else:
        scene = make()
        opts.output.parent.mkdir(parents=True, exist_ok=True)
        bpy.context.preferences.filepaths.save_version = 0
        bpy.ops.wm.save_as_mainfile(filepath=str(opts.output.resolve()), compress=True)
    if opts.render:
        render(scene, opts.render, opts.views, opts.size, opts.samples)
