// Copyright (c) 2026 sapkan. All rights reserved.
import { APPROVED_WRISTS, approvedCut } from './slothy-approved.js';

// Rest coordinates use the suspended Blender study, in centimetres.
// The skin and guide masks sit inside the turned edge of each garment.
export const coverageGLSL = `
uniform vec4 coverage;
bool covered(vec3 p, int material, bool hair) {
  if (material==5) return coverage.z>.5 && p.y>0.;
  if (material!=0) return false;
  float pad = hair ? .65 : -.53;
  float waist = p.y - 5.8 + max(0.,p.z-17.)*.285;
  float collar = max(max(p.y+17.5,p.z-25.8),-p.x-9.5);
  return (coverage.x>.5 && collar > -pad && waist < 1.15+pad && p.z<39.25+pad)
    || (coverage.y>.5 && waist > -pad && p.z<39.4+pad)
    || (coverage.z>.5 && p.y>0. && p.z>36.85-pad)
    || (hair && coverage.w>.5 && abs(p.y+17.3)<2.7 && p.z<24.2 && p.x>-9.55);
}
`;

const tops = {
  harbor: '#345877',
  clover: '#699675',
  cloud: '#9882ba',
  alpine: '#b84d34',
  sunflower: '#41667f',
  koi: '#145456',
  'moss-knit': '#719077',
  raincoat: '#e7aa35',
  bee: '#f6bb43',
  trail: '#a97c4b',
  berry: '#c94f4c',
  'star-cloak': '#344677',
  royal: '#942842',
  'fern-shirt': '#f2dfb7',
};
const shortSleeves = new Set(['harbor', 'sunflower', 'koi', 'bee', 'fern-shirt']);
const pants = {
  'dock-shorts': '#31567f',
  'garden-cargos': '#697447',
  'plum-quilt': '#985d84',
  'comet-silk': '#27345e',
};
const shoes = {
  'deck-shoes': '#d14f38',
  'trail-boots': '#c6853d',
  'puddle-boots': '#389988',
  starlit: '#353662',
};
const scarves = {
  'fern-wrap': '#4f9774',
  ribbon: '#ac3849',
  'knit-scarf': '#83936a',
  porthole: '#334477',
};

export function coverageFor(game, approved) {
  const gear = game?.equipped ?? {};
  return [
    Object.hasOwn(tops, gear.outfit) ? (approved && shortSleeves.has(gear.outfit) ? 0.5 : 1) : 0,
    Number(Object.hasOwn(pants, gear.pants)),
    Number(Object.hasOwn(shoes, gear.shoes)),
    Number(Object.hasOwn(scarves, gear.scarf)),
  ];
}

const tau = Math.PI * 2;
const cream = '#fff1c9';
const gold = '#edbd61';
const colors = new Map();
function rgb(hex) {
  if (!colors.has(hex))
    colors.set(
      hex,
      [1, 3, 5].map(i => Number.parseInt(hex.slice(i, i + 2), 16) / 255)
    );
  return colors.get(hex);
}
const add = (a, b) => a.map((v, i) => v + b[i]);
const times = (a, k) => a.map(v => v * k);
const sub = (a, b) => a.map((v, i) => v - b[i]);
const unit = a => times(a, 1 / Math.max(0.00001, Math.hypot(...a)));
const cross = ([x, y, z], [u, v, w]) => [y * w - z * v, z * u - x * w, x * v - y * u];

// Copying the rest samples instead of pre-offsetting them keeps the original
// skinning interpolation. The vertex shader adds ease along the bent normal.
function headAxis([x, y, z]) {
  return [
    0.959096 * x - 0.264757 * y - 0.100191 * z,
    0.262379 * x + 0.964276 * y - 0.036456 * z,
    0.106264 * x + 0.008677 * y + 0.9943 * z,
  ];
}
function mesh(kind) {
  const data = [],
    indices = [];
  function vertex(p, n, ink, shade = 1, ease = 0) {
    if (kind === 8) {
      p = add([2.26, -24.3, 15.84], headAxis(p));
      n = headAxis(n);
    }
    const index = data.length / 12;
    const [r, g, b] = rgb(ink);
    data.push(p[0] * 500, p[1] * 500, p[2] * 500, ...n, kind, r, g, b, shade, ease);
    return index;
  }
  function quad(a, b, c, d) {
    indices.push(a, b, c, a, c, d);
  }
  function ringStrip(rings, sides, ink, point) {
    let previous;
    for (let row = 0; row < rings; row++) {
      const ring = [];
      for (let j = 0; j < sides; j++) {
        const [p, n] = point(row, (j * tau) / sides);
        ring.push(vertex(p, n, typeof ink === 'string' ? ink : ink(row, j)));
      }
      if (previous)
        for (let j = 0; j < sides; j++) {
          const k = (j + 1) % sides;
          quad(previous[j], previous[k], ring[k], ring[j]);
        }
      previous = ring;
    }
  }
  function oval(center, size, ink) {
    ringStrip(13, 24, ink, (row, a) => {
      const lat = (row * Math.PI) / 12 - Math.PI / 2;
      const axis = [Math.cos(a) * Math.cos(lat), Math.sin(a) * Math.cos(lat), Math.sin(lat)];
      return [
        add(
          center,
          axis.map((v, i) => v * size[i])
        ),
        unit(axis.map((v, i) => v / size[i])),
      ];
    });
  }
  function pipe(points, radius, ink, reference = [0, 1, 0]) {
    ringStrip(points.length, 10, ink, (i, a) => {
      const dir = unit(sub(points[Math.min(points.length - 1, i + 1)], points[Math.max(0, i - 1)]));
      const u = unit(cross(dir, reference)),
        v = cross(dir, u);
      const n = add(times(u, Math.cos(a)), times(v, Math.sin(a)));
      return [add(points[i], times(n, radius)), n];
    });
  }
  return { data, indices, vertex, quad, ringStrip, oval, pipe };
}

function surface(body, approved) {
  const count = body.getUint32(4, true);
  const triangles = new Uint16Array(body.buffer, 12 + 16 * count);
  const skin = [];
  for (let i = 0; i < count; i++) {
    const offset = 12 + 16 * i;
    if (body.getUint8(offset + 9) !== 0) continue;
    const p = [0, 2, 4].map(j => body.getInt16(offset + j, true) / 500);
    const n = [6, 7, 8].map(j => body.getInt8(offset + j) / 127);
    skin[i] = { p, n, ao: body.getUint8(offset + 13) / 255, d: 0, index: undefined };
  }
  return { skin, triangles, approved, patterns: new Map() };
}

function cutDistance([x, y, z], slot) {
  const waist = y - 5.8 + Math.max(0, z - 17) * 0.285;
  if (slot === 'pants') return Math.min(waist, 39.4 - z);
  if (slot === 'shoes') return Math.min(y, z - 36.85);
  if (slot === 'scarf') return Math.min(2.2 - Math.abs(y + 17.3), 24.2 - z, x + 9.5);
  return Math.min(Math.max(y + 17.5, z - 25.8, -x - 9.5), 1.15 - waist, 39.25 - z);
}

const trim = {
  'moss-knit': '#405e44',
  raincoat: '#fff0b0',
  berry: '#45783c',
  alpine: cream,
  trail: '#513526',
  bee: '#58382c',
  royal: gold,
  koi: gold,
  'star-cloak': gold,
  'fern-shirt': '#598962',
  cloud: '#eee3ff',
  'garden-cargos': '#445733',
  'plum-quilt': '#733c63',
  'comet-silk': gold,
  'dock-shorts': '#192f48',
  'knit-scarf': '#455333',
  ribbon: '#8f233a',
  'fern-wrap': '#9ed4ae',
  porthole: gold,
  'trail-boots': '#4d362b',
  starlit: gold,
};

// Weave in rest space so patterned cloth never swims during a reach.
function thread(id, base, [x, y, z]) {
  const stripe = y + 0.3 * z;
  const pocket = Math.abs(y - (x < 0 ? 15 : 10));
  const grid = Math.sin(x * 0.7 + z * 0.75) * Math.sin(y * 0.75);
  switch (id) {
    case 'harbor':
      return Math.sin(stripe * 1.6) > 0.46 ? cream : base;
    case 'bee':
      return Math.sin(y * 0.83) > 0.12 ? '#58382c' : base;
    case 'clover':
      return grid > 0.1 ? '#afe0a6' : grid < -0.16 ? '#3f7455' : base;
    case 'cloud':
      return grid > 0.64 ? '#f2edff' : base;
    case 'alpine':
      return Math.cos(y * 1.2 + 2 * Math.abs(Math.sin(z * 0.84))) > 0.49 ? cream : base;
    case 'moss-knit':
      return Math.cos(z * 2.8 + Math.sin(y * 2.8)) > 0.69 ? '#91ac84' : base;
    case 'trail':
    case 'raincoat':
      if (Math.abs(x) < 0.72 && z > 17) return trim[id];
      if (Math.abs(x) > 9 && Math.abs(y + 4) < 3.1 && Math.abs(z - 12) < 3.35)
        return id === 'trail' ? '#684932' : '#c68020';
      break;
    case 'berry':
      return grid > 0.82 ? cream : base;
    case 'koi':
      return Math.cos(z + Math.sin(y * 1.6)) > 0.67 ? '#d69a54' : base;
    case 'sunflower':
      return grid > 0.44 ? '#ffca2d' : base;
    case 'royal':
      return Math.cos(stripe * 1.8) > 0.91 ? '#a74a5b' : base;
    case 'star-cloak':
    case 'comet-silk':
      return grid > 0.84 ? gold : grid < -0.87 ? cream : base;
    case 'fern-shirt':
      return Math.sin(z + y) * Math.cos(1.46 * y) > 0.41 ? '#4b7c56' : base;
    case 'garden-cargos':
      if (Math.abs(x) > 9 && pocket < 3.6 && Math.abs(z - 20) < 4.2)
        return z < 18 + pocket * 0.36 ? '#afba78' : '#899660';
      break;
    case 'plum-quilt':
      return Math.abs(Math.cos(z * 1.45) + Math.cos(y * 1.48)) < 0.49 ? '#703a5b' : base;
    case 'dock-shorts':
      return Math.abs(x) > 9 && pocket < 0.6 ? '#9ab4ca' : base;
    case 'knit-scarf':
      return Math.sin(x * 1.8 + z * 1.8) > 0.16 ? '#bbc592' : base;
  }
  return base;
}

// Cut the original triangle mesh at the neck, waist, wrist and ankle lines.
// Edge intersections are shared, with a return down to the inside at hems.
function patternFor(body, slot) {
  if (body.patterns.has(slot)) return body.patterns.get(slot);
  const indices = [],
    points = [];
  const samples = body.skin;
  for (const v of samples) {
    if (!v) continue;
    v.index = undefined;
    v.d = body.approved ? approvedCut(v.p, slot) : cutDistance(v.p, slot);
  }
  const rim = new Map();
  const inner = new Map();
  const ease = slot === 'pants' ? 0.95 : slot === 'scarf' || slot === 'shoes' ? 1.4 : 0.54;
  function sew(v) {
    if (v.index !== undefined) return v.index;
    const [x, y, z] = v.p;
    const band = v.d < 1.32;
    const fold = 0.07 * Math.sin(2 * y + 0.7 * x + z * 1.8) + 0.055 * Math.cos(0.8 * x + 2.7 * z);
    const shade = v.ao * (band ? 0.93 : 1) * (0.97 + fold * 0.38);
    v.index = points.length;
    points.push([v.p, v.n, band, shade, ease + (band ? 0.18 : 0) + fold]);
    if (v.d === 0) {
      inner.set(v.index, points.length);
      points.push([v.p, v.n, true, 0.53, -0.22]);
    }
    return v.index;
  }
  function cut(a, b) {
    const key = Math.min(a, b) * 65536 + Math.max(a, b);
    if (!rim.has(key)) {
      const left = samples[a],
        right = samples[b];
      const t = left.d / (left.d - right.d);
      const at = (a, b) => add(a, times(sub(b, a), t));
      rim.set(key, sew({ p: at(left.p, right.p), n: unit(at(left.n, right.n)), d: 0, ao: 1 }));
    }
    return rim.get(key);
  }
  const tris = body.triangles;
  for (let i = 0; i < tris.length; i += 3) {
    const first = samples[tris[i]],
      second = samples[tris[i + 1]],
      third = samples[tris[i + 2]];
    if (!first || (first.d <= 0 && second.d <= 0 && third.d <= 0)) continue;
    if (first.d > 0 && second.d > 0 && third.d > 0) {
      indices.push(sew(first), sew(second), sew(third));
      continue;
    }
    const corners = [tris[i], tris[i + 1], tris[i + 2]];
    const face = [],
      boundary = [];
    for (let j = 0; j < 3; j++) {
      const a = corners[j],
        b = corners[(j + 1) % 3];
      if (samples[a].d > 0) face.push(sew(samples[a]));
      if (samples[a].d > 0 !== samples[b].d > 0) {
        const point = cut(a, b);
        face.push(point);
        boundary.push(point);
      }
    }
    indices.push(...face.slice(0, 3));
    if (face.length === 4) indices.push(face[0], face[2], face[3]);
    if (boundary.length) {
      const [a, b] = boundary;
      indices.push(a, b, inner.get(b), a, inner.get(b), inner.get(a));
    }
  }
  const pattern = { points, indices };
  body.patterns.set(slot, pattern);
  return pattern;
}

// Reuse the same cut and seams when switching textiles or dyes.
function garment(body, slot, id, base) {
  const cut = body.approved && slot === 'outfit' && shortSleeves.has(id) ? 'outfit-short' : slot;
  const pattern = patternFor(body, cut);
  const cloth = mesh(slot === 'shoes' ? 9 : 7);
  for (const [p, n, band, shade, ease] of pattern.points) {
    const ink = band ? (trim[id] ?? cream) : thread(id, base, p);
    cloth.vertex(p, n, ink, shade, ease + (!band && ink !== base ? 0.07 : 0));
  }
  for (const index of pattern.indices) cloth.indices.push(index);
  return cloth;
}

// Each rear shoe has a closed, hooked toe box around all three claws.
// The heel curves follow Foot.R and Foot.L in tools/slothy3d/sculpt.py.
function boots(body, id) {
  if (body.approved) {
    const pair = mesh(9);
    for (const index of [0, 2]) {
      const [x, y, z] = APPROVED_WRISTS[index];
      const cuff = id === 'trail-boots' ? '#4d362b' : id === 'starlit' ? gold : cream;
      pair.oval([x, y - 0.62, z - 0.54], [3.6, 3.86, 2.55], shoes[id]);
      pair.oval([x, y - 0.44, z - 1.72], [3.73, 4.04, 1.34], '#44362c');
      pair.oval([x, y + 0.22, z + 1.42], [3.44, 3.29, 1.0], cuff);
    }
    return pair;
  }
  const pair = garment(body, 'shoes', id, shoes[id]);
  for (const side of [-1, 1]) {
    const y = side < 0 ? 24.1 : 14.25;
    const heel = side < 0 ? [-7.9, 20.95, 38.3] : [9.1, 10.68, 38.3];
    const path = [heel, [side * 6.75, y - 1.5, 40.6], [side * 5.75, y - 0.52, 42.46], [side * 5.26, y, 43.9]];
    for (let j = 0; j < 15; j++) {
      const a = 0.35 + j * 0.16;
      path.push([side * 3.65 * Math.cos(a), y, 43 + 3.65 * Math.sin(a)]);
    }
    const cuff = id === 'trail-boots' ? '#4d362b' : id === 'starlit' ? gold : cream;
    pair.ringStrip(
      path.length,
      28,
      (row, j) => {
        if (row === 2) return cuff;
        if (j > 14 && row > 3) return '#382d27';
        return shoes[id];
      },
      (row, a) => {
        const tangent = unit(sub(path[Math.min(path.length - 1, row + 1)], path[Math.max(0, row - 1)]));
        const across = unit(cross(tangent, [0, -side, 0]));
        const lateral = cross(tangent, across);
        const half = [2.9, 3.22, 3.08, 2.82, 2.28, 1.58][row] ?? 1.09;
        const toe = row === path.length - 1 ? 0.01 : 1;
        const offset = add(
          times(across, half * Math.sin(a)),
          times(lateral, row < 4 ? 3.1 * Math.cos(a) : 2.51 * Math.cos(a))
        );
        return [add(path[row], times(offset, toe)), unit(offset)];
      }
    );
  }
  return pair;
}

const curve = (steps, fn) => Array.from({ length: steps + 1 }, (_, i) => fn(i / steps));
const orbit = (x, y, z, r, s) => curve(48, t => [x + r * Math.cos(t * tau), y + s * Math.sin(t * tau), z]);
const up = [0, 0, 1];

// The head-space frame is shared with the ears, eyes and mask in sculpt.py.
function eyewear(id) {
  const part = mesh(8);
  const square = id === 'kelp',
    swept = id === 'cranberry',
    pilot = id === 'goggles';
  const frame = square ? '#266f57' : swept ? '#a92c43' : gold;
  const rim = pilot ? 0.54 : square || swept ? 0.43 : 0.31;
  for (const sign of [-1, 1]) {
    const center = sign * 3.86;
    const round = v => (square ? Math.sign(v) * Math.sqrt(Math.abs(v)) : v);
    part.pipe(
      curve(44, t => {
        const x = round(Math.cos(t * tau)),
          z = round(Math.sin(t * tau));
        return [
          center + sign * 2.99 * x,
          -10.6 + 0.78 * x,
          1.29 + (square ? 2.19 : 2.59) * z + (swept ? 0.8 * x : 0),
        ];
      }),
      rim,
      frame
    );
    part.pipe(
      [
        [center + 3 * sign, -9.8, 1.29 + (swept ? 0.8 : 0)],
        [9.7 * sign, -7.3, 1.7],
        [11.37 * sign, -3.3, 2],
        [11 * sign, 1.1, 1.85],
      ],
      rim * 0.84,
      frame,
      up
    );
    if (pilot) {
      part.oval([center, -10.6, 1.29], [2.78, 0.69, 2.44], '#28616e');
      part.pipe(
        [
          [center - 0.98, -11.24, 1.55],
          [center + 0.14, -11.17, 2.78],
        ],
        0.2,
        '#bde6dc'
      );
    } else part.oval([center + 2.93 * sign, -10.08, swept ? 2.12 : 1.29], [0.4, 0.4, 0.4], gold);
  }
  part.pipe(
    [
      [-1, -11.36, 1.6],
      [0, -11.7, 2.13],
      [1, -11.36, 1.6],
    ],
    0.28,
    gold
  );
  return part;
}

function headwear(id) {
  const part = mesh(8);
  if (id === 'headphones') {
    part.pipe(
      curve(32, t => [11.7 * Math.cos(t * Math.PI), 0, 2 + 9.35 * Math.sin(t * Math.PI)]),
      0.86,
      gold
    );
    for (const side of [-1, 1]) {
      part.oval([11.25 * side, 0, 1.84], [2.34, 3.44, 4.64], '#194937');
      part.oval([12.6 * side, 0, 1.84], [1.37, 2.85, 3.82], gold);
      part.oval([13.15 * side, 0, 1.84], [1.03, 2.23, 3.03], '#427c69');
    }
  } else if (id === 'crown' || id === 'tiara') {
    const tiara = id === 'tiara',
      metal = tiara ? '#e9e4df' : gold;
    part.pipe(orbit(0, -1.2, 7.7, 7.8, 6.25), 0.56, metal, up);
    part.ringStrip(8, 80, metal, (i, t) => {
      const h = 0.5 + 0.5 * Math.cos(t * 8);
      const z = 7.58 + (i / 7) * (tiara ? 1 + h * 2.15 : 2.84 + h * 3.22);
      return [
        [(7.74 + i * 0.08) * Math.sin(t), -1.2 - (6.19 + i * 0.08) * Math.cos(t), z],
        [Math.sin(t), -Math.cos(t), 0],
      ];
    });
    for (const side of [-1, 0, 1]) {
      const x = side * 5.58;
      part.oval([x, side ? -6.04 : -7.8, 9.25], [0.99, 0.64, 1.27], tiara ? '#7fe4cf' : '#23775e');
      part.oval([x, side ? -6.25 : -7.98, 9.73], [0.39, 0.49, 0.47], cream);
    }
  } else if (id === 'leaf-bow') {
    for (const side of [-1, 1]) {
      part.oval([3.36 * side, -4.56, 9.12], [3.78, 1.38, 2.87], '#719854');
      part.pipe(
        [
          [side, -5.71, 9.1],
          [side * 4, -5.86, 10.18],
          [side * 5.8, -5.2, 10.7],
        ],
        0.22,
        '#d2dea4'
      );
    }
    part.oval([0, -5.4, 9.07], [1.64, 1.54, 1.75], '#295739');
  } else if (id === 'daisy') {
    part.pipe(orbit(0, -1, 6.5, 8.79, 7.14), 0.62, '#4d734c', up);
    for (let i = -2; i <= 2; i++) {
      const x = 8.79 * Math.sin(0.55 * i),
        y = -1 - 7.14 * Math.cos(0.55 * i);
      for (let j = 0; j < 6; j++) {
        part.oval(
          [x + 1.21 * Math.cos((tau * j) / 6), y - 0.51, 6.5 + 1.21 * Math.sin((tau * j) / 6)],
          [0.96, 0.55, 0.96],
          cream
        );
      }
      part.oval([x, y - 0.93, 6.5], [1, 0.74, 1], '#efae2e');
    }
  } else if (id === 'witch') {
    const plum = '#422f62';
    part.oval([0, -1, 7.3], [11.75, 9.4, 0.96], plum);
    part.ringStrip(
      22,
      32,
      row => (row === 3 ? gold : plum),
      (i, t) => {
        const f = i / 21,
          r = 7.6 * (1 - f);
        return [
          [Math.sin(t) * r + 5 * f * f * f, -1 + 0.86 * r * Math.cos(t), 7.26 + 11.6 * f],
          [Math.sin(t) * 0.88, Math.cos(t) * 0.88, 0.48],
        ];
      }
    );
    part.oval([0, -6.94, 10.17], [1.6, 0.72, 1.6], gold);
  } else {
    const fabric = {
      'tide-cap': '#b83e38',
      'watch-cap': '#bd742e',
      'felt-hat': '#7a4b38',
      boater: '#e8c37f',
      acorn: '#925836',
    }[id];
    if (!fabric) return null;
    const cap = id === 'tide-cap',
      wool = id === 'watch-cap',
      beret = id === 'acorn';
    const trimInk = id === 'boater' ? '#253c54' : wool ? '#955629' : cap ? cream : '#472d28';
    if (cap) part.oval([0, -7.3, 6.62], [8.57, 4.84, 0.59], fabric);
    else if (!beret && !wool) part.oval([0, -0.57, 6.54], [12, 10.1, 0.89], fabric);
    part.oval([beret ? 1.68 : 0, -1, 7.48], [beret ? 10.17 : 8.87, 7.78, beret ? 3.97 : 5.44], fabric);
    part.pipe(orbit(0, -1, 7.35, 8.81, 7.72), cap ? 0.39 : wool ? 1.15 : 0.8, trimInk, up);
    if (wool || beret || cap)
      part.oval([0, -1, beret ? 11.8 : 13.02], wool ? [2, 2, 2] : [1, 1, 0.85], trimInk);
    if (cap)
      part.pipe(
        [
          [-2, -8.29, 9],
          [-0.4, -8.35, 10.02],
          [0.7, -8.29, 9.26],
          [2.26, -8.16, 10.14],
        ],
        0.39,
        cream
      );
  }
  return part;
}

function neckwear(body, id) {
  const part = garment(body, 'scarf', id, scarves[id]);
  if (body.approved) return part;
  if (id === 'porthole') {
    part.oval([10.12, -16.95, 13.75], [1.7, 2.87, 2.87], gold);
    part.oval([10.86, -16.95, 13.75], [1.37, 2.14, 2.14], '#33527e');
    part.oval([11.72, -17.55, 14.37], [0.58, 0.62, 0.62], cream);
  } else if (id === 'ribbon' || id === 'fern-wrap') {
    for (const side of [-1, 1]) {
      part.oval([10.65, -16.85, 13.72 + side * 2.05], [1.86, 2.47, 2.65], scarves[id]);
    }
    part.oval([11.21, -16.85, 13.72], [2.05, 1.71, 1.64], id === 'ribbon' ? gold : '#306b44');
  }
  return part;
}

function held(id, approved) {
  const part = mesh(approved ? 11 : 7);
  const coffee = id === 'coffee';
  const x = 12.7,
    y = -17.05,
    z = 38.4;
  const dark = coffee ? '#296246' : '#36434c';
  part.ringStrip(
    11,
    28,
    row => (coffee ? (row > 2 && row < 8 ? cream : '#b1743f') : '#ffd679'),
    (row, t) => {
      const r = coffee ? 2.4 + row * 0.064 : 2.84;
      return [
        [x + r * Math.cos(t), y + r * Math.sin(t), z - 3.71 + 0.74 * row],
        [Math.cos(t), Math.sin(t), 0],
      ];
    }
  );
  for (const side of [-1, 1]) {
    part.oval([x, y, z + side * 3.71], [3.36, 3.36, 0.79], coffee ? cream : dark);
  }
  if (coffee) {
    part.oval([x, y - 2.65, z], [1.26, 0.58, 1.26], dark);
    part.pipe(
      [
        [x, y, z + 3.71],
        [x + 1.5, y, z + 7.18],
      ],
      0.4,
      dark
    );
  } else {
    for (let i = 0; i < 5; i++) {
      const u = x + 2.86 * Math.cos((i * tau) / 5),
        v = y + 2.86 * Math.sin((i * tau) / 5);
      part.pipe(
        [
          [u, v, z - 3.71],
          [u, v, z + 3.71],
        ],
        0.25,
        dark
      );
    }
    part.pipe(
      curve(20, t => [x + 2.8 * Math.cos(Math.PI * t), y, z + 3.9 + 3.02 * Math.sin(Math.PI * t)]),
      0.37,
      dark
    );
    part.oval([x, y, z + 3.68], [2.69, 2.69, 1.86], dark);
  }
  // Broad loop tucked around the wrist as the hand grips the branch.
  part.pipe(
    [
      [x - 1.58, y + 1, z + 2],
      [8.13, -14, 40],
      [8.02, -15.2, 36],
      [x - 1.86, y, z - 2],
    ],
    0.54,
    dark
  );
  return part;
}

function hammock() {
  const part = mesh(10);
  function hem(t, u) {
    const a = 2 * t - 1,
      b = 1 - a * a;
    return [15.75 * u * b, 31 * a - 2.5, -0.86 + 14 * a * a + 6.46 * u * u * b];
  }
  const idx = [];
  for (let i = 0; i <= 32; i++) {
    const row = [];
    for (let j = 0; j <= 16; j++) {
      const t = i / 32,
        u = j / 8 - 1;
      row.push(part.vertex(hem(t, u), unit([u, t - 0.5, -1]), '#a64362', 0.8 + Math.abs(u) * 0.26));
      if (i && j) part.quad(idx[i - 1][j - 1], idx[i - 1][j], row[j], row[j - 1]);
    }
    idx.push(row);
  }
  for (const side of [-1, 1]) {
    part.pipe(
      curve(32, t => hem(t, side)),
      0.46,
      gold,
      up
    );
    const [x, y, z] = hem(side < 0 ? 0 : 1, side);
    part.oval([x, y, z], [1.14, 1.14, 1.14], gold);
    part.pipe(
      [
        [x, y, z],
        [x, y + side * 3.5, 43],
      ],
      0.39,
      '#9f6b39'
    );
  }
  return part;
}

function aura(id) {
  if (id === 'halo') {
    const part = mesh(8);
    part.pipe(orbit(0, -2, 15.7, 9.4, 6.52), 0.63, '#ffd77a', up);
    part.pipe(orbit(0, -2, 16.13, 9.4, 6.52), 0.22, cream, up);
    return part;
  }
  const part = mesh(10);
  const lights = ['#ebbbef', '#90c7ff', '#97ffcf', '#ffeea6', '#eda7e6'];
  const path = t => [16 * Math.cos(t * tau), 36 * Math.sin(t * tau), 21 + 14 * Math.cos(t * tau + 0.85)];
  if (id === 'aurora') part.pipe(curve(64, path), 0.32, i => lights[Math.floor(i / 13)], up);
  for (let i = 0; i < 13; i++) {
    const point = path(i / 13);
    const r = 0.52 + 0.37 * Math.sin(i * 4) ** 2;
    part.oval(point, [r, r, r], id === 'aurora' ? lights[i % 5] : '#ffdf78');
  }
  return part;
}

export function createClothes(gl, body, { approved = false } = {}) {
  const pattern = surface(body, approved);
  const slots = new Map();
  function upload(slot, key, part) {
    let buffers = slots.get(slot);
    if (!buffers) {
      buffers = { vao: gl.createVertexArray(), points: gl.createBuffer(), triangles: gl.createBuffer() };
      slots.set(slot, buffers);
    }
    gl.bindVertexArray(buffers.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffers.points);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(part.data), gl.STATIC_DRAW);
    for (const [index, count, offset] of [
      [0, 3, 0],
      [1, 3, 3],
      [2, 1, 6],
      [3, 4, 7],
      [4, 1, 11],
    ]) {
      gl.enableVertexAttribArray(index);
      gl.vertexAttribPointer(index, count, gl.FLOAT, false, 48, offset * 4);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffers.triangles);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(part.indices), gl.STATIC_DRAW);
    buffers.count = part.indices.length;
    buffers.key = key;
    return buffers;
  }
  return game => {
    for (const [slot, id] of Object.entries(game?.equipped ?? {})) {
      if (!id) continue;
      const key = slot === 'outfit' ? id + game.dye : id;
      let buffers = slots.get(slot);
      if (buffers?.key !== key) {
        let part;
        if (slot === 'outfit' && Object.hasOwn(tops, id)) {
          const dye = globalThis.SlothWellness?.colors.find(
            c => c.name === game.dye && c.name !== 'Original'
          );
          part = garment(pattern, slot, id, dye?.value ?? tops[id]);
        } else if (slot === 'pants' && Object.hasOwn(pants, id)) part = garment(pattern, slot, id, pants[id]);
        else if (slot === 'scarf' && Object.hasOwn(scarves, id)) part = neckwear(pattern, id);
        else if (slot === 'shoes' && Object.hasOwn(shoes, id)) part = boots(pattern, id);
        else if (slot === 'hat') part = headwear(id);
        else if (slot === 'eyes' && ['kelp', 'cranberry', 'glasses', 'goggles'].includes(id))
          part = eyewear(id);
        else if (slot === 'held' && ['coffee', 'lantern'].includes(id)) part = held(id, approved);
        else if (slot === 'habitat' && id === 'velvet-hammock') part = hammock();
        else if (slot === 'aura' && ['halo', 'fireflies', 'aurora'].includes(id)) part = aura(id);
        if (!part) continue;
        buffers = upload(slot, key, part);
      }
      gl.bindVertexArray(buffers.vao);
      gl.drawElements(gl.TRIANGLES, buffers.count, gl.UNSIGNED_INT, 0);
    }
  };
}
