// Fitting a room programme (list of rooms) into a scheme.

import { T, clamp } from '../core.js';
import { fittings, liftName, vt } from './circulation.js';
import { BIGW, SZ, S_courtName, needW_used, scheme } from './schemes.js';
import { alloc, filler } from './strips.js';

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
export function program(P, list, o) {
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

