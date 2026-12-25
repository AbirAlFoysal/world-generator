// Motorway turnarounds (../world/catalog/road-turns.js): slip roads on embankments, two raised roundabouts and the bridge between them,
// and the signs that announce every place to turn round.
// Part of the chunk builder: every piece belongs to the chunk its middle lies in, all heights come from the 8 m terrain, so chunks agree.

import { CS, SW, hex } from './config.js';
import { textBars, textCells } from './glyphs.js';

const ROAD = hex('#555960'), LINE = hex('#e8e8e4'), GRASS = hex('#86a866'), CONCRETE = hex('#b4b0a8'), RAIL = hex('#c9cbcc'), BLUE = hex('#1f5fae'), STEEL = hex('#8f969d'), KERB = hex('#c9c5bb');

// the height of the ramp or bridge at (x, y) for someone at height `from`, or -1e9: it carries only those who come up on it, not
// those who drive below. O = [x, y, radius, height, ...]
export function overAt(O, x, y, from) {
  let best = 1e9, h = -1e9;
  for (let k = 0; k < O.length; k += 4) { const dx = O[k] - x, dy = O[k + 1] - y, d = dx * dx + dy * dy; if (d < O[k + 2] * O[k + 2] && d < best && O[k + 3] < from + 1.6) { best = d; h = O[k + 3]; } }
  return h;
}
export function createTurnarounds({ meshH, drape, box, occMark, ground }) {
  const ahead = { turnaround: 275, crossover: 95 };
  // a road surface along points [x, y, height]: a wide on the left hand (normal -ty, tx), b wide on the other; slope: embankment down to the ground
  function sweep(out, X0, Y0, P, a, b, o) {
    const n = P.length, N = P.map((p, k) => { const q = o.ring ? P[(k - 1 + n - 1) % (n - 1)] : P[Math.max(0, k - 1)], r = o.ring ? P[(k + 1) % (n - 1)] : P[Math.min(n - 1, k + 1)], dx = r[0] - q[0], dy = r[1] - q[1], l = Math.hypot(dx, dy) || 1; return [-dy / l, dx / l]; });
    const at = (k, d, up = 0) => [P[k][0] + N[k][0] * d - X0, P[k][2] + up, P[k][1] + N[k][1] * d - Y0], F = out.flat, O = out.obj;
    const foot = (k, sg, w) => { const rise = Math.max(0.3, P[k][2] - meshH(P[k][0] + N[k][0] * sg * w, P[k][1] + N[k][1] * sg * w, 8)), d = sg * (w + 0.4 + rise * 1.5), x = P[k][0] + N[k][0] * d, y = P[k][1] + N[k][1] * d; return [x - X0, meshH(x, y, 8) - 0.3, y - Y0]; };
    for (let k = 0; k + 1 < n; k++) {
      const mx = (P[k][0] + P[k + 1][0]) / 2, my = (P[k][1] + P[k + 1][1]) / 2; if (mx < X0 || my < Y0 || mx >= X0 + CS || my >= Y0 + CS) continue;
      F.quad(at(k, a), at(k + 1, a), at(k + 1, -b), at(k, -b), o.col || ROAD);
      for (const d of o.lines || []) F.quad(at(k, d + 0.08, 0.025), at(k + 1, d + 0.08, 0.025), at(k + 1, d - 0.08, 0.025), at(k, d - 0.08, 0.025), LINE);
      const earth = o.slope ? ground(mx, my, [], null).c : null;      // embankments look like the land around
      if (o.slope && o.slope !== 'right') F.quad(foot(k, 1, a), foot(k + 1, 1, a), at(k + 1, a), at(k, a), earth);
      if (o.slope) F.quad(at(k, -b), at(k + 1, -b), foot(k + 1, -1, b), foot(k, -1, b), earth);
      const l = Math.hypot(P[k + 1][0] - P[k][0], P[k + 1][1] - P[k][1]) || 1, ux = (P[k + 1][0] - P[k][0]) / l, uy = (P[k + 1][1] - P[k][1]) / l, h = (P[k][2] + P[k + 1][2]) / 2, over = h - meshH(mx, my, 8);
      if (o.rails && over > 1.5) for (const e of [a - 0.15, -b + 0.15]) { const H = o.wall || 0.75, c = o.wall ? CONCRETE : RAIL, q = (i, d, up) => at(i, e + d, up); O.quad(q(k, 0.08, 0), q(k + 1, 0.08, 0), q(k + 1, 0.08, H), q(k, 0.08, H), c); O.quad(q(k + 1, -0.08, 0), q(k, -0.08, 0), q(k, -0.08, H), q(k + 1, -0.08, H), c); O.quad(q(k, 0.08, H), q(k + 1, 0.08, H), q(k + 1, -0.08, H), q(k, -0.08, H), c); }
      if (o.block && over > 1.8) out.blds.push({ x: mx, y: my, ux, uy, ha: l / 2, hc: Math.min(a, b), y0: h - over - 1, y1: h - 0.6, label: 'Embankment' });
    }
  }
  function sign(out, X0, Y0, t, e, dist) {
    const [x, y, ux, uy] = t.at(-dist * e, (t.hw + 3.4) * e); if (x < X0 || y < Y0 || x >= X0 + CS || y >= Y0 + CS) return;
    const O = out.obj, g = meshH(x, y, 8), fx = ux * e, fy = uy * e, rx = -fy, ry = fx, X = x - X0, Z = y - Y0, words = ['U-TURN', `${Math.round((dist - (t.shape ? 200 : 15)) / 10) * 10} M`];
    for (const q of [-1.2, 1.2]) box(O, X + rx * q, Z + ry * q, fx, fy, 0.06, 0.06, g - 0.4, g + 4, STEEL);
    box(O, X - fx * 0.1, Z - fy * 0.1, fx, fy, 0.05, 1.8, g + 2.1, g + 4.1, BLUE);
    words.forEach((w, k) => { const c = Math.min(0.09, 3.1 / textCells(w)), W = textCells(w) * c, y0 = g + (k ? 2.3 : 3.2); for (const [a, b, d, f] of textBars(w)) { const m = (a + d) / 2 * c - W / 2; box(O, X - fx * 0.17 + rx * m, Z - fy * 0.17 + ry * m, fx, fy, 0.02, (d - a) / 2 * c, y0 + b * c, y0 + f * c, LINE); } });
    out.blds.push({ x, y, ux: fx, uy: fy, ha: 0.2, hc: 1.8, y0: g - 0.4, y1: g + 4.1, label: `${t.label} ahead` });
  }
  function build(out, X0, Y0, s, t) {
    const { X, ramps, deck } = t.shape; let g0 = -1e9; for (let q = -4; q <= 4; q++) { const p = t.at(0, t.hw * q / 4); g0 = Math.max(g0, meshH(p[0], p[1], 8)); }
    const top = g0 + 0.3 + SW.RISE, over = (x, y, r, h) => { if (x > X0 - 8 && y > Y0 - 8 && x < X0 + CS + 8 && y < Y0 + CS + 8) out.over.push(x, y, r, h); }, line = L => L.map(([a, b, h]) => { const p = t.at(a, b), g = drape(p[0], p[1], 8, SW.RAMP) + 0.36; return [p[0], p[1], g + (top - g) * h]; });
    const path = (P, r) => P.forEach((p, k) => { over(p[0], p[1], r, p[2]); const q = P[k + 1]; if (q) for (const f of [1 / 3, 2 / 3]) over(p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f, r, p[2] + (q[2] - p[2]) * f); });
    for (const R of ramps) {
      const P = line(R); sweep(out, X0, Y0, P, SW.RAMP, SW.RAMP, { slope: 'both', lines: [SW.RAMP - 0.45, 0.45 - SW.RAMP], rails: true, block: true }); path(P, SW.RAMP + 1);
      for (const p of P) occMark(out.occ, X0, Y0, p[0], p[1], 5 + (p[2] - meshH(p[0], p[1], 8)) * 1.6);
    }
    for (const e of [-1, 1]) {
      const c = t.at(0, X * e), mid = (SW.ROUND + SW.ISLAND) / 2, w = (SW.ROUND - SW.ISLAND) / 2, ring = r => Array.from({ length: 33 }, (_, k) => [c[0] + Math.cos(k / 16 * Math.PI) * r, c[1] + Math.sin(k / 16 * Math.PI) * r, top]);
      sweep(out, X0, Y0, ring(mid), w, w, { slope: 'right', lines: [w - 0.4], ring: true });
      sweep(out, X0, Y0, ring(SW.ISLAND / 2).map(p => [p[0], p[1], p[2] + 0.25]), SW.ISLAND / 2, SW.ISLAND / 2, { col: GRASS, ring: true });
      sweep(out, X0, Y0, ring(SW.ISLAND).map(p => [p[0], p[1], p[2] + 0.26]), 0.2, 0.2, { col: KERB, ring: true });
      for (const r of [3, 8, 13]) for (let k = 0; k < 24; k++) over(c[0] + Math.cos(k / 12 * Math.PI) * r, c[1] + Math.sin(k / 12 * Math.PI) * r, 4, top);
      occMark(out.occ, X0, Y0, c[0], c[1], 30);
      if (c[0] >= X0 && c[1] >= Y0 && c[0] < X0 + CS && c[1] < Y0 + CS) out.blds.push({ x: c[0], y: c[1], ux: c[2], uy: c[3], ha: 10.4, hc: 10.4, y0: g0 - 4, y1: top - 0.6, label: 'Embankment' });
    }
    const P = line(deck).map(p => [p[0], p[1], top + 0.03]);
    sweep(out, X0, Y0, P, SW.DECK, SW.DECK, { lines: [0, SW.DECK - 0.6, 0.6 - SW.DECK], rails: true, wall: 1 }); path(P, SW.DECK + 0.5);
    const med = t.med >= 2;
    for (let k = 0; k + 1 < P.length; k++) { const a = P[k], b = P[k + 1], x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2, l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (x >= X0 && y >= Y0 && x < X0 + CS && y < Y0 + CS) box(out.obj, x - X0, y - Y0, (b[0] - a[0]) / l, (b[1] - a[1]) / l, l / 2, SW.DECK, top - 1, top - 0.04, CONCRETE); }
    for (const x of [-(t.hw + 4), ...(med ? [0] : []), t.hw + 4]) { const p = t.at(0, x); if (p[0] < X0 || p[1] < Y0 || p[0] >= X0 + CS || p[1] >= Y0 + CS) continue; const g = meshH(p[0], p[1], 8); box(out.obj, p[0] - X0, p[1] - Y0, p[2], p[3], 3.4, 0.55, g - 2, top - 1, CONCRETE); out.blds.push({ x: p[0], y: p[1], ux: p[2], uy: p[3], ha: 3.4, hc: 0.55, y0: g - 2, y1: top - 1, label: 'Bridge pier' }); }
  }
  const signs = (out, X0, Y0, t) => { for (const e of [-1, 1]) sign(out, X0, Y0, t, e, ahead[t.kind]); };
  return { build, signs };
}
