// City blocks: what fills each street-grid cell.
// Mixed into World (see ../World.js): `this` is the World instance.

import { STR } from '../config.js';
import { FAC } from '../catalog/buildings.js';
import { QUARTERS } from '../catalog/settlements.js';
import { hash3, rnd3, rng } from '../util/hash.js';
import { noise2 } from '../util/noise.js';

// the forms a block of each type can be built in (see buildings() in city-buildings.js)
const FORMS = {
  suburb: ['detached', 'semi', 'terrace', 'villa', 'bungalow', 'cottage', 'mixed'],
  res: ['rows', 'perimeter', 'slabs', 'towers', 'courts', 'shophouse'],
  downtown: ['rows', 'towers', 'perimeter'],
  offices: ['park', 'block', 'tower'],
};

export class CityBlocksMixin {
  // a city's taste in building forms: the country's tradition, drifted per city, with one or two favourite forms,
  // so one city is all terraces and courtyard blocks, the next detached houses and towers
  cityTaste(c) {
    if (c._taste) return c._taste;
    const T = {};
    const rc = rng(hash3(c.country, 0x7a57e, this.S)), rt = rng(hash3(c.ns, 0x7a57f, this.S));
    for (const t in FORMS) {
      const w = FORMS[t].map(() => 0.15 + 0.55 * rc() + 0.45 * rt());
      w[Math.floor(rc() * w.length)] *= 3;                 // the national favourite
      if (rt() < 0.6) w[Math.floor(rt() * w.length)] *= 2; // and the city's own
      T[t] = w;
    }
    return (c._taste = T);
  }
  // the form a block is built in: one per neighbourhood (a wobbly ≈ 380 m patch), an odd block out here and there
  blockForm(c, t, q, lx, ly, dens) {
    const F = FORMS[t];
    if (!F) return null;
    const T = this.cityTaste(c)[t], qt = q.type, P = c.pop;
    const nx = Math.floor((lx + noise2(lx / 500, ly / 500, c.ns + 71) * 130) / 380), ny = Math.floor((ly + noise2(lx / 500 + 9.1, ly / 500, c.ns + 72) * 130) / 380);
    let h = rnd3(nx, ny, c.ns + 0x5f0 + F.length);
    const hx = Math.round(lx), hy = Math.round(ly);
    if (rnd3(hx, hy, c.ns + 0x5f1) < 0.12) h = rnd3(hx, hy, c.ns + 0x5f2);
    const ok = {
      terrace: P >= 5000, mixed: P >= 20000, villa: dens < 0.45 ? 1.6 : 0.4,
      perimeter: (dens > 0.45 ? 1 : 0.3) * (qt === 'oldtown' ? 3 : 1), slabs: P >= 50000 && qt !== 'oldtown' ? 1 : 0,
      towers: t === 'res' ? (P >= 250000 && qt !== 'oldtown' && dens > 0.45 ? (qt === 'waterfront' ? 2.5 : 1) : 0) : t === 'downtown' ? (P >= 200000 ? 1 + (qt === 'financial' ? 2 : 0) : 0.15) : 1,
      shophouse: qt === 'oldtown' || qt === 'commercial' ? 2.2 : 1, courts: qt === 'university' ? 2 : 1,
      park: qt === 'suburban' || qt === 'industrial' || qt === 'transport' || qt === 'fringe' ? 2.5 : 0.8,
      block: qt === 'downtown' || qt === 'commercial' || qt === 'government' ? 2 : 0.8,
      tower: P >= 250000 ? (qt === 'financial' ? 4 : qt === 'downtown' ? 2 : 0.6) : 0,
    };
    const w = F.map((f, k) => T[k] * (ok[f] === undefined ? 1 : +ok[f]));
    let tot = 0; for (const v of w) tot += v;
    let acc = 0, x = h * tot;
    for (let k = 0; k < F.length; k++) { acc += w[k]; if (x < acc) return F[k]; }
    return F[0];
  }
  // Marketplaces and car parks that fill a whole block are the exception: most towns have none, a few have one or two quarters with
  // some. A country may be fond of markets, a sprawling town needs more parking. Returns the share of the quarter's usual number.
  blockShare(c, q, t) {
    const C = c._share || (c._share = new Map()), key = t + q.id; let v = C.get(key); if (v !== undefined) return v;
    const k = t === 'market' ? 1 : 2, home = t === 'market' ? /^(oldtown|commercial)$/.test(q.type) : /^(transport|commercial|healthcare)$/.test(q.type);
    const town = t === 'market' ? this.marketTown(c) : c.pop >= 50000 && rnd3(k, 1, c.ns + 0x9a4) < (c.sprawl > 1.05 ? 0.3 : 0.12);
    v = town && rnd3(k, q.id + 2, c.ns + 0x9a4) < (home ? 0.5 : 0.08) ? 0.5 : 0; C.set(key, v); return v;
  }
  // does a town have a market of its own? More often where the farms around bring their goods, and in countries that love markets
  marketTown(c) {
    const fond = rnd3(c.country, 5, this.S + 0x9a4) < 0.35 ? 0.35 : 0.1;
    return rnd3(1, 1, c.ns + 0x9a4) < fond * (c.role === 'market' || c.role === 'agricultural' ? 1.3 : 0.7);
  }
  // what an ordinary block becomes: rr is its random number, big = room for a school or a hospital
  blockType(c, cell, q, dens, big, rr) {
    const Q = QUARTERS[q.type];
    let acc = 0;
    // the quarter's own kind of block; small towns build houses, not flats, outside their centre
    // (flats need a dense, big city; in a market town the centre is shops with flats over them)
    const resCut = c.pop >= 2e6 ? 0.45 : c.pop >= 3e5 ? 0.55 : c.pop >= 20000 ? 0.62 : 0.75;
    let type = Q.base;
    if (type === 'res' && dens < resCut && q.type !== 'oldtown') type = 'suburb';
    if (type === 'downtown' && ((dens < 0.25 && !cell.core) || (c.pop < 30000 && rr > 0.7))) type = c.pop < 20000 && dens < 0.25 ? 'suburb' : 'res';
    for (const t in Q.blocks) {
      let pr = Q.blocks[t];
      if ((t === 'school' || t === 'hospital') && !big) pr = 0;
      if (t === 'market' || t === 'parking') pr *= this.blockShare(c, q, t);
      if (t === 'offices' && c.pop < 15000) pr *= 0.15;      // small towns have a few offices, not office parks
      acc += pr;
      if (rr < acc) { type = t; break; }
    }
    if (type === 'res' && dens < resCut && q.type !== 'oldtown') type = 'suburb';
    return type;
  }
  blocks(c, cell) {
    if (cell.blocks) return cell.blocks;
    const mode = this.streetMode(c, cell);
    if (mode) return this.netBlocks(c, cell, mode);      // an irregular street plan (city-streets.js)
    const { i: ci, j: cj } = cell, ix0 = cell.x0 + this.gridHalf(c, true, ci, cj), iy0 = cell.y0 + this.gridHalf(c, false, cj, ci), ix1 = cell.x1 - this.gridHalf(c, true, ci + 1, cj), iy1 = cell.y1 - this.gridHalf(c, false, cj + 1, ci);
    const r = rng(hash3(cell.i, cell.j, c.ns + 31));
    const leaves = [];
    let stLeaf = null;
    if (cell.kind !== 'urban') leaves.push([ix0, iy0, ix1, iy1]);
    else {
      const Qd = QUARTERS[cell.q.type];
      const min = c.minBlock * (cell.core ? 0.8 : cell.dens < 0.3 ? 1.7 : cell.dens < 0.5 ? 1.25 : 1) * (Qd.small || 1) * (Qd.big || 1);
      // a block is two rows of plots back to back: realistic plots are 30–60 m deep, so a residential block is at most
      // ≈ 110–150 m across (it may be long); works, campuses and farms get bigger blocks
      const deep = Qd.big ? min * 1.7 : Math.min(min * 1.7, cell.core ? 150 : 125), long = Math.max(deep, min * 1.7, 260);
      const split = (x0, y0, x1, y1, d) => {
        const w = x1 - x0, h = y1 - y0;
        if ((Math.min(w, h) < deep && Math.max(w, h) < long) || d > 8) { leaves.push([x0, y0, x1, y1]); return; }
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
    // homes on land that was cut large (works, farms): streets divide it into blocks two rows of plots deep
    const homes = (L, lr) => {
      const w = L[2] - L[0], h = L[3] - L[1], lo = Math.min(w, h), hi = Math.max(w, h);
      if (lo <= 140 && hi <= 300) return [L];
      const wide = lo > 140 ? (hi > 300 && hi > lo * 1.8 ? w > h : w <= h) : w > h, len = wide ? w : h;       // across the short side first, so the pieces are long
      const m = (wide ? L[0] : L[1]) + len * (0.42 + lr() * 0.16);
      const [a, b] = wide ? [[L[0], L[1], m, L[3]], [m, L[1], L[2], L[3]]] : [[L[0], L[1], L[2], m], [L[0], m, L[2], L[3]]];
      return [...homes(a, lr), ...homes(b, lr)];
    };
    const place = (L, k, part) => {
      const cx = (L[0] + L[2]) / 2, cy = (L[1] + L[3]) / 2;
      const rr = part ? part.rr : r();
      const isPlan = k === planLeaf || extra.has(k);
      if (!viable(L, isPlan)) return;
      // what the block becomes depends on its quarter: offices downtown, works in the industrial zone, houses in the suburbs...
      const q = this.quarterAt(c, cx, cy), Q = QUARTERS[q.type];
      const dens = this.density(c, cx, cy) + Q.dens;
      const w = L[2] - L[0], h = L[3] - L[1], big = w > 70 && h > 70;
      let type;
      if (cell.kind !== 'urban') type = cell.kind;
      else if (isPlan) type = extra.has(k) ? extra.get(k) : cell.plan;
      else {
        type = part ? part.type : this.blockType(c, cell, q, dens, big, rr);
        if (!part && (type === 'suburb' || type === 'res') && (Math.min(w, h) > 150 || Math.max(w, h) > 330)) {
          const lr = rng(hash3(Math.round(cx), Math.round(cy), c.ns + 0x40e));
          for (const H of homes(L, lr)) { const x = lr(); place(H, k, { rr: x, type: x < 0.07 ? 'park' : type }); }
          return;
        }
      }
      const tch = (a, b) => Math.abs(a - b) < 0.01;
      const pad = [tch(L[0], ix0) ? cell.x0 : L[0], tch(L[1], iy0) ? cell.y0 : L[1], tch(L[2], ix1) ? cell.x1 : L[2], tch(L[3], iy1) ? cell.y1 : L[3]];
      // front of the block = a side that touches an arterial (else the long side)
      let front = pad[1] !== L[1] ? 0 : pad[2] !== L[2] ? 1 : pad[3] !== L[3] ? 2 : pad[0] !== L[0] ? 3 : (w > h ? 0 : 3);
      if (stLeaf && stLeaf.k === k) front = stLeaf.front;          // the station faces the avenue along its long side
      out.push({
        L, pad, type, dens, front, cell, q, form: this.blockForm(c, type, q, cx, cy, dens), seed: hash3(Math.round(cx), Math.round(cy), c.ns),
        central: cell.i === 0 && cell.j === 0 && isPlan, planned: isPlan || !!(FAC[cell.kind] && FAC[cell.kind].big),
        B: [L[0] + (tch(L[0], ix0) ? STR : this.sideHalf(c, true, L[0], cell)), L[1] + (tch(L[1], iy0) ? STR : this.sideHalf(c, false, L[1], cell)), L[2] - (tch(L[2], ix1) ? STR : this.sideHalf(c, true, L[2], cell)), L[3] - (tch(L[3], iy1) ? STR : this.sideHalf(c, false, L[3], cell))],
        bld: null, trees: null, name: null, frame: null, extra: null,
      });
    };
    leaves.forEach((L, k) => place(L, k, null));
    cell.blocks = out;
    return out;
  }
}
