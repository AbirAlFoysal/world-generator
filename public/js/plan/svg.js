// Drawing a plan as SVG, and describing it in words.

import { FIN, clamp, cm, r10 } from './core.js';

// ------------------------------------------------------------------ drawing (SVG)
const shade = (hex, k) => { if (!hex || hex[0] !== '#') return '#888'; const n = parseInt(hex.slice(1), 16); const f = v => Math.max(0, Math.min(255, Math.round(v * k))); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; };
export function svg(P, opt) {
  opt = opt || {};
  const pad = 2.2, minY = Math.min(0, ...P.ext.map(e => e.y)), maxY = Math.max(P.D, ...P.ext.map(e => e.y + e.h));
  const minX = Math.min(0, ...P.ext.map(e => e.x)), maxX = Math.max(P.W, ...P.ext.map(e => e.x + e.w));
  const vw = maxX - minX + pad * 2, vh = maxY - minY + pad * 2;
  const o = [], hov = [];
  const H = (i, extra) => `data-h="${hov.push(i) - 1}"${extra || ''}`;
  const f2 = v => Math.round(v * 100) / 100;
  o.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${f2(minX - pad)} ${f2(minY - pad)} ${f2(vw)} ${f2(vh)}" class="plan" preserveAspectRatio="xMidYMid meet">`);
  o.push(`<defs><pattern id="hatch" width="0.4" height="0.4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="0.4" stroke="#bbb" stroke-width="0.06"/></pattern></defs>`);
  // rooms (floors)
  for (const R of P.rooms) o.push(`<rect x="${f2(R.x)}" y="${f2(R.y)}" width="${f2(R.w)}" height="${f2(R.h)}" fill="${FIN[R.fin] ? FIN[R.fin][0] : '#eee'}" ${H({ room: R })} class="rm"/>`);
  // markings (courts, parking aisles, prayer rows, ridges)
  for (const m of P.marks) {
    if (m.line) o.push(`<line x1="${f2(m.x)}" y1="${f2(m.y)}" x2="${f2(m.x2)}" y2="${f2(m.y2)}" stroke="#5b4a3a" stroke-width="0.12" ${H({ mark: m })}/>`);
    else if (m.circle) o.push(`<circle cx="${f2(m.x + m.w / 2)}" cy="${f2(m.y + m.h / 2)}" r="${f2(m.w / 2)}" fill="none" stroke="#4a6fd8" stroke-width="0.04" stroke-dasharray="0.15 0.1" ${H({ mark: m })}/>`);
    else if (m.rink) o.push(`<rect x="${f2(m.x)}" y="${f2(m.y)}" width="${f2(m.w)}" height="${f2(m.h)}" rx="${f2(Math.min(8.5, m.h / 3))}" fill="#eef7fb" stroke="#c0392b" stroke-width="0.15" ${H({ mark: m })}/><line x1="${f2(m.x + m.w / 2)}" y1="${f2(m.y)}" x2="${f2(m.x + m.w / 2)}" y2="${f2(m.y + m.h)}" stroke="#c0392b" stroke-width="0.3"/>`);
    else if (/court/i.test(m.n)) o.push(`<rect x="${f2(m.x)}" y="${f2(m.y)}" width="${f2(m.w)}" height="${f2(m.h)}" fill="#d9a35f" fill-opacity="0.35" stroke="#fff" stroke-width="0.08" ${H({ mark: m })}/><line x1="${f2(m.w > m.h ? m.x + m.w / 2 : m.x)}" y1="${f2(m.w > m.h ? m.y : m.y + m.h / 2)}" x2="${f2(m.w > m.h ? m.x + m.w / 2 : m.x + m.w)}" y2="${f2(m.w > m.h ? m.y + m.h : m.y + m.h / 2)}" stroke="#fff" stroke-width="0.08"/><circle cx="${f2(m.x + m.w / 2)}" cy="${f2(m.y + m.h / 2)}" r="${f2(Math.min(m.w, m.h) * 0.12)}" fill="none" stroke="#fff" stroke-width="0.08"/>`);
    else o.push(`<rect x="${f2(m.x)}" y="${f2(m.y)}" width="${f2(m.w)}" height="${f2(m.h)}" fill="${/aisle|lane|Walkway|passage/i.test(m.n) ? '#f3e7a6' : /gate|turnstile/i.test(m.n) ? '#555' : '#000'}" fill-opacity="${/aisle|lane|Walkway|passage/i.test(m.n) ? 0.35 : /row/i.test(m.n) ? 0.25 : 0.6}" ${H({ mark: m })}/>`);
  }
  // furniture
  const lay = k => k === 'rug' || k === 'bay' ? 0 : k === 'void' ? 1 : k === 'lamp' ? 3 : 2;
  for (const it of P.items.slice().sort((a, b) => lay(a.k) - lay(b.k))) o.push(drawItem(it, H, f2));
  // walls
  const wallW = 0.12;
  for (const R of P.rooms) if (R.walls && !R.ext) o.push(`<rect x="${f2(R.x)}" y="${f2(R.y)}" width="${f2(R.w)}" height="${f2(R.h)}" fill="none" stroke="#3a3a3a" stroke-width="${wallW}" pointer-events="none"/>`);
  for (const R of P.ext) o.push(`<rect x="${f2(R.x)}" y="${f2(R.y)}" width="${f2(R.w)}" height="${f2(R.h)}" fill="none" stroke="#666" stroke-width="0.06" pointer-events="none"/>`);
  o.push(`<rect x="0" y="0" width="${f2(P.W)}" height="${f2(P.D)}" fill="none" stroke="#222" stroke-width="0.3" pointer-events="none"/>`);
  // windows
  for (const w of P.wins) o.push(`<line x1="${f2(w.x0)}" y1="${f2(w.y0)}" x2="${f2(w.x1)}" y2="${f2(w.y1)}" stroke="#ffffff" stroke-width="0.32"/><line x1="${f2(w.x0)}" y1="${f2(w.y0)}" x2="${f2(w.x1)}" y2="${f2(w.y1)}" stroke="#6aaed6" stroke-width="0.1" ${H({ win: w })}/>`);
  // doors: gap + swing arc
  for (const d of P.doors) {
    const R = d.into, gapCol = FIN[R.fin] ? FIN[R.fin][0] : '#eee';
    o.push(`<line x1="${f2(d.x0)}" y1="${f2(d.y0)}" x2="${f2(d.x1)}" y2="${f2(d.y1)}" stroke="${gapCol}" stroke-width="${d.kind === 'main' || d.kind === 'ext' || d.kind === 'dock' || d.kind === 'balc' ? 0.34 : 0.16}" ${H({ door: d })}/>`);
    if (d.kind === 'lift' || d.into.t === 'lift') o.push(`<line x1="${f2(d.x0)}" y1="${f2(d.y0)}" x2="${f2(d.x1)}" y2="${f2(d.y1)}" stroke="#8a9096" stroke-width="0.09" pointer-events="none"/>`);
    else if (d.kind !== 'dock' && d.w <= 1.3) {
      // swing into the room: hinge at x0/y0
      const inside = d.vert ? (Math.abs(d.x0 - R.x) < 0.05 ? 1 : -1) : (Math.abs(d.y0 - R.y) < 0.05 ? 1 : -1);
      const hx = d.x0, hy = d.y0, ex = d.vert ? hx + inside * d.w : hx, ey = d.vert ? hy : hy + inside * d.w;
      o.push(`<path d="M${f2(hx)},${f2(hy)} L${f2(ex)},${f2(ey)} A${f2(d.w)},${f2(d.w)} 0 0 ${d.vert ? (inside > 0 ? 1 : 0) : (inside > 0 ? 0 : 1)} ${f2(d.x1)},${f2(d.y1)}" fill="none" stroke="#777" stroke-width="0.04" pointer-events="none"/>`);
    } else if (d.kind === 'dock' || d.w > 1.3) o.push(`<line x1="${f2(d.x0)}" y1="${f2(d.y0)}" x2="${f2(d.x1)}" y2="${f2(d.y1)}" stroke="#777" stroke-width="0.05" stroke-dasharray="0.2 0.15" pointer-events="none"/>`);
  }
  // labels
  const fs = clamp(Math.max(vw, vh) / 55, 0.35, 3.0);
  for (const R of P.rooms) {
    if ((R.ext && R.t !== 'balcony') || R.part) continue;
    const big = R.w > fs * 4.5 && R.h > fs * 2.2;
    if (!big) continue;
    const name = R.n.length > 26 ? R.n.slice(0, 25) + '…' : R.n;
    o.push(`<text x="${f2(R.x + R.w / 2)}" y="${f2(R.y + R.h / 2)}" font-size="${f2(Math.min(fs, R.w / Math.max(6, name.length) * 1.7))}" text-anchor="middle" class="rl">${esc(name)}</text>`);
    if (R.h > fs * 3.4 && !R.ext) o.push(`<text x="${f2(R.x + R.w / 2)}" y="${f2(R.y + R.h / 2 + fs * 1.05)}" font-size="${f2(fs * 0.75)}" text-anchor="middle" class="ra">${Math.round(R.w * R.h)} m²</text>`);
  }
  for (const l of P.labels) o.push(`<text x="${f2(l.x)}" y="${f2(l.y)}" font-size="${f2(fs * 0.8)}" text-anchor="middle" class="flb">${esc(l.t)}</text>`);
  // street side & scale bar
  o.push(`<text x="${f2(P.W / 2)}" y="${f2(maxY + pad * 0.75)}" font-size="${f2(fs * 0.8)}" text-anchor="middle" fill="#888">▼ street / entrance side</text>`);
  const sb = P.W > 60 ? 10 : P.W > 25 ? 5 : P.W > 10 ? 2 : 1;
  o.push(`<line x1="0" y1="${f2(minY - pad * 0.45)}" x2="${sb}" y2="${f2(minY - pad * 0.45)}" stroke="#333" stroke-width="${f2(fs * 0.15)}"/><text x="${f2(sb + fs * 0.4)}" y="${f2(minY - pad * 0.45 + fs * 0.3)}" font-size="${f2(fs * 0.8)}" fill="#555">${sb} m</text>`);
  o.push('</svg>');
  return { html: o.join(''), hov };
}
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function drawItem(it, H, f2) {
  const { x, y, w, h, c, k, s } = it, hd = H({ item: it });
  const st = c === 'none' ? 'none' : shade(c, 0.72), R = (xx, yy, ww, hh, fill, extra) => `<rect x="${f2(xx)}" y="${f2(yy)}" width="${f2(ww)}" height="${f2(hh)}" fill="${fill}" stroke="${st}" stroke-width="0.03"${extra || ''}/>`;
  const g = inner => `<g ${hd} class="it">${inner}</g>`;
  switch (k) {
    case 'bed': {
      // pillows at the head (wall side)
      const pw = Math.min(0.55, (s === 'N' || s === 'S' ? w : h) / 2 - 0.06), ps = [];
      const n = (s === 'N' || s === 'S' ? w : h) > 1.2 ? 2 : 1;
      for (let i = 0; i < n; i++) {
        const a = (s === 'N' || s === 'S' ? w : h) * (i + 0.5) / n - pw / 2;
        if (s === 'N') ps.push(R(x + a, y + 0.08, pw, 0.35, '#fff')); else if (s === 'S') ps.push(R(x + a, y + h - 0.43, pw, 0.35, '#fff'));
        else if (s === 'W') ps.push(R(x + 0.08, y + a, 0.35, pw, '#fff')); else ps.push(R(x + w - 0.43, y + a, 0.35, pw, '#fff'));
      }
      const fold = s === 'N' ? `<line x1="${f2(x)}" y1="${f2(y + h * 0.35)}" x2="${f2(x + w)}" y2="${f2(y + h * 0.35)}" stroke="${st}" stroke-width="0.03"/>` : s === 'S' ? `<line x1="${f2(x)}" y1="${f2(y + h * 0.65)}" x2="${f2(x + w)}" y2="${f2(y + h * 0.65)}" stroke="${st}" stroke-width="0.03"/>` : s === 'W' ? `<line x1="${f2(x + w * 0.35)}" y1="${f2(y)}" x2="${f2(x + w * 0.35)}" y2="${f2(y + h)}" stroke="${st}" stroke-width="0.03"/>` : `<line x1="${f2(x + w * 0.65)}" y1="${f2(y)}" x2="${f2(x + w * 0.65)}" y2="${f2(y + h)}" stroke="${st}" stroke-width="0.03"/>`;
      return g(R(x, y, w, h, c, ' rx="0.06"') + fold + ps.join(''));
    }
    case 'sofa': {
      const b = 0.22, back = s === 'N' ? R(x, y, w, b, shade(c, 0.85)) : s === 'S' ? R(x, y + h - b, w, b, shade(c, 0.85)) : s === 'W' ? R(x, y, b, h, shade(c, 0.85)) : R(x + w - b, y, b, h, shade(c, 0.85));
      return g(R(x, y, w, h, c, ' rx="0.1"') + back);
    }
    case 'chair': return g(R(x, y, w, h, c, ' rx="0.08"'));
    case 'chair2': return g(R(x, y, w, h, c, ' rx="0.18"') + R(x + w * 0.18, y + h * 0.18, w * 0.64, h * 0.64, shade(c, 1.12), ' rx="0.1"'));
    case 'rtable': return g(`<ellipse cx="${f2(x + w / 2)}" cy="${f2(y + h / 2)}" rx="${f2(w / 2)}" ry="${f2(h / 2)}" fill="${c}" stroke="${st}" stroke-width="0.03"/>`);
    case 'plant': return g(`<circle cx="${f2(x + w / 2)}" cy="${f2(y + h / 2)}" r="${f2(w / 2)}" fill="${c}" stroke="#4f7a40" stroke-width="0.03"/><circle cx="${f2(x + w / 2)}" cy="${f2(y + h / 2)}" r="${f2(w / 5)}" fill="#4f7a40"/>`);
    case 'wc': return g(R(x, y, w, h, c, ' rx="0.05"') + `<ellipse cx="${f2(x + w / 2)}" cy="${f2(y + h / 2)}" rx="${f2(Math.min(w, h) * 0.38)}" ry="${f2(Math.max(w, h) * 0.32)}" fill="#fff" stroke="${st}" stroke-width="0.03" transform="${w > h ? `rotate(90 ${f2(x + w / 2)} ${f2(y + h / 2)})` : ''}"/>`);
    case 'basin': case 'sink': return g(R(x, y, w, h, c) + `<rect x="${f2(x + w * 0.15)}" y="${f2(y + h * 0.18)}" width="${f2(w * 0.7)}" height="${f2(h * 0.64)}" rx="0.08" fill="#fff" stroke="${st}" stroke-width="0.03"/>`);
    case 'bath': return g(R(x, y, w, h, c, ' rx="0.12"') + `<rect x="${f2(x + 0.08)}" y="${f2(y + 0.08)}" width="${f2(w - 0.16)}" height="${f2(h - 0.16)}" rx="0.25" fill="#fff" stroke="${st}" stroke-width="0.03"/>`);
    case 'shower': return g(R(x, y, w, h, c) + `<line x1="${f2(x)}" y1="${f2(y)}" x2="${f2(x + w)}" y2="${f2(y + h)}" stroke="${st}" stroke-width="0.03"/><line x1="${f2(x + w)}" y1="${f2(y)}" x2="${f2(x)}" y2="${f2(y + h)}" stroke="${st}" stroke-width="0.03"/>`);
    case 'hob': { const cs = []; const n = 2; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) cs.push(`<circle cx="${f2(x + w * (i + 0.5) / n)}" cy="${f2(y + h * (j + 0.5) / n)}" r="${f2(Math.min(w, h) * 0.17)}" fill="none" stroke="#999" stroke-width="0.03"/>`); return g(R(x, y, w, h, c) + cs.join('')); }
    case 'car': case 'truck': { const ws = w > h ? `<rect x="${f2(x + w * (s === 'W' ? 0.62 : 0.2))}" y="${f2(y + h * 0.12)}" width="${f2(w * 0.16)}" height="${f2(h * 0.76)}" fill="#cfe3ec"/>` : `<rect x="${f2(x + w * 0.12)}" y="${f2(y + h * (s === 'S' ? 0.62 : 0.2))}" width="${f2(w * 0.76)}" height="${f2(h * 0.16)}" fill="#cfe3ec"/>`; return g(R(x, y, w, h, c, ' rx="0.3"') + ws); }
    case 'stair': {
      const n = Math.max(4, Math.round((s === 'v' ? h : w) / 0.27)), ls = [];
      for (let i = 1; i < n; i++) ls.push(s === 'v' ? `<line x1="${f2(x)}" y1="${f2(y + h * i / n)}" x2="${f2(x + w)}" y2="${f2(y + h * i / n)}" stroke="#999" stroke-width="0.025"/>` : `<line x1="${f2(x + w * i / n)}" y1="${f2(y)}" x2="${f2(x + w * i / n)}" y2="${f2(y + h)}" stroke="#999" stroke-width="0.025"/>`);
      const mid = s === 'v' ? `<line x1="${f2(x + w / 2)}" y1="${f2(y)}" x2="${f2(x + w / 2)}" y2="${f2(y + h)}" stroke="#888" stroke-width="0.04"/>` : `<line x1="${f2(x)}" y1="${f2(y + h / 2)}" x2="${f2(x + w)}" y2="${f2(y + h / 2)}" stroke="#888" stroke-width="0.04"/>`;
      return g(R(x, y, w, h, c) + ls.join('') + (Math.min(w, h) > 1.6 ? mid : ''));
    }
    case 'lift': return g(R(x, y, w, h, c) + `<line x1="${f2(x)}" y1="${f2(y)}" x2="${f2(x + w)}" y2="${f2(y + h)}" stroke="#888" stroke-width="0.04"/><line x1="${f2(x + w)}" y1="${f2(y)}" x2="${f2(x)}" y2="${f2(y + h)}" stroke="#888" stroke-width="0.04"/>`);
    case 'rack': { const ls = []; const vert = h > w; const L = vert ? h : w; for (let a = 2.8; a < L; a += 2.8) ls.push(vert ? `<line x1="${f2(x)}" y1="${f2(y + a)}" x2="${f2(x + w)}" y2="${f2(y + a)}" stroke="#7a3d14" stroke-width="0.06"/>` : `<line x1="${f2(x + a)}" y1="${f2(y)}" x2="${f2(x + a)}" y2="${f2(y + h)}" stroke="#7a3d14" stroke-width="0.06"/>`); return g(R(x, y, w, h, c) + (vert ? `<line x1="${f2(x + w / 2)}" y1="${f2(y)}" x2="${f2(x + w / 2)}" y2="${f2(y + h)}" stroke="#7a3d14" stroke-width="0.04"/>` : '') + ls.join('')); }
    case 'bay': return g(`<rect x="${f2(x)}" y="${f2(y)}" width="${f2(w)}" height="${f2(h)}" fill="none" stroke="#fff" stroke-width="0.1"/>`);
    case 'rug': return g(`<rect x="${f2(x)}" y="${f2(y)}" width="${f2(w)}" height="${f2(h)}" fill="${c}" fill-opacity="0.55" rx="0.05"/>`);
    case 'void': return g(`<rect x="${f2(x)}" y="${f2(y)}" width="${f2(w)}" height="${f2(h)}" fill="url(#hatch)" stroke="#999" stroke-width="0.05" stroke-dasharray="0.3 0.2"/>`);
    case 'parapet': return `<rect x="${f2(x)}" y="${f2(y)}" width="${f2(w)}" height="${f2(h)}" fill="none" stroke="#999" stroke-width="0.12" ${hd}/>`;
    case 'pool': { const ls = [], n = Math.round((w > h ? h : w) / 2.5); for (let i = 1; i < n; i++) ls.push(w > h ? `<line x1="${f2(x + 1)}" y1="${f2(y + h * i / n)}" x2="${f2(x + w - 1)}" y2="${f2(y + h * i / n)}" stroke="#fff" stroke-width="0.1" stroke-dasharray="0.6 0.3"/>` : `<line x1="${f2(x + w * i / n)}" y1="${f2(y + 1)}" x2="${f2(x + w * i / n)}" y2="${f2(y + h - 1)}" stroke="#fff" stroke-width="0.1" stroke-dasharray="0.6 0.3"/>`); return g(R(x, y, w, h, c) + ls.join('')); }
    case 'solar': return g(R(x, y, w, h, c) + (w > 3 ? `<line x1="${f2(x)}" y1="${f2(y + h / 2)}" x2="${f2(x + w)}" y2="${f2(y + h / 2)}" stroke="#8ea2c8" stroke-width="0.03"/>` : `<line x1="${f2(x + w / 2)}" y1="${f2(y)}" x2="${f2(x + w / 2)}" y2="${f2(y + h)}" stroke="#8ea2c8" stroke-width="0.02"/>`));
    case 'tank': return g(`<circle cx="${f2(x + w / 2)}" cy="${f2(y + h / 2)}" r="${f2(Math.min(w, h) / 2)}" fill="${c}" stroke="${st}" stroke-width="0.04"/>`);
    case 'lamp': return g(`<circle cx="${f2(x + w / 2)}" cy="${f2(y + h / 2)}" r="${f2(w / 2)}" fill="${c}" fill-opacity="0.35" stroke="#c9b04a" stroke-width="0.03"/>`);
    case 'col': return g(R(x, y, w, h, c));
    case 'ramp': return g(R(x, y, w, h, c) + `<path d="M${f2(x + 0.5)},${f2(y + h / 2)} L${f2(x + w - 0.8)},${f2(y + h / 2)} M${f2(x + w - 1.3)},${f2(y + h / 2 - 0.5)} L${f2(x + w - 0.8)},${f2(y + h / 2)} L${f2(x + w - 1.3)},${f2(y + h / 2 + 0.5)}" stroke="#fff" stroke-width="0.12" fill="none"/>`);
    case 'screen': case 'rail': return g(R(x, y, w, h, c));
    case 'panel': { const n = Math.max(1, Math.round(Math.max(w, h) / 0.6)), ls = []; for (let i = 1; i < n; i++) ls.push(w >= h ? `<line x1="${f2(x + w * i / n)}" y1="${f2(y)}" x2="${f2(x + w * i / n)}" y2="${f2(y + h)}" stroke="#555" stroke-width="0.02"/>` : `<line x1="${f2(x)}" y1="${f2(y + h * i / n)}" x2="${f2(x + w)}" y2="${f2(y + h * i / n)}" stroke="#555" stroke-width="0.02"/>`); return g(R(x, y, w, h, c) + ls.join('')); }
    case 'safety': return g(`<rect x="${f2(x)}" y="${f2(y)}" width="${f2(w)}" height="${f2(h)}" fill="${c}" stroke="#7a1d14" stroke-width="0.03" rx="0.04"/>`);
    default: return g(R(x, y, w, h, c, ' rx="0.03"'));
  }
}
// hover text for anything in the plan
export function describe(P, h) {
  const m2 = v => v >= 100 ? Math.round(v) : Math.round(v * 10) / 10;
  if (h.room) {
    const R = h.room, a = R.w * R.h, fin = FIN[R.fin] ? FIN[R.fin][1] : '';
    const clear = P.H - (P.kind === 'office' || P.kind === 'lobby' ? 0.95 : P.H > 4.5 ? 0.6 : 0.3);
    return `<b>${esc(R.n)}</b>${R.flat ? `<br>${esc(R.flat)}` : ''}<br>${r10(R.w)} × ${r10(R.h)} m = ${m2(a)} m²<br>floor: ${fin}${R.ext ? '' : `<br>ceiling: ${clear.toFixed(2)} m clear (floor-to-floor ${P.H.toFixed(2)} m)`}${R.win.length ? `<br>windows to the ${R.win.map(s => ({ N: 'north', S: 'street', E: 'east', W: 'west' })[s]).join(' & ')}` : R.ext ? '' : '<br>no windows – mechanical ventilation'}${R.info ? `<br>${esc(R.info)}` : ''}${R.note ? `<br><i>${esc(R.note)}</i>` : ''}`;
  }
  if (h.item) {
    const it = h.item, along = it.s === 'E' || it.s === 'W' ? [it.h, it.w] : [it.w, it.h];
    const ht = it.H > 0 ? `<br>height ${it.H >= 2.5 ? it.H.toFixed(1) + ' m' : cm(it.H) + ' cm'}` : it.H < 0 ? `<br>depth ${-it.H} m` : '';
    return `<b>${esc(it.n)}</b><br>${cm(along[0])} × ${cm(along[1])} cm${ht}${it.info ? `<br>${esc(it.info)}` : ''}<br><span style="color:#999">in: ${esc(it.R.n)}</span>`;
  }
  if (h.door) { const d = h.door; return `<b>${d.kind === 'main' ? 'Main entrance' : d.kind === 'flat' ? 'Front door (fire-rated, spy-hole)' : d.kind === 'dock' ? 'Loading-dock door' : d.kind === 'balc' ? 'Glazed balcony door' : d.kind === 'ext' ? 'Back door' : d.kind === 'lift' || d.into.t === 'lift' ? 'Lift landing doors (automatic sliding, 2-hour fire-rated)' : /stair/.test(d.into.t) ? 'Stair door (self-closing, 1-hour fire door)' : /switch|eriser/.test(d.into.t) ? 'Riser door (fire-rated, locked)' : 'Door'}</b><br>clear opening ${cm(d.w)} cm × ${d.kind === 'dock' ? '300' : '210'} cm`; }
  if (h.win) { const w = h.win; return `<b>Window</b><br>${cm(w.w)} cm wide, sill at ${cm(w.sill)} cm, head at ${cm(Math.min(P.H - 0.3, 2.3 + (P.H > 4 ? 0.8 : 0)))} cm<br>double glazed`; }
  if (h.mark) return `<b>${esc(h.mark.n)}</b>${h.mark.info ? '<br>' + esc(h.mark.info) : ''}`;
  return '';
}
// summary for the panel header
export function summary(P) {
  const rooms = P.rooms.filter(r => !/stair|lift|riser|corridor|lliftlobby/.test(r.t));
  const area = P.W * P.D, items = P.items.filter(i => i.k !== 'bay' && i.k !== 'rug').length;
  return { rooms: rooms.length, area: Math.round(area), items, gross: Math.round(area), notes: P.notes };
}

