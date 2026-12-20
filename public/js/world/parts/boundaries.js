// Plot boundaries: walls, fences, hedges and gates round every plot, decided per plot from a chain of child seeds.
// Mixed into World (see ../World.js): `this` is the World instance.
//
// How a plot's boundary is chosen (every step is a pure function of the seed, so a plot always gets the same one):
//   world seed ─► country culture: how many plots are walled, how high and how secure, and a taste for each tradition
//                 (brick, stone, render, earth, ornamental iron, steel rods, chain-link, tin, timber, bamboo, hedges, ...),
//                 tilted by the country's climate
//   └─► city: a small drift of those tastes (one city loves sliding gates, the next privet hedges)
//       └─► estate: each row of plots in a block was built by one developer; most plots keep the row's boundary
//           └─► plot: its own child seed hash3(block seed, plot index) picks the rest: whether it is enclosed at all,
//               the variant (weighted by plot class × culture × climate × affluence × security), height, colours,
//               toppings, piers, and the gates the plot needs (a car gate only where there is room for a driveway).
// Geometry is in block coordinates (the same as buildings); boundaryMap() maps it to the world, following the buildings
// inside the block and the curved kerb along the streets. Pieces of fence that would cut through a building are left out:
// the building's own wall is the boundary there.

import { GATES, LEAF_FOR, LEAVES, PALETTES, TOPS, VARIANTS } from '../catalog/boundaries.js';
import { U } from '../catalog/buildings.js';
import { hash3, rng } from '../util/hash.js';
import { clamp } from '../util/math.js';
import { noise2 } from '../util/noise.js';

const TRAITS = ['brick', 'stone', 'render', 'earth', 'iron', 'rods', 'chain', 'secure', 'tin', 'modern', 'timber', 'rural', 'bamboo', 'hedge', 'marker', 'temporary'];
// plot class of each kind of block that is one plot as a whole
const TYPE_CLS = {
  downtown: 'tower', school: 'school', university: 'school', kindergarten: 'school', hospital: 'health', clinic: 'health', nursing: 'health',
  police: 'sec', prison: 'sec', embassy: 'sec', substation: 'sec', telecom: 'sec', datacentre: 'sec', waterworks: 'sec', sewage: 'sec', watertower: 'sec',
  landfill: 'ind', recycling: 'ind', busdepot: 'ind', industrial: 'ind', fire: 'civic',
  ministry: 'civic', parliament: 'civic', govoffice: 'civic', court: 'civic', cityhall: 'civic', library: 'civic', museum: 'civic', theatre: 'civic',
  opera: 'civic', worship: 'civic', community: 'civic', postoffice: 'shop', cinema: 'shop', mall: 'shop', convention: 'shop',
  park: 'park', botanic: 'park', playground: 'park', allotments: 'park', zoo: 'park', themepark: 'park', cemetery: 'cem',
  golf: 'sport', racecourse: 'sport', sports: 'sport', pool: 'sport', stadium: 'sport', vacant: 'vacant', hotel: 'hotel',
};
const HIGH_SEC = { prison: 1, embassy: 0.9, ministry: 0.7, parliament: 0.75, police: 0.8, datacentre: 0.85, substation: 0.75, court: 0.5 };
const hexRGB = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const shade = (hx, k) => '#' + hexRGB(hx).map(v => clamp(Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)), 0, 255).toString(16).padStart(2, '0')).join('');
const r1 = v => Math.round(v * 10) / 10;
function pickW(R, items) {          // items: [[value, weight], ...]
  let tot = 0; for (const it of items) tot += Math.max(0, it[1]);
  if (tot <= 0) return null;
  let x = R() * tot;
  for (const it of items) { x -= Math.max(0, it[1]); if (x <= 0) return it[0]; }
  return items[items.length - 1][0];
}

export class BoundariesMixin {
  // the plots of a row-built block, recorded while its buildings are laid out (call with a list to record)
  plotLots(blk, init) {
    const M = this._lotMap || (this._lotMap = new WeakMap());
    if (init) { M.set(blk, init); return init; }
    return M.get(blk) || null;
  }

  // ---------------------------------------------------------------- culture (per country) and its city drift
  boundaryCulture(id) {
    const C = this._bCult || (this._bCult = new Map());
    if (C.has(id)) return C.get(id);
    const cn = this.countries[id], R = rng(hash3(id, 0xB0C, this.S));
    const T = this.temp(cn.sx, cn.sy, 0.05), M = this.moist(cn.sx, cn.sy);
    const warm = clamp((T - 0.3) / 0.5, 0, 1), wet = clamp((M + 0.1) / 0.3, 0, 1);
    const g = () => Math.exp((R() + R() + R() - 1.5) * 1.7);          // a taste: about 0.1 .. 10
    const t = {};
    for (const k of TRAITS) t[k] = g();
    // climate leanings of the traditions
    t.render *= 0.35 + 1.8 * warm; t.rods *= 0.25 + 2 * warm; t.earth *= 0.2 + 2.2 * warm * (1 - wet);
    t.timber *= 1.8 - 1.4 * warm; t.rural *= 1.3 - 0.5 * warm; t.hedge *= 0.4 + 1.4 * wet * (1 - Math.abs(warm - 0.4));
    t.bamboo *= 0.1 + 3 * warm * wet; t.brick *= 1.3 - 0.6 * warm; t.tin *= 0.4 + 1.2 * warm;
    const enclose = clamp(0.06 + R() * 0.55 + warm * 0.4, 0.05, 0.97);
    const cul = {
      id, T, M, traits: t, enclose,
      sides: clamp(0.25 + enclose * 0.4 + R() * 0.45, 0.15, 0.98),      // fences between neighbours, back gardens
      sec: clamp(R() * 0.65 + warm * 0.3 - 0.05, 0, 1),                 // how much people fortify their plots
      high: clamp(R() * 0.6 + enclose * 0.4, 0, 1),                     // walls tall or low
      coh: 0.3 + R() * 0.6,                                             // how uniform an estate stays
      car: { car_swing2: g(), car_swing1: g(), car_slide: g() * (0.4 + warm), bifold: g() * 0.25, roller: g() * 0.3, car_open: g() * (1.4 - enclose) },
      ped: { ped_swing: g() * 2, opening: g() * (1.3 - enclose), wicket: g() * 0.5, ped_arch: g() * 0.25, lych: g() * 0.08 },
      leaf: { sheet: g() * (0.3 + 1.5 * warm), bars: g(), boards: g() * (1.4 - warm), ornate: g() * 0.6, spear: g() * 0.6 },
    };
    C.set(id, cul);
    return cul;
  }
  boundaryCity(c) {
    const C = this._bCity || (this._bCity = new Map());
    if (C.has(c.id)) return C.get(c.id);
    const base = this.boundaryCulture(c.country), R = rng(hash3(c.id, 0xB1C, this.S));
    const d = () => Math.exp((R() + R() - 1) * 1.1);
    const traits = {}; for (const k of TRAITS) traits[k] = base.traits[k] * d();
    const big = clamp(Math.log10(Math.max(c.pop, 1000)) / 7, 0, 1);
    const cc = { ...base, traits, enclose: clamp(base.enclose + (R() - 0.5) * 0.2, 0.03, 0.98), sec: clamp(base.sec + (R() - 0.5) * 0.2 + big * 0.1, 0, 1),
      car: Object.fromEntries(Object.entries(base.car).map(([k, v]) => [k, v * d()])), ped: Object.fromEntries(Object.entries(base.ped).map(([k, v]) => [k, v * d()])),
      leaf: Object.fromEntries(Object.entries(base.leaf).map(([k, v]) => [k, v * d()])) };
    C.set(c.id, cc);
    return cc;
  }

  // ---------------------------------------------------------------- one boundary style (a variant made concrete)
  _bStyle(v, R, cul, cls, ctx) {
    const pal = PALETTES[v.col], col = pal[Math.floor(R() * pal.length)];
    const hp = cls === 'party' ? 0.25 + 0.5 * cul.high : cls === 'sec' ? 0.75 + 0.25 * R() : 0.15 + 0.45 * cul.high + 0.3 * ctx.sec;
    let h = v.h[0] + (v.h[1] - v.h[0]) * clamp(0.4 * R() + 0.6 * hp, 0, 1);
    if (cls === 'house' && ctx.sec < 0.6) h = Math.min(h, 2.2);
    const layers = [];
    let y = 0, pcol = null;
    if (v.plinth) {
      const pp = PALETTES[v.plinth.col]; pcol = pp[Math.floor(R() * pp.length)];
      const ph = v.plinth.h[0] + (v.plinth.h[1] - v.plinth.h[0]) * R();
      layers.push({ p: v.plinth.p, y0: 0, y1: ph, t: v.plinth.t, sp: 0, col: pcol[1] });
      y = ph;
    }
    const sp = v.sp[0] + (v.sp[1] - v.sp[0]) * R();
    layers.push({ p: v.p, y0: y, y1: Math.max(h, y + 0.3), t: v.t, sp, col: col[1] });
    h = Math.max(h, y + 0.3);
    // toppings: security tops grow with the plot's security, the well-off avoid the crude ones
    const topW = Object.entries(v.tops).map(([k, w]) => {
      const crude = k === 'glass' || k === 'barbed' || k === 'razor', secure = crude || k === 'spikes' || k === 'electric' || k === 'grill';
      return [k, w * (secure ? 0.15 + ctx.sec * 2.4 : 1) * (crude ? 1.4 - ctx.aff : 1) * (cls === 'party' && secure ? 0.3 : 1)];
    });
    const topK = pickW(R, topW) || 'none', top = TOPS[topK];
    let wallTop = h;
    if (top.p !== undefined) {
      const th = top.h[0] + (top.h[1] - top.h[0]) * R();
      const tc = top.col === 'light' ? shade((pcol && !v.t ? pcol : col)[1], 0.18) : top.col === 'same' ? col[1]
        : top.col === 'metal' ? PALETTES.metal[Math.floor(R() * 3)][1] : top.col === 'wire' ? '#8f969b' : top.col === 'glass' ? '#8fb8a6' : col[1];
      const wall = v.t > 0;
      layers.push({ p: top.p, y0: h, y1: h + th, t: wall && top.wide !== undefined ? Math.max(0.05, v.t + top.wide) : 0, sp: top.sp ? top.sp[0] + (top.sp[1] - top.sp[0]) * R() : 0.12, col: tc });
      wallTop = h + th;
    }
    const posts = v.posts ? {
      sp: v.posts.sp[0] + (v.posts.sp[1] - v.posts.sp[0]) * R(), w: v.posts.w, h: (v.posts.bollard ? h + 0.15 : wallTop + 0.04),
      col: v.posts.timber ? PALETTES.timber[Math.floor(R() * 4)][1] : v.posts.bollard ? (R() < 0.5 ? '#2a2c2e' : '#8d8f91') : shade(col[1], -0.15), bollard: !!v.posts.bollard,
    } : null;
    const piers = v.piers && R() < 0.85 ? { sp: v.piers.sp[0] + (v.piers.sp[1] - v.piers.sp[0]) * R(), w: v.piers.w, h: h + (v.piers.k || 0) * 0.15, col: (pcol || col)[1], cap: shade((pcol || col)[1], 0.15) } : null;
    const what = v.plinth ? `${v.name} (${col[0]}, ${pcol[0]} base)` : `${v.name} (${col[0]})`;
    return {
      id: v.id, fam: v.fam, h: r1(wallTop), bodyH: h, layers, posts, piers, bollardsOnly: !!v.bollardsOnly, sec: v.sec,
      t: Math.max(v.t, v.plinth ? v.plinth.t : 0), col: col[1], colName: col[0], pal: v.col,
      name: `${r1(h)} m ${what}${top.name ? ' ' + top.name : ''}`,
    };
  }
  _bPickVariant(R, cul, cls, ctx) {
    const items = [];
    for (const v of VARIANTS) {
      let w = v.use[cls] || 0;
      if (!w) continue;
      w *= cul.traits[v.cult] || 1;
      const [t0, t1, m0, m1] = v.clim, dT = Math.max(t0 - ctx.T, ctx.T - t1, 0), dM = Math.max(m0 - ctx.M, ctx.M - m1, 0);
      w *= Math.exp(-((dT / 0.12) ** 2) - ((dM / 0.06) ** 2));
      w *= Math.exp((ctx.aff - 0.5) * (v.cost - 0.5) * 5) * Math.exp((ctx.sec - 0.5) * (v.sec - 0.5) * 5);
      items.push([v, w]);
    }
    return pickW(R, items);
  }

  // ---------------------------------------------------------------- gates
  _bGate(R, cul, cls, st, kind, ctx, maxW) {
    const sec = ctx.sec, fam = st ? st.fam : 'masonry', tallSolid = st && st.t > 0 && st.h >= 1.6;
    let W;
    if (kind === 'car') W = {
      house: { ...cul.car, car_slide: cul.car.car_slide * (tallSolid ? 2 : 0.6), roller: cul.car.roller * (tallSolid ? 1.5 : 0.2), car_open: cul.car.car_open * (fam === 'hedge' || fam === 'rope' ? 4 : 1) },
      apt: { car_slide: 3, car_swing2: 2, boom: 0.5 + 2 * sec, car_open: 1 - sec * 0.8 },
      ind: { cantilever: 3, car_slide: 2, car_swing2: 1, boom: 0.3 + 2 * sec },
      sec: ctx.type === 'prison' ? { gatehouse: 1 } : ctx.type === 'embassy' || ctx.type === 'ministry' ? { bollards_rise: 2, boom: 1 } : { boom: 2, cantilever: 2, car_swing2: 1 },
      school: { car_swing2: 2, car_slide: 1.5 }, health: { boom: 2.5, car_open: 2 }, civic: { grand: 2, car_open: 2, boom: 0.5 + sec, bollards_rise: sec * (HIGH_SEC[ctx.type] || 0) * 3 },
      park: { car_swing2: 0.4 }, cem: { grand: 2, car_swing2: 2 }, sport: { car_swing2: 2, car_slide: 1 }, vacant: { car_swing2: 1, chain_across: 1 },
      hotel: { boom: 1, grand: 1, car_open: 2 }, farm: { field5: 3 * cul.traits.timber, tubular: 3, cattle_grid: 1.2, car_open: 1.5 },
    }[cls];
    else W = {
      house: { ...cul.ped, wicket: cul.ped.wicket * (tallSolid ? 4 : 0), opening: cul.ped.opening * (fam === 'hedge' || fam === 'timber' || (st && st.h < 1) ? 2 : 0.6), ped_arch: cul.ped.ped_arch * ctx.aff * 2 },
      apt: { ped_swing: 3, turnstile: sec * 1.2, opening: 1.2 - sec }, ind: { ped_swing: 2, turnstile: 0.5 + sec }, sec: { turnstile: 3, ped_swing: 1 },
      school: { ped_double: 2, ped_swing: 2 }, health: { opening: 3, ped_double: 1 }, civic: { opening: 3, ped_double: 1 }, park: { opening: 3, ped_swing: 1.5, kissing: 0.3 },
      cem: { lych: 1, ped_arch: 1, ped_swing: 2 }, sport: { ped_swing: 2, turnstile: 1 }, vacant: { ped_swing: 1 }, hotel: { opening: 3 }, tower: { opening: 1 }, shop: { opening: 1 },
      farm: { kissing: 0.5, ped_swing: 1 },
    }[cls];
    if (!W) return null;
    const id = pickW(R, Object.entries(W).filter(([k]) => GATES[k] && GATES[k].kind === kind));
    if (!id) return null;
    const G = GATES[id];
    let w = G.w[0] + (G.w[1] - G.w[0]) * R();
    if (maxW !== undefined) { if (maxW < G.w[0] * 0.9) return null; w = Math.min(w, maxW); }
    // the leaf: matches the boundary (same) or a material that suits its family and the culture
    let leaf = null;
    if (G.leaves > 0) {
      let lk = G.leaf || pickW(R, Object.entries(LEAF_FOR[fam] || LEAF_FOR.masonry).map(([k, x]) => [k, x * (cul.leaf[k] || 1)]));
      if (id === 'roller') lk = 'shutter';
      if (id === 'wicket') lk = R() < 0.6 ? 'boards' : 'sheet';
      if (lk === 'same' && st) {
        const body = st.layers.find(l => l.t === 0) || st.layers[st.layers.length - 1];
        leaf = { p: body.p, sp: body.sp, col: body.col, name: `matching ${st.colName}` };
      } else {
        const L = LEAVES[lk === 'same' ? 'bars' : lk], pal = PALETTES[L.col];
        const cc = st && st.pal === L.col && R() < 0.6 ? [st.colName, st.col] : pal[Math.floor(R() * pal.length)];   // often painted to match
        leaf = { p: L.p, sp: L.sp, col: cc[1], name: `${cc[0]} ${L.name}` };
      }
    }
    const top = st ? st.bodyH : 1.5;
    let h = id === 'boom' ? 1.0 : id === 'grand' || id === 'gatehouse' ? Math.max(2.4, Math.min(top + 0.6, 4)) : clamp(Math.min(top, kind === 'car' ? 2.4 : 2.1), 0.9, 2.6);
    if (G.extra === 'turnstile') h = 2.3;
    return { id, kind, name: (leaf && leaf.name ? leaf.name + ' ' : '') + G.name, w: r1(w), h: r1(h), leaves: G.leaves, motion: G.motion, frame: G.frame, extra: G.extra || null, solid: !!G.solid, leaf };
  }

  // ---------------------------------------------------------------- map: block coordinates -> world
  // inside the block it is the buildings' frame; within 6 m of a street it blends onto the (curved) kerb line
  boundaryMap(c, blk) {
    const f = this.frame(c, blk), B = blk.B, p = [0, 0], q = [0, 0], e = [0, 0], LAM = 6;
    return (u, v, out = [0, 0]) => {
      this.rigid(f, u, v, p);
      if (!c.warpA) { out[0] = p[0]; out[1] = p[1]; return out; }
      this.toLocal(c, p[0], p[1], q);
      let dx = 0, dy = 0;
      const d0 = v - B[1], d2 = B[3] - v, d3 = u - B[0], d1 = B[2] - u;
      if (d0 < LAM) { this.rigid(f, u, B[1], e); this.toLocal(c, e[0], e[1], e); dy += (B[1] - e[1]) * (1 - Math.max(0, d0) / LAM) ** 2; }
      if (d2 < LAM) { this.rigid(f, u, B[3], e); this.toLocal(c, e[0], e[1], e); dy += (B[3] - e[1]) * (1 - Math.max(0, d2) / LAM) ** 2; }
      if (d3 < LAM) { this.rigid(f, B[0], v, e); this.toLocal(c, e[0], e[1], e); dx += (B[0] - e[0]) * (1 - Math.max(0, d3) / LAM) ** 2; }
      if (d1 < LAM) { this.rigid(f, B[2], v, e); this.toLocal(c, e[0], e[1], e); dx += (B[2] - e[0]) * (1 - Math.max(0, d1) / LAM) ** 2; }
      return this.toWorld(c, q[0] + dx, q[1] + dy, out);
    };
  }

  // ---------------------------------------------------------------- the plots of a block and their boundaries
  // { plots: [{ rect, cls, bi, front, enclosed, frontSt, sideSt, gates }], segs: [{ a, b, st, plot, street, gates: [{ s0, s1, g }] }] }
  boundaries(c, blk) {
    const M = this._bndMap || (this._bndMap = new WeakMap());
    if (M.has(blk)) return M.get(blk);
    const bl = this.buildings(c, blk), lots = this.plotLots(blk), B = blk.B, t = blk.type;
    const cul = this.boundaryCity(c), f = this.frame(c, blk);
    const T = this.temp(f.ox, f.oy, 0.05), Mo = this.moist(f.ox, f.oy);
    const lc = [(B[0] + B[2]) / 2, (B[1] + B[3]) / 2];
    const affBase = clamp(0.5 + 0.42 * noise2(lc[0] / 800 + 0.37, lc[1] / 800 + 0.11, c.ns + 404) + (t === 'suburb' && blk.dens < 0.3 ? 0.12 : 0) + (blk.dens > 0.75 ? -0.06 : 0), 0, 1);
    // the plots: recorded lots (rows of homes, industrial works) or the whole block
    let plots;
    if (lots) plots = lots.map(L => {
      const b = L.bi >= 0 ? bl[L.bi] : null, use = b ? b[5] : -1;
      const cls = !b ? (t === 'industrial' ? 'ind' : 'vacant') : use === U.HOUSE ? 'house' : use === U.APT ? 'apt' : use === U.WAREHOUSE || use === U.FACTORY ? 'ind'
        : t === 'downtown' ? 'tower' : 'shop';
      return { rect: L.rect, front: L.front, row: L.row, bi: L.bi, cls };
    });
    else plots = [{ rect: B.slice(), front: blk.front, row: 0, bi: bl.length ? 0 : -1, cls: TYPE_CLS[t] || 'none', whole: true }];
    // the estate: one developer's choice per row of plots
    const estate = {};
    const P_ENCL = {
      house: cul.enclose, apt: 0.25 + cul.enclose * 0.6 + cul.sec * 0.15, shop: 0.05 + cul.sec * 0.2, tower: 0.12 + cul.sec * 0.3, ind: 0.72 + cul.sec * 0.25,
      sec: 0.98, school: 0.8 + 0.15 * cul.sec, health: 0.45 + 0.35 * cul.sec, civic: 0.3 + 0.4 * cul.sec, park: 0.3 + 0.45 * cul.enclose, cem: 0.93,
      sport: 0.75, vacant: 0.2 + 0.4 * cul.sec, hotel: 0.3 + 0.4 * cul.sec, none: 0,
    };
    plots.forEach((pl, k) => {
      const R = rng(hash3(blk.seed, k, 0xB07));        // the plot's child seed
      const cls = pl.cls;
      const ctx = { T, M: Mo, aff: clamp(affBase + (R() - 0.5) * 0.25, 0, 1), sec: clamp(cul.sec + (R() - 0.5) * 0.3 + (HIGH_SEC[t] || 0) * 0.6, 0, 1), type: t };
      pl.aff = ctx.aff; pl.sec = ctx.sec;
      let es = null;
      if (lots && (cls === 'house' || cls === 'apt')) {
        const key = pl.row + ':' + cls;
        if (!estate[key]) {
          const ER = rng(hash3(blk.seed, pl.row * 7 + (cls === 'apt' ? 3 : 0), 0xE57));
          const ev = { enclosed: ER() < P_ENCL[cls], sided: ER() < cul.sides };
          const ectx = { ...ctx, aff: affBase, sec: cul.sec };
          const fv = this._bPickVariant(ER, cul, cls, ectx), sv = this._bPickVariant(ER, cul, 'party', ectx);
          ev.frontSt = fv ? this._bStyle(fv, ER, cul, cls, ectx) : null; ev.sideSt = sv ? this._bStyle(sv, ER, cul, 'party', ectx) : null;
          estate[key] = ev;
        }
        if (R() < cul.coh) es = estate[key];
      }
      const rEnc = R(), rSide = R();
      pl.enclosed = es ? es.enclosed : rEnc < (P_ENCL[cls] || 0);
      const sided = cls === 'house' ? (es ? es.sided : rSide < cul.sides) : cls === 'apt' ? rSide < cul.sides * 0.7 : pl.enclosed && !pl.whole && cls !== 'shop' && cls !== 'tower';
      if (pl.enclosed) {
        if (es && es.frontSt && R() < 0.85) pl.frontSt = es.frontSt;
        else { const v = this._bPickVariant(R, cul, cls, ctx); pl.frontSt = v ? this._bStyle(v, R, cul, cls, ctx) : null; }
      } else pl.frontSt = null;
      if (sided && !pl.whole) {
        if (es && es.sideSt && R() < 0.8) pl.sideSt = es.sideSt;
        else if (pl.frontSt && pl.frontSt.t > 0 && R() < 0.55) pl.sideSt = pl.frontSt;   // the same wall all round
        else { const v = this._bPickVariant(R, cul, 'party', ctx); pl.sideSt = v ? this._bStyle(v, R, cul, 'party', ctx) : null; }
      } else pl.sideSt = pl.whole ? pl.frontSt : null;
      pl.R = R; pl.ctx = ctx;
    });

    // edges: 0 = v0 side (y0), 1 = u1 side (x1), 2 = v1 side (y1), 3 = u0 side (x0) — the same numbering as building fronts
    const onStreet = (r, s) => s === 0 ? Math.abs(r[1] - B[1]) < 0.5 : s === 1 ? Math.abs(r[2] - B[2]) < 0.5 : s === 2 ? Math.abs(r[3] - B[3]) < 0.5 : Math.abs(r[0] - B[0]) < 0.5;
    const edgeOf = (r, s) => s === 0 ? [r[0], r[1], r[2], r[1]] : s === 1 ? [r[2], r[1], r[2], r[3]] : s === 2 ? [r[2], r[3], r[0], r[3]] : [r[0], r[3], r[0], r[1]];
    const segs = [], party = new Map();
    plots.forEach((pl, k) => {
      const r = pl.rect, b = pl.bi >= 0 ? bl[pl.bi] : null;
      // with an open front, back-garden fences start at the building's front line
      const trim = !pl.frontSt && pl.sideSt && b ? (pl.front === 0 ? ['v', b[1]] : pl.front === 2 ? ['v', b[3]] : pl.front === 1 ? ['u', b[2]] : ['u', b[0]]) : null;
      for (let s = 0; s < 4; s++) {
        const street = onStreet(r, s), isFront = s === pl.front || (pl.whole && street);
        let st = isFront ? pl.frontSt : street ? (pl.frontSt && pl.frontSt.t > 0 && pl.R() < 0.7 ? pl.frontSt : pl.sideSt) : pl.sideSt;
        if (!st || (isFront && !pl.enclosed)) continue;
        let [ax, ay, bx, by] = edgeOf(r, s);
        if (trim && !isFront && s !== (pl.front + 2) % 4) {
          // the side edges: cut back to the building line (behind the building)
          const [ax2, ay2, bx2, by2] = [ax, ay, bx, by];
          if (trim[0] === 'v') { const lo = pl.front === 0, cut = trim[1]; if (lo) { ay = Math.max(ay2, cut); by = Math.max(by2, cut); } else { ay = Math.min(ay2, cut); by = Math.min(by2, cut); } }
          else { const lo = pl.front === 3, cut = trim[1]; if (lo) { ax = Math.max(ax2, cut); bx = Math.max(bx2, cut); } else { ax = Math.min(ax2, cut); bx = Math.min(bx2, cut); } }
          if (Math.hypot(bx - ax, by - ay) < 1) continue;
        }
        if (street) segs.push({ a: [ax, ay], b: [bx, by], st, plot: k, street: true, front: isFront, side: s, gates: [] });
        else {
          // shared with a neighbour: collected per line, resolved below so only one boundary stands there
          const hor = Math.abs(ay - by) < 1e-6, key = (hor ? 'h' : 'v') + Math.round((hor ? ay : ax) * 100);
          const s0 = hor ? Math.min(ax, bx) : Math.min(ay, by), s1 = hor ? Math.max(ax, bx) : Math.max(ay, by);
          if (!party.has(key)) party.set(key, { hor, c: hor ? ay : ax, items: [] });
          party.get(key).items.push({ s0, s1, st, k, rank: st.sec * 10 + st.h - k * 1e-6 });
        }
      }
    });
    for (const { hor, c: cc, items } of party.values()) {
      const cuts = [...new Set(items.flatMap(it => [it.s0, it.s1]))].sort((a, b) => a - b);
      let run = null;
      const flush = () => { if (run && run.s1 - run.s0 > 0.5) segs.push({ a: hor ? [run.s0, cc] : [cc, run.s0], b: hor ? [run.s1, cc] : [cc, run.s1], st: run.it.st, plot: run.it.k, street: false, front: false, gates: [] }); run = null; };
      for (let q = 0; q + 1 < cuts.length; q++) {
        const m = (cuts[q] + cuts[q + 1]) / 2;
        let best = null; for (const it of items) if (it.s0 <= m && it.s1 >= m && (!best || it.rank > best.rank)) best = it;
        if (run && best && run.it === best && Math.abs(run.s1 - cuts[q]) < 1e-6) run.s1 = cuts[q + 1];
        else { flush(); if (best) run = { s0: cuts[q], s1: cuts[q + 1], it: best }; }
      }
      flush();
    }

    // gates on the front of every enclosed plot
    const segLen = s => Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]);
    const along = (s, u, v) => { const L = segLen(s); return ((u - s.a[0]) * (s.b[0] - s.a[0]) + (v - s.a[1]) * (s.b[1] - s.a[1])) / (L || 1); };
    const addGate = (s, centre, g) => {
      const L = segLen(s), w = Math.min(g.w, L - 0.6);
      if (w < 0.7) return false;
      const s0 = clamp(centre - w / 2, 0.3, L - 0.3 - w), s1 = s0 + w;
      if (s.gates.some(q => s0 < q.s1 + 0.4 && q.s0 < s1 + 0.4)) return false;
      s.gates.push({ s0, s1, g: { ...g, w: r1(w) } });
      return true;
    };
    plots.forEach((pl, k) => {
      pl.gates = [];
      if (!pl.enclosed || !pl.frontSt || pl.frontSt.bollardsOnly) return;
      const fronts = segs.filter(s => s.plot === k && s.front);
      if (!fronts.length) return;
      const R = pl.R, b = pl.bi >= 0 ? bl[pl.bi] : null, cls = pl.cls;
      if (!pl.whole) {
        const s = fronts.find(q => q.street) || fronts[0], L = segLen(s);
        // the building's extent along the front edge
        let e0 = L * 0.35, e1 = L * 0.65;
        if (b) { const xs = [along(s, b[0], b[1]), along(s, b[2], b[3]), along(s, b[0], b[3]), along(s, b[2], b[1])]; e0 = Math.max(0, Math.min(...xs)); e1 = Math.min(L, Math.max(...xs)); }
        const gapA = e0, gapB = L - e1, wide = gapA > gapB ? [0, e0] : [e1, L];
        // a car gate where there is room for a driveway beside the building
        if (wide[1] - wide[0] > 3.2 && (cls === 'house' || cls === 'apt' || cls === 'ind' || cls === 'vacant')) {
          const g = this._bGate(R, cul, cls, pl.frontSt, 'car', pl.ctx, wide[1] - wide[0] - 0.6);
          if (g && addGate(s, (wide[0] + wide[1]) / 2, g)) pl.gates.push(g);
        }
        const g = this._bGate(R, this.boundaryCity(c), cls, pl.frontSt, 'ped', pl.ctx);
        if (g && (addGate(s, (e0 + e1) / 2, g) || addGate(s, gapA > gapB ? e0 / 2 : (e1 + L) / 2, g))) pl.gates.push(g);
        return;
      }
      // a whole-block plot: the main gate in the middle of its front, a side gate beside it, perhaps a service gate
      const s = fronts.filter(q => q.side === pl.front).sort((a, b) => segLen(b) - segLen(a))[0] || fronts[0];
      const L = segLen(s), cul2 = this.boundaryCity(c);
      const car = this._bGate(R, cul2, cls, pl.frontSt, 'car', pl.ctx);
      let mid = L / 2;
      if (car && addGate(s, mid, car)) { pl.gates.push(car); mid = mid + car.w / 2 + 2.2; }
      const ped = this._bGate(R, cul2, cls, pl.frontSt, 'ped', pl.ctx);
      if (ped && addGate(s, car ? mid + ped.w / 2 : mid, ped)) pl.gates.push(ped);
      // parks and public grounds have openings on every side; big compounds a service gate
      const others = fronts.filter(q => q !== s && segLen(q) > 25);
      if (cls === 'park' || cls === 'cem' || cls === 'civic' || cls === 'health') for (const q of others) { const g = this._bGate(R, cul2, cls, pl.frontSt, 'ped', pl.ctx); if (g && R() < 0.75 && addGate(q, segLen(q) / 2, g)) pl.gates.push(g); }
      else if (others.length && L > 60 && R() < 0.5) { const q = others[Math.floor(R() * others.length)], g = this._bGate(R, cul2, cls, pl.frontSt, 'car', pl.ctx); if (g && addGate(q, segLen(q) / 2, g)) pl.gates.push(g); }
    });

    // leave out what would run through a building (its wall is the boundary there)
    const map = this.boundaryMap(c, blk), q = [0, 0];
    const quads = bl.map(b => {
      const P = [[b[0] - 0.3, b[1] - 0.3], [b[2] + 0.3, b[1] - 0.3], [b[2] + 0.3, b[3] + 0.3], [b[0] - 0.3, b[3] + 0.3]];
      return { r: [b[0] - 0.3, b[1] - 0.3, b[2] + 0.3, b[3] + 0.3], P };
    });
    const inBld = (u, v) => quads.some(Q => u > Q.r[0] && u < Q.r[2] && v > Q.r[1] && v < Q.r[3]);
    // near a street the fence is bent onto the kerb, the building is not: test in world space there
    const bldW = bl.map(b => { const W = [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]].map(([u, v]) => { this.rigid(f, u, v, q); return [q[0], q[1]]; }); return W; });
    const inside = (P, x, y) => { let inn = false; for (let i = 0, j = 3; i < 4; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inn = !inn; } return inn; };
    const out = [];
    for (const s of segs) {
      const L = segLen(s), n = Math.max(1, Math.ceil(L / 0.5));
      let start = null;
      const keep = [];
      for (let i = 0; i <= n; i++) {
        const tt = i / n, u = s.a[0] + (s.b[0] - s.a[0]) * tt, v = s.a[1] + (s.b[1] - s.a[1]) * tt;
        let hit = inBld(u, v);
        if (!hit && s.street && c.warpA) { map(u, v, q); hit = bldW.some(P => inside(P, q[0], q[1])); }
        if (!hit && start === null) start = tt;
        if ((hit || i === n) && start !== null) { const end = hit ? (i - 1) / n : tt; if ((end - start) * L > 0.6) keep.push([start, end]); start = null; }
      }
      for (const [t0, t1] of keep) {
        const a = [s.a[0] + (s.b[0] - s.a[0]) * t0, s.a[1] + (s.b[1] - s.a[1]) * t0], b = [s.a[0] + (s.b[0] - s.a[0]) * t1, s.a[1] + (s.b[1] - s.a[1]) * t1];
        const off = t0 * L, len = (t1 - t0) * L;
        out.push({ ...s, a, b, gates: s.gates.filter(g => g.s0 >= off - 1e-6 && g.s1 <= off + len + 1e-6).map(g => ({ ...g, s0: g.s0 - off, s1: g.s1 - off })) });
      }
    }
    for (const pl of plots) { delete pl.R; delete pl.ctx; }
    const res = { plots, segs: out };
    M.set(blk, res);
    return res;
  }

  // what bounds the plot of building bi (for the inspector): null when the plot is open
  plotBoundary(c, blk, bi) {
    const { plots, segs } = this.boundaries(c, blk);
    const k = plots.findIndex(p => p.bi === bi || (p.whole && bi >= 0));
    if (k < 0) return null;
    const pl = plots[k], mine = segs.filter(s => s.plot === k);
    const sides = [...new Set(mine.filter(s => !s.front).map(s => s.st))].filter(st => st !== pl.frontSt);
    // a neighbour's fence on a shared line also bounds this plot
    return {
      enclosed: pl.enclosed && !!pl.frontSt, front: pl.enclosed && pl.frontSt ? pl.frontSt.name : null,
      sides: sides.length ? sides.map(s => s.name) : pl.sideSt && pl.sideSt !== pl.frontSt ? [pl.sideSt.name] : [],
      gates: pl.gates.map(g => `${g.name}, ${g.w} m wide`), cls: pl.cls,
    };
  }

  // a farmstead's yard boundary, in the farm's own frame (u along fm.ang, v across)
  farmBoundary(fm) {
    const C = this._bFarm || (this._bFarm = new Map());
    if (C.has(fm.seed)) return C.get(fm.seed);
    if (C.size > 4000) C.clear();
    const L = this.farmLayout(fm), yd = L.yard, ext = [yd[0], yd[1], yd[2], yd[3]];
    for (const B of L.B) { ext[0] = Math.min(ext[0], B[0]); ext[1] = Math.min(ext[1], B[1]); ext[2] = Math.max(ext[2], B[2]); ext[3] = Math.max(ext[3], B[3]); }
    for (const [u, v, r] of L.silos) { ext[0] = Math.min(ext[0], u - r); ext[1] = Math.min(ext[1], v - r); ext[2] = Math.max(ext[2], u + r); ext[3] = Math.max(ext[3], v + r); }
    const rect = [ext[0] - 1.5, ext[1] - 1.5, ext[2] + 1.5, ext[3] + 1.5];
    const cul = this.boundaryCulture(this.countryAt(fm.x, fm.y)), R = rng(hash3(fm.seed, 0xFA, 0xB07));
    const ctx = { T: fm.T, M: this.moist(fm.x, fm.y), aff: 0.3 + R() * 0.4, sec: cul.sec * 0.6, type: 'farm' };
    let res = { rect, st: null, segs: [], gates: [] };
    if (R() < 0.8) {
      const v = this._bPickVariant(R, cul, 'farm', ctx), st = v ? this._bStyle(v, R, cul, 'farm', ctx) : null;
      if (st) {
        const E = [[rect[0], rect[1], rect[2], rect[1]], [rect[2], rect[1], rect[2], rect[3]], [rect[2], rect[3], rect[0], rect[3]], [rect[0], rect[3], rect[0], rect[1]]];
        const segs = E.map(([ax, ay, bx, by], k) => ({ a: [ax, ay], b: [bx, by], st, plot: 0, street: true, front: false, side: k, gates: [] }));
        // the gate where the farm track leaves the yard
        const tr = this.farmTrack(fm);
        let side = 2, at = 0.5;
        if (tr) {
          const dx = tr[2] - tr[0], dy = tr[3] - tr[1], du = dx * fm.ca + dy * fm.sa, dv = -dx * fm.sa + dy * fm.ca;
          if (Math.abs(du) > 1e-6 || Math.abs(dv) > 1e-6) {
            // first edge the ray from the farm's origin crosses
            let best = 1e9;
            for (let k = 0; k < 4; k++) {
              const [ax, ay, bx, by] = E[k], ex = bx - ax, ey = by - ay, den = du * ey - dv * ex;
              if (Math.abs(den) < 1e-9) continue;
              const tt = (ax * ey - ay * ex) / den, s = (ax * dv - ay * du) / den;
              if (tt > 0 && s >= 0 && s <= 1 && tt < best) { best = tt; side = k; at = s; }
            }
          }
        }
        const s = segs[side], Ls = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]);
        const g = this._bGate(R, cul, 'farm', st, 'car', ctx);
        if (g) { const w = Math.min(g.w, Ls - 1), s0 = clamp(at * Ls - w / 2, 0.5, Ls - 0.5 - w); s.gates.push({ s0, s1: s0 + w, g: { ...g, w: r1(w) } }); res.gates.push(g); }
        res = { rect, st, segs, gates: res.gates };
      }
    }
    C.set(fm.seed, res);
    return res;
  }
}
