// Fuel stations, car showrooms and EV charging stations in 3D, from the plan placeAuto() in world/parts/vehicles.js; and the lettered
// name boards of all kinds of facilities. Vehicles, pumps and chargers are props and are drawn with the others.

import { SW, clamp, hex } from './config.js';
import { PROP_LIST } from '../world/index.js';
import { textBars, textCells } from './glyphs.js';

const memo = new Map(), H = h => { let c = memo.get(h); if (!c) memo.set(h, c = hex(h)); return c; };
const FUELS = ['PETROL 95', 'PETROL 98', 'DIESEL', 'EV FAST'];

// t = { box, at, patch, patchPoly, solid } of landmarks.js
export function createAutos({ box, at, patch, patchPoly, solid }) {
  // a board with lines of block letters: (x, y) in the world = the middle of its foot, (nx, ny) = the way it faces, width = the most it may be wide
  function board(c, x, y, z, nx, ny, lines, width, cellMax, back, col, both = false) {
    const cells = Math.max(...lines.map(textCells)) + 6, cell = Math.min(cellMax, width / cells), hw = cells * cell / 2, h = (lines.length * 9 + 3) * cell, O = c.out.obj, X = x - c.X0, Y = y - c.Y0;
    box(O, X, Y, -ny, nx, hw, 0.09, z, z + h, back);
    for (const f of both ? [1, -1] : [1]) lines.forEach((s, k) => {
      const ax = -ny * f, ay = nx * f, o = 0.12 * f, y0 = z + h - (k + 1) * 9 * cell, L = textCells(s) * cell / 2, P = (a, b) => [X + nx * o - ax * (a * cell - L), y0 + b * cell, Y + ny * o - ay * (a * cell - L)];
      for (const [a0, b0, a1, b1] of textBars(s)) O.quad(P(a0, b0), P(a1, b0), P(a1, b1), P(a0, b1), Array.isArray(col[0]) ? col[k] : col);
    });
    return h;
  }
  // floor(x, y) = the ground, lift = how far the paving lies above it
  function draw(c, p, A, floor, title, lift = 0.05) {
    const O = c.out.obj, [main, second] = A.brand.map(H), W = (u, v) => at(p, u, v), D = (x, y) => [p.ca * x - p.sa * y, p.sa * x + p.ca * y], out = D(...A.dir), white = H('#f4f4f0'), dark = H('#26292e');
    const bx = (u, v, hu, hv, y0, y1, col, roof) => { const q = W(u, v); box(O, q[0] - c.X0, q[1] - c.Y0, p.ca, p.sa, hu, hv, y0, y1, col, roof); }, lay = (r, col, l) => patch(c, p, r, col, floor, lift + l * 0.03), top = (u, v) => { const q = W(u, v); return floor(q[0], q[1]) + lift; };
    for (const [k, ...r] of A.ground) lay(r, H(k === 'grass' ? '#7fb35e' : '#54575c'), k === 'grass' ? 2 : 0);
    for (const [u0, v0, u1, v1, type] of A.bays) {
      const ev = type === 'ev', line = ev ? white : white, hor = Math.abs(A.along[0]) > 0.5; if (ev) lay([u0, v0, u1, v1], H('#3f8f63'), 1);
      for (const r of hor ? [[u0 - 0.06, v0, u0 + 0.06, v1], [u1 - 0.06, v0, u1 + 0.06, v1]] : [[u0, v0 - 0.06, u1, v0 + 0.06], [u0, v1 - 0.06, u1, v1 + 0.06]]) lay(r, line, 2);
    }
    for (const { r: [u0, v0, u1, v1], h, solar } of A.canopies) {
      const u = (u0 + u1) / 2, v = (v0 + v1) / 2, hu = (u1 - u0) / 2, hv = (v1 - v0) / 2, g = top(u, v), hor = Math.abs(A.along[0]) > 0.5, L = hor ? hu : hv, n = Math.max(1, Math.round(L / 6));
      bx(u, v, hu, hv, g + h, g + h + 0.75, solar ? white : main, solar ? H('#24365c') : white); bx(u, v, hu + 0.04, hv + 0.04, g + h + 0.1, g + h + 0.24, second); bx(u, v, hu - 0.4, hv - 0.4, g + h - 0.06, g + h, H('#fff7dc'));      // the roof, a stripe round it, lights below
      for (let k = 0; k <= n; k++) for (const e of solar ? [0] : [-0.55, 0.55]) {      // columns between the lanes
        const s = -L * 0.86 + 1.72 * L * k / n, a = hor ? [u + s, v + e * hv] : [u + e * hu, v + s], q = W(...a); bx(a[0], a[1], 0.16, 0.16, g - 0.5, g + h, white); solid(c, q[0], q[1], p.ca, p.sa, 0.16, 0.16, g - 0.5, g + h, `${title} · canopy`);
      }
      if (solar) for (let s = -L + 1.4; s < L - 1; s += 1.4) hor ? bx(u + s, v, 0.03, hv - 0.2, g + h + 0.75, g + h + 0.79, H('#9fb4d8')) : bx(u, v + s, hu - 0.2, 0.03, g + h + 0.75, g + h + 0.79, H('#9fb4d8'));
      const q = W(u + A.dir[0] * (hu + 0.12), v + A.dir[1] * (hv + 0.12)); board(c, q[0], q[1], g + h + 0.2, out[0], out[1], [A.sign], L * 1.7, 0.14, solar ? H('#2f8a57') : dark, white);
    }
    {      // the sign at the way in, across the street's direction, so that both ways of the traffic can read it
      const [u, v] = A.totem, q = W(u, v), g = top(u, v), a = D(...A.along), k = SW.hash3(Math.round(q[0]), Math.round(q[1]), 9), fuel = A.kind === 'fuel', green = A.kind === 'evhub', back = green ? H('#2f8a57') : main;
      const lines = fuel ? FUELS.map((s, i) => `${s} ${1 + (i === 3 ? -1 : 0)}.${String(((k >> i * 5) & 31) + 48 + i * 7).padStart(2, '0')}`) : green ? ['UP TO 300 KW', 'OPEN 24 H'] : ['NEW AND USED', 'TEST DRIVES'];
      bx(u, v, 0.85, 0.85, g - 0.6, g + 0.5, H('#bdb9b1')); for (const e of [-1, 1]) bx(u + A.dir[0] * e * 0.7, v + A.dir[1] * e * 0.7, 0.1, 0.1, g + 0.5, g + 3, H('#9aa1a8'));
      const h = board(c, q[0], q[1], g + 2.4, a[0], a[1], lines, 3, 0.05, dark, H('#ffd84a'), true); board(c, q[0], q[1], g + 2.45 + h, a[0], a[1], [A.sign], 3.4, 0.07, back, white, true); solid(c, q[0], q[1], p.ca, p.sa, 0.85, 0.85, g - 0.6, g + 4, `${title} · ${A.label}`);
    }
    for (const [u, v, y, w] of A.boards) { const q = W(u + A.dir[0] * 0.1, v + A.dir[1] * 0.1); board(c, q[0], q[1], top(u, v) + y, out[0], out[1], [title.toUpperCase()], w, 0.1, main, white); }
  }
  // a marked bay (props bay...), painted on the ground however it slopes
  const BAY = { bayev: ['#3f8f63', '#f4f4f0'], baycar: ['#6d7076', '#f4f4f0'], baytaxi: ['#6d7076', '#f0c52e'], bayhome: ['#b7b1a5', null] };
  function paintBay(c0, P, floor, lift) {
    const [bay, line] = BAY[PROP_LIST[P[0]].key], [, x, y, ux, uy] = P, at = (a, d) => [x + a * ux - d * uy, y + a * uy + d * ux], q = (a0, d0, a1, d1, col, l) => patchPoly(c0, [at(a0, d0), at(a1, d0), at(a1, d1), at(a0, d1)], hex(col), floor, lift + l);
    q(-1.4, -2.7, 1.4, 2.7, bay, 0); if (!line) return; for (const e of [-1.34, 1.34]) q(e - 0.05, -2.65, e + 0.05, 2.65, line, 0.03);
    if (bay === '#3f8f63') { q(0.08, 0.2, 0.36, 1.3, line, 0.03); q(-0.36, 0.07, 0.36, 0.33, line, 0.03); q(-0.36, -0.95, -0.08, 0.2, line, 0.03); }
  }
  const isBay = PROP_LIST.map(it => it.key in BAY);
  // the name of a facility over the front of its main building B: [u0, v0, u1, v1, height, , , front]
  function nameBoard(c, p, B, floor, lines, back) {
    const f = B[7]; if (!(f >= 0 && f <= 3) || B[4] < 2.9) return; const hor = f === 0 || f === 2, w = hor ? B[2] - B[0] : B[3] - B[1], n = [[0, -1], [1, 0], [0, 1], [-1, 0]][f], u = f === 1 ? B[2] : f === 3 ? B[0] : (B[0] + B[2]) / 2, v = f === 0 ? B[1] : f === 2 ? B[3] : (B[1] + B[3]) / 2, m = at(p, (B[0] + B[2]) / 2, (B[1] + B[3]) / 2), q = at(p, u + n[0] * 0.1, v + n[1] * 0.1);
    if (w < 5) return; const cells = Math.max(...lines.map(textCells)) + 6, cell = Math.min(0.11, w * 0.85 / cells), h = (lines.length * 9 + 3) * cell; if (cell < 0.028) return;
    board(c, q[0], q[1], floor(m[0], m[1]) + clamp(B[4] - 0.35 - h, 2.5, 3.4), p.ca * n[0] - p.sa * n[1], p.sa * n[0] + p.ca * n[1], lines, w * 0.85, 0.11, back, H('#f4f4f0'));
  }
  return { draw, nameBoard, paintBay, isBay };
}
