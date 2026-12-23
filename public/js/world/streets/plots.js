// From a block (a polygon inside its pavements) to straight building plots: strips of plots along its street sides,
// or the largest rectangle in it for anything that needs one piece of land (stations, schools, stadiums, slab estates).
// A plot area is { x, y, ux, uy, w, d, id }: centre, direction along the street, width along it, depth; its first side
// (v = -d/2) is the street side, id the street it faces.

import { area, orientedBox } from './geom.js';

// strips along the street edges of K, `depth` deep; stay clear of the circles (turning circles, roundabouts)
export function strips(K, depth, circles = [], minW = 10) {
  const n = K.length, runs = [];
  // neighbouring edges that hardly turn (a curving street) share a strip, up to ~ 45 m of it
  let start = 0;
  const dir = i => Math.atan2(K[(i + 1) % n][1] - K[i][1], K[(i + 1) % n][0] - K[i][0]);
  const turn = i => { let t = dir(i % n) - dir((i + n - 1) % n); if (t > Math.PI) t -= 2 * Math.PI; if (t < -Math.PI) t += 2 * Math.PI; return Math.abs(t); };
  for (let i = 0; i < n; i++) if (turn(i) > 0.3) { start = i; break; }
  for (let q = 0; q < n;) {
    const i = (start + q) % n, cls = K[i][2];
    let m = 1, sum = 0, len = Math.hypot(K[(i + 1) % n][0] - K[i][0], K[(i + 1) % n][1] - K[i][1]);
    while (q + m < n) {
      const e = (i + m) % n, t = turn(e), l = Math.hypot(K[(e + 1) % n][0] - K[e][0], K[(e + 1) % n][1] - K[e][1]);
      if (t + sum > 0.2 || K[e][2].id !== cls.id || (t > 0.03 && len + l > 48)) break;
      sum += t; len += l; m++;
    }
    if (cls.w > 0 || cls.main) runs.push({ a: K[i], b: K[(i + m) % n], id: cls.id, len, i, m });
    q += m;
  }
  runs.sort((a, b) => b.len - a.len);
  const out = [];
  for (const R of runs) {
    let ux = R.b[0] - R.a[0], uy = R.b[1] - R.a[1];
    const L = Math.hypot(ux, uy); if (L < minW) continue;
    ux /= L; uy /= L;
    // a street that bows into the block pushes its strip back
    let sag = 0; for (let k = 1; k < R.m; k++) { const p = K[(R.i + k) % n]; sag = Math.max(sag, -(p[0] - R.a[0]) * uy + (p[1] - R.a[1]) * ux); }
    if (sag > depth * 0.3) continue;
    const at = (s, v) => [R.a[0] + ux * s - uy * (v + sag), R.a[1] + uy * s + ux * (v + sag)];
    // the outline and everything in the way, in the strip's own frame (s along the street, v into the block)
    const Q = K.map(p => { const dx = p[0] - R.a[0], dy = p[1] - R.a[1]; return [dx * ux + dy * uy, -dx * uy + dy * ux - sag]; });
    const disc = circles.map(c => { const dx = c.x - R.a[0], dy = c.y - R.a[1]; return [dx * ux + dy * uy, -dx * uy + dy * ux - sag, (c.r + 1.5) ** 2]; }).filter(c => c[0] > -40 && c[0] < L + 40 && c[1] > -40 && c[1] < depth + 40);
    const taken = out.map(o => { const dx = o.x - R.a[0], dy = o.y - R.a[1]; return { s: dx * ux + dy * uy, v: -dx * uy + dy * ux - sag, c: o.ux * ux + o.uy * uy, e: -o.ux * uy + o.uy * ux, w: o.w / 2 + 0.6, d: o.d / 2 + 0.6 }; })
      .filter(o => { const r = Math.hypot(o.w, o.d); return o.s > -r && o.s < L + r && o.v > -r && o.v < depth + r; });
    const X = [];
    // rule out the sample points of one row that are outside the block or taken
    const row = (v, N, ok) => {
      X.length = 0;
      for (let i = 0, k = n - 1; i < n; k = i++) if ((Q[i][1] > v) !== (Q[k][1] > v)) X.push((Q[k][0] - Q[i][0]) * (v - Q[i][1]) / (Q[k][1] - Q[i][1]) + Q[i][0]);
      X.sort((p, q) => p - q);
      for (let k = 0, x = 0; k <= N; k++) {
        const s = L * k / N;
        while (x < X.length && X[x] <= s) x++;
        if (!ok[k]) continue;
        if (x % 2 === 0) { ok[k] = false; continue; }
        for (const c of disc) if ((s - c[0]) ** 2 + (v - c[1]) ** 2 < c[2]) { ok[k] = false; break; }
        for (const o of taken) { const p = s - o.s, q = v - o.v; if (Math.abs(p * o.c + q * o.e) < o.w && Math.abs(-p * o.e + q * o.c) < o.d) { ok[k] = false; break; } }
      }
    };
    for (const D of [depth, depth * 0.72, depth * 0.5]) {
      if (D < minW) break;
      const N = Math.ceil(L / 1.5), M = Math.max(2, Math.ceil(D / 4)), ok = new Array(N + 1).fill(true);
      for (let v = 0; v <= M; v++) row(0.25 + (D - 0.25) * v / M, N, ok);
      let got = 0;
      for (let k = 0; k <= N;) {
        if (!ok[k]) { k++; continue; }
        let e = k; while (e < N && ok[e + 1]) e++;
        const w = (e - k) / N * L;
        if (w >= Math.max(minW, D)) { const p = at((k + e) / 2 / N * L, 0.25 + D / 2); out.push({ x: p[0], y: p[1], ux, uy, w, d: D - 0.25, id: R.id }); taken.push({ s: (k + e) / 2 / N * L, v: 0.25 + D / 2, c: 1, e: 0, w: w / 2 + 0.6, d: (D - 0.25) / 2 + 0.6 }); got += w; }
        k = e + 1;
      }
      if (got > L * 0.35) break;
    }
  }
  return out;
}

// the largest rectangle inside K, its first side toward a street
export function innerRect(K, long = false) {
  const n = K.length, E = [];
  for (let i = 0; i < n; i++) { const a = K[i], b = K[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > 6) E.push([l, (b[0] - a[0]) / l, (b[1] - a[1]) / l, a[2]]); }
  E.sort((a, b) => b[0] - a[0]);
  const box = orientedBox(K), dirs = [];
  // the long edges' directions and the box's, each once (a right angle apart is the same)
  for (const [x, y] of [...E.slice(0, 3).map(e => [e[1], e[2]]), ...(box ? [[box.ux, box.uy]] : [])]) if (!dirs.some(d => { const k = Math.abs(d[0] * x + d[1] * y); return k > 0.998 || k < 0.06; })) dirs.push([x, y]);
  let best = null;
  for (const [ux, uy] of dirs) {
    let s0 = 1e30, s1 = -1e30, t0 = 1e30, t1 = -1e30;
    const Q = [];
    for (const [x, y] of K) { const s = x * ux + y * uy, t = -x * uy + y * ux; Q.push(s, t); if (s < s0) s0 = s; if (s > s1) s1 = s; if (t < t0) t0 = t; if (t > t1) t1 = t; }
    const N = 22, ds = (s1 - s0) / N, dt = (t1 - t0) / N, h = new Int16Array(N + 1).fill(-1);
    // largest rectangle of lattice points inside K, row by row
    for (let j = 0; j <= N; j++) {
      const t = t0 + dt * Math.min(N - 0.02, Math.max(0.02, j));
      // where this row crosses the outline: inside between the 1st and 2nd crossing, the 3rd and 4th...
      const X = [];
      for (let i = 0, k = Q.length - 2; i < Q.length; k = i, i += 2) if ((Q[i + 1] > t) !== (Q[k + 1] > t)) X.push((Q[k] - Q[i]) * (t - Q[i + 1]) / (Q[k + 1] - Q[i + 1]) + Q[i]);
      X.sort((a, b) => a - b);
      for (let i = 0, k = 0; i <= N; i++) { const s = s0 + ds * Math.min(N - 0.02, Math.max(0.02, i)); while (k < X.length && X[k] <= s) k++; h[i] = k % 2 ? h[i] + 1 : -1; }
      for (let i = 0; i <= N; i++) {
        let m = 1e9;
        for (let e = i; e <= N && h[e] > 0; e++) {
          m = Math.min(m, h[e]);
          const w = (e - i) * ds, d = m * dt, A = w * d * (long && Math.max(w, d) < 280 ? 0.3 : 1);
          if (w > 8 && d > 8 && (!best || A > best.A)) best = { A, s: s0 + (i + e) / 2 * ds, t: t0 + (j - m / 2) * dt, w: w - 0.8, d: d - 0.8, ux, uy };
        }
      }
    }
  }
  if (!best) return null;
  const { ux, uy, w, d, s, t } = best, x = s * ux - t * uy, y = s * uy + t * ux;
  // turn it so that its first side faces the nearest street, the long side if the choice is close
  let R = null;
  for (let q = 0; q < 4; q++) {
    const c = [1, 0, -1, 0][q], e = [0, 1, 0, -1][q], vx = ux * c - uy * e, vy = uy * c + ux * e, W = q % 2 ? d : w, D = q % 2 ? w : d;
    const px = x + vy * D / 2, py = y - vx * D / 2;      // the middle of its first side
    let g = 1e30, id = -1;
    for (let i = 0; i < n; i++) if (K[i][2].w > 0 || K[i][2].main) { const l = dist(px, py, K[i], K[(i + 1) % n]) - (K[i][2].main ? 6 : 0); if (l < g) { g = l; id = K[i][2].id; } }
    g += W < D ? (long ? 1000 : 8) : 0;
    if (!R || g < R.g) R = { g, x, y, ux: vx, uy: vy, w: W, d: D, id };
  }
  delete R.g; R.fill = w * d / area(K);
  return R;
}
function dist(x, y, a, b) {
  const ex = b[0] - a[0], ey = b[1] - a[1], l2 = ex * ex + ey * ey || 1;
  let t = ((x - a[0]) * ex + (y - a[1]) * ey) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
  return Math.hypot(x - a[0] - ex * t, y - a[1] - ey * t);
}
