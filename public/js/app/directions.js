// Directions: route planner between two cities by car / ferry or train.

import { W } from '../world/index.js';
import { MINZ, clamp, ctx, mppAt } from './context.js';
import { ch, cityZoom, cw, flyTo, invalidate, world } from './map.js';

// ------------------------------------------------------------ directions
let route = null, dMode = 'car';
const dFrom = document.getElementById('dFrom'), dTo = document.getElementById('dTo'), dOut = document.getElementById('dOut'), dList = document.getElementById('dCities');
let cityByLabel = new Map();
const cityLabel = c => c._dl || c.name;
export function buildDirections() {
  // unique, readable labels: "Name, Country" (and the size when two towns share a name in one country)
  const seen = new Map();
  for (const c of world.cities) { const k = c.name + ', ' + world.countries[c.country].name; seen.set(k, (seen.get(k) || 0) + 1); }
  cityByLabel = new Map();
  const opts = [];
  for (const c of world.cities.slice().sort((a, b) => b.pop - a.pop)) {
    let k = c.name + ', ' + world.countries[c.country].name;
    if (seen.get(k) > 1) k += ` (${c.pop >= 1e6 ? (c.pop / 1e6).toFixed(1) + 'M' : Math.round(c.pop / 1000) + 'k'})`;
    while (cityByLabel.has(k)) k += '·';
    c._dl = k; cityByLabel.set(k, c); opts.push(`<option value="${k}">`);
  }
  dList.innerHTML = opts.join('');
}
const findCity = v => {
  v = v.trim(); if (!v) return null;
  if (cityByLabel.has(v)) return cityByLabel.get(v);
  const lo = v.toLowerCase().split(',')[0].trim();
  return world.cities.filter(c => c.name.toLowerCase() === lo).sort((a, b) => b.pop - a.pop)[0]
    || world.cities.filter(c => c.name.toLowerCase().startsWith(lo)).sort((a, b) => b.pop - a.pop)[0] || null;
};
const fmtT = m => { m = Math.max(1, Math.round(m)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ' ' + (m % 60) + ' min' : ''}`; };
const fmtD = L => L < 10000 ? (L / 1000).toFixed(1) + ' km' : Math.round(L / 1000).toLocaleString() + ' km';
const CLS_N = ['motorway', 'main road', 'local road', 'track'];
function fitPoly(P) {
  let x0 = 1e30, y0 = 1e30, x1 = -1e30, y1 = -1e30;
  for (let k = 0; k < P.length; k += 2) { x0 = Math.min(x0, P[k]); x1 = Math.max(x1, P[k]); y0 = Math.min(y0, P[k + 1]); y1 = Math.max(y1, P[k + 1]); }
  // fit into the part of the screen the side panel does not cover
  const pr = document.getElementById('panel').getBoundingClientRect(), dt = document.getElementById('detail');
  const padL = cw > 700 ? pr.right + 12 : 0, padR = cw > 900 && dt && getComputedStyle(dt).display !== 'none' ? cw - dt.getBoundingClientRect().left + 12 : 0, availW = Math.max(200, cw - padL - padR);
  const z = clamp(Math.log2(W / (256 * Math.max((x1 - x0) / (availW * 0.85), (y1 - y0) / (ch * 0.8), 2))), MINZ, 15), mpp = mppAt(z);
  flyTo((x0 + x1) / 2 - (padL - padR) / 2 * mpp, (y0 + y1) / 2, z);
}
function showRoute() {
  const a = findCity(dFrom.value), b = findCity(dTo.value);
  if (!a || !b) { dOut.innerHTML = `<div class="dnote">Pick a ${!a ? 'start' : 'destination'} from the list.</div>`; return; }
  if (a === b) { dOut.innerHTML = '<div class="dnote">Start and destination are the same town.</div>'; return; }
  dFrom.value = cityLabel(a); dTo.value = cityLabel(b);
  const t0 = performance.now(), r = world.route(a, b, dMode), ms = Math.round(performance.now() - t0);
  if (!r) {
    route = null; invalidate();
    dOut.innerHTML = `<div class="dnote">No ${dMode === 'car' ? 'road or ferry' : 'rail'} connection between ${a.name} and ${b.name}${dMode === 'train' && (!a.rail || !b.rail) ? ` – ${!a.rail ? a.name : b.name} has no railway station` : ''}.</div>`;
    return;
  }
  route = r;
  const via = [...new Set(r.legs.filter(l => l.kind === 'road' && l.cls <= 1 && l.len > 15000).map(l => l.name))].slice(0, 4);
  const straight = Math.hypot(a.x - b.x, a.y - b.y);
  const icon = l => l.kind === 'ferry' ? '⛴' : l.kind === 'rail' ? '🚆' : l.kind === 'town' ? '🏙' : l.cls === 0 ? '🛣' : l.hairpins ? '⛰' : '➜';
  const rows = r.legs.map((l, i) => {
    const extra = [fmtD(l.len), fmtT(l.time)];
    if (l.kind === 'road') { extra.unshift(CLS_N[l.cls]); if (l.tunnels) extra.push(`${l.tunnels} tunnel${l.tunnels > 1 ? 's' : ''}`); if (l.hairpins) extra.push(`mountain road, ${l.hairpins} hairpins`); }
    if (l.kind === 'rail') { extra.unshift(l.lines.every(q => q.hs) ? 'high-speed' : l.hs ? 'partly high-speed' : 'regional train'); if (l.via && l.via.length) extra.push(`calls at ${l.via.slice(0, 4).join(', ')}${l.via.length > 4 ? ` +${l.via.length - 4}` : ''}`); }
    if (l.kind === 'ferry') extra.push('incl. boarding');
    const what = l.kind === 'road' ? `${i ? 'Continue on' : 'Take'} <b>${l.name}</b> to ${l.to.name}`
      : l.kind === 'ferry' ? `Ferry from ${l.from.name} to <b>${l.to.name}</b>`
      : l.kind === 'rail' ? `${i ? 'Change for the' : 'Take the'} train ${l.from.name} → <b>${l.to.name}</b>` : `Drive across <b>${l.name.replace('through ', '')}</b>`;
    return `<div class="dst" data-leg="${i}"><i>${icon(l)}</i><div>${what}<small>${extra.join(' · ')}</small></div></div>`;
  }).join('');
  dOut.innerHTML = `<div class="dsum">${dMode === 'car' ? '🚗' : '🚆'} ${fmtD(r.len)} · ${fmtT(r.time)}</div>`
    + `<div class="dvia">${via.length ? 'via ' + via.join(', ') + ' · ' : ''}${(r.len / straight).toFixed(2)}× the straight line · ${r.legs.length} step${r.legs.length > 1 ? 's' : ''} · found in ${ms} ms</div>`
    + rows + `<div class="dst" data-leg="end"><i>🏁</i><div>Arrive in <b>${b.name}</b></div></div><div class="dclear">✕ clear route</div>`;
  fitPoly(r.legs.flatMap(l => l.poly));
  invalidate();
}
export function clearRoute() { route = null; dOut.innerHTML = ''; invalidate(); }
dOut.addEventListener('click', e => {
  if (e.target.closest('.dclear')) return clearRoute();
  const st = e.target.closest('.dst'); if (!st || !route) return;
  if (st.dataset.leg === 'end') flyTo(route.to.x, route.to.y, cityZoom(route.to)); else fitPoly(route.legs[+st.dataset.leg].poly);
});
document.getElementById('dGo').onclick = showRoute;
for (const el of [dFrom, dTo]) el.addEventListener('keydown', e => { if (e.key === 'Enter') showRoute(); });
document.getElementById('dSwap').onclick = () => { [dFrom.value, dTo.value] = [dTo.value, dFrom.value]; if (route) showRoute(); };
for (const b of document.querySelectorAll('.dm')) b.onclick = () => { dMode = b.dataset.m; document.querySelectorAll('.dm').forEach(x => x.classList.toggle('on', x === b)); if (dFrom.value && dTo.value) showRoute(); };
document.addEventListener('click', e => {
  const b = e.target.closest('[data-dfrom],[data-dto]'); if (!b) return;
  const c = world.cities.find(q => q.id === +(b.dataset.dfrom || b.dataset.dto)); if (!c) return;
  (b.dataset.dfrom ? dFrom : dTo).value = cityLabel(c);
  document.getElementById('dirs').open = true;
  if (dFrom.value && dTo.value) showRoute(); else (b.dataset.dfrom ? dTo : dFrom).focus();
});
export function drawRoute(S) {
  if (!route) return;
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  for (const pass of [0, 1]) for (const l of route.legs) {
    ctx.beginPath();
    let lx = -1e9, ly = -1e9;
    for (let k = 0; k < l.poly.length; k += 2) {
      const [x, y] = S(l.poly[k], l.poly[k + 1]);
      if (k && k < l.poly.length - 2 && Math.abs(x - lx) + Math.abs(y - ly) < 1.5) continue;   // skip sub-pixel steps
      if (k) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      lx = x; ly = y;
    }
    if (pass === 0) { ctx.setLineDash([]); ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 9; }
    else { ctx.setLineDash(l.kind === 'ferry' ? [9, 7] : []); ctx.strokeStyle = l.kind === 'ferry' ? '#1e88e5' : l.kind === 'rail' ? '#7a3fc0' : '#3d5afe'; ctx.lineWidth = 5; }
    ctx.stroke();
  }
  ctx.setLineDash([]);
  for (const [c, col, t] of [[route.from, '#2e9d4f', 'A'], [route.to, '#d93b3b', 'B']]) {
    const [x, y] = S(c.x, c.y);
    ctx.beginPath(); ctx.arc(x, y, 10, 0, Math.PI * 2); ctx.fillStyle = col; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = '#fff'; ctx.stroke();
    ctx.font = '700 11px system-ui, sans-serif'; ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(t, x, y + 0.5);
  }
}

