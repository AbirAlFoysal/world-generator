// Cities: placement, size calibration, civic plan.
// Mixed into World (see ../World.js): `this` is the World instance.

import { CITY_CELL, W } from '../config.js';
import { cap, cityName, makeWord } from '../names.js';
import { OUTLIERS, tierOf, urbanRadius } from '../catalog/settlements.js';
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
  // Settlement hierarchy (see catalog/settlements.js):
  //  1. primary cities, one candidate per 32 km cell, sized by rank (Zipf): the metropolises and cities
  //  2. megalopolises: chains of big cities close enough to grow together, with commuter towns along the corridors
  //  3. towns on a 16 km grid in between (central-place spacing), sized by their surroundings: commuter towns near
  //     big cities, market towns on fertile plains, ports on the coast, small towns in the mountains
  // Hamlets and villages are added later along the roads (countryside.js).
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
      cand.push({ i, j, x, y, e, coastal, river, score });
    }
    cand.sort((a, b) => b.score - a.score);
    this.cityGrid = new Map();
    this.cities = [];
    this.megalopolises = [];
    // the largest city of the world: 12–26 million (rank-size rule below it)
    const pmax = 12e6 + rnd3(1, 2, S) * 14e6;
    let rank = 0;
    for (const c of cand) {
      const pop = Math.round(pmax / Math.pow(rank + 1, 1.02) * (0.85 + 0.3 * rnd3(c.i, c.j, S + 106)));
      const R = this.fitRadius(c.x, c.y, pop, this.sprawlAt(c.x, c.y));
      if (!this.roomFor(c.x, c.y, R, 0)) continue;
      rank++;
      this.newCity({ ...c, pop, R, seed: hash3(c.i, c.j, S + 999), seed2: hash3(c.i, c.j, S + 1001), primary: true });
    }
    for (const c of this.cities) c.wide = Math.max(c.ext || 0, c.R * 1.5);
    this.wideCities = this.cities.filter(c => c.wide > 30000);
    this.genMegalopolises();
    this.genTowns();
    for (const c of this.cities) {
      this.calibrate(c);
      this.makeQuarters(c);
      c.plan = this.makePlan(c);
      this.transportQuarter(c);
    }
  }
  // car-oriented countries sprawl (bigger plots, lower density); old, crowded ones are compact
  sprawlAt(x, y) { return 0.8 + 0.5 * rnd3(this.countryAt(x, y), 5, this.S + 77); }
  // urban radius for a population: realistic gross density, plus room lost to the sea or a lake on the shore
  fitRadius(x, y, pop, sprawl) {
    let R = urbanRadius(pop, sprawl), land = 0;
    for (let q = 0; q < 24; q++) { const a = q * 2.399, d = R * Math.sqrt((q + 0.5) / 24); if (this.elev(x + Math.cos(a) * d, y + Math.sin(a) * d, 10) > 0.004) land++; }
    return Math.min(36000, R * Math.min(1.6, 1 / Math.sqrt(Math.max(0.25, land / 24))));
  }
  // no other settlement (with `gap` m of countryside between) where a new one of radius R would go
  roomFor(x, y, R, gap) {
    const i = Math.floor(x / CITY_CELL), j = Math.floor(y / CITY_CELL);
    for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
      const l = this.cityGrid.get((i + di) + (j + dj) * 4096);
      if (l) for (const o of l) if (Math.hypot(o.x - x, o.y - y) < (gap ? (o.ext || o.R * 1.2) + R * 1.2 + gap : (o.R + R) * 1.15)) return false;
    }
    return true;
  }
  newCity(o) {
    const { pop, R } = o, S = this.S, slope = this.siteSlope(o.x, o.y, R), moved = this.gentlerSite(o.x, o.y, R, slope);
    if (moved) o = { ...o, x: moved.x, y: moved.y, e: moved.e, coastal: moved.e < 0.045, river: this.riverDist(moved.x, moved.y) < 600 };
    const { x, y } = o, climb = this.climbAngle(R, moved ? moved.s : slope);
    const id = this.cities.length;
    const r = rng(o.seed);
    const country = this.countries[this.countryAt(x, y)];
    r();
    const turned = r() * Math.PI / 2, angle = climb === null ? turned : climb;
    const i = Math.floor(x / CITY_CELL), j = Math.floor(y / CITY_CELL);
    const city = {
      id, i, j, x, y, pop, R, coastal: !!o.coastal, river: !!o.river,
      name: cityName(country.lang, r), country: country.id, capital: false,
      angle, cos: Math.cos(angle), sin: Math.sin(angle),
      S: 430 + r() * 300,                         // arterial spacing (m)
      minBlock: 90 + r() * 60,
      form: null, warpA: 0, warpL: 1000, wigA: 0, wigL: 500, ring: 0,      // street plan: set by shapeCity (city-streets.js)
      tall: clamp((Math.log10(pop) - 4) / 3, 0, 1),
      ns: o.seed2 & 0xfffffff,
      cells: new Map(), districts: null, sites: [], rail: pop >= (o.primary ? 15000 : 50000), plan: null,
      tier: tierOf(pop).key, role: null, sprawl: this.sprawlAt(x, y), mega: -1, primary: !!o.primary,
    };
    // a scattered city: parts of it grow across a green belt - satellite towns, an industrial estate, a science park,
    // commuter suburbs - and big cities get green wedges reaching in between their radial arms
    const r2 = rng(o.seed2);
    const p2 = r2();
    if (pop >= 40000 && p2 < (pop >= 120000 ? 0.75 : 0.45)) {
      const n = pop < 120000 ? 1 : 1 + Math.floor(r2() * Math.min(5, 1 + pop / 500000)), a0 = r2() * Math.PI * 2;
      city.sat = [];
      for (let k = 0; k < n; k++) {
        const kinds = pop < 120000 ? ['industrial', 'suburb'] : pop >= 200000 ? ['satellite', 'satellite', 'industrial', 'campus', 'suburb'] : ['satellite', 'industrial', 'suburb'];
        const kind = k === 0 && pop >= 120000 ? 'satellite' : kinds[Math.floor(r2() * kinds.length)];
        const a = a0 + k * Math.PI * 2 / n + (r2() - 0.5) * 0.8, d = 0.98 + r2() * 0.16;
        const rr = kind === 'satellite' ? 0.2 + r2() * 0.09 : kind === 'suburb' ? 0.15 + r2() * 0.07 : 0.12 + r2() * 0.06;
        const suf = OUTLIERS[kind].suf;
        let nm;
        do nm = cap(makeWord(country.lang, r2, r2() < 0.5 ? 1 : 2)) + suf[Math.floor(r2() * suf.length)];
        while (city.sat.some(q => q.name === nm));
        city.sat.push({ a, x: Math.cos(a) * d * R, y: Math.sin(a) * d * R, r: rr * R, gap: d - rr - 0.13, wa: 0.3 + rr, name: nm, kind });
      }
    }
    if (city.sat) city.ext = Math.max(R * 1.3, ...city.sat.map(q => Math.hypot(q.x, q.y) + q.r * 1.2));
    if (pop >= 400000 && r2() < 0.55) city.wedge = { n: 3 + Math.floor(r2() * 4), ph: r2() * Math.PI * 2 };
    this.shapeCity(city, o.e === undefined ? this.elev(x, y, 10) : o.e);
    this.cities.push(city);
    const key = i + j * 4096;
    if (!this.cityGrid.has(key)) this.cityGrid.set(key, []);
    this.cityGrid.get(key).push(city);
    if (!country.capital) { country.capital = city; city.capital = true; }
    city.role = o.role || this.roleOf(city, o.e === undefined ? this.elev(x, y, 10) : o.e);
    return city;
  }
  // what a settlement lives from (it shapes its quarters): port, industry, farming, mountains, commuting, trade
  roleOf(c, e) {
    const h = rnd3(c.i * 7 + 1, c.j * 13 + 3, c.ns + 31);
    if (c.pop >= 300000) return c.capital ? 'capital' : 'regional';
    if (c.coastal && c.pop >= 15000 && h < 0.55) return 'port';
    if (e > 0.26) return 'mountain';
    if (h > 0.86 && c.pop >= 15000) return 'industrial';
    if (c.coastal) return 'fishing';
    if (e < 0.14 && this.moist(c.x, c.y) > -0.02) return 'agricultural';
    return 'market';
  }
  // chains of big cities whose regions have grown together: a named megalopolis, with commuter towns along its corridors
  genMegalopolises() {
    const S = this.S, big = this.cities.filter(c => c.pop >= 250000);
    const par = big.map((_, k) => k), f = k => { while (par[k] !== k) k = par[k] = par[par[k]]; return k; };
    const edges = [];
    for (let a = 0; a < big.length; a++) for (let b = a + 1; b < big.length; b++) {
      const A = big[a], B = big[b], d = Math.hypot(A.x - B.x, A.y - B.y);
      const lim = (A.pop >= 1e6 && B.pop >= 1e6 ? 260000 : 170000);
      if (d - A.R - B.R < lim) edges.push([d, a, b]);
    }
    edges.sort((p, q) => p[0] - q[0]);
    const mst = [];
    for (const [d, a, b] of edges) { const fa = f(a), fb = f(b); if (fa !== fb) { par[fa] = fb; mst.push([a, b, d]); } }
    const groups = new Map();
    big.forEach((c, k) => { const g = f(k); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(k); });
    for (const ks of groups.values()) {
      const mem = ks.map(k => big[k]).sort((p, q) => q.pop - p.pop);
      const tot = mem.reduce((a, c) => a + c.pop, 0);
      if (mem.length < 3 || mem[0].pop < 1e6 || tot < 6e6) continue;
      const id = this.megalopolises.length, set = new Set(ks);
      const name = `${mem[0].name}–${mem[1].name} Megalopolis`;
      const M = { id, name, members: mem.map(c => c.id), pop: tot, corridors: [] };
      this.megalopolises.push(M);
      for (const c of mem) c.mega = id;
      // commuter towns every 13–20 km along each corridor of the chain
      for (const [a, b] of mst) {
        if (!set.has(a)) continue;
        const A = big[a], B = big[b], dx = B.x - A.x, dy = B.y - A.y, L = Math.hypot(dx, dy), nx = -dy / L, ny = dx / L;
        M.corridors.push([A.id, B.id]);
        const r = rng(hash3(A.id, B.id, S + 4711));
        for (let t = (A.ext || A.R * 1.3) + 9000; t < L - (B.ext || B.R * 1.3) - 9000; t += 13000 + r() * 7000) {
          const off = (r() - 0.5) * 9000, x = A.x + dx * t / L + nx * off, y = A.y + dy * t / L + ny * off, e = this.elev(x, y, 10);
          if (e <= 0.006 || e > 0.4) continue;
          // bigger near the big cities, smaller in the middle of the corridor
          const edge = Math.min(t - A.R, L - t - B.R), pop = Math.round((15000 + r() * 60000) * (1 + 1.2 * Math.exp(-edge / 25000)));
          const R = this.fitRadius(x, y, pop, this.sprawlAt(x, y) * 1.1);
          if (!this.roomFor(x, y, R, 3500)) continue;
          const c = this.newCity({ x, y, e, pop, R, coastal: e < 0.045, river: this.riverDist(x, y) < 600, role: 'commuter',
            seed: hash3(Math.round(x / 1000), Math.round(y / 1000), S + 2999), seed2: hash3(Math.round(x / 1000), Math.round(y / 1000), S + 3001) });
          c.mega = id; M.members.push(c.id);
        }
      }
    }
  }
  // towns in between the cities: one candidate per 16 km cell (central-place spacing of towns, ≈ 12–21 km)
  genTowns() {
    const S = this.S, T = CITY_CELL / 2, N = W / T, cand = [];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      let x = (i + 0.15 + 0.7 * rnd3(i, j, S + 202)) * T, y = (j + 0.15 + 0.7 * rnd3(i, j, S + 203)) * T;
      let e = this.elev(x, y, 10);
      if (e <= 0.004 || e > 0.5) continue;
      const h = rnd3(i, j, S + 204);
      if (h > 0.75) continue;                     // cheap early cut before the river lookup
      let river = false;
      const rp = this.riverPointIn(i * T + T * 0.15, j * T + T * 0.15, i * T + T * 0.85, j * T + T * 0.85, 15);
      if (rp) { const re = this.elev(rp[0], rp[1], 10); if (re > 0.006 && re < 0.45) { x = rp[0]; y = rp[1]; e = re; river = true; } }
      const coastal = e < 0.045;
      let chance = 0.3 + (river ? 0.25 : 0) + (coastal ? 0.15 : 0) + Math.max(0, this.moist(x, y)) * 0.6;
      if (e > 0.25) chance *= 0.45;
      if (h > chance) continue;
      cand.push({ i, j, x, y, e, river, coastal, score: rnd3(i, j, S + 205) * (river ? 1.5 : 1) * (coastal ? 1.3 : 1) });
    }
    cand.sort((a, b) => b.score - a.score);
    const big = this.cities.filter(c => c.pop >= 100000);
    for (const c of cand) {
      // pull of the nearby cities (commuters) and of the land around it
      let g = 0, near = null, nd = 1e30;
      for (const b of big) {
        const d = Math.hypot(b.x - c.x, b.y - c.y) - b.R;
        if (d < 90000) g += b.pop / 1e6 * Math.exp(-Math.max(0, d) / 22000);
        if (d < nd) { nd = d; near = b; }
      }
      const r = rng(hash3(c.i, c.j, S + 206));
      const z = Math.sqrt(-2 * Math.log(1 - r() * 0.999)) * Math.cos(2 * Math.PI * r());
      let pop = 4200 * Math.exp(0.85 * z) * (1 + 1.6 * Math.min(3, g)) * (c.river ? 1.3 : 1) * (c.coastal ? 1.15 : 1) * (c.e > 0.25 ? 0.5 : 1);
      pop = Math.round(clamp(pop, 1000, 95000));
      const R = this.fitRadius(c.x, c.y, pop, this.sprawlAt(c.x, c.y));
      if (!this.roomFor(c.x, c.y, R, 4000 + R)) continue;
      const commuter = near && nd < 30000 && near.pop >= 500000 && pop < 80000;
      const t = this.newCity({ x: c.x, y: c.y, e: c.e, pop, R, coastal: c.coastal, river: c.river, role: commuter ? 'commuter' : null,
        seed: hash3(c.i, c.j, S + 2999), seed2: hash3(c.i, c.j, S + 3001) });
      if (commuter && near.mega >= 0) { t.mega = near.mega; this.megalopolises[near.mega].members.push(t.id); }
    }
  }
  // the transport hub grows around the central station
  transportQuarter(c) {
    if (c.pop < 60000) return;
    for (const [key, t] of c.plan) {
      if (t !== 'trainstation') continue;
      let j = ((key % 65536) + 65536) % 65536; if (j > 32768) j -= 65536;
      const i = (key - j) / 65536, lx = (i + 0.5) * c.S, ly = (j + 0.5) * c.S;
      if (Math.hypot(lx, ly) < c.S * 0.8) return;    // the station is downtown itself
      const q = { id: c.quarters.all.length, type: 'transport', lx, ly, rad: Math.max(380, c.R * 0.06), name: `${c.name} Central`, special: true };
      c.quarters.list.push(q); c.quarters.all.push(q);
      return;
    }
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
    const list = [this.marketTown(c) ? 'market' : 'plaza'];      // in the middle: a square, in few towns the market
    if (c.rail) list.push('trainstation');
    list.push('cityhall', 'police', 'school');
    if (c.pop >= 15000) list.push('hospital');
    if (c.pop >= 8000) list.push('fire');
    if (c.pop >= 20000) list.push('busstation');
    list.push('worship', 'park');
    if (c.pop >= 60000) list.push('school', 'police', 'worship');
    if (c.pop >= 250000) list.push('hospital', 'fire', 'school');
    const P = c.pop, n = (min, per, cap) => P < min ? 0 : Math.min(cap, 1 + Math.floor((P - min) / per));
    const rep = (t, k) => { for (let q = 0; q < k; q++) list.push(t); };
    // centre: government, culture, big shops
    if (c.capital) { list.push('parliament'); rep('ministry', Math.min(MINISTRIES.length, 3 + Math.floor(P / 8e5))); rep('embassy', Math.min(10, 2 + Math.floor(P / 4e5))); }
    rep('postoffice', n(4000, 60000, 3)); rep('library', n(9000, 400000, 3)); rep('court', n(25000, 1.5e6, 3)); rep('govoffice', n(40000, 600000, 4));
    rep('museum', n(50000, 1.2e6, 4)); rep('theatre', n(80000, 1.5e6, 3)); rep('cinema', n(20000, 300000, 4)); rep('mall', n(80000, 600000, 4));
    rep('hotel', n(30000, 300000, 6)); if (P >= 1e6) list.push('opera'); if (P >= 500000) list.push('convention');
    const m = new Map(), r = rng(hash3(c.id, 77, this.S + 4321));
    let si = 0;
    const free = (i, j) => {
      const key = i * 65536 + j;
      if (m.has(key) || this.density(c, (i + 0.5) * c.S, (j + 0.5) * c.S) < 0.02) return false;
      const wp = this.toWorld(c, (i + 0.5) * c.S, (j + 0.5) * c.S, [0, 0]);
      return this.elev(wp[0], wp[1], 9) >= 0.006;
    };
    for (const t of list) {
      // government buildings go to the government quarter, museums to the cultural quarter... when the city has one
      const q = t === 'plaza' ? null : this.quarterFor(c, t, r);
      if (q && q.type !== 'downtown') {
        const qi = Math.floor(q.lx / c.S), qj = Math.floor(q.ly / c.S);
        let done = false;
        for (const [di, dj] of SPIRAL) {
          const i = qi + di, j = qj + dj;
          if (Math.hypot((i + 0.5) * c.S - q.lx, (j + 0.5) * c.S - q.ly) > q.rad + c.S * 0.5) continue;
          if (free(i, j)) { m.set(i * 65536 + j, t); done = true; break; }
        }
        if (done) continue;
      }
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
      for (let q = 0; q < k; q++) {
        // most facilities prefer a quarter of their own kind (a hospital in the medical district, a depot in industry)
        const qt = r() < 0.75 ? this.quarterFor(c, t, r) : null;
        for (let tries = 0; tries < 24; tries++) {
          let i, j;
          if (qt && tries < 12) {
            const a = r() * Math.PI * 2, d = Math.sqrt(r()) * qt.rad * 0.9;
            i = Math.floor((qt.lx + Math.cos(a) * d) / c.S); j = Math.floor((qt.ly + Math.sin(a) * d) / c.S);
          } else {
            const a = r() * Math.PI * 2, d = (r0 + r() * (r1 - r0)) * c.R;
            i = Math.floor(Math.cos(a) * d / c.S); j = Math.floor(Math.sin(a) * d / c.S);
          }
          const key = i * 65536 + j;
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
    ring('fuel', n(1500, 12000, 90), 0.1, 0.95);
    return m;
  }
  citiesInRect(x0, y0, x1, y1, out) {
    const i0 = Math.max(0, Math.floor(x0 / CITY_CELL)), i1 = Math.min(W / CITY_CELL - 1, Math.floor(x1 / CITY_CELL));
    const j0 = Math.max(0, Math.floor(y0 / CITY_CELL)), j1 = Math.min(W / CITY_CELL - 1, Math.floor(y1 / CITY_CELL));
    out = out || [];
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const l = this.cityGrid.get(i + j * 4096);
      if (l) for (const c of l) out.push(c);
    }
    // the few cities that reach further than a lookup window: their centre may lie in a cell outside it
    if (this.wideCities) for (const c of this.wideCities) {
      if (c.i >= i0 && c.i <= i1 && c.j >= j0 && c.j <= j1) continue;
      const e = c.wide;
      if (c.x + e >= x0 && c.x - e <= x1 && c.y + e >= y0 && c.y - e <= y1) out.push(c);
    }
    return out;
  }
}
