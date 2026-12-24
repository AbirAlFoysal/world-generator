// Every kind of stadium, on small, normal and large plots: a sound plan, nothing on top of anything else, and ways in that work.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ROW, STADIUMS, STADIUM_KEYS, THINGS, layoutStadium } from '../public/js/world/index.js';
import { MB } from '../public/js/street3d/gl/mesh-builder.js';
import { createLandmarks } from '../public/js/street3d/landmarks.js';

const SIZES = [[334, 267], [420, 400], [600, 570], [697, 651]], plans = [];
for (const kind of STADIUM_KEYS) for (const [w, d] of SIZES) for (let s = 0; s < 6; s++) { const o = { seed: 101 + s * 7919 + w, pop: [2e5, 1e6, 8e6][s % 3], kind }, P = layoutStadium([0, 0, w, d], o); if (P) plans.push([`${kind} ${w}x${d} seed ${o.seed}`, P, w, d, o]); }
const hit = (a, b, m = 0) => a[0] < b[2] - m && a[2] > b[0] + m && a[1] < b[3] - m && a[3] > b[1] + m;

test('every kind has a plan on a normal plot, and the same plan each time', () => {
  for (const k of STADIUM_KEYS) assert.ok(plans.some(([, P, w]) => P.kind === k && w === 600), k);
  for (const [n, P, w, d, o] of plans.filter((_, i) => i % 5 === 0)) assert.deepEqual(layoutStadium([0, 0, w, d], o), P, n);
});
test('fields have markings and known things, stands have seats, the public has gates', () => {
  for (const [n, P] of plans) {
    assert.ok(P.field.marks.length > 3 && P.field.things.every(t => THINGS[t[0]]), n); assert.ok(P.seats > 500, `${n}: ${P.seats} seats`);
    assert.equal(P.seats, P.segs.reduce((a, g) => a + g.seats, 0), n); assert.ok(P.gates.filter(g => g.kind === 'ped').length >= 2, `${n}: gates`);
    assert.ok(P.label === STADIUMS[P.kind].label && P.buildings.length > 1, n);
  }
});
test('nothing stands on anything else, and all of it is inside the plot', () => {
  for (const [n, P, w, d] of plans) {
    const ring = P.segs.flatMap(g => [0, 1].map(e => [P.cx + (e ? g.x1 : g.x0) + (e ? g.nx1 : g.nx0) * (P.dr + P.road), P.cy + (e ? g.y1 : g.y0) + (e ? g.ny1 : g.ny0) * (P.dr + P.road)]));
    for (const [x, y] of ring) assert.ok(x > -0.5 && y > -0.5 && x < w + 0.5 && y < d + 0.5, `${n}: ring road outside the plot`);
    const inRing = (x, y) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) if ((ring[i][1] > y) !== (ring[j][1] > y) && x < (ring[j][0] - ring[i][0]) * (y - ring[i][1]) / (ring[j][1] - ring[i][1]) + ring[i][0]) c = !c; return c; };
    const all = [...P.buildings.map(r => ['building', r]), ...P.lots.map(r => ['car park', r]), ...P.pitches.map(r => ['pitch', r]), ...P.courts.map(r => ['court', r])];
    const roads = P.roads.map(([x0, y0, x1, y1, t]) => [Math.min(x0, x1) - (x0 === x1 ? t / 2 : 0), Math.min(y0, y1) - (y0 === y1 ? t / 2 : 0), Math.max(x0, x1) + (x0 === x1 ? t / 2 : 0), Math.max(y0, y1) + (y0 === y1 ? t / 2 : 0)]);
    all.forEach(([k, r], i) => {
      assert.ok(r[0] >= 0 && r[1] >= 0 && r[2] <= w && r[3] <= d && r[2] > r[0] && r[3] > r[1], `${n}: ${k} outside the plot`);
      for (const [k2, q] of all.slice(i + 1)) assert.ok(!hit(r, q, 0.05), `${n}: ${k} on ${k2}`);
      for (const q of roads) assert.ok(!hit(r, q, 0.05), `${n}: ${k} on a road`);
      if (k !== 'building') for (const [x, y] of [[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]], [(r[0] + r[2]) / 2, r[1]], [(r[0] + r[2]) / 2, r[3]]]) assert.ok(!inRing(x, y), `${n}: ${k} on the ring road`);
    });
  }
});

// the 3D stadium on ground that slopes, with the collision rules of the viewer
function build(P, w, d, slope) {
  const f = { ox: 0, oy: 0, cx: 0, cy: 0, ux: 1, uy: 0 }, top = (x, y) => 5 + slope * (y - d / 2), out = { obj: new MB(1 << 14), flat: new MB(1 << 14), blds: [], surf: [] };
  const world = { frame: () => f, rigid: (_, u, v, o) => { o[0] = u; o[1] = v; return o; }, stadiumPlan: () => P, blockName: () => 'Test Stadium' };
  createLandmarks({ world, meshH: top, nodeH: top, drape() {}, box() {}, building() {}, tree() {}, convexParts: x => [x], lamps: { post() {}, row() {} } }).blockGrounds(out, 0, 0, {}, { type: 'stadium', B: [0, 0, w, d], seed: 1 }, { flat: true, top });
  const ground = (x, y) => { const g = top(x, y), S = out.surf; let h = g; for (let k = 0; k < S.length; k += 4) if (Math.hypot(S[k] - x, S[k + 1] - y) < Math.abs(S[k + 2]) && S[k + 3] > g - 0.2 && (S[k + 2] < 0 || S[k + 3] < g + 8)) h = Math.max(h, S[k + 3]); return h; };
  const blocked = (x, y, up, m) => { const h = ground(x, y) + up; return out.blds.find(b => { const dx = x - b.x, dy = y - b.y; return h < b.y1 && h > b.y0 - 3 && Math.abs(dx * b.ux + dy * b.uy) < b.ha + m && Math.abs(-dx * b.uy + dy * b.ux) < b.hc + m; }); };
  return { out, ground, blocked };
}
for (const slope of [0, 0.012]) test(`you can walk in at every gate and drive in at the vehicle entrance (ground ${slope ? 'sloping' : 'level'})`, () => {
  let cars = 0;
  for (const [n, P, w, d] of plans.filter((_, i) => i % 4 === (slope ? 1 : 0))) {
    const G = build(P, w, d, slope); for (const m of [G.out.obj, G.out.flat]) for (let i = 0; i < m.n; i++) if (!Number.isFinite(m.f[i * 8] + m.f[i * 8 + 1] + m.f[i * 8 + 2])) assert.fail(`${n}: a corner is not a number`);
    for (const g of P.segs) {
      if (!g.way || g.way.kind === 'players') continue; const car = g.way.kind === 'car'; if (car) cars++;
      const at = q => [P.cx + (g.x0 + g.x1) / 2 + (g.nx0 + g.nx1) / 2 * q, P.cy + (g.y0 + g.y1) / 2 + (g.ny0 + g.ny1) / 2 * q]; let last = null;
      for (let q = P.dr + P.road / 2; q > -2.5; q -= 0.5) {
        const [x, y] = at(q), h = G.ground(x, y), b = G.blocked(x, y, car ? 1 : 0.7, car ? 1.2 : 0.4);
        assert.ok(!b, `${n}: ${g.way.name} is blocked ${q.toFixed(1)} m from the field by ${b && b.label}`);
        if (last !== null) assert.ok(Math.abs(h - last) < 0.75, `${n}: a step of ${(h - last).toFixed(2)} m in ${g.way.name}`); last = h;
      }
      if (car) assert.ok(g.way.w >= 6 && g.way.h >= 3.5, `${n}: vehicle entrance ${g.way.w} x ${g.way.h} m`);
    }
  }
  assert.ok(cars > 5, `${cars} vehicle entrances tried`); assert.ok(ROW > 0);
});
