// A crash test dummy made of 15 points held together by rods. One unit of the world is one
// CSS pixel and the wall behind it is the page itself, so it can hit real letters.
// The canvas is see-through: it holds only the dummy, its shadow and the paint it leaves.
// Plain WebGL2, no library.

const VERTEX = `#version 300 es
layout(location=0) in vec3 place; layout(location=1) in vec3 normal;
uniform mat3 turn; uniform vec3 at; uniform float size; uniform mat4 view, light;
out vec3 vLocal, vNormal, vTurned, vWorld; out vec4 vLight;
void main() {
  vLocal = place; vNormal = normal; vTurned = turn * normal;
  vWorld = turn * place * size + at;
  vLight = light * vec4(vWorld, 1.);
  gl_Position = view * vec4(vWorld, 1.);
}`;

const SHADE = `
uniform sampler2D depths; uniform float texel, span;
float noise(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
// Soft shadow: blurrier the further the thing that casts it is away.
float shadow(vec3 p, float bias, float widest) {
  float start = noise(gl_FragCoord.xy) * 6.2832, found = 0., sum = 0.;
  for (int i = 0; i < 14; i++) {
    float r = sqrt((float(i) + .5) / 14.), a = start + float(i) * 2.39996;
    float d = texture(depths, p.xy + vec2(cos(a), sin(a)) * r * widest).r;
    if (d < p.z - bias) { sum += p.z - d; found += 1.; }
  }
  if (found < 1.) return 1.;
  float blur = clamp(sum / found * span * .34, texel * 1.5, widest), lit = 0.;
  for (int i = 0; i < 26; i++) {
    float r = sqrt((float(i) + .5) / 26.), a = start + float(i) * 2.39996;
    lit += step(p.z - bias, texture(depths, p.xy + vec2(cos(a), sin(a)) * r * blur).r);
  }
  return lit / 26.;
}`;

const BODY = `#version 300 es
precision highp float;
in vec3 vLocal, vNormal, vTurned, vWorld; in vec4 vLight;
uniform vec3 tint, paper, sun, eye; uniform float gloss; uniform vec4 marks[2]; uniform vec3 faces[2];
out vec4 color;
${SHADE}
void main() {
  vec3 n = normalize(vTurned), v = normalize(eye - vWorld);
  vec3 base = tint;
  for (int i = 0; i < 2; i++) {
    // Worked out for every pixel, also outside the mark: neighbors are compared to smooth its edge.
    vec3 d = vLocal - marks[i].xyz, f = faces[i];
    vec3 side = normalize(cross(f, abs(f.y) > .9 ? vec3(1., 0., 0.) : vec3(0., 1., 0.))), up = cross(side, f);
    vec2 q = vec2(dot(d, side), dot(d, up)) / max(marks[i].w, 1e-4);
    float r = length(q), soft = fwidth(r) * 1.2;
    vec2 e = smoothstep(-soft, soft, q);
    float dark = abs(e.x - e.y);
    vec3 look = mix(paper, vec3(.035), max(dark, smoothstep(.84 - soft, .84, r)));
    if (marks[i].w > 0. && r < 1. && dot(normalize(vNormal), faces[i]) > .25) base = mix(base, look, 1. - smoothstep(1. - soft, 1., r));
  }
  vec3 l = vLight.xyz / vLight.w * .5 + .5;
  float facing = dot(n, sun);
  float open = shadow(l, .012, .016) * smoothstep(-.05, .2, facing);
  float day = max(facing, 0.) * open;
  // The page is the room: its color bounces back from behind and below.
  float back = .5 - .5 * n.z, below = .5 + .5 * n.y;
  vec3 room = mix(vec3(.62, .64, .68), vec3(.3), below * .55);
  vec3 bounce = paper * (back * .5 + below * .24);
  vec3 h = normalize(sun + v);
  float shine = pow(max(dot(n, h), 0.), mix(18., 90., gloss)) * mix(.1, .55, gloss) * open;
  float rim = pow(1. - max(dot(n, v), 0.), 3.);
  vec3 c = base * (room * .62 + bounce + vec3(1., .985, .95) * day * .92) + shine + rim * mix(paper, vec3(1.), .4) * .16;
  c = c / (1. + max(c - .8, 0.) * .55);
  color = vec4(pow(c, vec3(1. / 1.12)), 1.);
}`;

const FLAT = `#version 300 es
layout(location=0) in vec2 corner;
uniform mat4 view, light; uniform vec4 box; uniform vec2 plane; // plane: x = 1 for the floor, y = its height
out vec3 vWorld; out vec4 vLight;
void main() {
  vec2 p = mix(box.xy, box.zw, corner);
  vWorld = plane.x > .5 ? vec3(p.x, plane.y, p.y) : vec3(p, 0.);
  vLight = light * vec4(vWorld, 1.);
  gl_Position = view * vec4(vWorld, 1.);
}`;
const CAST = `#version 300 es
precision highp float;
in vec3 vWorld; in vec4 vLight; uniform float strength; out vec4 color;
${SHADE}
void main() {
  vec3 l = vLight.xyz / vLight.w * .5 + .5;
  if (any(lessThan(l.xy, vec2(0.))) || any(greaterThan(l.xy, vec2(1.)))) discard;
  float a = (1. - shadow(l, .004, .06)) * strength;
  vec2 edge = smoothstep(vec2(0.), vec2(.08), min(l.xy, 1. - l.xy));
  color = vec4(0., 0., 0., a * edge.x * edge.y);
}`;
const PAINT = `#version 300 es
precision highp float;
in vec3 vWorld; in vec4 vLight; uniform vec4 spot; uniform vec4 smear; uniform vec3 tint; out vec4 color;
float hash(float n) { return fract(sin(n) * 43758.5453); }
float wave(float a, float seed) { float s = 0.; for (float k = 2.; k < 8.; k++) s += sin(a * k + hash(seed + k) * 6.28) / k; return s; }
void main() {
  vec2 d = (vWorld.xy - spot.xy) / spot.z;
  float along = dot(d, smear.xy), across = dot(d, vec2(-smear.y, smear.x));
  // A dab where it landed, dragged out into dry streaks the way it was moving.
  float pull = max(along, 0.) / (1. + smear.z * 2.4);
  vec2 q = vec2(along > 0. ? pull : along, across);
  float r = length(q) / (1. + .13 * wave(atan(q.y, q.x), smear.w));
  float streak = .5 + .5 * sin(across * 21. + smear.w * 9. + wave(across * 3., smear.w) * 2.);
  float dry = smoothstep(.15, 1., pull) * smear.z;
  float edge = fwidth(r) * 1.3;
  float a = (1. - smoothstep(.86 - edge, .86 + edge, r)) * mix(1., smoothstep(.35, .6, streak), dry);
  color = vec4(tint, 1.) * a * spot.w * .94;
}`;
const DEPTH = '#version 300 es\nprecision highp float; void main() {}';

/* Shapes, in meters */
const bend = (x, e) => Math.sign(x) * Math.abs(x) ** e;
function surface(nu, nv, shape) {
  const data = [], index = [];
  const point = (u, v) => shape(u * Math.PI * 2, (Math.min(Math.max(v, 0.004), 0.996) - 0.5) * Math.PI);
  for (let j = 0; j <= nv; j += 1) for (let i = 0; i <= nu; i += 1) {
    const u = i / nu, v = j / nv, p = point(u, v), h = 0.004;
    const a = point(u + h, v), b = point(u - h, v), c = point(u, Math.min(v + h, 1)), d = point(u, Math.max(v - h, 0));
    const s = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], t = [c[0] - d[0], c[1] - d[1], c[2] - d[2]];
    let n = [s[1] * t[2] - s[2] * t[1], s[2] * t[0] - s[0] * t[2], s[0] * t[1] - s[1] * t[0]];
    const l = Math.hypot(...n) || 1;
    n = n.map((x) => -x / l);
    if (v < 0.01) n = [0, -1, 0]; else if (v > 0.99) n = [0, 1, 0];
    data.push(...p, ...n);
    if (i < nu && j < nv) { const k = j * (nu + 1) + i; index.push(k, k + 1, k + nu + 1, k + 1, k + nu + 2, k + nu + 1); }
  }
  return { data: new Float32Array(data), index: new Uint16Array(index) };
}
/** A rounded solid between a ball and a box. `change` bends the finished point. */
const solid = (x, y, z, e1 = 1, e2 = 1, change = (p) => p, nu = 40, nv = 26) => surface(nu, nv, (u, v) => {
  const c = bend(Math.cos(v), e1);
  return change([x * c * bend(Math.cos(u), e2), y * bend(Math.sin(v), e1), z * c * bend(Math.sin(u), e2)]);
});
const bump = (p, x, y, w, h = w) => Math.exp(-(((p[0] - x) / w) ** 2) - ((p[1] - y) / h) ** 2);
const taper = (low, high, tall) => (p) => { const k = low + (high - low) * (p[1] / tall * 0.5 + 0.5); return [p[0] * k, p[1], p[2] * k]; };

const shapes = {
  head: solid(0.098, 0.132, 0.116, 0.94, 0.94, (p) => {
    const jaw = Math.min(Math.max((-p[1] - 0.01) / 0.12, 0), 1);
    let [x, y, z] = [p[0] * (1 - jaw * 0.3), p[1], p[2] * (1 - (p[2] < 0 ? jaw * 0.42 : jaw * 0.08))];
    if (p[2] > 0) {
      const q = [x, y];
      z += 0.027 * bump(q, 0, -0.016, 0.0135, 0.021) + 0.012 * bump(q, 0, 0.012, 0.011, 0.03); // nose
      z -= 0.017 * (bump(q, 0.036, 0.013, 0.02, 0.014) + bump(q, -0.036, 0.013, 0.02, 0.014)); // eyes
      z += 0.006 * bump(q, 0, 0.042, 0.06, 0.014) + 0.012 * bump(q, 0, -0.103, 0.026, 0.02); // brow, chin
      z += 0.007 * bump(q, 0, -0.058, 0.026, 0.008) + 0.006 * bump(q, 0, -0.074, 0.022, 0.007) - 0.004 * bump(q, 0, -0.066, 0.028, 0.0035); // lips
    }
    return [x, y, z];
  }, 110, 90),
  neck: surface(32, 60, (u, v) => { const y = v / Math.PI, r = Math.abs(y) > 0.485 ? 0.03 : 0.05 + 0.007 * Math.tanh(4 * Math.sin(y * 34)); return [r * Math.cos(u), y * 0.15, r * Math.sin(u)]; }),
  chest: solid(0.182, 0.17, 0.112, 0.62, 0.72, (p) => { const k = 0.76 + 0.24 * Math.min(1, (p[1] + 0.17) / 0.2); return [p[0] * k, p[1], p[2] * (0.92 + 0.08 * k) + (p[2] > 0 ? 0.012 * (bump(p, 0.075, 0.05, 0.06, 0.05) + bump(p, -0.075, 0.05, 0.06, 0.05)) : 0)]; }, 56, 40),
  belly: surface(36, 60, (u, v) => { const y = v / Math.PI, r = 1 + 0.045 * Math.tanh(3 * Math.sin(y * 24)); return [0.112 * r * Math.cos(u), y * 0.17, 0.078 * r * Math.sin(u)]; }),
  pelvis: solid(0.146, 0.096, 0.1, 0.62, 0.78, taper(0.86, 1.02, 0.096)),
  upperArm: solid(0.05, 0.128, 0.053, 0.52, 1, taper(0.84, 1.06, 0.128)),
  foreArm: solid(0.046, 0.106, 0.049, 0.55, 1, taper(0.7, 1.05, 0.106)),
  hand: solid(0.041, 0.072, 0.024, 0.75, 0.85, (p) => [p[0] * (p[1] < 0 ? 0.92 : 1), p[1], p[2] + (p[1] < 0 ? 5 * p[1] * p[1] : 0)]),
  thumb: solid(0.014, 0.036, 0.015, 0.8, 1),
  thigh: solid(0.079, 0.178, 0.084, 0.5, 1, taper(0.76, 1.06, 0.178)),
  shin: solid(0.054, 0.176, 0.056, 0.5, 1, (p) => { const k = 0.7 + 0.32 * (p[1] / 0.176 * 0.5 + 0.5); return [p[0] * k, p[1], p[2] * k - 0.018 * Math.exp(-(((p[1] - 0.06) / 0.08) ** 2))]; }),
  shoe: solid(0.05, 0.044, 0.135, 0.6, 0.72, (p) => [p[0] * (1 + p[2] * 0.9), p[1] * (p[1] > 0 ? 1 - Math.max(p[2], 0) * 3.2 : 1), p[2]]),
  ball: solid(1, 1, 1, 1, 1, undefined, 28, 18),
  rope: solid(1, 1, 1, 0.1, 1, undefined, 10, 14),
};

const VINYL = [0.93, 0.925, 0.91], RUBBER = [0.045, 0.045, 0.05];
// Points of the skeleton
const [HEAD, NECK, SL, SR, EL, ER, WL, WR, HL, HR, KL, KR, AL, AR, NOSE] = Array.from({ length: 15 }, (_, i) => i);
const rest = [[0, 0.215, 0], [0, 0, 0], [-0.205, -0.045, 0], [0.205, -0.045, 0], [-0.25, -0.32, 0], [0.25, -0.32, 0], [-0.27, -0.6, 0.03], [0.27, -0.6, 0.03], [-0.095, -0.52, 0], [0.095, -0.52, 0], [-0.115, -0.94, 0.02], [0.115, -0.94, 0.02], [-0.12, -1.36, 0], [0.12, -1.36, 0], [0, 0.215, 0.13]];
const radius = [0.125, 0.06, 0.07, 0.07, 0.055, 0.055, 0.05, 0.05, 0.1, 0.1, 0.07, 0.07, 0.06, 0.06, 0.03];
const weight = [0.8, 0.7, 0.7, 0.7, 1.3, 1.3, 1.6, 1.6, 0.55, 0.55, 1, 1, 1.25, 1.25, 1.4]; // lighter moves more
// On a ledge: knees over the edge, hands beside the hips.
const sitting = [[0, 0.215, 0.03], [0, 0, 0], [-0.205, -0.045, 0], [0.205, -0.045, 0], [-0.3, -0.3, 0.02], [0.3, -0.3, 0.02], [-0.33, -0.5, 0.18], [0.33, -0.5, 0.18], [-0.095, -0.52, 0], [0.095, -0.52, 0], [-0.1, -0.5, 0.42], [0.1, -0.5, 0.42], [-0.1, -0.9, 0.36], [0.1, -0.9, 0.47], [0, 0.215, 0.16]];
// On the ground, turned to its left: one knee up with an arm on it, the other leg stretched out.
const resting = [[0, 0.19, 0.06], [0, -0.02, 0.02], [-0.205, -0.065, 0], [0.205, -0.065, 0], [-0.27, -0.29, 0.12], [0.3, -0.29, -0.1], [-0.14, -0.19, 0.32], [0.33, -0.53, -0.17], [-0.095, -0.52, 0], [0.095, -0.52, 0], [-0.12, -0.215, 0.29], [0.16, -0.42, 0.4], [-0.13, -0.56, 0.47], [0.2, -0.55, 0.775], [0.02, 0.18, 0.19]].map(([x, y, z]) => [x * 0.53 - z * 0.85, y, x * 0.85 + z * 0.53]);
const rods = [[HEAD, NECK], [HEAD, NOSE], [NECK, NOSE, 0.25], [NECK, SL], [NECK, SR], [SL, SR], [SL, HL], [SR, HR], [SL, HR], [SR, HL], [HL, HR], [NECK, HL], [NECK, HR], [HEAD, SL, 0.35], [HEAD, SR, 0.35], [SL, EL], [SR, ER], [EL, WL], [ER, WR], [HL, KL], [HR, KR], [KL, AL], [KR, AR]];
// Joints only bend so far: these pairs may not come closer than this.
const apart = [[SL, WL, 0.25], [SR, WR, 0.25], [HL, AL, 0.36], [HR, AR, 0.36], [KL, KR, 0.16], [AL, AR, 0.15], [WL, WR, 0.13], [HEAD, WL, 0.2], [HEAD, WR, 0.2], [HEAD, KL, 0.3], [HEAD, KR, 0.3], [EL, HL, 0.16], [ER, HR, 0.16], [EL, ER, 0.34], [SL, KL, 0.3], [SR, KR, 0.3], [HEAD, HL, 0.58], [HEAD, HR, 0.58], [WL, HR, 0.16], [WR, HL, 0.16], [HL, KR, 0.3], [HR, KL, 0.3]];
const painted = { [HEAD]: 0, [NOSE]: 0, [WL]: 1, [WR]: 1, [EL]: 1, [ER]: 1, [KL]: 2, [KR]: 2, [AL]: 2, [AR]: 2, [HL]: 3, [HR]: 3, [SL]: 3, [SR]: 3 };

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mid = (a, b, t = 0.5) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
/** A turn whose "up" is y and whose front is as close to z as possible. */
function facing(y, z) { const k = dot(z, y); let f = [z[0] - y[0] * k, z[1] - y[1] * k, z[2] - y[2] * k]; if (Math.hypot(...f) < 0.05) f = cross(y, [y[1], y[2], y[0]]); f = unit(f); return [...cross(f, y), ...y, ...f]; }
const move = (m, p, s, o) => [o[0] + s * (m[0] * p[0] + m[3] * p[1] + m[6] * p[2]), o[1] + s * (m[1] * p[0] + m[4] * p[1] + m[7] * p[2]), o[2] + s * (m[2] * p[0] + m[5] * p[1] + m[8] * p[2])];

function build(gl, vertex, fragment) {
  const p = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(p, shader);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'shader failed');
  const at = {};
  for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i += 1) { const { name } = gl.getActiveUniform(p, i); at[name.replace('[0]', '')] = gl.getUniformLocation(p, name); }
  return { p, at };
}

/**
 * options.stage   element the pointer moves over
 * options.paper   page color as [r, g, b], 0 to 1
 * options.paints  four colors for the marks it leaves
 * options.start   'throw' (flies in), 'hang' (from a cable) or 'sit' (on a ledge, legs over the edge)
 * options.tall    height of the dummy as a part of the canvas
 * options.spot    where it hangs, sits or aims for
 * options.floor   how far above the bottom of the canvas the ground is, in pixels
 * options.ledge   for 'sit': how far down the canvas the ledge is, in pixels
 * Gives back null when the browser has no fast WebGL 2.
 * options.onHit   ({ x, y, speed, dx, dy }) when it hits the page, in pixels inside the canvas
 */
export function createDummy(canvas, { stage, paper, paints, start = 'throw', calm = false, tall = () => 0.5, spot = () => ({}), ledge = () => 0, floor = () => 0, onHit = () => {} }) {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true, failIfMajorPerformanceCaveat: true });
  if (!gl) return null;
  // Some browsers draw this without a graphics card anyway, a few frames a second.
  const card = gl.getExtension('WEBGL_debug_renderer_info');
  if (card && /swiftshader|llvmpipe|software|basic render/i.test(gl.getParameter(card.UNMASKED_RENDERER_WEBGL))) return null;
  const body = build(gl, VERTEX, BODY), cast = build(gl, FLAT, CAST), mark = build(gl, FLAT, PAINT), depth = build(gl, VERTEX, DEPTH);

  const meshes = {};
  for (const [name, { data, index }] of Object.entries(shapes)) {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
    meshes[name] = { vao, count: index.length };
  }
  const quad = gl.createVertexArray();
  gl.bindVertexArray(quad);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const MAP = 1024;
  gl.activeTexture(gl.TEXTURE0);
  const depths = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, depths);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, MAP, MAP);
  for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
  for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
  const target = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, target);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depths, 0);
  gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  let W = 1, H = 1, S = 200, D = 2000, ground = 800, deep = 200, shelf = 0, edge = 0;
  const pos = rest.map((p) => [...p]), old = rest.map((p) => [...p]);
  const lengths = rods.map(([a, b]) => Math.hypot(...sub(rest[a], rest[b])));
  const spots = [];
  const hand = { point: -1, x: 0, y: 0, over: false };
  const sun = unit([-0.5, -0.72, 0.86]);
  let running = false, visible = true, last = 0, slow = 0, quiet = 0, ratio = 1, average = 16, frames = 0, cable = 0, swing = 0, cooled = 0, clock = 0, seated = false, calmness = 0, rests = 0, dangle = 0, tired = false;
  const gaze = { x: 0, y: 0, on: false };

  const metres = 1.72; // from the soles to the top of the head
  function measure() {
    W = canvas.clientWidth || 1; H = canvas.clientHeight || 1;
    S = (H * tall(W, H)) / metres;
    D = Math.max(H, W * 0.7) * 2.3;
    deep = S * 0.82;
    ground = H - floor(W, H, S) - S * 0.075 - (H / 2) * (deep * 0.5 / D);
    shelf = start === 'sit' ? ledge(W, H, S) : 0; edge = S * 0.3;
    sharpen();
  }
  function sharpen() {
    const dpr = Math.min(devicePixelRatio || 1, 2) * ratio;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  }
  const angle = (p, a) => [p[0] * Math.cos(a) - p[1] * Math.sin(a), p[0] * Math.sin(a) + p[1] * Math.cos(a), p[2]];
  /** Puts the whole figure somewhere, turned by `a` and moving at `v` pixels a second. */
  function set(x, y, z, a, v = [0, 0, 0], spin = 0, pose = rest) {
    pose.forEach((p, i) => {
      const [px, py, pz] = angle([p[0], -(p[1] + 0.4), p[2]], a);
      pos[i] = [x + px * S, y + py * S, z + pz * S];
      old[i] = [pos[i][0] - (v[0] - py * S * spin) * STEP, pos[i][1] - (v[1] + px * S * spin) * STEP, pos[i][2] - v[2] * STEP];
    });
  }

  const STEP = 1 / 120;
  function begin() {
    const s = spot(W, H, S);
    if (start === 'hang') { cable = 1; set(s.x ?? W * 0.7, (s.y ?? H * 0.2) + S * 0.6, deep * 0.55, 0.05, [S * 1.1, 0, 0]); return; }
    if (start === 'sit') { seated = true; set(s.x ?? W * 0.7, shelf - S * 0.21, S * 0.16, 0, [0, 0, 0], 0, sitting); return; }
    // Flies in from the left, feet first, and meets the headline.
    set(-S * 1.1, H * 0.46, deep * 0.9, -1.15, [(s.x ?? W * 0.66) * 1.55 + S * 1.5, -H * 1.02, -deep * 1.3], 2.6);
  }

  const events = [], perch = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  const settleOn = () => { for (const [i, n] of [[HL, 0], [HR, 1]]) perch[n] = [pos[i][0], shelf - radius[i] * S * 0.92, pos[i][2]]; const c = mid(perch[0], perch[1]); perch[2] = [c[0], c[1] - 0.52 * S, c[2]]; };
  function step() {
    const g = S * 8.6 * STEP * STEP, drag = 0.9992;
    for (let i = 0; i < 15; i += 1) {
      const p = pos[i], o = old[i];
      for (let k = 0; k < 3; k += 1) { const v = (p[k] - o[k]) * drag; o[k] = p[k]; p[k] += v; }
      p[1] += g; p[2] -= g * 0.13;
    }
    // Once it has come to rest on the ground, it picks itself up and sits.
    const hips = (pos[HL][0] + pos[HR][0]) / 2, low = Math.max(pos[HL][1], pos[HR][1]) > ground - S * 0.34;
    if (cable || seated || hand.point >= 0 || !low || cooled < 1.9) calmness = 0;
    else {
      if (!calmness) rests = Math.max(Math.min(S * 0.95, W * 0.6), Math.min(W - S * 0.62, W * 0.8, hips));
      calmness = Math.min(1, calmness + STEP * 0.55);
      const k = 0.09 * calmness ** 3;
      resting.forEach((q, i) => {
        const to = [rests + q[0] * S, ground - S * 0.075 + (-0.52 - q[1]) * S, deep * 0.3 + q[2] * S];
        for (let n = 0; n < 3; n += 1) { const d = (to[n] - pos[i][n]) * k; pos[i][n] += d; old[i][n] += d * 0.9 + (pos[i][n] - old[i][n]) * 0.03 * calmness; }
      });
    }
    if (seated) {
      // On the ledge it keeps its back straight and lets its legs swing.
      const kick = Math.max(0, Math.min(1, (dangle - clock) / 2));
      sitting.forEach((q, i) => {
        const sway = i === AL || i === AR ? Math.sin(clock * 2.6 + (i === AL ? 0 : 2.4)) * 0.17 * kick : 0;
        const to = [perch[2][0] + q[0] * S, perch[2][1] - q[1] * S - Math.abs(sway) * 0.2 * S, perch[2][2] + (q[2] + sway) * S];
        for (let n = 0; n < 3; n += 1) { const d = (to[n] - pos[i][n]) * 0.035; pos[i][n] += d; old[i][n] += d * 0.75; }
      });
    }
    if (seated) for (const [i, n] of [[HL, 0], [HR, 1]]) for (let k = 0; k < 3; k += 1) { pos[i][k] = perch[n][k]; old[i][k] = perch[n][k]; }
    if (cable && swing) { for (const i of [HL, HR, KL, KR, AL, AR]) pos[i][0] += swing * STEP * STEP * S; swing *= 0.985; }
    if (hand.point >= 0) {
      const p = pos[hand.point], k = 0.3;
      const f = (D - p[2]) / D; // the pointer is on the glass, the dummy behind it
      p[0] += ((hand.x - W / 2) * f + W / 2 - p[0]) * k; p[1] += ((hand.y - H / 2) * f + H / 2 - p[1]) * k; p[2] += (deep * 0.62 - p[2]) * 0.12;
    }
    if (cable) {
      const s = spot(W, H, S), p = pos[NECK], from = [s.x ?? W * 0.7, -H * 0.3, deep * 0.55], d = sub(p, from), l = Math.hypot(...d), long = (s.y ?? H * 0.2) + H * 0.3 + S * 0.2;
      if (l > long) for (let k = 0; k < 3; k += 1) p[k] = from[k] + (d[k] / l) * long;
    }
    // Dummies have stiff joints: knees and elbows drift back to a slight bend the right way.
    const up = unit(sub(mid(pos[SL], pos[SR]), mid(pos[HL], pos[HR]))), front = unit(cross(up, unit(sub(pos[SR], pos[SL]))));
    for (const [a, b, c, way] of [[HL, KL, AL, 1], [HR, KR, AR, 1], [SL, EL, WL, -1], [SR, ER, WR, -1]]) {
      const m = mid(pos[a], pos[c]), out = dot(sub(pos[b], m), front) * way;
      if (calmness > 0.3) break; // it knows how to sit
      const push = (0.035 * S - out) * (out < 0 ? 0.06 : 0.006);
      for (let k = 0; k < 3; k += 1) { pos[b][k] += front[k] * way * push; pos[c][k] -= front[k] * way * push * 0.5; }
    }
    // Upright, it keeps an eye on the pointer.
    const at = pos[HEAD], look = gaze.on && (seated || cable || calmness > 0.8) && hand.point < 0 ? unit([(gaze.x - at[0]) / S, (gaze.y - at[1]) / S, 1.1 + front[2]]) : front;
    for (let k = 0; k < 3; k += 1) { const aim = pos[HEAD][k] + look[k] * 0.13 * S; pos[NOSE][k] += (aim - pos[NOSE][k]) * 0.05; }

    for (let turn = 0; turn < 10; turn += 1) {
      rods.forEach(([a, b, soft = 1], n) => join(a, b, lengths[n] * S, soft, false));
      if (calmness < 0.3) for (const [a, b, l] of apart) join(a, b, l * S, 0.5, true);
      if (turn % 3 === 0) contain();
    }
    contain(true);
  }
  function join(a, b, length, soft, onlyApart) {
    const p = pos[a], q = pos[b], x = q[0] - p[0], y = q[1] - p[1], z = q[2] - p[2], l = Math.sqrt(x * x + y * y + z * z) || 0.001;
    if (onlyApart && l > length) return;
    const wa = weight[a], wb = weight[b], k = ((l - length) / l) * soft / (wa + wb);
    p[0] += x * k * wa; p[1] += y * k * wa; p[2] += z * k * wa;
    q[0] -= x * k * wb; q[1] -= y * k * wb; q[2] -= z * k * wb;
  }
  function contain(final = false) {
    for (let i = 0; i < 15; i += 1) {
      const p = pos[i], o = old[i], r = radius[i] * S;
      const limit = (axis, edge, side, bounce, grip) => {
        if ((p[axis] - edge) * side >= 0) return;
        const v = (p[axis] - o[axis]) / STEP;
        if (final || Math.abs(v) > S * 0.9) {
          if (Math.abs(v) > S * 1.1 && axis !== 0) events.push([i, axis, Math.hypot(p[0] - o[0], p[1] - o[1], p[2] - o[2]) / STEP / S, (p[0] - o[0]) / STEP / S, (p[1] - o[1]) / STEP / S]);
          for (let k = 0; k < 3; k += 1) if (k !== axis) o[k] += (p[k] - o[k]) * grip;
          o[axis] = edge + (p[axis] - o[axis]) * bounce; p[axis] = edge;
        } else p[axis] = edge;
      };
      limit(2, r, 1, 0.34, 0.03);
      limit(2, deep, -1, 0.2, 0.01);
      if (shelf && p[2] < edge && o[1] < shelf + r * 0.5) limit(1, shelf - r, -1, 0.15, 0.2);
      if (!cable || hand.point >= 0) limit(1, ground - r, -1, 0.22, 0.16);
      else limit(1, ground + H, -1, 0, 0);
      if (cooled > 0.8 || start !== 'throw') { limit(0, r, 1, 0.45, 0.04); }
      limit(0, W - r, -1, 0.45, 0.04);
      limit(1, -H * 0.8, 1, 0.2, 0);
    }
  }

  function report() {
    if (!events.length) return;
    let hardest = null;
    for (const e of events) if (!hardest || e[2] > hardest[2]) hardest = e;
    const [i, axis, speed, dx, dy] = hardest;
    events.length = 0;
    if (axis === 2 && speed > 2.4 && clock - (report.at || -1) > 0.09) {
      report.at = clock;
      onHit({ x: pos[i][0], y: pos[i][1], speed, dx, dy });
      const l = Math.hypot(dx, dy) || 1;
      if (speed > 3) {
        spots.push({ x: pos[i][0], y: pos[i][1], r: S * (0.06 + Math.min(speed, 9) * 0.009), dx: dx / l, dy: dy / l, pull: Math.min(l / 6, 1), seed: Math.random() * 90, tint: paints[painted[i] ?? 0], age: 0 });
        if (spots.length > 9) spots.shift();
      }
      // The high-speed camera: hard hits play in slow motion.
      if (speed > 5 && !calm && slow <= 0 && clock > (report.next || 0)) { slow = 0.42; report.next = clock + 1.6; }
    }
  }

  function rope() {
    const s = spot(W, H, S), from = [s.x ?? W * 0.7, -H * 0.3, deep * 0.55], to = mid(pos[NECK], pos[HEAD], -0.05), up = unit(sub(from, to)), m = facing(up, [0, 0, 1]), half = Math.hypot(...sub(from, to)) / 2, thin = Math.max(1.6, S * 0.009);
    return { mesh: 'rope', turn: m.map((v, i) => v * (i > 2 && i < 6 ? half : thin)), at: mid(from, to), tint: RUBBER, size: 1 };
  }
  function parts() {
    const list = cable ? [rope()] : [];
    const add = (mesh, turn, at, tint = VINYL, more = {}) => list.push({ mesh, turn, at, tint, size: S, ...more });
    const ball = (at, r, turn) => add('ball', turn, at, RUBBER, { size: S * r, gloss: 0.55 });
    const top = mid(pos[SL], pos[SR]), low = mid(pos[HL], pos[HR]);
    const up = unit(sub(top, low)), front = unit(cross(up, unit(sub(pos[SR], pos[SL]))));
    const trunk = facing(up, front);
    add('chest', trunk, move(trunk, [0, -0.128, 0], S, top), VINYL, { marks: [[0, 0.035, 0.12, 0.052]], faces: [[0, 0, 1]] });
    add('belly', trunk, mid(top, low, 0.7), RUBBER, { gloss: 0.4 });
    add('pelvis', trunk, move(trunk, [0, 0.0, 0], S, low));
    const nod = unit(sub(pos[HEAD], pos[NECK])), look = unit(sub(pos[NOSE], pos[HEAD]));
    const skull = facing(unit(sub(nod, look.map((v) => v * dot(nod, look) * 0.0))), look);
    add('neck', skull, mid(pos[NECK], pos[HEAD], 0.3), RUBBER, { gloss: 0.4 });
    add('head', skull, pos[HEAD], VINYL, { marks: [[0.09, 0.015, -0.012, 0.042], [-0.09, 0.015, -0.012, 0.042]], faces: [[1, 0, 0], [-1, 0, 0]] });
    for (const [s, e, w, h, k, a, side] of [[SL, EL, WL, HL, KL, AL, -1], [SR, ER, WR, HR, KR, AR, 1]]) {
      const arm = facing(unit(sub(pos[s], pos[e])), front), fore = facing(unit(sub(pos[e], pos[w])), front);
      ball(pos[s], 0.062, trunk);
      add('upperArm', arm, mid(pos[s], pos[e], 0.53), VINYL, { marks: [[side * 0.05, 0.045, 0, 0.03]], faces: [[side, 0, 0]] });
      ball(pos[e], 0.044, arm);
      add('foreArm', fore, mid(pos[e], pos[w], 0.43));
      ball(move(fore, [0, 0.045, 0], S, pos[w]), 0.029, fore);
      add('hand', fore, move(fore, [0, -0.032, 0], S, pos[w]));
      const thumb = facing(unit(move(fore, [side * 0.45, 0.8, 0.1], 1, [0, 0, 0])), front);
      add('thumb', thumb, move(fore, [-side * 0.045, -0.012, 0.012], S, pos[w]));
      const thigh = facing(unit(sub(pos[h], pos[k])), front), shin = facing(unit(sub(pos[k], pos[a])), front);
      ball(pos[h], 0.072, trunk);
      add('thigh', thigh, mid(pos[h], pos[k], 0.52), VINYL, { marks: [[side * 0.075, 0.02, 0, 0.04]], faces: [[side, 0, 0]] });
      ball(move(thigh, [0, 0, 0.006], S, pos[k]), 0.061, thigh);
      add('shin', shin, mid(pos[k], pos[a], 0.5));
      ball(pos[a], 0.038, shin);
      add('shoe', shin, move(shin, [0, -0.045, 0.045], S, pos[a]), RUBBER, { gloss: 0.8 });
    }
    return list;
  }

  function draw() {
    const list = parts();
    const c = mid(pos[NECK], mid(pos[HL], pos[HR]), 0.7), reach = S * 1.75;
    // The light looks along `sun`; the map covers the dummy and where its shadow falls.
    const side = unit(cross([0, 1, 0], sun)), over = cross(sun, side), far = reach * 2.2;
    const m = (v, k) => v.map((n) => n / k);
    const [a, b, d] = [m(side, reach), m(over, reach), m(sun, -far)];
    const middle = [c[0], c[1], c[2] * 0.6];
    const light = [a[0], b[0], d[0], 0, a[1], b[1], d[1], 0, a[2], b[2], d[2], 0, -dot(a, middle), -dot(b, middle), -dot(d, middle), 1];
    const near = D * 0.3, end = D * 1.4, zz = -(end + near) / (end - near), zw = (-2 * end * near) / (end - near);
    // x and y in pixels, y pointing down; depth measured from the eye at distance D.
    const view = [2 * D / W, 0, 0, 0, 0, -2 * D / H, 0, 0, 0, 0, -zz * -1, -1, -D, D, zz * -D + zw, D];

    const shape = (prog, p) => { gl.uniformMatrix3fv(prog.at.turn, false, p.turn); gl.uniform3fv(prog.at.at, p.at); gl.uniform1f(prog.at.size, p.size); gl.bindVertexArray(meshes[p.mesh].vao); };
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.viewport(0, 0, MAP, MAP);
    gl.disable(gl.BLEND);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(depth.p);
    gl.uniformMatrix4fv(depth.at.view, false, light);
    gl.uniformMatrix4fv(depth.at.light, false, light);
    for (const p of list) { shape(depth, p); gl.drawElements(gl.TRIANGLES, meshes[p.mesh].count, gl.UNSIGNED_SHORT, 0); }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.depthMask(false);
    gl.bindVertexArray(quad);
    const common = (prog) => { gl.useProgram(prog.p); gl.uniformMatrix4fv(prog.at.view, false, view); gl.uniformMatrix4fv(prog.at.light, false, light); gl.uniform1f(prog.at.texel, 1 / MAP); gl.uniform1f(prog.at.span, 1); };
    if (spots.length) {
      common(mark);
      gl.uniform2f(mark.at.plane, 0, 0);
      for (const s of spots) {
        const e = s.r * 5;
        gl.uniform4f(mark.at.box, s.x - e, s.y - e, s.x + e, s.y + e);
        gl.uniform4f(mark.at.spot, s.x, s.y, s.r, Math.min(1, Math.max(0, (14 - s.age) / 2)));
        gl.uniform4f(mark.at.smear, s.dx, s.dy, s.pull, s.seed);
        gl.uniform3fv(mark.at.tint, s.tint);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
    }
    common(cast);
    const w = reach * 1.7;
    gl.uniform2f(cast.at.plane, 0, 0);
    gl.uniform1f(cast.at.strength, 0.42);
    gl.uniform4f(cast.at.box, c[0] - w, c[1] - w, c[0] + w, cable || (shelf && c[1] < shelf) ? c[1] + w : Math.min(c[1] + w, ground));
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    if (!cable) {
      const upon = shelf && c[1] < shelf ? shelf : ground;
      gl.uniform2f(cast.at.plane, 1, upon);
      gl.uniform4f(cast.at.box, c[0] - w, 0, c[0] + w, upon === shelf ? edge : deep * 2.2);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    gl.depthMask(true);
    common(body);
    gl.uniform3fv(body.at.paper, paper); gl.uniform3fv(body.at.sun, sun); gl.uniform3f(body.at.eye, W / 2, H / 2, D);
    for (const p of list) {
      shape(body, p);
      gl.uniform3fv(body.at.tint, p.tint);
      gl.uniform1f(body.at.gloss, p.gloss || 0);
      gl.uniform4fv(body.at.marks, [0, 1].flatMap((i) => p.marks?.[i] || [0, 0, 0, 0]));
      gl.uniform3fv(body.at.faces, [0, 1].flatMap((i) => p.faces?.[i] || [1, 0, 0]));
      gl.drawElements(gl.TRIANGLES, meshes[p.mesh].count, gl.UNSIGNED_SHORT, 0);
    }
  }

  let rest0 = 0;
  function advance(dt) {
    rest0 += dt;
    while (rest0 >= STEP) { rest0 -= STEP; clock += STEP; cooled += STEP; step(); report(); }
    let speed = 0;
    for (let i = 0; i < 15; i += 1) speed += Math.abs(pos[i][0] - old[i][0]) + Math.abs(pos[i][1] - old[i][1]) + Math.abs(pos[i][2] - old[i][2]);
    quiet = speed / 15 / STEP / S < 0.05 && hand.point < 0 ? quiet + dt : 0;
  }
  function frame(now) {
    if (!visible) { running = false; return; }
    const gap = Math.min(now - last, 100), dt = Math.min(Math.max(gap / 1000, 0.002), 0.05);
    last = now;
    // On a slow device, draw fewer pixels instead of dropping frames.
    average += (gap - average) * 0.08; frames += 1;
    if (frames > 20 && average > 26 && ratio > 0.45) { ratio *= 0.75; frames = 0; average = 16; sharpen(); }
    // Still too slow at the lowest size: skip to the end of the scene and leave it there.
    else if (frames > 25 && average > 60) { tired = true; running = false; settle(); return; }
    if (slow > 0) slow -= dt;
    advance(dt * (slow > 0 ? 0.14 : 1));
    for (const s of spots) s.age += dt;
    while (spots.length && spots[0].age > 14) spots.shift();
    draw();
    if (quiet > 0.6 && !spots.length) { running = false; return; } // asleep until someone touches it
    requestAnimationFrame(frame);
  }
  function wake() {
    if (running || !visible || calm || tired) return;
    running = true; quiet = 0; dangle = clock + 9; last = performance.now();
    requestAnimationFrame(frame);
  }

  const where = (e) => { const box = canvas.getBoundingClientRect(); return [e.clientX - box.left, e.clientY - box.top]; };
  /** The point of the dummy under the pointer, or -1. */
  function under(x, y) {
    let best = -1, least = Infinity;
    const test = (p, i, r) => { const f = D / (D - p[2]), d = Math.hypot((p[0] - W / 2) * f + W / 2 - x, (p[1] - H / 2) * f + H / 2 - y) - r * S; if (d < 12 && d < least) { least = d; best = i; } };
    pos.forEach((p, i) => i !== NOSE && test(p, i, radius[i] * 1.15));
    for (const [a, b] of rods) test(mid(pos[a], pos[b]), a === NECK ? b : a, 0.08);
    test(mid(mid(pos[SL], pos[SR]), mid(pos[HL], pos[HR])), NECK, 0.19);
    return best;
  }
  const busy = (e) => e.target.closest('a, button, input, textarea, [data-edit]');
  const listeners = new AbortController(), on = (name, fn, more = {}) => stage.addEventListener(name, fn, { signal: listeners.signal, ...more });
  if (!calm) {
    on('pointermove', (e) => {
      const [x, y] = where(e);
      if (hand.point >= 0) { hand.x = x; hand.y = y; wake(); return; }
      if (e.pointerType !== 'touch') { gaze.x = x; gaze.y = y; gaze.on = true; if (seated || cable || calmness > 0.8) wake(); }
      const over = e.pointerType !== 'touch' && !busy(e) && under(x, y) >= 0;
      if (over !== hand.over) { hand.over = over; stage.classList.toggle('can-grab', over); }
    });
    on('pointerdown', (e) => {
      if (e.button || busy(e)) return;
      const [x, y] = where(e), point = under(x, y);
      if (point < 0) return;
      e.preventDefault();
      Object.assign(hand, { point, x, y, id: e.pointerId });
      seated = false; calmness = 0;
      stage.setPointerCapture(e.pointerId);
      stage.classList.add('is-grabbing');
      stage.dispatchEvent(new CustomEvent('grab'));
      wake();
    });
    const drop = (e) => {
      if (hand.point < 0 || e.pointerId !== hand.id) return;
      // A real throw goes towards the page, not along it.
      const v = Math.hypot(pos[hand.point][0] - old[hand.point][0], pos[hand.point][1] - old[hand.point][1]);
      if (v / STEP / S > 1.5) for (let i = 0; i < 15; i += 1) old[i][2] += v * 0.5;
      hand.point = -1;
      stage.classList.remove('is-grabbing');
    };
    on('pointerup', drop); on('pointercancel', drop);
    // Only a finger that starts on the dummy moves it; anywhere else the page scrolls.
    on('touchstart', (e) => { if (e.touches.length === 1 && !busy(e) && under(...where(e.touches[0])) >= 0) e.preventDefault(); }, { passive: false });
    on('touchmove', (e) => { if (hand.point >= 0) e.preventDefault(); }, { passive: false });
  }

  function settle() { for (let i = 0; i < 900; i += 1) { clock += STEP; cooled += STEP; step(); } events.length = 0; spots.length = 0; draw(); }
  let size = '';
  const resized = new ResizeObserver(() => {
    const [w, h, s] = [W, H, S];
    if (`${canvas.clientWidth} ${canvas.clientHeight}` === size) return;
    size = `${canvas.clientWidth} ${canvas.clientHeight}`;
    measure();
    if (!w || w === 1) return;
    if (seated || cable) { begin(); if (seated) settleOn(); if (calm) settle(); else wake(); return; }
    // Keep the pose, moved to the same place in the new window.
    const c = mid(pos[NECK], pos[HL]), n = [c[0] / w * W, H - Math.max((h - c[1]) / s * S, S * 0.2), c[2] / s * S];
    pos.forEach((p, i) => { for (let k = 0; k < 3; k += 1) { p[k] = n[k] + (p[k] - c[k]) / s * S; old[i][k] = p[k]; } });
    if (calm) settle(); else wake();
  });
  const seen = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; if (visible) wake(); });

  measure();
  size = `${canvas.clientWidth} ${canvas.clientHeight}`;
  begin();
  if (seated) settleOn();
  if (calm) settle();
  resized.observe(canvas); seen.observe(canvas);
  wake();
  return {
    push(amount) { swing = Math.max(-26, Math.min(26, swing + amount)); wake(); },
    throwAgain() { cooled = 0; calmness = 0; begin(); if (seated) settleOn(); wake(); },
    advanceFor(seconds) { for (let t = 0; t < seconds; t += STEP) advance(STEP); draw(); },
    destroy() { visible = false; listeners.abort(); resized.disconnect(); seen.disconnect(); gl.getExtension('WEBGL_lose_context')?.loseContext(); },
  };
}
