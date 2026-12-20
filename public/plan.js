// Seed Atlas – floor plans.
// Builds a furnished 2-D plan of one storey of a building from its footprint, its use and the floor's programme.
// Everything is deterministic: the building seed fixes the structure (core, stairs, corridor, palette) so floors line up,
// the floor index varies the fit-out so no two floors are decorated the same.
// Units are metres; x runs along the long side of the building, y across it, the street / entrance side is at the bottom.
(function (G) {
  'use strict';
  const rng = s => { let a = s >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const hs = (...a) => { let h = 2166136261 >>> 0; for (const v of a) { h = Math.imul(h ^ (v | 0), 16777619); h ^= h >>> 15; } return h >>> 0; };
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const WL = 0.08;                       // half an internal wall: furniture keeps clear of it
  const OPP = { N: 'S', S: 'N', E: 'W', W: 'E' };
  const cm = v => Math.round(v * 100);

  // ------------------------------------------------------------------ finishes & building palette
  const FIN = {
    oak: ['#dcc096', 'oak boards'], walnut: ['#a07a57', 'walnut boards'], ash: ['#eadcbf', 'pale ash boards'], herring: ['#d2aa78', 'herringbone oak parquet'], bamboo: ['#ddc894', 'bamboo boards'],
    tileW: ['#eeece6', 'white porcelain tiles'], tileG: ['#d5dadc', 'grey porcelain tiles'], terra: ['#d9a582', 'terracotta tiles'], marble: ['#f3f0ea', 'marble'], slate: ['#b3b7ba', 'slate tiles'],
    carpetB: ['#cdbfae', 'beige carpet'], carpetG: ['#b3bac3', 'grey carpet'], carpetS: ['#bcc2a6', 'sage carpet'], carpetR: ['#d4b6b1', 'dusty-rose carpet'], carpetN: ['#8f9bb0', 'navy-fleck carpet tiles'],
    vinylG: ['#dde1db', 'grey vinyl'], vinylB: ['#d8e1e9', 'blue-grey vinyl'], vinylH: ['#e2ebe6', 'seamless anti-slip vinyl'], conc: ['#d3d3cf', 'polished concrete'], epoxy: ['#c7d0d4', 'epoxy-coated concrete'],
    deckP: ['#c4c6c8', 'concrete deck, painted bays'], rubber: ['#8b989c', 'rubber sports floor'], maple: ['#e8cb98', 'sprung maple sports floor'], stone: ['#dcd6c9', 'stone flags'], straw: ['#d8c79c', 'concrete & straw bedding'],
    deck: ['#c49a6c', 'timber decking'], red: ['#a65252', 'red auditorium carpet'], green: ['#b5cf9b', 'sedum green roof'], membrane: ['#cfd1d3', 'grey roof membrane'], gravel: ['#d9d5cc', 'gravel ballast'],
    tiles: ['#c06a55', 'clay roof tiles'], slateR: ['#6b7077', 'slate roof'], steel: ['#9fa4a8', 'profiled steel roof'], glass: ['#dcedf3', 'glazing'], terrace: ['#e4dccd', 'roof terrace tiles'], blue: ['#7cc3e0', 'pool water'], ice: ['#e9f4f8', 'ice'], lino: ['#e6dcc8', 'linoleum'], earth: ['#cdb790', 'beaten earth']
  };
  const PICK = (r, a) => a[Math.floor(r() * a.length)];
  function palette(bseed, q) {
    const r = rng(hs(bseed, 0xdec0)), rq = rng(hs(bseed, q + 101, 0xf1));
    const p = {
      style: PICK(r, ['Scandinavian', 'industrial', 'classic', 'modern', 'rustic', 'minimalist', 'mid-century']),
      wood: PICK(r, ['oak', 'ash', 'walnut', 'herring', 'bamboo']), tile: PICK(r, ['tileW', 'tileG', 'terra', 'marble', 'slate']), carpet: PICK(r, ['carpetB', 'carpetG', 'carpetS', 'carpetR']),
      sofa: PICK(r, [['#55707d', 'slate-blue fabric'], ['#7d8c6c', 'olive linen'], ['#bba98f', 'oatmeal linen'], ['#6e5262', 'plum velvet'], ['#37454d', 'charcoal wool'], ['#c47d5c', 'rust velvet'], ['#ddd5c7', 'cream bouclé'], ['#3e6d60', 'teal velvet']]),
      linen: PICK(r, [['#f5f3ee', 'white cotton'], ['#d2dce6', 'pale-blue cotton'], ['#ead8c7', 'sand linen'], ['#cdd6c3', 'sage linen'], ['#e8cbcb', 'blush cotton'], ['#a5aeb9', 'grey jersey']]),
      kitchen: PICK(r, [['#f6f5f1', 'white gloss'], ['#59646e', 'anthracite matt'], ['#aabba8', 'sage shaker'], ['#35506a', 'navy shaker'], ['#c9a47e', 'oak veneer'], ['#dcd7cf', 'cashmere matt']]),
      top: PICK(r, ['white quartz', 'black granite', 'solid oak', 'concrete-look laminate', 'terrazzo']),
      wood2: PICK(r, [['#b98c60', 'oak'], ['#74513a', 'walnut'], ['#e5d5b8', 'birch'], ['#454545', 'black-stained ash'], ['#f2f1ee', 'white lacquer']]),
      accent: PICK(r, [['#d9a441', 'mustard'], ['#c4593b', 'terracotta'], ['#4c7a9b', 'denim blue'], ['#7a9c6b', 'sage'], ['#9b6b9e', 'mauve'], ['#2f2f2f', 'black']]),
    };
    // this floor's own choices
    p.bedFloor = rq() < 0.55 ? p.wood : PICK(rq, ['carpetB', 'carpetG', 'carpetS', 'carpetR']);
    p.kids = PICK(rq, [['#f2c14e', 'sunflower'], ['#7fb7be', 'aqua'], ['#e58f8f', 'coral'], ['#9ccc65', 'lime'], ['#b39ddb', 'lavender']]);
    p.linen2 = PICK(rq, [['#f5f3ee', 'white cotton'], ['#d2dce6', 'pale-blue cotton'], ['#ead8c7', 'sand linen'], ['#cdd6c3', 'sage linen'], ['#e8cbcb', 'blush cotton'], ['#5d6b7a', 'navy cotton']]);
    p.rug = PICK(rq, [['#c9b79c', 'jute'], ['#8e5b4b', 'red kilim'], ['#7b8ea3', 'blue wool'], ['#d7d0c5', 'cream wool'], ['#5f6f5a', 'green wool']]);
    p.office = PICK(r, ['carpetN', 'carpetG', 'carpetB']);
    return p;
  }
  // room types: floor finish + windows wanted + furnishing
  const T = {};
  const finOf = (P, t) => { const d = T[t]; const f = d && d.fin ? (typeof d.fin === 'function' ? d.fin(P) : d.fin) : 'vinylG'; return FIN[f] ? f : 'vinylG'; };

  // ------------------------------------------------------------------ the plan
  class Plan {
    constructor(S) {
      Object.assign(this, { S, W: S.W, D: S.D, H: S.H, rooms: [], items: [], doors: [], wins: [], ext: [], marks: [], labels: [], notes: [] });
      this.r = rng(hs(S.seed, S.q + 17, 0x91a));
      this.rb = rng(hs(S.seed, 0x5eed));     // building-wide choices
      this.pal = palette(S.seed, S.q);
    }
    pick(a) { return a[Math.floor(this.r() * a.length)]; }
    room(x, y, w, h, n, t, o) {
      const R = Object.assign({ x, y, w, h, n, t, its: [], clr: [], walls: true }, o || {});
      if (R.n2) R.n = R.n + ' – ' + R.n2;
      R.fin = R.fin || finOf(this, t);
      const e = 0.05;
      R.win = (T[t] && T[t].nowin) || R.nowin ? [] : [R.y < e && 'N', R.x + R.w > this.W - e && 'E', R.y + R.h > this.D - e && 'S', R.x < e && 'W'].filter(Boolean);
      this.rooms.push(R);
      return R;
    }
    free(R, x, y, w, h) {
      if (x < R.x + WL - 1e-6 || y < R.y + WL - 1e-6 || x + w > R.x + R.w - WL + 1e-6 || y + h > R.y + R.h - WL + 1e-6) return false;
      for (const o of R.its) if (x < o.x + o.w - 1e-6 && x + w > o.x + 1e-6 && y < o.y + o.h - 1e-6 && y + h > o.y + 1e-6) return false;
      for (const o of R.clr) if (x < o.x + o.w - 1e-6 && x + w > o.x + 1e-6 && y < o.y + o.h - 1e-6 && y + h > o.y + 1e-6) return false;
      return true;
    }
    // n name, H height (m), k drawing kind, info, c colour, s wall side its back is against, over = sits on / under something
    put(R, x, y, w, h, n, H, k, info, c, s, over) {
      const it = { x, y, w, h, n, H, k: k || 'box', info: info || '', c: c || '#cfc8bb', s, R };
      if (!over) R.its.push(it);
      this.items.push(it);
      return it;
    }
    clear(R, x, y, w, h) { R.clr.push({ x, y, w, h }); }
    // a piece against a wall: len along the wall, dep into the room; o.front = clearance kept free in front of it
    wall(R, side, len, dep, n, H, k, info, c, at, o) {
      o = o || {};
      const vert = side === 'E' || side === 'W', L0 = vert ? R.y : R.x, span = vert ? R.h : R.w;
      if (len > span - 2 * WL + 1e-6) return null;
      if (H > 1.25 && !o.force && R.win.includes(side)) return null;      // nothing tall in front of a window
      const lo = L0 + WL, hi = L0 + span - WL - len, cand = [];
      for (let p = lo; p <= hi + 1e-6; p += 0.1) cand.push(p);
      if (at === 'end') cand.reverse();
      else if (at !== undefined && at !== 'start') { const m = lo + (hi - lo) * (at === 'mid' ? 0.5 : at); cand.sort((a, b) => Math.abs(a - m) - Math.abs(b - m)); }
      for (const p of cand) {
        let x, y, w, h;
        if (side === 'N') { x = p; y = R.y + WL; w = len; h = dep; }
        else if (side === 'S') { x = p; y = R.y + R.h - WL - dep; w = len; h = dep; }
        else if (side === 'W') { x = R.x + WL; y = p; w = dep; h = len; }
        else { x = R.x + R.w - WL - dep; y = p; w = dep; h = len; }
        if (!this.free(R, x, y, w, h)) continue;
        if (o.front) { const f = front(x, y, w, h, side, o.front); if (!this.free(R, f.x, f.y, f.w, f.h)) continue; }
        if (o.dry) return { x, y, w, h, s: side };
        const it = this.put(R, x, y, w, h, n, H, k, info, c, side);
        if (o.front && o.keep) { const f = front(x, y, w, h, side, o.keep); this.clear(R, f.x, f.y, f.w, f.h); }
        return it;
      }
      return null;
    }
    // try sides in order
    walls(R, sides, len, dep, n, H, k, info, c, at, o) {
      for (const s of sides) { const it = this.wall(R, s, len, dep, n, H, k, info, c, at, o); if (it) return it; }
      return null;
    }
    // a door in the wall shared by two rooms (or in a room's outer wall when B is a side letter)
    link(A, B, w, at, kind, noAlt) {
      w = w || 0.9;
      if (typeof B === 'string') return this.doorOn(A, B, at === undefined ? 0.5 : at, w, kind || 'ext');
      const d0 = this.link1(A, B, w, at, kind);
      if (d0 || noAlt || !B.alt) return d0;
      for (const b2 of B.alt) { const d = this.link1(A, b2, w, at, kind); if (d) return d; }
      return null;
    }
    link1(A, B, w, at, kind) {
      const e = 0.06;
      const sides = [['N', Math.abs(A.y - (B.y + B.h)) < e], ['S', Math.abs(A.y + A.h - B.y) < e], ['W', Math.abs(A.x - (B.x + B.w)) < e], ['E', Math.abs(A.x + A.w - B.x) < e]];
      for (const [s, ok] of sides) {
        if (!ok) continue;
        const vert = s === 'E' || s === 'W';
        const a0 = Math.max(vert ? A.y : A.x, vert ? B.y : B.x), a1 = Math.min(vert ? A.y + A.h : A.x + A.w, vert ? B.y + B.h : B.x + B.w);
        let ww = w;
        if (a1 - a0 < ww + 0.2) { if (a1 - a0 - 0.2 >= 0.75) ww = a1 - a0 - 0.2; else continue; }
        w = ww;
        const f = at === undefined ? 0.5 : at, c = a0 + 0.1 + w / 2 + (a1 - a0 - w - 0.2) * f;
        const d = { x0: vert ? (s === 'W' ? A.x : A.x + A.w) : c - w / 2, y0: vert ? c - w / 2 : (s === 'N' ? A.y : A.y + A.h), vert, w, into: A, kind: kind || 'door' };
        d.x1 = vert ? d.x0 : d.x0 + w; d.y1 = vert ? d.y0 + w : d.y0;
        this.doors.push(d);
        this.doorClear(A, d, s); this.doorClear(B, d, OPP[s]);
        return d;
      }
      return null;
    }
    doorOn(A, s, f, w, kind) {
      const vert = s === 'E' || s === 'W', a0 = vert ? A.y : A.x, len = vert ? A.h : A.w;
      if (len < w + 0.2) w = Math.max(0.6, len - 0.2);
      const c = a0 + 0.1 + w / 2 + (len - w - 0.2) * f;
      const d = { x0: vert ? (s === 'W' ? A.x : A.x + A.w) : c - w / 2, y0: vert ? c - w / 2 : (s === 'N' ? A.y : A.y + A.h), vert, w, into: A, kind };
      d.x1 = vert ? d.x0 : d.x0 + w; d.y1 = vert ? d.y0 + w : d.y0;
      this.doors.push(d);
      this.doorClear(A, d, s);
      return d;
    }
    doorClear(R, d, s) {
      const k = Math.min(1.0, d.w + 0.1);
      if (s === 'N') this.clear(R, d.x0 - 0.1, R.y, d.w + 0.2, k);
      else if (s === 'S') this.clear(R, d.x0 - 0.1, R.y + R.h - k, d.w + 0.2, k);
      else if (s === 'W') this.clear(R, R.x, d.y0 - 0.1, k, d.w + 0.2);
      else this.clear(R, R.x + R.w - k, d.y0 - 0.1, k, d.w + 0.2);
    }
    // regular grid of cells inside a room (centred), calls fn(x, y, i, j)
    grid(R, cw, ch, gx, gy, m, fn, my) {
      my = my === undefined ? m : my;
      const nx = Math.floor((R.w - 2 * m + gx) / (cw + gx) + 1e-6), ny = Math.floor((R.h - 2 * my + gy) / (ch + gy) + 1e-6);
      if (nx < 1 || ny < 1) return 0;
      const ox = R.x + (R.w - (nx * (cw + gx) - gx)) / 2, oy = R.y + (R.h - (ny * (ch + gy) - gy)) / 2;
      let k = 0;
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (fn(ox + i * (cw + gx), oy + j * (ch + gy), i, j, nx, ny) !== false) k++;
      return k;
    }
    // a free-standing piece, only if it fits
    at(R, x, y, w, h, n, H, k, info, c, s) { return this.free(R, x, y, w, h) ? this.put(R, x, y, w, h, n, H, k, info, c, s) : null; }
    note(t) { this.notes.push(t); }
  }
  function front(x, y, w, h, side, d) {
    if (side === 'N') return { x, y: y + h, w, h: d };
    if (side === 'S') return { x, y: y - d, w, h: d };
    if (side === 'W') return { x: x + w, y, w: d, h };
    return { x: x - d, y, w: d, h };
  }
  // sides of a room ordered: walls without windows or doors first
  function sidesOf(R, avoid) {
    const all = ['N', 'E', 'S', 'W'];
    const score = s => (R.win.includes(s) ? 2 : 0) + ((avoid || []).includes(s) ? 1 : 0);
    return all.sort((a, b) => score(a) - score(b));
  }
  const longSides = R => R.w >= R.h ? ['N', 'S'] : ['W', 'E'];
  const shortSides = R => R.w >= R.h ? ['W', 'E'] : ['N', 'S'];
  const lenOf = (R, s) => s === 'N' || s === 'S' ? R.w : R.h;

  // ------------------------------------------------------------------ furniture helpers
  function chairsAround(P, R, t, n, c, H) {
    // n chairs spread on the long sides of table t (then the ends)
    const hor = t.w >= t.h, L = hor ? t.w : t.h, per = Math.max(1, Math.floor(L / 0.6)), cs = 0.46, out = [];
    const sides = [];
    for (let k = 0; k < Math.min(per, Math.ceil(n / 2)); k++) sides.push(['a', k], ['b', k]);
    if (n > 2 * per || (n % 2 === 1 && n > 2)) sides.push(['e1', 0], ['e2', 0]);
    let placed = 0;
    const m = Math.min(per, Math.ceil(n / 2)), step = L / m;
    for (const [sd, k] of sides) {
      if (placed >= n) break;
      let x, y;
      const off = step * (k + 0.5) - cs / 2;
      if (hor) {
        if (sd === 'a') { x = t.x + off; y = t.y - cs - 0.02; } else if (sd === 'b') { x = t.x + off; y = t.y + t.h + 0.02; }
        else if (sd === 'e1') { x = t.x - cs - 0.02; y = t.y + t.h / 2 - cs / 2; } else { x = t.x + t.w + 0.02; y = t.y + t.h / 2 - cs / 2; }
      } else {
        if (sd === 'a') { y = t.y + off; x = t.x - cs - 0.02; } else if (sd === 'b') { y = t.y + off; x = t.x + t.w + 0.02; }
        else if (sd === 'e1') { y = t.y - cs - 0.02; x = t.x + t.w / 2 - cs / 2; } else { y = t.y + t.h + 0.02; x = t.x + t.w / 2 - cs / 2; }
      }
      if (P.free(R, x, y, cs, cs)) { out.push(P.put(R, x, y, cs, cs, 'Chair', 0.82, 'chair', 'seat height 46 cm', c || P.pal.wood2[0])); placed++; }
    }
    return out;
  }
  // table + chairs centred in the free part of a room
  function tableSet(P, R, tw, th, seats, name, info, c, round, cx, cy) {
    cx = cx === undefined ? R.x + R.w / 2 : cx; cy = cy === undefined ? R.y + R.h / 2 : cy;
    const tries = [[0, 0], [0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4], [0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8], [1.2, 0.4], [-1.2, -0.4], [1.2, -0.4], [-1.2, 0.4]];
    for (const [dx, dy] of tries) {
      for (const [w, h] of [[tw, th], [th, tw]]) {
        const x = cx + dx - w / 2, y = cy + dy - h / 2;
        // the chairs need ~0.55 m around the table
        if (!P.free(R, x - 0.5, y - 0.5, w + 1.0, h + 1.0) && seats > 0) continue;
        if (!P.free(R, x, y, w, h)) continue;
        const t = P.put(R, x, y, w, h, name, 0.75, round ? 'rtable' : 'table', info, c || P.pal.wood2[0]);
        if (seats) chairsAround(P, R, t, seats);
        return t;
      }
    }
    return null;
  }
  const W2 = P => P.pal.wood2;

  // ------------------------------------------------------------------ rooms: homes
  function bed(P, R, bw, name, linen, sides) {
    const dbl = bw >= 1.35, grp = bw + (dbl ? 1.0 : 0.5);
    sides = sides || sidesOf(R);
    for (const s of sides) {
      const g = P.wall(R, s, grp, 2.05, '', 0, '', '', '', 'mid', { dry: true, front: 0.6 });
      if (!g) continue;
      const vert = s === 'E' || s === 'W', along = vert ? g.y : g.x;
      const place = (a, len, dep, n, H, k, info, c) => vert ? P.put(R, g.x + (s === 'E' ? 2.05 - dep : 0), a, dep, len, n, H, k, info, c, s) : P.put(R, a, g.y + (s === 'S' ? 2.05 - dep : 0), len, dep, n, H, k, info, c, s);
      const off = dbl ? 0.5 : 0;
      place(along + off, bw, 2.0, name, 0.55, 'bed', `mattress ${cm(bw)} × 200 cm, top at 55 cm, headboard 1.0 m · ${linen[1]} bedding`, linen[0]);
      if (dbl) {
        place(along, 0.45, 0.4, 'Bedside table', 0.55, 'box', 'with reading lamp', W2(P)[0]);
        place(along + off + bw + 0.05, 0.45, 0.4, 'Bedside table', 0.55, 'box', 'with reading lamp', W2(P)[0]);
      } else place(along + bw + 0.05, 0.42, 0.4, 'Bedside table', 0.55, 'box', 'night light', W2(P)[0]);
      const f = front(vert ? g.x + (s === 'E' ? 0 : 0) : g.x, vert ? g.y : g.y, vert ? 2.05 : grp, vert ? grp : 2.05, s, 0.6);
      P.clear(R, f.x, f.y, f.w, f.h);
      return true;
    }
    return false;
  }
  function wardrobe(P, R, len, avoid) {
    const L = Math.min(len, Math.max(lenOf(R, 'N'), lenOf(R, 'E')) - 0.3);
    for (let l = L; l >= 0.9; l -= 0.3) {
      const it = P.walls(R, sidesOf(R, avoid), r10(l), 0.6, 'Wardrobe', 2.2, 'robe', `${Math.round(l / 0.5)} doors, hanging rail at 1.7 m, shelves above · ${W2(P)[1]}`, W2(P)[0], 'end', { front: 0.7, keep: 0.7 });
      if (it) return it;
    }
    return null;
  }
  const r10 = v => Math.round(v * 10) / 10;
  T.bedroom = {
    fin: P => P.pal.bedFloor, f(P, R) {
      const m = Math.min(R.w, R.h), master = R.main;
      const bw = R.kids ? 0.9 : m >= 3.3 && master ? 1.8 : m >= 2.85 ? 1.6 : m >= 2.55 ? 1.4 : 0.9;
      bed(P, R, bw, bw >= 1.8 ? 'King-size bed' : bw >= 1.4 ? 'Double bed' : 'Single bed', R.kids ? P.pal.kids : master ? P.pal.linen : P.pal.linen2);
      wardrobe(P, R, master ? 2.4 : 1.5);
      if (R.kids || (!master && m >= 2.7)) { const d = P.walls(R, sidesOf(R).reverse(), 1.2, 0.6, 'Desk', 0.75, 'desk', 'study desk, 120 × 60 cm, top at 75 cm', W2(P)[0], 'mid', { front: 0.7 }); if (d) chairAt(P, R, d); }
      else P.walls(R, sidesOf(R), 1.0, 0.5, master ? 'Chest of drawers' : 'Dresser', 0.85, 'box', '5 drawers, top at 85 cm', W2(P)[0], 'mid', { front: 0.6 });
      if (R.kids) P.walls(R, sidesOf(R), 0.8, 0.4, 'Toy chest / bookcase', 1.1, 'box', 'low bookcase, 110 cm', P.pal.kids[0], 'start', { front: 0.5 });
      rug(P, R, 1.6, 1.1);
    }
  };
  function chairAt(P, R, d) {
    const s = d.s, cs = 0.5;
    let x, y;
    if (s === 'N') { x = d.x + d.w / 2 - cs / 2; y = d.y + d.h + 0.05; } else if (s === 'S') { x = d.x + d.w / 2 - cs / 2; y = d.y - cs - 0.05; }
    else if (s === 'W') { x = d.x + d.w + 0.05; y = d.y + d.h / 2 - cs / 2; } else { x = d.x - cs - 0.05; y = d.y + d.h / 2 - cs / 2; }
    return P.at(R, x, y, cs, cs, 'Desk chair', 0.95, 'chair', 'swivel, seat 42–52 cm', '#4a4f55');
  }
  function rug(P, R, w, h) {
    const x = R.x + R.w / 2 - w / 2, y = R.y + R.h / 2 - h / 2;
    if (R.w > w + 0.6 && R.h > h + 0.6) P.put(R, x, y, w, h, 'Rug', 0.01, 'rug', `${P.pal.rug[1]}, ${cm(w)} × ${cm(h)} cm`, P.pal.rug[0], null, true);
  }
  T.living = {
    fin: P => P.pal.wood, f(P, R) {
      const win = R.win[0], perp = win === 'N' || win === 'S' ? ['W', 'E'] : win ? ['N', 'S'] : longSides(R);
      const order = [perp[0], perp[1], win ? OPP[win] : 'N', win || 'S'];
      let sofa = null;
      for (const L of [2.2, 1.9, 1.6]) { sofa = P.walls(R, order, L, 0.92, L >= 2.1 ? '3-seat sofa' : '2-seat sofa', 0.85, 'sofa', `seat 45 cm, back 85 cm · ${P.pal.sofa[1]}`, P.pal.sofa[0], 'mid', { front: 1.4 }); if (sofa) break; }
      if (sofa) {
        const s = sofa.s;
        P.wall(R, OPP[s], 1.6, 0.42, 'TV & media unit', 0.5, 'box', '55-inch TV wall-mounted at 1.1 m centre, low cabinet 50 cm', W2(P)[0], 'mid', { front: 0.3, force: true });
        // coffee table in front of the sofa
        const f = front(sofa.x, sofa.y, sofa.w, sofa.h, s, 0.45), vert = s === 'E' || s === 'W';
        const tw = vert ? 0.6 : 1.1, th = vert ? 1.1 : 0.6;
        const tx = vert ? (s === 'W' ? f.x + f.w : f.x - tw) : sofa.x + sofa.w / 2 - tw / 2, ty = vert ? sofa.y + sofa.h / 2 - th / 2 : (s === 'N' ? f.y + f.h : f.y - th);
        rug(P, R, Math.min(2.4, R.w - 0.6), Math.min(1.7, R.h - 0.6));
        P.at(R, tx, ty, tw, th, 'Coffee table', 0.42, 'table', 'top at 42 cm', W2(P)[0]);
        P.walls(R, sidesOf(R), 0.85, 0.85, 'Armchair', 0.9, 'chair2', `seat 44 cm · ${P.pal.accent[1]}`, P.pal.accent[0], 'end', { front: 0.5 });
      }
      P.walls(R, sidesOf(R), 0.9, 0.35, 'Bookcase', 2.0, 'shelf', '5 shelves, 200 cm high', W2(P)[0], 'end', { front: 0.5 });
      plant(P, R);
      if (R.dining) {
        const t = tableSet(P, R, 1.4, 0.85, 4, 'Dining table', '4 seats, top at 75 cm', W2(P)[0]);
        if (!t) tableSet(P, R, 0.8, 0.8, 2, 'Dining table', '2 seats', W2(P)[0], true);
      }
      if (R.kitchenette) kitchenRun(P, R, 2.4, true);
    }
  };
  function plant(P, R) {
    const cs = [[R.x + WL + 0.05, R.y + WL + 0.05], [R.x + R.w - WL - 0.5, R.y + WL + 0.05], [R.x + WL + 0.05, R.y + R.h - WL - 0.5], [R.x + R.w - WL - 0.5, R.y + R.h - WL - 0.5]];
    for (let k = 0; k < 4; k++) { const [x, y] = cs[(k + (P.r() * 4 | 0)) % 4]; if (P.at(R, x, y, 0.45, 0.45, 'Pot plant', 1.2, 'plant', P.pick(['fiddle-leaf fig', 'monstera', 'olive tree', 'rubber plant', 'kentia palm']) + ', ≈ 1.2 m', '#6f9e5c')) return; }
  }
  function kitchenRun(P, R, maxL, small) {
    const sides = sidesOf(R).filter(s => true);
    for (const s of sides) {
      const L = Math.min(maxL, lenOf(R, s) - 2 * WL - 0.05);
      if (L < 1.6) continue;
      const g = P.wall(R, s, r10(L), 0.62, '', 0, '', '', '', 'start', { dry: true, front: 0.9 });
      if (!g) continue;
      const vert = s === 'E' || s === 'W', a0 = vert ? g.y : g.x, len = vert ? g.h : g.w;
      const seg = (a, l, n, H, k, info, c, over) => vert ? P.put(R, g.x, a, g.w, l, n, H, k, info, c, s, over) : P.put(R, a, g.y, l, g.h, n, H, k, info, c, s, over);
      const fr = small ? 0 : 0.6;
      if (fr) seg(a0, 0.6, 'Fridge-freezer', 1.85, 'fridge', '60 × 65 cm, 185 cm high', '#e9ecef');
      seg(a0 + fr, len - fr, small ? 'Kitchenette' : 'Worktop & base units', 0.9, 'counter', `${P.pal.kitchen[1]} fronts, ${P.pal.top} worktop at 90 cm, wall cupboards from 1.45 m`, P.pal.kitchen[0]);
      const sp = small ? 0.5 : 0.8;
      seg(a0 + fr + 0.15, sp, 'Sink', 0.9, 'sink', small ? 'single bowl, mixer tap' : '1½-bowl sink with drainer', '#dfe5e8', true);
      if (len - fr > sp + 1.2) seg(a0 + len - 0.75, 0.6, small ? 'Hob (2 rings)' : 'Hob & oven', 0.9, 'hob', small ? 'induction, under-counter fridge below' : 'induction hob, oven under, extractor hood above at 1.55 m', '#3a3d40', true);
      if (!small && len - fr > 2.6) seg(a0 + fr + sp + 0.25, 0.6, 'Dishwasher', 0.85, 'box2', 'integrated, 60 cm', P.pal.kitchen[0], true);
      return g;
    }
    return null;
  }
  T.kitchen = {
    fin: P => P.pal.tile, f(P, R) {
      const g = kitchenRun(P, R, 4.2, false);
      // second run (galley) or a table
      if (g) {
        const s = g.s, across = s === 'N' || s === 'S' ? R.h : R.w;
        if (across >= 2.5) P.wall(R, OPP[s], Math.min(2.4, lenOf(R, s) - 0.4), 0.6, 'Tall units & pantry', 2.1, 'counter', 'larder, microwave & oven housing', P.pal.kitchen[0], 'start', { front: 0.9 });
      }
      if (R.dining || R.w * R.h > 11) { const t = tableSet(P, R, 1.6, 0.9, 6, 'Dining table', '6 seats, top at 75 cm', W2(P)[0]); if (!t) tableSet(P, R, 1.2, 0.8, 4, 'Kitchen table', '4 seats', W2(P)[0]); }
    }
  };
  // try fit-outs in order of preference; a fit-out that misses an essential piece is rolled back
  function fitOut(P, R, options) {
    for (const fn of options) {
      const a = P.items.length, b = R.its.length, c = R.clr.length;
      if (fn() !== false) return true;
      P.items.length = a; R.its.length = b; R.clr.length = c;
    }
    return false;
  }
  const wcAt = (P, R, info, wide) => P.walls(R, sidesOf(R), wide ? 0.45 : 0.4, 0.62, 'WC', 0.42, 'wc', info || 'seat at 42 cm, concealed cistern', '#f4f6f7', 'end', { front: wide ? 0.8 : 0.55 });
  const basinAt = (P, R, w, info, fr) => P.walls(R, sidesOf(R), w || 0.55, 0.42, 'Washbasin', 0.85, 'basin', info || 'rim at 85 cm, mirror cabinet above', '#f4f6f7', 'mid', { front: fr || 0.55 });
  T.bath = {
    fin: P => P.pal.tile, nowin: false, f(P, R) {
      const ls = longSides(R);
      const bath = () => P.walls(R, [...sidesOf(R).filter(s => ls.includes(s)), ...shortSides(R)], 1.7, 0.75, 'Bath', 0.55, 'bath', '170 × 75 cm, rim at 55 cm, shower over, glass screen', '#f4f6f7', 'start', { force: true });
      const shower = sz => P.walls(R, sidesOf(R), sz, sz, 'Shower', 2.0, 'shower', `${cm(sz)} × ${cm(sz)} cm tray, glass screen to 2.0 m`, '#e4eef3', 'end', { force: true });
      if (R.acc) {
        const okA = fitOut(P, R, [() => !!(P.walls(R, sidesOf(R), 0.4, 0.7, 'Accessible WC', 0.48, 'wc', 'seat 48 cm, grab rails at 0.68 m, alarm pull-cord', '#f4f6f7', 'end', { front: 0.8 }) && P.walls(R, sidesOf(R), 0.45, 0.35, 'Basin', 0.75, 'basin', 'rim at 75 cm, knee space under', '#f4f6f7', 'start') && P.walls(R, sidesOf(R), 0.9, 0.9, 'Level-access shower', 0, 'shower', 'flush floor, fold-down seat at 48 cm, grab rails', '#e4eef3', 'mid', { force: true }))]);
        if (okA) { R.info = 'wheelchair-accessible wet room, door opens outwards'; return; }
      }
      // WC & basin are essential; then the biggest bath / shower that still fits
      const ok = fitOut(P, R, [
        ...(R.shower ? [] : [() => !!(bath() && wcAt(P, R) && basinAt(P, R))]),
        () => !!(shower(0.9) && wcAt(P, R) && basinAt(P, R)),
        () => !!(shower(0.8) && wcAt(P, R) && basinAt(P, R, 0.45, 'compact basin, rim at 85 cm', 0.45)),
        () => !!(wcAt(P, R) && basinAt(P, R, 0.45, 'compact basin, rim at 85 cm', 0.45) && P.walls(R, sidesOf(R), 0.8, 0.8, 'Wet-room shower', 0, 'shower', 'level-access floor shower, 80 × 80 cm drained area', '#e4eef3', 'end', { force: true })),
        () => !!(wcAt(P, R) && basinAt(P, R, 0.45, 'compact basin', 0.4)),
      ]);
      if (!ok) wcAt(P, R);
      if (R.laundry) P.walls(R, sidesOf(R), 0.6, 0.6, 'Washing machine', 0.85, 'washer', '7 kg, 60 × 60 cm', '#eef0f2', 'start', { front: 0.6 });
      P.walls(R, sidesOf(R), 0.5, 0.1, 'Heated towel rail', 1.2, 'rail', 'wall-mounted 30–150 cm', '#c9ced3', 'mid', { force: true });
      P.walls(R, sidesOf(R), 0.3, 0.1, 'Extractor fan', 2.3, 'rail', 'ceiling extract 15 l/s, runs on with the light', '#dfe3e6', 'mid', { force: true });
    }
  };
  T.wc = { fin: P => P.pal.tile, f(P, R) { fitOut(P, R, [() => !!(wcAt(P, R, 'seat at 42 cm') && P.walls(R, sidesOf(R), 0.45, 0.3, 'Hand basin', 0.85, 'basin', 'cloakroom basin, rim at 85 cm', '#f4f6f7', 'start', { front: 0.4 })), () => !!wcAt(P, R, 'seat at 42 cm, hand-rinse basin on the cistern')]); } };
  T.hall = {
    fin: P => P.pal.tile === 'terra' ? 'terra' : P.pal.wood, nowin: true, f(P, R) {
      P.walls(R, sidesOf(R), 0.9, 0.35, 'Shoe cabinet', 1.0, 'box', 'top at 1.0 m, mirror above', W2(P)[0], 'start', { front: 0.6 });
      P.walls(R, sidesOf(R), 0.8, 0.25, 'Coat hooks', 1.7, 'rail', 'hooks at 1.70 m', '#8a8f94', 'end', { front: 0.6, force: true });
    }
  };
  T.landing = { fin: P => P.pal.bedFloor, nowin: false, f() { } };
  T.utility = {
    fin: P => P.pal.tile, f(P, R) {
      P.walls(R, sidesOf(R), 0.6, 0.6, 'Washing machine', 0.85, 'washer', '8 kg front loader', '#eef0f2', 'start', { front: 0.7 });
      P.walls(R, sidesOf(R), 0.6, 0.6, 'Tumble dryer', 0.85, 'washer', 'heat-pump dryer', '#eef0f2', 'start', { front: 0.7 });
      P.walls(R, sidesOf(R), 0.6, 0.5, 'Utility sink', 0.9, 'sink', 'deep ceramic sink', '#e6eaec', 'end', { front: 0.6 });
      P.walls(R, sidesOf(R), 0.5, 0.35, 'Boiler', 1.6, 'box', 'wall-hung combi boiler at 1.2–1.9 m', '#f1f1f1', 'end', { force: true });
    }
  };
  T.study = {
    fin: P => P.pal.wood, f(P, R) {
      const d = P.walls(R, sidesOf(R).reverse(), 1.4, 0.7, 'Desk', 0.75, 'desk', '140 × 70 cm, top at 75 cm, monitor arm', W2(P)[0], 'mid', { front: 0.8 });
      if (d) chairAt(P, R, d);
      P.walls(R, sidesOf(R), 1.6, 0.35, 'Bookshelves', 2.1, 'shelf', 'floor-to-ceiling 210 cm', W2(P)[0], 'start', { front: 0.5 });
      P.walls(R, sidesOf(R), 0.85, 0.85, 'Reading chair', 0.9, 'chair2', P.pal.accent[1], P.pal.accent[0], 'end', { front: 0.3 });
    }
  };
  T.store = { fin: 'conc', nowin: true, f(P, R) { for (const s of sidesOf(R)) P.wall(R, s, Math.max(0.6, lenOf(R, s) - 1.2), 0.45, 'Shelving', 2.0, 'shelf', 'steel shelving, 5 levels to 2.0 m', '#a9adb1', 'end', { force: true }); } };
  T.entry = { fin: P => P.pal.tile === 'terra' ? 'terra' : 'tileG', nowin: true, f(P, R) { P.walls(R, sidesOf(R), 0.6, 0.35, 'Shoe rack & coat hooks', 1.7, 'box', 'hooks at 1.7 m', W2(P)[0], 'end', { front: 0.6, force: true }); } };
  T.balcony = {
    fin: 'deck', f(P, R) {
      P.at(R, R.x + 0.3, R.y + R.h / 2 - 0.3, 0.6, 0.6, 'Bistro table', 0.72, 'rtable', 'folding metal, Ø 60 cm', '#4f5b5e');
      P.at(R, R.x + 1.0, R.y + R.h / 2 - 0.22, 0.44, 0.44, 'Chair', 0.8, 'chair', 'folding', '#4f5b5e');
      P.at(R, R.x + R.w - 0.6, R.y + 0.15, 0.4, 0.4, 'Planter', 0.6, 'plant', 'herbs & geraniums', '#6f9e5c');
    }
  };

  // ------------------------------------------------------------------ rooms: work, care, learning, eating, …
  function deskPods(P, R, info) {
    // pods of 4 desks (2 × 2), 3.2 × 1.6 m, with chairs; 1.2 m aisles
    let n = 0;
    P.grid(R, 3.2, 2.9, 1.4, 1.3, 0.5, (x, y) => {
      if (!P.free(R, x, y, 3.2, 2.9)) return false;
      for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
        const dx = x + i * 1.6, dy = y + 0.65 + j * 0.8;
        P.put(R, dx, dy, 1.6, 0.8, 'Desk', 0.74, 'desk', (info || 'sit-stand desk 160 × 80 cm, 65–125 cm') + ', 27-inch monitor', '#e9e4da');
        P.put(R, dx + 0.55, j ? dy + 0.85 : dy - 0.6, 0.55, 0.55, 'Task chair', 1.0, 'chair', 'adjustable seat 42–54 cm', '#3e454c');
        n++;
      }
    });
    return n;
  }
  T.openoffice = {
    fin: P => P.pal.office, f(P, R) {
      const n = deskPods(P, R);
      R.info = `${n} workstations, ≈ ${Math.round(R.w * R.h / Math.max(1, n))} m² each`;
      for (let k = 0; k < Math.max(1, Math.round(R.w * R.h / 120)); k++) P.walls(R, sidesOf(R), 1.6, 0.5, 'Storage lockers', 1.2, 'box', 'personal lockers, 120 cm', '#bfc4c8', P.r(), { front: 0.9 });
      for (let k = 0; k < Math.round(R.w * R.h / 90); k++) P.at(R, R.x + 0.4 + P.r() * (R.w - 1.2), R.y + 0.4 + P.r() * (R.h - 1.2), 0.5, 0.5, 'Planter', 1.4, 'plant', 'zamioculcas / sansevieria', '#6f9e5c');
    }
  };
  T.meeting = {
    fin: P => P.pal.office, f(P, R) {
      const seats = Math.max(4, Math.min(16, Math.floor((R.w * R.h) / 2.4)));
      const L = Math.max(1.2, Math.min(Math.max(R.w, R.h) - 1.6, seats / 2 * 0.65)), Wd = 1.0;
      tableSet(P, R, R.w >= R.h ? L : Wd, R.w >= R.h ? Wd : L, seats, 'Meeting table', `${seats} seats, top at 74 cm`, '#ddd6c8');
      P.walls(R, shortSides(R), 1.4, 0.1, 'Display screen', 1.5, 'screen', '75-inch screen, centre at 1.5 m, video-conference camera', '#24292e', 'mid', { force: true });
      R.info = `${seats} seats · glass partitions, acoustic ceiling`;
    }
  };
  T.office1 = {
    fin: P => P.pal.office, f(P, R) {
      const d = P.walls(R, sidesOf(R).reverse(), 1.6, 0.8, 'Desk', 0.74, 'desk', '160 × 80 cm', W2(P)[0], 'mid', { front: 0.9 });
      if (d) chairAt(P, R, d);
      P.walls(R, sidesOf(R), 1.2, 0.45, 'Filing cabinets', 1.3, 'box', '3 × 4-drawer', '#b9bec3', 'start', { front: 0.7 });
      if (R.w * R.h >= 16) tableSet(P, R, 0.9, 0.9, 3, 'Small meeting table', 'Ø 90 cm', W2(P)[0], true);
      else if (d) P.walls(R, sidesOf(R), 0.5, 0.5, 'Visitor chair', 0.85, 'chair2', 'seat 45 cm', '#7d858c', 'mid', { front: 0.3 });
    }
  };
  T.pantry = {
    fin: 'vinylG', f(P, R) {
      kitchenRun(P, R, 3.0, false);
      tableSet(P, R, 1.6, 0.8, 6, 'Table', 'staff break table', '#e7e1d6') || tableSet(P, R, 0.8, 0.8, 3, 'Table', 'Ø 80 cm', '#e7e1d6', true);
    }
  };
  T.toilets = {
    fin: 'tileG', nowin: true, f(P, R) {
      // cubicles 0.9 × 1.6 along the longest wall, basins opposite
      if (/accessible/i.test(R.n)) P.walls(R, shortSides(R), 1.6, 2.2, 'Accessible WC', 0.48, 'cubicle', 'accessible cubicle 160 × 220 cm: WC seat 48 cm, grab rails, basin at 75 cm, alarm pull-cord', '#e3eef6', 'end', { force: true });
      const s = longSides(R)[0], L = lenOf(R, s) - 0.3, n = Math.max(1, Math.floor(L / 0.95));
      for (let k = 0; k < n; k++) P.wall(R, s, 0.9, 1.55, 'WC cubicle', 2.0, 'cubicle', 'cubicle 90 × 155 cm, partitions 2.0 m', '#eef1f3', 'start');
      for (let k = 0; k < Math.max(1, Math.floor(n / 2)); k++) P.wall(R, OPP[s], 0.6, 0.45, 'Washbasin', 0.85, 'basin', 'sensor tap, hand dryer', '#f4f6f7', 'start', { front: 0.5 });
      R.info = `${n} cubicle${n > 1 ? 's' : ''}, ${Math.max(1, Math.floor(n / 2))} basin${n > 3 ? 's' : ''}`;
    }
  };
  T.accwc = {
    fin: 'tileG', nowin: true, f(P, R) {
      P.walls(R, sidesOf(R), 0.4, 0.75, 'Accessible WC', 0.48, 'wc', 'seat 48 cm, centre 45 cm from the side wall, fold-down & fixed grab rails at 0.68 m, alarm pull-cord', '#f4f6f7', 'end', { front: 0.95 });
      P.walls(R, sidesOf(R), 0.45, 0.35, 'Basin', 0.75, 'basin', 'rim at 72–75 cm, knee space under, reachable from the WC', '#f4f6f7', 'start');
      const d = Math.min(1.5, R.w - 0.2, R.h - 0.2);
      P.marks.push({ x: R.x + R.w / 2 - d / 2, y: R.y + R.h / 2 - d / 2, w: d, h: d, n: 'Wheelchair turning circle', info: `Ø ${cm(d)} cm kept clear`, circle: true });
      R.info = `${cm(R.w)} × ${cm(R.h)} cm, door opens outwards, emergency alarm`;
    }
  };
  T.cleaner = {
    fin: 'tileG', nowin: true, f(P, R) {
      P.walls(R, sidesOf(R), 0.5, 0.45, 'Cleaner’s sink', 0.6, 'sink', 'low bucket sink, rim at 60 cm', '#e6eaec', 'start', { force: true });
      P.walls(R, sidesOf(R), Math.min(1.2, Math.max(R.w, R.h) - 0.8), 0.4, 'Mop & chemical shelving', 1.8, 'shelf', 'ventilated, locked', '#a9adb1', 'end', { force: true });
      R.info = 'cleaner’s cupboard, one per floor';
    }
  };
  T.eriser = {
    fin: 'conc', nowin: true, f(P, R) {
      P.walls(R, sidesOf(R), Math.min(1.2, Math.max(R.w, R.h) - 0.4), 0.25, 'Distribution boards', 1.9, 'panel', `floor DB: lighting & power circuits with RCBOs, sub-meter · fed from the main switch room`, '#9aa4ab', 'start', { force: true });
      P.walls(R, sidesOf(R), 0.6, 0.6, 'Data cabinet', 2.0, 'panel', '42U comms rack, fibre from the main comms room, floor switch & Wi-Fi controller', '#3d4348', 'end', { force: true });
      R.info = 'electrical & data riser · 1-hour fire-rated, sealed at each floor';
    }
  };
  T.switch = {
    fin: 'epoxy', nowin: true, f(P, R) {
      P.walls(R, longSides(R), Math.min(3.6, Math.max(R.w, R.h) - 1.4), 0.6, 'Main LV switchboard', 2.2, 'panel', 'incoming supply, main breaker, meters & sub-mains to every riser · 1.0 m clear in front', '#8d979e', 'mid', { force: true, front: 1.0 });
      P.walls(R, sidesOf(R), 0.6, 0.3, 'Water meter & stopcock', 1.0, 'panel', 'incoming water main, backflow valve', '#5d8fb3', 'start', { force: true });
      P.walls(R, sidesOf(R), 0.6, 0.3, 'Fire-alarm & BMS panel', 1.6, 'panel', 'building-management system, fire-alarm repeater', '#b8463a', 'end', { force: true });
      R.info = 'mains intake · switch room, 2-hour fire-rated, door opens outwards';
    }
  };
  T.reception = {
    fin: P => P.S.grp === 'Health' ? 'vinylH' : 'stone', f(P, R) {
      const d = P.walls(R, ['N', 'E', 'W'], Math.min(3.2, R.w * 0.5), 0.8, 'Reception desk', 1.1, 'counter', 'counter at 1.10 m with a 0.75 m wheelchair section', '#d9d2c4', 'mid', { front: 1.2 });
      if (d) chairAt(P, R, d);
      let k = 0;
      for (const s of ['W', 'E', 'N']) if (P.wall(R, s, 2.0, 0.6, 'Waiting seats', 0.8, 'bench', '4 linked seats, seat 45 cm', '#5a7a8c', 'mid', { front: 0.8 })) k++;
      plant(P, R);
    }
  };
  T.waiting = {
    fin: P => P.S.grp === 'Health' ? 'vinylH' : 'vinylG', f(P, R) {
      let n = 0;
      P.grid(R, 2.0, 0.6, 0.3, 1.1, 0.8, (x, y) => { if (!P.free(R, x, y, 2.0, 0.6)) return false; P.put(R, x, y, 2.0, 0.6, 'Seating row', 0.8, 'bench', '4 seats, 45 cm', '#5a7a8c'); n += 4; });
      R.info = `≈ ${n} seats`;
    }
  };
  T.classroom = {
    fin: 'lino', f(P, R) {
      // board on a short wall, desks facing it
      const bs = R.w >= R.h ? (R.win.includes('W') ? 'E' : 'W') : (R.win.includes('N') ? 'S' : 'N');
      P.wall(R, bs, Math.min(4.0, lenOf(R, bs) - 1.0), 0.08, 'Whiteboard / smart board', 2.1, 'screen', 'board 0.9–2.1 m above the floor', '#f7f7f7', 'mid', { force: true });
      const vert = bs === 'E' || bs === 'W';
      const sub = vert ? { x: R.x + (bs === 'W' ? 2.0 : 0.6), y: R.y + 0.6, w: R.w - 2.6, h: R.h - 1.2 } : { x: R.x + 0.6, y: R.y + (bs === 'N' ? 2.0 : 0.6), w: R.w - 1.2, h: R.h - 2.6 };
      const td = P.wall(R, bs === 'W' ? 'N' : bs === 'E' ? 'N' : 'W', 1.2, 0.7, 'Teacher’s desk', 0.75, 'desk', '120 × 70 cm', W2(P)[0], bs === 'E' || bs === 'S' ? 'end' : 'start', { front: 0.6 });
      let n = 0;
      const cw = vert ? 1.2 : 1.2, ch = 0.5;
      const S2 = { ...sub, its: R.its, clr: R.clr };
      P.grid(Object.assign(Object.create(null), R, { x: sub.x, y: sub.y, w: sub.w, h: sub.h }), vert ? 0.5 : 1.2, vert ? 1.2 : 0.5, vert ? 0.85 : 0.7, vert ? 0.7 : 0.85, 0.1, (x, y) => {
        const w = vert ? 0.5 : 1.2, h = vert ? 1.2 : 0.5;
        if (!P.free(R, x, y, w, h)) return false;
        P.put(R, x, y, w, h, 'Pupil desk (2 places)', 0.71, 'desk', '120 × 50 cm, top at 71 cm', '#d9c7a5');
        for (let k = 0; k < 2; k++) {
          const cx = vert ? x + (bs === 'W' ? 0.52 : -0.42) : x + 0.1 + k * 0.6, cy = vert ? y + 0.1 + k * 0.6 : y + (bs === 'N' ? 0.52 : -0.42);
          if (P.free(R, cx, cy, 0.4, 0.4)) P.put(R, cx, cy, 0.4, 0.4, 'Pupil chair', 0.8, 'chair', 'seat at 43 cm', P.pal.kids[0]);
        }
        n += 2;
      });
      P.walls(R, [OPP[bs]], Math.min(3.0, lenOf(R, OPP[bs]) - 0.6), 0.45, 'Cupboards & coat pegs', 1.0, 'box', 'low storage, pegs at 1.3 m', '#c9b48e', 'mid');
      R.info = `${n} pupil places`;
    }
  };
  T.lab = {
    fin: 'vinylB', f(P, R) {
      let n = 0;
      P.grid(R, 3.0, 1.5, 1.2, 1.2, 0.8, (x, y) => { if (!P.free(R, x, y, 3.0, 1.5)) return false; P.put(R, x, y, 3.0, 1.5, 'Lab bench', 0.9, 'counter', 'chemical-resistant top at 90 cm, gas & sink, 4–6 places', '#cfd7db'); P.put(R, x + 1.3, y + 0.5, 0.4, 0.5, 'Sink', 0.9, 'sink', 'lab sink', '#e6eaec', null, true); n += 6; });
      P.walls(R, sidesOf(R), 1.5, 0.8, 'Fume cupboard', 2.4, 'box', 'ducted, sash opening 50 cm', '#e0e4e6', 'end', { front: 1.0, force: true });
      R.info = `${n} places`;
    }
  };
  T.ward = {
    fin: 'vinylH', f(P, R) {
      // beds head-to-wall on both long walls, 3.6 m bed centres
      const ls = longSides(R);
      let n = 0;
      for (const s of ls) for (let k = 0; k < 12; k++) {
        const b = P.wall(R, s, 1.0, 2.2, 'Hospital bed', 0.55, 'bed', 'adjustable 40–80 cm, side rails, oxygen & suction on the bed-head panel', '#f2f4f6', 'start', { front: 0.9 });
        if (!b) break;
        n++;
        P.wall(R, s, 0.5, 0.5, 'Bedside locker', 0.85, 'box', 'with overbed table', '#cad3d8', 'start');
        P.wall(R, s, 0.4, 0.1, 'Curtain track', 2.2, 'rail', 'ceiling-hung privacy curtain', '#a9c3cf', 'start', { force: true });
      }
      R.info = `${n} beds`;
    }
  };
  T.patientroom = {
    fin: 'vinylH', f(P, R) {
      const n = R.beds || 1;
      for (let k = 0; k < n; k++) P.walls(R, sidesOf(R), 1.0, 2.2, 'Hospital bed', 0.55, 'bed', 'electric bed 40–80 cm, nurse-call, oxygen outlet', '#f2f4f6', k ? 'end' : 'start', { front: 1.0, keep: 0.4 });
      P.walls(R, sidesOf(R), 0.6, 0.6, 'Visitor chair', 0.9, 'chair2', 'wipe-clean vinyl', '#7ea1b3', 'mid', { front: 0.2 });
      R.info = `${n} bed${n > 1 ? 's' : ''}`;
    }
  };
  T.theatre = {
    fin: 'vinylH', nowin: true, f(P, R) {
      const cx = R.x + R.w / 2, cy = R.y + R.h / 2;
      P.at(R, cx - 0.3, cy - 1.0, 0.6, 2.0, 'Operating table', 0.9, 'bed', 'height 65–110 cm, tilting', '#9fb6c2');
      P.put(R, cx - 0.8, cy - 0.8, 1.6, 1.6, 'Surgical lights', 2.0, 'lamp', 'ceiling pendant, 2 lamp heads at ≈ 2.0 m', '#f5e9a8', null, true);
      P.walls(R, sidesOf(R), 0.8, 0.6, 'Anaesthesia machine', 1.5, 'box', 'ventilator & monitors', '#b7c4cc', 'mid', { force: true });
      P.walls(R, sidesOf(R), 1.2, 0.6, 'Instrument table', 0.95, 'counter', 'stainless steel, 95 cm', '#d7dde1', 'start', { force: true });
      R.info = 'laminar-flow ceiling, 3.0 m clear, positive pressure';
    }
  };
  T.consult = {
    fin: 'vinylH', f(P, R) {
      const d = P.walls(R, sidesOf(R).reverse(), 1.4, 0.7, 'Desk', 0.74, 'desk', 'with PC', '#e7e2d8', 'start', { front: 0.8 }); if (d) chairAt(P, R, d);
      P.walls(R, sidesOf(R), 1.9, 0.65, 'Examination couch', 0.7, 'bed', 'height-adjustable 55–90 cm, paper roll', '#9fb6c2', 'end', { front: 0.6 });
      P.walls(R, sidesOf(R), 0.5, 0.4, 'Clinical basin', 0.9, 'basin', 'elbow tap', '#f4f6f7', 'mid', { force: true });
    }
  };
  T.imaging = {
    fin: 'vinylH', nowin: true, f(P, R) {
      const cx = R.x + R.w / 2, cy = R.y + R.h / 2, mri = /MRI/.test(R.n), ct = /CT/.test(R.n);
      if (mri) P.at(R, cx - 1.1, cy - 1.2, 2.2, 2.4, 'MRI scanner', 2.2, 'machine', '1.5 T magnet, 2.2 m high, 5-gauss line kept clear', '#e3e8eb');
      else if (ct) P.at(R, cx - 1.0, cy - 0.5, 2.0, 1.0, 'CT gantry', 1.9, 'machine', '70 cm bore', '#e3e8eb');
      else P.at(R, cx - 0.4, cy - 1.0, 0.8, 2.0, 'X-ray table', 0.75, 'bed', 'floating table top', '#e3e8eb');
      if (mri || ct) P.at(R, cx - 0.3, cy + (mri ? 1.2 : 0.5), 0.6, 2.0, 'Patient table', 0.9, 'bed', 'motorised', '#c5d3da');
      R.info = 'lead-lined walls, control room behind leaded glass';
    }
  };
  T.dorm = {
    fin: 'vinylG', f(P, R) {
      let n = 0;
      for (const s of longSides(R)) for (let k = 0; k < 10; k++) { if (!P.wall(R, s, 0.9, 2.0, R.bunk ? 'Bunk bed' : 'Single bed', R.bunk ? 1.6 : 0.5, 'bed', R.bunk ? '2 berths, top bunk at 1.3 m' : '90 × 200 cm', P.pal.linen2[0], 'start', { front: 0.8 })) break; n++; P.wall(R, s, 0.5, 0.5, 'Locker', 1.8, 'box', 'personal locker', '#b0b8bf', 'start', { force: true }); }
      R.info = `${R.bunk ? n * 2 : n} beds`;
    }
  };
  T.cell = {
    fin: 'conc', f(P, R) {
      P.walls(R, sidesOf(R), 2.0, 0.8, R.bunk ? 'Bunk' : 'Bed', 0.45, 'bed', 'steel frame fixed to the wall', '#aab1b6', 'start');
      P.walls(R, sidesOf(R), 0.4, 0.55, 'Steel WC & basin', 0.42, 'wc', 'combination unit', '#c9ced2', 'end');
      R.info = 'single cell ≈ ' + Math.round(R.w * R.h) + ' m²';
    }
  };
  T.ckitchen = {
    fin: 'tileG', f(P, R) {
      const ls = longSides(R);
      const line = P.wall(R, ls[0], Math.min(lenOf(R, ls[0]) - 1.6, 6.0), 0.9, 'Cooking line', 0.9, 'counter', 'ranges, fryers, chargrill under an extraction canopy at 2.1 m', '#c7cdd1', 'mid', { force: true, front: 1.2 });
      if (line) for (let k = 0; k < Math.floor((Math.max(line.w, line.h) - 0.2) / 0.9); k++) {
        const vert = line.w < line.h, x = vert ? line.x : line.x + 0.1 + k * 0.9, y = vert ? line.y + 0.1 + k * 0.9 : line.y;
        P.put(R, x, y, vert ? line.w : 0.8, vert ? 0.8 : line.h, ['Gas range', 'Fryer', 'Chargrill', 'Combi oven', 'Wok burner', 'Bain-marie'][k % 6], 0.9, 'hob', 'commercial, 90 cm', '#3a3d40', ls[0], true);
      }
      P.wall(R, ls[1], Math.min(lenOf(R, ls[1]) - 1.2, 3.6), 0.7, 'Prep tables', 0.9, 'counter', 'stainless steel, 90 cm, shelf under', '#d7dde1', 'start', { force: true, front: 1.0 });
      P.walls(R, [ls[1], ...shortSides(R)], 1.2, 0.7, 'Dishwash station', 0.9, 'sink', 'pass-through dishwasher & pre-rinse', '#d7dde1', 'end', { force: true });
      P.walls(R, shortSides(R), 1.4, 0.7, 'Fridges', 1.95, 'fridge', 'upright reach-in fridges', '#e9ecef', 'start', { force: true });
    }
  };
  T.coldroom = { fin: 'tileG', nowin: true, f(P, R) { for (const s of sidesOf(R)) P.wall(R, s, Math.max(0.6, lenOf(R, s) - 1.0), 0.45, 'Shelving', 1.9, 'shelf', 'stainless shelving, 0–4 °C', '#bcc8cc', 'end', { force: true }); R.info = 'walk-in cold room, 0–4 °C'; } };
  T.dining = {
    fin: P => P.S.kind === 'canteen' ? 'vinylG' : P.pal.wood, f(P, R) {
      let n = 0;
      const big = R.canteen;
      // clearances: chair zone 0.5 m each side + 0.6 m (restaurant) / 1.0 m (canteen, people passing behind) between chair backs
      P.grid(R, big ? 2.4 : 0.9, big ? 0.8 : 0.9, big ? 1.2 : 1.6, big ? 2.0 : 1.6, 1.0, (x, y) => {
        const w = big ? 2.4 : 0.9, h = big ? 0.8 : 0.9;
        if (!P.free(R, x, y, w, h)) return false;
        const t = P.put(R, x, y, w, h, big ? 'Canteen table' : 'Table for 4', 0.75, big ? 'table' : 'rtable', big ? '8 seats' : 'Ø 90 cm', big ? '#e7e1d6' : W2(P)[0]);
        n += chairsAround(P, R, t, big ? 8 : 4, big ? '#c9573f' : W2(P)[0]).length;
      });
      R.info = `${n} covers`;
    }
  };
  T.bar = {
    fin: P => P.pal.wood, f(P, R) {
      const b = P.walls(R, sidesOf(R), Math.min(6, lenOf(R, 'N') * 0.6), 0.7, 'Bar counter', 1.1, 'counter', 'counter at 1.10 m, back bar & bottle display behind', '#6b4a35', 'mid', { front: 1.2, force: true });
      if (b) { const n = Math.floor(Math.max(b.w, b.h) / 0.6); for (let k = 0; k < n; k++) { const vert = b.w < b.h, x = vert ? (b.s === 'W' ? b.x + b.w + 0.1 : b.x - 0.5) : b.x + 0.1 + k * 0.6, y = vert ? b.y + 0.1 + k * 0.6 : (b.s === 'N' ? b.y + b.h + 0.1 : b.y - 0.5); P.at(R, x, y, 0.4, 0.4, 'Bar stool', 0.75, 'rtable', 'seat at 75 cm', '#2f2f2f'); } }
      P.grid(R, 0.7, 0.7, 1.6, 1.6, 1.1, (x, y) => { if (!P.free(R, x - 0.6, y - 0.6, 1.9, 1.9)) return false; const t = P.put(R, x, y, 0.7, 0.7, 'Table for 2', 0.75, 'rtable', 'Ø 70 cm', W2(P)[0]); chairsAround(P, R, t, 2); });
    }
  };
  T.gym = {
    fin: 'rubber', f(P, R) {
      const ws = R.win[0] || 'N';
      for (let k = 0; k < 8; k++) if (!P.wall(R, ws, 0.9, 2.0, k % 3 === 2 ? 'Cross-trainer' : 'Treadmill', 1.6, 'machine', k % 3 === 2 ? 'stride 50 cm' : 'belt 55 × 150 cm, deck at 22 cm', '#4a5157', 'start', { front: 1.0, force: true })) break;
      P.walls(R, sidesOf(R), 2.4, 0.9, 'Dumbbell rack', 0.9, 'shelf', '2–40 kg', '#2f3438', 'mid', { front: 1.5 });
      P.walls(R, sidesOf(R), 3.0, 0.1, 'Mirror wall', 2.0, 'rail', 'mirrors 0.3–2.3 m', '#cfe3ec', 'mid', { force: true });
      P.grid(R, 1.4, 2.2, 1.0, 1.0, 1.2, (x, y, i) => { if (!P.free(R, x, y, 1.4, 2.2)) return false; P.put(R, x, y, 1.4, 2.2, ['Squat rack', 'Cable machine', 'Leg press', 'Rowing machine', 'Bench press', 'Spin bike'][(i + y | 0) % 6], 2.2, 'machine', 'free floor kept 0.9 m around each station', '#5d666d'); });
    }
  };
  T.studio = { fin: 'maple', f(P, R) { let n = 0; P.walls(R, sidesOf(R), Math.min(6, lenOf(R, 'N') - 1), 0.1, 'Mirror wall', 2.0, 'rail', 'mirrors 0.3–2.3 m, ballet barre at 1.0 m', '#cfe3ec', 'mid', { force: true }); P.grid(R, 0.65, 1.85, 0.5, 0.5, 1.0, (x, y) => { if (!P.free(R, x, y, 0.65, 1.85)) return false; P.put(R, x, y, 0.65, 1.85, 'Mat', 0.01, 'rug', '185 × 65 cm', P.pal.accent[0]); n++; }); R.info = `${n} mat places`; } };
  T.plant = {
    fin: 'epoxy', nowin: true, f(P, R) {
      const L = ['Boiler', 'Boiler', 'Circulation pumps', 'Water tank', 'Switchgear panels', 'Sprinkler valve set', 'Air-handling unit', 'Pressurisation unit', 'Standby generator', 'Fuel tank'];
      const H = { Boiler: 1.8, 'Water tank': 2.4, 'Switchgear panels': 2.2, 'Air-handling unit': 2.0, 'Standby generator': 2.3, 'Fuel tank': 1.5 };
      let k = 0;
      P.grid(R, 2.0, 1.4, 1.2, 1.2, 0.9, (x, y) => { if (!P.free(R, x, y, 2.0, 1.4)) return false; const n = L[k++ % L.length]; P.put(R, x, y, n === 'Water tank' ? 1.6 : 2.0, n === 'Water tank' ? 1.4 : 1.2, n, H[n] || 1.4, n === 'Water tank' || n === 'Fuel tank' ? 'tank' : 'machine', '1.0 m service clearance kept all round', n === 'Switchgear panels' ? '#9aa4ab' : '#b3bcc2'); });
    }
  };
  T.archive = { fin: 'epoxy', nowin: true, f(P, R) { let n = 0; P.grid(R, 0.6, Math.min(8, R.h - 2), 0.9, 0.8, 0.9, (x, y, i, j, nx, ny) => { const h = Math.min(8, R.h - 2); if (!P.free(R, x, y, 0.6, h)) return false; P.put(R, x, y, 0.6, h, 'Mobile shelving', 2.2, 'shelf', 'rolling archive stacks, 7 shelves to 2.2 m', '#aab2b8'); n++; }); R.info = `${n} shelving runs`; } };
  T.engines = {
    fin: 'epoxy', f(P, R) {
      let n = 0;
      P.grid(R, 2.55, Math.min(9.5, R.h - 1.6), 2.0, 1, 0.9, (x, y) => { if (!P.free(R, x, y, 2.55, Math.min(9.5, R.h - 1.6))) return false; P.put(R, x, y, 2.55, Math.min(9.0, R.h - 1.8), 'Fire engine', 3.3, 'truck', 'pump ladder, 2.55 × 9 m, 3.3 m high · doors 4.5 m wide × 4.3 m high', '#c8312b', 'S'); n++; });
      P.walls(R, ['N'], 3.0, 0.6, 'Hose & equipment racks', 2.2, 'shelf', 'breathing apparatus, hoses, PPE', '#b0b5b9', 'mid', { force: true });
      R.info = `${n} appliance bays`;
    }
  };
  T.garage = { fin: 'conc', f(P, R) { P.walls(R, ['N', 'W', 'E'], 1.8, 4.5, 'Car', 1.5, 'car', 'parked car 1.8 × 4.5 m', P.pick(['#5b6f86', '#a3a9ae', '#8e3b3b', '#2f3a40', '#e8e8e4']), 'mid'); P.walls(R, sidesOf(R), 1.8, 0.5, 'Workbench & tools', 0.9, 'counter', 'pegboard above', '#b48a60', 'end', { force: true }); } };
  T.corridor = { fin: P => P.S.grp === 'Health' ? 'vinylH' : P.S.kind === 'flats' || P.S.kind === 'hotel' ? 'carpetG' : 'vinylG', nowin: false, f() { } };
  T.lobby = { fin: 'stone', f(P, R) { P.walls(R, sidesOf(R), Math.min(2.4, Math.max(0.8, lenOf(R, 'N') - 1.6)), 0.3, 'Letterboxes', 1.6, 'box', 'one per flat, 0.4–1.6 m', '#9aa3aa', 'mid', { force: true, front: 0.9 }); plant(P, R); } };
  T.stair = { fin: 'conc', nowin: true, f(P, R) { stair(P, R); } };
  T.lift = {
    fin: 'conc', nowin: true, f(P, R) {
      const cw = R.w - 0.5, cd = R.h - 0.5, a = cw * cd;
      // rated load from the car area (EN 81-20 table 6), 75 kg a person
      const kg = a >= 3.2 ? 2000 : a >= 2.6 ? 1600 : a >= 2.4 ? 1275 : a >= 2.0 ? 1000 : a >= 1.66 ? 800 : 630, pers = Math.floor(kg / 75);
      const role = R.lk === 'fire' ? 'firefighting lift: fire-fighters’ switch, protected lobby, own power supply, reaches the top in 60 s'
        : R.lk === 'bed' ? 'bed lift for a patient trolley + 2 staff' : R.lk === 'goods' ? 'goods / service lift for trolleys, deliveries & waste' : 'passenger lift, accessible controls at 0.9–1.2 m';
      P.put(R, R.x + 0.25, R.y + 0.25, cw, cd, R.n, 2.3, 'lift', `car ${cm(cw)} × ${cm(cd)} cm, ${kg} kg / ${pers} persons, doors ${R.w >= 2.4 ? 110 : 90} cm · ${role}`, R.lk === 'fire' ? '#e2c4c0' : '#c9ced3');
    }
  };
  T.riser = { fin: 'conc', nowin: true, f(P, R) { P.put(R, R.x + 0.1, R.y + 0.1, R.w - 0.2, R.h - 0.2, 'Services riser', 0, 'riser', 'water, drainage, electrical & data risers, fire-rated', '#d4d6d8'); } };
  T.lliftlobby = { fin: 'stone', nowin: true, f() { } };
  function stair(P, R) {
    // two flights with a half landing (or one straight flight in a house)
    const hor = R.w >= R.h, L = hor ? R.w : R.h, Wd = hor ? R.h : R.w;
    const rise = P.H, n = Math.max(12, Math.round(rise / 0.175)), going = R.straight ? 0.25 : 0.28;
    const info = `${n} risers of ${cm(rise / n)} cm, goings ${cm(going)} cm, flight width ${cm(R.straight ? Wd - 0.1 : Wd / 2 - 0.1)} cm, handrail at 90 cm`;
    P.put(R, R.x + 0.05, R.y + 0.05, R.w - 0.1, R.h - 0.1, R.straight ? 'Staircase' : R.scissor ? 'Scissor stair' : 'Stair (2 flights + landing)', rise, 'stair', R.scissor ? `two interlocking fire-separated stairs in one shaft, ${n} risers of ${cm(rise / n)} cm each, separate exits at ground level` : info, '#ece9e2', hor ? 'h' : 'v');
  }
  T.void = { fin: 'conc', nowin: true, f(P, R) { P.put(R, R.x + 0.1, R.y + 0.1, R.w - 0.2, R.h - 0.2, R.n, 0, 'void', 'open to the floor below, glass balustrade 1.1 m', '#ffffff', null, true); } };

  // ------------------------------------------------------------------ shops & services
  const SHOP = [
    [/bakery|sweet|patisser|cake/i, (P, R) => { counter(P, R, 'Display counter', 'glass-fronted, 1.05 m, bread shelves behind'); wallShelves(P, R, 'Bread shelves', 1.8); cafeTables(P, R, 2); }],
    [/pharm|chemist/i, (P, R) => { counter(P, R, 'Dispensary counter', '1.0 m, prescriptions behind'); gondolas(P, R, 'Gondola shelving', 1.5, 'health & beauty, 4 shelves'); wallShelves(P, R, 'Wall shelving', 2.0); }],
    [/grocer|supermarket|hypermarket|convenience|market|food store/i, (P, R) => { checkouts(P, R); gondolas(P, R, 'Grocery aisle', 1.8, 'double-sided, 5 shelves to 1.8 m'); wallShelves(P, R, 'Chillers', 2.0, 'refrigerated multideck, 0–4 °C', '#d8e8ef'); }],
    [/caf|coffee|tea house|tea/i, (P, R) => { counter(P, R, 'Coffee bar', 'espresso machine, cake display, counter 1.05 m'); cafeTables(P, R, 99); }],
    [/restaurant|food court|fast food|diner|grill|pizza|kebab|bistro|canteen/i, (P, R) => { counter(P, R, 'Service counter', 'order & pick-up, 1.05 m'); diningTables(P, R); }],
    [/cloth|fashion|shoe|department|boutique|sportswear/i, (P, R) => { counter(P, R, 'Till point', '1.0 m'); rails(P, R); wallShelves(P, R, 'Wall display', 2.2); fitting(P, R); }],
    [/barber|beauty|salon|hair|nail/i, (P, R) => { salon(P, R); }],
    [/bank/i, (P, R) => { counter(P, R, 'Teller counters', 'security glazing, 1.1 m'); P.walls(R, sidesOf(R), 0.8, 0.6, 'ATM', 1.6, 'machine', 'cash machine, screen at 1.2 m', '#4b5a66', 'start', { force: true, front: 0.9 }); seatsRow(P, R, 'Waiting seats'); }],
    [/electron|mobile|phone|computer/i, (P, R) => { counter(P, R, 'Sales & repair counter', '1.0 m'); tablesDisplay(P, R, 'Display table', 'phones & laptops on charge, 90 cm'); wallShelves(P, R, 'Wall display', 2.0); }],
    [/book/i, (P, R) => { counter(P, R, 'Till', '1.0 m'); gondolas(P, R, 'Bookcases', 1.6, 'double-sided, 5 shelves'); tablesDisplay(P, R, 'New-titles table', '80 cm'); }],
    [/florist|flower/i, (P, R) => { counter(P, R, 'Work bench', 'arranging bench 90 cm'); tablesDisplay(P, R, 'Bucket display', 'stepped flower stand'); wallShelves(P, R, 'Cold display', 2.0, 'flower chiller 4–8 °C', '#d8e8ef'); }],
    [/optic/i, (P, R) => { counter(P, R, 'Fitting desk', '75 cm with mirrors'); wallShelves(P, R, 'Frame display', 2.0, 'lit frame walls'); }],
    [/laund/i, (P, R) => { for (const s of sidesOf(R)) for (let k = 0; k < 8; k++) if (!P.wall(R, s, 0.7, 0.75, k % 2 ? 'Dryer' : 'Washer', 1.0, 'washer', k % 2 ? 'coin dryer 14 kg' : 'coin washer 9 kg', '#e8ecef', 'start', { force: true, front: 1.0 })) break; tablesDisplay(P, R, 'Folding table', '90 cm'); }],
    [/gym|fitness/i, (P, R) => T.gym.f(P, R)],
    [/yoga|dance|martial|boxing/i, (P, R) => T.studio.f(P, R)],
    [/dental|dentist/i, (P, R) => dentalChairs(P, R)],
    [/clinic|medical|lab|diagnos|vet/i, (P, R) => T.consult.f(P, R)],
    [/school|coaching|language|tuition|academy/i, (P, R) => T.classroom.f(P, R)],
    [/car deal|showroom/i, (P, R) => { P.grid(R, 2.0, 4.6, 1.6, 1.6, 1.0, (x, y) => { if (!P.free(R, x, y, 2.0, 4.6)) return false; P.put(R, x, y, 1.9, 4.6, 'Display car', 1.5, 'car', '1.9 × 4.6 m', P.pick(['#c0392b', '#2c3e50', '#bdc3c7', '#f1f1f1', '#27ae60'])); }); counter(P, R, 'Sales desk', '75 cm'); }],
  ];
  function counter(P, R, n, info) {
    const L = clamp(lenOf(R, 'E') * 0.6, 1.2, 4.0);
    const c = P.walls(R, ['E', 'W', 'N'], r10(L), 0.7, n, 1.0, 'counter', info, '#cdbb9d', 'start', { front: 1.0, force: true });
    if (c) P.clear(R, ...Object.values(front(c.x, c.y, c.w, c.h, c.s, 0.9)));
    return c;
  }
  function wallShelves(P, R, n, H, info, c) { for (const s of ['N', 'W', 'E']) P.wall(R, s, Math.max(0.9, Math.min(4.8, lenOf(R, s) - 1.4)), 0.5, n, H, 'shelf', info || `wall shelving to ${H} m`, c || '#c9b89a', 'mid', { front: 0.9 }); }
  function gondolas(P, R, n, H, info) { let k = 0; P.grid(R, Math.min(6, Math.max(1.2, R.w - 3.0)), 0.9, 1.4, 1.5, 1.2, (x, y, i, j, nx) => { const w = Math.min(6, Math.max(1.2, R.w - 3.0)); if (!P.free(R, x, y, w, 0.9)) return false; P.put(R, x, y, w, 0.9, n, H, 'shelf', info, '#d3c3a5'); k++; }, 1.4); return k; }
  function checkouts(P, R) { for (let k = 0; k < Math.max(1, Math.floor(R.w / 4)); k++) P.wall(R, 'S', 0.9, 2.0, 'Checkout', 0.9, 'counter', 'belt & scanner, 90 cm, bagging area', '#bfc5ca', 'end', { front: 0.2 }); }
  function cafeTables(P, R, max) { let k = 0; P.grid(R, 0.7, 0.7, 1.2, 1.2, 1.1, (x, y) => { if (k >= max || !P.free(R, x - 0.5, y - 0.5, 1.7, 1.7)) return false; const t = P.put(R, x, y, 0.7, 0.7, 'Café table', 0.75, 'rtable', 'Ø 70 cm, 2 seats', W2(P)[0]); chairsAround(P, R, t, 2); k++; }); }
  function diningTables(P, R) { P.grid(R, 0.8, 0.8, 1.4, 1.4, 1.1, (x, y, i) => { if (!P.free(R, x - 0.5, y - 0.5, 1.8, 1.8)) return false; const t = P.put(R, x, y, 0.8, 0.8, 'Table', 0.75, 'table', '80 × 80 cm, 4 covers', W2(P)[0]); chairsAround(P, R, t, 4); }); }
  function rails(P, R) { P.grid(R, 1.5, 0.6, 1.2, 1.2, 1.2, (x, y) => { if (!P.free(R, x, y, 1.5, 0.6)) return false; P.put(R, x, y, 1.5, 0.6, 'Clothes rail', 1.5, 'rail', 'garment rail at 1.5 m', '#8d8d8d'); }); }
  function fitting(P, R) { for (let k = 0; k < 2; k++) P.walls(R, ['N', 'W'], 1.0, 1.2, 'Fitting room', 2.1, 'cubicle', '100 × 120 cm with curtain & mirror', '#e8dfd2', 'end', { force: true, front: 0.8 }); }
  function seatsRow(P, R, n) { P.walls(R, sidesOf(R), 1.8, 0.55, n, 0.8, 'bench', '3 seats, 45 cm', '#5a7a8c', 'mid', { front: 0.6 }); }
  function tablesDisplay(P, R, n, info) { P.grid(R, 1.6, 0.9, 1.5, 1.5, 1.4, (x, y) => { if (!P.free(R, x, y, 1.6, 0.9)) return false; P.put(R, x, y, 1.6, 0.9, n, 0.9, 'table', info, '#d8c8a8'); }); }
  function salon(P, R) {
    for (const s of ['N', 'W', 'E']) for (let k = 0; k < 6; k++) { const m = P.wall(R, s, 1.0, 0.35, 'Mirror station', 1.9, 'rail', 'mirror & shelf at 0.8–1.9 m', '#cfe3ec', 'start', { force: true, front: 1.3 }); if (!m) break; const f = front(m.x, m.y, m.w, m.h, s, 0.75); P.at(R, f.x + (f.w > f.h ? 0.2 : 0.05), f.y + (f.w > f.h ? 0.05 : 0.2), 0.6, 0.6, 'Styling chair', 1.0, 'chair2', 'hydraulic, seat 45–60 cm', '#2f2f2f'); }
    P.walls(R, sidesOf(R), 1.2, 0.9, 'Basin unit', 0.9, 'sink', 'backwash basins', '#eaeaea', 'end', { force: true });
    seatsRow(P, R, 'Waiting sofa');
  }
  function dentalChairs(P, R) {
    P.grid(R, 3.2, 3.4, 0.3, 0.3, 0.2, (x, y) => { if (!P.free(R, x + 1.1, y + 0.6, 0.75, 2.0)) return false; P.put(R, x + 1.1, y + 0.6, 0.75, 2.0, 'Dental chair', 0.8, 'bed', 'patient chair, seat 40–80 cm, operating light above', '#7fb7be'); P.at(R, x + 0.3, y + 0.8, 0.5, 0.5, 'Operator stool', 0.6, 'chair', 'saddle stool', '#3e454c'); P.at(R, x + 2.0, y + 2.2, 0.9, 0.5, 'Cabinet & sink', 0.9, 'counter', 'sterile instruments', '#e7ebee'); });
  }
  T.shop = {
    fin: P => P.pick(['stone', 'conc', 'tileW', 'oak']), f(P, R) {
      const s = SHOP.find(([re]) => re.test(R.n));
      (s ? s[1] : (P2, R2) => { counter(P2, R2, 'Counter', '1.0 m'); wallShelves(P2, R2, 'Shelving', 2.0); gondolas(P2, R2, 'Display unit', 1.4, 'island display'); })(P, R);
    }
  };
  T.backroom = { fin: 'vinylG', nowin: true, f(P, R) { P.walls(R, sidesOf(R), Math.max(0.8, Math.min(3, lenOf(R, 'N') - 1)), 0.5, 'Stock shelving', 2.1, 'shelf', '5 levels', '#aab2b8', 'end', { force: true }); P.walls(R, sidesOf(R), 1.0, 0.6, 'Staff table', 0.75, 'table', 'with kettle', '#d8cfbf', 'start'); } };

  // ------------------------------------------------------------------ halls
  T.auditorium = {
    fin: 'red', nowin: true, f(P, R) {
      // stage / screen on the far short side, rows of seats facing it, aisles every 14 seats
      const hor = R.w >= R.h, L = hor ? R.w : R.h, Wd = hor ? R.h : R.w;
      const stageD = R.cinema ? 1.2 : clamp(L * 0.22, 4, 14), pitch = R.cinema ? 1.05 : 0.9, sw = 0.52;
      const st = hor ? { x: R.x + 0.2, y: R.y + 0.2, w: stageD, h: Wd - 0.4 } : { x: R.x + 0.2, y: R.y + 0.2, w: Wd - 0.4, h: stageD };
      P.put(R, st.x, st.y, st.w, st.h, R.cinema ? 'Screen' : 'Stage', R.cinema ? 0 : 1.0, R.cinema ? 'screen' : 'stage', R.cinema ? `screen ${Math.round(Wd * 0.8)} m wide, bottom edge at 1.2 m, viewing distance ${Math.round(L * 0.25)}–${Math.round(L * 0.95)} m` : 'stage floor at 1.0 m, proscenium, fly tower above', R.cinema ? '#2b2b2b' : '#7a5a40');
      let n = 0;
      const a0 = (hor ? R.x : R.y) + 0.2 + stageD + (R.cinema ? 3.0 : 2.0), a1 = Math.min((hor ? R.x + R.w : R.y + R.h) - 1.6, a0 + (R.cinema ? 20 : 30) * pitch);
      const sp0 = (hor ? R.y : R.x) + 1.3, sp1 = (hor ? R.y + R.h : R.x + R.w) - 1.3, spMax = R.cinema ? 26 : 42;
      const b0 = sp1 - sp0 > spMax ? (sp0 + sp1) / 2 - spMax / 2 : sp0, b1 = sp1 - sp0 > spMax ? (sp0 + sp1) / 2 + spMax / 2 : sp1, span = b1 - b0;
      const perBlock = 14, blocks = Math.max(1, Math.round(span / (perBlock * sw + 1.2)));
      const blockW = (span - (blocks - 1) * 1.2) / blocks, seatsPer = Math.floor(blockW / sw);
      for (let a = a0; a + 0.5 <= a1; a += pitch) for (let bk = 0; bk < blocks; bk++) for (let s = 0; s < seatsPer; s++) {
        const b = b0 + bk * (blockW + 1.2) + s * sw;
        if (hor) P.put(R, a, b, 0.5, sw - 0.04, 'Seat', 0.85, 'seat', `upholstered tip-up seat, width ${cm(sw)} cm, row pitch ${cm(pitch)} cm, stepped rows (rise ≈ 15 cm)`, R.cinema ? '#2f3b52' : '#8a2b2b');
        else P.put(R, b, a, sw - 0.04, 0.5, 'Seat', 0.85, 'seat', `upholstered tip-up seat, width ${cm(sw)} cm, row pitch ${cm(pitch)} cm`, R.cinema ? '#2f3b52' : '#8a2b2b');
        n++;
      }
      R.info = `${n} seats · stepped floor, aisles 1.2 m`;
    }
  };
  T.sports = {
    fin: R => 'maple', f(P, R) {
      // the biggest court that fits, with run-off; retractable seating along one long side
      const hor = R.w >= R.h, L = hor ? R.w : R.h, Wd = hor ? R.h : R.w;
      const courts = [[40, 20, 'Handball / futsal court', '40 × 20 m'], [28, 15, 'Basketball court', '28 × 15 m, rim at 3.05 m'], [18, 9, 'Volleyball court', '18 × 9 m, net at 2.43 m'], [13.4, 6.1, 'Badminton court', '13.4 × 6.1 m, net at 1.55 m']];
      for (const [cl, cw, n, info] of courts) {
        if (cl + 2 > L - 0.4 || cw + 2 > Wd - 0.4) continue;
        const nc = cl < 20 ? Math.max(1, Math.floor((L - 1) / (cl + 2))) : 1, seatD = Wd - cw - 2 >= 4 ? Math.min(6, Wd - cw - 2.4) : 0;
        for (let k = 0; k < nc; k++) {
          const ox = (hor ? R.x : R.y) + (L - nc * (cl + 2)) / 2 + 1 + k * (cl + 2), oy = (hor ? R.y : R.x) + (Wd - cw - seatD) / 2 + (hor ? 0 : 0);
          P.marks.push(hor ? { x: ox, y: oy, w: cl, h: cw, n, info } : { x: oy, y: ox, w: cw, h: cl, n, info });
        }
        if (seatD) { const sy = (hor ? R.y : R.x) + Wd - seatD - 0.3; P.put(R, hor ? R.x + 2 : sy, hor ? sy : R.y + 2, hor ? R.w - 4 : seatD, hor ? seatD : R.h - 4, 'Retractable seating', 2.6, 'bleacher', `${Math.round((L - 4) / 0.5) * Math.floor(seatD / 0.8)} seats in ${Math.floor(seatD / 0.8)} stepped rows`, '#3f6f99'); }
        R.info = `${nc} × ${n.toLowerCase()} · clear height ${(P.H - 0.5).toFixed(1)} m`;
        return;
      }
      T.gym.f(P, R);
    }
  };
  T.pool = {
    fin: 'tileW', f(P, R) {
      const hor = R.w >= R.h, L = hor ? R.w : R.h, Wd = hor ? R.h : R.w;
      const pl = L >= 29 ? 25 : Math.max(4, Math.round(L - 4)), lanes = Math.max(1, Math.min(8, Math.floor((Wd - 5) / 2.5)));
      const pw = Wd >= 7.5 ? lanes * 2.5 : Math.max(1.5, Wd - 1.4), deck = (Wd - pw) / 2;
      const x = (hor ? R.x : R.y) + (L - pl) / 2, y = (hor ? R.y : R.x) + deck;
      const it = P.put(R, hor ? x : y, hor ? y : x, hor ? pl : pw, hor ? pw : pl, Wd >= 7.5 ? `${pl} m pool` : 'Plunge / hydrotherapy pool', Wd >= 7.5 ? -1.8 : -1.2, 'pool', Wd >= 7.5 ? `${lanes} lanes × 2.5 m, depth 1.2–2.0 m, water 28 °C` : `depth 1.2 m, water 34 °C`, '#7cc3e0');
      R.info = `${pl} × ${r10(pw)} m pool, deck ${r10(deck)} m`;
    }
  };
  T.ice = { fin: 'ice', f(P, R) { P.marks.push({ x: R.x + 1, y: R.y + 1, w: R.w - 2, h: R.h - 2, n: 'Ice rink', info: 'ice 4 cm thick at −5 °C, boards 1.07 m', rink: true }); R.info = 'ice pad, dasher boards & glass'; } };
  T.worship = {
    fin: P => /mosque/i.test(P.S.name) ? 'carpetS' : 'stone', f(P, R) {
      const nm = P.S.name || '', hor = R.w >= R.h;
      if (/mosque/i.test(nm)) {
        // prayer rows parallel to the qibla wall (the far short wall); mihrab & minbar on it
        const qs = hor ? 'W' : 'N';
        P.wall(R, qs, 1.2, 0.6, 'Mihrab', 3.0, 'niche', 'prayer niche marking the qibla', '#c9a227', 'mid', { force: true });
        P.wall(R, qs, 1.0, 2.5, 'Minbar', 3.5, 'stair', 'pulpit with 9 steps', '#7a5a40', 0.7, { force: true });
        let n = 0;
        for (let a = 2.5; a < (hor ? R.w : R.h) - 1.5; a += 1.2) { P.marks.push(hor ? { x: R.x + a, y: R.y + 0.5, w: 0.03, h: R.h - 1.0, n: 'Prayer row', info: 'row spacing 1.2 m' } : { x: R.x + 0.5, y: R.y + a, w: R.w - 1.0, h: 0.03, n: 'Prayer row', info: 'row spacing 1.2 m' }); n++; }
        P.walls(R, [OPP[qs]], 3.0, 0.4, 'Shoe racks', 1.2, 'shelf', 'at the entrance', '#8d6e52', 'mid', { force: true });
        R.info = `${n} prayer rows · ≈ ${Math.round((R.w - 1) * (R.h - 3) / 0.75)} worshippers`;
      } else if (/temple|shrine|pagoda/i.test(nm)) {
        P.wall(R, hor ? 'W' : 'N', Math.min(4, (hor ? R.h : R.w) - 2), 2.0, 'Shrine', 2.5, 'altar', 'raised sanctum with deity image, oil lamps', '#c9a227', 'mid', { force: true });
        tablesDisplay(P, R, 'Offering table', 'flowers, incense & fruit, 90 cm');
        R.info = 'open hall, worshippers sit on mats';
      } else {
        // nave: altar at the far end, pews either side of a central aisle
        const as = hor ? 'W' : 'N';
        P.wall(R, as, Math.min(4, (hor ? R.h : R.w) - 2), 1.8, /synagogue/i.test(nm) ? 'Bimah & ark' : 'Altar & sanctuary', 1.0, 'altar', 'raised 3 steps (≈ 45 cm)', '#d9c38f', 'mid', { force: true });
        let n = 0;
        const span = hor ? R.h : R.w, aisle = 1.6, pewL = Math.min(5, (span - aisle - 2.0) / 2);
        if (pewL >= 1.4) for (let a = 3.6; a < (hor ? R.w : R.h) - 2.4; a += 0.95) for (const side of [0, 1]) {
          const b = (hor ? R.y : R.x) + (side ? span / 2 + aisle / 2 : span / 2 - aisle / 2 - pewL);
          P.put(R, hor ? R.x + a : b, hor ? b : R.y + a, hor ? 0.5 : pewL, hor ? pewL : 0.5, 'Pew', 0.9, 'bench', `${Math.floor(pewL / 0.5)} seats, seat 45 cm, pitch 95 cm`, '#8a6446');
          n += Math.floor(pewL / 0.5);
        }
        R.info = `${n} seats in pews`;
      }
    }
  };
  T.stalls = {
    fin: 'conc', f(P, R) {
      let n = 0;
      P.grid(R, 2.4, 2.0, 3.0, 0.2, 1.5, (x, y, i, j) => { if (!P.free(R, x, y, 2.4, 2.0)) return false; P.put(R, x, y, 2.4, 2.0, 'Market stall', 0.9, 'stall', P.pick(['vegetables', 'fruit', 'spices & dried goods', 'fish on ice', 'meat & poultry', 'bread', 'cheese & dairy', 'flowers', 'household goods', 'textiles']) + ' · counter at 90 cm', ['#e8b04a', '#d97a3d', '#7fb069', '#5aa0c8'][n++ % 4]); });
      R.info = `${n} stalls, 3 m aisles`;
    }
  };
  T.racking = {
    fin: 'epoxy', nowin: true, f(P, R) {
      // double-sided pallet racking runs across the hall, 3.0 m reach-truck aisles; dock doors on the street side
      const H = P.H, levels = Math.max(2, Math.floor((H - 1.0) / 1.6)), runL = R.h - 9.0;
      let n = 0;
      if (runL > 3) for (let x = R.x + 1.2; x + 2.2 < R.x + R.w - 1.0; x += 2.2 + 3.0) { P.put(R, x, R.y + 1.0, 2.2, runL, 'Pallet racking', levels * 1.6, 'rack', `double-sided, ${levels} beam levels to ${r10(levels * 1.6)} m, ${Math.floor(runL / 2.8) * 3 * 2 * levels} pallet places`, '#e07b39'); n += Math.floor(runL / 2.8) * 3 * 2 * levels; }
      const docks = R.y + R.h > P.D - 0.05 ? Math.max(1, Math.floor(R.w / 4.5) - 1) : 0;
      for (let k = 0; k < docks; k++) { const x = R.x + 1.5 + k * 4.5; P.marks.push({ x, y: R.y + R.h - 6.5, w: 3.0, h: 6.0, n: 'Staging lane', info: 'goods in / out' }); P.doorOn(R, 'S', (k + 0.5) / docks, 3.0, 'dock'); }
      R.info = `≈ ${n.toLocaleString()} pallet places` + (docks ? ` · ${docks} dock doors 3 × 3 m with levellers` : '');
    }
  };
  T.production = {
    fin: 'epoxy', f(P, R) {
      let k = 0;
      const M = ['CNC machining centre', 'Assembly station', 'Press', 'Packaging machine', 'Robot cell', 'Inspection bench', 'Mixer', 'Filling line'];
      P.grid(R, 3.0, 2.4, 2.0, 2.4, 1.5, (x, y) => { if (!P.free(R, x, y, 3.0, 2.4)) return false; const n = M[(k++ + (P.r() * 3 | 0)) % M.length]; P.put(R, x, y, 3.0, 2.4, n, 2.3, 'machine', 'yellow walkway lines 1.2 m, 1 m guard zone', '#7c8d99'); });
      P.marks.push({ x: R.x + 0.6, y: R.y + R.h / 2 - 0.6, w: R.w - 1.2, h: 1.2, n: 'Walkway', info: 'pedestrian route, painted yellow' });
      R.info = `${k} machines / stations`;
    }
  };
  T.parking = {
    fin: 'deckP', nowin: true, f(P, R) {
      // 2.5 × 5.0 m bays either side of 6 m aisles, columns every third bay
      let n = 0;
      R.clr.length = 0;     // doors open onto the first aisle
      for (let y = R.y + 0.2, first = true; y + 11.0 <= R.y + R.h - 0.2; first = false) {
        const dbl = !first && y + 16.0 <= R.y + R.h - 0.2, mod = dbl ? 16.0 : 11.0;
        const rows = first ? [y + 6.0] : dbl ? [y, y + 11.0] : [y + 6.0];
        const aisleY = first || !dbl ? y : y + 5.0;
        for (let x = R.x + 0.4; x + 2.5 <= R.x + R.w - 0.4; x += 2.5) {
          for (const yy of rows) {
            if (!P.free(R, x, yy, 2.5, 5.0)) continue;
            P.put(R, x, yy, 2.5, 5.0, 'Parking bay', 0, 'bay', '2.5 × 5.0 m, clear height 2.2 m', '#ffffff', null, true);
            n++;
            if (P.r() < 0.62) P.put(R, x + 0.35, yy + 0.3, 1.8, 4.4, 'Parked car', 1.5, 'car', '≈ 1.8 × 4.4 m', P.pick(['#5b6f86', '#a3a9ae', '#8e3b3b', '#2f3a40', '#e8e8e4', '#3b5e3b', '#c7a64a']), yy < aisleY ? 'N' : 'S', true);
          }
          if (Math.round((x - R.x - 0.4) / 2.5) % 3 === 2) for (const yy of rows) P.put(R, x + 2.2, (yy < aisleY ? yy + 5.0 : yy) - 0.3, 0.6, 0.6, 'Column', P.H, 'col', '60 × 60 cm concrete column', '#8f9499', null, true);
        }
        P.marks.push({ x: R.x + 0.4, y: aisleY, w: R.w - 0.8, h: 6.0, n: 'Driving aisle', info: '6.0 m two-way aisle, 10 km/h', arrow: true });
        y += mod;
      }
      R.info = `${n} bays (2.5 × 5.0 m) · clear height 2.2 m · ramp gradient 1:7`;
    }
  };
  T.concourse = {
    fin: 'stone', f(P, R) {
      P.walls(R, ['N'], Math.min(8, R.w - 4), 0.9, 'Ticket office', 1.1, 'counter', 'counters with hearing loops', '#cdbb9d', 0.2, { front: 1.5, force: true });
      for (let k = 0; k < 4; k++) P.wall(R, 'N', 0.6, 0.5, 'Ticket machine', 1.8, 'machine', 'touch screen at 1.1 m', '#3b5f8a', 0.7, { force: true, front: 0.9 });
      P.marks.push({ x: R.x + R.w * 0.55, y: R.y + R.h * 0.2, w: 0.4, h: R.h * 0.5, n: 'Ticket gates', info: 'barrier line, wide gate 90 cm for wheelchairs & luggage' });
      P.grid(R, 2.0, 0.6, 0.6, 1.2, 2.5, (x, y) => { if (x > R.x + R.w * 0.5 || !P.free(R, x, y, 2.0, 0.6)) return false; P.put(R, x, y, 2.0, 0.6, 'Seating', 0.8, 'bench', '4 seats', '#5a7a8c'); });
      P.walls(R, ['S', 'E'], 3.0, 2.0, 'Kiosk', 2.4, 'stall', 'newsagent / coffee kiosk', '#e8b04a', 0.8, { force: true });
      R.info = 'departure boards above, stairs & lifts to the platforms';
    }
  };
  T.library = {
    fin: P => P.pal.carpet, f(P, R) {
      let n = 0;
      P.grid(R, 0.6, Math.min(4.5, R.h * 0.45), 1.3, 1.4, 1.2, (x, y) => { const h = Math.min(4.5, R.h * 0.45); if (x > R.x + R.w * 0.65 || !P.free(R, x, y, 0.6, h)) return false; P.put(R, x, y, 0.6, h, 'Bookstack', 1.9, 'shelf', `double-sided, 6 shelves to 1.9 m, ≈ ${Math.round(h * 2 * 6 * 30)} books`, W2(P)[0]); n++; });
      P.grid(R, 1.6, 0.9, 1.4, 1.4, 1.2, (x, y) => { if (x < R.x + R.w * 0.65 || !P.free(R, x - 0.5, y - 0.5, 2.6, 1.9)) return false; const t = P.put(R, x, y, 1.6, 0.9, 'Reading table', 0.75, 'table', '4 places, lamps', W2(P)[0]); chairsAround(P, R, t, 4); });
      R.info = `${n} bookstacks`;
    }
  };
  T.gallery = {
    fin: 'oak', f(P, R) {
      P.grid(R, 1.2, 0.7, 2.6, 2.6, 2.0, (x, y) => { if (!P.free(R, x, y, 1.2, 0.7)) return false; P.put(R, x, y, 1.2, 0.7, P.pick(['Display case', 'Plinth', 'Vitrine']), 1.0, 'box', 'glass case, objects at 1.0–1.5 m, 200 lux', '#e8e2d6'); });
      for (const s of ['N', 'S', 'W', 'E']) P.wall(R, s, Math.min(4, lenOf(R, s) - 2), 0.05, 'Hanging wall', 2.5, 'rail', 'paintings centred at 1.55 m', '#d8d1c3', 'mid', { force: true });
      P.at(R, R.x + R.w / 2 - 0.9, R.y + R.h / 2 - 0.25, 1.8, 0.5, 'Bench', 0.45, 'bench', 'visitor bench', '#7a5a40');
    }
  };
  T.courtroom = {
    fin: 'carpetG', f(P, R) {
      const hor = R.w >= R.h;
      P.wall(R, hor ? 'W' : 'N', Math.min(4, (hor ? R.h : R.w) - 2), 1.2, 'Judge’s bench', 1.1, 'counter', 'raised 45 cm', '#6e4b33', 'mid', { force: true });
      P.walls(R, hor ? ['N'] : ['W'], 3.2, 1.6, 'Jury box', 0.9, 'bench', '12 seats in 2 rows', '#8a6446', 0.15, { force: true });
      tableSet(P, R, 2.4, 0.8, 0, 'Counsel tables', 'prosecution & defence', '#8a6446', false, R.x + R.w * (hor ? 0.45 : 0.5), R.y + R.h * (hor ? 0.5 : 0.42));
      P.grid(R, 3.0, 0.5, 1.0, 0.45, 1.0, (x, y) => { if ((hor ? x < R.x + R.w * 0.62 : y < R.y + R.h * 0.62) || !P.free(R, x, y, 3.0, 0.5)) return false; P.put(R, x, y, 3.0, 0.5, 'Public bench', 0.85, 'bench', '6 seats', '#8a6446'); });
    }
  };
  T.chamber = {
    fin: 'red', f(P, R) {
      P.wall(R, 'N', Math.min(5, R.w - 2), 1.2, 'Speaker’s / mayor’s dais', 1.1, 'counter', 'raised 60 cm', '#6e4b33', 'mid', { force: true });
      let n = 0;
      for (let rr = 0; rr < 6; rr++) { const y = R.y + 2.8 + rr * 1.1; if (y + 0.6 > R.y + R.h - 1.5) break; const w = Math.min(R.w - 2, 4 + rr * 1.6); const x = R.x + R.w / 2 - w / 2; if (P.free(R, x, y, w, 0.6)) { P.put(R, x, y, w, 0.6, 'Members’ desks', 0.75, 'desk', `${Math.floor(w / 0.75)} seats with microphones, tier ${rr + 1}`, '#8a6446'); n += Math.floor(w / 0.75); } }
      R.info = `${n} members’ seats, public gallery above`;
    }
  };
  T.counters = {
    fin: 'stone', f(P, R) {
      let n = 0;
      for (let k = 0; k < 12; k++) { const c = P.wall(R, 'N', 1.6, 0.8, `Counter ${k + 1}`, 1.1, 'counter', 'service counter with screen, 75 cm accessible section', '#cdbb9d', 'start', { force: true, front: 1.6 }); if (!c) break; n++; P.put(R, c.x + 0.55, c.y + 0.85, 0.5, 0.5, 'Client chair', 0.8, 'chair', '', '#5a7a8c', null, true); }
      P.wall(R, 'S', 0.5, 0.4, 'Queue-ticket machine', 1.5, 'machine', 'touch screen at 1.1 m', '#3b5f8a', 'start', { force: true });
      T.waiting.f(P, R);
      R.info = `${n} counters`;
    }
  };
  T.ambulance = { fin: 'epoxy', f(P, R) { P.grid(R, 2.4, 6.5, 1.5, 1, 0.8, (x, y) => { if (!P.free(R, x, y, 2.4, 6.5)) return false; P.put(R, x, y, 2.3, 6.4, 'Ambulance', 2.9, 'truck', '2.3 × 6.4 m, 2.9 m high', '#f2f2f2'); }); } };
  T.greenhouse = { fin: 'gravel', f(P, R) { let n = 0; P.grid(R, Math.min(20, R.w - 2), 1.6, 1.0, 0.8, 0.8, (x, y) => { const w = Math.min(20, R.w - 2); if (!P.free(R, x, y, w, 1.6)) return false; P.put(R, x, y, w, 1.6, 'Growing bench', 0.8, 'bench', 'rolling bench at 80 cm, drip irrigation', '#7fb069'); n++; }); R.info = `${n} benches, heating pipes under`; } };
  T.barn = {
    fin: 'straw', f(P, R) {
      const animals = !/hay|machin|equip|store/i.test(P.S.name);
      if (animals) {
        P.marks.push({ x: R.x + R.w / 2 - 2.0, y: R.y + 0.5, w: 4.0, h: R.h - 1.0, n: 'Feed passage', info: '4 m, tractor access for feeding' });
        let n = 0;
        for (const side of [0, 1]) P.grid({ ...R, x: side ? R.x + R.w / 2 + 2.2 : R.x + 0.3, w: R.w / 2 - 2.5, its: R.its, clr: R.clr }, 2.4, 1.2, 0.05, 0.05, 0.1, (x, y) => { if (!P.free(R, x, y, 2.4, 1.2)) return false; P.put(R, x, y, 2.4, 1.15, 'Cow cubicle', 1.2, 'stall', 'cubicle 2.4 × 1.2 m, rubber mattress, neck rail at 1.2 m', '#c7a46a'); n++; });
        R.info = `${n} cubicles · ${n} cows`;
      } else {
        P.grid(R, 2.5, 4.8, 1.5, 1.5, 1.0, (x, y, i) => { if (!P.free(R, x, y, 2.5, 4.8)) return false; P.put(R, x, y, 2.5, 4.8, i % 3 === 0 ? 'Tractor' : i % 3 === 1 ? 'Trailer' : 'Hay bales', i % 3 === 2 ? 2.4 : 3.0, i % 3 === 2 ? 'box' : 'truck', i % 3 === 2 ? 'round bales stacked 2 high' : '2.5 × 4.8 m', i % 3 === 0 ? '#3a7d44' : i % 3 === 1 ? '#a33' : '#d9bf73'); });
      }
    }
  };
  T.roof = { fin: 'membrane', nowin: true, f() { } };
  T.hotelroom = {
    fin: P => P.pal.carpet, f(P, R) {
      // bathroom pod at the corridor side, bed facing the window
      const cs = R.cside, bw = 2.2, bd = Math.min(2.4, R.w - 1.2);
      bed(P, R, R.w >= 3.6 ? 1.8 : 1.4, R.w >= 3.6 ? 'King-size bed' : 'Double bed', P.pal.linen, [R.w >= R.h ? 'N' : 'E', 'W', 'E', 'N', 'S']);
      const d = P.walls(R, sidesOf(R).reverse(), 1.2, 0.5, 'Desk', 0.74, 'desk', 'with chair, kettle & safe', W2(P)[0], 'mid', { front: 0.7 });
      if (d) chairAt(P, R, d);
      P.walls(R, sidesOf(R), 0.8, 0.85, 'Armchair', 0.9, 'chair2', P.pal.accent[1], P.pal.accent[0], 'end', { front: 0.2 });
      P.walls(R, sidesOf(R), 1.0, 0.6, 'Wardrobe & luggage rack', 2.1, 'robe', 'iron & hairdryer inside', W2(P)[0], 'start', { front: 0.7 });
    }
  };

  // ------------------------------------------------------------------ layout helpers
  // allocate weighted pieces along strips: strips = [{x0, x1, y0, y1}] (horizontal strips)
  // share pieces (weights ws) between strips in proportion to strip area, then split each strip by weight
  function alloc(strips, ws, minW, mins) {
    minW = minW || 2.4;
    strips = strips.filter(st => st.x1 - st.x0 >= Math.min(minW, 2.0));
    const out = [];
    if (!strips.length || !ws.length) return out;
    const A = strips.map(st => (st.x1 - st.x0) * (st.y1 - st.y0)), At = A.reduce((a, b) => a + b, 0), N = ws.length;
    // largest-remainder counts, capped by how many minimum-width pieces a strip can hold
    const cap = strips.map(st => Math.max(1, Math.floor((st.x1 - st.x0) / minW)));
    const raw = A.map(a => N * a / At), cnt = raw.map((v, i) => Math.min(cap[i], Math.floor(v)));
    let left = N - cnt.reduce((a, b) => a + b, 0);
    const ord = raw.map((v, i) => [v - Math.floor(v), i]).sort((a, b) => b[0] - a[0]);
    for (let guard = 0; left > 0 && guard < 50; guard++) { let moved = false; for (const [, i] of ord) { if (left > 0 && cnt[i] < cap[i]) { cnt[i]++; left--; moved = true; } } if (!moved) break; }
    let k = 0;
    strips.forEach((st, si) => {
      const n = cnt[si];
      if (!n || k >= N) { out.push({ x: st.x0, y: st.y0, w: st.x1 - st.x0, h: st.y1 - st.y0, strip: st, filler: true }); return; }
      const idx = []; for (let q = 0; q < n && k < N; q++) idx.push(k++);
      const L = st.x1 - st.x0;
      // proportional widths, but no piece narrower than its minimum (the others give way)
      let wsz = idx.map(q => ws[q]), fixed = idx.map(() => false);
      // minimums only when they leave the flexible pieces at least as much as they need themselves
      const useMins = mins && idx.reduce((a, q) => a + mins[q], 0) <= L * 0.92;
      for (let it = 0; it < 3 && useMins; it++) {
        const freeL = L - idx.reduce((a, q, m) => a + (fixed[m] ? mins[q] : 0), 0), tw2 = idx.reduce((a, q, m) => a + (fixed[m] ? 0 : wsz[m]), 0) || 1;
        let changed = false;
        idx.forEach((q, m) => { if (!fixed[m] && freeL * wsz[m] / tw2 < mins[q]) { fixed[m] = true; changed = true; } });
        if (!changed) break;
      }
      if (fixed.every(Boolean)) fixed = idx.map(() => false);
      const freeL = L - idx.reduce((a, q, m) => a + (fixed[m] ? mins[q] : 0), 0), tw = idx.reduce((a, q, m) => a + (fixed[m] ? 0 : wsz[m]), 0) || 1;
      let x = st.x0;
      idx.forEach((q, m) => { const w = m === idx.length - 1 ? st.x1 - x : fixed[m] ? mins[q] : Math.max(0.5, freeL * wsz[m] / tw); out.push({ x, y: st.y0, w, h: st.y1 - st.y0, strip: st, k: q }); x += w; });
    });
    return out;
  }
  // a leftover piece of floor becomes a store / plant room
  function filler(P, p, cor) {
    // spare floor: big pieces extend the building's main use, small ones are stores / plant
    const a = p.w * p.h, z = P.fillZ;
    if (a > 120 && z && !/^(stair|lift|plant|store)$/.test(z.t)) { const R = P.room(p.x, p.y, p.w, p.h, (z.base || z.n).replace(/ \d.*$/, '') + (z.big ? ' (continued)' : ''), z.t, Object.assign({ cside: p.strip && p.strip.cside }, z.o)); if (cor) P.link(R, cor, z.big ? 1.8 : 0.9); return R; }
    const R = P.room(p.x, p.y, p.w, p.h, a > 30 ? (a > 120 ? 'Storage' : P.S.q === 0 ? 'Bicycle store & plant room' : 'Plant & storage') : 'Store', a > 30 && a <= 120 ? 'plant' : 'store');
    if (cor) P.link(R, cor, 0.9); return R;
  }
  // ------------------------------------------------------------------ vertical transport & services (one policy per building)
  // Lifts: any non-residential building of 2+ levels needs an accessible lift (step-free access to every floor);
  //   flats from 4 storeys (3-storey walk-ups only sometimes); about one passenger lift per 4,000 m² of offices / 6,000 m² of flats.
  // Firefighting lift + dry riser when the top floor is more than 18 m up; a wet riser above 50 m.
  // A second escape stair above 11 m (non-residential) / 18 m (flats), or when a floor is long enough for travel distance to need it.
  // Hospitals & care homes get a bed lift; hotels, hospitals, big shops & industry a goods / service lift.
  function vt(P) {
    const S = P.S;
    if (S._vt) return S._vt;
    const use = S.use || '', F = S.F || 1, bas = S.bas || 0, area = S.W * S.D, levels = F + bas;
    const topH = S.topH !== undefined ? S.topH : (F - 1) * (S.H || 3);
    const res = /^(House|Apartment block|Residential complex|Student dormitory|Hostel|Guest house|Staff quarters|Orphanage|Homeless shelter)$/.test(use) || S.kind === 'flats';
    const farm = S.place && !/hotel|inn|lodge|motel|resort|restaurant|café|cafe|church|chapel|mosque|temple|shrine|market/i.test(S.name || '');
    const house = use === 'House' || S.kind === 'house' || S.kind === 'farmhouse' || (S.place && /house|home|cottage|bungalow|chalet|cabin/i.test(S.name || '') && !/guest|hotel/i.test(S.name || ''));
    let lifts = 0;
    if (!house && !farm && levels >= 2) {
      if (res) lifts = F >= 4 || topH > 11 || (F === 3 && hs(S.seed, 0x11f) % 3 !== 0) ? Math.max(1, Math.ceil(F * area / 6000)) : 0;
      else lifts = Math.max(1, Math.ceil(F * area / 4000));
    }
    const bed = lifts > 0 && /Hospital|Nursing|Medical centre|Health|Psychiatric|Maternity|Rehabilitation|Diagnostic/.test(use);
    const goods = lifts > 0 && levels >= 2 && (/Hotel|Hospital|Department store|Shopping mall|Supermarket|Warehouse|Factory|Distribution|Logistics|Cold storage|Food processing|Brewery|Distillery|Manufacturing|Printing|Industrial|Convention|Exhibition|Opera|Theatre|Museum|Data centre/.test(use) || S.grp === 'Industry');
    if (goods && !bed) lifts = Math.max(lifts, 2);
    if (bed) lifts = Math.max(lifts, 2);
    lifts = Math.min(lifts, 8);
    const fire = lifts > 0 && topH > 18;
    const stairs = house || farm ? 1 : (res ? topH > 18 : topH > 11) ? 2 : 1;
    return (S._vt = { lifts, bed, goods, fire, stairs, topH, dry: topH > 18, wet: topH > 50, res, house, farm, levels });
  }
  function liftName(V, k, n) {
    if (k === 0 && V.fire) return ['Firefighting lift', 'fire'];
    if (k === n - 1 && V.bed) return ['Bed lift', 'bed'];
    if (k === n - 1 && V.goods && n > 1) return ['Goods / service lift', 'goods'];
    return [n > 1 ? `Lift ${k + 1}` : 'Lift', 'pass'];
  }
  // fire safety & services fittings on every floor of a non-house building
  function fittings(P, sc) {
    const V = vt(P), S = P.S;
    if (!sc) return;
    for (const L of (sc.coreRooms || []).filter(r => r.t === 'lift')) {
      if (P.doors.some(d => d.into === L)) continue;
      const cands = [...(sc.coreRooms || []).filter(r => r.t === 'lliftlobby' || r.t === 'lobby'), sc.lobby, sc.cor].filter(Boolean);
      cands.find(c => P.link(L, c, 1.0, 0.5, 'lift')) || P.rooms.find(c => c !== L && !/lift|stair|riser/.test(c.t) && P.link(L, c, 1.0, 0.5, 'lift'));
    }
    if (V.house || V.farm) return;
    const cor = sc.cor;
    for (const st of (sc.coreRooms || []).filter(r => r.t === 'stair').concat(sc.stair2 ? [sc.stair2] : [])) {
      if (V.dry) P.put(st, st.x + 0.12, st.y + 0.12, 0.3, 0.22, V.wet ? 'Wet riser landing valve' : 'Dry riser outlet', 0.9, 'safety', V.wet ? 'pressurised wet riser, 65 mm landing valve at 0.9 m (building over 50 m)' : '65 mm landing valve at 0.9 m, fed by fire engines from the inlet at the street (building over 18 m)', '#c0392b', null, true);
      P.put(st, st.x + st.w - 0.45, st.y + 0.12, 0.3, 0.2, 'Emergency light & exit sign', 2.3, 'safety', '3-hour battery, green running-man sign at 2.3 m', '#3aa55d', null, true);
    }
    if (S.q === F_TOP(P) && V.levels >= 3) for (const st of (sc.coreRooms || []).filter(r => r.t === 'stair')) P.put(st, st.x + st.w / 2 - Math.min(0.8, st.w - 0.2, st.h - 0.2) / 2, st.y + st.h / 2 - Math.min(0.8, st.w - 0.2, st.h - 0.2) / 2, Math.min(0.8, st.w - 0.2, st.h - 0.2), Math.min(0.8, st.w - 0.2, st.h - 0.2), 'Smoke vent (AOV)', 3, 'safety', '1 m² automatic opening vent at the stair head, opens on fire alarm', '#9fb6c2', null, true);
    if (cor && cor.walls !== undefined) {
      const ends = cor.w >= cor.h ? ['W', 'E'] : ['N', 'S'];
      P.walls(cor, ends, Math.min(0.6, Math.min(cor.w, cor.h) - 0.4), 0.2, V.res ? 'Fire extinguisher & call point' : 'Fire hose reel & extinguisher', 1.2, 'safety', V.res ? '6 l foam extinguisher, red manual call point at 1.4 m' : '30 m hose reel, 6 kg CO₂ & foam extinguishers, manual call point at 1.4 m', '#c0392b', 'mid', { force: true });
    }
    const lobby = sc.lobby || (sc.coreRooms || []).find(r => r.t === 'lliftlobby');
    if (S.q === 0 && (sc.lobby || cor)) {
      const h = sc.lobby || cor;
      P.walls(h, sidesOf(h), 0.6, 0.15, 'Fire-alarm control panel', 1.6, 'panel', 'addressable fire-alarm panel by the entrance for the fire brigade, zone chart, sprinkler & lift status', '#b8463a', 'end', { force: true });
    }
    for (const L of (sc.coreRooms || []).filter(r => r.t === 'lliftlobby')) { if (V.fire) { L.n = 'Firefighting lobby'; L.info = 'protected lobby: 1-hour fire doors, smoke ventilation, dry riser'; } }
  }
  const F_TOP = P => (P.S.F || 1) - 1;
  // the building's vertical core and corridor: the same on every typical floor
  function scheme(P, o) {
    o = o || {};
    const S = P.S, W = P.W, D = P.D, xa = o.xa || 0, xb = o.xb || W;
    if (o.small && D >= 6.4 && xb - xa >= 12) return smallScheme(P, o, xa, xb);
    if (D > 28 && !o.tiny && xb - xa >= 24) return triScheme(P, o, xa, xb);
    if (o.tiny) {
      const st = P.room(xb - 2.7, 0, 2.7, D, o.lobby ? 'Entrance & stair' : 'Stair', 'stair');
      if (o.lobby) P.link(st, 'S', 1.0, 0.5, 'main');
      const sc = { cor: st, segs: [{ x0: xa, x1: xb - 2.7, y0: 0, y1: D, cside: 'E', wall: [0, D] }], core: { x: xb - 2.7, w: 2.7 }, small: true, coreRooms: [st] };
      return sc;
    }
    const dbl = D >= 13.5, ch = S.grp === 'Health' ? 2.4 : 1.6;
    const cy0 = dbl ? r10(D / 2 - ch / 2) : 0;
    const bandTop = dbl ? { y0: 0, y1: cy0 } : null, bandBot = { y0: cy0 + (dbl ? ch : 1.5), y1: D };
    const coreBand = dbl ? bandTop : bandBot;
    const cd = coreBand.y1 - coreBand.y0;
    const V = vt(P);
    const nl = V.lifts ? clamp(V.lifts, 1, Math.max(1, Math.floor(((xb - xa) * (V.lifts > 1 ? 0.5 : 0.35) - 3) / 2.2))) : 0;
    const ld = Math.min(cd, V.bed ? 2.9 : 2.5);
    const stW = 2.9, cw = stW + (nl ? nl * 2.2 + 0.2 : 0);
    const off = (P.rb() - 0.5) * (xb - xa) * 0.15;
    const cx0 = r10(clamp(xa + (xb - xa) / 2 - cw / 2 + off, xa + 3, xb - cw - 3));
    const cor = P.room(xa, cy0, xb - xa, dbl ? ch : 1.5, o.corName || 'Corridor', 'corridor', { walls: true });
    const st = P.room(cx0, coreBand.y0 + (dbl ? 0 : 0), stW, Math.min(cd, 6.0), 'Stair 1', 'stair', { y: dbl ? coreBand.y1 - Math.min(cd, 6.0) : coreBand.y0 });
    const coreRooms = [st];
    if (nl) {
      const ly = dbl ? coreBand.y1 - 2.6 : coreBand.y0;
      for (let k = 0; k < nl; k++) { const [ln, lk] = liftName(V, k, nl); coreRooms.push(P.room(cx0 + stW + 0.1 + k * 2.2, dbl ? coreBand.y0 : coreBand.y0 + Math.max(0, cd - ld - 0.1), 2.2, ld, ln, 'lift', { lk })); }
      // the space between the lifts and the corridor is the lift lobby (or a riser if shallow)
      const ly0 = dbl ? coreBand.y0 + ld : coreBand.y0, ly1 = dbl ? coreBand.y1 : coreBand.y0 + Math.max(0, cd - ld - 0.1);
      if (ly1 - ly0 >= 0.8) coreRooms.push(P.room(cx0 + stW, ly0, cw - stW, ly1 - ly0, ly1 - ly0 >= 1.6 ? 'Lift lobby' : 'Services riser', ly1 - ly0 >= 1.6 ? 'lliftlobby' : 'riser'));
    }
    // stair 1 sits against the corridor; a deep band leaves a store behind it
    const sh = Math.min(cd, 6.2);
    st.h = sh; st.y = dbl ? coreBand.y1 - sh : coreBand.y0;
    if (cd - sh > 1.0) {
      const svcR = !V.house && cd - sh >= 1.4 ? (P.S.q === 0 && P.S.q >= 0 ? (V.res ? ['Meter & switch room', 'switch'] : ['Main switch & meter room', 'switch']) : ['Electrical & data riser', 'eriser']) : [o.lobby && !dbl ? 'Refuse & bicycle store' : 'Store', 'store'];
      P.room(cx0, dbl ? coreBand.y0 : coreBand.y0 + sh, stW, cd - sh, svcR[0], svcR[1]);
    }
    let stair2 = null;
    if ((V.stairs >= 2 && xb - xa >= 15 && cx0 + cw < xb - 6) || (xb - xa) > 60) stair2 = P.room(xb - 3.0, coreBand.y0, 3.0, cd, 'Stair 2 (escape)', 'stair');
    else if (V.stairs >= 2) { st.n = 'Scissor stairs (2 escape routes)'; st.scissor = true; }
    const segs = [];
    const cut = (band, holes) => {
      let x = xa;
      const hs2 = holes.filter(Boolean).sort((a, b) => a[0] - b[0]);
      for (const [h0, h1] of hs2) { if (h0 - x > 2.0) segs.push({ x0: x, x1: h0, y0: band.y0, y1: band.y1, cside: band === bandTop ? 'S' : 'N' }); x = Math.max(x, h1); }
      if (xb - x > 2.0) segs.push({ x0: x, x1: xb, y0: band.y0, y1: band.y1, cside: band === bandTop ? 'S' : 'N' });
    };
    const coreHole = [cx0, cx0 + cw], s2 = stair2 ? [xb - 3.0, xb] : null;
    let lobby = null;
    if (o.lobby) {
      // ground floor: entrance lobby from the street to the corridor, in front of / beside the core
      let lw = dbl ? Math.max(cw, 4.0) : 3.2, lx;
      if (dbl) lx = clamp(cx0 + cw / 2 - lw / 2, xa + 1, xb - lw - 1);
      else {
        // same band as the core: beside it, on whichever side has room (never overlapping the stair or lifts)
        const right = xb - (cx0 + cw), left = cx0 - xa;
        if (right >= lw) lx = cx0 + cw; else if (left >= lw) lx = cx0 - lw;
        else if (right >= left) { lw = right; lx = cx0 + cw; } else { lw = left; lx = xa; }
      }
      lobby = P.room(lx, bandBot.y0, lw, bandBot.y1 - bandBot.y0, o.lobbyName || 'Entrance lobby', 'lobby');
      P.link(lobby, 'S', 1.8, 0.5, 'main');
      P.link(lobby, cor, Math.min(1.8, lw - 0.4));
    }
    if (dbl) { cut(bandTop, [coreHole, s2]); cut(bandBot, [lobby && [lobby.x, lobby.x + lobby.w]]); }
    else cut(bandBot, [coreHole, s2, lobby && [lobby.x, lobby.x + lobby.w]]);
    for (const r of coreRooms) if (r.t === 'stair' || r.t === 'lliftlobby') P.link(r, cor, r.t === 'stair' ? 1.0 : Math.min(1.6, r.w - 0.3));
    if (stair2) P.link(stair2, cor, 1.0);
    const sc = { cor, segs, core: { x: cx0, w: cw }, dbl, coreRooms, lobby, ch, stair2 };
    fittings(P, sc);
    return sc;
  }
  // deep plan: two corridors with rooms on the façades and a middle zone (core, internal rooms, or a courtyard)
  function triScheme(P, o, xa, xb) {
    const S = P.S, D = P.D, ch = S.grp === 'Health' ? 2.4 : 1.8, rd = r10(clamp(D * 0.24, 7, 10));
    const A = P.room(xa, rd, xb - xa, ch, o.corName || 'Corridor', 'corridor'), B = P.room(xa, D - rd - ch, xb - xa, ch, o.corName || 'Corridor', 'corridor');
    const m0 = rd + ch, m1 = D - rd - ch, mh = m1 - m0;
    const V = vt(P), nl = V.lifts ? clamp(V.lifts, 1, 4) : 0, cw = 2.9 + nl * 2.2, ld = V.bed ? 2.9 : 2.5;
    const cx0 = r10(clamp(xa + (xb - xa) / 2 - cw / 2 + (P.rb() - 0.5) * (xb - xa) * 0.1, xa + 4, xb - cw - ch - 6));
    const coreH = Math.min(6.2, mh);
    const st = P.room(cx0, m0, 2.9, coreH, 'Stair 1', 'stair');
    const coreRooms = [st];
    for (let k = 0; k < nl; k++) { const [ln, lk] = liftName(V, k, nl); coreRooms.push(P.room(cx0 + 2.9 + k * 2.2, m0, 2.2, Math.min(ld, mh), ln, 'lift', { lk })); }
    if (nl && coreH - ld > 0.8) P.room(cx0 + 2.9, m0 + ld, nl * 2.2, coreH - ld, nl * 2.2 * (coreH - ld) > 10 ? 'Lift lobby' : 'Electrical & data riser', nl * 2.2 * (coreH - ld) > 10 ? 'lliftlobby' : 'eriser');
    if (mh - coreH > 1.0) {
      const sd = Math.min(mh - coreH, 4.0);
      const sv = P.room(cx0, m0 + coreH, cw, sd, S.q === 0 ? 'Main switch & meter room' : 'Cleaner’s cupboard & store', S.q === 0 ? 'switch' : 'cleaner');
      if (mh - coreH - sd > 1.0) { const lw = P.room(cx0, m0 + coreH + sd, cw, mh - coreH - sd, mh - coreH - sd > 5 ? 'Light well' : 'Store', mh - coreH - sd > 5 ? 'court' : 'store', { nowin: true }); }
    }
    const X = P.room(cx0 + cw, m0, ch, mh, 'Cross corridor', 'corridor');
    A.alt = [B, X]; B.alt = [A, X]; X.alt = [A, B];
    P.link(st, A, 1.0);
    let stair2 = null;
    if (V.stairs >= 2 || xb - xa > 60) { stair2 = P.room(xb - 3.0, m0, 3.0, mh, 'Stair 2 (escape)', 'stair'); P.link(stair2, A, 1.0); }
    let lobby = null;
    if (o.lobby) {
      lobby = P.room(clamp(cx0, xa + 1, xb - 5), D - rd, 4.0, rd, o.lobbyName || 'Entrance lobby', 'lobby');
      P.link(lobby, 'S', 1.8, 0.5, 'main'); P.link(lobby, B, 1.8);
    }
    const segs = [];
    const cut = (y0, y1, holes, cside, mid) => {
      let x = xa;
      for (const [h0, h1] of holes.filter(Boolean).sort((a, b) => a[0] - b[0])) { if (h0 - x > 2.0) segs.push({ x0: x, x1: h0, y0, y1, cside, mid }); x = Math.max(x, h1); }
      if (xb - x > 2.0) segs.push({ x0: x, x1: xb, y0, y1, cside, mid });
    };
    cut(0, rd, [], 'S');
    cut(m0, m1, [[cx0, cx0 + cw + ch], stair2 && [xb - 3.0, xb]], 'N', true);
    cut(D - rd, D, [lobby && [lobby.x, lobby.x + lobby.w]], 'N');
    const sc = { cor: A, segs, core: { x: cx0, w: cw }, dbl: true, tri: true, coreRooms, lobby, ch, stair2 };
    fittings(P, sc);
    return sc;
  }
  function needW_used() { }
  function S_courtName(P) { const g = P.S.grp, u = P.S.use || ''; return /Prison/.test(u) ? 'Exercise yard' : /School|Kindergarten|College|University/.test(u) ? 'Playground court' : g === 'Health' ? 'Therapy garden' : 'Courtyard'; }
  // the middle zone of a deep residential floor is a planted courtyard
  function courtyards(P, sc) {
    if (!sc.tri) return;
    for (const g of sc.segs.filter(q => q.mid)) { const R = P.room(g.x0, g.y0, g.x1 - g.x0, g.y1 - g.y0, 'Courtyard garden', 'court', { nowin: true }); P.link(R, sc.cor, 1.2); }
    sc.segs = sc.segs.filter(q => !q.mid);
  }
  T.court = {
    fin: 'green', nowin: true, f(P, R) {
      P.grid(R, 0.9, 0.9, 3.5, 3.5, 1.5, (x, y) => { if (!P.free(R, x, y, 0.9, 0.9)) return false; P.put(R, x, y, 0.9, 0.9, 'Tree', 6, 'plant', P.pick(['birch', 'lime tree', 'maple', 'olive tree', 'magnolia']) + ', canopy ≈ 4 m', '#7fb069'); });
      P.walls(R, sidesOf(R), 1.8, 0.5, 'Bench', 0.45, 'bench', 'teak bench', '#8a6446', 'mid');
      R.info = 'open to the sky – light & air for the inner flats';
    }
  };
  // point block: stair (+ lift) in the middle, a landing in front of them, a unit on each side
  function smallScheme(P, o, xa, xb) {
    const S = P.S, D = P.D, V = vt(P), nl = V.lifts ? 1 : 0, cw = 2.9 + nl * 2.2;
    const cx0 = r10(clamp(xa + (xb - xa) / 2 - cw / 2 + (P.rb() - 0.5) * 2, xa + 3.5, xb - cw - 3.5));
    const sd = Math.min(5.2, D - 1.6);
    const st = P.room(cx0, 0, 2.9, sd, V.stairs >= 2 ? 'Scissor stairs (2 escape routes)' : 'Stair', 'stair', { scissor: V.stairs >= 2 });
    const coreRooms = [st];
    if (nl) { const [ln, lk] = liftName(V, 0, 1); coreRooms.push(P.room(cx0 + 2.9, 0, 2.2, Math.min(2.6, sd), ln, 'lift', { lk })); if (sd - 2.6 > 0.8) P.room(cx0 + 2.9, 2.6, 2.2, sd - 2.6, 'Electrical & data riser', 'eriser'); }
    const land = P.room(cx0, sd, cw, D - sd, o.lobby ? (o.lobbyName || 'Entrance hall') : 'Landing', o.lobby ? 'lobby' : 'lliftlobby');
    P.link(st, land, 1.0);
    if (nl) P.link(coreRooms[1], land, 1.1);
    if (o.lobby) P.link(land, 'S', 1.2, 0.5, 'main');
    const segs = [{ x0: xa, x1: cx0, y0: 0, y1: D, cside: 'E', wall: [sd, D] }, { x0: cx0 + cw, x1: xb, y0: 0, y1: D, cside: 'W', wall: [sd, D] }];
    const sc = { cor: land, segs, core: { x: cx0, w: cw }, dbl: false, coreRooms, small: true, lobby: o.lobby ? land : null };
    fittings(P, sc);
    return sc;
  }
  // typical net areas (m²) of rooms by type
  const SZ = { classroom: 56, lab: 80, office1: 15, openoffice: 160, meeting: 24, toilets: 22, accwc: 5, pantry: 18, reception: 32, waiting: 40, consult: 16, patientroom: 22, ward: 110, theatre: 48,
    imaging: 42, store: 10, plant: 35, cell: 9, dorm: 32, dining: 90, ckitchen: 45, coldroom: 10, bar: 60, gym: 130, studio: 80, shop: 60, backroom: 18, library: 160, gallery: 120, courtroom: 110,
    chamber: 160, counters: 140, concourse: 320, auditorium: 320, sports: 640, pool: 520, ice: 1800, stalls: 700, racking: 1500, production: 1200, engines: 220, garage: 40, archive: 90, living: 28,
    kitchen: 15, bedroom: 14, bath: 6, wc: 3, utility: 8, entry: 5, hall: 8, hotelroom: 26, greenhouse: 800, barn: 600, ambulance: 160, worship: 300, lobby: 30, study: 12, parking: 600 };
  const BIGW = { sports: 20, pool: 16, auditorium: 14, ice: 30, worship: 10 };
  // rooms from a programme along the corridor segments; big halls go to one end first
  // every occupied floor of a public / work building: toilets (if the programme has none), an accessible WC,
  // a cleaner's cupboard, an electrical & data riser; the ground floor also gets the mains intake & a refuse store
  function amenities(P, list, o) {
    const V = vt(P), S = P.S, area = P.W * P.D;
    if (V.house || V.farm || o.noAmen || area < 45) return list;
    const L = list.slice(), has = t => L.some(z => z.t === t);
    const wet = L.some(z => z.t === 'toilets' || z.t === 'wc' || z.t === 'bath');
    const occ = Math.max(4, Math.round(area * 0.8 / 8));      // ≈ 1 person per 8 m² of a typical floor
    if (!wet && area >= 60) L.push({ n: 'Toilets', t: 'toilets', sz: clamp(occ * 0.25, 9, 40) });
    else if (!wet) L.push({ n: 'WC', t: 'wc', sz: 2.2 });
    if (!has('accwc') && area >= 90) L.push({ n: 'Accessible WC', t: 'accwc', sz: 4.2 });
    if (area >= 220) L.push({ n: 'Cleaner’s cupboard', t: 'cleaner', sz: 2.6 });
    if (V.levels >= 2 && area >= 150) L.push({ n: 'Electrical & data riser', t: 'eriser', sz: 2.6 });
    if (S.q === 0 && area >= 120) { L.push({ n: 'Main switch & meter room', t: 'switch', sz: clamp(area * 0.012, 7, 16) }); if (area >= 250) L.push({ n: 'Refuse & recycling store', t: 'store', sz: clamp(area * 0.01, 6, 14), o: { bins: true } }); }
    return L;
  }
  function program(P, list, o) {
    o = o || {};
    list = amenities(P, list, o);
    const W = P.W, D = P.D, V = vt(P);
    let xa = 0, xb = W;
    // real target areas; big halls take what the small rooms leave (or a share of it when rooms repeat to fill)
    const avail = W * D * (D >= 13.5 ? 0.76 : 0.8);
    // rooms that serve the main hall scale with it (a restaurant kitchen ≈ 30–40 % of the dining room, toilets ≈ 4 %)
    const FRAC = { ckitchen: P.S.grp === 'Commerce' && list.some(q => q.big && q.t === 'dining') ? 0.22 : 0, racking: list.some(q => q.big && q.t === 'shop') ? 0.14 : 0 };
    for (const z of list) z.a = z.sz || (FRAC[z.t] && !z.big ? Math.max(30, avail * FRAC[z.t]) : 0) || SZ[z.t] || 30;
    if (list.some(q => q.big && /dining|shop|stalls|concourse|sports|worship/.test(q.t))) for (const z of list) if (z.t === 'toilets' && !z.sz) z.a = clamp(avail * 0.04, 12, 90);
    P.fillZ = list.find(z => z.big) || list.find(z => z.fill) || null;
    const fillZ = !o.noFill && list.find(z => z.fill);
    if (fillZ) {
      let tot = list.reduce((a, z) => a + (z.big ? SZ[z.t] || 300 : z.a), 0), k = list.filter(z => z.fill).length;
      while (tot + fillZ.a < avail * 0.97 && list.length < 64) { list.push(Object.assign({}, fillZ, { n: fillZ.base + ' ' + (fillZ.pre || '') + (++k) })); tot += fillZ.a; }
    }
    const small = list.filter(z => !z.big).reduce((a, z) => a + z.a, 0), nb = list.filter(z => z.big).length;
    for (const z of list) if (z.big) z.a = Math.max(SZ[z.t] ? SZ[z.t] * 0.4 : 100, (avail - small) / nb);
    const bigs = list.filter(z => z.big), rest = list.filter(z => !z.big);
    // one hall and a few small rooms: the rooms line the street front, the hall fills the rest
    if (bigs.length === 1 && small < avail * 0.35 && W * D > 380 && D >= 13) {
      const z = bigs[0], st = V.levels > 1 ? [{ n: 'Stair', t: 'stair', a: 14 }] : [];
      for (let k = 0; k < (V.levels > 1 ? Math.min(V.lifts, 2) : 0); k++) { const [ln, lk] = liftName(V, k, Math.min(V.lifts, 2)); st.push({ n: ln, t: 'lift', a: 0, lift: true, lk }); }
      const ESS = { toilets: 0, wc: 0, accwc: 1, switch: 2, cleaner: 3, eriser: 3, reception: 1, office1: 2, store: 4 };
      const rest2 = rest.slice().sort((a, b) => (ESS[a.t] ?? 5) - (ESS[b.t] ?? 5));
      for (const q of rest2) q.a = Math.min(q.a, W * 0.3 * 8);
      const col = [...st, ...rest2];
      if (V.stairs >= 2 && W > 20) col.push({ n: 'Stair 2 (escape)', t: 'stair', a: 14 });
      const need = col.reduce((a, q) => a + (q.lift ? 2.4 * 4 : q.a), 0);
      const d = Math.min(clamp(need / (W * 0.6), 4.5, Math.min(12, D * 0.35)), D - 8);
      let x = 0;
      const made = [];
      col.forEach(q => {
        if (q.lift) {
          // lift shaft against the hall, a riser cupboard behind it
          if (W - x - 3 < 2.4) return;
          const lh = Math.min(d, V.bed && q.lk === 'bed' ? 2.9 : 2.5), R = P.room(x, D - d, 2.4, lh, q.n, 'lift', { lk: q.lk }); q.R = R; made.push(R);
          if (d - lh > 0.8) P.room(x, D - d + lh, 2.4, d - lh, 'Electrical & data riser', 'eriser');
          x += 2.4; return;
        }
        const MINW = { accwc: 2.2, cleaner: 1.2, eriser: 1.2, wc: 1.1, toilets: 2.6, switch: 2.0, store: 1.5, stair: 2.6 };
        const w = Math.min(Math.max(q.a / d, MINW[q.t] || 2.4), W - x - 3); if (w < 1.1) return; const R = P.room(x, D - d, w, d, q.n, q.t, q.o); q.R = R; made.push(R); x += w;
      });
      const hall = P.room(0, 0, W, D - d, z.n, z.t, Object.assign({ walls: false }, z.o)); z.R = hall;
      let ext = null;
      if (W - x > 1.2) ext = P.room(x, D - d, W - x, d, z.n, z.t, Object.assign({ walls: false, part: true }, z.o));
      for (const R of made) { if (R.t === 'lift') { P.link(R, hall, 1.1, 0.5, 'lift'); continue; } P.link(R, hall, R.t === 'stair' ? 1.0 : 0.9); }
      for (const R of P.rooms) if (R.t === 'eriser' && !P.doors.some(d => d.into === R)) { const nb = made.find(m => m.t !== 'lift' && P.link(R, m, 0.7)); }
      fittings(P, { cor: null, coreRooms: made.filter(R => R.t === 'stair'), lobby: made.find(R => R.t === 'reception' || R.t === 'lobby') || null });
      const front = made.find(R => R.t === 'reception' || R.t === 'office1' || R.t === 'lobby') || made[0];
      if (o.entrance !== false) { if (front) P.link(front, 'S', 1.2, 0.5, 'main'); if (ext) P.link(ext, 'S', Math.min(4, ext.w - 0.4), 0.5, z.t === 'racking' || z.t === 'production' || z.t === 'engines' || z.t === 'barn' ? 'dock' : 'main'); }
      return null;
    }
    for (const z of bigs) {
      let w = clamp(z.a / D, Math.min(BIGW[z.t] || 6, (xb - xa) * 0.7), (xb - xa) * (rest.length ? 0.75 : 1));
      if (rest.length && (xb - xa) - w < 12) w = Math.max(Math.min(w, (xb - xa) - 12), (xb - xa) * 0.55);
      const atStart = bigs.indexOf(z) % 2 === 0;
      const R = P.room(atStart ? xa : xb - w, 0, w, D, z.n, z.t, z.o);
      z.R = R;
      if (atStart) xa += w; else xb -= w;
    }
    if (!rest.length && xb - xa > 0.5) { const R = P.room(xa, 0, xb - xa, D, P.S.F > 1 ? 'Stair & services' : 'Store', P.S.F > 1 ? 'stair' : 'store'); if (bigs[0]) P.link(R, bigs[bigs.length - 1].R, 1.0); }
    if (!rest.length) { if (o.entrance && bigs[0]) P.link(bigs[0].R, 'S', 2.0, 0.5, 'main'); return null; }
    if (xb - xa < 12 || D < 6) {
      // too little room for a corridor: stack the small rooms in the remaining strip, opening onto the hall
      let y = 0;
      if (V.lifts && V.levels > 1 && xb - xa >= 2.4) {
        // lift at the top of the strip, opening onto a small lift lobby / the hall
        const [ln, lk] = liftName(V, 0, 1), lw = 2.2, lh = V.bed ? 2.9 : 2.5;
        const L = P.room(xa, 0, lw, lh, ln, 'lift', { lk });
        if (xb - xa - lw >= 1.2) { const lb = P.room(xa + lw, 0, xb - xa - lw, lh, 'Lift lobby', 'lliftlobby'); P.link(L, lb, 1.0, 0.5, 'lift'); const hall = bigs.find(b => P.link(lb, b.R, 1.2)); rest.unshift({ n: '__lobby', R: lb }); }
        else bigs.find(b => P.link(L, b.R, 1.0, 0.5, 'lift'));
        y = lh;
      }
      const rest2 = rest.filter(z => z.n !== '__lobby');
      // a stair keeps its real size: 2 flights need ≈ 2.8 m × 5.5 m
      const sw0 = xb - xa, stH = V.levels > 1 ? (sw0 >= 5.6 ? 2.8 : 5.5) : 0;
      if (stH) { const st = P.room(xa, y, Math.min(sw0, sw0 >= 5.6 ? 5.8 : sw0), Math.min(stH, D - y - 1), 'Stair', 'stair'); if (sw0 >= 5.6 && sw0 - 5.8 >= 1.2) { const sb = P.room(xa + 5.8, y, sw0 - 5.8, st.h, 'Electrical & data riser', 'eriser'); P.link(sb, st, 0.7); } const prev = P.rooms.find(r => r.t === 'lliftlobby' && Math.abs(r.y + r.h - y) < 0.05); if (prev) P.link(st, prev, 1.0); y += st.h; rest2.unshift({ n: '__st', R: st, a: 0 }); }
      let rest3 = rest2.filter(z => z.n !== '__st');
      const sw = xb - xa;
      if (V.stairs >= 2 && D > 14) rest3.push({ n: 'Stair 2 (escape)', t: 'stair', a: 1 });
      const MINH = { toilets: 1.8, accwc: 2.2, wc: 1.3, cleaner: 1.1, eriser: 1.0, store: 1.2, plant: 1.8, switch: 1.6, stair: sw >= 5.6 ? 2.8 : 5.5 };
      const mh = z => MINH[z.t] || 2.6;
      // too little depth for everything: drop the least essential rooms first
      const prio = z => z.t === 'toilets' || z.t === 'wc' || z.t === 'stair' ? 0 : z.t === 'accwc' ? 1 : z.big ? 0 : z.t === 'store' || z.t === 'eriser' || z.t === 'cleaner' ? 3 : 2;
      while (rest3.length > 1 && rest3.reduce((a, z) => a + Math.max(mh(z), z.a / Math.max(sw, 1) * 0.5), 0) > D - y) { const worst = rest3.slice().sort((a, b) => prio(b) - prio(a) || a.a - b.a)[0]; rest3 = rest3.filter(z => z !== worst); }
      const y0 = y, Dh = D - y0;
      const free = Math.max(0, Dh - rest3.reduce((a, z) => a + mh(z), 0)), tw = rest3.reduce((a, z) => a + z.a, 0) || 1;
      rest3.forEach(z => { z.hh = mh(z) + free * z.a / tw; });
      const col = rest3;
      col.forEach((z, k) => {
        const h = k === col.length - 1 ? D - y : z.hh;
        const R = P.room(xa, y, xb - xa, h, z.n, z.t, z.o);
        z.R = R; y += h;
        const hall = bigs.find(b => P.link(R, b.R, 0.9));
        if (!hall && k) P.link(R, col[k - 1].R, 0.8);
        if (!hall && !k) { const st = P.rooms.find(r => r.t === 'stair' && Math.abs(r.y + r.h - R.y) < 0.05); if (st) P.link(R, st, 0.9); }
      });
      const stR = rest2.find(z => z.n === '__st'); if (stR) { bigs.find(b => P.link(stR.R, b.R, 1.0)); }
      if (o.entrance) P.link(bigs[0] ? bigs[0].R : col[0].R, 'S', 1.8, 0.5, 'main');
      fittings(P, { cor: null, coreRooms: P.rooms.filter(r => r.t === 'stair' || r.t === 'lift'), lobby: null });
      return null;
    }
    const sc = scheme(P, { xa, xb, lobby: o.lobby, lobbyName: o.lobbyName, corName: o.corName });
    for (const z of bigs) P.link(z.R, sc.cor, 1.8);
    let placeList = rest;
    if (sc.tri) {
      // deep plan: rooms that need daylight go on the façades; internal rooms take the middle zone, the rest of it is a courtyard
      const INNER = { toilets: 1, store: 1, plant: 1, archive: 1, coldroom: 1, ckitchen: 1, pantry: 1, wc: 1, accwc: 1, imaging: 1, theatre: 1, auditorium: 1, sports: 1, gym: 1, stalls: 1, racking: 1, riser: 1, engines: 1, pool: 1, ice: 1, backroom: 1, utility: 1 };
      const inner = rest.filter(z => INNER[z.t] || (T[z.t] && T[z.t].nowin)), outer = rest.filter(z => !inner.includes(z));
      const mids = sc.segs.filter(g => g.mid);
      let need = inner.reduce((a, z) => a + z.a, 0);
      const needW = inner.reduce((a, z) => a + (({ accwc: 2.2, cleaner: 1.2, eriser: 1.2, wc: 1.1, toilets: 2.6, switch: 2.0, store: 1.5 })[z.t] || 2.6), 0) + 0.5;
      const innerSegs = [];
      const extra = [];
      for (const g of mids) {
        const mh = g.y1 - g.y0, bd = Math.min(mh, 6.5);
        if (need <= 0) continue;
        const w = Math.min(g.x1 - g.x0, Math.max(3, need / bd, needW));
        const x1 = (g.x1 - g.x0 - w) < 4 ? g.x1 : g.x0 + w;
        innerSegs.push(Object.assign({}, g, { x1, y1: g.y0 + bd, cside: 'N' }));
        need -= (x1 - g.x0) * bd; needW_used(innerSegs);
        if (mh - bd > 3) extra.push({ x0: g.x0, x1, y0: g.y0 + bd, y1: g.y1 });
        else innerSegs[innerSegs.length - 1].y1 = g.y1;
        g.x0 = x1;
      }
      // halls lit artificially (shops, sports, industry…) carry on through the middle; rooms that need daylight get a courtyard
      const hallUse = P.fillZ && P.fillZ.big && /shop|dining|stalls|racking|production|concourse|sports|gym|bar|counters|gallery|engines|worship|library|auditorium|pool|ice/.test(P.fillZ.t);
      if (hallUse) { for (const g of mids.concat(extra)) if (g.x1 - g.x0 > 2) filler(P, { x: g.x0, y: g.y0, w: g.x1 - g.x0, h: g.y1 - g.y0 }, sc.cor); }
      else for (const g of mids.concat(extra)) if (g.x1 - g.x0 > 2) { const R = P.room(g.x0, g.y0, g.x1 - g.x0, g.y1 - g.y0, S_courtName(P), 'court', { nowin: true }); P.link(R, sc.cor, 1.2); }
      sc.segs = sc.segs.filter(g => !g.mid);
      if (inner.length) alloc(innerSegs, inner.map(z => z.a), 2.6, inner.map(z => ({ accwc: 2.2, cleaner: 1.2, eriser: 1.2, wc: 1.1, toilets: 2.6, switch: 2.0, store: 1.5 })[z.t] || 2.4)).forEach(p => {
        if (p.filler) return filler(P, p, sc.cor);
        const z = inner[p.k]; z.R = P.room(p.x, p.y, p.w, p.h, z.n, z.t, Object.assign({ cside: 'N' }, z.o)); P.link(z.R, sc.cor, z.dw || 0.9, 0.5);
      });
      placeList = outer;
    }
    const ws = placeList.map(z => z.a);
    const MINW2 = { accwc: 2.2, cleaner: 1.2, eriser: 1.2, wc: 1.1, toilets: 2.6, switch: 2.0, store: 1.5, stair: 2.6, office1: 2.6, meeting: 3.0, bedroom: 2.7, patientroom: 3.2, classroom: 6.0, consult: 2.6, cell: 2.1, reception: 3.0, pantry: 2.6, dorm: 3.2, lab: 5.0 };
    const pieces = placeList.length ? alloc(sc.segs, ws, 2.6, placeList.map(z => MINW2[z.t] || 2.4)) : sc.segs.map(g => ({ x: g.x0, y: g.y0, w: g.x1 - g.x0, h: g.y1 - g.y0, strip: g, filler: true }));
    pieces.forEach(p => {
      if (p.filler) return filler(P, p, sc.cor);
      const z = placeList[p.k];
      const cs = p.strip.cside, ens = (z.ens || (z.o && z.o.ens)) && p.w >= 3.0 && p.h >= 5.2 && (cs === 'N' || cs === 'S');
      if (ens) {
        // en-suite: shower room + lobby on the corridor side, the room behind
        const bd = 2.3, yB = cs === 'N' ? p.y : p.y + p.h - bd, bw = Math.min(2.2, p.w * 0.55);
        const bath = P.room(p.x, yB, bw, bd, z.ensName || 'En-suite shower room', 'bath', { shower: true });
        const lob = P.room(p.x + bw, yB, p.w - bw, bd, 'Entry', 'entry');
        const R = P.room(p.x, cs === 'N' ? p.y + bd : p.y, p.w, p.h - bd, z.n, z.t, Object.assign({ cside: cs }, z.o));
        z.R = R;
        P.link(lob, sc.cor, z.dw || 1.0); P.link(bath, lob, 0.85); P.link(R, lob, z.dw || 1.0);
        return;
      }
      if (/^(accwc|cleaner|eriser|wc)$/.test(z.t) && p.h > 3.6 && (cs === 'N' || cs === 'S')) {
        // small service rooms stay small: 2.4 m deep on the corridor, a store behind
        const sd = z.t === 'eriser' ? 1.6 : 2.4, yS = cs === 'N' ? p.y : p.y + p.h - sd;
        const R = P.room(p.x, yS, p.w, sd, z.n, z.t, Object.assign({ cside: cs }, z.o)); z.R = R;
        P.link(R, sc.cor, z.t === 'accwc' ? 1.0 : 0.8);
        P.room(p.x, cs === 'N' ? p.y + sd : p.y, p.w, p.h - sd, p.w < 2 ? 'Duct & store' : 'Store', 'store');
        return;
      }
      const R = P.room(p.x, p.y, p.w, p.h, z.n, z.t, Object.assign({ cside: p.strip.cside }, z.o));
      z.R = R;
      P.link(R, sc.cor, z.dw || 0.9, P.r() * 0.6 + 0.2);
    });
    if (o.entrance && !o.lobby) { const r0 = bigs[0] ? bigs[0].R : sc.cor; P.link(r0, 'S', 1.8, 0.5, 'main') || P.link(sc.cor, 'W', 1.4, 0.5, 'main'); }
    return sc;
  }

  // ------------------------------------------------------------------ floor types
  const FLOOR = {};
  FLOOR.flats = (P, S) => {
    const flats = (S.e.flats || []).slice();
    const tiny = flats.length === 1 && (P.W < 12 || P.D < 6.4) && P.W >= 6.5;
    const sc = scheme(P, { lobby: S.q === 0, lobbyName: 'Entrance hall & letterboxes', small: flats.length <= 2 && P.W * P.D < 330, tiny });
    courtyards(P, sc);
    if (!flats.length) return;
    if (sc.small) {
      sc.segs.forEach((g, k) => { const p = { x: g.x0, y: g.y0, w: g.x1 - g.x0, h: g.y1 - g.y0, strip: g }; if (flats[k]) flat(P, p, flats[k], sc); else filler(P, p, sc.cor); });
      return;
    }
    const pieces = alloc(sc.segs, flats.map(f => f.sz), 3.4);
    pieces.forEach(p => p.filler ? filler(P, p, sc.cor) : flat(P, p, flats[p.k], sc));
  };
  // one apartment: service strip by the corridor (entry, bathroom, kitchen), living rooms by the windows.
  // Laid out in local coordinates: u runs along the corridor wall, v goes from the corridor towards the windows.
  function flat(P, p, f, sc) {
    if (!f) return;
    const cs = p.strip.cside, horiz = cs === 'N' || cs === 'S';
    const U = horiz ? p.w : p.h, V = horiz ? p.h : p.w;
    const map = (u, v, w, h) => cs === 'N' ? [p.x + u, p.y + v, w, h] : cs === 'S' ? [p.x + u, p.y + p.h - v - h, w, h] : cs === 'W' ? [p.x + v, p.y + u, h, w] : [p.x + p.w - v - h, p.y + u, h, w];
    const mk = (u, v, w, h, n, t, o) => { const [x, y, ww, hh] = map(u, v, w, h); return P.room(x, y, ww, hh, n, t, o); };
    const beds = { studio: 0, '1-bed': 1, '2-bed': 2, '3-bed': 3, '4-bed': 4 }[f.t];
    const hall = beds >= 1 && V >= 6.4 ? (V >= 7.6 ? 1.15 : 1.0) : 0, sd = hall && V < 7.6 ? 2.2 : clamp(V * 0.34, 2.3, 3.2);
    const wd = V - sd - hall;
    const label = `Flat ${f.id}`, meta = { flat: label };
    // service strip: entry | bath | kitchen (if it fits) | wc / store; the entry must face the corridor / landing
    const entW = 1.4, bathW = clamp(U * 0.3, 1.9, 2.6);
    const kitIn = U - entW - bathW >= 2.3 && beds >= 1 && U >= 6.0;
    const svc = [['Entrance hall', 'entry', entW], ['Bathroom', 'bath', bathW]];
    if (kitIn) svc.push(['Kitchen', 'kitchen', U - entW - bathW - (beds >= 3 && U - entW - bathW > 3.6 ? 1.3 : 0)]);
    if (beds >= 3 && kitIn && U - entW - bathW > 3.6) svc.push(['WC', 'wc', 1.3]);
    if (!kitIn && U - entW - bathW > 0.9) svc.push(['Store', 'store', U - entW - bathW]);
    let order = P.r() < 0.5 ? svc : [svc[0], ...svc.slice(1).reverse()];
    // on a landing that only covers part of the wall, put the entry where the landing is
    const wall = p.strip.wall;
    const entryLast = wall && (wall[0] - (horiz ? p.y : p.y)) > U / 2;
    if (entryLast) order = [...order.slice(1), order[0]];
    let u = 0;
    const S2 = [];
    for (const [n, t, w] of order) { const ww = Math.min(w, U - u); if (ww < 0.8) continue; S2.push(mk(u, 0, ww, sd, n, t, Object.assign({ laundry: t === 'bath' && !kitIn }, meta))); u += ww; }
    if (u < U - 0.05 && S2.length) { const l = S2[S2.length - 1]; if (horiz) l.w += U - u; else l.h += U - u; }
    const entry = S2.find(r => r.t === 'entry');
    P.link(entry, sc.cor, 0.95, 0.5, 'flat');
    let hallR = null;
    if (hall) { hallR = mk(0, sd, U, hall, 'Hall', 'hall', meta); P.link(entry, hallR, 0.9); for (const r of S2) if (r !== entry) P.link(r, hallR, 0.8); }
    // window strip: living (+ kitchen) + bedrooms
    const minLiv = kitIn ? 3.4 : 4.0;
    let bedsHere = beds, extraBed = 0;
    while (bedsHere > 0 && (U - minLiv) / bedsHere < 2.5) { bedsHere--; extraBed++; }
    const bedW = bedsHere ? Math.min(3.8, (U - minLiv) / bedsHere) : 0, livW = U - bedW * bedsHere;
    const row = [['Living room' + (kitIn ? '' : ' & kitchen'), 'living', livW]];
    for (let k = 0; k < bedsHere; k++) row[P.r() < 0.5 ? 'push' : 'unshift']([k === 0 ? 'Bedroom 1 (main)' : `Bedroom ${k + 1}`, 'bedroom', bedW, k === 0, k >= 2 || (k === 1 && P.r() < 0.5)]);
    u = 0;
    let livR = null;
    const pieces = [];
    for (const [n, t, w, main, kids] of row) {
      const R = mk(u, sd + hall, w, wd, beds === 0 && t === 'living' ? 'Living / sleeping room' : n, t, Object.assign({ main, kids, dining: t === 'living' && !kitIn && beds > 0, kitchenette: t === 'living' && !kitIn }, meta));
      if (t === 'living') livR = R;
      pieces.push(R); u += w;
    }
    for (const R of pieces) {
      if (hallR) P.link(R, hallR, 0.85, R === livR ? 0.5 : 0.25);
      else if (R === livR) P.link(R, entry, 0.9);
    }
    if (extraBed) livR.note = `${extraBed} further bedroom${extraBed > 1 ? 's' : ''} as a box room off the hall`;
    // balcony outside the living room on the façade (upper floors)
    if (P.S.q >= 1 && livR) {
      const side = livR.y < 0.05 && cs === 'S' ? 'N' : livR.y + livR.h > P.D - 0.05 && cs === 'N' ? 'S' : livR.x < 0.05 && cs === 'E' ? 'W' : livR.x + livR.w > P.W - 0.05 && cs === 'W' ? 'E' : null;
      if (side) {
        const vert = side === 'E' || side === 'W', L = vert ? livR.h : livR.w, bw = Math.min(L - 0.4, 3.6), b0 = (vert ? livR.y : livR.x) + (L - bw) / 2;
        const B = vert ? P.room(side === 'W' ? -1.5 : P.W, b0, 1.5, bw, 'Balcony', 'balcony', Object.assign({ ext: true, nowin: true }, meta)) : P.room(b0, side === 'N' ? -1.5 : P.D, bw, 1.5, 'Balcony', 'balcony', Object.assign({ ext: true, nowin: true }, meta));
        P.ext.push(B);
        P.link(livR, side, 0.9, 0.5, 'balc');
      }
    }
    const [lx, ly, lw, lh] = map(U / 2, V - 0.4, 0.01, 0.01);
    P.labels.push({ x: lx, y: ly + (cs === 'S' ? 0.3 : 0), t: `${label} · ${f.t} · ${Math.round(p.w * p.h)} m²` });
  }
  FLOOR.hotel = (P, S) => {
    const sc = scheme(P, {});
    courtyards(P, sc);
    const n = S.e.rooms || 10;
    const pieces = alloc(sc.segs, [0.7, 1.45, ...Array(Math.max(0, n - 1)).fill(1)], 3.0);
    pieces.forEach(p => {
      if (p.filler) return filler(P, p, sc.cor);
      if (p.k === 0) { const R = P.room(p.x, p.y, p.w, p.h, 'Linen & housekeeping', 'store', { linen: true }); P.link(R, sc.cor, 0.9); return; }
      const num = `${S.q}${String(p.k).padStart(2, '0')}`, top = p.strip.cside === 'S';
      const bd = 2.2, yB = top ? p.y + p.h - bd : p.y;
      const acc = p.k === 1 && p.w >= 3.6;
      const bath = P.room(p.x, yB, acc ? Math.min(2.4, p.w * 0.62) : Math.min(2.0, p.w * 0.55), bd + (acc ? 0.2 : 0), acc ? `Accessible bathroom ${num}` : `Bathroom ${num}`, 'bath', { shower: p.w < 3.6 || acc, acc });
      const ent = P.room(p.x + bath.w, yB, p.w - bath.w, bd, 'Entry', 'entry');
      if (acc) { bath.h = bd; }
      const R = P.room(p.x, top ? p.y : p.y + bd, p.w, p.h - bd, acc ? `Room ${num} (accessible)` : `Room ${num}`, 'hotelroom', { cside: p.strip.cside, acc });
      P.link(ent, sc.cor, 0.9); P.link(bath, ent, 0.8); P.link(R, ent, 0.9);
    });
    // linen store at the core
  };
  FLOOR.office = (P, S) => {
    const cos = S.e.cos || ['Tenant'];
    if (S.e.open || cos.length === 1) {
      const sc = scheme(P, { corName: 'Circulation' });
      // the whole plate is open plan except the core, toilets & pantry & meeting rooms
      const segs = sc.segs;
      const z = [];
      const bySize = segs.slice().sort((a, b) => (b.x1 - b.x0) - (a.x1 - a.x0));
      const wetSeg = bySize[0], meetSeg = bySize[1] || null;
      segs.forEach((s, k) => {
        const len = s.x1 - s.x0;
        if (s === meetSeg && len > 10) { const mw = Math.min(5.5, len * 0.3); P.link(P.room(s.x0, s.y0, mw, s.y1 - s.y0, 'Meeting room', 'meeting'), sc.cor, 0.9); s.x0 += mw; }
        if (s === wetSeg && len > 9) {
          // wet core: toilets, accessible WC, cleaner, tea point
          const tw = clamp(P.W * P.D / 160, 2.6, 5), pw = len > 17 ? 3.6 : 0, dd = s.y1 - s.y0;
          const t1 = P.room(s.x0, s.y0, tw, dd, 'Toilets', 'toilets'); P.link(t1, sc.cor, 0.9);
          const aw = wetCore(P, s, sc, s.x0 + tw);
          if (pw) { const p1 = P.room(s.x0 + tw + aw, s.y0, pw, dd, 'Kitchen & break area', 'pantry'); P.link(p1, sc.cor, 1.2); }
          s.x0 += tw + aw + pw;
        }
        if (s.x1 - s.x0 < 2) return;
        z.push(P.room(s.x0, s.y0, s.x1 - s.x0, s.y1 - s.y0, `Open-plan office – ${cos[0]}`, 'openoffice', { walls: false }));
      });
      sc.cor.walls = false; sc.cor.n = 'Main walkway';
      P.note(`${cos[0]}: single tenant`);
      return;
    }
    // several companies: suites along the corridor, each with reception, meeting room and desks
    const sc = scheme(P, {});
    const segs = sc.segs.slice();
    // the shared wet core goes on the longest corridor section, sized to what fits there (never into the stair core)
    const tseg = segs.slice().sort((a, b) => (b.x1 - b.x0) - (a.x1 - a.x0))[0], avail = tseg.x1 - tseg.x0;
    if (avail >= 3.0 + 2.0 + 1.5) {
      const t1 = P.room(tseg.x0, tseg.y0, 3.0, tseg.y1 - tseg.y0, 'Shared toilets', 'toilets'); P.link(t1, sc.cor, 0.9); tseg.x0 += 3.0;
      tseg.x0 += wetCore(P, tseg, sc, tseg.x0, tseg.x1 - tseg.x0 - 1.5);
    } else if (avail >= 2.4) {
      // a small floor: one accessible toilet serves everyone
      const a1 = P.room(tseg.x0, tseg.y0, 2.4, tseg.y1 - tseg.y0, 'Accessible WC (shared)', 'accwc'); P.link(a1, sc.cor, 0.9); tseg.x0 += 2.4;
    }
    // a floor with fewer tenants than corridor sections: the bigger tenants also take the spare section as an annex
    const names = cos.slice();
    const nSeg = segs.filter(g => g.x1 - g.x0 >= 4).length;
    for (let k = 0; names.length < nSeg; k++) names.push(cos[k % cos.length] + ' (annex)');
    alloc(segs, names.map(() => 1), 6).forEach(p => p.filler ? filler(P, p, sc.cor) : suite(P, p, names[p.k] || 'Vacant suite', sc));
  };
  // accessible WC + cleaner's cupboard side by side on the corridor, a store behind them; returns the width used.
  // with less room than that (avail), the cleaner's cupboard is left out rather than built into the next room
  function wetCore(P, s, sc, x, avail = 99) {
    if (avail < 2.0) return 0;
    const full = avail >= 3.3, w = full ? 3.3 : 2.0;
    const dd = s.y1 - s.y0, ah = Math.min(2.4, dd), top = s.cside === 'S', yA = top ? s.y1 - ah : s.y0, yB = top ? s.y0 : s.y0 + ah;
    const a1 = P.room(x, yA, 2.0, ah, 'Accessible WC', 'accwc'); P.link(a1, sc.cor, 0.9);
    let c1 = a1;
    if (full) { c1 = P.room(x + 2.0, yA, 1.3, ah, 'Cleaner’s cupboard', 'cleaner'); P.link(c1, sc.cor, 0.8); }
    if (dd - ah > 1.0) { const b = P.room(x, yB, w, dd - ah, 'Store', 'store'); P.link(b, c1, 0.8); }
    return w;
  }
  function suite(P, p, name, sc) {
    const top = p.strip.cside === 'S', d = p.h;
    if (p.w < 7 || d < 6) { const R = P.room(p.x, p.y, p.w, p.h, name, 'office1'); P.link(R, sc.cor, 0.9); return; }
    const rd = 3.0, yR = top ? p.y + d - rd : p.y, yO = top ? p.y : p.y + rd;
    const rec = P.room(p.x, yR, Math.min(4.0, p.w * 0.4), rd, `${name} – reception`, 'reception');
    const mt = P.room(p.x + rec.w, yR, Math.min(4.5, p.w - rec.w - 3), rd, 'Meeting room', 'meeting');
    const mg = P.room(mt.x + mt.w, yR, p.w - rec.w - mt.w, rd, 'Manager’s office', 'office1');
    const op = P.room(p.x, yO, p.w, d - rd, `${name} – team area`, 'openoffice');
    P.link(rec, sc.cor, 1.0, 0.5, 'main'); P.link(mt, rec, 0.9); P.link(op, rec, 1.0); P.link(mg, op, 0.9);
  }
  FLOOR.govoffice = (P, S) => { const n = clamp(Math.round(P.W * P.D * 0.7 / 22), 3, 40); program(P, [...Array(n)].map((_, k) => k === 0 ? { n: 'Meeting room', t: 'meeting', a: 1.4 } : k === 1 ? { n: 'Toilets', t: 'toilets', a: 0.6 } : k === 2 ? { n: 'Records & copy room', t: 'store', a: 0.6 } : { n: `Office ${S.q}.${String(k - 2).padStart(2, '0')}`, t: 'office1', a: 1 })); };
  FLOOR.lobby = (P, S) => {
    const sc = scheme(P, { corName: 'Lift lobby corridor' });
    const bot = sc.segs.filter(g => g.cside === 'N').sort((a, b) => (b.x1 - b.x0) - (a.x1 - a.x0));
    const names = ['Toilets & accessible WC', 'Café', 'Security & post room', 'Building management', 'Bicycle store & showers'];
    let k = 0;
    for (const g of sc.segs) {
      const main = g === bot[0];
      const nmK = main ? 'Entrance lobby' : names[k++ % names.length];
      const R = P.room(g.x0, g.y0, g.x1 - g.x0, g.y1 - g.y0, nmK, main ? 'reception' : /Toilets/.test(nmK) ? 'toilets' : /Café/.test(nmK) ? 'bar' : /Bicycle/.test(nmK) ? 'store' : 'office1');
      P.link(R, sc.cor, main ? Math.min(3.0, R.w - 0.4) : 0.9);
      if (main) { P.link(R, 'S', 2.4, 0.5, 'main'); P.marks.push({ x: R.x + R.w * 0.42, y: R.y + 0.5, w: Math.min(4, R.w * 0.2), h: 0.3, n: 'Security turnstiles', info: 'speed gates with card readers, wide gate 90 cm' }); }
    }
  };
  FLOOR.hotellobby = (P, S) => {
    program(P, [{ n: 'Restaurant', t: 'dining', a: 2.6, sz: 220 }, { n: 'Reception & lounge', t: 'reception', a: 2.0, sz: 90 }, { n: 'Conference room', t: 'meeting', sz: 70, fill: true, base: 'Conference room', pre: '' }, { n: 'Hotel gym', t: 'gym', sz: 90 }, { n: 'Bar', t: 'bar', a: 1.4 }, { n: 'Kitchen', t: 'ckitchen', a: 1.3 }, { n: 'Cold room', t: 'coldroom', a: 0.3 }, { n: 'Luggage room', t: 'store', a: 0.3 }, { n: 'Toilets', t: 'toilets', a: 0.5 }, { n: 'Back office', t: 'office1', a: 0.5 }], { lobby: true, lobbyName: 'Hotel entrance' });
  };
  FLOOR.counters = (P, S) => { program(P, [{ n: 'Public service hall', t: 'counters', a: 4, big: true }, { n: 'Case officers', t: 'office1', a: 1 }, { n: 'Interview room', t: 'office1', a: 0.6 }, { n: 'Toilets', t: 'toilets', a: 0.5 }, { n: 'Staff room', t: 'pantry', a: 0.6 }], { entrance: true }); };
  FLOOR.skybar = (P, S) => { program(P, [{ n: 'Dining room', t: 'dining', a: 3, big: true }, { n: 'Bar', t: 'bar', a: 1.6 }, { n: 'Kitchen', t: 'ckitchen', a: 1.2 }, { n: 'Toilets', t: 'toilets', a: 0.5 }]); };
  FLOOR.deck = (P, S) => { program(P, [{ n: 'Viewing gallery', t: 'gallery', a: 3, big: true }, { n: 'Gift shop', t: 'shop', a: 0.8 }, { n: 'Café', t: 'bar', a: 1 }, { n: 'Toilets', t: 'toilets', a: 0.4 }]); P.note('floor-to-ceiling glass, telescopes along the windows'); };
  FLOOR.service = (P, S) => {
    const n = S.e.svc || 'Office';
    const T2 = /dental/i.test(n) ? [['Surgery 1', 'shopx'], ['Surgery 2', 'shopx'], ['Reception & waiting', 'reception'], ['Sterilisation room', 'lab'], ['X-ray room', 'imaging']]
      : /clinic|medical/i.test(n) ? [['Consulting room 1', 'consult'], ['Consulting room 2', 'consult'], ['Consulting room 3', 'consult'], ['Reception & waiting', 'reception'], ['Treatment room', 'consult']]
      : /lab/i.test(n) ? [['Sample collection', 'consult'], ['Laboratory', 'lab'], ['Reception & waiting', 'reception'], ['Reporting office', 'office1']]
      : /gym/i.test(n) ? [['Gym floor', 'gym', true], ['Changing rooms', 'toilets'], ['Studio', 'studio'], ['Reception', 'reception']]
      : /yoga/i.test(n) ? [['Yoga studio', 'studio', true], ['Changing rooms', 'toilets'], ['Reception', 'reception']]
      : /school|coaching/i.test(n) ? [['Classroom 1', 'classroom'], ['Classroom 2', 'classroom'], ['Classroom 3', 'classroom'], ['Reception', 'reception'], ['Teachers’ room', 'office1']]
      : /salon|beauty/i.test(n) ? [['Salon', 'shopx', true], ['Treatment room', 'consult'], ['Reception', 'reception']]
      : /co-working/i.test(n) ? [['Hot-desk area', 'openoffice', true], ['Meeting room', 'meeting'], ['Phone booths', 'office1'], ['Kitchen', 'pantry']]
      : [['Open office', 'openoffice', true], ['Meeting room', 'meeting'], ['Director’s office', 'office1'], ['Reception', 'reception'], ['Kitchen', 'pantry']];
    program(P, T2.map(([nm, t, big]) => ({ n: t === 'shopx' ? `${nm}` : nm, t: t === 'shopx' ? 'shop' : t, a: big ? 3 : 1, big: !!big && P.W > 20, o: t === 'shopx' ? { n2: n } : null })).concat([{ n: 'Toilets', t: 'toilets', a: 0.5 }]));
    P.note(n);
  };
  FLOOR.shops = (P, S) => {
    // shop units across the frontage; the residents' entrance & stair at the back
    const units = (S.e.units || ['Shop']).slice(0, 6), W = P.W, D = P.D, V = vt(P);
    const hasUp = S.F > 1, nl = hasUp && V.lifts ? 1 : 0, cw = hasUp ? 2.9 + nl * 2.2 : 0;
    const backD = Math.min(3.0, D * 0.25), cx = r10(clamp(W / 2 - cw / 2 + (P.rb() - 0.5) * W * 0.15, 3, W - cw - 3));
    let core = null;
    if (hasUp) {
      // the residents' / upper floors' own entrance: stair & lift at the back, lobby to the street
      const sh = Math.min(5.6, D - 2.4);
      const st = P.room(cx, 0, 2.9, sh, 'Stair', 'stair');
      const coreRooms = [st];
      if (nl) { const [ln, lk] = liftName(V, 0, 1); coreRooms.push(P.room(cx + 2.9, 0, 2.2, 2.5, ln, 'lift', { lk })); if (sh - 2.5 > 0.8) P.room(cx + 2.9, 2.5, 2.2, sh - 2.5, 'Electrical & data riser', 'eriser'); }
      core = P.room(cx, sh, cw, D - sh, S.q === 0 ? (V.res ? 'Residents’ entrance & letterboxes' : 'Entrance to the upper floors') : 'Stair & lift lobby', 'lobby');
      P.link(st, core, 1.0); P.link(core, 'S', 1.2, 0.5, 'main');
      if (V.stairs >= 2 && W >= 22) { const s2 = P.room(W - 3.0, 0, 3.0, D, 'Stair 2 (escape to the street)', 'stair'); P.link(s2, 'S', 1.0, 0.5, 'ext'); coreRooms.push(s2); }
      fittings(P, { cor: null, coreRooms, lobby: core });
    }
    const xEnd = hasUp && V.stairs >= 2 && W >= 22 ? W - 3.0 : W;
    const strips = hasUp ? [{ x0: 0, x1: cx, y0: 0, y1: D }, { x0: cx + cw, x1: xEnd, y0: 0, y1: D }].filter(s => s.x1 - s.x0 > 2.5) : [{ x0: 0, x1: W, y0: 0, y1: D }];
    const pieces = alloc(strips, units.map(() => 1), 3.5);
    pieces.forEach(p => {
      const nm = p.filler ? 'Vacant unit' : units[p.k] || 'Shop unit';
      const sales = P.room(p.x, p.y + backD, p.w, p.h - backD, nm, 'shop');
      const wcW = clamp(p.w * 0.35, 1.2, 1.6);
      const back = P.room(p.x, p.y, p.w - wcW, backD, 'Stock room', 'backroom');
      const wc = P.room(p.x + p.w - wcW, p.y, wcW, backD, 'Staff WC', 'wc');
      if (S.q === 0) P.link(sales, 'S', Math.min(1.8, p.w * 0.4), 0.5, 'main'); else if (core) P.link(sales, core, 1.0) || P.link(back, core, 0.9);
      P.link(back, sales, 0.9); P.link(wc, back, 0.7) || P.link(wc, sales, 0.7);
      if (/restaurant|caf|food|fast|tea|bistro|grill/i.test(nm) && p.w > 5) { back.n = 'Kitchen'; back.t = 'ckitchen'; back.fin = finOf(P, 'ckitchen'); }
    });
  };
  FLOOR.mall = (P, S) => {
    const W = P.W, D = P.D, mw = clamp(D * 0.28, 6, 12), my = D / 2 - mw / 2;
    const mall = P.room(0, my, W, mw, 'Mall concourse', 'corridor', { fin: 'marble' });
    P.put(mall, W / 2 - 3, my + mw / 2 - 2.5, 6, 5, 'Atrium void & escalators', 0, 'void', 'open to the floors above & below, escalators 1.0 m wide at 30°', '#ffffff', null, true);
    const n = clamp(Math.round(W / 9), 3, 16);
    const anchorW = Math.min(W * 0.3, 40);
    const anc = P.room(0, 0, anchorW, my, S.e.anchor || 'Anchor store', 'shop'); P.link(anc, mall, 4.0);
    const strips = [{ x0: anchorW, x1: W, y0: 0, y1: my }];
    const nm = ['Fashion', 'Shoes', 'Electronics', 'Phones', 'Jewellery', 'Beauty', 'Books', 'Toys', 'Sportswear', 'Café', 'Opticians', 'Homeware', 'Pharmacy', 'Bakery'];
    // core block between the units: escape stair, lifts, toilets, accessible WC & baby change
    const V = vt(P), nl = Math.min(V.lifts || 2, 3), bw = 2.9 + nl * 2.2 + 7.5, by = my + mw, bx = r10(clamp(W * 0.55, anchorW + 2, W - bw - 2));
    const bd = D - by;
    const st = P.room(bx, by, 2.9, Math.min(6, bd), 'Escape stair', 'stair'), coreRooms = [st];
    for (let k = 0; k < nl; k++) { const [ln, lk] = liftName(V, k, nl); coreRooms.push(P.room(bx + 2.9 + k * 2.2, by, 2.2, 2.5, ln, 'lift', { lk })); }
    const tx = bx + 2.9 + nl * 2.2;
    const tl = P.room(tx, by, 4.0, bd, 'Toilets', 'toilets'), ac = P.room(tx + 4.0, by, 2.2, Math.min(2.6, bd), 'Accessible WC & baby change', 'accwc'), cl = P.room(tx + 6.2, by, 1.3, Math.min(2.6, bd), 'Cleaner', 'cleaner');
    if (bd - 2.6 > 1.2) P.room(tx + 4.0, by + 2.6, 3.5, bd - 2.6, 'Electrical & data riser', 'eriser');
    if (bd - 2.5 > 1.2) P.room(bx + 2.9, by + 2.5, nl * 2.2, bd - 2.5, 'Plant & sprinkler valves', 'plant');
    if (bd > 6.2) P.room(bx, by + 6, 2.9, bd - 6, 'Store', 'store');
    for (const R of [st, tl, ac, cl, ...coreRooms.slice(1)]) P.link(R, mall, R.t === 'lift' ? 1.1 : 1.0, 0.5, R.t === 'lift' ? 'lift' : undefined);
    const strips2 = [strips[0], { x0: 0, x1: bx, y0: by, y1: D }, { x0: bx + bw, x1: W, y0: by, y1: D }].filter(q => q.x1 - q.x0 > 4);
    alloc(strips2, Array(n * 2 - 1).fill(1), 5).forEach((p, k) => { const R = P.room(p.x, p.y, p.w, p.h, `${nm[(k + (P.r() * 14 | 0)) % nm.length]} unit`, 'shop'); P.link(R, mall, Math.min(3.0, p.w * 0.6)); });
    if (S.q === 0) P.link(mall, 'S', 3.0, 0.5, 'main') || P.link(mall, 'W', 3.0, 0.5, 'main');
    fittings(P, { cor: mall, coreRooms, lobby: null });
  };
  FLOOR.foodcourt = (P, S) => {
    const fc = ['Noodle bar', 'Burger counter', 'Pizza', 'Salad bar', 'Coffee', 'Kebab grill', 'Sushi', 'Juice bar', 'Bakery café', 'Curry house'];
    program(P, [{ n: 'Cinema – screen 1', t: 'auditorium', a: 3, big: true, o: { cinema: true } }, { n: 'Food-court seating', t: 'dining', a: 4, big: true }, ...fc.slice(0, 5).map((n, k) => ({ n, t: 'shop', sz: 45, fill: k === 0, base: 'Food counter', pre: '' })), { n: 'Toilets', t: 'toilets', a: 0.6 }]);
  };
  FLOOR.parking = (P, S) => {
    const W = P.W, D = P.D;
    const cw = 6.0, cx = r10(W / 2 - cw / 2);
    const core = P.room(cx, 0, cw, Math.min(7, D * 0.4), 'Stair & lift lobby', 'lliftlobby');
    // a car ramp needs ~3.6 m; it never runs into the stair core, and the bike store only gets what is left (if usable)
    let rw = Math.min(18, Math.max(3.6, W * 0.25), cx);
    if (cx - rw < 1.2) rw = cx;
    const ramp = P.room(0, 0, rw, Math.min(7, D * 0.4), S.q === -1 ? 'Ramp up to the street' : 'Ramp to B1', 'parking', { nowin: true });
    P.put(ramp, ramp.x + 0.3, ramp.y + 0.6, ramp.w - 0.6, ramp.h - 1.2, 'Ramp', 3.1, 'ramp', 'gradient 1:7 with 1:14 transitions, 3.6 m wide', '#b8b9bb', null, true);
    const deck = P.room(0, core.h, W, D - core.h, `Car park ${S.lvl}`, 'parking', { walls: false });
    if (cx - ramp.w >= 1.2) { const rest = P.room(ramp.w, 0, cx - ramp.w, core.h, 'Bicycle & bin store', 'store'); P.link(rest, deck, 1.2); }
    const pl = P.room(cx + cw, 0, W - cx - cw, core.h, S.q === -2 ? 'Plant: tanks, pumps & generator' : 'Plant room', 'plant'); P.link(pl, deck, 1.2);
    P.link(core, deck, 1.6); P.link(ramp, deck, Math.min(6, ramp.w - 0.5));
    P.put(core, core.x + 0.2, core.y + 0.2, 2.8, Math.max(0.5, core.h - 0.4), 'Stair', P.H, 'stair', 'fire-protected stair', '#ece9e2', 'v');
    const ls = Math.min(2.4, core.h - 0.4, cw - 3.4); if (ls > 1.2) P.put(core, core.x + 3.2, core.y + 0.2, ls, ls, 'Lift', 2.3, 'lift', `car ${cm(ls - 0.4)} × ${cm(ls - 0.4)} cm, accessible, stops at every parking level`, '#c9ced3');
    if ((vt(P).stairs >= 2 || W > 40) && D - core.h > 8) { const sx = W - 3.4, sy = D - 6.2; P.at(deck, sx, sy, 3.0, 5.8, 'Escape stair 2', P.H, 'stair', 'enclosed fire-protected stair to the street, 1-hour fire doors · second way out (travel distance)', '#ece9e2', 'v'); P.clear(deck, sx - 1.2, sy, 1.2, 5.8); }
    P.walls(deck, ['N', 'W', 'E'], 0.6, 0.2, 'Fire hose reel & extinguisher', 1.2, 'safety', '30 m hose reel, 9 l foam extinguisher', '#c0392b', 'mid', { force: true });
    P.put(deck, W / 2 - 0.3, core.h + 0.3, 0.6, 0.6, 'Sprinkler valve & CO detector', 3.0, 'safety', 'sprinklers over every bay, carbon-monoxide detection switches on the jet fans', '#c0392b', null, true);
  };
  FLOOR.plant = (P, S) => { program(P, [{ n: 'Electrical & data riser', t: 'eriser', sz: 2.6 }, { n: 'Plant room', t: 'plant', a: 3, big: true }, { n: 'Storage', t: 'store', a: 1 }, { n: 'Storage', t: 'store', a: 1 }, { n: 'Switch room', t: 'switch', a: 0.6 }], { noAmen: true }); };
  FLOOR.archive = (P, S) => { program(P, [{ n: 'Records archive', t: 'archive', a: 4, big: true }, { n: 'Strong room', t: 'store', a: 0.8 }, { n: 'Plant room', t: 'plant', a: 1 }]); };
  FLOOR.cellar = (P, S) => {
    const W = P.W, D = P.D;
    const st = P.room(houseStair(P).x, 0, 1.1, Math.min(3.2, D - 0.5), 'Cellar stair', 'stair', { straight: true });
    const a = P.room(0, 0, st.x, D, 'Boiler & laundry', 'utility'), b = P.room(st.x + st.w, 0, W - st.x - st.w, D, 'Storage & wine', 'store');
    const lnd = P.room(st.x, st.h, st.w, D - st.h, 'Landing', 'landing'); P.link(lnd, st, 0.9); P.link(a, lnd, 0.8) || P.link(a, st, 0.8); P.link(b, lnd, 0.8) || P.link(b, st, 0.8);
  };
  // house: the stair sits in the same place on every floor
  function houseStair(P) { const r = rng(hs(P.S.seed, 0x57a1)); const W = P.W; return { x: r10(clamp(W * (0.32 + r() * 0.2), 2.6, W - 3.8)) }; }
  FLOOR.house = (P, S) => {
    const W = P.W, D = P.D, F = S.F, q = S.q, loft = F >= 3 && q === F - 1, one = F === 1;
    const sx = houseStair(P).x, sw = 2.1;           // stair hall: stair 1.0 wide + 1.1 m landing beside it
    const frontD = clamp(D * 0.45, 3.4, 5.0), corD = D >= 8 ? 1.1 : 0, backD = D - frontD - corD;
    const yF = D - frontD, yC = backD;              // front strip at the street side (bottom)
    const nb = S.e.beds || 2;
    const rooms = [];
    const rowRooms = (y, h, defs, x0, x1) => {          // defs: [name, type, weight, opts]
      const fixed = defs.reduce((a, d) => a + (d[2] < 0 ? -d[2] : 0), 0), tw = defs.reduce((a, d) => a + (d[2] > 0 ? d[2] : 0), 0);
      const flex = Math.max(0, x1 - x0 - fixed);
      let x = x0;
      defs.forEach((d, k) => {
        let w = d[2] < 0 ? Math.min(-d[2], (x1 - x0) * 0.6) : tw ? flex * d[2] / tw : 0;
        if (k === defs.length - 1) w = x1 - x;
        if (w < 0.6) return;
        rooms.push(P.room(x, y, w, h, d[0], d[1], d[3])); x += w;
      });
    };
    const hallR = P.room(sx, yF, sw, frontD, q === 0 ? 'Entrance hall' : 'Landing', q === 0 ? 'hall' : 'landing');
    P.put(hallR, sx + 0.05, yF + 0.1, 1.0, Math.min(3.4, frontD - 0.2), q === F - 1 ? 'Staircase (down)' : 'Staircase', P.H, 'stair', `straight flight, ${Math.round(P.H / 0.18)} risers of ≈ ${cm(P.H / Math.round(P.H / 0.18))} cm, goings 25 cm, handrail at 90 cm`, '#ece9e2', 'v');
    if (q === 0) P.link(hallR, 'S', 1.0, 0.8, 'main');
    let cor = null;
    if (corD) { cor = P.room(0, yC, W, corD, q === 0 ? 'Hallway' : 'Landing', q === 0 ? 'hall' : 'landing'); P.link(hallR, cor, 1.0, 0.8); }
    const L = [], Rr = [], B = [];
    if (one) {
      L.push(['Living room', 'living', 1]); Rr.push(['Bedroom 1 (main)', 'bedroom', 1, { main: true }]);
      B.push(['Kitchen-diner', 'kitchen', 1.4, { dining: true }], ['Bathroom', 'bath', -2.6, { laundry: true }]);
      for (let k = 2; k <= nb; k++) B.push([`Bedroom ${k}`, 'bedroom', 1, { kids: k >= 3 }]);
    } else if (q === 0) {
      L.push(['Living room', 'living', 1]); Rr.push(...(W - sx - sw > 4.5 ? [['Study', 'study', 1], ['WC', 'wc', -1.5]] : [['WC & cloaks', 'wc', 1]]));
      B.push(['Kitchen-diner', 'kitchen', 1.6, { dining: true }], ['Utility room', 'utility', -2.2]);
      if (W > 11) B.push(['Family room', 'living', 1]);
    } else if (loft) {
      L.push(['Loft bedroom', 'bedroom', 1, { main: true }]); Rr.push(['Eaves storage', 'store', 1]);
      B.push(['Study', 'study', 1], ['Shower room', 'bath', -2.2, { shower: true }]);
    } else {
      const dup = S.e.duplex;
      L.push(['Bedroom 1 (main)', 'bedroom', 1, { main: true }]);
      Rr.push(nb >= 3 ? ['Bedroom 2', 'bedroom', 1] : ['Bathroom', 'bath', 1]);
      if (nb >= 3) B.push(['Bathroom', 'bath', -2.6]);
      for (let k = nb >= 3 ? 3 : 2; k <= nb; k++) B.push([`Bedroom ${k}`, 'bedroom', 1, { kids: k >= 3 }]);
      if (B.length < 2) B.push(['En-suite shower', 'bath', -2.0, { shower: true }]);
    }
    if (sx > 1.5) rowRooms(yF, frontD, L, 0, sx); else Rr.unshift(...L);
    rowRooms(yF, frontD, Rr, sx + sw, W);
    if (corD) rowRooms(0, backD, B, 0, W); else rowRooms(0, yF, B, 0, W);
    // doors: front rooms open onto the stair hall, back rooms onto the corridor
    for (const R of rooms) {
      if (R.t === 'wc' && rooms.find(r => r.t === 'study') && R.x > sx) { P.link(R, cor || hallR, 0.75) || P.link(R, hallR, 0.75); continue; }
      const ok = P.link(R, hallR, 0.85, R.x < sx ? 0.6 : 0.3) || (cor && P.link(R, cor, 0.85, P.r() * 0.6 + 0.2));
      if (!ok) { const nb2 = rooms.find(o => o !== R && P.link(R, o, 0.8)); }
    }
    if (q === 0) { const k = rooms.find(r => r.t === 'kitchen'); if (k) P.link(k, 'N', 0.9, 0.5, 'ext'); }
    if (P.S.T > 0.55 && q > 0 && !loft) P.note('roof terrace above');
  };
  FLOOR.roof = (P, S) => {
    const W = P.W, D = P.D, e = S.e;
    if (e.pitched) {
      const R = P.room(0, 0, W, D, 'Pitched roof', 'roof', { fin: P.rb() < 0.5 ? 'tiles' : 'slateR' });
      const hip = P.rb() < 0.5, rd = Math.min(D / 2, W / 2);
      P.marks.push({ line: true, x: hip ? rd : 0, y: D / 2, x2: hip ? W - rd : W, y2: D / 2, n: 'Ridge', info: `ridge ≈ ${r10(D / 2 * 0.84)} m above the eaves (40° pitch)` });
      if (hip) for (const [a, b, c2, d] of [[0, 0, rd, D / 2], [0, D, rd, D / 2], [W, 0, W - rd, D / 2], [W, D, W - rd, D / 2]]) P.marks.push({ line: true, x: a, y: b, x2: c2, y2: d, n: 'Hip', info: 'hip rafter' });
      P.put(R, W * 0.7, D / 2 - 1.2, 0.6, 0.6, 'Chimney', 1.2, 'box', 'brick stack, 1.0 m above the ridge', '#8a4b3a');
      if (P.rb() < 0.6) P.grid({ ...R, y: D / 2 + 0.4, h: D / 2 - 0.8, its: R.its, clr: R.clr }, 1.0, 1.7, 0.05, 0.05, 0.6, (x, y, i) => { if (i > 9 || !P.free(R, x, y, 1.0, 1.7)) return false; P.put(R, x, y, 1.0, 1.7, 'Solar panel', 0.15, 'solar', '400 W, 1.0 × 1.7 m', '#2c3e66'); });
      P.put(R, W * 0.25, D * 0.15, 0.8, 1.0, 'Roof window', 0.1, 'box', '78 × 98 cm skylight to the loft', '#cfe3ec');
      return;
    }
    const green = /green/i.test(e.det), terr = /terrace/i.test(e.det + e.what);
    const R = P.room(0, 0, W, D, e.what, 'roof', { fin: green ? 'green' : terr ? 'terrace' : /Steel/.test(e.what) ? 'steel' : 'membrane' });
    if (/Steel/.test(e.what)) { for (let x = 4; x < W - 2; x += 6) P.put(R, x, D * 0.2, 1.2, D * 0.6, 'Roof light', 0.2, 'box', 'polycarbonate roof light strip', '#d8ecf2'); P.marks.push({ line: true, x: 0, y: D / 2, x2: W, y2: D / 2, n: 'Ridge', info: '6° pitched steel roof' }); }
    else P.put(R, 0.15, 0.15, W - 0.3, D - 0.3, 'Parapet', 1.1, 'parapet', 'parapet / guard rail 1.1 m high', 'none', null, true);
    if (vt(P).lifts) P.at(R, W / 2 - 2.5, D / 2 - 2, 5, 4, 'Lift overrun & stair head', 3.0, 'box', `roof access door, ${vt(P).lifts} lift shaft${vt(P).lifts > 1 ? 's' : ''} with machine-room-less drives, smoke vent`, '#b8bcc0');
    else if (S.F >= 2 && !vt(P).house) P.at(R, W / 2 - 1.5, D / 2 - 1.5, 3, 3, 'Stair hatch & smoke vent', 1.0, 'box', 'roof access hatch, automatic smoke vent', '#b8bcc0');
    if (/solar/i.test(e.det)) {
      if (W * D > 1200) {
        // big roofs: rows of panels (one row = one string), 2.6 m between rows so they don't shade each other
        const L = Math.min(24, W - 4);
        P.grid(R, L, 1.7, 1.0, 0.9, 2.0, (x, y) => { if (!P.free(R, x, y, L, 1.7)) return false; const n = Math.floor(L / 1.04); P.put(R, x, y, L, 1.7, `Solar array (${n} panels)`, 0.4, 'solar', `${n} × 400 W = ${(n * 0.4).toFixed(1)} kWp, tilted 15°`, '#2c3e66'); });
      } else P.grid(R, 1.0, 1.7, 0.1, 0.9, 1.5, (x, y) => { if (!P.free(R, x, y, 1.0, 1.7)) return false; P.put(R, x, y, 1.0, 1.7, 'Solar panel', 0.4, 'solar', '400 W, tilted 15°', '#2c3e66'); });
    }
    if (/water tank|Roof plant|Crown/i.test(e.det + e.what)) { P.at(R, 1.5, 1.5, 2.4, 2.4, 'Water tank', 2.4, 'tank', 'GRP sectional tank, 10 m³', '#8db3c7'); P.at(R, W - 4, 1.5, 2.6, 2.6, 'Cooling tower', 3.5, 'tank', 'evaporative cooling tower', '#a7b1b7'); }
    if (/air-conditioning|plant|Crown/i.test(e.det + e.what)) P.grid(R, 1.0, 0.8, 0.6, 0.6, 2, (x, y, i) => { if (i > 7 || x > W * 0.4 || !P.free(R, x, y, 1.0, 0.8)) return false; P.put(R, x, y, 1.0, 0.8, 'Air-conditioning condenser', 1.2, 'machine', 'on anti-vibration mounts', '#c9ced2'); });
    if (terr) { tableSet(P, R, 0.8, 0.8, 4, 'Terrace table', 'outdoor', '#7a5a40', true); P.at(R, 1, D - 2, 3, 0.2, 'Washing line', 1.8, 'rail', '', '#999'); }
    if (/Crown/.test(e.what)) P.at(R, W / 2 - 1, D / 2 + 2.5, 2, 2, 'Window-cleaning cradle (BMU)', 4, 'machine', 'building maintenance unit on rails', '#d1a33f');
    if (/satellite/i.test(e.det)) P.at(R, W - 2.5, D - 2.5, 1.2, 1.2, 'Satellite dishes', 1.5, 'tank', '', '#ececec');
  };
  FLOOR.farmhouse = FLOOR.house;

  // programme floors by use (mirrors SeedWorld.floorPlan's text)
  const PROG = {
    'School': q => q === 0 ? [{ n: 'Classroom', t: 'classroom', a: 1, rep: 2 }, { n: 'Sports hall', t: 'sports', a: 3.5, big: true }, { n: 'Canteen', t: 'dining', a: 2.5, sz: 160, o: { canteen: true } }, { n: 'School kitchen', t: 'ckitchen', a: 1 }, { n: 'Head teacher', t: 'office1', a: 0.5 }, { n: 'Staff room', t: 'pantry', a: 0.8 }, { n: 'Toilets', t: 'toilets', a: 0.6 }]
      : [{ n: 'Classroom', t: 'classroom', a: 1, rep: 5 }, { n: q === 1 ? 'Science lab' : 'Art room', t: q === 1 ? 'lab' : 'classroom', a: 1.2 }, { n: 'Toilets', t: 'toilets', a: 0.5 }],
    'Hospital': q => q === 0 ? [{ n: 'A&E – treatment cubicles', t: 'ward', a: 2.4, big: true }, { n: 'Triage', t: 'consult', a: 0.5 }, { n: 'Resuscitation', t: 'theatre', a: 0.7 }, { n: 'Waiting', t: 'waiting', a: 1.2 }, { n: 'Pharmacy', t: 'shop', a: 0.6 }, { n: 'Café', t: 'bar', a: 0.7 }, { n: 'Toilets', t: 'toilets', a: 0.4 }]
      : q === 1 ? [{ n: 'X-ray', t: 'imaging', a: 0.8 }, { n: 'CT scanner', t: 'imaging', a: 0.9 }, { n: 'MRI scanner', t: 'imaging', a: 1.0 }, { n: 'Laboratory', t: 'lab', a: 1.2 }, { n: 'Outpatient clinic', t: 'consult', a: 0.6, rep: 4 }, { n: 'Waiting', t: 'waiting', a: 0.8 }]
        : q === 2 ? [{ n: 'Operating theatre', t: 'theatre', a: 1.1, rep: 3 }, { n: 'Recovery', t: 'ward', a: 1.5 }, { n: 'Intensive care', t: 'ward', a: 1.6 }, { n: 'Scrub & sterile store', t: 'store', a: 0.5 }]
          : [{ n: 'Patient room', t: 'patientroom', a: 1, rep: 8, o: { beds: 2, ens: true } }, { n: 'Single room', t: 'patientroom', a: 0.7, rep: 3, o: { beds: 1, ens: true } }, { n: 'Nurses’ station', t: 'reception', a: 0.6 }, { n: 'Day room', t: 'living', a: 0.8 }, { n: 'Sluice & store', t: 'store', a: 0.4 }],
    'Police station': q => q === 0 ? [{ n: 'Front desk', t: 'reception', a: 1 }, { n: 'Interview room', t: 'office1', a: 0.5, rep: 2 }, { n: 'Custody cell', t: 'cell', a: 0.35, rep: 6 }, { n: 'Custody desk', t: 'office1', a: 0.6 }]
      : q === 1 ? [{ n: 'Control room', t: 'openoffice', a: 1.6 }, { n: 'CID office', t: 'openoffice', a: 1.4 }, { n: 'Briefing room', t: 'meeting', a: 1 }] : [{ n: 'Offices', t: 'openoffice', a: 2 }, { n: 'Locker room', t: 'dorm', a: 1 }, { n: 'Gym', t: 'gym', a: 1 }],
    'Fire station': q => q === 0 ? [{ n: 'Engine bay', t: 'engines', a: 4, big: true }, { n: 'Hose & equipment store', t: 'store', a: 0.6 }, { n: 'Workshop', t: 'garage', a: 0.8 }, { n: 'Watch room', t: 'office1', a: 0.6 }]
      : [{ n: 'Dormitory', t: 'dorm', a: 1.5 }, { n: 'Kitchen & mess', t: 'kitchen', a: 1.2, o: { dining: true } }, { n: 'Gym', t: 'gym', a: 1 }, { n: 'Showers', t: 'toilets', a: 0.6 }],
    'City hall': q => q === 0 ? [{ n: 'Citizens’ service hall', t: 'counters', a: 3, big: true }, { n: 'Registry office', t: 'office1', a: 1 }, { n: 'Wedding room', t: 'chamber', a: 1.2 }]
      : q === 1 ? [{ n: 'Council chamber', t: 'chamber', a: 3, big: true }, { n: 'Mayor’s office', t: 'office1', a: 1 }, { n: 'Committee room', t: 'meeting', a: 0.8, rep: 2 }] : [{ n: 'Department office', t: 'office1', a: 1, rep: 6 }, { n: 'Meeting room', t: 'meeting', a: 0.8 }],
    'Place of worship': q => q === 0 ? [{ n: 'Prayer hall', t: 'worship', a: 6, big: true }, { n: 'Vestry / office', t: 'office1', a: 0.5 }, { n: /mosque/i.test('') ? 'Ablutions' : 'Toilets', t: 'toilets', a: 0.4 }] : [{ n: 'Gallery', t: 'worship', a: 3, big: true }, { n: 'Classroom', t: 'classroom', a: 1, rep: 2 }],
    'Market hall': () => [{ n: 'Market hall', t: 'stalls', a: 8, big: true }, { n: 'Cold store', t: 'coldroom', a: 0.5 }, { n: 'Market office', t: 'office1', a: 0.3 }, { n: 'Toilets', t: 'toilets', a: 0.3 }],
    'Warehouse': q => q === 0 ? [{ n: 'Storage hall', t: 'racking', a: 10, big: true }, { n: 'Forklift charging', t: 'garage', a: 0.4 }, { n: 'Goods-in office', t: 'office1', a: 0.3 }] : [{ n: 'Dispatch office', t: 'openoffice', a: 2 }, { n: 'Staff room', t: 'pantry', a: 1 }, { n: 'Toilets', t: 'toilets', a: 0.4 }],
    'Factory': q => q === 0 ? [{ n: 'Production hall', t: 'production', a: 10, big: true }, { n: 'Goods in / out', t: 'racking', a: 2 }, { n: 'Tool store', t: 'store', a: 0.3 }] : [{ n: 'Offices', t: 'openoffice', a: 2 }, { n: 'Canteen', t: 'dining', a: 1.5, o: { canteen: true } }, { n: 'Changing & showers', t: 'toilets', a: 0.6 }],
    'Bus terminal': q => q === 0 ? [{ n: 'Concourse', t: 'concourse', a: 5, big: true }, { n: 'Café', t: 'bar', a: 0.8 }, { n: 'Toilets', t: 'toilets', a: 0.4 }] : [{ n: 'Control room', t: 'openoffice', a: 1 }, { n: 'Drivers’ rest room', t: 'pantry', a: 1 }],
    'Train station': q => q === 0 ? [{ n: 'Concourse', t: 'concourse', a: 5, big: true }, { n: 'Shop', t: 'shop', a: 0.6, rep: 2 }, { n: 'Café', t: 'bar', a: 0.8 }, { n: 'Toilets', t: 'toilets', a: 0.4 }] : [{ n: 'Station management', t: 'openoffice', a: 1 }, { n: 'First-class lounge', t: 'bar', a: 1 }, { n: 'Staff room', t: 'pantry', a: 0.6 }],
    'Courthouse': q => q === 0 ? [{ n: 'Public hall & security', t: 'waiting', a: 2, big: true }, { n: 'Information desk', t: 'reception', a: 0.6 }, { n: 'Witness service', t: 'office1', a: 0.6 }, { n: 'Holding cell', t: 'cell', a: 0.3, rep: 3 }] : [{ n: 'Courtroom', t: 'courtroom', a: 2.2, rep: 2 }, { n: 'Judge’s chambers', t: 'office1', a: 0.6, rep: 2 }, { n: 'Jury room', t: 'meeting', a: 0.8 }],
    'Public library': q => q === 0 ? [{ n: 'Lending library', t: 'library', a: 4, big: true }, { n: 'Children’s library', t: 'library', a: 1.5 }, { n: 'Café', t: 'bar', a: 0.6 }] : [{ n: 'Reading room', t: 'library', a: 4, big: true }, { n: 'Study room', t: 'meeting', a: 0.6, rep: 2 }, { n: 'Local archive', t: 'archive', a: 0.8 }],
    'Museum': q => [{ n: q === 0 ? 'Temporary exhibition' : 'Gallery', t: 'gallery', a: 3, big: true }, { n: 'Gallery', t: 'gallery', a: 1.5, rep: 2 }, ...(q === 0 ? [{ n: 'Shop', t: 'shop', a: 0.6 }, { n: 'Café', t: 'bar', a: 0.6 }] : [])],
    'Theatre': q => q === 0 ? [{ n: 'Auditorium', t: 'auditorium', a: 6, big: true }, { n: 'Foyer bar', t: 'bar', a: 1.2 }, { n: 'Box office', t: 'reception', a: 0.4 }, { n: 'Toilets', t: 'toilets', a: 0.4 }] : [{ n: 'Dressing room', t: 'office1', a: 0.6, rep: 4 }, { n: 'Rehearsal room', t: 'studio', a: 2 }, { n: 'Wardrobe & stores', t: 'store', a: 1 }],
    'Cinema': q => q === 0 ? [{ n: 'Lobby & concessions', t: 'concourse', a: 2, big: true }, { n: 'Screen 1', t: 'auditorium', a: 3, o: { cinema: true } }, { n: 'Toilets', t: 'toilets', a: 0.4 }] : [{ n: 'Screen', t: 'auditorium', a: 2.4, rep: 2, o: { cinema: true } }, { n: 'Projection room', t: 'plant', a: 0.4 }],
    'University building': q => q === 0 ? [{ n: 'Lecture theatre', t: 'auditorium', a: 3, big: true }, { n: 'Student services', t: 'reception', a: 1 }, { n: 'Café', t: 'bar', a: 1 }] : [{ n: 'Seminar room', t: 'classroom', a: 1, rep: 4 }, { n: q % 2 ? 'Laboratory' : 'Computer lab', t: q % 2 ? 'lab' : 'openoffice', a: 1.6 }, { n: 'Staff office', t: 'office1', a: 0.5, rep: 3 }],
    'Prison block': q => q === 0 ? [{ n: 'Visits hall', t: 'dining', a: 2 }, { n: 'Kitchen', t: 'ckitchen', a: 1.2 }, { n: 'Healthcare', t: 'consult', a: 0.8 }, { n: 'Reception & search', t: 'reception', a: 1 }] : [{ n: 'Cell', t: 'cell', a: 0.35, rep: 14 }, { n: 'Association room', t: 'dining', a: 1.6 }, { n: 'Landing office', t: 'office1', a: 0.5 }],
    'Parliament': q => q === 0 ? [{ n: 'Debating chamber', t: 'chamber', a: 5, big: true }, { n: 'Visitor entrance', t: 'reception', a: 1 }] : [{ n: 'Committee room', t: 'meeting', a: 1, rep: 3 }, { n: 'Members’ office', t: 'office1', a: 0.5, rep: 6 }, { n: 'Library', t: 'library', a: 1.6 }],
    'Kindergarten': q => q === 0 ? [{ n: 'Group room', t: 'classroom', a: 1.4, rep: 3, o: { small: true } }, { n: 'Nap room', t: 'dorm', a: 1 }, { n: 'Kitchen', t: 'kitchen', a: 0.6 }, { n: 'Children’s toilets', t: 'toilets', a: 0.4 }] : [{ n: 'Staff room', t: 'pantry', a: 1 }, { n: 'Office', t: 'office1', a: 0.6 }, { n: 'Storage', t: 'store', a: 0.8 }],
    'Nursing home': q => q === 0 ? [{ n: 'Dining room', t: 'dining', a: 2 }, { n: 'Lounge', t: 'living', a: 1.6 }, { n: 'Therapy room', t: 'gym', a: 1 }, { n: 'Reception', t: 'reception', a: 0.6 }, { n: 'Kitchen', t: 'ckitchen', a: 0.8 }] : [{ n: 'Resident’s room', t: 'patientroom', a: 1, rep: 10, o: { beds: 1, ens: true } }, { n: 'Nurses’ station', t: 'reception', a: 0.6 }, { n: 'Assisted bathroom', t: 'bath', a: 0.4, sz: 12 }, { n: 'Lounge', t: 'living', a: 0.8, sz: 30 }],
    'Sports hall': q => q === 0 ? [{ n: 'Sports hall', t: 'sports', a: 8, big: true }, { n: 'Changing rooms', t: 'toilets', a: 0.6, rep: 2 }, { n: 'Equipment store', t: 'store', a: 0.6 }, { n: 'Reception', t: 'reception', a: 0.5 }] : [{ n: 'Gym', t: 'gym', a: 2 }, { n: 'Studio', t: 'studio', a: 1.5 }, { n: 'Café', t: 'bar', a: 1 }],
    'Swimming-pool building': q => q === 0 ? [{ n: 'Pool hall', t: 'pool', a: 8, big: true }, { n: 'Changing village', t: 'toilets', a: 1 }, { n: 'Plant room', t: 'plant', a: 0.8 }, { n: 'Reception', t: 'reception', a: 0.5 }] : [{ n: 'Gym', t: 'gym', a: 2 }, { n: 'Spectator gallery', t: 'waiting', a: 1 }],
    'Indoor arena': q => q === 0 ? [{ n: 'Arena floor', t: 'sports', a: 10, big: true }, { n: 'Concourse', t: 'concourse', a: 1.5 }, { n: 'Changing rooms', t: 'toilets', a: 0.6, rep: 2 }] : [{ n: 'Upper tier concourse', t: 'waiting', a: 2 }, { n: 'Hospitality box', t: 'bar', a: 0.6, rep: 4 }],
    'Ice rink': q => q === 0 ? [{ n: 'Ice rink', t: 'ice', a: 10, big: true }, { n: 'Skate hire', t: 'shop', a: 0.6 }, { n: 'Changing rooms', t: 'toilets', a: 0.6 }, { n: 'Ice plant', t: 'plant', a: 0.8 }] : [{ n: 'Spectator gallery', t: 'waiting', a: 2 }, { n: 'Café', t: 'bar', a: 1 }],
    'Opera house': q => q === 0 ? [{ n: 'Auditorium', t: 'auditorium', a: 7, big: true }, { n: 'Grand foyer', t: 'bar', a: 2 }, { n: 'Box office', t: 'reception', a: 0.4 }] : [{ n: 'Dressing room', t: 'office1', a: 0.6, rep: 4 }, { n: 'Rehearsal studio', t: 'studio', a: 2 }, { n: 'Scenery workshop', t: 'production', a: 2 }],
    'Hotel': q => q === 0 ? null : null,
  };
  const ALIAS = { 'Health clinic': 'GP:Health', 'Medical centre': 'GP:Health', 'Maternity hospital': 'Hospital', 'Psychiatric hospital': 'Hospital', 'Indoor tennis centre': 'Sports hall', 'Gymnasium': 'Sports hall', 'Recreation centre': 'Sports hall', 'Monastery': 'Place of worship', 'Convent': 'Place of worship', 'Chapel': 'Place of worship', 'Pagoda': 'Place of worship', 'Distribution centre': 'Warehouse', 'Logistics centre': 'Warehouse', 'Cold storage facility': 'Warehouse', 'Food processing plant': 'Factory', 'Brewery': 'Factory', 'Distillery': 'Factory', 'Chemical plant': 'Factory', 'Industrial workshop': 'Factory', 'Manufacturing plant': 'Factory', 'Printing house': 'Factory', 'College': 'University building', 'Technical college': 'University building', 'Vocational school': 'School', 'Boarding school': 'School', 'Religious school': 'School', 'Music school': 'School', 'Art school': 'School', 'Metro station': 'Train station', 'Airport terminal': 'Train station', 'Art gallery': 'Museum', 'Exhibition gallery': 'Museum', 'Heritage centre': 'Museum', 'Science centre': 'Museum', 'Cultural centre': 'Museum', 'Detention centre': 'Prison block', 'Water park': 'Swimming-pool building', 'Bathhouse': 'Swimming-pool building', 'Supermarket': 'GP:Shop', 'Department store': 'GP:Shop', 'Shopping arcade': 'GP:Shop', 'Courthouse': 'Courthouse', 'Planetarium': 'Cinema', 'Convention centre': 'Theatre', 'Exhibition hall': 'Market hall', 'Bus depot': 'GP:Depot', 'Tram depot': 'GP:Depot', 'Railway depot': 'GP:Depot', 'Railway maintenance works': 'GP:Depot', 'Hangar': 'GP:Depot', 'Municipal maintenance depot': 'GP:Depot', 'Parking garage': 'GP:Garage', 'Ambulance station': 'GP:Ambulance', 'Glasshouse': 'GP:Glass', 'Stables': 'GP:Barn', 'Animal house': 'GP:Barn', 'Barracks': 'GP:Barracks', 'Student dormitory': 'GP:Rooms', 'Hostel': 'GP:Rooms', 'Orphanage': 'GP:Rooms', 'Homeless shelter': 'GP:Rooms', 'Staff quarters': 'GP:Rooms', 'Emergency shelter': 'GP:Rooms', 'Guest house': 'GP:Rooms', 'Bowling alley': 'GP:Bowling', 'Casino': 'GP:Casino', 'Restaurant': 'GP:Rest', 'Restaurant complex': 'GP:Rest', 'Café': 'GP:Rest', 'Fitness centre': 'GP:Fit', 'Boxing gym': 'GP:Fit', 'Martial arts centre': 'GP:Fit', 'Yoga studio': 'GP:Fit', 'Squash centre': 'GP:Fit', 'Dental clinic': 'GP:Dental' };
  const GPROG = {
    Health: q => q === 0 ? [{ n: 'Waiting', t: 'waiting', a: 1.4 }, { n: 'Reception', t: 'reception', a: 0.6 }, { n: 'Consulting room', t: 'consult', a: 0.6, rep: 3 }, { n: 'Pharmacy counter', t: 'shop', a: 0.6 }, { n: 'Toilets', t: 'toilets', a: 0.3 }] : [{ n: 'Treatment room', t: 'consult', a: 0.6, rep: 5 }, { n: 'Staff room', t: 'pantry', a: 0.6 }],
    Dental: q => [{ n: 'Surgery', t: 'shop', a: 0.7, rep: 3, o: { n2: 'Dental' } }, { n: 'Reception & waiting', t: 'reception', a: 1 }, { n: 'Sterilisation', t: 'lab', a: 0.5 }, { n: 'X-ray', t: 'imaging', a: 0.4 }],
    Education: q => q === 0 ? [{ n: 'Hall', t: 'auditorium', a: 2, big: true }, { n: 'Reception & offices', t: 'reception', a: 0.8 }, { n: 'Classroom', t: 'classroom', a: 1, rep: 2 }, { n: 'Toilets', t: 'toilets', a: 0.4 }] : [{ n: 'Classroom', t: 'classroom', a: 1, rep: 4 }, { n: 'Lab', t: 'lab', a: 1.2 }, { n: 'Toilets', t: 'toilets', a: 0.4 }],
    Government: q => q === 0 ? [{ n: 'Public counters', t: 'counters', a: 3, big: true }, { n: 'Interview room', t: 'office1', a: 0.5, rep: 2 }, { n: 'Toilets', t: 'toilets', a: 0.4 }] : [{ n: 'Office', t: 'office1', a: 0.8, rep: 6 }, { n: 'Meeting room', t: 'meeting', a: 1 }, { n: 'Records', t: 'archive', a: 0.8 }],
    Culture: q => [{ n: q === 0 ? 'Foyer & hall' : 'Gallery', t: 'gallery', a: 3, big: true }, { n: 'Room', t: 'gallery', a: 1, rep: 2 }, { n: 'Toilets', t: 'toilets', a: 0.3 }],
    Commerce: q => q === 0 ? [{ n: 'Sales floor', t: 'shop', a: 4, big: true }, { n: 'Stock room', t: 'backroom', a: 1 }, { n: 'Office', t: 'office1', a: 0.4 }, { n: 'Toilets', t: 'toilets', a: 0.3 }] : [{ n: 'Sales floor', t: 'shop', a: 3, big: true }, { n: 'Stock room', t: 'backroom', a: 1 }, { n: 'Staff room', t: 'pantry', a: 0.5 }],
    Shop: q => [{ n: q === 0 ? 'Supermarket floor' : 'Sales floor', t: 'shop', a: 5, big: true, o: { n2: 'grocer' } }, { n: 'Warehouse & goods in', t: 'racking', a: 1.4 }, { n: 'Bakery', t: 'ckitchen', a: 0.5 }, { n: 'Staff room', t: 'pantry', a: 0.4 }],
    Services: q => q === 0 ? [{ n: 'Service counter & waiting', t: 'counters', a: 2, big: true }, { n: 'Workroom', t: 'office1', a: 1 }, { n: 'Toilets', t: 'toilets', a: 0.3 }] : [{ n: 'Workroom', t: 'office1', a: 1, rep: 3 }, { n: 'Staff room', t: 'pantry', a: 0.6 }],
    Media: q => q === 0 ? [{ n: 'Studio', t: 'studio', a: 3, big: true }, { n: 'Control room', t: 'openoffice', a: 1 }, { n: 'Reception', t: 'reception', a: 0.6 }] : [{ n: 'Newsroom', t: 'openoffice', a: 2.5 }, { n: 'Edit suite', t: 'office1', a: 0.5, rep: 4 }],
    Transport: q => q === 0 ? [{ n: 'Ticket hall', t: 'concourse', a: 3, big: true }, { n: 'Toilets', t: 'toilets', a: 0.4 }, { n: 'Staff room', t: 'pantry', a: 0.5 }] : [{ n: 'Control room', t: 'openoffice', a: 1.5 }, { n: 'Staff facilities', t: 'dorm', a: 1 }],
    Industry: q => q === 0 ? [{ n: 'Workshop hall', t: 'production', a: 6, big: true }, { n: 'Stores', t: 'racking', a: 1.5 }, { n: 'Office', t: 'office1', a: 0.4 }] : [{ n: 'Offices', t: 'openoffice', a: 1.5 }, { n: 'Canteen', t: 'dining', a: 1, o: { canteen: true } }, { n: 'Changing rooms', t: 'toilets', a: 0.5 }],
    'Sport & leisure': q => q === 0 ? [{ n: 'Main hall', t: 'sports', a: 5, big: true }, { n: 'Changing rooms', t: 'toilets', a: 0.6, rep: 2 }, { n: 'Reception', t: 'reception', a: 0.5 }] : [{ n: 'Gym', t: 'gym', a: 2 }, { n: 'Studio', t: 'studio', a: 1.5 }, { n: 'Café', t: 'bar', a: 1 }],
    'Religion & memorial': q => q === 0 ? [{ n: 'Main hall', t: 'worship', a: 5, big: true }, { n: 'Office', t: 'office1', a: 0.5 }] : [{ n: 'Community room', t: 'dining', a: 1.5 }, { n: 'Classroom', t: 'classroom', a: 1, rep: 2 }],
    Utilities: q => q === 0 ? [{ n: 'Plant hall', t: 'plant', a: 6, big: true }, { n: 'Control room', t: 'office1', a: 0.8 }, { n: 'Workshop', t: 'garage', a: 0.8 }] : [{ n: 'Control & monitoring', t: 'openoffice', a: 1.5 }, { n: 'Staff room', t: 'pantry', a: 0.6 }],
    Housing: q => q === 0 ? [{ n: 'Reception', t: 'reception', a: 0.8 }, { n: 'Common room', t: 'living', a: 1.5 }, { n: 'Kitchen', t: 'kitchen', a: 1, o: { dining: true } }, { n: 'Laundry', t: 'utility', a: 0.5 }, { n: 'Room', t: 'bedroom', a: 0.6, rep: 3 }] : [{ n: 'Room', t: 'bedroom', a: 0.6, rep: 8 }, { n: 'Shared bathroom', t: 'toilets', a: 0.6 }],
    Rooms: q => q === 0 ? [{ n: 'Reception', t: 'reception', a: 0.8 }, { n: 'Common room', t: 'living', a: 1.5 }, { n: 'Kitchen', t: 'kitchen', a: 1, o: { dining: true } }, { n: 'Laundry', t: 'utility', a: 0.5 }, { n: 'Dormitory', t: 'dorm', a: 1, rep: 2, o: { bunk: true } }] : [{ n: 'Room', t: 'dorm', a: 0.7, rep: 6, o: { bunk: true } }, { n: 'Shared bathroom', t: 'toilets', a: 0.6 }],
    'Public safety': q => q === 0 ? [{ n: 'Vehicle garage', t: 'engines', a: 3, big: true }, { n: 'Front desk', t: 'reception', a: 0.6 }, { n: 'Stores', t: 'store', a: 0.6 }] : [{ n: 'Offices', t: 'openoffice', a: 1.5 }, { n: 'Crew room', t: 'dorm', a: 1 }],
    Barracks: q => [{ n: 'Dormitory', t: 'dorm', a: 1.5, rep: q === 0 ? 2 : 4, o: { bunk: true } }, { n: 'Ablutions', t: 'toilets', a: 0.8 }, ...(q === 0 ? [{ n: 'Mess hall', t: 'dining', a: 2, o: { canteen: true } }, { n: 'Armoury', t: 'store', a: 0.5 }] : [])],
    Depot: q => q === 0 ? [{ n: 'Maintenance hall', t: 'production', a: 8, big: true }, { n: 'Parts store', t: 'racking', a: 1.2 }, { n: 'Office', t: 'office1', a: 0.5 }] : [{ n: 'Offices', t: 'openoffice', a: 1.5 }, { n: 'Mess room', t: 'pantry', a: 0.8 }],
    Garage: q => null, Ambulance: q => q === 0 ? [{ n: 'Ambulance bay', t: 'ambulance', a: 4, big: true }, { n: 'Crew room', t: 'pantry', a: 0.8 }, { n: 'Equipment store', t: 'store', a: 0.6 }] : [{ n: 'Offices', t: 'openoffice', a: 1 }, { n: 'Rest room', t: 'dorm', a: 1 }],
    Glass: q => [{ n: 'Glasshouse', t: 'greenhouse', a: 8, big: true }, { n: 'Potting shed', t: 'store', a: 0.5 }],
    Barn: q => q === 0 ? [{ n: 'Stalls', t: 'barn', a: 8, big: true }, { n: 'Feed store', t: 'store', a: 0.8 }, { n: 'Tack room', t: 'store', a: 0.4 }] : [{ n: 'Hayloft', t: 'store', a: 3 }],
    Bowling: q => [{ n: 'Lanes', t: 'production', a: 6, big: true }, { n: 'Bar', t: 'bar', a: 1.2 }, { n: 'Shoe hire', t: 'shop', a: 0.4 }],
    Casino: q => [{ n: 'Gaming floor', t: 'bar', a: 6, big: true }, { n: 'Cashier', t: 'counters', a: 0.6 }, { n: 'Restaurant', t: 'dining', a: 1.5 }],
    Rest: q => q === 0 ? [{ n: 'Dining room', t: 'dining', a: 4, big: true }, { n: 'Kitchen', t: 'ckitchen', a: 1.5 }, { n: 'Bar', t: 'bar', a: 1 }, { n: 'Toilets', t: 'toilets', a: 0.4 }] : [{ n: 'Private dining', t: 'dining', a: 2 }, { n: 'Staff room', t: 'pantry', a: 0.6 }, { n: 'Office', t: 'office1', a: 0.4 }],
    Fit: q => [{ n: 'Gym floor', t: 'gym', a: 4, big: true }, { n: 'Studio', t: 'studio', a: 1.6 }, { n: 'Changing rooms', t: 'toilets', a: 0.6, rep: 2 }, { n: 'Reception', t: 'reception', a: 0.4 }],
  };
  FLOOR.prog = (P, S) => {
    const al = ALIAS[S.use] || S.use;
    let fn = al.startsWith('GP:') ? GPROG[al.slice(3)] : PROG[al];
    if (!fn) fn = GPROG[S.grp] || GPROG.Commerce;
    if (al === 'GP:Garage') return FLOOR.parking(P, Object.assign({}, S, { lvl: S.q === 0 ? 'G' : String(S.q) }));
    let list = fn(S.q);
    if (!list) list = GPROG.Commerce(S.q);
    // repeat entries & number them
    const L = [];
    const FILLABLE = { classroom: 1, office1: 1, patientroom: 1, consult: 1, cell: 1, dorm: 1, gallery: 1, bedroom: 1, lab: 1, meeting: 1, shop: 1 };
    const firstRep = list.find(z => z.fill) || list.find(z => z.rep && FILLABLE[z.t]);
    for (const z of list) { const n = z.rep || 1; for (let k = 0; k < n; k++) L.push(Object.assign({}, z, { base: z.n, pre: S.q > 0 ? S.q + '.' : '', fill: z === firstRep && k === 0, n: n > 1 || z.t === 'classroom' ? `${z.n} ${S.q > 0 ? S.q + '.' : ''}${k + 1}` : z.n })); }
    // no repeated room and no hall to absorb the space: extra offices / stores fill a big floor
    if (!firstRep && !L.some(z => z.big) && !list.some(z => z.rep)) L.push({ n: S.grp === 'Industry' || S.grp === 'Utilities' ? 'Store' : 'Office', base: S.grp === 'Industry' || S.grp === 'Utilities' ? 'Store' : 'Office', pre: '', t: S.grp === 'Industry' || S.grp === 'Utilities' ? 'store' : 'office1', fill: true, sz: 18 });
    program(P, L, { entrance: S.q === 0, lobby: S.q === 0 && !L.some(z => z.big) && P.W > 14 });
  };
  FLOOR.generic = FLOOR.prog;

  // countryside buildings, matched on name
  function placeKind(name, q, F) {
    if (/hotel|inn|lodge|motel|resort/i.test(name)) return q === 0 ? 'hotellobby' : 'hotel';
    if (/farmhouse|house|home|cottage|bungalow|chalet|cabin/i.test(name)) return 'house';
    if (/barn|parlour|stable|fold|sty|coop/i.test(name)) return 'P:Barn';
    if (/shed|garage|equipment|machin/i.test(name)) return 'P:Shed';
    if (/greenhouse|glass/i.test(name)) return 'P:Glass';
    if (/church|chapel|mosque|temple|shrine/i.test(name)) return 'P:Worship';
    if (/restaurant|café|cafe|diner/i.test(name)) return 'P:Rest';
    if (/market|auction/i.test(name)) return 'P:Market';
    return 'P:Generic';
  }
  FLOOR['P:Barn'] = (P, S) => { program(P, GPROG.Barn(S.q)); };
  FLOOR['P:Shed'] = (P, S) => { const R = P.room(0, 0, P.W, P.D, S.name, 'barn'); P.link(R, 'S', Math.min(5, P.W * 0.4), 0.5, 'dock'); };
  FLOOR['P:Glass'] = (P, S) => { program(P, GPROG.Glass(S.q)); };
  FLOOR['P:Worship'] = (P, S) => { program(P, PROG['Place of worship'](S.q), { entrance: true }); };
  FLOOR['P:Rest'] = (P, S) => { program(P, GPROG.Rest(S.q), { entrance: true }); };
  FLOOR['P:Market'] = (P, S) => { program(P, PROG['Market hall'](S.q), { entrance: true }); };
  FLOOR['P:Generic'] = (P, S) => { program(P, S.q === 0 ? [{ n: 'Main room', t: 'counters', a: 2, big: P.W > 12 }, { n: 'Office', t: 'office1', a: 1 }, { n: 'Toilets', t: 'toilets', a: 0.4 }] : [{ n: 'Office', t: 'office1', a: 1, rep: 2 }, { n: 'Store', t: 'store', a: 0.6 }], { entrance: S.q === 0 }); };

  // ------------------------------------------------------------------ entry point
  function make(S) {
    // long side horizontal
    if (S.D > S.W) { const t = S.W; S.W = S.D; S.D = t; }
    S.W = Math.max(4, S.W); S.D = Math.max(3.5, S.D);
    let kind = S.kind;
    if (S.place) { kind = S.q === S.F ? 'roof' : placeKind(S.name, S.q, S.F); if (kind === 'house') S.e = Object.assign({ beds: Math.max(2, Math.min(4, Math.round(S.W * S.D / 35))) }, S.e); if (kind === 'hotel') S.e = Object.assign({ rooms: Math.max(4, Math.round(S.W * S.D * 0.75 / 30)) }, S.e); }
    if (kind === 'roof' && !S.e.what) S.e = Object.assign({ what: S.T > 0.55 ? 'Flat roof terrace' : 'Pitched roof', det: S.T > 0.55 ? 'roof terrace, water tank' : '', pitched: S.T <= 0.55 && !/barn|shed|hall|market|greenhouse|glass/i.test(S.name) }, S.e);
    const P = new Plan(S);
    P.kind = kind;
    (FLOOR[kind] || FLOOR.prog)(P, S);
    // every room gets a way in: through a corridor / hall of its own unit first, then any neighbour of the same unit
    const PRI = { corridor: 0, hall: 1, landing: 1, entry: 2, lobby: 2, lliftlobby: 2, living: 3, reception: 3, kitchen: 4, store: 12, plant: 12, accwc: 30, wc: 30, bath: 30, toilets: 25, cleaner: 20, eriser: 22, switch: 22, bedroom: 15, hotelroom: 28, patientroom: 28, cell: 40, stair: 18, lift: 99 };
    const hasDoor = R => P.doors.some(d => d.into === R || (d.vert ? (Math.abs(d.x0 - R.x) < 0.05 || Math.abs(d.x0 - R.x - R.w) < 0.05) && d.y0 >= R.y - 0.05 && d.y1 <= R.y + R.h + 0.05 : (Math.abs(d.y0 - R.y) < 0.05 || Math.abs(d.y0 - R.y - R.h) < 0.05) && d.x0 >= R.x - 0.05 && d.x1 <= R.x + R.w + 0.05));
    for (let pass = 0; pass < 2; pass++) for (const R of P.rooms) {
      if (R.ext || !R.walls || /^(lift|riser|roof|court)$/.test(R.t) || hasDoor(R)) continue;
      const nb = P.rooms.filter(o => o !== R && !o.ext && (o.flat === R.flat || !o.flat || (!R.flat && o.t !== 'bedroom'))).sort((a, b) => (PRI[a.t] ?? 9) - (PRI[b.t] ?? 9));
      for (const o of nb) if (P.link(R, o, 0.8)) break;
    }
    for (const R of P.rooms) { const d = T[R.t]; if (d && d.f) { try { d.f(P, R); } catch (e) { /* keep the plan even if one room fails */ } } }
    // windows on the façade
    for (const R of P.rooms) {
      if (!R.walls && R.t !== 'openoffice') continue;
      for (const s of R.win) {
        const vert = s === 'E' || s === 'W', len = vert ? R.h : R.w;
        if (len < 1.2) continue;
        const bays = Math.max(1, Math.round(len / (R.t === 'openoffice' || P.H > 4.5 ? 1.8 : 3.2)));
        const ww = R.t === 'openoffice' ? len / bays - 0.25 : Math.min(len / bays - 0.4, R.t === 'bath' || R.t === 'wc' ? 0.6 : 1.8);
        for (let k = 0; k < bays; k++) {
          const c = (vert ? R.y : R.x) + len * (k + 0.5) / bays;
          if (P.doors.some(d => (vert ? d.vert && Math.abs(d.x0 - (s === 'W' ? R.x : R.x + R.w)) < 0.05 && d.y0 < c + ww / 2 && d.y1 > c - ww / 2 : !d.vert && Math.abs(d.y0 - (s === 'N' ? R.y : R.y + R.h)) < 0.05 && d.x0 < c + ww / 2 && d.x1 > c - ww / 2))) continue;
          const x = vert ? (s === 'W' ? R.x : R.x + R.w) : c - ww / 2, y = vert ? c - ww / 2 : (s === 'N' ? R.y : R.y + R.h);
          P.wins.push({ x0: x, y0: y, x1: vert ? x : x + ww, y1: vert ? y + ww : y, vert, w: ww, sill: R.t === 'bath' || R.t === 'wc' ? 1.5 : R.t === 'kitchen' ? 1.05 : P.H > 4.5 ? 0.3 : 0.85 });
        }
      }
    }
    return P;
  }

  // ------------------------------------------------------------------ drawing (SVG)
  const shade = (hex, k) => { if (!hex || hex[0] !== '#') return '#888'; const n = parseInt(hex.slice(1), 16); const f = v => Math.max(0, Math.min(255, Math.round(v * k))); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; };
  function svg(P, opt) {
    opt = opt || {};
    const pad = 2.2, minY = Math.min(0, ...P.ext.map(e => e.y)), maxY = Math.max(P.D, ...P.ext.map(e => e.y + e.h));
    const minX = Math.min(0, ...P.ext.map(e => e.x)), maxX = Math.max(P.W, ...P.ext.map(e => e.x + e.w));
    const vw = maxX - minX + pad * 2, vh = maxY - minY + pad * 2;
    const o = [], hov = [];
    const H = (i, extra) => `data-h="${hov.push(i) - 1}"${extra || ''}`;
    const f2 = v => Math.round(v * 100) / 100;
    o.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${f2(minX - pad)} ${f2(minY - pad)} ${f2(vw)} ${f2(vh)}" class="plan" preserveAspectRatio="xMidYMid meet">`);
    o.push(`<defs><pattern id="hatch" width="0.4" height="0.4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="0.4" stroke="#bbb" stroke-width="0.06"/></pattern></defs>`);
    // rooms (floors)
    for (const R of P.rooms) o.push(`<rect x="${f2(R.x)}" y="${f2(R.y)}" width="${f2(R.w)}" height="${f2(R.h)}" fill="${FIN[R.fin] ? FIN[R.fin][0] : '#eee'}" ${H({ room: R })} class="rm"/>`);
    // markings (courts, parking aisles, prayer rows, ridges)
    for (const m of P.marks) {
      if (m.line) o.push(`<line x1="${f2(m.x)}" y1="${f2(m.y)}" x2="${f2(m.x2)}" y2="${f2(m.y2)}" stroke="#5b4a3a" stroke-width="0.12" ${H({ mark: m })}/>`);
      else if (m.circle) o.push(`<circle cx="${f2(m.x + m.w / 2)}" cy="${f2(m.y + m.h / 2)}" r="${f2(m.w / 2)}" fill="none" stroke="#4a6fd8" stroke-width="0.04" stroke-dasharray="0.15 0.1" ${H({ mark: m })}/>`);
      else if (m.rink) o.push(`<rect x="${f2(m.x)}" y="${f2(m.y)}" width="${f2(m.w)}" height="${f2(m.h)}" rx="${f2(Math.min(8.5, m.h / 3))}" fill="#eef7fb" stroke="#c0392b" stroke-width="0.15" ${H({ mark: m })}/><line x1="${f2(m.x + m.w / 2)}" y1="${f2(m.y)}" x2="${f2(m.x + m.w / 2)}" y2="${f2(m.y + m.h)}" stroke="#c0392b" stroke-width="0.3"/>`);
      else if (/court/i.test(m.n)) o.push(`<rect x="${f2(m.x)}" y="${f2(m.y)}" width="${f2(m.w)}" height="${f2(m.h)}" fill="#d9a35f" fill-opacity="0.35" stroke="#fff" stroke-width="0.08" ${H({ mark: m })}/><line x1="${f2(m.w > m.h ? m.x + m.w / 2 : m.x)}" y1="${f2(m.w > m.h ? m.y : m.y + m.h / 2)}" x2="${f2(m.w > m.h ? m.x + m.w / 2 : m.x + m.w)}" y2="${f2(m.w > m.h ? m.y + m.h : m.y + m.h / 2)}" stroke="#fff" stroke-width="0.08"/><circle cx="${f2(m.x + m.w / 2)}" cy="${f2(m.y + m.h / 2)}" r="${f2(Math.min(m.w, m.h) * 0.12)}" fill="none" stroke="#fff" stroke-width="0.08"/>`);
      else o.push(`<rect x="${f2(m.x)}" y="${f2(m.y)}" width="${f2(m.w)}" height="${f2(m.h)}" fill="${/aisle|lane|Walkway|passage/i.test(m.n) ? '#f3e7a6' : /gate|turnstile/i.test(m.n) ? '#555' : '#000'}" fill-opacity="${/aisle|lane|Walkway|passage/i.test(m.n) ? 0.35 : /row/i.test(m.n) ? 0.25 : 0.6}" ${H({ mark: m })}/>`);
    }
    // furniture
    const lay = k => k === 'rug' || k === 'bay' ? 0 : k === 'void' ? 1 : k === 'lamp' ? 3 : 2;
    for (const it of P.items.slice().sort((a, b) => lay(a.k) - lay(b.k))) o.push(drawItem(it, H, f2));
    // walls
    const wallW = 0.12;
    for (const R of P.rooms) if (R.walls && !R.ext) o.push(`<rect x="${f2(R.x)}" y="${f2(R.y)}" width="${f2(R.w)}" height="${f2(R.h)}" fill="none" stroke="#3a3a3a" stroke-width="${wallW}" pointer-events="none"/>`);
    for (const R of P.ext) o.push(`<rect x="${f2(R.x)}" y="${f2(R.y)}" width="${f2(R.w)}" height="${f2(R.h)}" fill="none" stroke="#666" stroke-width="0.06" pointer-events="none"/>`);
    o.push(`<rect x="0" y="0" width="${f2(P.W)}" height="${f2(P.D)}" fill="none" stroke="#222" stroke-width="0.3" pointer-events="none"/>`);
    // windows
    for (const w of P.wins) o.push(`<line x1="${f2(w.x0)}" y1="${f2(w.y0)}" x2="${f2(w.x1)}" y2="${f2(w.y1)}" stroke="#ffffff" stroke-width="0.32"/><line x1="${f2(w.x0)}" y1="${f2(w.y0)}" x2="${f2(w.x1)}" y2="${f2(w.y1)}" stroke="#6aaed6" stroke-width="0.1" ${H({ win: w })}/>`);
    // doors: gap + swing arc
    for (const d of P.doors) {
      const R = d.into, gapCol = FIN[R.fin] ? FIN[R.fin][0] : '#eee';
      o.push(`<line x1="${f2(d.x0)}" y1="${f2(d.y0)}" x2="${f2(d.x1)}" y2="${f2(d.y1)}" stroke="${gapCol}" stroke-width="${d.kind === 'main' || d.kind === 'ext' || d.kind === 'dock' || d.kind === 'balc' ? 0.34 : 0.16}" ${H({ door: d })}/>`);
      if (d.kind === 'lift' || d.into.t === 'lift') o.push(`<line x1="${f2(d.x0)}" y1="${f2(d.y0)}" x2="${f2(d.x1)}" y2="${f2(d.y1)}" stroke="#8a9096" stroke-width="0.09" pointer-events="none"/>`);
      else if (d.kind !== 'dock' && d.w <= 1.3) {
        // swing into the room: hinge at x0/y0
        const inside = d.vert ? (Math.abs(d.x0 - R.x) < 0.05 ? 1 : -1) : (Math.abs(d.y0 - R.y) < 0.05 ? 1 : -1);
        const hx = d.x0, hy = d.y0, ex = d.vert ? hx + inside * d.w : hx, ey = d.vert ? hy : hy + inside * d.w;
        o.push(`<path d="M${f2(hx)},${f2(hy)} L${f2(ex)},${f2(ey)} A${f2(d.w)},${f2(d.w)} 0 0 ${d.vert ? (inside > 0 ? 1 : 0) : (inside > 0 ? 0 : 1)} ${f2(d.x1)},${f2(d.y1)}" fill="none" stroke="#777" stroke-width="0.04" pointer-events="none"/>`);
      } else if (d.kind === 'dock' || d.w > 1.3) o.push(`<line x1="${f2(d.x0)}" y1="${f2(d.y0)}" x2="${f2(d.x1)}" y2="${f2(d.y1)}" stroke="#777" stroke-width="0.05" stroke-dasharray="0.2 0.15" pointer-events="none"/>`);
    }
    // labels
    const fs = clamp(Math.max(vw, vh) / 55, 0.35, 3.0);
    for (const R of P.rooms) {
      if ((R.ext && R.t !== 'balcony') || R.part) continue;
      const big = R.w > fs * 4.5 && R.h > fs * 2.2;
      if (!big) continue;
      const name = R.n.length > 26 ? R.n.slice(0, 25) + '…' : R.n;
      o.push(`<text x="${f2(R.x + R.w / 2)}" y="${f2(R.y + R.h / 2)}" font-size="${f2(Math.min(fs, R.w / Math.max(6, name.length) * 1.7))}" text-anchor="middle" class="rl">${esc(name)}</text>`);
      if (R.h > fs * 3.4 && !R.ext) o.push(`<text x="${f2(R.x + R.w / 2)}" y="${f2(R.y + R.h / 2 + fs * 1.05)}" font-size="${f2(fs * 0.75)}" text-anchor="middle" class="ra">${Math.round(R.w * R.h)} m²</text>`);
    }
    for (const l of P.labels) o.push(`<text x="${f2(l.x)}" y="${f2(l.y)}" font-size="${f2(fs * 0.8)}" text-anchor="middle" class="flb">${esc(l.t)}</text>`);
    // street side & scale bar
    o.push(`<text x="${f2(P.W / 2)}" y="${f2(maxY + pad * 0.75)}" font-size="${f2(fs * 0.8)}" text-anchor="middle" fill="#888">▼ street / entrance side</text>`);
    const sb = P.W > 60 ? 10 : P.W > 25 ? 5 : P.W > 10 ? 2 : 1;
    o.push(`<line x1="0" y1="${f2(minY - pad * 0.45)}" x2="${sb}" y2="${f2(minY - pad * 0.45)}" stroke="#333" stroke-width="${f2(fs * 0.15)}"/><text x="${f2(sb + fs * 0.4)}" y="${f2(minY - pad * 0.45 + fs * 0.3)}" font-size="${f2(fs * 0.8)}" fill="#555">${sb} m</text>`);
    o.push('</svg>');
    return { html: o.join(''), hov };
  }
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  function drawItem(it, H, f2) {
    const { x, y, w, h, c, k, s } = it, hd = H({ item: it });
    const st = c === 'none' ? 'none' : shade(c, 0.72), R = (xx, yy, ww, hh, fill, extra) => `<rect x="${f2(xx)}" y="${f2(yy)}" width="${f2(ww)}" height="${f2(hh)}" fill="${fill}" stroke="${st}" stroke-width="0.03"${extra || ''}/>`;
    const g = inner => `<g ${hd} class="it">${inner}</g>`;
    switch (k) {
      case 'bed': {
        // pillows at the head (wall side)
        const pw = Math.min(0.55, (s === 'N' || s === 'S' ? w : h) / 2 - 0.06), ps = [];
        const n = (s === 'N' || s === 'S' ? w : h) > 1.2 ? 2 : 1;
        for (let i = 0; i < n; i++) {
          const a = (s === 'N' || s === 'S' ? w : h) * (i + 0.5) / n - pw / 2;
          if (s === 'N') ps.push(R(x + a, y + 0.08, pw, 0.35, '#fff')); else if (s === 'S') ps.push(R(x + a, y + h - 0.43, pw, 0.35, '#fff'));
          else if (s === 'W') ps.push(R(x + 0.08, y + a, 0.35, pw, '#fff')); else ps.push(R(x + w - 0.43, y + a, 0.35, pw, '#fff'));
        }
        const fold = s === 'N' ? `<line x1="${f2(x)}" y1="${f2(y + h * 0.35)}" x2="${f2(x + w)}" y2="${f2(y + h * 0.35)}" stroke="${st}" stroke-width="0.03"/>` : s === 'S' ? `<line x1="${f2(x)}" y1="${f2(y + h * 0.65)}" x2="${f2(x + w)}" y2="${f2(y + h * 0.65)}" stroke="${st}" stroke-width="0.03"/>` : s === 'W' ? `<line x1="${f2(x + w * 0.35)}" y1="${f2(y)}" x2="${f2(x + w * 0.35)}" y2="${f2(y + h)}" stroke="${st}" stroke-width="0.03"/>` : `<line x1="${f2(x + w * 0.65)}" y1="${f2(y)}" x2="${f2(x + w * 0.65)}" y2="${f2(y + h)}" stroke="${st}" stroke-width="0.03"/>`;
        return g(R(x, y, w, h, c, ' rx="0.06"') + fold + ps.join(''));
      }
      case 'sofa': {
        const b = 0.22, back = s === 'N' ? R(x, y, w, b, shade(c, 0.85)) : s === 'S' ? R(x, y + h - b, w, b, shade(c, 0.85)) : s === 'W' ? R(x, y, b, h, shade(c, 0.85)) : R(x + w - b, y, b, h, shade(c, 0.85));
        return g(R(x, y, w, h, c, ' rx="0.1"') + back);
      }
      case 'chair': return g(R(x, y, w, h, c, ' rx="0.08"'));
      case 'chair2': return g(R(x, y, w, h, c, ' rx="0.18"') + R(x + w * 0.18, y + h * 0.18, w * 0.64, h * 0.64, shade(c, 1.12), ' rx="0.1"'));
      case 'rtable': return g(`<ellipse cx="${f2(x + w / 2)}" cy="${f2(y + h / 2)}" rx="${f2(w / 2)}" ry="${f2(h / 2)}" fill="${c}" stroke="${st}" stroke-width="0.03"/>`);
      case 'plant': return g(`<circle cx="${f2(x + w / 2)}" cy="${f2(y + h / 2)}" r="${f2(w / 2)}" fill="${c}" stroke="#4f7a40" stroke-width="0.03"/><circle cx="${f2(x + w / 2)}" cy="${f2(y + h / 2)}" r="${f2(w / 5)}" fill="#4f7a40"/>`);
      case 'wc': return g(R(x, y, w, h, c, ' rx="0.05"') + `<ellipse cx="${f2(x + w / 2)}" cy="${f2(y + h / 2)}" rx="${f2(Math.min(w, h) * 0.38)}" ry="${f2(Math.max(w, h) * 0.32)}" fill="#fff" stroke="${st}" stroke-width="0.03" transform="${w > h ? `rotate(90 ${f2(x + w / 2)} ${f2(y + h / 2)})` : ''}"/>`);
      case 'basin': case 'sink': return g(R(x, y, w, h, c) + `<rect x="${f2(x + w * 0.15)}" y="${f2(y + h * 0.18)}" width="${f2(w * 0.7)}" height="${f2(h * 0.64)}" rx="0.08" fill="#fff" stroke="${st}" stroke-width="0.03"/>`);
      case 'bath': return g(R(x, y, w, h, c, ' rx="0.12"') + `<rect x="${f2(x + 0.08)}" y="${f2(y + 0.08)}" width="${f2(w - 0.16)}" height="${f2(h - 0.16)}" rx="0.25" fill="#fff" stroke="${st}" stroke-width="0.03"/>`);
      case 'shower': return g(R(x, y, w, h, c) + `<line x1="${f2(x)}" y1="${f2(y)}" x2="${f2(x + w)}" y2="${f2(y + h)}" stroke="${st}" stroke-width="0.03"/><line x1="${f2(x + w)}" y1="${f2(y)}" x2="${f2(x)}" y2="${f2(y + h)}" stroke="${st}" stroke-width="0.03"/>`);
      case 'hob': { const cs = []; const n = 2; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) cs.push(`<circle cx="${f2(x + w * (i + 0.5) / n)}" cy="${f2(y + h * (j + 0.5) / n)}" r="${f2(Math.min(w, h) * 0.17)}" fill="none" stroke="#999" stroke-width="0.03"/>`); return g(R(x, y, w, h, c) + cs.join('')); }
      case 'car': case 'truck': { const ws = w > h ? `<rect x="${f2(x + w * (s === 'W' ? 0.62 : 0.2))}" y="${f2(y + h * 0.12)}" width="${f2(w * 0.16)}" height="${f2(h * 0.76)}" fill="#cfe3ec"/>` : `<rect x="${f2(x + w * 0.12)}" y="${f2(y + h * (s === 'S' ? 0.62 : 0.2))}" width="${f2(w * 0.76)}" height="${f2(h * 0.16)}" fill="#cfe3ec"/>`; return g(R(x, y, w, h, c, ' rx="0.3"') + ws); }
      case 'stair': {
        const n = Math.max(4, Math.round((s === 'v' ? h : w) / 0.27)), ls = [];
        for (let i = 1; i < n; i++) ls.push(s === 'v' ? `<line x1="${f2(x)}" y1="${f2(y + h * i / n)}" x2="${f2(x + w)}" y2="${f2(y + h * i / n)}" stroke="#999" stroke-width="0.025"/>` : `<line x1="${f2(x + w * i / n)}" y1="${f2(y)}" x2="${f2(x + w * i / n)}" y2="${f2(y + h)}" stroke="#999" stroke-width="0.025"/>`);
        const mid = s === 'v' ? `<line x1="${f2(x + w / 2)}" y1="${f2(y)}" x2="${f2(x + w / 2)}" y2="${f2(y + h)}" stroke="#888" stroke-width="0.04"/>` : `<line x1="${f2(x)}" y1="${f2(y + h / 2)}" x2="${f2(x + w)}" y2="${f2(y + h / 2)}" stroke="#888" stroke-width="0.04"/>`;
        return g(R(x, y, w, h, c) + ls.join('') + (Math.min(w, h) > 1.6 ? mid : ''));
      }
      case 'lift': return g(R(x, y, w, h, c) + `<line x1="${f2(x)}" y1="${f2(y)}" x2="${f2(x + w)}" y2="${f2(y + h)}" stroke="#888" stroke-width="0.04"/><line x1="${f2(x + w)}" y1="${f2(y)}" x2="${f2(x)}" y2="${f2(y + h)}" stroke="#888" stroke-width="0.04"/>`);
      case 'rack': { const ls = []; const vert = h > w; const L = vert ? h : w; for (let a = 2.8; a < L; a += 2.8) ls.push(vert ? `<line x1="${f2(x)}" y1="${f2(y + a)}" x2="${f2(x + w)}" y2="${f2(y + a)}" stroke="#7a3d14" stroke-width="0.06"/>` : `<line x1="${f2(x + a)}" y1="${f2(y)}" x2="${f2(x + a)}" y2="${f2(y + h)}" stroke="#7a3d14" stroke-width="0.06"/>`); return g(R(x, y, w, h, c) + (vert ? `<line x1="${f2(x + w / 2)}" y1="${f2(y)}" x2="${f2(x + w / 2)}" y2="${f2(y + h)}" stroke="#7a3d14" stroke-width="0.04"/>` : '') + ls.join('')); }
      case 'bay': return g(`<rect x="${f2(x)}" y="${f2(y)}" width="${f2(w)}" height="${f2(h)}" fill="none" stroke="#fff" stroke-width="0.1"/>`);
      case 'rug': return g(`<rect x="${f2(x)}" y="${f2(y)}" width="${f2(w)}" height="${f2(h)}" fill="${c}" fill-opacity="0.55" rx="0.05"/>`);
      case 'void': return g(`<rect x="${f2(x)}" y="${f2(y)}" width="${f2(w)}" height="${f2(h)}" fill="url(#hatch)" stroke="#999" stroke-width="0.05" stroke-dasharray="0.3 0.2"/>`);
      case 'parapet': return `<rect x="${f2(x)}" y="${f2(y)}" width="${f2(w)}" height="${f2(h)}" fill="none" stroke="#999" stroke-width="0.12" ${hd}/>`;
      case 'pool': { const ls = [], n = Math.round((w > h ? h : w) / 2.5); for (let i = 1; i < n; i++) ls.push(w > h ? `<line x1="${f2(x + 1)}" y1="${f2(y + h * i / n)}" x2="${f2(x + w - 1)}" y2="${f2(y + h * i / n)}" stroke="#fff" stroke-width="0.1" stroke-dasharray="0.6 0.3"/>` : `<line x1="${f2(x + w * i / n)}" y1="${f2(y + 1)}" x2="${f2(x + w * i / n)}" y2="${f2(y + h - 1)}" stroke="#fff" stroke-width="0.1" stroke-dasharray="0.6 0.3"/>`); return g(R(x, y, w, h, c) + ls.join('')); }
      case 'solar': return g(R(x, y, w, h, c) + (w > 3 ? `<line x1="${f2(x)}" y1="${f2(y + h / 2)}" x2="${f2(x + w)}" y2="${f2(y + h / 2)}" stroke="#8ea2c8" stroke-width="0.03"/>` : `<line x1="${f2(x + w / 2)}" y1="${f2(y)}" x2="${f2(x + w / 2)}" y2="${f2(y + h)}" stroke="#8ea2c8" stroke-width="0.02"/>`));
      case 'tank': return g(`<circle cx="${f2(x + w / 2)}" cy="${f2(y + h / 2)}" r="${f2(Math.min(w, h) / 2)}" fill="${c}" stroke="${st}" stroke-width="0.04"/>`);
      case 'lamp': return g(`<circle cx="${f2(x + w / 2)}" cy="${f2(y + h / 2)}" r="${f2(w / 2)}" fill="${c}" fill-opacity="0.35" stroke="#c9b04a" stroke-width="0.03"/>`);
      case 'col': return g(R(x, y, w, h, c));
      case 'ramp': return g(R(x, y, w, h, c) + `<path d="M${f2(x + 0.5)},${f2(y + h / 2)} L${f2(x + w - 0.8)},${f2(y + h / 2)} M${f2(x + w - 1.3)},${f2(y + h / 2 - 0.5)} L${f2(x + w - 0.8)},${f2(y + h / 2)} L${f2(x + w - 1.3)},${f2(y + h / 2 + 0.5)}" stroke="#fff" stroke-width="0.12" fill="none"/>`);
      case 'screen': case 'rail': return g(R(x, y, w, h, c));
      case 'panel': { const n = Math.max(1, Math.round(Math.max(w, h) / 0.6)), ls = []; for (let i = 1; i < n; i++) ls.push(w >= h ? `<line x1="${f2(x + w * i / n)}" y1="${f2(y)}" x2="${f2(x + w * i / n)}" y2="${f2(y + h)}" stroke="#555" stroke-width="0.02"/>` : `<line x1="${f2(x)}" y1="${f2(y + h * i / n)}" x2="${f2(x + w)}" y2="${f2(y + h * i / n)}" stroke="#555" stroke-width="0.02"/>`); return g(R(x, y, w, h, c) + ls.join('')); }
      case 'safety': return g(`<rect x="${f2(x)}" y="${f2(y)}" width="${f2(w)}" height="${f2(h)}" fill="${c}" stroke="#7a1d14" stroke-width="0.03" rx="0.04"/>`);
      default: return g(R(x, y, w, h, c, ' rx="0.03"'));
    }
  }
  // hover text for anything in the plan
  function describe(P, h) {
    const m2 = v => v >= 100 ? Math.round(v) : Math.round(v * 10) / 10;
    if (h.room) {
      const R = h.room, a = R.w * R.h, fin = FIN[R.fin] ? FIN[R.fin][1] : '';
      const clear = P.H - (P.kind === 'office' || P.kind === 'lobby' ? 0.95 : P.H > 4.5 ? 0.6 : 0.3);
      return `<b>${esc(R.n)}</b>${R.flat ? `<br>${esc(R.flat)}` : ''}<br>${r10(R.w)} × ${r10(R.h)} m = ${m2(a)} m²<br>floor: ${fin}${R.ext ? '' : `<br>ceiling: ${clear.toFixed(2)} m clear (floor-to-floor ${P.H.toFixed(2)} m)`}${R.win.length ? `<br>windows to the ${R.win.map(s => ({ N: 'north', S: 'street', E: 'east', W: 'west' })[s]).join(' & ')}` : R.ext ? '' : '<br>no windows – mechanical ventilation'}${R.info ? `<br>${esc(R.info)}` : ''}${R.note ? `<br><i>${esc(R.note)}</i>` : ''}`;
    }
    if (h.item) {
      const it = h.item, along = it.s === 'E' || it.s === 'W' ? [it.h, it.w] : [it.w, it.h];
      const ht = it.H > 0 ? `<br>height ${it.H >= 2.5 ? it.H.toFixed(1) + ' m' : cm(it.H) + ' cm'}` : it.H < 0 ? `<br>depth ${-it.H} m` : '';
      return `<b>${esc(it.n)}</b><br>${cm(along[0])} × ${cm(along[1])} cm${ht}${it.info ? `<br>${esc(it.info)}` : ''}<br><span style="color:#999">in: ${esc(it.R.n)}</span>`;
    }
    if (h.door) { const d = h.door; return `<b>${d.kind === 'main' ? 'Main entrance' : d.kind === 'flat' ? 'Front door (fire-rated, spy-hole)' : d.kind === 'dock' ? 'Loading-dock door' : d.kind === 'balc' ? 'Glazed balcony door' : d.kind === 'ext' ? 'Back door' : d.kind === 'lift' || d.into.t === 'lift' ? 'Lift landing doors (automatic sliding, 2-hour fire-rated)' : /stair/.test(d.into.t) ? 'Stair door (self-closing, 1-hour fire door)' : /switch|eriser/.test(d.into.t) ? 'Riser door (fire-rated, locked)' : 'Door'}</b><br>clear opening ${cm(d.w)} cm × ${d.kind === 'dock' ? '300' : '210'} cm`; }
    if (h.win) { const w = h.win; return `<b>Window</b><br>${cm(w.w)} cm wide, sill at ${cm(w.sill)} cm, head at ${cm(Math.min(P.H - 0.3, 2.3 + (P.H > 4 ? 0.8 : 0)))} cm<br>double glazed`; }
    if (h.mark) return `<b>${esc(h.mark.n)}</b>${h.mark.info ? '<br>' + esc(h.mark.info) : ''}`;
    return '';
  }
  // summary for the panel header
  function summary(P) {
    const rooms = P.rooms.filter(r => !/stair|lift|riser|corridor|lliftlobby/.test(r.t));
    const area = P.W * P.D, items = P.items.filter(i => i.k !== 'bay' && i.k !== 'rug').length;
    return { rooms: rooms.length, area: Math.round(area), items, gross: Math.round(area), notes: P.notes };
  }
  // plan input for a storey of a city building / a countryside building
  function specFor(world, c, blk, idx, e) {
    const SW = G.SeedWorld, bl = world.buildings(c, blk)[idx], F = bl[6], area = (bl[2] - bl[0]) * (bl[3] - bl[1]);
    const f = world.frame(c, blk), fp = world.floorPlan(c, blk, idx);
    let topH = 0, bas = 0;
    for (const x of fp) { if (x.q < 0) bas++; else if (x.q >= 0 && x.q < F - 1 && x.h) topH += x.h; }
    return {
      bas, topH,
      W: bl[2] - bl[0], D: bl[3] - bl[1], F, q: e.q, lvl: e.lvl, kind: e.kind, e, use: SW.USES[bl[5]], grp: SW.USE_GRP[bl[5]] || 'Commerce',
      name: world.buildingKind(blk, bl).name, seed: hs(blk.seed, idx, 0xb1d), T: world.temp(f.ox, f.oy, 0.05), H: e.h || 3,
      lifts: Math.max(1, Math.ceil(F * area / 9000)), retail: bl[9],
    };
  }
  function specForPlace(world, b, owner, q, T) {
    const F = b[4];
    let topH = 0; for (let k = 0; k < F - 1; k++) topH += world.placeStoreyH(b[5], k, F);
    return { topH, bas: 0, W: b[2] - b[0], D: b[3] - b[1], F, q, lvl: q === F ? 'Roof' : q === 0 ? 'G' : String(q), kind: null, e: {}, use: b[5], grp: 'Commerce', name: b[5], seed: hs(owner.seed || 7, Math.round(b[0] * 10), Math.round(b[1] * 10)), T, H: q === F ? 0 : world.placeStoreyH(b[5], q, F), lifts: 0, place: true };
  }
  // the building's lifts & stairs in words (the same policy the plans use)
  // counted from a typical floor's plan, so the text always matches what the plans show
  function transport(S) {
    const V = vt({ S });
    if (V.house || V.farm) return null;
    const P = make(Object.assign({}, S, { _vt: undefined }));
    const lifts = P.rooms.filter(r => r.t === 'lift').map(r => r.lk).concat(P.items.filter(it => it.k === 'lift' && it.R.t !== 'lift').map(() => 'pass'));
    const stairs = P.rooms.filter(r => r.t === 'stair').reduce((a, r) => a + (r.scissor ? 2 : 1), 0) + P.items.filter(it => it.k === 'stair' && it.R.t !== 'stair').length;
    const parts = [];
    if (lifts.length) {
      const kinds = [];
      if (lifts.includes('fire')) kinds.push('1 firefighting');
      if (lifts.includes('bed')) kinds.push('1 bed lift');
      if (lifts.includes('goods')) kinds.push('1 goods / service');
      parts.push(`${lifts.length} lift${lifts.length > 1 ? 's' : ''}${kinds.length ? ' (' + kinds.join(', ') + ')' : ''}`);
    } else if (V.levels >= 2) parts.push(V.res ? 'no lift (walk-up up to 3 storeys)' : 'no lift');
    parts.push(`${Math.max(1, stairs)} escape stair${stairs > 1 ? 's' : ''}${P.rooms.some(r => r.scissor) ? ' (scissor stair)' : ''}`);
    if (V.wet) parts.push('wet riser'); else if (V.dry) parts.push('dry riser');
    parts.push(`top floor ${Math.round(V.topH)} m up`);
    return parts.join(', ');
  }
  G.SeedPlan = { make, svg, describe, summary, FIN, specFor, specForPlace, transport };
})(typeof window !== 'undefined' ? window : globalThis);
