// The shape of a city's main-road net. Main roads are the lines of a square net in city-local coordinates; the city's map
// bends that net into the plane: straight (grid cities), gently warped, wandering (organic cities) or wound into rings round
// the centre with avenues running out of it (radial cities). Everything else in the city works in local coordinates, so a
// city of any shape keeps its cells, quarters and density.
//
//   c.warpA, c.warpL   a slow bend (amplitude, wavelength in metres)
//   c.wigA, c.wigL     a quick one on top: main roads that never run straight for long
//   c.ring             rings out to about this distance from the centre (0: none); they dissolve into the plain net beyond

import { noise2 } from '../util/noise.js';

export function bend(c, lx, ly, out) {
  let x = lx, y = ly;
  if (c.ring) {
    // concentric squares become concentric circles
    const ax = Math.abs(lx), ay = Math.abs(ly), m = Math.max(ax, ay);
    let t = (m / c.ring - 0.6) / 0.9; t = t < 0 ? 0 : t > 1 ? 1 : t;
    const w = 1 - t * t * (3 - 2 * t);
    if (m > 0 && w > 0) {
      const a = Math.PI / 4 * (ax >= ay ? ay / ax : ax / ay), co = Math.cos(a) * m, si = Math.sin(a) * m;
      const px = ax >= ay ? co : si, py = ax >= ay ? si : co;
      x += (Math.sign(lx) * px - lx) * w; y += (Math.sign(ly) * py - ly) * w;
    }
  }
  if (c.warpA) {
    const u = lx / c.warpL, v = ly / c.warpL;
    x += noise2(u, v, c.ns) * c.warpA; y += noise2(u + 31.7, v + 11.3, c.ns + 1) * c.warpA;
  }
  if (c.wigA) {
    const u = lx / c.wigL, v = ly / c.wigL;
    x += noise2(u + 5.3, v + 1.9, c.ns + 2) * c.wigA; y += noise2(u + 17.1, v + 41.3, c.ns + 3) * c.wigA;
  }
  out[0] = x; out[1] = y;
  return out;
}

// inverse of bend(): Newton steps with a measured slope
const F = [0, 0], G = [0, 0], H = [0, 0];
export function unbend(c, x, y, out) {
  let lx = x, ly = y;
  if (c.ring) {      // start from the inverse of the pure rings
    const r = Math.hypot(x, y);
    if (r > 0 && r < c.ring * 1.2) {
      const ax = Math.abs(x), ay = Math.abs(y), a = Math.atan2(Math.min(ax, ay), Math.max(ax, ay)) / (Math.PI / 4) * r;
      lx = Math.sign(x) * (ax >= ay ? r : a); ly = Math.sign(y) * (ax >= ay ? a : r);
    }
  }
  let bx = lx, by = ly, be = 1e30;
  for (let k = 0; k < 14; k++) {
    bend(c, lx, ly, F);
    const ex = x - F[0], ey = y - F[1], e = Math.abs(ex) + Math.abs(ey);
    if (e < be) { be = e; bx = lx; by = ly; }
    if (e < 1e-4) break;
    const h = 0.5;
    bend(c, lx + h, ly, G); bend(c, lx, ly + h, H);
    const a = (G[0] - F[0]) / h, b = (H[0] - F[0]) / h, d = (G[1] - F[1]) / h, g = (H[1] - F[1]) / h, det = a * g - b * d;
    if (det > 0.05) { lx += (ex * g - ey * b) / det; ly += (ey * a - ex * d) / det; } else { lx += ex * 0.5; ly += ey * 0.5; }
  }
  out[0] = bx; out[1] = by;
  return out;
}
