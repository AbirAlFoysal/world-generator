// Shared parts of the tenant documents: pictures, tables, sections and the page style.
import fs from 'node:fs';
import path from 'node:path';
import { CACHE } from './world.mjs';

export const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export const num = n => Number(n).toLocaleString('en-GB');
const groups = new Map(), missing = new Set();
export const group = g => { if (!groups.has(g)) { const f = path.join(CACHE, 'pics', g + '.json'); groups.set(g, fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null); } return groups.get(g); };
export const missed = () => [...missing];
export const img = (url, w, alt = '') => url ? `<img src="${url}" style="width:${w}mm" alt="${esc(alt)}">` : '';
// a picture of a group with its caption underneath
export function pic(g, k, w = 44, cap = true) {
  const v = (group(g) || {})[k]; if (!v) { missing.add(g + '/' + k); return '<span class="no">no example in this world</span>'; }
  return `<figure style="width:${w}mm">${img(v[0], w, k)}${cap && v[1] ? `<figcaption>${esc(v[1])}</figcaption>` : ''}</figure>`;
}
export const has = (g, k) => !!(group(g) || {})[k];
export const drop = g => groups.delete(g);

export const table = (head, rows, cls = '') => `<table class="${cls}"><thead><tr>${head.map(h => { const [t, w] = Array.isArray(h) ? h : [h]; return `<th${w ? ` style="width:${w}mm"` : ''}>${t}</th>`; }).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${c ?? ''}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
export const ul = a => `<ul>${a.map(x => `<li>${x}</li>`).join('')}</ul>`;
export const ol = a => `<ol>${a.map(x => `<li>${x}</li>`).join('')}</ol>`;
export const p = (...a) => a.map(x => `<p>${x}</p>`).join('');
export const h3 = t => `<h3>${t}</h3>`;
export const code = t => `<code>${esc(t)}</code>`;
export const gallery = (g, keys, w) => `<div class="gal">${keys.map(([k, t]) => `<div style="width:${w}mm"><b>${t}</b>${pic(g, k, w)}</div>`).join('')}</div>`;

// d = { no, id, title, lead, hero, needs: [[what, why]], feeds: [[what, why]], forms, variants, choice, files, extra }
export const html = d => `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${esc(d.title)} – Seed Atlas tenant documents</title><style>
@page { size: A4; margin: 15mm 13mm 16mm }
* { box-sizing: border-box } body { font: 9pt/1.42 "Noto Sans", "DejaVu Sans", "Liberation Sans", Arial, sans-serif; color: #22282e; margin: 0 }
header { border-bottom: 1.2mm solid #2f6b57; padding-bottom: 3.5mm; margin-bottom: 4mm } header small { color: #2f6b57; font-weight: 600; font-size: 8.5pt } h1 { font-size: 22pt; line-height: 1.15; margin: 1mm 0 2mm } .lead { font-size: 10.5pt; color: #46505a; margin: 0; max-width: 165mm }
h2 { font-size: 13.5pt; margin: 7mm 0 2mm; color: #1d4d3e; break-after: avoid } h3 { font-size: 10.5pt; margin: 4.5mm 0 1.5mm; break-after: avoid } p { margin: 0 0 2mm; max-width: 178mm } ul, ol { margin: 0 0 2.5mm; padding-left: 5.5mm } li { margin-bottom: .8mm }
table { border-collapse: collapse; width: 100%; margin: 1.5mm 0 4mm; font-size: 8pt; line-height: 1.35 } th { text-align: left; background: #e7efeb; color: #1d4d3e; padding: 1.3mm 1.6mm; font-weight: 600; vertical-align: bottom } td { padding: 1.3mm 1.6mm; vertical-align: top; border-bottom: .2mm solid #dde2e0 } tr { break-inside: avoid } thead { display: table-header-group }
.dep { display: grid; grid-template-columns: 1fr 1fr; gap: 6mm } .dep h2 { margin-top: 3mm } figure { margin: 0 } img { display: block; max-width: 100% } figcaption { font-size: 6.6pt; line-height: 1.25; color: #66707a; margin-top: .6mm }
.gal { display: flex; flex-wrap: wrap; gap: 3mm; margin: 2mm 0 4mm } .gal > div { break-inside: avoid } .gal b { display: block; font-size: 8pt; margin-bottom: .8mm } code { font: 8pt "DejaVu Sans Mono", monospace; background: #f0f2f1; padding: 0 .8mm } .no { color: #8a929a; font-size: 7.5pt }
.sw { display: inline-block; width: 4mm; height: 4mm; border: .2mm solid #0003; vertical-align: -0.8mm; margin-right: 1mm } .sws { display: flex; flex-wrap: wrap; gap: .6mm 3mm } .looks { display: flex; flex-wrap: wrap; gap: 1mm } .looks div { font-size: 5.6pt; line-height: 1.15; break-inside: avoid; overflow-wrap: anywhere; color: #4c565f } .looks b { color: #22282e } .item { margin: 0 0 4.5mm } .item h3 { margin: 0 0 .6mm } .item p { font-size: 7.8pt; margin: 0 0 1.3mm; color: #46505a } .item > div:first-child { break-inside: avoid } .item > div:first-child:not(:last-child) { break-after: avoid }
svg.plan { display: block; width: 100%; height: auto; max-height: 92mm } .rl { fill: #333 } .ra { fill: #777 } .flb { fill: #555 }
</style></head><body><header><small>Seed Atlas · tenant document ${d.no}</small><h1>${esc(d.title)}</h1><p class="lead">${d.lead}</p></header>${d.hero || ''}
<div class="dep"><section><h2>Depends on</h2>${ul(d.needs.map(([a, b]) => `<b>${a}</b>: ${b}`))}</section><section><h2>Needed by</h2>${ul(d.feeds.map(([a, b]) => `<b>${a}</b>: ${b}`))}</section></div>
<h2>How it forms</h2>${d.forms}
<h2>Variants</h2>${d.variants}
<h2>How a variant is chosen</h2>${d.choice}${d.extra || ''}
<h2>Where this is in the code</h2>${ul(d.files.map(([f, w]) => `${code(f)} ${w}`))}</body></html>`;
