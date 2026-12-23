// PROTOTYPE: organic street network of one city. Main roads follow a direction field, the shapes they enclose are the
// superblocks, small streets are traced inside a superblock the first time it is looked at, and blocks are cut into lots.
// Pure and deterministic like world/ (no DOM, no Math.random). Works in the city's own frame: metres from the centre,
// rotated by the city's angle but NOT warped.

import { QUARTERS, U, FAC, hash3, noise2, rng, rnd3 } from '../world/index.js';
import { LineHash, joinLoose, pushSeeds, traceLines } from './trace.js';
import { area, bbox, centroid, faces, inset, inside, orientedBox, split, straighten } from './geom.js';

export const STYLES = {
  patchwork: { label: 'Patchwork of grids', patch: 1, turn: 1, radial: 0, noise: 0.6 },
  radial: { label: 'Rings and radials', patch: 0.35, turn: 0.6, radial: 3, noise: 0.6 },
  organic: { label: 'Organic', patch: 0.8, turn: 1, radial: 0.6, noise: 1.5 },
  planned: { label: 'Planned grid', patch: 1, turn: 0, radial: 0, noise: 0.08 },
};
// per quarter: [distance between long streets, block length, street wobble (rad), wobble size (m), chance a cross street is short]
const SHAPE = {
  downtown: [88, 125, 0.05, 900, 0.1], financial: [95, 125, 0.03, 900, 0], oldtown: [56, 84, 0.6, 190, 0.6], government: [115, 160, 0.05, 900, 0.1],
  residential: [92, 180, 0.22, 700, 0.45], suburban: [96, 215, 0.55, 420, 0.7], industrial: [185, 290, 0.05, 900, 0.3], fringe: [150, 300, 0.5, 600, 0.6],
  waterfront: [92, 150, 0.12, 600, 0.3],
};
const DEFSHAPE = [95, 155, 0.12, 800, 0.3];
export const BOULEVARD = 3, ARTERIAL = 2, STREET = 1, LOTLINE = 0;
const HALF = [0, 6.5, 14, 18];             // half widths by edge class (m), kerb to centre line incl. pavement
const G = 100;                             // field raster (m)

export class StreetNet {
  constructor(world, c, style) {
    this.w = world; this.c = c;
    const r = rng(hash3(c.ns, 0x57ee7, world.S));
    const p = r(), small = c.pop < 30000;
    this.style = style || (p < 0.12 ? 'planned' : p < (small ? 0.22 : 0.34) ? 'radial' : p < (small ? 0.7 : 0.62) ? 'organic' : 'patchwork');
    this.T = STYLES[this.style];
    this.S = Math.min(Math.min(620, Math.max(360, c.S * 0.9)) * (small ? 0.75 : 1), Math.max(170, c.R * 0.3));
    this.nodes = new Map();
    this.patch = Math.min(3600, Math.max(700, c.R * 0.33));
    this.supers = null; this.p2 = [0, 0];
  }
  toWorld(x, y) { const c = this.c; return [c.x + x * c.cos - y * c.sin, c.y + x * c.sin + y * c.cos]; }

  // ------------------------------------------------------------ direction field
  _node(i, j) {
    const k = i * 65536 + j;
    let n = this.nodes.get(k);
    if (n) return n;
    const { w, c, T } = this, x = i * G, y = j * G, [X, Y] = this.toWorld(x, y);
    const e = w.elev(X, Y, 14), rd = w.riverDist(X, Y), dens = w.density(c, x, y);
    let c2 = 0, s2 = 0;
    const add = (a, wt) => { c2 += Math.cos(2 * a) * wt; s2 += Math.sin(2 * a) * wt; };
    // patches: neighbourhoods laid out at different times, each with its own direction
    const P = this.patch, pi = Math.floor(x / P), pj = Math.floor(y / P);
    let d0 = 1e30; const cand = [];
    for (let b = pj - 1; b <= pj + 1; b++) for (let a = pi - 1; a <= pi + 1; a++) {
      const px = (a + 0.15 + 0.7 * rnd3(a, b, c.ns + 0x71)) * P, py = (b + 0.15 + 0.7 * rnd3(a, b, c.ns + 0x72)) * P;
      const h = rnd3(a, b, c.ns + 0x73), g = rnd3(a, b, c.ns + 0x74) - 0.5, d = Math.hypot(x - px, y - py);
      cand.push([d, T.turn * (h < 0.3 ? g * 0.12 : h < 0.65 ? g * 1.1 : g * Math.PI)]);
      if (d < d0) d0 = d;
    }
    for (const [d, a] of cand) add(a, T.patch * Math.exp(-(d - d0) / (P * 0.09)));
    // rings and radials round the centre and round detached districts
    const ra = Math.atan2(y, x), rr = Math.hypot(x, y) / c.R;
    if (T.radial) add(ra, T.radial * Math.exp(-((rr / 0.75) ** 2)));
    if (c.sat) for (const s of c.sat) { const d = Math.hypot(x - s.x, y - s.y) / s.r; if (d < 1.3 && rnd3(s.x, s.y, c.ns) < 0.5 && T.turn) add(Math.atan2(y - s.y, x - s.x), 1.6 * (1.3 - d)); }
    // roads run along the shore and the river bank
    const along = (f, wt) => { const gx = f(X + 40, Y) - f(X - 40, Y), gy = f(X, Y + 40) - f(X, Y - 40); if (gx || gy) add(Math.atan2(gy, gx) + Math.PI / 2 - c.angle, wt); };
    const rr2 = Math.min(300, this.S * 0.7), cr = Math.min(550, this.S * 1.2);      // how far inland the water is felt
    let water = 0;
    if (rd < rr2 * 2.3) along((a, b) => w.riverDist(a, b), water = 3 * Math.exp(-((rd / rr2) ** 2)));
    if (c.coastal && e < 0.05) {
      const gx = w.elev(X + 60, Y, 12) - w.elev(X - 60, Y, 12), gy = w.elev(X, Y + 60, 12) - w.elev(X, Y - 60, 12), gl = Math.hypot(gx, gy) / 120;
      const sd = gl > 1e-9 ? Math.abs(e) / gl : 1e9;
      if (sd < cr * 2.5) { const wt = 3 * Math.exp(-((sd / cr) ** 2)); water = Math.max(water, wt); add(Math.atan2(gy, gx) + Math.PI / 2 - c.angle, wt); }
    }
    const l = Math.hypot(c2, s2) || 1, wob = noise2(x / 1700, y / 1700, c.ns + 0x75) * 0.9 * T.noise * (1 - water / 3), cw = Math.cos(2 * wob), sw = Math.sin(2 * wob);
    c2 /= l; s2 /= l;
    n = [c2 * cw - s2 * sw, c2 * sw + s2 * cw, dens, e, Math.min(rd, 3000)];
    this.nodes.set(k, n);
    return n;
  }
  // k: 0/1 direction (cos 2a, sin 2a), 2 density, 3 elevation, 4 distance to a river
  _lerp(x, y, k) {
    const fx = x / G, fy = y / G, i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j;
    return (this._node(i, j)[k] * (1 - u) + this._node(i + 1, j)[k] * u) * (1 - v) + (this._node(i, j + 1)[k] * (1 - u) + this._node(i + 1, j + 1)[k] * u) * v;
  }
  angle(x, y) { return Math.atan2(this._lerp(x, y, 1), this._lerp(x, y, 0)) / 2; }
  shape(x, y) { return SHAPE[this.w.quarterAt(this.c, x, y).type] || DEFSHAPE; }
  wet(x, y, m) {
    const [X, Y] = this.toWorld(x, y);
    return this.w.elev(X, Y, 16) <= 0.001 || (this._lerp(x, y, 4) < 400 && this.w.riverDist(X, Y) < m);
  }

  // ------------------------------------------------------------ main roads -> superblocks
  build() {
    if (this.supers) return this.supers;
    const { c, S } = this, lines = [], hash = new LineHash(S);
    const Rm = c.R * 1.7 + S;
    // trace about one road spacing past the edge: roads that stopped right at it would be pruned back as dead ends
    const edge = -Math.min(0.9, Math.max(0.12, 3 * S / c.R));
    // a road may cross a river (family 1, across the field) but not run along inside it (family 0)
    const inRiver = (x, y) => { if (this._lerp(x, y, 4) > 260) return false; const p = this.toWorld(x, y); return this.w.riverDist(p[0], p[1]) < 14; };
    const ok = (x, y, f) => Math.abs(x) < Rm && Math.abs(y) < Rm && this._lerp(x, y, 2) > edge && this._lerp(x, y, 3) > 0.002 && !(f === 0 && inRiver(x, y));
    const angle = (x, y) => this.angle(x, y);
    const sepA = (f, x, y) => { const d = this._lerp(x, y, 2); return S * (d > 0.65 ? 0.8 : d > 0.25 ? 1 : 1.25) * (1 + 0.22 * noise2(x / 900 + f * 9, y / 900, c.ns + 0x76) * (this.T.turn ? 1 : 0.3)); };
    const starts = [[0, 0]];
    if (c.sat) for (const s of c.sat) starts.push([s.x, s.y]);
    const st = S * 1.6, n = Math.ceil(Rm / st);
    for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) starts.push([(i + rnd3(i, j, c.ns + 0x77) - 0.5) * st, (j + rnd3(i, j, c.ns + 0x78) - 0.5) * st]);
    const seeds = starts.flatMap(([x, y]) => [[x, y, 0], [x, y, 1]]);
    const h = 24;
    if (c.R > 2400) lines.push(...traceLines({ angle, ok, hash, h, minR: Math.min(130, S * 0.3), cls: BOULEVARD, seeds, minLen: 1500, sep: (f, x, y) => 3.1 * sepA(f, x, y) }));
    const Q = [];
    for (const L of lines) pushSeeds(Q, L.pts, L.fam, sepA);
    lines.push(...traceLines({ angle, ok, hash, h, minR: Math.min(110, S * 0.25), cls: ARTERIAL, seeds: [...Q, ...seeds], minLen: 300, sep: sepA }));
    lines.push(...joinLoose(lines, ok, h));
    this.lines = lines;
    this.supers = [];
    // where the lines thin out an area can stay far too big: roads straight across it, square to its long side
    const cut = (P, d) => {
      const o = d < 6 && area(P) > S * S * 2.4 && orientedBox(P);
      const two = o && o.a > S * 1.5 && split(P, o.cx, o.cy, -o.uy, o.ux, ARTERIAL);
      return two && two.every(q => q.length > 2 && area(q) > S * S * 0.3) ? two.flatMap(q => cut(q, d + 1)) : [P];
    };
    for (const P of faces(lines).flatMap(P => cut(P, 0))) {
      const [x, y] = centroid(P), A = area(P);
      if (A < 900 || this._lerp(x, y, 2) <= 0) continue;
      const q = this.w.quarterAt(this.c, x, y);
      this.supers.push({ id: this.supers.length, P, x, y, A, q, dens: this._lerp(x, y, 2), box: bbox(P), seed: hash3(Math.round(x), Math.round(y), c.ns), blocks: null });
    }
    this.nodes.size > 4e5 && this.nodes.clear();
    return this.supers;
  }

  // ------------------------------------------------------------ small streets -> blocks
  blocks(s) {
    if (s.blocks) return s.blocks;
    const { c, w } = this, r = rng(s.seed), P = s.P, T = this.T;
    let sh = this.shape(s.x, s.y);
    const k = c.pop < 20000 ? 1.12 : 1, flip = r() < 0.5 ? 1 : 0, own = c.ns + s.id * 7;
    const wob = sh[2] * (T.turn ? Math.max(0.6, T.noise) : 0.12), ws = sh[3];
    let lx = 0, ly = 0;
    const nearWater = s.near = this._nearWater(s);
    const ok = (x, y) => { lx = x; ly = y; return inside(P, x, y) && !(nearWater && this.wet(x, y, 14)); };
    const angle = (x, y) => this.angle(x, y) + noise2(x / ws, y / ws, own) * wob;
    const sep = (f, x, y) => (f === flip ? sh[0] : sh[1]) * k * (1 + 0.3 * noise2(x / 160 + f * 5, y / 160, own + 1));
    const hash = new LineHash(120), lines = [{ pts: [...P, P[0]], cls: ARTERIAL }], Q = [];
    // the surrounding main roads count as streets of whichever family they run along
    let run = 0;
    for (let i = 0; i < P.length; i++) {
      const a = P[i], b = P[(i + 1) % P.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.max(1, Math.ceil(l / 14));
      const ux = (b[0] - a[0]) / l, uy = (b[1] - a[1]) / l;
      for (let t = 0; t < m; t++) {
        const x = a[0] + ux * l * t / m, y = a[1] + uy * l * t / m, an = angle(x, y), f = Math.abs(ux * Math.cos(an) + uy * Math.sin(an)) > 0.7 ? 0 : 1;
        hash.add(x, y, f, -2, 0);
        run += l / m;
        if (run > 40) { run = 0; const d = sep(f, x, y), e = 4; Q.push([x - uy * d, y + ux * d, f], [x - uy * e, y + ux * e, 1 - f]); }
      }
    }
    // small streets start in random order, so no side of the superblock is favoured
    for (let i = Q.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)), t = Q[i]; Q[i] = Q[j]; Q[j] = t; }
    const maxLen = (f, x, y) => f !== flip && rnd3(Math.round(x), Math.round(y), own) < sh[4] * (T.turn ? 1 : 0.4) ? sh[0] * 3.2 : 1e9;
    if (s.A > sh[0] * sh[1] * 1.6) for (const L of traceLines({ angle, ok, sep, hash, h: 11, minR: 26, cls: STREET, seeds: Q, maxLen, minLen: 25, limit: 400 })) lines.push(L);
    lines.push(...joinLoose(lines, ok, 11));
    let F = faces(lines);
    // the first line is the border: its class comes from the main road there
    const cls = this._borderClass(P);
    s.blocks = [];
    const maxA = sh[0] * sh[1] * 2.4;
    const cut = (B, d) => {
      const A = area(B), o = d < 5 && A > maxA && orientedBox(B);
      if (!o || o.b < sh[0] * 0.9) return [B];
      const two = split(B, o.cx + (r() - 0.5) * o.a * 0.15 * o.ux, o.cy + (r() - 0.5) * o.a * 0.15 * o.uy, -o.uy, o.ux, STREET);
      return two && two.every(q => q.length > 2) ? two.flatMap(q => cut(q, d + 1)) : [B];
    };
    F = F.flatMap(B => nearWater && this._touchesWater(B) ? [B] : cut(B, 0));
    for (const B0 of F) {
      const B1 = straighten(B0.map(p => [p[0], p[1], p[2] === STREET ? STREET : cls(p)]), 0.4);
      for (let i = 0; i < B1.length; i++) if (B1[i][2] !== STREET) { const q = B1[(i + 1) % B1.length]; B1[i][2] = cls([(B1[i][0] + q[0]) / 2, (B1[i][1] + q[1]) / 2]); }
      const old = s.q.type === 'oldtown', B = inset(B1, k => k === STREET && old ? 4.5 : HALF[k]);
      const wet = nearWater && this._touchesWater(B0);
      const [x, y] = centroid(B || B0), A = B ? area(B) : 0;
      const b = { F: B0, P: B, x, y, A, wet, type: 'verge', dens: 0, lots: null, seed: hash3(Math.round(x), Math.round(y), c.ns), q: s.q, form: null };
      if (wet) b.type = 'bank';
      else if (B && A > 260) this._type(b, r);
      s.blocks.push(b);
    }
    return s.blocks;
  }
  _nearWater(s) {
    const d = Math.hypot(s.box[2] - s.box[0], s.box[3] - s.box[1]) / 2;
    if (this._lerp(s.x, s.y, 4) < d + 60) return true;
    return this.c.coastal || this._lerp(s.x, s.y, 3) < 0.03;
  }
  _touchesWater(P) {
    for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; if (this.wet((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 7)) return true; }
    const [x0, y0, x1, y1] = bbox(P), st = Math.max(22, Math.min(x1 - x0, y1 - y0) / 6);
    for (let y = y0 + st / 2; y < y1; y += st) for (let x = x0 + st / 2; x < x1; x += st) if (inside(P, x, y) && this.wet(x, y, 7)) return true;
    return false;
  }
  _borderClass(P) {
    return p => {
      let best = ARTERIAL, bd = 1e30;
      for (let i = 0; i < P.length; i++) {
        const a = P[i], b = P[(i + 1) % P.length], dx = b[0] - a[0], dy = b[1] - a[1];
        const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))), d = Math.hypot(a[0] + dx * t - p[0], a[1] + dy * t - p[1]);
        if (d < bd - 0.01) { bd = d; best = a[2]; }
      }
      return best;
    };
  }
  // what the block becomes: the same rules as the current generator, without the planned civic buildings
  _type(b, r) {
    const { c, w } = this, q = w.quarterAt(c, b.x, b.y), Q = QUARTERS[q.type], dens = w.density(c, b.x, b.y) + Q.dens, rr = r();
    const resCut = c.pop >= 2e6 ? 0.45 : c.pop >= 3e5 ? 0.55 : c.pop >= 20000 ? 0.62 : 0.75;
    b.q = q; b.dens = dens;
    let t = Q.base, acc = 0;
    if (t === 'downtown' && (dens < 0.25 || (c.pop < 30000 && rr > 0.7))) t = c.pop < 20000 && dens < 0.25 ? 'suburb' : 'res';
    for (const k in Q.blocks) { let p = Q.blocks[k]; if ((k === 'school' || k === 'hospital') && b.A < 5000) p = 0; if (k === 'offices' && c.pop < 15000) p *= 0.15; acc += p; if (rr < acc) { t = k; break; } }
    if (t === 'res' && dens < resCut && q.type !== 'oldtown') t = 'suburb';
    if (b.A < 700 && t !== 'plaza') t = r() < 0.6 ? 'park' : 'plaza';        // corners left over where grids meet: pocket parks
    b.type = t; b.form = w.blockForm(c, t, q, b.x, b.y, dens);
  }

  // ------------------------------------------------------------ blocks -> lots with one building each
  lots(b) {
    if (b.lots) return b.lots;
    b.lots = [];
    const t = b.type, r = rng(b.seed);
    if (!b.P || ['verge', 'bank', 'park', 'plaza', 'cemetery', 'stadium', 'vacant', 'parking', 'playground', 'market', 'sports', 'farm'].includes(t)) return b.lots;
    const f = b.form, old = b.q.type === 'oldtown';
    const row = f === 'terrace' || f === 'rows' || f === 'shophouse' || f === 'perimeter';
    // [lot width, lot depth, set-back from the street, gap to each side, building depth]
    let D = t === 'suburb' ? (f === 'terrace' ? [8, 32, 4, 0, 10] : f === 'villa' ? [27, 42, 8, 4, 15] : f === 'semi' ? [12, 34, 5, 1.2, 11] : [17, 36, 6, 2.2, 11])
      : t === 'res' ? (old ? [11, 24, 0.3, 0, 13] : row ? [19, 34, 1.5, 0, 14] : [34, 44, 5, 5, 16])
      : t === 'downtown' ? [27, 38, 0.6, 0.4, 26] : t === 'offices' ? [44, 50, 4, 4, 30] : t === 'industrial' ? [70, 80, 9, 7, 55] : null;
    const one = !D;
    if (one) D = [1e9, 1e9, 6, 6, 40];
    const front = P => { let l = 0; P.forEach((p, i) => { if (p[2] !== LOTLINE) { const q = P[(i + 1) % P.length]; l += Math.hypot(q[0] - p[0], q[1] - p[1]); } }); return l; };
    const need = Math.min(7, D[0] * 0.6), out = [];
    const cut = (P, d) => {
      const o = orientedBox(P);
      if (o && d < 12) {
        const jit = (r() - 0.5) * 0.16;
        // long blocks are first cut across, then along the back line (two rows of lots, back to back), then into lots
        const across = [jit * o.a, 0, -o.uy, o.ux], along = [0, jit * 0.5 * o.b, o.ux, o.uy];
        const tries = o.b > D[1] * 1.35 ? (o.a > o.b * 2.4 ? [across, along] : [along, across]) : o.a > D[0] * 1.5 ? (o.b < D[0] * 1.5 || o.a > o.b || o.b < D[1] * 1.35 ? [this._acrossStreet(P, o, jit), across] : [across]) : [];
        for (const [s, t2, dx, dy] of tries) {
          const two = split(P, o.cx + s * o.ux - t2 * o.uy, o.cy + s * o.uy + t2 * o.ux, dx, dy, LOTLINE);
          if (two && two.every(q => q.length > 2 && area(q) > D[0] * D[1] * 0.22 && front(q) >= need)) { cut(two[0], d + 1); cut(two[1], d + 1); return; }
        }
      }
      out.push(P);
    };
    if (one) out.push(b.P); else cut(b.P, 0);
    for (const P of out) { const L = { P, b: null }; L.b = this._building(P, t, f, D, b, r); b.lots.push(L); }
    return b.lots;
  }
  // lot lines run square to the street the lots face, not to the lot's own box
  _acrossStreet(P, o, jit) {
    let bl = 0, ux = o.ux, uy = o.uy;
    P.forEach((p, i) => { const q = P[(i + 1) % P.length], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy); if (p[2] !== LOTLINE && l > bl && Math.abs(dx * o.ux + dy * o.uy) > 0.8 * l) { bl = l; ux = dx / l; uy = dy / l; } });
    return [jit * o.a, 0, -uy, ux];
  }
  // a rectangle that faces the lot's longest street side; it shrinks until it is inside the lot
  _building(P, t, form, D, b, r) {
    let best = -1, bl = 0;
    P.forEach((p, i) => { const q = P[(i + 1) % P.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (p[2] !== LOTLINE && l > bl) { bl = l; best = i; } });
    if (best < 0) return null;
    const a = P[best], z = P[(best + 1) % P.length], ux = (z[0] - a[0]) / bl, uy = (z[1] - a[1]) / bl;
    const sb = D[2] * (0.8 + r() * 0.5), W0 = Math.min(bl - 2 * D[3], t === 'suburb' ? (form === 'villa' ? 18 : 14) : 95), H0 = D[4] * (0.85 + r() * 0.3);
    const at = (s, v) => [a[0] + ux * s - uy * v, a[1] + uy * s + ux * v];
    for (let k = 0; k < 16; k++) {
      const wd = W0 * (1 - 0.045 * k), hd = H0 * (1 - 0.055 * k);
      if (wd < 4.5 || hd < 4.5) return null;
      for (const sh of [0, -0.25, 0.25]) {
        const m = bl / 2 + sh * (bl - wd), R = [at(m - wd / 2, sb), at(m + wd / 2, sb), at(m + wd / 2, sb + hd), at(m - wd / 2, sb + hd)];
        if (!rectInside(P, R)) continue;
        const tall = this.c.tall, use = t === 'suburb' ? U.HOUSE : t === 'res' ? U.APT : t === 'downtown' ? (r() < 0.5 ? U.OFFICE : U.COMMERCIAL) : t === 'offices' ? U.OFFICE : t === 'industrial' ? U.WAREHOUSE : FAC[t] && FAC[t].use !== undefined ? FAC[t].use : U.COMMERCIAL;
        return { R, use, floors: t === 'suburb' ? 1 + Math.floor(r() * 2.5) : t === 'industrial' ? 1 : 3 + Math.floor(r() * (4 + 14 * tall * Math.max(0, b.dens))) };
      }
    }
    return null;
  }
}
function rectInside(P, R) {
  for (const [x, y] of R) if (!inside(P, x, y)) return false;
  for (let i = 0; i < 4; i++) {
    const a = R[i], b = R[(i + 1) % 4], ex = b[0] - a[0], ey = b[1] - a[1];
    for (let j = 0; j < P.length; j++) {
      const c = P[j], d = P[(j + 1) % P.length], sx = d[0] - c[0], sy = d[1] - c[1], den = ex * sy - ey * sx;
      if (Math.abs(den) < 1e-9) continue;
      const qx = c[0] - a[0], qy = c[1] - a[1], t = (qx * sy - qy * sx) / den, u = (qx * ey - qy * ex) / den;
      if (t > 0 && t < 1 && u > 0 && u < 1) return false;
    }
  }
  return true;
}
