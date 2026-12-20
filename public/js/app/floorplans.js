// Floor plans in the details panel: per-storey plan, hover tips, full-screen view.

import { SeedPlan } from '../plan/index.js';
import { detailBody, detailBox } from './context.js';
import { details } from './details.js';
import { world } from './map.js';
import { state } from './state.js';

// ------------------------------------------------------------------ floor plans (click a floor row)
export const planTip = document.createElement('div'); planTip.id = 'planTip'; document.body.appendChild(planTip);
const planFull = document.createElement('div'); planFull.id = 'planFull'; document.body.appendChild(planFull);
function planFor(fi) {
  const P = state.sel, SP = SeedPlan;
  if (!P || !SP) return null;
  let S = null;
  if (P.k === 'building') { const e = P.fp && P.fp[fi]; if (!e || e.lvl === '⇅') return null; S = SP.specFor(world, P.c, P.b, P.bi, e); }
  else if (P.k === 'farmbld' || P.k === 'placebld') S = SP.specForPlace(world, P.b, P.f || P.p, fi, P.T);
  if (!S) return null;
  const t0 = performance.now(), plan = SP.make(S);
  plan.ms = performance.now() - t0;
  return plan;
}
function planHead(plan) {
  const S = plan.S, sm = SeedPlan.summary(plan), lvl = S.lvl === 'G' ? 'Ground floor' : S.lvl === 'Roof' ? 'Roof plan' : /^B/.test(S.lvl) ? 'Basement ' + S.lvl : 'Floor ' + S.lvl;
  const clear = S.H ? (S.H - (plan.kind === 'office' || plan.kind === 'lobby' ? 0.95 : S.H > 4.5 ? 0.6 : 0.3)) : 0;
  return `<div class="ph"><b>${lvl}</b> · ${plan.W.toFixed(1)} × ${plan.D.toFixed(1)} m (${sm.area.toLocaleString()} m²)${S.H ? ` · floor-to-floor ${S.H.toFixed(2)} m, clear ceiling ≈ ${clear.toFixed(2)} m` : ''} · ${sm.rooms} spaces · ${sm.items.toLocaleString()} pieces${sm.notes.length ? ' · ' + sm.notes.join(' · ') : ''}</div>`;
}
function mountPlan(box, plan) {
  const g = SeedPlan.svg(plan);
  box._plan = plan; box._hov = g.hov;
  box.querySelector('.pc').innerHTML = g.html;
  const svgEl = box.querySelector('svg');
  const vb0 = svgEl.getAttribute('viewBox').split(' ').map(Number);
  let vb = vb0.slice();
  const setVB = () => svgEl.setAttribute('viewBox', vb.map(v => v.toFixed(2)).join(' '));
  svgEl.addEventListener('wheel', e => {
    e.preventDefault();
    const r = svgEl.getBoundingClientRect(), k = e.deltaY > 0 ? 1.2 : 1 / 1.2;
    const s = Math.max(vb[2] / r.width, vb[3] / r.height), ox = (r.width - vb[2] / s) / 2, oy = (r.height - vb[3] / s) / 2;
    const px = vb[0] + (e.clientX - r.left - ox) * s, py = vb[1] + (e.clientY - r.top - oy) * s;
    const nw = Math.min(vb0[2] * 1.5, Math.max(2, vb[2] * k)), nh = nw * vb[3] / vb[2];
    vb = [px - (px - vb[0]) * nw / vb[2], py - (py - vb[1]) * nh / vb[3], nw, nh];
    setVB();
  }, { passive: false });
  let drag = null;
  svgEl.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, vb: vb.slice() }; svgEl.setPointerCapture(e.pointerId); });
  svgEl.addEventListener('pointermove', e => {
    if (!drag) return;
    const r = svgEl.getBoundingClientRect(), s = Math.max(vb[2] / r.width, vb[3] / r.height);
    vb[0] = drag.vb[0] - (e.clientX - drag.x) * s; vb[1] = drag.vb[1] - (e.clientY - drag.y) * s; setVB();
  });
  svgEl.addEventListener('pointerup', () => { drag = null; });
  svgEl.addEventListener('dblclick', e => { e.stopPropagation(); vb = vb0.slice(); setVB(); });
}
function planBox(plan, full) {
  const box = document.createElement('div');
  box.className = full ? 'planbox full' : 'planbox';
  box.innerHTML = `${planHead(plan)}<div class="pt">${full ? '<button class="pclose" title="Close">×</button>' : '<button class="pbig" title="Open large">⤢ enlarge</button>'}<span>hover anything for sizes & heights · scroll to zoom · drag to pan · double-click to reset</span></div><div class="pc"></div>`;
  mountPlan(box, plan);
  return box;
}
function planHover(e) {
  const box = e.target.closest && e.target.closest('.planbox');
  const el = box && e.target.closest('[data-h]');
  if (!el || !box._plan) { planTip.style.display = 'none'; return; }
  const h = box._hov[+el.getAttribute('data-h')];
  planTip.innerHTML = SeedPlan.describe(box._plan, h);
  planTip.style.display = 'block';
  const x = Math.min(e.clientX + 14, innerWidth - planTip.offsetWidth - 8), y = Math.min(e.clientY + 14, innerHeight - planTip.offsetHeight - 8);
  planTip.style.left = x + 'px'; planTip.style.top = y + 'px';
}
detailBody.addEventListener('mousemove', planHover);
planFull.addEventListener('mousemove', planHover);
detailBody.addEventListener('mouseleave', () => { planTip.style.display = 'none'; });
detailBody.addEventListener('click', e => {
  const big = e.target.closest('.pbig');
  if (big) { const box = big.closest('.planbox'); planFull.innerHTML = ''; planFull.appendChild(planBox(box._plan, true)); planFull.style.display = 'flex'; return; }
  const back = e.target.closest('.pback');
  if (back && back._prev) { state.sel = state.pick = back._prev.pick; detailBody.innerHTML = back._prev.html; e.preventDefault(); return; }
  const pb = e.target.closest('.fl[data-pb]');
  if (pb && state.sel && (state.sel.k === 'farm' || state.sel.k === 'place')) {
    const prev = { pick: state.sel, html: detailBody.innerHTML }, b = state.sel.L.B[+pb.getAttribute('data-pb')];
    const owner = state.sel.k === 'farm' ? { f: state.sel.f } : { p: state.sel.p };
    state.sel = state.pick = Object.assign({ k: state.sel.k === 'farm' ? 'farmbld' : 'placebld', b }, owner);
    detailBody.innerHTML = `<div class="t">${b[5]}</div><div class="s"><a href="#" class="pback">← back to ${(owner.f || owner.p).name}</a> · ${b[4]} storey${b[4] > 1 ? 's' : ''} · ${Math.round(b[2] - b[0])} × ${Math.round(b[3] - b[1])} m</div>` + details();
    detailBody.querySelector('.pback')._prev = prev;
    e.preventDefault();
    return;
  }
  const row = e.target.closest('.fl[data-fi]');
  if (!row) return;
  const open = row.nextElementSibling && row.nextElementSibling.classList.contains('planbox');
  detailBody.querySelectorAll('.planbox').forEach(b => b.remove());
  detailBody.querySelectorAll('.fl.on').forEach(r => r.classList.remove('on'));
  planTip.style.display = 'none';
  if (open) return;
  row.classList.add('on');
  let box;
  try {
    if (!SeedPlan) throw new Error('the floor-plan module (js/plan) did not load – press Ctrl+Shift+R to reload the page');
    const plan = planFor(+row.getAttribute('data-fi'));
    if (!plan) throw new Error('no plan for this level');
    box = planBox(plan, false);
  } catch (err) {
    console.error(err);
    box = document.createElement('div'); box.className = 'planbox';
    box.innerHTML = `<div class="ph" style="color:#b03030">Could not draw this floor: ${String(err && err.message || err).replace(/</g, '&lt;')}</div>`;
  }
  row.after(box);
  // keep the clicked row and its plan in view inside the scrolling panel
  requestAnimationFrame(() => {
    const d0 = detailBox.getBoundingClientRect().top - detailBox.scrollTop;
    const top = row.getBoundingClientRect().top - d0, bottom = box.getBoundingClientRect().bottom - d0;
    const vis = detailBox.clientHeight;
    if (bottom > detailBox.scrollTop + vis || top < detailBox.scrollTop) detailBox.scrollTo({ top: Math.max(0, Math.min(top - 8, bottom - vis + 8)), behavior: 'smooth' });
  });
});
planFull.addEventListener('click', e => { if (e.target === planFull || e.target.closest('.pclose')) { planFull.style.display = 'none'; planTip.style.display = 'none'; } });
window.addEventListener('keydown', e => { if (e.key === 'Escape') { planFull.style.display = 'none'; planTip.style.display = 'none'; } });
window.__seedmapPlan = fi => { const row = detailBody.querySelector(`.fl[data-fi="${fi}"]`); if (row) row.click(); return !!row; };
window.addEventListener('keydown', e => { if (e.key === 'Escape') detailBox.style.display = 'none'; });

