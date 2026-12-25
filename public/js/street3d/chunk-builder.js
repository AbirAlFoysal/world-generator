// Chunk geometry: turns World data (terrain, roads, rails, fields, cities, buildings, trees) into meshes.
// Pure geometry, no WebGL: this is the layer to port when moving to a game engine.

import { CL, CS, EH, OCT, SW, USES, clamp, hash2, hex, mix } from './config.js';
import { ARTERIAL, ASPHALT, BIO, BLOCK, DRYGRASS, HILL, KIND, MEADOW, MOUNT, OPENRIVER, RAILLAND, RIVER, ROAD, SAND, SEABED, SIDEWALK, URBAN, WATER } from './palette.js';
import { MB } from './gl/mesh-builder.js';
import { WALL_STONE, createHillside } from './hillside.js';
import { createLamps } from './lamps.js';
import { createLandmarks } from './landmarks.js';
import { createPaths } from './paths.js';
import { createProps } from './props.js';
import { createStreetLevels } from './street-levels.js';
import { createStreetMarks } from './street-marks.js';
import { createTurnarounds } from './turnarounds.js';

// ------------------------------------------------------------------ chunk geometry: world data -> meshes (no WebGL here)
export function createChunkBuilder(world, R2D) {
  // ---------------------------------------------------------------- terrain sampling (node heights shared by meshes, roads and the camera)
  const landCache = new Map(), hCache = { 8: new Map(), 16: new Map(), 32: new Map(), 64: new Map() };
  let levels = null;
  const nodeH = (s, i, j, raw = false) => {
    const m = raw ? landCache : hCache[s], k = i * 2097152 + j;
    let v = m.get(k);
    if (v === undefined) { if (m.size > 400000) m.clear(); v = world.elev(i * s, j * s, OCT[s]) * EH; if (s === 8 && !raw && levels) v -= levels.sink(i * s, j * s); m.set(k, v); }
    return v;
  };
  // the rendered (triangulated) terrain surface at step s
  const meshH = (x, y, s = 8, raw = false) => {
    const fx0 = x / s, fy0 = y / s, i = Math.floor(fx0), j = Math.floor(fy0), fx = fx0 - i, fy = fy0 - j;
    const h00 = nodeH(s, i, j, raw), h11 = nodeH(s, i + 1, j + 1, raw);
    if (fx >= fy) { const h10 = nodeH(s, i + 1, j, raw); return h00 + (h10 - h00) * fx + (h11 - h10) * fy; }
    const h01 = nodeH(s, i, j + 1, raw); return h00 + (h11 - h01) * fx + (h01 - h00) * fy;
  };
  // the land before the terrain under steep towns was lowered (street-levels.js)
  const landH = (x, y) => meshH(x, y, 8, true), lowered = (x, y) => landH(x, y) - meshH(x, y, 8) > 1;
  // highest rendered ground within r of (x,y): surfaces laid on top of it never sink into the hill
  // city ground can overhang into a neighbour chunk drawn at 16 m detail: stay above both meshes
  const topGround = (x, y, r) => lowered(x, y) ? drape(x, y, 8, r) : Math.max(drape(x, y, 8, r), drape(x, y, 16, r));
  const drape = (x, y, s, r) => Math.max(meshH(x, y, s), meshH(x + r, y, s), meshH(x - r, y, s), meshH(x, y + r, s), meshH(x, y - r, s));

  // biome colour & materials at a terrain node
  const cityList = (x0, y0, x1, y1) => world.citiesInRect(x0 - 40000, y0 - 40000, x1 + 40000, y1 + 40000).filter(c => c.x + c.R * 1.6 > x0 && c.x - c.R * 1.6 < x1 && c.y + c.R * 1.6 > y0 && c.y - c.R * 1.6 < y1);
  levels = createStreetLevels({ world, landH, meshH, cityList });
  function ground(x, y, cities, marks) {
    const e = world.elev(x, y, 12), own = marks && e > 0 ? marks.groundAt(x, y) : null;
    if (own) return { c: own, farm: 0, dune: 0 };       // inside the fence of an airport, a base, a power station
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

  function* buildChunk(ci, cj, step) {
    const X0 = ci * CS, Y0 = cj * CS, n = CS / step, bx = Math.floor(X0 / 1024) * 1024, by = Math.floor(Y0 / 1024) * 1024;
    const out = { terrain: new MB(n * n * 6 + 64), flat: new MB(4096), obj: new MB(4096), blds: [], surf: [], props: [], decks: [], over: [], X0, Y0, minH: 1e9, maxH: -1e9 };
    const cities = cityList(X0, Y0, X0 + CS, Y0 + CS), marks = landmarks.around(X0, Y0);
    // heights
    const N1 = n + 1, H = new Float32Array((n + 3) * (n + 3));
    for (let j = -1; j <= n + 1; j++) {
      for (let i = -1; i <= n + 1; i++) H[(j + 1) * (n + 3) + i + 1] = nodeH(step, ci * n + i, cj * n + j);
      if (j % 8 === 7) yield;
    }
    const hh = (i, j) => H[(j + 1) * (n + 3) + i + 1];
    // colours on a grid of at least 16 m
    const cs = Math.max(step, 16), cn = CS / cs, CN1 = cn + 1, col = new Array(CN1 * CN1);
    for (let j = 0; j <= cn; j++) { for (let i = 0; i <= cn; i++) col[j * CN1 + i] = ground(X0 + i * cs, Y0 + j * cs, cities, marks); if (j % 4 === 3) yield; }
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
    if (step <= 16 && marks.sites.length + marks.ports.length + marks.places.length) for (let k = 0; k < 4096; k++)      // no crops or wild trees there
      if (!out.occ[k] && marks.taken(X0 + (k % 64 + 0.5) * 8, Y0 + ((k >> 6) + 0.5) * 8)) out.occ[k] = 1;
    yield;
    if (step === 8) for (const s of out.sites = world.gatherings(ci, cj)) occMark(out.occ, X0, Y0, s[0], s[1], s[2] * 0.8);      // no tree in the middle of a camp
    yield;
    yield* landmarks.build(out, X0, Y0, step, marks, cities);
    if (step === 8) lamps.roads(out, X0, Y0, marks);
    if (step <= 16) yield* paths.country(out, X0, Y0, step, marks);
    if (step <= 16 && R2D && R2D.forEachField) yield* buildFields(out, X0, Y0, step);
    if (step === 8) paths.keepTrees(out, X0, Y0);
    if (step === 8) yield* props.country(out, X0, Y0, marks);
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
      if (o.occ) occMark(o.occ, X0, Y0, P[k][0], P[k][1], hw + 5);
      if (o.decks && k) o.decks.push([P[k - 1][0], P[k - 1][1], H[k - 1] + lift, P[k][0], P[k][1], H[k] + lift, hw]);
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
      const S = o.sec, gap = S && o.turns && o.turns.some(t => Math.hypot((P[k][0] + P[k + 1][0]) / 2 - t.x, (P[k][1] + P[k + 1][1]) / 2 - t.y) < SW.OPENING);      // the divider is open here
      F.quad(L(k, 1, hw), L(k + 1, 1, hw), L(k + 1, -1, hw), L(k, -1, hw), S ? [S.med * 20, S.sh * 50, o.cls * 100] : c, o.kind, S ? hw * 8 : o.mw || 0, [u0, -hw], [u1, -hw], [u1, hw], [u0, hw]);
      if (S) for (let v = F.n - 6; v < F.n; v++) { F.u8[v * 32 + 20] = Math.round(S.lane * 50); F.u8[v * 32 + 21] = S.n[0] + S.n[1] * 8 + (S.yellow ? 64 : 0) + (gap ? 128 : 0); }
      // what stands on the divider: a concrete barrier or a hedge, open where another road joins
      if (o.open && !gap && !o.open((P[k][0] + P[k + 1][0]) / 2, (P[k][1] + P[k + 1][1]) / 2)) {
        const hedge = S.kind === 'hedge', w = hedge ? 0.45 : 0.22, h = hedge ? 1.2 : 0.85, col = hex(hedge ? '#4f7d3f' : '#bdbab3'), a = L(k, 1, w), b = L(k + 1, 1, w), d = L(k + 1, -1, w), e = L(k, -1, w), m = L(k, 1, 0), up = q => [q[0], q[1] + h, q[2]];
        o.obj.wall(a[0], a[2], b[0], b[2], Math.min(a[1], b[1]) - 0.1, Math.max(a[1], b[1]) + h, col, 0, 0, 0, m[0], m[2]); o.obj.wall(e[0], e[2], d[0], d[2], Math.min(e[1], d[1]) - 0.1, Math.max(e[1], d[1]) + h, col, 0, 0, 0, m[0], m[2]);
        o.obj.quad(up(a), up(b), up(d), up(e), col);
      }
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
  // where the divider of road r is open: other roads, toll plazas and border posts
  function gapsIn(r, X0, Y0) {
    const S = [], at = world.placesInRect(X0 - 300, Y0 - 300, X0 + CS + 300, Y0 + CS + 300).filter(p => /^(toll|border)$/.test(p.type) || p.kind === 'border');
    for (const o of world.roadsInRect(X0 - 60, Y0 - 60, X0 + CS + 60, Y0 + CS + 60)) if (o !== r && o.cls <= 3) { const P = o.trim || o.pts, w = world.roadHalf(o) + 5; for (let k = 0; k + 3 < P.length; k += 2) if (Math.max(P[k], P[k + 2]) > X0 - 60 && Math.min(P[k], P[k + 2]) < X0 + CS + 60 && Math.max(P[k + 1], P[k + 3]) > Y0 - 60 && Math.min(P[k + 1], P[k + 3]) < Y0 + CS + 60) S.push([P[k], P[k + 1], P[k + 2] - P[k], P[k + 3] - P[k + 1], w]); }
    return (x, y) => at.some(p => Math.hypot(p.x - x, p.y - y) < 130) || S.some(([a, b, dx, dy, w]) => { const f = clamp(((x - a) * dx + (y - b) * dy) / (dx * dx + dy * dy || 1), 0, 1); return Math.hypot(x - a - dx * f, y - b - dy * f) < w; });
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
    const maxCls = s <= 16 ? 4 : s <= 32 ? 3 : 2, stp = Math.max(6, s / 2), near = s <= 16, turns = near ? world.turnsInRect(X0, Y0, X0 + CS, Y0 + CS) : [];
    for (const r of world.roadsInRect(X0 - 50, Y0 - 50, X0 + CS + 50, Y0 + CS + 50)) {
      if (r.cls > maxCls) continue;
      const sec = world.roadSection(r), st = { ...ROAD[Math.min(4, r.cls)], hw: sec.hw }, P = r.trim || r.pts;
      if (!P || P.length < 4) continue;
      for (const run of pieces(P, r.trimTun)) {
        const H = ribbon(F, X0, Y0, s, run.pts, st.hw, { st: stp, lift: r.cls <= 2 ? 0.32 : 0.22, col: st.col, kind: st.mark ? KIND.ROAD : 0, sec: st.mark ? sec : null, cls: r.cls, turns: turns.filter(t => t.road === r && t.kind === 'crossover'), open: s === 8 && sec.kind && sec.kind !== 'grass' ? gapsIn(r, X0, Y0) : null, side: st.sh, sideW: 1.6, sideDrop: 0.18,
          bridge: r.cls <= 3, obj: out.obj, surf: near ? out.surf : null, occ: out.occ, decks: s === 8 ? out.decks : null });
        portals(out.obj, X0, Y0, run, st.hw + 1, H);
      }
    }
    // where divided roads let you turn round: the widened edge opposite a gap in the divider, and bridges over motorways
    for (const t of turns) {
      if (s === 8) turnarounds.signs(out, X0, Y0, t);
      if (t.kind === 'turnaround') { turnarounds.build(out, X0, Y0, s, t); continue; }
      for (const e of [-1, 1]) for (const [a, b, w] of SW.LOON) {
        const Q = []; for (let k = 0; k <= 2; k++) { const q = t.at((a + (b - a) * k / 2) * -e, (t.hw + w / 2 - 0.25) * e); Q.push(q[0], q[1]); }
        for (const run of pieces(Q, null)) ribbon(F, X0, Y0, s, run.pts, w / 2 + 0.25, { st: 4, lift: 0.3, col: hex('#5a5e64'), kind: 0, side: hex('#b8b4a8'), sideW: 1.2, sideDrop: 0.18, surf: out.surf, occ: out.occ, decks: s === 8 ? out.decks : null });
      }
    }
    // the wide apron of a motorway toll plaza, narrowing in steps to the road on both sides
    if (near) for (const p of world.placesInRect(X0 - 200, Y0 - 200, X0 + CS + 200, Y0 + CS + 200)) {
      const e = p.type === 'toll' && world.plazaEvent(p); if (!e) continue;
      const w1 = SW.plazaHalf(e.sec), w0 = e.sec.hw, strip = (a, b, w) => { const Q = []; for (let k = 0, n = Math.ceil((b - a) / 12); k <= n; k++) { const q = e.at(a + (b - a) * k / n, 0); Q.push(q[0], q[1]); } for (const run of pieces(Q, null)) ribbon(F, X0, Y0, s, run.pts, w, { st: 6, lift: 0.56 + (w1 - w) * 0.0004, col: hex('#50545a'), kind: 0, side: hex('#b8b4a8'), sideW: 1.6, sideDrop: 0.18, surf: out.surf, occ: out.occ, decks: s === 8 ? out.decks : null }); };
      strip(-34, 34, w1); for (let k = 0; k < 6; k++) { const w = w1 + (w0 - w1) * (k + 0.5) / 6; strip(34 + k * 9, 43 + k * 9, w); strip(-43 - k * 9, -34 - k * 9, w); }
    }
    // gravel tracks out to the hinterland's hamlets, mines and outposts
    if (s <= 16) for (const pl of world.placesInRect(X0 - 9000, Y0 - 9000, X0 + CS + 9000, Y0 + CS + 9000)) {
      if (pl.type !== 'hl') continue;
      const tr = world.hinterTrack(pl); if (!tr) continue;
      let bx0 = 1e9, by0 = 1e9, bx1 = -1e9, by1 = -1e9;
      for (let q = 0; q < tr.length; q += 2) { bx0 = Math.min(bx0, tr[q]); bx1 = Math.max(bx1, tr[q]); by0 = Math.min(by0, tr[q + 1]); by1 = Math.max(by1, tr[q + 1]); }
      if (bx1 < X0 - 5 || bx0 > X0 + CS + 5 || by1 < Y0 - 5 || by0 > Y0 + CS + 5) continue;
      for (const run of pieces(tr, null)) ribbon(F, X0, Y0, s, run.pts, 2.75, { st: Math.max(6, s / 2), lift: 0.18, col: hex('#b9a47e'), kind: 0, occ: out.occ, surf: s === 8 ? out.surf : null });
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
    // level crossings: a road-level deck over the track, signal posts with St Andrew's crosses and twin red lights,
    // barrier arms standing raised (no train coming)
    if (s <= 16) for (const XC of world.crossingsInRect(X0, Y0, X0 + CS, Y0 + CS)) {
      const X = XC, D = SW.CROSSING[X.kind], O = out.obj, sin = Math.max(0.35, Math.abs(X.ux * X.ry - X.uy * X.rx)), g0 = drape(X.x, X.y, s, X.hw);
      box(O, X.x - X0, X.y - Y0, X.rx, X.ry, (X.hw + 0.8) / sin, 1.9, g0 + 0.2, g0 + 0.62, hex('#57595d'), hex('#5b5d61'));
      for (const gq of [-0.72, 0.72]) box(O, X.x - X0 - X.ry * gq, X.y - Y0 + X.rx * gq, X.rx, X.ry, (X.hw + 0.8) / sin, 0.05, g0 + 0.62, g0 + 0.66, hex('#9a9894'));
      if (s > 8) continue;
      for (const P of world.crossingPosts(X)) {
        const g = drape(P.x, P.y, s, 0.5), px = P.x - X0, py = P.y - Y0;
        if (X.kind === 'foot') {   // a kissing gate and a sign
          box(O, px, py, P.vx, P.vy, 0.9, 0.9, g, g + 1.1, hex('#5a6b4a'));
          box(O, px - P.vx * 1.2, py - P.vy * 1.2, P.vx, P.vy, 0.05, 0.05, g, g + 2, hex('#cfcfcf'));
          box(O, px - P.vx * 1.2, py - P.vy * 1.2, P.vx, P.vy, 0.03, 0.4, g + 1.5, g + 2, hex('#f4f4f4'));
          continue;
        }
        box(O, px, py, P.vx, P.vy, 0.08, 0.08, g, g + 3.4, hex('#dedede'));                                  // the post
        // St Andrew's cross near the top: a white and a red board across the post, facing the traffic
        box(O, px + P.vx * 0.12, py + P.vy * 0.12, -P.vy, P.vx, 0.62, 0.03, g + 2.85, g + 3.03, hex('#ffffff'));
        box(O, px + P.vx * 0.12, py + P.vy * 0.12, -P.vy, P.vx, 0.62, 0.03, g + 3.03, g + 3.21, hex('#d0312d'));
        if (D.lights) {   // the twin lamps on a black backboard, facing the traffic
          box(O, px + P.vx * 0.14, py + P.vy * 0.14, -P.vy, P.vx, 0.55, 0.05, g + 2.1, g + 2.6, hex('#1b1b1b'));
          for (const q of [-0.32, 0.32]) box(O, px + P.vx * 0.2 - P.vy * q, py + P.vy * 0.2 + P.vx * q, -P.vy, P.vx, 0.13, 0.04, g + 2.22, g + 2.48, hex('#e0392f'));
        }
        if (P.arm) {      // the barrier arm, raised: red and white bands, with its drive box at the foot
          box(O, px - P.vy * P.sv * 0.35, py + P.vx * P.sv * 0.35, P.vx, P.vy, 0.3, 0.3, g, g + 1.1, hex('#d8d8d8'));
          const len = Math.min(8, Math.max(2.5, X.hw + 0.8));
          for (let q = 0, y = g + 1.1; y < g + 1.1 + len; q++, y += 0.6) box(O, px - P.vy * P.sv * 0.35, py + P.vx * P.sv * 0.35, P.vx, P.vy, 0.06, 0.06, y, Math.min(y + 0.6, g + 1.1 + len), hex(q % 2 ? '#d0312d' : '#ffffff'));
        }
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
    // ground not taken by a road or building, and (free) not on a footpath either
    const open = (x, y) => own(x, y) && !(occ && occ[Math.floor((y - Y0) / 8) * 64 + Math.floor((x - X0) / 8)]), T = out.trails || [];
    const trail = (x, y, m) => { for (const [ax, ay, bx, by, l] of T) { if (Math.abs(x - ax) > m + l || Math.abs(y - ay) > m + l) continue; const dx = bx - ax, dy = by - ay, f = clamp(((x - ax) * dx + (y - ay) * dy) / (l * l), 0, 1); if (Math.hypot(x - ax - dx * f, y - ay - dy * f) < m) return true; } return false; };
    const free = (x, y) => open(x, y) && !trail(x, y, 1.5);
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
          if (!open(m[0], m[1]) && !(st < 4 && own(m[0], m[1]))) continue;
          if (trail(m[0], m[1], st < 4 ? 1.6 : st * 0.75 + 1.6)) { if (st >= 4) surface(ua, ub, va2, vb2, s === 8 ? 2 : 3.5, lift, col, mat); continue; }      // a path runs through: cut in small pieces along it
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
          const n = Math.max(1, Math.ceil((u1 - u0) / 8)), us = [u0];
          for (let k = 0; k < n; k++) { const a = u0 + (u1 - u0) * k / n, e = u0 + (u1 - u0) * (k + 1) / n, q = W((a + e) / 2, v), m = T.length && trail(q[0], q[1], 6) ? 5 : 1; for (let i = 1; i <= m; i++) us.push(a + (e - a) * i / m); }
          let prev = null;
          for (const u of us) {
            const L = W(u, v - w), Rr = W(u, v + w), M = W(u, v);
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
          // the farmstead stands on one base: farmyard and buildings (the base covers all of them)
          const f = { ox: fm.x, oy: fm.y, cx: 0, cy: 0, ux: fm.ca, uy: fm.sa };
          const ext = [yd[0], yd[1], yd[2], yd[3]];
          for (const B of L.B) { ext[0] = Math.min(ext[0], B[0]); ext[1] = Math.min(ext[1], B[1]); ext[2] = Math.max(ext[2], B[2]); ext[3] = Math.max(ext[3], B[3]); }
          for (const [u, v, r] of L.silos) { ext[0] = Math.min(ext[0], u - r); ext[1] = Math.min(ext[1], v - r); ext[2] = Math.max(ext[2], u + r); ext[3] = Math.max(ext[3], v + r); }
          const base = makeBase((u, v, o) => world.rigid(f, u, v, o), (x, y, o) => world.unrigid(f, x, y, o), [ext[0] - 2, ext[1] - 2, ext[2] + 2, ext[3] + 2], null);
          drawBase(out, X0, Y0, base, () => hex('#c4b896'), hex('#9c8f74'));
          const onBase = (x, y) => { const q = world.unrigid(f, x, y, [0, 0]), r = base.rect; return q[0] >= r[0] && q[0] <= r[2] && q[1] >= r[1] && q[1] <= r[3]; };
          props.farm(out, fm, (x, y) => onBase(x, y) ? base.top(x, y) : meshH(x, y, 8));
          const FB = world.farmBoundary(fm);
          if (FB.segs.length) {
            const R = FB.rect, cu = (R[0] + R[2]) / 2, cv = (R[1] + R[3]) / 2;
            drawBoundaries(out, X0, Y0, FB.segs, s => {
              const L = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) || 1, du = (s.b[0] - s.a[0]) / L, dv = (s.b[1] - s.a[1]) / L;
              const sg = (cu - s.a[0]) * -dv + (cv - s.a[1]) * du >= 0 ? 1 : -1, ins = s.st.t / 2 + 0.1, iu = -dv * sg * ins, iv = du * sg * ins;
              return d => world.rigid(f, s.a[0] + du * d + iu, s.a[1] + dv * d + iv, [0, 0]);
            }, (x, y) => base.top(x, y), () => world.rigid(f, cu, cv, [0, 0]));
          }
          const houseW = hex(['#efe6d2', '#e8d9bf', '#f3efe6', '#d9c4a3'][R() * 4 | 0]), houseR = hex(['#8e3b2a', '#6b4a3a', '#5a5f66'][R() * 3 | 0]);
          const barnW = hex(['#9b3a2e', '#7d5a3c', '#a8a39a', '#6f7d6a'][R() * 4 | 0]), barnR = hex(['#5a5f66', '#7a3a2e', '#8c8f94'][R() * 3 | 0]);
          for (const B of L.B) {
            const c = W((B[0] + B[2]) / 2, (B[1] + B[3]) / 2), ha = (B[2] - B[0]) / 2, hc = (B[3] - B[1]) / 2, ft = footing(base, c[0], c[1], [[B[0], B[1]], [B[2], B[1]], [B[2], B[3]], [B[0], B[3]]].map(q => W(q[0], q[1]))), g = ft.floor;
            const house = B[6] === 'h', glass = B[6] === 'g', H = house ? B[4] * 3 + 0.6 : glass ? 3.2 : Math.min(7, 3.8 + Math.min(ha, hc) * 0.12);
            building(out, X0, Y0, c[0], c[1], fr.ux, fr.uy, ha, hc, ft.bottom, g + H, house ? houseW : glass ? hex('#d6e8ec') : barnW, house ? houseR : glass ? hex('#e3eef0') : barnR, null,
              `${B[5]} · ${fm.name} · ${B[4]} floor${B[4] > 1 ? 's' : ''}`, g, { floors: B[4], style: house ? 0 : glass ? 2 : 4, front: -1, gable: true, pitch: glass ? 0.35 : house ? 0.75 : 0.45 });
          }
          for (const [u, v, r] of L.silos) {
            const c = W(u, v), g = base.top(c[0], c[1]), H = 12 + r * 1.2, n = 10, x = c[0] - X0, z = c[1] - Y0, col = hex('#cfccc6');
            for (let k = 0; k < n; k++) {
              const a0 = k / n * 6.2832, a1 = (k + 1) / n * 6.2832, p0 = [x + Math.cos(a0) * r, z + Math.sin(a0) * r], p1 = [x + Math.cos(a1) * r, z + Math.sin(a1) * r];
              O.wall(p0[0], p0[1], p1[0], p1[1], g - 0.5, g + H, k % 2 ? col : mix(col, [150, 150, 150], 0.12), 0, 0, 0, x, z);
              O.triC([p0[0], g + H, p0[1]], [p1[0], g + H, p1[1]], [x, g + H + r * 0.55, z], hex('#b9b6b0'), x, g + H - 1, z);
            }
            out.blds.push({ x: c[0], y: c[1], ux: 1, uy: 0, ha: r * 0.9, hc: r * 0.9, y0: g - 0.5, y1: g + H + r * 0.55, label: `Grain silo · ${fm.name} · ${Math.round(H)} m` });
          }
          for (const pd of (L.ponds || [])) {
            const P = [W(pd[0], pd[1]), W(pd[2], pd[1]), W(pd[2], pd[3]), W(pd[0], pd[3])], pc = W((pd[0] + pd[2]) / 2, (pd[1] + pd[3]) / 2);
            const g = onBase(pc[0], pc[1]) ? Math.max(...P.map(q => base.top(q[0], q[1]))) + 0.05 : Math.min(...P.map(q => meshH(q[0], q[1]))) + 0.15;
            F.quad(...P.map(q => [q[0] - X0, g, q[1] - Y0]), WATER, KIND.WATER);
          }
          yield;
        }
  }

  // city: street surface over each street cell, sidewalks, block grounds, buildings and park trees
  function* buildCity(out, X0, Y0, cities) {
    const p = [0, 0];
    for (const c of cities) {
      // which cells have their centre in this chunk
      let lx0 = 1e9, ly0 = 1e9, lx1 = -1e9, ly1 = -1e9;
      [lx0, ly0, lx1, ly1] = world.localBounds(c, X0, Y0, X0 + CS, Y0 + CS);
      const nR = world.cellRange(c);
      const i0 = Math.max(-nR, Math.floor((lx0 - c.S) / c.S)), i1 = Math.min(nR, Math.floor((lx1 + c.S) / c.S)), j0 = Math.max(-nR, Math.floor((ly0 - c.S) / c.S)), j1 = Math.min(nR, Math.floor((ly1 + c.S) / c.S));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const cl = world.cell(c, i, j);
        if (!cl) continue;
        world.toWorld(c, (cl.x0 + cl.x1) / 2, (cl.y0 + cl.y1) / 2, p);
        if (p[0] < X0 || p[0] >= X0 + CS || p[1] < Y0 || p[1] >= Y0 + CS) continue;
        if (cl.kind === 'urban' && world.cellSlope(c, cl.i, cl.j) > 0.09) { let n = 0; for (const b of world.blocks(c, cl)) { world.carAreas(c, b); if (++n % 6 === 0) yield; } }      // what the street grid asks for, a few blocks at a time
        const blocks = world.blocks(c, cl), sg = streetGrid(c, cl) /* reads cl.net, laid out by blocks() */, bases = blocks.map(b => blockBase(c, b, sg));
        cellSurface(out, X0, Y0, sg, bases, cl.nearPort ? c.port : null);
        if (cl.net) blockPads(out, X0, Y0, c, cl, sg);
        blocks.forEach((b, k) => { blockGeometry(out, X0, Y0, c, b, bases[k], cl, sg); blockBoundaries(out, X0, Y0, c, b, bases[k]); });
        paths.pavements(out, X0, Y0, c, cl, sg);
        marksOn.city(out, X0, Y0, c, cl, sg);
        lamps.city(out, X0, Y0, c, cl, sg, blocks, bases);
        yield;
        yield* props.city(out, c, cl, sg, blocks, bases, streetGrid);
        yield;
      }
    }
  }
  // the street surface of a city cell: a grid of nodes (every <= 8 m) draped over the terrain, shared by
  // the asphalt mesh and by the block bases that must stand a kerb above it
  function streetGrid(c, cl) {
    const p = [0, 0], steep = i => { const n = world.cell(c, cl.i + i[0], cl.j + i[1]); return !n || world.cellSlope(c, n.i, n.j) > 0.09; }, fine = steep([0, 0]);
    // at the edge of town the main road is whole: its outer half and pavement reach past the cell
    const M = world.cellMains(c, cl), e = [[-1, 0], [1, 0], [0, -1], [0, 1]].map(([i, j], k) => world.cell(c, cl.i + i, cl.j + j) ? 0 : M[k].half + 0.5);
    const x0 = cl.x0 - e[0], x1 = cl.x1 + e[1], y0 = cl.y0 - e[2], y1 = cl.y1 + e[3], n8 = L => Math.max(1, Math.ceil(L / 8)) * (fine ? 2 : 1), nx = n8(x1 - x0), ny = n8(y1 - y0);      // on steep ground nodes every 4 m
    const open = cl.nearRiver ? OPENRIVER : cl.nearRail ? RAILLAND : null;
    const hw = M.map(m => cl.net ? m.half : m.car);
    const G = [];   // [world x, height, world y, colour, local x, local y]
    for (let b = 0; b <= ny; b++) for (let a = 0; a <= nx; a++) {
      const lx = x0 + (x1 - x0) * a / nx, ly = y0 + (y1 - y0) * b / ny;
      world.toWorld(c, lx, ly, p);
      const ring = lx - cl.x0 < hw[0] + 2 || cl.x1 - lx < hw[1] + 2 || ly - cl.y0 < hw[2] + 2 || cl.y1 - ly < hw[3] + 2;
      let h = lowered(p[0], p[1]) ? landH(p[0], p[1]) + 0.15 : topGround(p[0], p[1], 5) + 0.15;
      // arterials over a river become bridges
      if (ring && cl.nearRiver && world.riverDist(p[0], p[1]) < 4) h += 3;
      G.push([p[0], h, p[1], !ring && open && !cl.net ? open : ring ? ARTERIAL : ASPHALT, lx, ly]);
    }
    levels.shape(c, cl, G, nx + 1, x0, y0, (x1 - x0) / nx, (y1 - y0) / ny, v => cl.nearRiver && world.riverDist(v[0], v[2]) < 4);
    // beside a cell with half as many nodes the extra ones lie on its edge
    if (fine) for (const [i, j, a0, a1, b0, b1] of [[-1, 0, 0, 0, 0, ny], [1, 0, nx, nx, 0, ny], [0, -1, 0, nx, 0, 0], [0, 1, 0, nx, ny, ny]]) if (!steep([i, j])) for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) { const k = i ? b : a, d = i ? nx + 1 : 1, K = b * (nx + 1) + a; if (k % 2) G[K][1] = (G[K - d][1] + G[K + d][1]) / 2; }
    // height of the drawn street surface at a point given in city-local coordinates (same triangles as the mesh)
    const heightAt = (lx, ly) => {
      const fx = clamp((lx - x0) / (x1 - x0) * nx, 0, nx), fy = clamp((ly - y0) / (y1 - y0) * ny, 0, ny);
      const a = Math.min(nx - 1, Math.floor(fx)), b = Math.min(ny - 1, Math.floor(fy)), tx = fx - a, ty = fy - b, W1 = nx + 1;
      const A = G[b * W1 + a][1], B = G[b * W1 + a + 1][1], C = G[(b + 1) * W1 + a + 1][1], D = G[(b + 1) * W1 + a][1];
      return tx >= ty ? A + (B - A) * tx + (C - B) * ty : A + (C - D) * tx + (D - A) * ty;
    };
    // the shelves cars stand on (parts/parking.js): the surface gives way below them
    const shelves = new Map();
    if (cl.net && cl.net.mode === 'terraces') for (const b of world.blocks(c, cl)) {
      if (!b.own) continue; const A = world.carAreas(c, b); if (!A.length) continue; const f = world.frame(c, b), q = [0, 0], h = (u, v) => { world.rigid(f, u, v, q); world.toLocal(c, q[0], q[1], q); return heightAt(q[0], q[1]); }, list = A.map(a => { const z = hill.shelf(a, h, A); return a.z = z, { r: a.r, z }; });
      shelves.set(b, list);
    }
    for (const [b, list] of shelves) {
      const f = world.frame(c, b), q = [0, 0], R = Math.hypot(b.B[2] - b.B[0], b.B[3] - b.B[1]) / 2 + 4, m = world.rigid(f, (b.B[0] + b.B[2]) / 2, (b.B[1] + b.B[3]) / 2, [0, 0]);
      for (const v of G) { if (Math.abs(v[0] - m[0]) > R || Math.abs(v[2] - m[1]) > R) continue; world.unrigid(f, v[0], v[2], q); if (q[0] < b.B[0] - 0.4 || q[0] > b.B[2] + 0.4 || q[1] < b.B[1] - 0.4 || q[1] > b.B[3] + 0.4) continue; for (const { r, z } of list) if (q[0] > r[0] - 4.5 && q[0] < r[2] + 4.5 && q[1] > r[1] - 4.5 && q[1] < r[3] + 4.5) v[1] = Math.min(v[1], z(clamp(q[0], r[0], r[2]), clamp(q[1], r[1], r[3])) - 0.17); }
    }
    // the nodes round some points of the world: [first, last in a row, first, last row]
    const span = (P, m) => { let a = 1e9, b = 1e9, d = -1e9, e = -1e9; const q = [0, 0]; for (const [x, y] of P) { world.toLocal(c, x, y, q); a = Math.min(a, q[0]); d = Math.max(d, q[0]); b = Math.min(b, q[1]); e = Math.max(e, q[1]); } const X = v => (v - x0) / (x1 - x0) * nx, Y = v => (v - y0) / (y1 - y0) * ny; return [Math.max(0, Math.floor(X(a - m))), Math.min(nx, Math.ceil(X(d + m))), Math.max(0, Math.floor(Y(b - m))), Math.min(ny, Math.ceil(Y(e + m)))]; };
    return { span, shelves, nx, ny, G, heightAt, x0, x1, y0, y1, wide: e.some(v => v) ? v => v[4] < cl.x0 - 0.01 || v[4] > cl.x1 + 0.01 || v[5] < cl.y0 - 0.01 || v[5] > cl.y1 + 0.01 : null };
  }
  // asphalt over the cell; quads hidden under a block base are left out
  function cellSurface(out, X0, Y0, sg, bases, port = null) {
    const F = out.flat, { nx, ny, G } = sg, W1 = nx + 1;
    // the base a node is under (-1 none): a tile is left out only when one base hides all of it, never a lane between two
    const under = new Int32Array(G.length).fill(-1);
    bases.forEach((bs, k) => {
      const r = bs.rect, [a0, a1, b0, b1] = sg.span(bs.edges.map(e => e[0]), 6);
      for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) { const K = b * W1 + a, v = G[K]; if (under[K] < 0 && (bs.covers ? bs.covers(v[0], v[2]) : v[4] > r[0] + 0.5 && v[4] < r[2] - 0.5 && v[5] > r[1] + 0.5 && v[5] < r[3] - 0.5)) under[K] = k; }
    });
    // beside a river or railway the ground between blocks is open land, but a street still runs along every block there is
    const land = v => (v[3] === OPENRIVER || v[3] === RAILLAND) && bases.some(b => !b.covers && v[4] > b.rect[0] - 9 && v[4] < b.rect[2] + 9 && v[5] > b.rect[1] - 9 && v[5] < b.rect[3] + 9) ? ASPHALT : v[3];
    for (let b = 0; b < ny; b++) for (let a = 0; a < nx; a++) {
      const iA = b * W1 + a, iB = iA + 1, iC = iA + W1 + 1, iD = iA + W1;
      if (under[iA] >= 0 && under[iA] === under[iB] && under[iA] === under[iC] && under[iA] === under[iD]) continue;
      const A = G[iA], B = G[iB], C = G[iC], D = G[iD];
      if (sg.wide && [A, B, C, D].some(v => sg.wide(v) && (world.elev(v[0], v[2], 12) <= 0.0008 || (port && landmarks.inPort(port, v[0], v[2]))))) continue;      // no road out on the water
      const col = [A, B, C, D].some(v => v[3] === ARTERIAL) ? ARTERIAL : port && landmarks.inPort(port, A[0], A[2]) ? PORTLAND : [A, B, C, D].some(v => land(v) === ASPHALT) ? ASPHALT : A[3];
      F.quad([A[0] - X0, A[1], A[2] - Y0], [B[0] - X0, B[1], B[2] - Y0], [C[0] - X0, C[1], C[2] - Y0], [D[0] - X0, D[1], D[2] - Y0], col);
    }
    const reach = (sg.x1 - sg.x0) / nx < 6 ? 4.6 : 9; for (const v of G) out.surf.push(v[0], v[2], reach, v[1]);
  }

  // a simple polygon [[x, y]] as convex pieces: itself, or triangles when some corner turns inwards (round a turning circle)
  function convexParts(K) {
    const turn = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]), bent = V => V.some((v, i) => turn(V[(i + V.length - 1) % V.length], v, V[(i + 1) % V.length]) < -1e-6);
    let A = 0; for (let i = 1; i + 1 < K.length; i++) A += turn(K[0], K[i], K[i + 1]);
    const V = A < 0 ? K.slice().reverse() : K.slice(), out = [];
    while (V.length > 3 && bent(V)) {
      const n = V.length;
      let ear = -1, best = -1;      // the plumpest ear: long thin triangles cost more tiles
      for (let i = 0; i < n; i++) {
        const a = V[(i + n - 1) % n], b = V[i], c = V[(i + 1) % n], t = turn(a, b, c);
        if (t < 0 || V.some(p => p !== a && p !== b && p !== c && turn(a, b, p) >= 0 && turn(b, c, p) >= 0 && turn(c, a, p) >= 0)) continue;
        const q = t / ((c[0] - a[0]) ** 2 + (c[1] - a[1]) ** 2 + 1); if (q > best) { best = q; ear = i; }
      }
      if (ear < 0) break;
      const T = [V[(ear + n - 1) % n], V[ear], V[(ear + 1) % n]];
      if (turn(...T) > 1e-6) out.push(T);
      V.splice(ear, 1);
    }
    out.push(V);
    return out;
  }
  // the ground of irregular blocks: every polygon laid on the street surface, a low kerb above it (yards, gardens, pavements,
  // and the greens in the middle of roundabouts). Clipped to the surface's own triangles, so it follows the slopes exactly.
  function blockPads(out, X0, Y0, c, cl, sg) {
    const F = out.flat, { nx, ny, G } = sg, W1 = nx + 1, net = cl.net, lift = 0.11, ox = c.x, oy = c.y;
    let pads = net.polys.map(b => [b.K, mix(hex(BLOCK[b.type] || (SW.FAC[b.type] && SW.FAC[b.type].ground) || BLOCK.res), [184, 180, 172], /park|cemetery|vacant|suburb/.test(b.type) ? 0 : 0.25)]);
    for (const K of net.open) pads.push([K, cl.nearRiver ? OPENRIVER : RAILLAND]);
    for (const o of net.circles) if (o.kind === 'round') pads.push([Array.from({ length: 14 }, (_, k) => [o.x + Math.cos(k / 14 * 6.2832) * o.r * 0.5, o.y + Math.sin(k / 14 * 6.2832) * o.r * 0.5]), hex(BLOCK.park)]);
    pads = pads.flatMap(([K, col]) => convexParts(K).map(T => [T, col]));
    const boxes = pads.map(([K]) => { let a = 1e9, b = 1e9, d = -1e9, e = -1e9; for (const q of K) { a = Math.min(a, q[0]); b = Math.min(b, q[1]); d = Math.max(d, q[0]); e = Math.max(e, q[1]); } return [a, b, d, e]; });
    const near = [];      // the pads near each tile
    pads.forEach(([K], k) => { const [a0, a1, b0, b1] = sg.span(K.map(v => [v[0] + ox, v[1] + oy]), 6); for (let b = b0; b <= b1 && b < ny; b++) for (let a = a0; a <= a1 && a < nx; a++) (near[b * nx + a] || (near[b * nx + a] = [])).push(k); });
    for (let b = 0; b < ny; b++) for (let a = 0; a < nx; a++) {
      const iA = b * W1 + a, Q = [G[iA], G[iA + 1], G[iA + W1 + 1], G[iA + W1]].map(v => [v[0] - ox, v[2] - oy, v[1]]);
      const x0 = Math.min(Q[0][0], Q[1][0], Q[2][0], Q[3][0]), x1 = Math.max(Q[0][0], Q[1][0], Q[2][0], Q[3][0]), y0 = Math.min(Q[0][1], Q[1][1], Q[2][1], Q[3][1]), y1 = Math.max(Q[0][1], Q[1][1], Q[2][1], Q[3][1]);
      for (const k of near[b * nx + a] || []) {
        const bb = boxes[k]; if (x0 > bb[2] || x1 < bb[0] || y0 > bb[3] || y1 < bb[1]) continue;
        for (const T of [[Q[0], Q[1], Q[2]], [Q[0], Q[2], Q[3]]]) {
          const [A, B, C] = T, det = (B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1]); if (Math.abs(det) < 1e-6) continue;
          // the polygon clipped to this triangle
          let R = pads[k][0];
          for (let e = 0; e < 3 && R.length > 2; e++) {
            const p = T[e], q = T[(e + 1) % 3], sd = v => ((q[0] - p[0]) * (v[1] - p[1]) - (q[1] - p[1]) * (v[0] - p[0])) * det, N = [];
            for (let i = 0; i < R.length; i++) { const u = R[i], v = R[(i + 1) % R.length], su = sd(u), sv = sd(v); if (su >= 0) N.push(u); if ((su >= 0) !== (sv >= 0)) { const t = su / (su - sv); N.push([u[0] + (v[0] - u[0]) * t, u[1] + (v[1] - u[1]) * t]); } }
            R = N;
          }
          if (R.length < 3) continue;
          const H = R.map(v => { const s = ((v[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (v[1] - A[1])) / det, t = ((B[0] - A[0]) * (v[1] - A[1]) - (v[0] - A[0]) * (B[1] - A[1])) / det; return [v[0] + ox - X0, A[2] + (B[2] - A[2]) * s + (C[2] - A[2]) * t + lift, v[1] + oy - Y0]; });
          const col = c.port && cl.nearPort && landmarks.inPort(c.port, H[0][0] + X0, H[0][2] + Y0) ? PORTLAND : pads[k][1];
          for (let i = 1; i + 1 < H.length; i += 2) F.quad(H[0], H[i], H[i + 1], H[Math.min(i + 2, H.length - 1)], col);
        }
      }
    }
  }

  // ------------------------------------------------------------ bases: one solid slab under every area that holds buildings
  // Its top is a single plane, at least a kerb above the street around it and above the terrain under it; buildings and
  // trees stand on that top. Ground layers therefore never overlap or z-fight, whatever the terrain does.
  // Gentle ground gives a level terrace (a low retaining wall on the downhill side), an even slope a tilted slab, and
  // uneven ground (big blocks on hillsides) a top that follows the ground node by node, never more than needed above it.
  // The outline is a rectangle in the area's own coordinates (u, v), mapped to the world by `map`: for city blocks that is
  // the (warped) city grid, so a base follows its streets exactly and never reaches into the next block.
  const KERB = 0.15, TERRAIN_CLEAR = 0.06, LEVEL_DROP = 1.2, PLANE_GAP = 0.8, SIDEWALK_W = 2.5, GRID = 8;
  const groundH = (x, y) => lowered(x, y) ? meshH(x, y, 8) : Math.max(meshH(x, y, 8), meshH(x, y, 16));
  // map(u, v, out) -> world point, unmap(x, y, out) -> (u, v), rect = [u0, v0, u1, v1],
  // streetH(u, v): street surface to clear (or null), cuts = extra grid lines { u: [...], v: [...] } where the top changes colour
  function makeBase(map, unmap, rect, streetH, cuts = { u: [], v: [] }) {
    const [u0, v0, u1, v1] = rect, p = [0, 0];
    // what the top must clear, sampled every <= 2 m
    const S = [], nu = Math.max(2, Math.ceil((u1 - u0) / 2)), nv = Math.max(2, Math.ceil((v1 - v0) / 2));
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = u0 + (u1 - u0) * i / nu, v = v0 + (v1 - v0) * j / nv;
      map(u, v, p);
      S.push([p[0], p[1], Math.max(groundH(p[0], p[1]) + TERRAIN_CLEAR, streetH ? streetH(u, v) + KERB : -1e9), u, v]);
    }
    // drawing grid: <= 8 m, with the colour boundaries as grid lines
    const lines = (a0, a1, extra) => {
      const n = Math.max(1, Math.ceil((a1 - a0) / GRID)), L = [];
      for (let k = 0; k <= n; k++) L.push(a0 + (a1 - a0) * k / n);
      for (const e of extra) if (e > a0 + 0.05 && e < a1 - 0.05) L.push(e);
      return L.sort((x, y) => x - y).filter((x, k, A) => !k || x - A[k - 1] > 0.05);
    };
    const U = lines(u0, u1, cuts.u), V = lines(v0, v1, cuts.v), W1 = U.length;
    const cellOf = (L, t) => { let k = 0; while (k < L.length - 2 && t > L[k + 1]) k++; return k; };
    // 1. try a plane (world coordinates) through the required heights: a level terrace if the fall is small
    let xc = 0, yc = 0; for (const s of S) { xc += s[0]; yc += s[1]; } xc /= S.length; yc /= S.length;
    let sxx = 0, syy = 0, sxy = 0, sh = 0, sxh = 0, syh = 0;
    for (const [x, y, h] of S) { const dx = x - xc, dy = y - yc; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; sh += h; sxh += dx * h; syh += dy * h; }
    const det = sxx * syy - sxy * sxy;
    let bx = det > 1e-9 ? (sxh * syy - syh * sxy) / det : 0, by = det > 1e-9 ? (syh * sxx - sxh * sxy) / det : 0;
    let lo = 1e9, hi = -1e9;
    for (const [x, y] of S) { const t = bx * (x - xc) + by * (y - yc); lo = Math.min(lo, t); hi = Math.max(hi, t); }
    if (hi - lo <= LEVEL_DROP) bx = by = 0;
    let a = -1e9;
    for (const [x, y, h] of S) a = Math.max(a, h - bx * (x - xc) - by * (y - yc));       // raise until nothing comes through
    const plane = (x, y) => a + bx * (x - xc) + by * (y - yc);
    let gap = 0; for (const [x, y, h] of S) gap = Math.max(gap, plane(x, y) - h);
    const flat = gap <= PLANE_GAP;
    // 2. otherwise the top follows the ground: one height per grid node, raised just enough that every sample
    //    is covered by the drawn triangles (A-B-C, A-C-D of each cell)
    let H = null;
    if (!flat) {
      H = new Float64Array(U.length * V.length).fill(-1e9);
      for (const s of S) {                                   // start from the requirement at the nearest node
        const i = cellOf(U, s[3]), j = cellOf(V, s[4]);
        const ii = s[3] - U[i] < U[i + 1] - s[3] ? i : i + 1, jj = s[4] - V[j] < V[j + 1] - s[4] ? j : j + 1;
        H[jj * W1 + ii] = Math.max(H[jj * W1 + ii], s[2]);
      }
      for (let k = 0; k < H.length; k++) if (H[k] < -1e8) { const q = map(U[k % W1], V[(k / W1) | 0], [0, 0]); H[k] = groundH(q[0], q[1]) + TERRAIN_CLEAR; }
      for (const s of S) {
        const i = cellOf(U, s[3]), j = cellOf(V, s[4]), iA = j * W1 + i, k4 = [iA, iA + 1, iA + W1 + 1, iA + W1];
        const tx = (s[3] - U[i]) / (U[i + 1] - U[i]), ty = (s[4] - V[j]) / (V[j + 1] - V[j]);
        const [A, B, C, D] = k4.map(k => H[k]);
        const h = tx >= ty ? A + (B - A) * tx + (C - B) * ty : A + (C - D) * tx + (D - A) * ty;
        if (s[2] > h) for (const k of k4) H[k] += s[2] - h;  // raising only adds: cells already covered stay covered
      }
    }
    return finishBase(map, unmap, rect, streetH, U, V, H, plane, flat, bx === 0 && by === 0);
  }
  // the base with top heights H at the nodes of U x V, or, when flat, with one plane as its top
  function finishBase(map, unmap, rect, streetH, U, V, H, plane = null, flat = false, even = false) {
    const [u0, v0, u1, v1] = rect, p = [0, 0], W1 = U.length, cellOf = (L, t) => { let k = 0; while (k < L.length - 2 && t > L[k + 1]) k++; return k; };
    const q = [0, 0];
    const topUV = (u, v) => {
      const i = cellOf(U, u), j = cellOf(V, v), iA = j * W1 + i;
      const tx = clamp((u - U[i]) / (U[i + 1] - U[i]), 0, 1), ty = clamp((v - V[j]) / (V[j + 1] - V[j]), 0, 1);
      const A = H[iA], B = H[iA + 1], C = H[iA + W1 + 1], D = H[iA + W1];
      return tx >= ty ? A + (B - A) * tx + (C - B) * ty : A + (C - D) * tx + (D - A) * ty;
    };
    const top = flat ? plane : (x, y) => { unmap(x, y, q); return topUV(q[0], q[1]); };   // top height at a world point
    const node = (u, v) => { map(u, v, p); return [p[0], p[1], flat ? plane(p[0], p[1]) : topUV(u, v)]; };
    const N = V.map(v => U.map(u => node(u, v)));
    // outline, walked round, with the lowest ground under each stretch (the walls reach below it)
    const ring = [];
    const walk = (us, vs) => us.forEach((u, k) => ring.push([u, vs[k]]));
    walk(U, U.map(() => v0)); walk(V.map(() => u1), V); walk([...U].reverse(), U.map(() => v1)); walk(V.map(() => u0), [...V].reverse());
    const edges = [];
    for (let k = 0; k + 1 < ring.length; k++) {
      const [ua, va] = ring[k], [ub, vb] = ring[k + 1];
      if (Math.abs(ua - ub) + Math.abs(va - vb) < 1e-6) continue;
      let low = 1e9;
      for (let t = 0; t <= 4; t++) { const u = ua + (ub - ua) * t / 4, v = va + (vb - va) * t / 4; map(u, v, p); low = Math.min(low, groundH(p[0], p[1]), streetH ? streetH(u, v) : 1e9); }
      edges.push([node(ua, va), node(ub, vb), low - 0.5]);
    }
    return { rect, top, unmap, U, V, N, edges, level: flat && even, flat };
  }
  // draw a base: side walls (obj mesh) and its top (flat mesh); colourAt(u, v) gives the colour of the top at a grid cell
  function drawBase(out, X0, Y0, base, colourAt, wallCol) {
    const { U, V, N, edges } = base, F = out.flat, O = out.obj;
    const mid = N[V.length >> 1][U.length >> 1], cx = mid[0] - X0, cy = mid[2] - 1, cz = mid[1] - Y0;
    const G = q => [q[0] - X0, q[2], q[1] - Y0];
    for (const [A, B, low] of edges) {
      if (Math.max(A[2], B[2]) - low < 0.01) continue;
      O.triC([A[0] - X0, low, A[1] - Y0], [B[0] - X0, low, B[1] - Y0], G(B), wallCol, cx, cy, cz);
      O.triC([A[0] - X0, low, A[1] - Y0], G(B), G(A), wallCol, cx, cy, cz);
    }
    for (let j = 0; j + 1 < V.length; j++) for (let i = 0; i + 1 < U.length; i++) {
      const col = base.steps && (U[i + 1] - U[i] < 0.05 || V[j + 1] - V[j] < 0.05) ? WALL_STONE : colourAt((U[i] + U[i + 1]) / 2, (V[j] + V[j + 1]) / 2);
      F.quad(G(N[j][i]), G(N[j][i + 1]), G(N[j + 1][i + 1]), G(N[j + 1][i]), col);
    }
    // walkable: the camera stands on the base
    for (const row of N) for (const q of row) out.surf.push(q[0], q[1], 4.5, q[2]);
  }
  // a city block: sidewalk ring and block ground on one base, outlined by the city grid
  function blockBase(c, b, sg) {
    if (b.own) {      // a plot area with a straight frame of its own; the pavement round it is the block's pad
      const f = b.frame, m = 0.4, r = [b.B[0] - m, b.B[1] - m, b.B[2] + m, b.B[3] + m], q = [0, 0];
      // street heights are kept in the city's bent net: carry points at most 30 m apart over and interpolate between them
      const nu = Math.max(1, Math.ceil((r[2] - r[0]) / 30)), nv = Math.max(1, Math.ceil((r[3] - r[1]) / 30)), L = [];
      for (let b1 = 0; b1 <= nv; b1++) for (let a1 = 0; a1 <= nu; a1++) { world.rigid(f, r[0] + (r[2] - r[0]) * a1 / nu, r[1] + (r[3] - r[1]) * b1 / nv, q); L.push(world.toLocal(c, q[0], q[1], [0, 0])); }
      const streetH = sg ? (u, v) => {
        const S = (u - r[0]) / (r[2] - r[0]) * nu, T = (v - r[1]) / (r[3] - r[1]) * nv, i = clamp(Math.floor(S), 0, nu - 1), j = clamp(Math.floor(T), 0, nv - 1), s = S - i, t = T - j;
        const A = L[j * (nu + 1) + i], B = L[j * (nu + 1) + i + 1], C = L[(j + 1) * (nu + 1) + i], D = L[(j + 1) * (nu + 1) + i + 1], k = [(1 - s) * (1 - t), s * (1 - t), (1 - s) * t, s * t];
        return sg.heightAt(A[0] * k[0] + B[0] * k[1] + C[0] * k[2] + D[0] * k[3], A[1] * k[0] + B[1] * k[1] + C[1] * k[2] + D[1] * k[3]);
      } : null;
      const map = (u, v, o) => world.rigid(f, u, v, o), unmap = (x, y, o) => world.unrigid(f, x, y, o);
      const base = b.cell.net.mode === 'terraces' ? hill.terraces(c, b, map, unmap, r, streetH, sg && sg.shelves.get(b)) : makeBase(map, unmap, r, streetH, { u: [b.B[0], b.B[2]], v: [b.B[1], b.B[3]] });
      base.covers = (x, y) => { world.unrigid(f, x, y, q); return q[0] > r[0] + 0.5 && q[0] < r[2] - 0.5 && q[1] > r[1] + 0.5 && q[1] < r[3] - 0.5; };
      return base;
    }
    const [x0, y0, x1, y1] = b.B, m = SIDEWALK_W;
    return makeBase((u, v, o) => world.toWorld(c, u, v, o), (x, y, o) => world.toLocal(c, x, y, o), [x0 - m, y0 - m, x1 + m, y1 + m], sg ? sg.heightAt : null, { u: [x0, x1], v: [y0, y1] });
  }
  const KERB_COL = hex('#a9a59c'), PORTLAND = hex('#aaa9a6');
  // the floor of a building or tree standing on a base, and how deep its walls go (below the base top and the ground)
  const footing = (base, x, y, corners) => {
    // the floor lies on the highest ground under the building, so no side of it is buried
    let low = 1e9, high = base.top(x, y);
    for (const [cx, cy] of corners) { low = Math.min(low, base.top(cx, cy), meshH(cx, cy, 8)); high = Math.max(high, base.top(cx + (x - cx) * 0.03, cy + (y - cy) * 0.03)); }
    corners.forEach(([ax, ay], k) => { const [bx, by] = corners[(k + 1) % corners.length]; for (const t of [0.25, 0.5, 0.75]) low = Math.min(low, meshH(ax + (bx - ax) * t, ay + (by - ay) * t, 8)); });
    return { floor: high, bottom: low - 0.3 };
  };
  function blockGeometry(out, X0, Y0, c, b, base, cl, sg) {
    const f = world.frame(c, b), [x0, y0, x1, y1] = b.B;
    const gc = hex((BLOCK[b.type] || (SW.FAC[b.type] && SW.FAC[b.type].ground) || BLOCK.res));
    const inner = b.type === 'park' || b.type === 'cemetery' || b.type === 'suburb' ? gc : mix(gc, [184, 180, 172], 0.2);
    drawBase(out, X0, Y0, base, (u, v) => u > x0 && u < x1 && v > y0 && v < y1 ? inner : SIDEWALK, base.steps ? WALL_STONE : KERB_COL);
    base.floors = [];
    const list = world.buildings(c, b), p = [0, 0];
    const nm = world.blockName ? world.blockName(c, b) : '';
    list.forEach((B, idx) => {
      const u = (B[0] + B[2]) / 2, v = (B[1] + B[3]) / 2;
      world.rigid(f, u, v, p);
      const ha = (B[2] - B[0]) / 2, hc = (B[3] - B[1]) / 2;
      if (ha < 0.5 || hc < 0.5) return;
      // standing on the base: the floor at its centre, the walls reaching down into the slab
      const vx = -f.uy, vy = f.ux, ft = footing(base, p[0], p[1], [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, d]) => [p[0] + f.ux * ha * a + vx * hc * d, p[1] + f.uy * ha * a + vy * hc * d]));
      base.floors[idx] = ft.floor;
      let fc = null;
      try { fc = world.facade(c, b, idx); } catch (e) { fc = null; }
      const wall = fc && fc.wall ? hex(fc.wall[1]) : hex('#d8d2c8'), roof = fc && fc.roof ? hex(fc.roof[1]) : hex('#77787c'), acc = fc && fc.accent ? hex(fc.accent[1]) : null;
      const label = `${nm && idx === 0 ? nm + ' — ' : ''}${USES[B[5]] || 'Building'} · ${B[6]} floor${B[6] > 1 ? 's' : ''} · ${Math.round(B[4])} m${fc && fc.wall ? ' · ' + fc.wall[0] : ''}`;
      let style = STYLE_OF[USES[B[5]]]; if (style === undefined) style = 1;
      if (B[9] && style <= 1) style = 3;                      // flats or offices over shops
      building(out, X0, Y0, p[0], p[1], f.ux, f.uy, ha, hc, ft.bottom, ft.floor + B[4], wall, roof, acc, label, ft.floor, { floors: B[6], style, front: B[7] === undefined ? -1 : B[7] });
      // on a slope the storeys below the entrance show on the downhill side
      if (base.steps) { const fh = clamp(B[4] / Math.max(1, B[6]), 2.7, 3.6), n = hill.lower(base, f, p, ha, hc, ft.floor, fh); if (n) building(out, X0, Y0, p[0], p[1], f.ux, f.uy, ha + 0.02, hc + 0.02, ft.bottom, ft.floor, wall, roof, null, label, ft.floor - n * fh, { floors: n, style: style === 3 ? 0 : style, front: 9, under: true }); }
    });
    landmarks.blockGrounds(out, X0, Y0, c, b, base);      // courts, pools, stands, car parks, stalls
    const onPath = paths.block(out, X0, Y0, c, b, base, cl, sg);
    // trees in parks, cemeteries, gardens: on the base too, off the paths
    if (/^(park|cemetery|vacant|suburb|plaza)$/.test(b.type)) {
      for (const t of world.trees(c, b)) { if (onPath && onPath(t[0], t[1], 0.5)) continue; world.rigid(f, t[0], t[1], p); const sd = SW.hash3(Math.round(p[0]), Math.round(p[1]), 5); tree(out.obj, p[0] - X0, p[1] - Y0, base.top(p[0], p[1]), pickSp(SPECIES.park, (sd >>> 8) / 16777216), sd, clamp(t[2] / 3.2, 0.6, 1.3)); }
    }
  }
  // ------------------------------------------------------------ plot boundaries: walls, fences, hedges, gates (see world/parts/boundaries.js)
  // pathOf(s) gives at(d): the world point d metres along piece s; gAt(x, y) the ground (base top) there; insideOf(s) a world
  // point inside the plot the piece bounds (which way gates' booths and kissing-gate pens go).
  const SOLID_P = new Set([0, 23, 24, 26, 29, 30, 36, 53, 55, 56, 61]);
  const hexC = new Map(), HX = h => { let c = hexC.get(h); if (!c) { c = hex(h); hexC.set(h, c); } return c; };
  const enc = sp => clamp(Math.round(Math.sqrt(Math.max(sp, 0)) * 100), 0, 255);
  // one patterned vertical quad from A to B (world x, y), bottoms ya0/yb0, tops ya1/yb1; v measured from the layer foot
  function fq(O, X0, Y0, A, B, ya0, ya1, yb0, yb1, fa, fb, ua, ub, col, p, sp, H) {
    let nx = B[1] - A[1], nz = -(B[0] - A[0]); const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
    const m0 = enc(sp), m1 = clamp(Math.round(H * 20), 0, 255);
    const P = [[A[0] - X0, ya0, A[1] - Y0, ua, ya0 - fa], [B[0] - X0, yb0, B[1] - Y0, ub, yb0 - fb], [B[0] - X0, yb1, B[1] - Y0, ub, yb1 - fb], [A[0] - X0, ya1, A[1] - Y0, ua, ya1 - fa]];
    for (const k of [0, 1, 2, 0, 2, 3]) { const q = P[k]; O.v(q[0], q[1], q[2], nx, 0, nz, col, m0, m1, KIND.FENCE, p, q[3], q[4]); }
  }
  function drawBoundaries(out, X0, Y0, segs, pathOf, gAt, insideOf, fine = 3) {
    const O = out.obj;
    for (const s of segs) {
      const st = s.st, L = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]);
      if (L < 0.3) continue;
      const at = pathOf(s);
      // runs between gates
      const runs = []; let from = 0;
      for (const g of [...s.gates].sort((a, b) => a.s0 - b.s0)) { if (g.s0 - from > 0.05) runs.push([from, g.s0]); from = g.s1; }
      if (L - from > 0.05) runs.push([from, L]);
      for (const [r0, r1] of runs) {
        const n = Math.max(1, Math.ceil((r1 - r0) / fine)), pts = [];
        for (let k = 0; k <= n; k++) { const d = r0 + (r1 - r0) * k / n, P = at(d); pts.push([P, gAt(P[0], P[1]), d]); }
        if (!st.bollardsOnly) for (const ly of st.layers) {
          const H = ly.y1 - ly.y0, col = HX(ly.col), foot = ly.y0 === 0 ? -0.3 : ly.y0;
          for (let k = 0; k < n; k++) {
            const [A, ga, da] = pts[k], [B, gb, db] = pts[k + 1];
            if (ly.t > 0) {
              // a solid course: two patterned faces, a top, end caps
              const ex = B[0] - A[0], ey = B[1] - A[1], el = Math.hypot(ex, ey) || 1, ox = -ey / el * ly.t / 2, oy = ex / el * ly.t / 2;
              const A1 = [A[0] + ox, A[1] + oy], B1 = [B[0] + ox, B[1] + oy], A2 = [A[0] - ox, A[1] - oy], B2 = [B[0] - ox, B[1] - oy];
              fq(O, X0, Y0, A1, B1, ga + foot, ga + ly.y1, gb + foot, gb + ly.y1, ga + ly.y0, gb + ly.y0, da, db, col, ly.p, ly.sp, H);
              fq(O, X0, Y0, A2, B2, ga + foot, ga + ly.y1, gb + foot, gb + ly.y1, ga + ly.y0, gb + ly.y0, da, db, col, ly.p, ly.sp, H);
              const tc = ly.p === 43 || ly.p === 57 ? mix(col, [40, 70, 35], 0.25) : mix(col, [255, 255, 255], 0.08);
              O.quad([A1[0] - X0, ga + ly.y1, A1[1] - Y0], [B1[0] - X0, gb + ly.y1, B1[1] - Y0], [B2[0] - X0, gb + ly.y1, B2[1] - Y0], [A2[0] - X0, ga + ly.y1, A2[1] - Y0], tc);
              if (k === 0) fq(O, X0, Y0, A1, A2, ga + foot, ga + ly.y1, ga + foot, ga + ly.y1, ga + ly.y0, ga + ly.y0, 0, ly.t, col, ly.p, ly.sp, H);
              if (k === n - 1) fq(O, X0, Y0, B1, B2, gb + foot, gb + ly.y1, gb + foot, gb + ly.y1, gb + ly.y0, gb + ly.y0, 0, ly.t, col, ly.p, ly.sp, H);
            } else fq(O, X0, Y0, A, B, ga + ly.y0, ga + ly.y1, gb + ly.y0, gb + ly.y1, ga + ly.y0, gb + ly.y0, da, db, col, ly.p, ly.sp, H);
          }
        }
        const ux = (pts[n][0][0] - pts[0][0][0]) / (Math.hypot(pts[n][0][0] - pts[0][0][0], pts[n][0][1] - pts[0][0][1]) || 1), uy = (pts[n][0][1] - pts[0][0][1]) / (Math.hypot(pts[n][0][0] - pts[0][0][0], pts[n][0][1] - pts[0][0][1]) || 1);
        // posts and piers: evenly along the run, always at its ends
        const stand = (o, every) => {
          const m = Math.max(1, Math.round((r1 - r0) / every));
          for (let k = 0; k <= m; k++) {
            const P = at(r0 + (r1 - r0) * k / m), g = gAt(P[0], P[1]);
            if (o.cap) { box(O, P[0] - X0, P[1] - Y0, ux, uy, o.w / 2, o.w / 2, g - 0.3, g + o.h, HX(o.col)); box(O, P[0] - X0, P[1] - Y0, ux, uy, o.w / 2 + 0.03, o.w / 2 + 0.03, g + o.h, g + o.h + 0.06, HX(o.cap)); }
            else box(O, P[0] - X0, P[1] - Y0, ux, uy, o.w / 2, o.w / 2, g - 0.2, g + o.h, HX(o.col), o.bollard ? [40, 42, 44] : null);
          }
        };
        if (st.piers) stand(st.piers, st.piers.sp);
        if (st.posts) stand(st.posts, st.posts.sp);
      }
      for (const G of s.gates) gateGeometry(O, X0, Y0, st, G, at, gAt, insideOf(s));
    }
  }
  function gateGeometry(O, X0, Y0, st, G, at, gAt, inPt) {
    const g = G.g, w = G.s1 - G.s0, P0 = at(G.s0), P1 = at(G.s1), g0 = gAt(P0[0], P0[1]), g1 = gAt(P1[0], P1[1]);
    const ex = P1[0] - P0[0], ey = P1[1] - P0[1], el = Math.hypot(ex, ey) || 1, ux = ex / el, uy = ey / el, nx = -uy, ny = ux;
    const gh = g.h, frameCol = st.piers ? st.piers.col : st.layers[0].col;
    const side = (P, gg, k) => {        // the frame at one side of the opening (k = -1 before, +1 after)
      if (g.frame === 'post') box(O, P[0] - X0, P[1] - Y0, ux, uy, 0.06, 0.06, gg - 0.3, gg + gh + 0.12, HX(g.leaf ? shadeHex(g.leaf.col) : '#55585c'));
      else if (g.frame === 'pier' || g.frame === 'tall') {
        const wd = g.frame === 'tall' ? 0.32 : 0.21, hh = gh + (g.frame === 'tall' ? 0.9 : 0.2), x = P[0] + ux * k * wd, y = P[1] + uy * k * wd;
        box(O, x - X0, y - Y0, ux, uy, wd, wd, gg - 0.3, gg + hh, HX(frameCol));
        box(O, x - X0, y - Y0, ux, uy, wd + 0.04, wd + 0.04, gg + hh, gg + hh + 0.08, HX(shadeHex(frameCol, 0.2)));
        if (g.extra === 'lamps') box(O, x - X0, y - Y0, ux, uy, 0.12, 0.12, gg + hh + 0.08, gg + hh + 0.45, [243, 231, 176]);
      }
    };
    side(P0, g0, -1); side(P1, g1, 1);
    const fq2 = (A, B, ya, yb, h, col, p, sp) => fq(O, X0, Y0, A, B, ya, ya + h, yb, yb + h, ya, yb, 0, Math.hypot(B[0] - A[0], B[1] - A[1]), col, p, sp, h);
    // the leaves, closed
    if (g.leaves > 0 && g.leaf) {
      const n = g.motion === 'slide' || g.motion === 'roll' ? 1 : g.leaves, lc = HX(g.leaf.col), open = !SOLID_P.has(g.leaf.p) && g.leaf.p !== 59 && g.leaf.p !== 62;
      for (let k = 0; k < n; k++) {
        const a = 0.04 + (w - 0.08) * k / n, b = 0.04 + (w - 0.08) * (k + 1) / n;
        const A = [P0[0] + ux * a, P0[1] + uy * a], B = [P0[0] + ux * b, P0[1] + uy * b], ga = g0 + (g1 - g0) * a / w, gb = g0 + (g1 - g0) * b / w;
        const lp = g.leaf.p, lsp = lp === 59 || lp === 62 ? b - a : g.leaf.sp;
        fq2(A, B, ga + 0.06, gb + 0.06, gh - 0.06, lc, lp, lsp);
        if (open) {       // a frame round the infill
          const fc = mix(lc, [0, 0, 0], 0.15), mx = (A[0] + B[0]) / 2, my = (A[1] + B[1]) / 2, hl = (b - a) / 2, gm = (ga + gb) / 2;
          box(O, mx - X0, my - Y0, ux, uy, hl, 0.025, gm + 0.06, gm + 0.11, fc); box(O, mx - X0, my - Y0, ux, uy, hl, 0.025, gm + gh - 0.05, gm + gh, fc);
          box(O, A[0] + ux * 0.025 - X0, A[1] + uy * 0.025 - Y0, ux, uy, 0.025, 0.025, ga + 0.06, ga + gh, fc); box(O, B[0] - ux * 0.025 - X0, B[1] - uy * 0.025 - Y0, ux, uy, 0.025, 0.025, gb + 0.06, gb + gh, fc);
        }
      }
    }
    const mid = [(P0[0] + P1[0]) / 2, (P0[1] + P1[1]) / 2], gm = (g0 + g1) / 2;
    // which way is the plot's inside
    const inS = Math.sign((inPt[0] - P0[0]) * nx + (inPt[1] - P0[1]) * ny) || 1;
    const X = g.extra;
    if (X === 'booth') {
      const bx = P1[0] + ux * 1.6 + nx * inS * 1.2, by = P1[1] + uy * 1.6 + ny * inS * 1.2, gb = gAt(bx, by);
      box(O, bx - X0, by - Y0, ux, uy, 0.8, 0.8, gb - 0.3, gb + 2.4, [236, 234, 226]); box(O, bx - X0, by - Y0, ux, uy, 1.0, 1.0, gb + 2.4, gb + 2.55, [70, 74, 80]);
      box(O, P0[0] - X0, P0[1] - Y0, ux, uy, 0.15, 0.15, g0 - 0.2, g0 + 1.1, [200, 60, 40]);
      fq2(P0, P1, g0 + 0.95, g1 + 0.95, 0.1, [255, 255, 255], 60, 0.5);
    } else if (X === 'grid') {
      const A = [P0[0] - nx, P0[1] - ny], B = [P1[0] - nx, P1[1] - ny], C2 = [P1[0] + nx, P1[1] + ny], D = [P0[0] + nx, P0[1] + ny], y = gm + 0.04;
      for (const [q0, q1, q2] of [[A, B, C2], [A, C2, D]]) for (const q of [q0, q1, q2]) {
        const du2 = (q[0] - A[0]) * ux + (q[1] - A[1]) * uy, dv2 = (q[0] - A[0]) * nx + (q[1] - A[1]) * ny;
        O.v(q[0] - X0, y, q[1] - Y0, 0, 1, 0, [150, 150, 150], enc(0.13), 20, KIND.FENCE, 63, du2, dv2);
      }
    } else if (X === 'bollards') {
      const m = Math.max(2, Math.round(w / 1.3));
      for (let k = 0; k <= m; k++) { const x = P0[0] + ux * w * k / m, y = P0[1] + uy * w * k / m; box(O, x - X0, y - Y0, ux, uy, 0.11, 0.11, gm - 0.2, gm + 0.85, [55, 58, 62], [220, 180, 40]); }
    } else if (X === 'chain') fq2(P0, P1, g0, g1, 0.65, [60, 62, 64], 49, w);
    else if (X === 'turnstile') {
      fq2(P0, P1, g0, g1, 2.3, [90, 94, 98], 14, 0.12);
      box(O, mid[0] - X0, mid[1] - Y0, ux, uy, w / 2 + 0.05, 0.6, gm + 2.3, gm + 2.4, [90, 94, 98]);
    } else if (X === 'arch') box(O, mid[0] - X0, mid[1] - Y0, ux, uy, w / 2 + 0.05, 0.03, gm + gh + 0.25, gm + gh + 0.32, HX(g.leaf ? g.leaf.col : '#222222'));
    else if (X === 'box') box(O, mid[0] - X0, mid[1] - Y0, ux, uy, w / 2 + 0.1, 0.25, gm + gh, gm + gh + 0.45, HX(g.leaf ? g.leaf.col : '#777777'));
    else if (X === 'roof') {
      const hw = w / 2 + 0.5, r0 = gm + gh + 0.45, r1 = gm + gh + 1.35, rc = [105, 72, 55];
      for (const k of [-1, 1]) for (const kk of [-1, 1]) box(O, mid[0] + ux * hw * 0.85 * k + nx * 0.7 * kk - X0, mid[1] + uy * hw * 0.85 * k + ny * 0.7 * kk - Y0, ux, uy, 0.07, 0.07, gm - 0.2, r0, [110, 80, 55]);
      const E = (k, kk, y) => [mid[0] + ux * hw * k + nx * 1.1 * kk - X0, y, mid[1] + uy * hw * k + ny * 1.1 * kk - Y0], R = (k, y) => [mid[0] + ux * hw * k - X0, y, mid[1] + uy * hw * k - Y0];
      O.quad(E(-1, -1, r0), E(1, -1, r0), R(1, r1), R(-1, r1), rc); O.quad(E(-1, 1, r0), E(1, 1, r0), R(1, r1), R(-1, r1), rc);
    } else if (X === 'gatehouse') {
      const col = HX(st.t > 0 ? st.layers[st.layers.length > 1 ? 1 : 0].col : '#b9b4aa'), top = gm + gh + 3;
      for (const [P, k] of [[P0, -1], [P1, 1]]) box(O, P[0] + ux * k * 1.6 - X0, P[1] + uy * k * 1.6 - Y0, ux, uy, 1.5, 2.0, gm - 0.3, top, col, [80, 80, 84]);
      box(O, mid[0] - X0, mid[1] - Y0, ux, uy, w / 2, 2.0, gm + gh + 0.3, top, col, [80, 80, 84]);
    } else if (X === 'kiss') {
      const c2 = HX(st.layers[0].col), A = [P0[0] + nx * inS * 1.1, P0[1] + ny * inS * 1.1], B = [P1[0] + nx * inS * 1.1, P1[1] + ny * inS * 1.1];
      fq2(P0, A, g0, g0, 1.1, c2, 31, 3); fq2(A, B, g0, g1, 1.1, c2, 31, 3); fq2(B, P1, g1, g1, 1.1, c2, 31, 3);
    }
    // a wicket or roller door in a tall wall: the wall closes over the opening
    if ((g.frame === 'wall') && st.t > 0 && st.bodyH > gh + 0.2) {
      const ly = st.layers[st.layers.length > 1 && st.layers[1].t > 0 ? 1 : 0];
      box(O, mid[0] - X0, mid[1] - Y0, ux, uy, w / 2, st.t / 2, gm + gh, gm + st.bodyH, HX(ly.col));
    }
  }
  const shadeHex = (h, k = -0.25) => { const c = hex(h); return '#' + c.map(v => clamp(Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)), 0, 255).toString(16).padStart(2, '0')).join(''); };
  // a city block's boundaries, standing on its base
  function blockBoundaries(out, X0, Y0, c, b, base) {
    let B;
    try { B = world.boundaries(c, b); } catch (e) { return; }
    if (!B.segs.length) return;
    const f = world.frame(c, b);
    drawBoundaries(out, X0, Y0, B.segs, s => d => world.boundaryPoint(s, d), (x, y) => base.top(x, y),
      s => { const r = B.plots[s.plot].rect; return world.rigid(f, (r[0] + r[2]) / 2, (r[1] + r[3]) / 2, [0, 0]); }, base.steps ? 0.8 : 3);
  }
  // facade style from what the building is used for
  const STYLE_OF = (() => {
    const m = {}, set = (st, names) => names.split('|').forEach(n => m[n] = st);
    set(0, 'House|Apartment block|Hotel|Nursing home|Barracks|Kindergarten|Clubhouse|Embassy');
    set(1, 'Office tower|School|Hospital|Police station|City hall|Government office|Courthouse|Post office|University building|Public library|Museum|Health clinic|Prison block|Community centre|Ministry|Parliament|Place of worship|Stadium main building|Training centre');
    set(3, 'Shop|Commercial building|Market hall|Cinema|Theatre|Shopping mall|Convention centre|Opera house|Fuel station|Bus terminal|Train station|Airport terminal|Ticket office|Club shop & museum');
    set(4, 'Warehouse|Factory|Hangar|Bus depot|Recycling centre|Sports hall|Swimming-pool building|Animal house|Stables|Power plant|Water treatment building|Sewage works building|Fire station|Groundkeeper’s store|Team garages');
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
    if (f && f.under) return;      // the lower storeys of the house above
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
        if (x >= X0 + CS || y >= Y0 + CS) continue;       // past the edge: the neighbour's ground, unknown here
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
  const turnarounds = createTurnarounds({ meshH, drape, box, occMark, ground });
  const lamps = createLamps({ world, meshH, drape, box });
  const landmarks = createLandmarks({ world, meshH, nodeH, drape, box, building, tree, convexParts, lamps });
  const hill = createHillside({ world, box, groundH, finish: finishBase });
  const paths = createPaths({ world, meshH, occMark, lamps, landmarks, hill }), marksOn = createStreetMarks({ world, landmarks, hill });
  const props = createProps({ world, meshH, drape, lamps });
  return { meshH, landH, streetGrid, buildChunk, cityList, box, kit: { tree, drawBoundaries, post: lamps.post, SPECIES, CROP } };      // kit: single things, for the pictures in docs/tenants
}

