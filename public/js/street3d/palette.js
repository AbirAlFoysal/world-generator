// 3D palette: biome, ground, road and block colours (more saturated than the pale 2D atlas, same identities).

import { CL, SW, hex } from './config.js';

// ------------------------------------------------------------------ palette (3D: more saturated than the pale 2D atlas, same biome identities)
export const BIO = [];
BIO[CL.GRASS] = hex('#8fbb5c'); BIO[CL.FOREST] = hex('#4e8c3f'); BIO[CL.JUNGLE] = hex('#2f8b3e'); BIO[CL.TAIGA] = hex('#4f7a5e');
BIO[CL.DESERT] = hex('#e3c27c'); BIO[CL.SAVANNA] = hex('#c8b468'); BIO[CL.FARM] = hex('#b8c36a'); BIO[CL.MARSH] = hex('#6f9b80');
BIO[CL.TUNDRA] = hex('#a9b29c'); BIO[CL.SNOW] = hex('#f3f6fa'); BIO[CL.ROCK] = hex('#8f857a');
export const DRYGRASS = hex('#b3b46a'), MEADOW = hex('#78ad55'), HILL = hex('#a59f72'), MOUNT = hex('#7d746b'), SAND = hex('#e4d5a6'), SEABED = hex('#b8a98a');
export const URBAN = hex('#bdb8b0'), ASPHALT = hex('#5d6065'), ARTERIAL = hex('#55585d'), SIDEWALK = hex('#b9b4ab'), OPENRIVER = hex('#7eae63'), RAILLAND = hex('#a8a39a');
export const WATER = hex('#3f86c6'), RIVER = hex('#4a8fcf');
export const BLOCK = {
  res: '#cfc9bd', suburb: '#9cc07a', downtown: '#c4bfb6', offices: '#c2c3c4', industrial: '#b9b6bf', park: '#6fb35a', plaza: '#cbc2b1', market: '#e2c9a0', school: '#d8c8ae',
  hospital: '#dcc3bf', cemetery: '#86b070', stadium: '#9ccf7f', vacant: '#a8bf86', parking: '#9b9a98', police: '#c3c6d6', fire: '#d9bfb4', cityhall: '#d9cfb9',
  worship: '#d6cbb8', busstation: '#bdbccb', trainstation: '#c2c0cc', playground: '#b7cf8a', kindergarten: '#d8c8ae',
};
export const ROAD = [   // half width (m), colour, shoulder colour, markings
  { hw: 12, col: hex('#4a4d52'), sh: hex('#8b8578'), mark: true }, { hw: 5.5, col: hex('#54575c'), sh: hex('#958e80'), mark: true },
  { hw: 3.5, col: hex('#5e6166'), sh: hex('#9c9585'), mark: true }, { hw: 2, col: hex('#a48e6a'), sh: null, mark: false }, { hw: 0.8, col: hex('#b39c76'), sh: null, mark: false },
];
// half the width of a country road as built: motorways and high roads are broad, local roads each a little different
export const roadHalf = r => { const h = SW.hash3(Math.round(r.pts[0]), Math.round(r.pts[1]), 0x21d) / 4294967296; return r.cls === 0 ? 14.5 + h * 2.5 : r.cls === 1 ? 7.5 + h * 3 : r.cls === 2 ? 3.8 + h * 2.2 : r.cls === 3 ? 1.8 + h : 0.8; };
export const KIND = { NONE: 0, FACADE: 1, WATER: 2, ROAD: 3, RAIL: 4, FENCE: 5 };

