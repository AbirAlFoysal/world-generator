// Railways, ferries, stations and station track layouts.
// Every draw* function paints one map tile: (ctx, world, z, X0, Y0, TW, res) = canvas, world, zoom, tile origin (m), tile width (m), pixels.

// platforms & shelters for stations outside the big station blocks
export function drawStations(ctx, world, z, X0, Y0, TW, res) {
  if (z < 12) return;
  const mpp = TW / res, k = res / 256;
  for (const st of world.stationsInRect(X0 - 300, Y0 - 300, X0 + TW + 300, Y0 + TW + 300)) {
    if (st.kind === 'main') continue;
    const rl = world.rails[st.lines[0]], P = rl.p;
    let bk = 0, bd = 1e18;
    for (let q = 0; q < P.length / 2; q++) { const d = (P[q * 2] - st.x) ** 2 + (P[q * 2 + 1] - st.y) ** 2; if (d < bd) { bd = d; bk = q; } }
    const q2 = Math.min(P.length / 2 - 1, bk + 1), q1 = q2 - 1, a = Math.atan2(P[q2 * 2 + 1] - P[q1 * 2 + 1], P[q2 * 2] - P[q1 * 2]);
    const len = st.kind === 'town' ? 220 : 110;
    ctx.save(); ctx.translate((st.x - X0) / mpp, (st.y - Y0) / mpp); ctx.rotate(a);
    ctx.fillStyle = '#d6d2de'; ctx.strokeStyle = '#a9a3b7'; ctx.lineWidth = 0.7 * k;
    for (const side of st.kind === 'town' ? [-1, 1] : [1]) { ctx.beginPath(); ctx.rect(-len / 2 / mpp, (side > 0 ? 6 : -12) / mpp, len / mpp, 6 / mpp); ctx.fill(); ctx.stroke(); }
    ctx.fillStyle = '#e2d3bd'; ctx.strokeStyle = '#b5ab9c';
    ctx.beginPath(); ctx.rect(-12 / mpp, 14 / mpp, 24 / mpp, (st.kind === 'town' ? 14 : 8) / mpp); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
}

// ------------------------------------------------------------ railways & ferries
export function drawRails(ctx, world, z, X0, Y0, TW, res) {
  if (z < 5) return;
  const mpp = TW / res, k = res / 256, M = 1000;
  const rails = world.railsInRect(X0 - M, Y0 - M, X0 + TW + M, Y0 + TW + M);
  const ferries = world.ferries.filter(f => f.x1 >= X0 && f.x0 <= X0 + TW && f.y1 >= Y0 && f.y0 <= Y0 + TW);
  if (ferries.length) {
    const P = new Path2D();
    for (const f of ferries) for (let i = 0; i < f.p.length; i += 2) { const X = (f.p[i] - X0) / mpp, Y = (f.p[i + 1] - Y0) / mpp; if (i) P.lineTo(X, Y); else P.moveTo(X, Y); }
    ctx.setLineDash([5 * k, 4 * k]); ctx.strokeStyle = '#5b8fd4'; ctx.lineWidth = 1.1 * k; ctx.stroke(P); ctx.setLineDash([]);
  }
  if (!rails.length) return;
  const surf = new Path2D(), tun = new Path2D(), portals = [], bridges = new Path2D();
  const sx = x => (x - X0) / mpp, sy = y => (y - Y0) / mpp;
  const inView = (ax, ay, bx, by, m) => Math.max(ax, bx) > X0 - m && Math.min(ax, bx) < X0 + TW + m && Math.max(ay, by) > Y0 - m && Math.min(ay, by) < Y0 + TW + m;
  let anyBridge = false;
  for (const r of rails) {
    const P = r.p, T = r.tun, n = P.length / 2;
    let prev = -1;
    for (let s = 0; s < n - 1; s++) {
      const ax = P[s * 2], ay = P[s * 2 + 1], bx = P[s * 2 + 2], by = P[s * 2 + 3];
      const under = T[s] && T[s + 1];
      if (!inView(ax, ay, bx, by, 300)) { prev = -1; continue; }
      const path = under ? tun : surf;
      if (prev !== (under ? 1 : 0)) path.moveTo(sx(ax), sy(ay));
      path.lineTo(sx(bx), sy(by));
      if (prev >= 0 && prev !== (under ? 1 : 0)) portals.push([ax, ay, bx - ax, by - ay]);
      prev = under ? 1 : 0;
      // bridges: where the line crosses water or a city main road
      if (!under && z >= 11 && inView(ax, ay, bx, by, 40)) {
        const L = Math.hypot(bx - ax, by - ay), st = Math.max(3, mpp * 1.5), m = Math.ceil(L / st);
        let run = -1;
        for (let q = 0; q <= m + 1; q++) {
          let on = false;
          if (q <= m) {
            const x = ax + (bx - ax) * q / m, y = ay + (by - ay) * q / m;
            on = world.riverDist(x, y) < 5 || world.elev(x, y, 12) <= 0.001 || (world.onArterial(x, y) && !world.crossingNear(x, y, 25));
          }
          if (on && run < 0) run = q;
          if (!on && run >= 0) {
            const t0 = Math.max(0, (run - 1.5) / m), t1 = Math.min(1, (q + 0.5) / m);
            bridges.moveTo(sx(ax + (bx - ax) * t0), sy(ay + (by - ay) * t0));
            bridges.lineTo(sx(ax + (bx - ax) * t1), sy(ay + (by - ay) * t1));
            anyBridge = true; run = -1;
          }
        }
      }
    }
  }
  ctx.lineCap = 'butt'; ctx.lineJoin = 'round';
  // tunnels: faded dashed line, drawn over whatever is above ground
  if (z >= 7) {
    const tw = z < 8 ? 1 * k : Math.max(2 * k, 7 / mpp);
    ctx.setLineDash([tw * 1.8, tw * 1.4]);
    ctx.strokeStyle = 'rgba(120,116,134,0.5)'; ctx.lineWidth = tw; ctx.stroke(tun);
    ctx.setLineDash([]);
  }
  if (z < 8) { ctx.strokeStyle = '#a19eaa'; ctx.lineWidth = 1 * k; ctx.stroke(surf); return; }
  const w = Math.max(2.2 * k, 9 / mpp);
  if (z >= 13) { ctx.strokeStyle = '#dedad3'; ctx.lineWidth = Math.max(w, 22 / mpp); ctx.stroke(surf); }
  if (anyBridge) {   // viaduct deck with dark parapets
    const bw = Math.max(w * 1.8, 20 / mpp);
    ctx.strokeStyle = '#6f6a7a'; ctx.lineWidth = bw + Math.max(4 * k, 3 / mpp); ctx.stroke(bridges);
    ctx.strokeStyle = '#f3f1ee'; ctx.lineWidth = bw; ctx.stroke(bridges);
  }
  ctx.strokeStyle = '#9d99a6'; ctx.lineWidth = w; ctx.stroke(surf);
  ctx.setLineDash([w * 2.2, w * 2.2]); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = w * 0.45; ctx.stroke(surf); ctx.setLineDash([]);
  // tunnel portals: a dark bracket where the line goes underground
  if (z >= 11) {
    const pp = new Path2D(), h = Math.max(w * 1.4, 10 / mpp);
    for (const [x, y, dx, dy] of portals) {
      const L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, X = sx(x), Y = sy(y);
      pp.moveTo(X - uy * h, Y + ux * h); pp.lineTo(X + uy * h, Y - ux * h);
    }
    ctx.strokeStyle = '#5d5867'; ctx.lineWidth = Math.max(2.2 * k, 3 / mpp); ctx.lineCap = 'round'; ctx.stroke(pp);
  }
}

// ------------------------------------------------------------ station track layouts
// platform tracks, platforms with canopies and a footbridge, the points fanning out to the lines, buffer stops at a terminus
export function drawYards(ctx, world, z, X0, Y0, TW, res) {
  if (z < 8) return;
  const mpp = TW / res, k = res / 256;
  const yards = world.yardsInRect(X0 - 100, Y0 - 100, X0 + TW + 100, Y0 + TW + 100);
  if (!yards.length) return;
  const sx = x => (x - X0) / mpp, sy = y => (y - Y0) / mpp;
  const tracks = new Path2D();
  for (const Y of yards) for (const L of world.yardPolys(Y)) {
    tracks.moveTo(sx(L[0]), sy(L[1]));
    for (let q = 2; q < L.length; q += 2) tracks.lineTo(sx(L[q]), sy(L[q + 1]));
  }
  ctx.lineCap = 'butt'; ctx.lineJoin = 'round';
  if (z < 13) {   // small scale: the station reads as a widening of the line
    ctx.strokeStyle = '#9d99a6'; ctx.lineWidth = Math.max(1.4 * k, 4.6 / mpp); ctx.stroke(tracks);
    return;
  }
  const at = (Y, u, v) => [sx(Y.x + Y.ux * u + Y.vx * v), sy(Y.y + Y.uy * u + Y.vy * v)];
  const quad = (path, Y, u0, v0, u1, v1) => { const a = at(Y, u0, v0), b = at(Y, u1, v0), c = at(Y, u1, v1), d = at(Y, u0, v1); path.moveTo(a[0], a[1]); path.lineTo(b[0], b[1]); path.lineTo(c[0], c[1]); path.lineTo(d[0], d[1]); path.closePath(); };
  // ballast bed
  ctx.strokeStyle = '#d6d1c7'; ctx.lineWidth = Math.max(2 * k, 6.5 / mpp); ctx.stroke(tracks);
  const plat = new Path2D(), canopy = new Path2D(), bridge = new Path2D(), buf = new Path2D();
  for (const Y of yards) {
    const hl = Y.Lp / 2;
    for (const [o0, o1] of Y.plats) {
      quad(plat, Y, -hl, o0 + 0.3, hl, o1 - 0.3);
      if (z >= 14) quad(canopy, Y, -hl * 0.55, o0 + 0.9, hl * 0.55, o1 - 0.9);
    }
    if (z >= 15 && Y.plats.length > 1) {   // footbridge (stairs & lifts) over the tracks, from the station building's side
      const v0 = Y.plats[0][0], v1 = Y.plats[Y.plats.length - 1][1], u = hl * 0.3 * (Y.front > 0 ? 1 : -1);
      quad(bridge, Y, u - 2, v0, u + 2, v1);
    }
    for (const side of [-1, 1]) if (!Y.open[String(side)]) for (const v of Y.tracks) quad(buf, Y, side * (hl + 6) - 1, v - 1.6, side * (hl + 6) + 1, v + 1.6);
  }
  ctx.fillStyle = '#d3d0da'; ctx.fill(plat); ctx.strokeStyle = '#a7a1b5'; ctx.lineWidth = Math.max(0.6 * k, 0.5 / mpp); ctx.stroke(plat);
  if (z >= 14) { ctx.fillStyle = 'rgba(150,143,168,0.45)'; ctx.fill(canopy); }
  // the rails: a dark track with a light gap between the two rails when close enough to see them
  ctx.strokeStyle = '#6f6a7a'; ctx.lineWidth = Math.max(1 * k, 1.9 / mpp); ctx.stroke(tracks);
  if (1.9 / mpp > 3) { ctx.strokeStyle = '#c9c3b8'; ctx.lineWidth = 1.1 / mpp; ctx.stroke(tracks); }
  if (z >= 15) { ctx.fillStyle = '#efe9df'; ctx.fill(bridge); ctx.strokeStyle = '#8f889c'; ctx.lineWidth = Math.max(0.8 * k, 0.6 / mpp); ctx.stroke(bridge); }
  ctx.fillStyle = '#c0392b'; ctx.fill(buf);
}

