// How a parked car gets back to the road: the lane of every car park, and on hillsides the ground that has to lie at street level.
// Mixed into World (see ../World.js): `this` is the World instance.
//
// On a slope a plot is a stack of terraces, and a car cannot climb a wall. So there:
//   bays and fuel stations   lie at the street, on a shelf at its level: cut into the hill on the upper side, a deck on the lower side
//   driveways                climb gently from the gate
//   car parks                keep to a lane that leads out; where none fits there is no car park
//   a side with a stairway   is no way out for a car
// ../../street3d/hillside.js builds the shelves.

import { PROP_LIST } from '../catalog/props.js';

const LANE = 5, EDGE = 0.4, OUT = [[0, -1], [1, 0], [0, 1], [-1, 0]];      // sides: 0 = v0, 1 = u1, 2 = v1, 3 = u0
const IS_BAY = PROP_LIST.map(it => /^bay/.test(it.key));
const hits = (a, b, m = 0) => a[0] < b[2] + m && a[2] > b[0] - m && a[1] < b[3] + m && a[3] > b[1] - m;

export class ParkingMixin {
  onTerraces(b) { return !!(b.own && b.cell && b.cell.net && b.cell.net.mode === 'terraces'); }
  // the kerb a ray from (x, y) along (dx, dy) meets within 40 m in a street cell: { d: metres to the carriageway, run } or null
  kerbAhead(c, cl, x, y, dx, dy) {
    let best = 40, o = null;
    for (const g of this.streetRuns(c, cl).runs) for (const l of g.parts) {
      const det = dx * l.uy - dy * l.ux; if (Math.abs(det) < 0.2) continue; const u = l.a[0] - x, v = l.a[1] - y, t = (u * l.uy - v * l.ux) / det, s = (u * dy - v * dx) / det;
      if (t > -1.5 && t < best && s > -0.5 && s < l.L + 0.5) { best = t; o = { d: t + l.kerb / Math.max(0.5, Math.abs(det)), run: g }; }
    }
    return o;
  }
  // may a car leave block b at (u, v) towards side `side`? Not where the street is a stairway, nor where there is none.
  carSide(c, b, side, u, v) {
    if (!b.own || !b.cell.net) return true;
    const f = this.frame(c, b), p = this.rigid(f, u, v, [0, 0]), q = this.rigid(f, u + OUT[side][0], v + OUT[side][1], [0, 0]), k = this.kerbAhead(c, b.cell, p[0], p[1], q[0] - p[0], q[1] - p[1]);
    return !!k && !k.run.sec.steps;
  }
  // the car park behind a building: { lot, lane (a strip from it to the edge of the plot, or null), side }; null = there is none
  carLot(c, b) {
    const C = this._carLots || (this._carLots = new WeakMap()); if (C.has(b)) return C.get(b);
    const list = this.buildings(c, b), ex = b.extra; let o = null;
    if (ex && ex.lot) {
      const hill = this.onTerraces(b), B = b.B, L = ex.lot.slice(), solid = [...list, ex.field, ...(ex.sh || []).filter(s => s[0] !== 'court').map(s => s.slice(2))].filter(Boolean);
      let best = null;
      if (L[2] - L[0] > 6 && L[3] - L[1] > 6) for (let side = 0; side < 4; side++) {
        const hor = side === 0 || side === 2, a = hor ? L[0] : L[1], z = hor ? L[2] : L[3], w = z - a, long = hor === (L[2] - L[0] >= L[3] - L[1]);
        for (let k = 0; k * 2 < w - LANE; k++) {
          const s = (a + z) / 2 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 2, r = [[s - LANE / 2, B[1], s + LANE / 2, L[1]], [L[2], s - LANE / 2, B[2], s + LANE / 2], [s - LANE / 2, L[3], s + LANE / 2, B[3]], [B[0], s - LANE / 2, L[0], s + LANE / 2]][side], len = hor ? r[3] - r[1] : r[2] - r[0];
          if (s - LANE / 2 < a || s + LANE / 2 > z || len < 0 || len > 70 || solid.some(q => hits(r, q, 0.4))) continue;
          const cost = len + (long ? 6 : 0); if (best && best.cost <= cost) break;
          if (!this.carSide(c, b, side, hor ? s : side === 1 ? B[2] : B[0], hor ? side === 2 ? B[3] : B[1] : s)) continue;
          best = { cost, side, lane: r }; break;
        }
      }
      const d = hill ? Math.min(16, 5 / this.cellSlope(c, b.cell.i, b.cell.j)) : 1e9; if (d < 10) best = null;      // it would lie more than 5 m deep in the hill
      if (best && hill) { const s = best.side; if (s === 0) L[3] = Math.min(L[3], L[1] + d); else if (s === 2) L[1] = Math.max(L[1], L[3] - d); else if (s === 1) L[0] = Math.max(L[0], L[2] - d); else L[2] = Math.min(L[2], L[0] + d); }      // not too deep into the hill
      if (best || !hill) o = { lot: L, lane: best && best.lane, side: best ? best.side : -1 };
    }
    C.set(b, o); return o;
  }
  // The ground of a hillside block that cars use: [{ kind, side (where it meets the street), r: [u0, v0, u1, v1] up to the edge there, via (the area it is reached through) }]
  carAreas(c, b) {
    const C = this._carAreas || (this._carAreas = new WeakMap()); let o = C.get(b); if (o) return o; C.set(b, o = []);
    if (!this.onTerraces(b)) return o;
    const list = this.buildings(c, b), B = [b.B[0] - EDGE, b.B[1] - EDGE, b.B[2] + EDGE, b.B[3] + EDGE], f = this.frame(c, b), q = [0, 0], ex = b.extra;
    const reach = (r, side) => { const a = r.slice(); a[[1, 2, 3, 0][side]] = B[[1, 2, 3, 0][side]]; return a; }, clear = r => !list.some(D => D[2] - D[0] > 1 && hits(r, D, -0.05));
    if (ex && ex.auto) { const d = ex.auto.dir, side = d[0] ? d[0] > 0 ? 1 : 3 : d[1] > 0 ? 2 : 0; o.push({ kind: 'auto', side, r: reach(ex.auto.site, side) }); return o; }
    if (b.type === 'parking') { const side = [0, 2, 1, 3].find(s => this.carSide(c, b, s, s === 1 ? b.B[2] : s === 3 ? b.B[0] : (b.B[0] + b.B[2]) / 2, s === 2 ? b.B[3] : s === 0 ? b.B[1] : (b.B[1] + b.B[3]) / 2)); if (side !== undefined) o.push({ kind: 'lot', side, r: B.slice() }); return o; }
    const L = this.carLot(c, b); if (L && L.lane) { const lane = { kind: 'lane', side: L.side, r: reach(L.lane, L.side) }; o.push(lane, { kind: 'lot', side: L.side, r: L.lot, via: lane }); }
    // driveways
    const drives = []; let bd = null; try { bd = this.boundaries(c, b); } catch (e) { bd = null; }
    if (bd) for (const s of bd.segs) {
      if (!s.street) continue; const pl = bd.plots[s.plot], D = pl && list[pl.bi], l = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) || 1; if (!D) continue;
      for (const g of s.gates) {
        if (!g.g || g.g.kind !== 'car') continue; const e = (g.s0 + g.s1) / 2 / l, u = s.a[0] + (s.b[0] - s.a[0]) * e, v = s.a[1] + (s.b[1] - s.a[1]) * e, w = Math.max(2.8, Math.min(5, g.s1 - g.s0)) / 2, side = s.side, hor = side === 0 || side === 2;
        const m = hor ? u : v, inside = hor ? m > D[0] - w && m < D[2] + w : m > D[1] - w && m < D[3] + w, gap = side === 0 ? D[1] - v : side === 1 ? u - D[2] : side === 2 ? v - D[3] : D[0] - u, len = gap + (inside ? -0.1 : 4.5); if (len < 3 || len > 45) continue;
        const r = reach(hor ? [u - w, side ? v - len : v, u + w, side ? v : v + len] : [side === 1 ? u - len : u, v - w, side === 1 ? u : u + len, v + w], side); if (clear(r)) drives.push({ kind: 'drive', side, r });
      }
    }
    // rows of marked bays: at the street, or beside a driveway, which then is part of their shelf
    const rows = [];
    for (const P of this.blockProps(c, b)) {
      if (!IS_BAY[P[0]]) continue; this.unrigid(f, P[1], P[2], q); const u = q[0], v = q[1]; this.unrigid(f, P[1] - P[4] * 10, P[2] + P[3] * 10, q);      // the bay's open end looks that way
      const du = q[0] - u, dv = q[1] - v, side = Math.abs(du) > Math.abs(dv) ? du > 0 ? 1 : 3 : dv > 0 ? 2 : 0, hor = side === 0 || side === 2, r = hor ? [u - 1.45, v - 3.7, u + 1.45, v + 3.7] : [u - 3.7, v - 1.45, u + 3.7, v + 1.45];
      const old = rows.find(w => w.side === side && hits(w.r, r, 0.3) && Math.abs(hor ? w.r[1] - r[1] : w.r[0] - r[0]) < 0.6); if (old) { for (const k of [0, 1]) { old.r[k] = Math.min(old.r[k], r[k]); old.r[k + 2] = Math.max(old.r[k + 2], r[k + 2]); } } else rows.push({ kind: 'bays', side, r });
    }
    for (const w of rows) {
      const gap = [w.r[1] - B[1], B[2] - w.r[2], B[3] - w.r[3], w.r[0] - B[0]][w.side];
      if (gap < 2.5) { w.r = reach(w.r, w.side); o.push(w); continue; }
      const D = drives.find(d => hits(d.r, w.r, 1.2)); if (!D) continue;
      for (const k of [0, 1]) { D.r[k] = Math.min(D.r[k], w.r[k]); D.r[k + 2] = Math.max(D.r[k + 2], w.r[k + 2]); } D.kind = 'yard';
    }
    for (const a of [...drives, ...o]) for (const k of [0, 1]) { a.r[k] = Math.max(a.r[k], B[k]); a.r[k + 2] = Math.min(a.r[k + 2], B[k + 2]); }
    for (const d of drives) if (!o.some(a => hits(a.r, d.r))) o.push(d);
    return o;
  }
}
