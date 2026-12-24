// Towns on slopes: how steep the ground is, where a town can stand on it, and the lie of the land inside a street cell.
// Mixed into World (see ../World.js): `this` is the World instance.
//
// What real hill towns do, and what is done here:
//   the site       nobody founds a town on a cliff: it stands on the nearest ground that can be built on
//   main roads     in a small town they climb across the slope, not straight up it, so they are 0.7 times as steep
//   streets        follow the contours and are nearly level; public stairways join them straight up the slope
//                  (../streets/engines.js, terraces)
//   plots          level terraces behind retaining walls (../../street3d/hillside.js); what is too steep stays green

import { clamp } from '../util/math.js';

const METRES = 5200;                       // height of elev() = 1
export const STEEP = 0.09;                 // rise per metre from which a street cell is laid out along the contours
export const TOO_STEEP = 0.62;             // about 32 degrees: not built on
export const CLIFF = 0.38;                 // no street cell where the ground is steeper than this all over
const SITE_MAX = 0.32, CLIMB = 0.1;

export class HillsideMixin {
  // the ground a settlement of radius R would stand on: { g: mean slope (of the whole or of its middle, whichever is steeper), dx, dy: mean direction uphill (length = slope), wet: share of water }
  siteSlope(x, y, R) {
    let g = 0, dx = 0, dy = 0, n = 0, mid = 0, m = 0; const d = 60, N = 14;
    // five points in the middle, which counts by itself, then all over the town
    for (let a = -5; a < N; a++) {
      const r = a === -5 ? 0 : a < 0 ? Math.min(280, R * 0.5) : R * Math.sqrt((a + 0.5) / N) * 0.9, t = a < 0 ? a * Math.PI / 2 : a * 2.4, X = x + Math.cos(t) * r, Y = y + Math.sin(t) * r;
      if (this.elev(X, Y, 12) <= 0.001) continue;
      const u = (this.elev(X + d, Y, 12) - this.elev(X - d, Y, 12)) * METRES / (2 * d), v = (this.elev(X, Y + d, 12) - this.elev(X, Y - d, 12)) * METRES / (2 * d);
      if (a < 0) { mid += Math.hypot(u, v); m++; } else { g += Math.hypot(u, v); dx += u; dy += v; n++; }
    }
    return n ? { g: Math.max(g / n, m ? mid / m : 0), dx: dx / n, dy: dy / n, wet: 1 - n / N } : { g: 9, dx: 0, dy: 0, wet: 1 };
  }
  // the nearest place to (x, y) where a town of radius R can stand: null = right here, or nowhere better within 4 km
  gentlerSite(x, y, R, here) {
    if (here.g <= SITE_MAX) return null;
    let best = null;
    for (let k = 0; k < 60; k++) {
      const a = k * 2.399963, d = 4000 * Math.sqrt((k + 1) / 60), X = x + Math.cos(a) * d, Y = y + Math.sin(a) * d, e = this.elev(X, Y, 10);
      if (e <= 0.006 || e > 0.5 || !this.roomFor(X, Y, R, 0)) continue;
      const s = this.siteSlope(X, Y, R);
      if (s.wet > here.wet + 0.08 || s.g >= here.g * 0.8) continue;
      if (s.g <= SITE_MAX) return { x: X, y: Y, e, s };      // they are tried from near to far
      if (!best || s.g < best.s.g) best = { x: X, y: Y, e, s };
    }
    return best;
  }
  // which way the main-road net of a small hill town is turned: 45 degrees to the slope. null = as it comes
  climbAngle(R, s) {
    if (s.g < CLIMB || R > 3500 || Math.hypot(s.dx, s.dy) < s.g * 0.6) return null;
    const q = Math.PI / 2; return ((Math.atan2(s.dy, s.dx) + Math.PI / 4) % q + q) % q;
  }
  // mean slope of street cell (i, j)
  cellSlope(c, i, j) {
    const C = c._slopes || (c._slopes = new Map()), key = i * 65536 + j; let g = C.get(key); if (g !== undefined) return g;
    const p = [0, 0], E = [], S = c.S, st = S / 3;
    for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) { this.toWorld(c, (i + a / 3) * S, (j + b / 3) * S, p); E.push(Math.max(0, this.elev(p[0], p[1], 12)) * METRES); }
    g = 0;
    for (let b = 0; b < 3; b++) for (let a = 0; a < 3; a++) { const k = b * 4 + a; g += Math.hypot(E[k + 1] - E[k] + E[k + 5] - E[k + 4], E[k + 4] - E[k] + E[k + 5] - E[k + 1]) / (2 * st); }
    C.set(key, g /= 9); return g;
  }
  // the lie of the land over polygon P (relative to the city centre): h(x, y) in metres, grad(x, y) => [gx, gy] uphill
  landOver(c, P) {
    let x0 = 1e30, y0 = 1e30, x1 = -1e30, y1 = -1e30; for (const v of P) { x0 = Math.min(x0, v[0]); y0 = Math.min(y0, v[1]); x1 = Math.max(x1, v[0]); y1 = Math.max(y1, v[1]); }
    x0 -= 30; y0 -= 30; x1 += 30; y1 += 30;
    const nx = Math.ceil((x1 - x0) / 30), ny = Math.ceil((y1 - y0) / 30), sx = (x1 - x0) / nx, sy = (y1 - y0) / ny, W = nx + 1, E = new Float64Array(W * (ny + 1));
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) E[j * W + i] = this.elev(c.x + x0 + i * sx, c.y + y0 + j * sy, 12) * METRES;
    const h = (x, y) => {
      const u = clamp((x - x0) / sx, 0, nx - 1e-6), v = clamp((y - y0) / sy, 0, ny - 1e-6), i = Math.floor(u), j = Math.floor(v), s = u - i, t = v - j, k = j * W + i;
      return (E[k] * (1 - s) + E[k + 1] * s) * (1 - t) + (E[k + W] * (1 - s) + E[k + W + 1] * s) * t;
    };
    const grad = (x, y) => [(h(x + 16, y) - h(x - 16, y)) / 32, (h(x, y + 16) - h(x, y - 16)) / 32];
    return { h, grad };
  }
}
