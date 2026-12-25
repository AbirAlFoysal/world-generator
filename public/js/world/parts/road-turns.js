// The places where a divided road lets you turn round (what they look like: ../catalog/road-turns.js).
// Mixed into World (see ../World.js): `this` is the World instance. A divided road is cut into windows as long as the usual distance
// between two such places; each window gets the first spot that is level and free of towns, bridges, junctions, railways and settlements.
// They are found lazily and change no road.
//
// A turn: { kind, label, road, m (metres along the road), x, y, hw, at(s, x) => [x, y, ux, uy], shape (turnarounds) }

import { TURNS, layTurnaround, turnKind } from '../catalog/road-turns.js';
import { hash3 } from '../util/hash.js';

const EH = 5200;

export class RoadTurnsMixin {
  roadTurnCount(r) {
    const kind = r.cls <= 2 ? turnKind(this.roadSection(r)) : null; if (!kind) return 0;
    const A = this._roadMetres(r); return Math.round(A[A.length - 1] / TURNS[kind].every);
  }
  // the turn of window k of road r, or null
  roadTurn(r, k) {
    const C = this._turns || (this._turns = new WeakMap()); let M = C.get(r); if (!M) C.set(r, M = new Map()); if (M.has(k)) return M.get(k);
    const kind = turnKind(this.roadSection(r)), T = TURNS[kind], A = this._roadMetres(r), total = A[A.length - 1], W = total / this.roadTurnCount(r), n = Math.max(1, Math.floor(W / T.step));
    const first = (hash3(Math.round(r.pts[0]), Math.round(r.pts[1]) + k, this.S + 0x7a1) >>> 0) % n; let o = null;
    // from the middle of the window outwards, so that two neighbours are never close together
    for (let q = 0; q < n && !o; q++) { const j = Math.ceil(q / 2) * (q % 2 ? 1 : -1) * (first % 2 ? 1 : -1), m = (k + 0.5) * W + (j + (first / n - 0.5) * 0.5) * T.step; if (m > T.len + 60 && m < total - T.len - 60 && m >= k * W + T.len && m <= (k + 1) * W - T.len) o = this._turnAt(r, kind, m); }
    M.set(k, o); return o;
  }
  _turnAt(r, kind, m) {
    const T = TURNS[kind], hw = this.roadHalf(r), side = hw + T.side;
    // across the road along a direction that turns gently, so that slip roads have no kinks where the road has one
    const at = (s, x) => { const p = this._roadPoint(r, m + s), a = this._roadPoint(r, m + s - 50), b = this._roadPoint(r, m + s + 50), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / l, uy = (b[1] - a[1]) / l; return [p[0] - uy * x, p[1] + ux * x, ux, uy]; };
    let lo = 1e9, hi = -1e9; const wide = kind === 'turnaround';
    for (const f of [-1, -0.5, 0, 0.5, 1]) for (const g of [-1, 0, 1]) { const p = at(T.len * f, side * g), e = this.elev(p[0], p[1], 12); if (e <= 0.0008) return null; lo = Math.min(lo, e * EH); hi = Math.max(hi, e * EH); if (hi - lo > T.fall) return null; }
    const straight = (() => { const a = at(-T.len, 0), b = at(T.len, 0); return a[2] * b[2] + a[3] * b[3]; })(); if (straight < 0.94) return null;
    if (!this._roadFree(r, at, { s0: -T.len, s1: T.len }, { end: side }, { needs: [] })) return null;
    const c = at(0, 0);
    if (wide) {      // nor farmyards and their tracks where the slip roads go
      const near = (x, y) => { const dx = x - c[0], dy = y - c[1]; return Math.abs(dx * c[2] + dy * c[3]) < T.len + 60 && Math.abs(-dx * c[3] + dy * c[2]) < side + 45; }, F = 3000;
      for (let j = Math.floor((c[1] - 700) / F); j <= Math.floor((c[1] + 700) / F); j++) for (let i = Math.floor((c[0] - 700) / F); i <= Math.floor((c[0] + 700) / F); i++) for (const f of this.farmsteads(i, j)) {
        if (near(f.x, f.y)) return null; const t = this.farmTrack(f);
        if (t) for (let k = 0; k + 3 < t.length; k += 2) for (let q = 0; q <= 20; q++) if (near(t[k] + (t[k + 2] - t[k]) * q / 20, t[k + 1] + (t[k + 3] - t[k + 1]) * q / 20)) return null;
      }
    }
    return { kind, label: T.label, road: r, m, x: c[0], y: c[1], ux: c[2], uy: c[3], hw, med: this.roadSection(r).med, at, shape: wide ? layTurnaround(hw) : null };
  }
  // the turns of road r between a and b metres along it (their whole length counts)
  roadTurnsBetween(r, a, b) {
    const n = this.roadTurnCount(r), out = []; if (!n) return out;
    const A = this._roadMetres(r), W = A[A.length - 1] / n;
    for (let k = Math.max(0, Math.floor((a - 300) / W)); k < n && k * W < b + 300; k++) { const t = this.roadTurn(r, k); if (t && t.m + TURNS[t.kind].len > a && t.m - TURNS[t.kind].len < b) out.push(t); }
    return out;
  }
  // every turn that reaches into a rectangle
  turnsInRect(x0, y0, x1, y1) {
    const out = [], M = 330;
    for (const r of this.roadsInRect(x0 - M, y0 - M, x1 + M, y1 + M)) {
      if (!this.roadTurnCount(r)) continue; const P = r.trim || r.pts, A = this._roadMetres(r); let a = 1e30, b = -1e30; const got = new Set();
      const flush = () => { if (b > a) for (const t of this.roadTurnsBetween(r, a, b)) if (!got.has(t)) { got.add(t); const R = TURNS[t.kind].len + 95; if (t.x > x0 - R && t.x < x1 + R && t.y > y0 - R && t.y < y1 + R) out.push(t); } a = 1e30; b = -1e30; };
      for (let k = 0; k + 3 < P.length; k += 2) {
        const [f, g] = clip(P[k], P[k + 1], P[k + 2], P[k + 3], x0 - M, y0 - M, x1 + M, y1 + M); if (f > g) { flush(); continue; }
        const l = A[k / 2 + 1] - A[k / 2]; a = Math.min(a, A[k / 2] + l * f); b = Math.max(b, A[k / 2] + l * g);
      }
      flush();
    }
    return out;
  }
  // the nearest turns before and after a point m metres along road r, no further than `far`: [metres back or null, metres on or null]
  nextTurns(r, m, far = 25000) {
    const n = this.roadTurnCount(r); if (!n) return [null, null];
    const A = this._roadMetres(r), W = A[A.length - 1] / n, k0 = Math.min(n - 1, Math.floor(m / W)); let a = null, b = null;
    for (let k = k0; k >= 0 && a === null && (k0 - k) * W < far; k--) { const t = this.roadTurn(r, k); if (t && t.m <= m) a = m - t.m; }
    for (let k = k0; k < n && b === null && (k - k0) * W < far; k++) { const t = this.roadTurn(r, k); if (t && t.m > m) b = t.m - m; }
    return [a, b];
  }
  // the ground a turn takes beside the road, as a test for a point with radius q
  turnCovers(t, x, y, q = 0) {
    const dx = x - t.x, dy = y - t.y, s = dx * t.ux + dy * t.uy, T = TURNS[t.kind]; if (Math.abs(s) > T.len + 40 + q) return false;
    if (t.kind === 'crossover') { const d = Math.abs(-dx * t.uy + dy * t.ux); return Math.abs(s) < T.len + q && d < t.hw + T.side + q; }
    const L = t.lines || (t.lines = [...t.shape.ramps, t.shape.deck].map(R => R.map(([a, b, h]) => [...t.at(a, b), h])));
    for (const R of L) for (const p of R) if (Math.hypot(p[0] - x, p[1] - y) < 8 + 11 * p[4] + q) return true;
    return [-1, 1].some(e => { const p = t.at(0, t.shape.X * e); return Math.hypot(p[0] - x, p[1] - y) < 27 + q; });
  }
}
// the part of a line inside a rectangle, as fractions of its length (from > to: none)
function clip(ax, ay, bx, by, x0, y0, x1, y1) {
  let t0 = 0, t1 = 1; const dx = bx - ax, dy = by - ay;
  for (const [p, q] of [[-dx, ax - x0], [dx, x1 - ax], [-dy, ay - y0], [dy, y1 - ay]]) { if (p === 0) { if (q < 0) return [1, 0]; } else if (p < 0) t0 = Math.max(t0, q / p); else t1 = Math.min(t1, q / p); }
  return [t0, t1];
}
