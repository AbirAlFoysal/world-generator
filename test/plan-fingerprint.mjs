// Determinism fingerprint of the floor-plan generator: plans for a sample of city, farm and village buildings.
import { createHash } from 'node:crypto';
import { canon } from './fingerprint.mjs';

const H = v => createHash('sha1').update(canon(v)).digest('hex').slice(0, 16);

// world: a World instance; SP: the SeedPlan API
export function planFingerprint(world, SP, { maxBuildings = 160 } = {}) {
  const out = [], seenUse = new Map();
  const cities = [...world.cities].sort((a, b) => b.pop - a.pop).slice(0, 6);
  let n = 0;
  for (const c of cities) {
    const R = Math.min(4, world.cellRange(c));
    for (let j = -R; j <= R && n < maxBuildings; j++) for (let i = -R; i <= R && n < maxBuildings; i++) {
      const cl = world.cell(c, i, j); if (!cl) continue;
      for (const blk of world.blocks(c, cl)) {
        world.buildings(c, blk).forEach((bl, idx) => {
          const use = bl[5], k = seenUse.get(use) || 0;
          if (k >= 3 || n >= maxBuildings) return;      // up to 3 buildings of every use
          seenUse.set(use, k + 1); n++;
          const fp = world.floorPlan(c, blk, idx);
          fp.forEach((e, fi) => {
            if (e.lvl === '⇅' || fi > 6) return;
            const S = SP.specFor(world, c, blk, idx, e), P = SP.make(S), g = SP.svg(P);
            out.push(S.use, S.lvl, H(P.rooms), H(P.items), H(g.html), H(SP.summary(P)), H(SP.describe(P, g.hov && g.hov[0])));
          });
          out.push(SP.transport(SP.specFor(world, c, blk, idx, fp.find(e => e.lvl !== '⇅'))));
        });
      }
    }
  }
  // farm and village buildings
  let farms = 0;
  for (let k = 0; k < 400 && farms < 25; k++) for (const f of world.farmsteads(200 + k * 13, 400 + k * 7)) {
    if (farms >= 25) break; farms++;
    for (const b of world.farmLayout(f).B) for (let q = 0; q <= b[4]; q++) { const P = SP.make(SP.specForPlace(world, b, f, q)); out.push(b[5], q, H(P.rooms), H(P.items), H(SP.svg(P).html)); }
  }
  for (const p of world.places.slice(0, 40)) for (const b of world.placeLayout(p).B || []) {
    if (typeof b[4] !== 'number') continue;
    for (let q = 0; q <= Math.min(b[4], 3); q++) { const P = SP.make(SP.specForPlace(world, b, p, q)); out.push(b[5], q, H(P.rooms), H(P.items), H(SP.svg(P).html)); }
  }
  return { count: out.length, hash: H(out) };
}
