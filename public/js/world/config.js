// World dimensions and generation tuning constants (metres unless noted).

export const W = 4194304;            // world size in metres (~4,194 km square)
export const BASE = 4;               // continent-scale noise frequency
export const CITY_CELL = 32768;      // one candidate city per 32 km cell
export const CN = 6;                 // countries: 6x6 jittered Voronoi seeds
export const ROAD_BUCKET = 131072;   // spatial buckets for intercity roads
export const RG = 256, RCS = W / RG; // river drainage grid (16 km cells)
export const RB = 16384;             // river / rail segment buckets
export const FG = 2048, FCS = W / FG; // farmland-belt grid (2 km cells)
export const FARM_M2 = 4500, FARM_EXP = 0.92;   // farmland (fields + pasture) needed per person; big cities import part of their food
export const FOREST_T = 0.16, FARM_T = 0.1;
export const ART = 14, STR = 6.5;    // arterial / street half widths (m)

