// Roads and streets: how wide they are, how many lanes they have, what divides them and what lies beside the lanes.
// Data and pure functions only; which road gets which cross-section is decided in ../parts/road-sections.js.
//
// The measures follow real design standards (m):
//   lanes       USA 12 ft (3.66), 10–11 ft in town (FHWA, AASHTO) · Germany 3.75 / 3.5 (RAA) · UK 3.65 (CD 127) · Japan 3.5–2.75
//               (Road Structure Ordinance) · China 3.75 above 60 km/h, else 3.5, cars only 3.25 (CJJ 37) · India 3.5, 3.0 in
//               residential streets (IRC:86)
//   carriageway India 7 / 14 / 21 / 28 for 2 / 4 / 6 / 8 lanes, never under 5.5 without kerbs; UK streets 4.1–5.5 plus parking;
//               Bangladesh village road 3–3.7 on a 5.5 crest, upazila road 5.5–7.3 on 7.3–11 (LGED 2021)
//   dividers    motorways 4.5 (Japan, UK), 4 (Germany), much wider in the USA; in town at least 1.2–2, better 5 (IRC:86, CJJ 37)
//   shoulders   motorways 2.5–3.3 outside, 0.5–1.2 inside; country roads 0.5–2.4
//   beside      parking 2–2.5, cycle lanes 1.5–2.5, pavements at least 1.8–2, 3–5 where many people walk
//
// No road for cars is narrower than MIN_CAR: two cars can always pass each other, or one can pass a parked one.

export const MIN_CAR = 5.5;

// fast: motorways { lane, sh: outer shoulder, ish: inner shoulder, med: divider between them, kind }; rural / local: country roads;
// main / side: lanes in town; park, bike: their widths; pave: share of the usual pavement width; yellow: colour of centre lines;
// verge: planted strip between traffic and cycles
export const STANDARDS = {
  american:  { label: 'North American', fast: { lane: 3.66, sh: 3, ish: 1.2, med: 11, kind: 'grass' }, rural: { lane: 3.66, sh: 2.4 }, local: { lane: 3.05, sh: 0.6 }, main: 3.35, side: 3.05, park: 2.4, bike: 0, pave: 0.85, yellow: true, both: true },
  german:    { label: 'Central European', fast: { lane: 3.75, sh: 3, ish: 0.75, med: 4, kind: 'hedge' }, rural: { lane: 3.5, sh: 1.5 }, local: { lane: 3, sh: 0.5 }, main: 3.25, side: 2.75, park: 2, bike: 1.85, pave: 1, yellow: false },
  british:   { label: 'British', fast: { lane: 3.65, sh: 3.3, ish: 0.7, med: 3.1, kind: 'barrier' }, rural: { lane: 3.65, sh: 1 }, local: { lane: 2.75, sh: 0.5 }, main: 3.25, side: 2.75, park: 2, bike: 1.5, pave: 0.9, yellow: false },
  japanese:  { label: 'Japanese', fast: { lane: 3.5, sh: 2.5, ish: 0.75, med: 3, kind: 'barrier' }, rural: { lane: 3.25, sh: 0.75 }, local: { lane: 2.75, sh: 0.75 }, main: 3.25, side: 2.75, park: 2, bike: 1.5, pave: 1, yellow: false },
  chinese:   { label: 'East Asian', fast: { lane: 3.75, sh: 3, ish: 0.75, med: 2, kind: 'hedge' }, rural: { lane: 3.75, sh: 1.5 }, local: { lane: 3.25, sh: 0.5 }, main: 3.5, side: 3.25, park: 2.2, bike: 2.5, pave: 1.2, yellow: true, verge: 1.5 },
  southasian:{ label: 'South Asian', fast: { lane: 3.5, sh: 2.5, ish: 0.75, med: 4.5, kind: 'grass' }, rural: { lane: 3.5, sh: 1.8 }, local: { lane: 2.75, sh: 0.9 }, main: 3.5, side: 3, park: 2.2, bike: 0, pave: 0.85, yellow: false },
};
export const STANDARD_KEYS = Object.keys(STANDARDS);

const r2 = v => Math.round(v * 100) / 100, sum = b => b.reduce((t, q) => t + q.w, 0);

// ---------------------------------------------------------------- streets in towns
// One half of a street, from the kerb to the middle: strips { t: 'park' | 'bike' | 'verge' | 'bus' | 'lane', w }.
// A street has two halves, A and B (the same one twice, unless cars park on one side only or it is one-way), a line or a
// raised divider between them (centre: none, dash, solid, double, median) and pavements outside.
// car: half the distance from kerb to kerb, pave: width of a pavement, half: half of everything
function street(key, label, std, A, B, centre, pave, med = 0) {
  const car = r2((sum(A) + sum(B) + med) / 2), p = r2(pave * STANDARDS[std].pave);
  return Object.freeze({ key, label, std, A, B, centre, med, car, pave: p, half: r2(car + p) });
}
const lanes = (n, w) => Array.from({ length: n }, () => ({ t: 'lane', w }));

// a main road of a town: rank boulevard, high, mid or low; tier 0 (a small town) to 3 (a city of a million); g = 0–1: its own taste
export function mainStreet(std, rank, tier, g) {
  const s = STANDARDS[std], L = s.main, park = { t: 'park', w: s.park }, many = tier >= 2;
  const bike = s.bike && (many || g > 0.4) ? (s.verge && many ? [{ t: 'bike', w: s.bike }, { t: 'verge', w: s.verge }] : [{ t: 'bike', w: s.bike }]) : [];
  const edge = s.verge && bike.length > 1 ? bike : [park, ...bike], bus = { t: 'bus', w: Math.max(3.25, L) };
  const two = (key, label, H, centre, pave, med) => street(key, label, std, H, H, centre, pave, med);
  if (rank === 'boulevard' && many) return two('boulevard', 'Boulevard', [...edge, ...lanes(tier === 3 ? 3 : 2, L)], 'median', 4, 8);
  if (rank === 'boulevard' || rank === 'high') {
    if (tier === 3) return g < 0.45 ? two('avenue6', 'Avenue', [...edge, ...lanes(3, L)], 'median', 4, 3) : two('busavenue', 'Avenue with bus lanes', [...bike, bus, ...lanes(2, L)], 'median', 4, 4);
    if (tier === 2) return two('avenue4', 'Avenue', [...edge, ...lanes(2, L)], 'median', 3.5, 2.5);
    if (tier === 1 && g < 0.5) return two('main4', 'Main road', [park, ...lanes(2, L)], 'double', 3);
    return two('highstreet', 'High street', [...edge, ...lanes(1, L)], 'dash', tier ? 3 : 2.5);
  }
  if (rank === 'mid') {
    if (many) return two('main4', 'Main road', [park, ...lanes(2, L)], 'double', 3);
    return two('main2', 'Main road', [...edge, ...lanes(1, L)], 'dash', tier ? 2.5 : 2.2);
  }
  return two('collector', 'Collector road', [park, ...(many && g > 0.5 ? edge.filter(b => b.t === 'bike') : []), ...lanes(1, L)], 'dash', tier ? 2.5 : 2.2);
}
// the street an unplanned old town has for its main road
export const oldRoad = (std, g) => { const w = Math.max(3.25, STANDARDS[std].main); return g < 0.5 ? street('oldroad', 'Old main road', std, lanes(1, w), lanes(1, w), 'dash', 2)
  : street('oldparking', 'Old main road', std, [{ t: 'park', w: STANDARDS[std].park }, ...lanes(1, w)], lanes(1, w), 'dash', 2); };

// a street between the main roads: role lane, wide, plot, cross, close, avenue, works, contour or steps; h = 0–1: its own taste
export function sideStreet(std, role, h) {
  const s = STANDARDS[std], l = Math.max(MIN_CAR / 2, s.side), park = { t: 'park', w: s.park }, L = lanes(1, l), P = [park, ...L];
  switch (role) {
    case 'lane':
      if (h < 0.5) return street('lane', 'Lane', std, L, L, 'none', 1.5);
      if (h < 0.75) return street('oneway', 'One-way street', std, [park, ...lanes(1, 3.5)], [], 'none', 1.6);
      return street('street', 'Street', std, P, L, 'none', 1.6);
    case 'close': return s.both ? street('residential', 'Residential street', std, P, P, 'none', 1.8) : h < 0.6 ? street('close', 'Residential road', std, L, L, 'none', 2) : street('street', 'Residential road', std, P, L, 'none', 2);
    case 'cross': case 'wide': return street('local2', 'Local street', std, [park, ...lanes(1, Math.max(3, l))], role === 'wide' && h < 0.5 ? lanes(1, Math.max(3, l)) : [park, ...lanes(1, Math.max(3, l))], 'dash', 2.2);
    case 'avenue': return street('avenue2', 'Tree-lined avenue', std, [park, ...lanes(2, 3)], [park, ...lanes(2, 3)], 'median', 3, 2.5);
    // hillsides: the street along the slope, and the public stairs between two of them
    case 'contour': return h < 0.5 ? street('contour', 'Hillside street', std, L, L, 'none', 1.5) : street('contour2', 'Hillside street', std, P, L, 'none', 1.6);
    case 'steps': return Object.freeze({ ...street('steps', 'Stairway', std, [{ t: 'walk', w: h < 0.7 ? 1.5 : 2.2 }], [{ t: 'walk', w: h < 0.7 ? 1.5 : 2.2 }], 'none', 0), steps: true });
    case 'works': return street('works', 'Industrial road', std, [{ t: 'park', w: 3 }, ...lanes(1, 3.75)], [{ t: 'park', w: 3 }, ...lanes(1, 3.75)], 'dash', 2);
    default: return s.both || h < 0.35 ? street('residential', 'Residential street', std, P, P, 'none', 2) : street('street', 'Street', std, P, L, 'none', 2);
  }
}

// ---------------------------------------------------------------- roads between towns
// n: lanes each way, lane: width of one, med: divider (kind: grass, hedge, barrier, or null for a painted line), ish / sh: inner and
// outer shoulder; car: half the paved width without shoulders, hw: half of all of it
function road(key, label, std, n, lane, sh, med = 0, kind = null, ish = 0) {
  const hw = r2(med / 2 + ish + (n[0] + n[1]) / 2 * lane + sh);
  return Object.freeze({ key, label, std, n, lane, sh, med, kind, ish, hw, yellow: STANDARDS[std].yellow });
}
// Lanes follow traffic, and traffic grows with both towns a road joins (the gravity rule): pop = √(people in one × people in the other).
// So two big cities are joined by 8 to 12 lanes, middling ones by 6, and a road between small towns keeps its two.
const motorwayLanes = (pop, h) => pop >= 3e6 ? 6 : pop >= 1.2e6 ? h < 0.5 ? 5 : 6 : pop >= 5e5 ? h < 0.7 ? 4 : 5 : pop >= 2e5 ? h < 0.45 ? 3 : 4 : pop >= 1e5 ? h < 0.25 ? 2 : 3 : 2;
// cls as in ../parts/roads.js; h = 0–1
export function countryRoad(std, cls, pop, h) {
  const s = STANDARDS[std], f = s.fast, r = s.rural, l = s.local;
  if (cls === 0) { const n = motorwayLanes(pop, h); return road('motorway' + n * 2, 'Motorway', std, [n, n], f.lane, f.sh, n >= 4 ? Math.min(f.med, 4.5) : f.med, f.kind, f.ish); }
  if (cls === 1) {
    const wide = pop >= 250000 && h < 0.6 ? 3 : pop >= 120000 || h < (pop >= 50000 ? 0.7 : 0.2) ? 2 : 0;
    if (wide) return road('dual' + wide * 2, 'Dual carriageway', std, [wide, wide], Math.min(3.5, r.lane), 0.75, 1.5, 'barrier', 0.5);
    if (h > 0.86) return road('road3', 'Road with an overtaking lane', std, [2, 1], Math.min(3.5, r.lane), Math.min(1.5, r.sh));
    return road('road2', 'Two-lane highway', std, [1, 1], r.lane, r.sh);
  }
  if (cls === 2) return h < 0.3 ? road('rural2', 'Country road', std, [1, 1], Math.max(3, l.lane), Math.max(0.75, l.sh)) : road('local2', 'Country road', std, [1, 1], l.lane, l.sh);
  if (cls === 3) return road('track', 'Unpaved road', std, [1, 1], MIN_CAR / 2, 0);
  return road('trail', 'Footpath', std, [0, 0], 0, 0.8);
}

// ---------------------------------------------------------------- in words, for the information cards
const DIVIDER = { grass: 'grass strip', hedge: 'hedge and guard rail', barrier: 'crash barrier' };
const LINE = { none: 'none, cars pass with care', dash: 'dashed line', solid: 'solid line', double: 'double solid line' }, m = v => `${+v.toFixed(2)} m`;
export function describeRoad(s) {
  const n = s.n[0] + s.n[1]; if (!n) return [];
  return [['Width', `${m(s.hw * 2)}${s.sh ? `, with shoulders of ${m(s.sh)}` : ''}`], ['Lanes', s.key === 'track' ? 'no marked lanes, two cars can pass' : `${s.n[0] === s.n[1] ? `2 × ${s.n[0]}` : `${s.n[0]} + ${s.n[1]}`}, each ${m(s.lane)} wide`],
    ...(s.key === 'track' ? [] : [['Divider', s.kind ? `${DIVIDER[s.kind]}, ${m(s.med)} wide` : s.n[0] === s.n[1] ? 'dashed centre line' : 'solid line beside the overtaking lane']])];
}
export function describeStreet(s) {
  if (s.steps) return [['Width', m(s.car * 2)], ['For', 'walkers only, steps with a handrail']];
  const of = (H, t) => H.filter(b => b.t === t).length, a = of(s.A, 'lane'), b = of(s.B, 'lane'), l = s.A.find(q => q.t === 'lane'), parks = of(s.A, 'park') + of(s.B, 'park');
  const beside = [parks && `parking on ${parks === 2 ? 'both sides' : 'one side'}`, of(s.A, 'bike') && (of(s.A, 'verge') ? 'separate cycle tracks' : 'cycle lanes'), of(s.A, 'bus') && 'bus lanes'].filter(Boolean);
  return [['Width', `${m(s.car * 2)} between the kerbs, pavements of ${m(s.pave)}`], ['Lanes', b ? `${a + b}, each ${m(l.w)} wide` : `one, one-way, ${m(l.w)} wide`], ...(b ? [['Divider', s.centre === 'median' ? `raised strip, ${m(s.med)} wide` : LINE[s.centre]]] : []), ...(beside.length ? [['Beside the lanes', beside.join(', ')]] : [])];
}
