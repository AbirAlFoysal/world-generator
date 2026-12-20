// Golden tests: the generators must produce exactly the same worlds and floor plans as when test/golden.json was recorded.
// Run: npm test   ·   After an intentional generation change: npm run golden:update (and bump World.NETV if roads/rails changed).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { SeedWorld } from '../public/js/world/index.js';
import { SeedPlan } from '../public/js/plan/index.js';
import { fingerprint } from './fingerprint.mjs';
import { planFingerprint } from './plan-fingerprint.mjs';

const file = new URL('./golden.json', import.meta.url);
const golden = JSON.parse(readFileSync(file, 'utf8'));
const update = process.env.UPDATE_GOLDEN === '1';

for (const seed of Object.keys(golden.worlds)) {
  test(`world "${seed}" matches its golden fingerprint`, () => {
    const got = fingerprint(SeedWorld, seed);
    if (update) golden.worlds[seed] = got; else assert.deepEqual(got, golden.worlds[seed]);
  });
}
for (const seed of Object.keys(golden.plans)) {
  test(`floor plans of world "${seed}" match their golden fingerprint`, () => {
    const got = planFingerprint(new SeedWorld.World(seed), SeedPlan);
    if (update) golden.plans[seed] = got; else assert.deepEqual(got, golden.plans[seed]);
  });
}
test.after(() => { if (update) writeFileSync(file, JSON.stringify(golden, null, 2) + '\n'); });
