// Countryside places: villages, coast, nature reserves, mountains.
// Mixed into World (see ../World.js): `this` is the World instance.

import { brandOf, layoutAuto, placeAuto } from './vehicles.js';
import { RCS, RG, W } from '../config.js';
import { cap, cityName, makeWord } from '../names.js';
import { CL, TREE_CL } from '../catalog/landcover.js';
import { hash3, rng } from '../util/hash.js';
import { noise2 } from '../util/noise.js';

export class CountrysideMixin {
  // -------------------------------------------------------- countryside: villages, coast, nature reserves, mountains
  genPlaces() {
    const S = this.S, P = this.places = [], grid = new Map(), GC = 8000;
    const add = p => {
      p.id = P.length; p.ang = p.ang || 0; p.ca = Math.cos(p.ang); p.sa = Math.sin(p.ang);
      p.seed = hash3(Math.round(p.x), Math.round(p.y), S + 3131); p.lay = null;
      P.push(p);
      const key = Math.floor(p.x / GC) + Math.floor(p.y / GC) * 4096;
      let b = grid.get(key); if (!b) grid.set(key, b = []); b.push(p);
      return p;
    };
    const crowded = (x, y, d) => {
      const i = Math.floor(x / GC), j = Math.floor(y / GC), R = Math.ceil(d / GC);
      for (let dj = -R; dj <= R; dj++) for (let di = -R; di <= R; di++) {
        const b = grid.get(i + di + (j + dj) * 4096);
        if (b) for (const p of b) if (p.type !== 'grounds' && p.type !== 'reserve' && Math.hypot(p.x - x, p.y - y) < d) return true;
      }
      return false;
    };
    const clear = (x, y, m) => {
      for (const c of this.citiesInRect(x - 40000, y - 40000, x + 40000, y + 40000)) if (Math.hypot(c.x - x, c.y - y) < (c.ext || c.R * 1.35) + m) return false;
      for (const s of this.sites) if (Math.abs(s.x - x) < s.rad + m + 400 && Math.abs(s.y - y) < s.rad + m + 400) return false;
      return true;
    };
    const nearestCity = (x, y, maxD) => {
      let best = null, bd = maxD;
      for (const c of this.citiesInRect(x - maxD, y - maxD, x + maxD, y + maxD)) { const d = Math.hypot(c.x - x, c.y - y) - c.R; if (d < bd) { bd = d; best = c; } }
      return best;
    };
    const langAt = (x, y) => this.countries[this.countryAt(x, y)].lang;
    const pseudo = (p, x, y) => ({ id: 2e6 + p.id, x: x === undefined ? p.x : x, y: y === undefined ? p.y : y, R: 0, name: p.name });

    // 1) villages along regional/local roads, service areas on motorways
    for (const rd of this.roads.slice()) {
      if (rd.cls >= 3) continue;
      const r = rng(hash3(rd.a.id % 1e7, rd.b.id % 1e7, S + 4401 + (rd.alt ? 1 : 0)));
      const T = rd.trim, nT = T.length / 2;
      let acc = rd.cls === 0 ? 20000 + r() * 15000 : 2500 + r() * 6000, walked = 0;
      for (let k = 0; k < nT - 1; k++) {
        const ax = T[k * 2], ay = T[k * 2 + 1], bx = T[k * 2 + 2], by = T[k * 2 + 3], L = Math.hypot(bx - ax, by - ay);
        while (acc <= walked + L) {
          const t = (acc - walked) / L, x = ax + (bx - ax) * t, y = ay + (by - ay) * t, ang = Math.atan2(by - ay, bx - ax);
          acc += rd.cls === 0 ? 35000 + r() * 25000 : 5000 + r() * 9000;
          if (rd.trimTun[k] || rd.trimTun[k + 1]) continue;
          const e = this.elev(x, y, 10);
          if (e < 0.006 || e > 0.42 || this.riverDist(x, y) < 90) continue;
          if (rd.cls === 0) {
            if (r() < 0.8 && clear(x, y, 1500) && !crowded(x, y, 9000))
              add({ type: 'rest', x, y, ang, road: rd.id, name: cap(makeWord(langAt(x, y), r, 2)) + ' Services', rad: 200 });
            else if (r() < 0.6 && clear(x, y, 1200) && !crowded(x, y, 6000))
              add({ type: 'toll', x, y, ang, road: rd.id, name: cap(makeWord(langAt(x, y), r, 2)) + ' Toll Plaza', rad: 140 });
            continue;
          }
          if (!clear(x, y, 1500) || crowded(x, y, 4500)) continue;
          const n = 8 + Math.floor(r() * r() * 50);
          add({ type: 'village', x, y, ang, n, road: rd.id, rw: Math.max([17, 11, 6.5][rd.cls], this.roadHalf(rd) + 2.5), name: cityName(langAt(x, y), r), rad: n * 5 + 200 });
        }
        walked += L;
      }
    }
    // 2) the coast: public beaches near towns, resorts, fishing villages, lighthouses, fishing grounds
    const E = this.gridE, N = RG, cs = RCS;
    for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) {
      const k = j * N + i;
      if (E[k] <= 0) continue;
      let wd = null;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (E[k + di + dj * N] <= 0) { wd = [di, dj]; break; }
      if (!wd) continue;
      const r = rng(hash3(i, j, S + 5150));
      if (r() > 0.45) continue;
      let x = (i + 0.5) * cs + (r() - 0.5) * cs * 0.7 * Math.abs(wd[1]), y = (j + 0.5) * cs + (r() - 0.5) * cs * 0.7 * Math.abs(wd[0]);
      if (crowded(x, y, 5000)) continue;
      let ok = false, lx = x, ly = y;
      for (let s = 0; s < 110; s++) {             // coarse march to the water...
        if (this.elev(x, y, 9) <= 0.006) { ok = true; break; }
        x += wd[0] * 200; y += wd[1] * 200;
      }
      if (!ok) continue;
      ok = false; x -= wd[0] * 500; y -= wd[1] * 500; lx = x; ly = y;
      for (let s = 0; s < 60; s++) {              // ...then find the exact shoreline
        if (this.elev(x, y, 16) <= 0.0005) { ok = true; break; }
        lx = x; ly = y; x += wd[0] * 20; y += wd[1] * 20;
      }
      if (!ok) continue;
      const g = 150;
      let nx = -(this.elev(lx + g, ly, 16) - this.elev(lx - g, ly, 16)), ny = -(this.elev(lx, ly + g, 16) - this.elev(lx, ly - g, 16));
      let nl = Math.hypot(nx, ny); if (nl < 1e-7) { nx = wd[0]; ny = wd[1]; nl = 1; }
      nx /= nl; ny /= nl;
      if (this.elev(lx + nx * 120, ly + ny * 120, 16) > 0 || this.elev(lx + nx * 250, ly + ny * 250, 16) > 0 || this.elev(lx - nx * 300, ly - ny * 300, 16) <= 0.002) continue;
      if (crowded(lx, ly, 7000) || !clear(lx, ly, 300)) continue;
      const c = nearestCity(lx, ly, 60000);
      const dc = c ? Math.hypot(c.x - lx, c.y - ly) - c.R : 1e9;
      const Tm = this.temp(lx, ly, 0.02), rv = r();
      const flat = this.elev(lx - nx * 300, ly - ny * 300, 12) < 0.035;
      let type = null;
      if (!flat) type = rv < 0.4 ? 'lighthouse' : null;
      else if (dc < 25000) type = Tm > 0.3 && rv < 0.5 ? 'resort' : 'beach';
      else type = rv < 0.55 ? 'fishing' : rv < 0.75 ? (Tm > 0.3 ? 'resort' : 'fishing') : rv < 0.87 ? 'lighthouse' : null;
      if (!type) continue;
      const lang = langAt(lx, ly), word = cap(makeWord(lang, r, r() < 0.5 ? 1 : 2));
      const name = type === 'beach' ? word + ' Beach' : type === 'resort' ? word + [' Bay', ' Sands', '-on-Sea', ' Cove'][Math.floor(r() * 4)]
        : type === 'fishing' ? cityName(lang, r) : word + ' Lighthouse';
      const anchor = { resort: 125, beach: 95, fishing: 135, lighthouse: 60 }[type];
      const p = { type, x: lx, y: ly, ang: Math.atan2(ny, nx) - Math.PI / 2, nx, ny, name, rad: { resort: 1000, beach: 600, fishing: 450, lighthouse: 120 }[type],
        temp: Tm, farm: r() < 0.4, built: 1820 + Math.floor(r() * 110) };
      p.id = P.length;
      if (!c) { if (type !== 'lighthouse') continue; }
      else {
        const rd = this.addRoad(c, pseudo(p, lx - nx * anchor, ly - ny * anchor), type === 'lighthouse' ? 3 : 2, false);
        if (!rd && type !== 'lighthouse') continue;
      }
      add(p);
      if (type === 'fishing') {
        const gx = lx + nx * 7000, gy = ly + ny * 7000;
        if (this.elev(gx, gy, 9) < -0.01 && this.elev(lx + nx * 3500, ly + ny * 3500, 9) < 0 && this.elev(lx + nx * 11000, ly + ny * 11000, 9) < 0)
          add({ type: 'grounds', x: gx, y: gy, ang: p.ang, rad: 3000 + r() * 2500, village: p.id, name: cap(makeWord(lang, r, 2)) + ' Fishing Grounds' });
      }
    }
    // 3) national parks & wildlife reserves, with a visitor centre, lodge, campsite and viewpoint
    const RN = 18, rcs = W / RN;
    const RES = {
      [CL.FOREST]: [[' National Park', ' Nature Reserve', ' Forest Reserve'], ['red deer', 'wild boar', 'wolf', 'lynx', 'brown bear', 'fox', 'owls', 'woodpeckers']],
      [CL.TAIGA]: [[' National Park', ' Wilderness Area'], ['moose', 'reindeer', 'wolf', 'brown bear', 'wolverine', 'lynx', 'capercaillie']],
      [CL.JUNGLE]: [[' Rainforest Reserve', ' National Park'], ['tiger', 'orangutan', 'tapir', 'hornbills', 'gibbons', 'king cobra', 'elephants']],
      [CL.SAVANNA]: [[' Game Reserve', ' Wildlife Reserve', ' National Park'], ['elephant', 'lion', 'giraffe', 'zebra', 'wildebeest', 'cheetah', 'rhino', 'hyena']],
      [CL.GRASS]: [[' Wildlife Reserve', ' Nature Reserve'], ['bison', 'wild horses', 'deer', 'hares', 'eagles', 'foxes', 'cranes']],
      [CL.MARSH]: [[' Wetland Sanctuary', ' Bird Sanctuary'], ['flamingos', 'herons', 'otters', 'crocodiles', 'storks', 'pelicans', 'frogs']],
      [CL.TUNDRA]: [[' Wilderness Area', ' National Park'], ['reindeer', 'arctic fox', 'musk ox', 'snowy owl', 'lemmings', 'ptarmigan']],
      [CL.DESERT]: [[' Desert Reserve'], ['oryx', 'fennec fox', 'camels', 'gazelles', 'scorpions', 'falcons']],
    };
    for (let j = 0; j < RN; j++) for (let i = 0; i < RN; i++) {
      const r = rng(hash3(i, j, S + 6060));
      if (r() > 0.6) continue;
      const x = (i + 0.25 + r() * 0.5) * rcs, y = (j + 0.25 + r() * 0.5) * rcs;
      const e = this.elev(x, y, 9);
      if (e < 0.01 || e > 0.5) continue;
      const cl = this.landClass(x, y), info = RES[cl];
      if (!info || this.farmP(x, y) > 0.05) continue;
      const rad = 6000 + r() * 9000;
      if (!clear(x, y, rad + 2000)) continue;
      const lang = langAt(x, y);
      const animals = info[1].slice().sort(() => r() - 0.5).slice(0, 4 + Math.floor(r() * 2));
      const res = add({ type: 'reserve', x, y, rad, cls: cl, animals, est: 1890 + Math.floor(r() * 120),
        name: cap(makeWord(lang, r, r() < 0.5 ? 1 : 2)) + info[0][Math.floor(r() * info[0].length)] });
      const c = nearestCity(x, y, 150000);
      const da = c ? Math.atan2(c.y - y, c.x - x) : r() * 6.28;
      const vx = x + Math.cos(da) * rad * 0.82, vy = y + Math.sin(da) * rad * 0.82;
      if (this.elev(vx, vy, 12) < 0.004) continue;
      const vc = add({ type: 'visitor', x: vx, y: vy, ang: da, parent: res.id, name: res.name + ' Visitor Centre', rad: 150 });
      res.visitor = vc.id;
      if (c) this.addRoad(c, pseudo(vc), 2, false);
      const inner = [['lodge', 0.45], ['camp', 0.6], ['viewpoint', 0.7]];
      if (TREE_CL.includes(cl)) inner.push(['lookout', 0.55]);
      for (const [t, f] of inner) {
        let px = 0, py = 0, best = -1;
        for (let q = 0; q < (t === 'viewpoint' ? 7 : 1); q++) {
          const a = r() * Math.PI * 2, d = rad * f * (0.6 + r() * 0.4);
          const qx = x + Math.cos(a) * d, qy = y + Math.sin(a) * d, qe = this.elev(qx, qy, 12);
          if (qe > 0.004 && qe > best) { best = qe; px = qx; py = qy; }
        }
        if (best < 0) continue;
        const w2 = cap(makeWord(lang, r, 2));
        const nm = t === 'lodge' ? w2 + (cl === CL.SAVANNA ? ' Safari Lodge' : ' Lodge') : t === 'camp' ? w2 + ' Campsite' : t === 'lookout' ? w2 + ' Fire Lookout' : w2 + ' Viewpoint';
        const pl = add({ type: t, x: px, y: py, ang: r() * 6.28, parent: res.id, name: nm, rad: t === 'viewpoint' ? 60 : 120 });
        this.addRoad(pseudo(vc), pseudo(pl), 3, false);
      }
    }
    // 4) mountains: hiking trail from the nearest village to a hut, then on to the summit; named passes
    for (const pk of this.nature) {
      if (pk.type !== 'peak') continue;
      const r = rng(hash3(Math.round(pk.x), Math.round(pk.y), S + 7070));
      let hx = 0, hy = 0, he = 9;
      for (let q = 0; q < 8; q++) {
        const a = q / 8 * Math.PI * 2, qx = pk.x + Math.cos(a) * 2500, qy = pk.y + Math.sin(a) * 2500, qe = this.elev(qx, qy, 10);
        if (qe > 0.05 && qe < he) { he = qe; hx = qx; hy = qy; }
      }
      if (he > 1) continue;
      let src = null, sd = 30000;
      for (const p of P) if (p.type === 'village') { const d = Math.hypot(p.x - hx, p.y - hy); if (d < sd) { sd = d; src = pseudo(p); } }
      const c = nearestCity(hx, hy, 25000);
      if (c && Math.hypot(c.x - hx, c.y - hy) - c.R < sd) src = c;
      const hut = add({ type: 'hut', x: hx, y: hy, ang: r() * 6.28, name: pk.name.replace('Mount ', '') + ' Mountain Hut', h: Math.round(he * 5200 / 10) * 10, rad: 60 });
      const vp = add({ type: 'viewpoint', x: pk.x, y: pk.y, ang: 0, name: pk.name + ' Summit', h: pk.h, summit: true, rad: 40 });
      if (src) this.addRoad(src, pseudo(hut), 4, true);
      this.addRoad(pseudo(hut), pseudo(vp), 4, true);
    }
    // 5) hotels for tourists out in the country, each with its own access road to the nearest main road
    const mainRoads = this.roads.filter(rd => rd.cls === 1 || rd.cls === 2);
    const nearRoad = (x, y, maxD, skip) => {
      let best = null, bd = maxD;
      for (const rd of mainRoads) {
        if (rd === skip || x < rd.x0 - maxD || x > rd.x1 + maxD || y < rd.y0 - maxD || y > rd.y1 + maxD) continue;
        const T = rd.trim;
        for (let k = 2; k + 5 < T.length; k += 2) {
          if (rd.trimTun[k / 2] || rd.trimTun[k / 2 + 1]) continue;
          const ax = T[k], ay = T[k + 1], vx = T[k + 2] - ax, vy = T[k + 3] - ay, L = vx * vx + vy * vy;
          const u = L ? Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / L)) : 0, px = ax + vx * u, py = ay + vy * u, d = Math.hypot(x - px, y - py);
          if (d < bd) { bd = d; best = { rd, x: px, y: py, d, ang: Math.atan2(vy, vx) }; }
        }
      }
      return best;
    };
    let jn = 0;
    const junction = (j, nm) => ({ id: 3e6 + jn++, x: j.x, y: j.y, R: 0, name: nm || `junction with ${j.rd.ref}`, on: j.rd });
    const HOTEL = {
      forest: [[' Forest Hotel', ' Woodland Retreat', ' Lakeside Lodge Hotel', ' Eco-Resort'], 'forest retreat'],
      mountain: [[' Mountain Hotel', ' Alpine Inn', ' Spa & Mountain Resort', ' Panorama Hotel'], 'mountain hotel'],
      roadside: [[' Motel', ' Roadside Inn', ' Travel Lodge', ' Coaching Inn'], 'roadside motel'],
      country: [[' Country House Hotel', ' Manor Hotel', ' Golf & Country Hotel', ' Vineyard Hotel'], 'country hotel'],
    };
    const HG = 24, hcs = W / HG;
    for (let j = 0; j < HG * 3; j++) for (let i = 0; i < HG * 3; i++) {
      const r = rng(hash3(i, j, S + 8181));
      if (r() > 0.75) continue;
      const x = (i + 0.2 + r() * 0.6) * hcs / 3, y = (j + 0.2 + r() * 0.6) * hcs / 3, e = this.elev(x, y, 10);
      if (e < 0.012 || e > 0.5 || this.riverDist(x, y) < 150) continue;
      if (!clear(x, y, 2000) || crowded(x, y, 3000)) continue;
      const cl = this.landClass(x, y), fp = this.farmP(x, y);
      const kind = e > 0.26 ? 'mountain' : TREE_CL.includes(cl) ? 'forest' : fp > 0.12 && r() < 0.6 ? 'country' : r() < 0.75 ? 'roadside' : null;
      if (!kind) continue;
      let px = x, py = y, jr;
      if (kind === 'roadside') {                          // right beside the road, a short slip road in
        jr = nearRoad(x, y, 12000); if (!jr) continue;
        const side = r() < 0.5 ? 1 : -1;
        px = jr.x - Math.sin(jr.ang) * 140 * side; py = jr.y + Math.cos(jr.ang) * 140 * side;
        if (this.elev(px, py, 12) < 0.006 || this.riverDist(px, py) < 120 || !clear(px, py, 800) || crowded(px, py, 2500)) continue;
      } else {
        jr = nearRoad(x, y, kind === 'mountain' ? 14000 : 9000);
        if (!jr || jr.d < 700) continue;                  // genuinely out in the country, at the end of its own lane
      }
      const name = cap(makeWord(langAt(px, py), r, r() < 0.6 ? 1 : 2)) + HOTEL[kind][0][Math.floor(r() * 4)];
      // the front (car park, +v side of the layout) faces the road; the access road ends at the car park
      const fx = jr.x - px, fy = jr.y - py, fl = Math.hypot(fx, fy) || 1;
      const h = add({ type: 'hotel', kind, x: px, y: py, ang: Math.atan2(-fx, fy), name, rad: 160,
        rooms: { forest: 30, mountain: 60, roadside: 24, country: 40 }[kind] + Math.floor(r() * 60), stars: kind === 'roadside' ? 2 : 3 + Math.floor(r() * 3) });
      const reach = { roadside: 24, mountain: 50, forest: 94, country: 54 }[kind];
      const rd = this.addRoad(junction(jr), pseudo(h, px + fx / fl * reach, py + fy / fl * reach), kind === 'roadside' || jr.d < 4000 ? 2 : r() < 0.4 ? 3 : 2, true);
      if (rd) { rd.access = h.name; h.road = jr.rd.id; }
    }
    // 6) back roads: quiet lanes linking one road to another (short cuts, the alternative way round)
    const BG = 40, bcs = W / BG;
    for (let j = 0; j < BG; j++) for (let i = 0; i < BG; i++) {
      const r = rng(hash3(i, j, S + 8282));
      for (let q = 0; q < 5; q++) {
        if (r() > 0.6) continue;
        const x = (i + r()) * bcs, y = (j + r()) * bcs;
        if (this.elev(x, y, 9) < 0.01 || !clear(x, y, 3000)) continue;
        const A = nearRoad(x, y, 20000); if (!A) continue;
        const Bj = nearRoad(x + (x - A.x) * 0.2, y + (y - A.y) * 0.2, 26000, A.rd); if (!Bj) continue;
        const L = Math.hypot(Bj.x - A.x, Bj.y - A.y);
        if (L < 4000 || L > 45000) continue;
        // not parallel to either road and not through a town or across water
        let ok = true;
        for (let t = 0.1; t < 0.95 && ok; t += 0.1) {
          const sx = A.x + (Bj.x - A.x) * t, sy = A.y + (Bj.y - A.y) * t;
          if (this.elev(sx, sy, 9) < 0.004 || !clear(sx, sy, 600)) ok = false;
        }
        if (!ok) continue;
        const lang = langAt(x, y), wd = cap(makeWord(lang, r, 2));
        const lonely = L > 25000, rd = this.addRoad(junction(A), junction(Bj), lonely ? (r() < 0.5 ? 2 : 3) : r() < 0.7 ? 2 : 3, false);
        if (rd) { rd.back = true; rd.lonely = lonely; rd.name = wd + (lonely ? [' Highland Road', ' Desert Road', ' Moor Road', ' Long Road'][Math.floor(r() * 4)] : [' Lane', ' Back Road', ' Old Way', ' Cut', ' Road'][Math.floor(r() * 5)]); }
      }
    }
    for (const ps of this._passes) {
      if (crowded(ps.x, ps.y, 6000)) continue;
      const r = rng(hash3(Math.round(ps.x), Math.round(ps.y), S + 7171));
      add({ type: 'pass', x: ps.x, y: ps.y, h: Math.round(ps.e * 5200 / 10) * 10, name: cap(makeWord(langAt(ps.x, ps.y), r, 2)) + ' Pass', rad: 50 });
    }
  }
  indexPlaces() {
    const PB = 16384;
    this.placeBuckets = new Map();
    for (const p of this.places) {
      const R = p.type === 'reserve' ? p.rad * 1.15 : p.type === 'grounds' ? p.rad * 1.1 : p.rad + 300;
      for (let j = Math.floor((p.y - R) / PB); j <= Math.floor((p.y + R) / PB); j++)
        for (let i = Math.floor((p.x - R) / PB); i <= Math.floor((p.x + R) / PB); i++) {
          const k = i + j * 4096;
          let b = this.placeBuckets.get(k); if (!b) this.placeBuckets.set(k, b = []); b.push(p);
        }
    }
  }
  // every place in the rectangle: the countryside's own, and once the world is built the hinterland's too (parts/hinterland.js)
  placesInRect(x0, y0, x1, y1) {
    const base = this.basePlacesInRect(x0, y0, x1, y1);
    return this._hinterReady ? base.concat(this.hinterInRect(x0, y0, x1, y1)) : base;
  }
  basePlacesInRect(x0, y0, x1, y1) {
    const PB = 16384, set = new Set();
    for (let j = Math.floor(y0 / PB); j <= Math.floor(y1 / PB); j++)
      for (let i = Math.floor(x0 / PB); i <= Math.floor(x1 / PB); i++) {
        const b = this.placeBuckets.get(i + j * 4096);
        if (b) for (const p of b) set.add(p);
      }
    return [...set];
  }
  reserveR(p, th) { return p.rad * (0.8 + 0.32 * noise2(Math.cos(th) * 1.4 + p.id * 3.1, Math.sin(th) * 1.4, this.S + 77)); }
  reserveAt(x, y) {
    for (const p of this.basePlacesInRect(x, y, x, y)) {
      if (p.type !== 'reserve') continue;
      const d = Math.hypot(x - p.x, y - p.y);
      if (d < this.reserveR(p, Math.atan2(y - p.y, x - p.x))) return p;
    }
    return null;
  }
  groundsAt(x, y) {
    for (const p of this.basePlacesInRect(x, y, x, y)) {
      if (p.type !== 'grounds') continue;
      const dx = x - p.x, dy = y - p.y, u = dx * p.ca + dy * p.sa, v = -dx * p.sa + dy * p.ca;
      if ((u / p.rad) ** 2 + (v / (p.rad * 0.6)) ** 2 < 1) return p;
    }
    return null;
  }
  toPlace(p, x, y, out) { const dx = x - p.x, dy = y - p.y; out[0] = dx * p.ca + dy * p.sa; out[1] = -dx * p.sa + dy * p.ca; return out; }
  // the small place (village, beach, farm...) whose grounds contain (x,y)
  placeAt(x, y) {
    const q = [0, 0];
    for (const p of this.placesInRect(x, y, x, y)) {
      if (p.type === 'reserve' || p.type === 'grounds' || p.type === 'pass') continue;
      const L = this.placeLayout(p), e = L.ext;
      this.toPlace(p, x, y, q);
      if (q[0] >= e[0] && q[0] <= e[2] && q[1] >= e[1] && q[1] <= e[3]) return p;
    }
    return null;
  }
  // buildings & grounds of a small place, in its local frame (u, v): [u0,v0,u1,v1,floors,use,group]
  placeLayout(p) {
    if (p.lay) return p.lay;
    if (p.type === 'hl') return this.hinterLayout(p);
    const r = rng(p.seed), B = [], X = { lanes: [], lots: [], sand: [], paved: [], umbrellas: [], boats: [], pier: [], racks: [], cages: [], tents: [], round: [], green: [] };
    let ext;
    const lang = this.countries[this.countryAt(p.x, p.y)].lang, word = () => cap(makeWord(lang, r, r() < 0.6 ? 1 : 2));
    if (p.type === 'village') {
      const L = Math.max(140, p.n * 8);
      for (const side of [-1, 1]) for (let u = -L / 2; u < L / 2; u += 14 + r() * 12) {
        if (Math.abs(u + 5) < 26 || r() < 0.18) continue;
        const w = 8 + r() * 5, d = 8 + r() * 4, sb = p.rw + 5 + r() * 7, v0 = side > 0 ? sb : -sb - d;
        B.push([u, v0, u + w, v0 + d, r() < 0.35 ? 2 : 1, 'House', 'h']);
        if (r() < 0.5) X.green.push([u - 3, side > 0 ? v0 + d : v0 - 18, u + w + 3, side > 0 ? v0 + d + 18 : v0]);
      }
      const o = p.rw - 6;
      X.paved.push([-22, 9 + o, 22, 46 + o]);
      B.push([-9, 24 + o, 9, 44 + o, 2, ['Village church', 'Village mosque', 'Village temple'][Math.floor(r() * 3)], 'c']);
      B.push([-20, -26 - o, -2, -12 - o, 1, `${word()} Village Shop`, 's']);
      B.push([4, -26 - o, 20, -13 - o, 1, r() < 0.5 ? `${word()} Tea House` : `${word()} Pub`, 's']);
      if (p.n > 20) B.push([L * 0.22, -52 - o, L * 0.22 + 34, -24 - o, 2, 'Village school', 'c']);
      if (p.n > 30) B.push([-L * 0.3, -50 - o, -L * 0.3 + 18, -30 - o, 1, 'Health post', 'c']);
      let ve = 60;
      if (p.n > 26) {
        const lu = -L * 0.18; X.lanes.push([lu, 0, lu, 170]); ve = 180;
        for (let v = 22 + o; v < 160; v += 15 + r() * 6) for (const s2 of [-1, 1]) if (r() < 0.8) {
          const u0 = s2 > 0 ? lu + 10 : lu - 10 - 9;
          B.push([u0, v, u0 + 9, v + 9, r() < 0.3 ? 2 : 1, 'House', 'h']);
        }
      }
      ext = [-L / 2 - 10, -60, L / 2 + 10, ve];
    } else if (p.type === 'rest') {
      X.lanes.push([-90, 0, -55, 28], [140, 0, 105, 28]);
      X.fill = [...(X.fill || []), [-55, 28, 110, 76, '#d3d0cb']]; X.lots.push([-55, 76, 110, 104]);
      X.auto = placeAuto(layoutAuto('fuel', 48, 42, r), -22, 31, 0, brandOf(this.countryAt(p.x, p.y), Math.round(p.x)));
      for (const b of X.auto.buildings) B.push([...b.slice(0, 4), 1, 'Fuel station', 'i']);
      B.push([15, 36, 62, 62, 1, `${word()} Café, shop & toilets`, 's']);
      if (r() < 0.5) B.push([70, 36, 104, 58, 2, `${word()} Motel`, 't']);
      X.round.push([66, 46, 2.6, '#d6e8c8']);
      ext = [-90, 0, 140, 105];
    } else if (p.type === 'beach' || p.type === 'resort') {
      const res = p.type === 'resort', L = res ? 1000 + r() * 600 : 420 + r() * 420, A = res ? 125 : 95;
      X.sand.push([-L / 2, -46, L / 2, 8]);
      X.paved.push([-L / 2, -58, L / 2, -46]);
      for (let v = -40; v < -8; v += 7) for (let u = -L / 2 + 10; u < L / 2 - 10; u += 9) if (r() < (res ? 0.65 : 0.4)) X.umbrellas.push([u + r() * 3, v, Math.floor(r() * 5)]);
      for (let u = -L / 2 + 60; u < L / 2; u += 180) B.push([u, -7, u + 3, -4, 1, 'Lifeguard tower', 'c']);
      X.lots.push([-45, -A - 38, 45, -A + 22]);
      X.lanes.push([0, -A - 40, 0, -60]);
      for (let u = -L / 2 + 40; u < L / 2 - 20; u += 110 + r() * 60) if (Math.abs(u) > 55) B.push([u, -72, u + 12, -61, 1, `${word()} ${['Beach Café', 'Ice Cream', 'Surf Shop', 'Seafood Grill', 'Beach Bar'][Math.floor(r() * 5)]}`, 's']);
      B.push([55, -76, 70, -64, 1, 'Toilets & showers', 'c']);
      if (res) {
        for (let u = -L / 2 + 20; u < L / 2 - 40; u += 50 + r() * 25) {
          if (Math.abs(u + 20) < 70) continue;
          B.push([u, -128, u + 34 + r() * 10, -84, 4 + Math.floor(r() * 9), `Hotel ${word()}`, 't']);
          if (r() < 0.6) X.round.push([u + 18, -150, 7, '#8fc7ea']);   // pool
        }
        for (let u = -L / 2 + 30; u < L / 2 - 30; u += 30 + r() * 20) if (r() < 0.6 && Math.abs(u) > 60)
          B.push([u, -205, u + 16, -180, 1 + Math.floor(r() * 3), r() < 0.5 ? `${word()} Restaurant` : 'Holiday apartments', r() < 0.5 ? 's' : 't']);
        X.lanes.push([-L / 2 + 10, -165, L / 2 - 10, -165]);
      }
      ext = [-L / 2, res ? -220 : -140, L / 2, 10];
    } else if (p.type === 'fishing') {
      X.pier.push([-3, -6, 3, 120], [-3, 100, 30, 106]);
      for (let q = 0; q < 6 + Math.floor(r() * 6); q++) X.boats.push([(r() < 0.5 ? -1 : 1) * (9 + r() * 22), 20 + r() * 85, 9 + r() * 8, Math.PI / 2 + (r() - 0.5) * 0.4]);
      for (let u = -110; u < 110; u += 14 + r() * 10) if (r() < 0.55) X.boats.push([u, -2 - r() * 4, 6 + r() * 3, (r() - 0.5) * 0.6 + Math.PI / 2]);
      X.paved.push([-35, -48, 35, -8]);
      B.push([-20, -44, 20, -20, 1, 'Fish market & auction hall', 's'], [32, -40, 62, -14, 1, 'Boat repair shed', 'i'], [-68, -46, -42, -22, 1, 'Ice plant & cold store', 'i']);
      for (let u = -100; u < 100; u += 9) if (r() < 0.5) X.racks.push([u, -16, u + 6, -12]);
      for (let u = -190; u < 190; u += 21) for (let v = -270; v < -62; v += 21) {
        if (Math.hypot(u, v + 150) > 175 + r() * 30 || r() < 0.45 || (Math.abs(u) < 50 && v > -175)) continue;
        B.push([u, v, u + 9 + r() * 3, v + 8 + r() * 3, r() < 0.3 ? 2 : 1, 'House', 'h']);
      }
      const keyB = [[-60, -110, -40, -85, 2, ['Harbour chapel', 'Fishermen’s mosque', 'Sea temple'][Math.floor(r() * 3)], 'c'], [52, -110, 74, -92, 1, `${word()} Seafood Restaurant`, 's']];
      for (let q = B.length - 1; q >= 0; q--) if (B[q][5] === 'House' && keyB.some(k => B[q][0] < k[2] + 2 && B[q][2] > k[0] - 2 && B[q][1] < k[3] + 2 && B[q][3] > k[1] - 2)) B.splice(q, 1);   // no house inside the chapel
      B.push(...keyB);
      X.lots.push([-28, -160, 28, -115]);
      X.lanes.push([0, -160, 0, -48], [-150, -80, 150, -80]);
      if (p.farm) for (let a = 0; a < 3; a++) for (let b = 0; b < 4; b++) X.cages.push([-60 + b * 30 + 140, 260 + a * 30, 10]);
      ext = [-200, -290, 200, 130];
    } else if (p.type === 'lighthouse') {
      X.round.push([0, -18, 6, '#ffffff']);
      B.push([-26, -40, -8, -28, 1, 'Lighthouse keeper’s cottage', 'h']);
      ext = [-32, -48, 14, 0];
    } else if (p.type === 'visitor') {
      B.push([-26, -22, 26, 6, 1, 'Visitor centre & museum', 't'], [32, -18, 46, -6, 1, 'Ranger station', 'c']);
      X.lots.push([-32, 14, 32, 55]);
      ext = [-40, -30, 50, 60];
    } else if (p.type === 'lodge') {
      B.push([-22, -12, 22, 12, 2, p.name, 't']);
      for (let q = 0; q < 8; q++) { const a = q / 8 * Math.PI * 2, cx = Math.cos(a) * 55, cy = Math.sin(a) * 55; B.push([cx - 5, cy - 4, cx + 5, cy + 4, 1, 'Guest cabin', 't']); }
      X.round.push([0, 30, 6, '#8fc7ea']);
      ext = [-70, -70, 70, 70];
    } else if (p.type === 'camp') {
      for (let a = -50; a <= 50; a += 14) for (let b = -50; b <= 50; b += 14) if (Math.hypot(a, b) > 14 && r() < 0.55) X.tents.push([a + r() * 4, b + r() * 4, Math.floor(r() * 4)]);
      B.push([-7, -5, 7, 5, 1, 'Toilet & shower block', 'c']);
      X.round.push([20, 0, 3, '#e08a4a']);   // campfire
      ext = [-60, -60, 60, 60];
    } else if (p.type === 'hotel') {
      const k = p.kind;
      if (k === 'roadside') {
        B.push([-34, -30, 34, -16, 2, p.name, 't'], [-34, -12, -20, 8, 1, 'Reception & diner', 's']);
        X.lots.push([-16, -12, 34, 26]); ext = [-40, -36, 40, 30];
      } else if (k === 'mountain') {
        B.push([-30, -16, 30, 4, 4 + Math.floor(r() * 3), p.name, 't'], [-30, 8, 0, 24, 1, 'Spa & indoor pool', 't'], [6, 8, 30, 20, 1, 'Ski & bike store', 'i']);
        X.lots.push([-30, 30, 30, 52]); X.round.push([40, -6, 7, '#8fc7ea']); ext = [-38, -24, 50, 58];
      } else if (k === 'forest') {
        B.push([-24, -12, 24, 10, 2 + Math.floor(r() * 2), p.name, 't']);
        for (let q = 0; q < 10; q++) { const a = q / 10 * Math.PI * 2, cx = Math.cos(a) * 62, cy = Math.sin(a) * 50; B.push([cx - 6, cy - 4, cx + 6, cy + 4, 1, 'Guest chalet', 't']); }
        X.round.push([0, 26, 8, '#8fc7ea']); X.lots.push([-20, 76, 20, 96]); ext = [-74, -60, 74, 100];
      } else {
        B.push([-28, -20, 28, 6, 3, p.name, 't'], [-28, 10, -6, 26, 1, 'Restaurant & orangery', 's'], [2, 10, 28, 24, 1, 'Conference barn', 't']);
        X.round.push([40, 18, 7, '#8fc7ea']); X.lots.push([-28, 34, 28, 56]); ext = [-36, -28, 52, 60];
      }
    } else if (p.type === 'toll') {
      B.push([-30, 42, 10, 60, 2, 'Toll office & control room', 'i'], [16, 42, 40, 56, 1, 'Maintenance garage', 'i']);      // clear of the plaza's lanes
      X.lots.push([-30, 64, 40, 86]);
      ext = [-40, 36, 46, 90];
    } else if (p.type === 'lookout') {
      B.push([-3, -3, 3, 3, 6, 'Fire lookout tower', 't'], [8, -6, 20, 4, 1, 'Ranger cabin', 'h']);
      X.round.push([0, 0, 9, '#e8e2d6']);
      ext = [-12, -12, 24, 12];
    } else if (p.type === 'viewpoint') {
      X.round.push([0, 0, 8, '#e8e2d6']);
      if (!p.summit) X.lots.push([14, -8, 34, 8]);
      ext = [-12, -12, p.summit ? 12 : 36, 12];
    } else if (p.type === 'hut') {
      B.push([-8, -6, 8, 6, 2, p.name, 't']);
      ext = [-12, -10, 12, 10];
    } else ext = [-1, -1, 1, 1];
    p.lay = { B, X, ext };
    return p.lay;
  }
}
