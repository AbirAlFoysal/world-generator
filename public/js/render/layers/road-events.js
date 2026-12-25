// What happens on the roads (../../world/parts/road-events.js), close up: every thing as a small shape in its own colour, and stripes over a closed road.
// Every draw* function paints one map tile: (ctx, world, z, X0, Y0, TW, res) = canvas, world, zoom, tile origin (m), tile width (m), pixels.

import { PROP_LIST, propColour, propVariant } from '../../world/index.js';

const OVERHEAD = new Set(['signalmast', 'signalmastlong', 'signalflat', 'signalflatlong', 'messageboard', 'tollgantry', 'racearch', 'tollbooth']);
export function drawRoadEvents(ctx, world, z, X0, Y0, TW, res) {
  if (z < 15) return;
  const mpp = TW / res, M = 90, sx = x => (x - X0) / mpp, sy = y => (y - Y0) / mpp, evs = world.roadEventsInRect(X0 - M, Y0 - M, X0 + TW + M, Y0 + TW + M);
  const lights = [];
  for (const c of world.citiesInRect(X0 - M, Y0 - M, X0 + TW + M, Y0 + TW + M)) {
    const [a, b, d, e] = world.localBounds(c, X0 - M, Y0 - M, X0 + TW + M, Y0 + TW + M), n = world.cellRange(c);
    for (let j = Math.max(-n, Math.floor(b / c.S)); j <= Math.min(n, Math.floor(e / c.S)); j++) for (let i = Math.max(-n, Math.floor(a / c.S)); i <= Math.min(n, Math.floor(d / c.S)); i++) { const cl = world.cell(c, i, j); if (cl && z > 16) lights.push(...world.trafficControl(c, cl).props, ...world.trafficControl(c, cl).middle); if (cl) evs.push(...world.streetEvents(c, cl)); }
  }
  const props = [...evs.flatMap(e => e.props), ...lights];
  for (const p of world.placesInRect(X0 - M, Y0 - M, X0 + TW + M, Y0 + TW + M)) {
    const t = p.type === 'toll' && world.plazaEvent(p); if (!t) continue; props.push(...t.props);
    const w = world.plazaHalf(t.sec), K = [[-88, t.sec.hw], [-34, w], [34, w], [88, t.sec.hw]]; ctx.beginPath(); [...K.map(([s, x]) => t.at(s, x)), ...K.reverse().map(([s, x]) => t.at(s, -x))].forEach((q, i) => ctx[i ? 'lineTo' : 'moveTo'](sx(q[0]), sy(q[1]))); ctx.closePath(); ctx.fillStyle = '#f4efe2'; ctx.fill();
  }
  ctx.save(); ctx.lineCap = 'butt';
  for (const e of evs) if (e.closed || e.lanes) {      // red and white along what is closed
    ctx.globalAlpha = 0.28; ctx.strokeStyle = e.closed ? '#c0392b' : '#e07b2c'; ctx.lineWidth = (e.closed ? e.half * 2 : 3) / mpp; const off = e.closed ? 0 : e.half - 2.2, o = [e.x + e.uy * (e.off || 0), e.y - e.ux * (e.off || 0)];
    ctx.setLineDash([2.5 / mpp, 1.5 / mpp]); ctx.beginPath(); ctx.moveTo(sx(o[0] - e.uy * off), sy(o[1] + e.ux * off)); ctx.lineTo(sx(o[0] - e.uy * off + e.ux * e.W), sy(o[1] + e.ux * off + e.uy * e.W)); ctx.stroke(); ctx.setLineDash([]);
  }
  ctx.globalAlpha = 1;
  for (const q of props) {
    const it = PROP_LIST[q[0]], look = propVariant(it, q[6]), big = look.parts.reduce((a, b) => ((b.w || b.r * 2 || 0.2) * (b.d || b.r * 2 || 0.2) > (a.w || a.r * 2 || 0.2) * (a.d || a.r * 2 || 0.2) ? b : a)), m = big.k === 'l' ? 0.5 / mpp : 0;
    const a = Math.max(m, it.rx / mpp, 0.8), b = Math.max(it.rz / mpp, 0.8); if (it.rx < 0.4 && z < 16.5) continue;
    ctx.save(); ctx.translate(sx(q[1]), sy(q[2])); ctx.rotate(Math.atan2(q[4], q[3])); ctx.globalAlpha = OVERHEAD.has(it.key) ? 0.55 : it.h < 0.2 ? 0.6 : 1; ctx.fillStyle = propColour(big.m, look.cols) || '#888';
    if (it.natural || /drift|slide|flood|oil|hole/.test(it.key)) { ctx.beginPath(); ctx.ellipse(0, 0, a, b, 0, 0, 7); ctx.fill(); } else if (/^signal(mast|flat)/.test(it.key)) ctx.fillRect(-a, -b, a, b * 2);      // the arm reaches over the road only
    else { ctx.fillRect(-a, -b, a * 2, b * 2); if (it.h > 0.6 && a > 2.5) { ctx.strokeStyle = 'rgba(50,45,60,0.45)'; ctx.lineWidth = Math.max(0.6, 0.08 / mpp); ctx.strokeRect(-a, -b, a * 2, b * 2); } }
    ctx.restore();
  }
  ctx.restore();
}
