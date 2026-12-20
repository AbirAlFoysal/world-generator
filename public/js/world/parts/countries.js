// Countries: borders, names, capitals.
// Mixed into World (see ../World.js): `this` is the World instance.

import { CN, W } from '../config.js';
import { cap, makeLanguage, makeWord } from '../names.js';
import { rng } from '../util/hash.js';
import { fbm } from '../util/noise.js';

export class CountriesMixin {
  // -------------------------------------------------------- countries
  genCountries() {
    const r = rng(this.S ^ 0xC0FFEE);
    const CS = W / CN;
    this.countries = [];
    for (let j = 0; j < CN; j++) for (let i = 0; i < CN; i++) {
      const lang = makeLanguage(r);
      const name = cap(makeWord(lang, r, r() < 0.5 ? 2 : 1) + lang.csuf);
      const hue = Math.floor(r() * 360);
      this.countries.push({
        id: i + j * CN, sx: (i + 0.15 + r() * 0.7) * CS, sy: (j + 0.15 + r() * 0.7) * CS,
        lang, name, hue, land: 0, lx: 0, ly: 0, capital: null,
      });
    }
    const N = 160, step = W / N, acc = this.countries.map(() => ({ n: 0, x: 0, y: 0, pts: [] }));
    // one continental giant (≥ 2.5M km² of land): the seed with the most land around it gets a head start of B metres
    this.giant = null; this.giantB = 0;
    {
      const land = [];
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = (i + 0.5) * step, y = (j + 0.5) * step; if (this.elev(x, y, 6) > 0) land.push(x, y); }
      let best = null, bn = -1;
      for (const c of this.countries) {
        let n = 0; for (let k = 0; k < land.length; k += 2) if (Math.hypot(land[k] - c.sx, land[k + 1] - c.sy) < 1100000) n++;
        if (n > bn) { bn = n; best = c; }
      }
      // move its seed onto the centre of that land so it grows over the continent, not the sea
      let mx = 0, my = 0, mn = 0;
      for (let k = 0; k < land.length; k += 2) if (Math.hypot(land[k] - best.sx, land[k + 1] - best.sy) < 900000) { mx += land[k]; my += land[k + 1]; mn++; }
      if (mn) { best.sx = mx / mn; best.sy = my / mn; }
      this.giant = best;
      const target = 2.6e12, cellA = step * step;
      const areaFor = B => { this.giantB = B; let n = 0; for (let k = 0; k < land.length; k += 2) if (this.countryAt(land[k], land[k + 1]) === best.id) n++; return n * cellA; };
      let lo = 0, hi = 1600000;
      for (let it = 0; it < 18; it++) { const mid = (lo + hi) / 2; if (areaFor(mid) < target) lo = mid; else hi = mid; }
      this.giantB = hi;
      best.giant = true;
    }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = (i + 0.5) * step, y = (j + 0.5) * step;
      if (this.elev(x, y, 6) <= 0) continue;
      const c = this.countryAt(x, y);
      const a = acc[c]; a.n++; a.x += x; a.y += y; a.pts.push(x, y, this._edge);
    }
    this.landFraction = acc.reduce((s, a) => s + a.n, 0) / (N * N);
    for (const c of this.countries) {
      const a = acc[c.id];
      c.land = a.n * step * step;
      if (!a.n) continue;
      const mx = a.x / a.n, my = a.y / a.n;
      let best = -1e18;
      for (let k = 0; k < a.pts.length; k += 3) {
        const dx = a.pts[k] - mx, dy = a.pts[k + 1] - my;
        const score = Math.min(a.pts[k + 2], 250000) - Math.sqrt(dx * dx + dy * dy) * 0.6;
        if (score > best) { best = score; c.lx = a.pts[k]; c.ly = a.pts[k + 1]; }
      }
    }
  }
  countryAt(x, y) {
    const S = this.S, CS = W / CN;
    const qx = x + fbm(x / W * 8, y / W * 8, 5, S + 301) * 90000;
    const qy = y + fbm(x / W * 8 + 4.4, y / W * 8 + 2.2, 5, S + 302) * 90000;
    const ci = Math.floor(qx / CS), cj = Math.floor(qy / CS);
    let d1 = 1e30, d2 = 1e30, id = 0;
    const G = this.giant, B = this.giantB;
    const consider = c => {
      let d = Math.hypot(c.sx - qx, c.sy - qy);
      if (c === G) d -= B;
      if (d < d1) { d2 = d1; d1 = d; id = c.id; } else if (d < d2) d2 = d;
    };
    for (let dj = -1; dj <= 1; dj++) {
      const j = cj + dj; if (j < 0 || j >= CN) continue;
      for (let di = -1; di <= 1; di++) {
        const i = ci + di; if (i < 0 || i >= CN) continue;
        const c = this.countries[i + j * CN];
        if (c !== G) consider(c);
      }
    }
    if (G) consider(G);
    this._edge = (d2 - d1) * 0.5;
    return id;
  }
}
