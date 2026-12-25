// City form and street engines: which kind of street plan a city has, and its irregular blocks.
// Mixed into World (see ../World.js): `this` is the World instance.
//
// A city's form comes from its country's planning tradition, its site and its size:
//   grid       straight main roads, rectangular blocks (city-blocks.js)
//   planned    laid-out sectors of long parallel streets
//   organic    crooked lanes grown without a plan, wandering main roads
//   radial     ring roads and avenues round the centre, wedge-shaped blocks
//   garden     garden suburbs: loops, crescents and greens
//   suburban   a small grid centre in a sea of winding collectors and cul-de-sacs
// Within the city every neighbourhood picks the engine (../streets/engines.js) that suits its quarter, so an old town of
// lanes can stand beside a planned estate. The blocks an engine makes are polygons; buildings stand on straight plot areas
// cut from them (../streets/plots.js), each an ordinary block object with a frame of its own (blk.own).

import { FAC } from '../catalog/buildings.js';
import { QUARTERS } from '../catalog/settlements.js';
import { cap, makeWord } from '../names.js';
import { hash3, rnd3, rng } from '../util/hash.js';
import { clamp } from '../util/math.js';
import { noise2 } from '../util/noise.js';
import { area, bbox, centroid, chord, cutPath, inset, inside, orientedBox } from '../streets/geom.js';
import { layStreets, segDist } from '../streets/engines.js';
import { innerRect, strips } from '../streets/plots.js';
import { STEEP, TOO_STEEP } from './hillside.js';

export const CITY_FORMS = ['grid', 'planned', 'organic', 'radial', 'garden', 'suburban'];
// block types that need one undivided piece of land
const WHOLE = new Set(['market', 'school', 'hospital', 'police', 'fire', 'cityhall', 'worship', 'busstation', 'trainstation', 'industrial', 'offices',
  'stadium', 'park', 'plaza', 'cemetery', 'vacant', 'parking']);
const GREEN = new Set(['park', 'plaza', 'cemetery', 'vacant']);

export class CityStreetsMixin {
  // ---------------------------------------------------------------- the city's form
  planTradition(id) {
    const M = this._planTr || (this._planTr = new Map());
    if (M.has(id)) return M.get(id);
    const r = rng(hash3(id, 0x57ee7, this.S)), w = CITY_FORMS.map(() => 0.25 + r());
    w[Math.floor(r() * w.length)] *= 3.5;
    M.set(id, w);
    return w;
  }
  shapeCity(c, e) {
    const r = rng(hash3(c.ns, 0xF0E3, this.S)), T = this.planTradition(c.country), P = c.pop, hill = e > 0.2, flat = e < 0.1;
    const wet = this.moist(c.x, c.y) > 0.08 && c.sprawl < 1.05;
    const k = {
      grid: (hill ? 0.15 : flat ? 1.3 : 1) * (c.sprawl > 1.05 ? 1.4 : 0.8),
      planned: (hill ? 0.25 : flat ? 1.3 : 1) * (P < 15000 ? 0.5 : 1),
      organic: (hill ? 3.5 : 1) * (wet ? 1.8 : 1) * (P < 15000 ? 1.8 : 1) * (c.river ? 1.2 : 1),
      radial: P < 25000 ? 0 : (hill ? 0.3 : 1) * (P >= 300000 ? 1.6 : 1) * (this.countries[c.country].capital ? 1 : 2),
      garden: (hill ? 0.8 : 1) * (c.sprawl > 1.05 ? 1.4 : 1),
      suburban: (hill ? 0.5 : 1) * (c.sprawl > 1.05 ? 1.8 : 0.4) * (P >= 1e6 ? 0.6 : 1),
    };
    let tot = 0; const w = CITY_FORMS.map((f, q) => { const v = T[q] * k[f]; tot += v; return v; });
    let x = r() * tot, form = 'organic';
    for (let q = 0; q < w.length; q++) { x -= w[q]; if (x <= 0) { form = CITY_FORMS[q]; break; } }
    c.form = form;
    c.ring = 0; c.wigA = 0; c.wigL = c.S * (1.25 + r() * 0.5);
    c.warpL = 1300 + r() * 1200;
    const a = r();
    if (form === 'grid') c.warpA = a < 0.7 ? 0 : 60 + 90 * r();
    else if (form === 'planned') c.warpA = a < 0.4 ? 0 : c.warpL * 0.06 * r();
    else if (form === 'radial') { c.warpA = c.warpL * (0.03 + 0.03 * r()); c.ring = clamp(c.R * 0.8, c.S * 1.6, 7000); }
    else { c.warpA = c.warpL * (0.08 + 0.05 * r()); c.wigA = c.wigL * (form === 'organic' ? 0.1 + 0.05 * r() : 0.06 + 0.05 * r()); }
  }
  // the engine a street cell is laid out by, null = the rectangular grid
  streetMode(c, cell) {
    const f = c.form, q = cell.q.type, x = (cell.i + 0.5) * c.S, y = (cell.j + 0.5) * c.S;
    if (!f) return null;
    if (this.cellSlope(c, cell.i, cell.j) > STEEP) return 'terraces';          // steep ground decides for itself
    const n = noise2(x / 2600 + 3.1, y / 2600 + 8.7, c.ns + 91);          // neighbouring cells mostly agree
    if (q === 'industrial') return f === 'grid' ? null : 'planned';
    if (q === 'oldtown') return f === 'radial' && n > 0 ? 'boulevards' : 'lanes';
    const mid = q === 'downtown' || q === 'financial' || q === 'government' || q === 'commercial', out = q === 'suburban' || q === 'fringe';
    if (f === 'grid') return !out ? null : n > 0.12 ? 'closes' : n < -0.3 ? 'crescents' : null;
    if (f === 'planned') return n > 0.32 && !mid ? 'lanes' : out && n < -0.3 ? 'crescents' : 'planned';
    if (f === 'organic') return q === 'government' && c.pop >= 500000 ? 'boulevards' : n > 0.34 && !mid ? 'planned' : out && n < -0.4 ? 'closes' : 'lanes';
    if (f === 'radial') return mid || q === 'residential' || !out ? (n > 0.42 && !mid ? 'planned' : 'boulevards') : n > 0.3 ? 'closes' : 'crescents';
    if (f === 'garden') return mid ? (c.pop < 60000 ? 'lanes' : 'boulevards') : n > 0.36 ? 'planned' : out && n < -0.25 ? 'closes' : 'crescents';
    return mid ? null : out ? (n < -0.3 ? 'crescents' : 'closes') : n > 0.2 ? 'crescents' : 'planned';
  }

  // ---------------------------------------------------------------- block frames
  // a point of a block: in the block's own straight frame, or (grid blocks) in the city's bent net
  blkWorld(c, blk, u, v, out) { return blk.own ? this.rigid(blk.frame, u, v, out) : this.toWorld(c, u, v, out); }
  blkLocal(c, blk, x, y, out) { return blk.own ? this.unrigid(blk.frame, x, y, out) : this.toLocal(c, x, y, out); }
  // rail points near a block, in its coordinates
  blkRailPts(c, blk) {
    const R = this.cellRailPts(c, blk.cell);
    if (!blk.own) return R;
    const out = [], p = [0, 0], B = blk.B;
    for (let k = 0; k < R.length; k += 2) {
      this.toWorld(c, R[k], R[k + 1], p); this.unrigid(blk.frame, p[0], p[1], p);
      if (p[0] > B[0] - 40 && p[0] < B[2] + 40 && p[1] > B[1] - 40 && p[1] < B[3] + 40) out.push(p[0], p[1]);
    }
    return out;
  }
  // the part of a city's net a world rectangle can show: [x0, y0, x1, y1] in city-local metres
  localBounds(c, X0, Y0, X1, Y1) {
    const q = [0, 0], b = [1e30, 1e30, -1e30, -1e30], n = c.ring ? 8 : 1;
    const at = (x, y) => { if (c.ring) this.toLocal(c, x, y, q); else this.toLocalRot(c, x, y, q); b[0] = Math.min(b[0], q[0]); b[1] = Math.min(b[1], q[1]); b[2] = Math.max(b[2], q[0]); b[3] = Math.max(b[3], q[1]); };
    for (let k = 0; k <= n; k++) { const x = X0 + (X1 - X0) * k / n, y = Y0 + (Y1 - Y0) * k / n; at(x, Y0); at(x, Y1); at(X0, y); at(X1, y); }
    const M = c.ring ? c.S * 0.3 : (c.warpA + c.wigA) * 1.1;
    return [b[0] - M, b[1] - M, b[2] + M, b[3] + M];
  }
  // the block at a world point of a cell (its built part), or null
  blockAt(c, cell, x, y) {
    const q = [0, 0];
    for (const b of this.blocks(c, cell)) { this.blkLocal(c, b, x, y, q); if (q[0] >= b.B[0] && q[0] <= b.B[2] && q[1] >= b.B[1] && q[1] <= b.B[3]) return b; }
    return null;
  }
  sideStreetName(c, cell, id) {
    const r = rng(hash3(cell.i * 4099 + cell.j, id, c.ns + 813)), lang = this.countries[c.country].lang;
    const suf = { terraces: ['Terrace', 'Rise', 'View', 'Hill', 'Road'], lanes: ['Lane', 'Alley', 'Row', 'Passage', 'Road'], crescents: ['Crescent', 'Avenue', 'Gardens', 'Close', 'Drive'], boulevards: ['Street', 'Passage', 'Boulevard', 'Street', 'Place'],
      closes: ['Close', 'Court', 'Drive', 'Way', 'Place'], planned: ['Road', 'Street', 'Road', 'Avenue', 'Road'] }[cell.net && cell.net.mode] || ['Street'];
    return cap(makeWord(lang, r, 2)) + ' ' + suf[Math.floor(r() * suf.length)];
  }

  // ---------------------------------------------------------------- blocks of a street cell laid out by an engine
  // cell.net = { mode, inner (the land inside the main roads), polys: [{ K, type }], open: [K] (land left empty), circles, shore }, all
  // relative to the city centre
  netBlocks(c, cell, mode) {
    const { i, j } = cell, S = c.S, p = [0, 0], out = [];
    const net = cell.net = { mode, inner: null, polys: [], open: [], circles: [], shore: false };
    cell.blocks = out;
    const N = Math.max(4, Math.ceil(S / 40)), P = [], cor = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]];
    for (let s = 0; s < 4; s++) {
      const a = cor[s], b = cor[(s + 1) % 4], vertical = s % 2 === 1, line = s === 0 ? j : s === 1 ? i + 1 : s === 2 ? j + 1 : i;
      const sec = this.mainSection(c, vertical, line, vertical ? j : i), cls = { w: sec.half, id: -10 - s, main: true, sec };
      for (let k = 0; k < N; k++) { this.toWorld(c, (a[0] + (b[0] - a[0]) * k / N) * S, (a[1] + (b[1] - a[1]) * k / N) * S, p); P.push([p[0] - c.x, p[1] - c.y, cls]); }
    }
    const atSea = K => K.some(v => this.elev(v[0] + c.x, v[1] + c.y, 16) <= 0.001);
    net.shore = atSea(P);      // part of the cell is water: streets are drawn only round its blocks
    let I = inset(P, e => e.w);
    if (!I) return out;
    I = I.map(v => [v[0], v[1], { w: 0, id: v[2].id, main: true, sec: v[2].sec }]);
    net.inner = I;
    const r = rng(hash3(i, j, c.ns + 31)), Q0 = QUARTERS[cell.q.type];

    // may something be built on polygon K? (dry, off the river, the port and the railway)
    const rail = cell.nearRail ? this.cellRailPts(c, cell) : [], railW = [];
    for (let k = 0; k < rail.length; k += 2) { this.toWorld(c, rail[k], rail[k + 1], p); railW.push(p[0] - c.x, p[1] - c.y); }
    let river = cell.nearRiver;
    const wet = (x, y) => {
      if (this.elev(x + c.x, y + c.y, 16) <= 0.001 || (river && this.riverDist(x + c.x, y + c.y) < 5)) return true;
      if (c.port && cell.nearPort) { const t = c.port, dx = x + c.x - t.x, dy = y + c.y - t.y, u = dx * t.ca + dy * t.sa, v = -dx * t.sa + dy * t.ca; return Math.abs(u) < t.w / 2 + 20 && v > -t.depth - 20 && v < t.reach; }
      return false;
    };
    const clearOfRail = K => {
      const b = bbox(K);
      for (let k = 0; k < railW.length; k += 2) {
        const x = railW[k], y = railW[k + 1];
        if (x < b[0] - 14 || x > b[2] + 14 || y < b[1] - 14 || y > b[3] + 14) continue;
        if (inside(K, x, y)) return false;
        for (let e = 0; e < K.length; e++) if (segDist(x, y, K[e], K[(e + 1) % K.length]) < 14) return false;
      }
      return true;
    };
    const viable = (K, station) => {
      const m = centroid(K);
      river = cell.nearRiver;
      if (wet(m[0], m[1])) return false;
      if (river) { let far = 0; for (const v of K) far = Math.max(far, Math.hypot(v[0] - m[0], v[1] - m[1])); river = this.riverDist(m[0] + c.x, m[1] + c.y) < far + 6; }      // the whole block may be clear of it
      for (let e = 0; e < K.length; e++) { const a = K[e], b = K[(e + 1) % K.length], n = river ? Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 25) : 1; for (let q = 0; q < n; q++) if (wet(a[0] + (b[0] - a[0]) * q / n, a[1] + (b[1] - a[1]) * q / n)) return false; }
      return station || clearOfRail(K);
    };
    const add = (A, type, q, dens, form, extra) => {
      const f = { cx: 0, cy: 0, ox: A.x + c.x, oy: A.y + c.y, ux: A.ux, uy: A.uy };
      this.toLocal(c, f.ox, f.oy, p); f.cx = p[0]; f.cy = p[1];
      const B = [f.cx - A.w / 2, f.cy - A.d / 2, f.cx + A.w / 2, f.cy + A.d / 2];
      out.push({ L: B, pad: B, type, dens, front: 0, cell, q, form, seed: hash3(Math.round(f.cx * 2), Math.round(f.cy * 2), c.ns), central: false, planned: false, own: true, street: A.id,
        B, bld: null, trees: null, name: null, frame: f, extra: null, ...extra });
    };

    if (cell.kind !== 'urban') {      // one facility, park or stadium fills the cell
      const big = !!(FAC[cell.kind] && FAC[cell.kind].big), A = viable(I, big) && innerRect(I);
      if (!A) { if (!net.shore) net.open.push(I); return out; }
      net.polys.push({ K: I, type: cell.kind });
      add(A, cell.kind, cell.q, cell.dens + Q0.dens, null, { planned: big });
      return out;
    }

    // a city's central station: a long strip of the cell along one of its main roads, the engine lays out the rest
    let land = [I], station = null; const choose = this.streetChoice(c, cell);
    if (cell.plan === 'trainstation' && c.pop >= 100000) {
      const s0 = Math.floor(r() * 4);
      for (let q = 0; q < 4 && !station; q++) {
        const s = (s0 + q) % 4, a = P[s * N], b = P[((s + 1) % 4) * N], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L;
        const D = Math.min(330, S * (c.pop >= 1e6 ? 0.5 : c.pop >= 400000 ? 0.42 : 0.34)), mx = (a[0] + b[0]) / 2 - uy * D, my = (a[1] + b[1]) / 2 + ux * D;
        const h = chord(I, mx, my, ux, uy), R = h && cutPath(I, h[0], h[1], [], [{ w: choose('cross', 0).half, id: 9000, sec: choose('cross', 0), ref: [ux, uy] }]);
        if (!R) continue;
        R.sort((g, k) => { const dg = centroid(g), dk = centroid(k); return Math.hypot(dg[0] - (a[0] + b[0]) / 2, dg[1] - (a[1] + b[1]) / 2) - Math.hypot(dk[0] - (a[0] + b[0]) / 2, dk[1] - (a[1] + b[1]) / 2); });
        const K = inset(R[0], e => e.w), A = K && innerRect(K, true);
        if (!A || A.w < 262 || !viable(K, true)) continue;
        station = { K, A }; land = [R[1]];
      }
    }
    const k = clamp((mode === 'lanes' ? (cell.dens > 0.5 ? 0.95 : cell.dens > 0.3 ? 1.25 : 1.7) : mode === 'planned' && cell.q.type === 'industrial' ? 3.6 : cell.dens < 0.3 ? 1.3 : 1) * (Q0.small || 1) * (0.8 + 0.2 * c.sprawl), 0.7, 4);
    const pitch = rng(hash3(c.ns, 77, 0x917c)), T = { greens: [], blocks: [] };
    const hill = mode === 'terraces' ? this.landOver(c, I) : null;
    for (const G of land) {
      const Lx = layStreets(G, mode, r, choose, k, { grand: c.form === 'radial' && Math.max(Math.abs(i + 0.5), Math.abs(j + 0.5)) < 1.6 && c.pop >= 100000, pitch: 56 + pitch() * 22, hill });
      T.blocks.push(...Lx.blocks); T.greens.push(...Lx.greens); net.circles.push(...Lx.circles);
    }
    const list = [];
    for (const [L0, green] of [[T.blocks, false], [T.greens, true]]) for (const b of L0) {
      const rr = r(), K = inset(b, e => e.w);
      if (K && area(K) > 220) list.push({ K, rr, green, a: area(K), ok: viable(K, false), type: null });
    }
    // planned civic buildings take the largest usable blocks
    const planned = new Map();
    if (station) { net.polys.push({ K: station.K, type: 'trainstation' }); add(station.A, 'trainstation', cell.q, cell.dens + Q0.dens, null, { planned: true, central: i === 0 && j === 0 }); }
    const want = [...(cell.plan && !station ? [cell.plan] : []), ...(cell.plan2 || [])];
    if (want.length) {
      const order = list.filter(b => !b.green && b.ok).sort((a, b) => b.a - a.a).slice(0, want.length + 3).map(b => ({ b, A: innerRect(b.K, false) })).filter(o => o.A).sort((a, b) => b.A.w * b.A.d - a.A.w * a.A.d);
      want.forEach((t, q) => { if (order[q]) planned.set(order[q].b, { t, A: order[q].A, first: q === 0 && !!cell.plan }); });
    }
    for (const b of list) {
      const { K } = b, m = centroid(K);
      if (!b.ok) { if (atSea(K)) net.shore = true; else net.open.push(K); continue; }
      if (hill && Math.hypot(...hill.grad(m[0], m[1])) > TOO_STEEP && !planned.has(b)) { net.polys.push({ K, type: 'vacant' }); continue; }      // stays a green slope
      this.toLocal(c, m[0] + c.x, m[1] + c.y, p);
      const lx = p[0], ly = p[1], q = this.quarterAt(c, lx, ly), dens = this.density(c, lx, ly) + QUARTERS[q.type].dens;
      const pl = planned.get(b);
      let type = pl ? pl.t : b.green ? 'park' : this.blockType(c, cell, q, dens, b.a > 6000, b.rr);
      let form = this.blockForm(c, type, q, lx, ly, dens), A = pl ? pl.A : null;
      // cars drive in from the street over a level forecourt: not on ground that falls more than 5 m across it
      if (hill && /^(fuel|cardealer|evhub)$/.test(type) && Math.hypot(...hill.grad(m[0], m[1])) > 0.13) { type = dens > 0.5 ? 'res' : 'suburb'; form = this.blockForm(c, type, q, lx, ly, dens); A = null; }
      const extra = pl ? { planned: true, central: pl.first && i === 0 && j === 0 } : null;
      // offices among old streets stand wall to wall along them, not in a park of their own
      const inRow = type === 'offices' && form !== 'tower' && (mode === 'lanes' || mode === 'boulevards' || hill);
      if (inRow) form = 'haus';
      const wholeForm = type === 'res' && (form === 'slabs' || form === 'towers' || form === 'courts') && b.a > 6500 && mode !== 'lanes' && !hill;
      if (hill && !pl && /^(parking|stadium|industrial|market)$/.test(type)) { type = dens > 0.5 ? 'res' : 'suburb'; form = this.blockForm(c, type, q, lx, ly, dens); }      // these need level ground
      if (!A && !inRow && (WHOLE.has(type) || FAC[type] || wholeForm)) {
        A = innerRect(K);
        // too small or crooked for that: ordinary houses or shops instead
        if (!A || Math.min(A.w, A.d) < (GREEN.has(type) ? 10 : wholeForm ? 45 : 24)) { A = null; if (GREEN.has(type)) { net.polys.push({ K, type }); continue; } type = dens > 0.5 ? 'res' : 'suburb'; form = this.blockForm(c, type, q, lx, ly, dens); }
      }
      if (A) { net.polys.push({ K, type }); add(A, type, q, dens, form, extra); continue; }
      net.polys.push({ K, type });
      // back-to-back rows where the block is close to a rectangle
      const box = orientedBox(K);
      if (mode !== 'lanes' && !hill && box && b.a > 0.8 * box.a * box.b && box.b < 80) { const R = innerRect(K); if (R && R.fill > 0.8 && R.d < 74 && R.d > 30) { add(R, type, q, dens, type === 'res' && /slabs|towers|courts/.test(form) ? 'haus' : form, null); continue; } }
      if (type === 'res') { if (form !== 'shophouse' && (form !== 'rows' || mode === 'boulevards')) form = 'haus'; }
      if ((mode === 'lanes' || hill) && type !== 'downtown' && form !== 'shophouse') form = type === 'suburb' && dens < 0.25 ? 'cottage' : 'lane';
      if (type === 'downtown' && form === 'towers') form = 'rows';
      const depth = Math.min(type === 'downtown' ? 24 : mode === 'lanes' || hill ? (form === 'cottage' ? 19 : hill ? 17 : 14.5) : form === 'haus' ? 16 : type === 'res' ? 20 : 27, box ? Math.max(12, box.b * 0.5 - 0.5) : 20);
      for (const G of strips(hill ? K.map(v => v[2].sec && v[2].sec.steps ? [v[0], v[1], { ...v[2], w: 0 }] : v) : K, depth, net.circles))      // no doors on the stairways
        add(G, type, q, dens, form, null);
    }
    return out;
  }
}
