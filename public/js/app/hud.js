// HUD and side-panel controls: scale bar, zoom level list, seed box, dice, zoom buttons, city search, random city.

import { W } from '../world/index.js';
import { EH } from '../street3d/config.js';
import { LODS, MINZ, canvas, clamp, ctx, lodIndex, mppAt, view } from './context.js';
import { ch, cityZoom, cw, flyTo, queued, setSeed, world, zoomBy } from './map.js';

export function drawScale(mpp) {
  const maxPx = 110, maxM = maxPx * mpp;
  const p = Math.pow(10, Math.floor(Math.log10(maxM)));
  const nice = [5, 2, 1].map(f => f * p).find(v => v <= maxM);
  const px = nice / mpp;
  const label = nice >= 1000 ? `${nice / 1000} km` : `${nice} m`;
  const x = cw - px - 18, y = ch - 22;
  ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fillRect(x - 6, y - 16, px + 12, 24);
  ctx.strokeStyle = '#444'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(x, y - 4); ctx.lineTo(x, y + 2); ctx.lineTo(x + px, y + 2); ctx.lineTo(x + px, y - 4); ctx.stroke();
  ctx.fillStyle = '#333'; ctx.font = '500 11px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.fillText(label, x + px / 2, y - 4);
}

// ------------------------------------------------------------ HUD / UI
const hud = document.getElementById('hud'), lodEl = document.getElementById('lod');
LODS.forEach((l, i) => {
  const b = document.createElement('button');
  b.textContent = l.name; b.title = `Zoom to ${l.name.toLowerCase()} level`;
  b.onclick = () => {
    if (i >= 3 && !nearestCity(view.x, view.y, 3)) {   // pick a city to look at
      const c = nearestCity(view.x, view.y, 1e9);
      flyTo(c.x, c.y, l.z);
    } else flyTo(view.x, view.y, l.z);
  };
  lodEl.appendChild(b);
});
function nearestCity(x, y, within) {
  let best = null, bd = 1e30;
  const r = within > 1e8 ? W : 40000;
  for (const c of world.citiesInRect(x - r, y - r, x + r, y + r)) {
    const d = Math.hypot(c.x - x, c.y - y);
    if (d < bd && d < c.R * within) { bd = d; best = c; }
  }
  if (!best && within > 1e8) for (const c of world.cities) { const d = Math.hypot(c.x - x, c.y - y); if (d < bd) { bd = d; best = c; } }
  return best;
}
// world coordinates: x metres east and y metres south of the map's top-left corner, z metres above the sea (the 3D view's own)
let mouse = null;      // pointer on the map, in pixels; without one the middle of the view is read
canvas.addEventListener('pointermove', e => { mouse = [e.offsetX, e.offsetY]; });
canvas.addEventListener('pointerleave', () => { mouse = null; });
function coords(mpp) {
  const x = view.x + (mouse ? mouse[0] - cw / 2 : 0) * mpp, y = view.y + (mouse ? mouse[1] - ch / 2 : 0) * mpp;
  if (x < 0 || y < 0 || x > W || y > W) return 'outside the world';
  return `x ${Math.round(x)} · y ${Math.round(y)} · z ${Math.round(world.elev(x, y, 16) * EH)} m <span class="dim">(${mouse ? 'pointer' : 'centre'})</span>`;
}
let lastHud = '', hashTimer = 0;
export function updateHud() {
  const li = lodIndex(view.z);
  [...lodEl.children].forEach((b, i) => b.classList.toggle('on', i === li));
  let where = '';
  if (world.elev(view.x, view.y, 12) > 0) {
    const c = nearestCity(view.x, view.y, 1.3);
    const country = world.countries[world.countryAt(view.x, view.y)];
    where = (c ? c.name + ', ' : '') + country.name;
  } else where = 'Open sea';
  const mpp = mppAt(view.z);
  const s = `<b>${LODS[li].name}</b> · zoom ${view.z.toFixed(1)} · ${mpp >= 1000 ? (mpp / 1000).toFixed(1) + ' km' : mpp.toFixed(mpp < 10 ? 2 : 0) + ' m'}/px · ${where}` +
    (queued ? ` · <span class="busy">rendering ${queued}</span>` : '') + `<div class="xyz">📍 ${coords(mpp)}</div>`;
  if (s !== lastHud) { hud.innerHTML = s; lastHud = s; }
  clearTimeout(hashTimer);
  hashTimer = setTimeout(() => {
    history.replaceState(null, '', `#seed=${encodeURIComponent(world.seedStr)}&z=${view.z.toFixed(2)}&x=${Math.round(view.x)}&y=${Math.round(view.y)}`);
  }, 300);
}

export function randomCity() {
  const big = world.cities.filter(c => c.pop > 15000);
  const c = big[Math.floor(Math.random() * big.length)] || world.cities[0];
  flyTo(c.x, c.y, cityZoom(c) + 2);
}

const seedEl = document.getElementById('seed');
document.getElementById('go').onclick = () => setSeed(seedEl.value);
seedEl.addEventListener('keydown', e => { if (e.key === 'Enter') setSeed(seedEl.value); });
const WORDS = ['amber', 'basalt', 'cobalt', 'delta', 'ember', 'fjord', 'granite', 'harbor', 'iris', 'juniper', 'kestrel', 'lumen', 'meridian', 'nimbus', 'orchid', 'pioneer', 'quartz', 'riviera', 'saffron', 'tundra', 'umber', 'vesper', 'willow', 'zephyr'];
document.getElementById('dice').onclick = () => setSeed(WORDS[Math.floor(Math.random() * WORDS.length)] + '-' + Math.floor(Math.random() * 1000));
document.getElementById('randCity').onclick = randomCity;

document.getElementById('home').onclick = () => flyTo(W / 2, W / 2, clamp(Math.log2(Math.min(cw, ch) * 0.98 / 256), MINZ, 6));
document.getElementById('zin').onclick = () => zoomBy(1);
document.getElementById('zout').onclick = () => zoomBy(-1);

const search = document.getElementById('search'), results = document.getElementById('results');
search.addEventListener('input', () => {
  const q = search.value.trim().toLowerCase();
  results.innerHTML = '';
  if (!q) return;
  const hits = world.cities.filter(c => c.name.toLowerCase().includes(q))
    .sort((a, b) => (b.name.toLowerCase().startsWith(q) - a.name.toLowerCase().startsWith(q)) || b.pop - a.pop).slice(0, 8);
  for (const c of hits) {
    const li = document.createElement('li');
    li.innerHTML = `<span>${c.capital ? '★ ' : ''}${c.name}</span><small>${world.countries[c.country].name} · ${c.pop.toLocaleString()}</small>`;
    li.onclick = () => { flyTo(c.x, c.y, cityZoom(c)); results.innerHTML = ''; search.value = c.name; search.blur(); };
    results.appendChild(li);
  }
});
search.addEventListener('keydown', e => { if (e.key === 'Enter' && results.firstChild) results.firstChild.click(); });

