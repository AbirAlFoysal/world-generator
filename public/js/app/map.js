// The slippy map: view state, world / seed, tile cache, frame loop, zoom & fly animation.

import { SeedRender } from '../render/index.js';
import { SeedWorld, W, World } from '../world/index.js';
import { CACHE_MAX, DPR, MAXTZ, MAXZ, MINZ, RES, cache, canvas, clamp, ctx, mppAt, view } from './context.js';
import { buildDirections, clearRoute } from './directions.js';
import { drawScale, updateHud } from './hud.js';
import { drawLabels } from './labels.js';
import { state } from './state.js';

const { renderTile, deepColor } = SeedRender;
export let cw = 0, ch = 0;

export let world = null;
export let queued = 0;

// ------------------------------------------------------------ seed / world
// the checked road & rail network of a seed is kept in IndexedDB, so the realism guard only runs on the first visit
const NET_DB = 'seedmap-net';
const idb = (mode, fn) => new Promise((res, rej) => {
  if (!window.indexedDB) return res(null);
  const rq = indexedDB.open(NET_DB, 1);
  rq.onupgradeneeded = () => rq.result.createObjectStore('net');
  rq.onerror = () => res(null);
  rq.onsuccess = () => { try { const tx = rq.result.transaction('net', mode), r = fn(tx.objectStore('net')); tx.oncomplete = () => res(r && r.result); tx.onerror = () => res(null); } catch (e) { res(null); } };
});
const netKey = seed => `${SeedWorld.World.NETV}:${seed}`;
let genToken = 0;
export async function setSeed(seed, keepView) {
  seed = (seed || '').trim() || 'atlas';
  const my = ++genToken, info = document.getElementById('worldInfo');
  info.textContent = `Generating “${seed}”…`;
  document.body.classList.add('busy');
  const net = await idb('readonly', st => st.get(netKey(seed))).catch(() => null);
  if (my !== genToken) return;
  if (!net) info.textContent = `Generating “${seed}” – checking every road and railway (first visit only)…`;
  await new Promise(r => setTimeout(r, 30));            // let the status paint before the heavy work
  if (my !== genToken) return;
  const t0 = performance.now();
  world = new World(seed, { net });
  cache.clear(); clearRoute();
  document.body.classList.remove('busy');
  document.getElementById('seed').value = seed;
  info.textContent =
    `${world.cities.length.toLocaleString()} cities · ${world.countries.filter(c => c.land > 0).length} countries · generated in ${Math.round(performance.now() - t0)} ms${net ? '' : ' (first visit)'}`;
  if (!keepView) fitWorld();
  buildDiscover();
  buildDirections();
  invalidate();
  if (!net) { const out = world.exportNet(); setTimeout(() => idb('readwrite', st => st.put(out, netKey(seed))), 500); }
}
function buildDiscover() {
  const box = document.getElementById('discover');
  if (!box) return;
  box.innerHTML = '';
  for (const it of world.showcase()) {
    const b = document.createElement('button');
    b.className = 'chip'; b.textContent = it.label;
    b.onclick = () => flyTo(it.x, it.y, it.z);
    box.appendChild(b);
  }
}
function fitWorld() {
  view.x = W / 2; view.y = W / 2;
  view.z = clamp(Math.log2(Math.min(cw, ch) * 0.98 / 256), MINZ, 6);
  state.zoomTarget = null; state.fly = null;
}

// ------------------------------------------------------------ resize
export function resize() {
  cw = window.innerWidth; ch = window.innerHeight;
  canvas.width = Math.round(cw * DPR); canvas.height = Math.round(ch * DPR);
  canvas.style.width = cw + 'px'; canvas.style.height = ch + 'px';
  invalidate();
}
window.addEventListener('resize', resize);

// ------------------------------------------------------------ frame loop
let rafPending = false;
export function invalidate() { if (!rafPending) { rafPending = true; requestAnimationFrame(frame); } }

function frame(now) {
  rafPending = false;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.fillStyle = deepColor; ctx.fillRect(0, 0, cw, ch);
  if (!world) return;                        // still generating
  let animating = step(now);
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';

  const tz = clamp(Math.round(view.z), 0, MAXTZ);
  const mpp = mppAt(view.z), TW = W / Math.pow(2, tz), tpx = TW / mpp;
  const left = view.x - cw / 2 * mpp, top = view.y - ch / 2 * mpp;
  const tx0 = Math.floor(left / TW), tx1 = Math.floor((left + cw * mpp) / TW);
  const ty0 = Math.floor(top / TW), ty1 = Math.floor((top + ch * mpp) / TW);
  const need = [];
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
    const sx = (tx * TW - left) / mpp, sy = (ty * TW - top) / mpp;
    const dx = Math.floor(sx), dy = Math.floor(sy), dw = Math.ceil(sx + tpx) - dx, dh = Math.ceil(sy + tpx) - dy;
    const k = tz + '/' + tx + '/' + ty;
    const t = cache.get(k);
    if (t) { cache.delete(k); cache.set(k, t); ctx.drawImage(t.canvas, dx, dy, dw, dh); continue; }
    drawFallback(tz, tx, ty, dx, dy, dw, dh);
    need.push({ k, tz, tx, ty, d: Math.hypot(sx + tpx / 2 - cw / 2, sy + tpx / 2 - ch / 2) });
  }
  // generate missing tiles within a per-frame time budget (centre first)
  if (need.length) {
    need.sort((a, b) => a.d - b.d);
    const t0 = performance.now();
    let made = 0;
    for (const n of need) {
      if (made > 0 && performance.now() - t0 > (animating ? 8 : 22)) break;
      const t = renderTile(world, n.tz, n.tx, n.ty, RES);
      cache.set(n.k, t); made++;
      const sx = (n.tx * TW - left) / mpp, sy = (n.ty * TW - top) / mpp;
      const dx = Math.floor(sx), dy = Math.floor(sy);
      ctx.drawImage(t.canvas, dx, dy, Math.ceil(sx + tpx) - dx, Math.ceil(sy + tpx) - dy);
    }
    while (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value);
    queued = need.length - made;
    if (queued > 0) animating = true;
  } else queued = 0;

  drawLabels(left, top, mpp);
  drawScale(mpp);
  updateHud();
  if (animating) invalidate();
}

function drawFallback(tz, tx, ty, dx, dy, dw, dh) {
  for (let up = 1; up <= 8 && tz - up >= 0; up++) {           // nearest ancestor, cropped
    const f = 1 << up, ax = Math.floor(tx / f), ay = Math.floor(ty / f);
    const t = cache.get((tz - up) + '/' + ax + '/' + ay);
    if (!t) continue;
    const s = RES / f;
    ctx.drawImage(t.canvas, (tx - ax * f) * s, (ty - ay * f) * s, s, s, dx, dy, dw, dh);
    break;
  }
  if (tz + 1 <= MAXTZ) for (let q = 0; q < 4; q++) {           // children (when zooming out)
    const cx = tx * 2 + (q & 1), cy = ty * 2 + (q >> 1);
    const t = cache.get((tz + 1) + '/' + cx + '/' + cy);
    if (t) ctx.drawImage(t.canvas, dx + (q & 1) * dw / 2, dy + (q >> 1) * dh / 2, dw / 2 + 0.5, dh / 2 + 0.5);
  }
}

// ------------------------------------------------------------ animation
export function zoomAround(nz, ax, ay) {
  nz = clamp(nz, MINZ, MAXZ);
  const m0 = mppAt(view.z), m1 = mppAt(nz);
  const wx = view.x + (ax - cw / 2) * m0, wy = view.y + (ay - ch / 2) * m0;
  view.z = nz;
  view.x = wx - (ax - cw / 2) * m1; view.y = wy - (ay - ch / 2) * m1;
  clampView();
}
export function clampView() {
  view.x = clamp(view.x, -0.05 * W, 1.05 * W);
  view.y = clamp(view.y, -0.05 * W, 1.05 * W);
}
let lastT = 0;
function step(now) {
  const dt = Math.min(50, lastT ? now - lastT : 16); lastT = now;
  let anim = false;
  if (state.fly) {
    const t = clamp((now - state.fly.t0) / state.fly.dur, 0, 1);
    const s = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    view.z = state.fly.z0 + (state.fly.z1 - state.fly.z0) * s - state.fly.dip * Math.sin(Math.PI * s);
    view.x = state.fly.x0 + (state.fly.x1 - state.fly.x0) * s; view.y = state.fly.y0 + (state.fly.y1 - state.fly.y0) * s;
    if (t >= 1) state.fly = null; else anim = true;
  }
  if (state.zoomTarget !== null) {
    const nz = view.z + (state.zoomTarget - view.z) * Math.min(1, dt / 70);
    if (Math.abs(state.zoomTarget - nz) < 0.002) { zoomAround(state.zoomTarget, state.zoomAnchor[0], state.zoomAnchor[1]); state.zoomTarget = null; }
    else { zoomAround(nz, state.zoomAnchor[0], state.zoomAnchor[1]); anim = true; }
  }
  if (state.inertia) {
    const m = mppAt(view.z);
    view.x -= state.inertia.vx * dt * m; view.y -= state.inertia.vy * dt * m;
    const k = Math.pow(0.994, dt);
    state.inertia.vx *= k; state.inertia.vy *= k;
    clampView();
    if (Math.hypot(state.inertia.vx, state.inertia.vy) < 0.02) state.inertia = null; else anim = true;
  }
  return anim;
}
export function flyTo(x, y, z) {
  state.zoomTarget = null; state.inertia = null;
  const dist = Math.hypot(x - view.x, y - view.y);
  const zFit = Math.log2(W / (256 * Math.max(1e-6, dist / (0.5 * Math.min(cw, ch)))));
  const zp = Math.min(view.z, z, zFit);
  const dip = Math.max(0, (view.z + z) / 2 - zp);
  const dur = clamp(900 + Math.abs(view.z - z) * 110 + dip * 160, 900, 3800);
  state.fly = { x0: view.x, y0: view.y, z0: view.z, x1: x, y1: y, z1: clamp(z, MINZ, MAXZ), dip, dur, t0: performance.now() };
  invalidate();
}
export function zoomBy(dz, ax = cw / 2, ay = ch / 2) {
  state.fly = null;
  state.zoomTarget = clamp((state.zoomTarget ?? view.z) + dz, MINZ, MAXZ);
  state.zoomAnchor = [ax, ay];
  invalidate();
}
export const cityZoom = c => clamp(Math.log2(W / (256 * (c.R * 2.6 / Math.min(cw, ch)))), 8, 14);

