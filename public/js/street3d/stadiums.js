// Stadiums in 3D, built from the plan of world/parts/stadiums.js: the field with its markings, rows of seats, roof, ways in, lights, signs and
// the grounds outside. Everything is boxes and flat quads. You can walk and drive in through the ways in, and climb the lower rows.

import { RACING, ROW, THINGS, stepHeight } from '../world/index.js';
import { SW, clamp, hex, mix } from './config.js';
import { textBars, textCells } from './glyphs.js';
import { KIND } from './palette.js';

const TAU = Math.PI * 2, memo = new Map(), H = h => { let c = memo.get(h); if (!c) memo.set(h, c = hex(h)); return c; };
const CONC = hex('#c3c0b8'), RISER = hex('#a9a69f'), DARK = hex('#2f3338'), STEEL = hex('#8f969d'), WHITE = hex('#f4f4f0'), PAVE = hex('#cfc8ba'), ROAD = hex('#5a5d62'), GLASS = hex('#7f9db0'), LAMP = hex('#fff6cf'), ADS = ['#c8362c', '#2f5fa8', '#f0eee8', '#f0c52e', '#2f8f5b', '#2b2e33'].map(hex);
const CLIMB = 8;      // the steps of the lower rows you can walk up
const SEATS = 56, NET = 20;      // patterns of the fence shader: a row of seats, a net

// t = { box(mesh, x, z, ux, uy, ha, hc, y0, y1, colour, roof), at, patchPoly, carPark, solid, fence }: the tools of landmarks.js
export function createStadiums(t) {
  const { box, at, patchPoly, carPark, solid, fence } = t;

  // c = the chunk, p = the block's frame, S = the plan, floor(x, y) = the ground the block stands on; lay, pitch, lines paint it
  return function draw(c, p, S, floor, name, lay, pitch, lines) {
    const court = (a, l = 4) => lines(a, l);
    const O = c.out.obj, F = c.out.flat, { X0, Y0 } = c, W = (u, v) => at(p, S.cx + u, S.cy + v), V = (u, v, y) => { const q = W(u, v); return [q[0] - X0, y, q[1] - Y0]; };
    const club = S.club.map(H), segs = S.segs, n = segs.length, on = (g, e, d) => e ? [g.x1 + g.nx1 * d, g.y1 + g.ny1 * d] : [g.x0 + g.nx0 * d, g.y0 + g.ny0 * d], Q = (g, e, d, y) => { const q = on(g, e, d); return V(q[0], q[1], y); };
    // the level of the field: above every bit of ground under the ring
    let G = -1e9; for (const g of segs) for (const d of [0, g.n * ROW]) for (const e of [0, 1]) { const q = on(g, e, d), w = W(q[0], q[1]); G = Math.max(G, floor(w[0], w[1])); }
    for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) { const w = W(i / 4 * S.a * 0.9, j / 4 * S.b * 0.9); G = Math.max(G, floor(w[0], w[1])); }
    G += 0.06; const under = (u, v) => { const w = W(u, v); return Math.min(floor(w[0], w[1]), G) - 0.6; };
    const surf = (u, v, r, h, any) => { const w = W(u, v); c.out.surf.push(w[0], w[1], any ? -r : r, h); };      // a negative radius: a floor at any height above the land
    const dir = (x, y) => [p.ca * x - p.sa * y, p.sa * x + p.ca * y];                                              // a direction of the plan in the world
    const block = (u, v, x, y, ha, hc, y0, y1, label) => { const w = W(u, v), e = dir(x, y); solid(c, w[0], w[1], e[0], e[1], ha, hc, y0, y1, label); };
    const bx = (u, v, x, y, ha, hc, y0, y1, col, roof) => { const w = W(u, v), e = dir(x, y); box(O, w[0] - X0, w[1] - Y0, e[0], e[1], ha, hc, y0, y1, col, roof); };
    // an upright quad with one of the fence patterns
    const patt = (A, B, a0, a1, b0, b1, col, k, sp) => {
      const l = Math.hypot(B[0] - A[0], B[2] - A[2]) || 1, nx = (B[2] - A[2]) / l, nz = -(B[0] - A[0]) / l, m0 = clamp(Math.round(Math.sqrt(sp) * 100), 0, 255), m1 = clamp(Math.round((a1 - a0) * 20), 0, 255), P = [[A, a0, 0, 0], [B, b0, l, 0], [B, b1, l, b1 - b0], [A, a1, 0, a1 - a0]];
      for (const i of [0, 1, 2, 0, 2, 3]) { const q = P[i]; O.v(q[0][0], q[1], q[0][2], nx, 0, nz, col, m0, m1, KIND.FENCE, k, q[2], q[3]); }
    };
    // text on an upright board: (u, v) = the middle of its foot, (nu, nv) = the way it faces, cell = the size of a letter's dot
    const text = (s, u, v, nu, nv, y, cell, col) => { const L = textCells(s) * cell, ru = -nv, rv = nu; for (const [x0, y0, x1, y1] of textBars(s)) { const a = x0 * cell - L / 2, e = x1 * cell - L / 2; O.quad(V(u - ru * a, v - rv * a, y + y0 * cell), V(u - ru * e, v - rv * e, y + y0 * cell), V(u - ru * e, v - rv * e, y + y1 * cell), V(u - ru * a, v - rv * a, y + y1 * cell), col); } return L; };
    const board = (lines, u, v, nu, nv, y, cell, back, col, both) => {      // lines from the top, on a board of their own
      const L = Math.max(...lines.map(s => textCells(s))) * cell + cell * 6, h = lines.length * 9 * cell + cell * 3;
      bx(u, v, -nv, nu, L / 2, 0.14, y, y + h, back); lines.forEach((s, k) => { const yy = y + h - (k + 1) * 9 * cell; text(s, u + nu * 0.18, v + nv * 0.18, nu, nv, yy, cell, col); if (both) text(s, u - nu * 0.18, v - nv * 0.18, -nu, -nv, yy, cell, col); }); return [L, h];
    };

    // ---- the field
    const level = () => G, poly = (P, col, l, lift = 0.035) => { const K = []; for (let k = 0; k < P.length; k += 2) K.push(W(P[k], P[k + 1])); patchPoly(c, K, col, level, 0.02 + l * lift); };
    const bar = (x0, y0, x1, y1, w, col, l) => { const L = Math.hypot(x1 - x0, y1 - y0) || 1, a = -(y1 - y0) / L * w / 2, b = (x1 - x0) / L * w / 2; poly([x0 + a, y0 + b, x1 + a, y1 + b, x1 - a, y1 - b, x0 - a, y0 - b], col, l); };
    const arc = (cx, cy, r, a0, a1, w, col, l) => { const m = Math.max(2, Math.ceil(Math.abs(a1 - a0) * Math.max(r, 4) / 3)), q = (k, e) => { const a = a0 + (a1 - a0) * k / m; return [cx + Math.cos(a) * (r + e), cy + Math.sin(a) * (r + e)]; }; for (let k = 0; k < m; k++) poly([...q(k, w / 2), ...q(k + 1, w / 2), ...q(k + 1, -w / 2), ...q(k, -w / 2)], col, l); };
    const inner = segs.flatMap(g => on(g, 0, 0)); poly(inner, H(S.kind === 'tennis' ? S.field.out : S.kind === 'speedway' ? '#7d8084' : S.kind === 'baseball' ? '#a96f47' : '#549a42'), 0);
    for (const m of S.field.marks) {
      const col = m[0] === 'n' ? H(m[6]) : H(m[m.length - 2]), l = m[m.length - 1];
      if (m[0] === 'p') poly(m[1], col, l);
      else if (m[0] === 'e') { const k = m[3] > 20 ? 56 : 18; poly(Array.from({ length: k }, (_, i) => [m[1] + Math.cos(i / k * TAU) * m[3], m[2] + Math.sin(i / k * TAU) * m[4]]).flat(), col, l); }
      else if (m[0] === 'r') { const [, x, y, a0, b0, a1, b1, t0, t1] = m, k = Math.ceil((t1 - t0) * 9), q = (i, a, b) => { const t = t0 + (t1 - t0) * i / k; return [x + Math.cos(t) * a, y + Math.sin(t) * b]; }; for (let i = 0; i < k; i++) poly([...q(i, a0, b0), ...q(i + 1, a0, b0), ...q(i + 1, a1, b1), ...q(i, a1, b1)], col, l); }
      else if (m[0] === 'l') bar(m[1], m[2], m[3], m[4], m[5], col, l);
      else if (m[0] === 'a') arc(m[1], m[2], m[3], m[4], m[5], m[6], col, l);
      else if (m[0] === 'o') { const [, a, b, r, w] = m; for (const s of [-1, 1]) { if (a > r + 0.1) bar(-(a - r), s * b, a - r, s * b, w, col, l); if (b > r + 0.1) bar(s * a, -(b - r), s * a, b - r, w, col, l); } for (const [sx, sy, q] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) arc(sx * (a - r), sy * (b - r), r, q * Math.PI / 2, (q + 1) * Math.PI / 2, w, col, l); }
      else if (m[0] === 'n') { const [, s, x, y, h, turn] = m, k = h / 7, L = textCells(s) * k, f = turn === 2 ? 1 : -1; for (const [a0, b0, a1, b1] of textBars(s)) { const X = a => x - f * (a * k - L / 2), Y = b => y + f * (b * k - h / 2); poly([X(a0), Y(b0), X(a1), Y(b0), X(a1), Y(b1), X(a0), Y(b1)], col, l); } }
    }
    for (let y = -S.b; y <= S.b; y += 6) for (let x = -S.a; x <= S.a; x += 6) surf(x, y, 4.6, G, true);
    // ---- the things on it
    for (const [kind, x, y, turn, no] of S.field.things) {
      const T = THINGS[kind], A = turn * Math.PI / 2, co = Math.cos(A), si = Math.sin(A), K = (a, b) => [x + a * co - b * si, y + a * si + b * co];
      for (const [bxx, bz, w, d, y0, y1, col, net] of T.b) {
        const q = K(bxx, bz), C = col === 'A' ? H(RACING[no % RACING.length]) : H(col);
        if (net) { const [e0, e1] = w >= d ? [K(bxx - w / 2, bz), K(bxx + w / 2, bz)] : [K(bxx, bz - d / 2), K(bxx, bz + d / 2)]; patt(V(e0[0], e0[1], 0), V(e1[0], e1[1], 0), G + y0, G + y1, G + y0, G + y1, C, NET, 0.12); }
        else bx(q[0], q[1], co, si, w / 2, d / 2, G + y0 - (y0 === 0 ? 0.05 : 0), G + y1, C);
      }
      if (T.text) for (const f of [-1, 1]) { const [s, yy, d, cell] = T.text, q = K(0, f * d * 0.6); text(s, q[0], q[1], -si * f, co * f, G + yy - cell * 3.5, cell, WHITE); }
      if (T.solid) { const m = T.b[0], q = K(m[0], m[1]); block(q[0], q[1], co, si, m[2] / 2, m[3] / 2, G - 0.5, G + m[5], T.name); }
    }

    // ---- the stands
    const step = k => G + stepHeight(k, S.cut), wallCol = club[2], sideWall = (g, e, k0, k1) => { for (let k = k0; k < k1; k++) { const a = on(g, e, k * ROW), b = on(g, e, (k + 1) * ROW); O.quad(V(a[0], a[1], under(a[0], a[1])), V(b[0], b[1], under(b[0], b[1])), V(b[0], b[1], step(k)), V(a[0], a[1], step(k)), RISER); } };
    segs.forEach((g, i) => {
      const L = Math.hypot(g.x1 - g.x0, g.y1 - g.y0), D = g.n * ROW, w = g.way, next = segs[(i + 1) % n], prev = segs[(i + n - 1) % n], mid = d => [(on(g, 0, d)[0] + on(g, 1, d)[0]) / 2, (on(g, 0, d)[1] + on(g, 1, d)[1]) / 2], tx = (g.x1 - g.x0) / L, ty = (g.y1 - g.y0) / L, nx = -ty * Math.sign(-ty * (g.nx0 + g.nx1) + tx * (g.ny0 + g.ny1) || 1), ny = tx * Math.sign(-ty * (g.nx0 + g.nx1) + tx * (g.ny0 + g.ny1) || 1), wide = Math.hypot(on(g, 1, D)[0] - on(g, 0, D)[0], on(g, 1, D)[1] - on(g, 0, D)[1]);
      const tint = i % 6 === 3 ? club[1] : i % 2 ? club[0] : mix(club[0], [255, 255, 255], 0.12);
      if (g.n) {
        const top = step(g.n - 1);
        for (let k = g.from; k < g.n; k++) {
          const y = step(k), d0 = k * ROW, d1 = d0 + ROW, low = k === g.from ? (w ? G + w.h : G - 0.3) : step(k - 1), tier = k === S.cut && k > g.from;
          O.quad(Q(g, 0, d0, low), Q(g, 1, d0, low), Q(g, 1, d0, y), Q(g, 0, d0, y), tier ? GLASS : k ? RISER : club[0]);      // the riser; between the tiers a row of boxes
          O.quad(Q(g, 0, d0, y), Q(g, 1, d0, y), Q(g, 1, d1, y), Q(g, 0, d1, y), CONC);
          if (tier) O.quad(Q(g, 0, d0 - 0.05, y - 0.7), Q(g, 1, d0 - 0.05, y - 0.7), Q(g, 1, d0 - 0.05, y), Q(g, 0, d0 - 0.05, y), club[1]);
          for (const [d, r] of [[0.75, 0], [1.6, 0.3]]) {      // two rows of seats, with a stair on one side
            const a = on(g, 0, d0 + d), b = on(g, 1, d0 + d), l = Math.hypot(b[0] - a[0], b[1] - a[1]), f = l > 5 ? 1.1 / l : 0.02; if (l < 1) continue;
            patt(V(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, 0), V(b[0], b[1], 0), y + 0.05 + r, y + 0.8 + r, y + 0.05 + r, y + 0.8 + r, tint, SEATS, 1);
          }
        }
        // where the neighbour is lower, open or a way in: the side of the stand
        for (const [e, q] of [[1, next], [0, prev]]) { if (q.n < g.n) sideWall(g, e, Math.max(q.n, g.from), g.n); if (q.from > g.from) sideWall(g, e, g.from, Math.min(q.from, g.n)); }
        // the outside: wall, pillars, dark ways through on the ground, a glazed band, the club's stripe, a parapet
        const y0 = w ? G + w.h : 0, foot = e => w ? y0 : under(...on(g, e, D)), Z = (f, y, d = D) => { const a = on(g, 0, d), b = on(g, 1, d); return V(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, y); }, band = (f0, f1, a, b, col, d = D + 0.05) => O.quad(Z(f0, a, d), Z(f1, a, d), Z(f1, b, d), Z(f0, b, d), col);
        O.quad(Z(0, foot(0)), Z(1, foot(1)), Z(1, top + 1.1), Z(0, top + 1.1), wallCol); O.quad(Z(0, top, D - 0.15), Z(1, top, D - 0.15), Z(1, top + 1.1, D - 0.15), Z(0, top + 1.1, D - 0.15), wallCol);
        band(0, 1, top + 0.1, top + 1.1, club[0]); if (!w) { band(0.2, 0.8, G + 0.05, G + 2.7, DARK); for (let y = G + 4.2; y + 2.2 < top; y += 4.6) band(0.08, 0.92, y, y + 1.7, GLASS); }
        else if (top - y0 > 4.6) band(0.1, 0.9, y0 + 2.6, y0 + 3.9, GLASS);
        const pil = on(g, 0, D + 0.25); bx(pil[0], pil[1], g.nx0, g.ny0, 0.35, 0.3, under(pil[0], pil[1]), top + (g.roof ? 4.4 : 1.2), STEEL);
        // the roof
        if (g.roof) {
          const r0 = D + 0.9, r1 = D * g.roof, a = top + 4.4, b = top + 7.2, col = club[2];
          O.quad(Q(g, 0, r0, a), Q(g, 1, r0, a), Q(g, 1, r1, b), Q(g, 0, r1, b), col); O.quad(Q(g, 0, r0, a - 0.5), Q(g, 1, r0, a - 0.5), Q(g, 1, r1, b - 0.35), Q(g, 0, r1, b - 0.35), mix(col, [120, 126, 132], 0.45));
          for (const [d, y, k] of [[r0, a, 0.5], [r1, b, 0.9]]) O.quad(Q(g, 0, d, y - k), Q(g, 1, d, y - k), Q(g, 1, d, y), Q(g, 0, d, y), club[0]);
          for (const [e, q] of [[0, prev], [1, next]]) if (!q.roof) O.quad(Q(g, e, r0, a - 0.5), Q(g, e, r1, b - 0.9), Q(g, e, r1, b), Q(g, e, r0, a), club[0]);
          if (!S.masts.length && i % 2 === 0) { const q = mid(r1 + 0.6); bx(q[0], q[1], tx, ty, Math.min(2.4, L * 0.35), 0.25, b - 1.5, b - 0.95, LAMP); }      // floodlights along the edge
        } else if (i % 4 === 0) { const q = on(g, 0, D - 0.1); bx(q[0], q[1], 1, 0, 0.05, 0.05, top + 1, top + 5.5, STEEL); bx(q[0] + 0.8, q[1], 1, 0, 0.75, 0.03, top + 4.4, top + 5.4, club[i % 8 ? 1 : 0]); }
        if (w && g.from < g.n) O.quad(Q(g, 0, g.from * ROW, G + w.h), Q(g, 1, g.from * ROW, G + w.h), Q(g, 1, D, G + w.h), Q(g, 0, D, G + w.h), RISER);      // the ceiling of a way in
        // what you bump into, and the rows you can climb
        if (!w) {
          const low = Math.min(CLIMB, g.n), m = mid((low * ROW + D) / 2), f = mid(0.1), r = mid(D + 0.1), label = `${name} · ${S.stands[g.side] && g.side < 4 ? ['Main', 'Right-hand', 'Far', 'Left-hand'][g.side] + ' stand' : 'Corner stand'} · ${g.seats.toLocaleString()} seats in this block`;
          if (low < g.n) block(m[0], m[1], tx, ty, wide / 2, (g.n - low) * ROW / 2, G - 1, top + 1, label); block(r[0], r[1], tx, ty, wide / 2, 0.25, G - 8, top + 1, label);
          block(f[0], f[1], tx, ty, L / 2, 0.12, G - 0.5, G + 1.15, label);
          for (let k = 0; k < low; k++) { const d = k ? (k + 0.5) * ROW : 0.7, a = on(g, 0, d), b = on(g, 1, d), l = Math.hypot(b[0] - a[0], b[1] - a[1]), i0 = prev.way ? 1.6 : 0, i1 = l - (next.way ? 1.6 : 0), m2 = Math.max(1, Math.ceil((i1 - i0) / 1.6)); for (let q = 0; q <= m2; q++) { const e = (i0 + (i1 - i0) * q / m2) / l; surf(a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e, 1.5, step(k), true); } }
        }
      } else {      // an open side: a wall round the field, lower than a man where people stand behind it
        const h = S.kind === 'baseball' ? 3.6 : S.kind === 'speedway' ? 1.3 : 2.2, col = S.kind === 'baseball' ? H('#2d5f45') : wallCol, d = 1.4, m = mid(d);
        O.quad(Q(g, 0, 0, G), Q(g, 1, 0, G), Q(g, 1, d, G), Q(g, 0, d, G), CONC);
        O.quad(Q(g, 0, d, under(...on(g, 0, d))), Q(g, 1, d, under(...on(g, 1, d))), Q(g, 1, d, G), Q(g, 0, d, G), RISER);
        if (!w) { bx(m[0], m[1], tx, ty, wide / 2 + 0.1, 0.12, G, G + h, col); if (S.kind === 'speedway') patt(Q(g, 0, d, 0), Q(g, 1, d, 0), G + h, G + h + 2.6, G + h, G + h + 2.6, STEEL, NET, 0.12); block(m[0], m[1], tx, ty, wide / 2, 0.2, G - 8, G + h, 'Wall round the field'); }
      }
      // ---- a way in: floor, walls, ramp down to the ground outside, its sign
      if (w) {
        const d0 = g.n ? D : 1.4, a = mid(0), b = mid(d0), hw = w.w / 2, car = w.kind === 'car', col = car ? ROAD : PAVE;
        O.quad(Q(g, 0, -0.5, G + 0.24), Q(g, 1, -0.5, G + 0.24), Q(g, 1, d0, G + 0.05), Q(g, 0, d0, G + 0.05), col);
        for (let d = 0; d <= d0; d += 1.5) surf(...mid(d), hw + 0.4, G, true);
        for (const e of [-1, 1]) if (g.n) { const q = mid(d0 / 2); block(q[0] + tx * hw * e, q[1] + ty * hw * e, nx, ny, d0 / 2, 0.12, G - 1, G + 2.4, name); }
        if (w.kind === 'players') { const q = mid(d0 - 0.3); bx(q[0], q[1], tx, ty, hw, 0.1, G, G + w.h, DARK); const s = mid(-0.4); bx(s[0], s[1], tx, ty, hw + 0.3, 0.5, G + 2.6, G + 3.1, club[0]); for (const e of [-1, 1]) for (let k = 0; k < 4; k++) bx(s[0] + tx * (hw + 0.2) * e - nx * k * 1.6, s[1] + ty * (hw + 0.2) * e - ny * k * 1.6, 1, 0, 0.05, 0.05, G, G + 2.6, WHITE); bx(s[0] - nx * 2.4, s[1] - ny * 2.4, tx, ty, hw + 0.4, 2.7, G + 2.6, G + 2.75, club[0]); return; }
        const far = mid(d0 + 6), wf = W(far[0], far[1]), fall = G - floor(wf[0], wf[1]), run = clamp(fall * 7, 2, S.apron - 0.5), out = mid(d0 + run), wo = W(out[0], out[1]), ge = floor(wo[0], wo[1]) + 0.12;
        const E = (q, e, y) => V(q[0] + tx * hw * e, q[1] + ty * hw * e, y);
        O.quad(E(b, -1, G + 0.05), E(b, 1, G + 0.05), E(out, 1, ge), E(out, -1, ge), col);
        for (const e of [-1, 1]) if (fall > 0.3) { O.quad(E(b, e, G - fall - 1), E(out, e, ge - 1), E(out, e, ge), E(b, e, G + 0.05), RISER); if (fall > 0.8) O.quad(E(b, e, G), E(out, e, ge), E(out, e, ge + 0.9), E(b, e, G + 0.9), car ? H('#f0c52e') : STEEL); }
        for (let d = 0; d <= run; d += 1.2) surf(...mid(d0 + d), hw + 0.3, G + (ge - G) * d / run, true);
        const y = G + (g.n ? w.h + 0.25 : w.h), s = mid(d0 + 0.35);
        if (car) {
          if (!g.n) for (const e of [-1, 1]) bx(s[0] + tx * (hw + 0.5) * e, s[1] + ty * (hw + 0.5) * e, tx, ty, 0.45, 0.45, G - fall - 1, y + 0.2, club[0]);
          const cell = Math.min(0.2, (w.w - 0.6) / (textCells('VEHICLE ENTRANCE') + 6)); board(['VEHICLE ENTRANCE', `${w.w.toFixed(1).replace('.0', '')} M WIDE`], s[0], s[1], nx, ny, y, cell, DARK, H('#f0c52e'));
          for (let k = 0; k < Math.floor(d0 / 3); k++) { const q = mid(1.5 + k * 3); bx(q[0], q[1], nx, ny, 0.7, 0.08, G + 0.05, G + 0.16, WHITE); }      // the line down the middle
          for (const e of [-1, 1]) { const q = mid(d0 + 0.2); bx(q[0] + tx * (hw - 0.15) * e, q[1] + ty * (hw - 0.15) * e, tx, ty, 0.12, 0.12, G - 0.2, G + 1.1, H('#f0c52e')); }
        } else { board([w.name.toUpperCase()], s[0], s[1], nx, ny, y, 0.09, club[0], WHITE); for (const e of [-1.5, -0.5, 0.5, 1.5]) { const q = mid(d0 - 0.8); bx(q[0] + tx * e * hw / 2, q[1] + ty * e * hw / 2, nx, ny, 0.5, 0.09, G, G + 1.05, STEEL); } }
      } else if (g.n && S.kind !== 'speedway' && S.kind !== 'tennis') { const q = mid(-0.9); bx(q[0], q[1], tx, ty, L / 2 - 0.1, 0.06, G + 0.05, G + 0.95, ADS[(i * 7 + S.segs.length) % 6]); }      // boards round the field
    });

    // ---- lights on masts, screens
    for (const [u, v, a, b] of S.masts) { const x = u - S.cx, y = v - S.cy, top = G + Math.max(26, S.top + 16), f = under(x, y); for (const [e, g] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) bx(x + e * 0.7, y + g * 0.7, 1, 0, 0.13, 0.13, f, top, STEEL); for (let h = f + 5; h < top; h += 5) bx(x, y, 1, 0, 0.8, 0.8, h, h + 0.15, STEEL); bx(x, y, -b, a, 4.2, 0.3, top, top + 5, DARK); for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) bx(x - b * (i - 2.5) * 1.3 + a * 0.36, y + a * (i - 2.5) * 1.3 + b * 0.36, -b, a, 0.46, 0.1, top + 0.35 + j * 1.15, top + 1.2 + j * 1.15, LAMP); block(x, y, 1, 0, 0.9, 0.9, f, top, 'Floodlight mast'); }
    for (const [x, y, nu, nv] of S.screens) {
      const s = segs.reduce((q, g) => { const m = [(g.x0 + g.x1) / 2 - x, (g.y0 + g.y1) / 2 - y], d = Math.hypot(...m); return d < q[0] ? [d, g] : q; }, [1e9, null])[1], l = Math.hypot(nu, nv), a = nu / l, b = nv / l, D = s.n * ROW + 1.6, X = x - a * D, Y = y - b * D, h = Math.max(s.n ? step(s.n - 1) + 1.6 : 0, G + 5) + (s.roof ? 9 : 0), f = under(X, Y);
      bx(X, Y, -b, a, 9.5, 0.5, h, h + 7.4, DARK); for (const e of [-7, 7]) bx(X - b * e, Y + a * e, 1, 0, 0.35, 0.35, f, h, STEEL);
      const k = SW.hash3(S.segs.length, S.seats, 5), two = [`HOME ${k % 4}`, `AWAY ${(k >> 4) % 4}`]; [[S.word, 5.1, 0.2], [two[0], 2.9, 0.2], [two[1], 0.9, 0.2]].forEach(([q, yy, cell], i) => text(q, X + a * 0.56, Y + b * 0.56, a, b, h + yy, cell, i ? LAMP : club[0]));
    }

    // ---- what stadium it is: its name and sport on the front, over the avenue, and above the main stand
    const main = segs.find(g => g.side === 0 && g.n), Dm = main.n * ROW, topM = step(main.n - 1), title = name.toUpperCase(), kindName = S.label.toUpperCase(), cells = Math.max(textCells(title), textCells(kindName)) + 6, cell = clamp(Math.min(64, S.a * 1.3) / cells, 0.12, 0.5);
    board([title, kindName], 0, -S.b - Dm - 1.7, 0, -1, topM + 1.3, cell, club[0], WHITE); for (const e of [-1, 1]) bx(e * cells * cell * 0.35, -S.b - Dm - 1.2, 1, 0, 0.2, 0.4, topM - 1, topM + 2, STEEL);
    const [ax, ay] = S.roads[0], gy = ay + 9 - S.cy, gx = ax - S.cx, w0 = W(gx, gy), g0 = floor(w0[0], w0[1]); { const cell2 = clamp(15 / cells, 0.09, 0.22), h = 21 * cell2; for (const e of [-1, 1]) { bx(gx + e * 6.2, gy, 1, 0, 0.5, 0.5, g0 - 0.6, g0 + 5.4 + h + 0.4, club[0]); block(gx + e * 6.2, gy, 1, 0, 0.5, 0.5, g0 - 1, g0 + 6, `${name} · ${S.label}`); } bx(gx, gy, 1, 0, 6.2, 0.16, g0 + 5.4, g0 + 5.4 + h, DARK); [title, kindName].forEach((s, k) => { for (const f of [-1, 1]) text(s, gx, gy + f * 0.2, 0, f, g0 + 5.4 + h - (k + 1) * 9 * cell2, cell2, k ? H('#f0c52e') : WHITE); }); }

    // ---- outside
    const flat = (P, col, l) => patchPoly(c, P.map(q => W(q[0], q[1])), col, floor, 0.05 + l * 0.03);
    for (const g of segs) { const d0 = g.n ? g.n * ROW : 1.4; if (S.dr - d0 > 0.5) flat([on(g, 0, d0), on(g, 1, d0), on(g, 1, S.dr), on(g, 0, S.dr)], PAVE, 0); flat([on(g, 0, S.dr), on(g, 1, S.dr), on(g, 1, S.dr + S.road), on(g, 0, S.dr + S.road)], ROAD, 1); const m = S.dr + S.road / 2, a = on(g, 0, m), b = on(g, 1, m), l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > 4) { const q = [0.3, 0.7].map(f => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]), x = -(b[1] - a[1]) / l * 0.08, y = (b[0] - a[0]) / l * 0.08; flat([[q[0][0] + x, q[0][1] + y], [q[1][0] + x, q[1][1] + y], [q[1][0] - x, q[1][1] - y], [q[0][0] - x, q[0][1] - y]], WHITE, 3); } }
    for (const [x0, y0, x1, y1, w] of S.roads) { const L = Math.hypot(x1 - x0, y1 - y0) || 1, a = -(y1 - y0) / L * w / 2, b = (x1 - x0) / L * w / 2, q = (x, y) => [x - S.cx, y - S.cy]; flat([q(x0 + a, y0 + b), q(x1 + a, y1 + b), q(x1 - a, y1 - b), q(x0 - a, y0 - b)], ROAD, 2); }
    for (const a of S.lots) carPark(c, p, a, floor, 0.1);
    for (const a of S.pitches) { pitch(a, lay); const along = a[2] - a[0] > a[3] - a[1], T = THINGS.goal; for (const e of [0, 1]) { const u = along ? (e ? a[2] - 2 : a[0] + 2) : (a[0] + a[2]) / 2, v = along ? (a[1] + a[3]) / 2 : (e ? a[3] - 2 : a[1] + 2), A = (along ? (e ? 1 : 3) : (e ? 2 : 0)) * Math.PI / 2, co = Math.cos(A), si = Math.sin(A), w = at(p, u, v), y = floor(w[0], w[1]) + 0.1; for (const [bxx, bz, ww, d, y0, y1, col, net] of T.b) if (!net) bx(u - S.cx + bxx * co - bz * si, v - S.cy + bxx * si + bz * co, co, si, ww / 2, d / 2, y + y0 - 0.1, y + y1, H(col)); } }
    for (const a of S.courts) {
      const tennis = S.kind === 'tennis', u = (a[0] + a[2]) / 2, v = (a[1] + a[3]) / 2; lay(a, H(tennis ? S.field.out : '#3f8a5b'), 2);
      if (!tennis) { court([a[0] + 2, a[1] + 1.5, a[2] - 2, a[3] - 1.5]); continue; }
      lay([u - 11.9, v - 5.5, u + 11.9, v + 5.5], H(S.field.court), 3); court([u - 11.9, v - 5.5, u + 11.9, v + 5.5], 4); for (const e of [-1, 1]) lay([u - 11.9, v + e * 4.1 - 0.05, u + 11.9, v + e * 4.1 + 0.05], WHITE, 4);
      const w = at(p, u, v), y = floor(w[0], w[1]) + 0.1; bx(u - S.cx, v - S.cy, 0, 1, 6.4, 0.03, y, y + 0.95, DARK); fence(c, p, [[a[0], a[1]], [a[2], a[1]], [a[2], a[3]], [a[0], a[3]], [a[0], a[1]]], 2.8, null, H('#3f5a4a'), floor);
    }
  };
}
