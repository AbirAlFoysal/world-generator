// Gradient noise and fractal Brownian motion.

import { hash3 } from './hash.js';

// ---------------------------------------------------------------- noise
const GX = [1, -1, 1, -1, 1.4142, -1.4142, 0, 0];
const GY = [1, 1, -1, -1, 0, 0, 1.4142, -1.4142];
export function noise2(x, y, s) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const h00 = hash3(ix, iy, s) & 7, h10 = hash3(ix + 1, iy, s) & 7;
  const h01 = hash3(ix, iy + 1, s) & 7, h11 = hash3(ix + 1, iy + 1, s) & 7;
  const n00 = GX[h00] * fx + GY[h00] * fy;
  const n10 = GX[h10] * (fx - 1) + GY[h10] * fy;
  const n01 = GX[h01] * fx + GY[h01] * (fy - 1);
  const n11 = GX[h11] * (fx - 1) + GY[h11] * (fy - 1);
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
  const v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const a = n00 + (n10 - n00) * u, b = n01 + (n11 - n01) * u;
  return (a + (b - a) * v) * 0.75;
}
export function fbm(x, y, oct, s) {
  let sum = 0, amp = 0.5, f = 1;
  for (let i = 0; i < oct; i++) {
    sum += amp * noise2(x * f + i * 17.17, y * f - i * 9.31, s + i * 1013);
    amp *= 0.5; f *= 2;
  }
  return sum;
}

