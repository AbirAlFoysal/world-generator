// The props catalogue is hand-written data: check that every item can be built and every scene names items that exist.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PROPS, PROP_LIST, VARIANTS, partBox, propColour, propVariant } from '../public/js/world/index.js';
import { SETS } from '../public/js/world/catalog/props.js';
import { GATHERINGS } from '../public/js/world/catalog/gatherings.js';
import { CLIMATE, EXTRAS, GRAVES, GROUP_SCENE, HOUSE_SCENE, KERB_CARS, PLACE_SCENE, SCENES, STREET, STREET_TREES, TYPE_SCENE } from '../public/js/world/catalog/scenes.js';

test('every prop has sound parts, colours and measures', () => {
  for (const it of PROP_LIST) {
    assert.ok(/^[oewnf]$/.test(it.where) && it.sets.every(s => SETS[s]), it.key);
    assert.ok(it.h > 0 && it.h < 13 && it.rx < 7 && it.rz < 7, `${it.key} is an odd size`);
    for (const s of it.shapes) assert.ok(s.parts.some(p => partBox(p)[1] < 0.25), `${it.key} ${s.name} floats`);
    for (let h = 0; h < it.shapes.length * 3; h++) for (const p of propVariant(it, h).parts) {
      assert.ok(partBox(p).every(Number.isFinite), `${it.key}: a part is not a number`);
      assert.match(propColour(p.m, propVariant(it, h).cols) || '', /^#[0-9a-f]{6}$/, `${it.key}: colour ${p.m}`);
    }
    for (const [i, m] of ['A', 'B', 'C'].entries()) assert.equal(it.shapes.some(s => s.parts.some(p => p.m === m)), i < it.sets.length, `${it.key}: palette ${m}`);
  }
});
test('scenes, streets and tables only name props and scenes that exist', () => {
  const names = [...Object.values(SCENES).flat().flatMap(s => s.items.map(i => i[0])), ...Object.values(EXTRAS).flat().map(e => e[0]), ...GRAVES, ...Object.keys(CLIMATE), ...[...Object.values(STREET), ...Object.values(STREET_TREES), KERB_CARS].flat().map(e => e[0])];
  for (const k of names) assert.ok(PROPS[k], `no prop "${k}"`);
  for (const s of Object.values(SCENES).flat()) assert.ok(s.w > 0 && s.per > 0 && s.items.every(([, p, n]) => p > 0 && p <= 1 && n > 0), s.key);
  for (const l of [...Object.values(TYPE_SCENE), ...Object.values(GROUP_SCENE), ...Object.values(HOUSE_SCENE), ...Object.values(PLACE_SCENE)]) assert.ok(SCENES[l], `no scenes "${l}"`);
});
test('a variant id says all there is to see of a prop', () => {
  for (const it of PROP_LIST) for (const h of [0, 417, 999]) {
    const a = propVariant(it, h), b = propVariant(it, h + VARIANTS * 4321);
    assert.deepEqual(a, b); assert.equal(a.id, `${it.key}-${String(h).padStart(3, '0')}`);
  }
});
test('gatherings only name props that exist, and keep to their ground', () => {
  const words = new Set('shore river road land grass forest jungle taiga desert savanna tundra rock snow farm'.split(' ')), clim = new Set('hot warm mild cool cold dry wet near far'.split(' '));
  assert.equal(new Set(GATHERINGS.map(g => g.key)).size, GATHERINGS.length);
  for (const g of GATHERINGS) {
    assert.ok(g.w > 0 && g.r > 3 && g.r < 60 && g.where.every(w => words.has(w)) && g.clim.every(c => clim.has(c)), g.key);
    for (const o of g.items) { assert.ok(PROPS[o.key], `${g.key}: no prop "${o.key}"`); assert.ok([o.a, o.b, o.n0, o.n1, o.p].every(Number.isFinite) && o.p <= 1 && Math.hypot(o.mode === 'a' ? 0 : o.a, o.b) <= g.r * 1.15, `${g.key}: ${o.key} is out of bounds`); }
  }
});
