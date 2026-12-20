// City blocks: what fills each street-grid cell.
// Mixed into World (see ../World.js): `this` is the World instance.

import { ART, STR } from '../config.js';
import { FAC } from '../catalog/buildings.js';
import { hash3, rng } from '../util/hash.js';

export class CityBlocksMixin {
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
}
