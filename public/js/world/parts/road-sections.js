// Which cross-section every road and street has: widths, lanes, dividers, parking (../catalog/roads.js), and the street lines of a city cell.
// Mixed into World (see ../World.js): `this` is the World instance. Everything that draws or measures a road asks here, so the
// 3D view, the map, the lamps, the props and the information cards agree.

import { STANDARDS, STANDARD_KEYS, countryRoad, mainStreet, oldRoad, sideStreet } from '../catalog/roads.js';
import { hash3, rnd3 } from '../util/hash.js';

const GRID_PAVE = 2.5, STR_PAVE = 4;        // blocks of the rectangular grid: their own pavement, and STR less that pavement

export class RoadSectionsMixin {
  // the road standard a country builds by
  roadStandard(id) { return STANDARD_KEYS[hash3(id | 0, 0x70ad, this.S) % STANDARD_KEYS.length]; }

  // ---------------------------------------------------------------- between towns
  roadSection(r) {
    const C = this._roadSec || (this._roadSec = new WeakMap()); let s = C.get(r); if (s) return s;
    const P = r.pts, m = Math.floor(P.length / 4) * 2;
    s = countryRoad(this.roadStandard(Math.max(0, this.countryAt(P[m], P[m + 1]))), r.cls, this._roadPull(r), rnd3(Math.round(P[0]), Math.round(P[1]), 0x21d));
    C.set(r, s); return s;
  }
  // how much traffic a road draws, as the size of two equal towns that would draw as much. An airport or a district counts as a twentieth of its town
  _roadPull(r) { const a = r.a.pop, b = r.b.pop; return a && b ? Math.sqrt(a * b) : (a || b || 0) / 20; }
  roadHalf(r) { return this.roadSection(r).hw; }

  // ---------------------------------------------------------------- in towns
  // main road: vertical / horizontal line number `line` of the net, beside cell number `along`. Every third line is a high road with
  // one cross-section along its whole length, the others change from stretch to stretch
  mainSection(c, vertical, line, along) {
    const id = line * 2 + (vertical ? 1 : 0), third = line % 3 === 0, stretch = third ? 0 : Math.floor(along / 2), C = this._mainSec || (this._mainSec = new WeakMap());
    let M = C.get(c); if (!M) C.set(c, M = new Map());
    const key = id * 65536 + stretch; let s = M.get(key); if (s) return s;
    const std = this.roadStandard(c.country), h = rnd3(id, stretch, c.ns + 0x3a1), g = rnd3(id, 0, c.ns + 0x3a2), f = c.form, old = f === 'organic';
    const tier = Math.max(0, (c.pop >= 1e6 ? 3 : c.pop >= 150000 ? 2 : c.pop >= 20000 ? 1 : 0) - (old ? 1 : 0));
    s = f === 'radial' && line === 0 ? mainStreet(std, 'boulevard', tier, g) : third ? mainStreet(std, 'high', tier, g) : h < (old ? 0.3 : 0.4) ? mainStreet(std, 'mid', tier, h / 0.4)
      : old ? oldRoad(std, (h - 0.3) / 0.7) : mainStreet(std, 'low', tier, (h - 0.4) / 0.6);
    M.set(key, s); return s;
  }
  // half the width of a main road from its middle to the land beside it, pavement included
  mainHalf(c, vertical, line, along) { return this.mainSection(c, vertical, line, along).half; }
  // how far from the middle of a main road the blocks of the rectangular grid begin (they carry their own pavement)
  gridHalf(c, vertical, line, along) { return this.mainSection(c, vertical, line, along).car - STR_PAVE; }
  // the main roads round a cell: beside x0, x1, y0, y1
  cellMains(c, cl) { return [this.mainSection(c, true, cl.i, cl.j), this.mainSection(c, true, cl.i + 1, cl.j), this.mainSection(c, false, cl.j, cl.i), this.mainSection(c, false, cl.j + 1, cl.i)]; }
  // a side street of the rectangular grid, on the line u (vertical) or v = at of the city's net
  sideSection(c, vertical, at, cell) { return sideStreet(this.roadStandard(c.country), cell.q.type === 'industrial' ? 'works' : rnd3(vertical ? 1 : 0, Math.round(at * 4), c.ns + 0x3a4) < 0.35 ? 'cross' : 'plot', rnd3(Math.round(at * 4), vertical ? 1 : 0, c.ns + 0x3a3)); }
  sideHalf(c, vertical, at, cell) { return this.sideSection(c, vertical, at, cell).car + GRID_PAVE; }
  // are its centre lines yellow?
  streetYellow(sec) { return STANDARDS[sec.std].yellow; }
  // the cross-sections the street engines of a cell use: (role, 0–1) => section
  streetChoice(c, cell) {
    const std = this.roadStandard(c.country), works = cell.q.type === 'industrial', busy = /^(downtown|financial|commercial)$/.test(cell.q.type);
    return (role, h) => sideStreet(std, role === 'steps' ? role : works ? 'works' : busy && role === 'plot' ? 'cross' : role, h);
  }

  // ---------------------------------------------------------------- the street lines of a city cell
  // Kerbs that bend gently make one run: [{ parts, from, L, sec, side (its half of the street, from the kerb to the middle), first
  // (does this side draw the line in the middle?), main, e0, e1 (m the kerb goes on past the ends), c0, c1 (how fast the
  // street mouth at each end cuts back per metre from the kerb), x0, x1 (does a main road cross there?) }]
  kerbRuns(lines) {
    const runs = [], bend = (a, b) => a.ux * b.uy - a.uy * b.ux;
    for (const l of lines) {
      const g = runs[runs.length - 1], z = g && g.parts[g.parts.length - 1];
      if (z && z.me === l.me && Math.hypot(z.b[0] - l.a[0], z.b[1] - l.a[1]) < 0.1 && z.ux * l.ux + z.uy * l.uy > 0.9 && z.sec === l.sec && z.first === l.first) { g.parts.push(l); g.from.push(g.L); g.L += l.L; }
      else runs.push({ ...l, parts: [l], from: [0], e0: 0, e1: 0, c0: 0, c1: 0, x0: false, x1: false });
    }
    // what each end meets: the next kerb round the same block
    for (const g of runs) for (const o of runs) {
      if (o.me !== g.me || o === g) continue;
      const z = g.parts[g.parts.length - 1], a = o.parts[0]; if (Math.hypot(z.b[0] - a.a[0], z.b[1] - a.a[1]) > 0.1) continue;
      const cos = z.ux * a.ux + z.uy * a.uy, sin = Math.abs(bend(z, a)), out = z.ox * a.ux + z.oy * a.uy < 0;      // out: the block's corner points into the crossing
      if (!out || sin < 0.2) continue;
      g.e1 = a.kerb / sin - z.kerb * cos / sin; o.e0 = z.kerb / sin - a.kerb * cos / sin; g.x1 = a.main; o.x0 = z.main; g.c1 = o.c0 = Math.max(0, Math.min(1.5, cos / sin));
    }
    return runs;
  }
  // the marked streets of a cell: { runs (from the kerbs of its blocks), edges (the outer half of a main road at the edge of town:
  // the same shape, its kerb line has no block behind it) }
  streetRuns(c, cl) {
    const C = this._streetRuns || (this._streetRuns = new WeakMap()); let o = C.get(cl); if (o) return o;
    const M = this.cellMains(c, cl), edges = [], p = [0, 0], q = [0, 0], { x0, x1, y0, y1 } = cl;
    [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(([di, dj], s) => {
      if (this.cell(c, cl.i + di, cl.j + dj)) return;
      const sec = M[s], vert = s < 2, n = Math.max(1, Math.ceil((vert ? y1 - y0 : x1 - x0) / 20)), a0 = M[vert ? 2 : 0].car, a1 = M[vert ? 3 : 1].car, K = [];
      for (let k = 0; k <= n; k++) {
        const f = k / n, u = vert ? s ? x1 + sec.car : x0 - sec.car : x0 + a0 + (x1 - x0 - a0 - a1) * f, v = vert ? y0 + a0 + (y1 - y0 - a0 - a1) * f : s === 3 ? y1 + sec.car : y0 - sec.car;
        this.toWorld(c, u, v, p); K.push([p[0], p[1]]);
      }
      this.toWorld(c, vert ? s ? x1 : x0 : (x0 + x1) / 2, vert ? (y0 + y1) / 2 : s === 3 ? y1 : y0, q);
      const mid = K[Math.floor(K.length / 2)], parts = [], from = []; let L = 0;
      for (let k = 0; k < n; k++) {
        const a = K[k], b = K[k + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / l, uy = (b[1] - a[1]) / l, g = (q[0] - mid[0]) * uy - (q[1] - mid[1]) * ux > 0 ? 1 : -1;
        parts.push({ a, b, ux, uy, L: l, ox: uy * g, oy: -ux * g, kerb: 0 }); from.push(L); L += l;
      }
      edges.push({ ...parts[0], parts, from, L, sec, side: sec.A, first: s === 1 || s === 3, main: true, outer: s, e0: 0, e1: 0, c0: 0, c1: 0, x0: true, x1: true });
    });
    o = { runs: this.kerbRuns(this.kerbLines(c, cl).lines), edges }; C.set(cl, o); return o;
  }
}
