// Named natural areas: peaks, forests, deserts.
// Mixed into World (see ../World.js): `this` is the World instance.

import { W } from '../config.js';
import { cap, makeWord } from '../names.js';
import { CL } from '../catalog/landcover.js';
import { hash3, rng } from '../util/hash.js';

export class NatureMixin {
  // -------------------------------------------------------- named natural areas
  genNature() {
    const S = this.S, N = 56, cs = W / N, out = [];
    const NAMES = {
      [CL.FOREST]: [' Forest', ' Woods', ' National Park', ' Wildwood'], [CL.TAIGA]: [' Taiga', ' Boreal Forest', ' Pinewoods'],
      [CL.JUNGLE]: [' Rainforest', ' Jungle'], [CL.DESERT]: [' Desert', ' Dunes', ' Badlands', ' Sands'],
      [CL.SAVANNA]: [' Savanna', ' Plains', ' Bushland'], [CL.TUNDRA]: [' Tundra', ' Barrens'], [CL.MARSH]: [' Marshes', ' Wetlands', ' Fens'],
      [CL.GRASS]: [' Moor', ' Plains', ' Wilderness', ' Steppe'], [CL.SNOW]: [' Icefield', ' Glacier'],
    };
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const r = rng(hash3(i, j, S + 808));
      if (r() > 0.6) continue;
      const x = (i + 0.2 + r() * 0.6) * cs, y = (j + 0.2 + r() * 0.6) * cs;
      const e = this.elev(x, y, 8);
      if (e <= 0.01) continue;
      const lang = this.countries[this.countryAt(x, y)].lang;
      const word = cap(makeWord(lang, r, r() < 0.5 ? 1 : 2));
      if (e > 0.5) { out.push({ x, y, type: 'peak', cls: CL.ROCK, name: 'Mount ' + word, h: Math.round(e * 5200 / 10) * 10 }); continue; }
      const m = this.moist(x, y);
      this.cover(x, y, e, m, 6);
      const cl = this.classify(e, this._forest, this._farm, this._temp, m);
      if (cl === CL.GRASS && this.farmP(x, y) > 0.05) continue;
      const suf = NAMES[cl];
      if (!suf) { if (e > 0.34) out.push({ x, y, type: 'hills', cls: cl, name: word + ' Hills' }); continue; }
      const great = cl === CL.DESERT && r() < 0.4 ? 'Great ' : '';
      out.push({ x, y, type: 'biome', cls: cl, name: great + word + suf[Math.floor(r() * suf.length)] });
    }
    this.nature = out;
    for (const rv of this.rivers) {
      if (rv.legs < 5) continue;
      const n = rv.w.length, m = Math.floor(n * 0.5);
      const x = rv.p[m * 2], y = rv.p[m * 2 + 1];
      const r = rng(hash3(rv.id, 7, S + 909));
      const lang = this.countries[this.countryAt(x, y)].lang;
      rv.name = cap(makeWord(lang, r, r() < 0.6 ? 2 : 1)) + ' River';
      const a = Math.max(0, m - 8), b = Math.min(n - 1, m + 8);
      rv.lx = x; rv.ly = y;
      rv.la = Math.atan2(rv.p[b * 2 + 1] - rv.p[a * 2 + 1], rv.p[b * 2] - rv.p[a * 2]);
    }
  }
}
