// City quarters: the districts a city is made of (downtown, old town, financial district, industrial zones, suburbs...).
// Each quarter has an identity that decides what its blocks become and where the city's facilities go.
// Mixed into World (see ../World.js): `this` is the World instance.
//
// Quarters live in the city's local frame (the same unwarped, unrotated coordinates as the street grid).
// Special quarters are discs placed by rules (the old town by the river, the waterfront on the shore, industry on the
// outskirts...); the rest of the city is residential, then suburban, then an agricultural fringe, in sectors.
// They depend only on terrain, rivers and the city itself, so they can be laid out before roads and rails exist.

import { QUARTERS } from '../catalog/settlements.js';
import { cap, makeWord } from '../names.js';
import { hash3, rng } from '../util/hash.js';
import { noise2 } from '../util/noise.js';

const COMPASS = ['East', 'South-East', 'South', 'South-West', 'West', 'North-West', 'North', 'North-East'];
const RES_SUF = [' Heights', ' Park', ' Gardens', ' Hill', ' Green', ' Side', ' Grove', ' Row'];
const SUB_SUF = [' Estates', ' Meadows', ' Fields', ' Hills', ' Woods', ' Acres', ' Brook'];

export class CityQuartersMixin {
  // lay out a city's quarters (called once per city from genCities, before its civic plan)
  makeQuarters(c) {
    const r = rng(hash3(c.ns, 0x9a27, this.S + 5150)), R = c.R, P = c.pop, lang = this.countries[c.country].lang, p = [0, 0];
    const town = P < 10000, list = [];
    const word = () => cap(makeWord(lang, r, r() < 0.55 ? 1 : 2));
    const land = (lx, ly) => { this.toWorld(c, lx, ly, p); return this.elev(p[0], p[1], 12) > 0.004; };
    const clear = (x, y, rad) => list.every(q => Math.hypot(q.lx - x, q.ly - y) > (q.rad + rad) * 0.85);
    const add = (type, lx, ly, rad, name, extra) => { const q = { id: list.length, type, lx, ly, rad, name, special: true, ...extra }; list.push(q); return q; };
    // a disc of quarter `type` somewhere between d0·R and d1·R from the centre, on land and clear of the others
    const place = (type, d0, d1, rad, name, prefA) => {
      for (let t = 0; t < 14; t++) {
        const a = prefA !== undefined && t < 6 ? prefA + (r() - 0.5) * 1.2 : r() * Math.PI * 2, d = (d0 + r() * (d1 - d0)) * R;
        const x = Math.cos(a) * d, y = Math.sin(a) * d;
        if (!land(x, y) || !clear(x, y, rad)) continue;
        return add(type, x, y, rad, name);
      }
      return null;
    };
    const QL = k => QUARTERS[k].label;
    // the centre
    add('downtown', 0, 0, Math.max(town ? 350 : 500, R * (town ? 0.26 : P < 1e5 ? 0.2 : 0.15)), town || P < 30000 ? `${c.name} ${QUARTERS.downtown.town}` : `${QL('downtown')} ${c.name}`);
    // where is the water? (shore or river bank): first wet sample on 16 rays
    let waterA, waterD = 1e9;
    if (c.coastal || c.river) {
      for (let k = 0; k < 16; k++) {
        const a = k * Math.PI / 8;
        for (let d = 0.08; d <= 0.9; d += 0.08) {
          const x = Math.cos(a) * d * R, y = Math.sin(a) * d * R;
          this.toWorld(c, x, y, p);
          if (this.elev(p[0], p[1], 12) <= 0.004 || (c.river && this.riverDist(p[0], p[1]) < 120)) { if (d < waterD) { waterD = d; waterA = a; } break; }
        }
      }
    }
    // old town: the historic core next to the centre, on the water if there is any
    const old = P >= 8000 && r() < (c.river || c.coastal ? 0.8 : 0.55);
    if (old) place('oldtown', 0.12, 0.24, Math.max(350, R * 0.1), `${QL('oldtown')}`, waterA);
    if (waterA !== undefined && P >= 15000) {
      const d = Math.max(0.1, waterD - 0.06) * R, rad = Math.max(400, R * 0.11);
      const x = Math.cos(waterA) * d, y = Math.sin(waterA) * d;
      if (land(x, y) && clear(x, y, rad * 0.6)) add('waterfront', x, y, rad, `${word()} ${c.coastal ? 'Harbourfront' : 'Riverside'}`);
    }
    if (P >= 500000) place('financial', 0.08, 0.2, Math.max(450, R * 0.08), QL('financial'));
    if (c.capital || P >= 300000) place('government', 0.12, 0.3, Math.max(400, R * 0.08), c.capital ? 'Capital Quarter' : 'Civic Centre');
    if (P >= 200000) place('cultural', 0.12, 0.32, Math.max(400, R * 0.07), `${word()} ${QL('cultural')}`);
    if (P >= 150000 || (P >= 50000 && r() < 0.5)) place('university', 0.28, 0.6, Math.max(450, R * 0.09), `${word()} ${QL('university')}`);
    if (P >= 300000) place('healthcare', 0.25, 0.55, Math.max(400, R * 0.07), `${word()} ${QL('healthcare')}`);
    if (P >= 250000) place('entertainment', 0.2, 0.5, Math.max(400, R * 0.08), `${word()} ${QL('entertainment')}`);
    const nCom = P < 30000 ? 0 : Math.min(6, 1 + Math.floor(P / 500000));
    for (let k = 0; k < nCom; k++) place('commercial', 0.3, 0.75, Math.max(400, R * 0.07), `${word()} ${['Centre', 'Shopping District', 'Market Town', 'Retail Park'][k % 4]}`);
    // industry: local works in a small town, several zones in a big city (more in ports and industrial towns)
    const nInd = P < 2000 ? 0 : P < 20000 ? 1 : Math.min(8, 1 + Math.floor(P / 300000) + (c.role === 'industrial' || c.role === 'port' ? 1 : 0));
    for (let k = 0; k < nInd; k++) {
      const prefA = c.coastal && waterA !== undefined && k === 0 ? waterA : undefined;
      place('industrial', 0.5, 0.95, Math.max(P < 20000 ? 260 : 450, R * (P < 20000 ? 0.14 : 0.12)), `${word()} ${['Industrial Zone', 'Works', 'Trading Estate', 'Business Park'][k % 4]}`, prefA);
    }
    // generic rings, cut into sectors, each a named residential / suburban / fringe district
    const nSec = P < 10000 ? 2 : P < 100000 ? 4 : P < 1e6 ? 6 : 8, ph = r() * Math.PI * 2, gen = {};
    for (const type of ['residential', 'suburban', 'fringe']) {
      gen[type] = [];
      for (let k = 0; k < nSec; k++) {
        const nm = type === 'residential' ? word() + RES_SUF[Math.floor(r() * RES_SUF.length)]
          : type === 'suburban' ? word() + SUB_SUF[Math.floor(r() * SUB_SUF.length)]
          : `${COMPASS[Math.floor(((ph + (k + 0.5) * 2 * Math.PI / nSec) % (2 * Math.PI)) / (Math.PI / 4)) % 8]} ${c.name} Farmlands`;
        gen[type].push({ id: -1, type, name: nm, special: false, sector: k });
      }
    }
    // detached parts of a scattered city
    const out = [];
    if (c.sat) for (const s of c.sat) {
      const t = s.kind === 'industrial' ? 'industrial' : s.kind === 'campus' ? 'university' : s.kind === 'suburb' ? 'suburban' : null;
      out.push({ s, t, centre: s.kind === 'satellite' ? { id: -1, type: 'downtown', name: `${s.name} Centre`, special: true, lx: s.x, ly: s.y, rad: s.r * 0.3 } : null,
        q: t ? { id: -1, type: t, name: s.name, special: true, lx: s.x, ly: s.y, rad: s.r } : null });
    }
    // residential ring: wider in big, dense cities; small farming towns have a broad agricultural fringe
    const resR = P < 10000 ? 0.42 : P < 100000 ? 0.52 : P < 1e6 ? 0.6 : 0.66;
    const fringeR = P >= 1e6 ? 9 : P >= 300000 ? 1.05 : c.role === 'agricultural' ? 0.78 : 0.9;
    c.quarters = { list, gen, nSec, ph, resR, fringeR, out, all: [...list, ...Object.values(gen).flat(), ...out.flatMap(o => [o.q, o.centre].filter(Boolean))] };
    c.quarters.all.forEach((q, k) => { q.id = k; });
    return c.quarters;
  }
  // the quarter at local point (lx, ly)
  quarterAt(c, lx, ly) {
    const Q = c.quarters;
    // a detached part of the city is its own quarter
    for (const o of Q.out) {
      const ds = Math.hypot(lx - o.s.x, ly - o.s.y);
      if (ds > o.s.r * 1.25) continue;
      if (o.centre && ds < o.centre.rad) return o.centre;
      if (o.q) return o.q;
      return Q.gen[ds < o.s.r * 0.6 ? 'residential' : 'suburban'][this._sector(Q, Math.atan2(ly, lx))];
    }
    // special quarters: the nearest disc (edges wobble, so quarters do not look like circles)
    const wob = noise2(lx / 700, ly / 700, c.ns + 61) * 0.28;
    let best = null, bv = 1;
    for (const q of Q.list) {
      const dx = lx - q.lx, dy = ly - q.ly;
      if (Math.abs(dx) > q.rad * 1.4 || Math.abs(dy) > q.rad * 1.4) continue;
      const v = Math.hypot(dx, dy) / q.rad + wob;
      if (v < bv) { bv = v; best = q; }
    }
    if (best) return best;
    const rr = Math.hypot(lx, ly) / c.R + noise2(lx / 1500 + 7.1, ly / 1500, c.ns + 62) * 0.12;
    const type = rr < Q.resR ? 'residential' : rr < Q.fringeR ? 'suburban' : 'fringe';
    return Q.gen[type][this._sector(Q, Math.atan2(ly, lx))];
  }
  _sector(Q, a) {
    let t = (a - Q.ph) / (2 * Math.PI); t -= Math.floor(t);
    return Math.min(Q.nSec - 1, Math.floor(t * Q.nSec));
  }
  // the special quarter of this type where a facility of kind t would like to go (or null)
  quarterFor(c, t, r) {
    const want = c.quarters.all.filter(q => q.special && q.lx !== undefined && QUARTERS[q.type].fac.includes(t));
    return want.length ? want[Math.floor(r() * want.length)] : null;
  }
  // every quarter of a city with its centre (world coords) and its share of the city, for the UI
  quarterList(c) {
    if (c._ql) return c._ql;
    const Q = c.quarters, n = Math.ceil(c.R * (c.sat ? 1.45 : 1.2) / 400), cnt = new Map(), sum = new Map(), p = [0, 0];
    for (let j = -n; j <= n; j += 1) for (let i = -n; i <= n; i += 1) {
      const lx = i * 400, ly = j * 400;
      if (this.density(c, lx, ly) <= 0) continue;
      const q = this.quarterAt(c, lx, ly);
      cnt.set(q, (cnt.get(q) || 0) + 1);
      const s = sum.get(q) || [0, 0]; s[0] += lx; s[1] += ly; sum.set(q, s);
    }
    const out = [];
    for (const [q, k] of cnt) {
      const s = sum.get(q), lx = q.special && q.lx !== undefined ? q.lx : s[0] / k, ly = q.special && q.ly !== undefined ? q.ly : s[1] / k;
      this.toWorld(c, lx, ly, p);
      out.push({ q, name: q.name, type: q.type, label: q.type === 'downtown' && c.pop < 30000 ? QUARTERS.downtown.town : QUARTERS[q.type].label, area: k * 160000, x: p[0], y: p[1] });
    }
    out.sort((a, b) => b.area - a.area);
    c._ql = out;
    return out;
  }
}
