// Countryside places: villages, coast, reserves, resorts.
// Every draw* function paints one map tile: (ctx, world, z, X0, Y0, TW, res) = canvas, world, zoom, tile origin (m), tile width (m), pixels.

import { BLD_LINE, WATER_CSS } from '../palette.js';
import { HINTER_KINDS, rng } from '../../world/index.js';

// ------------------------------------------------------------ countryside places: villages, coast, reserves, farmsteads
const SMALL = p => p.type !== 'reserve' && p.type !== 'grounds' && p.type !== 'pass';
export function smallPlaces(world, x0, y0, x1, y1) { return world.placesInRect(x0, y0, x1, y1).filter(SMALL); }
export function inPlaces(world, list, x, y) {
  for (const p of list) {
    const e = world.placeLayout(p).ext, dx = x - p.x, dy = y - p.y, u = dx * p.ca + dy * p.sa, v = -dx * p.sa + dy * p.ca;
    if (u >= e[0] - 15 && u <= e[2] + 15 && v >= e[1] - 15 && v <= e[3] + 15) return true;
  }
  return false;
}
export const GROUP_COL = { h: '#d9d1c4', s: '#e6cfae', c: '#e2d3bd', t: '#e2c49e', i: '#d3d0dc', f: '#cfc3b1', g: '#e3eef2' };
const UMB = ['#e57368', '#f2a54a', '#5f9fe0', '#6fbf73', '#f0d35a'];
export function drawPlaces(ctx, world, z, X0, Y0, TW, res) {
  if (z < 6) return;
  const mpp = TW / res, k = res / 256, sx = x => (x - X0) / mpp, sy = y => (y - Y0) / mpp;
  const list = world.placesInRect(X0 - 2000, Y0 - 2000, X0 + TW + 2000, Y0 + TW + 2000);
  // protected areas and fishing grounds
  for (const p of list) {
    if (p.type === 'reserve') {
      const P = new Path2D();
      for (let q = 0; q <= 96; q++) { const th = q / 96 * Math.PI * 2, R = world.reserveR(p, th); const X = sx(p.x + Math.cos(th) * R), Y = sy(p.y + Math.sin(th) * R); if (q) P.lineTo(X, Y); else P.moveTo(X, Y); }
      ctx.fillStyle = 'rgba(110,185,100,0.12)'; ctx.fill(P);
      ctx.setLineDash([6 * k, 4 * k]); ctx.strokeStyle = 'rgba(70,150,70,0.75)'; ctx.lineWidth = 1.4 * k; ctx.stroke(P); ctx.setLineDash([]);
    } else if (p.type === 'grounds' && z >= 7) {
      ctx.save(); ctx.translate(sx(p.x), sy(p.y)); ctx.rotate(p.ang);
      ctx.beginPath(); ctx.ellipse(0, 0, p.rad / mpp, p.rad * 0.6 / mpp, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(70,120,210,0.07)'; ctx.fill();
      ctx.setLineDash([5 * k, 4 * k]); ctx.strokeStyle = 'rgba(70,120,210,0.5)'; ctx.lineWidth = 1.1 * k; ctx.stroke(); ctx.setLineDash([]);
      if (z >= 10) {   // fishing boats out at sea
        const r = rng(p.seed);
        for (let q = 0; q < 9; q++) { const a = r() * 6.28, d = Math.sqrt(r()) * 0.85; ctx.save(); ctx.translate(Math.cos(a) * d * p.rad / mpp, Math.sin(a) * d * p.rad * 0.6 / mpp); ctx.rotate(r() * 6.28);
          ctx.beginPath(); ctx.ellipse(0, 0, Math.max(2 * k, 9 / mpp), Math.max(0.9 * k, 3 / mpp), 0, 0, Math.PI * 2); ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.strokeStyle = '#6d7f99'; ctx.lineWidth = 0.7 * k; ctx.stroke(); ctx.restore(); }
      }
      ctx.restore();
    }
  }
  if (z < 9) return;
  // farmsteads
  if (z >= 11) {
    const FR = 3000, yards = new Path2D(), blds = {}, silos = new Path2D(), tracks = new Path2D(), ponds = new Path2D();
    for (let rj = Math.floor((Y0 - 200) / FR); rj <= Math.floor((Y0 + TW + 200) / FR); rj++)
      for (let ri = Math.floor((X0 - 200) / FR); ri <= Math.floor((X0 + TW + 200) / FR); ri++)
        for (const f of world.farmsteads(ri, rj)) {
          const T = (u, v) => [sx(f.x + u * f.ca - v * f.sa), sy(f.y + u * f.sa + v * f.ca)];
          const rect = (P, a) => { const q = [T(a[0], a[1]), T(a[2], a[1]), T(a[2], a[3]), T(a[0], a[3])]; P.moveTo(q[0][0], q[0][1]); for (let i = 1; i < 4; i++) P.lineTo(q[i][0], q[i][1]); P.closePath(); };
          const L = world.farmLayout(f), tr = world.farmTrack(f);
          if (tr) { tracks.moveTo(sx(tr[0]), sy(tr[1])); tracks.lineTo(sx(tr[2]), sy(tr[3])); tracks.lineTo(sx(tr[4]), sy(tr[5])); }
          rect(yards, L.yard);
          for (const b of L.B) { const P = blds[b[6]] || (blds[b[6]] = new Path2D()); rect(P, b); }
          for (const [u, v, rr] of L.silos) { const [X, Y] = T(u, v); silos.moveTo(X + rr / mpp, Y); silos.arc(X, Y, rr / mpp, 0, Math.PI * 2); }
          if (L.ponds) for (const pd of L.ponds) rect(ponds, pd);
        }
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#d9cfbd'; ctx.lineWidth = Math.max(1.6 * k, 6 / mpp); ctx.stroke(tracks);
    ctx.strokeStyle = '#fbf8f1'; ctx.lineWidth = Math.max(0.9 * k, 4 / mpp); ctx.stroke(tracks);
    ctx.fillStyle = '#e8e0cb'; ctx.fill(yards);
    ctx.fillStyle = WATER_CSS; ctx.fill(ponds); ctx.strokeStyle = '#c9bfa8'; ctx.lineWidth = 0.6 * k; ctx.stroke(ponds);
    if (z >= 12) {
      for (const g in blds) { ctx.fillStyle = GROUP_COL[g]; ctx.fill(blds[g]); ctx.strokeStyle = BLD_LINE; ctx.lineWidth = 0.6 * k; ctx.stroke(blds[g]); }
      ctx.fillStyle = '#d3d0cb'; ctx.fill(silos); ctx.strokeStyle = '#a9a39a'; ctx.lineWidth = 0.6 * k; ctx.stroke(silos);
    } else for (const g in blds) { ctx.fillStyle = '#cfc7bb'; ctx.fill(blds[g]); }
  }
  // villages, beaches, harbours, lodges...
  for (const p of list) {
    if (!SMALL(p)) continue;
    const L = world.placeLayout(p), e = L.ext;
    const T = (u, v) => [sx(p.x + u * p.ca - v * p.sa), sy(p.y + u * p.sa + v * p.ca)];
    const rect = (P, a) => { const q = [T(a[0], a[1]), T(a[2], a[1]), T(a[2], a[3]), T(a[0], a[3])]; P.moveTo(q[0][0], q[0][1]); for (let i = 1; i < 4; i++) P.lineTo(q[i][0], q[i][1]); P.closePath(); };
    const [cx, cy] = T((e[0] + e[2]) / 2, (e[1] + e[3]) / 2), rad = Math.hypot(e[2] - e[0], e[3] - e[1]) / 2 / mpp;
    if (cx < -rad - 20 || cy < -rad - 20 || cx > res + rad + 20 || cy > res + rad + 20) continue;
    if (z < 11) {
      if (p.type === 'village' || p.type === 'fishing' || p.type === 'resort' || (p.type === 'hl' && HINTER_KINDS[p.kind].res && z >= 9.5)) {
        const P = new Path2D();
        for (const b of L.B) rect(P, [b[0] - 14, b[1] - 14, b[2] + 14, b[3] + 14]);
        ctx.fillStyle = '#d6cfc3'; ctx.fill(P);
      }
      if (L.X.sand.length) { const P = new Path2D(); for (const a of L.X.sand) rect(P, a); ctx.fillStyle = '#f3e2b0'; ctx.fill(P); }
      continue;
    }
    const X = L.X, fillR = (arr, col) => { if (!arr.length) return; const P = new Path2D(); for (const a of arr) rect(P, a); ctx.fillStyle = col; ctx.fill(P); return P; };
    if (p.type === 'hl') {   // the gravel track out to the road
      const tr = world.hinterTrack(p);
      if (tr) {
        const P = new Path2D(); P.moveTo(sx(tr[0]), sy(tr[1])); for (let q = 2; q < tr.length; q += 2) P.lineTo(sx(tr[q]), sy(tr[q + 1]));
        ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.strokeStyle = '#d6cbb6'; ctx.lineWidth = Math.max(1.8 * k, 6 / mpp); ctx.stroke(P);
        ctx.strokeStyle = '#fbf9f4'; ctx.lineWidth = Math.max(1 * k, 4 / mpp); ctx.stroke(P);
      }
    }
    if (X.fill) for (const a of X.fill) { const P = new Path2D(); rect(P, a); ctx.fillStyle = a[4]; ctx.fill(P); }
    if (X.pens) for (const a of X.pens) { const P = new Path2D(); rect(P, a); ctx.fillStyle = a[4]; ctx.fill(P); ctx.strokeStyle = '#a89c86'; ctx.lineWidth = Math.max(0.8, 0.5 / mpp); ctx.stroke(P); }
    fillR(X.green, '#dcebcf');
    fillR(X.sand, '#f4e3b2');
    fillR(X.paved, '#efe9df');
    const lots = fillR(X.lots, '#dcdad6');
    if (lots && z >= 15) { ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1; ctx.stroke(lots); }
    if (X.lanes.length) {
      const P = new Path2D();
      for (const [a, b, c, d] of X.lanes) { const A = T(a, b), B2 = T(c, d); P.moveTo(A[0], A[1]); P.lineTo(B2[0], B2[1]); }
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#d4ccc0'; ctx.lineWidth = Math.max(2 * k, 9 / mpp); ctx.stroke(P);
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1.2 * k, 7 / mpp); ctx.stroke(P);
    }
    if (X.lifts && X.lifts.length && z >= 12) {   // ski lifts and conveyors: a dark cable with pylons
      const P = new Path2D();
      for (const [a, b, c, d] of X.lifts) { const A = T(a, b), B2 = T(c, d); P.moveTo(A[0], A[1]); P.lineTo(B2[0], B2[1]); }
      ctx.setLineDash([Math.max(3, 6 / mpp), Math.max(2, 3 / mpp)]); ctx.strokeStyle = '#4b4f57'; ctx.lineWidth = Math.max(1, 1.2 / mpp); ctx.stroke(P); ctx.setLineDash([]);
    }
    if (X.pier.length) { const P = fillR(X.pier, '#c9ae86'); ctx.strokeStyle = '#a48a63'; ctx.lineWidth = 0.6 * k; ctx.stroke(P); }
    fillR(X.racks, '#b9a27f');
    if (z >= 13) {
      if (X.cages.length) { const P = new Path2D(); for (const [u, v, r] of X.cages) { const [a, b] = T(u, v); P.moveTo(a + r / mpp, b); P.arc(a, b, r / mpp, 0, Math.PI * 2); } ctx.strokeStyle = '#6f88a6'; ctx.lineWidth = Math.max(1, 1.2 / mpp); ctx.stroke(P); }
      for (const [u, v, len, a] of X.boats) {
        const [bx, by] = T(u, v);
        ctx.save(); ctx.translate(bx, by); ctx.rotate(p.ang + a);
        ctx.beginPath(); ctx.ellipse(0, 0, len / 2 / mpp, len / 6 / mpp, 0, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.strokeStyle = '#61758f'; ctx.lineWidth = 0.8 * k; ctx.stroke(); ctx.restore();
      }
      if (z >= 14) {
        const U = UMB.map(() => new Path2D());
        for (const [u, v, c] of X.umbrellas) { const [a, b] = T(u, v), r = Math.max(1, 1.4 / mpp); U[c].moveTo(a + r, b); U[c].arc(a, b, r, 0, Math.PI * 2); }
        U.forEach((P, i) => { ctx.fillStyle = UMB[i]; ctx.fill(P); });
        const TP = new Path2D();
        for (const [u, v] of X.tents) rect(TP, [u - 2, v - 1.6, u + 2, v + 1.6]);
        ctx.fillStyle = '#e2894f'; ctx.fill(TP);
      }
    }
    for (const [u, v, r, col] of X.round) {
      const [a, b] = T(u, v); ctx.beginPath(); ctx.arc(a, b, Math.max(1.5 * k, r / mpp), 0, Math.PI * 2);
      ctx.fillStyle = col; ctx.fill(); ctx.strokeStyle = p.type === 'lighthouse' ? '#d0453b' : '#b9b2a6'; ctx.lineWidth = p.type === 'lighthouse' ? Math.max(1.5 * k, 2 / mpp) : 0.6 * k; ctx.stroke();
    }
    if (L.B.length) {
      const G = {};
      for (const b of L.B) { const P = G[b[6]] || (G[b[6]] = new Path2D()); rect(P, b); }
      for (const g in G) { ctx.fillStyle = GROUP_COL[g]; ctx.fill(G[g]); ctx.strokeStyle = '#b5ab9c'; ctx.lineWidth = 0.7 * k; ctx.stroke(G[g]); }
    }
  }
}

