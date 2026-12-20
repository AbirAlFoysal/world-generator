// Room types: large halls (sports, pools, auditoriums, worship...). Registers into T.

import { lenOf, sidesOf } from '../Plan.js';
import { OPP, T, clamp, cm, r10 } from '../core.js';
import { W2, chairsAround, tableSet } from '../furniture.js';
import { bed, chairAt } from './homes.js';
import { tablesDisplay } from './shops.js';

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

