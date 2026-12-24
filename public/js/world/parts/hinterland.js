// The hinterland: the country between the towns, filled with hamlets, villages, farms, mines, monasteries, outposts and
// facilities. Every stretch of country has a regional identity (a farming plain, a mining district, a forest, a desert...)
// on a 48 km grid; each 3 km cell then holds at most one settlement, chosen from that identity and the ground under it
// (terrain, cover, rivers, roads, the distance to the cities). Computed lazily, cell by cell, like the farmsteads, so a
// world of a hundred thousand hinterland places costs nothing until you look at it.
// Mixed into World (see ../World.js): `this` is the World instance.

import { CL } from '../catalog/landcover.js';
import { KINDS, REGIONS } from '../catalog/hinterland.js';
import { W } from '../config.js';
import { cap, cityName, makeWord } from '../names.js';
import { hash3, rng } from '../util/hash.js';
import { indexDist } from '../util/polyline-index.js';

const HC = 3000, RC = 48000;
const FAITH = ['church', 'mosque', 'temple', 'church', 'shrine', 'temple', 'mosque'];
const WORSHIP = {
  church: { small: 'Chapel', mid: 'Village church', great: 'Abbey church', house: 'Monastery' },
  mosque: { small: 'Prayer house', mid: 'Village mosque', great: 'Great mosque', house: 'Sufi Lodge' },
  temple: { small: 'Wayside shrine', mid: 'Village temple', great: 'Temple hall', house: 'Temple Monastery' },
  shrine: { small: 'Wayside shrine', mid: 'Shrine', great: 'Great shrine hall', house: 'Mountain Shrine' },
};
export const HINTER = { HC, RC };

export class HinterlandMixin {
  faithAt(x, y) { return FAITH[this.countryAt(x, y) % FAITH.length]; }
  // ------------------------------------------------------------ regions: a jittered 48 km grid, each with an identity
  regionPt(i, j) { const r = rng(hash3(i, j, this.S + 9001)); return [(i + 0.15 + r() * 0.7) * RC, (j + 0.15 + r() * 0.7) * RC]; }
  regionAt(x, y) {
    const i = Math.floor(x / RC), j = Math.floor(y / RC);
    let best = null, bd = Infinity;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const [px, py] = this.regionPt(i + di, j + dj), d = (px - x) ** 2 + (py - y) ** 2;
      if (d < bd) { bd = d; best = [i + di, j + dj]; }
    }
    return this.region(best[0], best[1]);
  }
  region(i, j) {
    const C = this._regions || (this._regions = new Map()), key = i + ',' + j;
    if (C.has(key)) return C.get(key);
    const [x, y] = this.regionPt(i, j), r = rng(hash3(i, j, this.S + 9002));
    const cnt = {}; let land = 0, wet = 0, eSum = 0, eMin = 1, eMax = 0;
    for (let q = 0; q < 13; q++) {
      const a = q * 2.4, d = q ? 4000 + (q % 3) * 5000 : 0, sx = x + Math.cos(a) * d, sy = y + Math.sin(a) * d, e = this.elev(sx, sy, 8);
      if (e <= 0.004) { wet++; continue; }
      land++; eSum += e; eMin = Math.min(eMin, e); eMax = Math.max(eMax, e);
      const cl = this.landClass(sx, sy); cnt[cl] = (cnt[cl] || 0) + 1;
    }
    let reg = null;
    if (land >= 3) {
      const share = (...cls) => cls.reduce((a, c) => a + (cnt[c] || 0), 0) / land, eM = eSum / land, relief = eMax - eMin;
      let city = null, cd = 1e9;
      for (const c of this.citiesInRect(x - 60000, y - 60000, x + 60000, y + 60000)) { const d = Math.hypot(c.x - x, c.y - y) - c.R; if (d < cd) { cd = d; city = c; } }
      const h = r();
      let id;
      if (share(CL.SNOW, CL.ROCK) > 0.5) id = 'polar';
      else if (eM > 0.3 || relief > 0.18) id = h < 0.3 ? 'mining' : 'mountain';
      else if (share(CL.DESERT) > 0.4) id = h < 0.15 ? 'mining' : 'desert';
      else if (wet >= 2 && h < 0.55) id = 'coast';
      else if (city && cd < 30000 && (city.role === 'industrial' || (city.pop > 300000 && h < 0.5))) id = 'industrial';
      else if (share(CL.MARSH) > 0.3) id = 'wetland';
      else if (share(CL.JUNGLE) > 0.3 || (share(CL.SAVANNA) > 0.3 && h < 0.5)) id = 'tropical';
      else if (share(CL.TAIGA, CL.TUNDRA) > 0.5 && cd > 90000) id = 'wilderness';
      else if (share(CL.FOREST, CL.TAIGA, CL.JUNGLE) > 0.45) id = 'forest';
      else if (relief > 0.1 && h < 0.25) id = 'mining';
      else if (share(CL.FARM) > 0.25 || (share(CL.GRASS) > 0.4 && cd < 40000)) id = 'farming';
      else if (share(CL.TUNDRA) > 0.4) id = 'wilderness';
      else id = 'pastoral';
      const R = REGIONS[id], lang = this.countries[this.countryAt(x, y)].lang;
      reg = { id, i, j, x, y, name: cap(makeWord(lang, r, 2)) + R.suf[Math.floor(r() * R.suf.length)], label: R.label, dens: R.dens, w: R.w };
    }
    C.set(key, reg);
    return reg;
  }
  regionsInRect(x0, y0, x1, y1) {
    const out = [];
    for (let j = Math.floor(y0 / RC) - 1; j <= Math.floor(y1 / RC) + 1; j++) for (let i = Math.floor(x0 / RC) - 1; i <= Math.floor(x1 / RC) + 1; i++) {
      const g = this.region(i, j);
      if (g && g.x >= x0 && g.x <= x1 && g.y >= y0 && g.y <= y1) out.push(g);
    }
    return out;
  }
  // ------------------------------------------------------------ the cells
  hinterInRect(x0, y0, x1, y1) {
    const out = [];
    if (!this._hinterReady || x1 - x0 > 40000 || y1 - y0 > 40000) return out;   // nothing draws them that far out
    for (let j = Math.floor((y0 - 700) / HC); j <= Math.floor((y1 + 700) / HC); j++)
      for (let i = Math.floor((x0 - 700) / HC); i <= Math.floor((x1 + 700) / HC); i++)
        for (const p of this.hinterCell(i, j)) if (p.x + p.rad >= x0 && p.x - p.rad <= x1 && p.y + p.rad >= y0 && p.y - p.rad <= y1) out.push(p);
    return out;
  }
  hinterCell(i, j) {
    const C = this._hinter || (this._hinter = new Map()), key = i + j * 4096;
    let out = C.get(key);
    if (out) return out;
    out = [];
    C.set(key, out);
    if (i < 0 || j < 0 || i * HC >= W || j * HC >= W) return out;
    const r = rng(hash3(i, j, this.S + 9101));
    this.hinterRoadPlaces(i, j, r, out);
    const x = (i + 0.5) * HC + (r() - 0.5) * HC * 0.36, y = (j + 0.5) * HC + (r() - 0.5) * HC * 0.36;
    const e = this.elev(x, y, 10);
    const reg = this.regionAt(x, y);
    if (!reg) return out;
    if (e <= 0.004) { if (reg.id === 'coast' || r() < 0.25) this.hinterCoast(i, j, r, out, reg); return out; }
    const cl = this.landClass(x, y);
    let dens = reg.dens * (cl === CL.SNOW || cl === CL.ROCK ? (reg.id === 'polar' ? 1 : 0.25) : cl === CL.WATER ? 0 : 1);
    if (r() > dens) return out;
    // what the ground is like here
    const c = this.hinterContext(x, y, e, cl);
    if (!c) return out;
    // the kind: from the region's mix, among the kinds that fit this spot
    let tot = 0; const opts = [];
    for (const k in reg.w) { const K = KINDS[k]; if (!K || K.road || k === 'fishing' || !K.need(c)) continue; tot += reg.w[k]; opts.push([k, reg.w[k]]); }
    if (!tot) return out;
    let pick = r() * tot, kind = opts[0][0];
    for (const [k, w2] of opts) { pick -= w2; if (pick <= 0) { kind = k; break; } }
    const K = KINDS[kind];
    if (!this.hinterClear(x, y, K.rad, c)) return out;
    // facing: along the nearest road, up the slope for a ski village, else at random
    let ang = c.roadAng !== null && c.road < 3000 ? c.roadAng : r() * Math.PI;
    if (K.uphill) { const g = 300, gx = this.elev(x + g, y, 10) - this.elev(x - g, y, 10), gy = this.elev(x, y + g, 10) - this.elev(x, y - g, 10); ang = Math.atan2(-gx, gy); }
    out.push(this.hinterPlace(kind, x, y, ang, reg, c, hash3(i, j, this.S + 9102)));
    return out;
  }
  hinterContext(x, y, e, cl) {
    const c = { e, cl, T: this.temp(x, y, e), m: this.moist(x, y), riv: this.riverDist(x, y), road: 1e9, roadAng: null, motorway: 1e9, cityD: 1e9, cityPop: 0, reserve: false, hill: false };
    let lo = 1, hi = 0;
    for (let q = 0; q < 6; q++) { const a = q * 1.047, ex = this.elev(x + Math.cos(a) * 900, y + Math.sin(a) * 900, 9); lo = Math.min(lo, ex); hi = Math.max(hi, ex); }
    c.relief = Math.max(hi, e) - Math.min(lo, e); c.hill = e > hi - 0.004;
    for (const rd of this.roadsInRect(x - 4000, y - 4000, x + 4000, y + 4000)) {
      const P = rd.trim || rd.pts;
      for (let k = 0; k + 3 < P.length; k += 2) {
        const ax = P[k], ay = P[k + 1], vx = P[k + 2] - ax, vy = P[k + 3] - ay, L = vx * vx + vy * vy;
        const u = L ? Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / L)) : 0, d = Math.hypot(ax + vx * u - x, ay + vy * u - y);
        if (d < c.road) { c.road = d; c.roadAng = Math.atan2(vy, vx); }
        if (rd.cls === 0 && d < c.motorway) c.motorway = d;
      }
    }
    for (const ci of this.citiesInRect(x - 60000, y - 60000, x + 60000, y + 60000)) {
      const d = Math.hypot(ci.x - x, ci.y - y) - (ci.ext || ci.R * 1.35);
      if (d < c.cityD) { c.cityD = d; c.cityPop = ci.pop; }
    }
    if (c.cityD < 1500) return null;
    c.reserve = !!this.reserveAt(x, y);
    return c;
  }
  // room for a settlement of radius rad: away from roads, rails, rivers, sites and the countryside's own places
  hinterClear(x, y, rad, c) {
    if (c.road < rad * 0.75 + 30 || c.riv < Math.min(rad * 0.5, 120) + 40) return false;
    if (this.railDist(x, y) < rad + 40) return false;
    for (const s of this.sites) if (Math.abs(s.x - x) < s.rad + rad + 300 && Math.abs(s.y - y) < s.rad + rad + 300) return false;
    for (const p of this.basePlacesInRect(x - 3000, y - 3000, x + 3000, y + 3000)) {
      if (p.type === 'reserve' || p.type === 'grounds' || p.type === 'pass') continue;
      if (Math.hypot(p.x - x, p.y - y) < (p.rad || 200) + rad + 400) return false;
    }
    // no settlement on a cliff: the ground across its footprint stays within ~120 m
    let lo = 1, hi = 0;
    for (let q = 0; q < 5; q++) { const a = q * 1.257, ex = this.elev(x + Math.cos(a) * rad * 0.7, y + Math.sin(a) * rad * 0.7, 11); lo = Math.min(lo, ex); hi = Math.max(hi, ex); if (ex <= 0.004) return false; }
    return (hi - lo) * 5200 < 120 + (c.e > 0.25 ? 80 : 0);
  }
  hinterPlace(kind, x, y, ang, reg, c, seed, extra) {
    const K = KINDS[kind], r = rng(seed), ci = this.countryAt(x, y), lang = this.countries[ci].lang, w = () => cap(makeWord(lang, r, r() < 0.6 ? 1 : 2));
    const prod = typeof K.econ === 'function' ? K.econ(c) : null, product = prod ? prod[Math.floor(r() * prod.length)] : null;
    const faith = this.faithAt(x, y);
    const name = {
      quarry: () => `${w()} ${cap(product)} Quarry`, monastery: () => `${w()} ${WORSHIP[faith].house}`, research: () => `${w()} Research Station`,
      military: () => [`Outpost ${w()}`, `Camp ${w()}`, `${w()} Border Post`][Math.floor(r() * 3)], ranger: () => `${w()} Ranger Station`,
      comms: () => `${w()} Transmitter`, industrial: () => `${w()} Industrial Estate`, logistics: () => `${w()} Logistics Park`, greenhouse: () => `${w()} Glasshouses`,
      plantation: () => `${w()} ${product} Estate`, water: () => `${w()} Waterworks`, waste: () => `${w()} Recycling Centre`, oasis: () => `${w()} Oasis`,
      nomad: () => `${w()} Herders’ Camp`, frontier: () => `${w()} ${['Creek', 'Landing', 'Post', 'Crossing', 'Gulch', 'Ridge'][Math.floor(r() * 6)]}`,
      truckstop: () => `${w()} Truck Stop`, border: () => 'Border crossing',
    }[kind];
    const p = Object.assign({ type: 'hl', kind, x, y, ang, ca: Math.cos(ang), sa: Math.sin(ang), seed, rad: K.rad, region: reg, faith, product, ctx: c,
      name: name ? name() : cityName(lang, r), built: kind === 'nomad' ? null : 1650 + Math.floor(r() * 360), lay: null, id: 'h' + seed }, extra || {});
    if (kind === 'border') p.name = `${p.cA} – ${p.cB} border crossing`;
    return p;
  }
  // a fishing hamlet where the cell's coast is: the countryside's own fishing-village layout, facing the sea
  hinterCoast(i, j, r, out, reg) {
    for (let t = 0; t < 10; t++) {
      let x = (i + 0.2 + r() * 0.6) * HC, y = (j + 0.2 + r() * 0.6) * HC;
      if (this.elev(x, y, 12) > 0.004) continue;
      // walk to the nearest land, along the steepest way up
      const g = 120;
      let ok = false;
      for (let s = 0; s < 30; s++) {
        const gx = this.elev(x + g, y, 12) - this.elev(x - g, y, 12), gy = this.elev(x, y + g, 12) - this.elev(x, y - g, 12), L = Math.hypot(gx, gy);
        if (L < 1e-9) break;
        x += gx / L * 60; y += gy / L * 60;
        if (this.elev(x, y, 16) > 0.0015) { ok = true; break; }
      }
      if (!ok) continue;
      const gx = this.elev(x + g, y, 16) - this.elev(x - g, y, 16), gy = this.elev(x, y + g, 16) - this.elev(x, y - g, 16), L = Math.hypot(gx, gy) || 1;
      const nx = -gx / L, ny = -gy / L;     // towards the sea
      if (this.elev(x + nx * 150, y + ny * 150, 16) > 0 || this.elev(x - nx * 300, y - ny * 300, 16) <= 0.002) continue;
      if (Math.floor(x / HC) !== i || Math.floor(y / HC) !== j) continue;
      const c = this.hinterContext(x, y, this.elev(x, y, 10), CL.GRASS);
      if (!c || c.road < 150 || this.railDist(x, y) < 300) continue;
      let clash = false;
      for (const p of this.basePlacesInRect(x - 3000, y - 3000, x + 3000, y + 3000)) if (p.type !== 'reserve' && p.type !== 'grounds' && Math.hypot(p.x - x, p.y - y) < (p.rad || 200) + 900) clash = true;
      for (const s of this.sites) if (Math.hypot(s.x - x, s.y - y) < s.rad + 1200) clash = true;
      if (clash) continue;
      const rr = rng(hash3(i, j, this.S + 9103)), lang = this.countries[this.countryAt(x, y)].lang;
      out.push({ type: 'fishing', kind: 'fishing', x, y, ang: Math.atan2(ny, nx) - Math.PI / 2, ca: 0, sa: 0, nx, ny, name: cityName(lang, rr), rad: 300, temp: this.temp(x, y, 0.02),
        farm: rr() < 0.3, built: 1700 + Math.floor(rr() * 250), seed: hash3(i, j, this.S + 9104), lay: null, region: reg, id: 'hf' + i + '_' + j, hinter: true });
      const p = out[out.length - 1]; p.ca = Math.cos(p.ang); p.sa = Math.sin(p.ang);
      return;
    }
  }
  // truck stops on the main roads and border crossings where a road leaves the country, found from the roads in the cell
  hinterRoadPlaces(i, j, r, out) {
    const X0 = i * HC, Y0 = j * HC, X1 = X0 + HC, Y1 = Y0 + HC, rTS = r(), seen = new Set();
    for (const rd of this.roadsInRect(X0, Y0, X1, Y1)) {
      if (rd.cls > 2 || seen.has(rd.id)) continue;
      seen.add(rd.id);
      const P = rd.trim, TT = rd.trimTun;
      if (!P) continue;
      for (let k = 0; k + 3 < P.length; k += 2) {
        const ax = P[k], ay = P[k + 1], bx = P[k + 2], by = P[k + 3];
        if (ax < X0 || ax >= X1 || ay < Y0 || ay >= Y1) continue;
        if (TT && (TT[k / 2] || TT[k / 2 + 1])) continue;
        const ca = this.countryAt(ax, ay), cb = this.countryAt(bx, by);
        if (ca !== cb) {
          // the border is between a and b: halve the step until it is pinned to a few metres
          let lx = ax, ly = ay, hx = bx, hy = by;
          for (let q = 0; q < 8; q++) { const mx = (lx + hx) / 2, my = (ly + hy) / 2; if (this.countryAt(mx, my) === ca) { lx = mx; ly = my; } else { hx = mx; hy = my; } }
          const x = (lx + hx) / 2, y = (ly + hy) / 2;
          if (this.cityAt(x, y) || this.elev(x, y, 12) <= 0.004 || this.riverDist(x, y) < 260 || !straight(P, x, y, Math.atan2(by - ay, bx - ax), 150)) continue;
          const ang = Math.atan2(by - ay, bx - ax), seed = hash3(Math.round(x), Math.round(y), this.S + 9105);
          out.push(this.hinterPlace('border', x, y, ang, null, null, seed, { rw: Math.max([17, 11, 6.5][rd.cls], this.roadHalf(rd) + 2.5), road: rd.id, cA: this.countries[ca].name, cB: this.countries[cb].name }));
          return;
        }
        if (rd.cls <= 1 && rTS < 0.035) {
          const x = (ax + bx) / 2, y = (ay + by) / 2;
          if (this.cityAt(x, y) || this.railDist(x, y) < 250 || this.riverDist(x, y) < 260 || this.elev(x, y, 10) > 0.4 || this.elev(x, y, 12) <= 0.004 || !straight(P, x, y, Math.atan2(by - ay, bx - ax), 200)) continue;
          let clash = false;
          for (const p of this.basePlacesInRect(x - 9000, y - 9000, x + 9000, y + 9000)) if ((p.type === 'rest' || p.type === 'toll' || p.type === 'village') && Math.hypot(p.x - x, p.y - y) < (p.type === 'village' ? 1500 : 9000)) clash = true;
          if (clash) continue;
          const ang = Math.atan2(by - ay, bx - ax), seed = hash3(Math.round(x), Math.round(y), this.S + 9106);
          out.push(this.hinterPlace('truckstop', x, y, ang, this.regionAt(x, y), null, seed, { rw: Math.max([17, 11][rd.cls], this.roadHalf(rd) + 2.5), road: rd.id }));
          return;
        }
      }
    }
  }
  // ------------------------------------------------------------ layout: buildings & grounds in the place's own frame
  hinterLayout(p) {
    if (p.lay) return p.lay;
    const K = KINDS[p.kind], r = rng(p.seed ^ 0x5a17), B = [], lang = this.countries[this.countryAt(p.x, p.y)].lang;
    const X = { lanes: [], lots: [], sand: [], paved: [], umbrellas: [], boats: [], pier: [], racks: [], cages: [], tents: [], round: [], green: [], fill: [], pens: [], lifts: [] };
    const hits = (a, g) => {
      for (const b of B) if (a[0] < b[2] + g && a[2] + g > b[0] && a[1] < b[3] + g && a[3] + g > b[1]) return true;
      for (const l of X.lanes) if (segBox(l, a[0] - 5, a[1] - 5, a[2] + 5, a[3] + 5)) return true;
      return false;
    };
    const H = {
      r, X, p,
      bAt(u0, v0, u1, v1, f, name, g) { B.push([u0, v0, u1, v1, f, name, g]); },
      b(cx, cy, w, d, f, name, g) { const a = [cx - w / 2, cy - d / 2, cx + w / 2, cy + d / 2]; if (hits(a, 3)) return false; B.push([...a, f, name, g]); return true; },
      house(cx, cy) { const w = 8 + r() * 4, d = 7 + r() * 3; return H.b(cx, cy, w, d, r() < 0.3 ? 2 : 1, K.house || 'House', 'h'); },
      keys(list, ring = 0) {
        for (const [w, d, f, name, g] of list)
          for (let k = 0; k < 160; k++) { const a = k * 2.39996 + r() * 0.3, rad = ring + 14 + 7 * Math.sqrt(k) * 2; if (H.b(Math.cos(a) * rad, Math.sin(a) * rad, w, d, f, name, g)) break; }
      },
      lane(u0, v0, u1, v1) { X.lanes.push([u0, v0, u1, v1]); },
      lot(u0, v0, u1, v1) { X.lots.push([u0, v0, u1, v1]); },
      fill(u0, v0, u1, v1, col) { X.fill.push([u0, v0, u1, v1, col]); },
      pen(u0, v0, u1, v1, col) { X.pens.push([u0, v0, u1, v1, col || '#e6e1d3']); },
      round(u, v, rr, col) { X.round.push([u, v, rr, col]); },
      lift(u0, v0, u1, v1) { X.lifts.push([u0, v0, u1, v1]); },
      word: () => cap(makeWord(lang, r, r() < 0.6 ? 1 : 2)),
      worship: size => WORSHIP[p.faith || 'church'][size || 'mid'],
      // house plans
      street(n) {
        const L = Math.max(140, n * 13); H.lane(-L / 2, 0, L / 2, 0);
        let k = 0; for (let t = 0; t < n * 4 && k < n; t++) { const u = -L / 2 + 8 + r() * (L - 16), s = r() < 0.5 ? -1 : 1; if (H.house(u, s * (13 + r() * 6))) k++; }
        return k;
      },
      cross(n) {
        const L = Math.max(120, n * 8); H.lane(-L / 2, 0, L / 2, 0); H.lane(0, -L / 2, 0, L / 2);
        let k = 0; for (let t = 0; t < n * 4 && k < n; t++) { const a = (r() - 0.5) * L, s = (r() < 0.5 ? -1 : 1) * (13 + r() * 6); if (r() < 0.5 ? H.house(a, s) : H.house(s, a)) k++; }
        return k;
      },
      cluster(n, R) {
        const sp = 2 + Math.floor(r() * 2), a0 = r() * 6.28, A = [];
        for (let q = 0; q < sp; q++) { const a = a0 + q * 6.28 / sp + (r() - 0.5) * 0.6; A.push(a); H.lane(0, 0, Math.cos(a) * R * 1.2, Math.sin(a) * R * 1.2); }
        let k = 0;
        for (let t = 0; t < n * 6 && k < n; t++) {
          const a = A[Math.floor(r() * A.length)], d = 20 + r() * R, o = (r() < 0.5 ? -1 : 1) * (12 + r() * 8);
          if (H.house(Math.cos(a) * d - Math.sin(a) * o, Math.sin(a) * d + Math.cos(a) * o)) k++;
        }
        return k;
      },
      green(n, R, market) {
        (market ? X.paved : X.green).push([-R, -R, R, R]);
        const Q = R + 7; H.lane(-Q, -Q, Q, -Q); H.lane(Q, -Q, Q, Q); H.lane(Q, Q, -Q, Q); H.lane(-Q, Q, -Q, -Q);
        H.lane(Q, 0, Q + 150, 0); H.lane(-Q, 0, -Q - 150, 0);
        let k = 0;
        for (let t = 0; t < n * 5 && k < n; t++) {
          const side = Math.floor(r() * 4), s = (r() - 0.5) * 2 * (Q + 20), o = Q + 14 + r() * 5;
          const pt = side === 0 ? [s, -o] : side === 1 ? [o, s] : side === 2 ? [s, o] : [-o, s];
          if (r() < 0.35) { const u = (r() < 0.5 ? 1 : -1) * (Q + 25 + r() * 120), v = (r() < 0.5 ? 1 : -1) * (13 + r() * 5); if (H.house(u, v)) k++; }
          else if (H.house(pt[0], pt[1])) k++;
        }
        return k;
      },
      rows(n, rowsN, sp, v0 = 0) {
        const per = Math.ceil(n / rowsN), L = per * 11 + 20;
        let k = 0;
        for (let q = 0; q < rowsN; q++) {
          const v = v0 - (rowsN - 1) * sp / 2 + q * sp; H.lane(-L / 2, v, L / 2, v);
          for (let m = 0; m < per && k < n; m++) if (H.b(-L / 2 + 14 + m * 11, v + 10, 8, 8, 1, K.house || 'House', 'h')) k++;
        }
        return k;
      },
    };
    K.lay(H, p);
    // the extent: everything plus a margin
    let u0 = 1e9, v0 = 1e9, u1 = -1e9, v1 = -1e9;
    const grow = (a, b2, c, d) => { u0 = Math.min(u0, a, c); v0 = Math.min(v0, b2, d); u1 = Math.max(u1, a, c); v1 = Math.max(v1, b2, d); };
    for (const b of B) grow(b[0], b[1], b[2], b[3]);
    for (const k of ['lots', 'paved', 'green', 'fill', 'pens', 'racks', 'lanes', 'lifts']) for (const a of X[k]) grow(a[0], a[1], a[2], a[3]);
    for (const [u, v, rr] of X.round) grow(u - rr, v - rr, u + rr, v + rr);
    if (u0 > u1) { u0 = v0 = -10; u1 = v1 = 10; }
    const houses = B.filter(b => b[6] === 'h').length;
    p.pop = K.res ? (p.kind === 'nomad' ? X.yurts * 5 : Math.round(houses * 3.4 + 8 + r() * 10)) : K.workers ? Math.round(K.workers[0] + r() * (K.workers[1] - K.workers[0])) : 0;
    p.houses = houses;
    p.lay = { B, X, ext: [u0 - 12, v0 - 12, u1 + 12, v1 + 12] };
    return p.lay;
  }
  // a gravel track from the settlement to the nearest road (or village), with a couple of gentle bends
  hinterTrack(p) {
    if (p.track !== undefined) return p.track;
    p.track = null;
    if (KINDS[p.kind] && KINDS[p.kind].road) return null;
    let best = null, bd = 9000;
    for (const rd of this.roadsInRect(p.x - 9000, p.y - 9000, p.x + 9000, p.y + 9000)) {
      if (rd.cls > 3) continue;
      const P = rd.trim || rd.pts;
      for (let k = 0; k + 3 < P.length; k += 2) {
        const ax = P[k], ay = P[k + 1], vx = P[k + 2] - ax, vy = P[k + 3] - ay, L = vx * vx + vy * vy;
        const u = L ? Math.max(0, Math.min(1, ((p.x - ax) * vx + (p.y - ay) * vy) / L)) : 0, qx = ax + vx * u, qy = ay + vy * u, d = Math.hypot(qx - p.x, qy - p.y);
        if (d < bd) { bd = d; best = [qx, qy, rd]; }
      }
    }
    for (const q of this.basePlacesInRect(p.x - 9000, p.y - 9000, p.x + 9000, p.y + 9000))
      if (q.type === 'village') { const d = Math.hypot(q.x - p.x, q.y - p.y); if (d < bd) { bd = d; best = [q.x, q.y, q]; } }
    // or a lane to a neighbouring settlement that lies nearer the road: hamlets linked to hamlets, a network of lanes
    // that always leads towards a road (each link gets closer to one, so there are no loops)
    const myRoad = p.ctx ? p.ctx.road : 0;
    if (myRoad > 1500) for (const q of this.hinterInRect(p.x - 7000, p.y - 7000, p.x + 7000, p.y + 7000)) {
      if (q === p || q.type !== 'hl' || !q.ctx || q.ctx.road >= myRoad - 500 || !KINDS[q.kind].res || q.kind === 'nomad') continue;
      const d = Math.hypot(q.x - p.x, q.y - p.y);
      if (d < bd * 0.6 || (!best && d < 7000)) { bd = d; best = [q.x, q.y, q]; }
    }
    if (!best) return null;
    // leave the settlement from the edge of its grounds that faces the road
    const L = this.placeLayout(p), e = L.ext, tx = best[0] - p.x, ty = best[1] - p.y;
    const lu = tx * p.ca + ty * p.sa, lv = -tx * p.sa + ty * p.ca, s = Math.min(Math.abs(e[lu > 0 ? 2 : 0] / (lu || 1e-9)), Math.abs(e[lv > 0 ? 3 : 1] / (lv || 1e-9)), 1);
    const sx = p.x + tx * s, sy = p.y + ty * s, D = Math.hypot(best[0] - sx, best[1] - sy);
    if (D < 30) return null;
    const r = rng(p.seed ^ 0x77), nx = -(best[1] - sy) / D, ny = (best[0] - sx) / D, T = [sx, sy];
    for (const f of [0.33, 0.66]) { const o = (r() - 0.5) * D * 0.16; T.push(sx + (best[0] - sx) * f + nx * o, sy + (best[1] - sy) * f + ny * o); }
    T.push(best[0], best[1]);
    for (let k = 0; k + 3 < T.length; k += 2) for (let t = 0.1; t < 1; t += 0.1) {
      const x = T[k] + (T[k + 2] - T[k]) * t, y = T[k + 1] + (T[k + 3] - T[k + 1]) * t;
      if (this.elev(x, y, 12) <= 0.002 || this.siteAt(x, y)) return null;
    }
    p.track = T; p.trackLen = Math.round(D); p.trackTo = best[2]; p.trackKind = best[2] && best[2].x !== undefined ? 'place' : 'road';
    return T;
  }
}

// is the road P within a few metres of a straight line through (x, y) at angle a, for L metres either way?
function straight(P, x, y, a, L) {
  const ca = Math.cos(a), sa = Math.sin(a);
  for (let k = 0; k < P.length; k += 2) {
    const dx = P[k] - x, dy = P[k + 1] - y, u = dx * ca + dy * sa;
    if (Math.abs(u) <= L && Math.abs(-dx * sa + dy * ca) > 4) return false;
  }
  return true;
}
// does the segment l = [x0,y0,x1,y1] touch the box?
function segBox(l, bx0, by0, bx1, by1) {
  let t0 = 0, t1 = 1;
  const dx = l[2] - l[0], dy = l[3] - l[1];
  for (const [p, q] of [[-dx, l[0] - bx0], [dx, bx1 - l[0]], [-dy, l[1] - by0], [dy, by1 - l[1]]]) {
    if (p === 0) { if (q < 0) return false; continue; }
    const t = q / p;
    if (p < 0) { if (t > t1) return false; if (t > t0) t0 = t; } else { if (t < t0) return false; if (t < t1) t1 = t; }
  }
  return true;
}
