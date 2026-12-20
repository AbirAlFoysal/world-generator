// Terrain & climate: elevation, moisture, temperature, land cover.
// Mixed into World (see ../World.js): `this` is the World instance.

import { BASE, FARM_T, FCS, FG, FOREST_T, W } from '../config.js';
import { CL } from '../catalog/landcover.js';
import { clamp } from '../util/math.js';
import { fbm, noise2 } from '../util/noise.js';

export class TerrainMixin {
  // -------------------------------------------------------- terrain & climate
  elev(x, y, oct) {
    const S = this.S, nx = x / W, ny = y / W;
    const qx = fbm(nx * 3, ny * 3, 3, S + 11), qy = fbm(nx * 3 + 5.2, ny * 3 + 1.3, 3, S + 23);
    let e = fbm(nx * BASE + qx * 1.4, ny * BASE + qy * 1.4, oct, S);
    const ridge = 1 - Math.abs(noise2(nx * 9 + qy, ny * 9 + qx, S + 77));
    const dx = nx - 0.5, dy = ny - 0.5;
    const d = Math.sqrt(dx * dx + dy * dy) * 2;
    e = e * 1.25 + 0.09 - Math.max(0, d - 0.55) * 1.2;
    this._dry = e;
    if (e > 0) {
      e += e * ridge * ridge * ridge * 1.1;
      this._dry = e;
      const ln = noise2(nx * 230 + qx * 3, ny * 230 + qy * 3, S + 91);
      if (ln > 0.4 && e < 0.4) e -= (ln - 0.4) * 2.6 * clamp((0.4 - e) / 0.12, 0, 1);
    }
    return e;
  }
  moist(x, y) { return fbm(x / W * 7 + 3.3, y / W * 7 + 8.1, 4, this.S + 55); }
  // temperature: cold north, hot south, colder with altitude
  temp(x, y, e) {
    const nx = x / W, ny = y / W;
    return (ny - 0.08) * 1.4 + fbm(nx * 5 + 1.7, ny * 5 + 9.2, 3, this.S + 71) * 0.5 - Math.max(0, e - 0.12) * 1.6;
  }
  farmP(x, y) {
    const fx = x / FCS - 0.5, fy = y / FCS - 0.5;
    const i = Math.floor(fx), j = Math.floor(fy);
    if (i < 0 || j < 0 || i >= FG - 1 || j >= FG - 1) return 0;
    const tx = fx - i, ty = fy - j, F = this.farm, k = j * FG + i;
    return ((F[k] * (1 - tx) + F[k + 1] * tx) * (1 - ty) + (F[k + FG] * (1 - tx) + F[k + FG + 1] * tx) * ty) / 255;
  }
  // land-cover fields: sets this._forest, this._farm, this._temp
  cover(x, y, e, m, foct) {
    const S = this.S, fp = this.farmP(x, y);
    this._temp = this.temp(x, y, e);
    // farmland only inside each settlement's farm belt (sized from its population), with ragged noisy edges
    this._farm = (fp - 0.286) * 2.2 + fbm(x / W * 160 + 2.2, y / W * 160 + 7.7, 3, S + 62) * 0.22 - Math.max(0, e - 0.22) * 4 + m * 0.1
      + (fp > 0.02 && fp < 0.98 ? fbm(x / W * 1500 + 5.1, y / W * 1500 + 1.3, 3, S + 63) * 0.9 * fp * (1 - fp) * 4 : 0);   // ragged field edges
    this._forest = fbm(x / W * 70 + 9.1, y / W * 70 + 4.2, foct, S + 61) * 1.5 + m * 1.3 + Math.min(e, 0.4) * 0.5 - fp * 0.9 - 0.02;
  }
  classify(e, F, A, T, m) {
    if (e <= 0) return CL.WATER;
    if (e > 0.72 || T < -0.1) return CL.SNOW;
    if (e > 0.5) return CL.ROCK;
    const hotDry = T > 0.55 && m < 0;
    if (hotDry) return A > FARM_T + 0.45 ? CL.FARM : (m < -0.06 || T > 0.72 ? CL.DESERT : CL.SAVANNA);
    if (e < 0.05 && m > 0.16 && T > 0.12 && F < FOREST_T + 0.35 && A < FARM_T + 0.4) return CL.MARSH;
    if (F > FOREST_T && F > A - 0.25) return T < 0.26 ? CL.TAIGA : (T > 0.6 && m > 0.02) ? CL.JUNGLE : CL.FOREST;
    if (T < 0.1) return CL.TUNDRA;
    if (A > FARM_T) return CL.FARM;
    if (T > 0.6 && m < 0.1) return CL.SAVANNA;
    return CL.GRASS;
  }
  landClass(x, y) {
    const e = this.elev(x, y, 12);
    if (e <= 0.002) return CL.WATER;
    const m = this.moist(x, y);
    this.cover(x, y, e, m, 8);
    return this.classify(e, this._forest, this._farm, this._temp, m);
  }
}
