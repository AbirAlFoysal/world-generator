// Everything with a ground plan of its own, in 3D: sea ports, airports, army bases, power stations, wind and solar farms, dams,
// power lines, the grounds of villages, beaches and settlements, stations, river quays, and the courts, pools, stands and stalls
// of city blocks. The plans are the ones the 2D map draws (render/layers/ports.js, sites.js, places.js, rails.js, city.js):
// change a measure there and here together.
//
// A large plan covers many chunks. Ground surfaces are clipped to the chunk being built; an object belongs to the chunk its
// centre lies in. So every chunk can be built alone and nothing is missing or doubled at the seams.

import { CS, SW, clamp, hex, mix } from './config.js';
import { litPlace } from './lamps.js';
import { KIND, WATER } from './palette.js';
import { createStadiums } from './stadiums.js';
import { createAutos } from './autos.js';

const TAU = Math.PI * 2;
const C = Object.fromEntries(Object.entries({
  concrete: '#b9b7b1', apron: '#aaa9a6', runway: '#55585c', taxi: '#6b6e72', white: '#f2f2f0', lot: '#74777b', road: '#5e6166', steel: '#8f969d', dark: '#33363b', red: '#c8402f', wood: '#a98a60',
  sand: '#ecd9a2', grass: '#93b765', court: '#c27a55', dirt: '#b58d63', gravel: '#b5b0a6', paved: '#d5cdbd', yellow: '#e0b03a', tower: '#d6d3cd', glass: '#9fc3d4', pool: '#55b4e4', panel: '#2b3d63', fence: '#8d938f',
}).map(([k, v]) => [k, hex(v)]));
const BOXES = ['#d9534f', '#3a7bd5', '#f0ad4e', '#5cb85c', '#8e6fc1', '#e8e2d6'].map(hex);
const CARS = ['#c9ccd1', '#2f3338', '#f3f3f1', '#a93226', '#2e5f9e', '#6f7780'].map(hex);
const AWNING = ['#d9534f', '#f0ad4e', '#5cb85c', '#4a90d9', '#b06fc9', '#efe6d2'].map(hex);
const WALLS = { h: '#e8dcc6', c: '#efe9dc', f: '#b8a27c', i: '#c9c7c2', g: '#dfeef0', t: '#efe2cc', s: '#eadbc2' }, ROOFS = { h: '#a9472f', f: '#7a4a32', g: '#cfe3e6', i: '#8d9196', t: '#8a4b38' };
// the ground colour inside a facility's fence (wind farms and dams keep the land as it is)
const SITE_GROUND = { airport: hex('#98ad72'), airfield: hex('#98ad72'), military: hex('#b3a888'), power: hex('#b7b3ab'), nuclear: hex('#b7b3ab'), solar: hex('#a3b37c') };

// t = { world, meshH, nodeH, drape, box, building, convexParts }: the terrain and building helpers of the chunk builder
export function createLandmarks(t) {
  const { world, meshH, nodeH, drape, box, building, convexParts, lamps } = t;

  // ---------------------------------------------------------------- the tools of one chunk
  // chunk = { out, X0, Y0, s, all }; all: draw everything given (a city block belongs to one chunk as a whole)
  const owns = (c, x, y) => c.all || x >= c.X0 && x < c.X0 + CS && y >= c.Y0 && y < c.Y0 + CS;
  const touches = (c, x, y, r) => x + r >= c.X0 && x - r <= c.X0 + CS && y + r >= c.Y0 && y - r <= c.Y0 + CS;
  // a plan's own frame: p = { x, y, ca, sa } -> world point
  const at = (p, u, v) => [p.x + u * p.ca - v * p.sa, p.y + u * p.sa + v * p.ca];
  const rect = (p, a) => [at(p, a[0], a[1]), at(p, a[2], a[1]), at(p, a[2], a[3]), at(p, a[0], a[3])];
  const disc = (p, u, v, r, n = 18) => Array.from({ length: n }, (_, k) => at(p, u + Math.cos(k / n * TAU) * r, v + Math.sin(k / n * TAU) * r));
  const strip = (p, a, b, c, d, w) => { const L = Math.hypot(c - a, d - b) || 1, x = -(d - b) / L * w / 2, y = (c - a) / L * w / 2; return [at(p, a + x, b + y), at(p, c + x, d + y), at(p, c - x, d - y), at(p, a - x, b - y)].reverse(); };

  // cut a triangle [x, height, y] x 3 by the edges of a convex polygon ([x, y, dx, dy], inside to the left)
  const side = (e, x, y) => e[2] * (y - e[1]) - e[3] * (x - e[0]);
  function cutBy(R, edges) {
    for (const e of edges) {
      const N = [];
      for (let k = 0; k < R.length; k++) { const p = R[k], q = R[(k + 1) % R.length], g = side(e, p[0], p[2]), h = side(e, q[0], q[2]); if (g >= 0) N.push(p); if ((g >= 0) !== (h >= 0)) { const f = g / (g - h); N.push([p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f, p[2] + (q[2] - p[2]) * f]); } }
      R = N; if (R.length < 3) return null;
    }
    return R;
  }
  const edgesOf = P => P.map((p, k) => { const q = P[(k + 1) % P.length]; return [p[0], p[1], q[0] - p[0], q[1] - p[1]]; });
  // a convex polygon laid on the terrain: clipped to the triangles of the terrain mesh, so it follows every slope and never
  // sinks in. deck: a level it must not go below (a quay over the water).
  function pad(c, K, col, lift = 0.12, deck = -1e9, kind = 0) {
    const { out, X0, Y0, s } = c, F = out.flat;
    let A = 0, x0 = 1e18, y0 = 1e18, x1 = -1e18, y1 = -1e18;
    for (let i = 0; i < K.length; i++) { const p = K[i], q = K[(i + 1) % K.length]; A += (p[0] - X0) * (q[1] - Y0) - (q[0] - X0) * (p[1] - Y0); x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
    const i0 = Math.max(0, Math.floor((x0 - X0) / s)), i1 = Math.min(CS / s - 1, Math.floor((x1 - X0) / s)), j0 = Math.max(0, Math.floor((y0 - Y0) / s)), j1 = Math.min(CS / s - 1, Math.floor((y1 - Y0) / s));
    if (i0 > i1 || j0 > j1 || Math.abs(A) < 1e-6) return;
    const P = (A < 0 ? K.slice().reverse() : K).map(p => [p[0] - X0, p[1] - Y0]), ni = X0 / s, nj = Y0 / s, up = h => Math.max(h + lift, deck);
    const E = edgesOf(P), sd = side;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const ax = i * s, ay = j * s, bx = ax + s, by = ay + s;
      let skip = false; const cut = [];
      for (const e of E) { const a = sd(e, ax, ay) >= 0, b = sd(e, bx, ay) >= 0, d = sd(e, bx, by) >= 0, f = sd(e, ax, by) >= 0; if (!(a || b || d || f)) { skip = true; break; } if (!(a && b && d && f)) cut.push(e); }
      if (skip) continue;
      const Q = [[ax, nodeH(s, ni + i, nj + j), ay], [bx, nodeH(s, ni + i + 1, nj + j), ay], [bx, nodeH(s, ni + i + 1, nj + j + 1), by], [ax, nodeH(s, ni + i, nj + j + 1), by]];
      if (deck > -1e8) { let lo = 1e9, hi = -1e9; for (const q of Q) { lo = Math.min(lo, q[1]); hi = Math.max(hi, up(q[1])); } if (hi > lo + 0.6) out.surf.push(X0 + ax + s / 2, Y0 + ay + s / 2, s * 0.72, hi); }
      for (const [a, b, d] of [[Q[0], Q[1], Q[2]], [Q[0], Q[2], Q[3]]]) {
        const R = cutBy([a, b, d], cut); if (!R) continue;
        const V = R.map(p => [p[0], up(p[1]), p[2]]);
        for (let k = 1; k + 1 < V.length; k++) F.tri(V[0], V[k], V[k + 1], col, kind);
      }
    }
  }
  // the outer walls of a quay, pier or embankment, from its top down into the ground or the sea bed
  function rim(c, K, col, lift, deck) {
    let mx = 0, my = 0; for (const p of K) { mx += p[0] / K.length; my += p[1] / K.length; }
    for (let k = 0; k < K.length; k++) {
      const p = K[k], q = K[(k + 1) % K.length], n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 8));
      for (let i = 0; i < n; i++) {
        const a = [p[0] + (q[0] - p[0]) * i / n, p[1] + (q[1] - p[1]) * i / n], b = [p[0] + (q[0] - p[0]) * (i + 1) / n, p[1] + (q[1] - p[1]) * (i + 1) / n];
        if (!owns(c, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2)) continue;
        const ga = meshH(a[0], a[1], c.s), gb = meshH(b[0], b[1], c.s);
        if (Math.min(ga, gb) + lift >= deck) continue;
        const lo = Math.max(Math.min(ga, gb) - 1, deck - 14);
        c.out.obj.wall(a[0] - c.X0, a[1] - c.Y0, b[0] - c.X0, b[1] - c.Y0, lo, Math.max(deck, Math.min(ga, gb) + lift), col, 0, 0, 0, mx - c.X0, my - c.Y0);
      }
    }
  }
  const deck = (c, K, col, h, side = C.concrete) => { pad(c, K, col, 0.12, h); rim(c, K, side, 0.12, h); };

  // a round, tapering body: towers, tanks, chimneys (r0 at the foot, r1 at the top)
  function drum(c, x, y, r0, r1, y0, y1, col, cap = null, n = 12) {
    const O = c.out.obj, X = x - c.X0, Z = y - c.Y0;
    for (let k = 0; k < n; k++) {
      const a = k / n * TAU, b = (k + 1) / n * TAU, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
      const A = [X + ca * r0, y0, Z + sa * r0], B = [X + cb * r0, y0, Z + sb * r0], D = [X + cb * r1, y1, Z + sb * r1], E = [X + ca * r1, y1, Z + sa * r1];
      O.triC(A, B, D, col, X, (y0 + y1) / 2, Z);
      if (r1 > 0.01) { O.triC(A, D, E, col, X, (y0 + y1) / 2, Z); if (cap) O.tri(E, D, [X, y1, Z], cap); }
    }
  }
  const domeAt = (c, x, y, r, y0, h, col, n = 14) => { for (let k = 0; k < 4; k++) { const a = k / 4 * Math.PI / 2, b = (k + 1) / 4 * Math.PI / 2; drum(c, x, y, Math.cos(a) * r, k === 3 ? 0 : Math.cos(b) * r, y0 + Math.sin(a) * h, y0 + Math.sin(b) * h, col, null, n); } };
  const slab = (c, x, y, ux, uy, ha, hc, y0, y1, col, roof) => box(c.out.obj, x - c.X0, y - c.Y0, ux, uy, ha, hc, y0, y1, col, roof);
  // the reticle's label, and something to bump into
  const solid = (c, x, y, ux, uy, ha, hc, y0, y1, label) => c.out.blds.push({ x, y, ux, uy, ha, hc, y0, y1, label });
  // a taut or sagging line between two points [x, height, y]
  function cable(c, a, b, sag, col, w = 0.07, n = sag ? 6 : 1) {
    const O = c.out.obj, L = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, nx = -(b[2] - a[2]) / L * w, nz = (b[0] - a[0]) / L * w;
    const P = k => { const f = k / n; return [a[0] + (b[0] - a[0]) * f - c.X0, a[1] + (b[1] - a[1]) * f - 4 * sag * f * (1 - f), a[2] + (b[2] - a[2]) * f - c.Y0]; };
    for (let k = 0; k < n; k++) {
      const p = P(k), q = P(k + 1);
      O.quad([p[0] - nx, p[1], p[2] - nz], [q[0] - nx, q[1], q[2] - nz], [q[0] + nx, q[1], q[2] + nz], [p[0] + nx, p[1], p[2] + nz], col);
      O.quad([p[0], p[1] - w, p[2]], [q[0], q[1] - w, q[2]], [q[0], q[1] + w, q[2]], [p[0], p[1] + w, p[2]], col);
    }
  }
  // a wire fence along a polyline of the plan's frame; gate: keep free within 12 m of this point
  function fence(c, p, pts, h, gate = null, col = C.fence, top = null) {
    if (c.s > 8) return;
    for (let k = 0; k + 1 < pts.length; k++) {
      const [a, b] = [pts[k], pts[k + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 6));
      for (let i = 0; i < n; i++) {
        const q = [0, 1].map(e => [a[0] + (b[0] - a[0]) * (i + e) / n, a[1] + (b[1] - a[1]) * (i + e) / n]);
        if (gate && Math.hypot((q[0][0] + q[1][0]) / 2 - gate[0], (q[0][1] + q[1][1]) / 2 - gate[1]) < 12) continue;
        const A = at(p, ...q[0]), B = at(p, ...q[1]); if (!owns(c, A[0], A[1])) continue;
        const ga = top ? top(A[0], A[1]) : meshH(A[0], A[1], c.s), gb = top ? top(B[0], B[1]) : meshH(B[0], B[1], c.s);
        slab(c, A[0], A[1], p.ca, p.sa, 0.06, 0.06, ga - 0.3, ga + h, col);
        for (const f of [0.33, 0.66, 0.98]) cable(c, [A[0], ga + h * f, A[1]], [B[0], gb + h * f, B[1]], 0, col, 0.025);
      }
    }
  }
  const ring = (u0, v0, u1, v1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1], [u0, v0]];
  // a building of a plan: o = { h: height or 0 for floors, group, name, style, deck, gable }. Long halls are built in bays,
  // each on its own level, so they step down a slope instead of standing on stilts.
  function house(c, p, b, floors, name, o = {}) {
    if (c.s > (o.far || 8)) return;
    const nu = Math.max(1, Math.ceil((b[2] - b[0]) / 130)), nv = Math.max(1, Math.ceil((b[3] - b[1]) / 130));
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const ha = (b[2] - b[0]) / nu / 2, hc = (b[3] - b[1]) / nv / 2, u = b[0] + (2 * i + 1) * ha, v = b[1] + (2 * j + 1) * hc, [x, y] = at(p, u, v);
      if (!owns(c, x, y)) continue;
      let lo = 1e9, hi = o.deck === undefined ? -1e9 : o.deck;
      for (let a = -2; a <= 2; a++) for (let d = -2; d <= 2; d++) { const q = at(p, u + a / 2 * ha, v + d / 2 * hc), g = meshH(q[0], q[1], 8); lo = Math.min(lo, g); hi = Math.max(hi, g); }
      const g = hi + 0.1, H = o.h || floors * 3.2 + 1.2, wall = o.wall || hex(WALLS[o.group] || '#d9d4cb'), roof = o.roof || hex(ROOFS[o.group] || '#6a6c70');
      building(c.out, c.X0, c.Y0, x, y, p.ca, p.sa, ha, hc, lo - 1.5, g + H, wall, roof, null, `${name} · ${floors} floor${floors > 1 ? 's' : ''} · ${Math.round(H)} m`, g, { floors, style: o.style === undefined ? 1 : o.style, front: -1, gable: !!o.gable });
    }
  }
  function car(c, x, y, ux, uy, g, h) {
    const col = CARS[h % 6];
    slab(c, x, y, ux, uy, 2.1, 0.9, g + 0.25, g + 0.95, col); slab(c, x, y, ux, uy, 1.15, 0.78, g + 0.95, g + 1.5, C.glass, col);
  }
  // a car park: surface, bays along both long sides, some of them taken
  function carPark(c, p, a, floor = null, lift = 0.16, lane = null) {      // lane = its way out, kept clear of cars
    if (a[2] - a[0] < 6 || a[3] - a[1] < 6) return;
    if (floor && !floor.laid) patch(c, p, a, C.lot, floor, lift); else if (!floor) pad(c, rect(p, a), C.lot, lift);
    if (c.s > 8) return;
    const wide = a[2] - a[0] >= a[3] - a[1], L = wide ? a[2] - a[0] : a[3] - a[1], W = wide ? a[3] - a[1] : a[2] - a[0], P = (m, d) => wide ? [a[0] + m, a[1] + d] : [a[0] + d, a[1] + m];
    const paint = (a, b, d, e) => { const P0 = P(a, d), P1 = P(b, e), r = [Math.min(P0[0], P1[0]), Math.min(P0[1], P1[1]), Math.max(P0[0], P1[0]), Math.max(P0[1], P1[1])], q = at(p, (r[0] + r[2]) / 2, (r[1] + r[3]) / 2); if (!owns(c, q[0], q[1])) return; if (floor) patch(c, p, r, C.white, floor, lift + 0.03); else pad(c, rect(p, r), C.white, lift + 0.03); };
    for (let m = 1.65; m < L - 1.5; m += 2.7) for (const d of W > 14 ? [0.6, W - 5.8] : [0.6]) paint(m - 0.05, m + 0.05, d, d + 5.2);      // the lines between the bays
    for (let m = 3; m < L - 3; m += 2.7) for (const d of W > 14 ? [3.2, W - 3.2] : [3.2]) {
      const h = SW.hash3(Math.round(p.x + m * 10), Math.round(p.y + d * 10), 77), q = P(m, d), [x, y] = at(p, q[0], q[1]);
      if (lane && q[0] > lane[0] - 4 && q[0] < lane[2] + 4 && q[1] > lane[1] - 4 && q[1] < lane[3] + 4) continue;
      if ((h & 255) > 120 || !owns(c, x, y)) continue;
      const g = floor ? floor(x, y) + lift : meshH(x, y, c.s) + lift;
      if (wide) car(c, x, y, -p.sa, p.ca, g, h >>> 8); else car(c, x, y, p.ca, p.sa, g, h >>> 8);
    }
    if (W > 14 && L > 14) for (let k = 0, n = Math.max(1, Math.round(L / 64)); k < n; k++) { const q = P((k + 0.5) * L / n, W / 2); lamp(c, p, q[0], q[1], floor || ((x, y) => meshH(x, y, c.s)), 7, wide ? [0, 1] : [1, 0]); }
  }
  function boat(c, x, y, a, L, h) {
    if (!owns(c, x, y) || meshH(x, y, c.s) > -0.05) return;
    const O = c.out.obj, ux = Math.cos(a), uy = Math.sin(a), W = L / 5.5, X = x - c.X0, Z = y - c.Y0, P = (u, v, k) => [X + ux * u - uy * v, k, Z + uy * u + ux * v];
    const hull = [[-L / 2, -W], [L * 0.2, -W], [L / 2, 0], [L * 0.2, W], [-L / 2, W]], col = h & 3 ? C.white : [hex('#2f6a9c'), hex('#b23b2e'), hex('#2f7a5a')][(h >>> 2) % 3];
    hull.forEach((q, k) => { const r = hull[(k + 1) % 5], A = P(q[0] * 0.9, q[1] * 0.7, -0.4), B = P(r[0] * 0.9, r[1] * 0.7, -0.4), D = P(r[0], r[1], 0.7), E = P(q[0], q[1], 0.7); O.triC(A, B, D, col, X, 0, Z); O.triC(A, D, E, col, X, 0, Z); });
    for (let k = 1; k < 4; k++) O.tri(P(...hull[0], 0.62), P(...hull[k], 0.62), P(...hull[k + 1], 0.62), C.wood);
    if (L > 7) box(O, X - ux * L * 0.08, Z - uy * L * 0.08, ux, uy, L * 0.13, W * 0.6, 0.6, 1.9, C.white, C.glass);
    if (L > 9 && h & 16) box(O, X, Z, ux, uy, 0.07, 0.07, 0.6, L * 0.95, C.steel);
  }
  function ship(c, p, u, v, len, beam, name) {
    // where the shore bends out past the quay line the berth would be on land: the ship lies off it, in the first deep water
    const wet = d => [-0.45, 0, 0.45].every(f => { const q = at(p, u + f * len, v + d); return meshH(q[0], q[1], 8) < -1.5; });
    let off = 0; while (off < 400 && !wet(off)) off += 20;
    if (off >= 400) return;
    v += off;
    const [x, y] = at(p, u, v); if (!owns(c, x, y) || meshH(x, y, c.s) > -0.3) return;
    const O = c.out.obj, X = x - c.X0, Z = y - c.Y0, P = (a, b, k) => [X + a * p.ca - b * p.sa, k, Z + a * p.sa + b * p.ca], B = beam / 2, H = name === 'container ship' ? 11 : name === 'bulk carrier' ? 9 : 7;
    const hull = [[-len / 2, -B], [len / 2 - beam, -B], [len / 2, 0], [len / 2 - beam, B], [-len / 2, B]], ferry = /ferry/.test(name), col = ferry ? C.white : name === 'bulk carrier' ? hex('#7c3a2e') : hex('#2b4a6f');
    hull.forEach((q, k) => { const r = hull[(k + 1) % 5], D = P(r[0], r[1], H), E = P(q[0], q[1], H), M = P(q[0], q[1], 1.2), N = P(r[0], r[1], 1.2), A = P(q[0], q[1], -1.5), G = P(r[0], r[1], -1.5); for (const [a, b, d, e, w] of [[A, G, N, M, C.red], [M, N, D, E, col]]) { O.triC(a, b, d, w, X, H / 2, Z); O.triC(a, d, e, w, X, H / 2, Z); } });
    for (let k = 1; k < 4; k++) O.tri(P(...hull[0], H), P(...hull[k], H), P(...hull[k + 1], H), hex('#9aa39a'));
    const put = (a0, b0, a1, b1, y0, y1, w, r) => { const q = P((a0 + a1) / 2, (b0 + b1) / 2, 0); box(O, q[0], q[2], p.ca, p.sa, (a1 - a0) / 2, (b1 - b0) / 2, y0, y1, w, r); };
    if (ferry) { put(-len * 0.42, -B + 1.5, len * 0.28, B - 1.5, H, H + 7, C.white, hex('#d8dde2')); put(-len * 0.42, -B + 1.4, len * 0.28, B - 1.4, H + 2.4, H + 3.6, C.dark); put(len * 0.1, -B + 1, len * 0.24, B - 1, H + 7, H + 11, C.white, C.glass); put(-len * 0.3, -2.5, -len * 0.2, 2.5, H + 7, H + 14, C.red, C.dark); }
    else {
      put(-len / 2 + 8, -B + 2, -len / 2 + 24, B - 2, H, H + 22, C.white, hex('#cfd4d8')); put(-len / 2 + 27, -3, -len / 2 + 32, 3, H, H + 24, C.red, C.dark);
      if (name === 'container ship') { for (let a = -len / 2 + 38, k = 0; a < len / 2 - beam - 12; a += 14, k++) for (let b = 0; b < 4; b++) { const h = SW.hash3(k, b, p.seed + (u | 0)), w = (beam - 4) / 4; put(a, -B + 2 + b * w, a + 12.4, -B + 2 + (b + 1) * w - 0.3, H, H + 2.6 * (2 + h % 4), BOXES[(h >>> 4) % 6]); } }
      else for (let a = -len / 2 + 42; a < len / 2 - beam - 18; a += 26) put(a, -B + 5, a + 20, B - 5, H, H + 1.8, hex('#6f7f6f'));
    }
    solid(c, x, y, p.ca, p.sa, len / 2 - 4, B, -2, H + 8, name[0].toUpperCase() + name.slice(1) + ` · ${Math.round(len)} m`);
  }
  function plane(c, p, u, v, g, h) {
    const [x, y] = at(p, u, v); if (!owns(c, x, y)) return;
    const put = (a, b, ha, hc, y0, y1, col, roof) => { const q = at(p, u + a, v + b); slab(c, q[0], q[1], p.ca, p.sa, ha, hc, g + y0, g + y1, col, roof); }, tail = BOXES[h % 5];
    put(0, 0, 1.9, 17, 2.2, 5.6, C.white); put(0, 18.3, 1.3, 1.5, 2.6, 4.9, C.white, C.dark); put(0, 1, 16, 2.6, 3, 3.5, C.steel); put(0, -16, 6, 1.5, 4.6, 5, C.steel); put(0, -16, 0.25, 2, 5.6, 11, tail);
    for (const e of [-6, 6]) put(e, 3, 1, 2, 1.4, 3, C.steel); for (const [a, b] of [[0, 13], [-2, -1], [2, -1]]) put(a, b, 0.3, 0.5, 0, 2.3, C.dark);
    solid(c, x, y, p.ca, p.sa, 2, 18, g, g + 6, 'Airliner');
  }

  // ---------------------------------------------------------------- sea ports
  function port(c, p) {
    if (!touches(c, p.x, p.y, Math.hypot(p.w / 2 + 40, Math.max(p.depth, p.reach) + 140))) return;
    const L = world.portLayout(p), X = L.X, near = c.s === 8, h = clamp(meshH(p.x, p.y, 8) + 0.3, 2.6, 5);
    for (const a of X.quay) deck(c, rect(p, a), C.apron, h);
    for (const a of X.piers) deck(c, rect(p, a), C.concrete, h - 0.05);
    // the quay edge: a pale kerb with bollards
    const edge = Math.max(...X.quay.map(a => a[3]));
    pad(c, rect(p, [-p.w / 2, edge - 1.2, p.w / 2, edge]), C.white, 0.2, h + 0.08);
    for (const a of X.pontoons) deck(c, rect(p, a), C.wood, 0.6, C.wood);
    for (const a of X.lots) { const K = rect(p, a); pad(c, K, C.lot, 0.2, h + 0.08); if (near) carPark(c, p, a, Object.assign((x, y) => Math.max(meshH(x, y, 8) + 0.12, h), { laid: true }), 0.12); }
    for (const [u, v, len, beam, name] of X.ships) ship(c, p, u, v, len, beam, name);
    for (const [u, v, len] of X.boats) { const q = at(p, u, v); if (near) boat(c, q[0], q[1], p.ang + Math.PI / 2, len, SW.hash3(u * 10 | 0, v * 10 | 0, p.seed)); }
    const floor = (x, y) => Math.max(meshH(x, y, c.s) + 0.12, h);
    for (const [u0, v0, u1, v1, k] of X.boxes) {      // container stacks, one to four high
      const [x, y] = at(p, (u0 + u1) / 2, (v0 + v1) / 2); if (!owns(c, x, y) || world.riverDist(x, y) < 25) continue;
      const g = Math.max(h, drape(x, y, c.s, 25)), n = 5, w = (u1 - u0) / n;
      for (let q = 0; q < n; q++) { const e = SW.hash3(u0 | 0, v0 | 0, q + p.seed), z = at(p, u0 + (q + 0.5) * w, (v0 + v1) / 2); slab(c, z[0], z[1], p.ca, p.sa, w / 2 - 0.15, (v1 - v0) / 2, floor(z[0], z[1]) - 1, g + 2.6 * (1 + e % 4), BOXES[(k + (e >>> 6) % 3) % 6]); }
      solid(c, x, y, p.ca, p.sa, (u1 - u0) / 2, (v1 - v0) / 2, g - 1, g + 5, 'Container stack');
    }
    for (const u of X.cranes) {                       // ship-to-shore cranes: a portal over the quay and a boom over the ship
      const [x, y] = at(p, u + 7, 52); if (!owns(c, x, y)) continue;
      const put = (a, b, ha, hc, y0, y1) => { const q = at(p, u + a, b); slab(c, q[0], q[1], p.ca, p.sa, ha, hc, y0, y1, C.red); };
      for (const a of [0, 14]) for (const b of [30, 62]) put(a, b, 0.8, 0.8, h - 1, h + 38);
      for (const b of [30, 62]) { put(7, b, 7, 0.7, h + 12, h + 13.4); put(7, b, 7, 0.8, h + 36, h + 38); }
      for (const a of [3, 11]) put(a, 62, 0.7, 45, h + 38, h + 40); put(7, 30, 5, 5, h + 40, h + 45);
      put(7, 58, 0.8, 0.8, h + 40, h + 56); for (const e of [104, 22]) for (const a of [3, 11]) { const q = at(p, u + 7, 58), z = at(p, u + a, e); cable(c, [q[0], h + 56, q[1]], [z[0], h + 40, z[1]], 0, C.red, 0.15); }
      solid(c, x, y, p.ca, p.sa, 8, 1, h + 36, h + 45, 'Ship-to-shore crane');
    }
    for (const b of L.B) house(c, p, b, b[4], b[5], { group: b[6], deck: h, style: b[6] === 'i' ? 4 : b[6] === 's' ? 3 : 1, h: b[6] === 'i' ? 9 : 0, far: 16 });
    if (near) {
      for (let u = -p.w / 2 + 25; u < p.w / 2; u += 90) lamp(c, p, u, edge - 6, floor, 9);
      for (const a of X.piers) { const wide = a[2] - a[0] > a[3] - a[1], m = 0.6; lampRow(c, p, wide ? [a[0], a[1] + m, a[2], a[1] + m] : [a[0] + m, a[1], a[0] + m, a[3]], 60, 0, 5, 'lantern', () => h - 0.05); }
    }
  }
  // lamps along a line of a plan, every `gap` metres; side = how far off the line, left and right in turn
  function lampRow(c, p, [u0, v0, u1, v1], gap, side, H, kind, floor = (x, y) => meshH(x, y, c.s)) {
    const L = Math.hypot(u1 - u0, v1 - v0), n = Math.max(1, Math.round(L / gap)), du = (u1 - u0) / (L || 1), dv = (v1 - v0) / (L || 1);
    for (let k = 0; k < n; k++) { const e = k % 2 ? 1 : -1, f = (k + 0.5) / n; lamp(c, p, u0 + (u1 - u0) * f - dv * side * e, v0 + (v1 - v0) * f + du * side * e, floor, H, [dv * e, -du * e], kind); }
  }
  function lamp(c, p, u, v, floor, H = 7, dir = [1, 0], kind = 'twin') {
    const [x, y] = at(p, u, v); if (!owns(c, x, y)) return;
    lamps.post(c.out, c.X0, c.Y0, x, y, floor(x, y), dir[0] * p.ca - dir[1] * p.sa, dir[0] * p.sa + dir[1] * p.ca, H, kind);
  }

  // ---------------------------------------------------------------- airports, army bases, power stations
  function site(c, s) {
    if (!touches(c, s.x, s.y, s.type === 'hydro' ? s.w * 3 + 400 + s.h : s.rad + 60)) return;
    const w = s.w, h = s.h, near = c.s === 8, G = (x, y) => meshH(x, y, c.s), R = (a, col, lift) => pad(c, rect(s, a), col, lift), line = (a, b, d, e, wd, col, lift) => pad(c, strip(s, a, b, d, e, wd), col, lift);
    const each = (u, v, fn) => { const [x, y] = at(s, u, v); if (owns(c, x, y)) fn(x, y, drape(x, y, c.s, 6)); };
    const air = s.type === 'airport' || s.type === 'airfield', gate = [0, h / 2];
    if (s.type !== 'wind' && s.type !== 'hydro') fence(c, s, ring(-w / 2, -h / 2, w / 2, h / 2), s.type === 'solar' ? 2 : 2.8, gate);
    if (s.type !== 'hydro') { line(0, h / 2 + 45, 0, air ? h * 0.41 : h * 0.3, 8, C.road, 0.2); house(c, s, [10, h / 2 - 14, 22, h / 2 - 4], 1, 'Gatehouse'); if (near) lampRow(c, s, [0, h / 2 + 45, 0, air ? h * 0.42 : h * 0.31], 62, 5.2, 7, 'arm'); }
    if (air) {
      if (near) for (const e of [-1, 1]) for (let u = w * 0.2 + 12; u < w * 0.28; u += 60) lamp(c, s, e * u, h * 0.325, G, 24, [0, -1], 'flood');
      const intl = s.type === 'airport', runways = intl ? [[-h * 0.22, w * 0.84, 0], [h * 0.06, w * 0.68, w * 0.06]] : [[-h * 0.12, w * 0.86, 0]], a0 = h * (intl ? 0.18 : 0.16);
      R([-w * 0.28, a0, w * 0.28, h * 0.33], C.apron, 0.12);
      const tv = runways[0][0] + h * 0.09;
      line(-w * 0.4, tv, w * 0.4, tv, 25, C.taxi, 0.15); for (const f of [-0.3, 0, 0.3]) line(w * f, runways[0][0], w * f, h * 0.2, 25, C.taxi, 0.15);
      for (const [v, len, du] of runways) {
        const u0 = du - len / 2, u1 = du + len / 2;
        R([u0, v - 30, u1, v + 30], C.runway, 0.19);
        if (c.s <= 16) {
          for (const e of [-28, 28]) R([u0, v + e - 0.5, u1, v + e + 0.5], C.white, 0.23);
          for (let u = u0 + 90; u < u1 - 90; u += 55) R([u, v - 0.5, u + 30, v + 0.5], C.white, 0.23);
          for (const e of [u0 + 8, u1 - 38]) for (let q = -4; q <= 4; q++) if (q) R([e, v + q * 5.6 - 1.2, e + 30, v + q * 5.6 + 1.2], C.white, 0.23);
        }
        if (near) for (let u = u0; u <= u1; u += 60) for (const e of [-32, 32]) each(u, v + e, (x, y, g) => slab(c, x, y, s.ca, s.sa, 0.2, 0.2, g, g + 0.5, C.yellow));
      }
      house(c, s, [-w * 0.2, h * 0.33, w * 0.2, h * 0.41], 3, s.name + ' · terminal', { h: 17, style: 2, wall: hex('#c9d6dc'), roof: hex('#e4e7e9'), far: 32 });
      for (let q = 0; q < (intl ? 3 : 1); q++) house(c, s, [w * 0.3 + q * 110, h * 0.18, w * 0.3 + q * 110 + 80, h * 0.3], 1, 'Hangar', { h: 19, style: 4, group: 'i', far: 32 });
      each(w * 0.24 + 9, h * 0.34 + 9, (x, y, g) => { drum(c, x, y, 5, 3.6, g - 2, g + 38, C.tower); drum(c, x, y, 5, 7, g + 38, g + 43, C.glass, C.white); slab(c, x, y, 1, 0, 0.2, 0.2, g + 43, g + 52, C.red); solid(c, x, y, 1, 0, 4.5, 4.5, g - 2, g + 43, 'Control tower'); });
      for (let u = -w * 0.2 + 30, q = 0; u < w * 0.2; u += intl ? 62 : 70, q++) { const e = SW.hash3(q, s.id, 611); if ((e & 7) < 5) { const [x, y] = at(s, u, h * 0.33 - 26); plane(c, s, u, h * 0.33 - 26, drape(x, y, c.s, 8) + 0.15, e >>> 4); } }
      carPark(c, s, [-w * 0.12, h * 0.42, w * 0.12, h * 0.48]);
    } else if (s.type === 'military') {
      R([w * 0.05, -h * 0.25, w * 0.32, h * 0.2], hex('#b9b2a4'), 0.12); R([w * 0.36, -h * 0.45, w * 0.48, h * 0.45], hex('#9fb56f'), 0.12); R([-w * 0.45, h * 0.25, -w * 0.05, h * 0.44], C.lot, 0.14);
      for (let a = -w * 0.44; a < -w * 0.02; a += 95) for (let b = -h * 0.42; b < h * 0.2; b += 38) house(c, s, [a, b, a + 70, b + 16], 2, 'Barracks', { style: 0, wall: hex('#c7bfa4'), roof: hex('#6d6a52'), gable: true });
      if (near) {
        for (let a = -w * 0.45 + 12; a < -w * 0.06; a += 13) for (let b = h * 0.27; b < h * 0.43; b += 26) if (SW.hash3(a | 0, b | 0, s.id) & 3) each(a, b, (x, y, g) => { slab(c, x, y, -s.sa, s.ca, 4, 1.4, g + 0.5, g + 1.6, hex('#5d6444')); slab(c, x, y, -s.sa, s.ca, 1.6, 1.35, g + 1.6, g + 2.9, hex('#5d6444')); });
        for (let u = w * 0.37; u < w * 0.48; u += 25) for (const v of [-0.4, -0.2, 0.02]) each(u, h * v, (x, y, g) => slab(c, x, y, s.ca, s.sa, 1.1, 0.1, g, g + 2.2, C.white, C.red));
      }
      for (let u = w * 0.355; u < w * 0.485; u += 20) each(u, -h * 0.455, (x, y, g) => slab(c, x, y, s.ca, s.sa, 10, 5, g - 2, g + 5, hex('#94845c')));
      for (const a of [-1, 1]) for (const b of [-1, 1]) each(a * (w / 2 - 8), b * (h / 2 - 8), (x, y, g) => { for (const e of [-1.6, 1.6]) for (const d of [-1.6, 1.6]) slab(c, x + e, y + d, 1, 0, 0.15, 0.15, g - 1, g + 9, C.wood); slab(c, x, y, 1, 0, 2.4, 2.4, g + 9, g + 12, C.wood, C.dark); solid(c, x, y, 1, 0, 2, 2, g, g + 12, 'Watchtower'); });
      each(w * 0.185, h * 0.17, (x, y, g) => { slab(c, x, y, 1, 0, 0.1, 0.1, g, g + 14, C.white); slab(c, x + 1.6, y, 1, 0, 1.6, 0.04, g + 11.5, g + 13.8, C.red); });
    } else if (s.type === 'power' || s.type === 'nuclear') {
      const nuke = s.type === 'nuclear';
      const cooling = (u, v, r, H) => each(u, v, (x, y, g) => { const P = [[1, 0], [0.8, 0.35], [0.66, 0.72], [0.72, 1]]; for (let k = 0; k < 3; k++) drum(c, x, y, r * P[k][0], r * P[k + 1][0], g - 3 + (H + 3) * P[k][1], g - 3 + (H + 3) * P[k + 1][1], C.tower, null, 22); drum(c, x, y, r * 0.7, r * 0.7, g + H - 4, g + H - 3.9, C.dark, C.dark, 22); solid(c, x, y, 1, 0, r * 0.75, r * 0.75, g, g + H, `Cooling tower · ${H} m`); });
      if (nuke) {
        for (let q = 0; q < 2; q++) { each(-w * 0.3 + q * 120, -h * 0.15, (x, y, g) => { drum(c, x, y, 30, 30, g - 3, g + 38, C.tower, null, 20); domeAt(c, x, y, 30, g + 38, 20, hex('#c5c3bd'), 20); solid(c, x, y, 1, 0, 26, 26, g, g + 56, 'Reactor building'); }); cooling(w * 0.15 + q * 170, h * 0.2, 70, 145); }
        house(c, s, [-w * 0.42, h * 0.05, -w * 0.05, h * 0.3], 2, 'Turbine hall', { h: 30, style: 4, group: 'i', far: 32 });
      } else {
        house(c, s, [-w * 0.4, -h * 0.35, w * 0.05, h * 0.05], 2, s.name + ' · turbine hall', { h: 34, style: 4, group: 'i', far: 32 });
        each(w * 0.105, -h * 0.365, (x, y, g) => { drum(c, x, y, 6.5, 4, g - 2, g + 105, C.tower, C.dark); for (const e of [86, 97]) drum(c, x, y, 4.9, 4.6, g + e, g + e + 5, C.red); solid(c, x, y, 1, 0, 6, 6, g, g + 105, 'Chimney · 105 m'); });
        for (let q = 0; q < 3; q++) cooling(-w * 0.3 + q * 130, h * 0.28, 48, 95);
      }
      const v0 = nuke ? -h * 0.4 : -h * 0.1, v1 = nuke ? -h * 0.1 : h * 0.4;      // the switchyard
      R([w * 0.14, v0 - 6, w * 0.46, v1 + 6], C.gravel, 0.1);
      for (let a = w * 0.15; a < w * 0.45; a += 25) {
        const top = v => { const q = at(s, a, v); return [q[0], G(q[0], q[1]) + 11, q[1]]; };
        for (let v = v0, k = 0; v < v1; v += 40, k++) { each(a, v, (x, y, g) => { for (const e of [-6, 6]) { const q = at(s, a + e, v); slab(c, q[0], q[1], s.ca, s.sa, 0.25, 0.25, g - 1, g + 11, C.steel); } slab(c, x, y, s.ca, s.sa, 6.5, 0.25, g + 10.6, g + 11.2, C.steel); if (near) slab(c, ...at(s, a, v + 16), s.ca, s.sa, 2.4, 1.6, g - 1, g + 3.4, hex('#7b8578')); if (v + 40 < v1 + 1) cable(c, top(v), top(v + 40), 1, C.dark); }); }
      }
    } else if (s.type === 'wind') {
      const rot = (s.seed % 628) / 100, face = s.ang + 0.4, fx = Math.cos(face), fy = Math.sin(face);
      for (let a = -w * 0.45; a <= w * 0.45; a += 400) for (let b = -h * 0.4; b <= h * 0.4; b += 450) each(a + ((b / 450) % 2) * 200, b, (x, y, g) => {
        const H = 92, O = c.out.obj, X = x - c.X0 + fx * 5, Z = y - c.Y0 + fy * 5, px = -fy, pz = fx;
        drum(c, x, y, 7, 7, g - 2, g + 0.4, C.concrete, C.concrete); drum(c, x, y, 2.6, 1.5, g, g + H, C.white); slab(c, x + fx * 1.2, y + fy * 1.2, fx, fy, 4.6, 1.7, g + H - 0.6, g + H + 2.8, C.white);
        for (let q = 0; q < 3; q++) {      // three blades in the plane across the wind
          const an = rot + a * 0.01 + q * TAU / 3, e = [Math.cos(an), Math.sin(an)], P = (r, o, d) => [X + px * (e[0] * r - e[1] * o) + fx * d, g + H + 1.1 + e[1] * r + e[0] * o, Z + pz * (e[0] * r - e[1] * o) + fy * d];
          for (const d of [0, 0.5]) { O.tri(P(1, -0.8, d), P(12, -1.9, d), P(12, 1.6, d), C.white); O.tri(P(1, -0.8, d), P(12, 1.6, d), P(1, 0.8, d), C.white); O.tri(P(12, -1.9, d), P(54, 0, d), P(12, 1.6, d), C.white); }
        }
        solid(c, x, y, 1, 0, 2, 2, g, g + H, 'Wind turbine · 92 m to the hub');
      });
    } else if (s.type === 'solar') {
      if (c.s > 16) R([-w * 0.46, -h * 0.45, w * 0.46, h * 0.45], C.panel, 0.4);
      else for (let b = -h * 0.45; b < h * 0.45; b += 12) for (let a = -w * 0.46; a < w * 0.46 - 12; a += 16) {
        const [x, y] = at(s, a + 7.6, b + 3); if (!owns(c, x, y)) continue;
        const O = c.out.obj, P = (u, v, k) => { const q = at(s, u, v); return [q[0] - c.X0, G(q[0], q[1]) + k, q[1] - c.Y0]; };
        O.quad(P(a, b, 3), P(a + 15.2, b, 3), P(a + 15.2, b + 5.4, 0.9), P(a, b + 5.4, 0.9), C.panel);
        if (near) for (const u of [a + 2, a + 13]) { const q = at(s, u, b + 1.4), g = G(q[0], q[1]); slab(c, q[0], q[1], s.ca, s.sa, 0.08, 0.08, g - 0.3, g + 2.4, C.steel); }
      }
      house(c, s, [w * 0.05, h * 0.455, w * 0.05 + 14, h * 0.455 + 8], 1, 'Inverter station', { group: 'i', style: 4 });
    } else if (s.type === 'hydro') dam(c, s, each);
  }
  // a dam across the river, the lake it holds back, and the power house below it
  function dam(c, s, each) {
    const w = s.w, h = s.h, ud = -w * 0.1, L = w * 2.4 + 300, Wd = h * 0.75, N = 48, K = [];
    for (let q = 0; q < N; q++) {
      const t = q / N * TAU, wob = 1 + 0.22 * SW.noise2(Math.cos(t) * 2 + s.seed % 97, Math.sin(t) * 2, 7) + 0.1 * Math.sin(t * 5 + s.seed);
      K.push([Math.min(ud - L / 2 + Math.cos(t) * L / 2 * wob, ud), Math.sin(t) * Wd * wob * (0.55 + 0.45 * Math.sin(t / 2 + 0.6))]);
    }
    let g0 = -1e9; for (let v = -h / 2; v <= h / 2; v += 20) { const q = at(s, ud, v); g0 = Math.max(g0, meshH(q[0], q[1], 8)); }
    const hs = []; for (const [u, v] of K) for (const f of [0.4, 0.7, 0.95]) { const q = at(s, ud - L / 2 + (u - ud + L / 2) * f, v * f); hs.push(meshH(q[0], q[1], 8)); }
    hs.sort((a, b) => a - b);
    const level = Math.max(hs[Math.floor(hs.length * 0.6)], g0) + 1, crest = level + 4;
    const O = K.filter((p, k) => { const q = K[(k + 1) % N]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.5; }).map(p => at(s, p[0], p[1]));
    for (const T of convexParts(O.map(p => [p[0] - s.x, p[1] - s.y]))) pad(c, T.map(p => [p[0] + s.x, p[1] + s.y]), WATER, 0.2, level, KIND.WATER);
    for (let k = 0; k < O.length; k++) {      // an earth bank wherever the lake stands above the land
      const a = O[k], b = O[(k + 1) % O.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(l / 10));
      for (let i = 0; i < n; i++) { const f = (i + 0.5) / n, x = a[0] + (b[0] - a[0]) * f, y = a[1] + (b[1] - a[1]) * f; if (!owns(c, x, y)) continue; const g = meshH(x, y, c.s); if (g < level + 0.6) slab(c, x, y, (b[0] - a[0]) / l, (b[1] - a[1]) / l, l / n / 2 + 1, 4, g - 4, level + 1.2, hex('#9a8a63'), C.grass); }
    }
    const M = Math.ceil(h / 16);
    for (let k = 0; k < M; k++) each(ud, -h / 2 + (k + 0.5) * h / M, (x, y, g) => {
      const e = h / M / 2 + 0.1;
      slab(c, ...at(s, ud + 6, -h / 2 + (k + 0.5) * h / M), s.ca, s.sa, 12, e, g - 10, level - 6, C.concrete); slab(c, x, y, s.ca, s.sa, 7, e, g - 10, crest, C.concrete, C.lot);
      for (const d of [-6.8, 6.8]) slab(c, ...at(s, ud + d, -h / 2 + (k + 0.5) * h / M), s.ca, s.sa, 0.2, e, crest, crest + 1.1, C.white);
      solid(c, x, y, s.ca, s.sa, 6, e, g - 10, crest - 1, s.name); c.out.surf.push(x, y, 10, crest);
    });
    house(c, s, [w * 0.05, -h * 0.12, w * 0.35, h * 0.12], 2, 'Power house', { h: 16, style: 4, group: 'i', far: 32 });
  }
  // pylons and lines from power stations and solar farms to their towns
  function powerLines(c) {
    if (c.s > 16) return;
    for (const s of world.sitesInRect(c.X0 - 40000, c.Y0 - 40000, c.X0 + CS + 40000, c.Y0 + CS + 40000)) {
      if (s.type !== 'power' && s.type !== 'solar') continue;
      const q = s.city, L = Math.hypot(q.x - s.x, q.y - s.y), end = L - q.R * 0.85; if (end <= 0) continue;
      const ux = (q.x - s.x) / L, uy = (q.y - s.y) / L, dx = c.X0 + CS / 2 - s.x, dy = c.Y0 + CS / 2 - s.y, m = dx * ux + dy * uy;
      if (Math.abs(-dx * uy + dy * ux) > 380 || m < -400 || m > end + 400) continue;
      const P = d => { const x = s.x + ux * d, y = s.y + uy * d; return [x, y, meshH(x, y, 8)]; }, H = 34;
      for (let k = Math.max(0, Math.floor((m - 400) / 320)); k * 320 < Math.min(end, m + 400); k++) {
        const [x, y, g] = P(k * 320); if (!owns(c, x, y)) continue;
        for (const a of [-1, 1]) for (const b of [-1, 1]) cable(c, [x + (ux * a - uy * b) * 3, g - 1, y + (uy * a + ux * b) * 3], [x + (ux * a - uy * b) * 0.7, g + H - 10, y + (uy * a + ux * b) * 0.7], 0, C.steel, 0.16);
        slab(c, x, y, ux, uy, 0.7, 0.7, g + H - 10, g + H, C.steel); for (const [e, r] of [[H - 10, 8], [H - 5, 6], [H - 0.5, 3]]) slab(c, x, y, ux, uy, 0.3, r, g + e, g + e + 0.5, C.steel);
        if ((k + 1) * 320 < end) { const [x2, y2, g2] = P((k + 1) * 320); for (const [e, r] of [[H - 10, 8], [H - 5, 6]]) for (const sd of [-r, r]) cable(c, [x - uy * sd, g + e, y + ux * sd], [x2 - uy * sd, g2 + e, y2 + ux * sd], 7, C.dark, 0.05, 10); }
      }
    }
  }

  // ---------------------------------------------------------------- villages, beaches, camps, farms, mines and outposts
  const GROUNDS = p => p.type !== 'reserve' && p.type !== 'grounds' && p.type !== 'pass';
  function place(c, p) {
    let L; try { L = world.placeLayout(p); } catch (e) { return; }
    const e = L.ext, m = at(p, (e[0] + e[2]) / 2, (e[1] + e[3]) / 2); if (!touches(c, m[0], m[1], Math.hypot(e[2] - e[0], e[3] - e[1]) / 2 + 150)) return;
    const X = L.X, near = c.s === 8, G = (x, y) => meshH(x, y, c.s), own = (u, v, fn) => { const [x, y] = at(p, u, v); if (owns(c, x, y)) fn(x, y, G(x, y)); };
    for (const a of X.fill || []) pad(c, rect(p, a), mix(hex(a[4]), [120, 110, 80], 0.15), 0.1);
    for (const a of X.pens || []) { pad(c, rect(p, a), mix(hex(a[4]), [140, 120, 85], 0.35), 0.12); fence(c, p, ring(a[0], a[1], a[2], a[3]), 1.3, [(a[0] + a[2]) / 2, a[3]], C.wood); }
    for (const a of X.green) pad(c, rect(p, a), C.grass, 0.11);
    for (const a of X.sand) pad(c, rect(p, a), C.sand, 0.11);
    for (const a of X.paved) pad(c, rect(p, a), C.paved, 0.13);
    for (const [a, b, d, f] of X.lanes) pad(c, strip(p, a, b, d, f, 6), C.road, 0.18);
    for (const a of X.lots) carPark(c, p, a, null, 0.15);
    if (near && X.lots.length) for (const q of world.placeProps(p)) if (autos.isBay[q[0]] && owns(c, q[1], q[2])) autos.paintBay({ out: c.out, X0: c.X0, Y0: c.Y0, s: 8, all: true }, q, G, 0.24);
    if (X.auto && near) own((X.auto.site[0] + X.auto.site[2]) / 2, (X.auto.site[1] + X.auto.site[3]) / 2, () => autos.draw(c, p, X.auto, G, p.name || 'Services', 0.2));
    for (const a of X.pier) deck(c, rect(p, a), C.wood, clamp(meshH(p.x, p.y, 8) + 0.2, 1.8, 4), C.wood);
    for (const a of near ? X.racks : []) own((a[0] + a[2]) / 2, (a[1] + a[3]) / 2, (x, y, g) => {      // drying racks and vines: posts and a slatted top
      const ha = (a[2] - a[0]) / 2, hc = (a[3] - a[1]) / 2;
      for (const i of [-1, 1]) for (const j of [-1, 1]) slab(c, ...at(p, (a[0] + a[2]) / 2 + i * ha, (a[1] + a[3]) / 2 + j * hc), p.ca, p.sa, 0.07, 0.07, g - 0.5, g + 1.5, C.wood);
      for (let j = -1; j <= 1; j += 0.5) slab(c, ...at(p, (a[0] + a[2]) / 2, (a[1] + a[3]) / 2 + j * hc), p.ca, p.sa, ha, 0.1, g + 1.4, g + 1.55, C.wood);
    });
    if (near) {
      for (const [u, v, k] of X.umbrellas) own(u, v, (x, y, g) => { slab(c, x, y, 1, 0, 0.04, 0.04, g, g + 2, C.white); drum(c, x, y, 1.5, 0, g + 1.85, g + 2.45, AWNING[k % 6], null, 7); slab(c, x + 1.3, y, p.ca, p.sa, 0.35, 0.95, g + 0.25, g + 0.4, C.white); });
      for (const [u, v, len, a] of X.boats) own(u, v, (x, y) => boat(c, x, y, p.ang + a, len, SW.hash3(u * 10 | 0, v * 10 | 0, 5)));
      for (const [u, v] of X.tents) own(u, v, (x, y, g) => tent(c, p, x, y, g, SW.hash3(u | 0, v | 0, 9)));
      for (const [u, v, r] of X.cages) own(u, v, (x, y, g) => { if (g < 0) for (let k = 0; k < 14; k++) { const a = (k + 0.5) / 14 * TAU; slab(c, x + Math.cos(a) * r, y + Math.sin(a) * r, -Math.sin(a), Math.cos(a), r * 0.23, 0.35, -0.3, 0.5, C.dark); } });
      for (const [a, b, d, f] of X.lifts || []) lift(c, p, a, b, d, f);
    }
    for (const q of X.round) round(c, p, q, near, L);
    for (const b of L.B) house(c, p, b, b[4] || 1, b[5] || 'Building', { group: b[6], style: b[6] === 'h' ? 0 : b[6] === 'c' ? 1 : b[6] === 'g' ? 2 : b[6] === 'i' || b[6] === 'f' ? 4 : b[6] === 's' ? 3 : 0, gable: b[6] === 'h' || b[6] === 'f' });
    if (!near || !litPlace(p)) return;
    for (const l of X.lanes) lampRow(c, p, l, 68, 3.15, 5.5, 'arm');
    for (const a of X.paved) { const wide = a[2] - a[0] > a[3] - a[1]; if (Math.max(a[2] - a[0], a[3] - a[1]) > 40) lampRow(c, p, wide ? [a[0], a[1] + 1, a[2], a[1] + 1] : [a[0] + 1, a[1], a[0] + 1, a[3]], 52, 0, 4, 'lantern'); }      // promenades
    for (const a of X.pier) { const wide = a[2] - a[0] > a[3] - a[1], g = clamp(meshH(p.x, p.y, 8) + 0.2, 1.8, 4); if (Math.max(a[2] - a[0], a[3] - a[1]) > 15) lampRow(c, p, wide ? [a[0], a[1] + 0.4, a[2], a[1] + 0.4] : [a[0] + 0.4, a[1], a[0] + 0.4, a[3]], 42, 0, 3.6, 'lantern', (x, y) => Math.max(g, meshH(x, y, 8))); }
  }
  function tent(c, p, x, y, g, h) {
    const O = c.out.obj, P = (u, v, k) => { const q = at({ x: x - c.X0, y: y - c.Y0, ca: p.ca, sa: p.sa }, u, v); return [q[0], g + k, q[1]]; }, col = AWNING[h % 5], a = P(-2, -1.6, 0), b = P(2, -1.6, 0), d = P(2, 1.6, 0), e = P(-2, 1.6, 0), m = P(-2, 0, 1.7), n = P(2, 0, 1.7);
    O.tri(a, b, n, col); O.tri(a, n, m, col); O.tri(e, d, n, col); O.tri(e, n, m, col); O.tri(a, e, m, mix(col, [40, 40, 40], 0.3)); O.tri(b, d, n, mix(col, [40, 40, 40], 0.3));
  }
  // round things of a settlement: what they are follows from the place, their size and their colour on the map
  function round(c, p, [u, v, r, col], near, L) {
    const [x, y] = at(p, u, v), K = disc(p, u, v, r), kind = p.type === 'hl' ? p.kind : p.type, col3 = hex(col);
    if (col === '#8fc7ea' || kind === 'water') {      // pools, ponds, filter beds
      pad(c, disc(p, u, v, r + 0.8), kind === 'oasis' ? C.sand : C.concrete, 0.14); pad(c, K, WATER, 0.2, -1e9, KIND.WATER); return;
    }
    if (col === '#cfcfcf') { pad(c, K, C.lot, 0.14); pad(c, strip(p, u - r * 0.35, v, u + r * 0.35, v, 1), C.white, 0.18); for (const e of [-1, 1]) pad(c, strip(p, u + e * r * 0.35, v - r * 0.5, u + e * r * 0.35, v + r * 0.5, 1), C.white, 0.18); return; }      // helipad
    if (!owns(c, x, y)) { if (r > 6 && kind !== 'lighthouse') pad(c, K, col3, 0.13); return; }
    const g = drape(x, y, c.s, Math.min(r, 8)), S = (H, name) => solid(c, x, y, 1, 0, r * 0.85, r * 0.85, g - 1, g + H, name);
    if (kind === 'lighthouse') {
      for (let k = 0; k < 5; k++) drum(c, x, y, 5 - k * 0.5, 4.5 - k * 0.5, g - 1 + k * 5.4, g + 4.4 + k * 5.4, k % 2 ? C.red : C.white, null, 14);
      drum(c, x, y, 3.6, 3.6, g + 26, g + 26.6, C.dark, C.dark); drum(c, x, y, 1.9, 1.9, g + 26.6, g + 29.6, hex('#ffe9a0'), null, 10); drum(c, x, y, 2.3, 0, g + 29.6, g + 31.6, C.red, null, 10); solid(c, x, y, 1, 0, 4, 4, g - 1, g + 31, p.name || 'Lighthouse');
    } else if (col === '#7fae5a' || col === '#8fbf6a') { if (near) t.tree(c.out.obj, x - c.X0, y - c.Y0, g - 0.1, kind === 'oasis' ? 'palm' : 'fruit', SW.hash3(Math.round(x), Math.round(y), 3), 1); }
    else if (col === '#f4efe4') { drum(c, x, y, r, r, g - 0.5, g + 1.7, hex('#efe8d8'), null, 12); drum(c, x, y, r + 0.15, 0.5, g + 1.7, g + 3.1, hex('#dcd2bc'), C.dark, 12); S(3, 'Yurt'); }
    else if (col === '#e08a4a') { if (near) { drum(c, x, y, r * 0.5, r * 0.5, g, g + 0.3, C.steel, C.dark, 9); drum(c, x, y, 0.5, 0, g + 0.2, g + 1.3, hex('#f0862e'), null, 6); } }
    else if (col === '#a59a8a' || col === '#c9bfae') { drum(c, x, y, r, r * 0.12, g - 2, g + r * 0.55, col3, col3, 16); S(r * 0.2, kind === 'quarry' ? 'Stockpile' : 'Spoil heap'); }
    else if (col === '#d0453b' && kind === 'comms') { for (let k = 0; k < 8; k++) drum(c, x, y, 1.5 - k * 0.15, 1.35 - k * 0.15, g + k * 10, g + 10 + k * 10, k % 2 ? C.white : C.red, null, 4); S(80, 'Transmitter mast · 80 m'); }
    else if (col === '#d0453b' || col === '#2f6fb0' || (r <= 2 && col === '#b9b2a6')) { slab(c, x, y, 1, 0, 0.09, 0.09, g, g + 11, C.white); if (col !== '#b9b2a6') slab(c, x + 1.5, y, 1, 0, 1.5, 0.04, g + 8.8, g + 10.8, col3); }
    else if (col === '#ffffff') {                      // radomes and satellite dishes
      if (r > 7) { drum(c, x, y, r * 0.8, r, g - 1, g + r * 0.5, C.white, null, 14); domeAt(c, x, y, r, g + r * 0.5, r * 0.95, C.white); S(r * 1.4, 'Radome'); } else { drum(c, x, y, 0.8, 0.6, g, g + 4, C.steel); drum(c, x, y, 0.5, r, g + 4, g + 4 + r * 0.45, C.white, null, 14); S(5, 'Satellite dish'); }
    } else if (/^#(d3d0cb|d6d0c2)$/.test(col)) { const H = r * 3; drum(c, x, y, r, r, g - 1, g + H, hex('#cfccc6'), null, 12); drum(c, x, y, r, 0, g + H, g + H + r * 0.5, hex('#b9b6b0'), null, 12); S(H, kind === 'research' ? 'Fuel tank' : 'Silo'); }
    else pad(c, K, col3, 0.15);                        // viewing platforms, lawns
    if (kind === 'viewpoint' && near) for (let k = 0; k < 16; k++) { const a = k / 16 * TAU; slab(c, x + Math.cos(a) * r, y + Math.sin(a) * r, -Math.sin(a), Math.cos(a), r * 0.2, 0.05, G8(x, y, a, r) + 0.9, G8(x, y, a, r) + 1.05, C.wood); slab(c, x + Math.cos(a) * r, y + Math.sin(a) * r, 1, 0, 0.07, 0.07, G8(x, y, a, r) - 0.3, G8(x, y, a, r) + 1, C.wood); }
  }
  const G8 = (x, y, a, r) => meshH(x + Math.cos(a) * r, y + Math.sin(a) * r, 8);
  // ski lifts and conveyors: pylons, a cable, chairs
  function lift(c, p, u0, v0, u1, v1) {
    const L = Math.hypot(u1 - u0, v1 - v0), n = Math.max(1, Math.round(L / 45)), P = k => { const q = at(p, u0 + (u1 - u0) * k / n, v0 + (v1 - v0) * k / n); return [q[0], meshH(q[0], q[1], 8) + (L < 60 ? 4 : 9), q[1]]; };
    for (let k = 0; k <= n; k++) {
      const a = P(k); if (!owns(c, a[0], a[2])) continue;
      slab(c, a[0], a[2], 1, 0, 0.25, 0.25, a[1] - (L < 60 ? 5 : 10), a[1], C.steel); slab(c, a[0], a[2], p.ca, p.sa, 1.8, 0.15, a[1] - 0.15, a[1] + 0.15, C.steel);
      if (k < n) { const b = P(k + 1); for (const e of [-1.6, 1.6]) { const x = p.ca * e, y = p.sa * e; cable(c, [a[0] + x, a[1], a[2] + y], [b[0] + x, b[1], b[2] + y], L < 60 ? 0 : 0.8, C.dark, L < 60 ? 0.35 : 0.05); if (L >= 60) slab(c, (a[0] + b[0]) / 2 + x, (a[2] + b[2]) / 2 + y, p.ca, p.sa, 0.8, 0.3, (a[1] + b[1]) / 2 - 3.6, (a[1] + b[1]) / 2 - 2.6, C.red); } }
    }
  }
  // fishing boats out on their grounds
  function grounds(c, p) {
    if (c.s > 16 || !touches(c, p.x, p.y, p.rad)) return;
    const r = SW.rng(p.seed);
    for (let q = 0; q < 9; q++) { const a = r() * 6.28, d = Math.sqrt(r()) * 0.85, rot = r() * 6.28, [x, y] = at(p, Math.cos(a) * d * p.rad, Math.sin(a) * d * p.rad * 0.6); boat(c, x, y, p.ang + rot, 18, q * 37); }
  }

  // ---------------------------------------------------------------- stations outside the big yards; quays and boats on city rivers
  function station(c, st) {
    if (st.kind === 'main' || !touches(c, st.x, st.y, 130)) return;
    const P = world.rails[st.lines[0]].p; let k = 0, bd = 1e18;
    for (let q = 0; q < P.length / 2; q++) { const d = (P[q * 2] - st.x) ** 2 + (P[q * 2 + 1] - st.y) ** 2; if (d < bd) { bd = d; k = q; } }
    const q2 = Math.min(P.length / 2 - 1, k + 1), a = Math.atan2(P[q2 * 2 + 1] - P[q2 * 2 - 1], P[q2 * 2] - P[q2 * 2 - 2]), p = { x: st.x, y: st.y, ca: Math.cos(a), sa: Math.sin(a) }, town = st.kind === 'town', len = town ? 220 : 110;
    if (world.railDist(st.x, st.y) > 40) return;
    for (const sd of town ? [-1, 1] : [1]) for (let u = -len / 2; u < len / 2; u += 10) {
      const v = sd * 5, [x, y] = at(p, u + 5, v); if (!owns(c, x, y)) continue;
      const g = drape(x, y, c.s, 5);
      slab(c, x, y, p.ca, p.sa, 5, 2.4, g - 2, g + 1.35, C.concrete, hex('#c9c6c0')); slab(c, ...at(p, u + 5, sd * 2.8), p.ca, p.sa, 5, 0.15, g + 1.3, g + 1.4, C.yellow); c.out.surf.push(x, y, 5, g + 1.35);
      if (Math.abs(u + 5) < len * 0.28) { slab(c, ...at(p, u + 5, sd * 6.4), p.ca, p.sa, 0.12, 0.12, g, g + 4.6, C.steel); slab(c, x, y, p.ca, p.sa, 5, 2.3, g + 4.6, g + 4.85, hex('#7f8a90')); }
      else if ((u / 10 | 0) % 3 === 0) { slab(c, ...at(p, u + 5, sd * 6.8), p.ca, p.sa, 0.08, 0.08, g, g + 6, C.steel); slab(c, ...at(p, u + 5, sd * 6.2), p.ca, p.sa, 0.15, 0.7, g + 6, g + 6.15, C.white); }
    }
    house(c, p, [-12, 14, 12, town ? 28 : 22], town ? 2 : 1, st.name || 'Station', { group: 's', style: 3, gable: true });
  }
  function riverside(c, cities) {
    if (!cities.length) return;
    for (const r of world.riversInRect(c.X0 - 100, c.Y0 - 100, c.X0 + CS + 100, c.Y0 + CS + 100)) for (let s = 0; s < r.w.length - 1; s++) {
      if (r.w[s] < 25) continue;
      const ax = r.p[s * 2], ay = r.p[s * 2 + 1], bx = r.p[s * 2 + 2], by = r.p[s * 2 + 3], L = Math.hypot(bx - ax, by - ay); if (L < 1 || !touches(c, (ax + bx) / 2, (ay + by) / 2, L / 2 + r.w[s]) || !world.inCity((ax + bx) / 2, (ay + by) / 2, cities)) continue;
      const p = { x: ax, y: ay, ca: (bx - ax) / L, sa: (by - ay) / L }, hw = r.w[s] / 2, water = u => { let g = -1e9; for (let q = -3; q <= 3; q++) { const e = at(p, u, q / 3 * hw); g = Math.max(g, meshH(e[0], e[1], c.s)); } return g + 0.12; };
      // stone quays along both banks, a step above the water
      for (const sd of [-1, 1]) for (let u = 0; u < L; u += 8) {
        const e = Math.min(4, (L - u) / 2), [x, y] = at(p, u + e, sd * (hw + 1.6)); if (!owns(c, x, y) || world.onArterial(x, y)) continue;
        const g = Math.max(water(u + e) + 0.5, meshH(x, y, c.s) + 0.3); slab(c, x, y, p.ca, p.sa, e + 0.1, 1.6, Math.min(g - 1.5, meshH(x, y, c.s) - 1), g, hex('#a8a297'), hex('#cbc5b8')); c.out.surf.push(x, y, 4.5, g);
      }
      const h = SW.hash3(r.id, s, world.S + 3); if ((h & 3) !== 0) continue;
      const u = ((h >>> 4) & 255) / 255 * L, sd = (h >>> 12) & 1 ? 1 : -1, big = (h >>> 13) & 1, len = big ? 40 + (h >>> 14) % 40 : 12 + (h >>> 14) % 10, [x, y] = at(p, u, sd * (hw - 6)); if (!owns(c, x, y)) continue;
      const g = water(u), W = big ? 3.5 : 1.8;
      slab(c, x, y, p.ca, p.sa, len / 2, W, g - 1, g + 1.1, big ? hex('#5a4a3c') : C.white, C.wood); slab(c, ...at(p, u - len * (big ? 0.3 : 0.1), sd * (hw - 6)), p.ca, p.sa, len * 0.13, W * 0.75, g + 1.1, g + 3.4, C.white, C.glass);
      if (big) slab(c, ...at(p, u + len * 0.12, sd * (hw - 6)), p.ca, p.sa, len * 0.24, W * 0.7, g + 1.1, g + 1.9, hex('#8e7f6a')); solid(c, x, y, p.ca, p.sa, len / 2, W, g - 1, g + 2, big ? 'River barge' : 'Motor boat');
    }
  }

  // ---------------------------------------------------------------- grounds of city blocks, laid on the block's base
  // a rectangle [u0, v0, u1, v1] (or the ellipse in it) of the plan's frame laid on a base. floor(x, y) = the base's top there;
  // floor.base = the base whose drawn triangles the shape is cut to, null where the top is one plane
  function patch(c, p, a, col, floor, lift, ell = false, kind = 0) {
    const w = a[2] - a[0], h = a[3] - a[1], n = 28;
    return patchPoly(c, ell ? Array.from({ length: n }, (_, k) => at(p, (a[0] + a[2]) / 2 + Math.cos(k / n * TAU) * w / 2, (a[1] + a[3]) / 2 + Math.sin(k / n * TAU) * h / 2)) : rect(p, a), col, floor, lift, kind);
  }
  function patchPoly(c, K, col, floor, lift, kind = 0) {      // the same for any convex polygon in world coordinates
    let A = 0; for (let i = 1; i + 1 < K.length; i++) A += (K[i][0] - K[0][0]) * (K[i + 1][1] - K[0][1]) - (K[i + 1][0] - K[0][0]) * (K[i][1] - K[0][1]);
    if (A < 0) K = K.slice().reverse();
    const F = c.out.flat, fan = V => { for (let k = 1; k + 1 < V.length; k++) F.tri(V[0], V[k], V[k + 1], col, kind); }, B = floor.base;
    if (!B) { fan(K.map(([x, y]) => [x - c.X0, floor(x, y) + lift, y - c.Y0])); return; }
    let u0 = 1e9, v0 = 1e9, u1 = -1e9, v1 = -1e9; const q = [0, 0];
    for (const [x, y] of K) { B.unmap(x, y, q); u0 = Math.min(u0, q[0]); u1 = Math.max(u1, q[0]); v0 = Math.min(v0, q[1]); v1 = Math.max(v1, q[1]); }
    const E = edgesOf(K.map(([x, y]) => [x - c.X0, y - c.Y0])), G = m => [m[0] - c.X0, m[2] + lift, m[1] - c.Y0];
    for (let j = 0; j + 1 < B.V.length; j++) {
      if (B.V[j + 1] < v0 - 2 || B.V[j] > v1 + 2) continue;
      for (let i = 0; i + 1 < B.U.length; i++) {
        if (B.U[i + 1] < u0 - 2 || B.U[i] > u1 + 2) continue;
        const A = G(B.N[j][i]), D = G(B.N[j][i + 1]), H = G(B.N[j + 1][i + 1]), I = G(B.N[j + 1][i]);
        for (const T of [[A, D, H], [A, H, I]]) { const R = cutBy(T, E); if (R) fan(R); }
      }
    }
  }
  // flat surfaces: [colour, layer]
  const autos = createAutos({ box, at, patch, patchPoly, solid });
  const stadium = createStadiums({ box, at, patchPoly, carPark, solid, fence });
  const FLAT = Object.fromEntries(Object.entries({ grass: ['#8fbf6a', 0], turf: ['#6fb04e', 2], rough: ['#8ab864', 0], fair: ['#79b858', 1], putt: ['#5fae4c', 2], sand: ['#ead9a4', 3], dirt: ['#b98f64', 1], infield: ['#8fbf6a', 3], pad: ['#cfc9bd', 1], padTop: ['#cfc9bd', 3],
    gravel: ['#b9b4aa', 0], yard: ['#b9b4aa', 1], court: ['#c27a55', 3], savanna: ['#cdbb74', 1], enclos: ['#92bb6c', 1], rock: ['#a9a295', 1], plot0: ['#7da553', 1], plot1: ['#a58b58', 1], plot2: ['#6b9a4b', 1] }).map(([k, v]) => [k, [hex(v[0]), v[1]]]));
  function blockGrounds(out, X0, Y0, city, b, base) {
    const c = { out, X0, Y0, s: 8, all: true };
    const f = world.frame(city, b), p0 = world.rigid(f, 0, 0, [0, 0]), p = { x: p0[0], y: p0[1], ca: f.ux, sa: f.uy };
    const floor = (x, y) => base.top(x, y); floor.base = base.flat ? null : base;
    const [x0, y0, x1, y1] = b.B, w = x1 - x0, h = y1 - y0, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, lay = (a, col, l, ell, kind) => patch(c, p, a, col, floor, 0.05 + l * 0.04, ell, kind);
    const thing = (a, H, col, roof, lift0 = 0) => { const q = at(p, (a[0] + a[2]) / 2, (a[1] + a[3]) / 2), g = floor(q[0], q[1]); slab(c, q[0], q[1], p.ca, p.sa, (a[2] - a[0]) / 2, (a[3] - a[1]) / 2, g + lift0, g + H, col, roof); return [q[0], q[1], g]; };
    const lot = (a, lane = null) => carPark(c, p, a, floor, 0.09, lane), lineRect = (a, l, on = lay) => { for (const e of [[a[0], a[1], a[2], a[1] + 0.2], [a[0], a[3] - 0.2, a[2], a[3]], [a[0], a[1], a[0] + 0.2, a[3]], [a[2] - 0.2, a[1], a[2], a[3]]]) on(e, C.white, l); };
    const pitch = (a, on = lay) => { const lay = on; lay(a, hex('#5fa945'), 2); const m = (a[0] + a[2]) / 2, n = (a[1] + a[3]) / 2; lineRect([a[0] + 2, a[1] + 2, a[2] - 2, a[3] - 2], 3, lay); if (a[2] - a[0] > a[3] - a[1]) lay([m - 0.1, a[1] + 2, m + 0.1, a[3] - 2], C.white, 3); else lay([a[0] + 2, n - 0.1, a[2] - 2, n + 0.1], C.white, 3); };
    if (b.type === 'stadium') {      // see stadiums.js
      const S = world.stadiumPlan(city, b); if (!S) { if (w > 40 && h > 30) pitch([x0 + 6, y0 + 6, x1 - 6, y1 - 6]); return; }
      const nm = world.blockName(city, b); stadium(c, p, S, floor, nm, lay, pitch, lineRect);
      const q = at(p, S.cx, S.cy); out.sites = [...(out.sites || []), [q[0], q[1], S.a, `${nm} · ${S.label}, ${S.seats.toLocaleString()} seats`]];
      return;
    }
    if (b.type === 'parking') { lot([x0 + 2, y0 + 2, x1 - 2, y1 - 2]); return; }
    const facility = SW.FAC[b.type], list = world.buildings(city, b), ex = b.extra;
    if (ex && ex.auto) {      // a fuel station, showroom or charging station: see autos.js
      const nm = world.blockName(city, b), A = ex.auto, q = at(p, (A.site[0] + A.site[2]) / 2, (A.site[1] + A.site[3]) / 2);
      autos.draw(c, p, A, floor, nm); out.sites = [...(out.sites || []), [q[0], q[1], Math.max(A.site[2] - A.site[0], A.site[3] - A.site[1]) / 2, `${nm} · ${A.label}`]]; return;
    }
    if (facility && list.length) { const nm = String(world.blockName(city, b) || '').trim(), kind = facility.label; autos.nameBoard(c, p, list[0], floor, nm && nm !== kind ? nm.toLowerCase().includes(kind.toLowerCase()) ? [nm] : [nm, kind] : [kind], hex(facility.col)); }
    if (!ex) return;
    if (ex.field) pitch(ex.field);
    if (ex.platforms) {
      const [a0, b0, a1, b1] = ex.platforms, hz = a1 - a0 > b1 - b0, n = Math.max(2, Math.floor((hz ? b1 - b0 : a1 - a0) / 16));
      for (let q = 0; q < n; q++) { const m = hz ? b0 + (q + 0.5) * (b1 - b0) / n : a0 + (q + 0.5) * (a1 - a0) / n, R = (d0, d1) => hz ? [a0, m + d0, a1, m + d1] : [m + d0, b0, m + d1, b1]; thing(R(-3, 3), 1.1, C.concrete, hex('#c9c6c0')); thing(R(-2.4, 2.4), 5, hex('#7f8a90'), null, 4.75); lay(R(4.6, 6.4), C.dark, 1); }
    }
    for (const s of ex.stalls || []) { thing([s[0] + 0.4, s[1] + 0.4, s[2] - 0.4, s[3] - 1.2], 0.9, C.wood); for (const i of [0.1, 4.9]) for (const j of [0.1, 3.9]) thing([s[0] + i - 0.05, s[1] + j - 0.05, s[0] + i + 0.05, s[1] + j + 0.05], 2.4, C.wood); thing(s, 2.6, AWNING[s[4] % 6], null, 2.35); }
    for (const [key, ell, a0, b0, a1, b1] of ex.sh || []) {
      const a = [a0, b0, a1, b1], F = FLAT[key], W = a1 - a0, D = b1 - b0;
      if (F) { lay(a, F[0], F[1], !!ell); if (key === 'court') { lineRect([a0 + 1, b0 + 1, a1 - 1, b1 - 1], 4); } continue; }
      const q = at(p, (a0 + a1) / 2, (b0 + b1) / 2), g = floor(q[0], q[1]), r = Math.min(W, D) / 2, S = (H, name) => solid(c, q[0], q[1], p.ca, p.sa, W / 2, D / 2, g - 1, g + H, name);
      if (key === 'water' || key === 'pool') { lay([a0 - 0.8, b0 - 0.8, a1 + 0.8, b1 + 0.8], key === 'pool' ? C.white : C.sand, 3, !!ell); lay(a, key === 'pool' ? C.pool : WATER, 4, !!ell, KIND.WATER); }
      else if (/^(tank|sludge|aerate)/.test(key)) {      // basins of water and sewage works, a rim round the water
        if (key === 'sludge2') continue; const H = 1.6, col = key === 'tank' ? WATER : key === 'aerate' ? hex('#7f9f92') : hex('#8a8059');
        if (ell) drum(c, q[0], q[1], r, r, g - 0.5, g + H, C.concrete, col, 20); else { thing(a, H - 0.3, C.concrete, col); for (const e of [[a0, b0, a1, b0 + 0.4], [a0, b1 - 0.4, a1, b1], [a0, b0, a0 + 0.4, b1], [a1 - 0.4, b0, a1, b1]]) thing(e, H, C.concrete); } S(H, key === 'tank' ? 'Water basin' : 'Settling tank');
      } else if (key === 'canopy') { thing(a, 5.6, C.white, C.white, 4.9); for (const i of [0.2, 0.8]) for (const j of [0.25, 0.75]) thing([a0 + W * i - 0.25, b0 + D * j - 0.25, a0 + W * i + 0.25, b0 + D * j + 0.25], 5, C.steel); for (const i of [0.3, 0.5, 0.7]) thing([a0 + W * i - 0.9, (b0 + b1) / 2 - 0.5, a0 + W * i + 0.9, (b0 + b1) / 2 + 0.5], 1.9, C.red, C.white); }
      else if (key === 'mound' || key === 'mound2') { const H = Math.min(18, r * 0.3), O = c.out.obj, n = 22, up = key === 'mound2' ? Math.min(12, r * 0.4) : 0, P = (k, e, y) => { const z = at(p, (a0 + a1) / 2 + Math.cos(k / n * TAU) * W / 2 * e, (b0 + b1) / 2 + Math.sin(k / n * TAU) * D / 2 * e); return [z[0] - c.X0, g + y, z[1] - c.Y0]; }, col = hex(key === 'mound' ? '#a8966f' : '#94815c'); for (let k = 0; k < n; k++) { O.quad(P(k, 1, up - 1), P(k + 1, 1, up - 1), P(k + 1, 0.55, up + H * 0.8), P(k, 0.55, up + H * 0.8), col); O.tri(P(k, 0.55, up + H * 0.8), P(k + 1, 0.55, up + H * 0.8), P(0, 0, up + H), col); } S(H * 0.4, 'Heap'); }
      else if (key === 'dome') { drum(c, q[0], q[1], r, r, g - 0.5, g + 3, C.white, null, 16); domeAt(c, q[0], q[1], r, g + 3, r * 0.9, hex('#c9cbd6'), 16); S(3 + r * 0.6, 'Dome'); }
      else if (key === 'wheel') {                      // a big wheel standing upright
        const O = c.out.obj, R = r * 0.95, n = 20, hub = g + R + 3, P = (k, e, d) => { const z = at(p, (a0 + a1) / 2 + Math.cos(k / n * TAU) * R * e, (b0 + b1) / 2 + d); return [z[0], hub + Math.sin(k / n * TAU) * R * e, z[1]]; };
        for (const d of [-1.2, 1.2]) { for (let k = 0; k < n; k++) { cable(c, P(k, 1, d), P(k + 1, 1, d), 0, C.white, 0.16); if (k % 2) cable(c, P(k, 0, d), P(k, 1, d), 0, C.steel, 0.06); } for (const e of [-1, 1]) { const z = at(p, (a0 + a1) / 2 + e * R * 0.45, (b0 + b1) / 2 + d * 2); cable(c, [z[0], g, z[1]], P(0, 0, d), 0, C.steel, 0.35); } }
        for (let k = 0; k < n; k++) { const z = P(k, 1, 0); box(O, z[0] - c.X0, z[2] - c.Y0, p.ca, p.sa, 0.9, 0.9, z[1] - 2.4, z[1] - 0.4, BOXES[k % 5]); } S(3, 'Big wheel');
      } else if (key === 'coaster') { const n = 40, H = k => g + 4 + 9 * Math.abs(Math.sin(k / n * TAU * 1.5)) + 3 * Math.sin(k / n * TAU), P = k => { const z = at(p, (a0 + a1) / 2 + Math.cos(k / n * TAU) * W / 2.1, (b0 + b1) / 2 + Math.sin(k / n * TAU) * D / 2.1); return [z[0], H(k % n), z[1]]; }; for (let k = 0; k < n; k++) { cable(c, P(k), P(k + 1), 0, C.red, 0.45); const z = P(k); slab(c, z[0], z[2], 1, 0, 0.15, 0.15, g - 0.3, z[1], C.white); } }
      else if (key === 'ride') { if (ell && r > 5) { drum(c, q[0], q[1], r * 0.9, r * 0.9, g, g + 0.6, C.steel, C.white, 14); drum(c, q[0], q[1], 0.8, 0.8, g, g + 5, C.yellow); drum(c, q[0], q[1], r, 0, g + 4.5, g + 7, AWNING[Math.abs(a0 | 0) % 5], null, 14); S(5, 'Fairground ride'); } else { thing(a, 0.4, C.wood); thing([a0 + W * 0.1, b0 + D * 0.3, a0 + W * 0.4, b1 - D * 0.3], 2.6, C.yellow, C.red); thing([a0 + W * 0.7, b0 + D * 0.2, a0 + W * 0.75, b1 - D * 0.2], 2.2, C.red); } }
      else if (key.startsWith('bed')) lay(a, hex({ bed0: '#e58aa8', bed1: '#f0c84f', bed2: '#a97fd6' }[key]), 2, true);
      else { const [H, col, name] = { xfmr: [3.6, hex('#7b8578'), 'Transformer'], bus: [3.1, C.yellow, 'Bus'], shed: [2.3, C.wood, 'Shed'] }[key] || [2.6, BOXES[+key.slice(3) || 0], 'Skip']; thing(a, H, col, key === 'bus' ? C.white : null, key === 'bus' ? 0.4 : 0); S(H, name); }
    }
    if (ex.lines) for (const L of ex.lines) lineRect(L, 4);
    const park = ex.lot && world.carLot(city, b); if (park) lot(park.lot, park.lane);
    if (ex.fence) { const [a, d, e, i] = ex.fence; fence(c, p, ring(a, d, e, i), 2.4, null, C.fence, floor); }
    if (ex.wall) { const [a, d, e, i] = ex.wall; for (const z of [[a, d, e, d + 0.5], [a, i - 0.5, e, i], [a, d, a + 0.5, i], [e - 0.5, d, e, i]]) { const L = z[2] - z[0] > z[3] - z[1], n = Math.ceil((L ? z[2] - z[0] : z[3] - z[1]) / 12); for (let k = 0; k < n; k++) thing(L ? [z[0] + (z[2] - z[0]) * k / n, z[1], z[0] + (z[2] - z[0]) * (k + 1) / n, z[3]] : [z[0], z[1] + (z[3] - z[1]) * k / n, z[2], z[1] + (z[3] - z[1]) * (k + 1) / n], 5.5, C.concrete, null, -1); } }
  }

  // ---------------------------------------------------------------- what the chunk builder calls
  // the facilities, ports and settlements that touch a chunk; blocks(x, y): is this ground taken (no wild trees)?
  const inPort = (p, x, y) => { const dx = x - p.x, dy = y - p.y, v = -dx * p.sa + dy * p.ca; return Math.abs(dx * p.ca + dy * p.sa) <= p.w / 2 && v <= 30 && v >= -p.depth; };      // on its land side
  function around(X0, Y0) {
    const x1 = X0 + CS, y1 = Y0 + CS, sites = world.sitesInRect(X0 - 1500, Y0 - 1500, x1 + 1500, y1 + 1500), ports = world.portsInRect(X0 - 500, Y0 - 500, x1 + 500, y1 + 500);
    const all = world.placesInRect(X0 - 1200, Y0 - 1200, x1 + 1200, y1 + 1200), places = all.filter(p => GROUNDS(p) && Math.abs(p.x - X0 - CS / 2) < 1500 && Math.abs(p.y - Y0 - CS / 2) < 1500), fishing = all.filter(p => p.type === 'grounds');
    const groundAt = (x, y) => { for (const p of ports) if (inPort(p, x, y)) return C.apron; for (const s of sites) { if (!SITE_GROUND[s.type]) continue; const dx = x - s.x, dy = y - s.y; if (Math.abs(dx * s.ca + dy * s.sa) <= s.w / 2 && Math.abs(-dx * s.sa + dy * s.ca) <= s.h / 2) return SITE_GROUND[s.type]; } return null; };
    const inside = (p, e, m, x, y) => { const dx = x - p.x, dy = y - p.y, u = dx * p.ca + dy * p.sa, v = -dx * p.sa + dy * p.ca; return u > e[0] - m && u < e[2] + m && v > e[1] - m && v < e[3] + m; };
    const lots = [];                                   // the extent of each settlement, its beach and grounds included
    for (const p of places) {
      let L; try { L = world.placeLayout(p); } catch (e) { continue; }
      const e = L.ext.slice(0, 4);
      for (const a of [...L.X.sand, ...L.X.paved, ...L.X.lots, ...L.X.green, ...(L.X.fill || []), ...(L.X.pens || [])]) { e[0] = Math.min(e[0], a[0]); e[1] = Math.min(e[1], a[1]); e[2] = Math.max(e[2], a[2]); e[3] = Math.max(e[3], a[3]); }
      lots.push({ p, e });
    }
    const taken = (x, y) => sites.some(s => inside(s, s.type === 'hydro' ? [-s.w * 2.6 - 330, -s.h, s.w / 2, s.h] : [-s.w / 2, -s.h / 2, s.w / 2, s.h / 2], 5, x, y)) || ports.some(p => inside(p, [-p.w / 2, -p.depth, p.w / 2, p.reach], 5, x, y))
      || lots.some(l => inside(l.p, l.e, 4, x, y));
    return { sites, ports, places, lots, fishing, groundAt, taken };
  }
  function* build(out, X0, Y0, s, A, cities) {
    const c = { out, X0, Y0, s };
    for (const q of A.sites) { site(c, q); yield; }
    powerLines(c);
    for (const p of A.ports) { port(c, p); yield; }
    if (s <= 16) { for (const p of A.places) { place(c, p); yield; } for (const p of A.fishing) grounds(c, p); }
    if (s === 8) { for (const st of world.stationsInRect(X0 - 150, Y0 - 150, X0 + CS + 150, Y0 + CS + 150)) station(c, st); riverside(c, cities); }
  }
  return { around, build, blockGrounds, inPort, pad, patch, patchPoly, paintBay: autos.paintBay, isBay: autos.isBay };
}
