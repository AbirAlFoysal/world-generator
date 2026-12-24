// The kinds of stadium: the field with its real measures and markings, the things that stand on it, and the shape of the stands.
//
// A field is drawn round its centre (0, 0) in metres, its long axis along x; the main stand is at y < 0. Its surfaces and lines are
//   ['p', [x, y, ...], colour, layer]           a convex polygon       ['e', cx, cy, rx, ry, colour, layer]   an ellipse
//   ['l', x1, y1, x2, y2, width, colour, layer] a line                 ['a', cx, cy, r, from, to, width, colour, layer]   an arc (radians)
//   ['r', cx, cy, rx0, ry0, rx1, ry1, from, to, colour, layer]   a ring, or a sector of one
//   ['o', a, b, r, width, colour, layer]        the outline of a rounded rectangle of half sizes a, b and corner radius r
// with layer 0 at the bottom. Things on the field are [type, x, y, turn]: turn = quarter turns, 0 = front towards +y. THINGS gives their boxes.

const W = '#f4f4f0', TAU = Math.PI * 2;
// ---------------------------------------------------------------- drawing helpers
export const roundRect = (a, b, r, n = 8) => { const P = [], R = Array.isArray(r) ? r : [r, r, r, r]; [[1, 1, 0, 2], [-1, 1, 1, 3], [-1, -1, 2, 0], [1, -1, 3, 1]].forEach(([sx, sy, q, c]) => { const m = Math.min(R[c], a, b); for (let k = 0; k <= (m < 0.01 ? 0 : n); k++) { const t = (q + k / n) * Math.PI / 2; P.push(sx * (a - m) + Math.cos(t) * m, sy * (b - m) + Math.sin(t) * m); } }); return P; };
const box = (x0, y0, x1, y1, col, l) => ['p', [x0, y0, x1, y0, x1, y1, x0, y1], col, l];
const frame = (x0, y0, x1, y1, w, col, l) => [['l', x0, y0, x1, y0, w, col, l], ['l', x1, y0, x1, y1, w, col, l], ['l', x1, y1, x0, y1, w, col, l], ['l', x0, y1, x0, y0, w, col, l]];
const stripes = (x0, y0, x1, y1, n, A, B, l) => Array.from({ length: n }, (_, k) => box(x0 + (x1 - x0) * k / n, y0, x0 + (x1 - x0) * (k + 1) / n, y1, k % 2 ? A : B, l));
const disc = (x, y, r, col, l) => ['e', x, y, r, r, col, l];

// ---------------------------------------------------------------- the fields
function football(s = 1, l = 1) {      // 105 x 68 m
  const a = 52.5 * s, b = 34 * s, w = 0.24, F = [...stripes(-a - 3, -b - 3, a + 3, b + 3, 14, '#5fae46', '#69b850', l), ...frame(-a, -b, a, b, w, W, l + 1), ['l', 0, -b, 0, b, w, W, l + 1], ['a', 0, 0, 9.15 * s, 0, TAU, w, W, l + 1], disc(0, 0, 0.4, W, l + 1)];
  for (const e of [-1, 1]) {
    const box2 = (d, h) => [['l', e * a, -h * s, e * (a - d * s), -h * s, w, W, l + 1], ['l', e * (a - d * s), -h * s, e * (a - d * s), h * s, w, W, l + 1], ['l', e * (a - d * s), h * s, e * a, h * s, w, W, l + 1]];
    F.push(...box2(16.5, 20.16), ...box2(5.5, 9.16), disc(e * (a - 11 * s), 0, 0.3, W, l + 1));
    const t = Math.acos(5.5 / 9.15), m = e > 0 ? Math.PI : 0; F.push(['a', e * (a - 11 * s), 0, 9.15 * s, m - t, m + t, w, W, l + 1]);
    for (const f of [-1, 1]) { const q = e > 0 ? (f > 0 ? Math.PI : Math.PI / 2) : (f > 0 ? -Math.PI / 2 : 0); F.push(['a', e * a, f * b, 1.2, q, q + Math.PI / 2, 0.16, W, l + 1]); }
  }
  return F;
}
const corners = (a, b) => [-1, 1].flatMap(e => [-1, 1].map(f => ['cornerflag', e * a, f * b, 0]));
const goals = (x, t = 'goal') => [[t, -x, 0, 3], [t, x, 0, 1]];
const dugouts = (y, d = 13) => [['dugout', -d, -y, 0], ['dugout', d, -y, 0]];

function athletics() {      // a 400 m track of eight lanes: straights of 84.39 m, bends of 36.5 m
  const S = 42.2, R = 36.5, LN = 1.22, red = '#b7543a', F = [['p', roundRect(S + R + 8 * LN + 1.5, R + 8 * LN + 1.5, R + 8 * LN + 1.5, 12), '#a9482f', 1], ['p', roundRect(S + R + 8 * LN, R + 8 * LN, R + 8 * LN, 12), red, 2], ['p', roundRect(S + R - 0.3, R - 0.3, R - 0.3, 12), '#5fae46', 3]];
  for (let k = 0; k <= 8; k++) F.push(['o', S + R + k * LN, R + k * LN, R + k * LN, 0.12, W, 3]);
  F.push(['l', S, -R, S, -R - 8 * LN, 0.5, W, 4], ['l', S - 100, -R - 8 * LN, S - 100, -R, 0.25, W, 4]);                         // the finish in front of the main stand
  for (let k = 0; k < 8; k++) { const t = Math.PI - k * 0.045 - 0.05, r = R + (k + 0.5) * LN; F.push(['l', S - 100 - 0, -R - (k + 0.5) * LN, S - 98.6, -R - (k + 0.5) * LN, 0.7, W, 4], ['l', -S + Math.cos(t) * (r - 0.5), Math.sin(t) * (r - 0.5), -S + Math.cos(t) * (r + 0.5), Math.sin(t) * (r + 0.5), 0.2, W, 4]); }
  F.push(...football(0.86, 3).filter(f => f[0] !== 'p'));
  F.push(box(-30, 31, 12, 32.4, red, 4), box(12, 30.2, 21, 33.2, '#e7d6a0', 4));                                                    // long jump: runway and sand
  F.push(['p', [S + 6, -17, S + 29, -13, S + 29, 13, S + 6, 17], red, 4], disc(S + 14, -24, 1.7, '#c9c5bc', 5), ['p', [-S - 13, 0, -S - 8, -13, -S - 8, 13], '#c98f6a', 4], disc(-S - 14, 0, 1.6, '#c9c5bc', 5));      // high jump fan, shot put, throwing circle
  return { marks: F, things: [...goals(45.15), ['cage', -S - 14, 0, 3], ['highjump', S + 7, 0, 3], ['podium', 0, -31.8, 2], ['hurdles', S - 60, -R - 4 * LN, 1], ['hurdles', S - 40, -R - 4 * LN, 1], ['finish', S, -R - 4 * LN, 1]] };
}
function cricket() {      // an oval of about 150 m with the 22-yard pitch in the middle
  const F = [];
  for (let k = 0; k < 6; k++) F.push(['r', 0, 0, 79 - k * 13, 72 - k * 12, Math.max(0, 66 - k * 13), Math.max(0, 60 - k * 12), 0, TAU, k % 2 ? '#62b049' : '#6cbb52', 1]);
  F.push(['o', 72, 65, 60, 0.45, W, 3], ['a', -10.06, 0, 27.4, Math.PI / 2, Math.PI * 1.5, 0.2, W, 3], ['a', 10.06, 0, 27.4, -Math.PI / 2, Math.PI / 2, 0.2, W, 3], ['l', -10.06, 27.4, 10.06, 27.4, 0.2, W, 3], ['l', -10.06, -27.4, 10.06, -27.4, 0.2, W, 3]);
  F.push(box(-15, -14, 15, 14, '#86bd5f', 3)); for (let k = -3; k <= 3; k++) if (k) F.push(box(-11, k * 3.6 - 1.4, 11, k * 3.6 + 1.4, '#a9bf72', 4));
  F.push(box(-11.5, -1.6, 11.5, 1.6, '#d8c48c', 5)); for (const e of [-1, 1]) F.push(['l', e * 10.06, -1.4, e * 10.06, 1.4, 0.12, W, 6], ['l', e * 8.84, -1.8, e * 8.84, 1.8, 0.12, W, 6]);
  return { marks: F, things: [['wicket', -10.06, 0, 1], ['wicket', 10.06, 0, 3], ['sightscreen', -76, 0, 3], ['sightscreen', 76, 0, 1], ['dugout', -14, -69.5, 0], ['dugout', 14, -69.5, 0], ['roller', 40, -62, 0]] };
}
function rugby() {      // 100 x 68 m between the goal lines, in-goals of 10 m
  const a = 50, b = 34, g = 10, F = [...stripes(-a - g - 3, -b - 3, a + g + 3, b + 3, 14, '#57a344', '#60ad4c', 1), box(-a - g, -b, -a, b, '#4a9240', 2), box(a, -b, a + g, b, '#4a9240', 2), ...frame(-a - g, -b, a + g, b, 0.24, W, 3)];
  for (const x of [-a, -a + 22, 0, a - 22, a]) F.push(['l', x, -b, x, b, 0.24, W, 3]);
  for (const x of [-10, 10, -a + 5, a - 5]) for (let y = -b + 2; y < b; y += 5) F.push(['l', x, y, x, y + 2.5, 0.2, W, 3]);
  for (const y of [-b + 5, -b + 15, b - 15, b - 5]) for (let x = -a + 5; x < a - 4; x += 10) F.push(['l', x, y, x + 3, y, 0.2, W, 3]);
  return { marks: F, things: [['hpost', -a, 0, 1], ['hpost', a, 0, 1], ...corners(a, b), ...dugouts(37.5)] };
}
function gridiron(r, col) {      // 109.7 x 48.8 m with a line every five yards
  const Y = 0.9144, a = 50 * Y, e = 10 * Y, b = 24.4, F = [box(-a - e - 4, -b - 4, a + e + 4, b + 4, '#5aa746', 1)];
  for (let k = 0; k < 10; k++) F.push(box(-a + k * 10 * Y, -b, -a + (k + 1) * 10 * Y, b, k % 2 ? '#58a545' : '#64b250', 2));
  F.push(box(-a - e, -b, -a, b, col[0], 2), box(a, -b, a + e, b, col[1], 2), ...frame(-a - e - 0.9, -b - 0.9, a + e + 0.9, b + 0.9, 1.8, W, 2));
  for (let k = 0; k <= 20; k++) F.push(['l', -a + k * 5 * Y, -b, -a + k * 5 * Y, b, k % 2 ? 0.12 : 0.26, W, 3]);
  for (let k = 1; k < 100; k += 3) if (k % 5) for (const y of [-b + 0.8, -2.8, 2.8, b - 0.8]) F.push(['l', -a + k * Y, y - 0.35, -a + k * Y, y + 0.35, 0.12, W, 3]);
  for (let k = 1; k < 10; k++) for (const s of [-1, 1]) F.push(['n', String(k < 6 ? k * 10 : 100 - k * 10), -a + k * 10 * Y, s * 14, 2, s > 0 ? 0 : 2, W, 3]);
  F.push(disc(0, 0, 5, col[0], 4), ['a', 0, 0, 5, 0, TAU, 0.4, col[1], 5]);
  return { marks: F, things: [['gridpost', -a - e, 0, 3], ['gridpost', a + e, 0, 1], ['teambench', -10, -b - 3.3, 0], ['teambench', -22, -b - 3.3, 0], ['teambench', 10, b + 3.3, 2], ['teambench', 22, b + 3.3, 2]] };
}
function baseball() {      // home plate in the corner of the two stands, foul lines of 100 m along them
  const o = -45, D = 27.43, q = Math.SQRT1_2, dirt = '#b9794c', F = [['p', roundRect(59, 59, [14, 30, 58, 30], 10), '#a96f47', 1], ['p', [o - 7, o - 7, 48, o - 7, 55, -41, 55, -8, 46, 24, 24, 46, -8, 55, -41, 55, o - 7, 48], '#5da947', 2]];
  for (let k = 0; k < 4; k += 1) F.push(['r', o, o, 96 - k * 17, 96 - k * 17, 79 - k * 17, 79 - k * 17, 0, Math.PI / 2, k % 2 ? '#5da947' : '#69b652', 3]);
  const arc = [o, o]; for (let n = 0; n <= 14; n++) { const t = n / 14 * Math.PI / 2; arc.push(o + 13 + Math.cos(t) * 29, o + 13 + Math.sin(t) * 29); }
  F.push(['p', arc, dirt, 4], box(o + 3, o + 3, o + D - 2, o + D - 2, '#63b04c', 5), disc(o, o, 4, dirt, 6), disc(o + 13, o + 13, 2.7, dirt, 6));
  F.push(['l', o + 1, o, o + 99, o, 0.3, W, 7], ['l', o, o + 1, o, o + 99, 0.3, W, 7]);
  for (const [x, y] of [[D, 0], [D, D], [0, D]]) F.push(['p', [o + x - 0.5, o + y - 0.5, o + x + 0.5, o + y - 0.5, o + x + 0.5, o + y + 0.5, o + x - 0.5, o + y + 0.5], W, 8]);
  F.push(['p', [o - 0.4, o - 0.4, o + 0.5, o - 0.4, o + 0.5, o + 0.5, o - 0.4, o + 0.5], W, 8], ['l', o + 13 - 0.4 * q, o + 13 + 0.4 * q, o + 13 + 0.4 * q, o + 13 - 0.4 * q, 0.2, W, 7]);
  return { marks: F, things: [['backstop', o - 6.5, o - 6.5, 3.5], ['dugout', -14, -56.5, 0], ['dugout', -56.5, -14, 3], ['foulpole', 54, o, 0], ['foulpole', o, 54, 0], ['battingcage', 6, 50, 0]] };
}
function tennis(r) {
  const [court, out] = [['#2f6fb0', '#3f8a5b'], ['#c0683c', '#b45a32'], ['#5fa84a', '#4f9440'], ['#5b57a8', '#3c7fb5']][Math.floor(r() * 4)], a = 11.885, b = 5.485, s = 4.115;
  return { surface: { '#2f6fb0': 'hard court', '#c0683c': 'clay', '#5fa84a': 'grass', '#5b57a8': 'hard court' }[court], marks: [box(-18.5, -10.5, 18.5, 10.5, out, 1), box(-a, -b, a, b, court, 2), ...frame(-a, -b, a, b, 0.1, W, 3), ['l', -a, -s, a, -s, 0.08, W, 3], ['l', -a, s, a, s, 0.08, W, 3], ['l', -6.4, -s, -6.4, s, 0.08, W, 3], ['l', 6.4, -s, 6.4, s, 0.08, W, 3], ['l', -6.4, 0, 6.4, 0, 0.08, W, 3]],
    things: [['tennisnet', 0, 0, 1], ['umpire', 0, -7.2, 0], ['teambench', -4, -8.7, 0], ['teambench', 4, -8.7, 0]], court, out };
}
function hockey() {      // 91.4 x 55 m on blue water-based turf
  const a = 45.7, b = 27.5, F = [box(-a - 4, -b - 3.5, a + 4, b + 3.5, '#3f8f58', 1), box(-a, -b, a, b, '#2f73b5', 2), ...frame(-a, -b, a, b, 0.16, W, 3)];
  for (const x of [0, -a + 22.9, a - 22.9]) F.push(['l', x, -b, x, b, 0.16, W, 3]);
  for (const e of [-1, 1]) {
    const m = e > 0 ? Math.PI : 0; F.push(['l', e * (a - 14.63), -1.83, e * (a - 14.63), 1.83, 0.16, W, 3], disc(e * (a - 6.4), 0, 0.25, W, 3));
    for (const f of [-1, 1]) { F.push(['a', e * a, f * 1.83, 14.63, e > 0 ? (f > 0 ? Math.PI / 2 : Math.PI) : (f > 0 ? 0 : -Math.PI / 2), e > 0 ? (f > 0 ? Math.PI : Math.PI * 1.5) : (f > 0 ? Math.PI / 2 : 0), 0.16, W, 3]); for (let k = 0; k < 8; k++) { const t0 = (k + 0.1) / 8 * Math.PI / 2, d = f * t0; F.push(['a', e * a, f * 1.83, 19.63, m + (e > 0 ? -d : d), m + (e > 0 ? -d : d) + 0.07, 0.14, W, 3]); } }
  }
  return { marks: F, things: [...goals(a, 'hockeygoal'), ['dugout', -9, -b - 2.6, 0], ['dugout', 9, -b - 2.6, 0], ...corners(a, b)] };
}
function speedway() {      // an oval of about 700 m on asphalt, a pit lane inside the front straight
  const a = 148, b = 78, w = 16, F = [['p', roundRect(a, b, b, 14), '#4b4e53', 1], ['p', roundRect(a - w, b - w, b - w, 14), '#6db254', 2], ['o', a - 0.8, b - 0.8, b - 0.8, 0.5, W, 3], ['o', a - w + 0.4, b - w + 0.4, b - w + 0.4, 0.5, '#e9c33a', 3]];
  for (let k = 0; k < 60; k++) { const L = 2 * (a - b), t = k / 60 * L - L / 2; if (k % 2) for (const s of [-1, 1]) F.push(['l', t, s * (b - w / 2), t + 1.7, s * (b - w / 2), 0.2, W, 3]); }
  for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) F.push(box(8 + j, -b + i, 9 + j, -b + i + 1, (i + j) % 2 ? '#1d1f22' : W, 4));          // the chequered line
  for (let k = 0; k < 10; k++) F.push(...[0, 1].map(e => ['l', 2 - k * 7 - e * 3.5, -b + 4 + e * 6, 2 - k * 7 - e * 3.5, -b + 7 + e * 6, 0.25, W, 4]));      // the starting grid
  F.push(['p', [-62, -b + w + 2, 62, -b + w + 2, 52, -b + w + 11, -52, -b + w + 11], '#5a5d62', 3], ['p', [-74, -b + w - 1, -58, -b + w - 1, -50, -b + w + 6, -58, -b + w + 6], '#5a5d62', 3], ['p', [58, -b + w - 1, 74, -b + w - 1, 58, -b + w + 6, 50, -b + w + 6], '#5a5d62', 3], box(-54, -b + w + 11, 54, -b + w + 25, '#8d9094', 3));
  const things = [['gantry', 9, -b + w / 2, 1], ['podium', 62, -b + w + 22, 0], ['tyrewall', -a + w + 7, 0, 1], ['tyrewall', a - w - 7, 0, 1], ['medicalhut', 74, -20, 0]];
  for (let k = 0; k < 8; k++) { F.push(box(-52 + k * 13.2, -b + w + 6, -41 + k * 13.2, -b + w + 6.3, W, 4)); things.push(['pitbox', -46.5 + k * 13.2, -b + w + 17, 2]); if (k % 2) things.push(['racecar', -46 + k * 13.2, -b + w + 9, k % 4 === 1 ? 0 : 2, k]); }
  for (let k = 0; k < 6; k++) things.push(['racecar', -1 - k * 7, -b + 5.5 + (k % 2) * 6, 0, k]);
  return { marks: F, things };
}

// ---------------------------------------------------------------- what stands on a field: boxes [x, z, width, depth, foot, top, colour, a grid instead of a solid]
const line = (n, f) => Array.from({ length: n }, (_, k) => f(k)), net = '#dfe3e6', steel = '#8f969d', dark = '#33363b';
export const THINGS = {
  goal: { name: 'Goal', b: [[-3.72, 0, 0.14, 0.14, 0, 2.5, W], [3.72, 0, 0.14, 0.14, 0, 2.5, W], [0, 0, 7.58, 0.14, 2.44, 2.58, W], [0, -2, 7.5, 0.04, 0, 2.3, net, 1], [-3.72, -1, 0.04, 2, 0, 2.4, net, 1], [3.72, -1, 0.04, 2, 0, 2.4, net, 1]] },
  hockeygoal: { name: 'Hockey goal', b: [[-1.86, 0, 0.1, 0.1, 0, 2.2, W], [1.86, 0, 0.1, 0.1, 0, 2.2, W], [0, 0, 3.8, 0.1, 2.14, 2.24, W], [0, -1.2, 3.7, 0.06, 0, 0.46, '#c8402f'], [-1.86, -0.6, 0.06, 1.2, 0, 0.46, '#c8402f'], [1.86, -0.6, 0.06, 1.2, 0, 0.46, '#c8402f'], [0, -1.2, 3.7, 0.04, 0.46, 2.1, net, 1]] },
  hpost: { name: 'Rugby posts', b: [[-2.8, 0, 0.22, 0.22, 0, 13, W], [2.8, 0, 0.22, 0.22, 0, 13, W], [0, 0, 5.6, 0.16, 2.95, 3.1, W], [-2.8, 0, 0.6, 0.6, 0, 1.9, '#2f5fa8'], [2.8, 0, 0.6, 0.6, 0, 1.9, '#2f5fa8']] },
  gridpost: { name: 'Goal posts', b: [[0, -1.8, 0.3, 0.3, 0, 3.05, '#f0c52e'], [0, -0.9, 0.24, 1.9, 2.85, 3.1, '#f0c52e'], [0, 0, 5.64, 0.18, 2.95, 3.15, '#f0c52e'], [-2.82, 0, 0.16, 0.16, 3, 13.7, '#f0c52e'], [2.82, 0, 0.16, 0.16, 3, 13.7, '#f0c52e'], [0, -1.8, 0.8, 0.8, 0, 1.8, '#2f5fa8']] },
  wicket: { name: 'Wicket', b: [[-0.12, 0, 0.05, 0.05, 0, 0.75, '#e2b868'], [0, 0, 0.05, 0.05, 0, 0.75, '#e2b868'], [0.12, 0, 0.05, 0.05, 0, 0.75, '#e2b868'], [0, 0, 0.3, 0.05, 0.73, 0.78, '#c98f3c']] },
  sightscreen: { name: 'Sight screen', b: [[0, 0, 11, 0.2, 0.6, 5.2, W], [-4, 0, 0.3, 2, 0, 0.7, steel], [4, 0, 0.3, 2, 0, 0.7, steel]] },
  roller: { name: 'Pitch roller', b: [[0, 0, 1.6, 1.1, 0.05, 1.1, '#3f6a4a'], [0, 1.2, 1.2, 1.2, 0.4, 1.5, '#d9a63a']] },
  cornerflag: { name: 'Corner flag', b: [[0, 0, 0.06, 0.06, 0, 1.6, W], [0.22, 0, 0.4, 0.03, 1.25, 1.6, '#d8402f']] },
  dugout: { name: 'Dugout', b: [[0, -1, 9, 0.12, 0, 2.2, '#c9d9e2'], [0, -0.2, 9, 1.7, 2.1, 2.25, '#dfe8ed'], [-4.5, -0.3, 0.1, 1.4, 0, 2.1, '#c9d9e2'], [4.5, -0.3, 0.1, 1.4, 0, 2.1, '#c9d9e2'], ...line(10, k => [-3.9 + k * 0.87, -0.5, 0.55, 0.5, 0.2, 0.5, '#28415f']), ...line(10, k => [-3.9 + k * 0.87, -0.78, 0.55, 0.1, 0.5, 1.1, '#28415f'])] },
  teambench: { name: 'Players’ bench', b: [[0, 0, 5, 0.45, 0.42, 0.5, '#d5d8da'], [0, -0.22, 5, 0.06, 0.6, 0.95, '#d5d8da'], [-2, 0, 0.1, 0.4, 0, 0.45, steel], [2, 0, 0.1, 0.4, 0, 0.45, steel], [3.2, 0, 0.6, 0.6, 0, 1, '#e8732c']] },
  tennisnet: { name: 'Net', b: [[0, 0, 12.8, 0.03, 0.05, 0.9, '#33383d', 1], [0, 0, 12.8, 0.05, 0.88, 0.96, W], [-6.4, 0, 0.1, 0.1, 0, 1.07, dark], [6.4, 0, 0.1, 0.1, 0, 1.07, dark]] },
  umpire: { name: 'Umpire’s chair', b: [[-0.3, -0.3, 0.06, 0.06, 0, 1.9, dark], [0.3, -0.3, 0.06, 0.06, 0, 1.9, dark], [-0.3, 0.3, 0.06, 0.06, 0, 1.8, dark], [0.3, 0.3, 0.06, 0.06, 0, 1.8, dark], [0, 0, 0.7, 0.7, 1.75, 1.85, '#2d6a4f'], [0, -0.32, 0.7, 0.06, 1.85, 2.6, '#2d6a4f']] },
  cage: { name: 'Throwing cage', b: [[0, -4, 6, 0.06, 0, 7, net, 1], [-3.2, -1.2, 0.06, 5.6, 0, 7, net, 1], [3.2, -1.2, 0.06, 5.6, 0, 7, net, 1], ...[[-3.2, -4], [3.2, -4], [-3.2, 1.6], [3.2, 1.6]].map(([x, z]) => [x, z, 0.16, 0.16, 0, 7.2, steel])] },
  highjump: { name: 'High jump', b: [[0, -2.2, 6, 4, 0, 0.7, '#2f73b5'], [-2.1, 0.3, 0.08, 0.08, 0, 2.6, W], [2.1, 0.3, 0.08, 0.08, 0, 2.6, W], [0, 0.3, 4.2, 0.05, 1.98, 2.03, '#d8402f']] },
  podium: { name: 'Winners’ podium', b: [[0, 0, 1.5, 1.4, 0, 0.9, '#e6c04a'], [-1.5, 0, 1.5, 1.4, 0, 0.6, '#c3c8cc'], [1.5, 0, 1.5, 1.4, 0, 0.4, '#b9814e'], [0, -1.4, 5.6, 0.12, 0, 2.8, '#2f5fa8']] },
  hurdles: { name: 'Hurdles', b: line(8, k => [-4.27 + k * 1.22, 0, 1.12, 0.05, 0.86, 1.0, k % 2 ? W : '#d8402f']).concat(line(8, k => [-4.27 + k * 1.22, 0, 0.9, 0.04, 0, 0.12, dark])) },
  finish: { name: 'Finish', b: [[-5.6, 0, 0.35, 0.35, 0, 5, '#2f5fa8'], [5.6, 0, 0.35, 0.35, 0, 5, '#2f5fa8'], [0, 0, 11.5, 0.3, 4.4, 5.6, '#2f5fa8']], text: ['FINISH', 5, 0.7, 0.18] },
  backstop: { name: 'Backstop', b: [[0, 0, 22, 0.08, 0, 8, '#5d646a', 1], ...line(5, k => [-11 + k * 5.5, 0, 0.18, 0.18, 0, 8.2, dark])] },
  foulpole: { name: 'Foul pole', b: [[0, 0, 0.25, 0.25, 0, 16, '#f0c52e'], [0, 0.5, 0.05, 0.8, 5, 15.5, '#f0c52e', 1]] },
  battingcage: { name: 'Bullpen', b: [[0, 0, 14, 0.06, 0, 2.6, net, 1], [0, 4, 14, 0.06, 0, 2.6, net, 1], [-4, 2, 1, 0.5, 0, 0.12, W], [5, 2, 0.6, 0.4, 0, 0.1, W]] },
  gantry: { name: 'Start and finish', b: [[-9.6, 0, 0.6, 0.6, 0, 8.4, dark], [9.6, 0, 0.6, 0.6, 0, 8.4, dark], [0, 0, 19.8, 0.7, 6.6, 8.6, '#c8402f'], ...line(5, k => [-2.4 + k * 1.2, 0.4, 0.7, 0.2, 5.8, 6.5, k < 3 ? '#e03a2c' : '#3a1a18'])], text: ['START', 7.6, 1.2, 0.4] },
  pitbox: { name: 'Pit box', solid: true, b: [[0, -2, 11.5, 7, 0, 4, '#d9dcde'], [0, -2, 12, 8.4, 4, 4.3, '#c8402f'], [0, 1.52, 9, 0.1, 0, 3.2, '#2b2e33'], [4.4, 3.2, 1.2, 0.6, 0, 1, '#d8402f']] },
  racecar: { name: 'Racing car', b: [[0, 0, 4.4, 1.2, 0.15, 0.7, 'A'], [-0.3, 0, 1.3, 0.8, 0.7, 1.05, dark], [-2.1, 0, 0.35, 1.9, 0.8, 0.95, 'A'], [2.2, 0, 0.4, 1.9, 0.15, 0.3, 'A'], ...[[-1.4, -0.85], [-1.4, 0.85], [1.4, -0.85], [1.4, 0.85]].map(([x, z]) => [x, z, 0.7, 0.35, 0, 0.7, '#1d1f22'])] },
  tyrewall: { name: 'Tyre wall', b: line(14, k => [-13 + k * 2, 0, 1.9, 0.9, 0, 1.1, k % 2 ? '#c8402f' : W]) },
  medicalhut: { name: 'Medical centre', solid: true, b: [[0, 0, 10, 6, 0, 3.4, W], [0, 0, 10.6, 6.6, 3.4, 3.6, '#a9aeb2'], [0, 3.05, 0.5, 0.1, 1.2, 2.8, '#d8402f'], [0, 3.05, 1.6, 0.1, 1.75, 2.25, '#d8402f']] },
};
export const RACING = ['#d8402f', '#2f73b5', '#f0c52e', '#3f9a56', '#e8e8e4', '#7a4fa8', '#e8732c', '#1f8f96'];

// ---------------------------------------------------------------- the kinds
// a, b, r: half the length and width of the space inside the stands, the radius of its corners (one, or four: --, +-, ++, -+)
// sides [front, right, back, left], corners [--, +-, ++, -+]: how deep the stand is there, as a part of the full depth (0 = open)
// depth: from a small ground to a great one (m)   roof: over which part of the stands   lights: on masts, or along the roof
// wide: how often a wide entrance leads from the street onto the field   w: how common it is
export const STADIUMS = {
  football: { label: 'Football stadium', sport: 'football', word: 'FOOTBALL', suf: [' Stadium', ' Park', ' Football Ground'], w: 5, a: 59.5, b: 41, depth: [14, 42], wide: 0.45, field: () => ({ marks: football(), things: [...goals(52.5), ...corners(52.5, 34), ...dugouts(38.6)] }), size: '105 × 68 m',
    forms: [{ name: 'closed bowl', r: 16, sides: [1, 1, 1, 1], corners: [1, 1, 1, 1], roof: 'all' }, { name: 'four stands with open corners', r: 5, sides: [1, 0.75, 0.85, 0.75], corners: [0, 0, 0, 0], roof: 'all' }, { name: 'horseshoe', r: 14, sides: [1, 0, 0.9, 0.9], corners: [0.9, 0, 0, 0.9], roof: 'sides' }] },
  athletics: { label: 'Athletics stadium', sport: 'athletics', word: 'ATHLETICS', suf: [' Olympic Stadium', ' Athletics Stadium', ' National Stadium'], w: 2.4, a: 94, b: 51.5, depth: [12, 36], wide: 1, field: athletics, size: '400 m track, 8 lanes',
    forms: [{ name: 'oval bowl', r: 51.5, sides: [1, 0.7, 1, 0.7], corners: [0.7, 0.7, 0.7, 0.7], roof: 'main', masts: true }, { name: 'stands along both straights', r: 51.5, sides: [1, 0, 0.6, 0], corners: [0, 0, 0, 0], roof: 'main', masts: true }] },
  cricket: { label: 'Cricket ground', sport: 'cricket', word: 'CRICKET', suf: [' Cricket Ground', ' Oval', ' Cricket Stadium'], w: 2.4, a: 81, b: 74, depth: [10, 32], wide: 0.5, field: cricket, size: '144 × 130 m oval, 20 m pitch',
    forms: [{ name: 'pavilion and separate stands', r: 60, sides: [1, 0.6, 0.8, 0.6], corners: [0.5, 0, 0.5, 0], roof: 'main', masts: true }, { name: 'closed bowl', r: 60, sides: [1, 0.8, 0.9, 0.8], corners: [0.8, 0.8, 0.8, 0.8], roof: 'sides', masts: true }] },
  rugby: { label: 'Rugby stadium', sport: 'rugby', word: 'RUGBY', suf: [' Rugby Park', ' Rugby Stadium'], w: 1.8, a: 65, b: 41.5, depth: [12, 36], wide: 0.4, field: rugby, size: '100 × 68 m, in-goals of 10 m',
    forms: [{ name: 'two grandstands and low ends', r: 6, sides: [1, 0.4, 0.8, 0.4], corners: [0, 0, 0, 0], roof: 'sides' }, { name: 'closed bowl', r: 14, sides: [1, 0.8, 1, 0.8], corners: [0.8, 0.8, 0.8, 0.8], roof: 'all' }] },
  gridiron: { label: 'American football stadium', sport: 'American football', word: 'GRIDIRON', suf: [' Field', ' Bowl', ' Coliseum'], w: 1.4, a: 63, b: 36, depth: [16, 44], wide: 0.7, field: gridiron, size: '110 × 49 m',
    forms: [{ name: 'horseshoe open at one end', r: 20, sides: [1, 0, 1, 0.9], corners: [0.9, 0, 0, 0.9], roof: 'none', masts: true }, { name: 'closed bowl', r: 20, sides: [1, 0.85, 1, 0.85], corners: [0.85, 0.85, 0.85, 0.85], roof: 'none', masts: true }] },
  baseball: { label: 'Baseball park', sport: 'baseball', word: 'BASEBALL', suf: [' Ballpark', ' Baseball Park', ' Diamond'], w: 1.6, a: 59, b: 59, depth: [14, 36], wide: 0.4, field: baseball, size: '99 m foul lines, 27.4 m diamond',
    forms: [{ name: 'two wings behind home plate', r: [14, 30, 58, 30], sides: [1, 0, 0, 1], corners: [1, 0, 0.35, 0], roof: 'main', masts: true }] },
  tennis: { label: 'Tennis stadium', sport: 'tennis', word: 'TENNIS', suf: [' Tennis Centre', ' Centre Court', ' Lawn Tennis Club'], w: 1.2, a: 19, b: 11.2, depth: [12, 26], wide: 0, field: tennis, size: '23.8 × 11 m',
    forms: [{ name: 'closed square bowl', r: 4, sides: [1, 1, 1, 1], corners: [1, 1, 1, 1], roof: 'back' }] },
  hockey: { label: 'Hockey stadium', sport: 'hockey', word: 'HOCKEY', suf: [' Hockey Stadium', ' Hockey Centre'], w: 1, a: 50.5, b: 31.5, depth: [9, 20], wide: 0.3, field: hockey, size: '91.4 × 55 m',
    forms: [{ name: 'a main stand and a low terrace', r: 4, sides: [1, 0, 0.5, 0], corners: [0, 0, 0, 0], roof: 'main', masts: true }] },
  speedway: { label: 'Motor speedway', sport: 'motor racing', word: 'SPEEDWAY', suf: [' Speedway', ' Raceway', ' Motor Stadium'], w: 1.4, a: 149, b: 79, depth: [12, 30], wide: 1, field: speedway, size: '700 m oval, 16 m wide',
    forms: [{ name: 'grandstands along both straights', r: 79, sides: [1, 0, 0.7, 0], corners: [0, 0, 0, 0], roof: 'main', masts: true }] },
};
export const STADIUM_KEYS = Object.keys(STADIUMS);
// seats, the band round the outside, the roof: a club's colours
export const CLUBS = [['#c8362c', '#f0eee8', '#e9ecee'], ['#2f5fa8', '#f0eee8', '#dfe5ea'], ['#2f8f5b', '#f0c52e', '#eceee6'], ['#e8732c', '#2b2e33', '#d5d9dc'], ['#6a3f94', '#d9d3e6', '#e6e4ea'], ['#f0c52e', '#2b4a78', '#eceff1'], ['#1f8f96', '#f0eee8', '#dcebec'], ['#8a2337', '#d8c48c', '#e4dfd4'], ['#3f4a58', '#d8402f', '#d2d6da']];
