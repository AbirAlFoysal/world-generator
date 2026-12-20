// Airports, army bases, power plants.
// Every draw* function paints one map tile: (ctx, world, z, X0, Y0, TW, res) = canvas, world, zoom, tile origin (m), tile width (m), pixels.

import { WATER_CSS } from '../palette.js';
import { SeedWorld, rng } from '../../world/index.js';

// ------------------------------------------------------------ airports, army bases, power plants
export function drawSites(ctx, world, z, X0, Y0, TW, res) {
  if (z < 6) return;
  const mpp = TW / res, k = res / 256;
  const sites = world.sitesInRect(X0 - 500, Y0 - 500, X0 + TW + 500, Y0 + TW + 500);
  for (const s of sites) {
    const T = (u, v) => [(s.x + u * s.ca - v * s.sa - X0) / mpp, (s.y + u * s.sa + v * s.ca - Y0) / mpp];
    const rectP = (P, u0, v0, u1, v1) => { const a = T(u0, v0), b = T(u1, v0), c = T(u1, v1), d = T(u0, v1); P.moveTo(a[0], a[1]); P.lineTo(b[0], b[1]); P.lineTo(c[0], c[1]); P.lineTo(d[0], d[1]); P.closePath(); };
    const fill = (style, fn) => { const P = new Path2D(); fn(P); ctx.fillStyle = style; ctx.fill(P); return P; };
    const line = (style, wpx, fn, dash) => { const P = new Path2D(); fn(P); ctx.strokeStyle = style; ctx.lineWidth = wpx; ctx.setLineDash(dash || []); ctx.stroke(P); ctx.setLineDash([]); };
    const w = s.w, h = s.h, r = rng(s.seed);
    const areaCol = { airport: '#e3e2ec', airfield: '#e3e2ec', military: '#f1e0de', power: '#e4e1ec', solar: '#e6e9e2', nuclear: '#e4e1ec', wind: 'rgba(230,236,226,0.5)', hydro: '#e4e1ec' }[s.type];
    const area = fill(areaCol, P => rectP(P, -w / 2, -h / 2, w / 2, h / 2));
    if (z < 9) {
      if (s.type === 'airport' || s.type === 'airfield') line('#bcbac8', Math.max(60 / mpp, 1.3 * k), P => { const a = T(-w * 0.42, -h * 0.2), b = T(w * 0.42, -h * 0.2); P.moveTo(a[0], a[1]); P.lineTo(b[0], b[1]); });
      continue;
    }
    // fence
    line(s.type === 'military' ? '#c99089' : '#c6c3d1', 1 * k, P => rectP(P, -w / 2, -h / 2, w / 2, h / 2), [4 * k, 3 * k]);
    const blds = new Path2D();
    if (s.type === 'airport' || s.type === 'airfield') {
      const intl = s.type === 'airport';
      const runways = intl ? [[-h * 0.22, w * 0.84, 0], [h * 0.06, w * 0.68, w * 0.06]] : [[-h * 0.12, w * 0.86, 0]];
      fill('#d4d2dc', P => rectP(P, -w * 0.28, h * (intl ? 0.18 : 0.16), w * 0.28, h * 0.33));            // apron
      line('#d0ced8', Math.max(25 / mpp, 1 * k), P => { const a = T(-w * 0.4, runways[0][0] + h * 0.09), b = T(w * 0.4, runways[0][0] + h * 0.09); P.moveTo(a[0], a[1]); P.lineTo(b[0], b[1]); for (const f of [-0.3, 0, 0.3]) { const c = T(w * f, runways[0][0]), d = T(w * f, h * 0.2); P.moveTo(c[0], c[1]); P.lineTo(d[0], d[1]); } });
      for (const [v, len, du] of runways) {
        fill('#bfbcc9', P => rectP(P, du - len / 2, v - 30, du + len / 2, v + 30));
        if (z >= 12) line('#ffffff', Math.max(1, 1 / mpp), P => { const a = T(du - len / 2 + 80, v), b = T(du + len / 2 - 80, v); P.moveTo(a[0], a[1]); P.lineTo(b[0], b[1]); }, [30 / mpp, 25 / mpp]);
      }
      if (z >= 11) {
        rectP(blds, -w * 0.2, h * 0.33, w * 0.2, h * 0.41);                       // terminal
        for (let q = 0; q < (intl ? 3 : 1); q++) rectP(blds, w * 0.3 + q * 110, h * 0.18, w * 0.3 + q * 110 + 80, h * 0.3);   // hangars
        rectP(blds, w * 0.24, h * 0.34, w * 0.24 + 18, h * 0.34 + 18);              // tower
      }
    } else if (s.type === 'military') {
      ctx.save(); ctx.clip(area);
      if (z >= 10) line('rgba(200,140,130,0.35)', 1 * k, P => { for (let q = -w; q < w; q += 90) { const a = T(q - h / 2, -h / 2), b = T(q + h / 2, h / 2); P.moveTo(a[0], a[1]); P.lineTo(b[0], b[1]); } });
      fill('#e3dbcf', P => rectP(P, w * 0.05, -h * 0.25, w * 0.32, h * 0.2));        // parade ground
      fill('#cfe2bd', P => rectP(P, w * 0.36, -h * 0.45, w * 0.48, h * 0.45));       // firing range
      fill('#d9d7dc', P => rectP(P, -w * 0.45, h * 0.25, -w * 0.05, h * 0.44));      // vehicle depot
      ctx.restore();
      if (z >= 11) for (let a = -w * 0.44; a < -w * 0.02; a += 95) for (let b = -h * 0.42; b < h * 0.2; b += 38) rectP(blds, a, b, a + 70, b + 16);
    } else if (s.type === 'power') {
      if (z >= 11) {
        rectP(blds, -w * 0.4, -h * 0.35, w * 0.05, h * 0.05);
        rectP(blds, w * 0.08, -h * 0.4, w * 0.13, -h * 0.33);
        const towers = new Path2D();
        for (let q = 0; q < 3; q++) { const [cx, cy] = T(-w * 0.3 + q * 130, h * 0.28); const rr = 48 / mpp; towers.moveTo(cx + rr, cy); towers.arc(cx, cy, rr, 0, Math.PI * 2); }
        ctx.fillStyle = '#d2cdd9'; ctx.fill(towers); ctx.strokeStyle = '#b5afbf'; ctx.lineWidth = Math.max(1, 6 / mpp); ctx.stroke(towers);
        line('#bdb8c6', Math.max(0.8, 1.5 / mpp), P => { for (let a = w * 0.15; a < w * 0.45; a += 25) { const p = T(a, -h * 0.1), q = T(a, h * 0.4); P.moveTo(p[0], p[1]); P.lineTo(q[0], q[1]); } });
      }
    } else if (s.type === 'nuclear') {
      if (z >= 11) {
        const domes = new Path2D(), towers = new Path2D();
        for (let q = 0; q < 2; q++) { const [cx, cy] = T(-w * 0.3 + q * 120, -h * 0.15); const rr = 30 / mpp; domes.moveTo(cx + rr, cy); domes.arc(cx, cy, rr, 0, Math.PI * 2); }
        for (let q = 0; q < 2; q++) { const [cx, cy] = T(w * 0.15 + q * 170, h * 0.2); const rr = 70 / mpp; towers.moveTo(cx + rr, cy); towers.arc(cx, cy, rr, 0, Math.PI * 2); }
        rectP(blds, -w * 0.42, h * 0.05, -w * 0.05, h * 0.3);
        ctx.fillStyle = '#d2cdd9'; ctx.fill(towers); ctx.strokeStyle = '#b5afbf'; ctx.lineWidth = Math.max(1, 8 / mpp); ctx.stroke(towers);
        ctx.fillStyle = '#c9c4d6'; ctx.fill(domes); ctx.strokeStyle = '#a49db3'; ctx.lineWidth = Math.max(1, 3 / mpp); ctx.stroke(domes);
      }
    } else if (s.type === 'wind') {
      if (z >= 10) {
        const tw = new Path2D(), blades = new Path2D(), rot = (s.seed % 628) / 100;
        for (let a = -w * 0.45; a <= w * 0.45; a += 400) for (let b = -h * 0.4; b <= h * 0.4; b += 450) {
          const [cx, cy] = T(a + ((b / 450) % 2) * 200, b), rr = Math.max(2 * k, 3 / mpp), L = Math.max(5 * k, 55 / mpp);
          tw.moveTo(cx + rr, cy); tw.arc(cx, cy, rr, 0, Math.PI * 2);
          for (let q = 0; q < 3; q++) { const an = rot + q * 2.094; blades.moveTo(cx, cy); blades.lineTo(cx + Math.cos(an) * L, cy + Math.sin(an) * L); }
        }
        ctx.strokeStyle = '#8f96a8'; ctx.lineWidth = Math.max(0.8 * k, 3 / mpp); ctx.stroke(blades); ctx.fillStyle = '#f5f6f8'; ctx.fill(tw); ctx.strokeStyle = '#7c8396'; ctx.lineWidth = 0.6 * k; ctx.stroke(tw);
      }
    } else if (s.type === 'hydro') {
      // dam wall across the river, reservoir upstream, power house below
      const [ax, ay] = T(-w * 0.1, -h / 2), [bx, by] = T(-w * 0.1, h / 2);
      // reservoir: a drowned valley, a lobed ellipse reaching upstream from the dam wall
      const res = new Path2D(); {
        const L = w * 2.4 + 300, Wd = h * 0.75, N = 48;
        for (let q = 0; q <= N; q++) {
          const t = q / N * Math.PI * 2, wob = 1 + 0.22 * SeedWorld.noise2(Math.cos(t) * 2 + s.seed % 97, Math.sin(t) * 2, 7) + 0.1 * Math.sin(t * 5 + s.seed);
          const u = -w * 0.1 - L / 2 + Math.cos(t) * L / 2 * wob, v = Math.sin(t) * Wd * wob * (0.55 + 0.45 * Math.sin(t / 2 + 0.6));
          const [X, Y] = T(Math.min(u, -w * 0.1), v); q ? res.lineTo(X, Y) : res.moveTo(X, Y);
        }
        res.closePath();
      }
      ctx.fillStyle = WATER_CSS; ctx.fill(res);
      ctx.strokeStyle = '#8d8a96'; ctx.lineWidth = Math.max(2 * k, 14 / mpp); ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
      if (z >= 12) rectP(blds, w * 0.05, -h * 0.12, w * 0.35, h * 0.12);
    } else if (s.type === 'solar') {
      if (z >= 11) fill('#8798c2', P => { for (let b = -h * 0.45; b < h * 0.45; b += 12) rectP(P, -w * 0.46, b, w * 0.46, b + 6); });
      else fill('#a8b6d4', P => rectP(P, -w * 0.46, -h * 0.45, w * 0.46, h * 0.45));
    }
    if (z >= 11) {
      const air = s.type === 'airport' || s.type === 'airfield';
      if (air) fill('#dcdad6', P => rectP(P, -w * 0.12, h * 0.42, w * 0.12, h * 0.48));       // car park
      line('#d4ccc0', Math.max(2 * k, 11 / mpp), P => { const a = T(0, h / 2 + 45), b = T(0, air ? h * 0.41 : h * 0.3); P.moveTo(a[0], a[1]); P.lineTo(b[0], b[1]); });
      line('#ffffff', Math.max(1.2 * k, 8 / mpp), P => { const a = T(0, h / 2 + 45), b = T(0, air ? h * 0.41 : h * 0.3); P.moveTo(a[0], a[1]); P.lineTo(b[0], b[1]); });
      rectP(blds, 10, h / 2 - 14, 22, h / 2 - 4);                                       // gatehouse
    }
    ctx.fillStyle = '#d5d2dd'; ctx.fill(blds); ctx.strokeStyle = '#b9b5c4'; ctx.lineWidth = 0.6 * k; ctx.stroke(blds);
    void r;
  }
  // power lines from plants to their towns
  if (z >= 8) {
    const P = new Path2D(), pyl = new Path2D();
    for (const s of world.sitesInRect(X0 - 40000, Y0 - 40000, X0 + TW + 40000, Y0 + TW + 40000)) {
      if (s.type !== 'power' && s.type !== 'solar') continue;
      const c = s.city, dx = c.x - s.x, dy = c.y - s.y, L = Math.hypot(dx, dy), end = L - c.R * 0.85;
      if (end <= 0) continue;
      const a = [(s.x - X0) / mpp, (s.y - Y0) / mpp], b = [(s.x + dx / L * end - X0) / mpp, (s.y + dy / L * end - Y0) / mpp];
      P.moveTo(a[0], a[1]); P.lineTo(b[0], b[1]);
      if (z >= 12) for (let d = 0; d < end; d += 320) { const X = (s.x + dx / L * d - X0) / mpp, Y = (s.y + dy / L * d - Y0) / mpp; pyl.rect(X - 1.5 * k, Y - 1.5 * k, 3 * k, 3 * k); }
    }
    ctx.strokeStyle = 'rgba(120,112,140,0.75)'; ctx.lineWidth = 0.8 * k; ctx.stroke(P);
    ctx.fillStyle = '#857d96'; ctx.fill(pyl);
  }
}

