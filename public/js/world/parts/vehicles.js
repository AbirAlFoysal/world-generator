// Everything that has to do with a car standing still: rows of marked bays, and the plans of fuel stations, car showrooms and EV charging stations.

import { AUTO, BRANDS, PLOT_ROWS, ROWS, TYPE_ROWS } from '../catalog/vehicles.js';
import { PROPS, SETS } from '../catalog/props.js';
import { hash3 } from '../util/hash.js';

export const BAY_W = 2.8;
const LEN = 5.4;

// ---------------------------------------------------------------- the plan of a station or a showroom
// W x D = its plot; s runs along the street from the middle, d into the plot from the street. r() = random numbers. Null if the plot is too small.
// { kind, W, D, ground: [[key, s0, d0, s1, d1]], bays: [[s0, d0, s1, d1, 'ev' | 'car']], canopies: [{ r, h, solar }], buildings: [[s0, d0, s1, d1, main]],
//   props: [[key, s, d, turn]] (turn 0 = front away from the street, PI = to the street), totem: [s, d], boards: [[s, d, y, width]], ways: [[s, width]] = in and out }
export function layoutAuto(kind, W0, D0, r) {
  const W = Math.min(W0, { fuel: 66, cardealer: 74, evhub: 48 }[kind]), D = Math.min(D0, { fuel: 48, cardealer: 64, evhub: 42 }[kind]), h = W / 2; if (W < 22 || D < 21) return null;
  const P = { kind, W, D, ground: [['tarmac', -h, 0, h, D]], bays: [], canopies: [], buildings: [], props: [], totem: [-h + 1.5, 1.6], boards: [],
    ways: kind === 'cardealer' ? [[h - 4.5, 7]] : [[-h + 6, W < 30 ? 5 : 7], [h - 5, W < 30 ? 5 : 7]] };
  const car = () => ['carhatch', 'carsaloon', 'carestate', 'carsuv', 'carcity', 'carpickup'][Math.floor(r() * 6)], put = (k, s, d, t = 0) => { P.props.push([k, s, d, t]); };
  // bays side by side from s0 on, heads at depth d; dir = +1: the cars come in from the street side
  const bays = (s0, d, n, dir, type, full, head) => { for (let k = 0; k < n; k++) { const s = s0 + (k + 0.5) * BAY_W, m = d - dir * (LEN / 2 + 0.7); P.bays.push([s - BAY_W / 2, m - LEN / 2, s + BAY_W / 2, m + LEN / 2, type]); if (head) put(head, s, d - dir * 0.3, dir > 0 ? Math.PI : 0); if (r() < full) put(type === 'ev' ? ['carhatch', 'carsaloon', 'carsuv', 'carcity'][Math.floor(r() * 4)] : car(), s, m, (r() < 0.7 ? 1 : -1) * Math.PI / 2); } };
  if (kind === 'fuel') {
    const rows = D >= 40 ? 2 : 1, n = Math.max(1, Math.min(4, Math.floor((W - 12) / 8))), c1 = rows * 8.6 + 5, cw = n * 4 + 1.4;
    P.canopies.push({ r: [-cw, 4.6, cw, c1], h: 5.2 });
    for (let j = 0; j < rows; j++) for (let k = 0; k < n; k++) {      // pumps on their islands, cars on both sides
      const s = (k - (n - 1) / 2) * 8, d = 9.1 + j * 8.6; put('fuelpump', s, d);
      for (const e of [-1, 1]) if (r() < 0.42) put(r() < 0.12 ? 'carvan' : car(), s + (r() - 0.5), d + e * 2.25, r() < 0.5 ? 0 : Math.PI);
    }
    const d0 = c1 + 4.5, d1 = Math.min(D - 0.8, d0 + 11), sw = Math.min(W - 6, W >= 44 ? 22 : 16) / 2; if (d1 - d0 < 4.5) return null;
    P.buildings.push([-sw, d0, sw, d1, true]); P.boards.push([0, d0, 3.1, sw * 1.7]);
    put('icechest', -sw + 1.6, d0 - 0.6, Math.PI); put('gascylinders', sw - 1.6, d0 - 0.8, Math.PI); put('flowerbuckets', -sw + 4.4, d0 - 0.7, Math.PI); put('litterbin', 3, d0 - 0.6, Math.PI);
    const side = h - sw - 1.5;
    if (side >= 2 * BAY_W + 1) { const m = Math.min(5, Math.floor((side - 1) / BAY_W)); bays(-h + 1, d1, m, 1, 'ev', 0.55, 'evrapid'); put('evsign', -h + 1.3 + m * BAY_W, d1 - 0.4, Math.PI); }
    if (side >= 7.5 && d1 - d0 > 9) { put('carwash', h - side / 2 - 0.3, d1 - 5.6, Math.PI); if (r() < 0.6) put(car(), h - side / 2 - 0.3, d1 - 14.5, Math.PI / 2); }
    put('airpump', h - 0.8, 8, Math.PI / 2); put('vacpoint', h - 0.8, 11, Math.PI / 2);
    if (W > 30) P.ground.push(['grass', -h + 10, 0.3, h - 10, 2.2]);      // between the way in and the way out
  } else if (kind === 'cardealer') {
    const n = Math.floor((W - 13) / 3.2), sw = Math.min(W - 14, 38), s0 = -h + 3, d0 = 13.5, d1 = Math.min(D - 1, d0 + 17); if (d1 - d0 < 6) return null;
    for (let k = 0; k < n; k++) { const s = -h + 5.4 + k * 3.2; if (k === Math.floor(n / 2) && W > 34) { put('displaycar', s, 4.4, -Math.PI / 2); continue; } P.bays.push([s - 1.6, 1.8, s + 1.6, 7.2, 'car']); put(['carsuv', 'carsaloon', 'carhatch', 'carestate'][Math.floor(r() * 4)], s, 4.5, -Math.PI / 2); }      // new cars, noses to the street
    P.buildings.push([s0, d0, s0 + sw, d1, true]); P.boards.push([s0 + sw / 2, d0, 4.4, sw * 0.7]);
    for (let s = -h + 7; s < h - 9; s += 9) put('flagpole', s, 1, Math.PI);
    if (D - d1 > 16) {      // the workshop and the used cars behind
      const b = Math.min(18, W * 0.35); P.buildings.push([-h + 2, D - 13, -h + 2 + b, D - 1, false]); put('tyres', -h + b + 3.4, D - 3); put('tyres', -h + b + 3.4, D - 5.4);
      const m = Math.floor((W - b - 9) / BAY_W); if (m > 1) bays(-h + b + 6, D - 0.6, m, 1, 'car', 0.8);
    }
  } else {
    const two = D >= 29, n = Math.min(12, Math.floor((W - 9) / BAY_W)), s0 = -n * BAY_W / 2, d = 12.6;
    bays(s0, d, n, 1, 'ev', 0.5, 'evrapid'); if (two) bays(s0, d + 0.2, n, -1, 'ev', 0.5, 'evrapid');
    P.canopies.push({ r: [s0 - 0.8, 6, -s0 + 0.8, two ? 19.4 : 13.4], h: 4.2, solar: true });
    const b1 = Math.min(D - 0.8, two ? D - 0.8 : 21), b0 = Math.max(two ? 25.5 : 14.6, b1 - 9), bw = Math.min(16, W - 12) / 2; if (b1 - b0 < 3.2) return null;
    P.buildings.push([-bw, b0, bw, b1, true]); P.boards.push([0, b0, 2.9, bw * 1.8]);
    if (h - bw > 5.5) { put('transformer', -h + 2.4, b1 - 2); put('vending', bw + 1.2, b0 + 0.6, Math.PI); }
    put('evsign', h - 1, 1.4, Math.PI); put('litterbin', bw - 1, b0 - 0.6, Math.PI); if (D > 34) { put('bench', -bw + 2.5, b0 - 0.8, Math.PI); put('picnic', h - 3.4, b1 - 3); }
    if (W > 30) P.ground.push(['grass', -h + 9, 0.3, h - 9, 1.5]);
  }
  return P;
}
// the same plan moved to where it stands: (u, v) = the middle of its street side, front = the side of the plot at the street (0: v0 1: u1 2: v1 3: u0)
export function placeAuto(P, u, v, front, brand) {
  const A = [0, Math.PI / 2, Math.PI, -Math.PI / 2][front], co = [1, 0, -1, 0][front], si = [0, 1, 0, -1][front], at = (s, d) => [u + s * co - d * si, v + s * si + d * co];
  const box = (s0, d0, s1, d1) => { const a = at(s0, d0), b = at(s1, d1); return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])]; };
  return { kind: P.kind, label: AUTO[P.kind].label, sign: AUTO[P.kind].sign, brand, front, dir: [si, -co], along: [co, si], site: box(-P.W / 2, 0, P.W / 2, P.D),
    ground: P.ground.map(([k, ...b]) => [k, ...box(...b)]), bays: P.bays.map(([a, b, c, d, t]) => [...box(a, b, c, d), t]), canopies: P.canopies.map(c => ({ ...c, r: box(...c.r) })),
    buildings: P.buildings.map(([a, b, c, d, m]) => [...box(a, b, c, d), m]), props: P.props.map(([k, s, d, t]) => [k, ...at(s, d), t + A]), totem: at(...P.totem), ways: P.ways.map(([s, w]) => [...at(s, 0), w]), boards: P.boards.map(([s, d, y, w]) => [...at(s, d), y, w]) };
}
// the look (see propVariant) of a painted thing that comes nearest to a colour: pumps and chargers wear the colours of their chain
export function lookIn(colour) {
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), a = rgb(colour); let best = 0, d = 1e9;
  Object.values(SETS.paint).forEach((h, k) => { const e = rgb(h).reduce((n, v, i) => n + (v - a[i]) ** 2, 0); if (e < d) { d = e; best = k; } }); return best;
}
export const brandOf = (country, seed) => BRANDS[(country * 3 + hash3(seed, country, 0xb7a) % 3) % BRANDS.length];

// ---------------------------------------------------------------- rows of bays
// one row put down on a bed: the bays lie along (ax, ay) from (u, v), the cars come in from the side (nx, ny). Tries the longest row first.
export function putRow(bed, key, u, v, ax, ay, nx, ny, room, rect, R) {
  const D = ROWS[key], look = lookIn(brandOf(bed.taste.country, bed.taste.city)[0]), cars = D.cars.map(k => PROPS[k]), len = Math.max(LEN, ...cars.map(c => c.rx * 2 + 0.3)), deep = len + (D.head ? 0.9 : 0.15);
  for (let n = Math.min(D.n1, Math.floor((room - (D.sign ? 0.7 : 0)) / BAY_W)); n >= D.n0; n--) {
    const L = n * BAY_W + (D.sign ? 0.7 : 0), x = [u, u + ax * L, u - nx * deep, u + ax * L - nx * deep], y = [v, v + ay * L, v - ny * deep, v + ay * L - ny * deep], b = [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)];
    if (b[0] < rect[0] || b[1] < rect[1] || b[2] > rect[2] || b[3] > rect[3] || bed.G.hit(...b)) continue;
    const face = Math.atan2(-nx, ny), put = (k, s, d, t) => bed.set(PROPS[k], u + ax * s - nx * d, v + ay * s - ny * d, t, k === D.head ? look : undefined);
    let ok = true; for (let k = 0; k < n && ok; k++) ok = bed.dry(u + ax * (k + 0.5) * BAY_W - nx * deep / 2, v + ay * (k + 0.5) * BAY_W - ny * deep / 2, 2.5); if (!ok) continue;
    for (let k = 0; k < n; k++) {
      const s = (k + 0.5) * BAY_W; put(D.bay, s, len / 2, face);
      if (R() < D.full) put(D.cars[Math.floor(R() * D.cars.length)], s, len / 2, Math.atan2(ny, nx) + (R() < 0.6 ? Math.PI : 0));
      if (D.head) put(D.head, s, len + 0.35, face);
    }
    if (D.sign) put(D.sign, n * BAY_W + 0.35, len - 0.3, face);
    bed.G.add(...b, true); return n;
  }
  return 0;
}
// the rows of a plot. drives = [u, v, du, dv, length, width] of its car gates; open = its sides along a street without wall or fence: [u0, v0, along x, y, length, out x, y]
export function plotRows(bed, type, cls, rect, drives, open, R) {
  for (const [key, p] of TYPE_ROWS[type] || PLOT_ROWS[cls] || []) {
    if (R() > p) continue;
    const spots = [];
    for (const [u, v, du, dv, len, w] of drives) for (const e of R() < 0.5 ? [1, -1] : [-1, 1]) spots.push([u + du * 1.5 - dv * e * w / 2, v + dv * 1.5 + du * e * w / 2, du, dv, dv * e, -du * e, len - 1.5]);
    for (const [u, v, ax, ay, L, ox, oy] of open) { const s = L * (0.08 + 0.5 * R()); for (const e of [s, 1]) if (bed.reach(u + ax * (e + 1.5), v + ay * (e + 1.5), ox, oy) < 12) spots.push([u + ax * e, v + ay * e, ax, ay, ox, oy, L - e - 1]); }
    for (const s of spots) if (putRow(bed, key, s[0], s[1], s[2], s[3], s[4], s[5], s[6], rect, R)) break;
  }
}
// charging bays in a car park as it is drawn (cars nose to its long sides, 2.7 m apart): chargers at the heads of the first bays
export function lotChargers(bed, a, R) {
  const w = a[2] - a[0], d = a[3] - a[1], wide = w >= d, L = wide ? w : d; if (Math.min(w, d) < 6 || L < 16) return;
  const look = lookIn(brandOf(bed.taste.country, bed.taste.city)[0]), n = Math.min(6, Math.floor((L - 8) / 5.4)), P = (m, e) => wide ? [a[0] + m, a[1] + e] : [a[0] + e, a[1] + m], face = wide ? 0 : -Math.PI / 2;
  for (let k = 0; k < n; k++) { const m = 3 + 2.7 * k, q = P(m, 0.35), b = P(m, 3.2); bed.set(PROPS.bayev, b[0], b[1], face); bed.set(PROPS.evcharger, q[0], q[1], face, look); }
  bed.set(PROPS.evsign, ...P(3 + 2.7 * (n - 0.5), 0.3), face);
}
