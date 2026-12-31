# Copyright (c) 2026 sapkan. All rights reserved.
"""Build the desktop mesh, software LOD and common groom in a staging directory.

blender -b --factory-startup --python-exit-code 1 -P tools/slothy3d/ground.py -- build/ground
"""
from pathlib import Path
import struct
import sys

import bpy
import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import build
import groom
import runtime
import sculpt as s

OUT = Path(sys.argv[sys.argv.index('--') + 1]).resolve()
ASSETS = OUT / 'assets/slothy3d/approved'
ASSETS.mkdir(parents=True, exist_ok=True)

# Coordinates refer to canvas-forward.png scaled to 720 px. X is depth.
# The 2D artwork supplies the proportions, landmark positions and palette.
def point(depth, u, v):
    return (depth, (350-u)*.1, (276-v)*.1)

CROWN = np.array(point(-8.8, 558, 148))
angle = np.radians(-79)
HEAD = np.array([[np.cos(angle),-np.sin(angle),0],
                 [np.sin(angle),np.cos(angle),0],[0,0,1.]])
SIZE = np.array([.85,.91,.87])
s.CROWN, s.HEAD = CROWN, HEAD
s.on_head = lambda points: (np.asarray(points)*SIZE) @ HEAD.T + CROWN

def local(x,y,z):
    return tuple(sum(a*b for a,b in zip(axis,(x-CROWN[0],y-CROWN[1],z-CROWN[2]))) / scale
                 for axis,scale in zip(HEAD.T, SIZE))
s.local = local

# Camera-side and far-side paths are offset in depth. The near arm folds down
# from the shoulder and then lies flat, as it does in the original Canvas pose.
def path(*stations):
    return np.array([(*point(d,u,v), r) for d,u,v,r in stations])

LIMBS = {
    'Forepaw.near': path((-6,414,144,6.0),(-10,420,178,5.0),(-12,430,220,4.9),
                         (-13,477,240,4.0),(-13.8,531,242,2.75)),
    'Forepaw.far': path((6,426,144,4.6),(8,480,191,4.1),(8.1,527,218,3.5),
                        (7.4,597,240,3.1),(6.9,661,243,2.5)),
    # Both hips are carried inside the pelvis. Fold the upper legs forward
    # under the flank, then turn gently back at the heel. The feet are
    # staggered by a half step, well inside the silhouette of the rump.
    'Hindpaw.near': path((-6.4,153,150,5.85),(-9.85,164,172,5.27),(-10.05,149,193,4.81),
                         (-9.8,113,211,3.73),(-9.5,115,240,2.84)),
    'Hindpaw.far': path((6.4,162,150,5.85),(9.65,191,173,5.1),(9.9,209,191,4.54),
                        (9.6,198,214,3.68),(9.5,204,244,2.73)),
}

def limb_field(x,y,z,stations):
    knots = np.vstack([2*stations[0]-stations[1], stations, 2*stations[-1]-stations[-2]])
    p0,p1,p2,p3 = [knots[i:i+len(stations)-1] for i in range(4)]
    nodes = np.stack([p1 + .5*t*((p2-p0) + t*((2*p0-5*p1+4*p2-p3) +
                      t*(3*p1-p0-3*p2+p3))) for t in (0., .25, .5, .75)],axis=1).reshape(-1,4)
    nodes = np.vstack([nodes, stations[-1]])
    out = 80.
    for a,b in zip(nodes,nodes[1:]):
        u,v,w,dr = b-a
        dx,dy,dz = x-a[0],y-a[1],z-a[2]
        t = np.clip((dx*u+dy*v+dz*w)/(u*u+v*v+w*w),0,1)
        out = np.minimum(out,np.sqrt((dx-u*t)**2+(dy-v*t)**2+(dz-w*t)**2) - a[3] - t*dr)
    return out

def body_field(x,y,z):
    # A long ribcage above a soft belly, with the back at the same height
    # relative to the crown that the 2D model sheet shows.
    # A continuous, convex seat behind the knees gives the folded legs a
    # stable pelvis. Keep the weight low, tapering up under the rear edge.
    rear = s.lobe(x,y,z,point(0,169,146),(11.45,12.25,9.81))
    seat = s.lobe(x,y,z,point(0,124,149),(9.61,8.35,7.94))
    rear = s.union(rear,seat,2.65)
    # Expose the curve of the thigh where it folds over the side of the
    # belly without cutting a line between the leg and the torso.
    rear += 1.15 * s.ease((np.abs(x)-5)/5) * s.ease((15-z)/6)
    middle = s.lobe(x,y,z,point(0,297,145),(13.3,17.6,10.7))
    front = s.lobe(x,y,z,point(-.8,419,154),(11.4,10.5,9.0))
    nape = s.lobe(x,y,z,point(-3.1,480,149),(8.2,7.6,6.6))
    base = s.union(s.union(rear,middle,4), s.union(front,nape,3.1), 3.5)
    base = s.union(base, s.head_field(x,y,z)*.86, 1.5)
    for name,stations in LIMBS.items():
        base = s.union(base,limb_field(x,y,z,stations), 1.65 if 'near' in name else 1.36)
    return base

base_pigment = s.pigment
def pigment(points):
    x,y,z = points.T
    u,v,h = local(x,y,z)
    w = s.ease((1-v)/4) * s.ease((10.8-np.abs(h))/4)
    value = s.variation(x*.41,y*.36,z*.52)
    shadow = s.ease((11-z)/10)
    back = s.ease((z-17)/10)
    color = np.array([152.,138.,115.]) + value[:,None]*[16,15,13]
    color -= shadow[:,None]*[32,30,24]
    color += back[:,None]*[5,5,3]
    face = base_pigment(points)
    # Slightly lift the mask, keeping the separation from the dark cornea.
    band = s.ease((135.-face[:,0])/65.) * s.ease((-v-2.6)/4.3)
    face = face + band[:,None]*[11,9,7]
    return color + (face-color)*w[:,None]

def claws():
    horn = build.material('Worn horn',.6,(.29,.24,.163),grain=.15)
    for name,stations in LIMBS.items():
        x,y,z,_ = stations[-1]
        for digit in (-1,0,1):
            t = np.linspace(0,1,31)
            center = np.stack([x+digit*.94+.14*t,
                               y - .46 - 1.17*t - .72*t**3,
                               z + .16 - 2.98*t + .74*t**4], axis=1)
            radius = (.34 - .12*t) * (1-.57*s.ease((t-.94)/.06))
            color = np.array([125.,111.,91.]) + t[:,None]*[45,38,32]
            obj = build.tube(name+f'.claw{digit+2}',center,radius,[1,0,0],horn,12)
            paint = obj.data.color_attributes.new(name='Pigment',type='BYTE_COLOR',domain='POINT')
            rgba = np.ones((len(t),12,4),np.float32)
            rgba[:,:,:3] = color[:,None,:]/255
            paint.data.foreach_set('color_srgb',rgba.ravel())

def grids():
    return (np.arange(-23,20,.32,dtype=np.float32),
            np.arange(-38,37,.28,dtype=np.float32),
            np.arange(-2,30,.26,dtype=np.float32))

def comb(p,n,rng):
    x,y,z = p.T
    u,v,h = local(x,y,z)
    face = s.ease((-v+1)/7)*s.ease((11.5-np.abs(h))/3.8)
    closer = s.ease((-v-3)/5)*s.ease((8.1-np.abs(h))/3)
    underside = s.ease((10-z)/8)
    gust = s.variation(x*.46,y*.58,z*.39)
    side = np.tanh(x*.34)
    # Follow the original coat's sweep from the dorsal line down and back.
    sweep = groom.unit(np.column_stack([side*(.41+.25*gust), .65+.28*gust, -1.03+.31*gust]))
    crown = groom.unit(np.column_stack([u*1.24, 2+.23*np.abs(u), h-.48]) @ HEAD.T)
    # Wrap the guard hairs around the haunch and tuck them under the seat.
    rump = s.ease((y-14)/15)
    down = groom.unit(np.column_stack([side*.23, .10+.67*np.tanh((z-13)/5), -1+.13*gust]))
    sweep = groom.blend(sweep,down,rump)
    flow = groom.blend(sweep,crown,face)
    flow += rng.normal(0,.12,p.shape)
    tangent = groom.unit(flow - (flow*n).sum(1)[:,None]*n)
    eye = np.hypot((np.abs(u)-s.EYE_X)/1.52,(h-s.EYE_Z)/1.27)
    lip = np.hypot(np.maximum(0,np.abs(u)-2.9),h-s.lip(u))
    nose = np.hypot(u/2.1,(h+1.44)/1.27)
    safe = np.minimum.reduce([s.ease((eye-.8)/.85),s.ease((lip-.26)/.72),s.ease((nose-.83)/.61)])
    guard = rng.random(len(x))>.64
    length = (2.47 + .45*gust) * (1-.41*face) * (1-.35*underside)
    length *= np.where(guard,1.28,.75) * rng.uniform(.73,1.22,len(x))
    length *= 1-closer*(1-safe)*.94
    direction = groom.unit(tangent + (.31+.25*guard+.2*face)[:,None]*n)
    delta = direction*length[:,None]
    width = (.50+.13*gust)*(1-.47*face)*rng.uniform(.65,1.33,len(x))
    width *= 1-.67*closer*(1-safe)
    base = pigment(p)
    tone = rng.normal(.02,.112,len(p)) + .088*guard
    color = base*(1+tone[:,None])+rng.normal(0,2.4,(len(p),1))*[.85,.32,-.18]
    return delta,width,np.clip(color,7,254)

def pack(ratio_body, filename):
    parts = []
    graph = bpy.context.evaluated_depsgraph_get()
    for obj in build.character.objects:
        surface, ratio = runtime.SURFACES[obj.active_material.name]
        mod = obj.modifiers.get('Review mesh reduction') or obj.modifiers.new('Review mesh reduction','DECIMATE')
        mod.ratio = ratio_body if surface == 0 else ratio
        mod.use_collapse_triangulate = True
    graph.update()
    start = 0
    faces = []
    for obj in build.character.objects:
        v,t = runtime.pack_mesh(obj.evaluated_get(graph).data,runtime.SURFACES[obj.active_material.name][0])
        parts.append(v)
        faces.append(t+start)
        start += len(v)
    vertices, triangles = np.concatenate(parts),np.concatenate(faces)
    assert len(vertices)<65536
    runtime.bake_contacts(vertices,triangles)
    (ASSETS / filename).write_bytes(struct.pack('<4sII',b'SLT2',len(vertices),triangles.size)+
                               vertices.tobytes()+triangles.astype('<u2').tobytes())
    print(f'Study mesh: {len(vertices)} vertices, {len(triangles)} triangles',flush=True)
    return vertices,triangles

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
build.character = bpy.data.collections.new('Slothy · original proportions')
scene.collection.children.link(build.character)
p,q = s.isosurface(grids(),body_field)
skin = build.material('Warm umber study',.83,nap=.14,grain=.32)
body = build.mesh('Slothy',p,q,skin,pigment(p),3)
build.eyes()
build.snout()
claws()
runtime.OUTPUT = ASSETS / 'animal.bin'
pack(.065, 'animal-lite.bin')
vertices, triangles = pack(.27, 'animal.bin')
groom.GUIDES = 66_000
groom.comb = comb
roots,normals,guides,colors = groom.groom(vertices,triangles)

# Keep an editable mesh and groom in the actual Blender study.
coat = bpy.data.hair_curves.new('Natural coat')
strands = bpy.data.objects.new('Natural coat',coat)
build.character.objects.link(strands)
n = len(roots)
coat.add_curves([4]*n)
length = np.linalg.norm(guides,axis=1,keepdims=True)
points = np.stack([roots+guides*t+normals*length*(.64*t*(1.-t)-.006)
                   for t in (0,1/3,2/3,1)],axis=1)
coat.position_data.foreach_set('vector',(points*.01).astype('f').ravel())
radius = coat.attributes.new('radius','FLOAT','POINT')
radius.data.foreach_set('value',(np.minimum(length,2.5)*[.00028,.00023,.00016,.000022]).astype('f').ravel())
colors_attr = coat.attributes.new('Fibre','FLOAT_COLOR','CURVE')
rgba = np.ones((n,4),np.float32)
rgba[:,:3] = (colors/255)**2.2
colors_attr.data.foreach_set('color',rgba.ravel())
fur = build.material('Natural fur',.84,(.3,.24,.17),nap=.32)
color = fur.node_tree.nodes.new('ShaderNodeAttribute')
color.attribute_name = 'Fibre'
fur.node_tree.links.new(color.outputs['Color'],fur.node_tree.nodes.get('Principled BSDF').inputs['Base Color'])
coat.materials.append(fur)
# Studio camera uses the same ground-side projection as the Canvas comparison.
camera = bpy.data.objects.new('Ground view',bpy.data.cameras.new('Ground view'))
scene.collection.objects.link(camera)
from mathutils import Vector
focus = Vector((0,0,.135))
camera.location = focus + Vector((-2,0,.0279))
camera.rotation_euler = (focus-camera.location).to_track_quat('-Z','Y').to_euler()
camera.data.type = 'ORTHO'
camera.data.ortho_scale = .79
scene.camera = camera
scene.world = bpy.data.worlds.new('Soft fill')
scene.world.color = (.4,.36,.31)
for name,pos,power,size in [('Window',(-.9,.31,.92),33,.67),('Fill',(-.83,-.65,.48),20,.73),('Rim',(.29,.05,.64),12,.53)]:
    light = bpy.data.lights.new(name,'AREA')
    light.energy, light.shape, light.size = power,'DISK',size
    lamp = bpy.data.objects.new(name,light)
    scene.collection.objects.link(lamp)
    lamp.location = pos
    lamp.rotation_euler = (focus-lamp.location).to_track_quat('-Z','Y').to_euler()
scene.render.engine = 'CYCLES'
scene.render.film_transparent = True
scene.render.resolution_x,scene.render.resolution_y = 1080,540
scene.cycles.samples = 24
scene.cycles.use_denoising = True
for area in bpy.context.screen.areas:
    if area.type == 'VIEW_3D':
        area.spaces.active.region_3d.view_perspective = 'CAMERA'
        area.spaces.active.overlay.show_overlays = False
        area.spaces.active.shading.color_type = 'VERTEX'
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(OUT / 'Slothy-ground.blend'),compress=True)
