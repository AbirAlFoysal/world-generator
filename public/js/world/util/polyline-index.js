// Spatial bucket index over polylines (rivers, rails) with nearest-distance queries.

import { RB } from '../config.js';
import { clamp } from './math.js';

// ---------------------------------------------------------------- polyline index
export function buildIndex(polys) {
  const m = new Map();
  polys.forEach((pl, pi) => {
    const P = pl.p;
    for (let s = 0; s < P.length / 2 - 1; s++) {
      const key = Math.floor(P[s * 2] / RB) + Math.floor(P[s * 2 + 1] / RB) * 4096;
      let b = m.get(key);
      if (!b) m.set(key, b = []);
      b.push(pi, s);
    }
  });
  return m;
}
// distance from (x,y) to the nearest polyline edge (minus half width); sets G._hit
export function indexDist(index, polys, x, y, halfW) {
  const bi = Math.floor(x / RB), bj = Math.floor(y / RB);
  let best = 1e9, hit = null, seg = -1;
  for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
    const b = index.get((bi + di) + (bj + dj) * 4096);
    if (!b) continue;
    for (let t = 0; t < b.length; t += 2) {
      const pl = polys[b[t]], s = b[t + 1], P = pl.p;
      const ax = P[s * 2], ay = P[s * 2 + 1], vx = P[s * 2 + 2] - ax, vy = P[s * 2 + 3] - ay;
      const wx = x - ax, wy = y - ay, L = vx * vx + vy * vy;
      const u = L > 0 ? clamp((wx * vx + wy * vy) / L, 0, 1) : 0;
      const dx = wx - vx * u, dy = wy - vy * u;
      const d = Math.sqrt(dx * dx + dy * dy) - (pl.w ? pl.w[s] * 0.5 : halfW);
      if (d < best) { best = d; hit = pl; seg = s; }
    }
  }
  indexDist.hit = hit; indexDist.seg = seg;
  return best;
}

