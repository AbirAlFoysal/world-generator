// Plane geometry for the street network: spatial hash, planar graph and its faces, polygon inset / split / tests.
// Polygons are arrays of [x, y, cls]: cls describes the edge that STARTS at that vertex. All faces run counter-clockwise.

export const area = P => {
  let a = 0;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) a += P[j][0] * P[i][1] - P[i][0] * P[j][1];
  return a / 2;
};
export function inside(P, x, y) {
  let c = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const yi = P[i][1], yj = P[j][1];
    if ((yi > y) !== (yj > y) && x < (P[j][0] - P[i][0]) * (y - yi) / (yj - yi) + P[i][0]) c = !c;
  }
  return c;
}
export function bbox(P) {
  let x0 = 1e30, y0 = 1e30, x1 = -1e30, y1 = -1e30;
  for (const p of P) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }
  return [x0, y0, x1, y1];
}
export function centroid(P) {
  let a = 0, x = 0, y = 0;
  const ox = P[0][0], oy = P[0][1];
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const ax = P[j][0] - ox, ay = P[j][1] - oy, bx = P[i][0] - ox, by = P[i][1] - oy, k = ax * by - bx * ay;
    a += k; x += (ax + bx) * k; y += (ay + by) * k;
  }
  return Math.abs(a) < 1e-9 ? [ox, oy] : [ox + x / (3 * a), oy + y / (3 * a)];
}
// where segments ab and cd cross: [t on ab, u on cd] or null
export function cross(a, b, c, d) {
  const rx = b[0] - a[0], ry = b[1] - a[1], sx = d[0] - c[0], sy = d[1] - c[1], den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-9) return null;
  const qx = c[0] - a[0], qy = c[1] - a[1], t = (qx * sy - qy * sx) / den, u = (qx * ry - qy * rx) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [t, u] : null;
}
export function isSimple(P) {
  const n = P.length;
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
    if (i === 0 && j === n - 1) continue;
    if (cross(P[i], P[i + 1], P[j], P[(j + 1) % n])) return false;
  }
  return true;
}
// smallest rectangle around the polygon, over the directions of its edges: { ux, uy, a, b, cx, cy }, a >= b, u along a
export function orientedBox(P) {
  let best = null;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    let ux = P[i][0] - P[j][0], uy = P[i][1] - P[j][1];
    const l = Math.hypot(ux, uy);
    if (l < 1) continue;
    ux /= l; uy /= l;
    let s0 = 1e30, s1 = -1e30, t0 = 1e30, t1 = -1e30;
    for (const [x, y] of P) { const s = x * ux + y * uy, t = -x * uy + y * ux; if (s < s0) s0 = s; if (s > s1) s1 = s; if (t < t0) t0 = t; if (t > t1) t1 = t; }
    const A = (s1 - s0) * (t1 - t0);
    if (!best || A < best.A) {
      const s = (s0 + s1) / 2, t = (t0 + t1) / 2;
      best = { A, ux, uy, a: s1 - s0, b: t1 - t0, cx: s * ux - t * uy, cy: s * uy + t * ux };
    }
  }
  if (best && best.b > best.a) best = { A: best.A, ux: -best.uy, uy: best.ux, a: best.b, b: best.a, cx: best.cx, cy: best.cy };
  return best;
}
// cut a simple polygon in two along the line through (x, y) with direction (dx, dy); the new edges get class `cls`
export function split(P, x, y, dx, dy, cls) {
  const n = P.length, hits = [];
  for (let i = 0; i < n; i++) {
    const a = P[i], b = P[(i + 1) % n];
    const sa = (a[0] - x) * dy - (a[1] - y) * dx, sb = (b[0] - x) * dy - (b[1] - y) * dx;
    if ((sa > 0) === (sb > 0)) continue;
    const t = sa / (sa - sb), px = a[0] + (b[0] - a[0]) * t, py = a[1] + (b[1] - a[1]) * t;
    hits.push({ i, px, py, s: (px - x) * dx + (py - y) * dy });
  }
  if (hits.length < 2) return null;
  hits.sort((p, q) => p.s - q.s);
  // the chord (between consecutive crossings) nearest to the cut point: a concave polygon is still cut in exactly two
  let k = 0, bd = 1e30;
  for (let j = 0; j + 1 < hits.length; j += 2) { const d = Math.max(hits[j].s, -hits[j + 1].s, 0); if (d < bd) { bd = d; k = j; } }
  let A = hits[k], B = hits[k + 1];
  if (A.i > B.i) { const t = A; A = B; B = t; }
  if (A.i === B.i) return null;
  const one = [[A.px, A.py, P[A.i][2]]], two = [[B.px, B.py, P[B.i][2]]];
  for (let i = A.i + 1; i <= B.i; i++) one.push(P[i]);
  one.push([B.px, B.py, cls]);
  for (let i = B.i + 1; i <= A.i + n; i++) two.push(P[i % n]);
  two.push([A.px, A.py, cls]);
  return [tidy(one), tidy(two)];
}
// drop repeated points
export function tidy(P) {
  const out = [];
  for (let i = 0; i < P.length; i++) { const q = P[(i + 1) % P.length]; if (Math.hypot(P[i][0] - q[0], P[i][1] - q[1]) > 0.05) out.push(P[i]); }
  return out;
}
// drop points that lie on the straight line between their neighbours (same edge class only)
export function straighten(P, tol) {
  const out = P.slice();
  for (let i = 0; i < out.length && out.length > 4;) {
    const n = out.length, a = out[(i + n - 1) % n], b = out[i], c = out[(i + 1) % n];
    const dx = c[0] - a[0], dy = c[1] - a[1], l = Math.hypot(dx, dy) || 1;
    if (a[2] === b[2] && l < 70 && Math.abs((b[0] - a[0]) * dy - (b[1] - a[1]) * dx) / l < tol) out.splice(i, 1); else i++;
  }
  return out;
}
// move every edge inwards by its own distance d(cls); null when nothing sensible is left
export function inset(P, d) {
  let E = [];
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l < 0.05) continue;
    const ux = (b[0] - a[0]) / l, uy = (b[1] - a[1]) / l, k = d(a[2]);
    E.push({ x: a[0] - uy * k, y: a[1] + ux * k, ux, uy, cls: a[2] });
  }
  while (E.length >= 3) {
    const n = E.length, V = [];
    for (let i = 0; i < n; i++) {
      const e = E[(i + n - 1) % n], f = E[i], den = e.ux * f.uy - e.uy * f.ux;
      if (Math.abs(den) < 0.02) { V.push([f.x, f.y, f.cls]); continue; }     // (nearly) in line: no real corner
      const t = ((f.x - e.x) * f.uy - (f.y - e.y) * f.ux) / den;
      V.push([e.x + e.ux * t, e.y + e.uy * t, f.cls]);
    }
    // an edge that has turned round has shrunk to nothing: remove the worst one and try again
    let worst = -1, wv = -1e-6;
    for (let i = 0; i < n; i++) { const a = V[i], b = V[(i + 1) % n], v = (b[0] - a[0]) * E[i].ux + (b[1] - a[1]) * E[i].uy; if (v < wv) { wv = v; worst = i; } }
    if (worst < 0) { const R = tidy(V); return R.length >= 3 && area(R) > 1 && isSimple(R) ? R : null; }
    E.splice(worst, 1);
  }
  return null;
}

// Crossing lines -> planar graph -> faces. `lines` = [{ pts: [[x, y]...], cls }].
// Dead ends are pruned, so a street that stops in the open is cut back to its last junction.
export function faces(lines) {
  const X = [], Y = [], nh = new Map(), CELL = 60;
  const node = (x, y) => {
    const i = Math.round(x / 2), j = Math.round(y / 2);
    for (let b = j - 1; b <= j + 1; b++) for (let a = i - 1; a <= i + 1; a++) {
      const l = nh.get(a * 1e6 + b); if (l) for (const k of l) if (Math.hypot(X[k] - x, Y[k] - y) < 0.4) return k;
    }
    const k = X.length; X.push(x); Y.push(y);
    const key = i * 1e6 + j, l = nh.get(key); if (l) l.push(k); else nh.set(key, [k]);
    return k;
  };
  const segs = [], grid = new Map();
  lines.forEach((L, li) => {
    for (let i = 0; i + 1 < L.pts.length; i++) {
      const a = L.pts[i], b = L.pts[i + 1], s = { a, b, li, i, cls: L.cls, cut: [[0, node(a[0], a[1])], [1, node(b[0], b[1])]] };
      const id = segs.push(s) - 1, seen = new Set();
      const i0 = Math.floor(Math.min(a[0], b[0]) / CELL), i1 = Math.floor(Math.max(a[0], b[0]) / CELL), j0 = Math.floor(Math.min(a[1], b[1]) / CELL), j1 = Math.floor(Math.max(a[1], b[1]) / CELL);
      for (let gj = j0; gj <= j1; gj++) for (let gi = i0; gi <= i1; gi++) {
        const key = gi * 1e6 + gj, l = grid.get(key);
        if (!l) { grid.set(key, [id]); continue; }
        for (const o of l) {
          if (seen.has(o)) continue;
          seen.add(o);
          const t = segs[o];
          if (t.li === li && Math.abs(t.i - i) < 2) continue;
          const h = cross(a, b, t.a, t.b);
          if (!h) continue;
          const k = node(a[0] + (b[0] - a[0]) * h[0], a[1] + (b[1] - a[1]) * h[0]);
          s.cut.push([h[0], k]); t.cut.push([h[1], k]);
        }
        l.push(id);
      }
    }
  });
  const adj = X.map(() => new Map());
  for (const s of segs) {
    s.cut.sort((p, q) => p[0] - q[0]);
    for (let i = 0; i + 1 < s.cut.length; i++) {
      const u = s.cut[i][1], v = s.cut[i + 1][1];
      if (u === v) continue;
      if (!adj[u].has(v) || adj[u].get(v) < s.cls) { adj[u].set(v, s.cls); adj[v].set(u, s.cls); }
    }
  }
  const stack = [];
  adj.forEach((m, k) => { if (m.size === 1) stack.push(k); });
  while (stack.length) {
    const k = stack.pop();
    if (adj[k].size !== 1) continue;
    const o = adj[k].keys().next().value;
    adj[k].clear(); adj[o].delete(k);
    if (adj[o].size === 1) stack.push(o);
  }
  // walk each face with its interior on the left
  const order = adj.map((m, u) => [...m.keys()].sort((p, q) => Math.atan2(Y[p] - Y[u], X[p] - X[u]) - Math.atan2(Y[q] - Y[u], X[q] - X[u])));
  const done = new Set(), out = [], N = X.length;
  for (let u = 0; u < N; u++) for (const v of order[u]) {
    if (done.has(u * N + v)) continue;
    const P = [];
    let a = u, b = v;
    do {
      done.add(a * N + b);
      P.push([X[a], Y[a], adj[a].get(b)]);
      const o = order[b], c = o[(o.indexOf(a) + o.length - 1) % o.length];
      a = b; b = c;
    } while (a !== u || b !== v);
    if (area(P) > 1) out.push(P);
  }
  return out;
}
