// Draws the pictures of the tenant documents into node_modules/.cache/tenant-docs/pics, one JSON per group. Groups that are there are kept.
//   node tools/docs/pictures.mjs            everything that is missing
//   node tools/docs/pictures.mjs walls land only these, drawn again
import fs from 'node:fs';
import path from 'node:path';
import { GATHERINGS } from '../../public/js/world/catalog/gatherings.js';
import { GATES, LEAVES, VARIANTS } from '../../public/js/world/catalog/boundaries.js';
import { PROP_CATEGORIES, PROP_LIST } from '../../public/js/world/index.js';
import { launch, serve } from './chrome.mjs';
import { CACHE, openWorld } from './world.mjs';

export const PICS = path.join(CACHE, 'pics');
fs.mkdirSync(PICS, { recursive: true });
const only = process.argv.slice(2), file = n => path.join(PICS, n + '.json'), todo = n => only.length ? only.includes(n) : !fs.existsSync(file(n));
const save = (n, v) => { fs.writeFileSync(file(n), JSON.stringify(v)); console.log(`${n}: ${Object.keys(v).length} (${(fs.statSync(file(n)).size / 1e6).toFixed(1)} MB)`); };

// what needs no world: props by category, gatherings, walls, gates, trees, lamps
const loose = [
  ...PROP_CATEGORIES.map((c, k) => ['props-' + k, async p => { const o = {}; for (const it of PROP_LIST) if (it.cat === c) o[it.key] = await p.eval(`S.prop(${it.id},110,88)`); return o; }]),
  ['gatherings', async p => { const o = {}; for (let k = 0; k < GATHERINGS.length; k++) o[GATHERINGS[k].key] = await p.eval(`S.gathering(${k},330,220)`); return o; }],
  ['walls', async p => { const o = {}; for (let k = 0; k < VARIANTS.length; k++) o[VARIANTS[k].id] = await p.eval(`S.wall(${k},140,84)`); return o; }],
  ['gates', async p => { const o = { gate: {}, leaf: {} }; for (const k in GATES) o.gate[k] = await p.eval(`S.gate('${k}',210,126)`); for (const k in LEAVES) o.leaf[k] = await p.eval(`S.leaf('${k}',140,84)`); return o; }],
  ['trees', async p => { const o = { tree: {}, lamp: {}, species: await p.eval('S.species()') }; for (const k of ['oak', 'maple', 'birch', 'poplar', 'spruce', 'fir', 'pine', 'jungle', 'palm', 'acacia', 'willow', 'fruit', 'shrub']) o.tree[k] = await p.eval(`S.tree('${k}',6,110,130)`); for (const [k, h] of [['arm', 7], ['twin', 10], ['lantern', 4.2], ['flood', 18]]) o.lamp[k] = await p.eval(`S.lamp('${k}',${h},110,170)`); return o; }],
].filter(j => todo(j[0]));
const real = ['whole', 'land', 'rivers', 'cities', 'quarters', 'modes', 'blocks', 'homes', 'country', 'hinter', 'farms', 'roads', 'plans', 'facilities'].filter(todo);
if (!loose.length && !real.length) process.exit(0);

const s = await serve(), c = await launch(), open = async () => { const p = await c.page(s.url + '/tools/docs/studio/studio.html'); for (let k = 0; k < 200 && !(await p.eval('!!(window.S&&S.jobs)')); k++) await new Promise(r => setTimeout(r, 50)); return p; };
const guard = async (n, f) => { const t = Date.now(); try { save(n, await f()); console.log(`  ${n} took ${((Date.now() - t) / 1000).toFixed(0)} s`); } catch (e) { console.error(`${n} FAILED: ${e.message}`); process.exitCode = 1; } };
const lane = async () => { const p = await open(); while (loose.length) { const [n, f] = loose.shift(); await guard(n, () => f(p)); } await p.close(); };
const land = async () => {
  if (!real.length) return;
  if (!fs.existsSync(path.join(CACHE, 'net.bin'))) openWorld();
  const p = await open(); console.log('world', await p.eval(`S.open('/node_modules/.cache/tenant-docs/net')`));
  if (real.includes('hinter') || real.includes('farms')) await p.eval(`S.frame||(()=>{const v=S.view;S.view=()=>'';const m=S.map;S.map=()=>'';try{S.jobs.country()}finally{S.view=v;S.map=m}})()`);
  for (const n of real) await guard(n, async () => {
    if (n !== 'facilities') return p.eval(`S.jobs.${n}()`);
    const o = {}; for (let a = 0, more = true; more; a += 10) { const r = await p.eval(`S.jobs.facilities(${a},10)`); more = r._more; delete r._more; Object.assign(o, r); } console.log('not found:', await p.eval('S.missing')); return o;
  });
};
try { await Promise.all([lane(), lane(), land()]); } finally { await c.close(); s.close(); }
