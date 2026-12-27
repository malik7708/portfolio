// A plain brick wall. The word on it has no colour of its own: its bricks stand out
// a little, and light does the rest. The pointer carries the lamp, so shadows follow it.
// Clicking knocks bricks loose; they settle back. Plain WebGL2, no library.

const VERTEX = `#version 300 es
layout(location=0) in vec3 corner;
layout(location=1) in vec3 offset;
layout(location=2) in vec3 turn;
layout(location=3) in vec2 look; // x: brick red, y: shade
uniform mat4 view;
uniform vec3 halfSize;
out vec3 vLocal; out vec3 vWorld; out vec2 vLook; flat out mat3 vTurn;
mat3 rotation(vec3 a) {
  vec3 s = sin(a), c = cos(a);
  return mat3(c.z, s.z, 0., -s.z, c.z, 0., 0., 0., 1.)
       * mat3(c.y, 0., -s.y, 0., 1., 0., s.y, 0., c.y)
       * mat3(1., 0., 0., 0., c.x, s.x, 0., -s.x, c.x);
}
void main() {
  vTurn = rotation(turn);
  vLocal = corner * halfSize;
  vWorld = vTurn * vLocal + offset;
  vLook = look;
  gl_Position = view * vec4(vWorld, 1.);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec3 vLocal; in vec3 vWorld; in vec2 vLook; flat in mat3 vTurn;
uniform vec3 halfSize; uniform vec3 lamp; uniform vec2 wall; uniform float night; uniform float relief; uniform float reach;
uniform sampler2D heights;
out vec4 color;

// How much of the lamp is blocked on its way to this point.
float shade(vec3 p) {
  float tallest = halfSize.z + relief + .1;
  if (p.z > tallest - .3) return 0.;
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
  float blocked = 0.;
  for (int i = 0; i < 9; i++) {
    float t = (float(i) + jitter) / 9.;
    float z = mix(p.z + .06, tallest, t);
    vec2 at = p.xy + (lamp.xy - p.xy) * (z - p.z) / (lamp.z - p.z);
    float top = halfSize.z + texture(heights, vec2(at.x / wall.x + .5, .5 - at.y / wall.y)).r * relief;
    blocked = max(blocked, smoothstep(0., .55, top - z) * (1. - t * .45));
  }
  return blocked;
}
void main() {
  // Rounded edges: the normal bends as it nears an edge of the box.
  vec3 inner = halfSize - .13;
  vec3 normal = normalize(vTurn * normalize(vLocal - clamp(vLocal, -inner, inner)));
  vec3 toLamp = lamp - vWorld;
  float far = length(toLamp);
  float facing = max(dot(normal, toLamp / far), 0.);
  float shadow = shade(vWorld);
  float lit = facing * (1. - shadow);

  vec3 paint = mix(vec3(.94, .945, .95), vec3(.76, .2, .1), vLook.x) * vLook.y;
  float deep = smoothstep(-2.6, .5, vWorld.z);
  // Day: soft light everywhere, the lamp adds shape. Night: only the lamp.
  float raised = smoothstep(halfSize.z + .4, halfSize.z + relief, vWorld.z);
  float day = (.63 + .1 * normal.y + .36 * sqrt(facing) * (1. - .8 * shadow) * mix(.9, 1., exp(-far / wall.x)) + .06 * raised) * mix(.8, 1., deep);
  float torch = lit * 1.7 * exp(-pow(far / reach, 2.) * .55) + .035 * deep;
  vec3 warm = mix(vec3(1.), vec3(1., .9, .76), night);
  color = vec4(paint * mix(min(day, 1.06), torch + vLook.x * .4, night) * warm, 1.);
}`;

const HALF = [0.965, 0.465, 0.75];
const FIELD = 8; // floats per brick sent to the GPU: offset, turn, look

function cube() {
  const out = [];
  for (let axis = 0; axis < 3; axis += 1) {
    for (const side of [-1, 1]) {
      const at = (u, v) => { const p = [0, 0, 0]; p[axis] = side; p[(axis + 1) % 3] = u; p[(axis + 2) % 3] = v; return p; };
      const quad = [at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)];
      for (const i of side > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) out.push(...quad[i]);
    }
  }
  return new Float32Array(out);
}

function program(gl) {
  const p = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(p, shader);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'shader failed');
  return p;
}

/** Draws the word flat, then answers how much of any one brick it covers (0 to 1). */
function wordMask(word, family, cols, rows, area) {
  const s = 6; // pixels per wall unit
  const canvas = document.createElement('canvas');
  canvas.width = cols * 2 * s;
  canvas.height = rows * s;
  const c = canvas.getContext('2d', { willReadFrequently: true });
  c.font = `500 200px ${family}`;
  c.textAlign = 'left';
  c.direction = 'ltr';
  const m = c.measureText(word);
  const w = m.actualBoundingBoxLeft + m.actualBoundingBoxRight, h = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
  const scale = Math.min((canvas.width * area.w) / w, (canvas.height * area.h) / h);
  c.setTransform(scale, 0, 0, scale, canvas.width * area.x - (w * scale) / 2, canvas.height * area.y - (h * scale) / 2);
  c.fillText(word, m.actualBoundingBoxLeft, m.actualBoundingBoxAscent);
  const pixels = c.getImageData(0, 0, canvas.width, canvas.height).data;
  return (left, row) => {
    let sum = 0;
    for (let y = 0; y < s; y += 1) for (let x = 0; x < 2 * s; x += 1) {
      const px = Math.round(left * s) + x, py = row * s + y;
      if (px >= 0 && py >= 0 && px < canvas.width && py < canvas.height) sum += pixels[(py * canvas.width + px) * 4 + 3];
    }
    return sum / (255 * 2 * s * s);
  };
}

const RELIEF = 3.4;

export function createWall(canvas, { word, family, dark = false, calm = false }) {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
  if (!gl) return null;

  const prog = program(gl);
  gl.useProgram(prog);
  const at = Object.fromEntries(['view', 'halfSize', 'lamp', 'wall', 'night', 'relief', 'reach', 'heights'].map((n) => [n, gl.getUniformLocation(prog, n)]));
  gl.uniform3fv(at.halfSize, HALF);
  gl.uniform1f(at.relief, RELIEF);
  gl.uniform1i(at.heights, 0);
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.CULL_FACE);

  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, cube(), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  for (const [i, size, from] of [[1, 3, 0], [2, 3, 12], [3, 2, 24]]) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, size, gl.FLOAT, false, FIELD * 4, from);
    gl.vertexAttribDivisor(i, 1);
  }

  let count = 0, cols = 0, rows = 0, W = 1, H = 1, distance = 1;
  let home, pos, vel, turn, spin, free, wait, fuse, data, shadowMap, area, redAt;
  const pointer = { x: 0, y: 0, on: false };
  const lamp = { x: 0, y: 0 };
  let night = dark ? 1 : 0, nightGoal = night, scrolled = 0;
  let running = false, visible = true, last = 0, built = false;
  let quality = 1, average = 16, frames = 0;

  function sharpen(box, detail = quality) {
    const ratio = Math.min(devicePixelRatio || 1, 1.75) * detail;
    canvas.width = Math.round(box.width * ratio);
    canvas.height = Math.round(box.height * ratio);
    gl.viewport(0, 0, canvas.width, canvas.height);
  }

  // On a slow device, draw fewer pixels instead of dropping frames.
  function adapt(gap) {
    average += (gap - average) * 0.1;
    frames += 1;
    if (frames < 15 || average < 30 || quality < 0.6) return;
    quality *= 0.75; frames = 0; average = 16;
    sharpen(canvas.getBoundingClientRect());
  }

  function layout() {
    const box = canvas.getBoundingClientRect();
    if (!box.width || !box.height) return;
    sharpen(box);
    const narrow = box.width < 700;
    cols = narrow ? 28 : Math.round(Math.min(72, Math.max(46, box.width / 23)));
    W = cols * 2;
    H = (W * box.height) / box.width;
    rows = Math.ceil(H) + 1;
    distance = H / 2 / Math.tan(0.2);
    area = narrow ? { x: 0.52, y: 0.36, w: 0.74, h: 0.5 } : { x: 0.7, y: 0.46, w: 0.5, h: 0.76 };
    const covered = wordMask(word, family, cols, rows, area);

    count = (cols + 1) * rows;
    [home, pos, vel, turn, spin] = Array.from({ length: 5 }, () => new Float32Array(count * 3));
    free = new Float32Array(count); wait = new Float32Array(count); fuse = new Float32Array(count);
    data = new Float32Array(count * FIELD);
    shadowMap = new Uint8Array(W * rows);
    // The one red brick: on plain wall, left of the word.
    const redRow = Math.round(rows * (narrow ? 0.53 : 0.5)), redCol = Math.round(cols * (narrow ? 0.16 : 0.36));
    let i = 0;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c <= cols; c += 1, i += 1) {
        const left = c * 2 - (r % 2); // every other row shifts by half a brick
        const cover = covered(left, r);
        home[i * 3] = left + 1 - W / 2;
        home[i * 3 + 1] = H / 2 - r - 0.5;
        home[i * 3 + 2] = Math.min(1, Math.max(0, (cover - 0.12) / 0.6)) * RELIEF; // bricks on the edge stand out part-way
        const red = r === redRow && c === redCol;
        data[i * FIELD + 6] = red ? 1 : 0;
        data[i * FIELD + 7] = red ? 1 : 0.985 + Math.random() * 0.03;
        if (red) { home[i * 3 + 2] = 0.5; redAt = i * 3; }
      }
    }
    pos.set(home);
    if (!built && !calm) {
      // First view: a bare wall. The word pushes out from right to left, the way it is written.
      for (let b = 0; b < count; b += 1) {
        if (home[b * 3 + 2] <= 0) continue;
        pos[b * 3 + 2] = 0;
        wait[b] = 0.25 + (0.5 - home[b * 3] / W) * 1.9 + Math.random() * 0.12;
      }
    }
    if (!built) { const l = resting(); lamp.x = l.x; lamp.y = l.y; }
    built = true;
    wake();
  }

  // Where the lamp hangs when nobody holds it. It swings across as the page scrolls.
  // At night it lights the word instead, for screens without a pointer.
  const resting = () => ({
    x: W * ((-0.34 + scrolled * 1.1) * (1 - night) + (area.x - 0.56 + scrolled * 0.5) * night),
    y: H * (0.62 * (1 - night) + (0.6 - area.y) * night),
  });

  function step(dt) {
    let busy = false;
    for (let b = 0, i = 0; b < count; b += 1, i += 3) {
      if (wait[b] > 0) { wait[b] -= dt; busy = true; continue; }
      if (fuse[b] > 0) {
        fuse[b] -= dt; busy = true;
        if (fuse[b] > 0) continue;
        // Bricks come back row by row from the bottom, the way a wall is built.
        const height = (home[i + 1] + H / 2) / H;
        vel[i] = (Math.random() - 0.5) * 16; vel[i + 1] = Math.random() * 12; vel[i + 2] = 6 + Math.random() * 22;
        for (let k = i; k < i + 3; k += 1) spin[k] = (Math.random() - 0.5) * 11;
        free[b] = 2.1 + height * 1.5 + Math.random() * 0.15;
      }
      if (free[b] > 0) {
        free[b] -= dt; busy = true;
        vel[i + 1] -= 70 * dt;
        for (let k = i; k < i + 3; k += 1) { pos[k] += vel[k] * dt; turn[k] += spin[k] * dt; }
        if (pos[i + 1] < -H * 0.5 - 12) { pos[i + 1] = -H * 0.5 - 12; vel[i] = vel[i + 1] = vel[i + 2] = 0; pos[i + 2] = home[i + 2]; pos[i] = home[i]; }
        if (free[b] <= 0) for (let k = i; k < i + 3; k += 1) turn[k] = ((turn[k] + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
        continue;
      }
      let energy = 0;
      for (let k = i; k < i + 3; k += 1) {
        const off = pos[k] - home[k];
        if (off === 0 && vel[k] === 0 && turn[k] === 0) continue;
        vel[k] += (-70 * off - 15 * vel[k]) * dt;
        pos[k] += vel[k] * dt;
        spin[k] += (-90 * turn[k] - 16 * spin[k]) * dt;
        turn[k] += spin[k] * dt;
        energy += Math.abs(vel[k]) + Math.abs(spin[k]) + Math.abs(off) + Math.abs(turn[k]);
      }
      if (energy > 0.02) busy = true;
      else if (energy > 0) for (let k = i; k < i + 3; k += 1) { pos[k] = home[k]; vel[k] = turn[k] = spin[k] = 0; }
    }
    return busy;
  }

  function draw() {
    shadowMap.fill(0);
    for (let b = 0, i = 0, o = 0; b < count; b += 1, i += 3, o += FIELD) {
      data[o] = pos[i]; data[o + 1] = pos[i + 1]; data[o + 2] = pos[i + 2];
      data[o + 3] = turn[i]; data[o + 4] = turn[i + 1]; data[o + 5] = turn[i + 2];
      if (home[i + 2] > 0 && free[b] <= 0 && pos[i + 2] > 0 && Math.abs(pos[i + 1] - home[i + 1]) < 1.5) {
        const r = Math.floor(b / (cols + 1)), left = (b % (cols + 1)) * 2 - (r % 2);
        const h = Math.min(255, (pos[i + 2] / RELIEF) * 255);
        if (left >= 0) shadowMap[r * W + left] = h;
        if (left + 1 < W) shadowMap[r * W + left + 1] = h;
      }
    }
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, W, rows, 0, gl.RED, gl.UNSIGNED_BYTE, shadowMap);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    const f = 1 / Math.tan(0.2), near = 1, far = distance * 2;
    const zz = (far + near) / (near - far), zw = (2 * far * near) / (near - far);
    gl.uniformMatrix4fv(at.view, false, [(f * H) / W, 0, 0, 0, 0, f, 0, 0, 0, 0, zz, -1, 0, 0, -zz * distance + zw, distance]);
    gl.uniform3f(at.lamp, lamp.x, lamp.y, Math.min(Math.max(H, W * 0.5), W * 0.9) * (0.24 - night * 0.06));
    gl.uniform1f(at.reach, Math.max(W * 0.17, H * 0.17)); // how far the torch carries
    gl.uniform2f(at.wall, W, rows);
    gl.uniform1f(at.night, night);
    const gap = 0.72 * (1 - night) + 0.02;
    gl.clearColor(gap, gap, gap, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, count);
  }

  function frame(now) {
    if (!visible) { running = false; return; }
    // A frame's own time can lie slightly before the moment wake() was called.
    const dt = Math.min(Math.max((now - last) / 1000, 0.004), 0.12);
    adapt(Math.min(now - last, 100));
    last = now;
    let busy = false;
    for (let n = Math.ceil(dt / 0.02), i = 0; i < n; i += 1) busy = step(dt / n);
    // By day the lamp hangs up and to the left of the pointer, so the word always has a shadow side.
    const goal = pointer.on ? { x: pointer.x - W * 0.16 * (1 - night), y: pointer.y + H * 0.3 * (1 - night) } : resting();
    const ease = 1 - Math.exp(-dt * 5);
    lamp.x += (goal.x - lamp.x) * ease; lamp.y += (goal.y - lamp.y) * ease;
    if (Math.abs(goal.x - lamp.x) + Math.abs(goal.y - lamp.y) > 0.05) busy = true;
    night += (nightGoal - night) * (1 - Math.exp(-dt * 5));
    if (Math.abs(nightGoal - night) > 0.002) busy = true; else night = nightGoal;
    draw();
    // Nothing is moving: stop until something happens, so an idle page costs nothing.
    if (busy) { requestAnimationFrame(frame); return; }
    running = false;
    if (quality < 1) { sharpen(canvas.getBoundingClientRect(), 1); draw(); }
  }
  function wake() {
    if (running || !visible || !count) return;
    if (quality < 1) sharpen(canvas.getBoundingClientRect());
    running = true; last = performance.now();
    requestAnimationFrame(frame);
  }

  function hit(x, y) {
    const radius = Math.min(11, W * 0.13);
    for (let b = 0, i = 0; b < count; b += 1, i += 3) {
      if (wait[b] > 0 || fuse[b] > 0) continue;
      const dx = pos[i] - x, dy = pos[i + 1] - y, d = Math.hypot(dx, dy) || 0.01;
      if (d > radius) continue;
      const f = 1 - d / radius;
      if (Math.random() > 0.2 + f * 1.4) continue;
      const push = 26 * (0.45 + f * 0.8) * (0.6 + Math.random() * 0.8);
      vel[i] = (dx / d) * push * 0.7; vel[i + 1] = (dy / d) * push * 0.7 + 8; vel[i + 2] = push * (0.5 + Math.random() * 0.9);
      for (let k = i; k < i + 3; k += 1) spin[k] = (Math.random() - 0.5) * 14;
      free[b] = 0.5 + f * 0.45 + Math.random() * 0.3;
    }
    wake();
  }

  // Pull out the red brick and the whole wall follows. Resolves when it stands again.
  function knockDown() {
    for (let b = 0, i = 0; b < count; b += 1, i += 3) {
      wait[b] = 0;
      fuse[b] = 0.02 + (Math.hypot(home[i] - home[redAt], home[i + 1] - home[redAt + 1]) / W) * 0.9 + Math.random() * 0.08;
    }
    wake();
    return new Promise((done) => setTimeout(done, 5200));
  }

  const place = (e) => {
    const box = canvas.getBoundingClientRect();
    return [((e.clientX - box.left) / box.width - 0.5) * W, (0.5 - (e.clientY - box.top) / box.height) * H];
  };
  const hero = canvas.closest('.hero');
  hero.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    [pointer.x, pointer.y] = place(e); pointer.on = true; wake();
  }, { passive: true });
  hero.addEventListener('pointerleave', () => { pointer.on = false; wake(); });
  if (!calm) canvas.addEventListener('click', (e) => { const p = place(e); lamp.x += (p[0] - lamp.x) * 0.4; hit(...p); });

  let resizing;
  let size = [canvas.clientWidth, canvas.clientHeight];
  const resized = new ResizeObserver(() => {
    const now = [canvas.clientWidth, canvas.clientHeight];
    // Phone browsers change the height slightly when the address bar hides; ignore that.
    if (now[0] === size[0] && Math.abs(now[1] - size[1]) < 120) return;
    size = now;
    clearTimeout(resizing);
    resizing = setTimeout(layout, 120);
  });
  resized.observe(canvas);
  const seen = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; if (visible) wake(); });
  seen.observe(canvas);

  layout();
  return {
    destroy() { visible = false; count = 0; clearTimeout(resizing); resized.disconnect(); seen.disconnect(); gl.getExtension('WEBGL_lose_context')?.loseContext(); },
    knockDown,
    lights(on) { nightGoal = on ? 0 : 1; if (calm) night = nightGoal; wake(); },
    scroll(amount) { scrolled = amount; wake(); },
  };
}
