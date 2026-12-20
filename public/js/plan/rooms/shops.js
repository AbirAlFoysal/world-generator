// Room types: shops & services. Registers into T.

import { front, lenOf, sidesOf } from '../Plan.js';
import { T, clamp, r10 } from '../core.js';
import { W2, chairsAround } from '../furniture.js';

// ------------------------------------------------------------------ shops & services
const SHOP = [
  [/bakery|sweet|patisser|cake/i, (P, R) => { counter(P, R, 'Display counter', 'glass-fronted, 1.05 m, bread shelves behind'); wallShelves(P, R, 'Bread shelves', 1.8); cafeTables(P, R, 2); }],
  [/pharm|chemist/i, (P, R) => { counter(P, R, 'Dispensary counter', '1.0 m, prescriptions behind'); gondolas(P, R, 'Gondola shelving', 1.5, 'health & beauty, 4 shelves'); wallShelves(P, R, 'Wall shelving', 2.0); }],
  [/grocer|supermarket|hypermarket|convenience|market|food store/i, (P, R) => { checkouts(P, R); gondolas(P, R, 'Grocery aisle', 1.8, 'double-sided, 5 shelves to 1.8 m'); wallShelves(P, R, 'Chillers', 2.0, 'refrigerated multideck, 0–4 °C', '#d8e8ef'); }],
  [/caf|coffee|tea house|tea/i, (P, R) => { counter(P, R, 'Coffee bar', 'espresso machine, cake display, counter 1.05 m'); cafeTables(P, R, 99); }],
  [/restaurant|food court|fast food|diner|grill|pizza|kebab|bistro|canteen/i, (P, R) => { counter(P, R, 'Service counter', 'order & pick-up, 1.05 m'); diningTables(P, R); }],
  [/cloth|fashion|shoe|department|boutique|sportswear/i, (P, R) => { counter(P, R, 'Till point', '1.0 m'); rails(P, R); wallShelves(P, R, 'Wall display', 2.2); fitting(P, R); }],
  [/barber|beauty|salon|hair|nail/i, (P, R) => { salon(P, R); }],
  [/bank/i, (P, R) => { counter(P, R, 'Teller counters', 'security glazing, 1.1 m'); P.walls(R, sidesOf(R), 0.8, 0.6, 'ATM', 1.6, 'machine', 'cash machine, screen at 1.2 m', '#4b5a66', 'start', { force: true, front: 0.9 }); seatsRow(P, R, 'Waiting seats'); }],
  [/electron|mobile|phone|computer/i, (P, R) => { counter(P, R, 'Sales & repair counter', '1.0 m'); tablesDisplay(P, R, 'Display table', 'phones & laptops on charge, 90 cm'); wallShelves(P, R, 'Wall display', 2.0); }],
  [/book/i, (P, R) => { counter(P, R, 'Till', '1.0 m'); gondolas(P, R, 'Bookcases', 1.6, 'double-sided, 5 shelves'); tablesDisplay(P, R, 'New-titles table', '80 cm'); }],
  [/florist|flower/i, (P, R) => { counter(P, R, 'Work bench', 'arranging bench 90 cm'); tablesDisplay(P, R, 'Bucket display', 'stepped flower stand'); wallShelves(P, R, 'Cold display', 2.0, 'flower chiller 4–8 °C', '#d8e8ef'); }],
  [/optic/i, (P, R) => { counter(P, R, 'Fitting desk', '75 cm with mirrors'); wallShelves(P, R, 'Frame display', 2.0, 'lit frame walls'); }],
  [/laund/i, (P, R) => { for (const s of sidesOf(R)) for (let k = 0; k < 8; k++) if (!P.wall(R, s, 0.7, 0.75, k % 2 ? 'Dryer' : 'Washer', 1.0, 'washer', k % 2 ? 'coin dryer 14 kg' : 'coin washer 9 kg', '#e8ecef', 'start', { force: true, front: 1.0 })) break; tablesDisplay(P, R, 'Folding table', '90 cm'); }],
  [/gym|fitness/i, (P, R) => T.gym.f(P, R)],
  [/yoga|dance|martial|boxing/i, (P, R) => T.studio.f(P, R)],
  [/dental|dentist/i, (P, R) => dentalChairs(P, R)],
  [/clinic|medical|lab|diagnos|vet/i, (P, R) => T.consult.f(P, R)],
  [/school|coaching|language|tuition|academy/i, (P, R) => T.classroom.f(P, R)],
  [/car deal|showroom/i, (P, R) => { P.grid(R, 2.0, 4.6, 1.6, 1.6, 1.0, (x, y) => { if (!P.free(R, x, y, 2.0, 4.6)) return false; P.put(R, x, y, 1.9, 4.6, 'Display car', 1.5, 'car', '1.9 × 4.6 m', P.pick(['#c0392b', '#2c3e50', '#bdc3c7', '#f1f1f1', '#27ae60'])); }); counter(P, R, 'Sales desk', '75 cm'); }],
];
function counter(P, R, n, info) {
  const L = clamp(lenOf(R, 'E') * 0.6, 1.2, 4.0);
  const c = P.walls(R, ['E', 'W', 'N'], r10(L), 0.7, n, 1.0, 'counter', info, '#cdbb9d', 'start', { front: 1.0, force: true });
  if (c) P.clear(R, ...Object.values(front(c.x, c.y, c.w, c.h, c.s, 0.9)));
  return c;
}
function wallShelves(P, R, n, H, info, c) { for (const s of ['N', 'W', 'E']) P.wall(R, s, Math.max(0.9, Math.min(4.8, lenOf(R, s) - 1.4)), 0.5, n, H, 'shelf', info || `wall shelving to ${H} m`, c || '#c9b89a', 'mid', { front: 0.9 }); }
function gondolas(P, R, n, H, info) { let k = 0; P.grid(R, Math.min(6, Math.max(1.2, R.w - 3.0)), 0.9, 1.4, 1.5, 1.2, (x, y, i, j, nx) => { const w = Math.min(6, Math.max(1.2, R.w - 3.0)); if (!P.free(R, x, y, w, 0.9)) return false; P.put(R, x, y, w, 0.9, n, H, 'shelf', info, '#d3c3a5'); k++; }, 1.4); return k; }
function checkouts(P, R) { for (let k = 0; k < Math.max(1, Math.floor(R.w / 4)); k++) P.wall(R, 'S', 0.9, 2.0, 'Checkout', 0.9, 'counter', 'belt & scanner, 90 cm, bagging area', '#bfc5ca', 'end', { front: 0.2 }); }
function cafeTables(P, R, max) { let k = 0; P.grid(R, 0.7, 0.7, 1.2, 1.2, 1.1, (x, y) => { if (k >= max || !P.free(R, x - 0.5, y - 0.5, 1.7, 1.7)) return false; const t = P.put(R, x, y, 0.7, 0.7, 'Café table', 0.75, 'rtable', 'Ø 70 cm, 2 seats', W2(P)[0]); chairsAround(P, R, t, 2); k++; }); }
function diningTables(P, R) { P.grid(R, 0.8, 0.8, 1.4, 1.4, 1.1, (x, y, i) => { if (!P.free(R, x - 0.5, y - 0.5, 1.8, 1.8)) return false; const t = P.put(R, x, y, 0.8, 0.8, 'Table', 0.75, 'table', '80 × 80 cm, 4 covers', W2(P)[0]); chairsAround(P, R, t, 4); }); }
function rails(P, R) { P.grid(R, 1.5, 0.6, 1.2, 1.2, 1.2, (x, y) => { if (!P.free(R, x, y, 1.5, 0.6)) return false; P.put(R, x, y, 1.5, 0.6, 'Clothes rail', 1.5, 'rail', 'garment rail at 1.5 m', '#8d8d8d'); }); }
function fitting(P, R) { for (let k = 0; k < 2; k++) P.walls(R, ['N', 'W'], 1.0, 1.2, 'Fitting room', 2.1, 'cubicle', '100 × 120 cm with curtain & mirror', '#e8dfd2', 'end', { force: true, front: 0.8 }); }
function seatsRow(P, R, n) { P.walls(R, sidesOf(R), 1.8, 0.55, n, 0.8, 'bench', '3 seats, 45 cm', '#5a7a8c', 'mid', { front: 0.6 }); }
export function tablesDisplay(P, R, n, info) { P.grid(R, 1.6, 0.9, 1.5, 1.5, 1.4, (x, y) => { if (!P.free(R, x, y, 1.6, 0.9)) return false; P.put(R, x, y, 1.6, 0.9, n, 0.9, 'table', info, '#d8c8a8'); }); }
function salon(P, R) {
  for (const s of ['N', 'W', 'E']) for (let k = 0; k < 6; k++) { const m = P.wall(R, s, 1.0, 0.35, 'Mirror station', 1.9, 'rail', 'mirror & shelf at 0.8–1.9 m', '#cfe3ec', 'start', { force: true, front: 1.3 }); if (!m) break; const f = front(m.x, m.y, m.w, m.h, s, 0.75); P.at(R, f.x + (f.w > f.h ? 0.2 : 0.05), f.y + (f.w > f.h ? 0.05 : 0.2), 0.6, 0.6, 'Styling chair', 1.0, 'chair2', 'hydraulic, seat 45–60 cm', '#2f2f2f'); }
  P.walls(R, sidesOf(R), 1.2, 0.9, 'Basin unit', 0.9, 'sink', 'backwash basins', '#eaeaea', 'end', { force: true });
  seatsRow(P, R, 'Waiting sofa');
}
function dentalChairs(P, R) {
  P.grid(R, 3.2, 3.4, 0.3, 0.3, 0.2, (x, y) => { if (!P.free(R, x + 1.1, y + 0.6, 0.75, 2.0)) return false; P.put(R, x + 1.1, y + 0.6, 0.75, 2.0, 'Dental chair', 0.8, 'bed', 'patient chair, seat 40–80 cm, operating light above', '#7fb7be'); P.at(R, x + 0.3, y + 0.8, 0.5, 0.5, 'Operator stool', 0.6, 'chair', 'saddle stool', '#3e454c'); P.at(R, x + 2.0, y + 2.2, 0.9, 0.5, 'Cabinet & sink', 0.9, 'counter', 'sterile instruments', '#e7ebee'); });
}
T.shop = {
  fin: P => P.pick(['stone', 'conc', 'tileW', 'oak']), f(P, R) {
    const s = SHOP.find(([re]) => re.test(R.n));
    (s ? s[1] : (P2, R2) => { counter(P2, R2, 'Counter', '1.0 m'); wallShelves(P2, R2, 'Shelving', 2.0); gondolas(P2, R2, 'Display unit', 1.4, 'island display'); })(P, R);
  }
};
T.backroom = { fin: 'vinylG', nowin: true, f(P, R) { P.walls(R, sidesOf(R), Math.max(0.8, Math.min(3, lenOf(R, 'N') - 1)), 0.5, 'Stock shelving', 2.1, 'shelf', '5 levels', '#aab2b8', 'end', { force: true }); P.walls(R, sidesOf(R), 1.0, 0.6, 'Staff table', 0.75, 'table', 'with kettle', '#d8cfbf', 'start'); } };

