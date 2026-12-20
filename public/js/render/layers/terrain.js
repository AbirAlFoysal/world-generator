// Terrain and biomes: hill-shaded land, sea depth, country tints.
// Every draw* function paints one map tile: (ctx, world, z, X0, Y0, TW, res) = canvas, world, zoom, tile origin (m), tile width (m), pixels.

import { BIOME, C, LAND, WATER, clamp, countryTint } from '../palette.js';
import { CL, FARM_T, FOREST_T } from '../../world/index.js';

// ------------------------------------------------------------ terrain + biomes
export function drawTerrain(ctx, world, z, X0, Y0, TW, res) {
  const N = z <= 6 ? 128 : 64, GN = N + 3, step = TW / N;
  const oct = clamp(z + 6, 6, 16), foct = clamp(z - 1, 3, 9);
  const NN = GN * GN;
  const E = new Float32Array(NN), M = new Float32Array(NN), B = new Float32Array(NN), D = new Float32Array(NN);
  const F = new Float32Array(NN), A = new Float32Array(NN), T = new Float32Array(NN), CI = new Int16Array(NN);
  for (let gj = 0; gj < GN; gj++) for (let gi = 0; gi < GN; gi++) {
    const x = X0 + (gi - 1) * step, y = Y0 + (gj - 1) * step, k = gj * GN + gi;
    const e = world.elev(x, y, oct), m = world.moist(x, y);
    E[k] = e; M[k] = m; D[k] = world._dry;
    CI[k] = world.countryAt(x, y); B[k] = world._edge;
    if (e > -0.05) { world.cover(x, y, e, m, foct); F[k] = world._forest; A[k] = world._farm; T[k] = world._temp; }
  }
  const SH = new Float32Array(NN).fill(1);
  const relief = 5200 / (2 * step) * (z < 6 ? 1 : 1.4);
  for (let gj = 1; gj < GN - 1; gj++) for (let gi = 1; gi < GN - 1; gi++) {
    const k = gj * GN + gi;
    if (E[k] <= 0) continue;
    const gx = (D[k + 1] - D[k - 1]) * relief, gy = (D[k + GN] - D[k - GN]) * relief;
    SH[k] = 1 + clamp((gx + gy) * 0.35, -0.32, 0.16);
  }
  const tintA = z <= 3 ? 0.1 : z < 6 ? 0.1 * (6 - z) / 3 : 0;
  const tints = world.countries.map(c => countryTint(c.hue));
  const img = ctx.createImageData(res, res);
  const px = new Uint32Array(img.data.buffer);
  const mppR = TW / res, bw = mppR * Math.max(1, res / 256) * 0.75;
  const scale = N / res;
  for (let py = 0; py < res; py++) {
    const fy = py * scale + 1, j = Math.floor(fy), ty = fy - j;
    for (let pxi = 0; pxi < res; pxi++) {
      const fx = pxi * scale + 1, i = Math.floor(fx), tx = fx - i;
      const k = j * GN + i, k2 = k + GN;
      const w00 = (1 - tx) * (1 - ty), w10 = tx * (1 - ty), w01 = (1 - tx) * ty, w11 = tx * ty;
      const e = E[k] * w00 + E[k + 1] * w10 + E[k2] * w01 + E[k2 + 1] * w11;
      let r, g, b;
      if (e <= 0) {
        const wi = Math.min(255, Math.floor(-e / 0.6 * 255)) * 3;
        r = WATER[wi]; g = WATER[wi + 1]; b = WATER[wi + 2];
      } else {
        const m = M[k] * w00 + M[k + 1] * w10 + M[k2] * w01 + M[k2 + 1] * w11;
        const ei = Math.min(255, Math.floor(e * 255)), mi = clamp(Math.floor((m + 0.3) / 0.6 * 15.99), 0, 15);
        const li = (ei * 16 + mi) * 3;
        r = LAND[li]; g = LAND[li + 1]; b = LAND[li + 2];
        if (e > 0.004) {
          const f = F[k] * w00 + F[k + 1] * w10 + F[k2] * w01 + F[k2 + 1] * w11;
          const a = A[k] * w00 + A[k + 1] * w10 + A[k2] * w01 + A[k2 + 1] * w11;
          const t = T[k] * w00 + T[k + 1] * w10 + T[k2] * w01 + T[k2 + 1] * w11;
          const cl = world.classify(e, f, a, t, m);
          const bio = BIOME[cl];
          if (bio) {
            const d = cl === CL.DESERT ? clamp(-m * 4, 0, 1) : cl === CL.FARM ? clamp((a - FARM_T) * 3, 0, 1) : clamp((f - FOREST_T) * 2.5, 0, 1);
            let s = bio[2] * (cl === CL.SNOW ? 1 : 1 - clamp((e - 0.35) / 0.2, 0, 0.6));
            if (cl === CL.FARM) s = clamp((a - FARM_T) * 6, 0, 0.8);
            const L = bio[0], Dp = bio[1];
            r += (L[0] + (Dp[0] - L[0]) * d - r) * s; g += (L[1] + (Dp[1] - L[1]) * d - g) * s; b += (L[2] + (Dp[2] - L[2]) * d - b) * s;
          }
        }
        const sh = SH[k] * w00 + SH[k + 1] * w10 + SH[k2] * w01 + SH[k2 + 1] * w11;
        r *= sh; g *= sh; b *= sh;
        if (tintA) {
          const c00 = CI[k], c10 = CI[k + 1], c01 = CI[k2], c11 = CI[k2 + 1];
          let best = c00;
          if (!(c00 === c10 && c00 === c01 && c00 === c11)) {
            let bw0 = 0;
            for (const cc of [c00, c10, c01, c11]) {
              const ws = (c00 === cc ? w00 : 0) + (c10 === cc ? w10 : 0) + (c01 === cc ? w01 : 0) + (c11 === cc ? w11 : 0);
              if (ws > bw0) { bw0 = ws; best = cc; }
            }
          }
          const tc = tints[best];
          r += (tc[0] - r) * tintA; g += (tc[1] - g) * tintA; b += (tc[2] - b) * tintA;
        }
      }
      if (e > -0.004) {
        const ed = B[k] * w00 + B[k + 1] * w10 + B[k2] * w01 + B[k2 + 1] * w11;
        if (ed < bw) {
          const al = clamp(1.6 - ed / bw * 1.2, 0, 1) * 0.85;
          r += (C.border[0] - r) * al; g += (C.border[1] - g) * al; b += (C.border[2] - b) * al;
        }
      }
      px[py * res + pxi] = 0xff000000 | (clamp(b, 0, 255) << 16) | (clamp(g, 0, 255) << 8) | clamp(r, 0, 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  return function cls(wx, wy) {
    const fx = clamp((wx - X0) / step + 1, 0, GN - 1.001), fy = clamp((wy - Y0) / step + 1, 0, GN - 1.001);
    const i = Math.floor(fx), j = Math.floor(fy), tx = fx - i, ty = fy - j, k = j * GN + i, k2 = k + GN;
    const w00 = (1 - tx) * (1 - ty), w10 = tx * (1 - ty), w01 = (1 - tx) * ty, w11 = tx * ty;
    const L = arr => arr[k] * w00 + arr[k + 1] * w10 + arr[k2] * w01 + arr[k2 + 1] * w11;
    return world.classify(L(E), L(F), L(A), L(T), L(M));
  };
}

