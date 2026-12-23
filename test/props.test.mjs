// The props catalogue is hand-written data: check that every item can be built and every scene names items that exist.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PROPS, PROP_LIST, partBox, propColour, propVariant } from '../public/js/world/index.js';
import { SETS } from '../public/js/world/catalog/props.js';
import { CLIMATE, EXTRAS, GRAVES, GROUP_SCENE, HOUSE_SCENE, KERB_CARS, PLACE_SCENE, SCENES, STREET, STREET_TREES, TYPE_SCENE } from '../public/js/world/catalog/scenes.js';

test('every prop has sound parts, colours and measures', () => {
  for (const it of PROP_LIST) {
    assert.ok(/^[oewn]$/.test(it.where) && it.sets.every(s => SETS[s]), it.key);
    assert.ok(it.h > 0 && it.h < 13 && it.rx < 7 && it.rz < 7, `${it.key} is an odd size`);
    assert.ok(it.parts.some(p => partBox(p)[1] < 0.25), `${it.key} floats`);
    for (const h of [1, 0x9e3779b9, 0xffffffff]) for (const p of it.parts) {
      assert.ok(partBox(p).every(Number.isFinite), `${it.key}: a part is not a number`);
      assert.match(propColour(p.m, propVariant(it, h).cols) || '', /^#[0-9a-f]{6}$/, `${it.key}: colour ${p.m}`);
    }
    for (const [i, m] of ['A', 'B', 'C'].entries()) assert.equal(it.parts.some(p => p.m === m), i < it.sets.length, `${it.key}: palette ${m}`);
  }
});
test('scenes, streets and tables only name props and scenes that exist', () => {
  const names = [...Object.values(SCENES).flat().flatMap(s => s.items.map(i => i[0])), ...Object.values(EXTRAS).flat().map(e => e[0]), ...GRAVES, ...Object.keys(CLIMATE), ...[...Object.values(STREET), ...Object.values(STREET_TREES), KERB_CARS].flat().map(e => e[0])];
  for (const k of names) assert.ok(PROPS[k], `no prop "${k}"`);
  for (const s of Object.values(SCENES).flat()) assert.ok(s.w > 0 && s.per > 0 && s.items.every(([, p, n]) => p > 0 && p <= 1 && n > 0), s.key);
  for (const l of [...Object.values(TYPE_SCENE), ...Object.values(GROUP_SCENE), ...Object.values(HOUSE_SCENE), ...Object.values(PLACE_SCENE)]) assert.ok(SCENES[l], `no scenes "${l}"`);
});
