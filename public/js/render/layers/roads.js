// Intercity roads.
// Every draw* function paints one map tile: (ctx, world, z, X0, Y0, TW, res) = canvas, world, zoom, tile origin (m), tile width (m), pixels.

import { DECK, ISLAND, LOON, OPENING, RAMP, ROUND } from '../../world/index.js';
import { S } from '../palette.js';

// ------------------------------------------------------------ intercity roads
export function drawRoads(ctx, world, z, X0, Y0, TW, res) {
  if (z < 3) return;
  const mpp = TW / res, k = res / 256, M = 300 * mpp;
  const roads = world.roadsInRect(X0 - M, Y0 - M, X0 + TW + M, Y0 + TW + M);
  const width = st => Math.max((z >= 14.5 ? 0 : st.w) / mpp, st.px * k * (z < 6 ? 0.7 : 1));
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
  if (z >= 14.5) trueRoads(ctx, world, roads.filter(r => r.cls <= 2), z, X0, Y0, TW, mpp);
  if (portals.length) {
    const pp = new Path2D();
    for (const [x, y, dx, dy, cls] of portals) {
      const L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, h = width(S.road[cls]) * 0.9 + 2 * k;
      pp.moveTo(sx(x) - uy * h, sy(y) + ux * h); pp.lineTo(sx(x) + uy * h, sy(y) - ux * h);
    }
    ctx.strokeStyle = '#5d5867'; ctx.lineWidth = 2.4 * k; ctx.stroke(pp);
  }
}


// close up every road has its true width, with its divider, shoulders and lane lines
function trueRoads(ctx, world, roads, z, X0, Y0, TW, mpp) {
  const M = 60, sx = x => (x - X0) / mpp, sy = y => (y - Y0) / mpp;
  const L = roads.map(r => {
    const P = r.trim, T = r.trimTun, n = P.length / 2, sec = world.roadSection(r), N = [];
    for (let k = 0; k < n; k++) { const a = Math.max(0, k - 1), b = Math.min(n - 1, k + 1), dx = P[b * 2] - P[a * 2], dy = P[b * 2 + 1] - P[a * 2 + 1], l = Math.hypot(dx, dy) || 1; N.push([-dy / l, dx / l]); }
    // the road's line moved d metres to its side, where it is in view and above ground
    const line = d => { const p = new Path2D(); let on = false; for (let k = 0; k + 1 < n; k++) { const ax = P[k * 2], ay = P[k * 2 + 1], bx = P[k * 2 + 2], by = P[k * 2 + 3]; if (T[k] || T[k + 1] || Math.max(ax, bx) < X0 - M || Math.min(ax, bx) > X0 + TW + M || Math.max(ay, by) < Y0 - M || Math.min(ay, by) > Y0 + TW + M) { on = false; continue; } if (!on) p.moveTo(sx(ax + N[k][0] * d), sy(ay + N[k][1] * d)); p.lineTo(sx(bx + N[k + 1][0] * d), sy(by + N[k + 1][1] * d)); on = true; } return p; };
    return { r, sec, line, mid: line(0) };
  }).sort((a, b) => b.r.cls - a.r.cls);
  ctx.save(); ctx.lineCap = 'butt'; ctx.lineJoin = 'round';
  for (const { r, sec, mid } of L) { ctx.strokeStyle = S.road[r.cls].case; ctx.lineWidth = sec.hw * 2 / mpp + 2; ctx.stroke(mid); }
  for (const { r, sec, mid } of L) { ctx.strokeStyle = S.road[r.cls].fill; ctx.lineWidth = sec.hw * 2 / mpp; ctx.stroke(mid); if (sec.med) { ctx.strokeStyle = sec.kind === 'barrier' ? '#d5d1c8' : '#bfe0b2'; ctx.lineWidth = sec.med / mpp; ctx.stroke(mid); } }
  if (z >= 15.5) for (const { sec, line } of L) {
    const paint = (d, dash, col = 'rgba(120,112,98,0.75)') => { ctx.setLineDash(dash ? [5 / mpp, 8 / mpp] : []); ctx.strokeStyle = col; ctx.lineWidth = Math.max(0.6, 0.18 / mpp); ctx.stroke(line(d)); };
    const [a, b] = sec.n, w = (a + b) * sec.lane / 2, amber = sec.yellow ? '#c98a12' : undefined;
    if (sec.med) for (const sd of [-1, 1]) { const x = sec.hw - sec.sh - a * sec.lane; paint(sd * x, false, amber); paint(sd * (x + a * sec.lane), false); for (let k = 1; k < a; k++) paint(sd * (x + k * sec.lane), true); }
    else { if (sec.sh > 0.3) { paint(-w, false); paint(w, false); } for (let k = 1; k < a + b; k++) paint(-w + k * sec.lane, a === b || k !== b, k === b ? amber : undefined); }
  }
  ctx.setLineDash([]); drawTurns(ctx, world, z, X0, Y0, TW, mpp);
  ctx.restore();
}

// gaps in dividers with their widened edges, and the bridges and slip roads of motorway turnarounds
function drawTurns(ctx, world, z, X0, Y0, TW, mpp) {
  const sx = x => (x - X0) / mpp, sy = y => (y - Y0) / mpp;
  for (const t of world.turnsInRect(X0, Y0, X0 + TW, Y0 + TW)) {
    const st = S.road[t.road.cls], path = (Q, close) => { ctx.beginPath(); Q.forEach(([s, x], k) => { const q = t.at(s, x); ctx[k ? 'lineTo' : 'moveTo'](sx(q[0]), sy(q[1])); }); if (close) ctx.closePath(); };
    if (t.kind === 'crossover') {
      const sec = world.roadSection(t.road), m = sec.med / 2 + sec.ish * 0.8; ctx.fillStyle = st.fill;
      path([[-OPENING, -m], [OPENING, -m], [OPENING, m], [-OPENING, m]], true); ctx.fill();
      for (const e of [-1, 1]) { const Q = LOON.flatMap(([a, b, w]) => b - a > 15 ? [[a, w], [b, w]] : [[(a + b) / 2, w]]).map(([s, w]) => [-s * e, (t.hw + w) * e]); path([[-LOON[0][0] * e, t.hw * e], ...Q, [-LOON[LOON.length - 1][1] * e, t.hw * e]]); ctx.fill(); ctx.strokeStyle = st.case; ctx.lineWidth = 1; ctx.stroke(); }
      continue;
    }
    const { ramps, deck, X } = t.shape, ring = e => { const q = t.at(0, X * e); ctx.beginPath(); ctx.arc(sx(q[0]), sy(q[1]), (ROUND + ISLAND) / 2 / mpp, 0, 7); };
    for (const pass of [1, 0]) {
      ctx.strokeStyle = pass ? st.case : st.fill; const more = pass ? 2 : 0; for (const R of ramps) { path(R); ctx.lineWidth = RAMP * 2 / mpp + more; ctx.stroke(); }
      for (const e of [-1, 1]) { ring(e); ctx.lineWidth = (ROUND - ISLAND) / mpp + more; ctx.stroke(); }
      if (pass) ctx.strokeStyle = '#6f6a7a'; path(deck); ctx.lineWidth = DECK * 2 / mpp + more * 1.5; ctx.stroke();
    }
  }
}

// ------------------------------------------------------------ level crossings: the track across the road, signal posts and barriers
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
    const hw = X.town ? Math.max(X.hw + 1, mpp * 0.9) : Math.max(world.roadHalf(X.road), (X.road.cls === 2 ? 0.6 : 0.5) * k * mpp);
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
