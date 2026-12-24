// Stadiums: which kind stands where, the stands round the field, the ways in, and the grounds outside.
// layoutStadium() is pure arithmetic on a rectangle, so it can be tested and ported alone. Mixed into World (see ../World.js): `this` is the World instance.
//
// The stands are a ring of short segments round the field. A segment knows its two inner points and the outward normals there, so the point
// d metres behind the front row is p + n * d. Each has a depth (0 = open side) and may carry a way in through the stand:
//   car      wide enough to drive onto the field, from the ring road       ped   lettered gates for the public       players   the tunnel from the main stand

import { U } from '../catalog/buildings.js';
import { CLUBS, STADIUMS, STADIUM_KEYS } from '../catalog/stadiums.js';
import { hash3, rng } from '../util/hash.js';
import { clamp } from '../util/math.js';

export const ROW = 1.7, SEAT = 0.5;      // two rows of seats per step of the stand, the width of a seat (m)
const ROAD = 7, GATE_H = 3.2, TUNNEL_H = 5.2;
const COMPASS = ['main', 'right-hand', 'far', 'left-hand'];

// the height of the seats: step k of a stand `n` steps deep in all, `cut` = the step where an upper tier begins (or n)
export function stepHeight(k, cut) { return 1.2 + 0.62 * Math.min(k, cut) + (k >= cut ? 2.6 + 0.95 * (k - cut) : 0); }

// o = { seed, pop, kinds: { key: weight }, kind, ok(x0, y0, x1, y1) } -> the plan, or null where nothing fits. B = [x0, y0, x1, y1]
export function layoutStadium(B, o) {
  const R = rng(o.seed), W = B[2] - B[0], D = B[3] - B[1], cx = (B[0] + B[2]) / 2, ok = o.ok || (() => true), r5 = [R(), R(), R(), R(), R(), R()];
  // ---- the kind: what fits on the plot, by the taste of the country
  const need = (S, T) => [2 * (S.a + T + 8 + ROAD) + 8, 2 * (S.b + T + 8 + ROAD) + 16];
  const fit = STADIUM_KEYS.filter(k => (!o.kind || k === o.kind) && need(STADIUMS[k], STADIUMS[k].depth[0]).every((v, i) => v <= [W, D][i]));
  if (!fit.length) return null;
  let sum = 0; const wt = k => STADIUMS[k].w * ((o.kinds && o.kinds[k]) || 1); for (const k of fit) sum += wt(k);
  let pick = r5[0] * sum, kind = fit[fit.length - 1]; for (const k of fit) if ((pick -= wt(k)) < 0) { kind = k; break; }
  const S = STADIUMS[kind], form = S.forms[Math.floor(r5[1] * S.forms.length)], { a, b } = S, club = CLUBS[Math.floor(r5[2] * CLUBS.length)];
  // ---- how big: a great city's ground is deeper, as far as the plot allows
  const size = clamp(0.25 + Math.log10(Math.max(1e5, o.pop || 1e6) / 1e5) * 0.3 + (r5[3] - 0.5) * 0.6, 0, 1);
  const Tmax = Math.min(S.depth[0] + (S.depth[1] - S.depth[0]) * size, W / 2 - a - 8 - ROAD - 4, D / 2 - b - 8 - ROAD - 8), steps = Math.max(4, Math.floor(Tmax / ROW)), T = steps * ROW, cut = steps >= 14 ? Math.round(steps * 0.45) : steps;
  const apron = clamp(Math.min(W / 2 - a - T, (D / 2 - b - T) * 0.8) - ROAD - 4, 8, 22), cy = (B[1] + B[3]) / 2 + Math.max(0, Math.min(D * 0.06, D / 2 - b - T - apron - ROAD - 5));
  const corner = Array.isArray(form.r) ? form.r : [form.r, form.r, form.r, form.r];
  // ---- the ways in, by side: [middle along the side, width, kind]
  const cars = R() < S.wide, wide = Math.round((9 + R() * 4) * 2) / 2, half = [a, b, a, b], flat = s => { const h = half[s], [c0, c1] = [[0, 1], [1, 2], [2, 3], [3, 0]][s].map(c => corner[c]); return s === 0 || s === 1 ? [-h + c0, h - c1] : [-h + c1, h - c0]; }, ways = [[], [], [], []];
  const room = (s, u, w) => { const [f0, f1] = flat(s); return u - w / 2 >= f0 && u + w / 2 <= f1 && !ways[s].some(q => Math.abs(q.u - u) < (q.w + w) / 2 + 3); };
  const way = (s, u, w, k) => { if (!room(s, u, w)) return false; ways[s].push({ u, w, kind: k, h: k === 'car' ? TUNNEL_H : GATE_H }); return true; };
  way(0, 0, 4, 'players');
  if (cars) {      // the wide entrance: at an open end if there is one, else beside the main stand
    const ends = [1, 3].filter(s => flat(s)[1] - flat(s)[0] > wide + 2), s = ends.length ? ends[Math.floor(R() * ends.length)] : 0, e = R() < 0.5 ? -1 : 1;
    const far = flat(0)[1] - wide / 2 - 1;
    if (!(s && way(s, 0, wide, 'car'))) { if (!way(0, e * far, wide, 'car')) way(0, -e * far, wide, 'car'); }
    if (kind === 'speedway' || R() < 0.4) way(2, -e * far, wide, 'car');
  }
  for (let s = 0; s < 4; s++) if (form.sides[s] > 0) { const [f0, f1] = flat(s), L = f1 - f0, n = Math.max(1, Math.round(L / 34)); for (let k = 0; k < n; k++) way(s, f0 + L * (k + 0.5) / n + (s === 0 && n % 2 ? L * 0.22 : 0), 4, 'ped'); }
  // ---- the ring
  const segs = [], put = (x0, y0, m0, x1, y1, m1, side, k, w) => segs.push({ x0, y0, nx0: m0[0], ny0: m0[1], x1, y1, nx1: m1[0], ny1: m1[1], side, n: Math.round(steps * k), way: w || null });
  const N = [[0, -1], [1, 0], [0, 1], [-1, 0]], P = (s, u) => s === 0 ? [u, -b] : s === 1 ? [a, u] : s === 2 ? [u, b] : [-a, u];
  for (let s = 0; s < 4; s++) {
    const [f0, f1] = flat(s), stops = [f0]; const Q = ways[s].slice().sort((p, q) => p.u - q.u), list = [];
    const plain = (u0, u1) => { const L = u1 - u0; if (L < 0.05) return; const n = Math.max(1, Math.round(L / 9)); for (let k = 0; k < n; k++) list.push([u0 + L * k / n, u0 + L * (k + 1) / n, null]); };
    let at = f0; for (const q of Q) { plain(at, q.u - q.w / 2); list.push([q.u - q.w / 2, q.u + q.w / 2, q]); at = q.u + q.w / 2; } plain(at, f1); void stops;
    if (s > 1) { list.reverse(); for (const l of list) [l[0], l[1]] = [l[1], l[0]]; }      // always the same way round
    for (const [u0, u1, q] of list) { const p = P(s, u0), e = P(s, u1); put(p[0], p[1], N[s], e[0], e[1], N[s], s, form.sides[s], q); }
    const c = (s + 1) % 4, r = corner[c], [sx, sy] = [[-1, -1], [1, -1], [1, 1], [-1, 1]][c], mx = sx * (a - r), my = sy * (b - r), t0 = -Math.PI / 2 + s * Math.PI / 2, n = Math.max(4, Math.round((r + T * 0.5) * Math.PI / 2 / 9));
    for (let k = 0; k < n; k++) { const A = t0 + k / n * Math.PI / 2, E = t0 + (k + 1) / n * Math.PI / 2, p = [Math.cos(A), Math.sin(A)], e = [Math.cos(E), Math.sin(E)]; put(mx + p[0] * r, my + p[1] * r, p, mx + e[0] * r, my + e[1] * r, e, 4 + c, form.corners[c]); }
  }
  // ---- names of the gates, seats, the roof
  let letter = 0; const gates = [];
  for (const g of segs) {
    const L = Math.hypot(g.x1 - g.x0, g.y1 - g.y0), L2 = Math.hypot(g.x1 + g.nx1 * g.n * ROW - g.x0 - g.nx0 * g.n * ROW, g.y1 + g.ny1 * g.n * ROW - g.y0 - g.ny0 * g.n * ROW), low = g.way ? Math.min(g.n, Array.from({ length: g.n }, (_, k) => k).filter(k => stepHeight(k, cut) < g.way.h + 0.5).length) : 0;
    g.from = low;                                                                    // the steps below run into the way in
    g.seats = Math.round((g.n - low) * 2 * (L + L2) / 2 / SEAT * 0.86);
    const on = form.roof === 'all' || (form.roof === 'sides' && (g.side === 0 || g.side === 2)) || (form.roof === 'main' && (g.side === 0 || (kind === 'baseball' && (g.side === 3 || g.side === 4)))) || (form.roof === 'back' && g.n * ROW > 14);
    g.roof = on && g.n >= 5 ? (form.roof === 'back' ? 0.62 : 0.28) : 0;                       // how far forward it reaches, as a part of the depth
    if (g.way) { const w = g.way; w.name = w.kind === 'ped' ? 'Gate ' + 'ABCDEFGHJKLMNPQRSTUVWXYZ'[letter++ % 24] : w.kind === 'car' ? 'Vehicle entrance' : 'Players’ tunnel'; w.side = g.side; gates.push(w); }
  }
  const seats = segs.reduce((s, g) => s + g.seats, 0), top = steps ? stepHeight(steps - 1, cut) : 2;
  const stands = [0, 1, 2, 3].map(s => ({ side: s, name: COMPASS[s] + ' stand', seats: segs.reduce((q, g) => q + (g.side === s ? g.seats : 0), 0), roof: segs.some(g => g.side === s && g.roof) })).filter(s => s.seats);
  const field = S.field(R, club);
  // ---- outside: apron, ring road, the avenue from the gate, a drive to every wide entrance
  const dr = T + apron, X = a + dr + ROAD, Y = b + dr + ROAD, roads = [[cx, B[1] + 0.5, cx, cy - b - dr - 1, 8]];
  for (const g of segs) if (g.way && g.way.kind === 'car') { const mx = (g.x0 + g.x1) / 2, my = (g.y0 + g.y1) / 2; roads.push([cx + mx + g.nx0 * g.n * ROW, cy + my + g.ny0 * g.n * ROW, cx + mx + g.nx0 * (dr + 1), cy + my + g.ny0 * (dr + 1), g.way.w]); }
  // ---- buildings: [x0, y0, x1, y1, use, floors, front]
  const buildings = [], build = (x0, y0, x1, y1, use, fl, front) => { if (x0 < B[0] + 1 || y0 < B[1] + 1 || x1 > B[2] - 1 || y1 > B[3] - 1 || !ok(x0, y0, x1, y1) || buildings.some(q => q[0] < x1 + 1 && x0 < q[2] + 1 && q[1] < y1 + 1 && y0 < q[3] + 1)) return false; buildings.push([x0, y0, x1, y1, use, fl, front]); return true; };
  const front = Math.min(...ways[0].filter(q => q.kind === 'car').map(q => Math.abs(q.u) - q.w / 2 - 3), 38, flat(0)[1] - 2), fy = cy - b - segs.find(g => g.side === 0).n * ROW, md = Math.min(apron - 3.5, 16);
  if (front > 5 && md > 4) build(cx - front, fy - md, cx + front, fy - 0.3, U.ST_MAIN, clamp(Math.round(top / 4.6), 2, 5), 0);
  // ---- the rest of the plot: rectangles round the ring road, filled by what is wanted there
  const lots = [], pitches = [], courts = [], greens = [], m = 5;
  const parkIn = (x0, y0, x1, y1, most) => {      // rows of parking with a lane of grass between them
    const n = Math.min(most, Math.floor((y1 - y0 + 5) / 22)); let any = 0;
    for (let k = 0; k < n; k++) { const L = [x0, y0 + k * 22, x1, y0 + k * 22 + 17]; if (x1 - x0 > 16 && ok(...L)) { lots.push(L); any = k + 1; } } return y0 + any * 22;
  };
  const pitchIn = (x0, y0, x1, y1) => {      // training pitches, or courts for a tennis club
    const w = x1 - x0, h = y1 - y0;
    if (kind === 'tennis') { const nx = Math.floor((w + 4) / 40), ny = Math.min(4, Math.floor((h + 4) / 22)); for (let j = 0; j < ny; j++) for (let i = 0; i < Math.min(nx, 6); i++) { const L = [x0 + i * 40, y0 + j * 22, x0 + i * 40 + 36, y0 + j * 22 + 18]; if (ok(...L)) courts.push(L); } return; }
    const along = w >= h, [pl, pw] = [96, 60], nx = Math.floor((w + 8) / ((along ? pl : pw) + 8)), ny = Math.floor((h + 8) / ((along ? pw : pl) + 8));
    if (nx && ny) { const lw = (along ? pl : pw), lh = (along ? pw : pl), gx = (w - Math.min(nx, 3) * lw) / (Math.min(nx, 3) + 1); for (let i = 0; i < Math.min(nx, 3); i++) { const px = x0 + gx + i * (lw + gx), L = [px, y0 + (h - lh) / 2, px + lw, y0 + (h + lh) / 2]; if (ok(...L)) pitches.push(L); } }
    else if (w > 34 && h > 20) { const L = [x0 + (w - 32) / 2, y0 + (h - 18) / 2, x0 + (w + 32) / 2, y0 + (h + 18) / 2]; if (ok(...L)) courts.push(L); }
  };
  const x0 = B[0] + m, x1 = B[2] - m, y0 = B[1] + m, y1 = B[3] - m, yf = cy - Y - m, yb = cy + Y + m, xl = cx - X - m, xr = cx + X + m;
  build(cx - 17, y0 + 3, cx - 7, y0 + 8.5, U.ST_TICKET, 1, 1); build(cx + 7, y0 + 3, cx + 17, y0 + 8.5, U.ST_TICKET, 1, 3);
  const yp = y0 + 13, deep = yf - yp;
  if (deep > 16) { build(cx + 9, yf - 16, cx + 35, yf - 2, U.ST_SHOP, 2, 0); const yl = deep > 40 ? yf - 20 : yf; parkIn(x0, yp, cx - 9, yf, 7); parkIn(deep > 40 ? cx + 9 : cx + 38, yp, x1, deep > 40 ? yl : yf, 7); }
  const back = y1 - yb;
  if (back > 18) {
    const st = Math.min(30, x1 - x0); build(x0 + 2, y1 - 13, x0 + st, y1 - 1, U.ST_TRAIN, 2, 0); build(x1 - 20, y1 - 12, x1 - 2, y1 - 1, kind === 'speedway' ? U.ST_GARAGE : U.ST_STORE, 1, 0);
    if (back > 80 || (kind === 'tennis' && back > 40)) pitchIn(x0 + (kind === 'tennis' ? 0 : 6), yb, x1 - 6, y1 - 15); else if (back > 36) parkIn(x0, yb, x1, y1 - 15, 3);
  }
  for (const [u0, u1] of [[x0, xl], [xr, x1]]) { const w = u1 - u0, v0 = Math.max(yf, y0), v1 = Math.min(yb, back > 18 ? yb : y1); if (w > 66 || (kind === 'tennis' && w > 38)) pitchIn(u0, v0 + 4, u1, v1 - 4); else if (w > 17) parkIn(u0, v0 + 4, u1, v1 - 4, 12); }
  // ---- lights, screens, flags
  const masts = []; if (form.masts || (form.roof === 'none')) { const e = 0.72, q = apron * 0.45 + T; for (const c of [0, 1, 2, 3]) { const [sx, sy] = [[-1, -1], [1, -1], [1, 1], [-1, 1]][c], r = corner[c], k = Math.SQRT1_2 * (r + q); masts.push([cx + sx * (a - r + k), cy + sy * (b - r + k), sx * -e, sy * -e]); } }
  const screens = kind === 'baseball' ? [[46, 46, -1, -1]] : [[a, 0, -1, 0], [-a, 0, 1, 0]].slice(0, r5[4] < 0.5 ? 1 : 2).map(q => r5[5] < 0.5 ? q : [-q[0], q[1], -q[2], q[3]]);
  return { kind, label: S.label, sport: S.sport, word: S.word, size: S.size, form: form.name, rows: steps * 2, club, cx, cy, a, b, corner, T, steps, cut, top, apron, road: ROAD, dr, X, Y, segs, gates, seats, stands, field, roads, buildings, lots, pitches, courts, greens, masts, screens,
    wide: cars && gates.some(g => g.kind === 'car') ? wide : 0, roof: form.roof };
}

export class StadiumsMixin {
  // the plan of a stadium block, in the block's own axes; null where the plot is too small for any
  stadiumPlan(c, blk, fits) {
    if (blk.stadium !== undefined) return blk.stadium;
    if (!fits) { this.buildings(c, blk); if (blk.stadium !== undefined) return blk.stadium; }
    const kinds = {}; for (const k of STADIUM_KEYS) kinds[k] = 0.35 + 2.2 * (hash3(k.length * 131 + k.charCodeAt(0) * 7 + k.charCodeAt(1), c.country, this.S + 0x57ad) / 4294967296) ** 2;      // every country has its favourite sports
    return (blk.stadium = layoutStadium(blk.B, { seed: hash3(blk.seed, 0x57ad, 1), pop: c.pop, kinds, ok: fits }));
  }
}
