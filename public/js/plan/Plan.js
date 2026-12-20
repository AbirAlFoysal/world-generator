// The Plan: rooms, walls, doors and furniture items of one storey, with placement helpers.

import { OPP, T, WL, finOf, hs, palette, rng } from './core.js';

// ------------------------------------------------------------------ the plan
export class Plan {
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
export function front(x, y, w, h, side, d) {
  if (side === 'N') return { x, y: y + h, w, h: d };
  if (side === 'S') return { x, y: y - d, w, h: d };
  if (side === 'W') return { x: x + w, y, w: d, h };
  return { x: x - d, y, w: d, h };
}
// sides of a room ordered: walls without windows or doors first
export function sidesOf(R, avoid) {
  const all = ['N', 'E', 'S', 'W'];
  const score = s => (R.win.includes(s) ? 2 : 0) + ((avoid || []).includes(s) ? 1 : 0);
  return all.sort((a, b) => score(a) - score(b));
}
export const longSides = R => R.w >= R.h ? ['N', 'S'] : ['W', 'E'];
export const shortSides = R => R.w >= R.h ? ['W', 'E'] : ['N', 'S'];
export const lenOf = (R, s) => s === 'N' || s === 'S' ? R.w : R.h;

