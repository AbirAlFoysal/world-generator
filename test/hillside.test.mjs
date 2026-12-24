// Towns on slopes: streets keep to the contours, stairways join them, and nothing of the land is lost between the blocks.
import assert from 'node:assert/strict';
import test from 'node:test';
import { describeStreet, sideStreet } from '../public/js/world/index.js';
import { layStreets } from '../public/js/world/streets/engines.js';
import { area } from '../public/js/world/streets/geom.js';
import { rng } from '../public/js/world/util/hash.js';

const S = 480, cell = () => [[0, 0], [S, 0], [S, S], [0, S]].map((p, i) => [...p, { w: 0, id: -10 - i, main: true }]);
const LAND = {
  'an even slope': (x, y) => 0.2 * x + 0.12 * y,
  'a steep slope': (x, y) => 0.45 * y,
  'a curved valley side': (x, y) => 0.25 * y + 18 * Math.sin(x / 90),
  'a hilltop': (x, y) => 90 - Math.hypot(x - 240, y - 240) * 0.3,
};
const lay = (h, seed) => layStreets(cell(), 'terraces', rng(seed), (role, t) => sideStreet('japanese', role, t), 1,
  { hill: { h, grad: (x, y) => [(h(x + 8, y) - h(x - 8, y)) / 16, (h(x, y + 8) - h(x, y - 8)) / 16] } });

for (const [name, h] of Object.entries(LAND)) test(`${name}: level streets along it, stairways up it`, () => {
  for (let q = 1; q < 6; q++) {
    const L = lay(h, q * 31), level = [], stairs = [];
    assert.ok(Math.abs(L.blocks.reduce((t, K) => t + area(K), 0) - S * S) < S * S * 0.01, 'the blocks fill the cell');
    for (const K of L.blocks) K.forEach((v, i) => {
      const w = K[(i + 1) % K.length], l = Math.hypot(w[0] - v[0], w[1] - v[1]); if (!(v[2].w > 0) || l < 6) return;
      assert.ok(v[2].sec && v[2].ref, 'a street knows its cross-section and direction'); (v[2].sec.steps ? stairs : level).push([Math.abs(h(w[0], w[1]) - h(v[0], v[1])) / l, l]);
    });
    const most = name === 'a hilltop' ? 0.22 : 0.06;      // rings round a hilltop need a road over it to be reached
    const mean = A => A.reduce((t, a) => t + a[0] * a[1], 0) / A.reduce((t, a) => t + a[1], 0);
    assert.ok(level.length > 6 && stairs.length > 2, `${level.length} streets, ${stairs.length} stairs`);
    assert.ok(mean(level) < most, `streets rise ${mean(level).toFixed(3)}`); assert.ok(mean(stairs) > 0.1, `stairs rise ${mean(stairs).toFixed(3)}`);
  }
});
test('the same land gives the same streets', () => { const h = LAND['a steep slope']; assert.deepEqual(lay(h, 5).blocks.map(area), lay(h, 5).blocks.map(area)); });
test('a stairway is for walkers and says so', () => {
  for (const t of [0, 0.5, 0.9]) { const s = sideStreet('german', 'steps', t); assert.ok(s.steps && s.car * 2 >= 3 && !s.A.some(b => b.t === 'lane')); assert.match(describeStreet(s).flat().join(' '), /steps/); }
});
