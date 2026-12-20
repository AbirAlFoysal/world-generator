// Rivers.
// Every draw* function paints one map tile: (ctx, world, z, X0, Y0, TW, res) = canvas, world, zoom, tile origin (m), tile width (m), pixels.

import { WATER_CSS } from '../palette.js';

// ------------------------------------------------------------ rivers
export function drawRivers(ctx, world, z, X0, Y0, TW, res) {
  const mpp = TW / res, k = res / 256, M = 800;
  const x0 = X0 - M, y0 = Y0 - M, x1 = X0 + TW + M, y1 = Y0 + TW + M;
  const rivers = world.riversInRect(x0, y0, x1, y1);
  if (!rivers.length) return;
  const minW = z < 3 ? 300 : z < 4 ? 150 : z < 5 ? 80 : z < 6 ? 40 : z < 7 ? 20 : z < 8.5 ? 8 : 0;
  const stride = Math.max(1, Math.floor(mpp * 2 / 160));
  const bins = new Map();
  for (const r of rivers) {
    const P = r.p, Wd = r.w, n = Wd.length;
    for (let s = 0; s < n - 1; s += stride) {
      const e = Math.min(n - 1, s + stride);
      const w = Wd[s];
      if (w < minW) continue;
      const ax = P[s * 2], ay = P[s * 2 + 1], bx = P[e * 2], by = P[e * 2 + 1];
      if (Math.max(ax, bx) < x0 || Math.min(ax, bx) > x1 || Math.max(ay, by) < y0 || Math.min(ay, by) > y1) continue;
      const bin = Math.round(Math.log2(w) * 3);
      let path = bins.get(bin);
      if (!path) bins.set(bin, path = new Path2D());
      if (stride === 1 && s > 0 && e < n - 1) {
        // smooth curve through the points: from mid(prev, a) via a to mid(a, b)
        const px = P[s * 2 - 2], py = P[s * 2 - 1];
        path.moveTo(((px + ax) / 2 - X0) / mpp, ((py + ay) / 2 - Y0) / mpp);
        path.quadraticCurveTo((ax - X0) / mpp, (ay - Y0) / mpp, ((ax + bx) / 2 - X0) / mpp, ((ay + by) / 2 - Y0) / mpp);
        if (e === n - 2) { path.moveTo(((ax + bx) / 2 - X0) / mpp, ((ay + by) / 2 - Y0) / mpp); path.lineTo((bx - X0) / mpp, (by - Y0) / mpp); }
      } else { path.moveTo((ax - X0) / mpp, (ay - Y0) / mpp); path.lineTo((bx - X0) / mpp, (by - Y0) / mpp); }
    }
  }
  ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = WATER_CSS;
  for (const [bin, path] of [...bins].sort((a, b) => a[0] - b[0])) {
    const w = Math.pow(2, bin / 3);
    ctx.lineWidth = Math.max(w / mpp, (0.3 + Math.log2(1 + w / 25) * 0.55) * k);
    ctx.stroke(path);
  }
}

