// Intercity roads.
// Every draw* function paints one map tile: (ctx, world, z, X0, Y0, TW, res) = canvas, world, zoom, tile origin (m), tile width (m), pixels.

import { ART } from '../../world/index.js';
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
  const portals = [], scenic = new Path2D();
  let anyB = false, anyT = false, anyS = false;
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
      if (r.scenic && !tn) { if (prev !== 0) scenic.moveTo(sx(ax), sy(ay)); scenic.lineTo(sx(bx), sy(by)); anyS = true; }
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
            on = world.riverDist(x, y) < 2 || (z >= 11 && world.railBridgeAt(x, y, r.cls, 8));   // local roads cross ordinary lines on the level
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
  // scenic roads: a green edge, as on touring maps
  if (anyS && z >= 7) { ctx.strokeStyle = 'rgba(64,150,74,0.6)'; ctx.lineWidth = width(S.road[2]) + Math.max(5 * k, 9 / mpp); ctx.stroke(scenic); }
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


// ------------------------------------------------------------ level crossings: the track across the road, signal posts and barriers
const XHW = [0, 0, 6.5, 3, 1.2];        // road half widths as this map draws them (m)
export function drawLevelCrossings(ctx, world, z, X0, Y0, TW, res) {
  if (z < 12.5) return;
  const mpp = TW / res, k = res / 256, M = 60;
  const xs = world.crossingsInRect(X0 - M, Y0 - M, X0 + TW + M, Y0 + TW + M);
  if (!xs.length) return;
  const sx = x => (x - X0) / mpp, sy = y => (y - Y0) / mpp;
  const RH = Math.max(4.5, 4.5 * k * mpp);              // half width of the track as drawn by the rails layer
  ctx.save(); ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
  for (const X of xs) {
    const { ux, uy, rx, ry } = X, vx = -uy, vy = ux;
    const hw = X.town ? Math.max(ART, mpp * 0.9) : Math.max(XHW[X.road.cls], (X.road.cls === 2 ? 0.6 : 0.5) * k * mpp);
    const cr = ux * ry - uy * rx, sin = Math.max(0.35, Math.abs(cr)), sgn = cr < 0 ? -sin : sin;   // sine of the crossing angle (signed)
    const cx = sx(X.x), cy = sy(X.y);
    if (z < 14) {   // a small red-and-white crossing sign beside the road
      ctx.fillStyle = '#fff'; ctx.strokeStyle = '#d0312d'; ctx.lineWidth = Math.max(1, 0.9 * k);
      ctx.beginPath(); ctx.arc(cx + vx * (hw + 6) / mpp, cy + vy * (hw + 6) / mpp, Math.max(2.5 * k, 3), 0, 7); ctx.fill(); ctx.stroke();
      continue;
    }
    // the road surface carried across the track: a parallelogram, sides along the road and along the track
    const poly = (p, fill) => { ctx.beginPath(); ctx.moveTo(p[0], p[1]); for (let q = 2; q < 8; q += 2) ctx.lineTo(p[q], p[q + 1]); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); };
    const deck = [];
    for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const v = hw * sv, u = (RH * su + v * (ux * rx + uy * ry)) / sgn;          // on the track edge, at the road edge
      deck.push(cx + (ux * u + vx * v) / mpp, cy + (uy * u + vy * v) / mpp);
    }
    poly(deck, X.town ? '#ffffff' : X.road.cls === 2 ? '#ffffff' : '#fbf9f4');
    // concrete crossing panels and the two rails
    ctx.strokeStyle = '#cfcac2'; ctx.lineWidth = Math.max(2, 2.6 / mpp);
    const span = hw / sin + 0.5, seg = g => { const ox = -ry * g / mpp, oy = rx * g / mpp; ctx.beginPath(); ctx.moveTo(cx - rx * span / mpp + ox, cy - ry * span / mpp + oy); ctx.lineTo(cx + rx * span / mpp + ox, cy + ry * span / mpp + oy); ctx.stroke(); };
    seg(0);
    ctx.strokeStyle = '#5e5a55'; ctx.lineWidth = Math.max(1, 0.25 / mpp); seg(-0.72); seg(0.72);
    // signal posts: either side of the road, clear of the track; barrier arms reach across their half of the road
    for (const P of world.crossingPosts(X, hw, RH)) {
      const px = sx(P.x), py = sy(P.y);
      if (P.arm) {
        const d = Math.max(2, 1 / mpp);
        ctx.setLineDash([d, d]); ctx.lineWidth = Math.max(1.6, 0.4 / mpp);
        ctx.strokeStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(sx(P.ax), sy(P.ay)); ctx.stroke();
        ctx.lineDashOffset = d; ctx.strokeStyle = '#d0312d'; ctx.stroke(); ctx.lineDashOffset = 0;
        ctx.setLineDash([]);
      }
      const r0 = Math.max(1.8 * k, 0.5 / mpp);
      ctx.fillStyle = P.lights ? '#d0312d' : '#ffffff'; ctx.strokeStyle = P.lights ? '#ffffff' : '#d0312d'; ctx.lineWidth = Math.max(1, 0.15 / mpp);
      ctx.beginPath(); ctx.arc(px, py, r0, 0, 7); ctx.fill(); ctx.stroke();
      if (z >= 15.5) {   // St Andrew's cross beside the post, facing the traffic
        const a = 0.8 / mpp, ox = px + P.vx * a * 1.8, oy = py + P.vy * a * 1.8, bx = -P.vy, by = P.vx;
        ctx.strokeStyle = '#d0312d'; ctx.lineWidth = Math.max(1, 0.2 / mpp);
        ctx.beginPath();
        ctx.moveTo(ox + (bx + P.vx) * a, oy + (by + P.vy) * a); ctx.lineTo(ox - (bx + P.vx) * a, oy - (by + P.vy) * a);
        ctx.moveTo(ox + (bx - P.vx) * a, oy + (by - P.vy) * a); ctx.lineTo(ox - (bx - P.vx) * a, oy - (by - P.vy) * a);
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}
