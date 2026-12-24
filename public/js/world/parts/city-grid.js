// City frame: local/world transforms, density, street grid cells, street names.
// Mixed into World (see ../World.js): `this` is the World instance.

import { STREET_H, STREET_V, cap, makeWord } from '../names.js';
import { FAC } from '../catalog/buildings.js';
import { hash3, rnd3, rng } from '../util/hash.js';
import { fbm, noise2 } from '../util/noise.js';
import { CLIFF } from './hillside.js';
import { bend, unbend } from '../streets/cityMap.js';

export class CityGridMixin {
  // -------------------------------------------------------- city layout
  toWorld(c, lx, ly, out) {
    bend(c, lx, ly, out);
    const wx = out[0], wy = out[1];
    out[0] = c.x + wx * c.cos - wy * c.sin;
    out[1] = c.y + wx * c.sin + wy * c.cos;
    return out;
  }
  toLocalRot(c, x, y, out) {
    const dx = x - c.x, dy = y - c.y;
    out[0] = dx * c.cos + dy * c.sin; out[1] = -dx * c.sin + dy * c.cos;
    return out;
  }
  // inverse of toWorld
  toLocal(c, x, y, out) {
    this.toLocalRot(c, x, y, out);
    return c.warpA || c.ring ? unbend(c, out[0], out[1], out) : out;
  }
  frame(c, blk) {
    if (blk.frame) return blk.frame;
    // least-squares rigid fit of the (warped) block outline, so the straight building frame follows the streets on every side
    const [x0, y0, x1, y1] = blk.L, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, P = [0, 0];
    const pts = [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [cx, y0], [x1, cy], [cx, y1], [x0, cy]];
    const Wp = pts.map(([u, v]) => { this.toWorld(c, u, v, P); return [P[0], P[1]]; });
    let ox = 0, oy = 0; for (const q of Wp) { ox += q[0]; oy += q[1]; } ox /= Wp.length; oy /= Wp.length;
    let sc = 0, ss = 0;
    pts.forEach(([u, v], k) => { const du = u - cx, dv = v - cy, wx = Wp[k][0] - ox, wy = Wp[k][1] - oy; sc += du * wx + dv * wy; ss += du * wy - dv * wx; });
    const l = Math.hypot(sc, ss) || 1;
    blk.frame = { cx, cy, ox, oy, ux: sc / l, uy: ss / l };
    return blk.frame;
  }
  rigid(f, lx, ly, out) {
    const dx = lx - f.cx, dy = ly - f.cy;
    out[0] = f.ox + dx * f.ux - dy * f.uy;
    out[1] = f.oy + dx * f.uy + dy * f.ux;
    return out;
  }
  unrigid(f, x, y, out) {
    const dx = x - f.ox, dy = y - f.oy;
    out[0] = f.cx + dx * f.ux + dy * f.uy;
    out[1] = f.cy - dx * f.uy + dy * f.ux;
    return out;
  }
  density(c, lx, ly) {
    const r = Math.sqrt(lx * lx + ly * ly) / c.R;
    const L = c.R * 0.5 + 400;
    let d = 1 - r + fbm(lx / L, ly / L, 3, c.ns + 5) * 0.9 + (c.dB || 0) * Math.max(0, 1 - r * 0.8);
    if (!c.sat && !c.wedge) return d;
    const a = Math.atan2(ly, lx);
    // green wedges: countryside reaching in between the radial arms of a big city
    if (c.wedge && r > 0.38) {
      const wv = Math.cos(a * c.wedge.n + c.wedge.ph + noise2(r * 3, 0.5, c.ns + 21) * 1.2);
      if (wv > 0.55) d -= (wv - 0.55) * 2.4 * Math.min(1, (r - 0.38) * 3);
    }
    if (c.sat) {
      // the main city stops short in the direction of each detached district, leaving a green belt...
      for (const s of c.sat) {
        let da = Math.abs(a - s.a); if (da > Math.PI) da = 2 * Math.PI - da;
        if (da < s.wa * 2.2) d -= 1.8 * (r > s.gap ? 1 : Math.exp(-(((r - s.gap) / 0.06) ** 2))) * Math.exp(-((da / s.wa) ** 2));
      }
      // ...and the district itself, a smaller lower-density town of its own
      for (const s of c.sat) {
        const ds = Math.hypot(lx - s.x, ly - s.y) / s.r;
        if (ds < 1.2) d = Math.max(d, 0.62 * (1 - ds) + fbm(lx / (s.r * 0.6), ly / (s.r * 0.6), 2, c.ns + 23) * 0.12);
      }
    }
    return d;
  }
  inCity(x, y, cities) {
    for (const c of cities) {
      const dx = x - c.x, dy = y - c.y;
      if (dx * dx + dy * dy > c.R * c.R * 2.2) continue;
      if (c.ring) { const l = this.toLocal(c, x, y, [0, 0]); if (this.density(c, l[0], l[1]) > -0.04) return true; continue; }
      const lx = dx * c.cos + dy * c.sin, ly = -dx * c.sin + dy * c.cos;
      if (this.density(c, lx, ly) > -0.04) return true;
    }
    return false;
  }
  cityAt(x, y) {
    for (const c of this.citiesInRect(x - 40000, y - 40000, x + 40000, y + 40000)) if (this.inCity(x, y, [c])) return c;
    return null;
  }
  streetName(c, vertical, idx) {
    const r = rng(hash3(vertical ? 1 : 2, idx, c.ns + 55));
    const lang = this.countries[c.country].lang;
    const L = vertical ? STREET_V : STREET_H;
    return cap(makeWord(lang, r, r() < 0.5 ? 1 : 2)) + ' ' + L[Math.floor(r() * L.length)];
  }
  cell(c, i, j) {
    const key = i * 65536 + j;
    let v = c.cells.get(key);
    if (v !== undefined) return v;
    v = null;
    const S = c.S, lx = (i + 0.5) * S, ly = (j + 0.5) * S;
    const dens = this.density(c, lx, ly);
    const planned = c.plan.has(key);
    // scattered suburbs at the fringe instead of one solid mass
    const scattered = dens < 0.2 && !planned && noise2(i * 0.42, j * 0.42, c.ns + 13) < -0.05;
    // nor on a slope where no street could climb (hillside.js), except right in the middle
    if (dens > 0 && !scattered && (planned || (i >= -1 && i < 1 && j >= -1 && j < 1) || this.cellSlope(c, i, j) < CLIFF)) {
      const p = this.toWorld(c, lx, ly, [0, 0]);
      if (this.elev(p[0], p[1], 16) > 0.002) {
        const r = Math.hypot(lx, ly) / c.R;
        const h = rnd3(i, j, c.ns + 9);
        const q = this.quarterAt(c, lx, ly), qt = q.type;
        let kind = 'urban';
        if (!planned && h < (qt === 'industrial' || qt === 'downtown' || qt === 'financial' ? 0.02 : 0.05) && r > 0.12) kind = 'park';
        else if (!planned && h < (qt === 'entertainment' ? 0.12 : 0.065) && c.pop > 120000 && r > 0.15 && r < 0.8 && qt !== 'downtown' && qt !== 'financial' && qt !== 'oldtown') kind = 'stadium';
        if (kind === 'stadium' && this.cellSlope(c, i, j) > 0.05) kind = 'park';      // no level ground for one
        const pt = c.plan.get(key);
        if (pt && FAC[pt] && FAC[pt].big) kind = pt;
        v = {
          i, j, dens, core: qt === 'downtown' || qt === 'financial' ? dens > 0.35 : r < 0.2 && dens > 0.6 && qt !== 'oldtown', kind, q, plan: c.plan.get(key) || null, plan2: (c.plan2 && c.plan2.get(key)) || null,
          nearRiver: this.riverDist(p[0], p[1]) < S + 300,
          nearRail: this.railDist(p[0], p[1]) < S + 100 || this.yardsInRect(p[0] - S - 100, p[1] - S - 100, p[0] + S + 100, p[1] + S + 100).length > 0,
          nearPort: !!c.port && Math.hypot(p[0] - c.port.x, p[1] - c.port.y) < S + c.port.w,
          x0: i * S, y0: j * S, x1: (i + 1) * S, y1: (j + 1) * S, blocks: null, railPts: null,
        };
      }
    }
    c.cells.set(key, v);
    return v;
  }
  cellRange(c) { return Math.ceil(c.R * (c.sat ? 1.5 : 1.35) / c.S); }
}
