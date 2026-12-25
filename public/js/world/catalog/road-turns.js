// Where a driver on a divided road can turn round: what the two kinds of places look like, and how far apart they are.
// Data and pure functions only; which spots of a road get one is decided in ../parts/road-turns.js.
//
//   crossover    dual carriageways: a gap in the divider. The divider is narrow, so the far side has a "loon", a widened apron that
//                lets a car (turning circle ≈ 11–13 m) finish its turn. Rural openings are at least 400 m apart in the USA (TxDOT);
//                here they are ≈ 1.5 km apart
//   turnaround   motorways, where crossing the divider is never allowed: slip roads climb to a small roundabout on each side,
//                joined by a bridge over the lanes. ≈ 5 km apart
//
// Everything is measured from the middle of the road: s along it, x across it (+ is the side whose traffic drives towards +s).

export const TURNS = {
  crossover: { label: 'U-turn opening', every: 1500, step: 100, len: 50, side: 6, fall: 5, rule: 'gap in the divider: give way to the traffic you cross' },
  turnaround: { label: 'Motorway turnaround', every: 5000, step: 250, len: 235, side: 62, fall: 7, rule: 'leave on the right, cross the bridge and join the other side' },
};
export const turnKind = sec => sec.med > 0 ? sec.key.startsWith('motorway') ? 'turnaround' : 'crossover' : null;

export const OPENING = 11;      // half the length of a gap in the divider (at least 12 m in all, more for lorries)
// the loon on the side x < 0, as slices [s0, s1, width beyond the edge of the road]; the other side is the same turned by 180°
export const LOON = [[-44, -36, 1], [-36, -28, 2.3], [-28, -20, 3.6], [-20, 8, 4.6], [8, 14, 3], [14, 20, 1.3]];

export const RISE = 6.8, RAMP = 3, DECK = 4.5, ROUND = 15, ISLAND = 6;      // height of the bridge; half widths of slip roads and bridge; radii of the roundabouts
const smooth = t => { const f = Math.max(0, Math.min(1, t)); return f * f * (3 - 2 * f); };
// a turnaround beside a road hw wide on each side: { X: where the middles of the roundabouts lie, ramps: 4 × [[s, x, h]], deck: [[s, x, h]] }, h = 0 (ground) to 1 (bridge)
export function layTurnaround(hw) {
  const X = hw + 38, x0 = hw + 0.5, N = 40, ramp = [];
  for (let k = 0; k <= N; k++) { const t = k / N, u = 1 - t, b = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t], s = -225 * b[0] - 120 * b[1] - 85 * b[2] - (ROUND - 2) * b[3], x = x0 * (b[0] + b[1]) + X * (b[2] + b[3]); ramp.push([s, x, smooth((t - 0.12) / 0.82)]); }
  const flip = (a, b) => ramp.map(([s, x, h]) => [s * a, x * b, h]), n = Math.ceil((X - ROUND + 2) / 3), deck = [];
  for (let k = -n; k <= n; k++) deck.push([0, (X - ROUND + 2) * k / n, 1]);
  return { X, ramps: [flip(1, 1), flip(-1, 1), flip(1, -1), flip(-1, -1)], deck };
}
