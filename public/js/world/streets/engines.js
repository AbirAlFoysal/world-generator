// Street engines: each one cuts the land between a city's main roads into blocks in its own way.
//
//   lanes       unplanned growth: crooked lanes meeting at odd angles, dead-end alleys, no two blocks alike
//   planned     a laid-out housing estate: long parallel streets, back-to-back plots, now and then turned a quarter
//   crescents   garden suburb: a loop road following the edge, crescents and closes round a green
//   boulevards  avenues meeting in a star, wedge-shaped and triangular blocks between them
//   closes      car suburb: a few winding collectors, and cul-de-sacs with a turning circle
//
// An engine gets one polygon (a street cell inside its main roads) and returns { blocks, circles, greens }.
// blocks: polygons up to the street centre lines; the class of an edge is { w: half width of that street, id: its number },
// sec its cross-section (../catalog/roads.js),
// ref: the way it runs, or mid: the point it goes round; w = 0 with no id for a line between neighbours that is not a street (tip: the street that stops where the line begins).
// A street class may carry bulb (radius of the turning circle at its end) and hub (the roundabout it starts from); inset() in
// geom.js shapes the blocks round both. circles: { x, y, r, kind: 'round' } the roundabouts.
// Pure functions of (polygon, random numbers).

import { rnd3 } from '../util/hash.js';
import { area, centroid, chord, cutPath, inside, isSimple, orientedBox, tidy } from './geom.js';

export const PARTY = { w: 0, id: -1 };       // a line between neighbours that is not a street

const lerp = (a, b, t) => a + (b - a) * t;

class Layout {
  // choose: (role, 0–1) => cross-section of a street
  constructor(r, choose) { this.r = r; this.choose = choose; this.blocks = []; this.circles = []; this.greens = []; this.ids = 0; }
  street(role, x, y, more) { const sec = this.choose(role, rnd3(Math.round(x), Math.round(y), 0x51d)); return { w: sec.half, id: ++this.ids, sec, ...more }; }
  // cut P by a street through (x, y) along (dx, dy).
  // o: { role (what kind of street), bend (sideways swing as a share of its length), smooth (a curve instead of kinks), dead (stops inside the land),
  //      bulb (radius of a turning circle where it stops), turn (the share of such ends that have one) }
  // Every street starts at another street. Where its far end would meet only a line between neighbours it stops short of it.
  cut(P, x, y, dx, dy, o) {
    const h = chord(P, x, y, dx, dy);
    if (!h) return null;
    const r = this.r, st = this.street(o.role, x, y, { ref: [dx, dy] }), street = q => P[q.i][2].w > 0 || P[q.i][2].main;
    let flip = r() < 0.5;
    const s0 = street(h[0]), s1 = street(h[1]);
    if (!s0 && !s1) return null;
    if (s0 !== s1) flip = !s0;
    const [A, B] = flip ? [h[1], h[0]] : h, L = Math.hypot(B.x - A.x, B.y - A.y);
    if (L < 8) return null;
    const ux = (B.x - A.x) / L, uy = (B.y - A.y) / L;
    if (s0 !== s1 && L < 70) return null;
    const dead = (o.dead || s0 !== s1) && L >= 70 ? Math.min(0.5 + r() * 0.28, 1 - 26 / L) : 0;
    // street ends already on the outline: keep clear of their turning circles
    const ends = [];
    P.forEach((v, i) => { const e = P[(i + P.length - 1) % P.length][2], f = v[2]; if (f.tip === e || e.tip === f) ends.push([v, (f.tip === e ? e : f)]); });
    const party = dead ? { ...PARTY, tip: st } : null;
    let sw = (r() - 0.5) * 2 * (o.bend || 0);
    for (let tries = 0; tries < 4; tries++, sw *= tries < 3 ? 0.4 : 0) {
      const mids = [], cls = [], n = tries === 3 ? (dead ? 2 : 1) : o.smooth ? Math.max(3, Math.min(9, Math.round(L / 28))) : sw || dead ? 3 : 1;
      const ts = []; for (let k = 1; k < n; k++) ts.push(o.smooth ? k / n : k / n + (r() - 0.5) * 0.14);
      if (dead) { let k = 0; for (let q = 1; q < ts.length; q++) if (Math.abs(ts[q] - dead) < Math.abs(ts[k] - dead)) k = q; ts[k] = dead; }
      let end = null;
      cls.push(st);
      for (const t of ts) {
        const s = (o.smooth ? Math.sin(Math.PI * t) : (1 - Math.abs(2 * t - 1)) + (r() - 0.5) * 0.7) * sw * L;
        const p = [A.x + ux * L * t - uy * s, A.y + uy * L * t + ux * s];
        mids.push(p);
        if (dead && t === dead) end = p;
        cls.push(end ? party : st);
      }
      const way = [[A.x, A.y], ...mids, [B.x, B.y]];
      if (ends.some(([v, q]) => way.some((p, k) => k && segDist(v[0], v[1], way[k - 1], p) < (q.bulb || q.w) + st.w + 7))) continue;
      const R = cutPath(P, A, B, mids, cls);
      if (!R) continue;
      if (end) {      // some have a turning circle, as large as there is room for; the others just stop, square across
        let room = 1e9; for (let i = 0; i < P.length; i++) room = Math.min(room, segDist(end[0], end[1], P[i], P[(i + 1) % P.length]) - P[i][2].w);
        const q = Math.min(o.bulb || 0, room - 7);
        if (q > st.w * 1.35 && rnd3(Math.round(end[0]), Math.round(end[1]), 0x7a21) < o.turn) st.bulb = q;
      }
      return R;
    }
    return null;
  }
}

// cut a polygon across its long side again and again until the pieces are blocks
function subdivide(L, P, o, lvl = 0) {
  const r = L.r, A = area(P), box = orientedBox(P);
  if (!box) return;
  const goal = lerp(o.min, o.max, r());
  if ((A < goal && box.a / box.b < (o.long || 2.8)) || A < o.min * 1.25 || box.b < o.thin || lvl > 14) { L.blocks.push(P); return; }
  const along = box.a / box.b > 1.3 || r() < 0.7;          // across the long side, mostly
  const ux = along ? box.ux : -box.uy, uy = along ? box.uy : box.ux, len = along ? box.a : box.b;
  for (let tries = 0; tries < 6; tries++) {
    const s = (0.5 + (r() - 0.5) * (tries < 3 ? o.uneven : 0.2) - 0.5) * len, a = Math.PI / 2 + (r() - 0.5) * 2 * (tries < 3 ? o.skew : 0.1);
    const co = Math.cos(a), si = Math.sin(a);
    const big = A > o.max * 6, last = A < o.max * 2.6;
    const R = L.cut(P, box.cx + ux * s, box.cy + uy * s, ux * co - uy * si, ux * si + uy * co,
      { role: big ? o.wide : o.role, bend: o.bend * (big ? 0.7 : 1), smooth: o.smooth, dead: last && r() < o.dead, bulb: o.bulb, turn: o.turn });
    if (!R || Math.min(area(R[0]), area(R[1])) < o.min * 0.45) continue;
    subdivide(L, R[0], o, lvl + 1); subdivide(L, R[1], o, lvl + 1);
    return;
  }
  L.blocks.push(P);
}

const ENGINES = {
  lanes(L, P, k) {
    subdivide(L, P, { min: 3000 * k, max: 8000 * k, role: 'lane', wide: 'wide', thin: 38, uneven: 0.42, skew: 0.42, bend: 0.13, dead: 0.3, smooth: false, bulb: 8, turn: 0.2 });
  },
  planned(L, P, k, o) {
    const r = L.r, box = orientedBox(P);
    if (!box) { L.blocks.push(P); return; }
    // a big sector is laid out in two or more parts, their streets at right angles to each other
    if (area(P) > 110000 && r() < 0.6) {
      const R = L.cut(P, box.cx + box.ux * box.a * (r() - 0.5) * 0.25, box.cy + box.uy * box.a * (r() - 0.5) * 0.25, -box.uy, box.ux, { role: 'cross' });
      if (R) { const t = r() < 0.5; ENGINES.rows(L, R[0], k, o, t); ENGINES.rows(L, R[1], k, o, !t); return; }
    }
    ENGINES.rows(L, P, k, o, r() < 0.7);
  },
  // parallel streets, two rows of plots between them, crossed by one or two wider ones
  rows(L, P, k, o, along) {
    const r = L.r, box = orientedBox(P);
    if (!box) { L.blocks.push(P); return; }
    const ux = along ? box.ux : -box.uy, uy = along ? box.uy : box.ux, a = along ? box.a : box.b, b = along ? box.b : box.a;
    const pitch = (o && o.pitch || 58 + r() * 16) * Math.sqrt(k), run = 130 + r() * 110;
    let parts = [P];
    const slice = (dx, dy, px, py, n, len, role, jit) => {
      for (let q = 1; q < n; q++) {
        const s = (q / n - 0.5) * len + (r() - 0.5) * jit, next = [];
        for (const Q of parts) {
          const R = inBand(Q, px, py, box.cx * px + box.cy * py + s) ? L.cut(Q, box.cx + px * s + dx * near(Q, dx, dy, box), box.cy + py * s + dy * near(Q, dx, dy, box), dx, dy, { role }) : null;
          if (R && Math.min(area(R[0]), area(R[1])) > 500) next.push(...R); else next.push(Q);
        }
        parts = next;
      }
    };
    slice(-uy, ux, ux, uy, Math.max(1, Math.round(a / run)), a, 'cross', 20);        // the crossing streets
    slice(ux, uy, -uy, ux, Math.max(1, Math.round(b / pitch)), b, 'plot', 0);       // the plot streets
    L.blocks.push(...parts);
  },
  crescents(L, P, k) {
    const r = L.r, box = orientedBox(P);
    // a curving avenue or two first; then each part is a loop with a green, or long streets swinging side by side
    let parts = [P];
    if (box && area(P) > 90000) for (let q = 0, n = r() < 0.25 ? 0 : r() < 0.7 ? 1 : 2; q < n; q++) {
      parts.sort((a, b) => area(b) - area(a));
      const Q = parts[0], c = centroid(Q), d = orientedBox(Q), a = (r() - 0.5) * 0.9 + (r() < 0.75 ? Math.PI / 2 : 0), co = Math.cos(a), si = Math.sin(a);
      const R = L.cut(Q, c[0] + (r() - 0.5) * d.a * 0.3, c[1] + (r() - 0.5) * d.b * 0.3, d.ux * co - d.uy * si, d.ux * si + d.uy * co, { role: 'wide', bend: 0.2, smooth: true });
      if (R && Math.min(area(R[0]), area(R[1])) > 22000) parts.splice(0, 1, ...R);
    }
    for (const Q of parts) {
      const inner = r() < 0.62 ? loop(L, Q, centroid(Q), (61 + r() * 12) * Math.sqrt(k)) : null;
      if (!inner) { subdivide(L, Q, { min: 7000 * k, max: 15500 * k, role: 'close', wide: 'wide', thin: 63, uneven: 0.2, skew: 0.14, bend: 0.13, dead: 0.16, smooth: true, bulb: 12, turn: 0.45, long: 4.2 }); continue; }
      const A = area(inner);
      if (A < 9000 * k) { (r() < 0.7 ? L.greens : L.blocks).push(inner); continue; }
      const n0 = L.blocks.length, C = centroid(inner);
      subdivide(L, inner, { min: 6000 * k, max: 12500 * k, role: 'close', wide: 'wide', thin: 57, uneven: 0.25, skew: 0.2, bend: 0.16, dead: 0.25, smooth: true, bulb: 12, turn: 0.45 });
      if (L.blocks.length - n0 > 2 && r() < 0.6) {      // the block nearest the middle is the green
        let bi = -1, bd = 1e30;
        for (let i = n0; i < L.blocks.length; i++) { const c = centroid(L.blocks[i]), e = Math.hypot(c[0] - C[0], c[1] - C[1]); if (e < bd) { bd = e; bi = i; } }
        L.greens.push(L.blocks.splice(bi, 1)[0]);
      }
    }
  },
  boulevards(L, P, k, o) {
    const r = L.r, C = centroid(P), box = orientedBox(P), wide = o && o.grand ? 'avenue' : 'cross';
    if (!box || area(P) < 30000) { ENGINES.lanes(L, P, k); return; }
    const O = [C[0] + (r() - 0.5) * box.a * 0.22, C[1] + (r() - 0.5) * box.b * 0.22];
    if (!inside(P, O[0], O[1])) { O[0] = C[0]; O[1] = C[1]; }
    // avenues aim at the corners of the cell, where the main roads cross, and at a few points between them
    const turn = P.map((p, i) => { const a = P[(i + P.length - 1) % P.length], b = P[(i + 1) % P.length]; let t = Math.atan2(b[1] - p[1], b[0] - p[0]) - Math.atan2(p[1] - a[1], p[0] - a[0]); while (t > Math.PI) t -= 2 * Math.PI; while (t < -Math.PI) t += 2 * Math.PI; return [t, i]; })
      .sort((a, b) => b[0] - a[0]).slice(0, 4).filter(t => t[0] > 0.5).map(t => Math.atan2(P[t[1]][1] - O[1], P[t[1]][0] - O[0]));
    const dirs = turn.filter(() => r() < 0.85).map(a => [a, wide]);
    for (let q = 0, n = 2 + Math.floor(r() * 2); q < n * 4 && dirs.length < 3 + n; q++) {
      const a = r() * Math.PI * 2 - Math.PI;
      if (dirs.every(d => Math.abs(Math.atan2(Math.sin(d[0] - a), Math.cos(d[0] - a))) > 0.65)) dirs.push([a, 'cross']);
    }
    const W = wedges(L, P, O, dirs);
    if (!W) { ENGINES.lanes(L, P, k); return; }
    if (r() < 0.6 || (o && o.grand)) {
      const hub = { x: O[0], y: O[1], r: 24 + r() * 12, kind: 'round' };
      L.circles.push(hub);
      for (const Q of W) Q[0][2].hub = hub;
    }
    for (const Q of W) subdivide(L, Q, { min: 4800 * k, max: 11500 * k, role: 'plot', wide: 'cross', thin: 48, uneven: 0.36, skew: 0.24, bend: 0.03, dead: 0.06, smooth: false, bulb: 11, turn: 0.35 });
  },
  closes(L, P, k) {
    subdivide(L, P, { min: 10000 * k, max: 23500 * k, role: 'close', wide: 'wide', thin: 71, uneven: 0.24, skew: 0.3, bend: 0.19, dead: 0.7, smooth: true, bulb: 14, turn: 0.5 });
  },
};

const inBand = (Q, px, py, s) => { let a = 1e30, b = -1e30; for (const [x, y] of Q) { const t = x * px + y * py; if (t < a) a = t; if (t > b) b = t; } return s > a + 12 && s < b - 12; };
const near = (Q, dx, dy, box) => { const c = centroid(Q); return (c[0] - box.cx) * dx + (c[1] - box.cy) * dy; };

// how far the outline is from O in direction a, and the class of the edge met
function reach(P, O, a) {
  const dx = Math.cos(a), dy = Math.sin(a);
  let best = null;
  for (let i = 0; i < P.length; i++) {
    const p = P[i], q = P[(i + 1) % P.length], ex = q[0] - p[0], ey = q[1] - p[1], den = dx * ey - dy * ex;
    if (Math.abs(den) < 1e-9) continue;
    const t = ((p[0] - O[0]) * ey - (p[1] - O[1]) * ex) / den, u = ((p[0] - O[0]) * dy - (p[1] - O[1]) * dx) / den;
    if (t > 0 && u >= -1e-9 && u <= 1 + 1e-9 && (!best || t < best.t)) best = { t, i, x: O[0] + dx * t, y: O[1] + dy * t, a, cls: p[2] };
  }
  return best;
}
const TAU = Math.PI * 2, ang = a => ((a % TAU) + TAU) % TAU;
// the outline from hit A to hit B (counter-clockwise), both ends included
function arc(P, A, B) {
  const out = [[A.x, A.y, P[A.i][2]]], n = P.length;
  if (A.i === B.i && ang(B.a - A.a) < Math.PI) { out.push([B.x, B.y, null]); return out; }
  for (let i = (A.i + 1) % n; ; i = (i + 1) % n) { out.push(P[i]); if (i === B.i) break; }
  out.push([B.x, B.y, null]);
  return out;
}
// P cut into wedges by streets from O outward: dirs = [[angle, role]]
function wedges(L, P, O, dirs) {
  if (dirs.length < 3) return null;
  const H = dirs.map(([a, w]) => { const h = reach(P, O, a); return h && { ...h, a: ang(a), st: L.street(w, O[0] + a * 100, O[1], { ref: [Math.cos(a), Math.sin(a)] }) }; });
  if (H.some(h => !h)) return null;
  H.sort((a, b) => a.a - b.a);
  const out = [];
  let sum = 0;
  for (let k = 0; k < H.length; k++) {
    const A = H[k], B = H[(k + 1) % H.length], W = arc(P, A, B);
    W[W.length - 1][2] = B.st;
    const Q = tidy([[O[0], O[1], A.st], ...W]);
    if (area(Q) < 1500 || !isSimple(Q)) return null;
    sum += area(Q); out.push(Q);
  }
  return Math.abs(sum - area(P)) < area(P) * 0.002 + 2 ? out : null;
}
// a loop road `band` metres inside the outline, its corners rounded: the blocks between are added, the inside is returned
function loop(L, P, C, band) {
  const r = L.r, N = 40, d = [];
  if (!inside(P, C[0], C[1])) return null;
  for (let k = 0; k < N; k++) { const h = reach(P, C, k / N * TAU); if (!h) return null; d.push(h.t); }
  // stay `band` clear of every part of the outline, then round it off
  let q = d.map((_, k) => {
    const a = k / N * TAU; let t = d[k] - band;
    const far = u => { const x = C[0] + Math.cos(a) * u, y = C[1] + Math.sin(a) * u; for (let i = 0; i < P.length; i++) if (segDist(x, y, P[i], P[(i + 1) % P.length]) < band) return false; return true; };
    while (t > 0 && !far(t)) t -= 6;
    return t;
  });
  if (Math.min(...q) < 45) return null;
  for (let pass = 0; pass < 3; pass++) q = q.map((v, k) => Math.min(v, (q[(k + N - 1) % N] + 2 * v + q[(k + 1) % N]) / 4 + 2));
  const st = L.street('wide', C[0], C[1], { mid: C }), inner = q.map((t, k) => [C[0] + Math.cos(k / N * TAU) * t, C[1] + Math.sin(k / N * TAU) * t, st]);
  if (!isSimple(inner) || area(inner) < 4000) return null;
  // connecting streets, at uneven distances
  const per = Math.sqrt(area(P)) * 4, n = Math.max(3, Math.min(7, Math.round(per / (230 + r() * 120)))), a0 = r() * TAU, H = [];
  for (let k = 0; k < n; k++) {
    const a = ang(a0 + (k + (r() - 0.5) * 0.45) / n * TAU), o = reach(P, C, a), i = reach(inner, C, a);
    if (!o || !i) return null;
    H.push({ a, o: { ...o, a }, i: { ...i, a }, st: L.street('close', o.x, o.y, { ref: [Math.cos(a), Math.sin(a)] }) });
  }
  H.sort((a, b) => a.a - b.a);
  const out = [];
  let sum = 0;
  for (let k = 0; k < n; k++) {
    const A = H[k], B = H[(k + 1) % n], O = arc(P, A.o, B.o), I = arc(inner, A.i, B.i).reverse();
    // A's street outward, the outer arc, B's street inward, back along the loop
    O[O.length - 1][2] = B.st;
    const back = I.map((p, j) => [p[0], p[1], j === I.length - 1 ? A.st : st]);
    const Q = tidy([...O, ...back]);
    if (area(Q) <= 0 || !isSimple(Q)) return null;
    sum += area(Q); out.push(Q);
  }
  if (Math.abs(sum + area(inner) - area(P)) > area(P) * 0.004 + 4) return null;
  L.blocks.push(...out);
  return inner;
}
export function segDist(x, y, a, b) {
  const ex = b[0] - a[0], ey = b[1] - a[1], l2 = ex * ex + ey * ey || 1;
  let t = ((x - a[0]) * ex + (y - a[1]) * ey) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
  return Math.hypot(x - a[0] - ex * t, y - a[1] - ey * t);
}

export const MODES = ['lanes', 'planned', 'crescents', 'boulevards', 'closes'];
// choose: (role, 0–1) => the cross-section of a street; k: size of the blocks (1 = usual), o: { grand } avenues for a capital's centre
export function layStreets(P, mode, r, choose, k = 1, o = null) {
  const L = new Layout(r, choose);
  if (area(P) < 3000) L.blocks.push(P); else ENGINES[mode](L, P, k, o);
  return L;
}
