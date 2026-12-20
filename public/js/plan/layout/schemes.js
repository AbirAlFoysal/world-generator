// Floor schemes: corridor layouts (single, triple, small) and courtyards.

import { sidesOf } from '../Plan.js';
import { T, clamp, r10 } from '../core.js';
import { fittings, liftName, vt } from './circulation.js';

// the building's vertical core and corridor: the same on every typical floor
export function scheme(P, o) {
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
export function needW_used() { }
export function S_courtName(P) { const g = P.S.grp, u = P.S.use || ''; return /Prison/.test(u) ? 'Exercise yard' : /School|Kindergarten|College|University/.test(u) ? 'Playground court' : g === 'Health' ? 'Therapy garden' : 'Courtyard'; }
// the middle zone of a deep residential floor is a planted courtyard
export function courtyards(P, sc) {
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
export const SZ = { classroom: 56, lab: 80, office1: 15, openoffice: 160, meeting: 24, toilets: 22, accwc: 5, pantry: 18, reception: 32, waiting: 40, consult: 16, patientroom: 22, ward: 110, theatre: 48,
  imaging: 42, store: 10, plant: 35, cell: 9, dorm: 32, dining: 90, ckitchen: 45, coldroom: 10, bar: 60, gym: 130, studio: 80, shop: 60, backroom: 18, library: 160, gallery: 120, courtroom: 110,
  chamber: 160, counters: 140, concourse: 320, auditorium: 320, sports: 640, pool: 520, ice: 1800, stalls: 700, racking: 1500, production: 1200, engines: 220, garage: 40, archive: 90, living: 28,
  kitchen: 15, bedroom: 14, bath: 6, wc: 3, utility: 8, entry: 5, hall: 8, hotelroom: 26, greenhouse: 800, barn: 600, ambulance: 160, worship: 300, lobby: 30, study: 12, parking: 600 };
export const BIGW = { sports: 20, pool: 16, auditorium: 14, ice: 30, worship: 10 };

