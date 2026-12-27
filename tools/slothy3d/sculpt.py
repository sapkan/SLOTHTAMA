# Copyright (c) 2026 sapkan. All rights reserved.
"""Stage 1 anatomy. Work in centimetres, +Z up, face toward -Y.

A single implicit skin lets the limb roots, nape and haunches meet without
overlaid patches. This is a maquette for proportion review, not bind topology.
"""
from math import cos, sin, radians

import numpy as np

CROWN = np.array([2.26, -24.3, 15.84])
roll, lift, yaw = map(radians, (-6.1, .5, 15.3))
HEAD = (np.array([[cos(yaw), -sin(yaw), 0], [sin(yaw), cos(yaw), 0], [0, 0, 1]]) @
        np.array([[cos(roll), 0, sin(roll)], [0, 1, 0], [-sin(roll), 0, cos(roll)]]) @
        np.array([[1, 0, 0], [0, cos(lift), -sin(lift)], [0, sin(lift), cos(lift)]]))
EYE_X = 3.86
EYE_Z = 1.29


def on_head(points):
    return np.asarray(points) @ HEAD.T + CROWN


def local(x, y, z):
    p = (x - CROWN[0], y - CROWN[1], z - CROWN[2])
    return tuple(sum(a*b for a, b in zip(axis, p)) for axis in HEAD.T)


def ease(t):
    t = np.clip(t, 0, 1)
    return t*t*(3 - 2*t)


def spot(x, z, rx, rz):
    return np.exp(-((x / rx)**2 + (z / rz)**2))


def union(a, b, width):
    h = np.maximum(width - np.abs(a-b), 0)
    return np.minimum(a, b) - h*h*(.25/width)


def lobe(x, y, z, c, r):
    return (np.sqrt(sum(((v-o)/s)**2 for v, o, s in zip((x, y, z), c, r))) - 1) * np.minimum(np.minimum(r[0], r[1]), r[2])


def sweep(x, y, z, rings):
    """Blend the tapered sections of a flexed limb. Each row is x,y,z,radius."""
    knots = np.array(rings, np.float32)
    a = np.vstack([2*knots[0]-knots[1], knots, 2*knots[-1]-knots[-2]])
    samples = []
    for p0, p1, p2, p3 in zip(a, a[1:], a[2:], a[3:]):
        for t in (0, 1/3, 2/3):
            samples.append(p1 + .5*t*((p2-p0) + t*((2*p0-5*p1+4*p2-p3) +
                                                    t*(3*p1-p0-3*p2+p3))))
    samples.append(a[-2])
    out = 100
    for p, q in zip(samples, samples[1:]):
        if z.max() < p[2]-p[3]-7 or z.min() > q[2]+q[3]+7:
            continue
        u, v, w, dr = q-p
        dx, dy, dz = x-p[0], y-p[1], z-p[2]
        length2 = u*u + v*v + w*w
        t = np.clip((dx*u + dy*v + dz*w)/length2, 0, 1)
        d = np.sqrt((dx-u*t)**2 + (dy-v*t)**2 + (dz-w*t)**2) - p[3] - t*dr
        out = np.minimum(out, d)
    return out


def lip(x):
    return -4.13 + .69*(x / 2.82)**2


def face_shape(x, z):
    # The original 72 x 64 portrait has a broad brow and a short, blunt snout.
    a = np.abs(x)
    width = 10.77 + .35*spot(a, z+1.8, 12, 3.6) - .042*np.maximum(-z, 0)**1.6
    cheek = .63*spot(a-5.1, z+1.25, 3.3, 2.5)
    brow = .28*spot(a-3.8, z-2.9, 2.8, 1.32) + .78*spot(a, z-3.2, 7, 3.5)
    socket = .56*spot(a-EYE_X, z-EYE_Z, 1.54, 1.08)
    bridge = .58*spot(a, z-.15, 2.45, 3.7)
    muzzle = 1.64*spot(a, z+2.55, 4.5, 2.28)
    jaw = 1.93*spot(a, z+5.24, 5.1, 2.4)
    fold = .22*spot(a, z-lip(a), 3.1, .21) + .1*spot(a-2.78, z+3.5, .45, .42)
    return width, cheek + brow - socket + bridge + muzzle + jaw - fold


def front(x, z):
    width, relief = face_shape(x, z)
    return -9.25*np.sqrt(np.maximum(0, 1-(x/width)**2-(z/9.38)**2)) - relief


def head_field(x, y, z):
    x, y, z = local(x, y, z)
    width, relief = face_shape(x, z)
    face = lobe(x, y+relief*ease(-y/5), z, (0, 0, 0), (width, 9.25, 9.38))
    # Small low ear folds are almost entirely buried in the crown.
    a = np.abs(x)
    ear = lobe(a, y, z, (9.58, 1.05, 2.04), (1.21, 1.53, 1.88))
    return union(face, ear, .61)


# Bark is a separate posing support. Fixed grip centres along the branch
# also define the root transforms for the four triplets of horn hooks.
BRANCH_Z = 43.
BARK_RADIUS = 2.68
LIMBS = {
    'Hand.R': [(-7, -10.5, 14, 4.58), (-10.3, -13, 20, 4.13),
               (-13.34, -16.08, 28.4, 3.48), (-13.1, -17.87, 31.2, 3.35),
               (-10.37, -23.64, 35.2, 3.34), (-7.1, -29.9, 39.88, 2.66),
               (-5.16, -32.7, 43.6, 2.47)],
    'Hand.L': [(8, -11.3, 13.1, 4.6), (11.89, -10.1, 19.45, 4.15),
               (15.57, -7.66, 27.6, 3.42), (15.47, -7.67, 30.4, 3.31),
               (12.95, -9.77, 34.39, 3.34), (8.3, -13.14, 39.56, 2.69),
               (5.16, -15.2, 43.6, 2.47)],
    'Foot.R': [(-6.1, 13.4, 22.6, 5.56), (-9.4, 14.7, 27.93, 4.69),
               (-10.15, 16.7, 32.34, 3.75), (-9.9, 18.4, 35.1, 3.29),
               (-7.2, 21.5, 39.91, 2.69), (-5.16, 24.1, 43.6, 2.47)],
    'Foot.L': [(6.6, 12.45, 22.1, 5.67), (9.8, 9.18, 26.75, 4.83),
               (11.83, 5.62, 31.87, 3.71), (11.72, 5.84, 34.5, 3.4),
               (10.3, 8.64, 37.32, 3.16), (6.9, 12.44, 40.72, 2.62),
               (5.16, 14.25, 43.6, 2.47)],
}


def anatomy(x, y, z):
    # Gravity draws the back into a long curve between the shoulder and hip.
    rump = lobe(x, y, z-.47*(y-13), (0, 13.5, 20.65), (10.8, 10.4, 11.34))
    abdomen = lobe(x, y, z-.245*y, (0, 1.45, 13.64), (12.7, 15.75, 11.99))
    chest = lobe(x, y, z+.12*(y+9), (0, -9.23, 13.34), (11.42, 11.83, 10.97))
    nape = lobe(x, y, z+.21*(y+17), (1.0, -16.9, 14.31), (8.36, 9.13, 8.69))
    body = union(union(rump, abdomen, 4.7), union(chest, nape, 3.8), 4.4)
    if z.min() < 28:
        body = union(body, head_field(x, y, z), 2.12)

    if z.max() > 7:
        for name, path in LIMBS.items():
            fore = name.startswith('Hand')
            limb = sweep(x, y, z, path)
            width = .16 + (4.6 if fore else 5.6)*ease(((27 if fore else 32)-z)/9)
            body = union(body, limb, width)
    return body


def field_grid():
    # Sample the muzzle more finely than the broad surfaces of the back.
    x = np.r_[np.arange(-22, -3, .34), np.arange(-2.91, 12.6, .13), np.arange(12.72, 22, .34)]
    y = np.r_[np.arange(-39.4, -30.65, .12), np.arange(-30.52, 30, .34)]
    z = np.r_[np.arange(-2, 9.7, .34), np.arange(9.7, 21.2, .12), np.arange(21.24, 49, .34)]
    return tuple(axis.astype(np.float32) for axis in (x, y, z))


def isosurface(axes, field):
    """Surface nets. Put one point in each cut voxel, then stitch oriented quads."""
    x, y, z = axes
    data = np.empty(tuple(map(len, axes)), np.float32)
    for i in range(0, len(z), 10):
        data[:, :, i:i+10] = field(x[:, None, None], y[None, :, None], z[None, None, i:i+10])
    # Resolve checkerboards at grazing contacts. Four vertices with alternating
    # signs would otherwise give one edge four incident faces. Move just the
    # sample closest to the surface and only on those ambiguous cells.
    for _ in range(4):
        changed = False
        for axis in range(3):
            layer = np.moveaxis(data, axis, 0)
            mask = layer < 0
            left, right = mask[:, :-1, :-1], mask[:, 1:, :-1]
            ambiguous = (left != right) & (left == mask[:, 1:, 1:]) & (right == mask[:, :-1, 1:])
            for i, j, k in zip(*np.nonzero(ambiguous)):
                square = layer[i, j:j+2, k:k+2]
                closest = np.argmin(np.abs(square))
                square.flat[closest] *= -1
                changed = True
        if not changed:
            break
    inside = data < 0
    # A sign change along a grid edge has four adjacent cells.
    edges = []
    cells = np.zeros_like(inside)
    for axis in range(3):
        first = np.nonzero(np.diff(inside, axis=axis))
        p = np.stack(first, axis=1)
        step = np.eye(3, dtype=np.int32)
        u, v, w = np.roll(step, -axis, axis=0)
        quad = np.stack([p, p-v, p-v-w, p-w], axis=1)
        assert (quad >= 0).all() and (quad < np.array(data.shape)-1).all(), "Grid too small"
        cells[tuple(quad.transpose(2, 0, 1))] = True
        d0 = data[first]
        d1 = data[tuple((p+u).T)]
        t = d0/(d0-d1)
        pos = np.stack([a[k]+u[j]*t*(a[k+u[j]]-a[k]) for j, (a, k) in
                        enumerate(zip(axes, first))], axis=1)
        quad[d0 > 0] = quad[d0 > 0, ::-1]
        edges.append((quad, pos))
    count = np.count_nonzero(cells)
    lookup = np.full(cells.shape, -1, np.int32)
    lookup[cells] = np.arange(count)
    vertices = np.zeros((count, 3))
    weights = np.zeros(count)
    faces = []
    for quads, points in edges:
        ids = lookup[tuple(quads.transpose(2, 0, 1))]
        faces.append(ids)
        for col in ids.T:
            np.add.at(vertices, col, points)
            np.add.at(weights, col, 1)
    return vertices/weights[:, None], np.concatenate(faces)


def variation(x, y, z):
    """Deterministic value noise in object space, independent of vertex order."""
    volume = np.random.default_rng(813).uniform(-1, 1, (48, 48, 48))
    i, j, k = (np.floor(c).astype(int) for c in (x, y, z))
    u, v, w = ease(x-i), ease(y-j), ease(z-k)
    out = 0
    for a in range(2):
        for b in range(2):
            for c in range(2):
                level = volume[(i+a) % 48, (j+b) % 48, (k+c) % 48]
                out += level*(u if a else 1-u)*(v if b else 1-v)*(w if c else 1-w)
    return out


def pigment(points):
    """Block in the portrait colours directly on the maquette, in sRGB."""
    x, y, z = points.T
    a = np.abs(x)
    def tint(base, color, factor):
        return base + (np.array(color) - base)*factor[:, None]
    # Warm buff belly, brown throat, and an uneven darker saddle at the back.
    coat = np.tile([137., 116., 94.], (len(x), 1))
    bib = ease((z-13)/9) * ease((14-a)/6)
    coat = tint(coat, (180, 155, 125), bib)
    coat = tint(coat, (103, 78, 61), spot(a, y+16.5, 8.2, 6.2) * ease((z-11)/7))
    saddle = spot(a, y-5.6+1.6*np.sin(x*.54), 8.1, 10.1) * ease((13-z)/6)
    coat = tint(coat, (87, 70, 54), saddle)
    coat = tint(coat, (108, 87, 68), .7 * ease((z-35)/8))
    coat += (6*variation(x*.56, y*.64, z*.42) + 3*variation(x*2, y*2, z))[:, None]

    # Work in head space so landmarks match portrait.js even with the head tilted.
    u, v, h = local(x, y, z)
    lon = np.arctan2(np.abs(u), -v*1.14)
    a = np.abs(u)
    crown = np.hypot(lon/1.12, (h-.29)/7.37)
    face = tint(coat, (216, 195, 156), ease((1.14-crown)*3.2))
    face = tint(face, (153, 123, 91), .66*spot(u, h+1.02, 2.4, 3.32))
    band = EYE_Z - np.maximum(0, lon-.358)*4.38
    dist = np.hypot(np.maximum(0, .36-lon)*12, h-band) + .18*variation(u, v, h*2)
    mask = ease((3.16-dist-lon*1.58)*.632)*ease((1.48-lon)*1.4)
    face = tint(face, (76, 54, 41), mask)
    face = tint(face, (42, 30, 22), .9*spot(a-EYE_X, h-EYE_Z, 1.55, 1.4))
    face = tint(face, (189, 155, 116), .44*spot(u, h+3.4, 4.6, 2.05))
    face = tint(face, (117, 83, 59), .56*spot(u, h-lip(a), 3.14, .49))
    face = tint(face, (246, 218, 175), .52*spot(u, h+4.75, 2.38, .38))
    face += (3.5*variation(u*2, v*2, h*2))[:, None]
    return tint(coat, face, ease((h+8.72)/3.85)*ease((2-v)/4)*ease((11-h)/3))


def sculpt_relief(points):
    """Shallow directional grooves only. The real-time groom is a later stage."""
    x, y, z = points.T
    u, v, h = local(x, y, z)
    # Suggest the radial flow around the cheek, preserving the eye and lip edges.
    radius = np.hypot(u, h-1.2)
    face = ease((-v-3)/5) * ease((9.5-np.abs(h))/2)
    guard = 1-ease((radius-5.1)/2)
    # Preserve the contour and remove any relief at facial and contact anchors.
    grain = .064*variation(x*.82, y*.79, z*.53) + .035*variation(1.7*x, 1.6*y, 1.28*z)
    return grain*(1-face*guard)*ease((42-z)/5)


def rise(y):
    """A gently bowed perch. Leave all four contact zones cylindrical."""
    free = np.ones_like(y, dtype=float)
    for path in LIMBS.values():
        free *= ease((np.abs(y-path[-1][1])-3.3)/6.9)
    return free
