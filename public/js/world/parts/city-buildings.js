// Buildings in a block, and facility layouts.
// Mixed into World (see ../World.js): `this` is the World instance.

import { BUSINESS, FAC, GEN, U } from '../catalog/buildings.js';
import { AUTO } from '../catalog/vehicles.js';
import { brandOf, layoutAuto, placeAuto } from './vehicles.js';
import { hash3, rng } from '../util/hash.js';
import { clamp } from '../util/math.js';

export class CityBuildingsMixin {
  // building footprints: [x0,y0,x1,y1, heightM, use, floors, frontSide(0:y0 1:x1 2:y1 3:x0), business]
  buildings(c, blk) {
    if (blk.bld) return blk.bld;
    const out = this._buildings(c, blk);
    if (blk.extra && this._fitFn) this.groundGuard(blk, out, this._fitFn);
    this._fitFn = null;
    return out;
  }
  _buildings(c, blk) {
    if (blk.bld) return blk.bld;
    this._fitFn = null;
    const out = [];
    blk.bld = out;
    const t = blk.type;
    if (t === 'park' || t === 'plaza' || t === 'cemetery' || t === 'vacant' || t === 'parking') return out;
    blk.extra = null;
    const r = rng(blk.seed);
    const [x0, y0, x1, y1] = blk.B;
    const w = x1 - x0, h = y1 - y0;
    if (w < 10 || h < 10) { if (t === 'stadium') blk.stadium = null; return out; }
    const f = this.frame(c, blk), p = [0, 0];
    const landAt = (lx, ly) => { this.rigid(f, lx, ly, p); return this.elev(p[0], p[1], 16) > 0.001; };
    const q = [0, 0], BB = blk.B, railPts = blk.cell.nearRail && t !== 'trainstation' ? this.blkRailPts(c, blk) : null;
    // realism guard: every corner must stay inside its own block (off the street), on dry land, and clear of the railway
    const fits = (a, b, cc, d) => {
      for (const [u, v] of [[a, b], [cc, b], [cc, d], [a, d], [(a + cc) / 2, (b + d) / 2]]) {
        this.rigid(f, u, v, p);
        this.blkLocal(c, blk, p[0], p[1], q);
        if (q[0] < BB[0] - 1 || q[0] > BB[2] + 1 || q[1] < BB[1] - 1 || q[1] > BB[3] + 1) return false;
        if (this.elev(p[0], p[1], 16) <= 0.001) return false;
        if (blk.cell.nearRiver && this.riverDist(p[0], p[1]) < 3) return false;
        if (railPts) for (let k = 0; k < railPts.length; k += 2) if (Math.abs(railPts[k] - q[0]) < 12 && Math.abs(railPts[k + 1] - q[1]) < 12) return false;
      }
      for (const [u, v] of [[(a + cc) / 2, b], [cc, (b + d) / 2], [(a + cc) / 2, d], [a, (b + d) / 2]]) {
        this.rigid(f, u, v, p); this.blkLocal(c, blk, p[0], p[1], q);
        if (q[0] < BB[0] - 1 || q[0] > BB[2] + 1 || q[1] < BB[1] - 1 || q[1] > BB[3] + 1) return false;
      }
      return true;
    };
    if (t === 'stadium') {      // laid out as a whole (see stadiums.js)
      const P = this.stadiumPlan(c, blk, fits);
      for (const [a, b, cc, d, use, F, front] of P ? P.buildings : []) out.push([a, b, cc, d, this.bldHeight(use, F, 0), use, F, front, -1, 0]);
      return out;
    }
    this._fitFn = fits; blk._B = BB;
    // room: how far back a building in a row may move on its own plot
    const push = (a, b, cc, d, floors, use, front, biz = -1, room = 0) => {
      if (cc - a < 3 || d - b < 3) return;
      let whole = fits(a, b, cc, d);
      if (!whole && room > 0) {
        // on a bent street the front of the plot can lie over the pavement: the building stands further back, a little shallower if need be
        const dx = front === 3 ? 1 : front === 1 ? -1 : 0, dy = front === 0 ? 1 : front === 2 ? -1 : 0, D = dx ? cc - a : d - b;
        for (let s = 1.5; s <= room + D - 7 && s < 24 && !whole; s += 1.5) {
          const near = s, far = Math.min(s, room);         // the front moves by s, the back only as far as the plot goes
          const na = a + (dx > 0 ? near : dx < 0 ? -far : 0), nc = cc + (dx > 0 ? far : dx < 0 ? -near : 0);
          const nb = b + (dy > 0 ? near : dy < 0 ? -far : 0), nd = d + (dy > 0 ? far : dy < 0 ? -near : 0);
          if (fits(na, nb, nc, nd)) { a = na; b = nb; cc = nc; d = nd; whole = true; }
        }
      }
      if (!whole) {
        // try a smaller footprint pulled toward the block centre before giving up on this lot
        const bx = (BB[0] + BB[2]) / 2, by = (BB[1] + BB[3]) / 2;
        let ok = false;
        const civic = t !== 'res' && t !== 'suburb' && t !== 'downtown' && t !== 'industrial' && t !== 'offices';
        const tries = civic ? [[0.9, 0.2], [0.8, 0.35], [0.7, 0.5], [0.55, 0.65]] : [[0.8, 0], [0.62, 0], [0.48, 0]];
        for (const [sc, pull] of tries) {
          const mx = (a + cc) / 2, my = (b + d) / 2, hw = (cc - a) / 2 * sc, hh = (d - b) / 2 * sc;
          const nx = mx + (bx - mx) * pull, ny = my + (by - my) * pull;
          if (hw < 2.5 || hh < 2.5) break;
          const na = nx - hw, nb = ny - hh, nc = nx + hw, nd = ny + hh;
          let clash = false;
          for (const o of out) if (o[0] < nc + 2 && na < o[2] + 2 && o[1] < nd + 2 && nb < o[3] + 2) { clash = true; break; }
          if (!clash && fits(na, nb, nc, nd)) { a = na; b = nb; cc = nc; d = nd; ok = true; break; }
        }
        if (!ok) return;
      } else if (t !== 'res' && t !== 'suburb' && t !== 'downtown' && t !== 'industrial' && t !== 'offices') { for (const o of out) if (o[0] < cc && a < o[2] && o[1] < d && b < o[3]) return; }
      // practical mixed use: shops/cafés on the lower floors of most city buildings
      let retail = 0;
      const rh = hash3(Math.round(a * 10), Math.round(b * 10), blk.seed) / 4294967296;
      if (use === U.SHOP) retail = floors >= 3 && rh < 0.4 ? 2 : 1;
      else if (use === U.COMMERCIAL) retail = floors >= 4 && rh < 0.5 ? 2 : 1;
      else if (use === U.OFFICE) retail = rh < 0.75 ? 1 : 0;
      else if (use === U.APT) retail = rh < (t === 'downtown' ? 0.8 : dens > 0.5 ? 0.45 : 0.2) ? 1 : 0;
      else if (use === U.HOUSE) retail = floors >= 2 && rh < 0.04 ? 1 : 0;
      retail = Math.min(retail, floors - (floors > 1 ? 1 : 0));
      const STREET_BIZ = [0, 1, 2, 3, 4, 5, 7, 8, 9, 11, 12, 14];
      if (floors > 1 && (biz === 6 || biz === 10 || biz === 13)) biz = STREET_BIZ[Math.floor(rh * 1e4) % STREET_BIZ.length];
      if (retail && biz < 0) biz = STREET_BIZ[Math.floor(rh * 1e4) % STREET_BIZ.length];
      out.push([a, b, cc, d, this.bldHeight(use, floors, retail), use, floors, front, biz, retail]);
    };
    const dens = clamp(blk.dens, 0, 1), F = blk.front;
    // place a compound building against the front side of the block
    const compound = (depthFrac, widthFrac, floors, use) => {
      const m = 6;
      const cw = (F === 0 || F === 2 ? w : h) * widthFrac, cd = (F === 0 || F === 2 ? h : w) * depthFrac;
      if (F === 0) push(x0 + (w - cw) / 2, y0 + m, x0 + (w + cw) / 2, y0 + m + cd, floors, use, 0);
      if (F === 2) push(x0 + (w - cw) / 2, y1 - m - cd, x0 + (w + cw) / 2, y1 - m, floors, use, 2);
      if (F === 1) push(x1 - m - cd, y0 + (h - cw) / 2, x1 - m, y0 + (h + cw) / 2, floors, use, 1);
      if (F === 3) push(x0 + m, y0 + (h - cw) / 2, x0 + m + cd, y0 + (h + cw) / 2, floors, use, 3);
    };
    const backRect = (frac) => {      // the part of the block behind the main building
      if (F === 0) return [x0 + 8, y0 + h * frac, x1 - 8, y1 - 8];
      if (F === 2) return [x0 + 8, y0 + 8, x1 - 8, y1 - h * frac];
      if (F === 1) return [x0 + 8, y0 + 8, x1 - w * frac, y1 - 8];
      return [x0 + w * frac, y0 + 8, x1 - 8, y1 - 8];
    };
    if (FAC[t]) {
      // ground shapes obey the same rule as buildings: shrink toward the middle until they sit inside the block on dry land
      const fitShape = (a, b, cc, d) => {
        for (const k of [1, 0.85, 0.7, 0.55]) {
          const mx = (a + cc) / 2, my = (b + d) / 2, bx = (BB[0] + BB[2]) / 2, by = (BB[1] + BB[3]) / 2, pl = (1 - k) * 0.8;
          const nx = mx + (bx - mx) * pl, ny = my + (by - my) * pl, hw = (cc - a) / 2 * k, hh = (d - b) / 2 * k;
          if (fits(nx - hw, ny - hh, nx + hw, ny + hh)) return [nx - hw, ny - hh, nx + hw, ny + hh];
        }
        return null;
      };
      this.facility(c, blk, t, r, { x0, y0, x1, y1, w, h, F, fits, push, compound, backRect, dens, fitShape });
      return out;
    }
    switch (t) {
      case 'market': {
        blk.extra = { stalls: [] };
        const hall = w > 60 && h > 60 && r() < 0.6;
        if (hall) compound(0.3, 0.7, 1 + Math.floor(r() * 2), U.MARKET);
        const [sx0, sy0, sx1, sy1] = hall ? backRect(0.42) : [x0 + 4, y0 + 4, x1 - 4, y1 - 4];
        for (let y = sy0; y + 4 <= sy1; y += 7) for (let x = sx0; x + 5 <= sx1; x += 6.5)
          if (r() < 0.85) blk.extra.stalls.push([x, y, x + 5, y + 4, Math.floor(r() * 6)]);
        return out;
      }
      case 'school': compound(0.32, 0.75, 2 + Math.floor(r() * 3), U.SCHOOL); blk.extra = { field: backRect(0.45) }; return out;
      case 'hospital': {
        compound(0.42, 0.85, 6 + Math.floor(r() * 8 + 10 * c.tall), U.HOSPITAL);
        const [a0, b0, a1, b1] = backRect(0.55);
        push(a0, b0, (a0 + a1) / 2, b1, 3 + Math.floor(r() * 3), U.HOSPITAL, F);
        blk.extra = { lot: [(a0 + a1) / 2 + 8, b0, a1, b1] };
        return out;
      }
      case 'police': compound(0.35, 0.55, 2 + Math.floor(r() * 3), U.POLICE); blk.extra = { lot: backRect(0.5) }; return out;
      case 'fire': compound(0.4, 0.5, 2, U.FIRE); blk.extra = { lot: backRect(0.55) }; return out;
      case 'cityhall': compound(0.4, 0.6, 3 + Math.floor(r() * 4), U.CITYHALL); blk.extra = { plaza: true }; return out;
      case 'worship': compound(0.45, 0.4, 1 + Math.floor(r() * 2), U.WORSHIP); return out;
      case 'busstation': compound(0.25, 0.6, 1, U.BUS); blk.extra = { lot: backRect(0.35), bays: true }; return out;
      case 'trainstation': {
        compound(c.pop >= 100000 ? 0.24 : 0.3, 0.85, c.pop >= 1e6 ? 4 : c.pop >= 250000 ? 3 : 2, U.TRAIN);
        blk.extra = { platforms: this.yardByCity && this.yardByCity.has(c.id) ? null : backRect(0.4) };
        return out;
      }
      case 'industrial': {
        const horiz = w > h, len = horiz ? w : h, deep = horiz ? h : w; let pos = 0;
        const n = Math.max(1, Math.min(1 + Math.floor(r() * 3), Math.floor(len / 30)));
        const lots = this.plotLots(blk, []);
        for (let k = 0; k < n; k++) {
          const seg = len / n, m = Math.min(8 + r() * 10, seg * 0.2);
          const a = pos + m, b = pos + seg - m; pos += seg;
          // each works is its own plot (compound), the full depth of the block
          const lot = { rect: horiz ? [x0 + pos - seg, y0, x0 + pos, y1] : [x0, y0 + pos - seg, x1, y0 + pos], front: horiz ? 0 : 3, row: 0, bi: -1 };
          lots.push(lot);
          if (b - a < 10) continue;
          const dm = Math.min(10 + r() * 14, deep * 0.2), use = r() < 0.5 ? U.WAREHOUSE : U.FACTORY, n0 = out.length;
          if (horiz) push(x0 + a, y0 + dm, x0 + b, y1 - dm * (0.6 + r()), 1 + Math.floor(r() * 3), use, 0);
          else push(x0 + dm, y0 + a, x1 - dm * (0.6 + r()), y0 + b, 1 + Math.floor(r() * 3), use, 3);
          if (out.length > n0) lot.bi = n0;
        }
        return out;
      }
    }
    // Every neighbourhood is built in one form (blk.form, chosen per neighbourhood in city-blocks.js), so streets differ:
    // detached houses, semis, terraces, villas, bungalows, cottages; flats in rows, courtyard blocks, slabs, towers,
    // garden courts or shophouses; offices as towers, office blocks or business parks.
    const form = blk.form || (t === 'suburb' ? 'detached' : t === 'offices' ? 'park' : 'rows');
    const tall = c.tall, qt = blk.q ? blk.q.type : '';
    const pOff = qt === 'financial' ? 0.85 : qt === 'downtown' ? 0.6 : qt === 'commercial' || qt === 'transport' ? 0.4 : 0.3;
    const office = fl => (fl >= 10 || r() < pOff ? U.OFFICE : U.COMMERCIAL);
    // a rect along side s of the block: a0..a1 along that side, d0..d1 in from it
    const side = (s, a0, a1, d0, d1) => s === 0 ? [x0 + a0, y0 + d0, x0 + a1, y0 + d1] : s === 2 ? [x0 + a0, y1 - d1, x0 + a1, y1 - d0]
      : s === 3 ? [x0 + d0, y0 + a0, x0 + d1, y0 + a1] : [x1 - d1, y0 + a0, x1 - d0, y0 + a1];
    // buildings all round the block edge with a courtyard inside (European perimeter block); each its own height
    const perimeter = (fmin, fmax, D, use) => {
      if (Math.min(w, h) < 2 * D + 10) { const f2 = Math.round(fmin + r() * (fmax - fmin)); push(x0 + 2, y0 + 2, x1 - 2, y1 - 2, f2, use === U.OFFICE ? office(f2) : use, F); return; }
      const horiz = w >= h, g = 0.5;
      const runs = horiz ? [[0, 0, w], [2, 0, w], [3, D + 1.5 + g, h - D - 1.5 - g], [1, D + 1.5 + g, h - D - 1.5 - g]]
        : [[3, 0, h], [1, 0, h], [0, D + 1.5 + g, w - D - 1.5 - g], [2, D + 1.5 + g, w - D - 1.5 - g]];
      for (const [sd, a0, a1] of runs) {
        let a = a0;
        while (a < a1 - 6) {
          let bw = 14 + r() * 20;
          if (a1 - (a + bw) < 10) bw = a1 - a;
          const f2 = Math.round(fmin + r() * (fmax - fmin));
          if (r() > 0.05) push(...side(sd, a + 0.25, a + bw - 0.25, 1.5, 1.5 + D), f2, use === U.OFFICE ? office(f2) : use, sd);   // ≈ 5 % gaps: courtyard gates
          a += bw;
        }
      }
    };
    if (t === 'offices' && form !== 'haus') {
      const fl0 = c.pop >= 300000 ? 4 : c.pop >= 60000 ? 3 : 2;
      if (form === 'tower' && w > 50 && h > 50) {
        // one or two office towers on a plaza
        const horiz = w >= h, L = horiz ? w : h, D = horiz ? h : w, n = L > 110 ? 2 : 1, seg = L / n;
        for (let k = 0; k < n; k++) {
          const cw = Math.min(seg - 20, 26 + r() * 16), cd = Math.min(D - 24, 22 + r() * 14), a = seg * k + (seg - cw) / 2;
          const f2 = Math.round(fl0 + 6 + r() * (8 + 32 * tall));
          if (horiz) push(x0 + a, y0 + (h - cd) / 2, x0 + a + cw, y0 + (h + cd) / 2, f2, U.OFFICE, F === 2 ? 2 : 0);
          else push(x0 + (w - cd) / 2, y0 + a, x0 + (w + cd) / 2, y0 + a + cw, f2, U.OFFICE, F === 1 ? 1 : 3);
        }
        return out;
      }
      if (form === 'block') { perimeter(fl0 + 1, fl0 + 4 + 9 * tall, 13 + r() * 5, U.OFFICE); return out; }
      // business park: a row of office buildings along the front, car parks and lawns behind
      const L = F % 2 === 0 ? w : h, D = F % 2 === 0 ? h : w, n = Math.max(1, Math.min(4, Math.floor(L / (45 + r() * 25)))), seg = L / n;
      const bd = Math.min(D * 0.42, 15 + r() * 12), d0 = 7 + r() * 6;
      for (let k = 0; k < n; k++) {
        const bw = Math.max(12, Math.min(seg - 12, 22 + r() * 26)), a = seg * k + (seg - bw) / 2;
        push(...side(F, a, a + bw, d0, d0 + bd), Math.max(2, fl0 - 1 + Math.floor(r() * (3 + 5 * tall))), U.OFFICE, F);
      }
      blk.extra = { lot: backRect(Math.min(0.85, (d0 + bd + 6) / D)) };
      return out;
    }
    if (t === 'downtown' && (form === 'towers' || r() < 0.3)) {
      // towers with open space around them
      const m = 5 + r() * 6, gap = 10 + r() * 8;
      const fl = () => Math.max(4, Math.round((6 + dens * (10 + 70 * c.tall)) * (0.35 + r() * 0.9)));
      const nx = w > 90 ? 2 : 1, ny = h > 90 ? 2 : 1;
      const cw = (w - 2 * m - (nx - 1) * gap) / nx, chh = (h - 2 * m - (ny - 1) * gap) / ny;
      for (let a = 0; a < nx; a++) for (let b = 0; b < ny; b++) {
        if (nx * ny > 1 && r() < 0.25) continue;        // leave a plaza
        const f2 = fl();
        const bx = x0 + m + a * (cw + gap), by = y0 + m + b * (chh + gap);
        push(bx, by, bx + cw, by + chh, f2, office(f2), b === 0 ? 0 : 2);
      }
      return out;
    }
    if (t === 'downtown' && form === 'perimeter') { perimeter(4 + Math.round(4 * tall), 6 + Math.round(16 * tall * dens), 14 + r() * 4, U.OFFICE); return out; }
    if (t === 'res' && form === 'perimeter') { perimeter(3 + Math.round(2 * tall), 4 + Math.round(6 * tall + 2 * dens), 11 + r() * 4, U.APT); return out; }
    if (t === 'res' && form === 'slabs') {
      // parallel slab blocks in open green space, spaced by their height
      const along = r() < 0.55 ? w >= h : w < h, Lb = along ? w : h, Db = along ? h : w;
      const depth = 11 + r() * 3, f2 = Math.round(5 + r() * (3 + 9 * tall)), gap = Math.max(18, f2 * 2.8);
      for (let v = 6; v + depth <= Db - 6; v += depth + gap) {
        let u = 6;
        while (u < Lb - 26) {
          const len = Math.min(Lb - 6 - u, 45 + r() * 45);
          if (len >= 24) { if (along) push(x0 + u, y0 + v, x0 + u + len, y0 + v + depth, f2, U.APT, v < Db / 2 ? 0 : 2); else push(x0 + v, y0 + u, x0 + v + depth, y0 + u + len, f2, U.APT, v < Db / 2 ? 3 : 1); }
          u += len + 12 + r() * 10;
        }
      }
      return out;
    }
    if (t === 'res' && form === 'towers') {
      // residential towers in a park
      const sp = 48 + r() * 18, sz = 18 + r() * 7;
      const nx = Math.max(1, Math.floor((w - 12) / sp)), ny = Math.max(1, Math.floor((h - 12) / sp));
      const ox = (w - nx * sp) / 2, oy = (h - ny * sp) / 2;
      for (let a = 0; a < nx; a++) for (let b = 0; b < ny; b++) {
        if (r() < 0.12) continue;
        const cx = x0 + ox + (a + 0.5) * sp + (r() - 0.5) * 8, cy = y0 + oy + (b + 0.5) * sp + (r() - 0.5) * 8;
        push(cx - sz / 2, cy - sz / 2, cx + sz / 2, cy + sz / 2, Math.round(10 + r() * (8 + 26 * tall)), U.APT, b < ny / 2 ? 0 : 2);
      }
      return out;
    }
    if (t === 'res' && form === 'courts') {
      // three-sided garden courts of low-rise flats, open to the street
      const cw = 42 + r() * 14, chh = 38 + r() * 12, D = 10 + r() * 2, f2 = 3 + Math.floor(r() * 2);
      for (let yy = y0 + 4; yy + chh <= y1 - 3; yy += chh + 7) for (let xx = x0 + 4; xx + cw <= x1 - 3; xx += cw + 7) {
        const top = yy - y0 < (y1 - y0) / 2;            // the court opens toward the nearer long street
        if (top) { push(xx, yy + chh - D, xx + cw, yy + chh, f2, U.APT, 2); push(xx, yy, xx + D, yy + chh - D - 0.5, f2, U.APT, 0); push(xx + cw - D, yy, xx + cw, yy + chh - D - 0.5, f2, U.APT, 0); }
        else { push(xx, yy, xx + cw, yy + D, f2, U.APT, 0); push(xx, yy + D + 0.5, xx + D, yy + chh, f2, U.APT, 2); push(xx + cw - D, yy + D + 0.5, xx + cw, yy + chh, f2, U.APT, 2); }
      }
      return out;
    }
    // ---- rows of plots along the long sides of the block
    const down = t === 'downtown', wall = down && blk.own, sub = t === 'suburb';
    // plot width, front garden, side gap, building width & depth, floors, share of plots built on
    const RF = {
      detached: { lot: [18, 32], fr: [6, 10], sd: [3, 6], bw: [9, 17], dp: [9, 16], fl: [1, 2.2], built: dens < 0.25 ? 0.6 : 0.85 },
      semi: { lot: [8.5, 11.5], fr: [5, 8], sd: [3, 4], dp: [9, 12], fl: [2, 2.6], built: 0.95, pair: true },
      terrace: { lot: [5.5, 7.5], fr: [2, 4], sd: [0, 0], dp: [9, 12], fl: [2, 3.6], built: 1 },
      villa: { lot: [32, 50], fr: [9, 15], sd: [6, 10], bw: [13, 21], dp: [12, 18], fl: [1, 2.7], built: 0.9 },
      bungalow: { lot: [18, 26], fr: [6, 9], sd: [3, 5], bw: [12, 16], dp: [9, 12], fl: [1, 1], built: 0.9 },
      cottage: { lot: [11, 16], fr: [3, 6], sd: [2, 3], bw: [6.5, 9], dp: [7, 9.5], fl: [1, 2.5], built: 0.92 },
      mixed: { lot: [18, 30], fr: [5, 9], sd: [3, 5], bw: [9, 16], dp: [9, 15], fl: [1, 2.4], built: 0.85, apt: 0.22 },
      // crooked lanes: small houses and low flats close together; city streets: an unbroken row of apartment houses
      lane: { lot: [9, 17], fr: [0.6, 2], sd: [0.4, 1.4], dp: [9, 12.5], fl: [1, 3 + 2 * dens + 3 * tall], built: 0.95, apt: 0.1 + 0.4 * dens, back: 1 },
      haus: { lot: [13, 26], fr: [0.3, 0.8], sd: [0, 0], dp: [11, 14], fl: [3 + 1.5 * tall, 5.5 + 3 * tall], built: 0.97, back: 0.8, flats: true },
      shophouse: { lot: [5, 8], fr: [0.5, 1.5], sd: [0, 0], dp: [14, 26], fl: [3, 5.5 + 3 * tall], built: 0.97, shop: 0.35 },
    };
    const P = down ? null : RF[form] || (sub ? RF.detached : null);
    if (P && blk.own && blk.cell.net && blk.cell.net.mode === 'terraces' && P.fr[0] < 2.2) P.fr = [2.2, 3.2];      // room for the steps to the door
    const horiz = w >= h;
    const Ul = horiz ? w : h, V = horiz ? h : w;
    const rows = V > (blk.own ? 30 : 40) ? 2 : 1;
    const rowD = V / rows;
    const between = (q2) => q2[0] + r() * (q2[1] - q2[0]);
    const builtP = P ? P.built : down ? 0.95 : 0.9;
    const lotMin = P ? P.lot[0] * (P.pair ? 2 : 1) : down ? 20 : 16, lotMax = P ? P.lot[1] * (P.pair ? 2 : 1) : down ? 42 : 28;
    const lots = this.plotLots(blk, []);
    // gardens and gaps give way to the house where a plot is small
    const back = Math.max(1, Math.min(P ? P.back || 4 : 3, rowD - 9)), garden = f0 => Math.min(f0, Math.max(0.6, rowD - back - 7.5));
    for (let row = 0; row < rows; row++) {
      let u = 0, gap = false;           // gap: the plot before this one was left empty; never two side by side by chance
      const fr = horiz ? (row === 0 ? 0 : 2) : (row === 0 ? 3 : 1);
      const put = (ua, ub, front, depth, fl, use, biz) => {
        let va, vb;
        if (row === 0) { va = front; vb = front + depth; } else { vb = V - front; va = vb - depth; }
        const room = Math.max(0, rowD - front - depth - 1);
        if (horiz) push(x0 + ua, y0 + va, x0 + ub, y0 + vb, fl, use, fr, biz, room);
        else push(x0 + va, y0 + ua, x0 + vb, y0 + ub, fl, use, fr, biz, room);
      };
      const lotRect = (ua, ub) => horiz ? [x0 + ua, y0 + row * rowD, x0 + ub, y0 + (row + 1) * rowD] : [x0 + row * rowD, y0 + ua, x0 + (row + 1) * rowD, y0 + ub];
      while (u < Ul - 8) {
        let lw = lotMin + r() * (lotMax - lotMin);
        if (Ul - (u + lw) < lotMin * 0.7) lw = Ul - u;
        if (P && P.pair && lw >= lotMin * 0.8) {
          // a pair of semi-detached houses sharing their middle wall, each on its own plot
          const half = lw / 2, sd = Math.min(between(P.sd), Math.max(0, half - 5.5)), front = garden(between(P.fr)), depth = Math.min(rowD - front - back, between(P.dp)), fl = Math.floor(between(P.fl));
          const built = (r() < builtP || gap) && half - sd > 4.5 && depth > 5;
          gap = !built;
          for (const [a, b2, bA, bB] of [[u, u + half, u + sd, u + half], [u + half, u + lw, u + half, u + lw - sd]]) {
            const lot = { rect: lotRect(a, b2), front: fr, row, bi: -1 };
            lots.push(lot);
            const n0 = out.length;
            if (built) put(bA, bB, front, depth, fl, U.HOUSE, -1);
            if (out.length > n0) lot.bi = n0;
          }
          u += lw;
          continue;
        }
        // the plot itself (for boundaries): along the row, the row's depth across the block
        const lot = { rect: lotRect(u, u + lw), front: fr, row, bi: -1 };
        lots.push(lot);
        const n0 = out.length;
        const front = garden(P ? between(P.fr) : wall ? 0.6 : down ? 1 + r() * 3 : 3 + r() * 3);
        const sd = Math.min(P ? between(P.sd) : wall ? (r() < 0.85 ? 0.1 : 1.5) : down ? 1 + r() * 2 : 2 + r() * 2, Math.max(0, (lw - 6) / 2));
        let bw = lw - 2 * sd;
        if (P && P.bw) bw = Math.min(bw, between(P.bw));
        const depth = P ? Math.min(rowD - front - back, between(P.dp)) : Math.min(rowD - front - back, (down ? 0.75 : 0.5) * rowD + r() * rowD * 0.25);
        if ((r() < builtP || gap) && bw > 4.5 && depth > 5) {
          const ua = u + (lw - bw) / 2, ub = ua + bw;
          let fl, use, biz = -1;
          if (down) { fl = Math.max(3, Math.round((4 + dens * (8 + 40 * c.tall)) * (0.4 + r() * 0.8))); use = office(fl); }
          else if (form === 'shophouse') { fl = Math.floor(between(P.fl)); use = r() < P.shop ? U.SHOP : U.APT; }
          else if (!P) { fl = 2 + Math.floor(r() * (3 + 11 * c.tall)); use = r() < 0.18 ? U.SHOP : r() < (c.pop >= 100000 ? 0.12 : 0.04) ? U.OFFICE : U.APT; }
          else if (P.flats) { fl = Math.floor(between(P.fl)); use = t === 'offices' ? office(fl) : r() < 0.12 ? U.SHOP : U.APT; }
          else if (P.back && P.apt && r() < P.apt) { fl = Math.max(2, Math.floor(between(P.fl)) + 1); use = U.APT; }
          else if (P.apt && r() < P.apt) { fl = 3 + Math.floor(r() * 2); use = U.APT; }
          else { fl = Math.floor(between(P.fl)); use = r() < 0.04 ? U.SHOP : U.HOUSE; }
          if (use === U.SHOP || (use === U.COMMERCIAL && r() < 0.5)) biz = Math.floor(r() * BUSINESS.length);
          put(ua, ub, front, depth, fl, use, biz);
        }
        if (out.length > n0) lot.bi = n0;
        gap = lot.bi < 0;
        u += lw;
      }
    }
    return out;
  }

  // layouts of all the extra city facilities. Shapes for the ground go to blk.extra.sh = [[key, ellipse?, a, b, c, d], ...]
  facility(c, blk, t, r, o) {
    const { x0, y0, x1, y1, w, h, push, compound, backRect, fitShape } = o;
    const sh = [], ex = { sh };
    blk.extra = ex;
    const big = FAC[t].big;
    const S = (key, a, b, cc, d, ell = 0) => {
      if (cc - a <= 1 || d - b <= 1) return;
      sh.push([key, ell, a, b, cc, d]);      // fitted and de-overlapped afterwards by groundGuard()
    };
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, tall = c.tall, fl = (a, b) => a + Math.floor(r() * (b - a + 1));
    const lot = fr => { ex.lot = backRect(fr); };
    const green = fr => { const g = backRect(fr); S('grass', ...g); return g; };
    const G = GEN[t];
    if (AUTO[t]) {      // fuel stations, showrooms and charging stations have a plan of their own (see vehicles.js)
      for (const turn of [0, 2, 1, 3]) for (const k of [1, 0.85, 0.7, 0.55]) {      // to its front street, else to another one
        const F = (blk.front + turn) & 3, hor = F === 0 || F === 2, P = layoutAuto(t, ((hor ? w : h) - 1.6) * k, ((hor ? h : w) - 1.6) * k, r); if (!P) break;
        const A = placeAuto(P, hor ? cx : F === 1 ? x1 - 0.8 : x0 + 0.8, hor ? (F === 0 ? y0 + 0.8 : y1 - 0.8) : cy, F, brandOf(c.country, blk.seed)); if (!o.fits(...A.site)) continue;
        for (const [a, b, cc, d] of A.buildings) push(a, b, cc, d, 1, G ? G.use : U.FUEL, F);
        ex.auto = A; return;
      }
      S('pad', x0 + 2, y0 + 2, x1 - 2, y1 - 2); compound(0.4, 0.4, 1, G ? G.use : U.FUEL); return;
    }
    if (G) {
      const use = G.use, F2 = fl(G.fmin, G.fmax);
      switch (G.form) {
        case 's': compound(0.3, 0.4, F2, use); break;
        case 'h': compound(0.55, 0.85, F2, use); break;
        case 't': compound(0.4, 0.5, F2 + Math.round(6 * tall), use); break;
        case 'w': { compound(0.34, 0.8, F2, use); const b = backRect(0.5); push(b[0] + (b[2] - b[0]) * 0.15, b[1] + 6, b[2] - (b[2] - b[0]) * 0.15, b[1] + Math.min(30, (b[3] - b[1]) * 0.6), Math.max(1, F2 - 1), use, blk.front); break; }
        case 'x': {
          S('grass', x0 + 4, y0 + 4, x1 - 4, y1 - 4);
          const tw = Math.min(26, w * 0.28), th = Math.min(26, h * 0.28);
          for (const [u, v] of [[0.27, 0.27], [0.73, 0.27], [0.27, 0.73], [0.73, 0.73]]) push(x0 + w * u - tw / 2, y0 + h * v - th / 2, x0 + w * u + tw / 2, y0 + h * v + th / 2, fl(G.fmin, G.fmax) + Math.round(8 * tall), use, v < 0.5 ? 0 : 2);
          break;
        }
        case 'd': S('dome', cx - 9, cy - 9, cx + 9, cy + 9, 1); push(cx - 18, cy + 12, cx + 18, cy + 26, F2, use, 2); break;
        case 'm': S('pad', cx - 14, cy - 10, cx + 14, cy + 10); push(cx - 5, cy - 3.5, cx + 5, cy + 3.5, 1, use, blk.front); break;
        default: compound(0.4, 0.6, F2, use);
      }
      const bk = G.form === 'x' || G.form === 'm' ? '-' : G.back;
      if (bk === 'lot') lot(G.form === 'h' ? 0.6 : 0.5);
      else if (bk === 'green') green(G.form === 'w' ? 0.88 : 0.5);
      else if (bk === 'pad') S('pad', ...backRect(0.5));
      else if (bk === 'gravel') { const g = backRect(0.5); S('gravel', ...g); ex.fence = [x0 + 4, y0 + 4, x1 - 4, y1 - 4]; }
      else if (bk === 'turf') { const g = backRect(G.form === 'w' ? 0.88 : 0.45); S('turf', ...g); ex.lines = [[g[0] + 3, g[1] + 3, g[2] - 3, g[3] - 3]]; }
      else if (bk === 'court') { const g = backRect(0.5); for (let v = g[1] + 4; v + 16 < g[3]; v += 20) S('court', g[0] + 6, v, Math.min(g[2] - 6, g[0] + 40), v + 16); }
      else if (bk === 'pools') { const g = green(0.6); S('pool', g[0] + 10, g[1] + 10, (g[0] + g[2]) / 2, (g[1] + g[3]) / 2, 1); S('pool', (g[0] + g[2]) / 2 + 8, g[1] + 14, g[2] - 10, g[3] - 14); S('ride', g[2] - 30, g[3] - 30, g[2] - 10, g[3] - 10, 1); }
      else if (bk === 'wall') { S('pad', x0 + 6, y0 + 6, x1 - 6, y1 - 6); ex.wall = [x0 + 6, y0 + 6, x1 - 6, y1 - 6]; }
      return;
    }
    switch (t) {
      case 'parliament': compound(0.42, 0.7, fl(3, 5), U.PARL); { const g = green(0.5); S('pad', (g[0] + g[2]) / 2 - 6, g[1], (g[0] + g[2]) / 2 + 6, g[3]); } break;
      case 'ministry': compound(0.45, 0.85, fl(5, 9) + Math.round(6 * tall), U.MINISTRY); lot(0.55); break;
      case 'govoffice': compound(0.4, 0.75, fl(4, 8) + Math.round(6 * tall), U.GOV); lot(0.5); break;
      case 'court': compound(0.4, 0.6, fl(3, 5), U.COURT); lot(0.5); break;
      case 'embassy': compound(0.3, 0.4, fl(2, 3), U.EMBASSY); green(0.4); break;
      case 'postoffice': compound(0.35, 0.5, 2, U.POST); lot(0.5); break;
      case 'kindergarten': { compound(0.3, 0.45, fl(1, 2), U.KINDER); const g = green(0.42); S('sand', g[0] + 6, g[1] + 6, g[0] + 16, g[1] + 14, 1); S('ride', g[2] - 14, g[1] + 6, g[2] - 6, g[1] + 10); break; }
      case 'library': compound(0.4, 0.6, fl(2, 4), U.LIB); green(0.5); break;
      case 'museum': compound(0.45, 0.75, fl(2, 4), U.MUSEUM); green(0.55); break;
      case 'theatre': compound(0.5, 0.65, fl(3, 5), U.THEATRE); S('pad', ...backRect(0.6)); break;
      case 'opera': compound(0.55, 0.7, fl(4, 6), U.OPERA); S('pad', ...backRect(0.62)); break;
      case 'cinema': compound(0.5, 0.6, 2, U.CINEMA); lot(0.58); break;
      case 'clinic': compound(0.35, 0.55, fl(2, 4), U.CLINIC); lot(0.45); break;
      case 'nursing': compound(0.35, 0.7, fl(3, 5), U.NURSE); green(0.45); break;
      case 'mall': compound(0.55, 0.88, fl(2, 4), U.MALL); lot(0.62); break;
      case 'hotel': { compound(0.4, 0.5, fl(6, 14) + Math.round(16 * tall), U.HOTEL); const g = green(0.48); S('pad', g[0] + 4, g[1] + 4, g[0] + 34, g[1] + 22); S('pool', g[0] + 8, g[1] + 8, g[0] + 30, g[1] + 18); break; }
      case 'convention': compound(0.55, 0.88, fl(2, 3), U.CONV); lot(0.62); break;
      case 'busdepot': { compound(0.35, 0.8, 1, U.DEPOT); const L = backRect(0.4); ex.lot = L; for (let v = L[1] + 6; v + 3 < L[3] - 4; v += 7) for (let u = L[0] + 4; u + 12 < L[2] - 4; u += 16) S('bus', u, v, u + 12, v + 2.6); break; }
      case 'pool': {
        compound(0.25, 0.5, 1, U.POOL);
        const g = green(0.3); S('pad', g[0] + 6, g[1] + 6, g[2] - 6, Math.min(g[3] - 6, g[1] + 46));
        const pw = Math.min(50, g[2] - g[0] - 24); S('pool', g[0] + 12, g[1] + 12, g[0] + 12 + pw, Math.min(g[3] - 8, g[1] + 33));
        if (g[2] - g[0] > 100) S('pool', g[0] + 24 + pw, g[1] + 12, g[0] + 44 + pw, g[1] + 32);
        break;
      }
      case 'sports': {
        compound(0.3, 0.6, 2, U.SPORTS);
        const g = backRect(0.36), mid = (g[0] + g[2]) / 2;
        S('turf', g[0] + 4, g[1] + 4, mid - 4, g[3] - 4);
        for (let v = g[1] + 4; v + 18 < g[3]; v += 22) S('court', mid + 4, v, Math.min(g[2] - 4, mid + 40), v + 18);
        ex.lines = [[g[0] + 6, g[1] + 6, mid - 6, g[3] - 6]];
        break;
      }
      case 'playground': {
        S('grass', x0 + 2, y0 + 2, x1 - 2, y1 - 2);
        S('sand', cx - 12, cy - 9, cx + 12, cy + 9, 1);
        S('ride', cx - 20, cy - 16, cx - 14, cy - 12); S('ride', cx + 14, cy + 10, cx + 22, cy + 13); S('ride', cx - 4, cy - 3, cx + 4, cy + 3, 1);
        break;
      }
      case 'community': compound(0.35, 0.55, 2, U.COMM); { const g = green(0.45); S('court', g[0] + 6, g[1] + 6, g[0] + 34, g[1] + 22); } break;
      case 'substation': {
        S('gravel', x0 + 4, y0 + 4, x1 - 4, y1 - 4); ex.fence = [x0 + 4, y0 + 4, x1 - 4, y1 - 4];
        for (let v = y0 + 16; v + 6 < y1 - 10; v += 14) for (let u = x0 + 26; u + 6 < x1 - 8; u += 12) S('xfmr', u, v, u + 6, v + 6);
        push(x0 + 8, y0 + 8, x0 + 20, y0 + 18, 1, U.SUBST, blk.front);
        break;
      }
      case 'watertower': S('grass', x0 + 2, y0 + 2, x1 - 2, y1 - 2); push(cx - 7, cy - 7, cx + 7, cy + 7, 10, U.WTOWER, blk.front); break;
      case 'telecom': S('gravel', cx - 20, cy - 20, cx + 20, cy + 20); ex.fence = [cx - 20, cy - 20, cx + 20, cy + 20]; push(cx - 5, cy - 5, cx + 5, cy + 5, 40 + Math.round(30 * tall), U.TELECOM, blk.front); break;
      case 'datacentre': {
        S('gravel', x0 + 4, y0 + 4, x1 - 4, y1 - 4); ex.fence = [x0 + 4, y0 + 4, x1 - 4, y1 - 4];
        const hz = w > h;
        if (hz) { push(x0 + 14, y0 + 14, x1 - 14, cy - 6, 2, U.DATA, 0); push(x0 + 14, cy + 6, x1 - 40, y1 - 14, 2, U.DATA, 2); }
        else { push(x0 + 14, y0 + 14, cx - 6, y1 - 14, 2, U.DATA, 3); push(cx + 6, y0 + 14, x1 - 14, y1 - 40, 2, U.DATA, 1); }
        for (let u = x1 - 36; u < x1 - 16; u += 7) S('xfmr', u, y1 - 34, u + 5, y1 - 26);
        break;
      }
      case 'recycling': {
        S('gravel', x0 + 4, y0 + 4, x1 - 4, y1 - 4); ex.fence = [x0 + 4, y0 + 4, x1 - 4, y1 - 4];
        compound(0.25, 0.5, 1, U.RECYC);
        const g = backRect(0.3);
        for (let u = g[0] + 6, q = 0; u + 7 < g[2]; u += 10, q++) S('box' + (q % 4), u, g[1] + 6, u + 7, g[1] + 20);
        S('mound', g[0] + 10, g[1] + 28, Math.min(g[2] - 10, g[0] + 70), g[3] - 10, 1);
        break;
      }
      case 'prison': {
        S('pad', x0 + 6, y0 + 6, x1 - 6, y1 - 6); ex.wall = [x0 + 6, y0 + 6, x1 - 6, y1 - 6];
        const iw = w - 40, ih = h - 40;
        push(x0 + 20, y0 + 20, x0 + 20 + iw * 0.25, y1 - 20, 3, U.PRISON, 3);
        push(x0 + 20 + iw * 0.25, cy - ih * 0.1, x1 - 20, cy + ih * 0.1, 3, U.PRISON, 0);
        push(x1 - 20 - iw * 0.2, y0 + 20, x1 - 20, cy - ih * 0.1 - 10, 2, U.PRISON, 1);
        S('yard', x0 + 30 + iw * 0.25, y0 + 24, x1 - 30 - iw * 0.2, cy - ih * 0.1 - 10);
        break;
      }
      // ---- whole-cell facilities
      case 'university': {
        S('grass', cx - w * 0.2, cy - h * 0.2, cx + w * 0.2, cy + h * 0.2);
        S('pad', cx - 4, y0 + 20, cx + 4, y1 - 20); S('pad', x0 + 20, cy - 4, x1 - 20, cy + 4);
        const g = 18, bw = w * 0.22, bh = h * 0.12;
        for (const [u, v] of [[-1, -1], [0, -1], [1, -1], [-1, 1], [0, 1], [1, 1]]) {
          const bx = cx + u * (bw + g), by = cy + v * (h * 0.2 + bh / 2 + 8);
          push(bx - bw / 2, by - bh / 2, bx + bw / 2, by + bh / 2, fl(3, 6), U.UNI, v < 0 ? 2 : 0);
        }
        push(x0 + 16, cy - h * 0.12, x0 + 16 + w * 0.12, cy + h * 0.12, fl(3, 5), U.LIB, 1);
        push(x1 - 16 - w * 0.12, cy - h * 0.12, x1 - 16, cy + h * 0.12, 2, U.SPORTS, 3);
        S('turf', x0 + 16, y1 - h * 0.14, x0 + 16 + w * 0.3, y1 - 12); ex.lines = [[x0 + 18, y1 - h * 0.14 + 2, x0 + 14 + w * 0.3, y1 - 14]];
        ex.lot = [x1 - 16 - w * 0.3, y1 - h * 0.14, x1 - 16, y1 - 12];
        break;
      }
      case 'racecourse': {
        const rx = w * 0.42, ry = h * 0.3;
        S('dirt', cx - rx, cy - ry, cx + rx, cy + ry, 1); S('turf', cx - rx + 14, cy - ry + 14, cx + rx - 14, cy + ry - 14, 1);
        S('infield', cx - rx + 26, cy - ry + 26, cx + rx - 26, cy + ry - 26, 1);
        push(cx - rx * 0.6, cy + ry + 10, cx + rx * 0.6, cy + ry + 28, 4, U.STAND, 2);
        for (let q = 0; q < 4; q++) push(x0 + 16 + q * 34, y0 + 12, x0 + 44 + q * 34, y0 + 24, 1, U.STABLE, 0);
        ex.lot = [cx - rx * 0.6, cy + ry + 34, cx + rx * 0.6, y1 - 8];
        break;
      }
      case 'golf': {
        S('rough', x0 + 2, y0 + 2, x1 - 2, y1 - 2);
        const n = 6;
        for (let q = 0; q < n; q++) {
          const hz = q % 2 === 0, fx = x0 + 30 + r() * (w - 60), fy = y0 + 30 + r() * (h - 60);
          const L = (hz ? w : h) * (0.25 + r() * 0.15), Wd = 22 + r() * 10;
          const a = hz ? [Math.max(x0 + 10, fx - L / 2), fy - Wd / 2, Math.min(x1 - 10, fx + L / 2), fy + Wd / 2] : [fx - Wd / 2, Math.max(y0 + 10, fy - L / 2), fx + Wd / 2, Math.min(y1 - 10, fy + L / 2)];
          S('fair', ...a, 1);
          const gx = hz ? a[2] - 12 : fx, gy = hz ? fy : a[3] - 12;
          S('putt', gx - 8, gy - 7, gx + 8, gy + 7, 1); S('sand', gx - 16, gy + 6, gx - 7, gy + 12, 1);
        }
        S('water', cx - 30, cy - 18, cx + 30, cy + 18, 1);
        push(x0 + 12, y0 + 12, x0 + 42, y0 + 30, 2, U.CLUB, 0); ex.lot = [x0 + 46, y0 + 10, x0 + 90, y0 + 34];
        break;
      }
      case 'zoo': {
        S('grass', x0 + 2, y0 + 2, x1 - 2, y1 - 2);
        const nx = Math.max(2, Math.floor(w / 90)), ny = Math.max(2, Math.floor(h / 90)), cw = (w - 20) / nx, ch = (h - 20) / ny;
        for (let a = 0; a < nx; a++) for (let b = 0; b < ny; b++) {
          const ex0 = x0 + 10 + a * cw + 6, ey0 = y0 + 10 + b * ch + 6, ex1 = ex0 + cw - 12, ey1 = ey0 + ch - 12, k = (a * 7 + b * 3) % 4;
          S(['savanna', 'enclos', 'enclos', 'rock'][k], ex0, ey0, ex1, ey1);
          if (k === 1) S('water', ex0 + cw * 0.2, ey0 + ch * 0.2, ex1 - cw * 0.3, ey1 - ch * 0.4, 1);
          if ((a + b) % 3 === 0) push(ex0 + 4, ey0 + 4, ex0 + 4 + Math.min(24, cw * 0.3), ey0 + 4 + Math.min(16, ch * 0.25), 1, U.ZOOH, 0);
        }
        ex.lot = [x0 + 6, y1 - 34, x0 + 80, y1 - 6];
        break;
      }
      case 'botanic': {
        S('grass', x0 + 2, y0 + 2, x1 - 2, y1 - 2);
        for (let q = 0; q < 14; q++) { const bx = x0 + 30 + r() * (w - 60), by = y0 + 30 + r() * (h - 60), rr = 8 + r() * 14; S('bed' + (q % 3), bx - rr, by - rr * 0.7, bx + rr, by + rr * 0.7, 1); }
        S('water', cx - w * 0.12, cy - h * 0.08, cx + w * 0.12, cy + h * 0.08, 1);
        push(cx - 40, y0 + 20, cx + 40, y0 + 46, 2, U.GLASS, 0); push(x0 + 20, cy + 40, x0 + 60, cy + 62, 1, U.GLASS, 0);
        break;
      }
      case 'themepark': {
        S('pad', x0 + 4, y0 + 4, x1 - 4, y1 - 4);
        S('water', cx - w * 0.15, cy - h * 0.1, cx + w * 0.15, cy + h * 0.1, 1);
        S('coaster', x0 + 20, y0 + 20, x0 + w * 0.6, y0 + h * 0.35, 1); S('padTop', x0 + 28, y0 + 28, x0 + w * 0.6 - 8, y0 + h * 0.35 - 8, 1);
        S('wheel', x1 - 70, y0 + 20, x1 - 20, y0 + 70, 1);
        for (let q = 0; q < 8; q++) { const bx = x0 + 40 + r() * (w - 80), by = cy + 30 + r() * (h * 0.4 - 30); S('ride', bx - 8, by - 8, bx + 8, by + 8, 1); }
        push(cx - 40, y1 - 50, cx + 40, y1 - 30, 2, U.RIDE, 2); ex.lot = [x0 + 6, y1 - 26, x1 - 6, y1 - 6];
        break;
      }
      case 'allotments': {
        S('grass', x0 + 2, y0 + 2, x1 - 2, y1 - 2);
        for (let v = y0 + 8; v + 14 < y1 - 6; v += 17) for (let u = x0 + 8; u + 20 < x1 - 6; u += 23) {
          const k = hash3(Math.round(u), Math.round(v), blk.seed) % 3; S('plot' + k, u, v, u + 20, v + 14);
          if (k === 0) S('shed', u + 1, v + 1, u + 4, v + 4);
        }
        break;
      }
      case 'waterworks': {
        S('grass', x0 + 2, y0 + 2, x1 - 2, y1 - 2); ex.fence = [x0 + 4, y0 + 4, x1 - 4, y1 - 4];
        for (let a = 0; a < 3; a++) for (let b = 0; b < 2; b++) S('tank', x0 + 20 + a * (w - 40) / 3, y0 + 20 + b * 60, x0 + 12 + (a + 1) * (w - 40) / 3, y0 + 70 + b * 60);
        for (let q = 0; q < 3; q++) S('tank', x0 + 30 + q * 70, y1 - 90, x0 + 90 + q * 70, y1 - 30, 1);
        push(x1 - 70, y1 - 60, x1 - 20, y1 - 30, 2, U.WATER, 2);
        break;
      }
      case 'sewage': {
        S('grass', x0 + 2, y0 + 2, x1 - 2, y1 - 2); ex.fence = [x0 + 4, y0 + 4, x1 - 4, y1 - 4];
        for (let a = 0; a < 3; a++) for (let b = 0; b < 2; b++) { const bx = x0 + 50 + a * 70, by = y0 + 50 + b * 70; S('sludge', bx - 28, by - 28, bx + 28, by + 28, 1); S('sludge2', bx - 20, by - 20, bx + 20, by + 20, 1); }
        for (let q = 0; q < 4; q++) S('aerate', x0 + 30 + q * 40, y1 - 110, x0 + 62 + q * 40, y1 - 30);
        push(x1 - 70, y0 + 20, x1 - 20, y0 + 50, 2, U.SEWAGE, 0);
        break;
      }
      case 'landfill': {
        S('grass', x0 + 2, y0 + 2, x1 - 2, y1 - 2); ex.fence = [x0 + 4, y0 + 4, x1 - 4, y1 - 4];
        S('mound', x0 + 30, y0 + 30, x1 - 30, y1 - 60, 1); S('mound2', x0 + w * 0.25, y0 + h * 0.2, x1 - w * 0.25, y1 - h * 0.35, 1);
        push(x0 + 16, y1 - 50, x0 + 56, y1 - 26, 1, U.RECYC, 2); ex.lot = [x0 + 60, y1 - 50, x0 + 120, y1 - 20];
        break;
      }
    }
  }
}
