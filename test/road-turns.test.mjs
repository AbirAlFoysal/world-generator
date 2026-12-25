// Travelling: highways as wide as their traffic needs, places to turn round on every divided road, and marketplaces and car parks that stay rare.
import assert from 'node:assert/strict';
import test from 'node:test';
import { createChunkBuilder } from '../public/js/street3d/chunk-builder.js';
import { overAt } from '../public/js/street3d/turnarounds.js';
import { STANDARDS, TURNS, World, countryRoad, layTurnaround, turnKind } from '../public/js/world/index.js';

const w = new World('atlas');
const divided = cls => w.roads.filter(r => r.cls === cls && w.roadTurnCount(r) > 2);
const sample = (L, n) => L.filter((_, i) => i % Math.ceil(L.length / n) === 0);

test('lanes follow traffic: 8 to 12 between big cities, never fewer for more people', () => {
  for (const s of Object.keys(STANDARDS)) for (const h of [0, 0.3, 0.6, 0.9]) {
    let last = 0; for (const pop of [5e4, 1.5e5, 3e5, 7e5, 2e6, 5e6]) { const n = countryRoad(s, 0, pop, h).n[0]; assert.ok(n >= last, `${s} ${pop}`); last = n; }
    assert.equal(last, 6); assert.ok(countryRoad(s, 0, 7e5, h).n[0] >= 4);
  }
  const n = w.roads.filter(r => r.cls === 0).map(r => w.roadSection(r).n[0] * 2);
  for (const k of [4, 6, 8, 10, 12]) assert.ok(n.includes(k), `a motorway with ${k} lanes`);
  assert.ok(n.filter(k => k >= 6).length > n.length / 2, 'most motorways have six lanes or more');
});
test('only divided roads have turning places, motorways never a gap in the divider', () => {
  for (const r of w.roads) { const s = w.roadSection(r), k = turnKind(s); assert.equal(!!k, s.med > 0); if (r.cls === 0) assert.equal(k, 'turnaround'); }
});
test('slip roads climb gently, start at the road and end at the roundabout', () => {
  for (const hw of [11, 20, 28.5]) {
    const T = layTurnaround(hw); assert.equal(T.ramps.length, 4);
    for (const R of T.ramps) {
      assert.equal(R[0][2], 0); assert.equal(R.at(-1)[2], 1); assert.ok(Math.abs(Math.abs(R[0][1]) - hw - 0.5) < 0.01); assert.ok(Math.hypot(R.at(-1)[0], Math.abs(R.at(-1)[1]) - T.X) < 15);
      for (let k = 1; k < R.length; k++) assert.ok((R[k][2] - R[k - 1][2]) * 6.8 / Math.hypot(R[k][0] - R[k - 1][0], R[k][1] - R[k - 1][1]) < 0.09, 'no steeper than 9 %');
    }
  }
});
test('a driver soon finds a place to turn round, on level open ground', () => {
  for (const [cls, n, share] of [[0, 8, 0.6], [1, 14, 0.85]]) {
    let all = 0, got = 0;
    for (const r of sample(divided(cls), n)) {
      let last = -1e9; const N = Math.min(12, w.roadTurnCount(r));
      for (let k = 0; k < N; k++) {
        all++; const t = w.roadTurn(r, k); if (!t) continue; got++;
        assert.ok(t.m - last > TURNS[t.kind].len * 2, 'they do not overlap'); last = t.m;
        assert.ok(!w.cityAt(t.x, t.y) && w.elev(t.x, t.y, 12) > 0 && w.railDist(t.x, t.y) > t.hw);
        assert.ok(w.turnsInRect(t.x - 50, t.y - 50, t.x + 50, t.y + 50).includes(t), 'found by place'); assert.ok(w.turnCovers(t, t.x, t.y));
        const e = w.roadEvent(r, Math.floor(t.m / 1000)); if (e) assert.ok(Math.hypot(e.mx - t.x, e.my - t.y) > (e.s1 - e.s0) / 2, 'nothing happens in it');
      }
    }
    assert.ok(got / all > share, `class ${cls}: ${got} of ${all}`);
  }
});
test('in 3D a car climbs over the bridge to the other side, and one on the motorway passes below', () => {
  let t = null; for (const r of divided(0)) { for (let k = 0; k < 4 && !t; k++) t = w.roadTurn(r, k); if (t) break; }
  const b = createChunkBuilder(w, null), over = []; let quads = 0;
  for (let j = Math.floor((t.y - 330) / 512); j <= Math.floor((t.y + 330) / 512); j++) for (let i = Math.floor((t.x - 330) / 512); i <= Math.floor((t.x + 330) / 512); i++) { const g = b.buildChunk(i, j, 8); let r; do r = g.next(); while (!r.done); over.push(...r.value.over); quads += r.value.obj.n; }
  assert.ok(quads > 0 && over.length && over.every(Number.isFinite));
  // up the slip road of one side, round, over the bridge, round and down on the other side, two metres at a time
  const { X, ramps, deck } = t.shape, way = [...ramps[0], [0, X - 13, 1], ...deck.slice().reverse(), [0, 13 - X, 1], ...ramps[2].slice().reverse()].map(([s, x]) => t.at(s, x));
  let h = b.meshH(way[0][0], way[0][1], 8) + 0.36, top = -1e9; const start = h;
  for (let k = 0; k + 1 < way.length; k++) { const l = Math.hypot(way[k + 1][0] - way[k][0], way[k + 1][1] - way[k][1]), n = Math.max(1, Math.ceil(l / 2)); for (let q = 0; q < n; q++) { const x = way[k][0] + (way[k + 1][0] - way[k][0]) * q / n, y = way[k][1] + (way[k + 1][1] - way[k][1]) * q / n, o = Math.max(overAt(over, x, y, h), b.meshH(x, y, 8)); assert.ok(Math.abs(o - h) < 1, `a step of ${(o - h).toFixed(2)} m at point ${k}`); h = o; top = Math.max(top, h); } }
  assert.ok(top - start > 5, `${(top - start).toFixed(1)} m up`); assert.ok(h < top - 4, 'down again');
  for (let s = -40; s <= 40; s += 2) for (const x of [-t.hw + 5, t.hw - 5]) { const p = t.at(s, x), g = b.meshH(p[0], p[1], 8) + 0.35; assert.ok(overAt(over, p[0], p[1], g) < g + 1, 'nothing lifts the traffic below'); }
});
test('marketplaces and whole blocks of parking are rare', () => {
  const towns = sample(w.cities, 60); let market = 0, parking = 0, blocks = 0;
  for (const c of towns) { let m = 0, p = 0; for (let i = -1; i < 1; i++) for (let j = -1; j < 1; j++) { const cl = w.cell(c, i, j); if (cl) for (const b of w.blocks(c, cl)) { blocks++; if (b.type === 'market') m++; if (b.type === 'parking') p++; } } market += m > 0; parking += p > 0; }
  assert.ok(blocks > 1000); assert.ok(market > 0 && market < towns.length * 0.5, `${market} of ${towns.length} town centres have a market`); assert.ok(parking <= towns.length * 0.1, `${parking} have a car park`);
});
