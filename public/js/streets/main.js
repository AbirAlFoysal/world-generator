// Prototype page: the same city with the current street grid (left, the game's own map layers) and the new network (right).
import { W, hash3 } from '../world/index.js';
import { S, USE_COL, bldTone } from '../render/palette.js';
import { drawTerrain } from '../render/layers/terrain.js';
import { drawRivers } from '../render/layers/rivers.js';
import { cityGround, cityTop } from '../render/layers/city.js';
import { CityWorld } from './CityWorld.js';
import { BOULEVARD, STYLES, StreetNet } from './StreetNet.js';

const $ = id => document.getElementById(id), RES = 256;
const hash = new URLSearchParams(location.hash.slice(1));
const panes = { old: $('old'), new: $('new') }, view = { x: 0, y: 0, mpp: 10 };
let world, city, net, tiles = new Map(), dirty = true;

// ------------------------------------------------------------ the new network, drawn on one tile
function drawNet(ctx, X0, Y0, TW, mpp, deadline) {
  const c = city, m = TW * 0.75, cx = X0 + TW / 2 - c.x, cy = Y0 + TW / 2 - c.y, lx = cx * c.cos + cy * c.sin, ly = -cx * c.sin + cy * c.cos;
  const vis = net.build().filter(s => s.box[0] < lx + m && s.box[2] > lx - m && s.box[1] < ly + m && s.box[3] > ly - m);
  if (mpp < 13) for (const s of vis) if (!s.blocks) { net.blocks(s); if (performance.now() > deadline) return false; }
  if (mpp < 3.4) for (const s of vis) for (const b of s.blocks) if (!b.lots) { net.lots(b); if (performance.now() > deadline) return false; }
  const X = p => (c.x + p[0] * c.cos - p[1] * c.sin - X0) / mpp, Y = p => (c.y + p[0] * c.sin + p[1] * c.cos - Y0) / mpp;
  const ring = o => { const P = o.P || o; P.forEach((p, i) => i ? ctx.lineTo(X(p), Y(p)) : ctx.moveTo(X(p), Y(p))); ctx.closePath(); };
  const fill = (list, col) => { if (!list.length) return; ctx.beginPath(); list.forEach(ring); ctx.fillStyle = col; ctx.fill(); };
  const roads = under => {
    for (const cls of [2, 3]) {
      ctx.beginPath();
      for (const s of vis) s.P.forEach((p, i) => {
        if (p[2] !== cls) return;
        const q = s.P[(i + 1) % s.P.length];
        if (!under) { const w = net.toWorld((p[0] + q[0]) / 2, (p[1] + q[1]) / 2); if (net._lerp((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, 4) > 150 || world.riverDist(w[0], w[1]) > 14) return; }
        ctx.moveTo(X(p), Y(p)); ctx.lineTo(X(q), Y(q));
      });
      ctx.lineCap = under ? 'round' : 'butt';
      if (!under) { ctx.strokeStyle = '#b9b2a6'; ctx.lineWidth = Math.max(cls === BOULEVARD ? 32 / mpp : 25 / mpp, 1.6); ctx.stroke(); }
      ctx.strokeStyle = S.arterial; ctx.lineWidth = Math.max((cls === BOULEVARD ? (under ? 36 : 28) : (under ? 28 : 21)) / mpp, cls === BOULEVARD ? 1.7 : 0.8); ctx.stroke();
    }
  };
  if (mpp >= 13) {
    fill(vis, S.urban);
    fill(vis.filter(s => s.q.type === 'industrial'), S.blocks.industrial); fill(vis.filter(s => s.q.type === 'suburban' || s.q.type === 'fringe'), S.blocks.suburb);
    roads(true); drawRivers(ctx, world, Math.log2(W / TW), X0, Y0, TW, RES); roads(false);
    return true;
  }
  const by = {};
  for (const s of vis) for (const b of s.blocks) (by[b.type] = by[b.type] || []).push(b);
  fill(vis, S.arterial);
  roads(true);
  for (const t in by) fill(by[t].map(b => b.P).filter(Boolean), t === 'verge' ? '#d5e9c9' : t === 'bank' ? '#d6e9cc' : S.blocks[t] || S.blocks.res);
  if (mpp < 3.4) {
    if (mpp < 1.6) { ctx.beginPath(); for (const t in by) for (const b of by[t]) if (b.lots.length > 1) for (const l of b.lots) ring(l.P); ctx.strokeStyle = 'rgba(120,110,90,.22)'; ctx.lineWidth = 0.6; ctx.stroke(); }
    const cols = {};
    for (const t in by) for (const b of by[t]) for (const l of b.lots) if (l.b) { const k = (bldTone(l.b.use, hash3(Math.floor(b.x / 380), Math.floor(b.y / 380), c.ns), hash3(Math.round(l.b.R[0][0]), Math.round(l.b.R[0][1]), c.ns)) || [USE_COL[l.b.use] || '#ddd'])[0]; (cols[k] = cols[k] || []).push(l.b.R); }
    ctx.strokeStyle = '#b3aa9b'; ctx.lineWidth = mpp < 1.6 ? 0.8 : 0.35;
    for (const k in cols) { fill(cols[k], k); ctx.stroke(); }
  }
  drawRivers(ctx, world, Math.log2(W / TW), X0, Y0, TW, RES);
  roads(false);
  return true;
}

// ------------------------------------------------------------ tiles
function tile(kind, z, tx, ty, deadline) {
  const key = `${kind}/${z}/${tx}/${ty}`;
  let t = tiles.get(key);
  if (t) return t;
  if (performance.now() > deadline) return null;
  const cv = document.createElement('canvas'); cv.width = cv.height = RES;
  const ctx = cv.getContext('2d'), TW = W / 2 ** z, X0 = tx * TW, Y0 = ty * TW, info = { cells: 0, blocks: 0, buildings: 0 };
  drawTerrain(ctx, world, z, X0, Y0, TW, RES);
  if (kind === 'old') {
    const e = cityGround(ctx, world, z, X0, Y0, TW, RES, info);
    drawRivers(ctx, world, z, X0, Y0, TW, RES);
    cityTop(ctx, world, z, X0, Y0, TW, RES, info, e);
  } else {
    drawRivers(ctx, world, z, X0, Y0, TW, RES);
    if (!drawNet(ctx, X0, Y0, TW, TW / RES, deadline + 40)) return null;
  }
  tiles.set(key, cv);
  if (tiles.size > 900) tiles.delete(tiles.keys().next().value);
  return cv;
}
function frame() {
  requestAnimationFrame(frame);
  if (!dirty || !net) return;
  dirty = false;
  const dpr = window.devicePixelRatio || 1, z = Math.max(5, Math.min(19, Math.round(Math.log2(W / RES / view.mpp * dpr)))), TW = W / 2 ** z;
  const end = performance.now() + 60;
  for (const kind in panes) {
    const cv = panes[kind], w = cv.clientWidth, h = cv.clientHeight;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const ctx = cv.getContext('2d'), k = dpr / view.mpp, ox = view.x - w * view.mpp / 2, oy = view.y - h * view.mpp / 2;
    const until = kind === 'old' ? end : end + 60;
    for (let ty = Math.floor(oy / TW); ty * TW < oy + h * view.mpp; ty++) for (let tx = Math.floor(ox / TW); tx * TW < ox + w * view.mpp; tx++) {
      const x = Math.floor((tx * TW - ox) * k), y = Math.floor((ty * TW - oy) * k), s = Math.floor(((tx + 1) * TW - ox) * k) - x, sy = Math.floor(((ty + 1) * TW - oy) * k) - y, t = tile(kind, z, tx, ty, until);
      if (t) { ctx.drawImage(t, x, y, s, sy); continue; }
      dirty = true;
      // not ready yet: the parent tile, if there is one
      const p = tiles.get(`${kind}/${z - 1}/${tx >> 1}/${ty >> 1}`);
      if (p) ctx.drawImage(p, (tx & 1) * RES / 2, (ty & 1) * RES / 2, RES / 2, RES / 2, x, y, s, sy); else { ctx.fillStyle = '#e4e2dc'; ctx.fillRect(x, y, s, sy); }
    }
  }
  document.body.dataset.ready = dirty ? '' : '1';
}

// ------------------------------------------------------------ controls
const status = s => { $('info').textContent = s; };
const pause = () => new Promise(r => setTimeout(r, 30));
async function setCity(c, style, keep) {
  city = c; tiles.clear(); status(`Laying out ${c.name}…`); await pause();
  const t = performance.now();
  net = new StreetNet(world, c, style || undefined);
  net.build();
  $('newName').textContent = `New: ${STYLES[net.style].label}`;
  status(`${c.name}, ${c.pop.toLocaleString()} people · main roads laid out in ${Math.round(performance.now() - t)} ms`);
  if (!keep) look('whole');
  dirty = true;
}
function look(where) {
  const c = city, w = panes.old.clientWidth, h = panes.old.clientHeight;
  let x = 0, y = 0;
  if (where === 'edge') {      // the residential superblock nearest to 60 % of the way out
    const s = net.build().filter(q => q.q.type === 'suburban' && q.dens > 0.15).sort((a, b) => Math.abs(Math.hypot(a.x, a.y) / c.R - 0.6) - Math.abs(Math.hypot(b.x, b.y) / c.R - 0.6))[0];
    if (s) { x = s.x; y = s.y; }
  }
  [view.x, view.y] = net.toWorld(x, y);
  view.mpp = where === 'whole' ? c.R * 2.1 / Math.min(w, h) : 0.95;
  dirty = true;
}
async function setSeed(seed) {
  net = null; $('seed').value = seed; status(`Generating world “${seed}”…`); await pause();
  world = new CityWorld(seed);
  const cs = [...world.cities].sort((a, b) => b.pop - a.pop), list = [];
  for (const [label, lo, hi] of [['Megacities & metropolises', 1e6, 1e12], ['Cities', 1e5, 1e6], ['Towns', 1e4, 1e5], ['Small towns', 1e3, 1e4]]) {
    const all = cs.filter(c => c.pop >= lo && c.pop < hi), g = document.createElement('optgroup'), n = Math.min(14, all.length);
    g.label = label;
    for (let i = 0; i < n; i++) { const c = all[Math.floor(i * all.length / n)], o = document.createElement('option'); o.value = c.id; o.textContent = `${c.name} (${c.pop.toLocaleString()})`; g.append(o); list.push(c); }
    if (n) $('city').append(g);
  }
  const c = world.cities[+hash.get('city')] && hash.has('city') ? world.cities[+hash.get('city')] : list.find(q => q.pop < 4e5) || list[0];
  if (![...$('city').options].some(o => +o.value === c.id)) $('city').prepend(new Option(`${c.name} (${c.pop.toLocaleString()})`, c.id));
  $('city').value = c.id;
  await setCity(c, $('style').value);
}
$('style').append(new Option('Chosen by the city', ''), ...Object.entries(STYLES).map(([k, v]) => new Option(v.label, k)));
$('style').value = hash.get('style') || '';
$('style').onchange = () => setCity(city, $('style').value, true);
$('city').onchange = () => setCity(world.cities[+$('city').value], $('style').value);
$('seed').onchange = () => { $('city').innerHTML = ''; hash.delete('city'); setSeed($('seed').value.trim() || 'atlas'); };
for (const k of ['whole', 'centre', 'edge']) $(k).onclick = () => net && look(k);
for (const cv of Object.values(panes)) {
  let drag = null;
  cv.onpointerdown = e => { drag = [e.clientX, e.clientY]; cv.setPointerCapture(e.pointerId); };
  cv.onpointermove = e => { if (!drag) return; view.x -= (e.clientX - drag[0]) * view.mpp; view.y -= (e.clientY - drag[1]) * view.mpp; drag = [e.clientX, e.clientY]; dirty = true; };
  cv.onpointerup = cv.onpointercancel = () => { drag = null; };
  cv.addEventListener('wheel', e => {
    e.preventDefault();
    const b = cv.getBoundingClientRect(), dx = e.clientX - b.left - b.width / 2, dy = e.clientY - b.top - b.height / 2, m = Math.min(120, Math.max(0.12, view.mpp * Math.exp(e.deltaY * 0.0015)));
    view.x += dx * (view.mpp - m); view.y += dy * (view.mpp - m); view.mpp = m; dirty = true;
  }, { passive: false });
}
addEventListener('resize', () => { dirty = true; });
requestAnimationFrame(frame);
await setSeed(hash.get('seed') || 'atlas');
if (hash.get('look')) look(hash.get('look'));
if (hash.get('mpp')) { view.mpp = +hash.get('mpp'); dirty = true; }
