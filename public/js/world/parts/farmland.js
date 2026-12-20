// Farmland belts around cities, village farms and farmsteads.
// Mixed into World (see ../World.js): `this` is the World instance.

import { FARM_EXP, FARM_M2, FCS, FG, W } from '../config.js';
import { cap, makeWord } from '../names.js';
import { CL } from '../catalog/landcover.js';
import { hash3, rnd3, rng } from '../util/hash.js';
import { Heap } from '../util/heap.js';
import { clamp } from '../util/math.js';
import { fbm } from '../util/noise.js';

export class FarmlandMixin {
  // farm belts: every settlement farms the land it needs (≈0.35 ha per person, less per head for big cities)
  // how good a 2 km farmland cell is: flat, low, fertile valleys and river plains first; nothing on water, mountains or ice
  farmSuit(i, j) {
    const k = j * FG + i, Q = this._suit;
    if (!isNaN(Q[k])) return Q[k];
    const x = (i + 0.5) * FCS, y = (j + 0.5) * FCS, e = this.elev(x, y, 7);
    let v = 0;
    if (e > 0.008 && e < 0.3) {
      const sl = 2 * (Math.abs(this.elev(x + 1200, y, 6) - e) + Math.abs(this.elev(x, y + 1200, 6) - e));
      const T = this.temp(x, y, e), m = this.moist(x, y), rd = this.riverDist(x, y);
      v = 1 - e * 2.2 - sl * 9 + (rd < 2500 ? 0.35 : rd < 8000 ? 0.12 : 0)
        - (T < 0.12 ? 0.7 : 0) - (T > 0.6 && m < 0 && rd > 4000 ? 0.45 : 0) + m * 0.4
        + fbm(x / W * 90 + 3.3, y / W * 90 + 8.1, 3, this.S + 64) * 0.7;
      v = Math.max(0, Math.min(1.5, v));
    }
    return (Q[k] = v);
  }
  // grow one patch of `n` cells from (si,sj); prefers good land near its seed, never another settlement's fields
  farmGrow(si, sj, n, c, spread, val) {
    const F = this.farm, O = this._fown, H = new Heap(), seen = new Set(), S = this.S;
    let got = 0;
    const push = (i, j) => {
      if (i < 1 || j < 1 || i >= FG - 1 || j >= FG - 1) return;
      const k = j * FG + i; if (seen.has(k)) return; seen.add(k);
      const q = this.farmSuit(i, j); if (q < 0.12) return;
      const d = Math.hypot(i - si, j - sj);
      H.push(-(q + rnd3(i, j, S + 65) * 0.55 - d / spread), k);
    };
    push(si, sj);
    while (got < n && H.size) {
      const k = H.pop(), i = k % FG, j = (k - i) / FG;
      if (O[k] && O[k] !== c.id + 1) continue;
      const x = (i + 0.5) * FCS, y = (j + 0.5) * FCS;
      if (Math.hypot(x - c.x, y - c.y) < c.R * 0.85) { push(i + 1, j); push(i - 1, j); push(i, j + 1); push(i, j - 1); continue; }
      if (!O[k]) { O[k] = c.id + 1; got++; }
      F[k] = Math.max(F[k], val + Math.floor(rnd3(i, j, S + 66) * 35));
      push(i + 1, j); push(i - 1, j); push(i, j + 1); push(i, j - 1);
    }
    return got;
  }
  // farmland: sized from population, but laid out the way real farmland is – mostly on the best side of town (valleys, river
  // plains), in strips along the roads out of town, and in scattered patches out in the countryside
  genFarm() {
    this._suit = new Float32Array(FG * FG).fill(NaN);
    this._fown = new Int32Array(FG * FG);
    const S = this.S, cellA = FCS * FCS, byCity = new Map();
    for (const rd of this.roads) if (rd.cls <= 2) for (const e of [rd.a, rd.b]) if (e.cells) { let l = byCity.get(e.id); if (!l) byCity.set(e.id, l = []); l.push([rd, e === rd.b]); }
    const order = this.cities.slice().sort((a, b) => b.pop - a.pop);
    for (const c of order) {
      c.farmArea = FARM_M2 * Math.pow(c.pop, FARM_EXP);
      const r = rng(hash3(c.id, 77, S + 67));
      let n = Math.max(1, Math.round(c.farmArea / cellA * 0.8)), done = 0;   // each claimed cell spreads ≈1.25 cells of fields once edges are feathered
      const ci = c.x / FCS - 0.5, cj = c.y / FCS - 0.5, rf = Math.sqrt(c.farmArea / Math.PI) / FCS, R = c.R / FCS;
      const shareRoad = 0.12 + r() * 0.2, shareRemote = n < 4 ? 0 : 0.1 + r() * 0.2;
      // 1) the main lobe(s), on the side(s) with the best land
      const dirs = [];
      for (let q = 0; q < 16; q++) {
        const a = q / 16 * Math.PI * 2; let sc = 0;
        for (let t = R + 1; t < R + 1 + Math.max(3, rf * 1.6); t += 1) sc += this.farmSuit(Math.round(ci + Math.cos(a) * t), Math.round(cj + Math.sin(a) * t));
        dirs.push([sc * (0.75 + r() * 0.5), a]);
      }
      dirs.sort((p, q) => q[0] - p[0]);
      const lobes = c.pop > 400000 && r() < 0.7 ? 2 : 1, mainN = Math.round(n * (1 - shareRoad - shareRemote));
      for (let L = 0; L < lobes && dirs.length; L++) {
        const a = dirs[L === 0 ? 0 : dirs.findIndex(d => Math.abs(Math.atan2(Math.sin(d[1] - dirs[0][1]), Math.cos(d[1] - dirs[0][1]))) > 1.6) ?? 0][1];
        const dd = R + 1 + Math.min(rf * 0.35, 6);
        done += this.farmGrow(Math.round(ci + Math.cos(a) * dd), Math.round(cj + Math.sin(a) * dd), Math.round(mainN / lobes), c, Math.max(2, rf * 0.55), 200);
      }
      // 2) strips along the roads out of town (on and off, one or both sides)
      let roadN = Math.round(n * shareRoad);
      for (const [rd, rev] of (byCity.get(c.id) || []).sort(() => r() - 0.5)) {
        if (roadN <= 0) break;
        const T = rd.trim, m = T.length / 2;
        let on = r() < 0.6, flip = 2000 + r() * 6000, walked = 0;
        for (let q = 1; q < m && roadN > 0 && walked < 45000; q++) {
          const k0 = rev ? m - q : q - 1, k1 = rev ? m - 1 - q : q;
          const ax = T[k0 * 2], ay = T[k0 * 2 + 1], bx = T[k1 * 2], by = T[k1 * 2 + 1], L = Math.hypot(bx - ax, by - ay);
          walked += L; flip -= L;
          if (flip < 0) { on = !on; flip = on ? 3000 + r() * 8000 : 2000 + r() * 7000; }
          if (!on || Math.hypot(bx - c.x, by - c.y) < c.R * 1.1) continue;
          const nx = -(by - ay) / (L || 1), ny = (bx - ax) / (L || 1), side = r() < 0.5 ? [1] : r() < 0.5 ? [-1] : [1, -1];
          for (let st = 0; st < L; st += FCS * 0.8) for (const sd of side) {
            const px = ax + (bx - ax) * st / L + nx * sd * 1300, py = ay + (by - ay) * st / L + ny * sd * 1300;
            const i = Math.floor(px / FCS), j = Math.floor(py / FCS), k = j * FG + i;
            if (i < 1 || j < 1 || i >= FG - 1 || j >= FG - 1 || this._fown[k] || this.farmSuit(i, j) < 0.2) continue;
            this._fown[k] = c.id + 1; this.farm[k] = Math.max(this.farm[k], 190 + Math.floor(r() * 50)); roadN--; done++;
          }
        }
      }
      // 3) scattered patches out in the countryside
      const left = n - done, P = Math.min(6, Math.max(1, Math.round(left / 6)));
      for (let q = 0; q < P && done < n; q++) {
        let best = null, bq = 0.35;
        for (let t = 0; t < 14; t++) {
          const a = r() * Math.PI * 2, d = R + 2 + rf * (0.8 + r() * 2.2) + r() * 8;
          const i = Math.round(ci + Math.cos(a) * d), j = Math.round(cj + Math.sin(a) * d);
          if (i < 1 || j < 1 || i >= FG - 1 || j >= FG - 1 || this._fown[j * FG + i]) continue;
          const v = this.farmSuit(i, j); if (v > bq) { bq = v; best = [i, j]; }
        }
        if (best) done += this.farmGrow(best[0], best[1], Math.ceil((n - done) / (P - q)), c, 1.6, 205);
      }
      if (done < n) done += this.farmGrow(Math.round(ci + Math.cos(dirs[0][1]) * (R + 1)), Math.round(cj + Math.sin(dirs[0][1]) * (R + 1)), n - done, c, Math.max(2, rf), 200);
      c.farmCells = done;
    }
  }
  genVillageFarms() {   // ≈6 ha of fields & pasture per farming household – a few fields on one side of the village, along its road
    for (const p of this.places) if (p.type === 'village') {
      p.farmArea = p.n * 60000;
      const r = rng(p.seed ^ 0x5eed), a = p.ang + (r() < 0.5 ? 1 : -1) * Math.PI / 2 + (r() - 0.5) * 0.8, d = 900 + r() * 900;
      const cells = Math.max(1, Math.round(p.farmArea / (FCS * FCS) * 1.6));
      let i = Math.floor((p.x + Math.cos(a) * d) / FCS), j = Math.floor((p.y + Math.sin(a) * d) / FCS);
      for (let q = 0; q < cells; q++) {
        if (i < 1 || j < 1 || i >= FG - 1 || j >= FG - 1) break;
        const k = j * FG + i;
        if (this.farmSuit(i, j) >= 0.1) this.farm[k] = Math.max(this.farm[k], 150 + Math.min(80, p.n * 2));
        if (r() < 0.5) i += Math.round(Math.cos(p.ang)); else j += Math.round(Math.sin(p.ang)) || 1;
      }
    }
    this._suit = null; this._fown = null;
  }
  // farmsteads of one 3 km farmland region
  farmsteads(ri, rj) {
    const key = ri * 100003 + rj;
    this._farmC = this._farmC || new Map();
    let out = this._farmC.get(key);
    if (out) return out;
    if (this._farmC.size > 30000) this._farmC.clear();
    out = [];
    const FR = 3000, r = rng(hash3(ri, rj, this.S + 7100));
    const n = 3 + Math.floor(r() * 4);   // ≈ one farm per 150–300 ha of farmland
    for (let k = 0; k < n; k++) {
      const x = (ri + 0.12 + r() * 0.76) * FR, y = (rj + 0.12 + r() * 0.76) * FR, ang = r() * Math.PI;
      const kr = r(), nr = r();
      if (out.some(o => Math.hypot(o.x - x, o.y - y) < 420)) continue;   // farms keep their distance
      if (this.landClass(x, y) !== CL.FARM) continue;
      const near = this.citiesInRect(x - 40000, y - 40000, x + 40000, y + 40000);
      if (near.length && this.inCity(x, y, near)) continue;
      if (this.siteAt(x, y) || this.placeAt(x, y) || this.riverDist(x, y) < 70 || this.railDist(x, y) < 40) continue;
      const T = this.temp(x, y, 0.1);
      const kinds = T > 0.55 ? ['crop', 'crop', 'poultry', 'greenhouse', 'orchard', 'processing'] : ['crop', 'crop', 'dairy', 'dairy', 'poultry', 'orchard', 'pigs', 'sheep', 'mushroom', 'processing'];
      let kind = kinds[Math.floor(kr * kinds.length)];
      if (nr > 0.55 && this.riverDist(x, y) < 900) kind = 'fishfarm';     // hatcheries & ponds need running water
      const lang = this.countries[this.countryAt(x, y)].lang, rr = rng(hash3(ri, rj, k + 7));
      const nm = cap(makeWord(lang, rr, nr < 0.6 ? 1 : 2)) + { crop: ' Farm', dairy: ' Dairy Farm', poultry: ' Poultry Farm', greenhouse: ' Greenhouses', orchard: ' Orchards', pigs: ' Farm',
        sheep: ' Sheep Farm', mushroom: ' Mushroom Farm', fishfarm: ' Fish Farm', processing: ' Agri-Processing' }[kind];
      out.push({ x, y, ang, ca: Math.cos(ang), sa: Math.sin(ang), kind, name: nm, seed: hash3(ri, rj, k + this.S), T, lay: null, track: undefined });
    }
    this._farmC.set(key, out);
    return out;
  }
  farmLayout(f) {
    if (f.lay) return f.lay;
    const r = rng(f.seed), B = [], silos = [], ponds = [];
    B.push([-40, -30, -26, -18, r() < 0.5 ? 2 : 1, 'Farmhouse', 'h']);
    B.push([-12, -30, 22, -8, 1, f.kind === 'dairy' || f.kind === 'sheep' ? 'Hay barn (hayloft)' : 'Barn', 'f']);
    if (f.kind === 'dairy') { B.push([-38, 2, 38, 13, 1, 'Cattle shed', 'f'], [-38, 18, 10, 29, 1, 'Cattle shed', 'f'], [14, 18, 38, 29, 1, 'Milking parlour', 'f']); silos.push([30, -20, 4.5]); }
    else if (f.kind === 'poultry') { for (let q = 0; q < 3; q++) B.push([-40, 2 + q * 11, 40, 9 + q * 11, 1, 'Poultry house', 'f']); B.push([28, -30, 38, -22, 1, 'Chicken coop', 'f']); }
    else if (f.kind === 'pigs') B.push([-36, 4, 36, 16, 1, 'Pigsty', 'f'], [-36, 20, 10, 30, 1, 'Pigsty', 'f']);
    else if (f.kind === 'greenhouse') B.push([-40, 0, 40, 36, 1, 'Greenhouse', 'g'], [-40, 40, 40, 70, 1, 'Greenhouse', 'g']);
    else if (f.kind === 'orchard') B.push([-6, 2, 20, 18, 1, 'Packing shed', 'f'], [24, 2, 40, 18, 1, 'Cold store', 'f']);
    else if (f.kind === 'sheep') B.push([-36, 4, 20, 18, 1, 'Sheepfold', 'f'], [24, 4, 40, 18, 1, 'Shearing shed', 'f']);
    else if (f.kind === 'mushroom') for (let q = 0; q < 3; q++) B.push([-40, 2 + q * 10, 30, 9 + q * 10, 1, 'Mushroom growing house', 'f']);
    else if (f.kind === 'fishfarm') { B.push([-36, 2, -6, 18, 1, 'Fish hatchery', 'f']); for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) ponds.push([0 + a * 26, 2 + b * 24, 22 + a * 26, 22 + b * 24]); }
    else if (f.kind === 'processing') { B.push([-40, 2, 20, 30, 1, 'Agricultural processing facility', 'f'], [24, 2, 40, 30, 1, 'Agricultural warehouse', 'f']); silos.push([34, -24, 5], [34, -11, 5]); }
    else { B.push([-10, 2, 26, 20, 1, 'Farm equipment shed', 'f']); silos.push([34, -24, 5], [34, -11, 5]); if (r() < 0.5) silos.push([34, 2, 5]); if (r() < 0.4) B.push([-40, 4, -14, 20, 1, 'Grain store', 'f']); }
    f.lay = { B, silos, ponds, yard: [-46, -36, f.kind === 'fishfarm' ? 58 : 46, f.kind === 'greenhouse' ? 74 : f.kind === 'fishfarm' ? 52 : 34] };
    return f.lay;
  }
  // farm track from the farmyard to the nearest road
  farmTrack(f) {
    if (f.track !== undefined) return f.track;
    let best = null, bd = 2500;
    for (const rd of this.roadsInRect(f.x - 2500, f.y - 2500, f.x + 2500, f.y + 2500)) {
      if (rd.cls > 2) continue;
      const P = rd.trim;
      for (let i = 0; i + 3 < P.length; i += 2) {
        const ax = P[i], ay = P[i + 1], vx = P[i + 2] - ax, vy = P[i + 3] - ay, L = vx * vx + vy * vy;
        const u = L ? clamp(((f.x - ax) * vx + (f.y - ay) * vy) / L, 0, 1) : 0;
        const px = ax + vx * u, py = ay + vy * u, d = Math.hypot(px - f.x, py - f.y);
        if (d < bd) { bd = d; best = [f.x, f.y, px, py]; }
      }
    }
    if (!best) for (const p of this.placesInRect(f.x - 2500, f.y - 2500, f.x + 2500, f.y + 2500))
      if (p.type === 'village') { const d = Math.hypot(p.x - f.x, p.y - f.y); if (d < bd) { bd = d; best = [f.x, f.y, p.x, p.y]; } }
    if (best) {
      const a = rng(hash3(Math.floor(f.x / 3000), Math.floor(f.y / 3000), this.S + 700))() * Math.PI, cs = Math.cos(a), sn = Math.sin(a);
      const dx = best[2] - f.x, dy = best[3] - f.y, du = dx * cs + dy * sn;
      best = [f.x, f.y, f.x + du * cs, f.y + du * sn, best[2], best[3]];
      const legs = [[best[0], best[1], best[2], best[3]], [best[2], best[3], best[4], best[5]]];
      check: for (let t = 0.1; t < 1; t += 0.1) for (const [ax, ay, bx, by] of legs) {
        const x = ax + (bx - ax) * t, y = ay + (by - ay) * t;
        if (this.siteAt(x, y) || this.riverDist(x, y) < 5 || this.elev(x, y, 12) <= 0.002) { best = null; break check; }
      }
      if (best) { const nc = this.citiesInRect(best[2] - 40000, best[3] - 40000, best[2] + 40000, best[3] + 40000); if (nc.length && this.inCity(best[2], best[3], nc)) best = null; }
    }
    f.track = best;
    return best;
  }
}
