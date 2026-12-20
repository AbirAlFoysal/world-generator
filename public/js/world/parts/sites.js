// Big facilities outside towns: airports, military bases, power plants.
// Mixed into World (see ../World.js): `this` is the World instance.

import { cap, makeWord } from '../names.js';
import { hash3, rng } from '../util/hash.js';

export class SitesMixin {
  // -------------------------------------------------------- big facilities outside towns
  genSites() {
    const S = this.S, sites = [];
    const DIM = { airport: [4400, 2300], airfield: [2600, 1000], military: [2600, 1800], power: [760, 560], solar: [950, 620], wind: [2400, 1500], nuclear: [900, 650] };
    for (const c of this.cities) {
      const want = [];
      if (c.pop >= 250000) want.push('airport'); else if (c.pop >= 70000) want.push('airfield');
      if ((c.capital && c.pop >= 40000) || c.pop >= 500000) want.push('military');
      if (c.pop >= 90000) want.push('power'); else if (c.pop >= 20000) want.push((c.id * 7 + 3) % 5 < 2 ? 'wind' : 'solar');
      if (c.pop >= 250000 && c.id % 3 === 0) want.push('wind');
      if (c.pop >= 1500000) want.push('nuclear');
      if (!want.length) continue;
      const r = rng(hash3(c.id, 5, S + 1201));
      const a0 = r() * Math.PI * 2;
      let slot = 0;
      for (const type of want) {
        const [w, h] = DIM[type];
        const rad = Math.hypot(w, h) / 2;
        for (let tries = 0; tries < 8; tries++, slot++) {
          const a = a0 + slot * 2.4;
          const dist = (c.ext || c.R * 1.3) + rad + 1200 + r() * 1500;
          const x = c.x + Math.cos(a) * dist, y = c.y + Math.sin(a) * dist;
          let ang = type === 'airport' || type === 'airfield' ? r() * Math.PI : a + Math.PI / 2;
          // the landside (+v, gate & terminal) faces the town
          if (-(c.x - x) * Math.sin(ang) + (c.y - y) * Math.cos(ang) < 0) ang += Math.PI;
          const ca = Math.cos(ang), sa = Math.sin(ang);
          let ok = true;
          for (const [u, v] of [[0, 0], [-w / 2, -h / 2], [w / 2, -h / 2], [-w / 2, h / 2], [w / 2, h / 2], [-w / 2, 0], [w / 2, 0]]) {
            const px = x + u * ca - v * sa, py = y + u * sa + v * ca;
            const e = this.elev(px, py, 12);
            if (e < 0.008 || e > 0.42 || this.riverDist(px, py) < 60) { ok = false; break; }
          }
          if (!ok) continue;
          for (const s of sites) if (Math.hypot(s.x - x, s.y - y) < s.rad + rad + 300) { ok = false; break; }
          if (!ok) continue;
          for (const o of this.citiesInRect(x - 40000, y - 40000, x + 40000, y + 40000))
            if (Math.hypot(o.x - x, o.y - y) < (o.ext || o.R * 1.3) + rad) { ok = false; break; }
          if (!ok) continue;
          const lang = this.countries[c.country].lang, nr = rng(hash3(c.id, sites.length, S + 1202));
          const word = cap(makeWord(lang, nr, 2));
          const name = type === 'airport' ? `${c.name} International Airport` : type === 'airfield' ? `${c.name} Regional Airport`
            : type === 'military' ? [`Fort ${word}`, `Camp ${word}`, `${word} Army Base`, `${word} Military Area`][Math.floor(nr() * 4)]
            : type === 'power' ? `${c.name} ${['Power Station', 'Gas Power Plant', 'Thermal Power Plant'][Math.floor(nr() * 3)]}`
            : type === 'wind' ? `${word} Wind Farm` : type === 'nuclear' ? `${word} Nuclear Power Station`
            : `${word} Solar Farm`;
          const site = { id: sites.length, type, x, y, ang, ca, sa, w, h, rad, city: c, name, seed: hash3(c.id, sites.length, S + 1203) };
          sites.push(site); c.sites.push(site);
          break;
        }
      }
    }
    // hydro-electric dams: on a mid-sized river in the hills upstream of a big city
    for (const c of this.cities) {
      if (c.pop < 200000 || c.id % 2) continue;
      let best = null;
      for (const rv of this.riversInRect(c.x - 90000, c.y - 90000, c.x + 90000, c.y + 90000)) {
        for (let q = 4; q < rv.w.length - 4; q += 6) {
          const x = rv.p[q * 2], y = rv.p[q * 2 + 1], d = Math.hypot(x - c.x, y - c.y);
          if (d < c.R * 2 || d > 90000 || rv.w[q] < 20 || rv.w[q] > 220) continue;
          const e = this.elev(x, y, 10);
          if (e < 0.2 || e > 0.45) continue;
          if (!best || e - d / 4e6 > best.score) best = { score: e - d / 4e6, x, y, a: Math.atan2(rv.p[q * 2 + 3] - rv.p[q * 2 - 1], rv.p[q * 2 + 2] - rv.p[q * 2 - 2]), w: rv.w[q], rv };
        }
      }
      if (!best || sites.some(o => Math.hypot(o.x - best.x, o.y - best.y) < o.rad + 1500)) continue;
      const ang = best.a, w = best.w + 360, h = 240;
      const nr = rng(hash3(c.id, 91, S + 1204)), word = cap(makeWord(this.countries[c.country].lang, nr, 2));
      const site = { id: sites.length, type: 'hydro', x: best.x, y: best.y, ang, ca: Math.cos(ang), sa: Math.sin(ang), w: h, h: w, rad: Math.hypot(w, h) / 2, city: c,
        name: `${word} Dam & Hydro Power Station`, river: best.rv.id, riverW: best.w, seed: hash3(c.id, 92, S + 1205) };
      sites.push(site); c.sites.push(site);
    }
    this.sites = sites;
  }
  sitesInRect(x0, y0, x1, y1) { return this.sites.filter(s => s.x + s.rad >= x0 && s.x - s.rad <= x1 && s.y + s.rad >= y0 && s.y - s.rad <= y1); }
  siteAt(x, y) {
    for (const s of this.sites) {
      const dx = x - s.x, dy = y - s.y;
      if (dx * dx + dy * dy > s.rad * s.rad) continue;
      const u = dx * s.ca + dy * s.sa, v = -dx * s.sa + dy * s.ca;
      if (Math.abs(u) <= s.w / 2 && Math.abs(v) <= s.h / 2) return s;
    }
    return null;
  }
}
