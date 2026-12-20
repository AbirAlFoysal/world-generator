// Polyline geometry for roads and railways: simplify, fillet, resample, curvature.

// Douglas-Peucker simplification of a flat [x,y,...] polyline
export function simplifyLine(P, tol) {
  const n = P.length / 2;
  if (n < 3) return Array.from(P);
  const keep = new Uint8Array(n); keep[0] = keep[n - 1] = 1;
  const st = [[0, n - 1]];
  while (st.length) {
    const [a, b] = st.pop();
    const ax = P[a * 2], ay = P[a * 2 + 1], vx = P[b * 2] - ax, vy = P[b * 2 + 1] - ay, L = Math.hypot(vx, vy) || 1;
    let best = -1, bd = tol;
    for (let k = a + 1; k < b; k++) { const d = Math.abs((P[k * 2] - ax) * vy - (P[k * 2 + 1] - ay) * vx) / L; if (d > bd) { bd = d; best = k; } }
    if (best >= 0) { keep[best] = 1; st.push([a, best], [best, b]); }
  }
  const out = [];
  for (let k = 0; k < n; k++) if (keep[k]) out.push(P[k * 2], P[k * 2 + 1]);
  return out;
}
// replace every corner by a circular arc of radius R (less only where the straights are too short):
// real alignments are straights joined by curves, which trains and fast traffic need
export function filletLine(P, R, step) {
  const n = P.length / 2;
  if (n < 3) return Array.from(P);
  const out = [P[0], P[1]];
  let px = P[0], py = P[1];           // where the previous curve ended
  for (let k = 1; k < n - 1; k++) {
    const bx = P[k * 2], by = P[k * 2 + 1], cx = P[k * 2 + 2], cy = P[k * 2 + 3];
    const ux = bx - px, uy = by - py, la = Math.hypot(ux, uy), wx = cx - bx, wy = cy - by, lb = Math.hypot(wx, wy);
    if (la < 1 || lb < 1) continue;
    const cosT = (ux * wx + uy * wy) / (la * lb), th = Math.acos(Math.max(-1, Math.min(1, cosT)));   // deflection angle
    if (th < 0.002) continue;
    const tt = Math.tan(th / 2);
    const T = Math.min(R * tt, la * (k === 1 ? 0.95 : 0.5), lb * (k === n - 2 ? 0.95 : 0.5)), r = T / tt;
    const sx = bx - ux / la * T, sy = by - uy / la * T, ex = bx + wx / lb * T, ey = by + wy / lb * T;
    // centre of the arc: from the start point, perpendicular towards the inside of the bend
    const side = Math.sign(ux * wy - uy * wx), nx = -uy / la * side, ny = ux / la * side;
    const ox = sx + nx * r, oy = sy + ny * r;
    const a0 = Math.atan2(sy - oy, sx - ox), m = Math.max(1, Math.ceil(r * th / step));
    out.push(sx, sy);
    for (let q = 1; q < m; q++) { const a = a0 + side * th * q / m; out.push(ox + Math.cos(a) * r, oy + Math.sin(a) * r); }
    out.push(ex, ey);
    px = ex; py = ey;
  }
  out.push(P[n * 2 - 2], P[n * 2 - 1]);
  return out;
}
// even spacing along a polyline
function resampleLine(P, step) {
  const n = P.length / 2, out = [P[0], P[1]];
  let carry = 0;
  for (let k = 0; k < n - 1; k++) {
    const ax = P[k * 2], ay = P[k * 2 + 1], bx = P[k * 2 + 2], by = P[k * 2 + 3], L = Math.hypot(bx - ax, by - ay);
    let t = step - carry;
    while (t < L) { out.push(ax + (bx - ax) * t / L, ay + (by - ay) * t / L); t += step; }
    carry = L - (t - step);
  }
  const lx = out[out.length - 2], ly = out[out.length - 1], ex = P[n * 2 - 2], ey = P[n * 2 - 1];
  if (Math.hypot(ex - lx, ey - ly) < step * 0.35 && out.length > 2) { out[out.length - 2] = ex; out[out.length - 1] = ey; }
  else out.push(ex, ey);
  return out;
}
// split segments longer than step, keeping every vertex (so curves keep their shape)
export function densifyLine(P, step) {
  const out = [P[0], P[1]];
  for (let k = 0; k + 3 < P.length; k += 2) {
    const ax = P[k], ay = P[k + 1], bx = P[k + 2], by = P[k + 3], m = Math.ceil(Math.hypot(bx - ax, by - ay) / step);
    for (let q = 1; q <= m; q++) out.push(ax + (bx - ax) * q / m, ay + (by - ay) * q / m);
  }
  return out;
}
// minimum curve radius along a polyline (from three consecutive points)
function minRadius(P) {
  let m = 1e12;
  for (let k = 2; k + 3 < P.length; k += 2) {
    const ax = P[k - 2], ay = P[k - 1], bx = P[k], by = P[k + 1], cx = P[k + 2], cy = P[k + 3];
    const cr = Math.abs((bx - ax) * (cy - ay) - (by - ay) * (cx - ax));
    if (cr < 1e-6) continue;
    m = Math.min(m, Math.hypot(bx - ax, by - ay) * Math.hypot(cx - bx, cy - by) * Math.hypot(cx - ax, cy - ay) / (2 * cr));
  }
  return m;
}

