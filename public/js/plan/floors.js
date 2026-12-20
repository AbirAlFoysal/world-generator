// Floor types: flats, suites, houses... (the FLOOR registry).

import { clamp, cm, finOf, hs, r10, rng } from './core.js';
import { tableSet } from './furniture.js';
import { fittings, liftName, vt } from './layout/circulation.js';
import { program } from './layout/program.js';
import { courtyards, scheme } from './layout/schemes.js';
import { alloc, filler } from './layout/strips.js';

// ------------------------------------------------------------------ floor types
export const FLOOR = {};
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

