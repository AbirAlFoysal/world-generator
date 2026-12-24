// Things stand together the way they do in life: rows are straight and even, seats face the open ground, hedges keep to real edges, and a set looks like a set.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EACH_ITS_OWN, MANNERS, ORDER, PROPS, PROP_LIST, World, rng } from '../public/js/world/index.js';
import { SCENES } from '../public/js/world/catalog/scenes.js';

const taste = { city: 7, country: 3, like: () => 1, grows: () => true }, F = { ox: 0, oy: 0, cx: 0, cy: 0, ux: 1, uy: 0 };
const bed = seed => World.prototype._propBed.call(Object.assign(Object.create(World.prototype), {}), F, taste, seed, 4000, null);
const RECT = [0, 0, 40, 34];
const box = p => { const it = PROP_LIST[p[0]], c = Math.abs(p[3]), s = Math.abs(p[4]), a = (it.rx * c + it.rz * s) * p[5], b = (it.rx * s + it.rz * c) * p[5]; return [p[1] - a, p[2] - b, p[1] + a, p[2] + b]; };

test('every manner names things that exist and says how to order them', () => {
  for (const [k, M] of Object.entries(MANNERS)) { assert.ok(PROPS[k], k); assert.ok(M.how in ORDER, `${k}: ${M.how}`); assert.ok(M.n0 >= 1 && M.n1 >= M.n0 && M.gap >= 0, k); if (M.mate) assert.ok(PROPS[M.mate], `${k}: ${M.mate}`); }
});
test('rows are straight, evenly spaced, turned the same way and of one kind', () => {
  let rows = 0;
  for (const [k, M] of Object.entries(MANNERS)) if (/^(border|line|edge|side|row|wall)$/.test(M.how)) for (let s = 1; s < 9; s++) {
    const b = bed(s), o = { look: EACH_ITS_OWN.test(k) || PROPS[k].natural ? undefined : 41, walls: [[14, 12, 26, 22]] }; b.G.add(14, 12, 26, 22, true); b.group(PROPS[k], M, RECT, RECT, rng(s * 31), o);
    const L = b.out.filter(p => p[0] === PROPS[k].id); if (!L.length) continue; rows++; assert.ok(L.length >= Math.min(2, M.n0), `${k}: ${L.length}`);
    const [a, c] = [L[0], L[1]]; if (!c) continue; const du = c[1] - a[1], dv = c[2] - a[2];
    L.forEach((p, i) => { assert.ok(Math.hypot(p[1] - a[1] - du * i, p[2] - a[2] - dv * i) < 1e-6, `${k}: out of line`); assert.ok(p[3] === a[3] && p[4] === a[4], `${k}: turned`); if (o.look) assert.equal(p[6], 41); });
  }
  assert.ok(rows > 300, `${rows} rows`);
});
test('benches and hedges at an edge face into the ground, and hedges need a real edge', () => {
  for (let s = 1; s < 40; s++) for (const k of ['bench', 'hedgeblock']) {
    const b = bed(s); b.group(PROPS[k], MANNERS[k], RECT, RECT, rng(s), { look: 1 });
    for (const p of b.out.filter(q => q[0] === PROPS[k].id)) { const d = 1.5; assert.ok(p[1] - p[4] * d > 0 && p[1] - p[4] * d < 40 && p[2] + p[3] * d > 0 && p[2] + p[3] * d < 34, `${k} looks out of its ground`); }
    const c = bed(s); c.group(PROPS.hedgeblock, MANNERS.hedgeblock, RECT, RECT, rng(s), { border: [] }); assert.equal(c.out.length, 0, 'a hedge across the middle');
  }
});
test('whole scenes: everything on its ground, nothing on anything else, man-made things square to the plot', () => {
  let things = 0;
  for (const [name, list] of Object.entries(SCENES)) if (!name.startsWith('wild_') && name !== 'parkmid' && name !== 'roadside') for (const sc of list) for (let s = 1; s < 4; s++) {
    const b = bed(s); b.deal(sc, RECT, rng(s * 77), { walls: [] }); const B = b.out.map(p => [PROP_LIST[p[0]], box(p), p]); things += B.length;
    B.forEach(([it, a, p], i) => {
      assert.ok(a[0] > -0.01 && a[1] > -0.01 && a[2] < 40.01 && a[3] < 34.01, `${name}/${sc.key}: ${it.key} sticks out`);
      const loose = it.natural || (MANNERS[it.key] || {}).how === 'strewn' || Math.abs(p[3] * p[4]) > 1e-6; if (!it.natural && (MANNERS[it.key] || {}).how !== 'strewn' && !/benchlog/.test(it.key)) assert.ok(Math.abs(p[3] * p[4]) < 1e-6, `${name}/${sc.key}: ${it.key} stands askew`);
      if (!loose) for (const [t, c, q] of B.slice(i + 1)) if (!t.natural && Math.abs(q[3] * q[4]) < 1e-6) assert.ok(!(a[0] < c[2] - 0.05 && a[2] > c[0] + 0.05 && a[1] < c[3] - 0.05 && a[3] > c[1] + 0.05), `${name}/${sc.key}: ${it.key} in ${t.key}`);
    });
  }
  assert.ok(things > 3000, `${things} things`);
});
