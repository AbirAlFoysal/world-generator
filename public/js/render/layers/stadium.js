// A stadium on the map, from its plan (world/parts/stadiums.js). The canvas is turned into the frame of the block, so everything is drawn in metres.

import { ROW } from '../../world/index.js';

const TAU = Math.PI * 2;
export function drawStadium(ctx, world, f, S, z, mpp, X0, Y0) {
  const o = world.rigid(f, S.cx, S.cy, [0, 0]), a = world.rigid(f, S.cx + 1, S.cy, [0, 0]), b = world.rigid(f, S.cx, S.cy + 1, [0, 0]);
  ctx.save(); ctx.transform((a[0] - o[0]) / mpp, (a[1] - o[1]) / mpp, (b[0] - o[0]) / mpp, (b[1] - o[1]) / mpp, (o[0] - X0) / mpp, (o[1] - Y0) / mpp);
  const px = mpp, on = (g, e, d) => e ? [g.x1 + g.nx1 * d, g.y1 + g.ny1 * d] : [g.x0 + g.nx0 * d, g.y0 + g.ny0 * d];
  const fill = (pts, col) => { ctx.beginPath(); pts.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.closePath(); ctx.fillStyle = col; ctx.fill(); };
  const band = (g, d0, d1, col) => { fill([on(g, 0, d0), on(g, 1, d0), on(g, 1, d1), on(g, 0, d1)], col); };
  const line = (pts, w, col) => { ctx.beginPath(); pts.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.strokeStyle = col; ctx.lineWidth = w; ctx.stroke(); };
  const rect = (r, col) => { ctx.fillStyle = col; ctx.fillRect(r[0] - S.cx, r[1] - S.cy, r[2] - r[0], r[3] - r[1]); };
  ctx.lineCap = 'butt'; ctx.lineJoin = 'round';
  // the grounds: apron, ring road, roads, car parks, training grounds
  const ring = d => S.segs.map(g => on(g, 0, d)); fill(ring(S.dr + S.road), '#ffffff'); fill(ring(S.dr), '#e4dfd3');
  for (const [x0, y0, x1, y1, w] of S.roads) line([[x0 - S.cx, y0 - S.cy], [x1 - S.cx, y1 - S.cy]], w, '#ffffff');
  for (const r of S.lots) { rect(r, '#d8d6d4'); if (z >= 16) for (let x = r[0] + 3; x < r[2] - 2; x += 2.6) line([[x - S.cx, r[1] + 1 - S.cy], [x - S.cx, Math.min(r[3], r[1] + 5.5) - S.cy]], 0.25, '#ffffff'); }
  for (const r of S.pitches) { rect(r, '#8fcf7e'); if (z >= 14) { const w = Math.max(0.3, 0.7 * px), x = r[0] - S.cx, y = r[1] - S.cy, W = r[2] - r[0], H = r[3] - r[1]; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = w; ctx.strokeRect(x + 3, y + 3, W - 6, H - 6); line(W > H ? [[x + W / 2, y + 3], [x + W / 2, y + H - 3]] : [[x + 3, y + H / 2], [x + W - 3, y + H / 2]], w, '#ffffff'); } }
  for (const r of S.courts) { rect(r, S.kind === 'tennis' ? S.field.out : '#7fb98f'); if (z >= 15 && S.kind === 'tennis') { const u = (r[0] + r[2]) / 2, v = (r[1] + r[3]) / 2; rect([u - 11.9, v - 5.5, u + 11.9, v + 5.5], S.field.court); ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(0.1, 0.6 * px); ctx.strokeRect(u - 11.9 - S.cx, v - 5.5 - S.cy, 23.8, 11); } }
  // the field and its markings
  fill(ring(0), S.kind === 'tennis' ? S.field.out : S.kind === 'speedway' ? '#8b8e92' : S.kind === 'baseball' ? '#c08a62' : '#6fb95c');
  if (z >= 13) for (const m of [...S.field.marks].sort((p, q) => p[p.length - 1] - q[q.length - 1])) {
    const k = m[0], col = k === 'n' ? m[6] : m[m.length - 2], w = w0 => Math.max(w0, 0.6 * px); if (z < 14 && k !== 'p' && k !== 'e' && k !== 'r') continue; if (z < 16 && k === 'n') continue;
    if (k === 'p') { const P = []; for (let i = 0; i < m[1].length; i += 2) P.push([m[1][i], m[1][i + 1]]); fill(P, col); }
    else if (k === 'e') { ctx.beginPath(); ctx.ellipse(m[1], m[2], m[3], m[4], 0, 0, TAU); ctx.fillStyle = col; ctx.fill(); }
    else if (k === 'r') { ctx.beginPath(); ctx.ellipse(m[1], m[2], m[3], m[4], 0, m[7], m[8]); ctx.ellipse(m[1], m[2], m[5], m[6], 0, m[8], m[7], true); ctx.closePath(); ctx.fillStyle = col; ctx.fill(); }
    else if (k === 'l') line([[m[1], m[2]], [m[3], m[4]]], w(m[5]), col);
    else if (k === 'a') { ctx.beginPath(); ctx.arc(m[1], m[2], m[3], m[4], m[5], m[5] < m[4]); ctx.strokeStyle = col; ctx.lineWidth = w(m[6]); ctx.stroke(); }
    else if (k === 'o') { const [, A, B, r] = m; ctx.beginPath(); ctx.moveTo(A - r, -B); ctx.arcTo(A, -B, A, -B + r, r); ctx.arcTo(A, B, A - r, B, r); ctx.arcTo(-A, B, -A, B - r, r); ctx.arcTo(-A, -B, -A + r, -B, r); ctx.closePath(); ctx.strokeStyle = col; ctx.lineWidth = w(m[4]); ctx.stroke(); }
    else if (k === 'n') { ctx.save(); ctx.translate(m[2], m[3]); ctx.rotate(m[5] * Math.PI / 2); ctx.fillStyle = col; ctx.font = `bold ${m[4]}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(m[1], 0, 0); ctx.restore(); }
  }
  // the stands: seats in the club's colours, a paler roof over them, the ways in
  S.segs.forEach((g, i) => {
    const D = g.n * ROW, car = g.way && g.way.kind === 'car';
    if (g.n) {
      band(g, 0, D + 0.4, '#cdc6bb'); if (z >= 14) band(g, g.from * ROW, D - 0.6, i % 6 === 3 ? S.club[1] : S.club[0]);
      if (z >= 16) for (let k = g.from + 1; k < g.n; k++) line([on(g, 0, k * ROW), on(g, 1, k * ROW)], Math.max(0.2, 0.4 * px), 'rgba(255,255,255,0.45)');
      if (g.roof) { ctx.globalAlpha = 0.85; band(g, D * g.roof, D + 0.9, '#eceef0'); ctx.globalAlpha = 1; }
      line([on(g, 0, D + 0.4), on(g, 1, D + 0.4)], Math.max(0.4, 0.8 * px), '#8d877d');
    } else line([on(g, 0, 1.4), on(g, 1, 1.4)], Math.max(0.3, 0.8 * px), '#8d877d');
    if (g.way && z >= 14) { const d = g.n ? D + 0.5 : 1.6; band(g, -0.2, d, car ? '#5a5d62' : '#efe8d8'); }
  });
  if (z >= 16) for (const g of S.segs) {
    if (!g.way || g.way.kind === 'players') continue;
    const d = (g.n ? g.n * ROW : 1.4) + 5, p = on(g, 0, d), q = on(g, 1, d), s = g.way.kind === 'car' ? 'Vehicles' : g.way.name.replace('Gate ', ''), h = 11 * px;
    ctx.save(); ctx.translate((p[0] + q[0]) / 2, (p[1] + q[1]) / 2); ctx.rotate(-Math.atan2(a[1] - o[1], a[0] - o[0]));      // upright on the map
    ctx.font = `bold ${h}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = h * 0.28; ctx.strokeStyle = '#ffffff'; ctx.strokeText(s, 0, 0); ctx.fillStyle = g.way.kind === 'car' ? '#a06a00' : '#2d4d86'; ctx.fillText(s, 0, 0); ctx.restore();
  }
  for (const [u, v] of S.masts) { ctx.beginPath(); ctx.arc(u - S.cx, v - S.cy, Math.max(1.2, 1.2 * px), 0, TAU); ctx.fillStyle = '#5b6066'; ctx.fill(); }
  ctx.restore();
}
