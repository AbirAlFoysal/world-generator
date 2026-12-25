// Building on slopes, in 3D: plots cut into level terraces behind retaining walls, steps up to front doors, the lower storeys a
// house has on its downhill side, and public stairways between streets. Which streets those are: ../world/streets/engines.js (terraces).

import { clamp, hex } from './config.js';

const STONE = hex('#a39b8e'), TREAD = hex('#c9c3b6'), RISER = hex('#a8a194'), RAIL = hex('#4a4f54');
export const WALL_STONE = STONE;
const RISE = 0.17, STEP = 0.3, GAP = 0.02;      // a step; the width a terrace's wall takes on the ground

// t = { world, box, groundH, finish }
export function createHillside(t) {
  const { world, box, groundH, finish } = t;

  // ---------------------------------------------------------------- terraces
  // The base of a plot area on a slope. Its top is one level per plot and row: garden, house, back yard. The front garden is no
  // terrace: it runs from the pavement to the foot of the house as the ground does. Levels are never below the ground, and where
  // the street is the higher side the house starts at the street's level.
  function terraces(c, b, map, unmap, rect, streetH, shelves = []) {
    const [u0, v0, u1, v1] = rect, list = world.buildings(c, b), p = [0, 0];
    const need = (u, v) => { map(u, v, p); return Math.max(groundH(p[0], p[1]) + 0.06, streetH ? streetH(u, v) + 0.15 : -1e9); };
    const by = [...list].filter(B => B[2] - B[0] > 1 && B[3] - B[1] > 1).sort((a, d) => a[0] - d[0]);
    const row = by.length > 0 && by.every((B, i) => B[7] === 0 && (!i || B[0] > by[i - 1][2] - 0.4));
    // how much the ground falls along u and v
    let fu = 0, fv = 0; for (const f of [0.1, 0.5, 0.9]) { const u = u0 + (u1 - u0) * f, v = v0 + (v1 - v0) * f; fu += Math.abs(need(u1, v) - need(u0, v)) / (u1 - u0) / 3; fv += Math.abs(need(u, v1) - need(u, v0)) / (v1 - v0) / 3; }
    const split = (L, fall) => { const out = [L[0]]; for (let k = 0; k + 1 < L.length; k++) { const w = L[k + 1] - L[k], n = Math.max(1, Math.min(Math.floor(w / 5), Math.ceil(Math.max(w * fall / 1.7, w / 30)))); for (let i = 1; i <= n; i++) out.push(L[k] + w * i / n); } return out; };
    let cu = [u0], cv = [v0], front = false;
    if (row) {
      for (let i = 0; i + 1 < by.length; i++) { const m = (by[i][2] + by[i + 1][0]) / 2; if (m - cu[cu.length - 1] > 2) cu.push(m); }
      const a = Math.min(...by.map(B => B[1])) - 0.05, z = Math.max(...by.map(B => B[3])) + 0.8; front = a - v0 > 0.8;
      if (front) cv.push(a); if (v1 - z > 1.2) { cv.push(...split([z, v1], fv).slice(0, -1)); }
    }
    cu.push(u1); cv.push(v1); if (!row) { cu = split(cu, fu); cv = split(cv, fv); }
    // shelves for cars: their edges are walls too
    const insert = (L, x) => { if (x > L[0] + 0.05 && x < L[L.length - 1] - 0.05 && !L.some(y => Math.abs(y - x) < 0.05)) { L.push(x); L.sort((p1, p2) => p1 - p2); } };
    for (const { r } of shelves) { insert(cu, r[0]); insert(cu, r[2]); insert(cv, r[1]); insert(cv, r[3]); }
    const nu = cu.length - 1, nv = cv.length - 1, Z = [], shelf = k => { const u = (cu[k % nu] + cu[k % nu + 1]) / 2, v = (cv[(k / nu) | 0] + cv[((k / nu) | 0) + 1]) / 2; return shelves.find(({ r }) => u > r[0] && u < r[2] && v > r[1] && v < r[3]); };
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      let h = -1e9; const a = Math.max(1, Math.ceil((cu[i + 1] - cu[i]) / 2)), d = Math.max(1, Math.ceil((cv[j + 1] - cv[j]) / 2));
      for (let y = 0; y <= d; y++) for (let x = 0; x <= a; x++) h = Math.max(h, need(cu[i] + (cu[i + 1] - cu[i]) * x / a, cv[j] + (cv[j + 1] - cv[j]) * y / d));
      Z.push(h);
    }
    // neighbours share a level where the ground allows it
    const lo = Math.min(...Z); for (let k = 0; k < Z.length; k++) Z[k] = lo + Math.ceil((Z[k] - lo) / 0.35 - 1e-6) * 0.35;
    // every building stands on one level
    if (!row || shelves.length) for (let pass = 0; pass < 3; pass++) for (const B of by) {
      const on = []; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) if (cu[i] < B[2] && cu[i + 1] > B[0] && cv[j] < B[3] && cv[j + 1] > B[1]) if (!shelf(j * nu + i)) on.push(j * nu + i);
      if (!on.length) continue;
      const m = Math.max(...on.map(k => Z[k])); for (const k of on) Z[k] = m;
    }
    // every line between two terraces is a pair of lines, the wall between them
    const twice = L => L.flatMap((x, k) => k && k < L.length - 1 ? [x - GAP / 2, x + GAP / 2] : [x]), U = twice(cu), V = twice(cv), H = new Float64Array(U.length * V.length);
    for (let j = 0; j < V.length; j++) for (let i = 0; i < U.length; i++) H[j * U.length + i] = Z[(j >> 1) * nu + (i >> 1)];
    if (front) {
      for (const j of [0, 1]) for (let i = 0; i < U.length; i++) { let h = -1e9; for (let x = -3; x <= 3; x++) h = Math.max(h, need(clamp(U[i] + x * 0.5, u0, u1), cv[j])); H[j * U.length + i] = h; }
      // the ground between two nodes may bulge: lift both ends until it is covered
      for (let i = 0; i + 1 < U.length; i++) for (const j of [0, 1]) { const a = j * U.length + i, w = U[i + 1] - U[i]; if (w < 0.1) continue; let up = 0; for (let x = 1; x < 6; x++) up = Math.max(up, need(U[i] + w * x / 6, cv[j]) - H[a] - (H[a + 1] - H[a]) * x / 6); H[a] += up; H[a + 1] += up; }
      for (let i = 0; i < U.length; i++) { const k = 2 * U.length + i, m = Math.max(H[U.length + i], H[U.length + (i % 2 ? i - 1 : Math.min(i + 1, U.length - 1))]); if (H[k] < m) { const col = i >> 1; for (const q of [col * 2, col * 2 + 1]) if (q < U.length) for (const j of [2, 3]) if (j < V.length) H[j * U.length + q] = Math.max(H[j * U.length + q], m); } }
    }
    for (let k = 0; k < Z.length; k++) { const s = shelf(k); if (s) for (const j of [0, 1]) for (const i of [0, 1]) { const a = (k % nu) * 2 + i, d = ((k / nu) | 0) * 2 + j; if (a < U.length && d < V.length) H[d * U.length + a] = Math.max(s.z(U[a], V[d]), need(U[a], V[d]) - 0.1); } }
    const q = [0, 0]; return { ...finish(map, unmap, rect, streetH, U, V, H), steps: true, around: (x, y) => { unmap(x, y, q); return streetH ? streetH(clamp(q[0], u0 - 6, u1 + 6), clamp(q[1], v0 - 6, v1 + 6)) : groundH(x, y); } };
  }

  // The level of a car area (world.carAreas) at (u, v): it meets the street at the kerb and may then climb or fall a little towards
  // the land behind; a car park lies as high as the end of its lane. h(u, v) = the street surface.
  function shelf(a, h) {
    const { side, r, kind } = a, hor = side === 0 || side === 2, s0 = hor ? r[0] : r[1], s1 = hor ? r[2] : r[3], D = hor ? r[3] - r[1] : r[2] - r[0], M = [], n = Math.max(1, Math.ceil((s1 - s0) / 2));
    if (a.via && a.via.z) { const v = a.via.r, z = a.via.z(side === 1 ? v[0] : side === 3 ? v[2] : (v[0] + v[2]) / 2, side === 0 ? v[3] : side === 2 ? v[1] : (v[1] + v[3]) / 2); return () => z; }
    const edge = s => hor ? h(s, side ? r[3] : r[1]) : h(side === 1 ? r[2] : r[0], s), back = s => hor ? h(s, side ? r[1] : r[3]) : h(side === 1 ? r[0] : r[2], s);
    for (let k = 0; k <= n; k++) M.push(edge(s0 + (s1 - s0) * k / n) + 0.15);
    const mid = (s0 + s1) / 2, most = { drive: 0.15, yard: 0.08, lane: 0.12, bays: 0.03, auto: 0.03, lot: 0.04 }[kind], g = clamp((back(mid) - edge(mid)) / D, -most, most);
    return (u, v) => { const s = clamp(((hor ? u : v) - s0) / (s1 - s0), 0, 1) * n, k = Math.min(n - 1, Math.floor(s)), d = side === 0 ? v - r[1] : side === 1 ? r[2] - u : side === 2 ? r[3] - v : u - r[0]; return M[k] + (M[k + 1] - M[k]) * (s - k) + g * Math.max(0, d); };
  }

  // ---------------------------------------------------------------- steps
  // a flight from (x, y) at height z0 up to z1 along (dx, dy): solid steps of width w; returns its length
  function flight(out, X0, Y0, x, y, dx, dy, w, z0, z1, tread, rails = 3) {
    const n = Math.max(1, Math.ceil((z1 - z0) / RISE)), O = out.obj;
    for (let k = 0; k < n; k++) box(O, x + dx * (k + 0.5) * tread - X0, y + dy * (k + 0.5) * tread - Y0, dx, dy, tread / 2, w / 2, z0 - 0.4, z0 + (z1 - z0) * (k + 1) / n, k % 2 ? TREAD : STONE, TREAD);
    if (n > 3) for (const s of [1, 2]) if (rails & s) rail(out, X0, Y0, x, y, x + dx * n * tread, y + dy * n * tread, z0 + RISE, z1, (s === 1 ? 1 : -1) * (w / 2 - 0.05), dx, dy);
    return n * tread;
  }
  function rail(out, X0, Y0, ax, ay, bx, by, za, zb, off, dx, dy) {
    const O = out.obj, ox = -dy * off, oy = dx * off, L = Math.hypot(bx - ax, by - ay), m = Math.max(1, Math.round(L / 2.2)), A = [ax + ox - X0, ay + oy - Y0], B = [bx + ox - X0, by + oy - Y0];
    for (let k = 0; k <= m; k++) { const f = k / m, z = za + (zb - za) * f; box(O, A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f, dx, dy, 0.03, 0.03, z - 0.2, z + 0.95, RAIL); }
    for (const h of [0.9, 0.5]) O.quad([A[0], za + h, A[1]], [B[0], zb + h, B[1]], [B[0], zb + h + 0.07, B[1]], [A[0], za + h + 0.07, A[1]], RAIL);
  }
  // From the gate to the door: (x, y) is the foot of the wall, (dx, dy) looks out to the street, gap = metres to the edge of the plot,
  // left / right = wall there is on either side. Steps go straight out where they fit, else along the front of the house.
  function toDoor(out, X0, Y0, x, y, dx, dy, gap, left, right, floor, top) {
    // a house set back from the edge of its terrace: the steps begin at that edge
    let e = 0; for (let d = 0.1; d < gap - 0.5; d += 0.1) if (top(x + dx * d, y + dy * d) > floor - 0.3) e = d; else if (e || d > 0.3) break;
    if (e) { x += dx * (e + 0.05); y += dy * (e + 0.05); gap -= e + 0.05; }
    const yard = d => top(x + dx * d, y + dy * d), ground = yard(Math.min(gap * 0.6, 1.2)), up = floor - ground; if (up < 0.22) return;
    const O = out.obj, n = Math.ceil(up / RISE), w = Math.min(1.25, Math.max(0.9, gap - 0.15)), land = Math.min(1.1, gap * 0.5);
    let tx = -dy, ty = dx;
    if (gap >= n * STEP + 0.9) {      // straight out
      const z0 = yard(land + n * STEP); box(O, x + dx * land / 2 - X0, y + dy * land / 2 - Y0, dx, dy, land / 2, 0.8, ground - 0.6, floor, STONE, TREAD);
      flight(out, X0, Y0, x + dx * (land + Math.ceil((floor - z0) / RISE) * STEP), y + dy * (land + Math.ceil((floor - z0) / RISE) * STEP), -dx, -dy, 1.5, z0, floor, STEP);
    } else {
      const way = right >= left ? 1 : -1, room = Math.max(left, right) - 0.8, tread = clamp(room / n, 0.2, STEP); tx *= way; ty *= way;
      const cx = x + dx * w / 2, cy = y + dy * w / 2, l = n * tread; box(O, cx - X0, cy - Y0, tx, ty, 0.75, w / 2, Math.min(ground, yard(0.1)) - 0.6, floor, STONE, TREAD);
      const fx = cx + tx * (0.75 + l), fy = cy + ty * (0.75 + l); flight(out, X0, Y0, fx, fy, -tx, -ty, w, Math.min(top(fx, fy), floor - 0.1), floor, tread, way > 0 ? 1 : 2);
      rail(out, X0, Y0, cx - tx * 0.75, cy - ty * 0.75, cx + tx * 0.75, cy + ty * 0.75, floor, floor, (way > 0 ? -1 : 1) * (w / 2 - 0.05), tx, ty);
    }
  }
  // how many storeys show below the entrance floor on the downhill side
  function lower(base, f, p, ha, hc, floor, fh) {
    const vx = -f.uy, vy = f.ux; let low = floor;
    for (const [a, d] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = p[0] + f.ux * a * (ha + 0.9) + vx * d * (hc + 0.9), y = p[1] + f.uy * a * (ha + 0.9) + vy * d * (hc + 0.9); low = Math.min(low, base.covers && !base.covers(x, y) ? base.around ? base.around(x, y) : groundH(x, y) : base.top(x, y)); }
    return Math.max(0, Math.floor((floor - low + 0.4) / fh));
  }

  // a public stairway: at(s, d) = the point s along the kerb and d out from it, from s0 to s1, 2 * half wide; H = the street surface
  function stairway(out, X0, Y0, at, s0, s1, half, H) {
    const L = s1 - s0; if (L < 1) return; const m = Math.max(1, Math.ceil(L / 2)), Z = [];
    for (let k = 0; k <= m; k++) { let z = -1e9; for (const d of [0, half, 2 * half]) { const q = at(s0 + L * k / m, d); z = Math.max(z, H(q[0], q[1])); } Z.push(z + 0.05); }
    const F = out.flat, O = out.obj, P = (s, d, z) => { const q = at(s, d); return [q[0] - X0, z, q[1] - Y0]; };
    let prev = null;
    for (let k = 0; k < m; k++) {
      const a = Z[k], b = Z[k + 1], l = L / m, n = clamp(Math.ceil(Math.abs(b - a) / RISE), 1, 9), up = b >= a;
      for (let i = 0; i < n; i++) {
        const x = s0 + l * (k + i / n), y = s0 + l * (k + (i + 1) / n), z = up ? a + (b - a) * (i + 1) / n : a + (b - a) * i / n, A = P(x, 0, z), B = P(y, 0, z), C = P(y, 2 * half, z), D = P(x, 2 * half, z);
        F.quad(A, B, C, D, TREAD);
        if (prev !== null && Math.abs(prev - z) > 0.02) { const c = P(prev < z ? y : x - 0.3, half, z); O.wall(A[0], A[2], D[0], D[2], Math.min(prev, z) - 0.05, Math.max(prev, z), RISER, 0, 0, 0, c[0], c[2]); }
        const M = P((x + y) / 2, half, z); O.wall(A[0], A[2], B[0], B[2], z - 0.7, z, STONE, 0, 0, 0, M[0], M[2]); O.wall(D[0], D[2], C[0], C[2], z - 0.7, z, STONE, 0, 0, 0, M[0], M[2]);
        prev = z;
      }
      // handrails on both sides, a third in the middle of a wide one
      const e0 = at(s0 + l * k, 0), e1 = at(s0 + l * (k + 1), 0), g = Math.hypot(e1[0] - e0[0], e1[1] - e0[1]) || 1, dx = (e1[0] - e0[0]) / g, dy = (e1[1] - e0[1]) / g;
      if (Math.abs(Z[m] - Z[0]) > 0.8) for (const d of half > 2 ? [0.1, half, 2 * half - 0.1] : [0.1, 2 * half - 0.1]) { const u = at(s0 + l * k, d), v = at(s0 + l * (k + 1), d); rail(out, X0, Y0, u[0], u[1], v[0], v[1], a, b, 0, dx, dy); }
    }
  }
  return { terraces, shelf, toDoor, lower, stairway };
}
