// Room types: work, care, learning, eating. Registers into T.

import { lenOf, longSides, shortSides, sidesOf } from '../Plan.js';
import { OPP, T, cm } from '../core.js';
import { W2, chairsAround, tableSet } from '../furniture.js';
import { chairAt, kitchenRun, plant } from './homes.js';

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
T.changing = {
  fin: 'tileG', nowin: true, f(P, R) {
    // lockers with a bench in front along the long walls, showers on a short one
    const s = longSides(R), e = shortSides(R)[0]; let n = 0, m = 0;
    for (let k = 0; k < Math.floor((lenOf(R, e) - 0.4) / 1); k++) if (P.wall(R, e, 0.9, 1.0, 'Shower', 2.1, 'cubicle', 'shower 90 × 100 cm, floor drain', '#dcebf2', 'end')) m++;
    for (const w of s) for (let k = 0; k < Math.floor((lenOf(R, w) - 1.4) / 0.85); k++) if (P.wall(R, w, 0.8, 0.9, 'Locker & bench', 1.9, 'box', 'player’s place: open locker 80 × 50 cm, bench 40 cm deep, name plate', '#b9c6d3', 'start', { front: 0.7 })) n++;
    R.info = `${n} places, ${m} shower${m === 1 ? '' : 's'}`;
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

