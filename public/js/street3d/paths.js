// Everything to walk on, in 3D only: pavements along the streets of towns, paths from the gate to the front door, paths through
// parks and cemeteries, pavements in settlements, and dirt footpaths across the country between places that lie near each other.

import { CS, SW, clamp, hex } from './config.js';
import { litPlace } from './lamps.js';

const PAVE = hex('#c3beb4'), KERB = hex('#8f8c86'), FLAG = hex('#cbc3b3'), GRAVEL = hex('#cdbf9f'), DRIVE = hex('#a9a6a0'), DIRT = hex('#b0946a');
const TAU = Math.PI * 2;
const inside = (K, x, y) => { let c = false; for (let i = 0, j = K.length - 1; i < K.length; j = i++) { const a = K[i], b = K[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };

// t = { world, meshH, occMark, lamps, landmarks }
export function createPaths(t) {
  const { world, occMark, lamps, landmarks, hill } = t, { pad, patch, patchPoly, paintBay, isBay } = landmarks;

  // raised pavements round every block of an irregular street cell (grid blocks have theirs on their own base)
  function pavements(out, X0, Y0, c, cl, sg) {
    const net = cl.net; if (!net) return;
    const F = out.flat, O = out.obj, q = [0, 0], H = (x, y) => { world.toLocal(c, x, y, q); return sg.heightAt(q[0], q[1]); };
    for (const { K } of net.polys) {
      const n = K.length; let A = 0; for (let i = 0; i < n; i++) { const a = K[i], b = K[(i + 1) % n]; A += a[0] * b[1] - b[0] * a[1]; }
      const sg2 = A > 0 ? 1 : -1, N = [], W = [];
      for (let i = 0; i < n; i++) {
        const a = K[i], b = K[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        N.push([(b[1] - a[1]) / l * sg2, -(b[0] - a[0]) / l * sg2]);
        W.push(l < 0.05 ? -1 : a[2] && a[2].sec ? a[2].sec.pave : 0);
      }
      for (let i = 0; i < n; i++) if (W[i] < 0) W[i] = W[(i + n - 1) % n];
      const corner = i => {      // the outline moved out by the pavement width, mitred at the corners
        const p = (i + n - 1) % n, a = N[p], b = N[i], d = 1 + a[0] * b[0] + a[1] * b[1], w = (W[p] + W[i]) / 2, m = d > 0.35 ? w / d : w / 1.4;
        return [K[i][0] + (a[0] + b[0]) * m, K[i][1] + (a[1] + b[1]) * m];
      };
      for (let i = 0; i < n; i++) {
        if (W[i] < 0.5) continue;
        const a = K[i], b = K[(i + 1) % n], a2 = corner(i), b2 = corner((i + 1) % n), l = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.max(1, Math.ceil(l / 4)); if (l < 0.05) continue;
        const at = (p, r, f, lift) => { const x = p[0] + (r[0] - p[0]) * f + c.x, y = p[1] + (r[1] - p[1]) * f + c.y; return [x - X0, H(x, y) + lift, y - Y0]; };
        let p0 = at(a, b, 0, 0.16), p1 = at(a2, b2, 0, 0.16);
        for (let k = 1; k <= m; k++) {
          const q0 = at(a, b, k / m, 0.16), q1 = at(a2, b2, k / m, 0.16);
          F.quad(p0, q0, q1, p1, PAVE);
          const f0 = [p1[0], p1[1] - 0.2, p1[2]], f1 = [q1[0], q1[1] - 0.2, q1[2]]; O.triC(f0, f1, q1, KERB, ...p0); O.triC(f0, q1, p1, KERB, ...p0);
          p0 = q0; p1 = q1;
        }
      }
    }
  }

  // ---------------------------------------------------------------- inside the blocks
  const nearStrip = (P, u, v, m) => P.some(([a, b, d, e, w]) => { const dx = d - a, dy = e - b, f = clamp(((u - a) * dx + (v - b) * dy) / (dx * dx + dy * dy || 1), 0, 1); return Math.hypot(u - a - dx * f, v - b - dy * f) < w / 2 + m; });
  // the paths of one block on its base; returns a test for trees and the like: is (u, v) on a path?
  function toStreet(out, X0, Y0, city, b, cl, sg) {
    // where the block's own ground ends short of the street: on over the lawn to the pavement, from (x, y) along (dx, dy)
    const K = cl.net && b.own ? (cl.net.polys.find(q => inside(q.K, b.frame.ox - city.x, b.frame.oy - city.y)) || {}).K : null, c0 = { out, X0, Y0 }, street = () => 0;
    if (K) street.base = sg.base || (sg.base = { U: Array.from({ length: sg.nx + 1 }, (_, i) => sg.G[i][4]), V: Array.from({ length: sg.ny + 1 }, (_, j) => sg.G[j * (sg.nx + 1)][5]), N: Array.from({ length: sg.ny + 1 }, (_, j) => Array.from({ length: sg.nx + 1 }, (_, i) => { const g = sg.G[j * (sg.nx + 1) + i]; return [g[0], g[2], g[1]]; })), unmap: (x, y, q) => world.toLocal(city, x, y, q) });      // the drawn street surface, as a base to lay things on
    const onward = (x, y, dx, dy, w, col, car = false) => {
      if (!K) return;
      if (car) {      // a way for cars crosses the pavement too, over a dropped kerb
        const k = world.kerbAhead(city, cl, x, y, dx, dy); if (!k || k.run.sec.steps || k.d < 0.3) return;
        const a = [-dy * w / 2, dx * w / 2], e = [x + dx * k.d, y + dy * k.d]; patchPoly(c0, [[x + a[0], y + a[1]], [e[0] + a[0], e[1] + a[1]], [e[0] - a[0], e[1] - a[1]], [x - a[0], y - a[1]]], col, street, 0.19); return;
      }
      let L = 0; while (L < 90 && inside(K, x + dx * L - city.x, y + dy * L - city.y)) L += 1;
      if (L < 1 || L >= 90) return;
      const n = [-dy * w / 2, dx * w / 2], ex = x + dx * L, ey = y + dy * L;
      patchPoly(c0, [[x + n[0], y + n[1]], [ex + n[0], ey + n[1]], [ex - n[0], ey - n[1]], [x - n[0], y - n[1]]], col, street, 0.14);
    };
    return onward;
  }
  function block(out, X0, Y0, city, b, base, cl, sg) {
    const onward = toStreet(out, X0, Y0, city, b, cl, sg), r = ways(out, X0, Y0, city, b, base, onward);
    bays(out, X0, Y0, city, b, base, onward); return r;
  }
  // the marked bays of vehicles (see world/parts/vehicles.js), painted on the ground however it slopes; at the edge of a plot the paving goes on to the street
  function bays(out, X0, Y0, city, b, base, onward) {
    const floor = (x, y) => base.top(x, y), f = world.frame(city, b), [x0, y0, x1, y1] = b.B, q = [0, 0], c0 = { out, X0, Y0, s: 8, all: true }; floor.base = base.flat ? null : base;
    for (const P of world.blockProps(city, b)) {
      if (!isBay[P[0]]) continue; paintBay(c0, P, floor, 0.1);
      const dx = -P[4], dy = P[3], mx = P[1] + dx * 2.7, my = P[2] + dy * 2.7; world.unrigid(f, mx, my, q);      // the open end of the bay
      const e = Math.min(q[0] - x0, x1 - q[0], q[1] - y0, y1 - q[1]) + 0.4; if (e > 2.6) continue;      // over the last strip of the plot, then over the pavement
      if (e > 0.05) patchPoly(c0, [[mx - dy * 1.4, my + dx * 1.4], [mx - dy * 1.4 + dx * e, my + dx * 1.4 + dy * e], [mx + dy * 1.4 + dx * e, my - dx * 1.4 + dy * e], [mx + dy * 1.4, my - dx * 1.4]], hex('#6d7076'), floor, 0.1);
      onward(mx + dx * e, my + dy * e, dx, dy, 2.8, hex('#6d7076'), true);
    }
  }
  function ways(out, X0, Y0, city, b, base, onward) {
    const f = world.frame(city, b), o = world.rigid(f, 0, 0, [0, 0]), p = { x: o[0], y: o[1], ca: f.ux, sa: f.uy }, c = { out, X0, Y0, s: 8, all: true };
    const floor = (x, y) => base.top(x, y); floor.base = base.flat ? null : base;
    const W = (u, v) => [p.x + u * p.ca - v * p.sa, p.y + u * p.sa + v * p.ca], lay = (a, col) => { if (a[2] - a[0] > 0.3 && a[3] - a[1] > 0.3) patch(c, p, a, col, floor, 0.07); };
    const lot = world.carLot(city, b);      // the lane out of a car park
    if (lot && lot.lane) { const a = lot.lane, e = lot.side, d = [[0, -1], [1, 0], [0, 1], [-1, 0]][e], q = W(e === 1 ? a[2] : e === 3 ? a[0] : (a[0] + a[2]) / 2, e === 0 ? a[1] : e === 2 ? a[3] : (a[1] + a[3]) / 2); lay(a, hex('#54575c')); onward(q[0], q[1], d[0] * p.ca - d[1] * p.sa, d[0] * p.sa + d[1] * p.ca, 5, hex('#54575c'), true); }
    const auto = (world.buildings(city, b), b.extra && b.extra.auto);
    if (auto) {      // a station or showroom: its ways in and out, over the pavement to the street
      const [du, dv] = auto.dir, dx = du * p.ca - dv * p.sa, dy = du * p.sa + dv * p.ca, [x0, y0, x1, y1] = b.B;
      for (const [u, v, w] of auto.ways) {
        const e = du ? (du > 0 ? x1 - u : u - x0) : dv > 0 ? y1 - v : v - y0, h = w / 2, a = [u + du * e, v + dv * e]; lay(du ? [Math.min(u, a[0]), v - h, Math.max(u, a[0]), v + h] : [u - h, Math.min(v, a[1]), u + h, Math.max(v, a[1])], hex('#54575c'));
        const q = W(...a); onward(q[0], q[1], dx, dy, w, hex('#54575c'), true);
      }
      return null;
    }
    if (b.type === 'park' || b.type === 'cemetery') {
      const P = world.greenPaths(city, b);
      for (const [a, d, e, g, w] of P) { const L = Math.hypot(e - a, g - d) || 1, x = -(g - d) / L * w / 2, y = (e - a) / L * w / 2; patchPoly(c, [W(a + x, d + y), W(e + x, g + y), W(e - x, g - y), W(a - x, d - y)], GRAVEL, floor, 0.07); }
      for (const [a, d, , , w, out1] of P) if (out1) { const q = W(a, d); onward(q[0], q[1], out1[0] * p.ca - out1[1] * p.sa, out1[0] * p.sa + out1[1] * p.ca, w, GRAVEL); }
      if (P.length && b.type === 'park') { const [x0, y0, x1, y1] = b.B, r = Math.min(7, (x1 - x0) / 6, (y1 - y0) / 6), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; patch(c, p, [cx - r, cy - r, cx + r, cy + r], GRAVEL, floor, 0.09, true); }
      return (u, v, m) => nearStrip(P, u, v, m);
    }
    const list = world.buildings(city, b), B = b.B; if (!list.length) return null;
    let bd = null; try { bd = world.boundaries(city, b); } catch (e) { bd = null; }
    const gates = new Map();      // building -> gates on its street side, in block coordinates
    if (bd) for (const s of bd.segs) {
      if (!s.street) continue;
      const pl = bd.plots[s.plot], L = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) || 1; if (!pl || pl.bi < 0) continue;
      for (const g of s.gates) { const e = (g.s0 + g.s1) / 2 / L; if (!gates.has(pl.bi)) gates.set(pl.bi, []); gates.get(pl.bi).push({ side: s.side, u: s.a[0] + (s.b[0] - s.a[0]) * e, v: s.a[1] + (s.b[1] - s.a[1]) * e, w: Math.min(g.s1 - g.s0, 5), car: g.g && g.g.kind === 'car' }); }
    }
    list.forEach((D, i) => {
      const fr = D[7]; if (!(fr >= 0 && fr <= 3)) return;
      const hor = fr === 0 || fr === 2, lo = fr === 0 || fr === 3;                       // the street side: v0, u1, v1, u0
      const wall = [D[1], D[2], D[3], D[0]][fr], edge = [B[1], B[2], B[3], B[0]][fr], gap = Math.abs(wall - edge); if (gap < 0.7 || gap > 45) return;
      const mid = hor ? (D[0] + D[2]) / 2 : (D[1] + D[3]) / 2, a0 = hor ? D[0] : D[1], a1 = hor ? D[2] : D[3], house = D[6] <= 3 && a1 - a0 < 22;
      const clear = a => !list.some((q, k) => k !== i && q[0] < a[2] && a[0] < q[2] && q[1] < a[3] && a[1] < q[3]);
      const R = (s0, s1, d0, d1) => { const e0 = lo ? edge + d0 : edge - d1, e1 = lo ? edge + d1 : edge - d0; return hor ? [s0, e0, s1, e1] : [e0, s0, e1, s1]; };      // s along the street, d in from it
      const door = (s, w, col) => { const q = hor ? W(s, edge) : W(edge, s), d = [[0, -1], [1, 0], [0, 1], [-1, 0]][fr]; onward(q[0], q[1], d[0] * p.ca - d[1] * p.sa, d[0] * p.sa + d[1] * p.ca, w, col, col === DRIVE); };
      // steps up to the door where the floor lies above the garden; s = the door's place along the wall
      const climb = s => { const n = [[0, -1], [1, 0], [0, 1], [-1, 0]][fr], q = hor ? W(s, wall) : W(wall, s), dx = n[0] * p.ca - n[1] * p.sa, dy = n[0] * p.sa + n[1] * p.ca, l = fr === 0 || fr === 1 ? s - a0 : a1 - s, z = a1 - a0 - l; if (base.floors && base.floors[i] !== undefined) hill.toDoor(out, X0, Y0, q[0], q[1], dx, dy, gap, l, z, base.floors[i], floor); };
      const G = (gates.get(i) || []).filter(g => g.side === fr); let foot = false;
      for (const g of G) {
        const s = hor ? g.u : g.v, w = g.car ? Math.max(2.4, g.w) : house ? 1.3 : 2.2, inside = s > a0 + w / 2 && s < a1 - w / 2, col = g.car ? DRIVE : FLAG;
        const run = R(s - w / 2, s + w / 2, 0, g.car && !inside ? gap + 4 : inside ? gap : gap - 0.3); if (!clear(run)) continue;
        lay(run, col); door(s, w, col);
        if (!g.car || G.length === 1) { if (!foot) climb(inside ? s : clamp(mid, a0, a1)); foot = true; if (!inside) { const e = clamp(mid, a0, a1), k = 1.2; const side = R(Math.min(s, e), Math.max(s, e) + 0.6, Math.max(0, gap - 0.3 - k), gap - 0.3); if (clear(side)) lay(side, FLAG); } }
      }
      if (!foot) { const w = house ? 1.3 : Math.min(3.2, (a1 - a0) * 0.4), a = R(mid - w / 2, mid + w / 2, 0, gap); if (clear(a)) { lay(a, FLAG); door(mid, w, FLAG); climb(mid); } }
    });
    return null;
  }

  // ---------------------------------------------------------------- settlements
  function place(c, p) {
    let L; try { L = world.placeLayout(p); } catch (e) { return; }
    const X = L.X, W = (u, v) => [p.x + u * p.ca - v * p.sa, p.y + u * p.sa + v * p.ca];
    const strip = (a, b, d, e, w, col, lift) => { const l = Math.hypot(d - a, e - b); if (l < 0.5) return; const x = -(e - b) / l * w / 2, y = (d - a) / l * w / 2; pad(c, [W(a + x, b + y), W(d + x, e + y), W(d - x, e - y), W(a - x, b - y)], col, lift); };
    const lit = litPlace(p);
    if (lit) for (const [a, b, d, e] of X.lanes) { const l = Math.hypot(d - a, e - b) || 1, x = -(e - b) / l, y = (d - a) / l; for (const sd of [-4.1, 4.1]) strip(a + x * sd, b + y * sd, d + x * sd, e + y * sd, 1.4, PAVE, 0.165); }
    // from every house to the lane, the village street or the middle of the hamlet
    const lines = X.lanes.map(l => [...l, 4.8]); if (p.type === 'village') lines.push([L.ext[0], 0, L.ext[2], 0, (p.rw || 6) - 1]);
    if (!lines.length) lines.push([0, 0, 0, 0, 0]);
    const cuts = (a, b, d, e, me) => L.B.some((q, k) => { if (k === me) return false; for (let f = 0; f <= 1; f += 0.05) { const u = a + (d - a) * f, v = b + (e - b) * f; if (u > q[0] - 0.8 && u < q[2] + 0.8 && v > q[1] - 0.8 && v < q[3] + 0.8) return true; } return false; });
    L.B.forEach((q, i) => {
      if (/Lifeguard/.test(q[5] || '')) return;
      const mu = (q[0] + q[2]) / 2, mv = (q[1] + q[3]) / 2; let best = null;
      for (const [du, dv] of [[mu, q[1]], [q[2], mv], [mu, q[3]], [q[0], mv]]) for (const [a, b, d, e, w] of lines) {
        const dx = d - a, dy = e - b, f = clamp(((du - a) * dx + (dv - b) * dy) / (dx * dx + dy * dy || 1), 0, 1), tu = a + dx * f, tv = b + dy * f, l = Math.hypot(tu - du, tv - dv);
        if (l - w > 1 && l < (dx || dy ? 60 : 130) && (!best || l < best[0]) && !cuts(du, dv, tu, tv, i)) best = [l, du, dv, tu - (tu - du) / l * w, tv - (tv - dv) / l * w];
      }
      if (best) strip(best[1], best[2], best[3], best[4], 1.2, lit ? GRAVEL : DIRT, 0.13);
    });
  }
  // pavements beside country roads where they run through a settlement or up to a town: the stretches that have lamps
  function roads(c, marks) {
    const { X0, Y0, out } = c, lit = lamps.litAt(X0, Y0, marks);
    for (const r of world.roadsInRect(X0 - 50, Y0 - 50, X0 + CS + 50, Y0 + CS + 50)) {
      if (r.cls !== 1 && r.cls !== 2) continue;
      const P = r.trim || r.pts, T = r.trimTun, o = world.roadHalf(r) + 2.7; if (!P) continue;
      for (let k = 0; k + 3 < P.length; k += 2) {
        const ax = P[k], ay = P[k + 1], dx = P[k + 2] - ax, dy = P[k + 3] - ay, l = Math.hypot(dx, dy);
        if (l < 0.01 || (T && T[k / 2] && T[k / 2 + 1]) || Math.max(ax, ax + dx) < X0 - 10 || Math.min(ax, ax + dx) > X0 + CS + 10 || Math.max(ay, ay + dy) < Y0 - 10 || Math.min(ay, ay + dy) > Y0 + CS + 10) continue;
        const n = Math.ceil(l / 12);
        for (let i = 0; i < n; i++) for (const sd of [-1, 1]) {
          const nx = -dy / l * sd, ny = dx / l * sd, at = (f, w) => [ax + dx * f + nx * w, ay + dy * f + ny * w], m = at((i + 0.5) / n, o);
          if (m[0] < X0 - 20 || m[0] > X0 + CS + 20 || m[1] < Y0 - 20 || m[1] > Y0 + CS + 20 || !lit(m[0], m[1]) || t.meshH(m[0], m[1], 8) < 0.4 || world.riverDist(m[0], m[1]) < 5 || !lamps.offRoad(out, X0, Y0, m[0], m[1])) continue;
          pad(c, [at(i / n - 0.01, o - 0.7), at((i + 1) / n + 0.01, o - 0.7), at((i + 1) / n + 0.01, o + 0.7), at(i / n - 0.01, o + 0.7)], PAVE, 0.16);
        }
      }
    }
  }

  // ---------------------------------------------------------------- footpaths across the country
  const REACH = 2600, cache = new Map(), key = p => Math.round(p.x) + ',' + Math.round(p.y), WALKED = p => !/^(reserve|grounds|pass)$/.test(p.type);
  // a line somebody could walk: dry, not too steep, clear of rivers, railways, towns and fenced facilities
  function walkable(P) {
    let last = null;
    for (const [x, y] of P) {
      const e = world.elev(x, y, 12) * 5200; if (e < 1.5 || (last !== null && Math.abs(e - last) > 11)) return false; last = e;
      if (world.riverDist(x, y) < 12 || world.railDist(x, y) < 14 || world.cityAt(x, y)) return false;
      const s = world.siteAt(x, y); if (s) return false;
    }
    return true;
  }
  function link(p, q) {
    if (p.x > q.x || (p.x === q.x && p.y > q.y)) [p, q] = [q, p];
    const L = Math.hypot(q.x - p.x, q.y - p.y), n = Math.max(3, Math.ceil(L / 20)), ux = (q.x - p.x) / L, uy = (q.y - p.y) / L, h = SW.hash3(Math.round(p.x), Math.round(q.y), 515), ph = (h & 255) / 40;
    for (const bow of [0.05, -0.09, 0.14, -0.2]) {
      const P = []; for (let k = 0; k <= n; k++) { const f = k / n, o = Math.sin(f * Math.PI) * bow * L + Math.sin(f * Math.PI) * Math.sin(f * L / 95 + ph) * 9; P.push([p.x + ux * L * f - uy * o, p.y + uy * L * f + ux * o]); }
      if (walkable(P)) return P;
    }
    return null;
  }
  // the circular walk from a settlement
  function round(p) {
    const h = SW.hash3(Math.round(p.x), Math.round(p.y), 919), R = 160 + (h & 255), r0 = Math.min(p.rad || 120, 260) * 0.75;
    for (let q = 0; q < 6; q++) {
      const a = (h >>> 8 & 255) / 40 + q * 1.05, cx = p.x + Math.cos(a) * (R + r0), cy = p.y + Math.sin(a) * (R + r0), n = Math.ceil(R * TAU / 20), P = [[p.x, p.y]];
      for (let k = 0; k <= n; k++) { const f = a + Math.PI + k / n * TAU, w = R * (1 + 0.16 * Math.sin((k / n) * TAU * 3) * Math.sin(k / n * Math.PI)); P.push([cx + Math.cos(f) * w, cy + Math.sin(f) * w]); }
      const S = []; for (let f = 0; f < 1; f += 20 / r0) S.push([p.x + (P[1][0] - p.x) * f, p.y + (P[1][1] - p.y) * f]);
      const all = S.concat(P.slice(1)); if (walkable(all)) return all;
    }
    return null;
  }
  function trailsOf(p) {
    const k = key(p); if (cache.has(k)) return cache.get(k);
    if (cache.size > 4000) cache.clear();
    const out = [], near = world.placesInRect(p.x - REACH, p.y - REACH, p.x + REACH, p.y + REACH).filter(q => q !== p && key(q) !== k && WALKED(q)).map(q => [Math.hypot(q.x - p.x, q.y - p.y), q]).filter(q => q[0] < REACH && q[0] > 150).sort((a, b) => a[0] - b[0]);
    for (const [, q] of near.slice(0, 4)) { const P = link(p, q); if (P) { const a = key(p), b = key(q); out.push({ id: a < b ? a + '|' + b : b + '|' + a, P }); } if (out.length > 1) break; }
    if (p.type !== 'toll' && p.type !== 'rest') { const P = round(p); if (P) out.push({ id: k, P }); }
    cache.set(k, out);
    return out;
  }
  function trails(c) {
    const { X0, Y0, out } = c, seen = new Set(); out.trails = [];
    for (const p of world.placesInRect(X0 - REACH, Y0 - REACH, X0 + CS + REACH, Y0 + CS + REACH)) {
      if (!WALKED(p) || Math.abs(p.x - X0 - CS / 2) > REACH + 300 || Math.abs(p.y - Y0 - CS / 2) > REACH + 300) continue;
      for (const { id, P } of trailsOf(p)) {
        if (seen.has(id)) continue; seen.add(id);
        for (let k = 0; k + 1 < P.length; k++) {
          const a = P[k], b = P[k + 1]; if (Math.max(a[0], b[0]) < X0 - 3 || Math.min(a[0], b[0]) > X0 + CS + 3 || Math.max(a[1], b[1]) < Y0 - 3 || Math.min(a[1], b[1]) > Y0 + CS + 3) continue;
          const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, z = P[k + 2] || b, y0 = P[k - 1] || a, N = (g, h) => { const m = Math.hypot(h[0] - g[0], h[1] - g[1]) || 1; return [-(h[1] - g[1]) / m * 0.8, (h[0] - g[0]) / m * 0.8]; }, na = N(y0, b), nb = N(a, z);
          if (out.blds.some(q => { for (const f of [0, 0.25, 0.5, 0.75, 1]) { const dx = a[0] + (b[0] - a[0]) * f - q.x, dy = a[1] + (b[1] - a[1]) * f - q.y; if (Math.abs(dx * q.ux + dy * q.uy) < q.ha + 1 && Math.abs(-dx * q.uy + dy * q.ux) < q.hc + 1) return true; } return false; })) continue;
          pad(c, [[a[0] + na[0], a[1] + na[1]], [b[0] + nb[0], b[1] + nb[1]], [b[0] - nb[0], b[1] - nb[1]], [a[0] - na[0], a[1] - na[1]]], DIRT, 0.12);
          out.trails.push([a[0], a[1], b[0], b[1], l]);
        }
      }
    }
  }
  // after the crops are cut along the paths exactly: wild trees keep off them by the coarse grid
  function keepTrees(out, X0, Y0) {
    for (const [ax, ay, bx, by, l] of out.trails || []) for (let f = 0; f <= l; f += 4) { const x = ax + (bx - ax) * f / l, y = ay + (by - ay) * f / l; if (x >= X0 && x < X0 + CS && y >= Y0 && y < Y0 + CS) occMark(out.occ, X0, Y0, x, y, 1.2); }
  }
  // the open country of a chunk: called before crops and wild trees are set, so they keep off the paths
  function* country(out, X0, Y0, s, marks) {
    const c = { out, X0, Y0, s };
    if (s === 8) { for (const p of marks.places) place(c, p); roads(c, marks); yield; }
    trails(c); yield;
  }
  return { pavements, block, country, keepTrees };
}
