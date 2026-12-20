// Cities: placement, size calibration, civic plan.
// Mixed into World (see ../World.js): `this` is the World instance.

import { CITY_CELL, W } from '../config.js';
import { cap, cityName, makeWord } from '../names.js';
import { FAC, GEN, MINISTRIES } from '../catalog/buildings.js';
import { hash3, rnd3, rng } from '../util/hash.js';
import { clamp } from '../util/math.js';
import { noise2 } from '../util/noise.js';

// spiral of cells around a city centre (where civic buildings go)
const SPIRAL = [];
for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) SPIRAL.push([i, j]);
SPIRAL.sort((a, b) => (a[0] * a[0] + a[1] * a[1]) - (b[0] * b[0] + b[1] * b[1]) || Math.atan2(a[1], a[0]) - Math.atan2(b[1], b[0]));

export class CitiesMixin {
  // -------------------------------------------------------- cities
  genCities() {
    const S = this.S, N = W / CITY_CELL, cand = [];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      let x = (i + 0.2 + 0.6 * rnd3(i, j, S + 102)) * CITY_CELL;
      let y = (j + 0.2 + 0.6 * rnd3(i, j, S + 103)) * CITY_CELL;
      let e = this.elev(x, y, 10);
      let river = false;
      const rp = this.riverPointIn((i + 0.2) * CITY_CELL, (j + 0.2) * CITY_CELL, (i + 0.8) * CITY_CELL, (j + 0.8) * CITY_CELL, 40);
      if (rp) {
        const re = this.elev(rp[0], rp[1], 10);
        if (re > 0.006 && re < 0.45) { x = rp[0]; y = rp[1]; e = re; river = true; }
      }
      if (e <= 0.004 || e > 0.5) continue;
      let chance = 0.22;
      const coastal = e < 0.045;
      if (coastal) chance += 0.3;
      if (river) chance += 0.35;
      if (e > 0.3) chance *= 0.35;
      if (rnd3(i, j, S + 104) > chance) continue;
      const score = rnd3(i, j, S + 105) * (coastal ? 1.8 : 1) * (river ? 2 : 1) * (e < 0.2 ? 1.2 : 0.8);
      cand.push({ i, j, x, y, coastal, river, score });
    }
    cand.sort((a, b) => b.score - a.score);
    this.cityGrid = new Map();
    this.cities = [];
    const pmax = 11e6 + rnd3(1, 2, S) * 7e6;
    let rank = 0;
    for (const c of cand) {
      const pop = Math.round(pmax / Math.pow(rank + 1, 1.02) * (0.85 + 0.3 * rnd3(c.i, c.j, S + 106)));
      // urban footprint calibrated so homes give ≈35–60 m² of living space per resident (more in small towns)
      // big cities need proportionally more land: lower-density outer districts, parks, wider roads and more facilities,
      // so the footprint grows by up to +50 % in radius from ≈100k people upward (keeps flats at a realistic 25–45 m² per person)
      const grow = 1 + 0.42 * clamp((Math.log10(Math.max(pop, 1)) - 5) / 1.3, 0, 1);
      let R = 360 * Math.pow(Math.max(pop, 1500) / 1000, 0.43) * grow;
      // coastal / lakeside towns lose part of their circle to water: spread further along the shore instead
      let land = 0;
      for (let q = 0; q < 24; q++) { const a = q * 2.399, d = R * Math.sqrt((q + 0.5) / 24); if (this.elev(c.x + Math.cos(a) * d, c.y + Math.sin(a) * d, 10) > 0.004) land++; }
      R = Math.min(20500, R * Math.min(1.6, 1 / Math.sqrt(Math.max(0.25, land / 24))));
      let ok = true;
      for (let dj = -2; dj <= 2 && ok; dj++) for (let di = -2; di <= 2 && ok; di++) {
        const o = this.cityGrid.get((c.i + di) + (c.j + dj) * 4096);
        if (o && Math.hypot(o.x - c.x, o.y - c.y) < (o.R + R) * 1.15) ok = false;
      }
      if (!ok) continue;
      rank++;
      const id = this.cities.length;
      const r = rng(hash3(c.i, c.j, S + 999));
      const country = this.countries[this.countryAt(c.x, c.y)];
      const organic = r() < 0.65;
      const angle = r() * Math.PI / 2;
      const city = {
        id, i: c.i, j: c.j, x: c.x, y: c.y, pop, R, coastal: c.coastal, river: c.river,
        name: cityName(country.lang, r), country: country.id, capital: false,
        angle, cos: Math.cos(angle), sin: Math.sin(angle),
        S: 430 + r() * 300,                         // arterial spacing (m)
        minBlock: 90 + r() * 60,
        warpA: organic ? 150 + r() * 260 : 0,
        warpL: 900 + r() * 1600,
        tall: clamp((Math.log10(pop) - 4) / 3, 0, 1),
        ns: hash3(c.i, c.j, S + 4242) & 0xfffffff,
        cells: new Map(), districts: null, sites: [], rail: pop >= 15000, plan: null,
      };
      // not every city is one solid blob: bigger cities get detached districts across a green belt, and green wedges
      const r2 = rng(hash3(c.i, c.j, S + 1001));
      if (pop >= 120000 && r2() < 0.65) {
        const n = 1 + Math.floor(r2() * Math.min(4, 1 + pop / 600000)), a0 = r2() * Math.PI * 2;
        city.sat = [];
        for (let k = 0; k < n; k++) {
          const a = a0 + k * Math.PI * 2 / n + (r2() - 0.5) * 0.8, d = 0.98 + r2() * 0.16, rr = 0.2 + r2() * 0.09;
          let nm;
          do nm = cap(makeWord(country.lang, r2, r2() < 0.5 ? 1 : 2)) + [' New Town', ' Heights', ' Garden City', ' Park', ' Vale', ' Hill'][Math.floor(r2() * 6)];
          while (city.sat.some(q => q.name === nm));
          city.sat.push({ a, x: Math.cos(a) * d * R, y: Math.sin(a) * d * R, r: rr * R, gap: d - rr - 0.13, wa: 0.3 + rr, name: nm });
        }
      }
      if (city.sat) city.ext = Math.max(R * 1.3, ...city.sat.map(q => Math.hypot(q.x, q.y) + q.r * 1.2));
      if (pop >= 400000 && r2() < 0.55) city.wedge = { n: 3 + Math.floor(r2() * 4), ph: r2() * Math.PI * 2 };
      this.cities.push(city);
      this.cityGrid.set(c.i + c.j * 4096, city);
      if (!country.capital) { country.capital = city; city.capital = true; }
    }
    for (const c of this.cities) { this.calibrate(c); c.plan = this.makePlan(c); }
  }
  // Small towns: terrain noise must not wipe out half the town and squeeze everyone into a few blocks.
  // Raise the density just enough that ≈60 % of the dry land inside the town radius is built on.
  calibrate(c) {
    c.dB = 0;
    if (c.pop >= 300000) return;
    const S = c.S, n = Math.ceil(c.R / S), pts = [];
    for (let i = -n; i < n; i++) for (let j = -n; j < n; j++) {
      const lx = (i + 0.5) * S, ly = (j + 0.5) * S;
      if (lx * lx + ly * ly > c.R * c.R) continue;
      const p = this.toWorld(c, lx, ly, [0, 0]);
      if (this.elev(p[0], p[1], 16) <= 0.002) continue;
      pts.push([lx, ly, noise2(i * 0.42, j * 0.42, c.ns + 13) < -0.05]);
    }
    if (pts.length < 4) return;
    const cover = () => { let k = 0; for (const [x, y, sc] of pts) { const d = this.density(c, x, y); if (d > 0 && !(d < 0.2 && sc)) k++; } return k / pts.length; };
    if (cover() >= 0.6) return;
    let lo = 0, hi = 0.9;
    for (let it = 0; it < 7; it++) { c.dB = (lo + hi) / 2; if (cover() >= 0.6) hi = c.dB; else lo = c.dB; }
    c.dB = hi;
  }
  // civic buildings every town gets (scaled by size): placed around the centre
  makePlan(c) {
    const list = ['market'];
    if (c.rail) list.push('trainstation');
    list.push('cityhall', 'police', 'school');
    if (c.pop >= 15000) list.push('hospital');
    if (c.pop >= 8000) list.push('fire');
    if (c.pop >= 20000) list.push('busstation');
    list.push('worship', 'park');
    if (c.pop >= 60000) list.push('school', 'police', 'parking', 'worship');
    if (c.pop >= 250000) list.push('hospital', 'fire', 'market', 'school');
    const P = c.pop, n = (min, per, cap) => P < min ? 0 : Math.min(cap, 1 + Math.floor((P - min) / per));
    const rep = (t, k) => { for (let q = 0; q < k; q++) list.push(t); };
    // centre: government, culture, big shops
    if (c.capital) { list.push('parliament'); rep('ministry', Math.min(MINISTRIES.length, 3 + Math.floor(P / 8e5))); rep('embassy', Math.min(10, 2 + Math.floor(P / 4e5))); }
    rep('postoffice', n(4000, 60000, 3)); rep('library', n(9000, 400000, 3)); rep('court', n(25000, 1.5e6, 3)); rep('govoffice', n(40000, 600000, 4));
    rep('museum', n(50000, 1.2e6, 4)); rep('theatre', n(80000, 1.5e6, 3)); rep('cinema', n(20000, 300000, 4)); rep('mall', n(80000, 600000, 4));
    rep('hotel', n(30000, 300000, 6)); if (P >= 1e6) list.push('opera'); if (P >= 500000) list.push('convention');
    const m = new Map(), r = rng(hash3(c.id, 77, this.S + 4321));
    let si = 0;
    for (const t of list) {
      while (si < SPIRAL.length) {
        const [i, j] = SPIRAL[si++];
        if (si > 1 && this.density(c, (i + 0.5) * c.S, (j + 0.5) * c.S) < 0.02) continue;
        const wp = this.toWorld(c, (i + 0.5) * c.S, (j + 0.5) * c.S, [0, 0]);
        if (si > 1 && this.elev(wp[0], wp[1], 9) < 0.006) continue;
        m.set(i * 65536 + j, t); break;
      }
    }
    // middle ring and outskirts
    const m2 = c.plan2 = new Map();
    const ring = (t, k, r0, r1) => {
      const big = FAC[t] && FAC[t].big;
      for (let q = 0; q < k; q++) for (let tries = 0; tries < 24; tries++) {
        const a = r() * Math.PI * 2, d = (r0 + r() * (r1 - r0)) * c.R;
        const i = Math.floor(Math.cos(a) * d / c.S), j = Math.floor(Math.sin(a) * d / c.S), key = i * 65536 + j;
        if (m.has(key)) {
          // a street cell holds up to three smaller facilities, each on its own block
          const o = m.get(key), l2 = m2.get(key) || [];
          if (big || (FAC[o] && FAC[o].big) || l2.length >= 2 || tries < 6) continue;
          l2.push(t); m2.set(key, l2); break;
        }
        if (this.density(c, (i + 0.5) * c.S, (j + 0.5) * c.S) < 0.04) continue;
        const wp = this.toWorld(c, (i + 0.5) * c.S, (j + 0.5) * c.S, [0, 0]);
        if (this.elev(wp[0], wp[1], 9) < 0.006) continue;
        m.set(key, t); break;
      }
    };
    ring('pool', n(8000, 70000, 14), 0.2, 0.7); ring('sports', n(15000, 90000, 12), 0.2, 0.75); ring('clinic', n(10000, 50000, 20), 0.15, 0.75);
    ring('nursing', n(20000, 150000, 8), 0.25, 0.8); ring('community', n(10000, 100000, 10), 0.2, 0.8); ring('substation', n(8000, 150000, 16), 0.2, 0.85);
    ring('watertower', P < 600000 ? n(4000, 100000, 3) : 0, 0.3, 0.8); ring('telecom', n(50000, 2e6, 4), 0.2, 0.7); ring('busdepot', n(80000, 500000, 6), 0.4, 0.85);
    ring('datacentre', n(500000, 3e6, 4), 0.5, 0.9); ring('recycling', n(50000, 1e6, 6), 0.6, 0.95); ring('prison', n(150000, 3e6, 3), 0.65, 0.95);
    ring('university', n(150000, 2e6, 5), 0.25, 0.7); ring('zoo', P >= 500000 ? 1 : 0, 0.3, 0.75); ring('botanic', P >= 300000 ? 1 : 0, 0.2, 0.7);
    ring('themepark', P >= 1e6 ? 1 : 0, 0.6, 0.95); ring('allotments', n(50000, 300000, 6), 0.45, 0.9);
    ring('racecourse', P >= 400000 ? 1 : 0, 0.7, 0.95); ring('golf', n(100000, 2e6, 4), 0.7, 0.98);
    ring('waterworks', n(30000, 3e6, 3), 0.7, 0.98); ring('sewage', n(20000, 2e6, 4), 0.72, 0.98); ring('landfill', P >= 50000 ? 1 : 0, 0.8, 1.0);
    for (const g of Object.values(GEN)) {
      if ((g.key === 'election' || g.key === 'militaryhq') && !c.capital) continue;
      if (g.key === 'customs' && !c.coastal) continue;
      if ((g.key === 'raildepot' || g.key === 'railworks') && !c.rail) continue;
      const k = P < g.min ? 0 : Math.min(g.cap, 1 + Math.floor((P - g.min) / g.per));
      if (k) ring(g.key, k, g.r0, g.r1);
    }
    return m;
  }
  citiesInRect(x0, y0, x1, y1, out) {
    const i0 = Math.max(0, Math.floor(x0 / CITY_CELL)), i1 = Math.min(W / CITY_CELL - 1, Math.floor(x1 / CITY_CELL));
    const j0 = Math.max(0, Math.floor(y0 / CITY_CELL)), j1 = Math.min(W / CITY_CELL - 1, Math.floor(y1 / CITY_CELL));
    out = out || [];
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const c = this.cityGrid.get(i + j * 4096);
      if (c) out.push(c);
    }
    return out;
  }
}
