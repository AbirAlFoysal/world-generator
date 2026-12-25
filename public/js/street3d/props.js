// Props in 3D: turns the small things World has placed (world/parts/props.js) into meshes, part by part from their recipes.
// They are kept in tiles of 64 m, each with its own origin: the viewer builds the tiles round the camera and drops them again.

import { PROP_LIST, partBox, propColour, propVariant, variantNo } from '../world/index.js';
import { CS, clamp, hex } from './config.js';
import { MB } from './gl/mesh-builder.js';

export const TILE = 64;
export const NEAR = 160, FAR = 430;          // everything is drawn up to NEAR metres, only big things up to FAR
const TAU = Math.PI * 2, rgb = new Map(), RGB = h => { let c = rgb.get(h); if (!c) rgb.set(h, c = hex(h)); return c; };
const BIG = PROP_LIST.map(it => it.big);
// what stands in the way of somebody walking: the parts between shin and head
const SOLID = PROP_LIST.map(it => it.shapes.map(s => s.parts.map(partBox).filter(b => b[4] > 0.75 && b[1] < 1.6 && b[3] - b[0] > 0.05 && b[5] - b[2] > 0.05)));
export const variantOf = p => propVariant(PROP_LIST[p[0]], p[6]);

// one prop [id, x, y, ux, uy, scale, hash, floor, lowest ground under it] into a mesh whose origin is (X0, Y0)
export function drawProp(M, X0, Y0, p) {
  const it = PROP_LIST[p[0]], X = p[1] - X0, Z = p[2] - Y0, ux = p[3], uy = p[4], s = p[5], g = p[7], drop = Math.min(0, p[8] - g) - 0.15, look = propVariant(it, p[6]), cols = look.cols, gx = p[9] || 0, gz = p[10] || 0;
  // on a sloping road: leaning with it (gx, gz: metres up per metre east and south)
  const lean = v => [v[0], v[1] + gx * (v[0] - X) + gz * (v[2] - Z), v[2]], O = gx || gz ? { triC: (a, b, c, ...q) => M.triC(lean(a), lean(b), lean(c), ...q) } : M;
  const W = (x, y, z) => [X + (x * ux - z * uy) * s, y, Z + (x * uy + z * ux) * s], H = y => g + (y <= 0 ? drop : y * s);
  // a ring of n points round (x, z), and the skin between two rings
  const ring = (x, z, r, y, n, sq = 1) => Array.from({ length: n }, (_, k) => W(x + Math.cos((k + 0.5) / n * TAU) * r, y, z + Math.sin((k + 0.5) / n * TAU) * r * sq));
  const skin = (a, b, col, c) => { const n = a.length; for (let k = 0; k < n; k++) { const m = (k + 1) % n; O.triC(a[k], a[m], b[m], col, c[0], c[1], c[2]); O.triC(a[k], b[m], b[k], col, c[0], c[1], c[2]); } };
  const lid = (a, col, c) => { for (let k = 1; k + 1 < a.length; k++) O.triC(a[0], a[k], a[k + 1], col, c[0], c[1], c[2]); };
  for (const q of look.parts) {
    const col = RGB(propColour(q.m, cols));
    if (q.k === 'b') {
      const y0 = H(q.y0), y1 = H(q.y1), a = q.w / 2, b = q.d / 2, c = W(q.x, (y0 + y1) / 2, q.z), lo = [[-a, -b], [a, -b], [a, b], [-a, b]].map(([u, v]) => W(q.x + u, y0, q.z + v)), hi = lo.map(v => [v[0], y1, v[2]]);
      if (q.y1 > 0.09 || q.y0 > 0.04) skin(lo, hi, col, c);
      lid(hi, col, [c[0], y1 - 1, c[2]]); if (q.y0 > 1.2) lid(lo, col, [c[0], y0 + 1, c[2]]);
    } else if (q.k === 'g') {
      const y0 = H(q.y0), y1 = H(q.y1), a = q.w / 2, b = q.d / 2, c = W(q.x, y0, q.z), [A, B, C, D] = [[-a, -b], [a, -b], [a, b], [-a, b]].map(([u, v]) => W(q.x + u, y0, q.z + v)), E = W(q.x - a, y1, q.z), F = W(q.x + a, y1, q.z);
      O.triC(A, B, F, col, ...c); O.triC(A, F, E, col, ...c); O.triC(D, C, F, col, ...c); O.triC(D, F, E, col, ...c); O.triC(A, D, E, col, ...c); O.triC(B, C, F, col, ...c);
    } else if (q.k === 'c') {
      const y0 = H(q.y0), y1 = H(q.y1), r = Math.max(q.r, q.r1), n = r < 0.07 ? 4 : r < 0.5 ? 7 : r < 1.6 ? 10 : 16, c = W(q.x, (y0 + y1) / 2, q.z), a = ring(q.x, q.z, q.r, y0, n);
      if (q.r1 < 0.03) { const t = W(q.x, y1, q.z); for (let k = 0; k < n; k++) O.triC(a[k], a[(k + 1) % n], t, col, ...c); }
      else { const b = ring(q.x, q.z, q.r1, y1, n); if (q.y1 > 0.05) skin(a, b, col, c); lid(b, col, [c[0], y1 - 1, c[2]]); }
      if (q.y0 > 1.2 && q.r > 0.3) lid(a, col, [c[0], y0 + 1, c[2]]);
    } else if (q.k === 's') {
      const n = q.r < 0.2 ? 5 : q.r < 0.8 ? 6 : 8, c = W(q.x, g + q.y * s, q.z), Y = f => g + (q.y + q.ry * f) * s, j = 1 + (look.no % 8 - 3.5) * 0.02;
      const a = ring(q.x, q.z, q.r * 0.78 * j, Y(-0.62), n), b = ring(q.x, q.z, q.r, Y(0.05), n), d = ring(q.x, q.z, q.r * 0.68 / j, Y(0.7), n), t = W(q.x, Y(1), q.z);
      skin(a, b, col, c); skin(b, d, col, c); for (let k = 0; k < n; k++) O.triC(d[k], d[(k + 1) % n], t, col, ...c); if (q.y > 1.2) lid(a, col, c);
    } else if (q.k === 'w') {
      const n = q.r < 0.25 ? 8 : 12, h = q.t / 2, P = e => Array.from({ length: n }, (_, k) => { const u = Math.cos((k + 0.5) / n * TAU) * q.r, y = g + (q.y + Math.sin((k + 0.5) / n * TAU) * q.r) * s; return q.along ? W(q.x + e, y, q.z + u) : W(q.x + u, y, q.z + e); }), a = P(-h), b = P(h), c = W(q.x, g + q.y * s, q.z);
      skin(a, b, col, c); lid(a, col, c); lid(b, col, c);
    } else {      // a bar: square, round when thick, or a board
      const [ax, ay, az] = q.a, [bx, by, bz] = q.b, dx = bx - ax, dy = by - ay, dz = bz - az, L = Math.hypot(dx, dy, dz) || 1, l = Math.hypot(dx, dz);
      const S = l > 1e-3 ? [-dz / l, 0, dx / l] : [1, 0, 0], T = [(S[1] * dz - S[2] * dy) / L, (S[2] * dx - S[0] * dz) / L, (S[0] * dy - S[1] * dx) / L];      // sideways, and square to both
      const hw = (q.w || q.t) / 2, ht = q.t / 2, n = !q.w && q.t >= 0.3 ? 8 : 4, off = n === 8 ? Array.from({ length: 8 }, (_, k) => [Math.cos((k + 0.5) / 8 * TAU) * hw, Math.sin((k + 0.5) / 8 * TAU) * ht]) : [[-hw, -ht], [hw, -ht], [hw, ht], [-hw, ht]];
      const E = (x, y, z) => off.map(([u, v]) => W(x + S[0] * u + T[0] * v, Math.max(g + drop, g + (y + S[1] * u + T[1] * v) * s), z + S[2] * u + T[2] * v)), a = E(ax, ay, az), b = E(bx, by, bz), c = W((ax + bx) / 2, g + (ay + by) / 2 * s, (az + bz) / 2);
      skin(a, b, col, c); lid(a, col, c); lid(b, col, c);
    }
  }
}

// ---------------------------------------------------------------- collecting the props of a chunk, with the ground under them
// t = { world, meshH, drape, lamps }
export function createProps(t) {
  const { world, meshH, drape, lamps } = t;
  // no two things in one place: lamp posts were set before; what a landmark built stays free
  function add(out, p, floor, blds, lies) {
    const it = PROP_LIST[p[0]]; if (/^bay/.test(it.key)) return;      // painted on the ground: see paths.js
    const x = p[1], y = p[2], r = Math.max(it.rx, it.rz) * p[5];
    if (!/^(signal|trafficlight)/.test(it.key)) for (const q of out.lampAt || []) { const dx = q[0] - x, dy = q[1] - y; if (Math.abs(dx) < r + 0.3 && Math.abs(dy) < r + 0.3 && Math.abs(dx * p[3] + dy * p[4]) < it.rx + 0.25 && Math.abs(-dx * p[4] + dy * p[3]) < it.rz + 0.25 && it.h < 30) return; }
    if (blds) for (const b of blds) { const dx = x - b.x, dy = y - b.y; if (Math.abs(dx * b.ux + dy * b.uy) < b.ha + r * 0.8 && Math.abs(-dx * b.uy + dy * b.ux) < b.hc + r * 0.8) return; }
    if (lies && it.h < 5.5 && (it.h < 0.2 || (it.rx > 1.6 && it.rz > 0.6))) {      // vehicles and what lies on the road lean with it
      const a = Math.min(it.rx, 4) * 0.8, b = Math.max(0.3, it.rz * 0.8), u = (floor(x + p[3] * a, y + p[4] * a) - floor(x - p[3] * a, y - p[4] * a)) / (2 * a), v = (floor(x - p[4] * b, y + p[3] * b) - floor(x + p[4] * b, y - p[3] * b)) / (2 * b);
      if (Math.abs(u) < 0.4 && Math.abs(v) < 0.4) { let h = -1e9; for (const s of [-0.9, -0.45, 0, 0.45, 0.9]) h = Math.max(h, floor(x + p[3] * it.rx * s, y + p[4] * it.rx * s) - u * it.rx * s); const o = [...p, h, h, u * p[3] - v * p[4], u * p[4] + v * p[3]]; out.props.push(o); if (it.h < 0.2) drawProp(out.flat, out.X0, out.Y0, o); return; }
    }
    let g = it.where === 'f' ? 0 : floor(x, y), low = g;      // afloat: on the water
    if (r > 0.6 && it.where !== 'f') for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const h = floor(x + (p[3] * it.rx * a - p[4] * it.rz * b) * p[5] * 0.9, y + (p[4] * it.rx * a + p[3] * it.rz * b) * p[5] * 0.9); low = Math.min(low, h); if (it.h < 0.6) g = Math.max(g, h); }
    out.props.push([...p, g, low]);
  }
  function* city(out, c, cl, sg, blocks, bases, gridOf) {
    const q = [0, 0], street = lift => (x, y) => { world.toLocal(c, x, y, q); return sg.heightAt(q[0], q[1]) + lift; };
    let n = 0;
    for (let k = 0; k < blocks.length; k++) { const top = (x, y) => bases[k].top(x, y); for (const p of world.blockProps(c, blocks[k])) add(out, p, top); if ((n += 1) % 12 === 0) yield; }
    yield;
    const S = world.streetProps(c, cl), pave = lamps.floorOf(c, cl, sg, bases), road = street(0.02), ground = street(0.11);
    // an event may reach over the edge of its cell: there the street of the next cell counts
    const nextGrid = new Map(), across = (x, y) => {
      world.toLocal(c, x, y, q); const i = Math.floor(q[0] / c.S), j = Math.floor(q[1] / c.S); if (i === cl.i && j === cl.j) return sg.heightAt(q[0], q[1]) + 0.02;
      const k = i + ',' + j; let g = nextGrid.get(k); if (g === undefined) { const n = world.cell(c, i, j); if (n) world.blocks(c, n); nextGrid.set(k, g = n ? gridOf(c, n) : null); } return (g || sg).heightAt(q[0], q[1]) + 0.02;
    };
    for (const p of S.pave) add(out, p, pave);
    for (const p of S.road) add(out, p, road);
    for (const p of S.event) add(out, p[0], p[1] ? pave : across, null, true);
    for (const p of S.verge) add(out, p, ground);
  }
  function farm(out, fm, floor) { for (const p of world.farmProps(fm)) add(out, p, floor); }
  function* country(out, X0, Y0, marks) {
    const mine = p => p[1] >= X0 && p[1] < X0 + CS && p[2] >= Y0 && p[2] < Y0 + CS, near = b => b.x > X0 - 40 && b.x < X0 + CS + 40 && b.y > Y0 - 40 && b.y < Y0 + CS + 40, blds = out.blds.filter(near);
    const paved = (x, y) => drape(x, y, 8, 0.7) + 0.09, wild = (x, y) => meshH(x, y, 8);
    for (const p of marks.places) { for (const q of world.placeProps(p)) if (mine(q)) add(out, q, paved, blds); yield; }
    const T = out.trails || [], onTrail = (x, y) => T.some(([a, b, d, e]) => { const dx = d - a, dy = e - b, f = clamp(((x - a) * dx + (y - b) * dy) / (dx * dx + dy * dy || 1), 0, 1); return Math.hypot(x - a - dx * f, y - b - dy * f) < 1.6; });
    for (const q of world.countryProps(X0 / CS, Y0 / CS)) if (!onTrail(q[1], q[2])) add(out, q, wild, blds);
    // what happens on the roads stands on their surface
    const D = out.decks || [], onRoad = (x, y) => { let best = -1e9; for (const [ax, ay, ah, bx, by, bh, w] of D) { const dx = bx - ax, dy = by - ay, f = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1), d = Math.hypot(x - ax - dx * f, y - ay - dy * f); if (d < w + 1.6) best = Math.max(best, ah + (bh - ah) * f - (d > w ? 0.11 * (d - w) : 0)); } return best > -1e8 ? Math.max(best, wild(x, y)) : wild(x, y); };
    for (const q of world.eventPropsInRect(X0, Y0, X0 + CS, Y0 + CS)) add(out, q, onRoad, null, true);
    yield;
  }
  return { city, farm, country };
}

// ---------------------------------------------------------------- the tiles round the camera
// gl side given by the viewer: upload(mb) -> mesh, free(mesh)
export function createPropTiles({ upload, free }) {
  const byChunk = new Map();      // chunk key -> its tiles { x0, y0, x1, y1, list, mesh, state: 0 none, 1 big things, 2 all }
  let near = [], queue = [], planned = 0;
  const drop = t => { free(t.mesh); t.mesh = null; t.state = 0; };
  return {
    set(key, props) {
      this.drop(key); if (!props || !props.length) return;
      const m = new Map();
      for (const p of props) { const i = Math.floor(p[1] / TILE), j = Math.floor(p[2] / TILE), k = i + ',' + j; let t = m.get(k); if (!t) m.set(k, t = { x0: i * TILE, y0: j * TILE, list: [], mesh: null, state: 0 }); t.list.push(p); }
      byChunk.set(key, [...m.values()]); planned = 0;
    },
    drop(key) { for (const t of byChunk.get(key) || []) drop(t); byChunk.delete(key); planned = 0; },
    clear() { for (const k of [...byChunk.keys()]) this.drop(k); near = []; queue = []; },
    // build what is missing, nearest first, for at most `budget` ms
    update(x, y, alt, now, budget) {
      if (now > planned) {
        planned = now + 250; near = []; queue = [];
        for (const L of byChunk.values()) for (const t of L) {
          const d = Math.hypot(Math.max(0, t.x0 - x, x - t.x0 - TILE), Math.max(0, t.y0 - y, y - t.y0 - TILE), alt * 0.7), h = t.state === 2 ? 25 : 0, want = d < NEAR + h ? 2 : d < FAR + (t.state ? 40 : 0) ? 1 : 0;
          t.d = d; t.want = want;
          if (!want) { if (t.state) drop(t); } else { near.push(t); if (t.state !== want) queue.push(t); }
        }
        queue.sort((a, b) => a.d - b.d);
      }
      const t0 = performance.now();
      while (queue.length && performance.now() - t0 < budget) {
        const t = queue.shift(), mb = new MB(2048);
        for (const p of t.list) if (t.want === 2 || BIG[p[0]]) drawProp(mb, t.x0, t.y0, p);
        free(t.mesh); t.mesh = upload(mb); t.state = t.want;
      }
      return queue.length;
    },
    get tiles() { return near; },
    // props within r metres of (x, y): f(prop, item)
    around(x, y, r, f) { for (const t of near) if (t.x0 < x + r + 8 && t.x0 + TILE > x - r - 8 && t.y0 < y + r + 8 && t.y0 + TILE > y - r - 8) for (const p of t.list) if (Math.abs(p[1] - x) < r && Math.abs(p[2] - y) < r) f(p, PROP_LIST[p[0]]); },
    // does something stand at (x, y), for feet (plus a step) at height h?
    solidAt(x, y, h, m) {
      let hit = null;
      this.around(x, y, 8, (p, it) => {
        if (hit) return; const dx = x - p[1], dy = y - p[2], u = (dx * p[3] + dy * p[4]) / p[5], v = (-dx * p[4] + dy * p[3]) / p[5], w = m / p[5];
        for (const b of SOLID[it.id][variantNo(p[6]) % it.shapes.length]) if (u > b[0] - w && u < b[3] + w && v > b[2] - w && v < b[5] + w && h < p[7] + b[4] * p[5] && h + 0.9 > p[7] + b[1] * p[5]) { hit = p; return; }
      });
      return hit;
    },
    // the nearest prop along a ray from (x, y, h), within max metres
    pick(x, y, h, fx, fy, fz, max) {
      let best = null, bt = max;
      this.around(x, y, max, (p, it) => {
        const ox = x - p[1], oy = y - p[2], ou = ox * p[3] + oy * p[4], ov = -ox * p[4] + oy * p[3], du = fx * p[3] + fz * p[4], dv = -fx * p[4] + fz * p[3], H = it.h * p[5] / 2; let t0 = 0, t1 = bt;
        for (const [o, d, e] of [[ou, du, it.rx * p[5]], [ov, dv, it.rz * p[5]], [h - p[7] - H, fy, H + 0.05]]) { if (Math.abs(d) < 1e-9) { if (Math.abs(o) > e) return; continue; } let a = (-e - o) / d, c = (e - o) / d; if (a > c) [a, c] = [c, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, c); }
        if (t0 <= t1 && t0 < bt && t0 > 0) { bt = t0; best = p; }
      });
      return best && { p: best, t: bt };
    },
  };
}
