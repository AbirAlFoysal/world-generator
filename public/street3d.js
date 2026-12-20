// street3d.js — on-demand 3D Street View for Seed Atlas.
// Raw WebGL, no dependencies. Everything comes from the live SeedWorld (terrain, biomes, cities, roads, rails, rivers).
// Coordinates: world metres (x east, y south); GL space is camera-relative (floating origin): X = x - camX, Y = h - camH, Z = y - camY.
(function (G) {
  'use strict';
  const SW = G.SeedWorld, CL = SW.CL, USES = SW.USES, WW = SW.W;
  const EH = 5200;                         // elevation unit -> metres
  const CS = 512;                          // chunk size (m)
  const R_VIEW = 4200;                     // load radius (m)
  const OCT = { 8: 13, 16: 12, 32: 11, 64: 10 };
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const hash2 = (i, j, s) => (SW.hash3(i | 0, j | 0, s) >>> 0) / 4294967296;

  // ------------------------------------------------------------------ palette (3D: more saturated than the pale 2D atlas, same biome identities)
  const BIO = [];
  BIO[CL.GRASS] = hex('#8fbb5c'); BIO[CL.FOREST] = hex('#4e8c3f'); BIO[CL.JUNGLE] = hex('#2f8b3e'); BIO[CL.TAIGA] = hex('#4f7a5e');
  BIO[CL.DESERT] = hex('#e3c27c'); BIO[CL.SAVANNA] = hex('#c8b468'); BIO[CL.FARM] = hex('#b8c36a'); BIO[CL.MARSH] = hex('#6f9b80');
  BIO[CL.TUNDRA] = hex('#a9b29c'); BIO[CL.SNOW] = hex('#f3f6fa'); BIO[CL.ROCK] = hex('#8f857a');
  const DRYGRASS = hex('#b3b46a'), MEADOW = hex('#78ad55'), HILL = hex('#a59f72'), MOUNT = hex('#7d746b'), SAND = hex('#e4d5a6'), SEABED = hex('#b8a98a');
  const URBAN = hex('#bdb8b0'), ASPHALT = hex('#5d6065'), ARTERIAL = hex('#55585d'), SIDEWALK = hex('#b9b4ab'), OPENRIVER = hex('#7eae63'), RAILLAND = hex('#a8a39a');
  const WATER = hex('#3f86c6'), RIVER = hex('#4a8fcf');
  const BLOCK = {
    res: '#cfc9bd', suburb: '#9cc07a', downtown: '#c4bfb6', industrial: '#b9b6bf', park: '#6fb35a', plaza: '#cbc2b1', market: '#e2c9a0', school: '#d8c8ae',
    hospital: '#dcc3bf', cemetery: '#86b070', stadium: '#9ccf7f', vacant: '#a8bf86', parking: '#9b9a98', police: '#c3c6d6', fire: '#d9bfb4', cityhall: '#d9cfb9',
    worship: '#d6cbb8', busstation: '#bdbccb', trainstation: '#c2c0cc', playground: '#b7cf8a', kindergarten: '#d8c8ae',
  };
  const ROAD = [   // half width (m), colour, shoulder colour, markings
    { hw: 12, col: hex('#4a4d52'), sh: hex('#8b8578'), mark: true }, { hw: 5.5, col: hex('#54575c'), sh: hex('#958e80'), mark: true },
    { hw: 3.5, col: hex('#5e6166'), sh: hex('#9c9585'), mark: true }, { hw: 2, col: hex('#a48e6a'), sh: null, mark: false }, { hw: 0.8, col: hex('#b39c76'), sh: null, mark: false },
  ];
  const KIND = { NONE: 0, FACADE: 1, WATER: 2, ROAD: 3, RAIL: 4 };

  // ------------------------------------------------------------------ matrices (column-major)
  const M4 = {
    persp(fov, asp, n, f) { const t = 1 / Math.tan(fov / 2), o = new Float32Array(16); o[0] = t / asp; o[5] = t; o[10] = (f + n) / (n - f); o[11] = -1; o[14] = 2 * f * n / (n - f); return o; },
    mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; },
    view(yaw, pitch) {   // camera at origin looking along (sin yaw cos p, sin p, -cos yaw cos p)
      const fx = Math.sin(yaw) * Math.cos(pitch), fy = Math.sin(pitch), fz = -Math.cos(yaw) * Math.cos(pitch);
      let sx = -fz, sz = fx; const sl = Math.hypot(sx, sz) || 1; sx /= sl; sz /= sl;   // right = f x up
      const ux = -sz * fy, uy = sz * fx - sx * fz, uz = sx * fy;                       // up = right x f
      return new Float32Array([sx, ux, -fx, 0, 0, uy, -fy, 0, sz, uz, -fz, 0, 0, 0, 0, 1]);
    },
    model(tx, ty, tz, rotY = 0, rotX = 0) {
      const cy = Math.cos(rotY), sy = Math.sin(rotY), cx = Math.cos(rotX), sx = Math.sin(rotX);
      // R = Ry * Rx
      return new Float32Array([cy, 0, -sy, 0, sy * sx, cx, cy * sx, 0, sy * cx, -sx, cy * cx, 0, tx, ty, tz, 1]);
    },
  };

  // ------------------------------------------------------------------ mesh builder: 32-byte vertices (pos f32x3, normal i8x4, colour u8x4, material u8x4, uv f32x2)
  class MB {
    constructor(cap = 8192) { this.n = 0; this.alloc(cap); }
    alloc(cap) {
      const old = this.u8;
      this.cap = cap; this.buf = new ArrayBuffer(cap * 32);
      this.f = new Float32Array(this.buf); this.u8 = new Uint8Array(this.buf); this.uc = new Uint8ClampedArray(this.buf); this.i8 = new Int8Array(this.buf);
      if (old) this.u8.set(old.subarray(0, this.n * 32));
    }
    v(x, y, z, nx, ny, nz, c, m0, m1, kind, mw, u, w) {
      if (this.n >= this.cap) this.alloc(this.cap * 2);
      const o = this.n * 8, b = this.n * 32;
      this.f[o] = x; this.f[o + 1] = y; this.f[o + 2] = z;
      this.i8[b + 12] = nx * 127; this.i8[b + 13] = ny * 127; this.i8[b + 14] = nz * 127;
      this.uc[b + 16] = c[0]; this.uc[b + 17] = c[1]; this.uc[b + 18] = c[2]; this.u8[b + 19] = 255;   // clamped: bright colours never wrap
      this.u8[b + 20] = m0; this.u8[b + 21] = m1; this.u8[b + 22] = kind; this.u8[b + 23] = mw;
      this.f[o + 6] = u; this.f[o + 7] = w;
      this.n++;
    }
    // flat-shaded triangle; p = [x,y,z] (GL axes), uv optional
    tri(a, b, c, col, kind = 0, mw = 0, ua, ub, uc) {
      const e1x = b[0] - a[0], e1y = b[1] - a[1], e1z = b[2] - a[2], e2x = c[0] - a[0], e2y = c[1] - a[1], e2z = c[2] - a[2];
      let nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
      const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      if (ny < -0.01 || (Math.abs(ny) <= 0.01 && false)) { nx = -nx; ny = -ny; nz = -nz; }
      this.v(a[0], a[1], a[2], nx, ny, nz, col, 0, 0, kind, mw, ua ? ua[0] : 0, ua ? ua[1] : 0);
      this.v(b[0], b[1], b[2], nx, ny, nz, col, 0, 0, kind, mw, ub ? ub[0] : 0, ub ? ub[1] : 0);
      this.v(c[0], c[1], c[2], nx, ny, nz, col, 0, 0, kind, mw, uc ? uc[0] : 0, uc ? uc[1] : 0);
    }
    triC(a, b, c, col, ox, oy, oz) {
      const e1x = b[0] - a[0], e1y = b[1] - a[1], e1z = b[2] - a[2], e2x = c[0] - a[0], e2y = c[1] - a[1], e2z = c[2] - a[2];
      let nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
      const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      if (nx * ((a[0] + b[0] + c[0]) / 3 - ox) + ny * ((a[1] + b[1] + c[1]) / 3 - oy) + nz * ((a[2] + b[2] + c[2]) / 3 - oz) < 0) { nx = -nx; ny = -ny; nz = -nz; }
      for (const p of [a, b, c]) this.v(p[0], p[1], p[2], nx, ny, nz, col, 0, 0, 0, 0, 0, 0);
    }
    quad(a, b, c, d, col, kind, mw, ua, ub, uc, ud) { this.tri(a, b, c, col, kind, mw, ua, ub, uc); this.tri(a, c, d, col, kind, mw, ua, uc, ud); }
    // vertical wall quad with an outward normal (nx, nz); a,b at the bottom, heights y0..y1
    wall(ax, az, bx, bz, y0, y1, col, kind = 0, u0 = 0, base = 0, ocx, ocz) {
      let nx = bz - az, nz = -(bx - ax); const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
      if (ocx !== undefined && ((ax + bx) / 2 - ocx) * nx + ((az + bz) / 2 - ocz) * nz < 0) { nx = -nx; nz = -nz; }   // face outward
      const L = Math.hypot(bx - ax, bz - az), v0 = y0 - base, v1 = y1 - base;
      const P = [[ax, y0, az, u0, v0], [bx, y0, bz, u0 + L, v0], [bx, y1, bz, u0 + L, v1], [ax, y1, az, u0, v1]];
      for (const k of [0, 1, 2, 0, 2, 3]) { const p = P[k]; this.v(p[0], p[1], p[2], nx, 0, nz, col, 0, 0, kind, 0, p[3], p[4]); }
    }
  }

  // ------------------------------------------------------------------ shaders
  const VS = `
attribute vec3 aPos; attribute vec4 aNrm; attribute vec4 aCol; attribute vec4 aMat; attribute vec2 aUV;
uniform mat4 uVP; uniform mat4 uModel; uniform float uPull;
varying vec3 vN; varying vec3 vC; varying vec4 vM; varying vec2 vUV; varying vec3 vRel;
void main() {
  vec4 w = uModel * vec4(aPos, 1.0);
  w.xyz *= 1.0 - uPull;          // scaling about the eye keeps the pixel, only moves the depth closer
  vRel = w.xyz;
  vN = (uModel * vec4(aNrm.xyz, 0.0)).xyz;
  vC = aCol.rgb; vM = aMat; vUV = aUV;
  gl_Position = uVP * w;
}`;
  const FS = `
precision highp float;
varying vec3 vN; varying vec3 vC; varying vec4 vM; varying vec2 vUV; varying vec3 vRel;
uniform vec3 uSun; uniform vec3 uFog; uniform float uFogD;
const float TAU = 6.2831853;
float hash(vec2 c) { return fract(sin(dot(c, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec3 n = normalize(vN);
  vec3 c = vC;
  float farm = vM.x / 255.0, dune = vM.y / 255.0, kind = vM.z, dist = length(vRel);
  float near1 = clamp(1.0 - dist / 140.0, 0.0, 1.0), near2 = clamp(1.0 - dist / 450.0, 0.0, 1.0);   // fine stripes fade out before they alias
  if (kind < 0.5 && farm > 0.01) {            // crop furrows, a different direction and tint for each 64 m field (1024 m periodic: aligned across chunks)
    vec2 cell = mod(floor(vUV / 64.0), 16.0);
    float h = hash(cell);
    float u = h < 0.5 ? vUV.x : vUV.y;
    float fur = 0.5 + 0.5 * sin(u * TAU / 2.0);
    vec3 tint = mix(vec3(0.9, 0.98, 0.82), vec3(1.1, 1.02, 0.86), hash(cell + 7.0));
    c = mix(c, c * tint * (0.95 + 0.1 * mix(0.5, fur, near1)), farm);
  }
  if (kind < 0.5 && dune > 0.01) {            // wind-shaped dune ripples (integer frequencies over 1024 m)
    float ph = TAU * (100.0 * vUV.x + 70.0 * vUV.y) / 1024.0 + 2.6 * sin(TAU * 3.0 * vUV.y / 1024.0) + 1.9 * sin(TAU * 2.0 * vUV.x / 1024.0);
    float rip = 0.5 + 0.5 * sin(ph);
    float big = 0.5 + 0.5 * sin(TAU * (9.0 * vUV.x - 5.0 * vUV.y) / 1024.0 + 1.3 * sin(TAU * 4.0 * vUV.y / 1024.0));
    c = mix(c, c * (0.86 + 0.12 * mix(0.33, rip * rip, near2) + 0.08 * big), dune);
  }
  if (kind > 0.5 && kind < 1.5) {
    // facades: uv.x counts window bays (whole bays per wall, centred, plain corners), uv.y counts storeys.
    // vM.x = bays on this wall, vM.y = storeys, vM.w = style + 8 when the wall faces the street
    float bays = vM.x, floors = vM.y, st = mod(vM.w, 8.0), front = step(7.5, vM.w);
    float u = vUV.x, v = vUV.y, bi = floor(u), fl = floor(v), fx = fract(u), fy = fract(v);
    vec3 glass = vec3(0.27, 0.35, 0.44);
    if (v < 0.0) c *= 0.78;                                   // plinth below the ground floor
    else if (u >= 0.0 && u < bays && v < floors) {
      float mid = floor(bays * 0.5);
      bool ground = fl < 0.5;
      if (st < 0.5) {                                         // homes, flats, hotels: punched windows, a front door
        if (ground && front > 0.5 && abs(bi - mid) < 0.5) { if (fx > 0.3 && fx < 0.7 && fy < 0.72) c = vec3(0.36, 0.25, 0.17); }
        else if (fx > 0.24 && fx < 0.76 && fy > 0.34 && fy < 0.8) c = mix(c, glass, 0.78);
        else if (fx > 0.2 && fx < 0.8 && fy > 0.3 && fy < 0.34) c *= 0.82;   // sill
      } else if (st < 1.5) {                                  // civic / office: larger regular windows, glazed entrance
        if (ground && front > 0.5 && abs(bi - mid) < 0.5) { if (fx > 0.12 && fx < 0.88 && fy < 0.82) c = mix(c, glass, 0.85); }
        else if (fx > 0.14 && fx < 0.86 && fy > 0.24 && fy < 0.84) c = mix(c, glass, 0.75);
      } else if (st < 2.5) {                                  // glass curtain wall: mullions and floor spandrels
        if (fx > 0.05 && fx < 0.95 && fy > 0.12 && fy < 0.96) c = mix(c, vec3(0.42, 0.55, 0.66), 0.8);
        else c *= 0.9;
      } else if (st < 3.5) {                                  // shops below, homes or offices above
        if (ground) { if (front > 0.5 && fx > 0.06 && fx < 0.94 && fy > 0.04 && fy < 0.74) c = mix(c, vec3(0.33, 0.42, 0.48), 0.8); }
        else if (fx > 0.24 && fx < 0.76 && fy > 0.32 && fy < 0.8) c = mix(c, glass, 0.78);
      } else if (st < 4.5) {                                  // sheds, factories, depots: high strip windows, loading doors
        if (ground && front > 0.5 && mod(bi, 3.0) > 0.5 && mod(bi, 3.0) < 1.5) { if (fx > 0.1 && fx < 0.9 && fy < 0.72) c = vec3(0.55, 0.57, 0.6) * (0.9 + 0.1 * step(0.5, fract(v * 14.0))); }
        else if (fl > floors - 1.5 && fx > 0.08 && fx < 0.92 && fy > 0.66 && fy < 0.86) c = mix(c, glass, 0.7);
      } else if (st < 5.5) {                                  // plant, towers, utility: a single service door only
        if (ground && front > 0.5 && abs(bi - mid) < 0.5 && fx > 0.3 && fx < 0.7 && fy < 0.6) c = vec3(0.4, 0.42, 0.45);
      }
    }
  }
  if (kind > 2.5 && kind < 3.5) {   // road markings: dashed centre line, solid edge lines
    float hw = vM.w, a = abs(vUV.y);
    if (hw > 2.5 && a < 0.12 && fract(vUV.x / 12.0) < 0.5) c = vec3(0.95);
    if (hw > 2.5 && abs(a - (hw - 0.45)) < 0.1) c = vec3(0.92);
  }
  if (kind > 3.5 && kind < 4.5) {   // rail track: alternating black and white bands along its length
    c = fract(vUV.x / 3.0) < 0.5 ? vec3(0.07) : vec3(0.93);
  }
  float dif = max(dot(n, uSun), 0.0);
  float hemi = 0.5 + 0.5 * n.y;
  vec3 amb = mix(vec3(0.40, 0.38, 0.35), vec3(0.56, 0.62, 0.72), hemi);
  vec3 col = c * (amb * 0.92 + vec3(1.0, 0.96, 0.88) * dif * 0.6);
  if (kind > 1.5 && kind < 2.5) {   // water: sky reflection and sun glint
    vec3 v = normalize(-vRel), hv = normalize(v + uSun);
    float sp = pow(max(dot(n, hv), 0.0), 90.0);
    float fr = pow(1.0 - max(dot(v, n), 0.0), 3.0);
    col = mix(col, vec3(0.62, 0.76, 0.92), fr * 0.6) + sp * 0.55;
  }
  float d = length(vRel) * uFogD;
  float f = 1.0 - exp(-d * d);
  gl_FragColor = vec4(mix(col, uFog, clamp(f, 0.0, 1.0)), 1.0);
}`;
  const SKY_VS = `attribute vec2 aP; varying float vY; void main() { vY = aP.y; gl_Position = vec4(aP, 0.999, 1.0); }`;
  const SKY_FS = `precision mediump float; varying float vY; uniform float uHorizon; uniform vec3 uFog;
void main() { float t = clamp((vY - uHorizon) * 0.9, 0.0, 1.0); vec3 top = vec3(0.30, 0.55, 0.88);
  gl_FragColor = vec4(mix(uFog, top, sqrt(t)), 1.0); }`;

  // ------------------------------------------------------------------ the viewer
  let active = null;

  function open(opts) {
    if (active) active.close();
    const world = opts.world, R2D = opts.render;
    const root = document.createElement('div');
    root.id = 'sv3d';
    root.innerHTML = `
      <canvas id="sv3dCanvas" tabindex="0"></canvas>
      <div class="sv-ret"></div><div class="sv-read" id="svRead"></div>
      <div class="sv-hud"><b id="svName">Street View</b><span id="svInfo"></span><span id="svSpeed"></span></div>
      <div class="sv-bar">
        <button data-m="walk" class="on" title="Walk (F toggles walk/fly)">🚶 Walk</button><button data-m="fly" title="Fly (F)">🕊 Fly</button><button data-m="car" title="Drive">🚗 Car</button>
        <span class="sv-sep"></span>
        <button id="svReset" title="Back to the drop point (H)">⟲ Reset</button><button id="svMini" title="Minimap">🗺 Map</button><button id="svExit" title="Exit (Esc)">✕ Exit 3D</button>
      </div>
      <div class="sv-help" id="svHelp"></div>
      <canvas id="svMap" width="200" height="200"></canvas>
      <div class="sv-msg" id="svMsg"></div>`;
    document.body.appendChild(root);
    const canvas = root.querySelector('#sv3dCanvas'), $ = id => root.querySelector('#' + id);
    const gl = canvas.getContext('webgl', { antialias: true, alpha: false, powerPreference: 'high-performance' }) || canvas.getContext('experimental-webgl');
    if (!gl) { root.remove(); throw new Error('WebGL is not available in this browser, so Street View cannot start.'); }

    // ---------------------------------------------------------------- GL setup
    const compile = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('Shader: ' + gl.getShaderInfoLog(s)); return s; };
    const link = (vs, fs) => { const p = gl.createProgram(), a = compile(gl.VERTEX_SHADER, vs), b = compile(gl.FRAGMENT_SHADER, fs); gl.attachShader(p, a); gl.attachShader(p, b); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('Program: ' + gl.getProgramInfoLog(p)); return { p, sh: [a, b] }; };
    let prog, sky;
    try { prog = link(VS, FS); sky = link(SKY_VS, SKY_FS); } catch (e) { root.remove(); throw e; }
    const A = { pos: gl.getAttribLocation(prog.p, 'aPos'), nrm: gl.getAttribLocation(prog.p, 'aNrm'), col: gl.getAttribLocation(prog.p, 'aCol'), mat: gl.getAttribLocation(prog.p, 'aMat'), uv: gl.getAttribLocation(prog.p, 'aUV') };
    const U = { vp: gl.getUniformLocation(prog.p, 'uVP'), model: gl.getUniformLocation(prog.p, 'uModel'), sun: gl.getUniformLocation(prog.p, 'uSun'), fog: gl.getUniformLocation(prog.p, 'uFog'), fogD: gl.getUniformLocation(prog.p, 'uFogD'), pull: gl.getUniformLocation(prog.p, 'uPull') };
    const skyA = gl.getAttribLocation(sky.p, 'aP'), skyU = { hz: gl.getUniformLocation(sky.p, 'uHorizon'), fog: gl.getUniformLocation(sky.p, 'uFog') };
    const skyBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, skyBuf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const FOG = [0.74, 0.83, 0.93], SUN = (() => { const v = [0.45, 0.78, -0.43], l = Math.hypot(...v); return v.map(x => x / l); })();
    const buffers = new Set();
    const upload = mb => {
      if (!mb.n) return null;
      const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(mb.buf, 0, mb.n * 32), gl.STATIC_DRAW);
      buffers.add(b);
      return { b, n: mb.n };
    };
    const freeMesh = m => { if (m) { gl.deleteBuffer(m.b); buffers.delete(m.b); } };

    // ---------------------------------------------------------------- terrain sampling (node heights shared by meshes, roads and the camera)
    const hCache = { 8: new Map(), 16: new Map(), 32: new Map(), 64: new Map() };
    const nodeH = (s, i, j) => {
      const m = hCache[s], k = i * 2097152 + j;
      let v = m.get(k);
      if (v === undefined) { if (m.size > 400000) m.clear(); v = world.elev(i * s, j * s, OCT[s]) * EH; m.set(k, v); }
      return v;
    };
    // the rendered (triangulated) terrain surface at step s
    const meshH = (x, y, s = 8) => {
      const fx0 = x / s, fy0 = y / s, i = Math.floor(fx0), j = Math.floor(fy0), fx = fx0 - i, fy = fy0 - j;
      const h00 = nodeH(s, i, j), h11 = nodeH(s, i + 1, j + 1);
      if (fx >= fy) { const h10 = nodeH(s, i + 1, j); return h00 + (h10 - h00) * fx + (h11 - h10) * fy; }
      const h01 = nodeH(s, i, j + 1); return h00 + (h11 - h01) * fx + (h01 - h00) * fy;
    };
    // highest rendered ground within r of (x,y): surfaces laid on top of it never sink into the hill
    // city ground can overhang into a neighbour chunk drawn at 16 m detail: stay above both meshes
    const topGround = (x, y, r) => Math.max(drape(x, y, 8, r), drape(x, y, 16, r));
    const drape = (x, y, s, r) => Math.max(meshH(x, y, s), meshH(x + r, y, s), meshH(x - r, y, s), meshH(x, y + r, s), meshH(x, y - r, s));

    // biome colour & materials at a terrain node
    const cityList = (x0, y0, x1, y1) => world.citiesInRect(x0 - 40000, y0 - 40000, x1 + 40000, y1 + 40000).filter(c => c.x + c.R * 1.6 > x0 && c.x - c.R * 1.6 < x1 && c.y + c.R * 1.6 > y0 && c.y - c.R * 1.6 < y1);
    function ground(x, y, cities) {
      const e = world.elev(x, y, 12);
      if (e <= 0) return { c: mix(SAND, SEABED, clamp(-e / 0.02, 0, 1)), farm: 0, dune: 0 };
      const m = world.moist(x, y);
      world.cover(x, y, e, m, 8);
      const cl = world.classify(e, world._forest, world._farm, world._temp, m);
      let c;
      if (cl === CL.GRASS) c = mix(DRYGRASS, MEADOW, clamp((m + 0.15) / 0.45, 0, 1));
      else c = BIO[cl] || BIO[CL.GRASS];
      // hills and mountains: blend in, but keep the biome readable on rolling ground
      if (cl !== CL.SNOW && cl !== CL.ROCK) { if (e > 0.24) c = mix(c, HILL, clamp((e - 0.24) / 0.2, 0, 0.45)); }
      else if (cl === CL.ROCK) c = mix(BIO[CL.ROCK], MOUNT, clamp((e - 0.5) / 0.2, 0, 1));
      if (e < 0.005 && cl !== CL.MARSH) c = mix(SAND, c, e / 0.005);
      let farm = cl === CL.FARM ? 255 : 0, dune = cl === CL.DESERT ? 255 : 0;
      if (cities.length && world.inCity(x, y, cities)) { c = URBAN; farm = 0; dune = 0; }
      const n = (hash2(Math.floor(x / 16), Math.floor(y / 16), 991) - 0.5) * 0.07;   // a little texture
      return { c: [c[0] * (1 + n), c[1] * (1 + n), c[2] * (1 + n)], farm, dune };
    }

    // ---------------------------------------------------------------- chunks
    const chunks = new Map();      // key -> { ci, cj, step, meshes:{terrain, flat, obj}, blds:[], surf:[], occ }
    let jobs = [];                 // { key, ci, cj, step, gen, d }
    const cam = { x: opts.x, y: opts.y, h: 0, yaw: 0, pitch: -0.05 };
    let mode = 'walk', hover = 0, moveSpeed = 6, SPRINT = 5;
    const car = { x: 0, y: 0, h: 0, yaw: 0, pitch: 0, v: 0, cap: 30 };
    const home = { x: opts.x, y: opts.y, yaw: 0 };

    function* buildChunk(ci, cj, step) {
      const X0 = ci * CS, Y0 = cj * CS, n = CS / step, bx = Math.floor(X0 / 1024) * 1024, by = Math.floor(Y0 / 1024) * 1024;
      const out = { terrain: new MB(n * n * 6 + 64), flat: new MB(4096), obj: new MB(4096), blds: [], surf: [], minH: 1e9, maxH: -1e9 };
      const cities = cityList(X0, Y0, X0 + CS, Y0 + CS);
      // heights
      const N1 = n + 1, H = new Float32Array((n + 3) * (n + 3));
      for (let j = -1; j <= n + 1; j++) {
        for (let i = -1; i <= n + 1; i++) H[(j + 1) * (n + 3) + i + 1] = nodeH(step, ci * n + i, cj * n + j);
        if (j % 8 === 7) yield;
      }
      const hh = (i, j) => H[(j + 1) * (n + 3) + i + 1];
      // colours on a grid of at least 16 m
      const cs = Math.max(step, 16), cn = CS / cs, CN1 = cn + 1, col = new Array(CN1 * CN1);
      for (let j = 0; j <= cn; j++) { for (let i = 0; i <= cn; i++) col[j * CN1 + i] = ground(X0 + i * cs, Y0 + j * cs, cities); if (j % 4 === 3) yield; }
      const colAt = (i, j) => {
        const fx = i * step / cs, fy = j * step / cs, a = Math.min(cn - 1, Math.floor(fx)), b = Math.min(cn - 1, Math.floor(fy)), tx = fx - a, ty = fy - b;
        const c00 = col[b * CN1 + a], c10 = col[b * CN1 + a + 1], c01 = col[(b + 1) * CN1 + a], c11 = col[(b + 1) * CN1 + a + 1];
        const w00 = (1 - tx) * (1 - ty), w10 = tx * (1 - ty), w01 = (1 - tx) * ty, w11 = tx * ty, o = [0, 0, 0];
        for (let q = 0; q < 3; q++) o[q] = c00.c[q] * w00 + c10.c[q] * w10 + c01.c[q] * w01 + c11.c[q] * w11;
        return { c: o, farm: c00.farm * w00 + c10.farm * w10 + c01.farm * w01 + c11.farm * w11, dune: c00.dune * w00 + c10.dune * w10 + c01.dune * w01 + c11.dune * w11 };
      };
      // vertices: smooth normals from the height grid; uv = world position relative to a 1024 m tile (pattern-aligned across chunks)
      const T = out.terrain, V = new Array(N1 * N1);
      for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
        const h = hh(i, j), gx = (hh(i + 1, j) - hh(i - 1, j)) / (2 * step), gy = (hh(i, j + 1) - hh(i, j - 1)) / (2 * step);
        const l = Math.hypot(gx, 1, gy);
        V[j * N1 + i] = { x: i * step, y: Math.max(h, -400), z: j * step, n: [-gx / l, 1 / l, -gy / l], g: colAt(i, j), u: X0 - bx + i * step, w: Y0 - by + j * step };
        out.minH = Math.min(out.minH, h); out.maxH = Math.max(out.maxH, h);
      }
      const put = p => T.v(p.x, p.y, p.z, p.n[0], p.n[1], p.n[2], p.g.c, p.g.farm, p.g.dune, 0, 0, p.u, p.w);
      for (let j = 0; j < n; j++) {
        for (let i = 0; i < n; i++) {
          const a = V[j * N1 + i], b = V[j * N1 + i + 1], c = V[(j + 1) * N1 + i + 1], d = V[(j + 1) * N1 + i];
          put(a); put(b); put(c); put(a); put(c); put(d);     // same diagonal as meshH()
        }
        if (j % 16 === 15) yield;
      }
      // skirts hide cracks between chunks of different detail
      const sk = step * 1.5 + 6;
      const skirt = (p, q) => { for (const r of [p, q, { ...q, y: q.y - sk }, p, { ...q, y: q.y - sk }, { ...p, y: p.y - sk }]) put(r); };
      for (let k = 0; k < n; k++) {
        skirt(V[k], V[k + 1]); skirt(V[n * N1 + k], V[n * N1 + k + 1]); skirt(V[k * N1], V[(k + 1) * N1]); skirt(V[k * N1 + n], V[(k + 1) * N1 + n]);
      }
      // sea & lakes: a water plane at sea level
      if (out.minH < 0.5) {
        const F = out.flat, wc = WATER, p = [[0, 0, 0], [CS, 0, 0], [CS, 0, CS], [0, 0, CS]];
        F.quad(p[0], p[1], p[2], p[3], wc, KIND.WATER, 0);
      }
      yield;
      yield* buildLines(out, X0, Y0, step);
      if (step <= 16 && R2D && R2D.forEachField) yield* buildFields(out, X0, Y0, step);
      if (step === 8) yield* buildCity(out, X0, Y0, cities);
      if (step === 8) yield* buildTrees(out, X0, Y0, cities);
      return out;
    }

    // occupancy grid (8 m) of things trees must keep off
    const occMark = (occ, X0, Y0, x, y, r) => {
      const i0 = Math.max(0, Math.floor((x - r - X0) / 8)), i1 = Math.min(63, Math.floor((x + r - X0) / 8)), j0 = Math.max(0, Math.floor((y - r - Y0) / 8)), j1 = Math.min(63, Math.floor((y + r - Y0) / 8));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) occ[j * 64 + i] = 1;
    };

    // ribbon along a polyline: points every <= st metres, heights draped over the sampled ground (bridges over water)
    function ribbon(F, X0, Y0, s, pts, hw, o) {
      const n = pts.length / 2;
      if (n < 2) return;
      const P = [];
      for (let k = 0; k < n - 1; k++) {
        const ax = pts[k * 2], ay = pts[k * 2 + 1], bx = pts[k * 2 + 2], by = pts[k * 2 + 3], L = Math.hypot(bx - ax, by - ay), m = Math.max(1, Math.ceil(L / o.st));
        for (let q = 0; q < m; q++) P.push([ax + (bx - ax) * q / m, ay + (by - ay) * q / m]);
      }
      P.push([pts[n * 2 - 2], pts[n * 2 - 1]]);
      const nAcr = Math.max(2, Math.ceil(2 * hw / Math.max(1, s / 2)));
      const N = P.length, H = new Float64Array(N), wet = new Uint8Array(N), tx = new Float64Array(N), ty = new Float64Array(N), along = new Float64Array(N);
      for (let k = 0; k < N; k++) {
        const a = P[Math.max(0, k - 1)], b = P[Math.min(N - 1, k + 1)];
        let dx = b[0] - a[0], dy = b[1] - a[1]; const l = Math.hypot(dx, dy) || 1; tx[k] = dx / l; ty[k] = dy / l;
        if (k) along[k] = along[k - 1] + Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]);
        const [x, y] = P[k], nx = -ty[k], ny = tx[k];
        let g = -1e9;
        for (let q = 0; q <= nAcr; q++) { const t = -1 + 2 * q / nAcr; for (const a2 of [-1, 0, 1]) g = Math.max(g, meshH(x + nx * hw * t + tx[k] * a2, y + ny * hw * t + ty[k] * a2, s)); }
        H[k] = g;
        if (o.bridge) {
          const sea = meshH(x, y, s) < 0.4, riv = world.riverDist(x, y) < 3 + hw * 0.3;
          wet[k] = sea ? 2 : riv ? 1 : 0;
        }
      }
      // bridges: decks over sea / lakes span from bank to bank, river bridges rise a few metres over the stream
      if (o.bridge) for (let k = 0; k < N;) {
        if (!wet[k]) { k++; continue; }
        let e = k; while (e < N && wet[e]) e++;
        const ha = H[Math.max(0, k - 1)], hb = H[Math.min(N - 1, e)], sea = wet.subarray(k, e).some(v => v === 2);
        for (let q = Math.max(0, k - 2); q < Math.min(N, e + 2); q++) {
          const t = e - k > 1 ? clamp((q - k) / (e - 1 - k), 0, 1) : 0.5;
          const base = ha + (hb - ha) * t;
          H[q] = Math.max(H[q], sea ? Math.max(base, 7) : Math.max(base, H[q]) + (q >= k && q < e ? 3.2 : 1.6));
        }
        wet.fill(3, k, e);
        k = e;
      }
      // guard: sample the terrain inside every road quad (finer than the terrain grid); wherever the ground would
      // rise above the straight surface between two cross-sections, lift both of them so the road stays on top
      for (let k = 0; k < N - 1; k++) {
        const gs = Math.max(1, s / 8), Ls = along[k + 1] - along[k], m = Math.max(1, Math.ceil(Ls / gs)), nA = Math.max(2, Math.ceil(2 * hw / gs));
        let need = 0;
        for (let i = 0; i <= m; i++) {
          const t = i / m, x = P[k][0] + (P[k + 1][0] - P[k][0]) * t, y = P[k][1] + (P[k + 1][1] - P[k][1]) * t;
          let nx = -(ty[k] + (ty[k + 1] - ty[k]) * t), ny = tx[k] + (tx[k + 1] - tx[k]) * t; const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
          const hr = H[k] + (H[k + 1] - H[k]) * t;
          for (let q = 0; q <= nA; q++) { const w = (-1 + 2 * q / nA) * hw; need = Math.max(need, meshH(x + nx * w, y + ny * w, s) - hr); }
        }
        if (need > 0) { H[k] += need; H[k + 1] += need; }
      }
      const lift = o.lift, c = o.col, sideC = o.side;
      const ends = { a: H[0] + lift, b: H[N - 1] + lift };
      for (let k = 0; k < N; k++) {
        if (o.surf) o.surf.push(P[k][0], P[k][1], Math.max(hw, 4.5), H[k] + lift);
        if (o.occ) occMark(o.occ, X0, Y0, P[k][0], P[k][1], hw + 3);
      }
      const L = (k, side, w) => [P[k][0] - X0 - ty[k] * w * side, H[k] + lift, P[k][1] - Y0 + tx[k] * w * side];
      const a0 = o.alongOff || 0;
      for (let k = 0; k < N - 1; k++) {
        // shoulder / embankment under the surface
        if (sideC) {
          const sw = hw + o.sideW, dl = o.sideDrop;
          const p0 = [P[k][0] - X0 - ty[k] * sw, H[k] + lift - dl, P[k][1] - Y0 + tx[k] * sw], p1 = [P[k + 1][0] - X0 - ty[k + 1] * sw, H[k + 1] + lift - dl, P[k + 1][1] - Y0 + tx[k + 1] * sw];
          const q0 = [P[k][0] - X0 + ty[k] * sw, H[k] + lift - dl, P[k][1] - Y0 - tx[k] * sw], q1 = [P[k + 1][0] - X0 + ty[k + 1] * sw, H[k + 1] + lift - dl, P[k + 1][1] - Y0 - tx[k + 1] * sw];
          F.quad(p0, p1, L(k + 1, 1, hw), L(k, 1, hw), sideC);
          F.quad(L(k, -1, hw), L(k + 1, -1, hw), q1, q0, sideC);
        }
        const u0 = a0 + along[k], u1 = a0 + along[k + 1];
        F.quad(L(k, 1, hw), L(k + 1, 1, hw), L(k + 1, -1, hw), L(k, -1, hw), c, o.kind, o.mw || 0, [u0, -hw], [u1, -hw], [u1, hw], [u0, hw]);
        // bridge parapets and piers
        if (o.bridge && wet[k] === 3 && wet[k + 1] === 3) {
          for (const sd of [1, -1]) {
            const a = L(k, sd, hw + 0.3), b = L(k + 1, sd, hw + 0.3);
            o.obj.wall(a[0], a[2], b[0], b[2], a[1], a[1] + 1.1, hex('#d9d6cf'));
          }
          if (Math.floor(along[k] / 35) !== Math.floor(along[k + 1] / 35)) {
            const g = Math.min(meshH(P[k][0], P[k][1], s), 0) - 3, x = P[k][0] - X0, z = P[k][1] - Y0, r = Math.min(hw * 0.5, 2.2);
            box(o.obj, x, z, tx[k], ty[k], 1.2, r, g, H[k] + lift - 0.4, hex('#a9a49b'));
          }
        }
      }
      return ends;
    }
    // tunnel mouths where a road or railway goes underground: a concrete portal around a dark opening
    function portals(O, X0, Y0, run, hw, H) {
      if (!H) return;
      const p = run.pts, n = p.length / 2, con = hex('#a8a49c'), dark = hex('#141518');
      const one = (x, y, dx, dy, g) => {
        const l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l, vx = -uy, vy = ux, cx = x - X0, cz = y - Y0, top = g + 6.2;
        for (const sd of [-1, 1]) box(O, cx + vx * (hw + 0.7) * sd, cz + vy * (hw + 0.7) * sd, ux, uy, 0.8, 0.7, g - 1, top + 1.2, con);
        box(O, cx, cz, ux, uy, 0.8, hw + 1.4, top, top + 1.2, con);
        box(O, cx + ux * 0.9, cz + uy * 0.9, ux, uy, 0.1, hw, g - 0.5, top, dark);
      };
      if (run.startTun) one(p[0], p[1], p[0] - p[2], p[1] - p[3], H.a);
      if (run.endTun) one(p[n * 2 - 2], p[n * 2 - 1], p[n * 2 - 2] - p[n * 2 - 4], p[n * 2 - 1] - p[n * 2 - 3], H.b);
    }

    // oriented box: centre (x,z) in chunk space, axis (ux,uy), half sizes along/across, y0..y1
    function box(F, x, z, ux, uy, ha, hc, y0, y1, col, roof) {
      const vx = -uy, vy = ux;
      const C = [[x - ux * ha - vx * hc, z - uy * ha - vy * hc], [x + ux * ha - vx * hc, z + uy * ha - vy * hc], [x + ux * ha + vx * hc, z + uy * ha + vy * hc], [x - ux * ha + vx * hc, z - uy * ha + vy * hc]];
      for (let k = 0; k < 4; k++) { const a = C[k], b = C[(k + 1) % 4]; F.wall(a[0], a[1], b[0], b[1], y0, y1, col, 0, 0, 0, x, z); }
      F.quad([C[0][0], y1, C[0][1]], [C[1][0], y1, C[1][1]], [C[2][0], y1, C[2][1]], [C[3][0], y1, C[3][1]], roof || col);
    }

    function* buildLines(out, X0, Y0, s) {
      const F = out.flat, occ = out.occ = new Uint8Array(64 * 64), inChunk = (x, y) => x >= X0 && x < X0 + CS && y >= Y0 && y < Y0 + CS;
      // runs of the line clipped exactly to this chunk: every piece is laid on the same terrain mesh it is drawn with,
      // so a neighbouring chunk at another detail level can never rise through it
      const xa = X0, xb = X0 + CS, ya = Y0, yb = Y0 + CS;
      const clip = (ax, ay, bx, by) => {     // Liang–Barsky
        let t0 = 0, t1 = 1; const dx = bx - ax, dy = by - ay;
        for (const [pp, q] of [[-dx, ax - xa], [dx, xb - ax], [-dy, ay - ya], [dy, yb - ay]]) {
          if (pp === 0) { if (q < 0) return null; continue; }
          const r = q / pp;
          if (pp < 0) { if (r > t1) return null; if (r > t0) t0 = r; } else { if (r < t0) return null; if (r < t1) t1 = r; }
        }
        return t1 - t0 > 1e-9 ? [t0, t1] : null;
      };
      const pieces = (P, T) => {
        const runs = []; let cur = null;
        const tunSeg = s2 => !!(T && T[s2] && T[s2 + 1]);
        for (let k = 0; k + 3 < P.length; k += 2) {
          const s2 = k / 2, ax = P[k], ay = P[k + 1], bx = P[k + 2], by = P[k + 3];
          const c2 = tunSeg(s2) ? null : clip(ax, ay, bx, by);
          if (!c2) { if (cur && tunSeg(s2) && cur.open) cur.endTun = true; cur = null; continue; }
          const [t0, t1] = c2, px = ax + (bx - ax) * t0, py = ay + (by - ay) * t0, qx = ax + (bx - ax) * t1, qy = ay + (by - ay) * t1;
          if (!cur || t0 > 0) { cur = { k: s2, pts: [px, py], startTun: t0 === 0 && s2 > 0 && tunSeg(s2 - 1) }; runs.push(cur); }
          cur.pts.push(qx, qy);
          cur.open = t1 === 1;
          if (t1 < 1) cur = null;
        }
        return runs;
      };
      // rivers
      for (const r of world.riversInRect(X0 - 400, Y0 - 400, X0 + CS + 400, Y0 + CS + 400)) {
        for (const run of pieces(r.p, null)) {
          const w = Math.max(3, r.w[Math.min(r.w.length - 1, run.k)]);
          ribbon(F, X0, Y0, s, run.pts, w / 2, { st: 8, lift: 0.12, col: RIVER, kind: KIND.WATER, occ: out.occ });
        }
      }
      yield;
      // roads (outside towns: the city street grid takes over inside). Far chunks keep every road that is still visible.
      const maxCls = s <= 16 ? 4 : s <= 32 ? 3 : 2, stp = Math.max(6, s / 2), near = s <= 16;
      for (const r of world.roadsInRect(X0 - 50, Y0 - 50, X0 + CS + 50, Y0 + CS + 50)) {
        if (r.cls > maxCls) continue;
        const st = ROAD[Math.min(4, r.cls)], P = r.trim || r.pts;
        if (!P || P.length < 4) continue;
        for (const run of pieces(P, r.trimTun)) {
          const H = ribbon(F, X0, Y0, s, run.pts, st.hw, { st: stp, lift: r.cls <= 2 ? 0.32 : 0.22, col: st.col, kind: st.mark ? KIND.ROAD : 0, mw: st.hw, side: st.sh, sideW: 1.6, sideDrop: 0.18,
            bridge: r.cls <= 3, obj: out.obj, surf: near ? out.surf : null, occ: out.occ });
          portals(out.obj, X0, Y0, run, st.hw + 1, H);
        }
      }
      // farm tracks from farmyards to the road
      if (s <= 16) {
        const FR = 3000;
        for (let rj = Math.floor((Y0 - 2600) / FR); rj <= Math.floor((Y0 + CS + 2600) / FR); rj++)
          for (let ri = Math.floor((X0 - 2600) / FR); ri <= Math.floor((X0 + CS + 2600) / FR); ri++)
            for (const fm of world.farmsteads(ri, rj)) {
              const tr = world.farmTrack(fm); if (!tr) continue;
              const bx0 = Math.min(tr[0], tr[2], tr[4]), bx1 = Math.max(tr[0], tr[2], tr[4]), by0 = Math.min(tr[1], tr[3], tr[5]), by1 = Math.max(tr[1], tr[3], tr[5]);
              if (bx1 < X0 - 5 || bx0 > X0 + CS + 5 || by1 < Y0 - 5 || by0 > Y0 + CS + 5) continue;
              for (const run of pieces(tr, null)) ribbon(F, X0, Y0, s, run.pts, 2, { st: Math.max(6, s / 2), lift: 0.18, col: hex('#b9a47e'), kind: 0, occ: out.occ, surf: s === 8 ? out.surf : null });
            }
      }
      yield;
      // railways: ballast embankment with a banded track on top
      for (const rl of world.railsInRect(X0 - 50, Y0 - 50, X0 + CS + 50, Y0 + CS + 50)) {
        for (const run of pieces(rl.p, rl.tun)) {
          const H = ribbon(F, X0, Y0, s, run.pts, 1.6, { st: stp, lift: 0.55, col: hex('#222222'), kind: KIND.RAIL, side: hex('#8c8478'), sideW: 1.6, sideDrop: 0.5,
            bridge: true, obj: out.obj, surf: null, occ: out.occ });
          portals(out.obj, X0, Y0, run, 4, H);
        }
      }
      // station track layouts: platforms beside banded tracks
      for (const Y of (s <= 16 && world.yardsInRect ? world.yardsInRect(X0, Y0, X0 + CS, Y0 + CS) : [])) {
        for (const L0 of world.yardPolys(Y)) for (const { pts: L } of pieces(L0, null)) ribbon(F, X0, Y0, s, L, 1.6, { st: 6, lift: 0.55, col: hex('#222222'), kind: KIND.RAIL, side: hex('#8c8478'), sideW: 1.2, sideDrop: 0.5, occ: out.occ });
        if (inChunk(Y.x, Y.y)) for (const [o0, o1] of Y.plats) {
          const v = (o0 + o1) / 2, cx = Y.x + Y.vx * v, cy = Y.y + Y.vy * v, g = drape(cx, cy, s, Y.Lp / 2);
          box(out.obj, cx - X0, cy - Y0, Y.ux, Y.uy, Y.Lp / 2, (o1 - o0) / 2 - 0.2, g - 1, g + 1.1, hex('#cfccd6'), hex('#bdb9c6'));
        }
      }
      yield;
    }

    // ------------------------------------------------------------ farmland in 3D: the same fields as the 2D map (render.forEachField)
    // crops have a body you can walk or drive through (no collision); pastures have fences and animals; orchards and woodlots have trees
    const CROP = [
      { g: '#a8925e', k: 'slab', c: '#d2b75a', h: 0.95, n: 'wheat' },
      { g: '#7f6a4c', k: 'rows', c: '#5f8f35', h: 2.3, sp: 1.9, n: 'maize' },
      { g: '#8a6c4c', k: 'ridge', c: '#7e6146', h: 0.28, sp: 1.4, n: 'ploughed' },
      { g: '#866d4e', k: 'rows', c: '#6aa84a', h: 0.45, sp: 1.6, n: 'vegetables' },
      { g: '#cdbb80', k: 'stubble', c: '#d8c88c', h: 0.15, n: 'stubble' },
      { g: '#7d8f45', k: 'slab', c: '#86b54e', h: 0.45, n: 'young cereal' },
      { g: '#a38d5c', k: 'slab', c: '#cfb873', h: 0.8, n: 'barley' },
      { g: '#836a4b', k: 'rows', c: '#4f8a3e', h: 0.65, sp: 1.8, n: 'potatoes' },
    ].map(c => ({ ...c, g: hex(c.g), c: hex(c.c) }));
    function* buildFields(out, X0, Y0, s) {
      const F = out.flat, O = out.obj, occ = out.occ, near = s === 8;
      const own = (x, y) => x >= X0 && x < X0 + CS && y >= Y0 && y < Y0 + CS;
      const free = (x, y) => own(x, y) && !(occ && occ[Math.floor((y - Y0) / 8) * 64 + Math.floor((x - X0) / 8)]);
      // highest ground any neighbouring detail level could show here
      const gH = (x, y) => Math.max(meshH(x, y, 8), meshH(x, y, 16), s === 16 ? meshH(x, y, 32) : -1e9);
      const fields = [];
      R2D.forEachField(world, X0, Y0, X0 + CS, Y0 + CS, (cx, cy, cs, sn, la, lb, va, vb, h, ft) => fields.push({ cx, cy, cs, sn, la, lb, va, vb, h, ft }));
      for (const fd of fields) {
        const { cx, cy, cs, sn, la, lb, va, vb, h, ft } = fd, g = 2.5;
        const W = (u, v) => [cx + u * cs - v * sn, cy + u * sn + v * cs];
        const u0 = la + g, u1 = lb - g, v0 = va + g, v1 = vb - g;
        const crop = ft >= 7 ? CROP[(h >>> 16) % 8] : null;
        const R = SW.rng(h);
        const patchCol = ft < 4 ? hex('#7fb35a') : ft < 6 ? hex('#8fba60') : ft === 6 ? hex('#6f9f50') : near || crop.k === 'ridge' ? crop.g : mix(crop.g, crop.c, crop.k === 'rows' ? 0.6 : 0.9);
        // a draped surface over (a..b) x (c..d) in field coordinates, raised `lift` above the ground; quads kept only in this chunk and off roads
        const surface = (a0, a1, b0, b1, st, lift, col, mat) => {
          const nu = Math.max(1, Math.ceil((a1 - a0) / st)), nv = Math.max(1, Math.ceil((b1 - b0) / st));
          for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
            const ua = a0 + (a1 - a0) * i / nu, ub = a0 + (a1 - a0) * (i + 1) / nu, va2 = b0 + (b1 - b0) * j / nv, vb2 = b0 + (b1 - b0) * (j + 1) / nv;
            const m = W((ua + ub) / 2, (va2 + vb2) / 2);
            if (!free(m[0], m[1])) continue;
            const P = [W(ua, va2), W(ub, va2), W(ub, vb2), W(ua, vb2)], Hc = P.map(q => gH(q[0], q[1]));
            // terrain must not poke through the inside of the quad
            let need = 0;
            for (const [su, sv] of [[0.5, 0.5], [0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5], [0.25, 0.25], [0.75, 0.75], [0.25, 0.75], [0.75, 0.25]]) {
              const q = W(ua + (ub - ua) * su, va2 + (vb2 - va2) * sv), hi = (Hc[0] * (1 - su) + Hc[1] * su) * (1 - sv) + (Hc[3] * (1 - su) + Hc[2] * su) * sv;
              need = Math.max(need, gH(q[0], q[1]) - hi);
            }
            const c2 = jit(col, R, 0.025), Pq = P.map((q, k) => [q[0] - X0, Hc[k] + need + lift, q[1] - Y0]);
            (mat || F).quad(Pq[0], Pq[1], Pq[2], Pq[3], c2);
          }
        };
        surface(u0, u1, v0, v1, near ? 12 : 24, 0.08, patchCol);
        if (!near) continue;
        if (crop && crop.k === 'slab') {
          // dense cereal: a solid crop body with a top surface and edge walls (you can walk or drive through it)
          surface(u0, u1, v0, v1, 12, crop.h, crop.c, O);
          const edge = (ua, va2, ub, vb2) => {
            const L = Math.hypot(ub - ua, vb2 - va2), n = Math.max(1, Math.ceil(L / 8));
            for (let k = 0; k < n; k++) {
              const pa = W(ua + (ub - ua) * k / n, va2 + (vb2 - va2) * k / n), pb = W(ua + (ub - ua) * (k + 1) / n, va2 + (vb2 - va2) * (k + 1) / n);
              if (!free((pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2)) continue;
              const ha = gH(pa[0], pa[1]), hb = gH(pb[0], pb[1]), col = jit(mix(crop.c, [90, 80, 40], 0.25), R, 0.05);
              O.triC([pa[0] - X0, ha, pa[1] - Y0], [pb[0] - X0, hb, pb[1] - Y0], [pb[0] - X0, hb + crop.h + 0.1, pb[1] - Y0], col, (W((u0 + u1) / 2, (v0 + v1) / 2)[0]) - X0, ha, W((u0 + u1) / 2, (v0 + v1) / 2)[1] - Y0);
              O.triC([pa[0] - X0, ha, pa[1] - Y0], [pb[0] - X0, hb + crop.h + 0.1, pb[1] - Y0], [pa[0] - X0, ha + crop.h + 0.1, pa[1] - Y0], col, (W((u0 + u1) / 2, (v0 + v1) / 2)[0]) - X0, ha, W((u0 + u1) / 2, (v0 + v1) / 2)[1] - Y0);
            }
          };
          edge(u0, v0, u1, v0); edge(u1, v0, u1, v1); edge(u1, v1, u0, v1); edge(u0, v1, u0, v0);
        } else if (crop && (crop.k === 'rows' || crop.k === 'ridge')) {
          // row crops / ploughed ridges: a prism per row, following the ground in 8 m steps
          const w = crop.sp * (crop.k === 'ridge' ? 0.45 : 0.4);
          for (let v = v0 + crop.sp / 2; v < v1; v += crop.sp) {
            const n = Math.max(1, Math.ceil((u1 - u0) / 8));
            let prev = null;
            for (let k = 0; k <= n; k++) {
              const u = u0 + (u1 - u0) * k / n, L = W(u, v - w), Rr = W(u, v + w), M = W(u, v);
              const hg = Math.max(gH(L[0], L[1]), gH(Rr[0], Rr[1]), gH(M[0], M[1])) + 0.02;
              const hh = crop.h * (0.94 + R() * 0.12), tw = crop.k === 'ridge' ? 0.15 : 0.45;
              const TL = W(u, v - w * tw), TR = W(u, v + w * tw);
              const cur = { L: [L[0] - X0, hg, L[1] - Y0], Rr: [Rr[0] - X0, hg, Rr[1] - Y0], TL: [TL[0] - X0, hg + hh, TL[1] - Y0], TR: [TR[0] - X0, hg + hh, TR[1] - Y0], m: M };
              if (prev) {
                const mx = (prev.m[0] + M[0]) / 2, my = (prev.m[1] + M[1]) / 2;
                if (free(mx, my)) {
                  const col = jit(crop.c, R, 0.04), top = mix(col, [230, 240, 160], 0.12), ox = mx - X0, oz = my - Y0, oy = hg;
                  O.triC(prev.L, cur.L, cur.TL, col, ox, oy, oz); O.triC(prev.L, cur.TL, prev.TL, col, ox, oy, oz);
                  O.triC(prev.Rr, cur.Rr, cur.TR, col, ox, oy, oz); O.triC(prev.Rr, cur.TR, prev.TR, col, ox, oy, oz);
                  O.triC(prev.TL, cur.TL, cur.TR, top, ox, oy - 5, oz); O.triC(prev.TL, cur.TR, prev.TR, top, ox, oy - 5, oz);
                }
              }
              prev = cur;
            }
          }
        } else if (crop && crop.k === 'stubble') {
          // harvested: round hay bales lying in the stubble
          const n = 6 + h % 14;
          for (let q = 0; q < n; q++) {
            const hq = SW.hash3(q, h, 91), u = u0 + 6 + (hq & 1023) / 1023 * (u1 - u0 - 12), v = v0 + 6 + ((hq >>> 10) & 1023) / 1023 * (v1 - v0 - 12), P = W(u, v);
            if (!free(P[0], P[1])) continue;
            const gg = gH(P[0], P[1]), a = ((hq >>> 20) & 255) / 255 * 3.14;
            box(O, P[0] - X0, P[1] - Y0, Math.cos(a), Math.sin(a), 0.65, 0.75, gg - 0.1, gg + 1.45, hex('#c9a64b'), hex('#d8b960'));
          }
        } else if (ft < 4) {
          // pasture: post-and-rail fence round the field, grazing animals at the same spots as on the map
          const fence = hex('#8a7356'), edge = (ua, va2, ub, vb2) => {
            const L = Math.hypot(ub - ua, vb2 - va2), n = Math.max(1, Math.ceil(L / 3.5));
            for (let k = 0; k < n; k++) {
              const pa = W(ua + (ub - ua) * k / n, va2 + (vb2 - va2) * k / n), pb = W(ua + (ub - ua) * (k + 1) / n, va2 + (vb2 - va2) * (k + 1) / n);
              if (!free(pa[0], pa[1])) continue;
              const ha = gH(pa[0], pa[1]), hb = gH(pb[0], pb[1]);
              box(O, pa[0] - X0, pa[1] - Y0, cs, sn, 0.07, 0.07, ha - 0.3, ha + 1.25, fence);
              if (!free(pb[0], pb[1])) continue;
              for (const y of [0.55, 1.05]) {
                const A = [pa[0] - X0, ha + y, pa[1] - Y0], B = [pb[0] - X0, hb + y, pb[1] - Y0];
                O.quad(A, B, [B[0], B[1] + 0.1, B[2]], [A[0], A[1] + 0.1, A[2]], fence);
              }
            }
          };
          edge(u0, v0, u1, v0); edge(u1, v0, u1, v1); edge(u1, v1, u0, v1); edge(u0, v1, u0, v0);
          const n = 3 + (h >>> 20) % 9;
          for (let q = 0; q < n; q++) {
            const hq = SW.hash3(q, h, 77), u = la + 8 + (hq & 1023) / 1023 * (lb - la - 16), v = va + 8 + ((hq >>> 10) & 1023) / 1023 * (vb - va - 16), P = W(u, v);
            if (!free(P[0], P[1])) continue;
            animal(O, P[0] - X0, P[1] - Y0, gH(P[0], P[1]), ((hq >>> 20) & 1023) / 1023 * 6.28, (h >>> 8) % 10, SW.hash3(q, h, 78));
          }
        } else if (ft < 6) {
          for (let u = la + 6; u < lb - 4; u += 7) for (let v = va + 6; v < vb - 4; v += 7) {
            const P = W(u, v); if (!free(P[0], P[1])) continue;
            tree(O, P[0] - X0, P[1] - Y0, gH(P[0], P[1]) - 0.1, 'fruit', SW.hash3(Math.round(P[0]), Math.round(P[1]), 41), 1);
          }
        } else {
          for (let u = la + 5; u < lb - 3; u += 9) for (let v = va + 5; v < vb - 3; v += 9) {
            const hq = SW.hash3(Math.round(u), Math.round(v), h), P = W(u + (hq & 7) - 3, v + ((hq >>> 3) & 7) - 3);
            if (!free(P[0], P[1])) continue;
            tree(O, P[0] - X0, P[1] - Y0, gH(P[0], P[1]) - 0.1, pickSp(SPECIES.forest, (hq >>> 8) / 16777216), hq, 1);
          }
        }
        yield;
      }
      if (near) yield* buildFarmsteads(out, X0, Y0);
    }
    // cows (most), sheep, horses: simple boxes with legs
    function animal(O, x, z, g, a, herd, seed) {
      const R = SW.rng(seed), ux = Math.cos(a), uy = Math.sin(a), vx = -uy, vy = ux;
      const kind = herd < 6 ? 'cow' : herd < 9 ? 'sheep' : 'horse';
      const S2 = kind === 'sheep' ? { L: 0.65, W: 0.4, B0: 0.45, B1: 1.05, col: hex(R() < 0.85 ? '#ece8dc' : '#3a3633'), head: hex('#3a3633') }
        : kind === 'horse' ? { L: 1.15, W: 0.33, B0: 0.95, B1: 1.65, col: hex(['#6b4a2e', '#3b2a1e', '#a07a50', '#d8d2c6'][R() * 4 | 0]) }
        : { L: 1.2, W: 0.45, B0: 0.75, B1: 1.5, col: hex(['#3b3430', '#6d4a32', '#f2efe8', '#8a5a3a'][R() * 4 | 0]) };
      const legC = kind === 'sheep' ? hex('#3a3633') : mix(S2.col, [40, 35, 30], 0.4);
      box(O, x, z, ux, uy, S2.L, S2.W, g + S2.B0, g + S2.B1, S2.col);
      if (kind === 'cow' && R() < 0.6) box(O, x + ux * 0.2 + vx * 0.01, z + uy * 0.2 + vy * 0.01, ux, uy, 0.45, S2.W + 0.01, g + S2.B0 + 0.2, g + S2.B1 - 0.1, hex('#f2efe8'));   // patches
      for (const [du, dv] of [[0.8, 1], [0.8, -1], [-0.8, 1], [-0.8, -1]]) box(O, x + ux * du * S2.L + vx * dv * S2.W * 0.6, z + uy * du * S2.L + vy * dv * S2.W * 0.6, ux, uy, 0.08, 0.08, g - 0.1, g + S2.B0 + 0.05, legC);
      const grazing = R() < 0.6, hx = x + ux * (S2.L + 0.3), hz = z + uy * (S2.L + 0.3);
      box(O, hx, hz, ux, uy, kind === 'horse' ? 0.35 : 0.28, 0.2, g + (grazing ? 0.15 : S2.B1 - 0.35), g + (grazing ? 0.55 : S2.B1 + 0.15), S2.head || S2.col);
    }
    // farmsteads: farmhouse, barns and sheds with pitched roofs, silos, ponds and the farmyard
    function* buildFarmsteads(out, X0, Y0) {
      const O = out.obj, F = out.flat, FR = 3000;
      for (let rj = Math.floor((Y0 - 200) / FR); rj <= Math.floor((Y0 + CS + 200) / FR); rj++)
        for (let ri = Math.floor((X0 - 200) / FR); ri <= Math.floor((X0 + CS + 200) / FR); ri++)
          for (const fm of world.farmsteads(ri, rj)) {
            if (fm.x < X0 || fm.x >= X0 + CS || fm.y < Y0 || fm.y >= Y0 + CS) continue;
            const L = world.farmLayout(fm), R = SW.rng(fm.seed), W = (u, v) => [fm.x + u * fm.ca - v * fm.sa, fm.y + u * fm.sa + v * fm.ca];
            const yd = L.yard, yc = W((yd[0] + yd[2]) / 2, (yd[1] + yd[3]) / 2);
            const fr = { ux: fm.ca, uy: fm.sa };
            // gravel farmyard
            {
              const n = 6, P = [];
              for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const q = W(yd[0] + (yd[2] - yd[0]) * i / n, yd[1] + (yd[3] - yd[1]) * j / n); P.push([q[0] - X0, Math.max(drape(q[0], q[1], 8, 8), drape(q[0], q[1], 16, 8)) + 0.12, q[1] - Y0]); }
              for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) F.quad(P[j * 7 + i], P[j * 7 + i + 1], P[(j + 1) * 7 + i + 1], P[(j + 1) * 7 + i], hex('#c4b896'));
            }
            const houseW = hex(['#efe6d2', '#e8d9bf', '#f3efe6', '#d9c4a3'][R() * 4 | 0]), houseR = hex(['#8e3b2a', '#6b4a3a', '#5a5f66'][R() * 3 | 0]);
            const barnW = hex(['#9b3a2e', '#7d5a3c', '#a8a39a', '#6f7d6a'][R() * 4 | 0]), barnR = hex(['#5a5f66', '#7a3a2e', '#8c8f94'][R() * 3 | 0]);
            for (const B of L.B) {
              const c = W((B[0] + B[2]) / 2, (B[1] + B[3]) / 2), ha = (B[2] - B[0]) / 2, hc = (B[3] - B[1]) / 2, g = drape(c[0], c[1], 8, Math.max(ha, hc));
              const house = B[6] === 'h', glass = B[6] === 'g', H = house ? B[4] * 3 + 0.6 : glass ? 3.2 : Math.min(7, 3.8 + Math.min(ha, hc) * 0.12);
              building(out, X0, Y0, c[0], c[1], fr.ux, fr.uy, ha, hc, g - 1, g + H, house ? houseW : glass ? hex('#d6e8ec') : barnW, house ? houseR : glass ? hex('#e3eef0') : barnR, null,
                `${B[5]} · ${fm.name} · ${B[4]} floor${B[4] > 1 ? 's' : ''}`, g, { floors: B[4], style: house ? 0 : glass ? 2 : 4, front: -1, gable: true, pitch: glass ? 0.35 : house ? 0.75 : 0.45 });
            }
            for (const [u, v, r] of L.silos) {
              const c = W(u, v), g = meshH(c[0], c[1]), H = 12 + r * 1.2, n = 10, x = c[0] - X0, z = c[1] - Y0, col = hex('#cfccc6');
              for (let k = 0; k < n; k++) {
                const a0 = k / n * 6.2832, a1 = (k + 1) / n * 6.2832, p0 = [x + Math.cos(a0) * r, z + Math.sin(a0) * r], p1 = [x + Math.cos(a1) * r, z + Math.sin(a1) * r];
                O.wall(p0[0], p0[1], p1[0], p1[1], g - 0.5, g + H, k % 2 ? col : mix(col, [150, 150, 150], 0.12), 0, 0, 0, x, z);
                O.triC([p0[0], g + H, p0[1]], [p1[0], g + H, p1[1]], [x, g + H + r * 0.55, z], hex('#b9b6b0'), x, g + H - 1, z);
              }
              out.blds.push({ x: c[0], y: c[1], ux: 1, uy: 0, ha: r * 0.9, hc: r * 0.9, y0: g - 0.5, y1: g + H + r * 0.55, label: `Grain silo · ${fm.name} · ${Math.round(H)} m` });
            }
            for (const pd of (L.ponds || [])) {
              const P = [W(pd[0], pd[1]), W(pd[2], pd[1]), W(pd[2], pd[3]), W(pd[0], pd[3])], g = Math.min(...P.map(q => meshH(q[0], q[1]))) + 0.15;
              F.quad(...P.map(q => [q[0] - X0, g, q[1] - Y0]), WATER, KIND.WATER);
            }
            yield;
          }
    }

    // city: street surface over each street cell, sidewalks, block grounds, buildings and park trees
    function* buildCity(out, X0, Y0, cities) {
      const F = out.flat, O = out.obj, p = [0, 0], q = [0, 0];
      for (const c of cities) {
        // which cells have their centre in this chunk
        let lx0 = 1e9, ly0 = 1e9, lx1 = -1e9, ly1 = -1e9;
        for (const [x, y] of [[X0, Y0], [X0 + CS, Y0], [X0 + CS, Y0 + CS], [X0, Y0 + CS]]) { world.toLocal(c, x, y, q); lx0 = Math.min(lx0, q[0]); lx1 = Math.max(lx1, q[0]); ly0 = Math.min(ly0, q[1]); ly1 = Math.max(ly1, q[1]); }
        const nR = world.cellRange(c);
        const i0 = Math.max(-nR, Math.floor((lx0 - c.S) / c.S)), i1 = Math.min(nR, Math.floor((lx1 + c.S) / c.S)), j0 = Math.max(-nR, Math.floor((ly0 - c.S) / c.S)), j1 = Math.min(nR, Math.floor((ly1 + c.S) / c.S));
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
          const cl = world.cell(c, i, j);
          if (!cl) continue;
          world.toWorld(c, (cl.x0 + cl.x1) / 2, (cl.y0 + cl.y1) / 2, p);
          if (p[0] < X0 || p[0] >= X0 + CS || p[1] < Y0 || p[1] >= Y0 + CS) continue;
          cellSurface(out, X0, Y0, c, cl);
          for (const b of world.blocks(c, cl)) blockGeometry(out, X0, Y0, c, b);
          yield;
        }
      }
      // villages and small places along the roads
      for (const pl of world.placesInRect(X0, Y0, X0 + CS, Y0 + CS)) {
        if (pl.x < X0 || pl.x >= X0 + CS || pl.y < Y0 || pl.y >= Y0 + CS || !/^(village|fishing|resort|rest|lodge|beach|hut)$/.test(pl.type)) continue;
        let Lay; try { Lay = world.placeLayout(pl); } catch (e) { continue; }
        for (const B of Lay.B) {
          const u = (B[0] + B[2]) / 2, v = (B[1] + B[3]) / 2, x = pl.x + u * pl.ca - v * pl.sa, y = pl.y + u * pl.sa + v * pl.ca;
          const ha = (B[2] - B[0]) / 2, hc = (B[3] - B[1]) / 2, g = drape(x, y, 8, Math.max(ha, hc)), H = (B[4] || 1) * 3.2 + 1.2;
          const wall = B[6] === 'h' ? hex('#e8dcc6') : B[6] === 'c' ? hex('#efe9dc') : hex('#d9d4cb'), roof = B[6] === 'h' ? hex('#a9472f') : hex('#6a6c70');
          building(out, X0, Y0, x, y, pl.ca, pl.sa, ha, hc, g - 1.5, g + H, wall, roof, null, `${B[5] || 'Building'} · ${B[4] || 1} floor${(B[4] || 1) > 1 ? 's' : ''} · ${Math.round(H)} m`, g, { floors: B[4] || 1, style: B[6] === 'h' ? 0 : B[6] === 'c' ? 1 : 0, front: -1, gable: B[6] === 'h' });
        }
        yield;
      }
    }
    function cellSurface(out, X0, Y0, c, cl) {
      const F = out.flat, p = [0, 0], st = 8, ART = SW.ART;
      const nx = Math.max(1, Math.ceil((cl.x1 - cl.x0) / st)), ny = Math.max(1, Math.ceil((cl.y1 - cl.y0) / st));
      const open = cl.nearRiver ? OPENRIVER : cl.nearRail ? RAILLAND : null;
      const G = [];
      for (let b = 0; b <= ny; b++) for (let a = 0; a <= nx; a++) {
        const lx = cl.x0 + (cl.x1 - cl.x0) * a / nx, ly = cl.y0 + (cl.y1 - cl.y0) * b / ny;
        world.toWorld(c, lx, ly, p);
        const ring = Math.min(lx - cl.x0, cl.x1 - lx, ly - cl.y0, cl.y1 - ly) < ART + 2;
        let h = topGround(p[0], p[1], 5) + 0.15;
        // arterials over a river become bridges
        if (ring && cl.nearRiver && world.riverDist(p[0], p[1]) < 4) h += 3;
        G.push([p[0] - X0, h, p[1] - Y0, !ring && open ? open : ring ? ARTERIAL : ASPHALT]);
      }
      const W1 = nx + 1;
      for (let b = 0; b < ny; b++) for (let a = 0; a < nx; a++) {
        const A = G[b * W1 + a], B = G[b * W1 + a + 1], C = G[(b + 1) * W1 + a + 1], D = G[(b + 1) * W1 + a];
        const col = [A, B, C, D].some(v => v[3] === ARTERIAL) ? ARTERIAL : A[3];
        F.quad([A[0], A[1], A[2]], [B[0], B[1], B[2]], [C[0], C[1], C[2]], [D[0], D[1], D[2]], col);
      }
      for (const v of G) out.surf.push(v[0] + X0, v[2] + Y0, 9, v[1]);
    }
    // a draped rectangle in a block frame
    function frameRect(F, X0, Y0, f, a0, b0, a1, b1, lift, col, st = 8) {
      const nx = Math.max(1, Math.ceil((a1 - a0) / st)), ny = Math.max(1, Math.ceil((b1 - b0) / st)), p = [0, 0], G = [];
      for (let b = 0; b <= ny; b++) for (let a = 0; a <= nx; a++) {
        world.rigid(f, a0 + (a1 - a0) * a / nx, b0 + (b1 - b0) * b / ny, p);
        G.push([p[0] - X0, topGround(p[0], p[1], st / 2 + 1) + lift, p[1] - Y0]);
      }
      const W1 = nx + 1;
      for (let b = 0; b < ny; b++) for (let a = 0; a < nx; a++) F.quad(G[b * W1 + a], G[b * W1 + a + 1], G[(b + 1) * W1 + a + 1], G[(b + 1) * W1 + a], col);
    }
    function blockGeometry(out, X0, Y0, c, b) {
      const f = world.frame(c, b), [x0, y0, x1, y1] = b.B, F = out.flat;
      frameRect(F, X0, Y0, f, x0 - 2.5, y0 - 2.5, x1 + 2.5, y1 + 2.5, 0.3, SIDEWALK);
      const gc = hex((BLOCK[b.type] || (SW.FAC[b.type] && SW.FAC[b.type].ground) || BLOCK.res));
      frameRect(F, X0, Y0, f, x0, y0, x1, y1, 0.36, b.type === 'park' || b.type === 'cemetery' || b.type === 'suburb' ? gc : mix(gc, [184, 180, 172], 0.2));
      const list = world.buildings(c, b), p = [0, 0];
      const nm = world.blockName ? world.blockName(c, b) : '';
      list.forEach((B, idx) => {
        const u = (B[0] + B[2]) / 2, v = (B[1] + B[3]) / 2;
        world.rigid(f, u, v, p);
        const ha = (B[2] - B[0]) / 2, hc = (B[3] - B[1]) / 2;
        if (ha < 0.5 || hc < 0.5) return;
        const g0 = Math.min(meshH(p[0], p[1]), meshH(p[0] + f.ux * ha, p[1] + f.uy * ha), meshH(p[0] - f.ux * ha, p[1] - f.uy * ha));
        const g1 = drape(p[0], p[1], 8, Math.max(ha, hc));
        let fc = null;
        try { fc = world.facade(c, b, idx); } catch (e) { fc = null; }
        const wall = fc && fc.wall ? hex(fc.wall[1]) : hex('#d8d2c8'), roof = fc && fc.roof ? hex(fc.roof[1]) : hex('#77787c'), acc = fc && fc.accent ? hex(fc.accent[1]) : null;
        const label = `${nm && idx === 0 ? nm + ' — ' : ''}${USES[B[5]] || 'Building'} · ${B[6]} floor${B[6] > 1 ? 's' : ''} · ${Math.round(B[4])} m${fc && fc.wall ? ' · ' + fc.wall[0] : ''}`;
        let style = STYLE_OF[USES[B[5]]]; if (style === undefined) style = 1;
        if (B[9] && style <= 1) style = 3;                      // flats or offices over shops
        building(out, X0, Y0, p[0], p[1], f.ux, f.uy, ha, hc, g0 - 1, g1 + 0.36 + B[4], wall, roof, acc, label, g1 + 0.36, { floors: B[6], style, front: B[7] === undefined ? -1 : B[7] });
      });
      // trees in parks, cemeteries, gardens
      if (/^(park|cemetery|vacant|suburb|plaza)$/.test(b.type)) {
        for (const t of world.trees(c, b)) { world.rigid(f, t[0], t[1], p); const sd = SW.hash3(Math.round(p[0]), Math.round(p[1]), 5); tree(out.obj, p[0] - X0, p[1] - Y0, drape(p[0], p[1], 8, 1) + 0.36, pickSp(SPECIES.park, (sd >>> 8) / 16777216), sd, clamp(t[2] / 3.2, 0.6, 1.3)); }
      }
    }
    // facade style from what the building is used for
    const STYLE_OF = (() => {
      const m = {}, set = (st, names) => names.split('|').forEach(n => m[n] = st);
      set(0, 'House|Apartment block|Hotel|Nursing home|Barracks|Kindergarten|Clubhouse|Embassy');
      set(1, 'Office tower|School|Hospital|Police station|City hall|Government office|Courthouse|Post office|University building|Public library|Museum|Health clinic|Prison block|Community centre|Ministry|Parliament|Place of worship');
      set(3, 'Shop|Commercial building|Market hall|Cinema|Theatre|Shopping mall|Convention centre|Opera house|Fuel station|Bus terminal|Train station|Airport terminal');
      set(4, 'Warehouse|Factory|Hangar|Bus depot|Recycling centre|Sports hall|Swimming-pool building|Animal house|Stables|Power plant|Water treatment building|Sewage works building|Fire station');
      set(5, 'Electrical substation|Water tower|Telecom tower|Data centre|Grandstand|Fairground ride');
      set(2, 'Glasshouse|Control tower');
      return m;
    })();
    const BAY = [3.2, 3.6, 1.6, 3.4, 6.0, 4.0];
    // f = { floors, style, front: wall index (0..3) facing the street, or -1 }
    function building(out, X0, Y0, x, y, ux, uy, ha, hc, y0, y1, wall, roof, acc, label, base = y0, f = null) {
      const O = out.obj, vx = -uy, vy = ux, cx = x - X0, cz = y - Y0;
      const C = [[cx - ux * ha - vx * hc, cz - uy * ha - vy * hc], [cx + ux * ha - vx * hc, cz + uy * ha - vy * hc], [cx + ux * ha + vx * hc, cz + uy * ha + vy * hc], [cx - ux * ha + vx * hc, cz - uy * ha + vy * hc]];
      let floors = Math.max(1, Math.min(250, (f && f.floors) || Math.max(1, Math.round((y1 - base) / 3.2))));
      let style = f ? f.style : 0;
      if (style === 1 && floors >= 12) style = 2;              // high-rise offices are glazed
      if ((y1 - base) / floors > 4.6 && style !== 2 && style !== 4 && style !== 5) {
        // double-height storeys (halls, atria, lofts): windows keep a human scale, two tiers per storey
        floors = Math.max(1, Math.min(250, Math.round((y1 - base) / 3.6)));
      }
      const fh = (y1 - base) / floors;
      const bayW = style === 2 ? 1.6 : BAY[style];
      for (let k = 0; k < 4; k++) {
        const a = C[k], b = C[(k + 1) % 4], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
        let nx = b[1] - a[1], nz = -(b[0] - a[0]); const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
        if (((a[0] + b[0]) / 2 - cx) * nx + ((a[1] + b[1]) / 2 - cz) * nz < 0) { nx = -nx; nz = -nz; }
        // whole window bays only, centred on the wall with plain corners
        const bays = L < 2.4 ? 0 : Math.max(0, Math.min(255, Math.floor((L - 0.9) / bayW))), mar = (L - bays * bayW) / 2;
        const isFront = f && (f.front === k || (f.front < 0 && k === 0)) ? 8 : 0;
        const P = [[a, y0, -mar], [b, y0, L - mar], [b, y1, L - mar], [a, y1, -mar]];
        for (const q of [0, 1, 2, 0, 2, 3]) {
          const [pt, yy, uu] = P[q];
          O.v(pt[0], yy, pt[1], nx, 0, nz, wall, bays, floors, KIND.FACADE, style + isFront, bays ? uu / bayW : -1, (yy - base) / fh);
        }
        // accent: a fascia over shop fronts, otherwise a cornice at the top
        if (acc && L > 2) {
          const ya = style === 3 && floors > 1 ? base + fh - 0.45 : y1 - 0.7, yb = ya + 0.55;
          const o = 0.06, A = [a[0] + nx * o, a[1] + nz * o], B2 = [b[0] + nx * o, b[1] + nz * o];
          O.wall(A[0], A[1], B2[0], B2[1], ya, yb, acc, 0, 0, 0, cx, cz);
        }
      }
      let yTop = y1;
      if (f && f.gable) {    // pitched roof along the long side, gable ends in the wall colour
        const alongU = ha >= hc, rh = Math.min(6, Math.min(ha, hc) * (f.pitch || 0.6)), yr = y1 + rh;
        const Y = q => [q[0], y1, q[1]], c0 = Y(C[0]), c1 = Y(C[1]), c2 = Y(C[2]), c3 = Y(C[3]);
        let Ra, Rb;
        if (alongU) { Ra = [cx - ux * ha, yr, cz - uy * ha]; Rb = [cx + ux * ha, yr, cz + uy * ha];
          O.triC(c0, c1, Rb, roof, cx, y1, cz); O.triC(c0, Rb, Ra, roof, cx, y1, cz); O.triC(c2, c3, Ra, roof, cx, y1, cz); O.triC(c2, Ra, Rb, roof, cx, y1, cz);
          O.triC(c1, c2, Rb, wall, cx, y1, cz); O.triC(c3, c0, Ra, wall, cx, y1, cz); }
        else { Ra = [cx - vx * hc, yr, cz - vy * hc]; Rb = [cx + vx * hc, yr, cz + vy * hc];
          O.triC(c1, c2, Rb, roof, cx, y1, cz); O.triC(c1, Rb, Ra, roof, cx, y1, cz); O.triC(c3, c0, Ra, roof, cx, y1, cz); O.triC(c3, Ra, Rb, roof, cx, y1, cz);
          O.triC(c0, c1, Ra, wall, cx, y1, cz); O.triC(c2, c3, Rb, wall, cx, y1, cz); }
        yTop = yr;
      } else O.quad([C[0][0], y1, C[0][1]], [C[1][0], y1, C[1][1]], [C[2][0], y1, C[2][1]], [C[3][0], y1, C[3][1]], roof);
      if (!(f && f.gable) && y1 - base > 20 && ha > 6 && hc > 6) box(O, cx, cz, ux, uy, ha * 0.3, hc * 0.3, y1, y1 + 3, hex('#9a9ca0'));   // rooftop plant room
      out.blds.push({ x, y, ux, uy, ha, hc, y0, y1: yTop, label });
    }
    // ------------------------------------------------------------ vegetation: species with randomised shapes
    const GREENS = ['#3f7f34', '#4c8c3a', '#5b9a45', '#356e2e', '#6a9f45', '#2f6b3a', '#7aa84a', '#4a7f3c', '#58903f'].map(hex);
    const AUTUMN = ['#c9822f', '#b8452e', '#d6b23a', '#a8642a'].map(hex);
    const SPECIES = {
      forest: [['oak', 3], ['maple', 3], ['birch', 2], ['spruce', 1], ['pine', 1], ['poplar', 0.5], ['shrub', 0.8]],
      taiga: [['spruce', 5], ['fir', 2.5], ['pine', 1.5], ['birch', 1]],
      jungle: [['jungle', 6], ['palm', 2], ['shrub', 2]],
      savanna: [['acacia', 7], ['shrub', 3]],
      marsh: [['willow', 5], ['shrub', 3], ['birch', 2]],
      grass: [['oak', 4], ['maple', 3], ['poplar', 1.5], ['shrub', 1.5]],
      park: [['maple', 3.5], ['oak', 2.5], ['poplar', 1.5], ['birch', 1.5], ['pine', 1]],
    };
    const pickSp = (list, r) => { let t = list.reduce((q, e) => q + e[1], 0) * r; for (const [n, w] of list) if ((t -= w) <= 0) return n; return list[list.length - 1][0]; };
    const jit = (c, R, a = 0.08) => { const f = 1 + (R() - 0.5) * 2 * a; return [c[0] * f, c[1] * f, c[2] * f]; };
    // an irregular low-poly crown: two jittered rings between a top and a bottom point
    function blob(O, x, y, z, rx, ry, rz, col, R, n = 7) {
      const top = [x + (R() - 0.5) * rx * 0.3, y + ry, z + (R() - 0.5) * rz * 0.3], bot = [x, y - ry * 0.75, z], r1 = [], r2 = [], a0 = R() * 6.2832;
      for (let k = 0; k < n; k++) {
        const a = a0 + k / n * 6.2832, a2 = a + Math.PI / n, j1 = 0.8 + R() * 0.35, j2 = 0.85 + R() * 0.3;
        r1.push([x + Math.cos(a) * rx * 0.8 * j1, y + ry * (0.38 + R() * 0.15), z + Math.sin(a) * rz * 0.8 * j1]);
        r2.push([x + Math.cos(a2) * rx * j2, y - ry * (0.1 + R() * 0.12), z + Math.sin(a2) * rz * j2]);
      }
      const lt = mix(col, [235, 245, 200], 0.1), dk = mix(col, [20, 30, 15], 0.32);
      for (let k = 0; k < n; k++) {
        const k1 = (k + 1) % n;
        O.triC(r1[k], r1[k1], top, jit(lt, R), x, y, z);
        O.triC(r1[k], r2[k], r1[k1], jit(col, R), x, y, z);
        O.triC(r1[k1], r2[k], r2[k1], jit(col, R), x, y, z);
        O.triC(r2[k], bot, r2[k1], dk, x, y, z);
      }
    }
    function cone(O, x, y0, z, r, h, col, R, n = 7) {
      const apex = [x + (R() - 0.5) * r * 0.15, y0 + h, z + (R() - 0.5) * r * 0.15], ring = [], a0 = R() * 6.2832;
      for (let k = 0; k < n; k++) { const a = a0 + k / n * 6.2832, j = 0.85 + R() * 0.3; ring.push([x + Math.cos(a) * r * j, y0 + (R() - 0.5) * h * 0.08, z + Math.sin(a) * r * j]); }
      const dk = mix(col, [15, 25, 15], 0.35);
      for (let k = 0; k < n; k++) { const k1 = (k + 1) % n; O.triC(ring[k], ring[k1], apex, jit(col, R), x, y0 + h * 0.3, z); O.triC(ring[k], ring[k1], [x, y0 - h * 0.04, z], dk, x, y0 + h * 0.3, z); }
    }
    const trunk = (O, x, z, g, w, top, col) => box(O, x, z, 1, 0, w, w, g - 0.4, top, col);
    // one tree. sp = species name, seed = its own random seed, sc = size factor
    function tree(O, x, z, g, sp, seed, sc = 1) {
      const R = SW.rng(seed | 0), s = sc * (0.75 + R() * 0.5), U = (a, b) => a + (b - a) * R();
      const bark = mix(hex('#5d4330'), hex('#7a5a3c'), R()), green = () => GREENS[Math.floor(R() * GREENS.length)];
      switch (sp) {
        case 'oak': {
          const th = U(2, 3.5) * s, rx = U(3, 4.6) * s, cy = g + th + rx * 0.55, col = green();
          trunk(O, x, z, g, 0.32 * s, cy, bark);
          blob(O, x, cy, z, rx, rx * U(0.7, 0.9), rx * U(0.85, 1.1), col, R);
          for (let q = 0, n = 1 + (R() * 2.2 | 0); q < n; q++) { const a = R() * 6.28, d = rx * U(0.4, 0.65); blob(O, x + Math.cos(a) * d, cy + U(-0.3, 0.8) * rx * 0.4, z + Math.sin(a) * d, rx * U(0.5, 0.7), rx * U(0.45, 0.6), rx * U(0.5, 0.7), jit(col, R, 0.12), R, 6); }
          return;
        }
        case 'maple': {
          const th = U(2.2, 3.5) * s, rx = U(2.6, 3.8) * s, cy = g + th + rx * 0.7;
          const col = R() < 0.12 ? AUTUMN[Math.floor(R() * AUTUMN.length)] : green();
          trunk(O, x, z, g, 0.25 * s, cy, bark);
          blob(O, x, cy, z, rx, rx * U(0.85, 1.15), rx * U(0.9, 1.1), col, R, 8);
          return;
        }
        case 'birch': {
          const th = U(3, 5) * s, white = hex('#e6e2d8'), col = mix(hex('#8fbf5a'), hex('#a9c96a'), R());
          trunk(O, x, z, g, 0.14 * s, g + th + 4 * s, white);
          for (let q = 0; q < 3; q++) blob(O, x + U(-0.8, 0.8) * s, g + th + q * 1.5 * s, z + U(-0.8, 0.8) * s, U(1.3, 2) * s * (1 - q * 0.2), U(1.2, 1.7) * s, U(1.3, 2) * s * (1 - q * 0.2), jit(col, R), R, 6);
          return;
        }
        case 'poplar': {
          const ry = U(5, 8) * s, rx = U(1.4, 2.1) * s;
          trunk(O, x, z, g, 0.22 * s, g + 2 + ry, bark);
          blob(O, x, g + 1.5 * s + ry * 0.8, z, rx, ry, rx, green(), R, 7);
          return;
        }
        case 'spruce': {
          const H = U(10, 18) * s, r0 = U(2.4, 3.4) * s, tiers = 3 + (R() * 2 | 0), col = mix(hex('#24503a'), hex('#3a6a4a'), R());
          trunk(O, x, z, g, 0.22 * s, g + 2, bark);
          for (let t = 0; t < tiers; t++) { const f = t / tiers; cone(O, x, g + 1.2 * s + f * H * 0.62, z, r0 * (1 - f * 0.62), H * (0.5 - f * 0.12), jit(col, R, 0.06), R, 7); }
          return;
        }
        case 'fir': {
          const H = U(12, 20) * s, col = mix(hex('#2c5a3e'), hex('#3d6b48'), R());
          trunk(O, x, z, g, 0.2 * s, g + 1.5, bark);
          cone(O, x, g + 1.2, z, U(1.6, 2.4) * s, H, col, R, 6);
          return;
        }
        case 'pine': {
          const th = U(7, 12) * s, col = mix(hex('#355f38'), hex('#4b7444'), R());
          trunk(O, x, z, g, 0.22 * s, g + th + 1, mix(bark, [150, 90, 60], 0.35));
          blob(O, x, g + th + 1, z, U(2.4, 3.4) * s, U(1.2, 1.7) * s, U(2.4, 3.4) * s, col, R, 7);
          if (R() < 0.6) blob(O, x + U(-1.5, 1.5) * s, g + th - 0.6, z + U(-1.5, 1.5) * s, U(1.4, 2) * s, 1 * s, U(1.4, 2) * s, jit(col, R), R, 5);
          return;
        }
        case 'jungle': {
          const th = U(12, 22) * s, col = mix(hex('#1f6a2c'), hex('#2f8a3a'), R());
          trunk(O, x, z, g, 0.45 * s, g + th + 1, mix(bark, [180, 170, 150], 0.3));
          blob(O, x, g + th + 1.5, z, U(5, 7.5) * s, U(2.2, 3.2) * s, U(5, 7.5) * s, col, R, 8);
          if (R() < 0.7) blob(O, x + U(-3, 3) * s, g + th - 2, z + U(-3, 3) * s, U(3, 4.5) * s, U(1.8, 2.5) * s, U(3, 4.5) * s, jit(col, R, 0.12), R, 6);
          return;
        }
        case 'palm': {
          const th = U(7, 12) * s, lx = U(-0.12, 0.12) * th, lz = U(-0.12, 0.12) * th, tx = x + lx, tz = z + lz, ty = g + th;
          box(O, x + lx * 0.25, z + lz * 0.25, 1, 0, 0.2 * s, 0.2 * s, g - 0.4, g + th * 0.5, mix(bark, [170, 150, 120], 0.4));
          box(O, x + lx * 0.75, z + lz * 0.75, 1, 0, 0.17 * s, 0.17 * s, g + th * 0.45, ty + 0.2, mix(bark, [170, 150, 120], 0.4));
          const col = mix(hex('#3f8a35'), hex('#5aa040'), R()), n = 7 + (R() * 3 | 0);
          for (let k = 0; k < n; k++) {
            const a = k / n * 6.2832 + R() * 0.4, ca = Math.cos(a), sa = Math.sin(a), L = U(4, 5.5) * s, w = 0.7 * s, d = U(1.2, 2.4) * s;
            const mid = [tx + ca * L * 0.5, ty + 0.7, tz + sa * L * 0.5], tip = [tx + ca * L, ty - d, tz + sa * L];
            const sl = [mid[0] - sa * w, mid[1], mid[2] + ca * w], sr = [mid[0] + sa * w, mid[1], mid[2] - ca * w];
            O.triC([tx, ty, tz], sl, sr, jit(col, R), tx, ty - 3, tz); O.triC(sl, tip, sr, jit(col, R), tx, ty - 3, tz);
          }
          return;
        }
        case 'acacia': {
          const th = U(3, 5) * s, rx = U(4, 6.5) * s;
          trunk(O, x, z, g, 0.22 * s, g + th + 0.5, bark);
          blob(O, x + U(-0.5, 0.5), g + th + 0.8, z + U(-0.5, 0.5), rx, U(0.7, 1.1) * s, rx * U(0.8, 1.1), mix(hex('#6b8d3a'), hex('#8a9c45'), R()), R, 8);
          return;
        }
        case 'willow': {
          const th = U(2.4, 3.2) * s, rx = U(3.6, 4.8) * s, cy = g + th + 2.4 * s, col = mix(hex('#7fa650'), hex('#94b45e'), R()), n = 9, ring = [];
          trunk(O, x, z, g, 0.35 * s, cy, bark);
          blob(O, x, cy, z, rx, U(2, 2.8) * s, rx, col, R, 8);
          for (let k = 0; k <= n; k++) { const a = k / n * 6.2832; ring.push(a); }
          for (let k = 0; k < n; k++) {      // hanging curtain of branches
            const a0 = ring[k], a1 = ring[k + 1], ya = cy - 0.3, yb = g + U(0.8, 1.6);
            const p0 = [x + Math.cos(a0) * rx * 0.95, ya, z + Math.sin(a0) * rx * 0.95], p1 = [x + Math.cos(a1) * rx * 0.95, ya, z + Math.sin(a1) * rx * 0.95];
            const q0 = [x + Math.cos(a0) * rx * 1.05, yb, z + Math.sin(a0) * rx * 1.05], q1 = [x + Math.cos(a1) * rx * 1.05, yb, z + Math.sin(a1) * rx * 1.05];
            O.triC(p0, p1, q1, jit(col, R), x, cy - 2, z); O.triC(p0, q1, q0, jit(col, R), x, cy - 2, z);
          }
          return;
        }
        case 'fruit': {
          const th = U(1, 1.5) * s, rx = U(1.9, 2.6) * s, col = R() < 0.06 ? hex(R() < 0.5 ? '#f2d7e0' : '#f4f1ea') : green();
          trunk(O, x, z, g, 0.16 * s, g + th + rx * 0.5, bark);
          blob(O, x, g + th + rx * 0.8, z, rx, rx * U(0.7, 0.85), rx, col, R, 6);
          return;
        }
        default: {   // shrub / bush
          const rx = U(0.9, 2) * s, ry = rx * U(0.6, 0.9);
          blob(O, x, g + ry * 0.6, z, rx, ry, rx * U(0.8, 1.2), mix(green(), [60, 80, 40], 0.15), R, 6);
        }
      }
    }
    // countryside trees: forests, jungle, taiga, scattered savanna trees — never on roads, rails, rivers or in towns
    function* buildTrees(out, X0, Y0, cities) {
      const O = out.obj, occ = out.occ, G = 11;
      for (let j = 0; j < CS / G; j++) {
        for (let i = 0; i < CS / G; i++) {
          const r1 = hash2(X0 / G + i, Y0 / G + j, 71), r2 = hash2(X0 / G + i, Y0 / G + j, 72), r3 = hash2(X0 / G + i, Y0 / G + j, 73);
          if (r1 > 0.75) continue;
          const x = X0 + (i + 0.15 + r2 * 0.7) * G, y = Y0 + (j + 0.15 + r3 * 0.7) * G;
          if (occ && occ[Math.floor((y - Y0) / 8) * 64 + Math.floor((x - X0) / 8)]) continue;
          const e = world.elev(x, y, 12);
          if (e <= 0.002) continue;
          const m = world.moist(x, y); world.cover(x, y, e, m, 8);
          const cl = world.classify(e, world._forest, world._farm, world._temp, m);
          const p = cl === CL.FOREST ? 0.62 : cl === CL.JUNGLE ? 0.75 : cl === CL.TAIGA ? 0.6 : cl === CL.SAVANNA ? 0.03 : cl === CL.MARSH ? 0.06 : cl === CL.GRASS ? 0.012 : 0;
          if (r1 > p * 0.75) continue;
          if (cities.length && world.inCity(x, y, cities)) continue;
          const sd = SW.hash3(Math.round(x), Math.round(y), 9);
          const list = cl === CL.TAIGA ? SPECIES.taiga : cl === CL.JUNGLE ? SPECIES.jungle : cl === CL.SAVANNA ? SPECIES.savanna : cl === CL.MARSH ? SPECIES.marsh : cl === CL.GRASS ? SPECIES.grass : SPECIES.forest;
          tree(O, x - X0, y - Y0, meshH(x, y) - 0.2, pickSp(list, (sd >>> 8) / 16777216), sd, 1);
        }
        if (j % 6 === 5) yield;
      }
    }

    // ---------------------------------------------------------------- chunk scheduling (streamed over animation frames)
    const lodFor = d => d < 700 ? 8 : d < 1600 ? 16 : d < 2800 ? 32 : 64;
    let lastPlan = { x: 1e18, y: 1e18, h: 0, t: 0 };
    function planChunks() {
      const alt = Math.max(0, cam.h - meshH(cam.x, cam.y, 16));
      const want = new Map(), ci0 = Math.floor((cam.x - R_VIEW) / CS), ci1 = Math.floor((cam.x + R_VIEW) / CS), cj0 = Math.floor((cam.y - R_VIEW) / CS), cj1 = Math.floor((cam.y + R_VIEW) / CS);
      for (let cj = cj0; cj <= cj1; cj++) for (let ci = ci0; ci <= ci1; ci++) {
        const dx = Math.max(0, ci * CS - cam.x, cam.x - (ci + 1) * CS), dy = Math.max(0, cj * CS - cam.y, cam.y - (cj + 1) * CS), d = Math.hypot(dx, dy);
        if (d > R_VIEW) continue;
        want.set(ci + ',' + cj, { ci, cj, step: lodFor(Math.hypot(d, alt * 0.6)), d });
      }
      for (const [k, ch] of chunks) if (!want.has(k)) { dropChunk(ch); chunks.delete(k); }
      jobs = jobs.filter(j => { const w = want.get(j.key); return w && w.step === j.step; });
      for (const [k, w] of want) {
        const ch = chunks.get(k);
        if (ch && ch.step === w.step) continue;
        let j = jobs.find(j => j.key === k);
        if (!j) { j = { key: k, ci: w.ci, cj: w.cj, step: w.step, gen: null, d: w.d }; jobs.push(j); }
        j.d = w.d - (ch ? 0 : 400);   // missing chunks first, then detail upgrades
      }
      jobs.sort((a, b) => a.d - b.d);
      lastPlan = { x: cam.x, y: cam.y, h: cam.h, t: performance.now() };
    }
    function dropChunk(ch) { for (const m of Object.values(ch.meshes)) freeMesh(m); }
    function runJobs(budget) {
      const t0 = performance.now();
      while (jobs.length && performance.now() - t0 < budget) {
        const j = jobs[0];
        if (!j.gen) j.gen = buildChunk(j.ci, j.cj, j.step);
        let r;
        try { r = j.gen.next(); } catch (e) { console.error('Street View chunk', j.key, e); jobs.shift(); continue; }
        if (!r.done) continue;
        jobs.shift();
        const o = r.value, old = chunks.get(j.key);
        if (old) dropChunk(old);
        const sb = new Map();   // 32 m buckets over the surface points
        for (let q = 0; q < o.surf.length; q += 4) { const key = Math.floor(o.surf[q] / 32) * 1e6 + Math.floor(o.surf[q + 1] / 32); let a = sb.get(key); if (!a) sb.set(key, a = []); a.push(q); }
        if (opts.debug) o.flat.keep = true;
        chunks.set(j.key, { dbgFlat: opts.debug ? o.flat : null, ci: j.ci, cj: j.cj, step: j.step, meshes: { terrain: upload(o.terrain), flat: upload(o.flat), obj: upload(o.obj) }, blds: o.blds, surf: o.surf, sb, minH: o.minH, maxH: o.maxH });
      }
    }

    // ---------------------------------------------------------------- queries for the camera, car and reticle
    const nearChunks = (x, y, r) => { const out = []; for (const ch of chunks.values()) { const X0 = ch.ci * CS, Y0 = ch.cj * CS; if (x + r >= X0 && x - r < X0 + CS && y + r >= Y0 && y - r < Y0 + CS) out.push(ch); } return out; };
    // the walkable / drivable surface: terrain, sea level, road decks and bridges
    function surfaceH(x, y) {
      let h = meshH(x, y, 8);
      const bi = Math.floor(x / 32), bj = Math.floor(y / 32), g = h;
      for (const ch of nearChunks(x, y, 14)) {
        const S = ch.surf;
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
          const a = ch.sb.get((bi + di) * 1e6 + bj + dj); if (!a) continue;
          for (const k of a) { const dx = S[k] - x, dy = S[k + 1] - y, r = S[k + 2]; if (dx * dx + dy * dy < r * r && S[k + 3] > g - 0.2 && S[k + 3] < g + 8) h = Math.max(h, S[k + 3]); }
        }
      }
      return h;
    }
    const inBld = (b, x, y, m) => { const dx = x - b.x, dy = y - b.y, u = dx * b.ux + dy * b.uy, v = -dx * b.uy + dy * b.ux; return Math.abs(u) < b.ha + m && Math.abs(v) < b.hc + m; };
    function blocked(x, y, h, m) { for (const ch of nearChunks(x, y, 60)) for (const b of ch.blds) if (h < b.y1 && h > b.y0 - 3 && inBld(b, x, y, m)) return b; return null; }
    function pick() {   // the building under the reticle
      const fx = Math.sin(cam.yaw) * Math.cos(cam.pitch), fy = Math.sin(cam.pitch), fz = -Math.cos(cam.yaw) * Math.cos(cam.pitch);
      let best = null, bt = 600;
      for (const ch of nearChunks(cam.x, cam.y, 600)) for (const b of ch.blds) {
        const ox = cam.x - b.x, oy = cam.y - b.y;
        if (ox * ox + oy * oy > 360000) continue;
        // ray vs oriented box (slabs in the building frame)
        const ou = ox * b.ux + oy * b.uy, ov = -ox * b.uy + oy * b.ux, du = fx * b.ux + fz * b.uy, dv = -fx * b.uy + fz * b.ux;
        let t0 = 0, t1 = bt;
        for (const [o, d, h] of [[ou, du, b.ha], [ov, dv, b.hc], [cam.h - (b.y0 + b.y1) / 2, fy, (b.y1 - b.y0) / 2]]) {
          if (Math.abs(d) < 1e-9) { if (Math.abs(o) > h) { t0 = 1; t1 = 0; } continue; }
          let a = (-h - o) / d, c = (h - o) / d; if (a > c) [a, c] = [c, a];
          t0 = Math.max(t0, a); t1 = Math.min(t1, c);
        }
        if (t0 <= t1 && t0 < bt) { bt = t0; best = b; }
      }
      return best ? `${best.label} · ${Math.round(bt)} m away` : '';
    }

    // ---------------------------------------------------------------- spawn
    function safeSpawn(x, y) {
      // build the buildings around the point synchronously so the spawn can't land inside one
      const cities = cityList(x - 400, y - 400, x + 400, y + 400), tmp = { blds: [], surf: [], obj: new MB(16), flat: new MB(16) };
      const p = [0, 0];
      for (const c of cities) {
        world.toLocal(c, x, y, p);
        const ci = Math.floor(p[0] / c.S), cj = Math.floor(p[1] / c.S);
        for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) {
          const cl = world.cell(c, i, j); if (!cl) continue;
          for (const b of world.blocks(c, cl)) {
            const f = world.frame(c, b);
            world.buildings(c, b).forEach(B => { const q = [0, 0]; world.rigid(f, (B[0] + B[2]) / 2, (B[1] + B[3]) / 2, q); tmp.blds.push({ x: q[0], y: q[1], ux: f.ux, uy: f.uy, ha: (B[2] - B[0]) / 2, hc: (B[3] - B[1]) / 2 }); });
          }
        }
      }
      for (let r = 0; r < 3000; r += 6) {
        const n = Math.max(1, Math.floor(r / 6) * 6);
        for (let k = 0; k < n; k++) {
          const a = k / n * 6.2832, px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
          if (meshH(px, py) < 0.6) continue;
          if (tmp.blds.some(b => inBld(b, px, py, 2))) continue;
          if (world.railDist(px, py) < 5) continue;
          return [px, py];
        }
      }
      return [x, y];
    }
    const placeName = (x, y) => {
      const c = world.cityAt(x, y);
      if (c) return `${c.name}, ${world.countries[c.country].name}`;
      const pl = world.placeAt ? world.placeAt(x, y) : null;
      if (pl && pl.name) return pl.name;
      const ci = world.countryAt(x, y), near = world.citiesInRect(x - 30000, y - 30000, x + 30000, y + 30000).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
      return near ? `${(Math.hypot(near.x - x, near.y - y) / 1000).toFixed(1)} km from ${near.name}` : (world.countries[ci] ? world.countries[ci].name : 'Open country');
    };

    // ---------------------------------------------------------------- car model (local: x right, y up, -z forward)
    const carMesh = (() => {
      const m = new MB(512), red = hex('#c0392b'), dark = hex('#2b2d31'), glass = hex('#7fa6c4');
      box(m, 0, 0, 0, 1, 2.2, 0.95, 0.35, 1.05, red);                   // body (axis along -z)
      box(m, 0, 0.3, 0, 1, 1.25, 0.82, 1.05, 1.62, glass, red);        // cabin
      for (const [x, z] of [[-0.85, -1.35], [0.85, -1.35], [-0.85, 1.4], [0.85, 1.4]]) box(m, x, z, 0, 1, 0.36, 0.14, 0, 0.72, dark);
      box(m, 0, -2.18, 0, 1, 0.04, 0.7, 0.55, 0.75, hex('#f7f1c4'));    // headlights
      return upload(m);
    })();

    // ---------------------------------------------------------------- input
    const keys = new Set();
    let drag = null, locked = false, mapOn = true, closed = false;
    const HANDLED = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight', 'Space', 'KeyE', 'KeyC', 'KeyQ', 'KeyF', 'KeyH', 'Numpad8', 'Numpad2', 'Escape']);
    const onKeyDown = e => {
      if (closed) return;
      e.stopPropagation();
      if (HANDLED.has(e.code)) e.preventDefault();
      if (e.code === 'Escape') { if (!locked) close(); return; }
      if (e.repeat) { keys.add(e.code); return; }
      keys.add(e.code);
      if (e.code === 'KeyF') setMode(mode === 'fly' ? 'walk' : 'fly');
      if (e.code === 'KeyH') goHome(false);
      if (e.code === 'Numpad8') { car.cap += 10; flash(`Car speed cap ${car.cap} m/s (${Math.round(car.cap * 3.6)} km/h)`); }
      if (e.code === 'Numpad2') { car.cap = Math.max(moveSpeed, car.cap - 10); flash(`Car speed cap ${Math.round(car.cap)} m/s (${Math.round(car.cap * 3.6)} km/h)`); }
    };
    const onKeyUp = e => { if (closed) return; e.stopPropagation(); keys.delete(e.code); };
    const onBlur = () => keys.clear();
    const look = (dx, dy) => { cam.yaw += dx * 0.0026; cam.pitch = clamp(cam.pitch - dy * 0.0026, -1.5, 1.5); };
    const onDown = e => { if (e.button !== 0) return; drag = { x: e.clientX, y: e.clientY, moved: 0 }; canvas.setPointerCapture(e.pointerId); };
    const onMove = e => {
      if (locked) { look(e.movementX, e.movementY); return; }
      if (!drag) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
      look(dx, dy);
    };
    const onUp = e => {
      if (drag && drag.moved < 4 && canvas.requestPointerLock) { try { canvas.requestPointerLock(); } catch (er) { /* not allowed */ } }
      drag = null;
    };
    const onLock = () => { locked = document.pointerLockElement === canvas; };
    const onWheel = e => { e.preventDefault(); moveSpeed = clamp(moveSpeed * (e.deltaY > 0 ? 1 / 1.2 : 1.2), 1, 400); flash(`Movement speed ${moveSpeed.toFixed(1)} m/s (sprint ${(moveSpeed * SPRINT).toFixed(0)} m/s)`); };
    const onResize = () => resize();
    const onLost = e => { e.preventDefault(); msg('The graphics context was lost — leaving Street View.'); setTimeout(close, 1200); };
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp, true);
    window.addEventListener('blur', onBlur);
    document.addEventListener('pointerlockchange', onLock);
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('webglcontextlost', onLost);
    window.addEventListener('resize', onResize);
    root.querySelectorAll('.sv-bar [data-m]').forEach(b => b.addEventListener('click', () => setMode(b.dataset.m)));
    $('svReset').addEventListener('click', () => goHome(true));
    $('svExit').addEventListener('click', () => close());
    $('svMini').addEventListener('click', () => { mapOn = !mapOn; $('svMap').style.display = mapOn ? '' : 'none'; });

    let flashT = 0;
    const flash = s => { $('svMsg').textContent = s; $('svMsg').style.opacity = 1; flashT = performance.now() + 1800; };
    const msg = s => { $('svMsg').textContent = s; $('svMsg').style.opacity = 1; flashT = 1e18; };
    const HELP = {
      walk: 'W A S D / arrows move · drag or click to look · Shift sprint · Space/E rise · C/Q lower · wheel speed · F fly · H home · Esc exit',
      fly: 'W A S D fly where you look · Space/E up · C/Q down · Shift fast · wheel speed · F walk · H home · Esc exit',
      car: 'W drive · S brake / reverse · A D steer · Shift accelerate to the cap · Numpad 8 / 2 cap ±10 m/s · H home · Esc exit',
    };
    function setMode(m) {
      if (m === 'car' && mode !== 'car') {
        car.x = cam.x; car.y = cam.y; car.yaw = cam.yaw; car.v = 0; car.cap = moveSpeed * SPRINT; car.h = surfaceH(car.x, car.y);
        if (blocked(car.x, car.y, car.h + 1, 2)) flash('Too close to a building to park here — move into the street first');
      }
      if (mode === 'car' && m !== 'car') { cam.x = car.x; cam.y = car.y; cam.yaw = car.yaw; hover = 0; }
      if (m === 'fly' && mode !== 'fly') hover = Math.max(hover, 0);
      mode = m;
      root.querySelectorAll('.sv-bar [data-m]').forEach(b => b.classList.toggle('on', b.dataset.m === m));
      $('svHelp').textContent = HELP[m];
    }
    function goHome(reset) {
      cam.x = home.x; cam.y = home.y; cam.yaw = home.yaw; cam.pitch = -0.05; hover = 0;
      cam.h = surfaceH(cam.x, cam.y) + 1.7;
      if (mode === 'car') { car.x = home.x; car.y = home.y; car.yaw = home.yaw; car.v = 0; car.h = surfaceH(car.x, car.y); }
      if (reset) { moveSpeed = 6; car.cap = moveSpeed * SPRINT; if (mode !== 'walk') setMode('walk'); }
      flash(reset ? 'Reset to the drop point' : 'Back at the drop point');
    }

    // ---------------------------------------------------------------- movement
    function update(dt) {
      const k = c => keys.has(c);
      const fwd = (k('KeyW') || k('ArrowUp') ? 1 : 0) - (k('KeyS') || k('ArrowDown') ? 1 : 0);
      const str = (k('KeyD') || k('ArrowRight') ? 1 : 0) - (k('KeyA') || k('ArrowLeft') ? 1 : 0);
      const upd = (k('Space') || k('KeyE') ? 1 : 0) - (k('KeyC') || k('KeyQ') ? 1 : 0);
      const fast = k('ShiftLeft') || k('ShiftRight');
      const fx = Math.sin(cam.yaw), fy = -Math.cos(cam.yaw), rx = Math.cos(cam.yaw), ry = Math.sin(cam.yaw);
      if (mode === 'walk') {
        const sp = moveSpeed * (fast ? SPRINT : 1);
        const nx = cam.x + (fx * fwd + rx * str) * sp * dt, ny = cam.y + (fy * fwd + ry * str) * sp * dt;
        hover = Math.max(0, hover + upd * sp * dt);
        const g = surfaceH(nx, ny), eye = Math.max(g, 0) + 1.7 + hover;
        if (!blocked(nx, ny, eye - 1, 0.4)) { cam.x = nx; cam.y = ny; }
        else if (!blocked(nx, cam.y, eye - 1, 0.4)) cam.x = nx;
        else if (!blocked(cam.x, ny, eye - 1, 0.4)) cam.y = ny;
        const target = Math.max(surfaceH(cam.x, cam.y), 0) + 1.7 + hover;
        cam.h += (target - cam.h) * Math.min(1, dt * 12);
      } else if (mode === 'fly') {
        const sp = moveSpeed * (fast ? SPRINT : 1) * 2, cp = Math.cos(cam.pitch);
        cam.x += (fx * cp * fwd + rx * str) * sp * dt; cam.y += (fy * cp * fwd + ry * str) * sp * dt;
        cam.h += (Math.sin(cam.pitch) * fwd + upd) * sp * dt;
        cam.h = Math.max(cam.h, Math.max(surfaceH(cam.x, cam.y), 0) + 1.2);
      } else {
        // car: bicycle model, cruise at the normal speed, Shift accelerates up to the cap
        const base = moveSpeed, target = fwd > 0 ? (fast ? car.cap : Math.min(base, car.cap)) : 0;
        if (fwd > 0) car.v += clamp(target - car.v, -8 * dt, (fast ? 6 : 4) * dt);
        else if (fwd < 0) car.v = car.v > 0.3 ? car.v - 10 * dt : Math.max(-Math.max(3, base * 0.5), car.v - 4 * dt);
        else car.v -= Math.sign(car.v) * Math.min(Math.abs(car.v), 2.2 * dt);
        const steer = str * 0.55 / (1 + Math.abs(car.v) / 14);
        car.yaw += car.v / 2.7 * Math.tan(steer) * dt;
        const cfx = Math.sin(car.yaw), cfy = -Math.cos(car.yaw);
        const nx = car.x + cfx * car.v * dt, ny = car.y + cfy * car.v * dt, g = surfaceH(nx, ny);
        const wet = g < 0.3 && meshH(nx, ny) < 0.3;
        if (wet || blocked(nx, ny, g + 1, 1.2) || blocked(nx + cfx * 2 * Math.sign(car.v || 1), ny + cfy * 2 * Math.sign(car.v || 1), g + 1, 1.0)) {
          if (Math.abs(car.v) > 2) flash(wet ? 'Water ahead' : 'Bump! The car stopped at a building');
          car.v = 0;
        } else { car.x = nx; car.y = ny; }
        const hf = surfaceH(car.x + cfx * 1.8, car.y + cfy * 1.8), hb = surfaceH(car.x - cfx * 1.8, car.y - cfy * 1.8);
        car.h += (Math.max((hf + hb) / 2, surfaceH(car.x, car.y)) - car.h) * Math.min(1, dt * 15);
        car.pitch = Math.atan2(hf - hb, 3.6);
        // chase camera behind the car
        const tx = car.x - cfx * 9, ty = car.y - cfy * 9, th = Math.max(car.h + 3.6, surfaceH(tx, ty) + 1.5);
        const a = Math.min(1, dt * 6);
        cam.x += (tx - cam.x) * a; cam.y += (ty - cam.y) * a; cam.h += (th - cam.h) * a;
        cam.yaw = Math.atan2(car.x - cam.x, -(car.y - cam.y));
        cam.pitch = Math.atan2(car.h + 1.4 - cam.h, Math.hypot(car.x - cam.x, car.y - cam.y));
      }
    }

    // ---------------------------------------------------------------- render
    let W = 1, H = 1;
    function resize() {
      const r = root.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const sc = Math.min(dpr, Math.sqrt(2.4e6 / Math.max(1, r.width * r.height)));   // cap the backing resolution
      W = Math.max(1, Math.round(r.width * sc)); H = Math.max(1, Math.round(r.height * sc));
      canvas.width = W; canvas.height = H;
    }
    resize();
    function draw() {
      gl.viewport(0, 0, W, H);
      gl.clearColor(FOG[0], FOG[1], FOG[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const fov = 1.15, alt = Math.max(1, cam.h - meshH(cam.x, cam.y, 16)), near = clamp(alt * 0.004, 0.3, 6);
      // sky
      gl.disable(gl.DEPTH_TEST); gl.useProgram(sky.p);
      gl.bindBuffer(gl.ARRAY_BUFFER, skyBuf); gl.enableVertexAttribArray(skyA); gl.vertexAttribPointer(skyA, 2, gl.FLOAT, false, 0, 0);
      for (const a of Object.values(A)) if (a >= 0 && a !== skyA) gl.disableVertexAttribArray(a);
      gl.uniform1f(skyU.hz, -Math.tan(cam.pitch) / Math.tan(fov / 2)); gl.uniform3fv(skyU.fog, FOG);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.disableVertexAttribArray(skyA);
      // world
      gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.useProgram(prog.p);
      for (const a of Object.values(A)) if (a >= 0) gl.enableVertexAttribArray(a);
      const VP = M4.mul(M4.persp(fov, W / H, near, R_VIEW * 1.25), M4.view(cam.yaw, cam.pitch));
      gl.uniformMatrix4fv(U.vp, false, VP); gl.uniform3fv(U.sun, SUN); gl.uniform3fv(U.fog, FOG); gl.uniform1f(U.fogD, 1.9 / (R_VIEW * 0.95)); gl.uniform1f(U.pull, 0);
      const bind = m => {
        gl.bindBuffer(gl.ARRAY_BUFFER, m.b);
        gl.vertexAttribPointer(A.pos, 3, gl.FLOAT, false, 32, 0);
        gl.vertexAttribPointer(A.nrm, 4, gl.BYTE, true, 32, 12);
        gl.vertexAttribPointer(A.col, 4, gl.UNSIGNED_BYTE, true, 32, 16);
        gl.vertexAttribPointer(A.mat, 4, gl.UNSIGNED_BYTE, false, 32, 20);
        gl.vertexAttribPointer(A.uv, 2, gl.FLOAT, false, 32, 24);
      };
      const fx = Math.sin(cam.yaw), fy = -Math.cos(cam.yaw);
      let drawn = 0;
      for (const ch of chunks.values()) {
        const X0 = ch.ci * CS, Y0 = ch.cj * CS, cx = X0 + CS / 2 - cam.x, cy = Y0 + CS / 2 - cam.y;
        if ((cx * fx + cy * fy) < -CS * 0.75 && Math.hypot(cx, cy) > CS && cam.pitch > -0.9) continue;     // behind the viewer
        gl.uniformMatrix4fv(U.model, false, M4.model(X0 - cam.x, -cam.h, Y0 - cam.y));
        const m = ch.meshes;
        if (m.terrain) { bind(m.terrain); gl.drawArrays(gl.TRIANGLES, 0, m.terrain.n); }
        if (m.flat) { gl.uniform1f(U.pull, 0.004); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-2, -4); bind(m.flat); gl.drawArrays(gl.TRIANGLES, 0, m.flat.n); gl.disable(gl.POLYGON_OFFSET_FILL); gl.uniform1f(U.pull, 0); }
        if (m.obj) { bind(m.obj); gl.drawArrays(gl.TRIANGLES, 0, m.obj.n); }
        drawn++;
      }
      if (mode === 'car' && carMesh) {
        gl.uniformMatrix4fv(U.model, false, M4.model(car.x - cam.x, car.h - cam.h, car.y - cam.y, -car.yaw, car.pitch));
        bind(carMesh); gl.drawArrays(gl.TRIANGLES, 0, carMesh.n);
      }
      return drawn;
    }

    // ---------------------------------------------------------------- minimap (2D atlas tiles, rendered on demand)
    const mapCv = $('svMap'), mctx = mapCv.getContext('2d'), MZ = 13, MTW = WW / 2 ** MZ, MRES = 192, tiles = new Map(), tileQ = [];
    function drawMini() {
      if (!mapOn || !R2D) return;
      const ti = Math.floor(cam.x / MTW), tj = Math.floor(cam.y / MTW);
      for (let j = tj - 1; j <= tj + 1; j++) for (let i = ti - 1; i <= ti + 1; i++) { const k = i + '/' + j; if (!tiles.has(k) && !tileQ.includes(k)) tileQ.push(k); }
      if (tileQ.length) { const k = tileQ.shift(), [i, j] = k.split('/').map(Number); try { tiles.set(k, R2D.renderTile(world, MZ, i, j, MRES).canvas); } catch (e) { tiles.set(k, null); } }
      if (tiles.size > 40) for (const k of [...tiles.keys()].slice(0, tiles.size - 40)) tiles.delete(k);
      const S = 200, sc = MRES / MTW * 0.85;   // px per metre
      mctx.fillStyle = '#dfe7ee'; mctx.fillRect(0, 0, S, S);
      for (let j = tj - 1; j <= tj + 1; j++) for (let i = ti - 1; i <= ti + 1; i++) {
        const t = tiles.get(i + '/' + j); if (!t) continue;
        mctx.drawImage(t, S / 2 + (i * MTW - cam.x) * sc, S / 2 + (j * MTW - cam.y) * sc, MTW * sc + 0.5, MTW * sc + 0.5);
      }
      const hx = S / 2 + (home.x - cam.x) * sc, hy = S / 2 + (home.y - cam.y) * sc;
      mctx.fillStyle = '#e53935'; mctx.beginPath(); mctx.arc(hx, hy, 3.5, 0, 6.2832); mctx.fill();
      const yaw = mode === 'car' ? car.yaw : cam.yaw, px = mode === 'car' ? S / 2 + (car.x - cam.x) * sc : S / 2, py = mode === 'car' ? S / 2 + (car.y - cam.y) * sc : S / 2;
      mctx.save(); mctx.translate(px, py); mctx.rotate(yaw);
      mctx.beginPath(); mctx.moveTo(0, -9); mctx.lineTo(6, 6); mctx.lineTo(0, 3); mctx.lineTo(-6, 6); mctx.closePath();
      mctx.fillStyle = '#3d5afe'; mctx.fill(); mctx.strokeStyle = '#fff'; mctx.lineWidth = 1.5; mctx.stroke(); mctx.restore();
    }

    // ---------------------------------------------------------------- main loop
    let raf = 0, last = performance.now(), hudT = 0, nameT = 0, place = '', fps = 0, fpsN = 0, fpsT = performance.now();
    function loop(now) {
      if (closed) return;
      const dt = Math.min(0.1, (now - last) / 1000); last = now;
      fpsN++; if (now - fpsT > 1000) { fps = fpsN * 1000 / (now - fpsT); fpsN = 0; fpsT = now; }
      update(dt);
      if (Math.hypot(cam.x - lastPlan.x, cam.y - lastPlan.y) > 48 || Math.abs(cam.h - lastPlan.h) > 60 || now - lastPlan.t > 1500) planChunks();
      runJobs(jobs.length && chunks.size < 9 ? 30 : 9);
      const drawn = draw();
      if (now > hudT) {
        hudT = now + 150;
        if (now > nameT) { nameT = now + 1500; place = placeName(cam.x, cam.y); $('svName').textContent = place; }
        const g = mode === 'car' ? car.h : surfaceH(cam.x, cam.y);
        $('svInfo').textContent = `ground ${Math.round(g)} m · ${mode}${mode !== 'car' ? ' · speed ' + moveSpeed.toFixed(1) + ' m/s' : ''} · chunks ${chunks.size} (${drawn} drawn${jobs.length ? ', ' + jobs.length + ' loading' : ''})`;
        $('svSpeed').textContent = mode === 'car' ? `🚗 ${Math.round(Math.abs(car.v) * 3.6)} km/h (${Math.abs(car.v).toFixed(1)} m/s) · cap ${Math.round(car.cap)} m/s (${Math.round(car.cap * 3.6)} km/h)` : '';
        $('svRead').textContent = mode === 'car' ? '' : pick();
        drawMini();
      }
      if (now > flashT) $('svMsg').style.opacity = 0;
      raf = requestAnimationFrame(loop);
    }

    // ---------------------------------------------------------------- start
    const [sx, sy] = safeSpawn(opts.x, opts.y);
    cam.x = home.x = sx; cam.y = home.y = sy;
    {   // face along the nearest street or road if there is one, else toward the town centre
      const c = world.cityAt(sx, sy);
      if (c) { home.yaw = cam.yaw = Math.atan2(c.x - sx, -(c.y - sy)) || 0; }
    }
    cam.h = Math.max(meshH(sx, sy), 0) + 1.7;
    setMode('walk');
    planChunks();
    flash(`Street View · ${placeName(sx, sy)}`);
    canvas.focus();
    raf = requestAnimationFrame(loop);

    // ---------------------------------------------------------------- teardown
    function close() {
      if (closed) return;
      closed = true;
      cancelAnimationFrame(raf);
      if (document.pointerLockElement === canvas) document.exitPointerLock();
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp, true);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('pointerlockchange', onLock);
      canvas.removeEventListener('pointerdown', onDown); canvas.removeEventListener('pointermove', onMove); canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('wheel', onWheel); canvas.removeEventListener('webglcontextlost', onLost);
      for (const ch of chunks.values()) dropChunk(ch);
      chunks.clear(); jobs = []; keys.clear();
      for (const b of buffers) gl.deleteBuffer(b);
      buffers.clear(); gl.deleteBuffer(skyBuf);
      for (const P of [prog, sky]) { for (const s of P.sh) gl.deleteShader(s); gl.deleteProgram(P.p); }
      const lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext();
      root.remove();
      active = null;
      if (opts.onClose) opts.onClose();
    }
    active = {
      close, setMode, keys,
      get state() { return { mode, cam: { ...cam }, car: { ...car }, chunks: chunks.size, jobs: jobs.length, moveSpeed, fps }; },
      place(o) { Object.assign(cam, o); planChunks(); },
      // debug audit: lowest clearance of road / rail surfaces over the terrain they are drawn on
      audit() {
        if (!opts.debug) return null;
        const res = { tris: 0, below: 0, worst: 0, byStep: {} };
        for (const ch of chunks.values()) {
          const F = ch.dbgFlat; if (!F) continue;
          const X0 = ch.ci * CS, Y0 = ch.cj * CS;
          for (let v = 0; v + 2 < F.n; v += 3) {
            const kd = F.u8[v * 32 + 22];
            if (kd !== KIND.ROAD && kd !== KIND.RAIL && !(F.u8[v * 32 + 16] === ROAD[3].col[0])) continue;
            res.tris++;
            // vertices and points inside the triangle
            const P = [0, 1, 2].map(q => [F.f[(v + q) * 8], F.f[(v + q) * 8 + 1], F.f[(v + q) * 8 + 2]]);
            for (const [a, b, c] of [[1, 0, 0], [0, 1, 0], [0, 0, 1], [1 / 3, 1 / 3, 1 / 3], [0.5, 0.5, 0], [0, 0.5, 0.5], [0.5, 0, 0.5], [0.6, 0.2, 0.2], [0.2, 0.6, 0.2], [0.2, 0.2, 0.6]]) {
              const x = a * P[0][0] + b * P[1][0] + c * P[2][0], y = a * P[0][1] + b * P[1][1] + c * P[2][1], z = a * P[0][2] + b * P[1][2] + c * P[2][2];
              const d = y - meshH(X0 + x, Y0 + z, ch.step);
              if (d < -0.02) { res.below++; res.byStep[ch.step] = (res.byStep[ch.step] || 0) + 1; }
              res.worst = Math.min(res.worst, d);
            }
          }
        }
        return res;
      },          // (for tests / deep links: set the camera directly)
    };
    return active;
  }

  G.Street3D = { open, close() { if (active) active.close(); }, get active() { return active; } };
})(window);
