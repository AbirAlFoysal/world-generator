// Room types: homes (bedrooms, kitchens, bathrooms, living rooms). Registers into T.

import { front, lenOf, longSides, shortSides, sidesOf } from '../Plan.js';
import { OPP, T, WL, cm, r10 } from '../core.js';
import { W2, tableSet } from '../furniture.js';

// ------------------------------------------------------------------ rooms: homes
export function bed(P, R, bw, name, linen, sides) {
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
export function chairAt(P, R, d) {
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
export function plant(P, R) {
  const cs = [[R.x + WL + 0.05, R.y + WL + 0.05], [R.x + R.w - WL - 0.5, R.y + WL + 0.05], [R.x + WL + 0.05, R.y + R.h - WL - 0.5], [R.x + R.w - WL - 0.5, R.y + R.h - WL - 0.5]];
  for (let k = 0; k < 4; k++) { const [x, y] = cs[(k + (P.r() * 4 | 0)) % 4]; if (P.at(R, x, y, 0.45, 0.45, 'Pot plant', 1.2, 'plant', P.pick(['fiddle-leaf fig', 'monstera', 'olive tree', 'rubber plant', 'kentia palm']) + ', ≈ 1.2 m', '#6f9e5c')) return; }
}
export function kitchenRun(P, R, maxL, small) {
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

