// The picture studio: draws every variant that can be drawn, with the same code the game uses. Driven by ../pictures.mjs through window.S.
import { SeedWorld, World, PROPS, PROP_LIST, propVariant, rng, hash3 } from '/public/js/world/index.js';
import { GATHERINGS } from '/public/js/world/catalog/gatherings.js';
import { GATES, LEAVES, PALETTES, TOPS, VARIANTS } from '/public/js/world/catalog/boundaries.js';
import { SeedRender } from '/public/js/render/index.js';
import { createChunkBuilder } from '/public/js/street3d/chunk-builder.js';
import { drawProp } from '/public/js/street3d/props.js';
import { MB } from '/public/js/street3d/gl/mesh-builder.js';
import { CS, hex } from '/public/js/street3d/config.js';
import { free, portrait, shoot, upload } from './gl.js';

const S = window.S = { ready: true };
const bare = Object.create(World.prototype); Object.assign(bare, { S: 1, seedStr: 'x', citiesInRect: () => [] });      // the methods of a world without its land
const kit = createChunkBuilder(bare, SeedRender).kit;
const unit = v => hex(v).map(x => x / 255);

// ---------------------------------------------------------------- props: every look of an item, with the lowest variant number that has it
S.prop = (id, w, h) => {
  const it = PROP_LIST[id], n = it.shapes.length, out = [];
  for (let c = 0; c < it.colours; c++) for (let s = 0; s < n; s++) {
    const no = s + n * c, look = propVariant(it, no), mb = new MB(1024);
    drawProp(mb, 0, 0, [id, 0, 0, 1, 0, 1, no, 0, 0]);
    out.push([no, look.name.slice(it.label.length).replace(/^, /, ''), portrait(mb, { w, h, q: 0.8 })]);
  }
  return out;
};

// ---------------------------------------------------------------- gatherings: laid out by World itself, with everything they can have
const GROUND = { shore: '#e4d5a6', river: '#9cba6c', road: '#a9b47a', grass: '#8fbb5c', forest: '#6f9a55', jungle: '#5c9a55', taiga: '#7f9a78', desert: '#e3c27c', savanna: '#c8b468', tundra: '#a9b29c', rock: '#a59d92', snow: '#eef2f6', farm: '#b8c36a', land: '#a5bd73' };
S.gathering = (k, w, h) => {
  const g0 = GATHERINGS[k], taste = { grows: () => true, like: () => 1, city: 1, is: {} };
  const g = { ...g0, items: g0.items.map(o => ({ ...o, p: 1, n0: Math.max(o.n0, Math.round((o.n0 + o.n1) / 2)) })) };
  const bed = bare._propBed({ ox: 0, oy: 0, cx: 0, cy: 0, ux: 1, uy: 0 }, taste, 7, 4000, null);
  bare._gather(bed, g, 0, 0, 0, rng(hash3(k, 5, 1)), null);
  const mb = new MB(4096), r = Math.max(4, ...bed.out.map(p => Math.hypot(p[1], p[2]) + 1.5)), col = hex(GROUND[g.where[0]] || GROUND.land), C = [0, -2, 0];
  for (let a = 0; a < 40; a++) { const p = q => [Math.cos(q / 40 * 6.2832) * r, -0.01, Math.sin(q / 40 * 6.2832) * r]; mb.triC([0, -0.01, 0], p(a), p(a + 1), col, ...C); }
  if (g.where[0] === 'shore' || g.where[0] === 'river') { const z = Math.min(r * 0.95, g.front); mb.quad([-r, 0.01, z], [r, 0.01, z], [r, 0.01, z + 4], [-r, 0.01, z + 4], hex('#4a8fcf')); }
  if (g.where[0] === 'road') { const z = Math.min(r * 0.9, g.front); mb.quad([-r, 0.01, z], [r, 0.01, z], [r, 0.01, z + 5], [-r, 0.01, z + 5], hex('#5e6166')); }
  for (const p of bed.out) drawProp(mb, 0, 0, [...p, 0, 0]);
  return portrait(mb, { w, h, pitch: -0.55, yaw: -0.4, pad: 0.01 });
};

// ---------------------------------------------------------------- walls, fences, hedges and gates
const CUL = { high: 0.5, traits: {}, leaf: {}, car: {}, ped: {} }, CTX = { sec: 0.5, aff: 0.6, T: 0.5, M: 0 };
function style(v, col, top, seed) { PALETTES._one = [col]; const st = bare._bStyle({ ...v, col: '_one', tops: { [top]: 1 } }, rng(seed), CUL, 'apt', CTX); delete PALETTES._one; return st; }
function run(st, gates, L) {
  const out = { obj: new MB(4096) }, seg = { a: [0, 0], b: [L, 0], st, gates };
  kit.drawBoundaries(out, 0, 0, [seg], () => d => [d, 0], () => 0, () => [L / 2, -5]);
  // patterned panels (kind 5) carry the normal of their other side: turn it, so they are lit like their posts
  const m = out.obj; for (let b = 0; b < m.n * 32; b += 32) if (m.u8[b + 22] === 5) { m.i8[b + 12] *= -1; m.i8[b + 14] *= -1; }
  return m;
}
const LOOK = { yaw: -0.5, pitch: -0.16, pad: 0.03, ss: 4, bg: [0.9, 0.93, 0.9] };
S.wall = (k, w, h) => {
  const v = VARIANTS[k], pal = PALETTES[v.col], tops = Object.keys(v.tops);
  return { cols: pal.map((c, i) => [c[0], portrait(run(style(v, c, tops[0], 11 + i), [], 4.2), { w, h, ...LOOK })]), tops: tops.map((t, i) => [t, portrait(run(style(v, pal[0], t, 31 + i), [], 4.2), { w, h, ...LOOK })]) };
};
const BRICK = () => style(VARIANTS.find(v => v.id === 'brick_wall'), PALETTES.brick[0], 'coping', 3);
S.gate = (k, w, h) => {
  const G = GATES[k], L = LEAVES[G.leaf || (k === 'roller' ? 'shutter' : k === 'wicket' ? 'boards' : k === 'grand' ? 'ornate' : 'bars')], gw = (G.w[0] + G.w[1]) / 2, pal = PALETTES[L.col];
  const st = /field5|tubular|cattle_grid|kissing/.test(k) ? style(VARIANTS.find(v => v.p === 31) || VARIANTS[0], PALETTES.timber[0], 'none', 3) : BRICK();
  const gh = k === 'boom' ? 1 : k === 'grand' || k === 'gatehouse' ? 2.8 : k === 'turnstile' ? 2.3 : Math.min(1.8, st.bodyH);
  const g = { ...G, id: k, w: gw, h: gh, extra: G.extra || null, leaf: G.leaves ? { p: L.p, sp: L.sp, col: pal[0][1] } : null };
  return portrait(run(st, [{ s0: 1.6, s1: 1.6 + gw, g }], gw + 3.2), { w, h, ...LOOK });
};
S.leaf = (k, w, h) => { const L = LEAVES[k], pal = PALETTES[L.col]; return pal.map(c => [c[0], portrait(run(BRICK(), [{ s0: 0.9, s1: 3.9, g: { ...GATES.car_swing2, w: 3, h: 1.6, extra: null, leaf: { p: L.p, sp: L.sp, col: c[1] } } }], 4.8), { w, h, ...LOOK })]); };

// ---------------------------------------------------------------- trees and lamps
S.tree = (sp, n, w, h) => Array.from({ length: n }, (_, k) => { const mb = new MB(2048); kit.tree(mb, 0, 0, 0, sp, 1000 + k * 7919, 1); return portrait(mb, { w, h, pitch: -0.12 }); });
S.lamp = (kind, H, w, h) => { const o = { obj: new MB(512), blds: [], lineSegs: [] }; kit.post(o, 0, 0, 0, 0, 0, 1, 0, H, kind); return portrait(o.obj, { w, h, pitch: -0.1, yaw: -0.4 }); };
S.species = () => kit.SPECIES;

// ================================================================ pictures of a real world (what to look at: world.js)
S.open = async net => {
  if (S.world) return S.world.cities.length;
  let N = null; if (net) { const h = await (await fetch(net + '.json')).json(); N = { ...h, idx: Int32Array.from(h.idx), data: new Float32Array(await (await fetch(net + '.bin')).arrayBuffer()) }; }
  const world = S.world = new World('atlas', { net: N }); S.b = createChunkBuilder(world, SeedRender); return world.cities.length;
};
// the 2D map: `span` metres wide round (x, y)
S.map = (x, y, span, w, h, after) => {
  const W = SeedWorld.W, z = Math.max(0, Math.min(18, Math.round(Math.log2(W / (span / w * 256))))), TW = W / 2 ** z, k = w / span, cv = document.createElement('canvas'); cv.width = w; cv.height = h; const c = cv.getContext('2d');
  const x0 = x - span / 2, y0 = y - span * h / w / 2, x1 = x0 + span, y1 = y0 + span * h / w; c.imageSmoothingQuality = 'high';
  for (let j = Math.floor(y0 / TW); j * TW < y1; j++) for (let i = Math.floor(x0 / TW); i * TW < x1; i++) c.drawImage(SeedRender.renderTile(S.world, z, i, j, 256).canvas, (i * TW - x0) * k, (j * TW - y0) * k, TW * k + 0.6, TW * k + 0.6);
  if (after) after(c, (a, b) => [(a - x0) * k, (b - y0) * k], k, [x0, y0, x1, y1]);
  return cv.toDataURL('image/jpeg', 0.86);
};
// the 3D view of real ground: the eye is `dist` metres from (x, y), yaw = the way it looks (0 north), everything within r metres in full detail
const chunks = new Map(); let tick = 0;
function chunk(i, j, step) {
  const key = i + ',' + j + ',' + step; let c = chunks.get(key);
  if (!c) {
    const g = S.b.buildChunk(i, j, step); let r; do r = g.next(); while (!r.done); const o = r.value, pm = new MB(4096);
    for (const p of o.props) drawProp(pm, i * CS, j * CS, p);
    chunks.set(key, c = { i, j, t: upload(o.terrain), f: upload(o.flat), o: upload(o.obj), p: upload(pm), blds: o.blds || [] });
  }
  c.used = ++tick; return c;
}
S.view = (x, y, { dist = 160, yaw = 0.5, pitch = -0.6, r = 200, w = 520, h = 340, fov = 0.75, up = 0, far = 1 } = {}) => {
  if (chunks.size > 40) for (const [k, c] of [...chunks].sort((a, b) => a[1].used - b[1].used).slice(0, 25)) { [c.t, c.f, c.o, c.p].forEach(free); chunks.delete(k); }
  // a street cell belongs to the chunk its centre lies in: those chunks are needed in full too
  const own = new Set(), q = [0, 0], near = (i, j) => Math.hypot(Math.max(0, i * CS - x, x - (i + 1) * CS), Math.max(0, j * CS - y, y - (j + 1) * CS)), full = (i, j) => near(i, j) <= r || own.has(i + ',' + j);
  for (const c of S.b.cityList(x - r, y - r, x + r, y + r)) for (let dy = -r; dy <= r; dy += Math.min(90, r)) for (let dx = -r; dx <= r; dx += Math.min(90, r)) {
    if (Math.hypot(dx, dy) > r * 1.05) continue; S.world.toLocal(c, x + dx, y + dy, q); const cl = S.world.cell(c, Math.floor(q[0] / c.S), Math.floor(q[1] / c.S)); if (!cl) continue;
    S.world.toWorld(c, (cl.x0 + cl.x1) / 2, (cl.y0 + cl.y1) / 2, q); own.add(Math.floor(q[0] / CS) + ',' + Math.floor(q[1] / CS));
  }
  const blds = []; for (const k of own) { const [i, j] = k.split(',').map(Number); blds.push(...chunk(i, j, 8).blds); }
  // look down more steeply, or from another side, until no hillside or house stands between the camera and what it looks at
  const g = Math.max(0, S.b.meshH(x, y, 8)) + up, inside = (b, X, Y, m) => { const dx = X - b.x, dy = Y - b.y; return Math.abs(dx * b.ux + dy * b.uy) < b.ha + m && Math.abs(-dx * b.uy + dy * b.ux) < b.hc + m; }, tall = blds.filter(b => b.y1 > g + 3 && !inside(b, x, y, 1) && Math.hypot(b.x - x, b.y - y) < dist * 1.2 + 80);
  const blocked = (a, p) => { let n = 0; for (let f = 0.14; f <= 1.05; f += 0.06) { const d = f * dist, X = x - Math.sin(a) * Math.cos(p) * d, Y = y + Math.cos(a) * Math.cos(p) * d, h = g - Math.sin(p) * d; if (Math.max(S.b.meshH(X, Y, 8), S.b.meshH(X, Y, 32)) > h - 2) n += 3; if (tall.some(b => b.y1 > h - 1 && inside(b, X, Y, f * 6))) n += f > 0.5 ? 3 : 1; } return n; };
  let best = 1e9, by = yaw, bp = pitch; for (const p of [pitch, pitch - 0.2, pitch - 0.4, pitch - 0.6]) for (const a of [0, Math.PI, Math.PI / 2, -Math.PI / 2]) if (p > -1.4) { const n = blocked(yaw + a, p); if (n < best) { best = n; by = yaw + a; bp = p; } }
  yaw = by; pitch = bp;
  const eye = [x - Math.sin(yaw) * Math.cos(pitch) * dist, g - Math.sin(pitch) * dist, y + Math.cos(yaw) * Math.cos(pitch) * dist];
  eye[1] = Math.max(eye[1], S.b.meshH(eye[0], eye[2], 8) + 2);
  const parts = [], fx = Math.sin(yaw), fz = -Math.cos(yaw), R = Math.max(far * CS + r, own.size ? 700 : 0);
  for (let j = Math.floor((y - R) / CS); j <= Math.floor((y + R) / CS); j++) for (let i = Math.floor((x - R) / CS); i <= Math.floor((x + R) / CS); i++) {
    const cx = (i + 0.5) * CS - eye[0], cz = (j + 0.5) * CS - eye[2]; if (!full(i, j) && cx * fx + cz * fz < -CS * 0.4) continue;
    const c = chunk(i, j, full(i, j) ? 8 : 32); for (const [m, flat] of [[c.t], [c.f, true], [c.o], [c.p]]) parts.push({ m, x: i * CS, y: 0, z: j * CS, flat });
  }
  return shoot(parts, { eye, yaw, pitch, fov, w, h, ss: 2, near: Math.max(0.3, dist * 0.02), far: 9000, sky: true, fog: 0.00025, q: 0.84 });
};
