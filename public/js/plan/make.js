// Entry point: build the plan of one storey.

import { Plan } from './Plan.js';
import { T } from './core.js';
import { FLOOR } from './floors.js';
import { placeKind } from './programmes.js';
import './rooms/homes.js';   // room types register themselves into T
import './rooms/work.js';
import './rooms/shops.js';
import './rooms/halls.js';

// ------------------------------------------------------------------ entry point
export function make(S) {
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

