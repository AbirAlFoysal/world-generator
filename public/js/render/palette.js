// Map palette: biome, land-use, building and ground-shape colours shared by all layers.

import { CL, SeedWorld } from '../world/index.js';

// ------------------------------------------------------------ palette
const rgb = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const darken = (h, f) => { const c = rgb(h); return `rgb(${c.map(v => Math.round(v * f)).join(',')})`; };

export const C = {
  deep: rgb('#86bbea'), water: rgb('#aad3f7'), shallow: rgb('#b9ddfb'),
  sand: rgb('#f3ecd2'), dry: rgb('#ebe8cc'), grass: rgb('#e0ecce'), meadow: rgb('#d3e7c2'),
  hill: rgb('#e2ddcb'), mount: rgb('#d3cab7'), snow: rgb('#fbfbfb'), border: rgb('#9f97b4'),
};
// biome overlay colours: [light, deep, strength]
export const BIOME = [];
BIOME[CL.FOREST] = [rgb('#b6d8a0'), rgb('#9fcb88'), 0.92];
BIOME[CL.TAIGA] = [rgb('#a8c8a6'), rgb('#8db48d'), 0.92];
BIOME[CL.JUNGLE] = [rgb('#9dd089'), rgb('#7ebf6b'), 0.95];
BIOME[CL.DESERT] = [rgb('#f6e6b8'), rgb('#ecd296'), 0.95];
BIOME[CL.SAVANNA] = [rgb('#ede4ad'), rgb('#e2d99c'), 0.9];
BIOME[CL.TUNDRA] = [rgb('#e1e6d8'), rgb('#d3d9cb'), 0.9];
BIOME[CL.SNOW] = [rgb('#f8fafc'), rgb('#eef3f7'), 1];
BIOME[CL.MARSH] = [rgb('#cde4d2'), rgb('#bcdac4'), 0.9];
BIOME[CL.FARM] = [rgb('#e4e7bd'), rgb('#d9e0a8'), 0.85];   // cultivated: a fresher yellow-green than desert or savanna
export const WATER_CSS = '#aad3f7';
export const S = {
  urbanFar: '#e0dad1', urban: '#e9e5de', arterial: '#ffffff', street: '#fdfcfa',
  blocks: {
    res: '#ece9e2', suburb: '#e6ecda', downtown: '#e8e4dd', industrial: '#ebe8f0', park: '#c9e8c1', plaza: '#f4f0e7',
    market: '#f6e7cf', school: '#f3e8d8', hospital: '#f6e0de', cemetery: '#d3e6c8', stadium: '#e9e6e0', vacant: '#e2ead2',
    parking: '#e6e5e3', police: '#e6e8f3', fire: '#f6e2db', cityhall: '#efe9dc', worship: '#efe8de', busstation: '#e7e6ef', trainstation: '#e7e5ee',
  },
  treeDark: '#93c988', bush: '#cfe2b6',
  canopy: { [CL.FOREST]: ['#a3cc8f', '#93c27f'], [CL.TAIGA]: ['#94b994', '#80aa82'], [CL.JUNGLE]: ['#86c374', '#72b660'] },
  road: [{ fill: '#f7c45c', case: '#de9f33', w: 34, px: 2.6, z: 3 },
         { fill: '#fde6a2', case: '#d9c17d', w: 22, px: 1.8, z: 5 },
         { fill: '#ffffff', case: '#cfc8bd', w: 13, px: 1.2, z: 7 }],
  fields: ['#efe3ad', '#e0ebb9', '#e9dcc0', '#d6e7bd', '#f1e8c2', '#dde6b4', '#eadfb3', '#e4e9c6'],
  stalls: ['#e57368', '#f2a54a', '#5f9fe0', '#6fbf73', '#b07cc6', '#f0d35a'],
};
export const USE_COL = ['#e4ded4', '#dcd5ca', '#cfc9c1', '#dbd8e1', '#ead8bf', '#efd2cf', '#e8d8c3', '#d9d3c9', '#e6cfae',
  '#cfd5ea', '#efc9bd', '#e6dcc4', '#e9dcc8', '#d8d6e6', '#d6d3e3', '#ddd2cf', '#d4d2df', '#d4cfdc', '#d9d7df', '#cfcbd8', '#d8d5de'];
// facilities (uses 21+): civic lilac, culture rose, leisure blue-green, utilities grey
USE_COL.push('#d9d3e6', '#d6d0e2', '#ecd9bf', '#e6d6bd', '#e8dcc6', '#e7d3dc', '#e6cfda', '#e2d0dc', '#e8d3b8', '#e9d0de',
  '#efd6d3', '#d3dcec', '#cfe0ee', '#bdbcc4', '#cfcab4', '#cfdbe4', '#d8d4cc', '#e6dcc4', '#f1dcc0', '#f0c9b8', '#d6d8e6', '#c9c9d2',
  '#d8d6e6', '#e3dac4', '#dcd6e4', '#d8d0e6', '#c8cad6', '#e2d6c0', '#d8eef0', '#ecdcc6', '#efdcd6', '#d6d3c4', '#c9d8e6', '#e6cfd8',
  '#dcc9a8', '#d4d6c8', '#f2b8b0');
// the long tail of building types: a pale tint of their sector colour
{ const SW = SeedWorld; for (let u = USE_COL.length; u < SW.USES.length; u++) { const c = rgb(SW.GROUP_COLOR[SW.USE_GRP[u]] || '#888888'); USE_COL.push(`rgb(${c.map(v => Math.round(v * 0.22 + 236 * 0.78)).join(',')})`); } }
export const USE_WALL = USE_COL.map(c => c.startsWith('rgb') ? c.replace(/\d+/g, v => Math.round(v * 0.86)) : darken(c, 0.86));
// homes, flats and offices are not all one colour: each neighbourhood has a few roof / facade colours of its own
// (terracotta and slate, brick and render, glass), each building takes one of them
const TONES = {
  [SeedWorld.U.HOUSE]: ['#e4ded4', '#e3c4b2', '#d3d4d8', '#dcc9b5', '#ebe1cc', '#d8b9a9', '#d5dccb', '#cfc6bd', '#e8d3bd', '#c9ccd3'],
  [SeedWorld.U.APT]: ['#dcd5ca', '#d6d2cc', '#e2d6c6', '#d2cfd6', '#e0d0c4', '#d8d9cf', '#cbc6c0', '#e4dccd'],
  [SeedWorld.U.OFFICE]: ['#cfd5ea', '#cad7e0', '#c6cfdc', '#d6dae4', '#bfcad6', '#d3d7dc'],
  [SeedWorld.U.COMMERCIAL]: ['#e6cfae', '#e3d3bb', '#dccbb6', '#e8d6c4', '#d9cfc1'],
};
const TONE_WALL = {};
for (const u in TONES) TONE_WALL[u] = TONES[u].map(c => darken(c, 0.86));
// [roof, wall] colours of a building: hN = its neighbourhood's hash, hB = the building's own
export function bldTone(use, hN, hB) {
  const T = TONES[use];
  if (!T) return null;
  // the neighbourhood's palette: three neighbouring tones, one used most
  const k0 = hN % T.length, pick = hB % 10 < 6 ? 0 : hB % 10 < 9 ? 1 : 2, k = (k0 + pick * (1 + (hN >>> 8) % 3)) % T.length;
  return [T[k], TONE_WALL[use][k]];
}
export const FAC = SeedWorld.FAC;
for (const k in FAC) S.blocks[k] = FAC[k].ground;
export const BIGK = Object.keys(FAC).filter(k => FAC[k].big);
export const SHAPE_COL = {
  grass: '#c6e6b6', turf: '#9fd58c', rough: '#bfe0a8', fair: '#a9dc93', putt: '#8fd27a', sand: '#efe2b0', dirt: '#d6b58a',
  water: '#aad3f7', pool: '#6ec3ef', pad: '#eae6df', gravel: '#dcd9d2', canopy: '#f2f1ee', court: '#cf8f6c', ride: '#f29b8e',
  coaster: '#e06c5c', wheel: '#7cb4e6', savanna: '#e9dca4', enclos: '#b5dca0', rock: '#d4cfc4', bed0: '#f3b6c8', bed1: '#f6d77e',
  bed2: '#c9a7e8', plot0: '#bcd99b', plot1: '#d8c99a', plot2: '#a8d08a', shed: '#b59a7a', tank: '#9fcdea', sludge: '#b9b49a',
  sludge2: '#a7a688', aerate: '#a9c2b8', mound: '#cdb995', mound2: '#bfa982', xfmr: '#8a8a7a', bus: '#e0a33a', yard: '#d7d4ce',
  tarmac: '#d2d0d3', bayev: '#7cc49a', baycar: '#ffffff', box0: '#d9534f', box1: '#3a7bd5', box2: '#f0ad4e', box3: '#5cb85c',
};
SHAPE_COL.verge = '#c6e6b6'; SHAPE_COL.infield = '#c6e6b6'; SHAPE_COL.padTop = '#eae6df'; SHAPE_COL.dome = '#d4d2e2';
// painter's order: base surfaces, then tracks/rings, then what sits on them
export const SHAPE_ORDER = ['rough', 'grass', 'pad', 'gravel', 'yard', 'savanna', 'enclos', 'rock', 'plot0', 'plot1', 'plot2', 'mound', 'mound2', 'dirt', 'coaster', 'turf',
  'infield', 'padTop', 'fair', 'putt', 'sand', 'water', 'pool', 'tank', 'sludge', 'sludge2', 'aerate', 'court', 'tarmac', 'verge', 'baycar', 'bayev', 'canopy', 'bus', 'box0', 'box1', 'box2', 'box3',
  'xfmr', 'shed', 'ride', 'wheel', 'bed0', 'bed1', 'bed2', 'dome'];
export const BLD_LINE = '#c9c2b6';

export const LAND = new Uint8Array(256 * 16 * 3);
for (let ei = 0; ei < 256; ei++) for (let mi = 0; mi < 16; mi++) {
  const e = ei / 255, m = mi / 15;
  let c = m < 0.5 ? mix(C.dry, C.grass, m * 2) : mix(C.grass, C.meadow, (m - 0.5) * 2);
  if (e < 0.006) c = mix(C.sand, c, e / 0.006);
  if (e > 0.25) c = mix(c, C.hill, clamp((e - 0.25) / 0.15, 0, 1));
  if (e > 0.45) c = mix(c, C.mount, clamp((e - 0.45) / 0.15, 0, 1));
  if (e > 0.72) c = mix(c, C.snow, clamp((e - 0.72) / 0.05, 0, 1));
  const k = (ei * 16 + mi) * 3;
  LAND[k] = c[0]; LAND[k + 1] = c[1]; LAND[k + 2] = c[2];
}
export const WATER = new Uint8Array(256 * 3);
for (let i = 0; i < 256; i++) {
  const e = -i / 255 * 0.6;
  const c = e > -0.02 ? mix(C.shallow, C.water, -e / 0.02) : mix(C.water, C.deep, clamp((-e - 0.02) / 0.4, 0, 1));
  WATER[i * 3] = c[0]; WATER[i * 3 + 1] = c[1]; WATER[i * 3 + 2] = c[2];
}
export function countryTint(hue) {
  const h = hue / 60, x = 1 - Math.abs(h % 2 - 1);
  const [r, g, b] = h < 1 ? [1, x, 0] : h < 2 ? [x, 1, 0] : h < 3 ? [0, 1, x] : h < 4 ? [0, x, 1] : h < 5 ? [x, 0, 1] : [1, 0, x];
  return [r * 255, g * 255, b * 255];
}

