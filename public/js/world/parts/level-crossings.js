// Level crossings: where a road crosses a railway at ground level, with its signal posts, lights and barriers.
// Real rules: motorways, regional roads and high-speed lines are always grade-separated (bridges); local roads, tracks,
// footpaths and the main streets of smaller towns cross ordinary lines on the level. Computed lazily, by 16 km tile,
// from the finished roads and railways, so they change nothing else in the world.
// Mixed into World (see ../World.js): `this` is the World instance.

import { ART } from '../config.js';
import { hash3 } from '../util/hash.js';
import { indexDist } from '../util/polyline-index.js';

const TILE = 16000;
const TOWN_POP = 50000;           // towns smaller than this cross their railway on the level; bigger ones bridge it
export const CROSSING = {
  full: { label: 'Full-barrier level crossing', protect: 'full barriers on both sides, flashing red lights, bells', posts: 4, arms: 4, lights: true },
  half: { label: 'Automatic half-barrier crossing', protect: 'half barriers on the approach side, flashing red lights, bells', posts: 2, arms: 2, lights: true },
  open: { label: 'Open level crossing', protect: 'flashing red lights and St Andrew’s crosses, no barriers', posts: 2, arms: 0, lights: true },
  gated: { label: 'Gated farm crossing', protect: 'gates the user opens and closes, St Andrew’s crosses, telephone to the signaller', posts: 2, arms: 0, lights: false },
  foot: { label: 'Footpath crossing', protect: 'kissing gates, “Stop – look – listen” signs, miniature red/green warning lights', posts: 2, arms: 0, lights: true },
};

export class LevelCrossingsMixin {
  // does a road of class `cls` at (x,y) go over the railway on a bridge? (ground-level railway within `d` m)
  railBridgeAt(x, y, cls, d) {
    if (this.railSurfDist(x, y) >= (d || 8)) return false;
    const rl = indexDist.hit;
    return cls <= 1 || !!(rl && rl.hs);
  }
  // the posts of a crossing: where they stand, which way they face, and the barrier arm each one lowers
  // (half barriers: only the approach lane on each side, the exit is left open so no one is trapped on the track)
  // hw: half width of the road, rh: half width of the track bed (the 2D map draws both wider than the 3D view)
  crossingPosts(X, hw = X.hw, rh = 3.2) {
    const D = CROSSING[X.kind], vx = -X.uy, vy = X.ux, cr = X.ux * X.ry - X.uy * X.rx, sin = Math.max(0.35, Math.abs(cr)), sgn = cr < 0 ? -sin : sin;
    const cos = X.ux * X.rx + X.uy * X.ry, gap = rh + (X.kind === 'foot' ? 1 : 2.2), side = hw + 1.2, out = [];
    // a point `v` across the road and `gap` clear of the track centre line, on side su of the track: u along the road
    const at = (su, v) => (gap * su + v * cos) / sgn;
    for (const [su, sv] of D.posts === 4 ? [[-1, 1], [1, -1], [-1, -1], [1, 1]] : [[-1, 1], [1, -1]]) {
      const u = at(su, side * sv), ua = at(su, 0.3 * sv), s2 = Math.sign(u - at(-su, side * sv)) || su;
      // the post faces the traffic coming towards the track; its arm reaches to the road's centre line
      out.push({ x: X.x + X.ux * u + vx * side * sv, y: X.y + X.uy * u + vy * side * sv, vx: -X.ux * s2, vy: -X.uy * s2, lights: D.lights, arm: out.length < D.arms,
        ax: X.x + X.ux * ua + vx * 0.3 * sv, ay: X.y + X.uy * ua + vy * 0.3 * sv, sv });
    }
    return out;
  }
  crossingsInRect(x0, y0, x1, y1) {
    const out = [];
    for (let j = Math.floor(y0 / TILE); j <= Math.floor(y1 / TILE); j++)
      for (let i = Math.floor(x0 / TILE); i <= Math.floor(x1 / TILE); i++)
        for (const X of this.crossingTile(i, j)) if (X.x >= x0 && X.x <= x1 && X.y >= y0 && X.y <= y1) out.push(X);
    return out;
  }
  crossingNear(x, y, d) {
    let best = null, bd = d;
    for (const X of this.crossingsInRect(x - d, y - d, x + d, y + d)) { const q = Math.hypot(X.x - x, X.y - y); if (q < bd) { bd = q; best = X; } }
    return best;
  }
  crossingTile(i, j) {
    const key = i + ',' + j, C = this._lxTiles || (this._lxTiles = new Map());
    let T = C.get(key);
    if (T) return T;
    T = [];
    const X0 = i * TILE, Y0 = j * TILE, X1 = X0 + TILE, Y1 = Y0 + TILE, own = (x, y) => x >= X0 && x < X1 && y >= Y0 && y < Y1;
    // ground-level, ordinary railway segments in this tile
    const segs = [];
    for (const rl of this.railsInRect(X0 - 50, Y0 - 50, X1 + 50, Y1 + 50)) {
      if (rl.hs) continue;
      const P = rl.p;
      for (let k = 0; k + 3 < P.length; k += 2) {
        const s = k / 2;
        if (rl.tun[s] || rl.tun[s + 1]) continue;
        const ax = P[k], ay = P[k + 1], bx = P[k + 2], by = P[k + 3];
        if (Math.max(ax, bx) < X0 - 50 || Math.min(ax, bx) > X1 + 50 || Math.max(ay, by) < Y0 - 50 || Math.min(ay, by) > Y1 + 50) continue;
        segs.push({ rl, ax, ay, bx, by });
      }
    }
    if (!segs.length) { C.set(key, T); return T; }
    const wet = (x, y) => this.elev(x, y, 12) <= 0.001 || this.riverDist(x, y) < 5;
    const add = (x, y, ux, uy, sg, road, kind, hw, town) => {
      if (!own(x, y) || wet(x, y)) return;
      if (this.yardsInRect(x - 120, y - 120, x + 120, y + 120).length) return;     // in a station throat: the tracks fan out, a bridge instead
      for (const o of T) if (Math.hypot(o.x - x, o.y - y) < 30) return;
      const rL = Math.hypot(sg.bx - sg.ax, sg.by - sg.ay);
      T.push({ x, y, ux, uy, rx: (sg.bx - sg.ax) / rL, ry: (sg.by - sg.ay) / rL, kind, hw, rail: sg.rl, road, town, id: hash3(Math.round(x), Math.round(y), this.S + 5101) });
    };
    // country roads: local roads (scenic ones too), tracks and footpaths
    for (const r of this.roadsInRect(X0, Y0, X1, Y1)) {
      if (r.cls <= 1) continue;
      const P = r.trim, TT = r.trimTun;
      if (!P || P.length < 4) continue;
      for (let k = 0; k + 3 < P.length; k += 2) {
        const s = k / 2;
        if (TT && (TT[s] || TT[s + 1])) continue;
        const ax = P[k], ay = P[k + 1], bx = P[k + 2], by = P[k + 3];
        if (Math.max(ax, bx) < X0 || Math.min(ax, bx) > X1 || Math.max(ay, by) < Y0 || Math.min(ay, by) > Y1) continue;
        for (const sg of segs) {
          const t = segX(ax, ay, bx, by, sg.ax, sg.ay, sg.bx, sg.by);
          if (t < 0) continue;
          const L = Math.hypot(bx - ax, by - ay), h = hash3(Math.round(ax), Math.round(ay), this.S + 5102) / 4294967296;
          const kind = r.cls === 2 ? (h < 0.55 ? 'half' : 'full') : r.cls === 3 ? (h < 0.6 ? 'open' : 'gated') : 'foot';
          add(ax + (bx - ax) * t, ay + (by - ay) * t, (bx - ax) / L, (by - ay) / L, sg, r, kind, [0, 0, 3.5, 2, 0.8][r.cls], null);
        }
      }
    }
    // towns: the railway crosses the main-road grid (every cell edge is a main road) on the level in smaller towns
    for (const c of this.citiesInRect(X0, Y0, X1, Y1)) {
      if (c.pop >= TOWN_POP || !own(c.x, c.y)) continue;
      const q = [0, 0], w = [0, 0], S = c.S;
      for (const rl of this.railsInRect(c.x - c.R * 1.6, c.y - c.R * 1.6, c.x + c.R * 1.6, c.y + c.R * 1.6)) {
        if (rl.hs) continue;
        const P = rl.p;
        let pi = null, pj = null, px = 0, py = 0;
        for (let k = 0; k + 3 < P.length; k += 2) {
          const s = k / 2;
          if (rl.tun[s] || rl.tun[s + 1]) { pi = null; continue; }
          const ax = P[k], ay = P[k + 1], bx = P[k + 2], by = P[k + 3], n = Math.ceil(Math.hypot(bx - ax, by - ay) / 8);
          for (let t = 0; t <= n; t++) {
            const x = ax + (bx - ax) * t / n, y = ay + (by - ay) * t / n;
            if (Math.abs(x - c.x) > c.R * 1.6 || Math.abs(y - c.y) > c.R * 1.6) { pi = null; continue; }
            this.toLocal(c, x, y, q);
            const ci = Math.floor(q[0] / S), cj = Math.floor(q[1] / S);
            if (pi !== null && (ci !== pi || cj !== pj) && Math.abs(ci - pi) + Math.abs(cj - pj) === 1 && this.cell(c, ci, cj) && this.cell(c, pi, pj)) {
              // crossed a cell edge = a main road: the crossing point on the edge, the road running along it
              const vert = ci !== pi, e = vert ? Math.max(ci, pi) * S : Math.max(cj, pj) * S;
              const lx0 = px, ly0 = py, lx1 = q[0], ly1 = q[1], f = vert ? (e - lx0) / (lx1 - lx0) : (e - ly0) / (ly1 - ly0);
              const lx = lx0 + (lx1 - lx0) * f, ly = ly0 + (ly1 - ly0) * f;
              const p = this.toWorld(c, lx, ly, [0, 0]); this.toWorld(c, lx + (vert ? 0 : 6), ly + (vert ? 6 : 0), w);
              const L = Math.hypot(w[0] - p[0], w[1] - p[1]) || 1;
              add(p[0], p[1], (w[0] - p[0]) / L, (w[1] - p[1]) / L, { rl, ax, ay, bx, by }, null, 'full', Math.max(3, this.mainHalf(c, vert, vert ? Math.max(ci, pi) : Math.max(cj, pj), vert ? cj : ci) - 1 - (c.form === 'grid' ? 3 : 0)), c);
            }
            pi = ci; pj = cj; px = q[0]; py = q[1];
          }
        }
      }
    }
    C.set(key, T);
    return T;
  }
}

// where segment a-b crosses segment c-d: the fraction along a-b, or -1
function segX(ax, ay, bx, by, cx, cy, dx, dy) {
  const den = (bx - ax) * (dy - cy) - (by - ay) * (dx - cx);
  if (!den) return -1;
  const t = ((cx - ax) * (dy - cy) - (cy - ay) * (dx - cx)) / den, u = ((cx - ax) * (by - ay) - (cy - ay) * (bx - ax)) / den;
  return t >= 0 && t < 1 && u >= 0 && u <= 1 ? t : -1;
}
