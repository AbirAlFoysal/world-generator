// world.js — deterministic, seed-driven world generation (no DOM).
// Everything here is a pure function of the seed, so any tile at any zoom
// can be generated independently and will always match its neighbours.
(function (G) {
  'use strict';

  const W = 4194304;            // world size in metres (~4,194 km square)
  const BASE = 4;               // continent-scale noise frequency
  const CITY_CELL = 32768;      // one candidate city per 32 km cell
  const CN = 6;                 // countries: 6x6 jittered Voronoi seeds
  const ROAD_BUCKET = 131072;   // spatial buckets for intercity roads
  const RG = 256, RCS = W / RG; // river drainage grid (16 km cells)
  const RB = 16384;             // river / rail segment buckets
  const FG = 2048, FCS = W / FG; // farmland-belt grid (2 km cells)
  const FARM_M2 = 4500, FARM_EXP = 0.92;   // farmland (fields + pasture) needed per person; big cities import part of their food
  const FOREST_T = 0.16, FARM_T = 0.1;
  const ART = 14, STR = 6.5;    // arterial / street half widths (m)

  // land-cover / biome classes
  const CL = { WATER: 0, FOREST: 1, FARM: 2, GRASS: 3, ROCK: 4, DESERT: 5, SAVANNA: 6, JUNGLE: 7, TAIGA: 8, TUNDRA: 9, SNOW: 10, MARSH: 11 };
  const CL_NAME = ['Water', 'Temperate forest', 'Farmland', 'Grassland', 'Rocky mountains', 'Desert', 'Savanna', 'Tropical rainforest', 'Taiga (boreal forest)', 'Tundra', 'Snow & ice', 'Wetland / marsh'];
  const TREE_CL = [CL.FOREST, CL.JUNGLE, CL.TAIGA];

  // building uses
  const USES = ['House', 'Apartment block', 'Office tower', 'Warehouse', 'School', 'Hospital', 'Shop', 'Commercial building',
    'Market hall', 'Police station', 'Fire station', 'City hall', 'Place of worship', 'Bus terminal', 'Train station',
    'Barracks', 'Airport terminal', 'Power plant', 'Hangar', 'Control tower', 'Factory',
    'Government office', 'Courthouse', 'Post office', 'University building', 'Public library', 'Museum', 'Theatre', 'Cinema',
    'Shopping mall', 'Hotel', 'Health clinic', 'Sports hall', 'Swimming-pool building', 'Prison block', 'Electrical substation',
    'Water treatment building', 'Grandstand', 'Clubhouse', 'Kindergarten', 'Fuel station', 'Bus depot', 'Telecom tower',
    'Convention centre', 'Parliament', 'Embassy', 'Ministry', 'Data centre', 'Animal house', 'Glasshouse', 'Community centre',
    'Nursing home', 'Recycling centre', 'Water tower', 'Opera house', 'Stables', 'Sewage works building', 'Fairground ride'];
  const U = {
    HOUSE: 0, APT: 1, OFFICE: 2, WAREHOUSE: 3, SCHOOL: 4, HOSPITAL: 5, SHOP: 6, COMMERCIAL: 7, MARKET: 8, POLICE: 9, FIRE: 10,
    CITYHALL: 11, WORSHIP: 12, BUS: 13, TRAIN: 14, BARRACKS: 15, TERMINAL: 16, POWER: 17, HANGAR: 18, TOWER: 19, FACTORY: 20,
    GOV: 21, COURT: 22, POST: 23, UNI: 24, LIB: 25, MUSEUM: 26, THEATRE: 27, CINEMA: 28, MALL: 29, HOTEL: 30, CLINIC: 31, SPORTS: 32,
    POOL: 33, PRISON: 34, SUBST: 35, WATER: 36, STAND: 37, CLUB: 38, KINDER: 39, FUEL: 40, DEPOT: 41, TELECOM: 42, CONV: 43,
    PARL: 44, EMBASSY: 45, MINISTRY: 46, DATA: 47, ZOOH: 48, GLASS: 49, COMM: 50, NURSE: 51, RECYC: 52, WTOWER: 53, OPERA: 54,
    STABLE: 55, SEWAGE: 56, RIDE: 57,
  };
  // every kind of urban facility: label, icon, colour, min zoom for its label, ground colour, big = takes a whole street cell
  const FAC = {
    parliament: { label: 'Parliament', g: '⌂', col: '#5b4b85', z: 12, ground: '#efe9dc', grp: 'Government' },
    ministry: { label: 'Ministry', g: '⌂', col: '#6b5b95', z: 13.5, ground: '#ece8f0', grp: 'Government' },
    govoffice: { label: 'Government offices', g: 'G', col: '#6b5b95', z: 14, ground: '#ece8f0', grp: 'Government' },
    court: { label: 'Courthouse', g: '⚖', col: '#6b5b95', z: 14, ground: '#ece8f0', grp: 'Government' },
    embassy: { label: 'Embassy', g: '⚑', col: '#4b6b95', z: 14.5, ground: '#e6ecd8', grp: 'Government' },
    postoffice: { label: 'Post office', g: '✉', col: '#c9862b', z: 14.5, ground: '#efe8de', grp: 'Government' },
    prison: { label: 'Prison', g: '▦', col: '#555566', z: 13.5, ground: '#e2e1e4', grp: 'Public safety' },
    university: { label: 'University campus', g: 'U', col: '#8d6e3f', z: 12.5, ground: '#efe8dc', big: true, grp: 'Education' },
    kindergarten: { label: 'Kindergarten', g: 'k', col: '#8d6e3f', z: 15, ground: '#f3e8d8', grp: 'Education' },
    library: { label: 'Public library', g: 'L', col: '#7a5c3a', z: 14.3, ground: '#f0e9dc', grp: 'Education' },
    museum: { label: 'Museum', g: 'M', col: '#8a5a9a', z: 13.6, ground: '#efe8e6', grp: 'Culture' },
    theatre: { label: 'Theatre', g: '♪', col: '#a04a7a', z: 14, ground: '#f0e6ea', grp: 'Culture' },
    opera: { label: 'Opera house', g: '♪', col: '#a04a7a', z: 13, ground: '#f0e6ea', grp: 'Culture' },
    cinema: { label: 'Cinema', g: '▶', col: '#a04a7a', z: 14.5, ground: '#ece7ea', grp: 'Culture' },
    zoo: { label: 'Zoo', g: 'Z', col: '#3f7d32', z: 12.5, ground: '#d6eacb', big: true, grp: 'Culture' },
    botanic: { label: 'Botanical garden', g: '✿', col: '#3f7d32', z: 12.5, ground: '#cfe8c4', big: true, grp: 'Culture' },
    clinic: { label: 'Health clinic', g: '+', col: '#d23f3f', z: 14.5, ground: '#f6e6e4', grp: 'Health' },
    nursing: { label: 'Nursing home', g: '+', col: '#c06060', z: 15, ground: '#eef0e2', grp: 'Health' },
    mall: { label: 'Shopping mall', g: 'S', col: '#d9822b', z: 13.5, ground: '#e6e5e3', grp: 'Commerce' },
    hotel: { label: 'Hotel', g: 'H', col: '#b0569a', z: 14.5, ground: '#efe8ec', grp: 'Commerce' },
    convention: { label: 'Convention centre', g: 'C', col: '#5a6fb0', z: 13.5, ground: '#e6e5e3', grp: 'Commerce' },
    fuel: { label: 'Fuel station', g: '⛽', col: '#d4532b', z: 15, ground: '#e3e2e0', grp: 'Transport' },
    busdepot: { label: 'Bus depot', g: 'B', col: '#2a7de1', z: 14.5, ground: '#e3e2e6', grp: 'Transport' },
    pool: { label: 'Swimming pool', g: '≈', col: '#2a8fd0', z: 14, ground: '#dcecd6', grp: 'Sport & leisure' },
    sports: { label: 'Sports centre', g: '◎', col: '#3b6fb6', z: 14, ground: '#dcecd6', grp: 'Sport & leisure' },
    playground: { label: 'Playground', g: '☺', col: '#2f7d32', z: 15.2, ground: '#d3eac8', grp: 'Sport & leisure' },
    community: { label: 'Community centre', g: '☼', col: '#8a6d3b', z: 15, ground: '#efe8de', grp: 'Sport & leisure' },
    racecourse: { label: 'Race course', g: '∩', col: '#3b6fb6', z: 12, ground: '#cfe8c0', big: true, grp: 'Sport & leisure' },
    golf: { label: 'Golf course', g: '⛳', col: '#3f7d32', z: 12.5, ground: '#cde6bd', big: true, grp: 'Sport & leisure' },
    themepark: { label: 'Theme park', g: '✺', col: '#c0392b', z: 12.5, ground: '#efe6e0', big: true, grp: 'Sport & leisure' },
    allotments: { label: 'Allotment gardens', g: '❀', col: '#4a8a3a', z: 13.5, ground: '#dfeacd', big: true, grp: 'Sport & leisure' },
    substation: { label: 'Electrical substation', g: 'ϟ', col: '#8a7a1a', z: 14.5, ground: '#e2e1dc', grp: 'Utilities' },
    watertower: { label: 'Water tower', g: '◍', col: '#2a7fb0', z: 15, ground: '#dcecd6', grp: 'Utilities' },
    telecom: { label: 'Telecom tower', g: '⌁', col: '#666677', z: 14.5, ground: '#e2e1dc', grp: 'Utilities' },
    datacentre: { label: 'Data centre', g: '▤', col: '#555566', z: 14.5, ground: '#e3e2e6', grp: 'Utilities' },
    recycling: { label: 'Recycling centre', g: '♻', col: '#4a8a4a', z: 14.5, ground: '#e3e0d6', grp: 'Utilities' },
    waterworks: { label: 'Water treatment works', g: '◍', col: '#2a7fb0', z: 13, ground: '#e4e8ea', big: true, grp: 'Utilities' },
    sewage: { label: 'Sewage treatment works', g: '◌', col: '#6a7a5a', z: 13, ground: '#e6e6e0', big: true, grp: 'Utilities' },
    landfill: { label: 'Landfill & waste depot', g: '▲', col: '#8a6a3a', z: 13, ground: '#e3dccb', big: true, grp: 'Utilities' },
  };
  const MINISTRIES = ['Finance', 'Foreign Affairs', 'Defence', 'Health', 'Education', 'Transport', 'Agriculture', 'Justice', 'Interior', 'Energy', 'Culture', 'Trade'];
  const BUSINESS = ['Restaurant', 'Café', 'Bakery', 'Pharmacy', 'Supermarket', 'Bank', 'Hotel', 'Bookshop', 'Clothing store',
    'Hardware store', 'Fuel station', 'Post office', 'Gym', 'Cinema', 'Barber'];

  // ---------------------------------------------------------------- hashing
  function strHash(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function hash3(a, b, c) {
    let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1) ^ Math.imul(c | 0, 0x9e3779b9);
    h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
    return (h ^ (h >>> 16)) >>> 0;
  }
  function rnd3(a, b, c) { return hash3(a, b, c) / 4294967296; }
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

  // ---------------------------------------------------------------- noise
  const GX = [1, -1, 1, -1, 1.4142, -1.4142, 0, 0];
  const GY = [1, 1, -1, -1, 0, 0, 1.4142, -1.4142];
  function noise2(x, y, s) {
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
  function fbm(x, y, oct, s) {
    let sum = 0, amp = 0.5, f = 1;
    for (let i = 0; i < oct; i++) {
      sum += amp * noise2(x * f + i * 17.17, y * f - i * 9.31, s + i * 1013);
      amp *= 0.5; f *= 2;
    }
    return sum;
  }

  // ---------------------------------------------------------------- polyline index
  function buildIndex(polys) {
    const m = new Map();
    polys.forEach((pl, pi) => {
      const P = pl.p;
      for (let s = 0; s < P.length / 2 - 1; s++) {
        const key = Math.floor(P[s * 2] / RB) + Math.floor(P[s * 2 + 1] / RB) * 4096;
        let b = m.get(key);
        if (!b) m.set(key, b = []);
        b.push(pi, s);
      }
    });
    return m;
  }
  // distance from (x,y) to the nearest polyline edge (minus half width); sets G._hit
  function indexDist(index, polys, x, y, halfW) {
    const bi = Math.floor(x / RB), bj = Math.floor(y / RB);
    let best = 1e9, hit = null, seg = -1;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const b = index.get((bi + di) + (bj + dj) * 4096);
      if (!b) continue;
      for (let t = 0; t < b.length; t += 2) {
        const pl = polys[b[t]], s = b[t + 1], P = pl.p;
        const ax = P[s * 2], ay = P[s * 2 + 1], vx = P[s * 2 + 2] - ax, vy = P[s * 2 + 3] - ay;
        const wx = x - ax, wy = y - ay, L = vx * vx + vy * vy;
        const u = L > 0 ? clamp((wx * vx + wy * vy) / L, 0, 1) : 0;
        const dx = wx - vx * u, dy = wy - vy * u;
        const d = Math.sqrt(dx * dx + dy * dy) - (pl.w ? pl.w[s] * 0.5 : halfW);
        if (d < best) { best = d; hit = pl; seg = s; }
      }
    }
    indexDist.hit = hit; indexDist.seg = seg;
    return best;
  }

  // ---------------------------------------------------------------- route geometry (roads & railways)
  // binary min-heap of node ids keyed by priority
  class RHeap {
    constructor() { this.id = []; this.k = []; }
    get size() { return this.id.length; }
    push(v, key) {
      const I = this.id, K = this.k; let i = I.length; I.push(v); K.push(key);
      while (i > 0) { const p = (i - 1) >> 1; if (K[p] <= key) break; I[i] = I[p]; K[i] = K[p]; i = p; }
      I[i] = v; K[i] = key;
    }
    pop() {
      const I = this.id, K = this.k, top = I[0], lv = I.pop(), lk = K.pop(), n = I.length;
      if (n) {
        let i = 0;
        for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && K[c + 1] < K[c]) c++; if (K[c] >= lk) break; I[i] = I[c]; K[i] = K[c]; i = c; }
        I[i] = lv; K[i] = lk;
      }
      return top;
    }
  }
  // Douglas-Peucker simplification of a flat [x,y,...] polyline
  function simplifyLine(P, tol) {
    const n = P.length / 2;
    if (n < 3) return Array.from(P);
    const keep = new Uint8Array(n); keep[0] = keep[n - 1] = 1;
    const st = [[0, n - 1]];
    while (st.length) {
      const [a, b] = st.pop();
      const ax = P[a * 2], ay = P[a * 2 + 1], vx = P[b * 2] - ax, vy = P[b * 2 + 1] - ay, L = Math.hypot(vx, vy) || 1;
      let best = -1, bd = tol;
      for (let k = a + 1; k < b; k++) { const d = Math.abs((P[k * 2] - ax) * vy - (P[k * 2 + 1] - ay) * vx) / L; if (d > bd) { bd = d; best = k; } }
      if (best >= 0) { keep[best] = 1; st.push([a, best], [best, b]); }
    }
    const out = [];
    for (let k = 0; k < n; k++) if (keep[k]) out.push(P[k * 2], P[k * 2 + 1]);
    return out;
  }
  // replace every corner by a circular arc of radius R (less only where the straights are too short):
  // real alignments are straights joined by curves, which trains and fast traffic need
  function filletLine(P, R, step) {
    const n = P.length / 2;
    if (n < 3) return Array.from(P);
    const out = [P[0], P[1]];
    let px = P[0], py = P[1];           // where the previous curve ended
    for (let k = 1; k < n - 1; k++) {
      const bx = P[k * 2], by = P[k * 2 + 1], cx = P[k * 2 + 2], cy = P[k * 2 + 3];
      const ux = bx - px, uy = by - py, la = Math.hypot(ux, uy), wx = cx - bx, wy = cy - by, lb = Math.hypot(wx, wy);
      if (la < 1 || lb < 1) continue;
      const cosT = (ux * wx + uy * wy) / (la * lb), th = Math.acos(Math.max(-1, Math.min(1, cosT)));   // deflection angle
      if (th < 0.002) continue;
      const tt = Math.tan(th / 2);
      const T = Math.min(R * tt, la * (k === 1 ? 0.95 : 0.5), lb * (k === n - 2 ? 0.95 : 0.5)), r = T / tt;
      const sx = bx - ux / la * T, sy = by - uy / la * T, ex = bx + wx / lb * T, ey = by + wy / lb * T;
      // centre of the arc: from the start point, perpendicular towards the inside of the bend
      const side = Math.sign(ux * wy - uy * wx), nx = -uy / la * side, ny = ux / la * side;
      const ox = sx + nx * r, oy = sy + ny * r;
      const a0 = Math.atan2(sy - oy, sx - ox), m = Math.max(1, Math.ceil(r * th / step));
      out.push(sx, sy);
      for (let q = 1; q < m; q++) { const a = a0 + side * th * q / m; out.push(ox + Math.cos(a) * r, oy + Math.sin(a) * r); }
      out.push(ex, ey);
      px = ex; py = ey;
    }
    out.push(P[n * 2 - 2], P[n * 2 - 1]);
    return out;
  }
  // even spacing along a polyline
  function resampleLine(P, step) {
    const n = P.length / 2, out = [P[0], P[1]];
    let carry = 0;
    for (let k = 0; k < n - 1; k++) {
      const ax = P[k * 2], ay = P[k * 2 + 1], bx = P[k * 2 + 2], by = P[k * 2 + 3], L = Math.hypot(bx - ax, by - ay);
      let t = step - carry;
      while (t < L) { out.push(ax + (bx - ax) * t / L, ay + (by - ay) * t / L); t += step; }
      carry = L - (t - step);
    }
    const lx = out[out.length - 2], ly = out[out.length - 1], ex = P[n * 2 - 2], ey = P[n * 2 - 1];
    if (Math.hypot(ex - lx, ey - ly) < step * 0.35 && out.length > 2) { out[out.length - 2] = ex; out[out.length - 1] = ey; }
    else out.push(ex, ey);
    return out;
  }
  // split segments longer than step, keeping every vertex (so curves keep their shape)
  function densifyLine(P, step) {
    const out = [P[0], P[1]];
    for (let k = 0; k + 3 < P.length; k += 2) {
      const ax = P[k], ay = P[k + 1], bx = P[k + 2], by = P[k + 3], m = Math.ceil(Math.hypot(bx - ax, by - ay) / step);
      for (let q = 1; q <= m; q++) out.push(ax + (bx - ax) * q / m, ay + (by - ay) * q / m);
    }
    return out;
  }
  // minimum curve radius along a polyline (from three consecutive points)
  function minRadius(P) {
    let m = 1e12;
    for (let k = 2; k + 3 < P.length; k += 2) {
      const ax = P[k - 2], ay = P[k - 1], bx = P[k], by = P[k + 1], cx = P[k + 2], cy = P[k + 3];
      const cr = Math.abs((bx - ax) * (cy - ay) - (by - ay) * (cx - ax));
      if (cr < 1e-6) continue;
      m = Math.min(m, Math.hypot(bx - ax, by - ay) * Math.hypot(cx - bx, cy - by) * Math.hypot(cx - ax, cy - ay) / (2 * cr));
    }
    return m;
  }

  // ---------------------------------------------------------------- names
  const SYL = ['ka', 'ri', 'to', 'mel', 'an', 'bor', 'va', 'len', 'dor', 'si', 'ra', 'mo', 'tel', 'ul', 'ze', 'fa',
    'gro', 'ne', 'po', 'lis', 'ta', 'ver', 'ham', 'ost', 'nik', 'bel', 'cor', 'dra', 'eth', 'fin', 'gar', 'hol',
    'isk', 'jor', 'kel', 'lun', 'mar', 'nor', 'oda', 'pra', 'qua', 'ros', 'sar', 'tur', 'umb', 'vel', 'wen', 'xa',
    'yor', 'zan', 'bra', 'chi', 'del', 'esh', 'fla', 'gan', 'hel', 'ila', 'kra', 'lom', 'mir', 'nal', 'or', 'pel',
    'ran', 'sol', 'tam', 'ur', 'vin', 'wal', 'yen', 'zor', 'aru', 'bea', 'cel', 'dun', 'el', 'fos', 'gil', 'sha',
    'tho', 'kai', 'mun', 'res', 'lia', 'quo', 'bri', 'sto', 'ven', 'har'];
  const CITY_SUF = ['ton', 'burg', 'ville', 'grad', 'polis', 'stad', 'ford', 'mouth', 'heim', 'ia', 'era', 'ov',
    'by', 'wick', 'sk', 'port', 'dale', 'mont', 'haven', 'abad', 'pur', 'ase', 'ino'];
  const COUNTRY_SUF = ['ia', 'land', 'stan', 'a', 'ora', 'onia', 'mark', 'ar', 'eth', 'ica', 'ovia', 'esh'];
  const DIST_PRE = ['Old ', 'New ', 'North ', 'South ', 'East ', 'West ', 'Upper ', 'Lower ', '', '', '', '', '', ''];
  const DIST_SUF = [' Heights', ' Park', ' Hill', ' Quarter', ' Gardens', ' Square', ' Market', ' Docks', ' Green',
    ' Village', ' Row', ' Commons', ' Fields', ' Bay', ' Gate', '', '', '', '', ''];
  const POI_SUF = {
    park: [' Park', ' Gardens', ' Green', ' Commons', ' Meadow', ' Playground'],
    plaza: [' Plaza', ' Square'], market: [' Market', ' Bazaar', ' Market Square', ' Food Market', ' Flea Market'],
    school: [' School', ' Academy', ' High School', ' Primary School', ' College'], hospital: [' General Hospital', ' Medical Center', ' Hospital'],
    cemetery: [' Cemetery', ' Memorial Gardens'], stadium: [' Stadium', ' Arena', ' Sports Park'],
    police: [' Police Station', ' Police Precinct'], fire: [' Fire Station', ' Fire & Rescue'],
    worship: [' Cathedral', ' Mosque', ' Temple', ' Church', ' Synagogue', ' Shrine'], busstation: [' Bus Terminal', ' Bus Station'],
    trainstation: [' Central Station', ' Railway Station'], parking: [' Parking'], cityhall: [' City Hall'],
    govoffice: [' Government Offices', ' Civic Centre', ' Administration Building', ' Tax Office'], court: [' Law Courts', ' Courthouse', ' Court of Justice'],
    postoffice: [' Post Office'], prison: [' Prison', ' Correctional Facility'], university: [' University', ' Institute of Technology', ' State University'],
    kindergarten: [' Kindergarten', ' Nursery School'], library: [' Public Library', ' Library'], museum: [' Museum', ' Art Gallery', ' History Museum', ' Science Museum'],
    theatre: [' Theatre', ' Playhouse'], cinema: [' Cinema', ' Cineplex'], botanic: [' Botanical Garden'], clinic: [' Health Clinic', ' Medical Centre', ' Polyclinic'],
    nursing: [' Care Home', ' Senior Residence'], mall: [' Mall', ' Shopping Centre', ' Plaza Mall'], hotel: [' Grand Hotel', ' Hotel', ' Inn & Suites'],
    convention: [' Convention Centre', ' Expo Centre'], fuel: [' Fuel'], busdepot: [' Bus Depot'], pool: [' Swimming Pool', ' Aquatic Centre', ' Lido'],
    sports: [' Sports Centre', ' Leisure Centre', ' Athletics Ground'], playground: [' Playground'], community: [' Community Centre'],
    golf: [' Golf Club', ' Golf & Country Club'], themepark: [' Adventure Park', ' Fun Park', ' Land'], allotments: [' Allotments', ' Community Gardens'],
    substation: [' Substation'], watertower: [' Water Tower'], telecom: [' TV Tower', ' Telecom Tower'], datacentre: [' Data Centre'],
    recycling: [' Recycling Centre'], waterworks: [' Waterworks'], sewage: [' Wastewater Plant'], landfill: [' Landfill'],
    ministry: [''], parliament: [''], embassy: [''], opera: [''], zoo: [''], racecourse: [''],
  };

  // ---- the long tail of real-world building types: one line each.
  // key|label|group|glyph|minPop|perPop|cap|ringFrom|ringTo|form|minFloors|maxFloors|grounds|name suffixes
  // forms: c compound, s small, h hall, t tower, w two wings, x towers in a park, d domed, m metro entrance
  const GEN_TABLE = `
dormitory|Student dormitory|Housing|D|150000|300000|10|.25|.7|t|5|10|green| Student Halls; Dormitory; Student Residences
hostel|Hostel|Housing|h|50000|150000|8|0|.4|c|3|6|-| Youth Hostel; Backpackers; Hostel
guesthouse|Guest house|Housing|g|8000|40000|10|.1|.6|s|2|3|green| Guest House; Inn; Lodge
rescomplex|Residential complex|Housing|R|200000|150000|20|.3|.85|x|10|22|green| Residences; Towers; Park Residences; Gardens
orphanage|Orphanage|Housing|o|50000|500000|3|.3|.8|c|2|3|green| Children's Home; Orphanage
shelter|Homeless shelter|Housing|s|100000|400000|6|.1|.5|c|2|4|-| Shelter; Night Shelter
staffquarters|Staff quarters|Housing|q|100000|1000000|4|.4|.9|w|3|4|green| Staff Quarters
supermarket|Supermarket|Commerce|S|5000|15000|40|.1|.85|h|1|1|lot| Supermarket; Hypermarket; Foods; Fresh Market
deptstore|Department store|Commerce|D|80000|400000|6|0|.25|c|4|7|-| Department Store; & Sons; Galleria
arcade|Shopping arcade|Commerce|A|30000|200000|6|0|.3|h|1|2|-| Arcade; Passage; Shopping Arcade
cardealer|Car dealership|Commerce|C|30000|100000|12|.4|.9|h|1|1|lot| Motors; Auto Centre; Car Showroom
bizcentre|Business centre|Commerce|B|100000|300000|10|0|.35|t|8|20|lot| Business Centre; Trade Tower; Business Park
coworking|Coworking space|Commerce|W|50000|200000|8|0|.4|c|3|6|-| Hub; Works; Coworking
exhibition|Exhibition hall|Commerce|E|300000|2000000|3|.3|.8|h|1|2|lot| Exhibition Halls; Fairgrounds
casino|Casino|Commerce|$|500000|3000000|3|0|.4|c|3|8|lot| Casino; Grand Casino
foodcourt|Restaurant complex|Commerce|F|50000|200000|6|0|.5|h|1|2|lot| Food Hall; Eatery Court; Food Village
restaurant|Restaurant|Commerce|r|5000|10000|50|0|.8|s|1|2|-| Grill; Kitchen; Bistro; Restaurant; Diner
cafe|Café|Commerce|c|5000|15000|40|0|.7|s|1|1|-| Coffee House; Café; Tea Room
bank|Bank|Commerce|$|10000|30000|30|0|.6|c|2|4|-| Bank; Savings Bank; Commercial Bank
pharmacy|Pharmacy|Health|+|3000|10000|50|0|.8|s|1|1|-| Pharmacy; Chemist
medcentre|Medical centre|Health|+|20000|80000|20|.1|.8|c|3|5|lot| Medical Centre; Health Centre
dental|Dental clinic|Health|+|5000|25000|20|0|.7|s|1|2|-| Dental Clinic; Dentistry
vet|Veterinary clinic|Health|v|5000|50000|10|.2|.9|s|1|1|lot| Veterinary Clinic; Animal Hospital
maternity|Maternity hospital|Health|+|150000|1000000|4|.2|.7|c|4|8|lot| Maternity Hospital; Women's Hospital
psychiatric|Psychiatric hospital|Health|+|300000|2000000|3|.5|.9|w|2|4|green| Psychiatric Hospital; Mental Health Centre
rehab|Rehabilitation centre|Health|+|150000|1000000|4|.4|.9|c|2|4|green| Rehabilitation Centre
diagnostic|Diagnostic centre|Health|+|50000|300000|6|.1|.6|c|2|4|lot| Diagnostic Centre; Imaging Centre
bloodbank|Blood bank|Health|+|200000|2000000|3|.1|.6|s|2|2|lot| Blood Bank; Blood Donation Centre
medlab|Medical laboratory|Health|+|100000|600000|5|.2|.7|c|2|3|lot| Medical Laboratory; Pathology Lab
ambulance|Ambulance station|Health|+|20000|120000|12|.1|.8|s|1|1|pad| Ambulance Station
morgue|City morgue|Health|+|500000|5000000|2|.3|.8|s|2|2|lot| Morgue; Forensic Institute
emshelter|Emergency shelter|Public safety|!|200000|1000000|6|.2|.8|s|1|1|green| Emergency Shelter; Civil Protection Shelter
college|College|Education|C|30000|200000|8|.2|.7|c|3|5|green| College; Sixth-Form College
techcollege|Technical college|Education|T|80000|400000|5|.3|.8|w|2|4|lot| Technical College; Polytechnic
vocational|Vocational school|Education|V|40000|200000|8|.3|.85|c|2|3|lot| Vocational School; Trade School
training|Training centre|Education|T|80000|500000|5|.2|.8|c|2|4|lot| Training Centre; Skills Centre
research|Research institute|Education|R|200000|1000000|5|.3|.8|w|3|6|green| Research Institute; Institute of Science
laboratory|Laboratory building|Education|L|300000|1500000|4|.3|.8|c|2|4|lot| Laboratories; Research Labs
observatory|Observatory|Education|O|300000|3000000|2|.85|1|d|1|2|green| Observatory
sciencecentre|Science centre|Culture|S|500000|3000000|2|.1|.6|c|2|3|pad| Science Centre; Discovery Centre
planetarium|Planetarium|Culture|P|700000|5000000|2|.1|.6|d|1|2|pad| Planetarium
examcentre|Examination centre|Education|E|300000|2000000|2|.2|.7|h|1|2|lot| Examination Centre
musicschool|Music school|Education|♪|50000|400000|4|.1|.6|c|2|3|-| School of Music; Conservatory
artschool|Art school|Education|A|100000|600000|3|.1|.6|c|2|4|-| School of Art; Academy of Fine Arts
boarding|Boarding school|Education|B|100000|800000|3|.6|.95|w|3|4|turf| Boarding School; Academy
metro|Metro station|Transport|M|1000000|120000|60|0|.7|m|1|1|pad| Station
tramdepot|Tram depot|Transport|T|300000|1500000|3|.4|.8|h|1|1|lot| Tram Depot
raildepot|Railway depot|Transport|R|150000|2000000|3|.5|.9|h|1|2|gravel| Railway Depot; Rail Yard
railworks|Railway maintenance works|Transport|R|400000|3000000|2|.5|.9|h|1|2|gravel| Railway Works
parkgarage|Parking garage|Transport|P|50000|100000|30|0|.4|c|4|8|-| Car Park; Parking Garage
trafficctl|Transport control centre|Transport|C|500000|5000000|2|.2|.7|c|3|5|lot| Traffic Control Centre
taxi|Taxi stand|Transport|t|50000|200000|10|0|.5|s|1|1|pad| Taxi Rank
inspection|Vehicle inspection centre|Transport|I|50000|400000|5|.5|.95|h|1|1|lot| Vehicle Testing Centre
drivingschool|Driving school|Transport|d|20000|150000|8|.3|.9|s|1|1|pad| Driving School
boiler|Boiler house|Utilities|b|50000|500000|6|.3|.9|s|2|2|gravel| Heating Plant; Boiler House
pumping|Water pumping station|Utilities|p|10000|100000|8|.3|.95|s|1|1|green| Pumping Station
generator|Generator house|Utilities|g|30000|500000|4|.3|.9|s|1|1|gravel| Generator House
incinerator|Waste incineration plant|Utilities|I|500000|4000000|2|.8|1|w|3|5|gravel| Energy-from-Waste Plant; Incinerator
recyclingplant|Recycling plant|Utilities|♻|300000|2000000|3|.75|1|h|1|2|gravel| Recycling Plant
maintdepot|Municipal maintenance depot|Utilities|m|30000|300000|6|.5|.95|h|1|1|gravel| Works Depot
distribution|Distribution centre|Industry|D|100000|300000|12|.65|1|h|1|2|lot| Distribution Centre; Fulfilment Centre
logistics|Logistics centre|Industry|L|300000|1000000|6|.7|1|h|1|2|lot| Logistics Park; Freight Terminal
coldstore|Cold storage facility|Industry|C|100000|600000|5|.6|1|h|1|2|lot| Cold Store
foodplant|Food processing plant|Industry|F|50000|400000|6|.6|1|h|1|3|lot| Foods; Dairy Works; Canning Factory
brewery|Brewery|Industry|B|50000|600000|4|.4|.95|c|2|4|lot| Brewery
distillery|Distillery|Industry|D|150000|2000000|2|.5|.95|c|2|3|lot| Distillery
chemical|Chemical plant|Industry|C|500000|3000000|2|.85|1|w|2|4|gravel| Chemicals; Chemical Works
workshop|Industrial workshop|Industry|W|10000|50000|20|.5|1|s|1|2|lot| Workshop; Engineering; Metalworks
manufacturing|Manufacturing plant|Industry|M|50000|200000|12|.6|1|h|1|3|lot| Manufacturing; Industries; Works
printing|Printing house|Media|P|100000|800000|3|.4|.9|h|2|2|lot| Printing House; Press
arena|Indoor arena|Sport & leisure|A|300000|2000000|3|.2|.8|h|2|3|lot| Arena; Dome; Indoor Arena
gymnasium|Gymnasium|Sport & leisure|G|10000|60000|15|.2|.8|h|1|2|-| Sports Hall; Gymnasium
fitness|Fitness centre|Sport & leisure|F|10000|30000|25|0|.7|c|1|3|-| Fitness; Gym; Health Club
sportsclub|Sports club|Sport & leisure|S|10000|80000|10|.4|.95|s|1|2|turf| Sports Club; Athletic Club; Football Club
bowling|Bowling alley|Sport & leisure|B|50000|300000|5|.2|.8|h|1|1|lot| Bowl; Bowling Centre
icerink|Ice rink|Sport & leisure|I|100000|1000000|3|.2|.8|h|1|2|lot| Ice Rink; Ice Arena
tennis|Indoor tennis centre|Sport & leisure|T|100000|800000|4|.3|.9|h|1|1|court| Tennis Centre; Tennis Club
squash|Squash centre|Sport & leisure|Q|200000|2000000|3|.2|.8|s|1|2|-| Squash Club
martialarts|Martial arts centre|Sport & leisure|K|30000|200000|6|.1|.7|s|1|2|-| Dojo; Martial Arts Centre
boxing|Boxing gym|Sport & leisure|X|50000|400000|4|.1|.7|s|1|2|-| Boxing Club
yoga|Yoga studio|Sport & leisure|Y|30000|150000|8|0|.6|s|1|1|-| Yoga Studio
recreation|Recreation centre|Sport & leisure|R|30000|200000|8|.2|.8|c|2|2|green| Recreation Centre; Leisure Centre
gamearcade|Gaming arcade|Sport & leisure|G|50000|300000|6|0|.5|s|1|2|-| Arcade; Game Zone
waterpark|Water park|Sport & leisure|W|500000|4000000|2|.5|.95|h|1|1|pools| Water Park; Aqua Park
indoorplay|Indoor playground|Sport & leisure|P|50000|300000|6|.1|.7|h|1|1|lot| Play Centre; Kids Zone
youth|Youth centre|Sport & leisure|Y|20000|150000|8|.2|.8|c|2|2|court| Youth Centre; Youth Club
scouthut|Scout hut|Sport & leisure|S|5000|50000|8|.4|.95|s|1|1|green| Scout Hut; Scout Hall
monastery|Monastery|Religion & memorial|†|100000|2000000|2|.75|1|w|2|2|green| Monastery; Abbey
convent|Convent|Religion & memorial|†|200000|3000000|2|.5|.95|w|2|3|green| Convent
chapel|Chapel|Religion & memorial|✝|5000|40000|10|.1|.9|s|1|1|green| Chapel
pagoda|Pagoda|Religion & memorial|⛩|300000|3000000|2|.2|.8|s|5|7|pad| Pagoda
relschool|Religious school|Education|R|30000|200000|6|.1|.8|c|2|3|court| Religious School; Seminary; Madrasa
culturalcentre|Cultural centre|Culture|C|50000|400000|5|0|.6|c|2|4|pad| Cultural Centre; Arts Centre
artgallery|Art gallery|Culture|A|50000|300000|6|0|.5|c|2|3|-| Art Gallery; Gallery of Modern Art
gallery|Exhibition gallery|Culture|E|300000|2000000|3|0|.5|h|1|2|-| Exhibition Gallery; Kunsthalle
archive|Archive|Culture|A|200000|3000000|2|.2|.7|c|3|5|lot| City Archives; National Archives
heritage|Heritage centre|Culture|H|30000|500000|3|0|.6|c|2|2|green| Heritage Centre
memorial|Memorial hall|Religion & memorial|M|100000|1000000|3|0|.6|c|1|2|green| Memorial Hall; War Memorial
mausoleum|Mausoleum|Religion & memorial|M|500000|5000000|2|.2|.8|s|2|2|green| Mausoleum
crematorium|Crematorium|Religion & memorial|C|50000|1000000|3|.6|1|c|1|2|green| Crematorium
funeralhome|Funeral home|Services|F|10000|60000|10|.1|.9|s|1|2|lot| Funeral Home; Funeral Services
taxoffice|Tax office|Government|T|30000|300000|5|0|.6|c|3|6|lot| Tax Office; Revenue Office
immigration|Immigration office|Government|I|300000|2000000|3|0|.6|c|3|5|lot| Immigration Office
passport|Passport office|Government|P|200000|2000000|3|0|.6|c|2|4|lot| Passport Office
customs|Customs house|Government|C|20000|2000000|2|0|.5|c|2|4|lot| Customs House
registry|Registry office|Government|R|20000|200000|5|0|.6|c|2|3|-| Registry Office; Civil Registry
election|Election commission|Government|E|0|99000000|1|0|.4|c|3|5|lot| Election Commission
civildef|Civil defence centre|Public safety|C|200000|2000000|3|.2|.8|c|2|3|lot| Civil Defence Centre
publicsvc|Public service centre|Government|P|20000|150000|8|.1|.8|c|2|3|lot| Public Service Centre; Citizens' Office
detention|Detention centre|Public safety|D|1000000|5000000|2|.8|1|w|2|3|wall| Detention Centre
militaryhq|Military headquarters|Public safety|★|0|99000000|1|.1|.6|c|5|8|gravel| Defence Headquarters
milacademy|Military academy|Public safety|★|2000000|5000000|1|.6|.95|w|3|4|turf| Military Academy
weather|Weather station|Media|W|100000|3000000|2|.8|1|s|1|1|green| Weather Station; Meteorological Station
radio|Radio station|Media|R|100000|1000000|4|.1|.7|c|2|4|-| Radio; FM Studios
tvstudio|Television studio|Media|T|300000|2000000|3|.2|.8|h|2|3|lot| Television Studios; TV Centre
broadcasting|Broadcasting centre|Media|B|1000000|5000000|2|.1|.6|t|8|15|lot| Broadcasting House; Media Centre
filmstudio|Film studio|Media|F|1000000|5000000|2|.6|.95|h|2|3|lot| Film Studios
recording|Recording studio|Media|R|100000|600000|4|0|.6|s|2|2|-| Recording Studios; Sound Studio
newspaper|Newspaper office|Media|N|50000|500000|4|0|.5|c|4|8|-| Times; Herald; Daily News; Gazette
restroom|Public toilets|Services|WC|20000|50000|20|0|.8|s|1|1|green| Public Toilets
laundry|Laundromat|Services|L|20000|80000|12|0|.8|s|1|1|-| Laundry; Laundromat
bathhouse|Bathhouse|Services|B|50000|300000|4|0|.7|c|1|2|-| Baths; Bathhouse; Hammam
sauna|Sauna|Services|S|50000|400000|4|0|.7|s|1|1|green| Sauna
`;
  const GEN = {};
  const GROUP_COLOR = { Housing: '#8a6d3b', Commerce: '#d9822b', Health: '#d23f3f', Education: '#8d6e3f', Transport: '#2a7de1', Industry: '#7a6a5a',
    Utilities: '#6a7a8a', 'Sport & leisure': '#3b6fb6', 'Religion & memorial': '#8a6d3b', Culture: '#a04a7a', Government: '#6b5b95', 'Public safety': '#555566',
    Services: '#3f8a7a', Media: '#7a5aa0' };
  const GROUP_GROUND = { Housing: '#e9e6dd', Commerce: '#ece6dc', Health: '#f4e6e4', Education: '#f0e9dc', Transport: '#e4e3ea', Industry: '#e9e6ee',
    Utilities: '#e2e1dc', 'Sport & leisure': '#dcecd6', 'Religion & memorial': '#ebe7dd', Culture: '#efe8e6', Government: '#ece8f0', 'Public safety': '#e5e4e8',
    Services: '#e6ece8', Media: '#ece8f0' };
  const USE_GRP = USES.map(() => null);
  Object.assign(USE_GRP, ['Housing', 'Housing', 'Commerce', 'Industry', 'Education', 'Health', 'Commerce', 'Commerce', 'Commerce', 'Public safety', 'Public safety',
    'Government', 'Religion & memorial', 'Transport', 'Transport', 'Public safety', 'Transport', 'Utilities', 'Transport', 'Transport', 'Industry',
    'Government', 'Government', 'Services', 'Education', 'Culture', 'Culture', 'Culture', 'Culture', 'Commerce', 'Commerce', 'Health', 'Sport & leisure',
    'Sport & leisure', 'Public safety', 'Utilities', 'Utilities', 'Sport & leisure', 'Sport & leisure', 'Education', 'Commerce', 'Transport', 'Utilities', 'Commerce',
    'Government', 'Government', 'Government', 'Utilities', 'Culture', 'Industry', 'Services', 'Health', 'Utilities', 'Utilities', 'Culture', 'Sport & leisure', 'Utilities', 'Sport & leisure']);
  for (const line of GEN_TABLE.trim().split('\n')) {
    const f = line.split('|');
    const g = { key: f[0], label: f[1], grp: f[2], glyph: f[3], min: +f[4], per: +f[5], cap: +f[6], r0: +f[7], r1: +f[8], form: f[9], fmin: +f[10], fmax: +f[11], back: f[12], suf: f[13].split(';').map(x => ' ' + x.trim()) };
    g.use = USES.length; USES.push(f[1]); USE_GRP.push(f[2]);
    GEN[g.key] = g;
    FAC[g.key] = { label: g.label, g: g.glyph, col: GROUP_COLOR[g.grp], z: g.min >= 300000 ? 14.3 : 15, ground: GROUP_GROUND[g.grp], grp: g.grp, gen: true };
    POI_SUF[g.key] = g.suf;
  }
  // forms of homes and variants of industrial buildings (structure vs. use, kept apart)
  const WAREHOUSE_KINDS = ['Warehouse', 'Distribution centre', 'Logistics warehouse', 'Cold storage facility', 'Agricultural warehouse', 'Maintenance depot', 'Builders’ merchant'];
  const FACTORY_KINDS = ['Factory', 'Manufacturing plant', 'Food processing plant', 'Brewery', 'Textile mill', 'Furniture factory', 'Chemical plant', 'Industrial workshop', 'Printing works', 'Metalworks'];
  const STREET_V = ['Avenue', 'Boulevard', 'Road', 'Way'], STREET_H = ['Street', 'Road', 'Lane', 'Drive'];
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

  function makeLanguage(r) {
    const syl = [], used = new Set();
    while (syl.length < 14) { const s = SYL[Math.floor(r() * SYL.length)]; if (!used.has(s)) { used.add(s); syl.push(s); } }
    const suf = [];
    for (let i = 0; i < 4; i++) suf.push(CITY_SUF[Math.floor(r() * CITY_SUF.length)]);
    return { syl, suf, csuf: COUNTRY_SUF[Math.floor(r() * COUNTRY_SUF.length)] };
  }
  function makeWord(lang, r, n) {
    let w = '';
    for (let i = 0; i < n; i++) w += lang.syl[Math.floor(r() * lang.syl.length)];
    return w;
  }
  function cityName(lang, r) {
    const n = r() < 0.65 ? 2 : (r() < 0.6 ? 1 : 3);
    let w = makeWord(lang, r, n);
    if (n < 3 && r() < 0.45) w += lang.suf[Math.floor(r() * lang.suf.length)];
    if (w.length < 4) w += lang.syl[Math.floor(r() * lang.syl.length)];
    return cap(w);
  }

  // spiral of cells around a city centre (where civic buildings go)
  const SPIRAL = [];
  for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) SPIRAL.push([i, j]);
  SPIRAL.sort((a, b) => (a[0] * a[0] + a[1] * a[1]) - (b[0] * b[0] + b[1] * b[1]) || Math.atan2(a[1], a[0]) - Math.atan2(b[1], b[0]));

  class Heap {
    constructor() { this.k = []; this.v = []; }
    get size() { return this.k.length; }
    push(v, k) {
      const K = this.k, V = this.v; let i = K.length; K.push(k); V.push(v);
      while (i > 0) { const p = (i - 1) >> 1; if (V[p] <= v) break; K[i] = K[p]; V[i] = V[p]; i = p; }
      K[i] = k; V[i] = v;
    }
    pop() {
      const K = this.k, V = this.v, top = K[0], lk = K.pop(), lv = V.pop(), n = K.length;
      if (n) {
        let i = 0;
        for (;;) {
          let c = 2 * i + 1; if (c >= n) break;
          if (c + 1 < n && V[c + 1] < V[c]) c++;
          if (V[c] >= lv) break;
          K[i] = K[c]; V[i] = V[c]; i = c;
        }
        K[i] = lk; V[i] = lv;
      }
      return top;
    }
  }

  // ======================================================================
  class World {
    constructor(seedStr, opts) {
      this.seedStr = String(seedStr);
      // checked road & rail alignments from an earlier visit (same seed, same code), so the realism guard runs once
      this._net = opts && opts.net ? World.importNet(opts.net) : null;
      this._netOut = new Map();
      this.S = strHash(this.seedStr) % 1000000007;
      this.rails = []; this.railIndex = new Map();
      this.genCountries();
      this.genRivers();
      this.genCities();
      this.farm = new Uint8Array(FG * FG);
      this.genSites();
      this.genPorts();
      this.genRoads();
      this.genFarm();
      this.genNature();
      this.genPlaces();
      this.genVillageFarms();
      this.indexRoads();
      this.indexPlaces();
      this.genRails();
      this.genStops();
      this.genFerries();
      for (const c of this.cities) { c.cells = new Map(); }   // recompute layouts now rails exist
    }

    // network cache: one Float32Array of all points + an index, small enough for IndexedDB
    exportNet() {
      const keys = [], idx = [], parts = []; let off = 0;
      for (const [k, v] of this._netOut) { keys.push(k); if (v === null) idx.push(-1, 0, 0); else { idx.push(off, v.P.length, v.hp); parts.push(v.P); off += v.P.length; } }
      const data = new Float32Array(off); let o = 0; for (const P of parts) { data.set(P, o); o += P.length; }
      return { v: World.NETV, seed: this.seedStr, keys, idx: Int32Array.from(idx), data };
    }
    static importNet(N) {
      if (!N || N.v !== World.NETV) return null;
      const m = new Map();
      N.keys.forEach((k, i) => { const o = N.idx[i * 3]; m.set(k, o < 0 ? null : { P: N.data.subarray(o, o + N.idx[i * 3 + 1]), hp: N.idx[i * 3 + 2] }); });
      return m;
    }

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

    // -------------------------------------------------------- rivers
    genRivers() {
      const N = RG, cs = RCS, S = this.S;
      const E = new Float32Array(N * N), Mo = new Float32Array(N * N);
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const x = (i + 0.5) * cs, y = (j + 0.5) * cs, k = j * N + i;
        E[k] = this.elev(x, y, 9); Mo[k] = this.moist(x, y);
      }
      const dir = new Int32Array(N * N).fill(-1), done = new Uint8Array(N * N), H = new Float32Array(N * N);
      const heap = new Heap(), order = [];
      for (let k = 0; k < N * N; k++) if (E[k] <= 0) { done[k] = 1; H[k] = E[k]; heap.push(E[k], k); }
      while (heap.size) {
        const k = heap.pop(); order.push(k);
        const i = k % N, j = (k / N) | 0;
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
          if (!di && !dj) continue;
          const ni = i + di, nj = j + dj;
          if (ni < 0 || nj < 0 || ni >= N || nj >= N) continue;
          const n = nj * N + ni;
          if (done[n]) continue;
          done[n] = 1; H[n] = Math.max(E[n], H[k] + 1e-6); dir[n] = k; heap.push(H[n], n);
        }
      }
      this.gridE = E;
      const acc = new Float32Array(N * N);
      for (let o = order.length - 1; o >= 0; o--) {
        const k = order[o];
        if (E[k] > 0) { acc[k] += clamp(1 + Mo[k] * 2, 0.25, 2); if (dir[k] >= 0) acc[dir[k]] += acc[k]; }
      }
      // streams start once ~7 cells of rain-weighted catchment drain together; width follows hydraulic
      // geometry (w ∝ Q^0.6): 3 m creeks in the hills, hundreds of metres on the lower course.
      const T = 7;
      const isR = k => E[k] > 0 && acc[k] >= T;
      const up = new Uint8Array(N * N);
      for (let k = 0; k < N * N; k++) if (isR(k) && dir[k] >= 0) up[dir[k]]++;
      const center = k => {
        const i = k % N, j = (k / N) | 0;
        return [(i + 0.5 + (rnd3(i, j, S + 501) - 0.5) * 0.6) * cs, (j + 0.5 + (rnd3(i, j, S + 502) - 0.5) * 0.6) * cs];
      };
      const width = a => clamp(2.6 * Math.pow(a, 0.6), 3, 1400);
      // shared displacement field (identical for every river, so confluences stay joined)
      const disp = (x, y, out) => {
        const nx = x / W * 350, ny = y / W * 350;
        out[0] = x + fbm(nx, ny, 2, S + 601) * 3800 + noise2(x / 2300, y / 2300, S + 603) * 380 + noise2(x / 640, y / 640, S + 605) * 120 + noise2(x / 230, y / 230, S + 607) * 30;
        out[1] = y + fbm(nx + 3.7, ny + 1.9, 2, S + 602) * 3800 + noise2(x / 2300 + 5.1, y / 2300 + 2.3, S + 604) * 380 + noise2(x / 640 + 7.7, y / 640 + 3.1, S + 606) * 120 + noise2(x / 230 + 4.4, y / 230 + 9.9, S + 608) * 30;
        return out;
      };
      const vis = new Uint8Array(N * N), ctl = new Map(), rivers = [];
      const finish = (pts, ws, extra) => {
        let x0 = 1e30, y0 = 1e30, x1 = -1e30, y1 = -1e30;
        for (let q = 0; q < pts.length; q += 2) { x0 = Math.min(x0, pts[q]); x1 = Math.max(x1, pts[q]); y0 = Math.min(y0, pts[q + 1]); y1 = Math.max(y1, pts[q + 1]); }
        let mw = 0; for (const v of ws) mw = Math.max(mw, v);
        const rv = Object.assign({ id: rivers.length, p: new Float64Array(pts), w: new Float32Array(ws), x0, y0, x1, y1, maxW: mw, name: null }, extra);
        rivers.push(rv);
        return rv;
      };
      // the longest course to the sea is traced first, so it owns the trunk (and its name)
      const toOut = new Int32Array(N * N);
      for (const k of order) if (dir[k] >= 0) toOut[k] = toOut[dir[k]] + 1;
      const srcs = [];
      for (let k = 0; k < N * N; k++) if (isR(k) && !up[k]) srcs.push(k);
      srcs.sort((a, b) => toOut[b] - toOut[a] || a - b);
      for (const src of srcs) {
        const cells = [];
        let k = src, join = -1;
        for (;;) {
          cells.push(k);
          if (E[k] <= 0) break;
          if (vis[k] && cells.length > 1) { join = k; break; }
          vis[k] = 1;
          if (dir[k] < 0) break;
          k = dir[k];
        }
        if (cells.length < 3) continue;
        // control points, smoothed (removes the grid's 45° zig-zag); confluence = receiver's own control point
        const raw = cells.map(center), cp = raw.map(q => q.slice());
        for (let q = 1; q < raw.length - 1; q++) { cp[q][0] = raw[q - 1][0] * 0.25 + raw[q][0] * 0.5 + raw[q + 1][0] * 0.25; cp[q][1] = raw[q - 1][1] * 0.25 + raw[q][1] * 0.5 + raw[q + 1][1] * 0.25; }
        if (join >= 0 && ctl.has(join)) cp[cp.length - 1] = ctl.get(join).slice();
        const kl = cells[cells.length - 1];
        if (E[kl] <= 0) cp[cp.length - 1] = [(kl % N + 0.5) * cs, (((kl / N) | 0) + 0.5) * cs];   // the mouth sits on a true sea cell
        for (let q = 0; q < cells.length; q++) if (!ctl.has(cells[q])) ctl.set(cells[q], cp[q]);
        const toSea = E[cells[cells.length - 1]] <= 0;
        const cw = cells.map((c, q) => width(acc[c] || acc[cells[Math.max(0, q - 1)]]));
        if (toSea) cw[cw.length - 1] = cw[cw.length - 2];
        const pts = [], ws = [], o = [0, 0], rr = rng(hash3(src, 77, S + 640));
        const nLeg = cp.length - 1;
        for (let s2 = 0; s2 < nLeg; s2++) {
          const [ax, ay] = cp[s2], [bx, by] = cp[s2 + 1];
          const L = Math.hypot(bx - ax, by - ay) || 1, nx = -(by - ay) / L, ny = (bx - ax) / L;
          const wa = cw[s2], wb = cw[s2 + 1], wm = (wa + wb) / 2;
          // meanders: wavelength ≈ 11 widths, strongest on flat lowland, none in steep valleys
          // gentle gradient → meanders (plateau rivers meander too); steep mountain reaches stay straight
          const ea = Math.max(0, E[cells[s2]]), eb = Math.max(0, E[cells[s2 + 1]] || 0), drop = Math.max(0, ea - eb);
          const flat = clamp(1 - (drop - 0.006) / 0.035, 0, 1) * clamp(1 - (Math.max(ea, eb) - 0.5) / 0.15, 0, 1);
          const lam = Math.max(11 * wm, 420), nh = Math.max(1, Math.round(L / (lam / 2)));
          const amps = []; for (let h = 0; h < nh; h++) amps.push(flat * Math.min(lam * 0.3, wm * (1.2 + rr() * 2.2)) * (0.45 + rr() * 0.75));
          const n = Math.max(2, Math.ceil(L / (flat > 0.15 ? Math.min(160, lam / 12) : 160)));
          const estuary = toSea && s2 === nLeg - 1;
          for (let t = 0; t < n; t++) {
            const u = t / n, hu = u * nh, h = Math.min(nh - 1, Math.floor(hu));
            const off = amps[h] * Math.sin(Math.PI * hu) * (1 + 0.25 * Math.sin(2 * Math.PI * hu));   // slightly skewed loops
            const px = ax + (bx - ax) * u + nx * off, py = ay + (by - ay) * u + ny * off;
            disp(px, py, o);
            if (estuary) { o[0] = o[0] + (px - o[0]) * u; o[1] = o[1] + (py - o[1]) * u; }   // wobble fades out at the mouth
            pts.push(o[0], o[1]);
            const w0 = wa + (wb - wa) * u;
            ws.push(w0); void estuary;
          }
        }
        const last = cp[cp.length - 1];
        if (toSea) { o[0] = last[0]; o[1] = last[1]; } else disp(last[0], last[1], o);
        pts.push(o[0], o[1]); ws.push(toSea ? cw[cw.length - 1] * 3.2 : cw[cw.length - 1]);
        if (toSea) {
          // the mouth must really meet the sea: cut where the river first reaches it, or carry on downhill until it does
          const n2 = pts.length / 2, wetAt = q => this.elev(pts[q * 2], pts[q * 2 + 1], 9) <= 0;
          let cut = -1;
          for (let q = Math.floor(n2 * 0.6); q < n2; q++) if (wetAt(q)) { cut = q; break; }
          if (cut >= 0) { pts.length = (cut + 1) * 2; ws.length = cut + 1; }
          else {
            let x = pts[pts.length - 2], y = pts[pts.length - 1], a = Math.atan2(y - pts[pts.length - 3], x - pts[pts.length - 4]);
            const w0 = ws[ws.length - 1];
            for (let q = 0; q < 250; q++) {
              let best = a, be = 1e9;
              for (const da of [-0.5, -0.25, 0, 0.25, 0.5]) { const e = this.elev(x + Math.cos(a + da) * 400, y + Math.sin(a + da) * 400, 9) + Math.abs(da) * 0.004; if (e < be) { be = e; best = a + da; } }
              a = a * 0.4 + best * 0.6; x += Math.cos(a) * 160; y += Math.sin(a) * 160;
              pts.push(x, y); ws.push(w0);
              if (this.elev(x, y, 9) <= 0) { pts.push(x + Math.cos(a) * 300, y + Math.sin(a) * 300); ws.push(w0); break; }
            }
          }
          // estuary flare over the last ~6 km
          const m = ws.length, fl = Math.min(m - 1, 38);
          const base = ws[Math.max(0, m - 1 - fl)];
          for (let q = 0; q <= fl; q++) { const u = q / fl; ws[m - 1 - fl + q] = Math.max(ws[m - 1 - fl + q] * 0 + base * (1 + 2.2 * u * u), 0); }
        }
        const rv = finish(pts, ws, { legs: cells.length, kind: cw[cw.length - 1] < 12 ? 'stream' : 'river' });
        // deltas: big rivers split into distributary arms where they reach a low coast
        if (toSea && cw[cw.length - 1] >= 55 && pts.length > 120) {
          const si = Math.max(0, (pts.length >> 1) - Math.round(12000 / 160)) * 2;   // ≈ 12 km upstream of the mouth
          const sx = pts[si], sy = pts[si + 1], ex = pts[pts.length - 2], ey = pts[pts.length - 1];
          if (this.elev(sx, sy, 10) < 0.1) {
            const base = Math.atan2(ey - sy, ex - sx), dl = Math.hypot(ex - sx, ey - sy);
            for (const side of [-1, 1]) {
              const a = base + side * (0.45 + rr() * 0.3), dp = [sx, sy], dw = [cw[cw.length - 1] * (0.25 + rr() * 0.15)];
              let x = sx, y = sy, wet = false;
              for (let q = 1; q < 170; q++) {
                const turn = side * 0.25 * Math.sin(q / 9);
                x += Math.cos(a - side * q * 0.004 + turn) * 160; y += Math.sin(a - side * q * 0.004 + turn) * 160;
                dp.push(x, y); dw.push(dw[0] * (1 + q / 200));
                if (q * 160 > dl * 0.5 && this.elev(x, y, 10) <= 0) { wet = true; break; }
              }
              if (wet) finish(dp, dw, { legs: 2, kind: 'delta', parent: rv.id });
            }
          }
        }
      }
      this.rivers = rivers;
      this.riverIndex = buildIndex(rivers);
    }
    riverDist(x, y) { return indexDist(this.riverIndex, this.rivers, x, y, 0); }
    railDist(x, y) { return this.rails.length ? indexDist(this.railIndex, this.rails, x, y, 5) : 1e9; }
    riversInRect(x0, y0, x1, y1) {
      return this.rivers.filter(r => r.x1 >= x0 && r.x0 <= x1 && r.y1 >= y0 && r.y0 <= y1);
    }
    riverPointIn(x0, y0, x1, y1, minW) {
      let best = null, bd = 1e30;
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
      for (let bj = Math.floor(y0 / RB); bj <= Math.floor(y1 / RB); bj++)
        for (let bi = Math.floor(x0 / RB); bi <= Math.floor(x1 / RB); bi++) {
          const b = this.riverIndex.get(bi + bj * 4096);
          if (!b) continue;
          for (let t = 0; t < b.length; t += 2) {
            const r = this.rivers[b[t]], s = b[t + 1];
            if (r.w[s] < minW) continue;
            const x = r.p[s * 2], y = r.p[s * 2 + 1];
            if (x < x0 || x > x1 || y < y0 || y > y1) continue;
            const d = Math.hypot(x - cx, y - cy);
            if (d < bd) { bd = d; best = [x, y, r.w[s]]; }
          }
        }
      return best;
    }

    // -------------------------------------------------------- cities
    genCities() {
      const S = this.S, N = W / CITY_CELL, cand = [];
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        let x = (i + 0.2 + 0.6 * rnd3(i, j, S + 102)) * CITY_CELL;
        let y = (j + 0.2 + 0.6 * rnd3(i, j, S + 103)) * CITY_CELL;
        let e = this.elev(x, y, 10);
        let river = false;
        const rp = this.riverPointIn((i + 0.2) * CITY_CELL, (j + 0.2) * CITY_CELL, (i + 0.8) * CITY_CELL, (j + 0.8) * CITY_CELL, 40);
        if (rp) {
          const re = this.elev(rp[0], rp[1], 10);
          if (re > 0.006 && re < 0.45) { x = rp[0]; y = rp[1]; e = re; river = true; }
        }
        if (e <= 0.004 || e > 0.5) continue;
        let chance = 0.22;
        const coastal = e < 0.045;
        if (coastal) chance += 0.3;
        if (river) chance += 0.35;
        if (e > 0.3) chance *= 0.35;
        if (rnd3(i, j, S + 104) > chance) continue;
        const score = rnd3(i, j, S + 105) * (coastal ? 1.8 : 1) * (river ? 2 : 1) * (e < 0.2 ? 1.2 : 0.8);
        cand.push({ i, j, x, y, coastal, river, score });
      }
      cand.sort((a, b) => b.score - a.score);
      this.cityGrid = new Map();
      this.cities = [];
      const pmax = 11e6 + rnd3(1, 2, S) * 7e6;
      let rank = 0;
      for (const c of cand) {
        const pop = Math.round(pmax / Math.pow(rank + 1, 1.02) * (0.85 + 0.3 * rnd3(c.i, c.j, S + 106)));
        // urban footprint calibrated so homes give ≈35–60 m² of living space per resident (more in small towns)
        // big cities need proportionally more land: lower-density outer districts, parks, wider roads and more facilities,
        // so the footprint grows by up to +50 % in radius from ≈100k people upward (keeps flats at a realistic 25–45 m² per person)
        const grow = 1 + 0.42 * clamp((Math.log10(Math.max(pop, 1)) - 5) / 1.3, 0, 1);
        let R = 360 * Math.pow(Math.max(pop, 1500) / 1000, 0.43) * grow;
        // coastal / lakeside towns lose part of their circle to water: spread further along the shore instead
        let land = 0;
        for (let q = 0; q < 24; q++) { const a = q * 2.399, d = R * Math.sqrt((q + 0.5) / 24); if (this.elev(c.x + Math.cos(a) * d, c.y + Math.sin(a) * d, 10) > 0.004) land++; }
        R = Math.min(20500, R * Math.min(1.6, 1 / Math.sqrt(Math.max(0.25, land / 24))));
        let ok = true;
        for (let dj = -2; dj <= 2 && ok; dj++) for (let di = -2; di <= 2 && ok; di++) {
          const o = this.cityGrid.get((c.i + di) + (c.j + dj) * 4096);
          if (o && Math.hypot(o.x - c.x, o.y - c.y) < (o.R + R) * 1.15) ok = false;
        }
        if (!ok) continue;
        rank++;
        const id = this.cities.length;
        const r = rng(hash3(c.i, c.j, S + 999));
        const country = this.countries[this.countryAt(c.x, c.y)];
        const organic = r() < 0.65;
        const angle = r() * Math.PI / 2;
        const city = {
          id, i: c.i, j: c.j, x: c.x, y: c.y, pop, R, coastal: c.coastal, river: c.river,
          name: cityName(country.lang, r), country: country.id, capital: false,
          angle, cos: Math.cos(angle), sin: Math.sin(angle),
          S: 430 + r() * 300,                         // arterial spacing (m)
          minBlock: 90 + r() * 60,
          warpA: organic ? 150 + r() * 260 : 0,
          warpL: 900 + r() * 1600,
          tall: clamp((Math.log10(pop) - 4) / 3, 0, 1),
          ns: hash3(c.i, c.j, S + 4242) & 0xfffffff,
          cells: new Map(), districts: null, sites: [], rail: pop >= 15000, plan: null,
        };
        // not every city is one solid blob: bigger cities get detached districts across a green belt, and green wedges
        const r2 = rng(hash3(c.i, c.j, S + 1001));
        if (pop >= 120000 && r2() < 0.65) {
          const n = 1 + Math.floor(r2() * Math.min(4, 1 + pop / 600000)), a0 = r2() * Math.PI * 2;
          city.sat = [];
          for (let k = 0; k < n; k++) {
            const a = a0 + k * Math.PI * 2 / n + (r2() - 0.5) * 0.8, d = 0.98 + r2() * 0.16, rr = 0.2 + r2() * 0.09;
            let nm;
            do nm = cap(makeWord(country.lang, r2, r2() < 0.5 ? 1 : 2)) + [' New Town', ' Heights', ' Garden City', ' Park', ' Vale', ' Hill'][Math.floor(r2() * 6)];
            while (city.sat.some(q => q.name === nm));
            city.sat.push({ a, x: Math.cos(a) * d * R, y: Math.sin(a) * d * R, r: rr * R, gap: d - rr - 0.13, wa: 0.3 + rr, name: nm });
          }
        }
        if (city.sat) city.ext = Math.max(R * 1.3, ...city.sat.map(q => Math.hypot(q.x, q.y) + q.r * 1.2));
        if (pop >= 400000 && r2() < 0.55) city.wedge = { n: 3 + Math.floor(r2() * 4), ph: r2() * Math.PI * 2 };
        this.cities.push(city);
        this.cityGrid.set(c.i + c.j * 4096, city);
        if (!country.capital) { country.capital = city; city.capital = true; }
      }
      for (const c of this.cities) { this.calibrate(c); c.plan = this.makePlan(c); }
    }
    // Small towns: terrain noise must not wipe out half the town and squeeze everyone into a few blocks.
    // Raise the density just enough that ≈60 % of the dry land inside the town radius is built on.
    calibrate(c) {
      c.dB = 0;
      if (c.pop >= 300000) return;
      const S = c.S, n = Math.ceil(c.R / S), pts = [];
      for (let i = -n; i < n; i++) for (let j = -n; j < n; j++) {
        const lx = (i + 0.5) * S, ly = (j + 0.5) * S;
        if (lx * lx + ly * ly > c.R * c.R) continue;
        const p = this.toWorld(c, lx, ly, [0, 0]);
        if (this.elev(p[0], p[1], 16) <= 0.002) continue;
        pts.push([lx, ly, noise2(i * 0.42, j * 0.42, c.ns + 13) < -0.05]);
      }
      if (pts.length < 4) return;
      const cover = () => { let k = 0; for (const [x, y, sc] of pts) { const d = this.density(c, x, y); if (d > 0 && !(d < 0.2 && sc)) k++; } return k / pts.length; };
      if (cover() >= 0.6) return;
      let lo = 0, hi = 0.9;
      for (let it = 0; it < 7; it++) { c.dB = (lo + hi) / 2; if (cover() >= 0.6) hi = c.dB; else lo = c.dB; }
      c.dB = hi;
    }
    // civic buildings every town gets (scaled by size): placed around the centre
    makePlan(c) {
      const list = ['market'];
      if (c.rail) list.push('trainstation');
      list.push('cityhall', 'police', 'school');
      if (c.pop >= 15000) list.push('hospital');
      if (c.pop >= 8000) list.push('fire');
      if (c.pop >= 20000) list.push('busstation');
      list.push('worship', 'park');
      if (c.pop >= 60000) list.push('school', 'police', 'parking', 'worship');
      if (c.pop >= 250000) list.push('hospital', 'fire', 'market', 'school');
      const P = c.pop, n = (min, per, cap) => P < min ? 0 : Math.min(cap, 1 + Math.floor((P - min) / per));
      const rep = (t, k) => { for (let q = 0; q < k; q++) list.push(t); };
      // centre: government, culture, big shops
      if (c.capital) { list.push('parliament'); rep('ministry', Math.min(MINISTRIES.length, 3 + Math.floor(P / 8e5))); rep('embassy', Math.min(10, 2 + Math.floor(P / 4e5))); }
      rep('postoffice', n(4000, 60000, 3)); rep('library', n(9000, 400000, 3)); rep('court', n(25000, 1.5e6, 3)); rep('govoffice', n(40000, 600000, 4));
      rep('museum', n(50000, 1.2e6, 4)); rep('theatre', n(80000, 1.5e6, 3)); rep('cinema', n(20000, 300000, 4)); rep('mall', n(80000, 600000, 4));
      rep('hotel', n(30000, 300000, 6)); if (P >= 1e6) list.push('opera'); if (P >= 500000) list.push('convention');
      const m = new Map(), r = rng(hash3(c.id, 77, this.S + 4321));
      let si = 0;
      for (const t of list) {
        while (si < SPIRAL.length) {
          const [i, j] = SPIRAL[si++];
          if (si > 1 && this.density(c, (i + 0.5) * c.S, (j + 0.5) * c.S) < 0.02) continue;
          const wp = this.toWorld(c, (i + 0.5) * c.S, (j + 0.5) * c.S, [0, 0]);
          if (si > 1 && this.elev(wp[0], wp[1], 9) < 0.006) continue;
          m.set(i * 65536 + j, t); break;
        }
      }
      // middle ring and outskirts
      const m2 = c.plan2 = new Map();
      const ring = (t, k, r0, r1) => {
        const big = FAC[t] && FAC[t].big;
        for (let q = 0; q < k; q++) for (let tries = 0; tries < 24; tries++) {
          const a = r() * Math.PI * 2, d = (r0 + r() * (r1 - r0)) * c.R;
          const i = Math.floor(Math.cos(a) * d / c.S), j = Math.floor(Math.sin(a) * d / c.S), key = i * 65536 + j;
          if (m.has(key)) {
            // a street cell holds up to three smaller facilities, each on its own block
            const o = m.get(key), l2 = m2.get(key) || [];
            if (big || (FAC[o] && FAC[o].big) || l2.length >= 2 || tries < 6) continue;
            l2.push(t); m2.set(key, l2); break;
          }
          if (this.density(c, (i + 0.5) * c.S, (j + 0.5) * c.S) < 0.04) continue;
          const wp = this.toWorld(c, (i + 0.5) * c.S, (j + 0.5) * c.S, [0, 0]);
          if (this.elev(wp[0], wp[1], 9) < 0.006) continue;
          m.set(key, t); break;
        }
      };
      ring('pool', n(8000, 70000, 14), 0.2, 0.7); ring('sports', n(15000, 90000, 12), 0.2, 0.75); ring('clinic', n(10000, 50000, 20), 0.15, 0.75);
      ring('nursing', n(20000, 150000, 8), 0.25, 0.8); ring('community', n(10000, 100000, 10), 0.2, 0.8); ring('substation', n(8000, 150000, 16), 0.2, 0.85);
      ring('watertower', P < 600000 ? n(4000, 100000, 3) : 0, 0.3, 0.8); ring('telecom', n(50000, 2e6, 4), 0.2, 0.7); ring('busdepot', n(80000, 500000, 6), 0.4, 0.85);
      ring('datacentre', n(500000, 3e6, 4), 0.5, 0.9); ring('recycling', n(50000, 1e6, 6), 0.6, 0.95); ring('prison', n(150000, 3e6, 3), 0.65, 0.95);
      ring('university', n(150000, 2e6, 5), 0.25, 0.7); ring('zoo', P >= 500000 ? 1 : 0, 0.3, 0.75); ring('botanic', P >= 300000 ? 1 : 0, 0.2, 0.7);
      ring('themepark', P >= 1e6 ? 1 : 0, 0.6, 0.95); ring('allotments', n(50000, 300000, 6), 0.45, 0.9);
      ring('racecourse', P >= 400000 ? 1 : 0, 0.7, 0.95); ring('golf', n(100000, 2e6, 4), 0.7, 0.98);
      ring('waterworks', n(30000, 3e6, 3), 0.7, 0.98); ring('sewage', n(20000, 2e6, 4), 0.72, 0.98); ring('landfill', P >= 50000 ? 1 : 0, 0.8, 1.0);
      for (const g of Object.values(GEN)) {
        if ((g.key === 'election' || g.key === 'militaryhq') && !c.capital) continue;
        if (g.key === 'customs' && !c.coastal) continue;
        if ((g.key === 'raildepot' || g.key === 'railworks') && !c.rail) continue;
        const k = P < g.min ? 0 : Math.min(g.cap, 1 + Math.floor((P - g.min) / g.per));
        if (k) ring(g.key, k, g.r0, g.r1);
      }
      return m;
    }
    citiesInRect(x0, y0, x1, y1, out) {
      const i0 = Math.max(0, Math.floor(x0 / CITY_CELL)), i1 = Math.min(W / CITY_CELL - 1, Math.floor(x1 / CITY_CELL));
      const j0 = Math.max(0, Math.floor(y0 / CITY_CELL)), j1 = Math.min(W / CITY_CELL - 1, Math.floor(y1 / CITY_CELL));
      out = out || [];
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const c = this.cityGrid.get(i + j * 4096);
        if (c) out.push(c);
      }
      return out;
    }
    // farm belts: every settlement farms the land it needs (≈0.35 ha per person, less per head for big cities)
    // how good a 2 km farmland cell is: flat, low, fertile valleys and river plains first; nothing on water, mountains or ice
    farmSuit(i, j) {
      const k = j * FG + i, Q = this._suit;
      if (!isNaN(Q[k])) return Q[k];
      const x = (i + 0.5) * FCS, y = (j + 0.5) * FCS, e = this.elev(x, y, 7);
      let v = 0;
      if (e > 0.008 && e < 0.3) {
        const sl = 2 * (Math.abs(this.elev(x + 1200, y, 6) - e) + Math.abs(this.elev(x, y + 1200, 6) - e));
        const T = this.temp(x, y, e), m = this.moist(x, y), rd = this.riverDist(x, y);
        v = 1 - e * 2.2 - sl * 9 + (rd < 2500 ? 0.35 : rd < 8000 ? 0.12 : 0)
          - (T < 0.12 ? 0.7 : 0) - (T > 0.6 && m < 0 && rd > 4000 ? 0.45 : 0) + m * 0.4
          + fbm(x / W * 90 + 3.3, y / W * 90 + 8.1, 3, this.S + 64) * 0.7;
        v = Math.max(0, Math.min(1.5, v));
      }
      return (Q[k] = v);
    }
    // grow one patch of `n` cells from (si,sj); prefers good land near its seed, never another settlement's fields
    farmGrow(si, sj, n, c, spread, val) {
      const F = this.farm, O = this._fown, H = new Heap(), seen = new Set(), S = this.S;
      let got = 0;
      const push = (i, j) => {
        if (i < 1 || j < 1 || i >= FG - 1 || j >= FG - 1) return;
        const k = j * FG + i; if (seen.has(k)) return; seen.add(k);
        const q = this.farmSuit(i, j); if (q < 0.12) return;
        const d = Math.hypot(i - si, j - sj);
        H.push(-(q + rnd3(i, j, S + 65) * 0.55 - d / spread), k);
      };
      push(si, sj);
      while (got < n && H.size) {
        const k = H.pop(), i = k % FG, j = (k - i) / FG;
        if (O[k] && O[k] !== c.id + 1) continue;
        const x = (i + 0.5) * FCS, y = (j + 0.5) * FCS;
        if (Math.hypot(x - c.x, y - c.y) < c.R * 0.85) { push(i + 1, j); push(i - 1, j); push(i, j + 1); push(i, j - 1); continue; }
        if (!O[k]) { O[k] = c.id + 1; got++; }
        F[k] = Math.max(F[k], val + Math.floor(rnd3(i, j, S + 66) * 35));
        push(i + 1, j); push(i - 1, j); push(i, j + 1); push(i, j - 1);
      }
      return got;
    }
    // farmland: sized from population, but laid out the way real farmland is – mostly on the best side of town (valleys, river
    // plains), in strips along the roads out of town, and in scattered patches out in the countryside
    genFarm() {
      this._suit = new Float32Array(FG * FG).fill(NaN);
      this._fown = new Int32Array(FG * FG);
      const S = this.S, cellA = FCS * FCS, byCity = new Map();
      for (const rd of this.roads) if (rd.cls <= 2) for (const e of [rd.a, rd.b]) if (e.cells) { let l = byCity.get(e.id); if (!l) byCity.set(e.id, l = []); l.push([rd, e === rd.b]); }
      const order = this.cities.slice().sort((a, b) => b.pop - a.pop);
      for (const c of order) {
        c.farmArea = FARM_M2 * Math.pow(c.pop, FARM_EXP);
        const r = rng(hash3(c.id, 77, S + 67));
        let n = Math.max(1, Math.round(c.farmArea / cellA * 0.8)), done = 0;   // each claimed cell spreads ≈1.25 cells of fields once edges are feathered
        const ci = c.x / FCS - 0.5, cj = c.y / FCS - 0.5, rf = Math.sqrt(c.farmArea / Math.PI) / FCS, R = c.R / FCS;
        const shareRoad = 0.12 + r() * 0.2, shareRemote = n < 4 ? 0 : 0.1 + r() * 0.2;
        // 1) the main lobe(s), on the side(s) with the best land
        const dirs = [];
        for (let q = 0; q < 16; q++) {
          const a = q / 16 * Math.PI * 2; let sc = 0;
          for (let t = R + 1; t < R + 1 + Math.max(3, rf * 1.6); t += 1) sc += this.farmSuit(Math.round(ci + Math.cos(a) * t), Math.round(cj + Math.sin(a) * t));
          dirs.push([sc * (0.75 + r() * 0.5), a]);
        }
        dirs.sort((p, q) => q[0] - p[0]);
        const lobes = c.pop > 400000 && r() < 0.7 ? 2 : 1, mainN = Math.round(n * (1 - shareRoad - shareRemote));
        for (let L = 0; L < lobes && dirs.length; L++) {
          const a = dirs[L === 0 ? 0 : dirs.findIndex(d => Math.abs(Math.atan2(Math.sin(d[1] - dirs[0][1]), Math.cos(d[1] - dirs[0][1]))) > 1.6) ?? 0][1];
          const dd = R + 1 + Math.min(rf * 0.35, 6);
          done += this.farmGrow(Math.round(ci + Math.cos(a) * dd), Math.round(cj + Math.sin(a) * dd), Math.round(mainN / lobes), c, Math.max(2, rf * 0.55), 200);
        }
        // 2) strips along the roads out of town (on and off, one or both sides)
        let roadN = Math.round(n * shareRoad);
        for (const [rd, rev] of (byCity.get(c.id) || []).sort(() => r() - 0.5)) {
          if (roadN <= 0) break;
          const T = rd.trim, m = T.length / 2;
          let on = r() < 0.6, flip = 2000 + r() * 6000, walked = 0;
          for (let q = 1; q < m && roadN > 0 && walked < 45000; q++) {
            const k0 = rev ? m - q : q - 1, k1 = rev ? m - 1 - q : q;
            const ax = T[k0 * 2], ay = T[k0 * 2 + 1], bx = T[k1 * 2], by = T[k1 * 2 + 1], L = Math.hypot(bx - ax, by - ay);
            walked += L; flip -= L;
            if (flip < 0) { on = !on; flip = on ? 3000 + r() * 8000 : 2000 + r() * 7000; }
            if (!on || Math.hypot(bx - c.x, by - c.y) < c.R * 1.1) continue;
            const nx = -(by - ay) / (L || 1), ny = (bx - ax) / (L || 1), side = r() < 0.5 ? [1] : r() < 0.5 ? [-1] : [1, -1];
            for (let st = 0; st < L; st += FCS * 0.8) for (const sd of side) {
              const px = ax + (bx - ax) * st / L + nx * sd * 1300, py = ay + (by - ay) * st / L + ny * sd * 1300;
              const i = Math.floor(px / FCS), j = Math.floor(py / FCS), k = j * FG + i;
              if (i < 1 || j < 1 || i >= FG - 1 || j >= FG - 1 || this._fown[k] || this.farmSuit(i, j) < 0.2) continue;
              this._fown[k] = c.id + 1; this.farm[k] = Math.max(this.farm[k], 190 + Math.floor(r() * 50)); roadN--; done++;
            }
          }
        }
        // 3) scattered patches out in the countryside
        const left = n - done, P = Math.min(6, Math.max(1, Math.round(left / 6)));
        for (let q = 0; q < P && done < n; q++) {
          let best = null, bq = 0.35;
          for (let t = 0; t < 14; t++) {
            const a = r() * Math.PI * 2, d = R + 2 + rf * (0.8 + r() * 2.2) + r() * 8;
            const i = Math.round(ci + Math.cos(a) * d), j = Math.round(cj + Math.sin(a) * d);
            if (i < 1 || j < 1 || i >= FG - 1 || j >= FG - 1 || this._fown[j * FG + i]) continue;
            const v = this.farmSuit(i, j); if (v > bq) { bq = v; best = [i, j]; }
          }
          if (best) done += this.farmGrow(best[0], best[1], Math.ceil((n - done) / (P - q)), c, 1.6, 205);
        }
        if (done < n) done += this.farmGrow(Math.round(ci + Math.cos(dirs[0][1]) * (R + 1)), Math.round(cj + Math.sin(dirs[0][1]) * (R + 1)), n - done, c, Math.max(2, rf), 200);
        c.farmCells = done;
      }
    }
    genVillageFarms() {   // ≈6 ha of fields & pasture per farming household – a few fields on one side of the village, along its road
      for (const p of this.places) if (p.type === 'village') {
        p.farmArea = p.n * 60000;
        const r = rng(p.seed ^ 0x5eed), a = p.ang + (r() < 0.5 ? 1 : -1) * Math.PI / 2 + (r() - 0.5) * 0.8, d = 900 + r() * 900;
        const cells = Math.max(1, Math.round(p.farmArea / (FCS * FCS) * 1.6));
        let i = Math.floor((p.x + Math.cos(a) * d) / FCS), j = Math.floor((p.y + Math.sin(a) * d) / FCS);
        for (let q = 0; q < cells; q++) {
          if (i < 1 || j < 1 || i >= FG - 1 || j >= FG - 1) break;
          const k = j * FG + i;
          if (this.farmSuit(i, j) >= 0.1) this.farm[k] = Math.max(this.farm[k], 150 + Math.min(80, p.n * 2));
          if (r() < 0.5) i += Math.round(Math.cos(p.ang)); else j += Math.round(Math.sin(p.ang)) || 1;
        }
      }
      this._suit = null; this._fown = null;
    }

    // -------------------------------------------------------- big facilities outside towns
    genSites() {
      const S = this.S, sites = [];
      const DIM = { airport: [4400, 2300], airfield: [2600, 1000], military: [2600, 1800], power: [760, 560], solar: [950, 620], wind: [2400, 1500], nuclear: [900, 650] };
      for (const c of this.cities) {
        const want = [];
        if (c.pop >= 250000) want.push('airport'); else if (c.pop >= 70000) want.push('airfield');
        if ((c.capital && c.pop >= 40000) || c.pop >= 500000) want.push('military');
        if (c.pop >= 90000) want.push('power'); else if (c.pop >= 20000) want.push((c.id * 7 + 3) % 5 < 2 ? 'wind' : 'solar');
        if (c.pop >= 250000 && c.id % 3 === 0) want.push('wind');
        if (c.pop >= 1500000) want.push('nuclear');
        if (!want.length) continue;
        const r = rng(hash3(c.id, 5, S + 1201));
        const a0 = r() * Math.PI * 2;
        let slot = 0;
        for (const type of want) {
          const [w, h] = DIM[type];
          const rad = Math.hypot(w, h) / 2;
          for (let tries = 0; tries < 8; tries++, slot++) {
            const a = a0 + slot * 2.4;
            const dist = (c.ext || c.R * 1.3) + rad + 1200 + r() * 1500;
            const x = c.x + Math.cos(a) * dist, y = c.y + Math.sin(a) * dist;
            let ang = type === 'airport' || type === 'airfield' ? r() * Math.PI : a + Math.PI / 2;
            // the landside (+v, gate & terminal) faces the town
            if (-(c.x - x) * Math.sin(ang) + (c.y - y) * Math.cos(ang) < 0) ang += Math.PI;
            const ca = Math.cos(ang), sa = Math.sin(ang);
            let ok = true;
            for (const [u, v] of [[0, 0], [-w / 2, -h / 2], [w / 2, -h / 2], [-w / 2, h / 2], [w / 2, h / 2], [-w / 2, 0], [w / 2, 0]]) {
              const px = x + u * ca - v * sa, py = y + u * sa + v * ca;
              const e = this.elev(px, py, 12);
              if (e < 0.008 || e > 0.42 || this.riverDist(px, py) < 60) { ok = false; break; }
            }
            if (!ok) continue;
            for (const s of sites) if (Math.hypot(s.x - x, s.y - y) < s.rad + rad + 300) { ok = false; break; }
            if (!ok) continue;
            for (const o of this.citiesInRect(x - 40000, y - 40000, x + 40000, y + 40000))
              if (Math.hypot(o.x - x, o.y - y) < (o.ext || o.R * 1.3) + rad) { ok = false; break; }
            if (!ok) continue;
            const lang = this.countries[c.country].lang, nr = rng(hash3(c.id, sites.length, S + 1202));
            const word = cap(makeWord(lang, nr, 2));
            const name = type === 'airport' ? `${c.name} International Airport` : type === 'airfield' ? `${c.name} Regional Airport`
              : type === 'military' ? [`Fort ${word}`, `Camp ${word}`, `${word} Army Base`, `${word} Military Area`][Math.floor(nr() * 4)]
              : type === 'power' ? `${c.name} ${['Power Station', 'Gas Power Plant', 'Thermal Power Plant'][Math.floor(nr() * 3)]}`
              : type === 'wind' ? `${word} Wind Farm` : type === 'nuclear' ? `${word} Nuclear Power Station`
              : `${word} Solar Farm`;
            const site = { id: sites.length, type, x, y, ang, ca, sa, w, h, rad, city: c, name, seed: hash3(c.id, sites.length, S + 1203) };
            sites.push(site); c.sites.push(site);
            break;
          }
        }
      }
      // hydro-electric dams: on a mid-sized river in the hills upstream of a big city
      for (const c of this.cities) {
        if (c.pop < 200000 || c.id % 2) continue;
        let best = null;
        for (const rv of this.riversInRect(c.x - 90000, c.y - 90000, c.x + 90000, c.y + 90000)) {
          for (let q = 4; q < rv.w.length - 4; q += 6) {
            const x = rv.p[q * 2], y = rv.p[q * 2 + 1], d = Math.hypot(x - c.x, y - c.y);
            if (d < c.R * 2 || d > 90000 || rv.w[q] < 20 || rv.w[q] > 220) continue;
            const e = this.elev(x, y, 10);
            if (e < 0.2 || e > 0.45) continue;
            if (!best || e - d / 4e6 > best.score) best = { score: e - d / 4e6, x, y, a: Math.atan2(rv.p[q * 2 + 3] - rv.p[q * 2 - 1], rv.p[q * 2 + 2] - rv.p[q * 2 - 2]), w: rv.w[q], rv };
          }
        }
        if (!best || sites.some(o => Math.hypot(o.x - best.x, o.y - best.y) < o.rad + 1500)) continue;
        const ang = best.a, w = best.w + 360, h = 240;
        const nr = rng(hash3(c.id, 91, S + 1204)), word = cap(makeWord(this.countries[c.country].lang, nr, 2));
        const site = { id: sites.length, type: 'hydro', x: best.x, y: best.y, ang, ca: Math.cos(ang), sa: Math.sin(ang), w: h, h: w, rad: Math.hypot(w, h) / 2, city: c,
          name: `${word} Dam & Hydro Power Station`, river: best.rv.id, riverW: best.w, seed: hash3(c.id, 92, S + 1205) };
        sites.push(site); c.sites.push(site);
      }
      this.sites = sites;
    }
    sitesInRect(x0, y0, x1, y1) { return this.sites.filter(s => s.x + s.rad >= x0 && s.x - s.rad <= x1 && s.y + s.rad >= y0 && s.y - s.rad <= y1); }
    siteAt(x, y) {
      for (const s of this.sites) {
        const dx = x - s.x, dy = y - s.y;
        if (dx * dx + dy * dy > s.rad * s.rad) continue;
        const u = dx * s.ca + dy * s.sa, v = -dx * s.sa + dy * s.ca;
        if (Math.abs(u) <= s.w / 2 && Math.abs(v) <= s.h / 2) return s;
      }
      return null;
    }

    // -------------------------------------------------------- roads
    // where a road coming from outside first meets the town's street grid: snapped to an arterial crossing
    roadEntry(c, P, rev) {
      const n = P.length / 2, q = [0, 0];
      const X = k => P[(rev ? n - 1 - k : k) * 2], Y = k => P[(rev ? n - 1 - k : k) * 2 + 1];
      let kOut = 1;
      while (kOut < n - 1 && Math.hypot(X(kOut) - c.x, Y(kOut) - c.y) < c.R * 1.5) kOut++;
      for (let k = kOut; k >= 1; k--) {
        const ax = X(k), ay = Y(k), bx = X(k - 1), by = Y(k - 1);
        const m = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 90));
        for (let s = 0; s <= m; s++) {
          const x = ax + (bx - ax) * s / m, y = ay + (by - ay) * s / m;
          this.toLocal(c, x, y, q);
          const i = Math.floor(q[0] / c.S), j = Math.floor(q[1] / c.S);
          if (!this.cell(c, i, j)) continue;
          const cx = (q[0] - i * c.S < c.S / 2 ? i : i + 1) * c.S, cy = (q[1] - j * c.S < c.S / 2 ? j : j + 1) * c.S;
          const w = this.toWorld(c, cx, cy, [0, 0]);
          return { k, x: w[0], y: w[1] };
        }
      }
      return { k: 1, x: X(0), y: Y(0) };
    }
    // -------------------------------------------------------- route guard
    // every road and railway is checked against what real ones obey: gentle gradients (or a tunnel),
    // short bridges only, never across an airport / base / plant, around other towns rather than over their buildings,
    // no second road laid on top of an existing one, and curves a train (or fast traffic) can actually take
    guardSetup() {
      const SB = 20000, m = new Map();
      for (const st of this.sites) {
        for (let j = Math.floor((st.y - st.rad) / SB); j <= Math.floor((st.y + st.rad) / SB); j++)
          for (let i = Math.floor((st.x - st.rad) / SB); i <= Math.floor((st.x + st.rad) / SB); i++) {
            const k = i + j * 4096; let b = m.get(k); if (!b) m.set(k, b = []); b.push(st);
          }
      }
      this._siteB = m;
    }
    siteFast(x, y) {
      const b = this._siteB && this._siteB.get(Math.floor(x / 20000) + Math.floor(y / 20000) * 4096);
      if (!b) return null;
      for (const s of b) {
        if (s.type === 'wind') continue;          // turbines stand far apart: roads and lines run between them
        const dx = x - s.x, dy = y - s.y;
        if (dx * dx + dy * dy > s.rad * s.rad) continue;
        const u = dx * s.ca + dy * s.sa, v = -dx * s.sa + dy * s.ca;
        if (Math.abs(u) <= s.w / 2 + 60 && Math.abs(v) <= s.h / 2 + 60) return s;
      }
      return null;
    }
    // points on a line curving tighter than R
    tightCount(P, R) {
      let n = 0;
      for (let k = 2; k + 3 < P.length; k += 2) {
        const ax = P[k - 2], ay = P[k - 1], bx = P[k], by = P[k + 1], cx = P[k + 2], cy = P[k + 3];
        const cr = Math.abs((bx - ax) * (cy - ay) - (by - ay) * (cx - ax));
        if (cr > 1e-6 && Math.hypot(bx - ax, by - ay) * Math.hypot(cx - bx, cy - by) * Math.hypot(cx - ax, cy - ay) / (2 * cr) < R) n++;
      }
      return n;
    }
    // inside the built-up area of a town that is not exempt
    townAt(x, y, exempt, list) {
      for (const c of list || this.citiesInRect(x - 40000, y - 40000, x + 40000, y + 40000)) {
        if (exempt.includes(c)) continue;
        const dx = x - c.x, dy = y - c.y;
        if (dx * dx + dy * dy > c.R * c.R * 2.25) continue;
        const lx = dx * c.cos + dy * c.sin, ly = -dx * c.sin + dy * c.cos;
        if (this.density(c, lx, ly) > 0.12) return c;
      }
      return null;
    }
    townsNear(x0, y0, x1, y1, exempt) {
      return this.citiesInRect(Math.min(x0, x1) - 30000, Math.min(y0, y1) - 30000, Math.max(x0, x1) + 30000, Math.max(y0, y1) + 30000).filter(c => !exempt.includes(c));
    }
    occKey(x, y) { return Math.floor(x / 400) + Math.floor(y / 400) * 16384; }
    occMark(P, id) {
      const o = this._occ; if (!o) return;
      for (let k = 0; k + 3 < P.length; k += 2) {
        const ax = P[k], ay = P[k + 1], bx = P[k + 2], by = P[k + 3], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 200));
        for (let q = 0; q <= n; q++) { const key = this.occKey(ax + (bx - ax) * q / n, ay + (by - ay) * q / n); if (!o.has(key)) o.set(key, id); }
      }
    }
    routeOpts(kind, a, b, extra) {
      const rail = kind === 'rail' || kind === 'hs', cls = rail ? -1 : kind;
      const exempt = [];
      for (const e of [a, b]) {
        if (e.cells !== undefined && e.pop !== undefined) exempt.push(e);
        const c = this.cityAt(e.x, e.y); if (c && !exempt.includes(c)) exempt.push(c);
        // a junction or gate just outside a town still belongs to it
        for (const c2 of this.citiesInRect(e.x - 20000, e.y - 20000, e.x + 20000, e.y + 20000)) if (!exempt.includes(c2) && Math.hypot(c2.x - e.x, c2.y - e.y) < c2.R * 1.6) exempt.push(c2);
      }
      return Object.assign({
        rail, cls, hs: kind === 'hs',
        lim: kind === 'hs' ? 0.04 : rail ? 0.03 : [0.06, 0.08, 0.12, 0.18, 1][cls],   // real limits: HSL 4 %, mountain railway 3 %
        tunnel: rail || cls <= 1,
        waterMax: rail ? 3000 : [6000, 4000, 2000, 300, 100][cls],      // longest bridge / causeway allowed

        town: !rail, exempt, ends: [a, b], endZone: 2500,
      }, extra || {});
    }
    // what is wrong with an alignment (lengths in metres)
    routeCheck(P, o, selfId) {
      const r = { steep: 0, steepRaw: 0, maxWater: 0, site: 0, town: 0, len: 0 }, SD = 500;
      const n = P.length / 2, ax = P[0], ay = P[1], bx = P[n * 2 - 2], by = P[n * 2 - 1], ez2 = o.endZone * o.endZone;
      let run = 0, tunRun = 0, bx0 = 1e30, by0 = 1e30, bx1 = -1e30, by1 = -1e30;
      for (let k = 0; k < n; k++) { const x = P[k * 2], y = P[k * 2 + 1]; if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y; }
      const towns = o.town ? this.townsNear(bx0, by0, bx1, by1, o.exempt) : null, hasT = towns && towns.length > 0, sites = !!this._siteB;
      let e2 = NaN, e1 = NaN, cnt = 0;          // the last two samples: gradient is taken over 1 km (two samples back)
      for (let k = 0; k < n - 1; k++) {
        const x0 = P[k * 2], y0 = P[k * 2 + 1], x1 = P[k * 2 + 2], y1 = P[k * 2 + 3], L = Math.hypot(x1 - x0, y1 - y0), m = Math.max(1, Math.ceil(L / SD)), d = L / m;
        for (let q = 0; q < m; q++) {
          const x = x0 + (x1 - x0) * q / m, y = y0 + (y1 - y0) * q / m, e = this.elev(x, y, 8);
          r.len += d;
          if (e <= 0) { run += d; if (run > r.maxWater) r.maxWater = run; } else run = 0;
          if (++cnt > 2 && e > 0 && e2 > 0) {
            const g = Math.abs(e - e2) * 5200 / (2 * d);
            // a railway or main road can take a high ridge in a tunnel of up to ~9 km
            if (g > o.lim) { r.steepRaw += d; if (o.tunnel && e > 0.02 && tunRun < 9000) tunRun += d; else r.steep += d; } else tunRun = 0;
          }
          e2 = e1; e1 = e;
          const da = (x - ax) * (x - ax) + (y - ay) * (y - ay), db = (x - bx) * (x - bx) + (y - by) * (y - by);
          if (da < ez2 || db < ez2) continue;
          if (sites && this.siteFast(x, y)) r.site += d;
          if (hasT && this.townAt(x, y, o.exempt, towns)) r.town += d;
        }
      }
      r.score = r.steep + Math.max(0, r.maxWater - o.waterMax * 0.5) * 3 + r.site * 30 + r.town * 4 + r.len * 0.02;
      r.bad = r.steep > (o.rail ? 400 : 700) || r.maxWater > o.waterMax || r.site > 0 || r.town > 300;
      return r;
    }
    // least-cost search on a corridor grid between the two ends: valleys over ridges, land over water, round towns and sites
    routeFind(ax, ay, bx, by, o, selfId) {
      const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy);
      if (len < 300) return null;
      const g = Math.max(o.rail ? 400 : 250, Math.min(3000, len / 32));
      const ux = dx / len, uy = dy / len, vx = -uy, vy = ux;
      const band = Math.max(6000, len * 0.4), bu = Math.ceil(band * 0.4 / g) * g;
      const nu = Math.ceil((len + 2 * bu) / g) + 1, half = Math.ceil(band / g), nv = 2 * half + 1, N = nu * nv;
      if (N > 400000) return null;
      const E = new Float32Array(N).fill(NaN), PEN = new Float32Array(N).fill(NaN);
      const towns = o.town ? this.townsNear(ax - vx * band, ay - vy * band, bx + vx * band, by + vy * band, o.exempt).concat(this.townsNear(ax + vx * band, ay + vy * band, bx - vx * band, by - vy * band, o.exempt)) : null;
      const X = id => ax + ux * ((id % nu) * g - bu) + vx * ((Math.floor(id / nu) - half) * g);
      const Y = id => ay + uy * ((id % nu) * g - bu) + vy * ((Math.floor(id / nu) - half) * g);
      const el = id => { let e = E[id]; if (e !== e) { e = E[id] = this.elev(X(id), Y(id), 8); } return e; };
      const pen = id => {
        let p = PEN[id];
        if (p !== p) {
          const x = X(id), y = Y(id); p = 0;
          const de = Math.min(Math.hypot(x - ax, y - ay), Math.hypot(x - bx, y - by));
          if (de > o.endZone) {
            if (this.siteFast(x, y)) p += 40;
            if (towns && towns.length && this.townAt(x, y, o.exempt, towns)) p += 6;
          }
          PEN[id] = p;
        }
        return p;
      };
      const s0 = Math.round(bu / g) + half * nu;
      const gu = Math.min(nu - 1, Math.round((len + bu) / g)), goal = gu + half * nu;
      const G = new Float32Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), done = new Uint8Array(N);
      const H = new RHeap();
      G[s0] = 0; H.push(s0, 0);
      const MV = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
      const gx = X(goal), gy = Y(goal);
      let found = false, it = 0;
      while (H.size) {
        const cur = H.pop();
        if (done[cur]) continue;
        done[cur] = 1;
        if (cur === goal) { found = true; break; }
        if (++it > 250000) break;
        const iu = cur % nu, iv = Math.floor(cur / nu), e1 = el(cur);
        for (const [du, dv] of MV) {
          const ju = iu + du, jv = iv + dv;
          if (ju < 0 || jv < 0 || ju >= nu || jv >= nv) continue;
          const nb = ju + jv * nu;
          if (done[nb]) continue;
          const dist = g * Math.hypot(du, dv), e2 = el(nb);
          let c;
          if (e2 <= 0 || e1 <= 0) c = o.rail ? 16 : 10;                       // bridge or causeway
          else {
            const over = Math.abs(e2 - e1) * 5200 / dist / o.lim;
            c = 1 + e2 * 0.6 + (over <= 1 ? over * 0.25 : o.tunnel && Math.max(e1, e2) > 0.2 ? 7 : 3 + 12 * (over - 1) * (over - 1));
          }
          c = dist * (c + pen(nb));
          const ng = G[cur] + c;
          if (ng < G[nb]) { G[nb] = ng; from[nb] = cur; H.push(nb, ng + 1.6 * Math.hypot(X(nb) - gx, Y(nb) - gy)); }
        }
      }
      if (!found) return null;
      const path = [];
      for (let id = goal; id >= 0; id = from[id]) path.push(id);
      path.reverse();
      const out = [ax, ay];
      for (let k = 1; k < path.length - 1; k++) out.push(X(path[k]), Y(path[k]));
      out.push(bx, by);
      return { P: out, g };
    }
    // straights + curves: simplify the grid path, round every corner with a proper radius, then resample evenly
    routeShape(P, g, R, step) {
      let Q = simplifyLine(P, g * 0.45);
      Q = filletLine(Q, R, Math.min(step, Math.max(40, R / 6)));
      return densifyLine(Q, step);
    }
    // hairpin bends: where a road has to climb more steeply than it may, it is walked up the hillside the way a road
    // engineer would lay it: heading as directly for the top as the gradient allows (along the contours when it must),
    // and turning back in a hairpin whenever it strays too far from its line
    serpentine(P, lim, maxAmp) {
      const S = densifyLine(P, 250), n = S.length / 2, el = new Float32Array(n);
      for (let k = 0; k < n; k++) el[k] = this.elev(S[k * 2], S[k * 2 + 1], 8);
      const steepAt = k => { const k2 = Math.min(n - 1, k + 4); return el[k] > 0 && el[k2] > 0 && Math.abs(el[k2] - el[k]) * 5200 / ((k2 - k) * 250 || 1) > lim; };
      const out = [S[0], S[1]];
      let k = 0, hp = 0;
      while (k < n - 1) {
        if (!steepAt(k)) { k++; out.push(S[k * 2], S[k * 2 + 1]); continue; }
        let k1 = k; while (k1 < n - 1 && (steepAt(k1) || steepAt(Math.max(0, k1 - 2)))) k1++;
        k1 = Math.min(n - 1, k1 + 2);
        const w = this.switchbacks(S[k * 2], S[k * 2 + 1], S[k1 * 2], S[k1 * 2 + 1], lim * 0.92, maxAmp);
        if (w) { for (let q = 2; q < w.P.length; q++) out.push(w.P[q]); hp += w.turns; }
        else for (let q = k + 1; q <= k1; q++) out.push(S[q * 2], S[q * 2 + 1]);
        k = k1;
      }
      return { P: out, hp };
    }
    switchbacks(ax, ay, bx, by, lim, maxAmp) {
      const L = Math.hypot(bx - ax, by - ay); if (L < 200) return null;
      const ux = (bx - ax) / L, uy = (by - ay) / L, st = 70, h = 50, out = [ax, ay], eB = this.elev(bx, by, 8);
      let x = ax, y = ay, side = 1, turns = 0, steps = 0, legLen = 0;
      while (Math.hypot(bx - x, by - y) > st * 2) {
        if (++steps > Math.ceil(L / st) * 8) return null;                // no sensible way: keep the direct climb
        const e = this.elev(x, y, 8), goal = Math.atan2(by - y, bx - x);
        // terrain gradient (rise per metre, uphill direction)
        const gx = (this.elev(x + h, y, 8) - e) * 5200 / h, gy = (this.elev(x, y + h, 8) - e) * 5200 / h;
        const sl = Math.hypot(gx, gy), need = eB - e;
        let head = goal;
        const gGoal = gx * Math.cos(goal) + gy * Math.sin(goal);
        if (Math.abs(gGoal) > lim && Math.abs(need) * 5200 > 3) {
          // climb (or descend) at exactly the limit: across the slope at angle acos(lim/slope) from the fall line
          const fall = Math.atan2(gy, gx) + (need < 0 ? Math.PI : 0), da = Math.acos(Math.min(1, lim / Math.max(sl, 1e-9)));
          const c1 = fall + da, c2 = fall - da;
          const off = (x - ax) * -uy + (y - ay) * ux;
          // stay on this side until the leg strays too far from the line, then a hairpin to the other
          if (Math.abs(off) > maxAmp && Math.sign(off) === side && legLen > st * 3) { side = -side; turns++; legLen = 0; }
          const sideOf = a => Math.sign(Math.cos(a) * -uy + Math.sin(a) * ux) || 1;
          head = sideOf(c1) === side ? c1 : sideOf(c2) === side ? c2 : (Math.cos(c1 - goal) > Math.cos(c2 - goal) ? c1 : c2);
        }
        x += Math.cos(head) * st; y += Math.sin(head) * st; legLen += st;
        if (this.elev(x, y, 8) <= 0.002) return null;                      // would run into water
        out.push(x, y);
      }
      out.push(bx, by);
      // round the hairpins (about 15 m radius, the tightest a car can take)
      return { P: filletLine(simplifyLine(out, 6), 15, 6), turns };
    }
    // the guard itself: keep the alignment when it is fine, otherwise find and shape a better one
    routeGuard(P, o, step, R, selfId) {
      const chk = this.routeCheck(P, o, selfId);
      if (!chk.bad) return { P, chk, moved: false };
      // a road that is only too steep is handled on the spot (tunnels for main roads, hairpins for the rest)
      if (!o.rail && chk.maxWater <= o.waterMax && !chk.site && chk.town <= 300) return { P, chk, moved: false };
      const n = P.length / 2, f = this.routeFind(P[0], P[1], P[n * 2 - 2], P[n * 2 - 1], o, selfId);
      if (!f) return { P, chk, moved: false };
      const Q = this.routeShape(f.P, f.g, R, step), c2 = this.routeCheck(Q, o, selfId);
      return c2.score < chk.score ? { P: Q, chk: c2, moved: true } : { P, chk, moved: false };
    }
    // cls: 0 motorway, 1 regional, 2 local, 3 unpaved track, 4 hiking trail
    addRoad(a, b, cls, force, alt) {
      const S = this.S;
      const key = (a.id < b.id ? a.id + ':' + b.id : b.id + ':' + a.id) + (alt ? 'a' : '');
      if (this._roadSeen.has(key)) return null;
      this._roadSeen.add(key);
      const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
      if (len < 60) return null;
      let n = Math.max(2, Math.ceil(len / (cls >= 3 ? 400 : 2500)));
      const nxp = -dy / len, nyp = dx / len;
      const amp = cls >= 3 ? Math.min(len * 0.12, 1500) : Math.min(len * (alt ? 0.15 : 0.07), alt ? 11000 : 7000);
      const ns = hash3(a.id % 1e7, b.id % 1e7, S + (alt ? 8 : 7));
      const sg = alt ? -1 : 1;
      const off = new Float64Array(n + 1);
      for (let k = 0; k <= n; k++) off[k] = sg * noise2(k / n * len / 25000 + (alt ? 3.7 : 0), 0.5, ns) * amp * Math.sin(Math.PI * k / n) * 1.6;
      if (cls <= 2) {          // steer around high ground, lakes and bays, airports and plants
        let moved = false;
        const bad = (x, y) => { const e = this.elev(x, y, 9); return (e <= 0.004 ? 1.5 : e >= 0.24 ? e : 0) + (this._siteB && this.siteFast(x, y) ? 2 : 0); };
        for (let k = 1; k < n; k++) {
          const bx = a.x + dx * k / n, by = a.y + dy * k / n;
          const b0 = bad(bx + nxp * off[k], by + nyp * off[k]);
          if (b0 === 0) continue;
          let best = b0, bo = off[k];
          for (const o of [-6400, -3200, -1600, 1600, 3200, 6400]) {
            const oo = off[k] + o, c2 = bad(bx + nxp * oo, by + nyp * oo) + Math.abs(o) / 80000;
            if (c2 < best) { best = c2; bo = oo; }
          }
          if (bo !== off[k]) { off[k] = bo; moved = true; }
        }
        if (moved) { const o2 = Float64Array.from(off); for (let k = 1; k < n; k++) off[k] = (o2[k - 1] + 2 * o2[k] + o2[k + 1]) / 4; }
      }
      let pts = new Float64Array((n + 1) * 2);
      for (let k = 0; k <= n; k++) { pts[k * 2] = a.x + dx * k / n + nxp * off[k]; pts[k * 2 + 1] = a.y + dy * k / n + nyp * off[k]; }
      // realism guard: re-route an alignment that is too steep, too long over water, crosses a site, runs over a town or
      // doubles an existing road; fast roads get proper curves
      const link = a.id >= 4e6 || b.id >= 4e6;
      const nk = `r${a.id}@${Math.round(a.x)},${Math.round(a.y)}|${b.id}@${Math.round(b.x)},${Math.round(b.y)}|${cls}${alt ? 'a' : ''}${force ? 'f' : ''}`;
      const cached = this._net ? this._net.get(nk) : undefined;
      if (cached !== undefined && this._siteB && cls <= 3 && !link) {
        this._netOut.set(nk, cached);
        if (cached === null) return null;
        pts = Float64Array.from(cached.P); n = pts.length / 2 - 1; this._hp = cached.hp;
      } else if (this._siteB && cls <= 3 && !link) {
        const id = this.roads.length, o = this.routeOpts(cls, a, b);
        const gr = this.routeGuard(pts, o, cls <= 2 ? Math.min(1200, Math.max(300, len / 40)) : 200, [800, 400, 120, 40][cls], id);
        let P2 = gr.P;
        if (!gr.moved && cls <= 1) P2 = this.routeShape(P2, 200, cls === 0 ? 800 : 400, Math.min(1200, Math.max(300, len / 40)));
        // mountain roads climb in hairpins rather than straight up the slope
        if (cls >= 1 && cls <= 3 && gr.chk.steepRaw > 0) {
          const sp = this.serpentine(P2, o.lim, [0, 600, 400, 250][cls]);
          if (sp.hp) { P2 = sp.P; this._hp = sp.hp; }
        }
        // an essential link that still breaks the rules is refused rather than drawn wrong (forced links excepted)
        if (!force && gr.chk.bad && (gr.chk.site > 0 || gr.chk.town > 1500 || gr.chk.maxWater > o.waterMax * 1.6)) { this._netOut.set(nk, null); this._hp = 0; return null; }
        // stored at float precision, used at the same precision, so a fresh build and a cached one are identical
        const F = Float32Array.from(P2);
        this._netOut.set(nk, { P: F, hp: this._hp || 0 });
        pts = Float64Array.from(F); n = pts.length / 2 - 1;
      }
      const E = new Float32Array(n + 1);
      let run = 0, maxRun = 0;
      for (let k = 1; k < n; k++) {
        E[k] = this.elev(pts[k * 2], pts[k * 2 + 1], 9);
        if (E[k] <= 0) { run += Math.hypot(pts[k * 2] - pts[k * 2 - 2], pts[k * 2 + 1] - pts[k * 2 - 1]); maxRun = Math.max(maxRun, run); } else run = 0;
      }
      if (!force && maxRun > (cls >= 3 ? 300 : 5000)) return null;
      // short crossings of high ridges go through a tunnel; long climbs become a mountain pass.
      // main roads also tunnel where the hillside is too steep for their gradient limit
      const tun = new Uint8Array(n + 1);
      if (cls <= 2) {
        const ra = (a.R || 0) * 1.4 + 3000, rb = (b.R || 0) * 1.4 + 3000, lim = [0.06, 0.08, 0.12][cls], steepAt = [];
        for (let k = 1; k < n; k++) {
          const x = pts[k * 2], y = pts[k * 2 + 1];
          if (Math.hypot(x - a.x, y - a.y) <= ra || Math.hypot(x - b.x, y - b.y) <= rb) continue;
          let st = false;
          if (cls <= 1 && E[k] > 0.02) {
            const tx = pts[k * 2 + 2] - pts[k * 2 - 2], ty = pts[k * 2 + 3] - pts[k * 2 - 1], tl = Math.hypot(tx, ty) || 1;
            st = Math.abs(this.elev(x + tx / tl * 500, y + ty / tl * 500, 8) - this.elev(x - tx / tl * 500, y - ty / tl * 500, 8)) * 5200 / 1000 > lim;
          }
          steepAt[k] = st;
          if (E[k] > 0.33 || st) tun[k] = 1;
        }
        const segLen = (k0, k1) => { let L = 0; for (let q = Math.max(1, k0); q <= k1; q++) L += Math.hypot(pts[q * 2] - pts[q * 2 - 2], pts[q * 2 + 1] - pts[q * 2 - 1]); return L; };
        for (let k = 1; k < n;) {
          if (!tun[k]) { k++; continue; }
          let e2 = k; while (e2 < n && tun[e2]) e2++;
          let steep = false; for (let q = k; q < e2; q++) if (steepAt[q]) steep = true;
          const climb = Math.max(...Array.from(E.subarray(k, e2))) - Math.min(E[k - 1] || 0, E[e2] || 0);
          const L = segLen(k - 1, e2);
          if (!steep && climb < 0.05) { for (let q = k; q < e2; q++) tun[q] = 0; k = e2; continue; }
          if (L > 9000) {                       // too long to bore: a mountain pass road instead
            let mk = k; for (let q = k; q < e2; q++) if (E[q] > E[mk]) mk = q;
            for (let q = k; q < e2; q++) tun[q] = 0;
            this._passes.push({ x: pts[mk * 2], y: pts[mk * 2 + 1], e: E[mk] });
          }
          k = e2;
        }
      }
      const ea = a.cells ? this.roadEntry(a, pts, false) : { k: 1, x: pts[0], y: pts[1] };
      const eb = b.cells ? this.roadEntry(b, pts, true) : { k: 1, x: pts[n * 2], y: pts[n * 2 + 1] };
      const tr = [ea.x, ea.y], tt = [0];
      for (let k = ea.k; k <= n - eb.k; k++) { tr.push(pts[k * 2], pts[k * 2 + 1]); tt.push(tun[k]); }
      tr.push(eb.x, eb.y); tt.push(0);
      let x0 = 1e30, y0 = 1e30, x1 = -1e30, y1 = -1e30;
      for (const A of [pts, tr]) for (let k = 0; k < A.length; k += 2) {
        x0 = Math.min(x0, A[k]); x1 = Math.max(x1, A[k]); y0 = Math.min(y0, A[k + 1]); y1 = Math.max(y1, A[k + 1]);
      }
      this._roadNum = this._roadNum || [0, 0, 0, 0, 0];
      const num = this._roadNum[cls]++;
      const ref = cls <= 2 ? (cls === 0 ? 'M' : cls === 1 ? 'R' : 'L') + (1 + num % 97 + cls * 100) : '';
      const e = { id: this.roads.length, a, b, cls, pts, tun, trim: new Float64Array(tr), trimTun: Uint8Array.from(tt), x0, y0, x1, y1, len, ref, alt: !!alt, hairpins: this._hp || 0 };
      this._hp = 0;
      this.roads.push(e);

      return e;
    }
    genRoads() {
      this.roads = []; this._roadSeen = new Set(); this._passes = [];
      this.guardSetup();
      for (const a of this.cities) {
        const near = this.citiesInRect(a.x - 110000, a.y - 110000, a.x + 110000, a.y + 110000)
          .filter(b => b !== a).map(b => [b, Math.hypot(b.x - a.x, b.y - a.y)])
          .filter(p => p[1] < 110000).sort((p, q) => p[1] - q[1]);
        const k = a.pop > 100000 ? 4 : a.pop > 20000 ? 3 : 2;
        for (let m = 0; m < Math.min(k, near.length); m++) {
          const b = near[m][0];
          const lo = Math.min(a.pop, b.pop), hi = Math.max(a.pop, b.pop);
          const cls = lo >= 80000 ? 0 : (lo >= 15000 || hi >= 150000) ? 1 : 2;
          this.addRoad(a, b, cls);
          // a second, older road between neighbouring towns (through the villages)
          if (m < 2 && lo >= 8000 && near[m][1] > 18000 && cls <= 1) this.addRoad(a, b, 2, false, true);
        }
      }
      const big = this.cities.filter(c => c.pop >= 120000);
      for (const a of big) {
        const near = big.filter(b => b !== a).map(b => [b, Math.hypot(b.x - a.x, b.y - a.y)])
          .filter(p => p[1] < 480000).sort((p, q) => p[1] - q[1]);
        for (let m = 0; m < Math.min(3, near.length); m++) this.addRoad(a, near[m][0], 0);
      }
      // link roads: each detached district is joined to the main city along the line of one of its arterials
      for (const c of this.cities) {
        if (!c.sat) continue;
        c.sat.forEach((s, k) => {
          const hz = Math.abs(Math.cos(s.a)) > Math.abs(Math.sin(s.a)), S2 = c.S;
          const fixed = Math.round((hz ? s.y : s.x) / S2) * S2, start = hz ? s.x : s.y, dir = -Math.sign(start) || -1;
          const exists = t => {
            const lx = hz ? t : fixed, ly = hz ? fixed : t;
            const i = Math.floor(lx / S2), j = Math.floor(ly / S2);
            return hz ? !!(this.cell(c, i, j) || this.cell(c, i, j - 1)) : !!(this.cell(c, i, j) || this.cell(c, i - 1, j));
          };
          let t = start, state = exists(t) ? 1 : 0, p1 = null, p2 = null;
          for (let q = 0; q < 400 && Math.abs(t) > S2 * 0.5; q++) {
            const nt = t + dir * S2 * 0.25, e = exists(nt);
            if (state === 1 && !e) { p1 = t; state = 2; }
            else if (state === 2 && e) { p2 = nt; break; }
            else if (state === 0 && e) state = 1;
            t = nt;
          }
          if (p1 === null || p2 === null || Math.abs(p2 - p1) < S2 * 0.6) return;
          const A = this.toWorld(c, hz ? p1 : fixed, hz ? fixed : p1, [0, 0]), B = this.toWorld(c, hz ? p2 : fixed, hz ? fixed : p2, [0, 0]);
          const rd = this.addRoad({ id: 4e6 + c.id * 8 + k, x: A[0], y: A[1], R: 0, name: s.name }, { id: 4.5e6 + c.id * 8 + k, x: B[0], y: B[1], R: 0, name: c.name + ' centre' }, 2, true);
          if (rd) { rd.link = s.name; s.road = rd.id; }
        });
        for (const c2 of [c]) c2.cells = new Map();
      }
      this.linkRoadGroups();
      {
        const cities = this.cities, idx = new Map(cities.map((c, i) => [c.id, i]));
        let adjCache = null;
        const edgesOf = () => {
          if (adjCache && !this._netDirty) return adjCache;
          this._netDirty = false;
          adjCache = cities.map(() => []);
          for (const r of this.roads) { const i = idx.get(r.a.id), j = idx.get(r.b.id); if (i === undefined || j === undefined || r.a.pop === undefined || r.b.pop === undefined) continue; const L = r.len * 1.15; adjCache[i].push([j, L]); adjCache[j].push([i, L]); }
          return adjCache;
        };
        this.shortcutNetwork(edgesOf, cities, (a, b) => {
          const lo = Math.min(a.pop, b.pop), hi = Math.max(a.pop, b.pop);
          const rd = this.addRoad(a, b, lo >= 80000 ? 0 : (lo >= 15000 || hi >= 150000) ? 1 : 2);
          if (rd) rd.shortcut = true;
          return !!rd;
        }, { minPop: 12000, minD: 15000, maxD: 120000, ratio: 2.1, perTown: 1 });
      }
      // access roads end at the gate of airports, bases and power plants
      for (const s of this.sites) {
        const g = [s.x - (s.h / 2 + 40) * s.sa, s.y + (s.h / 2 + 40) * s.ca];
        s.gate = g;
        this.addRoad(s.city, { id: 1e6 + s.id, x: g[0], y: g[1], R: 0, name: s.name }, s.type === 'airport' ? 0 : 2, true);
      }
    }
    // connectivity guard: every town that can be reached over land is on one road network.
    // groups of towns left on their own get a road to the nearest town of another group (if land joins them)
    roadGroups() {
      const par = new Map(), f = x => { while (par.get(x) !== x) { const p = par.get(par.get(x)); par.set(x, p); x = p; } return x; };
      for (const c of this.cities) par.set(c.id, c.id);
      for (const rd of this.roads) if (par.has(rd.a.id) && par.has(rd.b.id) && rd.a.pop !== undefined && rd.b.pop !== undefined) par.set(f(rd.a.id), f(rd.b.id));
      const g = new Map();
      for (const c of this.cities) { const r = f(c.id); if (!g.has(r)) g.set(r, []); g.get(r).push(c); }
      return [...g.values()].sort((p, q) => q.length - p.length || q[0].id - p[0].id);
    }
    // efficiency guard: a network where getting to a town 60 km away means a 200 km detour is not one people would
    // have built. Where the shortest way between two nearby towns is more than ~2x the straight line, add a direct link
    // (it still has to pass the realism guard, so nothing is laid across open sea)
    shortcutNetwork(edgesOf, nodesList, addLink, o) {
      const ids = new Map(); nodesList.forEach((c, i) => ids.set(c.id, i));
      let added = 0;
      for (const a of nodesList) {
        if (a.pop < o.minPop) continue;
        // Dijkstra over the current network, bounded
        const adj = edgesOf(), dist = new Float64Array(nodesList.length).fill(Infinity), H = new RHeap(), src = ids.get(a.id);
        dist[src] = 0; H.push(src, 0);
        while (H.size) {
          const u = H.pop(); const du = dist[u];
          if (du > o.maxD * o.ratio) break;
          for (const [v, L] of adj[u] || []) { const nd = du + L; if (nd < dist[v]) { dist[v] = nd; H.push(v, nd); } }
        }
        const bad = [];
        for (const b of this.citiesInRect(a.x - o.maxD, a.y - o.maxD, a.x + o.maxD, a.y + o.maxD)) {
          if (b === a || b.pop < o.minPop || !ids.has(b.id)) continue;
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d < o.minD || d > o.maxD) continue;
          const g = dist[ids.get(b.id)];
          if (g / d > o.ratio) bad.push([g === Infinity ? 99 : g / d, b, d]);
        }
        bad.sort((p, q) => q[0] - p[0] || p[2] - q[2]);
        let n = 0;
        for (const [, b] of bad) { if (n >= o.perTown) break; if (addLink(a, b)) { n++; added++; this._netDirty = true; } }
      }
      return added;
    }
    linkRoadGroups() {
      const tried = new Set();
      for (let pass = 0; pass < 6; pass++) {
        const groups = this.roadGroups();
        if (groups.length < 2) break;
        let joined = 0;
        const gid = new Map(); groups.forEach((G, i) => { for (const c of G) gid.set(c.id, i); });
        for (let gi = groups.length - 1; gi >= 1; gi--) {
          const G = groups[gi], cand = [];
          for (const a of G) for (const b of this.citiesInRect(a.x - 400000, a.y - 400000, a.x + 400000, a.y + 400000)) {
            if (gid.get(b.id) === gi) continue;
            const d = Math.hypot(a.x - b.x, a.y - b.y);
            if (d < 400000) cand.push([d, a, b]);
          }
          cand.sort((p, q) => p[0] - q[0]);
          let n = 0;
          for (const [d, a, b] of cand) {
            if (n >= 5) break;
            const key = a.id + ':' + b.id;
            if (tried.has(key)) continue;
            tried.add(key); n++;
            // a quick look: mostly water in between means they are on different islands (ferries serve those)
            let wet = 0; for (let t = 0.05; t < 1; t += 0.05) if (this.elev(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, 8) <= 0) wet++;
            if (wet > 8 && d > 20000) continue;
            const lo = Math.min(a.pop, b.pop), hi = Math.max(a.pop, b.pop);
            const rd = this.addRoad(a, b, lo >= 80000 ? 0 : (lo >= 15000 || hi >= 150000) ? 1 : 2);
            if (rd) { rd.linkGroup = true; joined++; break; }
          }
        }
        if (!joined) break;
      }
    }
    indexRoads() {
      this.roadBuckets = new Map();
      this.roads.forEach((e, idx) => {
        for (let j = Math.floor(e.y0 / ROAD_BUCKET); j <= Math.floor(e.y1 / ROAD_BUCKET); j++)
          for (let i = Math.floor(e.x0 / ROAD_BUCKET); i <= Math.floor(e.x1 / ROAD_BUCKET); i++) {
            const k = i + j * 4096;
            let b = this.roadBuckets.get(k);
            if (!b) this.roadBuckets.set(k, b = []);
            b.push(idx);
          }
      });
    }

    // -------------------------------------------------------- countryside: villages, coast, nature reserves, mountains
    genPlaces() {
      const S = this.S, P = this.places = [], grid = new Map(), GC = 8000;
      const add = p => {
        p.id = P.length; p.ang = p.ang || 0; p.ca = Math.cos(p.ang); p.sa = Math.sin(p.ang);
        p.seed = hash3(Math.round(p.x), Math.round(p.y), S + 3131); p.lay = null;
        P.push(p);
        const key = Math.floor(p.x / GC) + Math.floor(p.y / GC) * 4096;
        let b = grid.get(key); if (!b) grid.set(key, b = []); b.push(p);
        return p;
      };
      const crowded = (x, y, d) => {
        const i = Math.floor(x / GC), j = Math.floor(y / GC), R = Math.ceil(d / GC);
        for (let dj = -R; dj <= R; dj++) for (let di = -R; di <= R; di++) {
          const b = grid.get(i + di + (j + dj) * 4096);
          if (b) for (const p of b) if (p.type !== 'grounds' && p.type !== 'reserve' && Math.hypot(p.x - x, p.y - y) < d) return true;
        }
        return false;
      };
      const clear = (x, y, m) => {
        for (const c of this.citiesInRect(x - 40000, y - 40000, x + 40000, y + 40000)) if (Math.hypot(c.x - x, c.y - y) < (c.ext || c.R * 1.35) + m) return false;
        for (const s of this.sites) if (Math.abs(s.x - x) < s.rad + m + 400 && Math.abs(s.y - y) < s.rad + m + 400) return false;
        return true;
      };
      const nearestCity = (x, y, maxD) => {
        let best = null, bd = maxD;
        for (const c of this.citiesInRect(x - maxD, y - maxD, x + maxD, y + maxD)) { const d = Math.hypot(c.x - x, c.y - y) - c.R; if (d < bd) { bd = d; best = c; } }
        return best;
      };
      const langAt = (x, y) => this.countries[this.countryAt(x, y)].lang;
      const pseudo = (p, x, y) => ({ id: 2e6 + p.id, x: x === undefined ? p.x : x, y: y === undefined ? p.y : y, R: 0, name: p.name });

      // 1) villages along regional/local roads, service areas on motorways
      for (const rd of this.roads.slice()) {
        if (rd.cls >= 3) continue;
        const r = rng(hash3(rd.a.id % 1e7, rd.b.id % 1e7, S + 4401 + (rd.alt ? 1 : 0)));
        const T = rd.trim, nT = T.length / 2;
        let acc = rd.cls === 0 ? 20000 + r() * 15000 : 2500 + r() * 6000, walked = 0;
        for (let k = 0; k < nT - 1; k++) {
          const ax = T[k * 2], ay = T[k * 2 + 1], bx = T[k * 2 + 2], by = T[k * 2 + 3], L = Math.hypot(bx - ax, by - ay);
          while (acc <= walked + L) {
            const t = (acc - walked) / L, x = ax + (bx - ax) * t, y = ay + (by - ay) * t, ang = Math.atan2(by - ay, bx - ax);
            acc += rd.cls === 0 ? 35000 + r() * 25000 : 5000 + r() * 9000;
            if (rd.trimTun[k] || rd.trimTun[k + 1]) continue;
            const e = this.elev(x, y, 10);
            if (e < 0.006 || e > 0.42 || this.riverDist(x, y) < 90) continue;
            if (rd.cls === 0) {
              if (r() < 0.8 && clear(x, y, 1500) && !crowded(x, y, 9000))
                add({ type: 'rest', x, y, ang, road: rd.id, name: cap(makeWord(langAt(x, y), r, 2)) + ' Services', rad: 200 });
              else if (r() < 0.6 && clear(x, y, 1200) && !crowded(x, y, 6000))
                add({ type: 'toll', x, y, ang, road: rd.id, name: cap(makeWord(langAt(x, y), r, 2)) + ' Toll Plaza', rad: 140 });
              continue;
            }
            if (!clear(x, y, 1500) || crowded(x, y, 4500)) continue;
            const n = 8 + Math.floor(r() * r() * 50);
            add({ type: 'village', x, y, ang, n, road: rd.id, rw: [17, 11, 6.5][rd.cls], name: cityName(langAt(x, y), r), rad: n * 5 + 200 });
          }
          walked += L;
        }
      }
      // 2) the coast: public beaches near towns, resorts, fishing villages, lighthouses, fishing grounds
      const E = this.gridE, N = RG, cs = RCS;
      for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) {
        const k = j * N + i;
        if (E[k] <= 0) continue;
        let wd = null;
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (E[k + di + dj * N] <= 0) { wd = [di, dj]; break; }
        if (!wd) continue;
        const r = rng(hash3(i, j, S + 5150));
        if (r() > 0.45) continue;
        let x = (i + 0.5) * cs + (r() - 0.5) * cs * 0.7 * Math.abs(wd[1]), y = (j + 0.5) * cs + (r() - 0.5) * cs * 0.7 * Math.abs(wd[0]);
        if (crowded(x, y, 5000)) continue;
        let ok = false, lx = x, ly = y;
        for (let s = 0; s < 110; s++) {             // coarse march to the water...
          if (this.elev(x, y, 9) <= 0.006) { ok = true; break; }
          x += wd[0] * 200; y += wd[1] * 200;
        }
        if (!ok) continue;
        ok = false; x -= wd[0] * 500; y -= wd[1] * 500; lx = x; ly = y;
        for (let s = 0; s < 60; s++) {              // ...then find the exact shoreline
          if (this.elev(x, y, 16) <= 0.0005) { ok = true; break; }
          lx = x; ly = y; x += wd[0] * 20; y += wd[1] * 20;
        }
        if (!ok) continue;
        const g = 150;
        let nx = -(this.elev(lx + g, ly, 16) - this.elev(lx - g, ly, 16)), ny = -(this.elev(lx, ly + g, 16) - this.elev(lx, ly - g, 16));
        let nl = Math.hypot(nx, ny); if (nl < 1e-7) { nx = wd[0]; ny = wd[1]; nl = 1; }
        nx /= nl; ny /= nl;
        if (this.elev(lx + nx * 120, ly + ny * 120, 16) > 0 || this.elev(lx + nx * 250, ly + ny * 250, 16) > 0 || this.elev(lx - nx * 300, ly - ny * 300, 16) <= 0.002) continue;
        if (crowded(lx, ly, 7000) || !clear(lx, ly, 300)) continue;
        const c = nearestCity(lx, ly, 60000);
        const dc = c ? Math.hypot(c.x - lx, c.y - ly) - c.R : 1e9;
        const Tm = this.temp(lx, ly, 0.02), rv = r();
        const flat = this.elev(lx - nx * 300, ly - ny * 300, 12) < 0.035;
        let type = null;
        if (!flat) type = rv < 0.4 ? 'lighthouse' : null;
        else if (dc < 25000) type = Tm > 0.3 && rv < 0.5 ? 'resort' : 'beach';
        else type = rv < 0.55 ? 'fishing' : rv < 0.75 ? (Tm > 0.3 ? 'resort' : 'fishing') : rv < 0.87 ? 'lighthouse' : null;
        if (!type) continue;
        const lang = langAt(lx, ly), word = cap(makeWord(lang, r, r() < 0.5 ? 1 : 2));
        const name = type === 'beach' ? word + ' Beach' : type === 'resort' ? word + [' Bay', ' Sands', '-on-Sea', ' Cove'][Math.floor(r() * 4)]
          : type === 'fishing' ? cityName(lang, r) : word + ' Lighthouse';
        const anchor = { resort: 125, beach: 95, fishing: 135, lighthouse: 60 }[type];
        const p = { type, x: lx, y: ly, ang: Math.atan2(ny, nx) - Math.PI / 2, nx, ny, name, rad: { resort: 1000, beach: 600, fishing: 450, lighthouse: 120 }[type],
          temp: Tm, farm: r() < 0.4, built: 1820 + Math.floor(r() * 110) };
        p.id = P.length;
        if (!c) { if (type !== 'lighthouse') continue; }
        else {
          const rd = this.addRoad(c, pseudo(p, lx - nx * anchor, ly - ny * anchor), type === 'lighthouse' ? 3 : 2, false);
          if (!rd && type !== 'lighthouse') continue;
        }
        add(p);
        if (type === 'fishing') {
          const gx = lx + nx * 7000, gy = ly + ny * 7000;
          if (this.elev(gx, gy, 9) < -0.01 && this.elev(lx + nx * 3500, ly + ny * 3500, 9) < 0 && this.elev(lx + nx * 11000, ly + ny * 11000, 9) < 0)
            add({ type: 'grounds', x: gx, y: gy, ang: p.ang, rad: 3000 + r() * 2500, village: p.id, name: cap(makeWord(lang, r, 2)) + ' Fishing Grounds' });
        }
      }
      // 3) national parks & wildlife reserves, with a visitor centre, lodge, campsite and viewpoint
      const RN = 18, rcs = W / RN;
      const RES = {
        [CL.FOREST]: [[' National Park', ' Nature Reserve', ' Forest Reserve'], ['red deer', 'wild boar', 'wolf', 'lynx', 'brown bear', 'fox', 'owls', 'woodpeckers']],
        [CL.TAIGA]: [[' National Park', ' Wilderness Area'], ['moose', 'reindeer', 'wolf', 'brown bear', 'wolverine', 'lynx', 'capercaillie']],
        [CL.JUNGLE]: [[' Rainforest Reserve', ' National Park'], ['tiger', 'orangutan', 'tapir', 'hornbills', 'gibbons', 'king cobra', 'elephants']],
        [CL.SAVANNA]: [[' Game Reserve', ' Wildlife Reserve', ' National Park'], ['elephant', 'lion', 'giraffe', 'zebra', 'wildebeest', 'cheetah', 'rhino', 'hyena']],
        [CL.GRASS]: [[' Wildlife Reserve', ' Nature Reserve'], ['bison', 'wild horses', 'deer', 'hares', 'eagles', 'foxes', 'cranes']],
        [CL.MARSH]: [[' Wetland Sanctuary', ' Bird Sanctuary'], ['flamingos', 'herons', 'otters', 'crocodiles', 'storks', 'pelicans', 'frogs']],
        [CL.TUNDRA]: [[' Wilderness Area', ' National Park'], ['reindeer', 'arctic fox', 'musk ox', 'snowy owl', 'lemmings', 'ptarmigan']],
        [CL.DESERT]: [[' Desert Reserve'], ['oryx', 'fennec fox', 'camels', 'gazelles', 'scorpions', 'falcons']],
      };
      for (let j = 0; j < RN; j++) for (let i = 0; i < RN; i++) {
        const r = rng(hash3(i, j, S + 6060));
        if (r() > 0.6) continue;
        const x = (i + 0.25 + r() * 0.5) * rcs, y = (j + 0.25 + r() * 0.5) * rcs;
        const e = this.elev(x, y, 9);
        if (e < 0.01 || e > 0.5) continue;
        const cl = this.landClass(x, y), info = RES[cl];
        if (!info || this.farmP(x, y) > 0.05) continue;
        const rad = 6000 + r() * 9000;
        if (!clear(x, y, rad + 2000)) continue;
        const lang = langAt(x, y);
        const animals = info[1].slice().sort(() => r() - 0.5).slice(0, 4 + Math.floor(r() * 2));
        const res = add({ type: 'reserve', x, y, rad, cls: cl, animals, est: 1890 + Math.floor(r() * 120),
          name: cap(makeWord(lang, r, r() < 0.5 ? 1 : 2)) + info[0][Math.floor(r() * info[0].length)] });
        const c = nearestCity(x, y, 150000);
        const da = c ? Math.atan2(c.y - y, c.x - x) : r() * 6.28;
        const vx = x + Math.cos(da) * rad * 0.82, vy = y + Math.sin(da) * rad * 0.82;
        if (this.elev(vx, vy, 12) < 0.004) continue;
        const vc = add({ type: 'visitor', x: vx, y: vy, ang: da, parent: res.id, name: res.name + ' Visitor Centre', rad: 150 });
        res.visitor = vc.id;
        if (c) this.addRoad(c, pseudo(vc), 2, false);
        const inner = [['lodge', 0.45], ['camp', 0.6], ['viewpoint', 0.7]];
        if (TREE_CL.includes(cl)) inner.push(['lookout', 0.55]);
        for (const [t, f] of inner) {
          let px = 0, py = 0, best = -1;
          for (let q = 0; q < (t === 'viewpoint' ? 7 : 1); q++) {
            const a = r() * Math.PI * 2, d = rad * f * (0.6 + r() * 0.4);
            const qx = x + Math.cos(a) * d, qy = y + Math.sin(a) * d, qe = this.elev(qx, qy, 12);
            if (qe > 0.004 && qe > best) { best = qe; px = qx; py = qy; }
          }
          if (best < 0) continue;
          const w2 = cap(makeWord(lang, r, 2));
          const nm = t === 'lodge' ? w2 + (cl === CL.SAVANNA ? ' Safari Lodge' : ' Lodge') : t === 'camp' ? w2 + ' Campsite' : t === 'lookout' ? w2 + ' Fire Lookout' : w2 + ' Viewpoint';
          const pl = add({ type: t, x: px, y: py, ang: r() * 6.28, parent: res.id, name: nm, rad: t === 'viewpoint' ? 60 : 120 });
          this.addRoad(pseudo(vc), pseudo(pl), 3, false);
        }
      }
      // 4) mountains: hiking trail from the nearest village to a hut, then on to the summit; named passes
      for (const pk of this.nature) {
        if (pk.type !== 'peak') continue;
        const r = rng(hash3(Math.round(pk.x), Math.round(pk.y), S + 7070));
        let hx = 0, hy = 0, he = 9;
        for (let q = 0; q < 8; q++) {
          const a = q / 8 * Math.PI * 2, qx = pk.x + Math.cos(a) * 2500, qy = pk.y + Math.sin(a) * 2500, qe = this.elev(qx, qy, 10);
          if (qe > 0.05 && qe < he) { he = qe; hx = qx; hy = qy; }
        }
        if (he > 1) continue;
        let src = null, sd = 30000;
        for (const p of P) if (p.type === 'village') { const d = Math.hypot(p.x - hx, p.y - hy); if (d < sd) { sd = d; src = pseudo(p); } }
        const c = nearestCity(hx, hy, 25000);
        if (c && Math.hypot(c.x - hx, c.y - hy) - c.R < sd) src = c;
        const hut = add({ type: 'hut', x: hx, y: hy, ang: r() * 6.28, name: pk.name.replace('Mount ', '') + ' Mountain Hut', h: Math.round(he * 5200 / 10) * 10, rad: 60 });
        const vp = add({ type: 'viewpoint', x: pk.x, y: pk.y, ang: 0, name: pk.name + ' Summit', h: pk.h, summit: true, rad: 40 });
        if (src) this.addRoad(src, pseudo(hut), 4, true);
        this.addRoad(pseudo(hut), pseudo(vp), 4, true);
      }
      // 5) hotels for tourists out in the country, each with its own access road to the nearest main road
      const mainRoads = this.roads.filter(rd => rd.cls === 1 || rd.cls === 2);
      const nearRoad = (x, y, maxD, skip) => {
        let best = null, bd = maxD;
        for (const rd of mainRoads) {
          if (rd === skip || x < rd.x0 - maxD || x > rd.x1 + maxD || y < rd.y0 - maxD || y > rd.y1 + maxD) continue;
          const T = rd.trim;
          for (let k = 2; k + 5 < T.length; k += 2) {
            if (rd.trimTun[k / 2] || rd.trimTun[k / 2 + 1]) continue;
            const ax = T[k], ay = T[k + 1], vx = T[k + 2] - ax, vy = T[k + 3] - ay, L = vx * vx + vy * vy;
            const u = L ? Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / L)) : 0, px = ax + vx * u, py = ay + vy * u, d = Math.hypot(x - px, y - py);
            if (d < bd) { bd = d; best = { rd, x: px, y: py, d, ang: Math.atan2(vy, vx) }; }
          }
        }
        return best;
      };
      let jn = 0;
      const junction = (j, nm) => ({ id: 3e6 + jn++, x: j.x, y: j.y, R: 0, name: nm || `junction with ${j.rd.ref}`, on: j.rd });
      const HOTEL = {
        forest: [[' Forest Hotel', ' Woodland Retreat', ' Lakeside Lodge Hotel', ' Eco-Resort'], 'forest retreat'],
        mountain: [[' Mountain Hotel', ' Alpine Inn', ' Spa & Mountain Resort', ' Panorama Hotel'], 'mountain hotel'],
        roadside: [[' Motel', ' Roadside Inn', ' Travel Lodge', ' Coaching Inn'], 'roadside motel'],
        country: [[' Country House Hotel', ' Manor Hotel', ' Golf & Country Hotel', ' Vineyard Hotel'], 'country hotel'],
      };
      const HG = 24, hcs = W / HG;
      for (let j = 0; j < HG * 3; j++) for (let i = 0; i < HG * 3; i++) {
        const r = rng(hash3(i, j, S + 8181));
        if (r() > 0.75) continue;
        const x = (i + 0.2 + r() * 0.6) * hcs / 3, y = (j + 0.2 + r() * 0.6) * hcs / 3, e = this.elev(x, y, 10);
        if (e < 0.012 || e > 0.5 || this.riverDist(x, y) < 150) continue;
        if (!clear(x, y, 2000) || crowded(x, y, 3000)) continue;
        const cl = this.landClass(x, y), fp = this.farmP(x, y);
        const kind = e > 0.26 ? 'mountain' : TREE_CL.includes(cl) ? 'forest' : fp > 0.12 && r() < 0.6 ? 'country' : r() < 0.75 ? 'roadside' : null;
        if (!kind) continue;
        let px = x, py = y, jr;
        if (kind === 'roadside') {                          // right beside the road, a short slip road in
          jr = nearRoad(x, y, 12000); if (!jr) continue;
          const side = r() < 0.5 ? 1 : -1;
          px = jr.x - Math.sin(jr.ang) * 140 * side; py = jr.y + Math.cos(jr.ang) * 140 * side;
          if (this.elev(px, py, 12) < 0.006 || this.riverDist(px, py) < 120 || !clear(px, py, 800) || crowded(px, py, 2500)) continue;
        } else {
          jr = nearRoad(x, y, kind === 'mountain' ? 14000 : 9000);
          if (!jr || jr.d < 700) continue;                  // genuinely out in the country, at the end of its own lane
        }
        const name = cap(makeWord(langAt(px, py), r, r() < 0.6 ? 1 : 2)) + HOTEL[kind][0][Math.floor(r() * 4)];
        // the front (car park, +v side of the layout) faces the road; the access road ends at the car park
        const fx = jr.x - px, fy = jr.y - py, fl = Math.hypot(fx, fy) || 1;
        const h = add({ type: 'hotel', kind, x: px, y: py, ang: Math.atan2(-fx, fy), name, rad: 160,
          rooms: { forest: 30, mountain: 60, roadside: 24, country: 40 }[kind] + Math.floor(r() * 60), stars: kind === 'roadside' ? 2 : 3 + Math.floor(r() * 3) });
        const reach = { roadside: 24, mountain: 50, forest: 94, country: 54 }[kind];
        const rd = this.addRoad(junction(jr), pseudo(h, px + fx / fl * reach, py + fy / fl * reach), kind === 'roadside' || jr.d < 4000 ? 2 : r() < 0.4 ? 3 : 2, true);
        if (rd) { rd.access = h.name; h.road = jr.rd.id; }
      }
      // 6) back roads: quiet lanes linking one road to another (short cuts, the alternative way round)
      const BG = 40, bcs = W / BG;
      for (let j = 0; j < BG; j++) for (let i = 0; i < BG; i++) {
        const r = rng(hash3(i, j, S + 8282));
        for (let q = 0; q < 5; q++) {
          if (r() > 0.6) continue;
          const x = (i + r()) * bcs, y = (j + r()) * bcs;
          if (this.elev(x, y, 9) < 0.01 || !clear(x, y, 3000)) continue;
          const A = nearRoad(x, y, 20000); if (!A) continue;
          const Bj = nearRoad(x + (x - A.x) * 0.2, y + (y - A.y) * 0.2, 26000, A.rd); if (!Bj) continue;
          const L = Math.hypot(Bj.x - A.x, Bj.y - A.y);
          if (L < 4000 || L > 45000) continue;
          // not parallel to either road and not through a town or across water
          let ok = true;
          for (let t = 0.1; t < 0.95 && ok; t += 0.1) {
            const sx = A.x + (Bj.x - A.x) * t, sy = A.y + (Bj.y - A.y) * t;
            if (this.elev(sx, sy, 9) < 0.004 || !clear(sx, sy, 600)) ok = false;
          }
          if (!ok) continue;
          const lang = langAt(x, y), wd = cap(makeWord(lang, r, 2));
          const lonely = L > 25000, rd = this.addRoad(junction(A), junction(Bj), lonely ? (r() < 0.5 ? 2 : 3) : r() < 0.7 ? 2 : 3, false);
          if (rd) { rd.back = true; rd.lonely = lonely; rd.name = wd + (lonely ? [' Highland Road', ' Desert Road', ' Moor Road', ' Long Road'][Math.floor(r() * 4)] : [' Lane', ' Back Road', ' Old Way', ' Cut', ' Road'][Math.floor(r() * 5)]); }
        }
      }
      for (const ps of this._passes) {
        if (crowded(ps.x, ps.y, 6000)) continue;
        const r = rng(hash3(Math.round(ps.x), Math.round(ps.y), S + 7171));
        add({ type: 'pass', x: ps.x, y: ps.y, h: Math.round(ps.e * 5200 / 10) * 10, name: cap(makeWord(langAt(ps.x, ps.y), r, 2)) + ' Pass', rad: 50 });
      }
    }
    indexPlaces() {
      const PB = 16384;
      this.placeBuckets = new Map();
      for (const p of this.places) {
        const R = p.type === 'reserve' ? p.rad * 1.15 : p.type === 'grounds' ? p.rad * 1.1 : p.rad + 300;
        for (let j = Math.floor((p.y - R) / PB); j <= Math.floor((p.y + R) / PB); j++)
          for (let i = Math.floor((p.x - R) / PB); i <= Math.floor((p.x + R) / PB); i++) {
            const k = i + j * 4096;
            let b = this.placeBuckets.get(k); if (!b) this.placeBuckets.set(k, b = []); b.push(p);
          }
      }
    }
    placesInRect(x0, y0, x1, y1) {
      const PB = 16384, set = new Set();
      for (let j = Math.floor(y0 / PB); j <= Math.floor(y1 / PB); j++)
        for (let i = Math.floor(x0 / PB); i <= Math.floor(x1 / PB); i++) {
          const b = this.placeBuckets.get(i + j * 4096);
          if (b) for (const p of b) set.add(p);
        }
      return [...set];
    }
    reserveR(p, th) { return p.rad * (0.8 + 0.32 * noise2(Math.cos(th) * 1.4 + p.id * 3.1, Math.sin(th) * 1.4, this.S + 77)); }
    reserveAt(x, y) {
      for (const p of this.placesInRect(x, y, x, y)) {
        if (p.type !== 'reserve') continue;
        const d = Math.hypot(x - p.x, y - p.y);
        if (d < this.reserveR(p, Math.atan2(y - p.y, x - p.x))) return p;
      }
      return null;
    }
    groundsAt(x, y) {
      for (const p of this.placesInRect(x, y, x, y)) {
        if (p.type !== 'grounds') continue;
        const dx = x - p.x, dy = y - p.y, u = dx * p.ca + dy * p.sa, v = -dx * p.sa + dy * p.ca;
        if ((u / p.rad) ** 2 + (v / (p.rad * 0.6)) ** 2 < 1) return p;
      }
      return null;
    }
    toPlace(p, x, y, out) { const dx = x - p.x, dy = y - p.y; out[0] = dx * p.ca + dy * p.sa; out[1] = -dx * p.sa + dy * p.ca; return out; }
    // the small place (village, beach, farm...) whose grounds contain (x,y)
    placeAt(x, y) {
      const q = [0, 0];
      for (const p of this.placesInRect(x, y, x, y)) {
        if (p.type === 'reserve' || p.type === 'grounds' || p.type === 'pass') continue;
        const L = this.placeLayout(p), e = L.ext;
        this.toPlace(p, x, y, q);
        if (q[0] >= e[0] && q[0] <= e[2] && q[1] >= e[1] && q[1] <= e[3]) return p;
      }
      return null;
    }
    // buildings & grounds of a small place, in its local frame (u, v): [u0,v0,u1,v1,floors,use,group]
    placeLayout(p) {
      if (p.lay) return p.lay;
      const r = rng(p.seed), B = [], X = { lanes: [], lots: [], sand: [], paved: [], umbrellas: [], boats: [], pier: [], racks: [], cages: [], tents: [], round: [], green: [] };
      let ext;
      const lang = this.countries[this.countryAt(p.x, p.y)].lang, word = () => cap(makeWord(lang, r, r() < 0.6 ? 1 : 2));
      if (p.type === 'village') {
        const L = Math.max(140, p.n * 8);
        for (const side of [-1, 1]) for (let u = -L / 2; u < L / 2; u += 14 + r() * 12) {
          if (Math.abs(u + 5) < 26 || r() < 0.18) continue;
          const w = 8 + r() * 5, d = 8 + r() * 4, sb = p.rw + 5 + r() * 7, v0 = side > 0 ? sb : -sb - d;
          B.push([u, v0, u + w, v0 + d, r() < 0.35 ? 2 : 1, 'House', 'h']);
          if (r() < 0.5) X.green.push([u - 3, side > 0 ? v0 + d : v0 - 18, u + w + 3, side > 0 ? v0 + d + 18 : v0]);
        }
        const o = p.rw - 6;
        X.paved.push([-22, 9 + o, 22, 46 + o]);
        B.push([-9, 24 + o, 9, 44 + o, 2, ['Village church', 'Village mosque', 'Village temple'][Math.floor(r() * 3)], 'c']);
        B.push([-20, -26 - o, -2, -12 - o, 1, `${word()} Village Shop`, 's']);
        B.push([4, -26 - o, 20, -13 - o, 1, r() < 0.5 ? `${word()} Tea House` : `${word()} Pub`, 's']);
        if (p.n > 20) B.push([L * 0.22, -52 - o, L * 0.22 + 34, -24 - o, 2, 'Village school', 'c']);
        if (p.n > 30) B.push([-L * 0.3, -50 - o, -L * 0.3 + 18, -30 - o, 1, 'Health post', 'c']);
        let ve = 60;
        if (p.n > 26) {
          const lu = -L * 0.18; X.lanes.push([lu, 0, lu, 170]); ve = 180;
          for (let v = 22 + o; v < 160; v += 15 + r() * 6) for (const s2 of [-1, 1]) if (r() < 0.8) {
            const u0 = s2 > 0 ? lu + 10 : lu - 10 - 9;
            B.push([u0, v, u0 + 9, v + 9, r() < 0.3 ? 2 : 1, 'House', 'h']);
          }
        }
        ext = [-L / 2 - 10, -60, L / 2 + 10, ve];
      } else if (p.type === 'rest') {
        X.lanes.push([-90, 0, -55, 28], [140, 0, 105, 28]);
        X.lots.push([-55, 28, 110, 100]);
        B.push([-35, 36, 5, 56, 1, 'Fuel station', 'i'], [15, 36, 62, 62, 1, `${word()} Café, shop & toilets`, 's']);
        if (r() < 0.5) B.push([70, 36, 104, 58, 2, `${word()} Motel`, 't']);
        X.round.push([-15, 80, 4, '#d6e8c8']);
        ext = [-90, 0, 140, 105];
      } else if (p.type === 'beach' || p.type === 'resort') {
        const res = p.type === 'resort', L = res ? 1000 + r() * 600 : 420 + r() * 420, A = res ? 125 : 95;
        X.sand.push([-L / 2, -46, L / 2, 8]);
        X.paved.push([-L / 2, -58, L / 2, -46]);
        for (let v = -40; v < -8; v += 7) for (let u = -L / 2 + 10; u < L / 2 - 10; u += 9) if (r() < (res ? 0.65 : 0.4)) X.umbrellas.push([u + r() * 3, v, Math.floor(r() * 5)]);
        for (let u = -L / 2 + 60; u < L / 2; u += 180) B.push([u, -7, u + 3, -4, 1, 'Lifeguard tower', 'c']);
        X.lots.push([-45, -A - 38, 45, -A + 22]);
        X.lanes.push([0, -A - 40, 0, -60]);
        for (let u = -L / 2 + 40; u < L / 2 - 20; u += 110 + r() * 60) if (Math.abs(u) > 55) B.push([u, -72, u + 12, -61, 1, `${word()} ${['Beach Café', 'Ice Cream', 'Surf Shop', 'Seafood Grill', 'Beach Bar'][Math.floor(r() * 5)]}`, 's']);
        B.push([55, -76, 70, -64, 1, 'Toilets & showers', 'c']);
        if (res) {
          for (let u = -L / 2 + 20; u < L / 2 - 40; u += 50 + r() * 25) {
            if (Math.abs(u + 20) < 70) continue;
            B.push([u, -128, u + 34 + r() * 10, -84, 4 + Math.floor(r() * 9), `Hotel ${word()}`, 't']);
            if (r() < 0.6) X.round.push([u + 18, -150, 7, '#8fc7ea']);   // pool
          }
          for (let u = -L / 2 + 30; u < L / 2 - 30; u += 30 + r() * 20) if (r() < 0.6 && Math.abs(u) > 60)
            B.push([u, -205, u + 16, -180, 1 + Math.floor(r() * 3), r() < 0.5 ? `${word()} Restaurant` : 'Holiday apartments', r() < 0.5 ? 's' : 't']);
          X.lanes.push([-L / 2 + 10, -165, L / 2 - 10, -165]);
        }
        ext = [-L / 2, res ? -220 : -140, L / 2, 10];
      } else if (p.type === 'fishing') {
        X.pier.push([-3, -6, 3, 120], [-3, 100, 30, 106]);
        for (let q = 0; q < 6 + Math.floor(r() * 6); q++) X.boats.push([(r() < 0.5 ? -1 : 1) * (9 + r() * 22), 20 + r() * 85, 9 + r() * 8, Math.PI / 2 + (r() - 0.5) * 0.4]);
        for (let u = -110; u < 110; u += 14 + r() * 10) if (r() < 0.55) X.boats.push([u, -2 - r() * 4, 6 + r() * 3, (r() - 0.5) * 0.6 + Math.PI / 2]);
        X.paved.push([-35, -48, 35, -8]);
        B.push([-20, -44, 20, -20, 1, 'Fish market & auction hall', 's'], [32, -40, 62, -14, 1, 'Boat repair shed', 'i'], [-68, -46, -42, -22, 1, 'Ice plant & cold store', 'i']);
        for (let u = -100; u < 100; u += 9) if (r() < 0.5) X.racks.push([u, -16, u + 6, -12]);
        for (let u = -190; u < 190; u += 21) for (let v = -270; v < -62; v += 21) {
          if (Math.hypot(u, v + 150) > 175 + r() * 30 || r() < 0.45 || (Math.abs(u) < 50 && v > -175)) continue;
          B.push([u, v, u + 9 + r() * 3, v + 8 + r() * 3, r() < 0.3 ? 2 : 1, 'House', 'h']);
        }
        B.push([-60, -110, -40, -85, 2, ['Harbour chapel', 'Fishermen’s mosque', 'Sea temple'][Math.floor(r() * 3)], 'c'], [52, -110, 74, -92, 1, `${word()} Seafood Restaurant`, 's']);
        X.lots.push([-28, -160, 28, -115]);
        X.lanes.push([0, -160, 0, -48], [-150, -80, 150, -80]);
        if (p.farm) for (let a = 0; a < 3; a++) for (let b = 0; b < 4; b++) X.cages.push([-60 + b * 30 + 140, 260 + a * 30, 10]);
        ext = [-200, -290, 200, 130];
      } else if (p.type === 'lighthouse') {
        X.round.push([0, -18, 6, '#ffffff']);
        B.push([-26, -40, -8, -28, 1, 'Lighthouse keeper’s cottage', 'h']);
        ext = [-32, -48, 14, 0];
      } else if (p.type === 'visitor') {
        B.push([-26, -22, 26, 6, 1, 'Visitor centre & museum', 't'], [32, -18, 46, -6, 1, 'Ranger station', 'c']);
        X.lots.push([-32, 14, 32, 55]);
        ext = [-40, -30, 50, 60];
      } else if (p.type === 'lodge') {
        B.push([-22, -12, 22, 12, 2, p.name, 't']);
        for (let q = 0; q < 8; q++) { const a = q / 8 * Math.PI * 2, cx = Math.cos(a) * 55, cy = Math.sin(a) * 55; B.push([cx - 5, cy - 4, cx + 5, cy + 4, 1, 'Guest cabin', 't']); }
        X.round.push([0, 30, 6, '#8fc7ea']);
        ext = [-70, -70, 70, 70];
      } else if (p.type === 'camp') {
        for (let a = -50; a <= 50; a += 14) for (let b = -50; b <= 50; b += 14) if (Math.hypot(a, b) > 14 && r() < 0.55) X.tents.push([a + r() * 4, b + r() * 4, Math.floor(r() * 4)]);
        B.push([-7, -5, 7, 5, 1, 'Toilet & shower block', 'c']);
        X.round.push([20, 0, 3, '#e08a4a']);   // campfire
        ext = [-60, -60, 60, 60];
      } else if (p.type === 'hotel') {
        const k = p.kind;
        if (k === 'roadside') {
          B.push([-34, -30, 34, -16, 2, p.name, 't'], [-34, -12, -20, 8, 1, 'Reception & diner', 's']);
          X.lots.push([-16, -12, 34, 26]); ext = [-40, -36, 40, 30];
        } else if (k === 'mountain') {
          B.push([-30, -16, 30, 4, 4 + Math.floor(r() * 3), p.name, 't'], [-30, 8, 0, 24, 1, 'Spa & indoor pool', 't'], [6, 8, 30, 20, 1, 'Ski & bike store', 'i']);
          X.lots.push([-30, 30, 30, 52]); X.round.push([40, -6, 7, '#8fc7ea']); ext = [-38, -24, 50, 58];
        } else if (k === 'forest') {
          B.push([-24, -12, 24, 10, 2 + Math.floor(r() * 2), p.name, 't']);
          for (let q = 0; q < 10; q++) { const a = q / 10 * Math.PI * 2, cx = Math.cos(a) * 62, cy = Math.sin(a) * 50; B.push([cx - 6, cy - 4, cx + 6, cy + 4, 1, 'Guest chalet', 't']); }
          X.round.push([0, 26, 8, '#8fc7ea']); X.lots.push([-20, 76, 20, 96]); ext = [-74, -60, 74, 100];
        } else {
          B.push([-28, -20, 28, 6, 3, p.name, 't'], [-28, 10, -6, 26, 1, 'Restaurant & orangery', 's'], [2, 10, 28, 24, 1, 'Conference barn', 't']);
          X.round.push([40, 18, 7, '#8fc7ea']); X.lots.push([-28, 34, 28, 56]); ext = [-36, -28, 52, 60];
        }
      } else if (p.type === 'toll') {
        B.push([-30, 26, 10, 44, 2, 'Toll office & control room', 'i'], [16, 26, 40, 40, 1, 'Maintenance garage', 'i']);
        X.lots.push([-30, 48, 40, 70]);
        ext = [-40, 20, 46, 74];
      } else if (p.type === 'lookout') {
        B.push([-3, -3, 3, 3, 6, 'Fire lookout tower', 't'], [8, -6, 20, 4, 1, 'Ranger cabin', 'h']);
        X.round.push([0, 0, 9, '#e8e2d6']);
        ext = [-12, -12, 24, 12];
      } else if (p.type === 'viewpoint') {
        X.round.push([0, 0, 8, '#e8e2d6']);
        if (!p.summit) X.lots.push([14, -8, 34, 8]);
        ext = [-12, -12, p.summit ? 12 : 36, 12];
      } else if (p.type === 'hut') {
        B.push([-8, -6, 8, 6, 2, p.name, 't']);
        ext = [-12, -10, 12, 10];
      } else ext = [-1, -1, 1, 1];
      p.lay = { B, X, ext };
      return p.lay;
    }
    // farmsteads of one 3 km farmland region
    farmsteads(ri, rj) {
      const key = ri * 100003 + rj;
      this._farmC = this._farmC || new Map();
      let out = this._farmC.get(key);
      if (out) return out;
      if (this._farmC.size > 30000) this._farmC.clear();
      out = [];
      const FR = 3000, r = rng(hash3(ri, rj, this.S + 7100));
      const n = 3 + Math.floor(r() * 4);   // ≈ one farm per 150–300 ha of farmland
      for (let k = 0; k < n; k++) {
        const x = (ri + 0.12 + r() * 0.76) * FR, y = (rj + 0.12 + r() * 0.76) * FR, ang = r() * Math.PI;
        const kr = r(), nr = r();
        if (out.some(o => Math.hypot(o.x - x, o.y - y) < 420)) continue;   // farms keep their distance
        if (this.landClass(x, y) !== CL.FARM) continue;
        const near = this.citiesInRect(x - 40000, y - 40000, x + 40000, y + 40000);
        if (near.length && this.inCity(x, y, near)) continue;
        if (this.siteAt(x, y) || this.placeAt(x, y) || this.riverDist(x, y) < 70 || this.railDist(x, y) < 40) continue;
        const T = this.temp(x, y, 0.1);
        const kinds = T > 0.55 ? ['crop', 'crop', 'poultry', 'greenhouse', 'orchard', 'processing'] : ['crop', 'crop', 'dairy', 'dairy', 'poultry', 'orchard', 'pigs', 'sheep', 'mushroom', 'processing'];
        let kind = kinds[Math.floor(kr * kinds.length)];
        if (nr > 0.55 && this.riverDist(x, y) < 900) kind = 'fishfarm';     // hatcheries & ponds need running water
        const lang = this.countries[this.countryAt(x, y)].lang, rr = rng(hash3(ri, rj, k + 7));
        const nm = cap(makeWord(lang, rr, nr < 0.6 ? 1 : 2)) + { crop: ' Farm', dairy: ' Dairy Farm', poultry: ' Poultry Farm', greenhouse: ' Greenhouses', orchard: ' Orchards', pigs: ' Farm',
          sheep: ' Sheep Farm', mushroom: ' Mushroom Farm', fishfarm: ' Fish Farm', processing: ' Agri-Processing' }[kind];
        out.push({ x, y, ang, ca: Math.cos(ang), sa: Math.sin(ang), kind, name: nm, seed: hash3(ri, rj, k + this.S), T, lay: null, track: undefined });
      }
      this._farmC.set(key, out);
      return out;
    }
    farmLayout(f) {
      if (f.lay) return f.lay;
      const r = rng(f.seed), B = [], silos = [], ponds = [];
      B.push([-40, -30, -26, -18, r() < 0.5 ? 2 : 1, 'Farmhouse', 'h']);
      B.push([-12, -30, 22, -8, 1, f.kind === 'dairy' || f.kind === 'sheep' ? 'Hay barn (hayloft)' : 'Barn', 'f']);
      if (f.kind === 'dairy') { B.push([-38, 2, 38, 13, 1, 'Cattle shed', 'f'], [-38, 18, 10, 29, 1, 'Cattle shed', 'f'], [14, 18, 38, 29, 1, 'Milking parlour', 'f']); silos.push([30, -20, 4.5]); }
      else if (f.kind === 'poultry') { for (let q = 0; q < 3; q++) B.push([-40, 2 + q * 11, 40, 9 + q * 11, 1, 'Poultry house', 'f']); B.push([28, -30, 38, -22, 1, 'Chicken coop', 'f']); }
      else if (f.kind === 'pigs') B.push([-36, 4, 36, 16, 1, 'Pigsty', 'f'], [-36, 20, 10, 30, 1, 'Pigsty', 'f']);
      else if (f.kind === 'greenhouse') B.push([-40, 0, 40, 36, 1, 'Greenhouse', 'g'], [-40, 40, 40, 70, 1, 'Greenhouse', 'g']);
      else if (f.kind === 'orchard') B.push([-6, 2, 20, 18, 1, 'Packing shed', 'f'], [24, 2, 40, 18, 1, 'Cold store', 'f']);
      else if (f.kind === 'sheep') B.push([-36, 4, 20, 18, 1, 'Sheepfold', 'f'], [24, 4, 40, 18, 1, 'Shearing shed', 'f']);
      else if (f.kind === 'mushroom') for (let q = 0; q < 3; q++) B.push([-40, 2 + q * 10, 30, 9 + q * 10, 1, 'Mushroom growing house', 'f']);
      else if (f.kind === 'fishfarm') { B.push([-36, 2, -6, 18, 1, 'Fish hatchery', 'f']); for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) ponds.push([0 + a * 26, 2 + b * 24, 22 + a * 26, 22 + b * 24]); }
      else if (f.kind === 'processing') { B.push([-40, 2, 20, 30, 1, 'Agricultural processing facility', 'f'], [24, 2, 40, 30, 1, 'Agricultural warehouse', 'f']); silos.push([34, -24, 5], [34, -11, 5]); }
      else { B.push([-10, 2, 26, 20, 1, 'Farm equipment shed', 'f']); silos.push([34, -24, 5], [34, -11, 5]); if (r() < 0.5) silos.push([34, 2, 5]); if (r() < 0.4) B.push([-40, 4, -14, 20, 1, 'Grain store', 'f']); }
      f.lay = { B, silos, ponds, yard: [-46, -36, f.kind === 'fishfarm' ? 58 : 46, f.kind === 'greenhouse' ? 74 : f.kind === 'fishfarm' ? 52 : 34] };
      return f.lay;
    }
    // farm track from the farmyard to the nearest road
    farmTrack(f) {
      if (f.track !== undefined) return f.track;
      let best = null, bd = 2500;
      for (const rd of this.roadsInRect(f.x - 2500, f.y - 2500, f.x + 2500, f.y + 2500)) {
        if (rd.cls > 2) continue;
        const P = rd.trim;
        for (let i = 0; i + 3 < P.length; i += 2) {
          const ax = P[i], ay = P[i + 1], vx = P[i + 2] - ax, vy = P[i + 3] - ay, L = vx * vx + vy * vy;
          const u = L ? clamp(((f.x - ax) * vx + (f.y - ay) * vy) / L, 0, 1) : 0;
          const px = ax + vx * u, py = ay + vy * u, d = Math.hypot(px - f.x, py - f.y);
          if (d < bd) { bd = d; best = [f.x, f.y, px, py]; }
        }
      }
      if (!best) for (const p of this.placesInRect(f.x - 2500, f.y - 2500, f.x + 2500, f.y + 2500))
        if (p.type === 'village') { const d = Math.hypot(p.x - f.x, p.y - f.y); if (d < bd) { bd = d; best = [f.x, f.y, p.x, p.y]; } }
      if (best) {
        const a = rng(hash3(Math.floor(f.x / 3000), Math.floor(f.y / 3000), this.S + 700))() * Math.PI, cs = Math.cos(a), sn = Math.sin(a);
        const dx = best[2] - f.x, dy = best[3] - f.y, du = dx * cs + dy * sn;
        best = [f.x, f.y, f.x + du * cs, f.y + du * sn, best[2], best[3]];
        const legs = [[best[0], best[1], best[2], best[3]], [best[2], best[3], best[4], best[5]]];
        check: for (let t = 0.1; t < 1; t += 0.1) for (const [ax, ay, bx, by] of legs) {
          const x = ax + (bx - ax) * t, y = ay + (by - ay) * t;
          if (this.siteAt(x, y) || this.riverDist(x, y) < 5 || this.elev(x, y, 12) <= 0.002) { best = null; break check; }
        }
        if (best) { const nc = this.citiesInRect(best[2] - 40000, best[3] - 40000, best[2] + 40000, best[3] + 40000); if (nc.length && this.inCity(best[2], best[3], nc)) best = null; }
      }
      f.track = best;
      return best;
    }
    roadsInRect(x0, y0, x1, y1) {
      const set = new Set();
      for (let j = Math.floor(y0 / ROAD_BUCKET); j <= Math.floor(y1 / ROAD_BUCKET); j++)
        for (let i = Math.floor(x0 / ROAD_BUCKET); i <= Math.floor(x1 / ROAD_BUCKET); i++) {
          const b = this.roadBuckets.get(i + j * 4096);
          if (b) for (const idx of b) set.add(idx);
        }
      const out = [];
      for (const idx of set) {
        const e = this.roads[idx];
        if (e.x1 >= x0 && e.x0 <= x1 && e.y1 >= y0 && e.y0 <= y1) out.push(e);
      }
      return out;
    }

    // -------------------------------------------------------- railways & ferries
    stationPos(c) {
      // (cell keys can be negative: -1 is the cell just north of the centre, so "not found" is null, not -1)
      let k = null;
      for (const [key, t] of c.plan) if (t === 'trainstation') k = key;
      c.yardF = null;
      if (k === null) return [c.x, c.y];
      const stBlk = key => {
        const ii = Math.round(key / 65536), jj = key - ii * 65536, cc = this.cell(c, ii, jj);
        return cc && cc.kind === 'urban' ? this.blocks(c, cc).find(b => b.type === 'trainstation') : null;
      };
      const longSide = b => b ? Math.max(b.B[2] - b.B[0], b.B[3] - b.B[1]) : 0;
      const wetShare = b => {
        if (!b) return 1;
        const P = [0, 0], [x0, y0, x1, y1] = b.B, nx = Math.max(2, Math.ceil((x1 - x0) / 30)), ny = Math.max(2, Math.ceil((y1 - y0) / 30));
        this.toWorld(c, (x0 + x1) / 2, (y0 + y1) / 2, P);
        const rv = b.cell.nearRiver && this.riverDist(P[0], P[1]) < Math.hypot(x1 - x0, y1 - y0) / 2 + 40;
        let wet = 0;
        for (let q = 0; q <= ny; q++) for (let a = 0; a <= nx; a++) { this.toWorld(c, x0 + (x1 - x0) * a / nx, y0 + (y1 - y0) * q / ny, P); if (this.elev(P[0], P[1], 16) <= 0.001 || (rv && this.riverDist(P[0], P[1]) < 5)) wet++; }
        return wet / ((nx + 1) * (ny + 1));
      };
      const good = b => b && wetShare(b) <= 0.1 && (c.pop < 100000 || longSide(b) >= 260);
      if (!good(stBlk(k))) {
        // a station block half in the river, or a big city's station squeezed between river, port and shore:
        // move it to a nearby cell with dry land (and room for long platforms)
        const i0 = Math.round(k / 65536), j0 = k - i0 * 65536, cand = [];
        for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) if (di || dj) cand.push([di * di + dj * dj, (i0 + di) * 65536 + (j0 + dj)]);
        cand.sort((a, b) => a[0] - b[0]);
        for (const [, k2] of cand) {
          const other = c.plan.get(k2) || null;
          if (other && FAC[other] && FAC[other].big) continue;
          const swap = () => { c.plan.set(k2, 'trainstation'); if (other) c.plan.set(k, other); else c.plan.delete(k); c.cells.delete(k); c.cells.delete(k2); };
          const undo = () => { c.plan.set(k, 'trainstation'); if (other) c.plan.set(k2, other); else c.plan.delete(k2); c.cells.delete(k); c.cells.delete(k2); };
          swap();
          if (good(stBlk(k2))) { k = k2; break; }
          undo();
        }
      }
      const i = Math.round(k / 65536), j = k - i * 65536;
      const cl = this.cell(c, i, j);
      if (cl && cl.kind === 'urban') {
        const b = this.blocks(c, cl).find(b => b.type === 'trainstation');
        if (b) { c.yardF = this.yardFrame(c, b); return [c.yardF.x, c.yardF.y]; }
      }
      return [c.x, c.y];
    }
    // the platform area of a station block: from just behind the (actual) station building to the back of the block,
    // tracks along the front street
    yardFrame(c, b) {
      const [x0, y0, x1, y1] = b.B, F = b.front, horiz = F === 0 || F === 2;
      // across-axis coordinate measured from the front edge towards the back
      const back = F === 0 ? (x, y) => y - y0 : F === 2 ? (x, y) => y1 - y : F === 1 ? (x, y) => x1 - x : (x, y) => x - x0;
      const dim = horiz ? y1 - y0 : x1 - x0;
      let bBack = 0;
      for (const B of this.buildings(c, b)) bBack = Math.max(bBack, back(B[0], B[1]), back(B[2], B[3]), back(B[0], B[3]), back(B[2], B[1]));
      const a0 = bBack + 7, a1 = dim - 5, depth = Math.max(0, a1 - a0);
      const f = this.frame(c, b), P = [0, 0], Q = [0, 0];
      // local point at across-coordinate a, along the middle of the block
      const loc = a => F === 0 ? [(x0 + x1) / 2, y0 + a] : F === 2 ? [(x0 + x1) / 2, y1 - a] : F === 1 ? [x1 - a, (y0 + y1) / 2] : [x0 + a, (y0 + y1) / 2];
      this.rigid(f, ...loc(a0), P); this.rigid(f, ...loc(a0 + 1), Q);
      const bx = Q[0] - P[0], by = Q[1] - P[1], bl = Math.hypot(bx, by) || 1;
      const ux = horiz ? f.ux : -f.uy, uy = horiz ? f.uy : f.ux, vx = -uy, vy = ux;
      const mid = this.rigid(f, ...loc(a0 + depth / 2), [0, 0]);
      // front = which way along v the station building is
      return { x: mid[0], y: mid[1], sx: P[0], sy: P[1], bkx: bx / bl, bky: by / bl, ux, uy, Lp: (horiz ? x1 - x0 : y1 - y0) - 8, depth, front: Math.sign(-(bx * vx + by * vy)) || 1, blk: true };
    }
    // station track layouts: platform tracks, points fanning out to the lines at each end, buffer stops at a terminus;
    // every line's last kilometre is bent so it runs straight into the station along its axis
    genYards(rails) {
      const yards = this.yards = [], ends = new Map();
      this.yardByCity = new Map();
      for (const rl of rails) for (const e of [0, 1]) { const c = e ? rl.b : rl.a; if (!ends.has(c)) ends.set(c, []); ends.get(c).push({ rl, e }); }
      const dist = (P, k, x, y) => Math.hypot(P[k * 2] - x, P[k * 2 + 1] - y);
      const oriented = ({ rl, e }) => { const A = Array.from(rl.p); if (e === 1) return A; const B = []; for (let k = A.length - 2; k >= 0; k -= 2) B.push(A[k], A[k + 1]); return B; };
      for (const [c, list] of ends) {
        let Y = c.yardF;
        const [sx0, sy0] = c.station;
        if (!Y) {
          // no station block: lay the station along the average direction of its lines
          let sx = 0, sy = 0;
          for (const it of list) { const A = oriented(it), np = A.length / 2; let k = np - 1; while (k > 0 && dist(A, k, sx0, sy0) < 1500) k--; let dx = A[k * 2] - sx0, dy = A[k * 2 + 1] - sy0; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l; if (sx * dx + sy * dy < 0) { dx = -dx; dy = -dy; } sx += dx; sy += dy; }
          const l = Math.hypot(sx, sy) || 1;
          Y = { x: sx0, y: sy0, ux: sx / l || 1, uy: sy / l, Lp: 180, depth: 34, front: 1, blk: false };
        }
        const big = c.pop >= 1e6 ? 3 : c.pop >= 250000 ? 2 : c.pop >= 60000 ? 1 : 0;
        const vx = -Y.uy, vy = Y.ux;
        // platform & track pattern across the strip: P T T P T T P … (side + island platforms)
        const want = clamp(Math.max(list.length + 1, [2, 3, 5, 8][big]), 2, 12), PW0 = big >= 2 ? 8 : 6, TW = 4.6;
        let n = want, width = 0, PW = PW0;
        const nP = m => Math.ceil(m / 2) + 1, wOf = m => nP(m) * PW + m * TW;
        while (n > 2 && wOf(n) > Y.depth) n--;
        if (wOf(n) > Y.depth) PW = clamp((Y.depth - n * TW) / nP(n), 3, PW0);      // a small station: narrow platforms
        const items = []; for (let i = 0; i < n; i++) { if (i % 2 === 0) items.push('P'); items.push('T'); } items.push('P');
        for (const it of items) width += it === 'P' ? PW : TW;
        const tracks = [], plats = []; let o = -width / 2;
        for (const it of items) { if (it === 'P') { plats.push([o, o + PW]); o += PW; } else { tracks.push(o + TW / 2); o += TW; } }
        // the platforms sit just behind the station building, not out at the back of a big block
        let cx = c.station[0], cy = c.station[1];
        if (Y.blk && Y.depth >= width) { cx = Y.sx + Y.bkx * width / 2; cy = Y.sy + Y.bky * width / 2; c.station = [cx, cy]; }
        // platforms only on dry land: the longest dry stretch along the axis (a river through the block cuts them short)
        let Lp = Math.max(90, Y.Lp - 6);
        {
          const st = 10, ok = [], rv = this.riverDist(cx, cy) < Math.hypot(Lp / 2, width / 2) + 6;   // (no river within reach: skip the lookups)
          for (let u = -Lp / 2; u <= Lp / 2 + 0.01; u += st) {
            let dryU = true;
            for (const v of [-width / 2, 0, width / 2]) { const x = cx + Y.ux * u + vx * v, y = cy + Y.uy * u + vy * v; if (this.elev(x, y, 16) <= 0.001 || (rv && this.riverDist(x, y) < 5)) { dryU = false; break; } }
            ok.push(dryU);
          }
          let bs = 0, bl = 0;
          for (let q = 0; q < ok.length;) { if (!ok[q]) { q++; continue; } let e = q; while (e < ok.length && ok[e]) e++; if (e - q > bl) { bl = e - q; bs = q; } q = e; }
          if (bl < ok.length && bl * st >= 70) {
            const u0 = -Lp / 2 + bs * st + 5, u1 = -Lp / 2 + (bs + bl - 1) * st - 5, um = (u0 + u1) / 2;
            cx += Y.ux * um; cy += Y.uy * um; Lp = u1 - u0; c.station = [cx, cy];
          }
        }
        const Lx = 25, maxO = Math.max(...tracks.map(Math.abs)), Lfan = Math.max(60, maxO * 8);
        // which end each line comes in at
        const sides = list.map(it => {
          const A = oriented(it), np = A.length / 2;
          let k = np - 1; while (k > 0 && dist(A, k, cx, cy) < 900) k--;
          return { it, A, s: Math.sign((A[k * 2] - cx) * Y.ux + (A[k * 2 + 1] - cy) * Y.uy) || 1 };
        });
        const yard = { id: yards.length, city: c, x: cx, y: cy, ux: Y.ux, uy: Y.uy, vx, vy, Lp, Lx, Lfan, tracks, plats, front: Y.front, blk: Y.blk,
          open: { '-1': sides.some(q => q.s < 0), '1': sides.some(q => q.s > 0) }, lines: list.length };
        for (const { it, A, s } of sides) {
          const np = A.length / 2, Lth = Lp / 2 + Lx + Lfan;
          const Tx = cx + Y.ux * s * Lth, Ty = cy + Y.uy * s * Lth;
          // join the line to the station axis with circular curves of at least R: a corner X on the axis beyond the points,
          // the line left at P[j] (far enough out that both bends fit), the old track from P[jm] to P[j] as the lead-in
          const R = it.rl.hs ? 1200 : 600, ang = (ax, ay, bx, by) => Math.acos(clamp((ax * bx + ay * by) / ((Math.hypot(ax, ay) * Math.hypot(bx, by)) || 1), -1, 1));
          let best = null;
          for (let j = np - 2; j >= Math.max(2, np >> 1); j--) {
            const dj = dist(A, j, cx, cy); if (dj < Lth + 150) continue;
            if (dj > Lth + 6000) break;
            let jm = j; while (jm > 0 && dist(A, jm, A[j * 2], A[j * 2 + 1]) < 500) jm--;
            const px = A[j * 2], py = A[j * 2 + 1], lx = px - A[jm * 2], ly = py - A[jm * 2 + 1], la = Math.hypot(lx, ly);
            let dx = Math.max(60, (px - Tx) * Y.ux * s + (py - Ty) * Y.uy * s) * 0.5, ok = false, Xx = 0, Xy = 0, need = 0;
            for (let it2 = 0; it2 < 4; it2++) {
              Xx = Tx + Y.ux * s * dx; Xy = Ty + Y.uy * s * dx;
              const th1 = ang(lx, ly, Xx - px, Xy - py), th2 = ang(Xx - px, Xy - py, -Y.ux * s, -Y.uy * s);
              const t1 = R * Math.tan(th1 / 2), t2 = R * Math.tan(th2 / 2), mid = Math.hypot(Xx - px, Xy - py);
              need = Math.max(t1 - la * 0.95, t1 - mid * 0.5, t2 - (mid - t1) * 0.5, t2 - dx * 0.95);   // as filletLine caps each bend
              if (need <= 0) { ok = true; break; }
              dx = Math.max(60, t2 / 0.9);
            }
            if (ok || !best || need < best.need) best = { j, jm, Xx, Xy, need };
            if (ok) break;
          }
          let out;
          if (!best) out = A.slice(0, Math.max(2, A.length - 2)).concat([Tx, Ty]);
          else {
            const { j, jm, Xx, Xy } = best;
            out = A.slice(0, jm * 2).concat(filletLine([A[jm * 2], A[jm * 2 + 1], A[j * 2], A[j * 2 + 1], Xx, Xy, Tx, Ty], R, 25));
          }
          const rl = it.rl;
          let P = out;
          if (it.e === 0) { const B = []; for (let k = P.length - 2; k >= 0; k -= 2) B.push(P[k], P[k + 1]); P = B; }
          rl.p = Float64Array.from(P);
          if (it.e === 0) rl.yardA = yard.id; else rl.yardB = yard.id;
        }
        let x0 = 1e30, y0 = 1e30, x1 = -1e30, y1 = -1e30;
        for (const [px, py] of this.yardPolys(yard).flatMap(L => [[L[0], L[1]], [L[L.length - 2], L[L.length - 1]]])) { x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py); }
        Object.assign(yard, { x0: x0 - 40, y0: y0 - 40, x1: x1 + 40, y1: y1 + 40 });
        yards.push(yard); this.yardByCity.set(c.id, yard);
      }
      for (const rl of rails) {
        const P = rl.p; let x0 = 1e30, y0 = 1e30, x1 = -1e30, y1 = -1e30, len = 0;
        for (let q = 0; q < P.length; q += 2) { x0 = Math.min(x0, P[q]); x1 = Math.max(x1, P[q]); y0 = Math.min(y0, P[q + 1]); y1 = Math.max(y1, P[q + 1]); if (q) len += Math.hypot(P[q] - P[q - 2], P[q + 1] - P[q - 1]); }
        Object.assign(rl, { x0, y0, x1, y1, len });
      }
    }
    // a station's tracks as world polylines: each platform track end to end, plus the points fanning in at an open end
    yardPolys(Y) {
      if (Y._polys) return Y._polys;
      const out = [], at = (u, v) => [Y.x + Y.ux * u + Y.vx * v, Y.y + Y.uy * u + Y.vy * v];
      const half = Y.Lp / 2 + Y.Lx;
      for (const v of Y.tracks) {
        const L = [];
        if (Y.open['-1']) L.push(...at(-half - Y.Lfan, 0));
        L.push(...at(Y.open['-1'] ? -half : -Y.Lp / 2 - 6, v), ...at(Y.open['1'] ? half : Y.Lp / 2 + 6, v));
        if (Y.open['1']) L.push(...at(half + Y.Lfan, 0));
        out.push(L);
      }
      Y._polys = out;
      return out;
    }
    yardsInRect(x0, y0, x1, y1) { return (this.yards || []).filter(y => y.x1 >= x0 && y.x0 <= x1 && y.y1 >= y0 && y.y0 <= y1); }
    genRails() {
      const S = this.S, rc = this.cities.filter(c => c.rail), seen = new Set(), rails = [];
      for (const c of rc) c.station = this.stationPos(c);
      const add = (a, b) => {
        const key = a.id < b.id ? a.id + ':' + b.id : b.id + ':' + a.id;
        if (seen.has(key)) return;
        seen.add(key);
        const [ax, ay] = a.station, [bx, by] = b.station;
        const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy);
        const n = Math.max(3, Math.ceil(len / 200));
        const amp = Math.min(len * 0.05, 5000), ns = hash3(a.id, b.id, S + 77);
        const nxp = -dy / len, nyp = dx / len;
        const base = t => noise2(t * len / 40000, 3.3, ns) * amp * Math.sin(Math.PI * t) * 1.4;
        // railways can't climb: steer through valleys on a 2 km control grid
        const nc = Math.max(2, Math.ceil(len / 2000)), co = new Float64Array(nc + 1);
        for (let q = 1; q < nc; q++) {
          const t = q / nc, o0 = base(t), x = ax + dx * t + nxp * o0, y = ay + dy * t + nyp * o0, e = this.elev(x, y, 8);
          if (e > 0.006 && e < 0.2) continue;
          const cost = v => (v <= 0.006 ? 1 : v);           // around lakes and bays, through valleys
          let best = cost(e), bo = 0;
          for (const o of [-8000, -4000, -2000, 2000, 4000, 8000]) { const eo = this.elev(x + nxp * o, y + nyp * o, 8), c2 = cost(eo) + Math.abs(o) / 50000; if (c2 < best) { best = c2; bo = o; } }
          co[q] = bo;
        }
        for (let pass = 0; pass < 2; pass++) { const c2 = Float64Array.from(co); for (let q = 1; q < nc; q++) co[q] = (c2[q - 1] + 2 * c2[q] + c2[q + 1]) / 4; }
        let pts = [];
        for (let k = 0; k <= n; k++) {
          const t = k / n, ft = t * nc, qi = Math.min(nc - 1, Math.floor(ft));
          const off = base(t) + co[qi] + (co[qi + 1] - co[qi]) * (ft - qi);
          pts.push(ax + dx * t + nxp * off, ay + dy * t + nyp * off);
        }
        // realism guard: a railway needs gentle gradients (or tunnels), short bridges, no airport or plant in the way,
        // and real curves: long straights joined by arcs of at least ~1.2 km radius (4 km on high-speed lines)
        const hs0 = (a.pop + b.pop) > 2e6, Rmin = hs0 ? 4000 : 1200;
        const o = this.routeOpts(hs0 ? 'hs' : 'rail', { x: ax, y: ay, id: a.id }, { x: bx, y: by, id: b.id }, { exempt: [a, b] });
        const nk = `l${a.id}|${b.id}`, cached = this._net ? this._net.get(nk) : undefined;
        if (cached !== undefined) { this._netOut.set(nk, cached); if (cached === null) return false; pts = Array.from(cached.P); }
        else {
        // several candidate alignments; the one with no site in the way, then the fewest problems and tight curves wins
        const cands = [], Rt = hs0 ? 3000 : 800;
        const cand = P => { const c = this.routeCheck(P, o, -1); cands.push({ P, c, sc: c.score + (c.site ? 1e6 : 0) + this.tightCount(P, Rt) * 150 }); };
        cand(this.routeShape(pts, hs0 ? 400 : 250, Rmin, 200));
        const ok = q => !q.c.bad && q.sc < q.c.score + 150 * 3;
        if (!ok(cands[0])) cand(this.routeShape(pts, 90, Rmin * 0.6, 200));
        if (cands.every(q => q.c.bad)) {
          const f = this.routeFind(ax, ay, bx, by, o, -1);
          if (f) { cand(this.routeShape(f.P, f.g * 0.6, Rmin, 200)); cand(this.routeShape(f.P, f.g * 0.25, Rmin * 0.6, 200)); }
        }
        cands.sort((p2, q2) => p2.sc - q2.sc);
        const F = Float32Array.from(cands[0].P);
        pts = Array.from(F);
        let run = 0, maxRun = 0;
        for (let k = 3; k < pts.length / 2 - 1; k += 3) {
          if (this.elev(pts[k * 2], pts[k * 2 + 1], 9) <= 0) { run += 600; maxRun = Math.max(maxRun, run); } else run = 0;
        }
        if (maxRun > 3000) { this._netOut.set(nk, null); return false; }
        this._netOut.set(nk, { P: F, hp: 0 });
        }
        let x0 = 1e30, y0 = 1e30, x1 = -1e30, y1 = -1e30;
        for (let q = 0; q < pts.length; q += 2) {
          x0 = Math.min(x0, pts[q]); x1 = Math.max(x1, pts[q]); y0 = Math.min(y0, pts[q + 1]); y1 = Math.max(y1, pts[q + 1]);
        }
        const hs = (a.pop + b.pop) > 2e6;
        rails.push({ id: rails.length, a, b, p: new Float64Array(pts), x0, y0, x1, y1, len, hs,
          name: `${a.name} – ${b.name} ${hs ? 'High-Speed Line' : 'Railway'}` });
      };
      // trunk lines between the big cities
      const trunk = rc.filter(c => c.pop >= 250000);
      for (const a of trunk) {
        const near = trunk.filter(b => b !== a).map(b => [b, Math.hypot(b.x - a.x, b.y - a.y)]).filter(p => p[1] < 700000).sort((p, q) => p[1] - q[1]);
        for (let m = 0; m < Math.min(3, near.length); m++) add(a, near[m][0]);
      }
      // main lines and branch lines to the towns
      for (const a of rc) {
        const reach = a.pop >= 40000 ? 260000 : 90000;
        const near = rc.filter(b => b !== a && Math.abs(b.x - a.x) < reach && Math.abs(b.y - a.y) < reach).map(b => [b, Math.hypot(b.x - a.x, b.y - a.y)])
          .filter(p => p[1] < reach).sort((p, q) => p[1] - q[1]);
        for (let m = 0; m < Math.min(a.pop > 500000 ? 3 : a.pop >= 40000 ? 2 : 1, near.length); m++) add(a, near[m][0]);
      }
      // join isolated pieces of the network to the nearest station of a bigger piece
      for (let pass = 0; pass < 3; pass++) {
        const comp = new Map(), adj = new Map();
        for (const r of rails) for (const [u, v] of [[r.a, r.b], [r.b, r.a]]) { if (!adj.has(u.id)) adj.set(u.id, []); adj.get(u.id).push(v); }
        const groups = [];
        for (const c of rc) {
          if (comp.has(c.id)) continue;
          const g = [], st = [c]; comp.set(c.id, groups.length);
          while (st.length) { const u = st.pop(); g.push(u); for (const v of adj.get(u.id) || []) if (!comp.has(v.id)) { comp.set(v.id, groups.length); st.push(v); } }
          groups.push(g);
        }
        if (groups.length < 2) break;
        for (const g of groups) {
          const cand = [];
          for (const a of g) for (const b of rc) if (comp.get(b.id) !== comp.get(a.id)) { const d = Math.hypot(a.x - b.x, a.y - b.y); if (d < 300000) cand.push([d, a, b]); }
          cand.sort((p2, q2) => p2[0] - q2[0]);
          for (const [, a, b] of cand.slice(0, 6)) if (add(a, b) !== false && seen.has(a.id < b.id ? a.id + ':' + b.id : b.id + ':' + a.id) && rails[rails.length - 1] && (rails[rails.length - 1].a === a || rails[rails.length - 1].b === a)) break;
        }
      }
      {
        const idx = new Map(rc.map((c, i) => [c.id, i]));
        let adjCache = null; this._netDirty = true;
        const edgesOf = () => {
          if (adjCache && !this._netDirty) return adjCache;
          this._netDirty = false;
          adjCache = rc.map(() => []);
          for (const r of rails) { const i = idx.get(r.a.id), j = idx.get(r.b.id); if (i === undefined || j === undefined) continue; adjCache[i].push([j, r.len * 1.1]); adjCache[j].push([i, r.len * 1.1]); }
          return adjCache;
        };
        this.shortcutNetwork(edgesOf, rc, (a, b) => { const n0 = rails.length; add(a, b); return rails.length > n0; },
          { minPop: 40000, minD: 25000, maxD: 240000, ratio: 1.9, perTown: 2 });
      }
      this.genYards(rails);
      // big-city cores: the line runs underground and surfaces ~500 m before each station
      const q = [0, 0], big = this.cities.filter(c => c.pop >= 300000);
      for (const rl of rails) {
        const P = rl.p, np = P.length / 2, tun = new Uint8Array(np);
        for (let k = 0; k < np; k++) {
          const x = P[k * 2], y = P[k * 2 + 1];
          let c = null;
          for (const b of big) if (Math.abs(b.x - x) < b.R * 1.5 && Math.abs(b.y - y) < b.R * 1.5 && this.inCity(x, y, [b])) { c = b; break; }
          if (!c) continue;
          if (c.station && Math.hypot(x - c.station[0], y - c.station[1]) < 500) continue;
          this.toLocal(c, x, y, q);
          if (this.density(c, q[0], q[1]) > 0.62) tun[k] = 1;
        }
        // no tunnel stubs shorter than 600 m, no daylight gaps shorter than 400 m
        const runs = (val, minLen, set) => {
          for (let k = 0; k < np;) {
            if (tun[k] !== val) { k++; continue; }
            let e = k; while (e < np && tun[e] === val) e++;
            if (e - k < minLen && k > 0 && e < np) for (let q2 = k; q2 < e; q2++) tun[q2] = set;
            k = e;
          }
        };
        runs(0, 2, 1); runs(1, 3, 0);
        // gradient tunnels: wherever the ground is steeper than a train can climb (3 %, 4 % high-speed), bore through
        {
          const lim = (rl.hs ? 0.04 : 0.03) * 0.9, st = new Uint8Array(np);
          for (let k = 1; k < np - 1; k++) {
            if (tun[k]) continue;
            const x = P[k * 2], y = P[k * 2 + 1], tx = P[k * 2 + 2] - P[k * 2 - 2], ty = P[k * 2 + 3] - P[k * 2 - 1], tl = Math.hypot(tx, ty) || 1;
            const e1 = this.elev(x + tx / tl * 500, y + ty / tl * 500, 8), e0 = this.elev(x - tx / tl * 500, y - ty / tl * 500, 8);
            if (e0 > 0.004 && e1 > 0.004 && Math.abs(e1 - e0) * 5200 / 1000 > lim) st[k] = 1;
          }
          for (let k = 0; k < np;) {
            if (!st[k]) { k++; continue; }
            let e = k; while (e < np && st[e]) e++;
            // portals a little beyond the steep ground; very long ones (> 15 km) are left as a steep climb
            if ((e - k) * 200 < 15000) for (let q = Math.max(1, k - 2); q < Math.min(np - 1, e + 2); q++) tun[q] = 1;
            k = e;
          }
        }
        // mountain tunnels: short ridges the line can't go around
        const E = [], step = 5;
        for (let k = 0; k < np; k += step) E.push(this.elev(P[k * 2], P[k * 2 + 1], 9));
        for (let q = 1; q < E.length - 1;) {
          if (E[q] < 0.3) { q++; continue; }
          let e2 = q; while (e2 < E.length - 1 && E[e2] >= 0.3) e2++;
          const climb = Math.max(...E.slice(q, e2)) - Math.min(E[q - 1], E[e2]);
          if (climb > 0.04 && (e2 - q) * step * 200 < 9000) for (let k = (q - 1) * step + 2; k <= Math.min(np - 1, e2 * step - 2); k++) tun[k] = 1;
          q = e2;
        }
        rl.tun = tun;
      }
      this.rails = rails;
      this.railIndex = buildIndex(rails);
    }
    // distance to a railway at ground level or on a bridge (tunnels don't count)
    railSurfDist(x, y) {
      const d = this.railDist(x, y), rl = indexDist.hit, sg = indexDist.seg;
      if (rl && rl.tun && rl.tun[sg] && rl.tun[sg + 1]) return 1e9;
      return d;
    }
    // is (x,y) on a city arterial road?
    onArterial(x, y) {
      const c = this.cityAt(x, y);
      if (!c) return false;
      const l = this.toLocal(c, x, y, [0, 0]), i = Math.floor(l[0] / c.S), j = Math.floor(l[1] / c.S);
      const cl = this.cell(c, i, j);
      if (!cl) return false;
      return Math.min(l[0] - cl.x0, cl.x1 - l[0], l[1] - cl.y0, cl.y1 - l[1]) < ART;
    }
    // rail points (local coords, every 8 m) that run at ground level through a cell
    cellRailPts(c, cell) {
      if (cell.railPts) return cell.railPts;
      const out = [], q = [0, 0], S = c.S;
      const cp = this.toWorld(c, (cell.x0 + cell.x1) / 2, (cell.y0 + cell.y1) / 2, [0, 0]);
      const reach = S * 0.75 + 80;
      for (const rl of this.railsInRect(cp[0] - reach, cp[1] - reach, cp[0] + reach, cp[1] + reach)) {
        const P = rl.p;
        for (let k = 0; k < P.length / 2 - 1; k++) {
          if (rl.tun[k] && rl.tun[k + 1]) continue;
          const ax = P[k * 2], ay = P[k * 2 + 1], bx = P[k * 2 + 2], by = P[k * 2 + 3];
          if (Math.max(Math.abs(ax - cp[0]), Math.abs(ay - cp[1])) > reach + 220 && Math.max(Math.abs(bx - cp[0]), Math.abs(by - cp[1])) > reach + 220) continue;
          const L = Math.hypot(bx - ax, by - ay), n = Math.ceil(L / 8);
          for (let t = 0; t <= n; t++) {
            const x = ax + (bx - ax) * t / n, y = ay + (by - ay) * t / n;
            if (Math.abs(x - cp[0]) > reach || Math.abs(y - cp[1]) > reach) continue;
            this.toLocal(c, x, y, q);
            if (q[0] > cell.x0 - 20 && q[0] < cell.x1 + 20 && q[1] > cell.y0 - 20 && q[1] < cell.y1 + 20) out.push(q[0], q[1]);
          }
        }
      }
      for (const Y of this.yardsInRect(cp[0] - reach, cp[1] - reach, cp[0] + reach, cp[1] + reach)) for (const L of this.yardPolys(Y)) {
        for (let k = 0; k + 3 < L.length; k += 2) {
          const ax = L[k], ay = L[k + 1], bx = L[k + 2], by = L[k + 3], n = Math.ceil(Math.hypot(bx - ax, by - ay) / 8);
          for (let t = 0; t <= n; t++) {
            const x = ax + (bx - ax) * t / n, y = ay + (by - ay) * t / n;
            if (Math.abs(x - cp[0]) > reach || Math.abs(y - cp[1]) > reach) continue;
            this.toLocal(c, x, y, q);
            if (q[0] > cell.x0 - 20 && q[0] < cell.x1 + 20 && q[1] > cell.y0 - 20 && q[1] < cell.y1 + 20) out.push(q[0], q[1]);
          }
        }
      }
      cell.railPts = out;
      return out;
    }
    railsInRect(x0, y0, x1, y1) { return this.rails.filter(r => r.x1 >= x0 && r.x0 <= x1 && r.y1 >= y0 && r.y0 <= y1); }
    genFerries() {
      const coast = this.cities.filter(c => c.coastal && c.pop >= 40000), out = [], seen = new Set();
      for (const a of coast) {
        const cands = coast.filter(b => b !== a).map(b => [b, Math.hypot(b.x - a.x, b.y - a.y)])
          .filter(p => p[1] > 40000 && p[1] < 320000).sort((p, q) => p[1] - q[1]);
        for (const [b, len] of cands.slice(0, 4)) {
          const key = a.id < b.id ? a.id + ':' + b.id : b.id + ':' + a.id;
          if (seen.has(key)) continue;
          const A = a.port ? { x: a.port.terminal[0], y: a.port.terminal[1] } : a, Bp = b.port ? { x: b.port.terminal[0], y: b.port.terminal[1] } : b;
          let water = 0;
          for (let k = 1; k < 20; k++) if (this.elev(A.x + (Bp.x - A.x) * k / 20, A.y + (Bp.y - A.y) * k / 20, 8) <= 0) water++;
          if (water < 13) continue;
          seen.add(key);
          const pts = [], ns = hash3(a.id, b.id, this.S + 88);
          for (let k = 0; k <= 30; k++) {
            const t = k / 30, off = noise2(t * 2, 0.5, ns) * len * 0.12 * Math.sin(Math.PI * t);
            pts.push(A.x + (Bp.x - A.x) * t - (Bp.y - A.y) / len * off, A.y + (Bp.y - A.y) * t + (Bp.x - A.x) / len * off);
          }
          if (a.port) a.port.ferries = (a.port.ferries || []).concat(b.name);
          if (b.port) b.port.ferries = (b.port.ferries || []).concat(a.name);
          out.push({ a, b, p: new Float64Array(pts), len, name: `Ferry ${a.name} – ${b.name}`,
            x0: Math.min(a.x, b.x) - len * 0.15, x1: Math.max(a.x, b.x) + len * 0.15, y0: Math.min(a.y, b.y) - len * 0.15, y1: Math.max(a.y, b.y) + len * 0.15 });
          break;
        }
      }
      this.ferries = out;
    }

    // -------------------------------------------------------- directions: fastest route over the real network
    // car: every road (split where side roads join), car ferries, and short drives across town between road ends;
    // train: the railway lines, with a short stop at every station passed through
    routeGraph(mode) {
      this._rg = this._rg || {};
      if (this._rg[mode]) return this._rg[mode];
      const adj = new Map(), nodes = new Map();
      const key = o => (o.pop !== undefined && o.cells !== undefined ? 'c' : typeof o.id === 'string' ? '' : 'p') + o.id;
      const node = o => { const k = key(o); if (!nodes.has(k)) nodes.set(k, { k, x: o.x, y: o.y, name: o.name, city: o.pop !== undefined && o.cells !== undefined ? o : null }); return k; };
      const edge = (u, v, e) => { for (const [a, b, dir] of [[u, v, 1], [v, u, -1]]) { if (!adj.has(a)) adj.set(a, []); adj.get(a).push(Object.assign({ to: b, dir }, e)); } };
      const arcLen = P => { const L = [0]; for (let k = 2; k < P.length; k += 2) L.push(L[L.length - 1] + Math.hypot(P[k] - P[k - 2], P[k + 1] - P[k - 1])); return L; };
      const project = (P, AL, x, y) => {
        let best = 1e18, at = 0;
        for (let k = 0; k + 3 < P.length; k += 2) {
          const ax = P[k], ay = P[k + 1], vx = P[k + 2] - ax, vy = P[k + 3] - ay, L2 = vx * vx + vy * vy;
          const u = L2 ? Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / L2)) : 0, d = Math.hypot(x - ax - vx * u, y - ay - vy * u);
          if (d < best) { best = d; at = AL[k / 2] + u * Math.sqrt(L2); }
        }
        return at;
      };
      // where two lines cross: an interchange / junction (unless one runs in a tunnel there, or a motorway bridges a minor road)
      const crossings = (lines, joinable) => {
        const B = new Map(), CS = 2000, out = [];
        lines.forEach((ln, li) => { const P = ln.P; for (let k = 0; k + 3 < P.length; k += 2) {
          if (ln.T && ln.T[k / 2] && ln.T[k / 2 + 1]) continue;
          const i0 = Math.floor(Math.min(P[k], P[k + 2]) / CS), i1 = Math.floor(Math.max(P[k], P[k + 2]) / CS), j0 = Math.floor(Math.min(P[k + 1], P[k + 3]) / CS), j1 = Math.floor(Math.max(P[k + 1], P[k + 3]) / CS);
          for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const key = i + j * 8192; let b = B.get(key); if (!b) B.set(key, b = []); b.push(li, k); }
        } });
        const seen = new Set();
        for (const [key, b] of B) for (let p1 = 0; p1 < b.length; p1 += 2) for (let p2 = p1 + 2; p2 < b.length; p2 += 2) {
          const la = b[p1], lb = b[p2]; if (la === lb || !joinable(lines[la], lines[lb])) continue;
          const A = lines[la].P, Bp = lines[lb].P, ka = b[p1 + 1], kb = b[p2 + 1];
          const ax = A[ka], ay = A[ka + 1], rx = A[ka + 2] - ax, ry = A[ka + 3] - ay, bx = Bp[kb], by = Bp[kb + 1], sx = Bp[kb + 2] - bx, sy = Bp[kb + 3] - by;
          const den = rx * sy - ry * sx; if (Math.abs(den) < 1e-9) continue;
          const t = ((bx - ax) * sy - (by - ay) * sx) / den, u = ((bx - ax) * ry - (by - ay) * rx) / den;
          if (t < 0 || t > 1 || u < 0 || u > 1) continue;
          const x = ax + rx * t, y = ay + ry * t, sk = la + ':' + lb + ':' + Math.round(x / 50) + ':' + Math.round(y / 50);
          // the crossing has to be in this bucket (segments are listed in every bucket they touch)
          if (Math.floor(x / CS) + Math.floor(y / CS) * 8192 !== key || seen.has(sk)) continue;
          seen.add(sk);
          out.push({ la, lb, x, y, sa: lines[la].AL[ka / 2] + t * Math.hypot(rx, ry), sb: lines[lb].AL[kb / 2] + u * Math.hypot(sx, sy) });
        }
        return out;
      };
      if (mode === 'car') {
        const SPD = [110, 80, 60, 30];                     // km/h by road class
        const att = new Map();                              // junctions sitting on a road
        for (const r of this.roads) for (const o of [r.a, r.b]) if (o.on && o.on.id !== r.id) { if (!att.has(o.on.id)) att.set(o.on.id, []); att.get(o.on.id).push({ o, s: null }); }
        const lines = this.roads.filter(r => r.cls <= 3).map(r => ({ r, P: r.trim, T: r.trimTun, AL: arcLen(r.trim) }));
        // interchanges where roads cross out in the country (in towns the street grid already joins them)
        let xn = 0;
        for (const X of crossings(lines, (p1, p2) => !((p1.r.cls === 0 && p2.r.cls >= 2) || (p2.r.cls === 0 && p1.r.cls >= 2)))) {
          if (this.cityAt(X.x, X.y)) continue;
          const o = { id: 'x' + xn++, x: X.x, y: X.y, name: `junction ${lines[X.la].r.ref || ''}/${lines[X.lb].r.ref || ''}`.replace(/ \/|\/$/, '') };
          for (const [li, sv] of [[X.la, X.sa], [X.lb, X.sb]]) { const id = lines[li].r.id; if (!att.has(id)) att.set(id, []); att.get(id).push({ o, s: sv }); }
        }
        for (const ln of lines) {
          const r = ln.r, P = r.trim, AL = ln.AL, total = AL[AL.length - 1];
          const stops = [{ o: r.a, s: 0 }, ...(att.get(r.id) || []).map(q => ({ o: q.o, s: q.s === null ? project(P, AL, q.o.x, q.o.y) : q.s })), { o: r.b, s: total }].sort((p, q) => p.s - q.s);
          const kmh = SPD[r.cls] * (r.hairpins ? 0.7 : 1) * (r.lonely ? 0.9 : 1);
          for (let q = 0; q + 1 < stops.length; q++) {
            const L = Math.max(0, stops[q + 1].s - stops[q].s);
            edge(node(stops[q].o), node(stops[q + 1].o), { kind: 'road', r, s0: stops[q].s, s1: stops[q + 1].s, len: L, time: L / 1000 / kmh * 60 });
          }
        }
        for (const f of this.ferries || []) edge(node(f.a), node(f.b), { kind: 'ferry', f, len: f.len, time: 45 + f.len / 1000 / 35 * 60 });
        // road ends inside or just outside a town are joined through its streets
        for (const [k, n] of nodes) {
          if (n.city) continue;
          const c = this.cityAt(n.x, n.y) || this.citiesInRect(n.x - 20000, n.y - 20000, n.x + 20000, n.y + 20000).find(c2 => Math.hypot(c2.x - n.x, c2.y - n.y) < c2.R * 1.3);
          if (!c) continue;
          const L = Math.hypot(c.x - n.x, c.y - n.y) * 1.3;
          edge(node(c), k, { kind: 'town', c, len: L, time: L / 1000 / 30 * 60 });
        }
      } else {
        const lines = this.rails.map(rl => ({ rl, P: rl.p, T: null, AL: arcLen(rl.p) })), att = new Map();
        const put = (li, o, sv) => { if (!att.has(li)) att.set(li, []); att.get(li).push({ o, s: sv }); };
        // a line that runs past a town's station calls there
        const rc = this.cities.filter(c => c.rail && c.station);
        lines.forEach((ln, li) => {
          const P = ln.P;
          for (const c of this.citiesInRect(ln.rl.x0 - 2000, ln.rl.y0 - 2000, ln.rl.x1 + 2000, ln.rl.y1 + 2000)) {
            if (!c.rail || !c.station || c === ln.rl.a || c === ln.rl.b) continue;
            const sv = project(P, ln.AL, c.station[0], c.station[1]);
            let k = 0; while (k < ln.AL.length - 2 && ln.AL[k + 1] < sv) k++;
            const u = (sv - ln.AL[k]) / (ln.AL[k + 1] - ln.AL[k] || 1), px = P[k * 2] + (P[k * 2 + 2] - P[k * 2]) * u, py = P[k * 2 + 1] + (P[k * 2 + 3] - P[k * 2 + 1]) * u;
            if (Math.hypot(px - c.station[0], py - c.station[1]) < 1500) put(li, c, sv);
          }
        });
        void rc;
        let xn = 0;
        const nearEnd = (ln, x, y) => Math.hypot(ln.rl.a.station[0] - x, ln.rl.a.station[1] - y) < 1500 || Math.hypot(ln.rl.b.station[0] - x, ln.rl.b.station[1] - y) < 1500;
        for (const X of crossings(lines, () => true)) {
          if (nearEnd(lines[X.la], X.x, X.y) || nearEnd(lines[X.lb], X.x, X.y)) continue;     // the station is the junction there
          const o = { id: 'j' + xn++, x: X.x, y: X.y, name: 'rail junction' };
          put(X.la, o, X.sa); put(X.lb, o, X.sb);
        }
        lines.forEach((ln, li) => {
          const rl = ln.rl, total = ln.AL[ln.AL.length - 1];
          const stops = [{ o: rl.a, s: 0 }, ...(att.get(li) || []), { o: rl.b, s: total }].sort((p, q) => p.s - q.s);
          for (let q = 0; q + 1 < stops.length; q++) {
            const L = Math.max(0, stops[q + 1].s - stops[q].s);
            edge(node(stops[q].o), node(stops[q + 1].o), { kind: 'rail', rl, s0: stops[q].s, s1: stops[q + 1].s, len: L, time: (stops[q + 1].o.pop !== undefined ? 3 : 0) + L / 1000 / (rl.hs ? 250 : 120) * 60 });
          }
        });
      }
      return (this._rg[mode] = { adj, nodes, key });
    }
    route(from, to, mode = 'car') {
      const G = this.routeGraph(mode), s = G.key(from), t = G.key(to);
      if (!G.adj.has(s) || !G.adj.has(t)) return null;
      const dist = new Map([[s, 0]]), prev = new Map(), done = new Set(), H = new RHeap();
      H.push(s, 0);
      while (H.size) {
        const u = H.pop();
        if (done.has(u)) continue;
        done.add(u);
        if (u === t) break;
        for (const e of G.adj.get(u) || []) {
          const nd = dist.get(u) + e.time;
          if (nd < (dist.has(e.to) ? dist.get(e.to) : Infinity)) { dist.set(e.to, nd); prev.set(e.to, [u, e]); H.push(e.to, nd); }
        }
      }
      if (!prev.has(t) && s !== t) return null;
      const steps = [];
      for (let v = t; v !== s;) { const [u, e] = prev.get(v); steps.push({ from: G.nodes.get(u), to: G.nodes.get(v), e }); v = u; }
      steps.reverse();
      // geometry of every step, in travel order
      const slice = (P, s0, s1) => {
        const out = [], AL = [0];
        for (let k = 2; k < P.length; k += 2) AL.push(AL[AL.length - 1] + Math.hypot(P[k] - P[k - 2], P[k + 1] - P[k - 1]));
        const at = sv => { let k = 0; while (k < AL.length - 2 && AL[k + 1] < sv) k++; const L = AL[k + 1] - AL[k] || 1, u = Math.max(0, Math.min(1, (sv - AL[k]) / L)); return [P[k * 2] + (P[k * 2 + 2] - P[k * 2]) * u, P[k * 2 + 1] + (P[k * 2 + 3] - P[k * 2 + 1]) * u, k]; };
        const a = at(s0), b = at(s1);
        out.push(a[0], a[1]); for (let k = a[2] + 1; k <= b[2]; k++) out.push(P[k * 2], P[k * 2 + 1]); out.push(b[0], b[1]);
        return out;
      };
      const rev = P => { const o = []; for (let k = P.length - 2; k >= 0; k -= 2) o.push(P[k], P[k + 1]); return o; };
      const legs = [];
      for (const st of steps) {
        const e = st.e;
        let poly, name, kind = e.kind, tunnels = 0;
        if (kind === 'road') {
          poly = slice(e.r.trim, e.s0, e.s1); if (e.dir < 0) poly = rev(poly);
          const T = e.r.trimTun; for (let k = 1; k < T.length; k++) if (T[k] && !T[k - 1]) tunnels++;
          name = e.r.ref || e.r.name || (e.r.access ? 'access road to ' + e.r.access : ['motorway', 'main road', 'road', 'track'][e.r.cls]);
        } else if (kind === 'ferry') { poly = Array.from(e.f.p); if (e.f.a !== st.from.city) poly = rev(poly); name = e.f.name; }
        else if (kind === 'rail') { poly = slice(e.rl.p, e.s0, e.s1); if (e.dir < 0) poly = rev(poly); name = e.rl.name; }
        else { poly = [st.from.x, st.from.y, st.to.x, st.to.y]; name = 'through ' + e.c.name; }
        const last = legs[legs.length - 1];
        // consecutive pieces of the same road are one instruction
        if (last && kind === 'road' && last.kind === 'road' && last.r === e.r) { last.len += e.len; last.time += e.time; last.poly.push(...poly.slice(2)); last.to = st.to; continue; }
        // one train ride: through junctions (the train switches lines there) and past stations on the same line
        if (last && kind === 'rail' && last.kind === 'rail' && (!st.from.city || last.rl === e.rl)) {
          last.len += e.len; last.time += e.time; last.poly.push(...poly.slice(2)); last.to = st.to;
          if (st.from.city) last.via = (last.via || []).concat(st.from.name);
          if (!last.lines.includes(e.rl)) last.lines.push(e.rl);
          last.hs = last.hs || e.rl.hs; continue;
        }
        legs.push({ kind, name, r: e.r, rl: e.rl, lines: e.rl ? [e.rl] : null, hs: e.rl ? e.rl.hs : false, cls: e.r ? e.r.cls : null, hairpins: e.r ? e.r.hairpins : 0, tunnels, len: e.len, time: e.time, from: st.from, to: st.to, poly });
      }
      const len = legs.reduce((a, l) => a + l.len, 0), time = legs.reduce((a, l) => a + l.time, 0);
      return { mode, from, to, legs, len, time };
    }

    // -------------------------------------------------------- train stops & services
    genStops() {
      const stations = this.stations = [], byKey = new Map();
      const station = (key, make) => { let s = byKey.get(key); if (!s) { s = make(); s.id = stations.length; s.lines = []; stations.push(s); byKey.set(key, s); } return s; };
      const DIRS = ['East', 'South-East', 'South', 'South-West', 'West', 'North-West', 'North', 'North-East'];
      for (const rl of this.rails) {
        const P = rl.p, np = P.length / 2, cum = new Float64Array(np);
        for (let k = 1; k < np; k++) cum[k] = cum[k - 1] + Math.hypot(P[k * 2] - P[k * 2 - 2], P[k * 2 + 1] - P[k * 2 - 1]);
        rl.cum = cum;
        const near = (x, y) => { let bi = 0, bd = 1e18; for (let k = 0; k < np; k++) { const d = (P[k * 2] - x) ** 2 + (P[k * 2 + 1] - y) ** 2; if (d < bd) { bd = d; bi = k; } } return [bi, Math.sqrt(bd)]; };
        const stops = [];
        const central = c => station('c' + c.id, () => ({ name: `${c.name} Central`, x: c.station[0], y: c.station[1], kind: 'main', city: c }));
        stops.push({ st: central(rl.a), k: 0 }, { st: central(rl.b), k: np - 1 });
        // towns the line runs through get their own station
        for (const c of this.citiesInRect(rl.x0 - 30000, rl.y0 - 30000, rl.x1 + 30000, rl.y1 + 30000)) {
          if (c === rl.a || c === rl.b || c.pop < 2500) continue;
          const [k, d] = near(c.x, c.y);
          if (d > c.R * 0.85 + 300 || k < 5 || k > np - 6) continue;
          const x = P[k * 2], y = P[k * 2 + 1];
          if (c.station && Math.hypot(x - c.station[0], y - c.station[1]) < 1500) { stops.push({ st: central(c), k }); continue; }
          const dir = DIRS[(Math.round(Math.atan2(y - c.y, x - c.x) / (Math.PI / 4)) + 8) % 8];
          stops.push({ st: station(`t${c.id}:${Math.round(x / 1500)}:${Math.round(y / 1500)}`, () => ({ name: c.rail ? `${c.name} ${dir}` : `${c.name} Station`, x, y, kind: 'town', city: c })), k });
        }
        // village halts
        for (const v of this.placesInRect(rl.x0 - 600, rl.y0 - 600, rl.x1 + 600, rl.y1 + 600)) {
          if (v.type !== 'village') continue;
          const [k, d] = near(v.x, v.y);
          if (d > 550 || k < 10 || k > np - 11 || (rl.tun[k])) continue;
          stops.push({ st: station(`v${v.id}`, () => ({ name: `${v.name} Halt`, x: P[k * 2], y: P[k * 2 + 1], kind: 'halt', place: v })), k });
        }
        stops.sort((a, b) => a.k - b.k);
        const RANK = { main: 3, town: 2, halt: 1 }, out = [];
        for (const s of stops) {
          const last = out[out.length - 1];
          if (last && cum[s.k] - cum[last.k] < 2500) { if (RANK[s.st.kind] > RANK[last.st.kind] && out.length > 1) out[out.length - 1] = s; continue; }
          out.push(s);
        }
        if (out[out.length - 1].st !== stops[stops.length - 1].st) out.push(stops[stops.length - 1]);
        rl.stops = out.map(s => ({ st: s.st.id, km: cum[s.k] / 1000, k: s.k }));
        for (const s of rl.stops) stations[s.st].lines.push(rl.id);
      }
      this.genServices();
    }
    genServices() {
      const S = this.S, rails = this.rails, st = this.stations, adj = new Map(), svc = this.services = [];
      for (const rl of rails) for (const [u, v] of [[rl.a, rl.b], [rl.b, rl.a]]) { if (!adj.has(u.id)) adj.set(u.id, []); adj.get(u.id).push([v, rl]); }
      // stop list of a journey along a chain of lines
      const journey = (path) => {          // path: [city0, [city1, rl1], [city2, rl2] ...]
        const out = []; let base = 0;
        for (let q = 1; q < path.length; q++) {
          const [, rl] = path[q], fwd = rl.a === path[q - 1][0] || rl.a === path[q - 1];
          const list = fwd ? rl.stops : rl.stops.slice().reverse();
          for (const s of list) {
            const km = base + (fwd ? s.km : rl.len / 1000 - s.km);
            if (out.length && out[out.length - 1].st === s.st) continue;
            out.push({ st: s.st, km });
          }
          base += rl.len / 1000;
        }
        return out;
      };
      const timing = (stops, speed, dwellMain, dwellOther) => {
        let t = 0, prevKm = 0;
        for (let q = 0; q < stops.length; q++) {
          const s = stops[q]; t += (s.km - prevKm) / speed * 60; prevKm = s.km;
          s.t = Math.round(t); if (q && q < stops.length - 1) t += st[s.st].kind === 'main' ? dwellMain : dwellOther;
        }
        return stops;
      };
      const add = (type, path, stops, extra) => {
        const r = rng(hash3(svc.length, stops.length, S + 9191));
        const a = st[stops[0].st], b = st[stops[stops.length - 1].st];
        const num = { HSR: 1, EX: 50, IC: 100, RE: 300 }[type] + svc.filter(s => s.type === type).length;
        svc.push({ id: svc.length, type, num: `${type} ${num}`, from: a.name, to: b.name, stops, lines: [...new Set(path.slice(1).map(p => p[1].id))],
          headway: extra.headway, offset: Math.floor(r() * extra.headway), first: 5 * 60 + Math.floor(r() * 40), last: 23 * 60 + Math.floor(r() * 50), nonstop: stops.length === 2 && extra.nonstop });
      };
      // regional trains: every line, every stop
      for (const rl of rails) {
        const stops = rl.stops.map(s => ({ st: s.st, km: s.km }));
        add('RE', [rl.a, [rl.b, rl]], timing(stops, 75, 1, 1), { headway: rl.a.pop + rl.b.pop > 400000 ? 30 : 60 });
      }
      // shortest paths over the line network
      const paths = (src, maxHops) => {
        const dist = new Map([[src.id, 0]]), prev = new Map(), hops = new Map([[src.id, 0]]), todo = [src];
        while (todo.length) {
          todo.sort((a, b) => dist.get(a.id) - dist.get(b.id));
          const u = todo.shift();
          if (hops.get(u.id) >= maxHops) continue;
          for (const [v, rl] of adj.get(u.id) || []) {
            const d = dist.get(u.id) + rl.len;
            if (d < (dist.has(v.id) ? dist.get(v.id) : 1e18)) { dist.set(v.id, d); prev.set(v.id, [u, rl]); hops.set(v.id, hops.get(u.id) + 1); todo.push(v); }
          }
        }
        const pathTo = v => { const out = []; let cur = v; while (prev.has(cur.id)) { const [u, rl] = prev.get(cur.id); out.unshift([cur, rl]); cur = u; } out.unshift([src]); return out; };
        return { dist, pathTo };
      };
      const seen = new Set();
      const cities = [...new Set(rails.flatMap(r => [r.a, r.b]))].sort((a, b) => b.pop - a.pop);
      // intercity: major towns, skipping the small stops
      for (const a of cities.filter(c => c.pop >= 120000)) {
        const { dist, pathTo } = paths(a, 5);
        const dests = cities.filter(b => b !== a && b.pop >= 120000 && dist.has(b.id) && dist.get(b.id) > 60000).sort((x, y) => dist.get(y.id) - dist.get(x.id)).slice(0, 2);
        for (const b of dests) {
          const key = 'IC' + Math.min(a.id, b.id) + ':' + Math.max(a.id, b.id);
          if (seen.has(key)) continue; seen.add(key);
          const path = pathTo(b), all = journey(path);
          const stops = all.filter((s, q) => q === 0 || q === all.length - 1 || (st[s.st].city && st[s.st].city.pop >= (st[s.st].kind === 'main' ? 60000 : 150000)));
          add('IC', path, timing(stops, 135, 3, 2), { headway: 120 });
        }
      }
      // non-stop expresses / high-speed trains between the biggest cities
      for (const a of cities.filter(c => c.pop >= 700000)) {
        const { dist, pathTo } = paths(a, 3);
        for (const b of cities.filter(c => c !== a && c.pop >= 700000 && dist.has(c.id))) {
          const key = 'EX' + Math.min(a.id, b.id) + ':' + Math.max(a.id, b.id);
          if (seen.has(key)) continue; seen.add(key);
          const path = pathTo(b), hs = path.slice(1).every(p => p[1].hs), all = journey(path);
          add(hs ? 'HSR' : 'EX', path, timing([all[0], all[all.length - 1]], hs ? 260 : 160, 0, 0), { headway: hs ? 60 : 120, nonstop: true });
        }
      }
      for (const s of svc) for (const x of s.stops) { const o = st[x.st]; (o.services || (o.services = [])).push(s.id); }
    }
    stationsInRect(x0, y0, x1, y1) { return this.stations.filter(s => s.x >= x0 && s.x <= x1 && s.y >= y0 && s.y <= y1); }

    // -------------------------------------------------------- sea ports
    genPorts() {
      this.ports = [];
      for (const c of this.cities) {
        if (!c.coastal || c.pop < 15000) continue;
        let best = null;
        for (let q = 0; q < 24; q++) {
          const a = q / 24 * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
          for (let d = 150; d < c.R * 1.5 + 600; d += 150)
            if (this.elev(c.x + ca * d, c.y + sa * d, 12) <= 0) { if (!best || d < best[0]) best = [d, ca, sa]; break; }
        }
        if (!best) continue;
        let [d, ca, sa] = best, lx = c.x, ly = c.y, ok = false;
        for (let s = Math.max(0, d - 400); s < d + 400; s += 15) {
          const x = c.x + ca * s, y = c.y + sa * s;
          if (this.elev(x, y, 16) <= 0.0005) { ok = true; break; }
          lx = x; ly = y;
        }
        if (!ok) continue;
        const g = 150;
        let nx = -(this.elev(lx + g, ly, 16) - this.elev(lx - g, ly, 16)), ny = -(this.elev(lx, ly + g, 16) - this.elev(lx, ly - g, 16));
        const nl = Math.hypot(nx, ny); if (nl < 1e-7) { nx = ca; ny = sa; } else { nx /= nl; ny /= nl; }
        const kind = c.pop >= 900000 ? 'container' : c.pop >= 120000 ? 'ferry' : 'harbour';
        const w = { container: 2200, ferry: 900, harbour: 420 }[kind], depth = { container: 420, ferry: 220, harbour: 120 }[kind], reach = { container: 300, ferry: 230, harbour: 150 }[kind];
        if (this.elev(lx + nx * reach, ly + ny * reach, 12) > 0 || this.elev(lx - nx * depth * 0.7, ly - ny * depth * 0.7, 12) <= 0) continue;
        const ang = Math.atan2(ny, nx) - Math.PI / 2;
        const p = { id: this.ports.length, city: c, kind, x: lx, y: ly, nx, ny, ang, ca: Math.cos(ang), sa: Math.sin(ang), w, depth, reach, lay: null,
          seed: hash3(c.id, 77, this.S + 4040), name: kind === 'container' ? `Port of ${c.name}` : kind === 'ferry' ? `${c.name} Port & Ferry Terminal` : `${c.name} Harbour` };
        p.terminal = [lx + nx * reach * 0.8, ly + ny * reach * 0.8];
        c.port = p;
        this.ports.push(p);
      }
    }
    portsInRect(x0, y0, x1, y1) { return this.ports.filter(p => p.x + p.w >= x0 && p.x - p.w <= x1 && p.y + p.w >= y0 && p.y - p.w <= y1); }
    portAt(x, y) {
      for (const p of this.ports) {
        if (Math.abs(x - p.x) > p.w || Math.abs(y - p.y) > p.w) continue;
        const dx = x - p.x, dy = y - p.y, u = dx * p.ca + dy * p.sa, v = -dx * p.sa + dy * p.ca;
        if (Math.abs(u) <= p.w / 2 && v >= -p.depth && v <= p.reach) return p;
      }
      return null;
    }
    portLayout(p) {
      if (p.lay) return p.lay;
      const r = rng(p.seed), w = p.w, D = p.depth, R = p.reach, B = [], X = { quay: [], piers: [], boxes: [], cranes: [], ships: [], pontoons: [], boats: [], lots: [] };
      X.quay.push([-w / 2, -D, w / 2, 0]);
      if (p.kind === 'container') {
        X.quay.push([-w / 2, 0, w / 2, 70]);                                           // reclaimed quay
        for (let u = -w / 2 + 40; u < w / 2 - 60; u += 85) X.cranes.push(u);
        for (let u = -w / 2 + 30; u < w / 2 - 300; u += 260 + r() * 80) X.ships.push([u + 140, 92, 250 + r() * 60, 38, 'container ship']);
        X.piers.push([w / 2 - 260, 0, w / 2 - 200, R], [-w / 2 + 120, 0, -w / 2 + 170, R * 0.8]);
        X.ships.push([w / 2 - 300, R * 0.6, 200, 32, 'bulk carrier']);
        for (let u = -w / 2 + 40; u < w / 2 - 40; u += 70) for (let v = -D + 60; v < -30; v += 18) if (r() < 0.8) X.boxes.push([u, v, u + 60, v + 12, Math.floor(r() * 6)]);
        B.push([-w / 2 + 20, -D + 10, -w / 2 + 180, -D + 50, 1, 'Bonded warehouse', 'i'], [-w / 2 + 200, -D + 10, -w / 2 + 360, -D + 50, 1, 'Warehouse', 'i'],
          [w / 2 - 140, -D + 10, w / 2 - 70, -D + 50, 4, 'Port authority & customs', 'c'], [w / 2 - 60, -D + 10, w / 2 - 20, -D + 40, 2, 'Truck gate', 'c']);
        X.lots.push([-w / 2 + 380, -D + 8, -w / 2 + 600, -D + 52]);
      } else if (p.kind === 'ferry') {
        X.piers.push([-25, 0, 25, R - 30], [-130, R - 30, 130, R]);
        X.ships.push([-10, R + 16, 150, 26, 'car ferry'], [10, R + 50, 110, 22, 'passenger ferry']);
        B.push([-60, -90, 60, -30, 2, 'Ferry terminal', 't'], [80, -100, 130, -60, 2, 'Customs & ticket office', 'c'], [-w / 2 + 20, -D + 20, -w / 2 + 160, -D + 80, 1, 'Cargo shed', 'i']);
        X.lots.push([-200, -D + 10, -80, -20], [150, -D + 10, 300, -110]);
        for (let q = 0; q < 6; q++) { const u = -w / 2 + 30 + q * 22; X.pontoons.push([u, 0, u + 3, R * 0.6]); for (let v = 10; v < R * 0.6; v += 9) if (r() < 0.7) X.boats.push([u + (r() < 0.5 ? -4 : 7), v, 7 + r() * 4]); }
      } else {
        X.piers.push([-4, 0, 4, R], [-4, R - 6, 40, R]);
        for (let q = 0; q < 10; q++) X.boats.push([(r() < 0.5 ? -1 : 1) * (10 + r() * 30), 15 + r() * (R - 30), 8 + r() * 7]);
        B.push([-40, -60, 0, -25, 1, 'Fish market', 's'], [20, -55, 60, -25, 2, 'Harbour master', 'c']);
        for (let q = 0; q < 3; q++) { const u = w / 2 - 120 + q * 30; X.pontoons.push([u, 0, u + 3, R * 0.7]); for (let v = 10; v < R * 0.7; v += 9) if (r() < 0.7) X.boats.push([u + 7, v, 6 + r() * 3]); }
      }
      p.lay = { B, X };
      return p.lay;
    }

    // -------------------------------------------------------- "discover": one example of every feature in this world
    showcase() {
      if (this._show) return this._show;
      const out = [], P = this.places, add = (label, x, y, z) => { if (x !== undefined) out.push({ label, x, y, z }); };
      const first = (arr, f) => arr.find(f);
      const big = this.cities[0];
      add('🏙 Megacity', big.x, big.y, 11);
      const rc = first(this.cities, c => c.river && c.pop > 100000); if (rc) add('🌉 River city', rc.x, rc.y, 13);
      for (const k of ['container', 'ferry', 'harbour']) { const p = first(this.ports, q => q.kind === k); if (p) add({ container: '🚢 Container port', ferry: '⛴ Ferry terminal', harbour: '⚓ Town harbour' }[k], p.x + p.nx * 80, p.y + p.ny * 80, k === 'container' ? 14 : 15); }
      const cs = this.stations.find(s => s.kind === 'main' && s.city === big) || this.stations[0]; if (cs) add('🚆 Central station', cs.x, cs.y, 15);
      const hs = first(this.stations, s => s.kind === 'halt'); if (hs) add('🚉 Village halt', hs.x, hs.y, 15);
      let mt = null;
      for (const r of this.rails) { for (let k = 0; k < r.tun.length && !mt; k++) if (r.tun[k] && !this.cityAt(r.p[k * 2], r.p[k * 2 + 1])) mt = [r.p[k * 2], r.p[k * 2 + 1]]; if (mt) break; }
      if (mt) add('🚇 Mountain rail tunnel', mt[0], mt[1], 12.5);
      const ut = first(this.rails, r => r.tun.some(x => x)); if (ut) { const k = ut.tun.findIndex(x => x); add('🚇 City rail tunnel', ut.p[k * 2], ut.p[k * 2 + 1], 13); }
      const rt = first(this.roads, r => r.cls <= 1 && r.tun.some(x => x)); if (rt) { const k = rt.tun.findIndex(x => x); add('⛰ Road tunnel', rt.pts[k * 2], rt.pts[k * 2 + 1], 12); }
      const T = t => first(P, p => p.type === t);
      const pl = (t, label, z, dv) => { const p = T(t); if (p) add(label, p.x - p.sa * (dv || 0), p.y + p.ca * (dv || 0), z); };
      for (const [t, l] of [['airport', '✈ International airport'], ['military', '⚑ Army base'], ['power', 'ϟ Power plant'], ['solar', '☀ Solar farm']]) { const s = first(this.sites, q => q.type === t); if (s) add(l, s.x, s.y, t === 'airport' ? 13 : 14); }
      pl('village', '🏘 Village', 15); pl('rest', '⛽ Motorway services', 15.5, 50); pl('beach', '🏖 Public beach', 15, -40); pl('resort', '🏨 Resort town', 14.5, -80);
      pl('fishing', '🎣 Fishing village', 15, -60); pl('grounds', '🐟 Fishing grounds', 10); pl('lighthouse', '🗼 Lighthouse', 16, -20);
      pl('reserve', '🦁 National park', 9.5); pl('lodge', '🛖 Safari / forest lodge', 15.5); pl('camp', '⛺ Campsite', 16); pl('hut', '🏔 Mountain hut', 15); pl('pass', '🛣 Mountain pass', 12);
      const peak = first(this.nature, n => n.type === 'peak'); if (peak) add('🗻 Summit', peak.x, peak.y, 11);
      for (const [cl, l] of [[CL.DESERT, '🏜 Desert'], [CL.JUNGLE, '🌴 Rainforest'], [CL.TAIGA, '🌲 Taiga'], [CL.MARSH, '🪷 Wetlands'], [CL.SNOW, '❄ Glacier'], [CL.SAVANNA, '🦒 Savanna'], [CL.TUNDRA, '🧊 Tundra']]) {
        const n = first(this.nature, q => q.type === 'biome' && q.cls === cl); if (n) add(l, n.x, n.y, 10);
      }
      // city facilities: the first built example of each, biggest cities first
      const bySize = [...this.cities].sort((a, b) => b.pop - a.pop).slice(0, 40);
      for (const [t, l] of [['parliament', '🏛 Parliament'], ['ministry', '🏢 Ministry'], ['court', '⚖ Courthouse'], ['embassy', '⚑ Embassy'], ['university', '🎓 University'],
        ['museum', '🖼 Museum'], ['opera', '🎭 Opera house'], ['mall', '🛍 Shopping mall'], ['hotel', '🏨 City hotel'], ['zoo', '🦓 Zoo'], ['botanic', '🌺 Botanical garden'],
        ['racecourse', '🏇 Race course'], ['golf', '⛳ Golf course'], ['themepark', '🎢 Theme park'], ['pool', '🏊 Swimming pool'], ['sports', '🎾 Sports centre'],
        ['allotments', '🥕 Allotments'], ['prison', '🔒 Prison'], ['waterworks', '💧 Waterworks'], ['sewage', '♒ Sewage works'], ['landfill', '🗑 Landfill'],
        ['substation', 'ϟ Substation'], ['telecom', '📡 TV tower'], ['datacentre', '🖥 Data centre'], ['fuel', '⛽ Fuel station'], ['kindergarten', '🧸 Kindergarten'],
        ['metro', 'Ⓜ Metro station'], ['rescomplex', '🏙 Residential complex'], ['observatory', '🔭 Observatory'], ['casino', '🎰 Casino'], ['arena', '🏟 Indoor arena'],
        ['dormitory', '🛏 Student dormitory'], ['distribution', '📦 Distribution centre'], ['waterpark', '💦 Water park'], ['monastery', '⛪ Monastery'], ['pagoda', '⛩ Pagoda'],
        ['filmstudio', '🎬 Film studio'], ['militaryhq', '★ Military HQ'], ['crematorium', '⚱ Crematorium'], ['icerink', '⛸ Ice rink']]) {
        let hit = null;
        for (const c of bySize) {
          const entries = [...c.plan];
          for (const [key, l] of c.plan2) for (const v of l) entries.push([key, v]);
          for (const [key, pt] of entries) {
            if (pt !== t) continue;
            let j = ((key % 65536) + 65536) % 65536; if (j > 32768) j -= 65536;
            const i = (key - j) / 65536, cl = this.cell(c, i, j), b = cl && this.blocks(c, cl).find(q => q.type === t);
            if (b) { const f = this.frame(c, b); hit = [f.ox, f.oy, FAC[t].big ? 14.3 : 16]; break; }
          }
          if (!hit && !c.plan.size) continue;
          if (hit) break;
          // random facilities (fuel, kindergarten): search the inner cells
          if (t === 'fuel' || t === 'kindergarten') {
            for (let i = -4; i <= 4 && !hit; i++) for (let j = -4; j <= 4 && !hit; j++) { const cl = this.cell(c, i, j); const b = cl && this.blocks(c, cl).find(q => q.type === t); if (b) { const f = this.frame(c, b); hit = [f.ox, f.oy, 16.2]; } }
            if (hit) break;
          }
        }
        if (hit) add(l, hit[0], hit[1], hit[2]);
      }
      for (const [t, l, z2] of [['wind', '🌬 Wind farm', 12.3], ['nuclear', '☢ Nuclear power station', 13], ['hydro', '🌊 Hydro dam', 12.5]]) { const s2 = first(this.sites, q => q.type === t); if (s2) add(l, s2.x, s2.y, z2); }
      pl('toll', '🚧 Toll plaza', 15.5, 30); pl('hotel', '🏨 Country hotel', 15.5); pl('lookout', '🔥 Fire lookout', 15.5);
      // a fish farm beside a river
      fish: for (const c of this.cities) for (let a = 0; a < 40; a++) { const fx = c.x + Math.cos(a) * (c.R + 3000 + a * 200), fy = c.y + Math.sin(a) * (c.R + 3000 + a * 200); for (const f of this.farmsteads(Math.floor(fx / 3000), Math.floor(fy / 3000))) if (f.kind === 'fishfarm') { add('🐟 Fish farm', f.x, f.y, 15.5); break fish; } }
      // a farmstead near some village
      for (const v of P) { if (v.type !== 'village') continue; const f = this.farmsteads(Math.floor(v.x / 3000), Math.floor(v.y / 3000))[0]; if (f) { add('🚜 Farmstead', f.x, f.y, 15.3); break; } }
      return (this._show = out);
    }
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

    // -------------------------------------------------------- city layout
    toWorld(c, lx, ly, out) {
      let wx = lx, wy = ly;
      if (c.warpA) {
        wx += noise2(lx / c.warpL, ly / c.warpL, c.ns) * c.warpA;
        wy += noise2(lx / c.warpL + 31.7, ly / c.warpL + 11.3, c.ns + 1) * c.warpA;
      }
      out[0] = c.x + wx * c.cos - wy * c.sin;
      out[1] = c.y + wx * c.sin + wy * c.cos;
      return out;
    }
    toLocalRot(c, x, y, out) {
      const dx = x - c.x, dy = y - c.y;
      out[0] = dx * c.cos + dy * c.sin; out[1] = -dx * c.sin + dy * c.cos;
      return out;
    }
    // inverse of toWorld (fixed-point iteration on the warp)
    toLocal(c, x, y, out) {
      this.toLocalRot(c, x, y, out);
      if (!c.warpA) return out;
      const rx = out[0], ry = out[1];
      let lx = rx, ly = ry;
      for (let k = 0; k < 6; k++) {
        lx = rx - noise2(lx / c.warpL, ly / c.warpL, c.ns) * c.warpA;
        ly = ry - noise2(lx / c.warpL + 31.7, ly / c.warpL + 11.3, c.ns + 1) * c.warpA;
      }
      out[0] = lx; out[1] = ly;
      return out;
    }
    frame(c, blk) {
      if (blk.frame) return blk.frame;
      // least-squares rigid fit of the (warped) block outline, so the straight building frame follows the streets on every side
      const [x0, y0, x1, y1] = blk.L, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, P = [0, 0];
      const pts = [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [cx, y0], [x1, cy], [cx, y1], [x0, cy]];
      const Wp = pts.map(([u, v]) => { this.toWorld(c, u, v, P); return [P[0], P[1]]; });
      let ox = 0, oy = 0; for (const q of Wp) { ox += q[0]; oy += q[1]; } ox /= Wp.length; oy /= Wp.length;
      let sc = 0, ss = 0;
      pts.forEach(([u, v], k) => { const du = u - cx, dv = v - cy, wx = Wp[k][0] - ox, wy = Wp[k][1] - oy; sc += du * wx + dv * wy; ss += du * wy - dv * wx; });
      const l = Math.hypot(sc, ss) || 1;
      blk.frame = { cx, cy, ox, oy, ux: sc / l, uy: ss / l };
      return blk.frame;
    }
    rigid(f, lx, ly, out) {
      const dx = lx - f.cx, dy = ly - f.cy;
      out[0] = f.ox + dx * f.ux - dy * f.uy;
      out[1] = f.oy + dx * f.uy + dy * f.ux;
      return out;
    }
    unrigid(f, x, y, out) {
      const dx = x - f.ox, dy = y - f.oy;
      out[0] = f.cx + dx * f.ux + dy * f.uy;
      out[1] = f.cy - dx * f.uy + dy * f.ux;
      return out;
    }
    density(c, lx, ly) {
      const r = Math.sqrt(lx * lx + ly * ly) / c.R;
      const L = c.R * 0.5 + 400;
      let d = 1 - r + fbm(lx / L, ly / L, 3, c.ns + 5) * 0.9 + (c.dB || 0) * Math.max(0, 1 - r * 0.8);
      if (!c.sat && !c.wedge) return d;
      const a = Math.atan2(ly, lx);
      // green wedges: countryside reaching in between the radial arms of a big city
      if (c.wedge && r > 0.38) {
        const wv = Math.cos(a * c.wedge.n + c.wedge.ph + noise2(r * 3, 0.5, c.ns + 21) * 1.2);
        if (wv > 0.55) d -= (wv - 0.55) * 2.4 * Math.min(1, (r - 0.38) * 3);
      }
      if (c.sat) {
        // the main city stops short in the direction of each detached district, leaving a green belt...
        for (const s of c.sat) {
          let da = Math.abs(a - s.a); if (da > Math.PI) da = 2 * Math.PI - da;
          if (da < s.wa * 2.2) d -= 1.8 * (r > s.gap ? 1 : Math.exp(-(((r - s.gap) / 0.06) ** 2))) * Math.exp(-((da / s.wa) ** 2));
        }
        // ...and the district itself, a smaller lower-density town of its own
        for (const s of c.sat) {
          const ds = Math.hypot(lx - s.x, ly - s.y) / s.r;
          if (ds < 1.2) d = Math.max(d, 0.62 * (1 - ds) + fbm(lx / (s.r * 0.6), ly / (s.r * 0.6), 2, c.ns + 23) * 0.12);
        }
      }
      return d;
    }
    inCity(x, y, cities) {
      for (const c of cities) {
        const dx = x - c.x, dy = y - c.y;
        if (dx * dx + dy * dy > c.R * c.R * 2.2) continue;
        const lx = dx * c.cos + dy * c.sin, ly = -dx * c.sin + dy * c.cos;
        if (this.density(c, lx, ly) > -0.04) return true;
      }
      return false;
    }
    cityAt(x, y) {
      for (const c of this.citiesInRect(x - 40000, y - 40000, x + 40000, y + 40000)) if (this.inCity(x, y, [c])) return c;
      return null;
    }
    streetName(c, vertical, idx) {
      const r = rng(hash3(vertical ? 1 : 2, idx, c.ns + 55));
      const lang = this.countries[c.country].lang;
      const L = vertical ? STREET_V : STREET_H;
      return cap(makeWord(lang, r, r() < 0.5 ? 1 : 2)) + ' ' + L[Math.floor(r() * L.length)];
    }
    cell(c, i, j) {
      const key = i * 65536 + j;
      let v = c.cells.get(key);
      if (v !== undefined) return v;
      v = null;
      const S = c.S, lx = (i + 0.5) * S, ly = (j + 0.5) * S;
      const dens = this.density(c, lx, ly);
      const planned = c.plan.has(key);
      // scattered suburbs at the fringe instead of one solid mass
      const scattered = dens < 0.2 && !planned && noise2(i * 0.42, j * 0.42, c.ns + 13) < -0.05;
      if (dens > 0 && !scattered) {
        const p = this.toWorld(c, lx, ly, [0, 0]);
        if (this.elev(p[0], p[1], 16) > 0.002) {
          const r = Math.hypot(lx, ly) / c.R;
          const h = rnd3(i, j, c.ns + 9);
          let kind = 'urban';
          if (!planned && h < 0.05 && r > 0.12) kind = 'park';
          else if (!planned && h < 0.065 && c.pop > 120000 && r > 0.15 && r < 0.8) kind = 'stadium';
          const pt = c.plan.get(key);
          if (pt && FAC[pt] && FAC[pt].big) kind = pt;
          v = {
            i, j, dens, core: r < 0.2 && dens > 0.6, kind, plan: c.plan.get(key) || null, plan2: (c.plan2 && c.plan2.get(key)) || null,
            nearRiver: this.riverDist(p[0], p[1]) < S + 300,
            nearRail: this.railDist(p[0], p[1]) < S + 100 || this.yardsInRect(p[0] - S - 100, p[1] - S - 100, p[0] + S + 100, p[1] + S + 100).length > 0,
            nearPort: !!c.port && Math.hypot(p[0] - c.port.x, p[1] - c.port.y) < S + c.port.w,
            x0: i * S, y0: j * S, x1: (i + 1) * S, y1: (j + 1) * S, blocks: null, railPts: null,
          };
        }
      }
      c.cells.set(key, v);
      return v;
    }
    cellRange(c) { return Math.ceil(c.R * (c.sat ? 1.5 : 1.35) / c.S); }

    blocks(c, cell) {
      if (cell.blocks) return cell.blocks;
      const ix0 = cell.x0 + ART, iy0 = cell.y0 + ART, ix1 = cell.x1 - ART, iy1 = cell.y1 - ART;
      const r = rng(hash3(cell.i, cell.j, c.ns + 31));
      const leaves = [];
      let stLeaf = null;
      if (cell.kind !== 'urban') leaves.push([ix0, iy0, ix1, iy1]);
      else {
        const min = c.minBlock * (cell.core ? 0.8 : cell.dens < 0.3 ? 1.7 : cell.dens < 0.5 ? 1.25 : 1);
        const split = (x0, y0, x1, y1, d) => {
          const w = x1 - x0, h = y1 - y0;
          if ((w < min * 1.7 && h < min * 1.7) || d > 6) { leaves.push([x0, y0, x1, y1]); return; }
          const t = 0.33 + r() * 0.34;
          if (w > h * (0.8 + r() * 0.4)) { const m = x0 + w * t; split(x0, y0, m, y1, d + 1); split(m, y0, x1, y1, d + 1); }
          else { const m = y0 + h * t; split(x0, y0, x1, m, d + 1); split(x0, m, x1, y1, d + 1); }
        };
        // a city's central station is a long block the whole width of its cell (platforms of 300–600 m),
        // the rest of the cell is ordinary blocks; it tries both directions and both sides for one on dry land
        let carved = false;
        if (cell.plan === 'trainstation' && c.pop >= 100000) {
          const P = [0, 0], dry = L => {
            // the whole block on a 20 m grid: a river through the middle must not slip between the samples
            const pts = [], nx = Math.ceil((L[2] - L[0]) / 20), ny = Math.ceil((L[3] - L[1]) / 20);
            for (let b = 0; b <= ny; b++) for (let a = 0; a <= nx; a++) pts.push([L[0] + (L[2] - L[0]) * a / nx, L[1] + (L[3] - L[1]) * b / ny]);
            const pt = c.port;
            this.toWorld(c, (L[0] + L[2]) / 2, (L[1] + L[3]) / 2, P);
            const rv = cell.nearRiver && this.riverDist(P[0], P[1]) < Math.hypot(L[2] - L[0], L[3] - L[1]) / 2 + 40;
            for (const [x, y] of pts) {
              this.toWorld(c, x, y, P);
              if (this.elev(P[0], P[1], 16) <= 0.001 || (rv && this.riverDist(P[0], P[1]) < 8)) return false;
              if (pt && cell.nearPort) { const dx = P[0] - pt.x, dy = P[1] - pt.y, u = dx * pt.ca + dy * pt.sa, v = -dx * pt.sa + dy * pt.ca; if (Math.abs(u) < pt.w / 2 + 20 && v > -pt.depth - 20 && v < pt.reach) return false; }
            }
            return true;
          };
          const h0 = (ix1 - ix0) >= (iy1 - iy0) * (0.8 + r() * 0.4), s0 = r() < 0.5;
          // shorter platforms (part of the cell's width) where the river or the shore takes the rest
          for (const fr of [1, 0.72, 0.5]) for (const anc of [0, 1, 0.5]) for (const [horiz, atStart] of [[h0, s0], [h0, !s0], [!h0, s0], [!h0, !s0]]) {
            if (carved || (fr === 1 && anc > 0)) continue;
            const across = horiz ? iy1 - iy0 : ix1 - ix0, along = horiz ? ix1 - ix0 : iy1 - iy0;
            const D = Math.min(330, across * (c.pop >= 1e6 ? 0.5 : c.pop >= 400000 ? 0.42 : 0.34)), len = along * fr;
            const a0 = (horiz ? ix0 : iy0) + (along - len) * anc, a1 = a0 + len;
            const m = horiz ? (atStart ? iy0 + D : iy1 - D) : (atStart ? ix0 + D : ix1 - D);
            const L = horiz ? (atStart ? [a0, iy0, a1, m] : [a0, m, a1, iy1]) : (atStart ? [ix0, a0, m, a1] : [m, a0, ix1, a1]);
            if (!dry(L)) continue;
            stLeaf = { k: leaves.length, front: horiz ? (atStart ? 0 : 2) : (atStart ? 3 : 1) };
            leaves.push(L);
            // the rest of the station's strip, and the rest of the cell
            const piece = (x0, y0, x1, y1) => { if (x1 - x0 > 25 && y1 - y0 > 25) split(x0, y0, x1, y1, 2); };
            if (horiz) {
              piece(ix0, L[1], a0, L[3]); piece(a1, L[1], ix1, L[3]);
              if (atStart) split(ix0, m, ix1, iy1, 1); else split(ix0, iy0, ix1, m, 1);
            } else {
              piece(L[0], iy0, L[2], a0); piece(L[0], a1, L[2], iy1);
              if (atStart) split(m, iy0, ix1, iy1, 1); else split(ix0, iy0, m, iy1, 1);
            }
            carved = true;
          }
        }
        if (!carved) split(ix0, iy0, ix1, iy1, 0);
      }
      const p = [0, 0], out = [];
      const viable = (L, isPlan) => {
        const cx = (L[0] + L[2]) / 2, cy = (L[1] + L[3]) / 2;
        this.toWorld(c, cx, cy, p);
        if (this.elev(p[0], p[1], 16) <= 0.001) return false;
        if (cell.nearRiver) {
          const wet = (x, y) => { this.toWorld(c, x, y, p); return this.riverDist(p[0], p[1]) < 4; };
          if (wet(cx, cy) || wet(L[0], L[1]) || wet(L[2], L[1]) || wet(L[0], L[3]) || wet(L[2], L[3])) return false;
        }
        if (c.port && cell.nearPort) {
          const pt = c.port, inPort = (x, y) => { this.toWorld(c, x, y, p); const dx = p[0] - pt.x, dy = p[1] - pt.y, u = dx * pt.ca + dy * pt.sa, v = -dx * pt.sa + dy * pt.ca; return Math.abs(u) < pt.w / 2 + 20 && v > -pt.depth - 20 && v < pt.reach; };
          if (inPort(cx, cy) || inPort(L[0], L[1]) || inPort(L[2], L[1]) || inPort(L[0], L[3]) || inPort(L[2], L[3])) return false;
        }
        // the railway gets its own cleared corridor: no block may touch the tracks (except the station itself)
        if (cell.nearRail && !(isPlan && cell.plan === 'trainstation') && !(FAC[cell.kind] && FAC[cell.kind].big)) {
          const R = this.cellRailPts(c, cell), M = 14;
          for (let q = 0; q < R.length; q += 2)
            if (R[q] > L[0] - M && R[q] < L[2] + M && R[q + 1] > L[1] - M && R[q + 1] < L[3] + M) return false;
        }
        return true;
      };
      // the planned civic building takes the largest usable block of its cell
      let planLeaf = -1;
      if (cell.plan && cell.kind === 'urban') {
        let best = 0;
        leaves.forEach((L, k) => { const a = (L[2] - L[0]) * (L[3] - L[1]) * (stLeaf && stLeaf.k === k ? 100 : 1); if (a > best && viable(L, true)) { best = a; planLeaf = k; } });
      }
      const extra = new Map();
      if (cell.plan2 && cell.kind === 'urban') {
        const order = leaves.map((L, k) => [k, (L[2] - L[0]) * (L[3] - L[1])]).filter(([k]) => k !== planLeaf).sort((a, b) => b[1] - a[1]);
        let q = 0;
        for (const t of cell.plan2) { while (q < order.length && !viable(leaves[order[q][0]], true)) q++; if (q < order.length) extra.set(order[q++][0], t); }
      }
      leaves.forEach((L, k) => {
        const cx = (L[0] + L[2]) / 2, cy = (L[1] + L[3]) / 2;
        const rr = r();
        const isPlan = k === planLeaf || extra.has(k);
        if (!viable(L, isPlan)) return;
        const dens = this.density(c, cx, cy);
        const w = L[2] - L[0], h = L[3] - L[1], big = w > 70 && h > 70, core = cell.core;
        let type;
        if (cell.kind !== 'urban') type = cell.kind;
        else if (isPlan) type = extra.has(k) ? extra.get(k) : cell.plan;
        else {
          const table = [
            ['park', dens < 0.3 ? 0.1 : 0.07], ['vacant', !core && dens < 0.3 ? 0.08 : 0.01], ['market', core ? 0.03 : 0.012],
            ['plaza', core ? 0.06 : 0.008], ['school', big ? 0.03 : 0], ['worship', 0.014], ['police', 0.005], ['fire', 0.004],
            ['hospital', big ? 0.005 : 0], ['cemetery', !core && dens < 0.35 ? 0.015 : 0], ['parking', core ? 0.035 : 0.01],
            ['industrial', !core && dens < 0.45 ? 0.1 : 0],
            ['kindergarten', dens > 0.2 ? 0.008 : 0], ['clinic', 0.004], ['fuel', !core ? 0.006 : 0.002], ['playground', dens > 0.25 ? 0.012 : 0.004],
            ['hotel', core ? 0.012 : 0], ['cinema', core ? 0.004 : 0], ['community', 0.003], ['postoffice', 0.002], ['substation', !core ? 0.003 : 0],
          ];
          let acc = 0;
          type = core ? 'downtown' : dens < 0.5 ? 'suburb' : 'res';
          for (const [t, pr] of table) { acc += pr; if (rr < acc) { type = t; break; } }
        }
        const tch = (a, b) => Math.abs(a - b) < 0.01;
        const pad = [tch(L[0], ix0) ? cell.x0 : L[0], tch(L[1], iy0) ? cell.y0 : L[1], tch(L[2], ix1) ? cell.x1 : L[2], tch(L[3], iy1) ? cell.y1 : L[3]];
        // front of the block = a side that touches an arterial (else the long side)
        let front = pad[1] !== L[1] ? 0 : pad[2] !== L[2] ? 1 : pad[3] !== L[3] ? 2 : pad[0] !== L[0] ? 3 : (w > h ? 0 : 3);
        if (stLeaf && stLeaf.k === k) front = stLeaf.front;          // the station faces the avenue along its long side
        out.push({
          L, pad, type, dens, front, cell, seed: hash3(Math.round(cx), Math.round(cy), c.ns),
          central: cell.i === 0 && cell.j === 0 && isPlan, planned: isPlan || !!(FAC[cell.kind] && FAC[cell.kind].big),
          B: [L[0] + STR, L[1] + STR, L[2] - STR, L[3] - STR],
          bld: null, trees: null, name: null, frame: null, extra: null,
        });
      });
      cell.blocks = out;
      return out;
    }

    // building footprints: [x0,y0,x1,y1, heightM, use, floors, frontSide(0:y0 1:x1 2:y1 3:x0), business]
    buildings(c, blk) {
      if (blk.bld) return blk.bld;
      const out = this._buildings(c, blk);
      if (blk.extra && this._fitFn) this.groundGuard(blk, out, this._fitFn);
      this._fitFn = null;
      return out;
    }
    _buildings(c, blk) {
      if (blk.bld) return blk.bld;
      this._fitFn = null;
      const out = [];
      blk.bld = out;
      const t = blk.type;
      if (t === 'park' || t === 'plaza' || t === 'cemetery' || t === 'stadium' || t === 'vacant' || t === 'parking') return out;
      blk.extra = null;
      const r = rng(blk.seed);
      const [x0, y0, x1, y1] = blk.B;
      const w = x1 - x0, h = y1 - y0;
      if (w < 10 || h < 10) return out;
      const f = this.frame(c, blk), p = [0, 0];
      const landAt = (lx, ly) => { this.rigid(f, lx, ly, p); return this.elev(p[0], p[1], 16) > 0.001; };
      const q = [0, 0], BB = blk.B, railPts = blk.cell.nearRail && t !== 'trainstation' ? this.cellRailPts(c, blk.cell) : null;
      // realism guard: every corner must stay inside its own block (off the street), on dry land, and clear of the railway
      const fits = (a, b, cc, d) => {
        for (const [u, v] of [[a, b], [cc, b], [cc, d], [a, d], [(a + cc) / 2, (b + d) / 2]]) {
          this.rigid(f, u, v, p);
          this.toLocal(c, p[0], p[1], q);
          if (q[0] < BB[0] - 1 || q[0] > BB[2] + 1 || q[1] < BB[1] - 1 || q[1] > BB[3] + 1) return false;
          if (this.elev(p[0], p[1], 16) <= 0.001) return false;
          if (blk.cell.nearRiver && this.riverDist(p[0], p[1]) < 3) return false;
          if (railPts) for (let k = 0; k < railPts.length; k += 2) if (Math.abs(railPts[k] - q[0]) < 12 && Math.abs(railPts[k + 1] - q[1]) < 12) return false;
        }
        for (const [u, v] of [[(a + cc) / 2, b], [cc, (b + d) / 2], [(a + cc) / 2, d], [a, (b + d) / 2]]) {
          this.rigid(f, u, v, p); this.toLocal(c, p[0], p[1], q);
          if (q[0] < BB[0] - 1 || q[0] > BB[2] + 1 || q[1] < BB[1] - 1 || q[1] > BB[3] + 1) return false;
        }
        return true;
      };
      this._fitFn = fits; blk._B = BB;
      const push = (a, b, cc, d, floors, use, front, biz = -1) => {
        if (cc - a < 3 || d - b < 3) return;
        if (!fits(a, b, cc, d)) {
          // try a smaller footprint pulled toward the block centre before giving up on this lot
          const bx = (BB[0] + BB[2]) / 2, by = (BB[1] + BB[3]) / 2;
          let ok = false;
          const civic = t !== 'res' && t !== 'suburb' && t !== 'downtown' && t !== 'industrial';
          const tries = civic ? [[0.9, 0.2], [0.8, 0.35], [0.7, 0.5], [0.55, 0.65]] : [[0.8, 0], [0.62, 0], [0.48, 0]];
          for (const [sc, pull] of tries) {
            const mx = (a + cc) / 2, my = (b + d) / 2, hw = (cc - a) / 2 * sc, hh = (d - b) / 2 * sc;
            const nx = mx + (bx - mx) * pull, ny = my + (by - my) * pull;
            if (hw < 2.5 || hh < 2.5) break;
            const na = nx - hw, nb = ny - hh, nc = nx + hw, nd = ny + hh;
            let clash = false;
            for (const o of out) if (o[0] < nc + 2 && na < o[2] + 2 && o[1] < nd + 2 && nb < o[3] + 2) { clash = true; break; }
            if (!clash && fits(na, nb, nc, nd)) { a = na; b = nb; cc = nc; d = nd; ok = true; break; }
          }
          if (!ok) return;
        } else if (t !== 'res' && t !== 'suburb' && t !== 'downtown' && t !== 'industrial') { for (const o of out) if (o[0] < cc && a < o[2] && o[1] < d && b < o[3]) return; }
        // practical mixed use: shops/cafés on the lower floors of most city buildings
        let retail = 0;
        const rh = hash3(Math.round(a * 10), Math.round(b * 10), blk.seed) / 4294967296;
        if (use === U.SHOP) retail = floors >= 3 && rh < 0.4 ? 2 : 1;
        else if (use === U.COMMERCIAL) retail = floors >= 4 && rh < 0.5 ? 2 : 1;
        else if (use === U.OFFICE) retail = rh < 0.75 ? 1 : 0;
        else if (use === U.APT) retail = rh < (t === 'downtown' ? 0.8 : dens > 0.5 ? 0.45 : 0.2) ? 1 : 0;
        else if (use === U.HOUSE) retail = floors >= 2 && rh < 0.04 ? 1 : 0;
        retail = Math.min(retail, floors - (floors > 1 ? 1 : 0));
        const STREET_BIZ = [0, 1, 2, 3, 4, 5, 7, 8, 9, 11, 12, 14];
        if (floors > 1 && (biz === 6 || biz === 10 || biz === 13)) biz = STREET_BIZ[Math.floor(rh * 1e4) % STREET_BIZ.length];
        if (retail && biz < 0) biz = STREET_BIZ[Math.floor(rh * 1e4) % STREET_BIZ.length];
        out.push([a, b, cc, d, this.bldHeight(use, floors, retail), use, floors, front, biz, retail]);
      };
      const dens = clamp(blk.dens, 0, 1), F = blk.front;
      // place a compound building against the front side of the block
      const compound = (depthFrac, widthFrac, floors, use) => {
        const m = 6;
        const cw = (F === 0 || F === 2 ? w : h) * widthFrac, cd = (F === 0 || F === 2 ? h : w) * depthFrac;
        if (F === 0) push(x0 + (w - cw) / 2, y0 + m, x0 + (w + cw) / 2, y0 + m + cd, floors, use, 0);
        if (F === 2) push(x0 + (w - cw) / 2, y1 - m - cd, x0 + (w + cw) / 2, y1 - m, floors, use, 2);
        if (F === 1) push(x1 - m - cd, y0 + (h - cw) / 2, x1 - m, y0 + (h + cw) / 2, floors, use, 1);
        if (F === 3) push(x0 + m, y0 + (h - cw) / 2, x0 + m + cd, y0 + (h + cw) / 2, floors, use, 3);
      };
      const backRect = (frac) => {      // the part of the block behind the main building
        if (F === 0) return [x0 + 8, y0 + h * frac, x1 - 8, y1 - 8];
        if (F === 2) return [x0 + 8, y0 + 8, x1 - 8, y1 - h * frac];
        if (F === 1) return [x0 + 8, y0 + 8, x1 - w * frac, y1 - 8];
        return [x0 + w * frac, y0 + 8, x1 - 8, y1 - 8];
      };
      if (FAC[t]) {
        // ground shapes obey the same rule as buildings: shrink toward the middle until they sit inside the block on dry land
        const fitShape = (a, b, cc, d) => {
          for (const k of [1, 0.85, 0.7, 0.55]) {
            const mx = (a + cc) / 2, my = (b + d) / 2, bx = (BB[0] + BB[2]) / 2, by = (BB[1] + BB[3]) / 2, pl = (1 - k) * 0.8;
            const nx = mx + (bx - mx) * pl, ny = my + (by - my) * pl, hw = (cc - a) / 2 * k, hh = (d - b) / 2 * k;
            if (fits(nx - hw, ny - hh, nx + hw, ny + hh)) return [nx - hw, ny - hh, nx + hw, ny + hh];
          }
          return null;
        };
        this.facility(c, blk, t, r, { x0, y0, x1, y1, w, h, F, push, compound, backRect, dens, fitShape });
        return out;
      }
      switch (t) {
        case 'market': {
          blk.extra = { stalls: [] };
          const hall = w > 60 && h > 60 && r() < 0.6;
          if (hall) compound(0.3, 0.7, 1 + Math.floor(r() * 2), U.MARKET);
          const [sx0, sy0, sx1, sy1] = hall ? backRect(0.42) : [x0 + 4, y0 + 4, x1 - 4, y1 - 4];
          for (let y = sy0; y + 4 <= sy1; y += 7) for (let x = sx0; x + 5 <= sx1; x += 6.5)
            if (r() < 0.85) blk.extra.stalls.push([x, y, x + 5, y + 4, Math.floor(r() * 6)]);
          return out;
        }
        case 'school': compound(0.32, 0.75, 2 + Math.floor(r() * 3), U.SCHOOL); blk.extra = { field: backRect(0.45) }; return out;
        case 'hospital': {
          compound(0.42, 0.85, 6 + Math.floor(r() * 8 + 10 * c.tall), U.HOSPITAL);
          const [a0, b0, a1, b1] = backRect(0.55);
          push(a0, b0, (a0 + a1) / 2, b1, 3 + Math.floor(r() * 3), U.HOSPITAL, F);
          blk.extra = { lot: [(a0 + a1) / 2 + 8, b0, a1, b1] };
          return out;
        }
        case 'police': compound(0.35, 0.55, 2 + Math.floor(r() * 3), U.POLICE); blk.extra = { lot: backRect(0.5) }; return out;
        case 'fire': compound(0.4, 0.5, 2, U.FIRE); blk.extra = { lot: backRect(0.55) }; return out;
        case 'cityhall': compound(0.4, 0.6, 3 + Math.floor(r() * 4), U.CITYHALL); blk.extra = { plaza: true }; return out;
        case 'worship': compound(0.45, 0.4, 1 + Math.floor(r() * 2), U.WORSHIP); return out;
        case 'busstation': compound(0.25, 0.6, 1, U.BUS); blk.extra = { lot: backRect(0.35), bays: true }; return out;
        case 'trainstation': {
          compound(c.pop >= 100000 ? 0.24 : 0.3, 0.85, c.pop >= 1e6 ? 4 : c.pop >= 250000 ? 3 : 2, U.TRAIN);
          blk.extra = { platforms: this.yardByCity && this.yardByCity.has(c.id) ? null : backRect(0.4) };
          return out;
        }
        case 'industrial': {
          const n = 1 + Math.floor(r() * 3), horiz = w > h;
          const len = horiz ? w : h; let pos = 0;
          for (let k = 0; k < n; k++) {
            const seg = len / n, m = 8 + r() * 10;
            const a = pos + m, b = pos + seg - m; pos += seg;
            if (b - a < 10) continue;
            const dm = 10 + r() * 14, use = r() < 0.5 ? U.WAREHOUSE : U.FACTORY;
            if (horiz) push(x0 + a, y0 + dm, x0 + b, y1 - dm * (0.6 + r()), 1 + Math.floor(r() * 3), use, 0);
            else push(x0 + dm, y0 + a, x1 - dm * (0.6 + r()), y0 + b, 1 + Math.floor(r() * 3), use, 3);
          }
          return out;
        }
      }
      if (t === 'downtown' && r() < 0.35) {
        // towers with open space around them
        const m = 5 + r() * 6, gap = 10 + r() * 8;
        const fl = () => Math.max(4, Math.round((6 + dens * (10 + 70 * c.tall)) * (0.35 + r() * 0.9)));
        const nx = w > 90 ? 2 : 1, ny = h > 90 ? 2 : 1;
        const cw = (w - 2 * m - (nx - 1) * gap) / nx, chh = (h - 2 * m - (ny - 1) * gap) / ny;
        for (let a = 0; a < nx; a++) for (let b = 0; b < ny; b++) {
          if (nx * ny > 1 && r() < 0.25) continue;        // leave a plaza
          const f2 = fl();
          const bx = x0 + m + a * (cw + gap), by = y0 + m + b * (chh + gap);
          push(bx, by, bx + cw, by + chh, f2, f2 >= 12 ? U.OFFICE : U.COMMERCIAL, b === 0 ? 0 : 2);
        }
        return out;
      }
      // lots along the long sides of the block
      const down = t === 'downtown', sub = t === 'suburb';
      const horiz = w >= h;
      const Ul = horiz ? w : h, V = horiz ? h : w;
      const rows = V > 40 ? 2 : 1;
      const rowD = V / rows;
      const builtP = down ? 0.95 : sub ? (dens < 0.25 ? 0.55 : 0.8) : 0.9;
      const lotMin = down ? 20 : sub ? 18 : 16, lotMax = down ? 42 : sub ? 32 : 28;
      for (let row = 0; row < rows; row++) {
        let u = 0;
        while (u < Ul - 8) {
          let lw = lotMin + r() * (lotMax - lotMin);
          if (Ul - (u + lw) < lotMin * 0.7) lw = Ul - u;
          const front = down ? 1 + r() * 3 : sub ? 6 + r() * 4 : 3 + r() * 3;
          const side = down ? 1 + r() * 2 : sub ? 3 + r() * 3 : 2 + r() * 2;
          let bw = lw - 2 * side;
          if (sub) bw = Math.min(bw, 9 + r() * 8);
          const depth = sub ? Math.min(rowD - front - 4, 9 + r() * 7) : Math.min(rowD - front - 3, (down ? 0.75 : 0.5) * rowD + r() * rowD * 0.25);
          if (r() < builtP && bw > 5 && depth > 5) {
            const ua = u + (lw - bw) / 2, ub = ua + bw;
            let va, vb;
            if (row === 0) { va = front; vb = front + depth; } else { vb = V - front; va = vb - depth; }
            let fl, use, biz = -1;
            if (down) { fl = Math.max(3, Math.round((4 + dens * (8 + 40 * c.tall)) * (0.4 + r() * 0.8))); use = fl >= 12 ? U.OFFICE : U.COMMERCIAL; }
            else if (!sub) { fl = 3 + Math.floor(r() * (5 + 8 * c.tall)); use = r() < 0.18 ? U.SHOP : U.APT; }
            else { fl = 1 + Math.floor(r() * 2.2); use = r() < 0.05 ? U.SHOP : U.HOUSE; }
            if (use === U.SHOP || (use === U.COMMERCIAL && r() < 0.5)) biz = Math.floor(r() * BUSINESS.length);
            const fr = horiz ? (row === 0 ? 0 : 2) : (row === 0 ? 3 : 1);
            if (horiz) push(x0 + ua, y0 + va, x0 + ub, y0 + vb, fl, use, fr, biz);
            else push(x0 + va, y0 + ua, x0 + vb, y0 + ub, fl, use, fr, biz);
          }
          u += lw;
        }
      }
      return out;
    }

    // layouts of all the extra city facilities. Shapes for the ground go to blk.extra.sh = [[key, ellipse?, a, b, c, d], ...]
    facility(c, blk, t, r, o) {
      const { x0, y0, x1, y1, w, h, push, compound, backRect, fitShape } = o;
      const sh = [], ex = { sh };
      blk.extra = ex;
      const big = FAC[t].big;
      const S = (key, a, b, cc, d, ell = 0) => {
        if (cc - a <= 1 || d - b <= 1) return;
        sh.push([key, ell, a, b, cc, d]);      // fitted and de-overlapped afterwards by groundGuard()
      };
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, tall = c.tall, fl = (a, b) => a + Math.floor(r() * (b - a + 1));
      const lot = fr => { ex.lot = backRect(fr); };
      const green = fr => { const g = backRect(fr); S('grass', ...g); return g; };
      const G = GEN[t];
      if (G) {
        const use = G.use, F2 = fl(G.fmin, G.fmax);
        switch (G.form) {
          case 's': compound(0.3, 0.4, F2, use); break;
          case 'h': compound(0.55, 0.85, F2, use); break;
          case 't': compound(0.4, 0.5, F2 + Math.round(6 * tall), use); break;
          case 'w': { compound(0.34, 0.8, F2, use); const b = backRect(0.5); push(b[0] + (b[2] - b[0]) * 0.15, b[1] + 6, b[2] - (b[2] - b[0]) * 0.15, b[1] + Math.min(30, (b[3] - b[1]) * 0.6), Math.max(1, F2 - 1), use, blk.front); break; }
          case 'x': {
            S('grass', x0 + 4, y0 + 4, x1 - 4, y1 - 4);
            const tw = Math.min(26, w * 0.28), th = Math.min(26, h * 0.28);
            for (const [u, v] of [[0.27, 0.27], [0.73, 0.27], [0.27, 0.73], [0.73, 0.73]]) push(x0 + w * u - tw / 2, y0 + h * v - th / 2, x0 + w * u + tw / 2, y0 + h * v + th / 2, fl(G.fmin, G.fmax) + Math.round(8 * tall), use, v < 0.5 ? 0 : 2);
            break;
          }
          case 'd': S('dome', cx - 9, cy - 9, cx + 9, cy + 9, 1); push(cx - 18, cy + 12, cx + 18, cy + 26, F2, use, 2); break;
          case 'm': S('pad', cx - 14, cy - 10, cx + 14, cy + 10); push(cx - 5, cy - 3.5, cx + 5, cy + 3.5, 1, use, blk.front); break;
          default: compound(0.4, 0.6, F2, use);
        }
        const bk = G.form === 'x' || G.form === 'm' ? '-' : G.back;
        if (bk === 'lot') lot(G.form === 'h' ? 0.6 : 0.5);
        else if (bk === 'green') green(G.form === 'w' ? 0.88 : 0.5);
        else if (bk === 'pad') S('pad', ...backRect(0.5));
        else if (bk === 'gravel') { const g = backRect(0.5); S('gravel', ...g); ex.fence = [x0 + 4, y0 + 4, x1 - 4, y1 - 4]; }
        else if (bk === 'turf') { const g = backRect(G.form === 'w' ? 0.88 : 0.45); S('turf', ...g); ex.lines = [[g[0] + 3, g[1] + 3, g[2] - 3, g[3] - 3]]; }
        else if (bk === 'court') { const g = backRect(0.5); for (let v = g[1] + 4; v + 16 < g[3]; v += 20) S('court', g[0] + 6, v, Math.min(g[2] - 6, g[0] + 40), v + 16); }
        else if (bk === 'pools') { const g = green(0.6); S('pool', g[0] + 10, g[1] + 10, (g[0] + g[2]) / 2, (g[1] + g[3]) / 2, 1); S('pool', (g[0] + g[2]) / 2 + 8, g[1] + 14, g[2] - 10, g[3] - 14); S('ride', g[2] - 30, g[3] - 30, g[2] - 10, g[3] - 10, 1); }
        else if (bk === 'wall') { S('pad', x0 + 6, y0 + 6, x1 - 6, y1 - 6); ex.wall = [x0 + 6, y0 + 6, x1 - 6, y1 - 6]; }
        return;
      }
      switch (t) {
        case 'parliament': compound(0.42, 0.7, fl(3, 5), U.PARL); { const g = green(0.5); S('pad', (g[0] + g[2]) / 2 - 6, g[1], (g[0] + g[2]) / 2 + 6, g[3]); } break;
        case 'ministry': compound(0.45, 0.85, fl(5, 9) + Math.round(6 * tall), U.MINISTRY); lot(0.55); break;
        case 'govoffice': compound(0.4, 0.75, fl(4, 8) + Math.round(6 * tall), U.GOV); lot(0.5); break;
        case 'court': compound(0.4, 0.6, fl(3, 5), U.COURT); lot(0.5); break;
        case 'embassy': compound(0.3, 0.4, fl(2, 3), U.EMBASSY); green(0.4); break;
        case 'postoffice': compound(0.35, 0.5, 2, U.POST); lot(0.5); break;
        case 'kindergarten': { compound(0.3, 0.45, fl(1, 2), U.KINDER); const g = green(0.42); S('sand', g[0] + 6, g[1] + 6, g[0] + 16, g[1] + 14, 1); S('ride', g[2] - 14, g[1] + 6, g[2] - 6, g[1] + 10); break; }
        case 'library': compound(0.4, 0.6, fl(2, 4), U.LIB); green(0.5); break;
        case 'museum': compound(0.45, 0.75, fl(2, 4), U.MUSEUM); green(0.55); break;
        case 'theatre': compound(0.5, 0.65, fl(3, 5), U.THEATRE); S('pad', ...backRect(0.6)); break;
        case 'opera': compound(0.55, 0.7, fl(4, 6), U.OPERA); S('pad', ...backRect(0.62)); break;
        case 'cinema': compound(0.5, 0.6, 2, U.CINEMA); lot(0.58); break;
        case 'clinic': compound(0.35, 0.55, fl(2, 4), U.CLINIC); lot(0.45); break;
        case 'nursing': compound(0.35, 0.7, fl(3, 5), U.NURSE); green(0.45); break;
        case 'mall': compound(0.55, 0.88, fl(2, 4), U.MALL); lot(0.62); break;
        case 'hotel': { compound(0.4, 0.5, fl(6, 14) + Math.round(16 * tall), U.HOTEL); const g = green(0.48); S('pad', g[0] + 4, g[1] + 4, g[0] + 34, g[1] + 22); S('pool', g[0] + 8, g[1] + 8, g[0] + 30, g[1] + 18); break; }
        case 'convention': compound(0.55, 0.88, fl(2, 3), U.CONV); lot(0.62); break;
        case 'fuel': { S('pad', x0 + 2, y0 + 2, x1 - 2, y1 - 2); S('canopy', cx - 14, cy - 8, cx + 14, cy + 8); push(x0 + 6, y0 + 6, x0 + 18, y0 + 16, 1, U.FUEL, blk.front); break; }
        case 'busdepot': { compound(0.35, 0.8, 1, U.DEPOT); const L = backRect(0.4); ex.lot = L; for (let v = L[1] + 6; v + 3 < L[3] - 4; v += 7) for (let u = L[0] + 4; u + 12 < L[2] - 4; u += 16) S('bus', u, v, u + 12, v + 2.6); break; }
        case 'pool': {
          compound(0.25, 0.5, 1, U.POOL);
          const g = green(0.3); S('pad', g[0] + 6, g[1] + 6, g[2] - 6, Math.min(g[3] - 6, g[1] + 46));
          const pw = Math.min(50, g[2] - g[0] - 24); S('pool', g[0] + 12, g[1] + 12, g[0] + 12 + pw, Math.min(g[3] - 8, g[1] + 33));
          if (g[2] - g[0] > 100) S('pool', g[0] + 24 + pw, g[1] + 12, g[0] + 44 + pw, g[1] + 32);
          break;
        }
        case 'sports': {
          compound(0.3, 0.6, 2, U.SPORTS);
          const g = backRect(0.36), mid = (g[0] + g[2]) / 2;
          S('turf', g[0] + 4, g[1] + 4, mid - 4, g[3] - 4);
          for (let v = g[1] + 4; v + 18 < g[3]; v += 22) S('court', mid + 4, v, Math.min(g[2] - 4, mid + 40), v + 18);
          ex.lines = [[g[0] + 6, g[1] + 6, mid - 6, g[3] - 6]];
          break;
        }
        case 'playground': {
          S('grass', x0 + 2, y0 + 2, x1 - 2, y1 - 2);
          S('sand', cx - 12, cy - 9, cx + 12, cy + 9, 1);
          S('ride', cx - 20, cy - 16, cx - 14, cy - 12); S('ride', cx + 14, cy + 10, cx + 22, cy + 13); S('ride', cx - 4, cy - 3, cx + 4, cy + 3, 1);
          break;
        }
        case 'community': compound(0.35, 0.55, 2, U.COMM); { const g = green(0.45); S('court', g[0] + 6, g[1] + 6, g[0] + 34, g[1] + 22); } break;
        case 'substation': {
          S('gravel', x0 + 4, y0 + 4, x1 - 4, y1 - 4); ex.fence = [x0 + 4, y0 + 4, x1 - 4, y1 - 4];
          for (let v = y0 + 16; v + 6 < y1 - 10; v += 14) for (let u = x0 + 26; u + 6 < x1 - 8; u += 12) S('xfmr', u, v, u + 6, v + 6);
          push(x0 + 8, y0 + 8, x0 + 20, y0 + 18, 1, U.SUBST, blk.front);
          break;
        }
        case 'watertower': S('grass', x0 + 2, y0 + 2, x1 - 2, y1 - 2); push(cx - 7, cy - 7, cx + 7, cy + 7, 10, U.WTOWER, blk.front); break;
        case 'telecom': S('gravel', cx - 20, cy - 20, cx + 20, cy + 20); ex.fence = [cx - 20, cy - 20, cx + 20, cy + 20]; push(cx - 5, cy - 5, cx + 5, cy + 5, 40 + Math.round(30 * tall), U.TELECOM, blk.front); break;
        case 'datacentre': {
          S('gravel', x0 + 4, y0 + 4, x1 - 4, y1 - 4); ex.fence = [x0 + 4, y0 + 4, x1 - 4, y1 - 4];
          const hz = w > h;
          if (hz) { push(x0 + 14, y0 + 14, x1 - 14, cy - 6, 2, U.DATA, 0); push(x0 + 14, cy + 6, x1 - 40, y1 - 14, 2, U.DATA, 2); }
          else { push(x0 + 14, y0 + 14, cx - 6, y1 - 14, 2, U.DATA, 3); push(cx + 6, y0 + 14, x1 - 14, y1 - 40, 2, U.DATA, 1); }
          for (let u = x1 - 36; u < x1 - 16; u += 7) S('xfmr', u, y1 - 34, u + 5, y1 - 26);
          break;
        }
        case 'recycling': {
          S('gravel', x0 + 4, y0 + 4, x1 - 4, y1 - 4); ex.fence = [x0 + 4, y0 + 4, x1 - 4, y1 - 4];
          compound(0.25, 0.5, 1, U.RECYC);
          const g = backRect(0.3);
          for (let u = g[0] + 6, q = 0; u + 7 < g[2]; u += 10, q++) S('box' + (q % 4), u, g[1] + 6, u + 7, g[1] + 20);
          S('mound', g[0] + 10, g[1] + 28, Math.min(g[2] - 10, g[0] + 70), g[3] - 10, 1);
          break;
        }
        case 'prison': {
          S('pad', x0 + 6, y0 + 6, x1 - 6, y1 - 6); ex.wall = [x0 + 6, y0 + 6, x1 - 6, y1 - 6];
          const iw = w - 40, ih = h - 40;
          push(x0 + 20, y0 + 20, x0 + 20 + iw * 0.25, y1 - 20, 3, U.PRISON, 3);
          push(x0 + 20 + iw * 0.25, cy - ih * 0.1, x1 - 20, cy + ih * 0.1, 3, U.PRISON, 0);
          push(x1 - 20 - iw * 0.2, y0 + 20, x1 - 20, cy - ih * 0.1 - 10, 2, U.PRISON, 1);
          S('yard', x0 + 30 + iw * 0.25, y0 + 24, x1 - 30 - iw * 0.2, cy - ih * 0.1 - 10);
          break;
        }
        // ---- whole-cell facilities
        case 'university': {
          S('grass', cx - w * 0.2, cy - h * 0.2, cx + w * 0.2, cy + h * 0.2);
          S('pad', cx - 4, y0 + 20, cx + 4, y1 - 20); S('pad', x0 + 20, cy - 4, x1 - 20, cy + 4);
          const g = 18, bw = w * 0.22, bh = h * 0.12;
          for (const [u, v] of [[-1, -1], [0, -1], [1, -1], [-1, 1], [0, 1], [1, 1]]) {
            const bx = cx + u * (bw + g), by = cy + v * (h * 0.2 + bh / 2 + 8);
            push(bx - bw / 2, by - bh / 2, bx + bw / 2, by + bh / 2, fl(3, 6), U.UNI, v < 0 ? 2 : 0);
          }
          push(x0 + 16, cy - h * 0.12, x0 + 16 + w * 0.12, cy + h * 0.12, fl(3, 5), U.LIB, 1);
          push(x1 - 16 - w * 0.12, cy - h * 0.12, x1 - 16, cy + h * 0.12, 2, U.SPORTS, 3);
          S('turf', x0 + 16, y1 - h * 0.14, x0 + 16 + w * 0.3, y1 - 12); ex.lines = [[x0 + 18, y1 - h * 0.14 + 2, x0 + 14 + w * 0.3, y1 - 14]];
          ex.lot = [x1 - 16 - w * 0.3, y1 - h * 0.14, x1 - 16, y1 - 12];
          break;
        }
        case 'racecourse': {
          const rx = w * 0.42, ry = h * 0.3;
          S('dirt', cx - rx, cy - ry, cx + rx, cy + ry, 1); S('turf', cx - rx + 14, cy - ry + 14, cx + rx - 14, cy + ry - 14, 1);
          S('infield', cx - rx + 26, cy - ry + 26, cx + rx - 26, cy + ry - 26, 1);
          push(cx - rx * 0.6, cy + ry + 10, cx + rx * 0.6, cy + ry + 28, 4, U.STAND, 2);
          for (let q = 0; q < 4; q++) push(x0 + 16 + q * 34, y0 + 12, x0 + 44 + q * 34, y0 + 24, 1, U.STABLE, 0);
          ex.lot = [cx - rx * 0.6, cy + ry + 34, cx + rx * 0.6, y1 - 8];
          break;
        }
        case 'golf': {
          S('rough', x0 + 2, y0 + 2, x1 - 2, y1 - 2);
          const n = 6;
          for (let q = 0; q < n; q++) {
            const hz = q % 2 === 0, fx = x0 + 30 + r() * (w - 60), fy = y0 + 30 + r() * (h - 60);
            const L = (hz ? w : h) * (0.25 + r() * 0.15), Wd = 22 + r() * 10;
            const a = hz ? [Math.max(x0 + 10, fx - L / 2), fy - Wd / 2, Math.min(x1 - 10, fx + L / 2), fy + Wd / 2] : [fx - Wd / 2, Math.max(y0 + 10, fy - L / 2), fx + Wd / 2, Math.min(y1 - 10, fy + L / 2)];
            S('fair', ...a, 1);
            const gx = hz ? a[2] - 12 : fx, gy = hz ? fy : a[3] - 12;
            S('putt', gx - 8, gy - 7, gx + 8, gy + 7, 1); S('sand', gx - 16, gy + 6, gx - 7, gy + 12, 1);
          }
          S('water', cx - 30, cy - 18, cx + 30, cy + 18, 1);
          push(x0 + 12, y0 + 12, x0 + 42, y0 + 30, 2, U.CLUB, 0); ex.lot = [x0 + 46, y0 + 10, x0 + 90, y0 + 34];
          break;
        }
        case 'zoo': {
          S('grass', x0 + 2, y0 + 2, x1 - 2, y1 - 2);
          const nx = Math.max(2, Math.floor(w / 90)), ny = Math.max(2, Math.floor(h / 90)), cw = (w - 20) / nx, ch = (h - 20) / ny;
          for (let a = 0; a < nx; a++) for (let b = 0; b < ny; b++) {
            const ex0 = x0 + 10 + a * cw + 6, ey0 = y0 + 10 + b * ch + 6, ex1 = ex0 + cw - 12, ey1 = ey0 + ch - 12, k = (a * 7 + b * 3) % 4;
            S(['savanna', 'enclos', 'enclos', 'rock'][k], ex0, ey0, ex1, ey1);
            if (k === 1) S('water', ex0 + cw * 0.2, ey0 + ch * 0.2, ex1 - cw * 0.3, ey1 - ch * 0.4, 1);
            if ((a + b) % 3 === 0) push(ex0 + 4, ey0 + 4, ex0 + 4 + Math.min(24, cw * 0.3), ey0 + 4 + Math.min(16, ch * 0.25), 1, U.ZOOH, 0);
          }
          ex.lot = [x0 + 6, y1 - 34, x0 + 80, y1 - 6];
          break;
        }
        case 'botanic': {
          S('grass', x0 + 2, y0 + 2, x1 - 2, y1 - 2);
          for (let q = 0; q < 14; q++) { const bx = x0 + 30 + r() * (w - 60), by = y0 + 30 + r() * (h - 60), rr = 8 + r() * 14; S('bed' + (q % 3), bx - rr, by - rr * 0.7, bx + rr, by + rr * 0.7, 1); }
          S('water', cx - w * 0.12, cy - h * 0.08, cx + w * 0.12, cy + h * 0.08, 1);
          push(cx - 40, y0 + 20, cx + 40, y0 + 46, 2, U.GLASS, 0); push(x0 + 20, cy + 40, x0 + 60, cy + 62, 1, U.GLASS, 0);
          break;
        }
        case 'themepark': {
          S('pad', x0 + 4, y0 + 4, x1 - 4, y1 - 4);
          S('water', cx - w * 0.15, cy - h * 0.1, cx + w * 0.15, cy + h * 0.1, 1);
          S('coaster', x0 + 20, y0 + 20, x0 + w * 0.6, y0 + h * 0.35, 1); S('padTop', x0 + 28, y0 + 28, x0 + w * 0.6 - 8, y0 + h * 0.35 - 8, 1);
          S('wheel', x1 - 70, y0 + 20, x1 - 20, y0 + 70, 1);
          for (let q = 0; q < 8; q++) { const bx = x0 + 40 + r() * (w - 80), by = cy + 30 + r() * (h * 0.4 - 30); S('ride', bx - 8, by - 8, bx + 8, by + 8, 1); }
          push(cx - 40, y1 - 50, cx + 40, y1 - 30, 2, U.RIDE, 2); ex.lot = [x0 + 6, y1 - 26, x1 - 6, y1 - 6];
          break;
        }
        case 'allotments': {
          S('grass', x0 + 2, y0 + 2, x1 - 2, y1 - 2);
          for (let v = y0 + 8; v + 14 < y1 - 6; v += 17) for (let u = x0 + 8; u + 20 < x1 - 6; u += 23) {
            const k = hash3(Math.round(u), Math.round(v), blk.seed) % 3; S('plot' + k, u, v, u + 20, v + 14);
            if (k === 0) S('shed', u + 1, v + 1, u + 4, v + 4);
          }
          break;
        }
        case 'waterworks': {
          S('grass', x0 + 2, y0 + 2, x1 - 2, y1 - 2); ex.fence = [x0 + 4, y0 + 4, x1 - 4, y1 - 4];
          for (let a = 0; a < 3; a++) for (let b = 0; b < 2; b++) S('tank', x0 + 20 + a * (w - 40) / 3, y0 + 20 + b * 60, x0 + 12 + (a + 1) * (w - 40) / 3, y0 + 70 + b * 60);
          for (let q = 0; q < 3; q++) S('tank', x0 + 30 + q * 70, y1 - 90, x0 + 90 + q * 70, y1 - 30, 1);
          push(x1 - 70, y1 - 60, x1 - 20, y1 - 30, 2, U.WATER, 2);
          break;
        }
        case 'sewage': {
          S('grass', x0 + 2, y0 + 2, x1 - 2, y1 - 2); ex.fence = [x0 + 4, y0 + 4, x1 - 4, y1 - 4];
          for (let a = 0; a < 3; a++) for (let b = 0; b < 2; b++) { const bx = x0 + 50 + a * 70, by = y0 + 50 + b * 70; S('sludge', bx - 28, by - 28, bx + 28, by + 28, 1); S('sludge2', bx - 20, by - 20, bx + 20, by + 20, 1); }
          for (let q = 0; q < 4; q++) S('aerate', x0 + 30 + q * 40, y1 - 110, x0 + 62 + q * 40, y1 - 30);
          push(x1 - 70, y0 + 20, x1 - 20, y0 + 50, 2, U.SEWAGE, 0);
          break;
        }
        case 'landfill': {
          S('grass', x0 + 2, y0 + 2, x1 - 2, y1 - 2); ex.fence = [x0 + 4, y0 + 4, x1 - 4, y1 - 4];
          S('mound', x0 + 30, y0 + 30, x1 - 30, y1 - 60, 1); S('mound2', x0 + w * 0.25, y0 + h * 0.2, x1 - w * 0.25, y1 - h * 0.35, 1);
          push(x0 + 16, y1 - 50, x0 + 56, y1 - 26, 1, U.RECYC, 2); ex.lot = [x0 + 60, y1 - 50, x0 + 120, y1 - 20];
          break;
        }
      }
    }
    // ---------------------------------------------------------------- building interiors & exteriors (shown on click)
    // floor-by-floor programme: basements, every storey (G, 1, 2 …) and the roof, worked out from use, footprint and height
    // floor-to-floor height of storey q (0 = ground, <0 basement), by what the floor is used for
    storeyH(use, q, F, retail) {
      if (q < 0) return use === U.HOUSE ? 2.4 : 3.1;                      // car park / plant: 2.2 m clear under ducts & sprinklers
      if (retail && q === 0) return 4.5;                                   // shopfronts, deliveries, signage
      if (retail >= 2 && q === 1) return 4.2;
      const g = USE_GRP[use] || 'Commerce', one = F === 1;
      switch (use) {
        case U.HOUSE: return q === 0 ? 2.9 : 2.75;
        case U.APT: return q === 0 ? 3.3 : 3.0;
        case U.OFFICE: case U.COMMERCIAL: case 69: case 70: return q === 0 ? (F >= 10 ? 6.0 : 4.5) : 3.8;   // raised floor + ceiling void
        case U.HOTEL: return q === 0 ? 5.0 : 3.2;
        case U.MALL: case 66: case 67: case 65: return q === F - 1 && use === U.MALL ? 7.0 : 5.5;
        case U.WAREHOUSE: case 118: case 119: return q === 0 ? 11.0 : 3.6;   // high-bay racking, mezzanine offices
        case 120: return q === 0 ? 10.0 : 3.6;
        case U.FACTORY: case 121: case 122: case 123: case 124: case 125: case 126: case 127: return q === 0 ? 8.0 : 3.8;
        case U.MARKET: return q === 0 ? 7.5 : 3.8;
        case U.WORSHIP: case 145: case 146: case 147: case 148: return q === 0 ? (one ? 9.0 : 7.5) : 4.0;
        case U.THEATRE: case U.OPERA: case U.CINEMA: case 43: case 71: return q === 0 ? 9.0 : 4.5;
        case U.TRAIN: case U.BUS: case 16: case 103: return q === 0 ? 7.0 : 4.0;
        case 107: return 3.0;
        case U.FIRE: case 87: return q === 0 ? 5.5 : 3.4;
        case 18: case 104: case 105: case 106: case 41: return q === 0 ? 9.0 : 3.6;
        case 128: case 133: return q === 0 ? 14.0 : 4.5;
        case U.HOSPITAL: case 81: case 82: return q === 0 ? 4.5 : 4.2;
      }
      if (g === 'Sport & leisure') return q === 0 ? (one ? 8.0 : 7.0) : 4.0;
      if (g === 'Industry') return q === 0 ? 8.0 : 3.6;
      if (g === 'Utilities') return q === 0 ? 6.0 : 3.6;
      if (g === 'Health') return 4.0;
      if (g === 'Education') return 3.8;
      if (g === 'Government') return q === 0 ? 4.5 : 3.9;
      if (g === 'Culture') return q === 0 ? 5.5 : 4.5;
      if (g === 'Media') return q === 0 ? 5.0 : 4.2;
      if (g === 'Religion & memorial') return q === 0 ? 7.0 : 4.0;
      if (g === 'Housing') return 3.0;
      if (g === 'Transport') return q === 0 ? 6.0 : 3.8;
      return q === 0 ? 4.0 : 3.5;
    }
    bldHeight(use, F, retail) {
      let h = 0;
      for (let q = 0; q < F; q++) h += this.storeyH(use, q, F, retail);
      return Math.round((h + (use === U.HOUSE ? 2.2 : 1.1)) * 10) / 10;      // pitched roof / parapet
    }
    // countryside buildings, matched on their name
    placeStoreyH(name, q, F) {
      if (/barn|parlour|stable|fold/i.test(name)) return q === 0 ? 6.5 : 3.0;
      if (/shed|garage|workshop|store|depot|hangar/i.test(name)) return 6.0;
      if (/greenhouse|glass/i.test(name)) return 4.5;
      if (/church|chapel|mosque|temple/i.test(name)) return q === 0 ? 8.0 : 4.0;
      if (/market|auction|hall/i.test(name)) return 6.0;
      if (/hotel|inn|lodge|resort|motel/i.test(name)) return q === 0 ? 4.2 : 3.1;
      if (/restaurant|café|cafe|diner/i.test(name)) return 3.6;
      if (/tower|lighthouse|lookout/i.test(name)) return 3.2;
      return q === 0 ? 2.9 : 2.7;
    }
    flatList(blk, idx, q, n, net) {
      const L = 'ABCDEFGHJKLMNPQRSTUVWXYZ', fl = q === 0 ? 'G' : q, out = [], mean = net / n;
      for (let k = 0; k < n; k++) {
        const sz = mean * (0.7 + ((hash3(idx, q, k) >>> 5) % 61) / 100);
        out.push({ id: fl + L[Math.min(L.length - 1, k)], sz, t: sz < 38 ? 'studio' : sz < 58 ? '1-bed' : sz < 82 ? '2-bed' : sz < 110 ? '3-bed' : '4-bed' });
      }
      return out;
    }
    floorPlan(c, blk, idx) {
      const bl = this.buildings(c, blk)[idx];
      if (!bl) return [];
      const use = bl[5], F = bl[6], w = bl[2] - bl[0], d = bl[3] - bl[1], area = w * d, net = area * 0.8;
      const r = rng(hash3(blk.seed, idx, 0xf10)), lang = this.countries[c.country].lang;
      const word = () => cap(makeWord(lang, r, r() < 0.6 ? 1 : 2)), pick = a => a[Math.floor(r() * a.length)];
      const name = q => q === 0 ? 'Ground floor' : `Floor ${q}`;
      const out = [], put = (lvl, what, det, x) => out.push(Object.assign({ lvl, what, det: det || '', q: lvl === 'Roof' ? F : /^B\d/.test(lvl) ? -(+lvl.slice(1)) : lvl === 'G' ? 0 : +lvl, kind: 'prog' }, x || {}));
      const T = this.temp(this.frame(c, blk).ox, this.frame(c, blk).oy, 0.05);
      const grp = USE_GRP[use] || 'Commerce', label = USES[use];
      const home = use === U.HOUSE, big = F >= 6 && !home;
      // basements
      if (big && [U.APT, U.OFFICE, U.COMMERCIAL, U.HOTEL, U.MALL, U.HOSPITAL, U.GOV, U.MINISTRY, U.SHOP, U.CONV, U.UNI].includes(use)) {
        const spaces = Math.max(8, Math.round(area * 0.85 / 28));
        if (F >= 20) put('B2', 'Car park & plant', `${spaces} parking spaces, water tanks, sprinkler pumps, standby generator`);
        put('B1', 'Underground car park', `${spaces} spaces, bicycle store, bin store, lift lobby`, { kind: 'parking', spaces });
      } else if (!home && F >= 3 && r() < 0.5) put('B1', 'Basement', grp === 'Government' ? 'records archive & strong room' : 'storage, boiler / plant room', { kind: grp === 'Government' ? 'archive' : 'plant' });
      else if (home && T < 0.3 && r() < 0.45) put('B1', 'Cellar', 'boiler, laundry & storage', { kind: 'cellar' });
      for (const o of out) if (o.lvl === 'B2') Object.assign(o, { kind: 'parking', spaces: Math.max(8, Math.round(area * 0.85 / 28)) });
      // storeys
      const ten = this.tenants(c, blk, idx);
      // flats on one floor: the building's flat count spread over its residential floors, sizes varying ±30 %, bedrooms from size
      const aptT = ten.find(t => /^Apartments/.test(t.what)), aptFloors = aptT ? aptT.b - aptT.a + 1 : 1;
      const perFloor = aptT ? Math.max(1, Math.round(+((aptT.what.match(/\((\d+) flats/) || [0, 4])[1]) / aptFloors)) : 4;
      const flatsOn = q => {
        const n = perFloor, kinds = {};
        const L = 'ABCDEFGHJKLMNPQRSTUVWXYZ', fl = q === 0 ? 'G' : q;
        for (const f of this.flatList(blk, idx, q, n, net)) (kinds[f.t] = kinds[f.t] || []).push(f.sz);
        const parts = ['studio', '1-bed', '2-bed', '3-bed', '4-bed'].filter(t => kinds[t]).map(t => `${kinds[t].length} × ${t} (≈ ${Math.round(kinds[t].reduce((a, b) => a + b, 0) / kinds[t].length)} m²)`);
        return `${n} flat${n > 1 ? 's' : ''} ${fl}${L[0]}${n > 1 ? '–' + fl + L[Math.min(L.length - 1, n - 1)] : ''}: ${parts.join(', ')}`;
      };
      let cos = null;
      const officeOn = q => {
        const desks = Math.round(net / 10);
        if (r() < 0.5 && desks > 40) { const n = `${word()} ${pick(['Group', 'Holdings', 'Bank', 'Tech', 'Insurance', 'Partners', 'Logistics', 'Media'])}`; cos = [n]; return `${n} – open-plan, ≈ ${desks} desks, meeting rooms, kitchen`; }
        const k = 2 + Math.floor(r() * 4);
        cos = [];
        for (let i = 0; i < k; i++) cos.push(word() + ' ' + pick(i % 2 ? ['Associates', 'Studio', 'Labs', 'Agency', '& Co'] : ['Law', 'Consulting', 'Design', 'Software', 'Travel', 'Accounting']));
        return `${k} companies: ${cos.slice(0, 2).join(', ')}${k > 2 ? ', ' + cos.slice(2).join(', ') : ''}`;
      };
      if (ten.length && ten.every(t => t.a)) {
        for (const t of ten) for (let q = t.a; q <= t.b; q++) {
          const fl = q - 1;
          let det = '', x = { kind: 'generic' };
          if (/^Apartments/.test(t.what)) { det = flatsOn(fl); x = { kind: 'flats', flats: this.flatList(blk, idx, fl, perFloor, net) }; }
          else if (/^Offices/.test(t.what)) { det = officeOn(fl); x = { kind: 'office', cos, open: cos.length === 1 }; }
          else if (/guest rooms|Hotel .*rooms/.test(t.what)) { const n = Math.max(2, Math.round(net / 32)); det = `rooms ${fl}01–${fl}${String(n).padStart(2, '0')}, linen store, ice machine`; x = { kind: 'hotel', rooms: n }; }
          else if (/shops$/.test(t.what)) { const an = `${word()} ${pick(['Department Store', 'Hypermarket', 'Fashion', 'Electronics'])}`; det = `anchor: ${an}; ${pick(['fashion', 'shoes & sportswear', 'phones & electronics', 'beauty & jewellery'])} units, toilets, escalators`; x = { kind: 'mall', anchor: an, n: +t.what.split(' ')[0] }; }
          else if (/^Food court/.test(t.what)) x = { kind: 'foodcourt' };
          else if (/^Duplex/.test(t.what)) { det = (fl % 2 === 0 ? 'lower home' : 'upper home') + `: ${fl === 0 ? 'own front door, living room, kitchen, ' : 'own stair, '}2–3 bedrooms, bathroom`; x = { kind: 'house', duplex: fl % 2 === 0 ? 'lower' : 'upper' }; }
          else if (/Family home/.test(t.what)) {
            const rooms = Math.max(2, Math.min(5, Math.round(area / 35)));
            det = F === 1 ? `living room, kitchen-diner, ${rooms} bedrooms, bathroom, WC` : fl === 0 ? 'hallway, living room, kitchen-diner, WC, utility room' : fl === F - 1 && F >= 3 ? 'loft bedroom / study, shower room' : `${Math.max(2, rooms - 1)} bedrooms, family bathroom`;
            x = { kind: 'house', beds: F === 1 ? rooms : Math.max(2, rooms - 1) };
          } else if (/^Lobby/.test(t.what)) x = { kind: 'lobby' };
          else if (/^Reception, restaurant/.test(t.what)) x = { kind: 'hotellobby' };
          else if (/^Public service desks/.test(t.what)) x = { kind: 'counters' };
          else if (/Sky bar|Rooftop restaurant/.test(t.what)) x = { kind: 'skybar' };
          else if (/Observation deck/.test(t.what)) x = { kind: 'deck' };
          else if (t === ten[0] && bl[9] && fl === 0 || (bl[9] >= 2 && fl === 1 && t === ten[1])) { x = { kind: 'shops', units: t.what.split(' · ') }; if (fl === 0) det = 'shopfronts to the street, separate entrance & stairs to the floors above'; }
          else if (use === U.GOV || use === U.MINISTRY) x = { kind: 'govoffice' };
          else x = { kind: 'service', svc: t.what };
          put(fl === 0 ? 'G' : String(fl), t.what.replace(/ \(\d+ flats.*\)$/, '').replace(/ – \d+ companies$/, ''), det, x);
        }
      } else {
        // floor programmes by kind of building
        const P = {
          [U.SCHOOL]: q => q === 0 ? ['Entrance, offices & hall', 'reception, head teacher’s office, canteen & kitchen, sports hall'] : [`Classrooms`, `${Math.min(24, Math.max(3, Math.round(net / 70)))} classrooms, ${q === 1 ? 'science labs' : 'art & music rooms'}, toilets${q === F - 1 ? ', library & computer room' : ''}`],
          [U.HOSPITAL]: q => q === 0 ? ['Emergency & reception', 'A&E with ambulance bay, triage, main reception, pharmacy, café'] : q === 1 ? ['Diagnostics & outpatients', 'X-ray, CT & MRI, laboratories, outpatient clinics'] : q === 2 ? ['Surgery', `${Math.min(14, Math.max(2, Math.round(net / 220)))} operating theatres, recovery, intensive care`] : (() => { const beds = Math.min(64, Math.max(12, Math.round(net / 26))), wd = Math.ceil(beds / 32); return ['Wards', `${wd} ward${wd > 1 ? 's' : ''}, ${beds} beds in 1–4 bed rooms, nurses’ station, day room`]; })(),
          [U.POLICE]: q => q === 0 ? ['Front desk & custody', 'public enquiry desk, interview rooms, custody cells'] : q === 1 ? ['Operations', 'control room, CID offices, briefing room'] : ['Offices', 'admin offices, locker rooms, gym'],
          [U.FIRE]: q => q === 0 ? ['Engine bay', `${Math.max(2, Math.round(w / 6))} fire engines, hose & equipment store, workshop`] : ['Crew quarters', 'watch room, dormitory, kitchen & mess, gym'],
          [U.CITYHALL]: q => q === 0 ? ['Citizens’ service centre', 'registry office, permits & payments counters'] : q === 1 ? ['Council floor', 'council chamber, mayor’s office, committee rooms'] : ['Municipal departments', pick(['planning & building control', 'finance & tax', 'parks & roads', 'housing & social services'])],
          [U.WORSHIP]: q => q === 0 ? ['Main hall', 'prayer hall / nave with seating for ≈ ' + Math.round(net / 1.2) + ' people'] : ['Gallery & community rooms', 'women’s / choir gallery, classrooms, office'],
          [U.MARKET]: () => ['Market hall', `≈ ${Math.round(net / 9)} stalls: fresh produce, meat & fish, spices, household goods`],
          [U.WAREHOUSE]: q => q === 0 ? ['Storage hall', `${Math.round(net).toLocaleString()} m² of racking, ${Math.max(2, Math.round(w / 12))} loading docks, forklift charging`] : ['Mezzanine offices', 'dispatch office, staff room, toilets'],
          [U.FACTORY]: q => q === 0 ? ['Production hall', 'machines & assembly lines, goods-in / goods-out bays'] : ['Offices & welfare', 'offices, canteen, changing rooms & showers'],
          [U.BUS]: q => q === 0 ? ['Concourse', 'ticket office, waiting area, cafés & kiosks, departure gates to the bus bays'] : ['Operations', 'control room, drivers’ rest room, offices'],
          [U.TRAIN]: q => q === 0 ? ['Concourse', 'ticket hall & machines, departure boards, shops & cafés, stairs and lifts to the platforms'] : ['Station offices', 'station management, staff rooms, first-class lounge'],
          [U.COURT]: q => q === 0 ? ['Public hall & security', 'security screening, information desk, witness service'] : ['Courtrooms', `${Math.max(2, Math.round(net / 160))} courtrooms, judges’ chambers, holding cells below`],
          [U.LIB]: q => q === 0 ? ['Lending library', 'issue desk, new books, children’s library, café'] : ['Reading rooms', 'reference collection, study desks, computers, local archive'],
          [U.MUSEUM]: q => q === 0 ? ['Foyer & galleries', 'tickets, cloakroom, shop, temporary exhibition hall'] : ['Permanent galleries', pick(['history & archaeology', 'natural history', 'art & design', 'science & industry'])],
          [U.THEATRE]: q => q === 0 ? ['Foyer & stalls', `box office, bars, stalls seating (≈ ${Math.round(net / 1.5)})`] : ['Circle & backstage', 'dress circle & balconies, dressing rooms, rehearsal room'],
          [U.OPERA]: q => q === 0 ? ['Grand foyer & stalls', 'box office, bars, cloakrooms, orchestra pit'] : ['Tiers & backstage', 'boxes & upper tiers, dressing rooms, scenery workshops'],
          [U.CINEMA]: q => q === 0 ? ['Lobby', 'ticket & snack counter, arcade games'] : ['Screens', `${Math.max(2, Math.round(net / 220))} screens, projection booths`],
          [U.UNI]: q => q === 0 ? ['Entrance & lecture theatres', 'student services, 2 lecture theatres, café'] : ['Teaching floor', `seminar rooms, ${pick(['laboratories', 'computer labs', 'studios', 'research offices'])}, staff offices`],
          [U.PRISON]: q => q === 0 ? ['Reception & services', 'gatehouse, visits hall, kitchens, healthcare'] : ['Cell wing', `${Math.round(net / 12)} cells, landing office, association room`],
          [U.PARL]: q => q === 0 ? ['Public hall & chamber', 'visitor entrance, debating chamber, public gallery above'] : ['Members’ offices', 'committee rooms, library, members’ offices'],
          [U.KINDER]: q => q === 0 ? ['Nursery groups', `${Math.max(2, Math.round(net / 60))} group rooms, nap room, kitchen, garden doors`] : ['Staff & storage', 'staff room, office, storage'],
          [U.NURSE]: q => q === 0 ? ['Day rooms', 'reception, dining room, lounge, therapy room'] : ['Residents’ rooms', `${Math.round(net / 22)} en-suite rooms, nurses’ station`],
        };
        const GP = {
          Health: q => q === 0 ? ['Reception & waiting', 'reception, waiting area, pharmacy counter'] : ['Treatment', 'consultation & treatment rooms, staff room'],
          Education: q => q === 0 ? ['Entrance & administration', 'reception, offices, hall'] : ['Teaching', `${Math.max(2, Math.round(net / 70))} rooms for lessons / lectures`],
          Government: q => q === 0 ? ['Public counters', 'waiting hall, ticket machine, service counters'] : q === F - 1 && F > 2 ? ['Management', 'director’s office, meeting rooms'] : ['Departments', 'case officers’ offices, records'],
          Culture: q => q === 0 ? ['Foyer', 'ticket desk, shop, café'] : ['Halls & galleries', 'exhibition / performance spaces'],
          Commerce: q => q === 0 ? ['Sales floor', 'shop floor, tills, customer toilets'] : ['Upper floor', 'more sales space, stock rooms, offices'],
          Services: q => q === 0 ? ['Service counter', 'front counter, waiting area'] : ['Back rooms', 'workrooms, staff room, storage'],
          Media: q => q === 0 ? ['Reception', 'reception & security, café'] : ['Studios', 'studios, editing suites, newsroom'],
          Transport: q => q === 0 ? ['Ticket hall', 'tickets, waiting area, toilets'] : ['Operations', 'control room, staff facilities'],
          Industry: q => q === 0 ? ['Workshop hall', 'machines, workbenches, goods doors'] : ['Offices', 'offices, canteen, changing rooms'],
          'Sport & leisure': q => q === 0 ? ['Main hall', 'reception, changing rooms, main hall / pool'] : ['Upper floor', 'gym, studios, café overlooking the hall'],
          'Religion & memorial': q => q === 0 ? ['Main hall', 'hall for prayer / ceremonies'] : ['Gallery', 'classrooms, community rooms'],
          Utilities: q => q === 0 ? ['Plant hall', 'pumps / transformers / machinery, control room'] : ['Control floor', 'control & monitoring room, workshop'],
          Housing: q => q === 0 ? ['Reception & common room', 'reception, lounge, laundry, kitchen'] : ['Rooms', `${Math.max(4, Math.round(net / 18))} rooms with shared bathrooms`],
          'Public safety': q => q === 0 ? ['Vehicle bay & desk', 'vehicle garage, front desk'] : ['Offices & crew rooms', 'offices, crew rooms, stores'],
        };
        const prog = P[use] || GP[grp] || GP.Commerce;
        for (let q = 0; q < F; q++) { const [what, det] = prog(q); put(q === 0 ? 'G' : String(q), q === 0 && label !== what ? what : what, det); }
      }
      // roof
      const nb = out.length;
      if (home) put('Roof', T > 0.55 ? 'Flat roof terrace' : 'Pitched roof', T > 0.55 ? 'water tank, solar water heater, washing lines' : T < 0.25 ? 'steep roof for snow, chimney' : 'tiled roof, chimney, loft space');
      else if (F >= 40) put('Roof', 'Crown & plant', 'mechanical floors, window-cleaning cradle, aircraft warning lights, decorative crown / spire');
      else if (F >= 10) put('Roof', 'Roof plant', 'lift motor room, water tanks, cooling towers, window-cleaning rails');
      else if (use === U.WAREHOUSE || use === U.FACTORY || F === 1 && area > 1500) put('Roof', 'Steel roof', 'shallow pitched roof with roof lights' + (r() < 0.5 ? ', solar panels' : ''));
      else put('Roof', 'Flat roof', pick(['solar panels & air-conditioning units', 'green roof with sedum', 'water tank & satellite dishes', 'roof terrace']));
      for (let k = nb; k < out.length; k++) Object.assign(out[k], { kind: 'roof', q: F, pitched: home && T <= 0.55, T });
      for (const o of out) o.h = o.kind === 'roof' ? 0 : this.storeyH(use, o.q, F, bl[9]);
      // lifts & stairs
      if ((F >= 2 || out.some(o => o.q < 0)) && !home) out.push({ lvl: '⇅', what: 'Lifts & stairs', det: `${Math.max(1, Math.ceil(F * area / 4000))} lift${F * area > 4000 ? 's' : ''}, ${F >= 4 ? 2 : 1} escape stair${F >= 4 ? 's' : ''}` });
      return out;
    }
    // what the building looks like from the street, in real materials and colours (with hex swatches)
    facade(c, blk, idx) {
      const bl = this.buildings(c, blk)[idx];
      if (!bl) return null;
      const f = this.frame(c, blk), T = this.temp(f.ox, f.oy, 0.05), use = bl[5], F = bl[6];
      const h = hash3(Math.round(bl[0] * 7), Math.round(bl[1] * 7), blk.seed);
      const pick = (a, k = 0) => a[(h >>> (k * 4)) % a.length];
      const grp = USE_GRP[use];
      let wall, roof, win, accent;
      if (use === U.HOUSE) {
        wall = T > 0.55 ? pick([['white lime render', '#f4f1ea'], ['pale ochre render', '#e8cf9a'], ['sand-coloured plaster', '#dcc8a4'], ['pastel pink render', '#efc9c1']])
          : T < 0.25 ? pick([['red-painted timber boarding', '#a33a2a'], ['yellow-painted timber', '#e2c25a'], ['dark brown log walls', '#5a3d2b'], ['grey render', '#b8b6b0']])
          : pick([['red brick', '#a5513a'], ['buff brick', '#d2b27f'], ['cream render', '#efe6cc'], ['grey stone', '#9c988f'], ['white weatherboard', '#f2f2ee']]);
        roof = T > 0.55 ? pick([['flat white roof terrace', '#ecebe6'], ['terracotta barrel tiles', '#b75a37']], 1)
          : T < 0.25 ? pick([['black steel roof', '#2e2e30'], ['dark green steel roof', '#2f4a36'], ['grey slate', '#5d6166']], 1)
          : pick([['dark grey slate', '#4a4e55'], ['red clay tiles', '#a9472f'], ['brown concrete tiles', '#6f4b37']], 1);
        win = pick([['white uPVC window frames', '#ffffff'], ['black window frames', '#222'], ['natural timber window frames', '#9a6b3f']], 2);
        accent = pick([['navy front door', '#1f2f57'], ['red front door', '#a52a2a'], ['sage-green front door', '#8aa585'], ['oak front door', '#8b5a2b'], ['black front door', '#1b1b1b']], 3);
      } else if (F >= 12 && use === U.APT) {
        wall = pick([['white concrete with glass balconies', '#e9e9e4'], ['light grey precast panels with recessed balconies', '#c9cac8'], ['terracotta-coloured cladding with glass balconies', '#c77a55'],
          ['pale blue glass and white floor bands', '#b8cfdc'], ['beige render with projecting balconies', '#ddd0b5']]);
        roof = ['flat roof with lift motor room & water tanks', '#6a6c70'];
        win = pick([['white window frames', '#ffffff'], ['grey aluminium frames', '#8e9399']], 2);
        accent = pick([['glass balustrades', '#cfe3ea'], ['coloured balcony soffits', '#e0a14a'], ['landscaped podium garden', '#7aa66a']], 3);
      } else if ((F >= 12 || use === U.OFFICE && F >= 6) && (use === U.OFFICE || use === U.COMMERCIAL || use === U.HOTEL || grp === 'Commerce' || grp === 'Media')) {
        wall = pick([['blue-tinted glass curtain wall', '#6f8fae'], ['dark grey glass with black steel fins', '#3e454d'], ['pale limestone cladding with ribbon windows', '#ddd3bf'],
          ['green-tinted glass with white horizontal bands', '#86a8a0'], ['bronze-tinted glass and copper panels', '#8c6a4a']]);
        roof = ['flat roof with plant screens', '#8d8f93'];
        win = pick([['silver aluminium mullions', '#c8ccd0'], ['black mullions', '#2a2a2a'], ['white spandrel panels', '#f0f0f0']], 2);
        accent = F >= 40 ? ['illuminated crown at night', '#f6d77a'] : ['double-height glass lobby', '#bcd3e3'];
      } else if (use === U.APT || use === U.SHOP || use === U.COMMERCIAL) {
        wall = T > 0.55 ? pick([['white render with shaded balconies', '#f1eee6'], ['sand render with timber shutters', '#dcc6a0'], ['pale blue render', '#cfdde4']])
          : pick([['beige render with white balconies', '#e6dcc6'], ['red brick with glass balcony fronts', '#9e4f3a'], ['light grey fibre-cement panels', '#c4c6c6'],
            ['yellow brick with green balcony panels', '#d6b46a'], ['white render with timber cladding', '#eeeae2']]);
        roof = ['flat bitumen roof with lift housing', '#55575b'];
        win = pick([['white window frames', '#ffffff'], ['dark grey window frames', '#4a4d52'], ['wood-effect frames', '#a0714a']], 2);
        accent = bl[9] ? pick([['colourful shop signs and awnings at street level', '#d9534f'], ['green shop awnings', '#3f8a5a'], ['striped canvas awnings', '#e2a33c']], 3)
          : pick([['orange accent panels', '#e08a3c'], ['teal accent panels', '#3c9a96'], ['plain', '#cccccc']], 3);
      } else if (use === U.WAREHOUSE || use === U.FACTORY || grp === 'Industry' || grp === 'Utilities') {
        wall = pick([['light grey profiled steel cladding', '#bfc3c7'], ['white sandwich panels', '#eef0f0'], ['brick plinth with grey steel cladding above', '#8d8f92'], ['beige steel cladding', '#d8cdb5']]);
        roof = ['shallow steel roof with roof lights', '#8a9096'];
        win = ['high strip windows', '#9fb3c4'];
        accent = pick([['blue loading doors', '#2f5d9a'], ['red loading doors', '#b03a2e'], ['yellow safety bollards & doors', '#e3b52b'], ['green trim', '#3f7a4a']], 3);
      } else if (use === U.WORSHIP || grp === 'Religion & memorial') {
        wall = pick([['white render', '#f4f2ec'], ['pale stone', '#d9cfba'], ['red brick', '#a5513a']]);
        roof = pick([['green copper dome', '#5f9c84'], ['gilded dome', '#d1ad4a'], ['slate roof with a spire', '#4a4e55'], ['tiled roof with a bell tower', '#a9472f']], 1);
        win = ['tall arched windows', '#c9d6e6'];
        accent = pick([['minaret / tower', '#e9e3d4'], ['carved wooden doors', '#7a4b28'], ['stained-glass rose window', '#7f5aa8']], 2);
      } else {
        wall = pick([['red brick with stone dressings', '#a5513a'], ['sandstone with a columned entrance', '#d8c49a'], ['white render with blue trim', '#f2f2ee'], ['exposed concrete and glass', '#a9a9a6'], ['grey granite', '#8f9196']]);
        roof = pick([['flat roof', '#6a6c70'], ['hipped slate roof', '#4a4e55'], ['green roof', '#7aa66a']], 1);
        win = pick([['tall white sash windows', '#ffffff'], ['dark framed glazing', '#2a2a2a']], 2);
        accent = pick([['flagpole & name sign over the entrance', '#c0392b'], ['canopy over the entrance', '#5d6d7e'], ['clock above the door', '#c8a24a']], 3);
      }
      return { wall, roof, win, accent };
    }
    // realism guard for everything on the ground of a block (lawns, pitches, yards, car parks, platforms, fences):
    //  1. it must lie inside its own block – large areas shrink evenly about the block centre, small items shrink or are dropped
    //  2. a ground area may carry a building only wholly (a tower on its lawn); one that runs under part of a building is cut back
    //  3. two different ground areas may nest (a pool in a lawn) but never half-overlap – the later one is cut back
    groundGuard(blk, out, fits) {
      const ex = blk.extra, BB = blk._B || blk.B;
      const bx = (BB[0] + BB[2]) / 2, by = (BB[1] + BB[3]) / 2, bArea = (BB[2] - BB[0]) * (BB[3] - BB[1]);
      const fitRect = (R0, cover) => {
        if (fits(...R0)) return R0;
        const [a, b, cc, d] = R0, mx = (a + cc) / 2, my = (b + d) / 2;
        if (cover) {
          for (let k = 0.95; k >= 0.45; k -= 0.05) {
            const R1 = [bx + (a - bx) * k, by + (b - by) * k, bx + (cc - bx) * k, by + (d - by) * k];
            if (fits(...R1)) return R1;
          }
          return null;
        }
        for (const k of [0.85, 0.7]) {
          const hw = (cc - a) / 2 * k, hh = (d - b) / 2 * k, R1 = [mx - hw, my - hh, mx + hw, my + hh];
          if (fits(...R1)) return R1;
        }
        return null;
      };
      const inter = (A, B, m) => A[0] < B[2] - m && B[0] < A[2] - m && A[1] < B[3] - m && B[1] < A[3] - m;
      const inside = (I, O) => I[0] >= O[0] - 0.6 && I[2] <= O[2] + 0.6 && I[1] >= O[1] - 0.6 && I[3] <= O[3] + 0.6;
      // cut rectangle G back so it no longer reaches into X; keep the biggest remaining piece, or null if too little is left
      const cut = (G, X) => {
        const g = 1.5, opts = [[G[0], G[1], Math.min(G[2], X[0] - g), G[3]], [Math.max(G[0], X[2] + g), G[1], G[2], G[3]],
          [G[0], G[1], G[2], Math.min(G[3], X[1] - g)], [G[0], Math.max(G[1], X[3] + g), G[2], G[3]]];
        let best = null, ba = 0;
        for (const o of opts) { const ww = o[2] - o[0], hh = o[3] - o[1]; if (ww < 4 || hh < 4) continue; if (ww * hh > ba) { ba = ww * hh; best = o; } }
        return best && ba > (G[2] - G[0]) * (G[3] - G[1]) * 0.3 ? best : null;
      };
      const OBJ = k => k === 'shed' || k === 'xfmr' || k === 'bus' || k.startsWith('box') || k === 'tank';
      const items = [];
      if (ex.sh) for (const s of ex.sh) items.push({ key: s[0], ell: s[1], r: s.slice(2), src: s });
      for (const k of ['field', 'lot', 'platforms']) if (ex[k]) items.push({ key: k, ell: 0, r: ex[k], prop: k });
      const keep = [];
      for (const it of items) {
        const A = (it.r[2] - it.r[0]) * (it.r[3] - it.r[1]);
        let r = fitRect(it.r, A > bArea * 0.25);
        if (!r) continue;
        // 2) buildings: whole or nothing
        for (let pass = 0, dirty = true; dirty && r && pass < 4; pass++) {
          dirty = false;
          for (const b of out) {
            if (!r) break;
            if (!inter(r, b, 0.3) || inside(b, r)) continue;
            r = OBJ(it.key) ? null : cut(r, b); dirty = true;
          }
        }
        if (!r) continue;
        // 3) other ground areas: nest or keep apart
        if (!it.ell) for (const o of keep) {
          if (!r) break;
          if (o.ell || o.key === it.key || !inter(r, o.r, 0.3) || inside(r, o.r) || inside(o.r, r)) continue;
          r = OBJ(it.key) ? null : cut(r, o.r);
        }
        if (!r) continue;
        it.r = r; keep.push(it);
      }
      if (ex.sh) ex.sh = keep.filter(k => k.src).map(k => [k.key, k.ell, ...k.r]);
      for (const k of ['field', 'lot', 'platforms']) if (ex[k]) { const it = keep.find(q => q.prop === k); ex[k] = it ? it.r : null; }
      for (const k of ['fence', 'wall']) if (ex[k]) ex[k] = fitRect(ex[k], true);
      if (ex.lines) ex.lines = ex.lines.map(L => fitRect(L, true)).filter(Boolean);
      blk._B = null;
    }
    // what a building is (use, incl. home form / industrial variant) and how it is built (structure)
    buildingKind(blk, B) {
      const use = B[5], fl = B[6], w = B[2] - B[0], d = B[3] - B[1], area = w * d, h = hash3(Math.round(B[0] * 10), Math.round(B[1] * 10), 991);
      let name = USES[use];
      if (use === U.HOUSE) name = fl === 1 ? (area > 260 ? 'Ranch bungalow' : 'Bungalow') : area > 430 ? 'Mansion'
        : blk.type === 'suburb' && blk.dens < 0.25 && area > 190 ? 'Villa' : Math.min(w, d) < 8.5 ? 'Townhouse' : h % 4 === 0 ? 'Duplex (two-family house)' : 'Detached house';
      else if (use === U.APT) name = fl <= 4 ? 'Low-rise apartment block' : fl <= 9 ? 'Apartment block' : fl <= 20 ? 'High-rise residential tower' : 'Residential skyscraper';
      else if (use === U.WAREHOUSE) name = WAREHOUSE_KINDS[h % WAREHOUSE_KINDS.length];
      else if (use === U.FACTORY) name = FACTORY_KINDS[h % FACTORY_KINDS.length];
      const structure = use === U.TELECOM || use === U.WTOWER ? 'Tower / mast' : use === U.HOUSE ? (fl === 1 ? 'Single-storey house' : `${fl}-storey house`)
        : fl === 1 && area > 1200 ? 'Single-storey hall / shed' : fl <= 3 ? 'Low-rise' : fl <= 9 ? 'Mid-rise' : fl <= 39 ? 'High-rise' : 'Skyscraper';
      return { name, structure: structure + (area > 5000 ? ', large footprint' : '') };
    }
    // population model: residents from the homes actually built (floor area ÷ living space per person)
    popModel(c) {
      if (c.pm) return c.pm;
      const n = this.cellRange(c), step = n > 24 ? 3 : n > 12 ? 2 : 1;
      let fa = 0, houses = 0, apts = 0, bld = 0, floors = 0, blocks = 0, shopsG = 0, hBase = 0, aptFA = 0;
      const hh = c.pop < 30000 ? 3.1 : c.pop < 1e6 ? 2.7 : 2.4;
      const types = {}, uses = new Array(USES.length).fill(0), kinds = {};
      for (let i = -n; i <= n; i += step) for (let j = -n; j <= n; j += step) {
        const cell = this.cell(c, i, j); if (!cell) continue;
        for (const b of this.blocks(c, cell)) {
          blocks++;
          if (!b.planned) types[b.type] = (types[b.type] || 0) + 1;
          for (const B of this.buildings(c, b)) {
          bld++; uses[B[5]]++; floors += B[6]; if (B[9]) shopsG++;
          if (B[5] === U.HOUSE || B[5] === U.APT || B[5] === U.WAREHOUSE || B[5] === U.FACTORY) { const nm = this.buildingKind(b, B).name; kinds[nm] = (kinds[nm] || 0) + 1; }
          if (B[5] === U.HOUSE) { houses++; fa += (B[2] - B[0]) * (B[3] - B[1]) * B[6]; hBase += this.houseBase(B, hh); }
          else if (B[5] === U.APT) { apts++; const a = (B[2] - B[0]) * (B[3] - B[1]) * (B[6] - B[9]); fa += a; aptFA += a; }
          }
        }
      }
      const k = step * step;
      for (const t in types) types[t] *= k;
      for (const t in kinds) kinds[t] *= k;
      // a house holds one household (two in a duplex); the rest of the population lives in the apartment blocks.
      // Towns without flats put bigger (extended) families in their houses instead.
      const HP = hBase * k, AF = aptFA * k;
      let houseScale = 1;
      if (!AF) houseScale = clamp(c.pop / Math.max(1, HP), 0.6, 2.5);
      else if (c.pop - HP < c.pop * 0.15) houseScale = Math.max(0.6, c.pop * 0.85 / Math.max(1, HP));
      const aptPop = Math.max(1, c.pop - HP * houseScale), aptM2pp = AF ? Math.max(10, AF / aptPop) : fa * k / c.pop;
      c.pm = { m2pp: fa * k / c.pop, floorArea: fa * k, houseScale, aptM2pp, houses: houses * k, apartments: apts * k, buildings: bld * k, floors: floors * k, blocks: blocks * k,
        mixed: shopsG * k, types, kinds, uses: uses.map(v => v * k), sampled: step > 1, hh };
      return c.pm;
    }
    // households in a house: duplexes hold two families, every other house one
    houseHouseholds(B) {
      const w = B[2] - B[0], d = B[3] - B[1], h = hash3(Math.round(B[0] * 10), Math.round(B[1] * 10), 991);
      return B[6] > 1 && w * d <= 430 && Math.min(w, d) >= 8.5 && h % 4 === 0 ? 2 : 1;
    }
    houseBase(B, hh) {
      const w = B[2] - B[0], d = B[3] - B[1], h = hash3(Math.round(B[0] * 10), Math.round(B[1] * 10), 991);
      return hh * (0.75 + ((h >>> 8) % 61) / 100) * this.houseHouseholds(B) + (w * d * B[6] > 600 ? 2 : 0);   // big houses: live-in staff / relatives
    }
    residents(c, B) {
      const pm = this.popModel(c);
      if (B[5] === U.HOUSE) return Math.max(1, Math.round(this.houseBase(B, pm.hh) * pm.houseScale));
      const fa = (B[2] - B[0]) * (B[3] - B[1]) * (B[6] - B[9]);
      return Math.max(1, Math.round(fa / pm.aptM2pp));
    }
    trees(c, blk) {
      if (blk.trees) return blk.trees;
      const out = [];
      const r = rng(blk.seed ^ 0x5eed);
      const [x0, y0, x1, y1] = blk.B;
      const area = (x1 - x0) * (y1 - y0);
      const per = blk.type === 'park' ? 200 : blk.type === 'cemetery' ? 600 : blk.type === 'vacant' ? 500 : blk.type === 'suburb' ? 260 : 900;
      const n = Math.min(1200, Math.floor(area / per));
      // realism guard: the whole crown stays inside its own block (never over a street, footpath edge or rail),
      // on dry land, off the river, and clear of every building and paved feature in the block
      const f = this.frame(c, blk), p = [0, 0], q = [0, 0];
      const bld = blk.type === 'suburb' || blk.type === 'vacant' ? this.buildings(c, blk) : [];
      const ex = blk.extra || {}, hard = (ex.sh || []).filter(s => !/^(grass|rough|infield|savanna|enclos)$/.test(s[0]));
      const railPts = blk.cell.nearRail ? this.cellRailPts(c, blk.cell) : null;
      const M = 1.5;   // kerb / verge left free between the crown and the street
      const ok = (u, v, rad) => {
        if (u - rad < x0 + M || u + rad > x1 - M || v - rad < y0 + M || v + rad > y1 - M) return false;
        for (const o of bld) if (u + rad > o[0] - 1 && u - rad < o[2] + 1 && v + rad > o[1] - 1 && v - rad < o[3] + 1) return false;
        for (const o of hard) if (u + rad > o[2] && u - rad < o[4] && v + rad > o[3] && v - rad < o[5]) return false;
        for (const [du, dv] of [[0, 0], [rad, 0], [-rad, 0], [0, rad], [0, -rad]]) {
          this.rigid(f, u + du, v + dv, p);
          this.toLocal(c, p[0], p[1], q);
          if (q[0] - rad * 0.3 < blk.B[0] || q[0] + rad * 0.3 > blk.B[2] || q[1] - rad * 0.3 < blk.B[1] || q[1] + rad * 0.3 > blk.B[3]) return false;
          if (this.elev(p[0], p[1], 16) <= 0.001) return false;
          if (blk.cell.nearRiver && this.riverDist(p[0], p[1]) < 4) return false;
        }
        if (railPts) for (let k = 0; k < railPts.length; k += 2) if (Math.abs(railPts[k] - q[0]) < 12 + rad && Math.abs(railPts[k + 1] - q[1]) < 12 + rad) return false;
        return true;
      };
      for (let k = 0; k < n; k++) {
        const u = x0 + 4 + r() * (x1 - x0 - 8), v = y0 + 4 + r() * (y1 - y0 - 8), rad = 2.5 + r() * 3.5;
        if (ok(u, v, rad)) out.push([u, v, rad]);
        else if (ok(u, v, 2.2)) out.push([u, v, 2.2]);   // a smaller tree still fits
      }
      blk.trees = out;
      return out;
    }
    blockName(c, blk) {
      if (blk.name !== null) return blk.name;
      const suf = POI_SUF[blk.type];
      if (!suf) return (blk.name = '');
      const r = rng(blk.seed ^ 0xabc);
      const lang = this.countries[c.country].lang;
      if (blk.type === 'ministry') { const k = [...c.plan.entries()].filter(e => e[1] === 'ministry').findIndex(e => e[0] === blk.cell.i * 65536 + blk.cell.j); return (blk.name = 'Ministry of ' + MINISTRIES[Math.max(0, k) % MINISTRIES.length]); }
      if (blk.type === 'parliament') return (blk.name = 'National Parliament of ' + this.countries[c.country].name);
      if (blk.type === 'embassy') { const o = this.countries.filter(q => q.land > 0 && q.id !== c.country); return (blk.name = 'Embassy of ' + (o.length ? o[blk.seed % o.length].name : 'the Republic')); }
      if (blk.type === 'opera') return (blk.name = c.name + ' Opera House');
      if (blk.type === 'zoo') return (blk.name = c.name + ' Zoo');
      if (blk.type === 'racecourse') return (blk.name = c.name + ' Racecourse');
      if (blk.type === 'market' && blk.central) blk.name = ['Grand Bazaar', 'Central Market', 'Old Market', c.name + ' Market'][Math.floor(r() * 4)];
      else if (blk.type === 'cityhall') blk.name = c.name + ' City Hall';
      else if (blk.type === 'trainstation') blk.name = c.name + suf[Math.floor(r() * suf.length)];
      else if (blk.type === 'busstation' && blk.cell.plan === 'busstation') blk.name = c.name + ' Central Bus Terminal';
      else blk.name = cap(makeWord(lang, r, 2)) + suf[Math.floor(r() * suf.length)];
      return blk.name;
    }
    businessName(c, blk, idx, kind) {
      const r = rng(hash3(blk.seed, idx, 0xb12));
      const word = cap(makeWord(this.countries[c.country].lang, r, r() < 0.6 ? 1 : 2));
      const k = BUSINESS[kind];
      return kind === 6 ? 'Hotel ' + word : kind === 10 ? word + ' Fuel' : word + ' ' + k;
    }
    // floor-by-floor directory of a building: [{floors:'G', what:'...'}...]
    tenants(c, blk, idx) {
      const bl = this.buildings(c, blk)[idx];
      if (!bl) return [];
      const [, , , , , use, F, , biz, retail] = bl;
      const r = rng(hash3(blk.seed, idx, 0x7e7));
      const lang = this.countries[c.country].lang;
      const word = () => cap(makeWord(lang, r, r() < 0.6 ? 1 : 2));
      const pick = a => a[Math.floor(r() * a.length)];
      const SHOPS = ['Bakery', 'Pharmacy', 'Grocery', 'Café', 'Restaurant', 'Mobile shop', 'Clothing store', 'Barber', 'Bank branch',
        'Electronics store', 'Bookshop', 'Florist', 'Sweet shop', 'Optician', 'Shoe store', 'Fast food', 'Tea house', 'Laundry'];
      const UPPER = ['Dental clinic', 'Medical clinic', 'Gym', 'Language school', 'Coaching centre', 'Beauty salon', 'Law office',
        'Accounting firm', 'Travel agency', 'Insurance office', 'Yoga studio', 'Architects', 'Co-working space', 'Diagnostic lab'];
      const label = (a, b) => a === b ? (a === 1 ? 'Ground floor' : `Floor ${a - 1}`) : `${a === 1 ? 'G' : a - 1}–${b - 1}`;
      const L = (a, b) => ({ floors: label(a, b), a, b });
      const out = [];
      const shopUnits = (n) => {
        const list = [];
        if (biz >= 0) list.push(this.businessName(c, blk, idx, biz));
        while (list.length < n) list.push(word() + ' ' + pick(SHOPS));
        return list.join(' · ');
      };
      let f = 1;
      if (retail) {
        const units = use === U.HOUSE ? 1 : 1 + Math.floor(r() * 3);
        out.push({ ...L(1, 1), what: shopUnits(units) });
        f = 2;
        if (retail >= 2) { out.push({ ...L(2, 2), what: [word() + ' ' + pick(['Restaurant', 'Café', 'Fashion store', 'Food court']), r() < 0.5 ? word() + ' ' + pick(SHOPS) : null].filter(Boolean).join(' · ') }); f = 3; }
      }
      const rest = F - f + 1;
      if (rest <= 0) return out;
      if (use === U.HOUSE) out.push({ ...L(f, F), what: this.houseHouseholds(bl) === 2 ? `Duplex – 2 family homes (≈ ${this.residents(c, bl)} residents)` : `Family home (≈ ${this.residents(c, bl)} residents)` });
      else if (use === U.MALL) { for (let q = f; q <= F; q++) out.push({ ...L(q, q), what: q === F ? 'Food court & cinema' : `${8 + Math.floor(r() * 30)} shops` }); }
      else if (use === U.HOTEL) { out.push({ ...L(f, f), what: 'Reception, restaurant & bar' }); if (F > f) out.push({ ...L(f + 1, F), what: `${(F - f) * (14 + Math.floor(r() * 10))} guest rooms` }); }
      else if (use === U.GOV || use === U.MINISTRY) { out.push({ ...L(f, f), what: 'Public service desks' }); if (F > f) out.push({ ...L(f + 1, F), what: pick(['Tax & revenue', 'Land registry', 'Civil records', 'Planning department', 'Social services', 'Licensing office']) + ', ' + pick(['archives', 'IT department', 'legal unit', 'statistics office']) }); }
      else if (use === U.APT || use === U.SHOP) {
        if (rest >= 4 && r() < 0.35) { out.push({ ...L(f, f), what: word() + ' ' + pick(UPPER) }); f++; }
        const res = this.residents(c, bl), flats = Math.max(F - f + 1, Math.round(res / this.popModel(c).hh));
        out.push({ ...L(f, F), what: `Apartments (${flats} flats, ≈ ${res} residents)` });
      } else if (use === U.COMMERCIAL || use === U.OFFICE) {
        if (f === 1) { out.push({ ...L(1, 1), what: 'Lobby & reception' + (F >= 10 ? ', security desk' : '') }); f = 2; }
        if (f > F) return out;
        let top = F;
        const tall = F >= 25;
        if (rest >= 3 && r() < 0.6) { const n = Math.min(rest - 2, 1 + Math.floor(r() * 2)); out.push({ ...L(f, f + n - 1), what: word() + ' ' + pick(UPPER) }); f += n; }
        let topUse = null;
        if (tall && r() < 0.6) { topUse = pick(['Sky bar & restaurant', 'Observation deck', 'Rooftop restaurant']); top = F - 1; }
        if (top - f >= 6 && r() < 0.35) {
          const hf = Math.max(f, top - Math.floor((top - f) * (0.3 + r() * 0.3)));
          out.push({ ...L(f, hf - 1), what: `Offices – ${word()} ${pick(['Group', 'Holdings', 'Bank', 'Tech', 'Insurance', 'Partners'])}` });
          out.push({ ...L(hf, top), what: `Hotel ${word()} (${(top - hf + 1) * 18} rooms)` });
        } else if (top >= f) out.push({ ...L(f, top), what: `Offices – ${1 + Math.floor((top - f + 1) * (1 + r() * 2))} companies` });
        if (topUse) out.push({ ...L(F, F), what: topUse });
      } else return [];
      return out;
    }
    // address of a point (local coords) on the nearest arterial
    address(c, cell, lx, ly) {
      const d = [ly - cell.y0, cell.x1 - lx, cell.y1 - ly, lx - cell.x0];
      let k = 0; for (let q = 1; q < 4; q++) if (d[q] < d[k]) k = q;
      const vertical = k === 1 || k === 3;
      const idx = k === 0 ? cell.j : k === 1 ? cell.i + 1 : k === 2 ? cell.j + 1 : cell.i;
      const along = vertical ? ly : lx;
      const no = Math.max(1, Math.round((along + 20000) / 12) * 2 % 400 + (k === 1 || k === 2 ? 1 : 0));
      return { street: this.streetName(c, vertical, idx), no, side: k };
    }
    // full postal address of a building (or block): the arterial its entrance faces, house number, district, postcode, city, country
    postal(c, blk, bl) {
      const base = this.postal1(c, blk, bl);
      if (!bl) return base;
      // two buildings on one plot (front & rear) share the street number: 106A, 106B ...
      const L = this.buildings(c, blk), same = [];
      for (const o of L) if (this.postal1(c, blk, o, true) === base.no) same.push(o);
      if (same.length > 1) {
        const k = same.indexOf(bl);
        base.no = base.no + String.fromCharCode(65 + Math.max(0, k) % 26);
        base.line1 = `${base.no} ${base.street}`;
        base.full = `${base.line1}, ${base.line2}, ${base.country}`;
      }
      return base;
    }
    postal1(c, blk, bl, numOnly) {
      const cl = blk.cell, L = blk.L, pad = blk.pad || L;
      // does side s (0:y0 1:x1 2:y1 3:x0) of the block lie on an arterial?
      const onArt = s => pad[(s + 1) % 4] !== L[(s + 1) % 4];
      const lx = bl ? (bl[0] + bl[2]) / 2 : (blk.B[0] + blk.B[2]) / 2, ly = bl ? (bl[1] + bl[3]) / 2 : (blk.B[1] + blk.B[3]) / 2;
      let ad;
      const s = bl && onArt(bl[7]) ? bl[7] : onArt(blk.front) ? blk.front : -1;
      if (s >= 0) {
        const vertical = s === 1 || s === 3, idx = s === 0 ? cl.j : s === 1 ? cl.i + 1 : s === 2 ? cl.j + 1 : cl.i;
        const along = vertical ? ly : lx;
        // numbered from where the avenue starts at the city edge, odd on one side, even on the other
        ad = { street: this.streetName(c, vertical, idx), no: 2 * Math.max(1, Math.round((along + c.R * 1.6) / 9)) - (s === 1 || s === 2 ? 1 : 0), side: s };
      } else {
        // an inner block: it faces one of the cell's own side streets, which gets its own name
        const fs = bl ? bl[7] : blk.front, vertical = fs === 1 || fs === 3;
        const edge = fs === 0 ? L[1] - STR : fs === 1 ? L[2] + STR : fs === 2 ? L[3] + STR : L[0] - STR;
        const key = hash3(Math.round(edge / 4), vertical ? cl.i : cl.j, c.ns + (vertical ? 811 : 812));
        const r = rng(key), lang = this.countries[c.country].lang;
        const street = cap(makeWord(lang, r, 2)) + ' ' + ['Lane', 'Close', 'Mews', 'Row', 'Passage', 'Court'][Math.floor(r() * 6)];
        const along = vertical ? ly : lx;
        const start = vertical ? cl.y0 : cl.x0;
        ad = { street, no: 2 * Math.max(1, Math.round((along - start) / 6)) - (fs === 1 || fs === 2 ? 1 : 0), side: fs };
      }
      if (numOnly) return ad.no;
      const p = [0, 0];
      this.toWorld(c, lx, ly, p);
      const d = this.districtAt(c, p[0], p[1]);
      const country = this.countries[c.country];
      const h = hash3(c.ns, d ? d.i * 131 + d.j : 0, 0x9057);
      const postcode = String(10 + (hash3(c.ns, 7, 0x9057) % 89)) + String(h % 1000).padStart(3, '0');
      const line1 = `${ad.no} ${ad.street}`;
      const line2 = `${d ? d.name + ', ' : ''}${postcode} ${c.name}`;
      return { no: ad.no, street: ad.street, district: d ? d.name : '', postcode, city: c.name, country: country.name, line1, line2, full: `${line1}, ${line2}, ${country.name}` };
    }
    districts(c) {
      if (c.districts) return c.districts;
      const D = 1500, n = Math.ceil(c.R * (c.sat ? 1.45 : 1.2) / D), out = [], lang = this.countries[c.country].lang, p = [0, 0];
      if (c.sat) for (const s of c.sat) {
        this.toWorld(c, s.x, s.y, p);
        if (this.elev(p[0], p[1], 12) > 0) out.push({ x: p[0], y: p[1], name: s.name, i: 9999, j: out.length, sat: true });
      }
      for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
        const r = rng(hash3(i, j, c.ns + 77));
        const lx = (i + 0.25 + r() * 0.5) * D, ly = (j + 0.25 + r() * 0.5) * D;
        if (this.density(c, lx, ly) < 0.12) continue;
        if (c.sat && c.sat.some(s => Math.hypot(lx - s.x, ly - s.y) < s.r * 1.1)) continue;
        this.toWorld(c, lx, ly, p);
        if (this.elev(p[0], p[1], 12) <= 0) continue;
        const pre = DIST_PRE[Math.floor(r() * DIST_PRE.length)];
        const name = pre + cap(makeWord(lang, r, 1 + (r() < 0.6 ? 1 : 0))) + DIST_SUF[Math.floor(r() * DIST_SUF.length)];
        out.push({ x: p[0], y: p[1], name, i, j });
      }
      c.districts = out;
      return out;
    }
    districtAt(c, x, y) {
      let best = null, bd = 1e30;
      for (const d of this.districts(c)) { const dd = Math.hypot(d.x - x, d.y - y); if (dd < bd) { bd = dd; best = d; } }
      return best;
    }
  }

  World.NETV = 'net-2';      // bump whenever road / rail generation changes, so stale caches are ignored
  G.SeedWorld = { FAC, GEN, USE_GRP, GROUP_COLOR, World, W, noise2, fbm, hash3, rnd3, rng, strHash, CL, CL_NAME, TREE_CL, USES, U, BUSINESS, FOREST_T, FARM_T, ART, STR, indexDist };
})(typeof window !== 'undefined' ? window : globalThis);
