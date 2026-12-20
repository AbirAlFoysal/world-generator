// Shared base of the map UI: canvas, view, tile cache, zoom levels, constants and DOM panels.
// Imports no UI module, so every module can use these while loading.

import { W } from '../world/index.js';

export const DPR = Math.min(2, window.devicePixelRatio || 1);
export const RES = Math.round(256 * DPR);
export const MINZ = 1, MAXZ = 17, MAXTZ = 17;
export const CACHE_MAX = DPR > 1.5 ? 220 : 400;
export const mppAt = z => W / (256 * Math.pow(2, z));
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

export const canvas = document.getElementById('map');
export const ctx = canvas.getContext('2d');
export const view = { x: W / 2, y: W / 2, z: 2 };
export const cache = new Map();

// ------------------------------------------------------------ levels of detail
export const LODS = [
  { z: 1.5, name: 'World' }, { z: 4, name: 'Country' }, { z: 7, name: 'Region' },
  { z: 9.5, name: 'City' }, { z: 12, name: 'District' }, { z: 14.3, name: 'Street' }, { z: 16, name: 'Building' },
];
export const lodIndex = z => { let k = 0; for (let i = 0; i < LODS.length; i++) if (z >= LODS[i].z - 1.25) k = i; return k; };
export const detailBox = document.getElementById('detail'), detailBody = document.getElementById('detailBody');

