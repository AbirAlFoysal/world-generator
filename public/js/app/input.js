// Map input: mouse, touch (pan / pinch), wheel and keyboard.

import { canvas, clamp, mppAt, view } from './context.js';
import { openDetail } from './details.js';
import { randomCity } from './hud.js';
import { ch, clampView, cw, invalidate, zoomAround, zoomBy } from './map.js';
import { state } from './state.js';
import { enterStreetView, svDrop, svOpen, svSetDrop } from './streetview.js';

// ------------------------------------------------------------ input
canvas.addEventListener('wheel', e => {
  e.preventDefault();
  const k = e.deltaMode === 1 ? 0.06 : e.deltaMode === 2 ? 1 : 0.0024;
  zoomBy(clamp(-e.deltaY * k, -1.2, 1.2), e.offsetX, e.offsetY);
}, { passive: false });

export const pointers = new Map();
let lastPinch = null, velo = { vx: 0, vy: 0, t: 0 };
let downAt = null;
canvas.addEventListener('pointerdown', e => {
  downAt = { x: e.clientX, y: e.clientY, t: performance.now(), n: pointers.size };
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  state.fly = null; state.inertia = null; lastPinch = null;
  velo = { vx: 0, vy: 0, t: performance.now() };
  canvas.classList.add('grabbing');
});
canvas.addEventListener('pointermove', e => {
  const p = pointers.get(e.pointerId);
  if (!p) return;
  const dx = e.clientX - p.x, dy = e.clientY - p.y;
  p.x = e.clientX; p.y = e.clientY;
  if (pointers.size === 1) {
    const m = mppAt(view.z);
    view.x -= dx * m; view.y -= dy * m; clampView();
    const now = performance.now(), dtv = Math.max(1, now - velo.t);
    velo = { vx: velo.vx * 0.6 + dx / dtv * 0.4, vy: velo.vy * 0.6 + dy / dtv * 0.4, t: now };
  } else if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    if (lastPinch) {
      const m = mppAt(view.z);
      view.x -= (mx - lastPinch.mx) * m; view.y -= (my - lastPinch.my) * m;
      zoomAround(view.z + Math.log2(d / lastPinch.d), mx, my);
    }
    lastPinch = { d, mx, my };
  }
  invalidate();
});
const up = e => {
  if (e.type === 'pointerup' && downAt && downAt.n === 0 && pointers.size === 1 && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) < 5 && performance.now() - downAt.t < 450) {
    const r = canvas.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
    if (svDrop) { const m = mppAt(view.z); enterStreetView(view.x + (mx - cw / 2) * m, view.y + (my - ch / 2) * m); }
    else { clearTimeout(clickTimer); clickTimer = setTimeout(() => openDetail(mx, my), 260); }
  }
  pointers.delete(e.pointerId);
  lastPinch = null;
  if (pointers.size === 0) {
    canvas.classList.remove('grabbing');
    if (performance.now() - velo.t < 60 && Math.hypot(velo.vx, velo.vy) > 0.15) { state.inertia = { ...velo }; invalidate(); }
  }
};
canvas.addEventListener('pointerup', up);
canvas.addEventListener('pointercancel', up);
canvas.addEventListener('dblclick', e => clearTimeout(clickTimer) || zoomBy(e.shiftKey ? -1 : 1, e.offsetX, e.offsetY));
window.addEventListener('keydown', e => {
  if (svOpen) return;
  if (e.key === 'Escape' && svDrop) { svSetDrop(false); return; }
  if (e.target.tagName === 'INPUT') return;
  const m = mppAt(view.z) * 120;
  if (e.key === '+' || e.key === '=') zoomBy(1);
  else if (e.key === '-' || e.key === '_') zoomBy(-1);
  else if (e.key === 'ArrowLeft') { view.x -= m; invalidate(); }
  else if (e.key === 'ArrowRight') { view.x += m; invalidate(); }
  else if (e.key === 'ArrowUp') { view.y -= m; invalidate(); }
  else if (e.key === 'ArrowDown') { view.y += m; invalidate(); }
  else if (e.key === 'r') randomCity();
});
let clickTimer = null;

