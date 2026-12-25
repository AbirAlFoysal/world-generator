// Roads and streets: every cross-section adds up, no road is too narrow for two cars, and all of them come from real-world ranges.
import assert from 'node:assert/strict';
import test from 'node:test';
import { MIN_CAR, STANDARDS, countryRoad, describeRoad, describeStreet, mainStreet, oldRoad, sideStreet } from '../public/js/world/index.js';
import { layStreets } from '../public/js/world/streets/engines.js';
import { rng } from '../public/js/world/util/hash.js';

const STD = Object.keys(STANDARDS), T = [0, 0.1, 0.25, 0.4, 0.55, 0.7, 0.85, 0.99], near = (a, b, m) => assert.ok(Math.abs(a - b) < 0.02, `${m}: ${a} / ${b}`);
const streets = [];
for (const s of STD) for (const g of T) {
  for (const rank of ['boulevard', 'high', 'mid', 'low']) for (const tier of [0, 1, 2, 3]) streets.push([rank, mainStreet(s, rank, tier, g)]);
  streets.push(['old', oldRoad(s, g)]);
  for (const role of ['lane', 'wide', 'plot', 'cross', 'close', 'avenue', 'works']) streets.push([role, sideStreet(s, role, g)]);
}
const sum = H => H.reduce((t, b) => t + b.w, 0), count = (H, t) => H.filter(b => b.t === t).length;

test('the strips of every street fill it from kerb to kerb', () => {
  for (const [k, s] of streets) { near(sum(s.A) + sum(s.B) + s.med, s.car * 2, `${s.std} ${k} ${s.key}`); near(s.car + s.pave, s.half, s.key); }
});
test('two cars can pass in every street, and its lanes, parking and pavements have real widths', () => {
  for (const [k, s] of streets) {
    const name = `${s.std} ${k} ${s.key}`; assert.ok(s.car * 2 >= MIN_CAR, `${name} is ${s.car * 2} m wide`); assert.ok(s.pave >= 1.2 && s.pave <= 5, `${name}: pavement ${s.pave}`);
    for (const b of [...s.A, ...s.B]) { const [a, z] = { lane: [2.75, 3.75], bus: [3.25, 3.75], park: [2, 3], bike: [1.5, 2.5], verge: [1.5, 1.5] }[b.t]; assert.ok(b.w >= a && b.w <= z, `${name}: ${b.t} ${b.w}`); }
  }
});
test('a street with two lanes or more each way has a divider or a double line', () => {
  for (const [, s] of streets) if (count(s.A, 'lane') + count(s.A, 'bus') >= 2) assert.ok(s.centre === 'median' ? s.med >= 1.2 : s.centre === 'double', `${s.std} ${s.key}`);
});
test('bigger towns have wider main roads', () => {
  for (const s of STD) for (const g of T) for (const rank of ['high', 'mid', 'low']) for (let t = 1; t < 4; t++) if (rank !== 'high' || t > 1) assert.ok(mainStreet(s, rank, t, g).car >= mainStreet(s, rank, t - 1, g).car - 0.01, `${s} ${rank} ${t}`);
});
test('country roads: motorways are divided and have shoulders, every road takes two cars', () => {
  for (const s of STD) for (const h of T) for (const pop of [0, 5e4, 2e5, 1e6, 5e6, 2e7]) for (const cls of [0, 1, 2, 3]) {
    const r = countryRoad(s, cls, pop, h), n = r.n[0] + r.n[1], name = `${s} ${cls} ${r.key}`;
    near(r.med + 2 * r.ish + n * r.lane + 2 * r.sh, r.hw * 2, name); assert.ok(n * r.lane >= MIN_CAR, name); assert.ok(r.hw * 8 <= 255, `${name} fits the vertex format`);
    if (cls === 0) assert.ok(r.med >= 2 && r.sh >= 2.5 && r.lane >= 3.5 && r.n[0] >= 2, name);
    if (r.n[0] > 1 && r.n[1] > 1) assert.ok(r.med > 0 && r.kind, name);
  }
});
test('the information cards name width, lanes and divider without gaps', () => {
  const rows = [...streets.map(([, s]) => describeStreet(s)), ...STD.flatMap(s => T.flatMap(h => [0, 1, 2, 3, 4].map(c => describeRoad(countryRoad(s, c, 1e6 * h, h)))))];
  for (const L of rows) for (const [a, b] of L) assert.ok(a && b && !/undefined|NaN|null/.test(b), `${a}: ${b}`);
});
test('the street engines give every street its cross-section', () => {
  const S = 420, P = [[0, 0], [S, 0], [S, S], [0, S]].map((p, i) => [...p, { w: 0, id: -10 - i, main: true }]);
  for (const mode of ['lanes', 'planned', 'crescents', 'boulevards', 'closes']) for (let q = 1; q < 6; q++) {
    const L = layStreets(P.map(p => [...p]), mode, rng(q * 77), (role, h) => sideStreet('german', role, h)); let n = 0;
    for (const K of L.blocks) for (const v of K) if (v[2] && v[2].w > 0) { n++; assert.ok(v[2].sec && v[2].w === v[2].sec.half && (v[2].ref || v[2].mid), mode); }
    assert.ok(n > 0, mode);
  }
});
