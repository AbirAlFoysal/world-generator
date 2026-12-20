// Sea ports, river quays and river boats.
// Every draw* function paints one map tile: (ctx, world, z, X0, Y0, TW, res) = canvas, world, zoom, tile origin (m), tile width (m), pixels.

import { hash3 } from '../../world/index.js';
import { GROUP_COL } from './places.js';

// ------------------------------------------------------------ sea ports, river quays
const BOX = ['#d9534f', '#3a7bd5', '#f0ad4e', '#5cb85c', '#8e6fc1', '#e8e2d6'];
export function drawPorts(ctx, world, z, X0, Y0, TW, res) {
  if (z < 10) return;
  const mpp = TW / res, k = res / 256, sx = x => (x - X0) / mpp, sy = y => (y - Y0) / mpp;
  for (const p of world.portsInRect(X0 - 500, Y0 - 500, X0 + TW + 500, Y0 + TW + 500)) {
    const L = world.portLayout(p), X = L.X;
    const T = (u, v) => [sx(p.x + u * p.ca - v * p.sa), sy(p.y + u * p.sa + v * p.ca)];
    const rect = (P, a) => { const q = [T(a[0], a[1]), T(a[2], a[1]), T(a[2], a[3]), T(a[0], a[3])]; P.moveTo(q[0][0], q[0][1]); for (let i = 1; i < 4; i++) P.lineTo(q[i][0], q[i][1]); P.closePath(); };
    const fillR = (arr, col, stroke) => { if (!arr.length) return; const P = new Path2D(); for (const a of arr) rect(P, a); ctx.fillStyle = col; ctx.fill(P); if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 0.8 * k; ctx.stroke(P); } };
    fillR(X.quay, '#dcd9e2', '#bdb8c8');
    fillR(X.piers, '#d2cfd8', '#aaa5b6');
    if (z < 12) continue;
    fillR(X.lots, '#d6d4d1');
    fillR(X.pontoons, '#c9ae86');
    const boxes = BOX.map(() => new Path2D());
    if (z >= 13) for (const b of X.boxes) rect(boxes[b[4]], b);
    boxes.forEach((P, i) => { ctx.fillStyle = BOX[i]; ctx.fill(P); });
    // ships at berth
    for (const [u, v, len, beam] of X.ships) {
      const pts = [[u - len / 2, v - beam / 2], [u + len / 2 - beam, v - beam / 2], [u + len / 2, v], [u + len / 2 - beam, v + beam / 2], [u - len / 2, v + beam / 2]].map(([a, b]) => T(a, b));
      ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (const q of pts.slice(1)) ctx.lineTo(q[0], q[1]); ctx.closePath();
      ctx.fillStyle = '#f7f7f9'; ctx.fill(); ctx.strokeStyle = '#5c6b82'; ctx.lineWidth = Math.max(1, 1.2 * k); ctx.stroke();
      if (z >= 14) { const P = new Path2D(); for (let a = u - len / 2 + 15; a < u + len / 2 - beam - 10; a += 14) rect(P, [a, v - beam / 2 + 4, a + 12, v + beam / 2 - 4]); ctx.fillStyle = 'rgba(90,110,140,0.35)'; ctx.fill(P); }
    }
    if (X.cranes.length) {   // ship-to-shore cranes straddling the quay edge
      const P = new Path2D();
      for (const u of X.cranes) { const a = T(u, 20), b = T(u, 105), c = T(u + 14, 20), d = T(u + 14, 105); P.moveTo(a[0], a[1]); P.lineTo(b[0], b[1]); P.moveTo(c[0], c[1]); P.lineTo(d[0], d[1]); }
      ctx.strokeStyle = '#d0453b'; ctx.lineWidth = Math.max(1.2 * k, 3 / mpp); ctx.stroke(P);
    }
    if (z >= 13) for (const [u, v, len] of X.boats) {
      const [bx, by] = T(u, v); ctx.save(); ctx.translate(bx, by); ctx.rotate(p.ang + Math.PI / 2);
      ctx.beginPath(); ctx.ellipse(0, 0, len / 2 / mpp, len / 6 / mpp, 0, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = '#61758f'; ctx.lineWidth = 0.7 * k; ctx.stroke(); ctx.restore();
    }
    const G = {};
    for (const b of L.B) { const P = G[b[6]] || (G[b[6]] = new Path2D()); rect(P, b); }
    for (const g in G) { ctx.fillStyle = GROUP_COL[g]; ctx.fill(G[g]); ctx.strokeStyle = '#b5ab9c'; ctx.lineWidth = 0.7 * k; ctx.stroke(G[g]); }
  }
}
// paved quays along rivers inside towns (drawn under the river, so only the banks show)
export function riverQuays(ctx, world, z, X0, Y0, TW, res) {
  if (z < 13) return;
  const mpp = TW / res, near = world.citiesInRect(X0 - 30000, Y0 - 30000, X0 + TW + 30000, Y0 + TW + 30000);
  if (!near.length) return;
  const P = new Path2D(), byW = new Map();
  for (const r of world.riversInRect(X0 - 200, Y0 - 200, X0 + TW + 200, Y0 + TW + 200)) {
    for (let s = 0; s < r.w.length - 1; s++) {
      const ax = r.p[s * 2], ay = r.p[s * 2 + 1], bx = r.p[s * 2 + 2], by = r.p[s * 2 + 3];
      if (Math.max(ax, bx) < X0 - 100 || Math.min(ax, bx) > X0 + TW + 100 || Math.max(ay, by) < Y0 - 100 || Math.min(ay, by) > Y0 + TW + 100) continue;
      if (!world.inCity((ax + bx) / 2, (ay + by) / 2, near)) continue;
      if (r.w[s] < 25) continue;                 // creeks get no stone embankment
      const w = Math.round(r.w[s] / 4) * 4;
      let path = byW.get(w); if (!path) byW.set(w, path = new Path2D());
      path.moveTo((ax - X0) / mpp, (ay - Y0) / mpp); path.lineTo((bx - X0) / mpp, (by - Y0) / mpp);
    }
  }
  ctx.lineCap = 'round';
  for (const [w, path] of byW) { ctx.strokeStyle = '#e6dfd2'; ctx.lineWidth = (w + 22) / mpp; ctx.stroke(path); ctx.strokeStyle = '#b9b2a6'; ctx.lineWidth = (w + 4) / mpp; ctx.stroke(path); }
  void P;
}
// river boats moored along town quays
export function riverBoats(ctx, world, z, X0, Y0, TW, res) {
  if (z < 14) return;
  const mpp = TW / res, k = res / 256, near = world.citiesInRect(X0 - 30000, Y0 - 30000, X0 + TW + 30000, Y0 + TW + 30000);
  if (!near.length) return;
  for (const r of world.riversInRect(X0 - 100, Y0 - 100, X0 + TW + 100, Y0 + TW + 100)) {
    for (let s = 0; s < r.w.length - 1; s++) {
      const h = hash3(r.id, s, world.S + 3);
      if ((h & 3) !== 0 || r.w[s] < 25) continue;
      const ax = r.p[s * 2], ay = r.p[s * 2 + 1], bx = r.p[s * 2 + 2], by = r.p[s * 2 + 3];
      const t = ((h >>> 4) & 255) / 255, x = ax + (bx - ax) * t, y = ay + (by - ay) * t;
      if (x < X0 - 50 || x > X0 + TW + 50 || y < Y0 - 50 || y > Y0 + TW + 50 || !world.inCity(x, y, near)) continue;
      const a = Math.atan2(by - ay, bx - ax), side = (h >>> 12) & 1 ? 1 : -1, off = r.w[s] / 2 - 6;
      const len = (h >>> 13) & 1 ? 40 + (h >>> 14) % 40 : 12 + (h >>> 14) % 10;     // barge or river cruiser / small boat
      ctx.save(); ctx.translate((x - Math.sin(a) * off * side - X0) / mpp, (y + Math.cos(a) * off * side - Y0) / mpp); ctx.rotate(a);
      ctx.beginPath(); ctx.roundRect(-len / 2 / mpp, -3.5 / mpp, len / mpp, 7 / mpp, 2 / mpp);
      ctx.fillStyle = len > 30 ? '#8e7f6a' : '#ffffff'; ctx.fill(); ctx.strokeStyle = '#5f6d80'; ctx.lineWidth = 0.7 * k; ctx.stroke(); ctx.restore();
    }
  }
}

