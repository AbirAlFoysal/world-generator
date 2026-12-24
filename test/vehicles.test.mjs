// Vehicles, chargers and pumps stand where they make sense: in marked bays, never thrown down alone; and every station has a sound plan.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AUTO, LOOSE_OK, NEVER_ALONE, PROPS, ROWS, layoutAuto, placeAuto, rng } from '../public/js/world/index.js';
import { EXTRAS, SCENES } from '../public/js/world/catalog/scenes.js';
import { PLOT_ROWS, TYPE_ROWS } from '../public/js/world/catalog/vehicles.js';

test('no scene throws down a car, a charger or a pump on its own', () => {
  for (const [name, list] of Object.entries(SCENES)) if (!LOOSE_OK.test(name)) for (const s of list) for (const [k] of s.items) assert.ok(!NEVER_ALONE.includes(k), `${name}/${s.key}: ${k}`);
  for (const [t, L] of Object.entries(EXTRAS)) for (const [k] of L) assert.ok(!NEVER_ALONE.includes(k), `${t}: ${k}`);
});
test('rows and their tables name props and rows that exist', () => {
  for (const r of Object.values(ROWS)) { for (const k of [r.bay, r.head, r.sign, ...r.cars]) assert.ok(k === null || PROPS[k], `${r.key}: ${k}`); assert.ok(r.n0 >= 1 && r.n1 >= r.n0 && r.full > 0 && r.full <= 1, r.key); }
  for (const T of [TYPE_ROWS, PLOT_ROWS]) for (const [t, L] of Object.entries(T)) for (const [k, p] of L) assert.ok(ROWS[k] && p > 0 && p <= 1, `${t}: ${k}`);
});
test('stations and showrooms: complete, inside their plot, nothing on top of anything else', () => {
  let made = 0;
  for (const kind of Object.keys(AUTO)) for (const [W, D] of [[24, 22], [28, 25], [34, 28], [45, 33], [62, 40], [90, 60], [200, 60], [40, 160]]) for (let s = 1; s < 25; s++) {
    const P = layoutAuto(kind, W, D, rng(s * 7919 + W)), n = `${kind} ${W}x${D} #${s}`; if (!P) { assert.ok(W < 30 || D < 28, `${n}: no plan`); continue; } made++;
    const inside = r => r[0] >= -P.W / 2 - 0.01 && r[2] <= P.W / 2 + 0.01 && r[1] >= -0.01 && r[3] <= P.D + 0.01, count = re => P.props.filter(q => re.test(q[0])).length, box = ([k, u, v, t]) => { const it = PROPS[k], c = Math.abs(Math.cos(t)), q = Math.abs(Math.sin(t)), a = it.rx * c + it.rz * q, b = it.rx * q + it.rz * c; return [u - a, v - b, u + a, v + b]; };
    for (const q of P.props) assert.ok(PROPS[q[0]], `${n}: ${q[0]}`);
    for (const b of [...P.buildings, ...P.bays, ...P.canopies.map(c => c.r)]) assert.ok(inside(b) && b[2] > b[0] && b[3] > b[1], `${n}: outside ${b.map(Number).map(x => x.toFixed && x.toFixed(1))}`);
    if (kind === 'fuel') assert.ok(count(/^fuelpump$/) >= 1 && P.canopies.length, n); if (kind === 'evhub') assert.ok(count(/^evrapid$/) >= 4, n); if (kind === 'cardealer') assert.ok(count(/^car|displaycar/) >= 3, n);
    const B = P.props.map(q => [q[0], box(q)]), cut = (a, b, m) => a[0] < b[2] - m && a[2] > b[0] + m && a[1] < b[3] - m && a[3] > b[1] + m;
    B.forEach(([k, a], i) => { for (const b of P.buildings) assert.ok(!cut(a, b, 0.05), `${n}: ${k} in a building`); for (const [k2, b] of B.slice(i + 1)) assert.ok(!cut(a, b, 0.12), `${n}: ${k} in ${k2}`); });
    for (const [k, a] of B) if (/^ev(charger|rapid)$/.test(k)) assert.ok(P.bays.some(b => b[4] === 'ev' && Math.hypot((b[0] + b[2]) / 2 - (a[0] + a[2]) / 2, (b[1] + b[3]) / 2 - (a[1] + a[3]) / 2) < 4), `${n}: a charger without a bay`);
    for (const f of [0, 1, 2, 3]) { const A = placeAuto(P, 50, 80, f, ['#fff', '#000']), q = A.site; assert.ok(Math.abs((q[2] - q[0]) * (q[3] - q[1]) - P.W * P.D) < 0.01 && Math.abs([q[1] - 80, q[2] - 50, q[3] - 80, q[0] - 50][f]) < 0.01, `${n}: front ${f}`); }
  }
  assert.ok(made > 300, `${made} plans`);
});
