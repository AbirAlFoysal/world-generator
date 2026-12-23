// Plane geometry for the street engines: polygon tests, cuts and insets.
// Polygons are arrays of [x, y, cls]: cls describes the edge that STARTS at that vertex. All polygons run with a positive area.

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
// the chord of a simple polygon through (x, y) with direction (dx, dy): its two ends { i, x, y } (i = the edge hit), or null
export function chord(P, x, y, dx, dy) {
  const n = P.length, hits = [];
  for (let i = 0; i < n; i++) {
    const a = P[i], b = P[(i + 1) % n];
    const sa = (a[0] - x) * dy - (a[1] - y) * dx, sb = (b[0] - x) * dy - (b[1] - y) * dx;
    if ((sa > 0) === (sb > 0)) continue;
    const t = sa / (sa - sb), px = a[0] + (b[0] - a[0]) * t, py = a[1] + (b[1] - a[1]) * t;
    hits.push({ i, x: px, y: py, s: (px - x) * dx + (py - y) * dy });
  }
  if (hits.length < 2) return null;
  hits.sort((p, q) => p.s - q.s);
  // the pair of crossings nearest to the cut point: a concave polygon is still cut in exactly two
  let k = 0, bd = 1e30;
  for (let j = 0; j + 1 < hits.length; j += 2) { const d = Math.max(hits[j].s, -hits[j + 1].s, 0); if (d < bd) { bd = d; k = j; } }
  return hits[k].i === hits[k + 1].i ? null : [hits[k], hits[k + 1]];
}
// cut P along the path A -> mids -> B (A, B on its outline, from chord()); cls[k] is the class of the path's k-th piece.
// Two polygons, or null when the path leaves P or crosses itself.
export function cutPath(P, A, B, mids, cls) {
  const n = P.length, path = [[A.x, A.y], ...mids, [B.x, B.y]];
  for (const m of mids) if (!inside(P, m[0], m[1])) return null;
  const one = [], two = [];
  // one: along the path from A to B, then round the outline from B back to A
  for (let k = 0; k + 1 < path.length; k++) one.push([path[k][0], path[k][1], cls[k]]);
  one.push([B.x, B.y, P[B.i][2]]);
  for (let i = (B.i + 1) % n; ; i = (i + 1) % n) { one.push(P[i]); if (i === A.i) break; }
  // two: back along the path from B to A, then round the outline from A to B
  for (let k = path.length - 1; k > 0; k--) two.push([path[k][0], path[k][1], cls[k - 1]]);
  two.push([A.x, A.y, P[A.i][2]]);
  for (let i = (A.i + 1) % n; ; i = (i + 1) % n) { two.push(P[i]); if (i === B.i) break; }
  const R = [tidy(one), tidy(two)], a = area(P), a1 = area(R[0]), a2 = area(R[1]);
  if (R[0].length < 3 || R[1].length < 3 || a1 <= 0 || a2 <= 0 || Math.abs(a1 + a2 - a) > a * 0.001 + 1) return null;
  return mids.length && !(isSimple(R[0]) && isSimple(R[1])) ? null : R;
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
// move every edge inwards by its own distance d(cls); null when nothing sensible is left.
// Where a street stops inside the land (the next edge's class has tip = that street) it is closed off: by half a turning
// circle (cls.bulb) or, where that does not fit, square across. Round a hub (cls.hub) the corner becomes the arc of its circle.
export function inset(P, d) {
  return insetAs(P, d, 2) || insetAs(P, d, 1) || insetAs(P, d, 0) || insetAs(P, d, 0, true);
}
// a polygon that crosses itself (a thin block pinched between two streets): its largest simple part
function mainPart(V, depth = 0) {
  const n = V.length;
  if (n < 3 || depth > 12) return null;
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
    if (i === 0 && j === n - 1) continue;
    const h = cross(V[i], V[i + 1], V[j], V[(j + 1) % n]);
    if (!h) continue;
    const x = V[i][0] + (V[i + 1][0] - V[i][0]) * h[0], y = V[i][1] + (V[i + 1][1] - V[i][1]) * h[0];
    const a = mainPart(tidy([[x, y, V[j][2]], ...V.slice(j + 1), ...V.slice(0, i + 1)]), depth + 1), b = mainPart(tidy([[x, y, V[i][2]], ...V.slice(i + 1, j + 1)]), depth + 1);
    return !a || (b && area(b) > area(a)) ? b : a;
  }
  return area(V) > 1 ? V : null;
}
// the edges along a circle round T, clockwise from angle a0 to a1 (the land lies on the left of the way round)
function arcEdges(E, T, r, a0, a1, cls) {
  let sweep = a0 - a1; while (sweep < 0) sweep += Math.PI * 2; while (sweep >= Math.PI * 2) sweep -= Math.PI * 2;
  const n = Math.max(2, Math.ceil(sweep / 0.42));
  for (let k = 0; k < n; k++) {
    const s = a0 - sweep * k / n, t = a0 - sweep * (k + 1) / n;
    const x = T[0] + Math.cos(s) * r, y = T[1] + Math.sin(s) * r, dx = T[0] + Math.cos(t) * r - x, dy = T[1] + Math.sin(t) * r - y, l = Math.hypot(dx, dy) || 1;
    E.push({ x, y, ux: dx / l, uy: dy / l, cls });
  }
}
// ends: 2 round street ends, 1 square ones, 0 none; part: the largest part will do
function insetAs(P, d, ends, part = false) {
  let E = [];
  const S = [];
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l >= 0.05) S.push({ a, ux: (b[0] - a[0]) / l, uy: (b[1] - a[1]) / l, k: d(a[2]), cls: a[2] });
  }
  for (let i = 0; i < S.length; i++) {
    const e = S[(i + S.length - 1) % S.length], f = S[i], T = f.a, stops = f.cls.tip === e.cls, starts = e.cls.tip === f.cls, hub = f.cls.hub;
    const st = stops ? e : f, r = st.cls.bulb || 0, none = { w: 0, id: -1 };
    if (stops || starts) {
      const dir = Math.atan2(st.uy, st.ux), g = r > st.k ? Math.asin(st.k / r) : 0;
      if (ends === 2 && g) arcEdges(E, T, r, stops ? dir + Math.PI - g : Math.atan2(-e.uy, -e.ux), stops ? Math.atan2(f.uy, f.ux) : dir + g, none);
      else if (ends) { const q = stops ? 1 : -1, x = st.uy * q, y = -st.ux * q; E.push({ x: T[0], y: T[1], ux: x, uy: y, cls: none }); }
    } else if (hub && hub === e.cls.hub && Math.hypot(T[0] - hub.x, T[1] - hub.y) < 0.1 && hub.r > Math.max(e.k, f.k)) {
      if (ends === 2) arcEdges(E, T, hub.r, Math.atan2(-e.uy, -e.ux) - Math.asin(e.k / hub.r), Math.atan2(f.uy, f.ux) + Math.asin(f.k / hub.r), none);
    }
    E.push({ x: T[0] - f.uy * f.k, y: T[1] + f.ux * f.k, ux: f.ux, uy: f.uy, cls: f.cls });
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
    if (worst < 0) { const R = part ? mainPart(tidy(V)) : tidy(V); return R && R.length >= 3 && area(R) > 1 && isSimple(R) ? R : null; }
    E.splice(worst, 1);
  }
  return null;
}
