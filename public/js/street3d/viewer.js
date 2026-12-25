// The 3D viewer: WebGL setup, chunk streaming around the camera, walk / fly / car controls, HUD and minimap.

import { overAt } from './turnarounds.js';
import { createChunkBuilder } from './chunk-builder.js';
import { CS, R_VIEW, WW, clamp, hex } from './config.js';
import { KIND, ROAD } from './palette.js';
import { M4 } from './gl/matrix.js';
import { MB } from './gl/mesh-builder.js';
import { FS, SKY_FS, SKY_VS, VS } from './gl/shaders.js';
import { createPropTiles, variantOf } from './props.js';

// ------------------------------------------------------------------ the viewer
export let active = null;

export function open(opts) {
  if (active) active.close();
  const world = opts.world, R2D = opts.render;
  const root = document.createElement('div');
  root.id = 'sv3d';
  root.innerHTML = `
    <canvas id="sv3dCanvas" tabindex="0"></canvas>
    <canvas id="svLabels"></canvas><div class="sv-ret"></div><div class="sv-read" id="svRead"></div>
    <div class="sv-hud"><b id="svName">Street View</b><span id="svXYZ"></span><span id="svInfo"></span><span id="svSpeed"></span></div>
    <div class="sv-bar">
      <button data-m="walk" class="on" title="Walk (F toggles walk/fly)">🚶 Walk</button><button data-m="fly" title="Fly (F)">🕊 Fly</button><button data-m="car" title="Drive">🚗 Car</button>
      <span class="sv-sep"></span>
      <button id="svReset" title="Back to the drop point (H)">⟲ Reset</button><button id="svMini" title="Minimap">🗺 Map</button><button id="svTags" class="on" title="Names of the things around you (L)">🏷 Labels</button><button id="svExit" title="Exit (Esc)">✕ Exit 3D</button>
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

  const { meshH, landH, buildChunk, cityList, box } = createChunkBuilder(world, R2D);

  const things = createPropTiles({ upload, free: freeMesh });      // benches, bins, garden sheds, parked cars...

  // ---------------------------------------------------------------- chunks
  const chunks = new Map();      // key -> { ci, cj, step, meshes:{terrain, flat, obj}, blds:[], surf:[], occ }
  let jobs = [];                 // { key, ci, cj, step, gen, d }
  const cam = { x: opts.x, y: opts.y, h: 0, yaw: 0, pitch: -0.05 };
  let mode = 'walk', hover = 0, moveSpeed = 6, SPRINT = 5;
  const car = { x: 0, y: 0, h: 0, yaw: 0, pitch: 0, v: 0, cap: 30 };
  const home = { x: opts.x, y: opts.y, yaw: 0 };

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
    for (const [k, ch] of chunks) if (!want.has(k)) { dropChunk(ch); things.drop(k); chunks.delete(k); }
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
      things.set(j.key, o.props);
      if (opts.debug) o.flat.keep = true;
      chunks.set(j.key, { dbgFlat: opts.debug ? o.flat : null, ci: j.ci, cj: j.cj, step: j.step, sites: o.sites || [], over: o.over, meshes: { terrain: upload(o.terrain), flat: upload(o.flat), obj: upload(o.obj) }, blds: o.blds, surf: o.surf, sb, minH: o.minH, maxH: o.maxH });
    }
  }

  // ---------------------------------------------------------------- queries for the camera, car and reticle
  const nearChunks = (x, y, r) => { const out = []; for (const ch of chunks.values()) { const X0 = ch.ci * CS, Y0 = ch.cj * CS; if (x + r >= X0 && x - r < X0 + CS && y + r >= Y0 && y - r < Y0 + CS) out.push(ch); } return out; };
  // the walkable / drivable surface: terrain, sea level, road decks and bridges (a point with a negative radius counts at any height)
  // from: how high you are now; a bridge over the road (chunk.over: x, y, radius, height) carries you only when you come up its ramp
  function surfaceH(x, y, from) {
    let h = meshH(x, y, 8);
    const bi = Math.floor(x / 32), bj = Math.floor(y / 32), g = landH(x, y), low = g - h; let laid = false;      // under steep towns the terrain is lowered
    for (const ch of nearChunks(x, y, 14)) {
      const S = ch.surf;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const a = ch.sb.get((bi + di) * 1e6 + bj + dj); if (!a) continue;
        for (const k of a) { const dx = S[k] - x, dy = S[k + 1] - y, r = S[k + 2]; if (dx * dx + dy * dy < r * r && S[k + 3] > g - 0.2 - low && (r < 0 || S[k + 3] < Math.max(g, 0) + 8)) { h = Math.max(h, S[k + 3]); laid = true; } }
      }
    }
    if (from !== undefined) for (const ch of nearChunks(x, y, 8)) { const o = overAt(ch.over, x, y, from); if (o > h) { h = o; laid = true; } }
    return laid || low < 1 ? h : g;      // the street there is not built yet
  }
  const inBld = (b, x, y, m) => { const dx = x - b.x, dy = y - b.y, u = dx * b.ux + dy * b.uy, v = -dx * b.uy + dy * b.ux; return Math.abs(u) < b.ha + m && Math.abs(v) < b.hc + m; };
  function blocked(x, y, h, m) { for (const ch of nearChunks(x, y, 60)) for (const b of ch.blds) if (h < b.y1 && h > b.y0 - 3 && inBld(b, x, y, m)) return b; return bump(x, y, h, m); }
  // small things stop you too, unless you already stand in one
  const bump = (x, y, h, m) => { const p = things.solidAt(x, y, h, m), a = mode === 'car' ? car : cam; return p && !things.solidAt(a.x, a.y, h, m) ? p : null; };
  // the thing under the mouse, or under the cross when the mouse steers; its variant id comes with it
  function ray() {
    const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch); if (!mouse || locked) return [sy * cp, sp, -cy * cp];
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1, t = Math.tan(FOV / 2), a = (mouse.x / w * 2 - 1) * t * w / h, b = (1 - mouse.y / h * 2) * t, v = [sy * cp + a * cy - b * sy * sp, sp + b * cp, -cy * cp + a * sy + b * cy * sp], l = Math.hypot(...v);
    return v.map(q => q / l);
  }
  function pick() {
    const [fx, fy, fz] = ray();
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
    const it = things.pick(cam.x, cam.y, cam.h, fx, fy, fz, Math.min(bt, 150)); if (it) { const v = variantOf(it.p); return `${v.name} · ${Math.round(it.t)} m away  #${v.id}`; }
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
  let drag = null, mouse = null, locked = false, mapOn = true, tags = opts.labels !== false, closed = false;
  const HANDLED = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight', 'Space', 'KeyE', 'KeyC', 'KeyQ', 'KeyF', 'KeyH', 'KeyL', 'Numpad8', 'Numpad2', 'Escape']);
  const onKeyDown = e => {
    if (closed) return;
    e.stopPropagation();
    if (HANDLED.has(e.code)) e.preventDefault();
    if (e.code === 'Escape') { if (!locked) close(); return; }
    if (e.repeat) { keys.add(e.code); return; }
    keys.add(e.code);
    if (e.code === 'KeyF') setMode(mode === 'fly' ? 'walk' : 'fly');
    if (e.code === 'KeyH') goHome(false);
    if (e.code === 'KeyL') setTags(!tags);
    if (e.code === 'Numpad8') { car.cap += 10; flash(`Car speed cap ${car.cap} m/s (${Math.round(car.cap * 3.6)} km/h)`); }
    if (e.code === 'Numpad2') { car.cap = Math.max(moveSpeed, car.cap - 10); flash(`Car speed cap ${Math.round(car.cap)} m/s (${Math.round(car.cap * 3.6)} km/h)`); }
  };
  const onKeyUp = e => { if (closed) return; e.stopPropagation(); keys.delete(e.code); };
  const onBlur = () => keys.clear();
  const look = (dx, dy) => { cam.yaw += dx * 0.0026; cam.pitch = clamp(cam.pitch - dy * 0.0026, -1.5, 1.5); };
  const onDown = e => { if (e.button !== 0) return; drag = { x: e.clientX, y: e.clientY, moved: 0 }; canvas.setPointerCapture(e.pointerId); };
  const onMove = e => {
    if (locked) { look(e.movementX, e.movementY); return; }
    const box = canvas.getBoundingClientRect(); mouse = { x: e.clientX - box.left, y: e.clientY - box.top }; placeRead();
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
    look(dx, dy);
  };
  const onUp = e => {
    if (drag && drag.moved < 4 && canvas.requestPointerLock) { try { canvas.requestPointerLock(); } catch (er) { /* not allowed */ } }
    drag = null;
  };
  const onLeave = () => { mouse = null; placeRead(); };
  // the text goes with the mouse, or sits below the cross
  const placeRead = () => { const r = $('svRead'), m = !locked && mouse; r.classList.toggle('at', !!m); r.style.left = m ? clamp(m.x, 130, Math.max(130, canvas.clientWidth - 130)) + 'px' : ''; r.style.top = m ? m.y + 20 + 'px' : ''; };
  const onLock = () => { locked = document.pointerLockElement === canvas; placeRead(); };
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
  canvas.addEventListener('pointerleave', onLeave);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  canvas.addEventListener('webglcontextlost', onLost);
  window.addEventListener('resize', onResize);
  root.querySelectorAll('.sv-bar [data-m]').forEach(b => b.addEventListener('click', () => setMode(b.dataset.m)));
  $('svReset').addEventListener('click', () => goHome(true));
  $('svExit').addEventListener('click', () => close());
  $('svMini').addEventListener('click', () => { mapOn = !mapOn; $('svMap').style.display = mapOn ? '' : 'none'; });

  const setTags = on => { tags = on; $('svTags').classList.toggle('on', on); };
  $('svTags').addEventListener('click', () => setTags(!tags));

  let flashT = 0;
  const flash = s => { $('svMsg').textContent = s; $('svMsg').style.opacity = 1; flashT = performance.now() + 1800; };
  const msg = s => { $('svMsg').textContent = s; $('svMsg').style.opacity = 1; flashT = 1e18; };
  const HELP = {
    walk: 'W A S D / arrows move · drag or click to look · Shift sprint · Space/E rise · C/Q lower · wheel speed · F fly · L labels · H home · Esc exit',
    fly: 'W A S D fly where you look · Space/E up · C/Q down · Shift fast · wheel speed · F walk · H home · Esc exit',
    car: 'W drive · S brake / reverse · A D steer · Shift accelerate to the cap · Numpad 8 / 2 cap ±10 m/s · H home · Esc exit',
  };
  function setMode(m) {
    if (m === 'car' && mode !== 'car') {
      car.x = cam.x; car.y = cam.y; car.yaw = cam.yaw; car.v = 0; car.cap = moveSpeed * SPRINT; car.h = surfaceH(car.x, car.y, cam.h - 1.7 - hover);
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
      const g = surfaceH(nx, ny, cam.h - 1.7 - hover), eye = Math.max(g, 0) + 1.7 + hover;
      if (!blocked(nx, ny, eye - 1, 0.4)) { cam.x = nx; cam.y = ny; }
      else if (!blocked(nx, cam.y, eye - 1, 0.4)) cam.x = nx;
      else if (!blocked(cam.x, ny, eye - 1, 0.4)) cam.y = ny;
      const target = Math.max(surfaceH(cam.x, cam.y, cam.h - 1.7 - hover), 0) + 1.7 + hover;
      cam.h += (target - cam.h) * Math.min(1, dt * 12);
    } else if (mode === 'fly') {
      const sp = moveSpeed * (fast ? SPRINT : 1) * 2, cp = Math.cos(cam.pitch);
      cam.x += (fx * cp * fwd + rx * str) * sp * dt; cam.y += (fy * cp * fwd + ry * str) * sp * dt;
      cam.h += (Math.sin(cam.pitch) * fwd + upd) * sp * dt;
      cam.h = Math.max(cam.h, Math.max(surfaceH(cam.x, cam.y, cam.h - 1.2), 0) + 1.2);
    } else {
      // car: bicycle model, cruise at the normal speed, Shift accelerates up to the cap
      const base = moveSpeed, target = fwd > 0 ? (fast ? car.cap : Math.min(base, car.cap)) : 0;
      if (fwd > 0) car.v += clamp(target - car.v, -8 * dt, (fast ? 6 : 4) * dt);
      else if (fwd < 0) car.v = car.v > 0.3 ? car.v - 10 * dt : Math.max(-Math.max(3, base * 0.5), car.v - 4 * dt);
      else car.v -= Math.sign(car.v) * Math.min(Math.abs(car.v), 2.2 * dt);
      const steer = str * 0.55 / (1 + Math.abs(car.v) / 14);
      car.yaw += car.v / 2.7 * Math.tan(steer) * dt;
      const cfx = Math.sin(car.yaw), cfy = -Math.cos(car.yaw);
      const nx = car.x + cfx * car.v * dt, ny = car.y + cfy * car.v * dt, g = surfaceH(nx, ny, car.h);
      const wet = g < 0.3 && meshH(nx, ny) < 0.3;
      if (wet || blocked(nx, ny, g + 1, 1.2) || blocked(nx + cfx * 2 * Math.sign(car.v || 1), ny + cfy * 2 * Math.sign(car.v || 1), g + 1, 1.0)) {
        if (Math.abs(car.v) > 2) flash(wet ? 'Water ahead' : 'Bump! The car stopped at a building');
        car.v = 0;
      } else { car.x = nx; car.y = ny; }
      const hf = surfaceH(car.x + cfx * 1.8, car.y + cfy * 1.8, car.h), hb = surfaceH(car.x - cfx * 1.8, car.y - cfy * 1.8, car.h);
      car.h += (Math.max((hf + hb) / 2, surfaceH(car.x, car.y, car.h)) - car.h) * Math.min(1, dt * 15);
      car.pitch = Math.atan2(hf - hb, 3.6);
      // chase camera behind the car
      const tx = car.x - cfx * 9, ty = car.y - cfy * 9, th = Math.max(car.h + 3.6, surfaceH(tx, ty, car.h) + 1.5);
      const a = Math.min(1, dt * 6);
      cam.x += (tx - cam.x) * a; cam.y += (ty - cam.y) * a; cam.h += (th - cam.h) * a;
      cam.yaw = Math.atan2(car.x - cam.x, -(car.y - cam.y));
      cam.pitch = Math.atan2(car.h + 1.4 - cam.h, Math.hypot(car.x - cam.x, car.y - cam.y));
    }
  }

  // ---------------------------------------------------------------- render
  let W = 1, H = 1; const tagCv = $('svLabels'), tctx = tagCv.getContext('2d'), FOV = 1.15;
  function resize() {
    const r = root.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const sc = Math.min(dpr, Math.sqrt(2.4e6 / Math.max(1, r.width * r.height)));   // cap the backing resolution
    W = Math.max(1, Math.round(r.width * sc)); H = Math.max(1, Math.round(r.height * sc));
    canvas.width = W; canvas.height = H;
    tagCv.width = Math.round(r.width); tagCv.height = Math.round(r.height);
  }
  resize();
  function draw() {
    gl.viewport(0, 0, W, H);
    gl.clearColor(FOG[0], FOG[1], FOG[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const fov = FOV, alt = Math.max(1, cam.h - meshH(cam.x, cam.y, 16)), near = clamp(alt * 0.004, 0.3, 6);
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
    for (const t of things.tiles) {
      if (!t.mesh) continue; const tx = t.x0 + 32 - cam.x, ty = t.y0 + 32 - cam.y; if (tx * fx + ty * fy < -60 && cam.pitch > -0.9) continue;
      gl.uniformMatrix4fv(U.model, false, M4.model(t.x0 - cam.x, -cam.h, t.y0 - cam.y)); bind(t.mesh); gl.drawArrays(gl.TRIANGLES, 0, t.mesh.n);
    }
    if (mode === 'car' && carMesh) {
      gl.uniformMatrix4fv(U.model, false, M4.model(car.x - cam.x, car.h - cam.h, car.y - cam.y, -car.yaw, car.pitch));
      bind(carMesh); gl.drawArrays(gl.TRIANGLES, 0, carMesh.n);
    }
    return drawn;
  }

  // the names of the things nearby, written above them; the nearest first, none on top of another
  let tagged = false;
  function drawTags() {
    if (!tags) { if (tagged) tctx.clearRect(0, 0, tagCv.width, tagCv.height); tagged = false; return; }
    const w = tagCv.width, h = tagCv.height, R = 24, far = [], L = [], cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch), k = h / 2 / Math.tan(FOV / 2), used = [];
    tctx.clearRect(0, 0, w, h); tagged = true;
    things.around(cam.x, cam.y, R, (p, it) => { const d = Math.hypot(p[1] - cam.x, p[2] - cam.y); if (d < R && d > 0.8) L.push([d, p, it]); });
    L.sort((a, b) => a[0] - b[0]);
    for (const ch of chunks.values()) for (const s of ch.sites) { const d = Math.hypot(s[0] - cam.x, s[1] - cam.y); if (d < 450 && d > 6) far.push([d, s]); }      // camps, parties: seen from further off
    const walls = []; for (const ch of nearChunks(cam.x, cam.y, R + 60)) for (const b of ch.blds) if (b.ha > 1.5 && b.hc > 1.5 && Math.hypot(b.x - cam.x, b.y - cam.y) < R + b.ha + b.hc) walls.push(b);
    const hidden = p => walls.some(b => { for (let f = 0.1; f < 0.95; f += 0.1) if (inBld(b, cam.x + (p[1] - cam.x) * f, cam.y + (p[2] - cam.y) * f, 0) && cam.h + (p[7] + 1 - cam.h) * f < b.y1) return true; return false; });      // behind a house
    tctx.font = '12px system-ui, sans-serif'; tctx.textAlign = 'center'; tctx.textBaseline = 'middle';
    for (const [d, p, it] of L) {
      const x = p[1] - cam.x, z = p[2] - cam.y, y = p[7] + Math.min(it.h * p[5], 2.6) + 0.25 - cam.h, a = x * cy + z * sy, f = x * sy - z * cy, depth = f * cp + y * sp; if (depth < 0.6) continue;
      const X = w / 2 + a / depth * k, Y = h / 2 - (y * cp - f * sp) / depth * k, s = variantOf(p).name, m = tctx.measureText(s).width / 2 + 6;
      if (X + m < 0 || X - m > w || Y < 8 || Y > h - 8 || used.some(u => Math.abs(u[0] - X) < u[2] + m && Math.abs(u[1] - Y) < 19) || hidden(p)) continue;
      used.push([X, Y, m]); tctx.globalAlpha = clamp((R - d) / 8, 0.25, 1);
      tctx.fillStyle = 'rgba(20,24,32,.66)'; tctx.beginPath(); tctx.roundRect(X - m, Y - 9, m * 2, 18, 6); tctx.fill(); tctx.fillStyle = '#fff'; tctx.fillText(s, X, Y);
      if (used.length >= 22) break;
    }
    tctx.font = '600 13px system-ui, sans-serif';
    for (const [d, s] of far.sort((a, b) => a[0] - b[0]).slice(0, 8)) {
      const x = s[0] - cam.x, z = s[1] - cam.y, y = Math.max(0, meshH(s[0], s[1])) + 7 + d * 0.02 - cam.h, a = x * cy + z * sy, f = x * sy - z * cy, depth = f * cp + y * sp; if (depth < 2) continue;
      const X = w / 2 + a / depth * k, Y = h / 2 - (y * cp - f * sp) / depth * k, t = `${s[3]} · ${Math.round(d / 5) * 5} m`, m = tctx.measureText(t).width / 2 + 8;
      if (X + m < 0 || X - m > w || Y < 10 || Y > h - 10 || used.some(u => Math.abs(u[0] - X) < u[2] + m && Math.abs(u[1] - Y) < 22)) continue;
      used.push([X, Y, m]); tctx.globalAlpha = clamp((450 - d) / 120, 0.3, 1);
      tctx.fillStyle = 'rgba(214,92,30,.86)'; tctx.beginPath(); tctx.roundRect(X - m, Y - 11, m * 2, 22, 7); tctx.fill(); tctx.fillStyle = '#fff'; tctx.fillText(t, X, Y);
    }
    tctx.globalAlpha = 1;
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
    mctx.strokeStyle = '#fff'; mctx.lineWidth = 1; mctx.fillStyle = '#d65c1e';      // camps and parties about here
    for (const ch of chunks.values()) for (const s of ch.sites) { mctx.beginPath(); mctx.arc(S / 2 + (s[0] - cam.x) * sc, S / 2 + (s[1] - cam.y) * sc, 3, 0, 6.2832); mctx.fill(); mctx.stroke(); }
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
    things.update(cam.x, cam.y, Math.max(0, cam.h - meshH(cam.x, cam.y, 16)), now, jobs.length ? 5 : 8);
    const drawn = draw(); drawTags();
    if (now > hudT) {
      hudT = now + 150;
      if (now > nameT) { nameT = now + 1500; place = placeName(cam.x, cam.y); $('svName').textContent = place; }
      const g = mode === 'car' ? car.h : surfaceH(cam.x, cam.y);
      $('svXYZ').textContent = `📍 x ${Math.round(cam.x)} · y ${Math.round(cam.y)} · z ${Math.round(mode === 'car' ? car.h : cam.h)} m`;
      $('svInfo').textContent = `ground ${Math.round(g)} m · ${mode}${mode !== 'car' ? ' · speed ' + moveSpeed.toFixed(1) + ' m/s' : ''} · chunks ${chunks.size} (${drawn} drawn${jobs.length ? ', ' + jobs.length + ' loading' : ''})`;
      $('svSpeed').textContent = mode === 'car' ? `🚗 ${Math.round(Math.abs(car.v) * 3.6)} km/h (${Math.abs(car.v).toFixed(1)} m/s) · cap ${Math.round(car.cap)} m/s (${Math.round(car.cap * 3.6)} km/h)` : '';
      const [say, id] = (mode === 'car' ? '' : pick()).split('  #'), rd = $('svRead'); if (rd.dataset.k !== say + id) { rd.dataset.k = say + id; rd.textContent = say; if (id) { const c = document.createElement('code'); c.textContent = id; rd.append(c); } }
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
    if (opts.yaw !== undefined) home.yaw = cam.yaw = opts.yaw;   // a heading asked for by the caller wins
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
    canvas.removeEventListener('pointerdown', onDown); canvas.removeEventListener('pointermove', onMove); canvas.removeEventListener('pointerup', onUp); canvas.removeEventListener('pointerleave', onLeave);
    canvas.removeEventListener('wheel', onWheel); canvas.removeEventListener('webglcontextlost', onLost);
    for (const ch of chunks.values()) dropChunk(ch);
    things.clear(); chunks.clear(); jobs = []; keys.clear();
    for (const b of buffers) gl.deleteBuffer(b);
    buffers.clear(); gl.deleteBuffer(skyBuf);
    for (const P of [prog, sky]) { for (const s of P.sh) gl.deleteShader(s); gl.deleteProgram(P.p); }
    const lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext();
    root.remove();
    active = null;
    if (opts.onClose) opts.onClose();
  }
  active = {
    close, setMode, keys, things, labels: on => setTags(on),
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

