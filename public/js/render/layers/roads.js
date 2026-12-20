// Intercity roads.
// Every draw* function paints one map tile: (ctx, world, z, X0, Y0, TW, res) = canvas, world, zoom, tile origin (m), tile width (m), pixels.

import { S } from '../palette.js';

// ------------------------------------------------------------ intercity roads
export function drawRoads(ctx, world, z, X0, Y0, TW, res) {
  if (z < 3) return;
  const mpp = TW / res, k = res / 256, M = 300 * mpp;
  const roads = world.roadsInRect(X0 - M, Y0 - M, X0 + TW + M, Y0 + TW + M);
  const width = st => Math.max(st.w / mpp, st.px * k * (z < 6 ? 0.7 : 1));
  const sx = x => (x - X0) / mpp, sy = y => (y - Y0) / mpp;
  const inView = (ax, ay, bx, by, m) => Math.max(ax, bx) > X0 - m && Math.min(ax, bx) < X0 + TW + m && Math.max(ay, by) > Y0 - m && Math.min(ay, by) < Y0 + TW + m;
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  // unpaved tracks and hiking trails
  if (z >= 11) {
    const tr = new Path2D(), tl = new Path2D();
    for (const r of roads) if (r.cls >= 3) {
      const P = r.trim, path = r.cls === 3 ? tr : tl;
      for (let i = 0; i < P.length; i += 2) { if (i) path.lineTo(sx(P[i]), sy(P[i + 1])); else path.moveTo(sx(P[i]), sy(P[i + 1])); }
    }
    ctx.strokeStyle = '#d6cbb6'; ctx.lineWidth = Math.max(1.8 * k, 6 / mpp); ctx.stroke(tr);
    ctx.strokeStyle = '#fbf9f4'; ctx.lineWidth = Math.max(1 * k, 4 / mpp); ctx.stroke(tr);
    if (z >= 12) { ctx.setLineDash([2.5 * k, 2.5 * k]); ctx.strokeStyle = '#b5664e'; ctx.lineWidth = 1.3 * k; ctx.stroke(tl); ctx.setLineDash([]); }
  }
  const norm = [new Path2D(), new Path2D(), new Path2D()], tun = [new Path2D(), new Path2D(), new Path2D()], bri = [new Path2D(), new Path2D(), new Path2D()];
  const portals = [];
  let anyB = false, anyT = false;
  for (const r of roads) {
    if (r.cls > 2 || z < S.road[r.cls].z) continue;
    const trimmed = z >= 11, P = trimmed ? r.trim : r.pts, T = trimmed ? r.trimTun : r.tun, n = P.length / 2;
    let prev = -1;
    for (let s = 0; s < n - 1; s++) {
      const ax = P[s * 2], ay = P[s * 2 + 1], bx = P[s * 2 + 2], by = P[s * 2 + 3];
      if (!inView(ax, ay, bx, by, M + 200)) { prev = -1; continue; }
      const tn = (T[s] || T[s + 1]) && z >= 7 ? 1 : 0;
      const path = tn ? tun[r.cls] : norm[r.cls];
      if (prev !== tn) path.moveTo(sx(ax), sy(ay));
      path.lineTo(sx(bx), sy(by));
      if (prev >= 0 && prev !== tn && z >= 11) portals.push([ax, ay, bx - ax, by - ay, r.cls]);
      prev = tn;
      if (tn) { anyT = true; continue; }
      // bridges over rivers, lakes and railways
      if (z >= 10 && inView(ax, ay, bx, by, 60)) {
        const L = Math.hypot(bx - ax, by - ay), st = Math.max(6, mpp * 2), m = Math.ceil(L / st);
        let run = -1;
        for (let q = 0; q <= m + 1; q++) {
          let on = false;
          if (q <= m) {
            const x = ax + (bx - ax) * q / m, y = ay + (by - ay) * q / m;
            on = world.riverDist(x, y) < 2 || (z >= 11 && world.railSurfDist(x, y) < 8);
          }
          if (on && run < 0) run = q;
          if (!on && run >= 0) {
            const t0 = Math.max(0, (run - 1.5) / m), t1 = Math.min(1, (q + 0.5) / m);
            bri[r.cls].moveTo(sx(ax + (bx - ax) * t0), sy(ay + (by - ay) * t0)); bri[r.cls].lineTo(sx(ax + (bx - ax) * t1), sy(ay + (by - ay) * t1));
            anyB = true; run = -1;
          }
        }
      }
    }
  }
  if (anyT) {   // tunnels: faded dashed casing
    for (let cls = 2; cls >= 0; cls--) {
      const st = S.road[cls];
      ctx.setLineDash([width(st) * 1.2 + 2 * k, width(st) + 2 * k]);
      ctx.lineCap = 'butt';
      ctx.strokeStyle = 'rgba(150,135,110,0.6)'; ctx.lineWidth = width(st) + 1.4 * k; ctx.stroke(tun[cls]);
      ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = width(st) * 0.7; ctx.stroke(tun[cls]);
    }
    ctx.setLineDash([]); ctx.lineCap = 'round';
  }
  if (z >= 6) for (let cls = 2; cls >= 0; cls--) { const st = S.road[cls]; ctx.strokeStyle = st.case; ctx.lineWidth = width(st) + 1.4 * k; ctx.stroke(norm[cls]); }
  if (anyB) {
    ctx.lineCap = 'butt';
    for (let cls = 2; cls >= 0; cls--) { const st = S.road[cls]; ctx.strokeStyle = '#6f6a7a'; ctx.lineWidth = width(st) + Math.max(4 * k, 4 / mpp); ctx.stroke(bri[cls]); ctx.strokeStyle = st.case; ctx.lineWidth = width(st) + 1.4 * k; ctx.stroke(bri[cls]); }
    ctx.lineCap = 'round';
  }
  for (let cls = 2; cls >= 0; cls--) { const st = S.road[cls]; ctx.strokeStyle = st.fill; ctx.lineWidth = width(st); ctx.stroke(norm[cls]); }
  if (portals.length) {
    const pp = new Path2D();
    for (const [x, y, dx, dy, cls] of portals) {
      const L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, h = width(S.road[cls]) * 0.9 + 2 * k;
      pp.moveTo(sx(x) - uy * h, sy(y) + ux * h); pp.lineTo(sx(x) + uy * h, sy(y) - ux * h);
    }
    ctx.strokeStyle = '#5d5867'; ctx.lineWidth = 2.4 * k; ctx.stroke(pp);
  }
}

