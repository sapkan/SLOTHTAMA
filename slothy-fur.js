// Copyright (c) 2026 sapkan. All rights reserved.
// Blender centimetres. Camera motion changes the card width axis, never its root or tip.
import { coverageFor, coverageGLSL, createClothes } from './slothy-clothes.js';
import { motion } from './slothy-motion.js';
import {
  APPROVED_ZOOM,
  approvedGroomMasks,
  approvedMotion,
  approvedCoverage,
  approvedProjection,
  approvedSkinWeights,
} from './slothy-approved.js';
import { PAINT_WIDTH, PAINT_HEIGHT, pawProjection } from './slothy-placement.js';

const projection = `
uniform vec3 right, up, eye, center;
uniform vec2 scale;
vec4 project(vec3 point) {
  vec3 p = point - center;
  return vec4(vec2(dot(p, right), dot(p, up)) * scale, -dot(p, eye) / 100., 1.);
}
`;

const light = `
uniform vec3 eye;
const vec3 key = vec3(-.479, -.658, .581);
const vec3 bounce = vec3(.802, -.53, .275);
const vec3 rim = vec3(.404, .735, .544);
float sq(float f) {return f*f;}
vec3 lit(vec3 n, vec4 dye, float softness) {
  float diffuse = .59 + .4*smoothstep(-.62,1.,dot(n,key))
                       + .21*smoothstep(-.68,1.,dot(n,bounce))
                       + .18*smoothstep(-.35,1.,dot(n,rim));
  float edge = sq(1.-abs(dot(n,eye)));
  float sheen = .12 + .53*max(0.,dot(n,rim)) + .23*max(0.,dot(n,key));
  vec3 sky = mix(vec3(1.,.957,.929), vec3(1.015,1.018,1.04), n.z*.5+.5);
  return (dye.rgb*sky*diffuse + vec3(1.,.913,.772)*edge*softness*sheen)*dye.a;
}
`;

const skinVertex = `#version 300 es
precision highp float;
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in float kind;
layout(location=3) in vec4 pigment;
layout(location=4) in float easeCm;
out vec3 N, P;
out float hidden;
out vec4 dye;
flat out int material;
${projection}
${motion}
${pawProjection}
${coverageGLSL}
void main() {
  vec3 rest = position/500.;
  P = movePoint(rest,int(kind));
  N = moveNormal(normal,rest,int(kind));
  P += N * easeCm;
  hidden = covered(rest,int(kind),false) ? 1. : 0.;
  dye = vec4(pigment.rgb*(kind==0. ? coatTint : vec3(1.)),pigment.a);
  material = int(kind);
  gl_Position = gameplay>.5 && kind==6. ? vec4(2., 2., 2., 1.) : project(P);
  gl_Position.xy += pawCorrection(rest,int(kind));
}`;

const skinPixel = `#version 300 es
precision highp float;
in vec3 N, P;
in float hidden;
in vec4 dye;
flat in int material;
out vec4 color;
${light}
float noise(vec3 p) {
  vec3 q = fract(p * vec3(.1031,.11369,.13787));
  q += dot(q, q.yzx+19.19);
  return fract((q.x+q.y)*q.z)-.5;
}
void main() {
  if (hidden>.5) discard;
  vec3 n = normalize(N);
  float grain = noise(floor(P*13.));
  vec3 rgb = lit(n,dye,material==0 ? .42 : .08);
  vec3 reflected = reflect(-eye,n);
  float window = max(0.,dot(reflected,key));
  float fill = max(0.,dot(reflected,bounce));
  if (material == 0) {
    rgb *= .89 + grain*.122;
  } else if (material == 1) {
    float fresnel = pow(1.-abs(dot(n,eye)),3.);
    vec3 windowGlint = normalize(eye*.77 + key*.23);
    float glint = pow(max(0.,dot(n,windowGlint)),165.);
    rgb = dye.rgb*(.94+.29*max(0.,dot(n,key))) +
      vec3(.8,.9,1.)*(.063*smoothstep(.08,.6,reflected.z)+.165*fresnel) +
      vec3(1.,.98,.926)*(.13*pow(window,9.)+.82*pow(window,67.)+.48*pow(fill,133.)+.52*glint);
  } else if (material == 3) {
    rgb += vec3(1.,.96,.91)*(.143*pow(window,11.)+.115*pow(fill,16.)) + grain*.038;
  } else if (material == 5) {
    rgb += .056*pow(window,8.) + grain*.026;
  } else if (material == 6) {
    vec2 p = P.xz - vec2(0,43.);
    float ring = length(p);
    float end = smoothstep(.55,.94,abs(n.y));
    float lines = atan(p.y,p.x)*31. + sin(P.y*.36+p.y)*.93 + sin(P.y*.63+p.x)*.36;
    float bark = .049*sin(lines) + .039*sin(lines*2.) + .036*sin(lines*4.);
    float cut = .077*sin(ring*19. + .72*sin(p.y*4.));
    rgb *= vec3(.99,.973,.939) * (1. + grain*.126 + mix(bark,cut,end));
  }
  if (material >= 7) rgb *= .95 + grain*.11 + .04*sin(P.z*14.);
  color = vec4(rgb,1.);
}`;

const hairVertex = `#version 300 es
precision highp float;
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in float width;
layout(location=3) in vec3 guide;
layout(location=4) in vec4 pigment;
uniform float guideSegments;
out vec2 uv;
out vec3 shade;
out float hidden;
${projection}
${motion}
${pawProjection}
${coverageGLSL}
${light.replace('uniform vec3 eye;', '')}
void main() {
  float t = float(gl_VertexID/2)/guideSegments;
  float side = float(gl_VertexID%2);
  vec3 rest = position/500.;
  vec3 origin = movePoint(rest,0);
  hidden = covered(rest,0,true) ? 1. : 0.;
  vec3 d = movePoint(rest+guide*.001,0)-origin;
  vec3 n = normalize(moveNormal(normal,rest,0));
  vec3 axis = cross(eye,d);
  if(dot(axis,axis)<.00000001) axis = right;
  axis = normalize(axis);
  vec3 p = origin + d*t + n*length(d)*(.66*t*(1.-t)-.006);
  p += axis * width * (side-.5);
  gl_Position = project(p);
  gl_Position.xy += pawCorrection(rest,0);
  vec3 tangent = normalize(d+n*length(d)*.66*(1.-2.*t));
  float silk = 1.-sq(dot(tangent,normalize(key+eye)));
  shade = lit(n,vec4(pigment.rgb*coatTint,pigment.a),.33)*(.773+.32*t+.073*silk*silk) +
          vec3(.056,.052,.046)*t*t*pigment.a;
  uv = vec2((float(gl_InstanceID%16)+side)/16.,t);
}`;

const hairPixel = `#version 300 es
precision highp float;
in vec2 uv;
in vec3 shade;
in float hidden;
uniform sampler2D fibres;
out vec4 color;
void main() {
  if (hidden>.5) discard;
  vec4 sampleColor = texture(fibres,uv);
  float alpha = smoothstep(.08,.76,sampleColor.a);
  if (alpha < .025) discard;
  color = vec4(shade*(.71+.44*sampleColor.r),alpha);
}`;

// Sixteen hand-combed bundles, each with a different split and tip lengths.
// A seeded atlas keeps individual hairs in the same place across frames.
function fibreAtlas() {
  const atlas =
    typeof document === 'undefined' ? new OffscreenCanvas(1024, 256) : document.createElement('canvas');
  atlas.width = 1024;
  atlas.height = 256;
  const ctx = atlas.getContext('2d');
  let seed = 74561;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 16; ++i) {
    const bend = rand() * 16 - 8;
    for (let j = 0; j < 31; ++j) {
      const x = 64 * i + 32;
      const part = (rand() - 0.5) * 40;
      const base = x + part * 0.78 + rand() * 7 - 3.5;
      const tip = x + part + rand() * 14 - 7;
      const h = 252 - rand() ** 1.8 * 112;
      const w = 0.48 + rand() * 1.31;
      const tone = Math.round(93 + rand() * 162);
      const mid = x + part * 0.81 + bend + rand() * 7 - 3.5;
      ctx.fillStyle = `rgb(${tone},${tone},${tone})`;
      ctx.beginPath();
      ctx.moveTo(base - w, 0);
      ctx.bezierCurveTo(mid - w, h * 0.31, tip - bend - w, h * 0.78, tip, h);
      ctx.bezierCurveTo(tip - bend + w, h * 0.78, mid + w, h * 0.31, base + w, 0);
      ctx.fill();
    }
  }
  return atlas;
}

function program(gl, vertex, pixel, approved = false) {
  const result = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, pixel],
  ]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(result, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(result);
  if (!gl.getProgramParameter(result, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(result));
  const locations = Object.fromEntries(
    [
      'eye',
      'up',
      'right',
      'center',
      'scale',
      'gameplay',
      'movement',
      'expression',
      'gesture',
      'coatTint',
      'coverage',
      'limbField',
      'guideSegments',
      'crawlPose',
      'limbFlex',
      'usePaws',
      'pawTargets[0]',
    ].map(name => [name, gl.getUniformLocation(result, name)])
  );
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  return camera => {
    gl.useProgram(result);
    gl.bindVertexArray(vao);
    for (const name of ['eye', 'up', 'right', 'center']) gl.uniform3fv(locations[name], camera[name]);
    gl.uniform2fv(locations.scale, camera.scale);
    gl.uniform1f(locations.gameplay, camera.game ? 1 : 0);
    gl.uniform4fv(locations.movement, camera.game?.movement ?? [0, 0, 0, 0]);
    gl.uniform4fv(locations.expression, camera.game?.expression ?? [0, 0, 0, 0]);
    gl.uniform4fv(locations.gesture, camera.game?.gesture ?? [0, 0, 0, 0]);
    gl.uniform3fv(locations.coatTint, camera.game?.coatTint ?? [1, 1, 1]);
    gl.uniform4fv(locations.coverage, coverageFor(camera.game, approved));
    gl.uniform1i(locations.limbField, 1);
    gl.uniform1f(locations.guideSegments, camera.guideSegments ?? 3);
    gl.uniform4fv(locations.crawlPose, camera.game?.crawlPose ?? [0, 0, 0, 0]);
    gl.uniform4fv(locations.limbFlex, camera.game?.limbFlex ?? [0, 0, 0, 0]);
    gl.uniform1i(locations.usePaws, camera.game?.paws ? 1 : 0);
    if (camera.game?.paws) gl.uniform2fv(locations['pawTargets[0]'], camera.game.paws);
  };
}

async function asset(file, magic, approved) {
  const response = await fetch(
    new URL(`assets/slothy3d/${approved ? 'approved/' : ''}${file}.bin`, import.meta.url)
  );
  if (!response.ok) throw Error(`Missing ${file}`);
  const data = new DataView(await response.arrayBuffer());
  const header = String.fromCharCode(...new Uint8Array(data.buffer, 0, 4));
  if (header !== magic) throw Error(`Unrecognized ${file} header`);
  return data;
}

// The projections of small clusters are used as bounds to avoid a jump in
// scale at side views or an accidental crop of a toe when the window narrows.
function bounds(data, count) {
  const clusters = new Map();
  for (let i = 0; i < count; ++i) {
    const base = 12 + 16 * i;
    const x = data.getInt16(base, true) / 500;
    const y = data.getInt16(base + 2, true) / 500;
    const z = data.getInt16(base + 4, true) / 500;
    const k = (Math.floor(x / 3) * 100 + Math.floor(y / 3)) * 100 + Math.floor(z / 3);
    const [lo, hi] = clusters.get(k) ?? [
      [x, y, z],
      [x, y, z],
    ];
    for (const [j, v] of [x, y, z].entries()) {
      lo[j] = Math.min(lo[j], v);
      hi[j] = Math.max(hi[j], v);
    }
    clusters.set(k, [lo, hi]);
  }
  return [...clusters.values()];
}

function cameraFor({ yaw, pitch, size, face, game }, width, height, clusters) {
  const a = (yaw * Math.PI) / 180;
  const b = (pitch * Math.PI) / 180;
  const s = Math.sin(a),
    c = Math.cos(a),
    t = Math.sin(b),
    u = Math.cos(b);
  const eye = [s * u, -c * u, t];
  const up = [-s * t, c * t, u];
  const right = [c, s, 0];
  const aspect = width / height;
  let center = [2.26, -24.3, 15.84];
  let span = Math.max(25, 28 / aspect);
  if (game) {
    const zoom = 3.26;
    return {
      right,
      up,
      eye,
      center: [0, -4, game.movement[0] ? 15 : 23],
      scale: [(2 * zoom) / PAINT_WIDTH, (2 * zoom) / PAINT_HEIGHT],
    };
  }
  if (!face) {
    const extent = axis => {
      let min = Infinity,
        max = -Infinity;
      for (const [lo, hi] of clusters) {
        let near = 0,
          far = 0;
        for (let i = 0; i < 3; ++i) {
          near += axis[i] * (axis[i] > 0 ? lo[i] : hi[i]);
          far += axis[i] * (axis[i] > 0 ? hi[i] : lo[i]);
        }
        min = Math.min(min, near);
        max = Math.max(max, far);
      }
      return [(max + min) / 2, max - min];
    };
    const [x, w] = extent(right),
      [y, h] = extent(up);
    center = right.map((v, i) => x * v + y * up[i]);
    span = Math.max(h + 8, (w + 8) / aspect);
  }
  const scale = (2 * size) / 150 / span;
  return { right, up, eye, center, scale: [scale / aspect, scale] };
}

export async function coatRenderer(canvas, surface, { approved = false, direct = false } = {}) {
  const gl = surface.getContext('webgl2', {
    alpha: true,
    antialias: false,
    preserveDrawingBuffer: !direct,
    powerPreference: 'low-power',
  });
  if (!gl) throw Error('WebGL 2 unavailable');
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const software =
    info && /swiftshader|llvmpipe|software/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL));
  const [body, hair] = await Promise.all([
    asset(approved && software ? 'animal-lite' : 'animal', 'SLT2', approved),
    asset('groom', 'SLF2', approved),
  ]);
  const verts = body.getUint32(4, true);
  const indices = body.getUint32(8, true);
  const locks = hair.getUint32(4, true);
  if (
    !verts ||
    !indices ||
    !locks ||
    12 + 16 * verts + 2 * indices !== body.byteLength ||
    8 + 20 * locks !== hair.byteLength
  )
    throw Error('Incomplete coat data');
  const clusters = approved ? [] : bounds(body, verts);
  function upload(target, data) {
    gl.bindBuffer(target, gl.createBuffer());
    gl.bufferData(target, data, gl.STATIC_DRAW);
  }
  function attribute(index, channels, type, offset, normalized = false, instance = false) {
    gl.enableVertexAttribArray(index);
    gl.vertexAttribPointer(index, channels, type, normalized, instance ? 20 : 16, offset);
    if (instance) gl.vertexAttribDivisor(index, 1);
  }
  const forModel = shader =>
    approved
      ? shader
          .replace(coverageGLSL, approvedCoverage)
          .replace(pawProjection, approvedProjection)
          .replace(motion, approvedMotion)
      : shader;
  const approvedLight = shader =>
    approved
      ? shader
          .replace('.59 + .4*smoothstep', '.73 + .29*smoothstep')
          .replace('.21*smoothstep', '.148*smoothstep')
          .replace('.18*smoothstep', '.087*smoothstep')
          .replace(
            'vec3(1.,.957,.929), vec3(1.015,1.018,1.04)',
            'vec3(.995,.965,.93), vec3(1.025,1.018,1.002)'
          )
      : shader;
  const skinFragment = approvedLight(skinPixel);
  const skin = program(
    gl,
    forModel(skinVertex),
    approved
      ? skinFragment
          .replace('eye*.77 + key*.23', 'eye*.78 + vec3(-.44,.20,.88)*.22')
          .replace('dot(n,windowGlint)),165.', 'dot(n,windowGlint)),54.')
          .replace('+.52*glint', '+.92*glint')
      : skinFragment,
    approved
  );
  upload(gl.ARRAY_BUFFER, new Uint8Array(body.buffer, 12, 16 * verts));
  attribute(0, 3, gl.SHORT, 0);
  attribute(1, 3, gl.BYTE, 6, true);
  attribute(2, 1, gl.UNSIGNED_BYTE, 9);
  attribute(3, 4, gl.UNSIGNED_BYTE, 10, true);
  upload(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(body.buffer, 12 + 16 * verts));
  const hairShader = approved
    ? forModel(hairVertex)
        .replace(
          'uniform float guideSegments;',
          'uniform float guideSegments; layout(location=5) in float garmentMask;'
        )
        .replace(
          'hidden = covered(rest,0,true) ? 1. : 0.;',
          `
          int activeMask = (coverage.x>.75 ? 1 : coverage.x>0. ? 2 : 0)
              | (coverage.y>.5 ? 4 : 0) | (coverage.z>.5 ? 8 : 0) | (coverage.w>.5 ? 16 : 0);
          hidden = (activeMask & int(garmentMask)) != 0 ? 1. : 0.;
          if (hidden>.5) {
            gl_Position = vec4(2.,2.,2.,1.);
            uv = vec2(0.);
            shade = vec3(0.);
            return;
          }
        `
        )
        .replace('movePoint(rest+guide*.001,0)-origin', 'moveNormal(guide,rest,0)*length(guide)*.001')
    : hairVertex;
  const coat = program(gl, approvedLight(hairShader), hairPixel, approved);
  upload(gl.ARRAY_BUFFER, new Uint8Array(hair.buffer, 8));
  attribute(0, 3, gl.SHORT, 0, false, true);
  attribute(1, 3, gl.BYTE, 6, true, true);
  attribute(2, 1, gl.UNSIGNED_BYTE, 9, true, true);
  attribute(3, 3, gl.SHORT, 10, false, true);
  attribute(4, 4, gl.UNSIGNED_BYTE, 16, true, true);
  if (approved) {
    upload(gl.ARRAY_BUFFER, approvedGroomMasks(hair, locks));
    gl.enableVertexAttribArray(5);
    gl.vertexAttribPointer(5, 1, gl.UNSIGNED_BYTE, false, 1, 0);
    gl.vertexAttribDivisor(5, 1);
    const { width, height, depth, data } = approvedSkinWeights();
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_3D, gl.createTexture());
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, width, height, depth, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    for (const axis of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) {
      gl.texParameteri(gl.TEXTURE_3D, axis, gl.CLAMP_TO_EDGE);
    }
    gl.activeTexture(gl.TEXTURE0);
  }
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, fibreAtlas());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.generateMipmap(gl.TEXTURE_2D);
  const msaa = gl.getParameter(gl.SAMPLES) > 1;
  const display = canvas?.getContext('2d', { alpha: true });
  const drawClothes = createClothes(gl, body, { approved });
  gl.enable(gl.DEPTH_TEST);
  function render(view, moving) {
    const pixelRatio = view.pixelRatio ?? globalThis.devicePixelRatio ?? 1;
    const ratio = moving
      ? software
        ? 0.66
        : Math.min(1.25, pixelRatio)
      : software
        ? 1
        : Math.max(1.5, pixelRatio);
    // The approved model is also used for the enlarged Care and Wardrobe
    // views. Render twice the width and height without growing the desktop pet.
    const detail = approved && view.game ? 2 : 1;
    const w = view.game ? 280 * detail : canvas.clientWidth;
    const h = view.game ? 197 * detail : canvas.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(ratio, Math.sqrt((moving ? 1400000 : 3600000) / (w * h)));
    const x = Math.round(w * dpr),
      y = Math.round(h * dpr);
    if (surface.width !== x || surface.height !== y) {
      surface.width = x;
      surface.height = y;
      if (canvas) {
        canvas.width = x;
        canvas.height = y;
      }
    }
    gl.viewport(0, 0, x, y);
    const camera = cameraFor(view, x, y, clusters);
    if (approved) {
      camera.center = [0, 0, 12.5];
      camera.scale = [(2 * APPROVED_ZOOM) / PAINT_WIDTH, (2 * APPROVED_ZOOM) / PAINT_HEIGHT];
    }
    camera.game = view.game;
    camera.guideSegments = approved && software ? 1 : 3;
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    skin(camera);
    gl.drawElements(gl.TRIANGLES, indices, gl.UNSIGNED_SHORT, 0);
    if (view.game) drawClothes(view.game);
    coat(camera);
    gl.enable(gl.BLEND);
    if (msaa) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    gl.blendFuncSeparate(
      msaa ? gl.ONE : gl.SRC_ALPHA,
      msaa ? gl.ZERO : gl.ONE_MINUS_SRC_ALPHA,
      gl.ONE,
      gl.ONE_MINUS_SRC_ALPHA
    );
    gl.drawArraysInstanced(
      gl.TRIANGLE_STRIP,
      0,
      2 * (camera.guideSegments + 1),
      view.game && software
        ? Math.ceil(locks * (approved ? 0.24 : 0.18))
        : moving && software
          ? Math.ceil(locks * 0.26)
          : locks
    );
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    gl.disable(gl.BLEND);
    if (direct && !software) return { bitmap: surface.transferToImageBitmap() };
    let visible;
    if (software) {
      const pixels = new Uint8Array(x * y * 4);
      gl.readPixels(0, 0, x, y, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      const frame = new ImageData(x, y);
      const row = x * 4;
      for (let line = 0; line < y; line++) {
        frame.data.set(pixels.subarray(line * row, (line + 1) * row), (y - line - 1) * row);
      }
      // WebGL stores premultiplied edge colors. ImageData uses straight alpha.
      for (let i = 0; i < frame.data.length; i += 4) {
        const alpha = frame.data[i + 3];
        if (alpha === 0 || alpha === 255) continue;
        for (let channel = 0; channel < 3; channel++) frame.data[i + channel] *= 255 / alpha;
      }
      if (!direct) display.putImageData(frame, 0, 0);
      if (view.game) {
        let left = x,
          top = y,
          right = 0,
          bottom = 0;
        for (let i = 3; i < frame.data.length; i += 4) {
          if (frame.data[i] < 20) continue;
          const col = ((i - 3) / 4) % x;
          const line = Math.floor((i - 3) / 4 / x);
          left = Math.min(left, col);
          right = Math.max(right, col + 1);
          top = Math.min(top, line);
          bottom = Math.max(bottom, line + 1);
        }
        if (right > left) visible = [left / x, top / y, right / x, bottom / y];
      }
      if (direct) return { pixels: frame.data.buffer, width: x, height: y, visible };
    } else {
      display.clearRect(0, 0, x, y);
      display.drawImage(surface, 0, 0);
    }
    return visible;
  }
  render.software = !!software;
  return render;
}
