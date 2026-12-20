// Plan input (spec) for a city building or a countryside building, and the lifts/stairs summary.

import { SeedWorld } from '../world/index.js';
import { hs } from './core.js';
import { make } from './make.js';
import { vt } from './layout/circulation.js';

// plan input for a storey of a city building / a countryside building
export function specFor(world, c, blk, idx, e) {
  const SW = SeedWorld, bl = world.buildings(c, blk)[idx], F = bl[6], area = (bl[2] - bl[0]) * (bl[3] - bl[1]);
  const f = world.frame(c, blk), fp = world.floorPlan(c, blk, idx);
  let topH = 0, bas = 0;
  for (const x of fp) { if (x.q < 0) bas++; else if (x.q >= 0 && x.q < F - 1 && x.h) topH += x.h; }
  return {
    bas, topH,
    W: bl[2] - bl[0], D: bl[3] - bl[1], F, q: e.q, lvl: e.lvl, kind: e.kind, e, use: SW.USES[bl[5]], grp: SW.USE_GRP[bl[5]] || 'Commerce',
    name: world.buildingKind(blk, bl).name, seed: hs(blk.seed, idx, 0xb1d), T: world.temp(f.ox, f.oy, 0.05), H: e.h || 3,
    lifts: Math.max(1, Math.ceil(F * area / 9000)), retail: bl[9],
  };
}
export function specForPlace(world, b, owner, q, T) {
  const F = b[4];
  let topH = 0; for (let k = 0; k < F - 1; k++) topH += world.placeStoreyH(b[5], k, F);
  return { topH, bas: 0, W: b[2] - b[0], D: b[3] - b[1], F, q, lvl: q === F ? 'Roof' : q === 0 ? 'G' : String(q), kind: null, e: {}, use: b[5], grp: 'Commerce', name: b[5], seed: hs(owner.seed || 7, Math.round(b[0] * 10), Math.round(b[1] * 10)), T, H: q === F ? 0 : world.placeStoreyH(b[5], q, F), lifts: 0, place: true };
}
// the building's lifts & stairs in words (the same policy the plans use)
// counted from a typical floor's plan, so the text always matches what the plans show
export function transport(S) {
  const V = vt({ S });
  if (V.house || V.farm) return null;
  const P = make(Object.assign({}, S, { _vt: undefined }));
  const lifts = P.rooms.filter(r => r.t === 'lift').map(r => r.lk).concat(P.items.filter(it => it.k === 'lift' && it.R.t !== 'lift').map(() => 'pass'));
  const stairs = P.rooms.filter(r => r.t === 'stair').reduce((a, r) => a + (r.scissor ? 2 : 1), 0) + P.items.filter(it => it.k === 'stair' && it.R.t !== 'stair').length;
  const parts = [];
  if (lifts.length) {
    const kinds = [];
    if (lifts.includes('fire')) kinds.push('1 firefighting');
    if (lifts.includes('bed')) kinds.push('1 bed lift');
    if (lifts.includes('goods')) kinds.push('1 goods / service');
    parts.push(`${lifts.length} lift${lifts.length > 1 ? 's' : ''}${kinds.length ? ' (' + kinds.join(', ') + ')' : ''}`);
  } else if (V.levels >= 2) parts.push(V.res ? 'no lift (walk-up up to 3 storeys)' : 'no lift');
  parts.push(`${Math.max(1, stairs)} escape stair${stairs > 1 ? 's' : ''}${P.rooms.some(r => r.scissor) ? ' (scissor stair)' : ''}`);
  if (V.wet) parts.push('wet riser'); else if (V.dry) parts.push('dry riser');
  parts.push(`top floor ${Math.round(V.topH)} m up`);
  return parts.join(', ');
}

