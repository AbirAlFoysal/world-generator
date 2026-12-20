// 3D Street View: shared constants and small helpers.
// Coordinates: world metres (x east, y south); GL space is camera-relative (floating origin): X = x - camX, Y = h - camH, Z = y - camY.

import { SeedWorld } from '../world/index.js';

export const SW = SeedWorld, CL = SW.CL, USES = SW.USES, WW = SW.W;
export const EH = 5200;                         // elevation unit -> metres
export const CS = 512;                          // chunk size (m)
export const R_VIEW = 4200;                     // load radius (m)
export const OCT = { 8: 13, 16: 12, 32: 11, 64: 10 };
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
export const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const hash2 = (i, j, s) => (SW.hash3(i | 0, j | 0, s) >>> 0) / 4294967296;

