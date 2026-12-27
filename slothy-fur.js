// Copyright (c) 2026 sapkan. All rights reserved.
// Blender centimetres. Camera motion changes the card width axis, never its root or tip.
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
out vec3 N, P;
out vec4 dye;
flat out int material;
${projection}
void main() {
  P = position/500.;
  N = normal;
  dye = pigment;
  material = int(kind);
  gl_Position = project(P);
}`;

const skinPixel = `#version 300 es
precision highp float;
in vec3 N, P;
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
    rgb = dye.rgb*(.94+.29*max(0.,dot(n,key))) +
      vec3(.8,.9,1.)*(.063*smoothstep(.08,.6,reflected.z)+.165*fresnel) +
      vec3(1.,.98,.926)*(.13*pow(window,9.)+.96*pow(window,67.)+.48*pow(fill,133.));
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
  color = vec4(rgb,1.);
}`;

const hairVertex = `#version 300 es
precision highp float;
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in float width;
layout(location=3) in vec3 guide;
layout(location=4) in vec4 pigment;
out vec2 uv;
out vec3 shade;
${projection}
${light.replace('uniform vec3 eye;', '')}
void main() {
  float t = float(gl_VertexID/2)/3.;
  float side = float(gl_VertexID%2);
  vec3 d = guide*.001;
  vec3 n = normalize(normal);
  vec3 axis = cross(eye,d);
  if(dot(axis,axis)<.00000001) axis = right;
  axis = normalize(axis);
  vec3 p = position/500. + d*t + n*length(d)*(.66*t*(1.-t)-.006);
  p += axis * width * (side-.5);
  gl_Position = project(p);
  vec3 tangent = normalize(d+n*length(d)*.66*(1.-2.*t));
  float silk = 1.-sq(dot(tangent,normalize(key+eye)));
  shade = lit(n,pigment,.33)*(.773+.32*t+.073*silk*silk) +
          vec3(.056,.052,.046)*t*t*pigment.a;
  uv = vec2((float(gl_InstanceID%16)+side)/16.,t);
}`;

const hairPixel = `#version 300 es
precision highp float;
in vec2 uv;
in vec3 shade;
uniform sampler2D fibres;
out vec4 color;
void main() {
  vec4 sampleColor = texture(fibres,uv);
  float alpha = smoothstep(.08,.76,sampleColor.a);
  if (alpha < .025) discard;
  color = vec4(shade*(.71+.44*sampleColor.r),alpha);
}`;

// Sixteen hand-combed bundles, each with a different split and tip lengths.
// A seeded atlas keeps individual hairs in the same place across frames.
function fibreAtlas() {
  const atlas = document.createElement('canvas');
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

function program(gl, vertex, pixel) {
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
    ['eye', 'up', 'right', 'center', 'scale'].map(name => [name, gl.getUniformLocation(result, name)])
  );
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  return camera => {
    gl.useProgram(result);
    gl.bindVertexArray(vao);
    for (const name of ['eye', 'up', 'right', 'center']) gl.uniform3fv(locations[name], camera[name]);
    gl.uniform2fv(locations.scale, camera.scale);
  };
}

async function asset(file, magic) {
  const response = await fetch(new URL(`assets/slothy3d/${file}.bin`, import.meta.url));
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

function cameraFor({ yaw, pitch, size, face }, width, height, clusters) {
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

export async function coatRenderer(canvas, surface) {
  const gl = surface.getContext('webgl2', {
    alpha: true,
    antialias: false,
    preserveDrawingBuffer: true,
    powerPreference: 'low-power',
  });
  if (!gl) throw Error('WebGL 2 unavailable');
  const [body, hair] = await Promise.all([asset('animal', 'SLT2'), asset('groom', 'SLF2')]);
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
  const clusters = bounds(body, verts);
  function upload(target, data) {
    gl.bindBuffer(target, gl.createBuffer());
    gl.bufferData(target, data, gl.STATIC_DRAW);
  }
  function attribute(index, channels, type, offset, normalized = false, instance = false) {
    gl.enableVertexAttribArray(index);
    gl.vertexAttribPointer(index, channels, type, normalized, instance ? 20 : 16, offset);
    if (instance) gl.vertexAttribDivisor(index, 1);
  }
  const skin = program(gl, skinVertex, skinPixel);
  upload(gl.ARRAY_BUFFER, new Uint8Array(body.buffer, 12, 16 * verts));
  attribute(0, 3, gl.SHORT, 0);
  attribute(1, 3, gl.BYTE, 6, true);
  attribute(2, 1, gl.UNSIGNED_BYTE, 9);
  attribute(3, 4, gl.UNSIGNED_BYTE, 10, true);
  upload(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(body.buffer, 12 + 16 * verts));
  const coat = program(gl, hairVertex, hairPixel);
  upload(gl.ARRAY_BUFFER, new Uint8Array(hair.buffer, 8));
  attribute(0, 3, gl.SHORT, 0, false, true);
  attribute(1, 3, gl.BYTE, 6, true, true);
  attribute(2, 1, gl.UNSIGNED_BYTE, 9, true, true);
  attribute(3, 3, gl.SHORT, 10, false, true);
  attribute(4, 4, gl.UNSIGNED_BYTE, 16, true, true);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, fibreAtlas());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.generateMipmap(gl.TEXTURE_2D);
  const msaa = gl.getParameter(gl.SAMPLES) > 1;
  const display = canvas.getContext('2d', { alpha: true });
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const software =
    info && /swiftshader|llvmpipe|software/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL));
  gl.enable(gl.DEPTH_TEST);
  return (view, moving) => {
    const ratio = moving
      ? software
        ? 0.66
        : Math.min(1.25, devicePixelRatio)
      : software
        ? 1
        : Math.max(1.5, devicePixelRatio);
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(ratio, Math.sqrt((moving ? 1400000 : 3600000) / (w * h)));
    const x = Math.round(w * dpr),
      y = Math.round(h * dpr);
    if (canvas.width !== x || canvas.height !== y) {
      surface.width = canvas.width = x;
      surface.height = canvas.height = y;
    }
    gl.viewport(0, 0, x, y);
    const camera = cameraFor(view, x, y, clusters);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    skin(camera);
    gl.drawElements(gl.TRIANGLES, indices, gl.UNSIGNED_SHORT, 0);
    coat(camera);
    gl.enable(gl.BLEND);
    if (msaa) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    gl.blendFuncSeparate(
      msaa ? gl.ONE : gl.SRC_ALPHA,
      msaa ? gl.ZERO : gl.ONE_MINUS_SRC_ALPHA,
      gl.ONE,
      gl.ONE_MINUS_SRC_ALPHA
    );
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 8, moving && software ? Math.ceil(locks * 0.26) : locks);
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    gl.disable(gl.BLEND);
    if (software) {
      const pixels = new Uint8Array(x * y * 4);
      gl.readPixels(0, 0, x, y, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      const frame = display.createImageData(x, y);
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
      display.putImageData(frame, 0, 0);
    } else {
      display.clearRect(0, 0, x, y);
      display.drawImage(surface, 0, 0);
    }
  };
}
