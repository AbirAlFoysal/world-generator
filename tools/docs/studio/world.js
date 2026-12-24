// Finds a real example of every kind of thing in the world "atlas" and takes its picture. Every job gives { name: [picture, what and where] }.
import { CITY_FORMS } from '/public/js/world/parts/city-streets.js';
import { CL, CL_NAME, FAC, HINTER_KINDS, HINTER_REGIONS, QUARTERS, TIERS, USES, hash3 } from '/public/js/world/index.js';
import { SeedPlan } from '/public/js/plan/index.js';
import { SeedRender } from '/public/js/render/index.js';

const S = window.S, J = S.jobs = {}, w0 = () => S.world, TAU = Math.PI * 2;
const at = (x, y) => `x ${Math.round(x)}, y ${Math.round(y)}`, pop = n => n >= 1e6 ? (n / 1e6).toFixed(1) + ' M' : n >= 1e4 ? Math.round(n / 1e3) + ' k' : String(n);
const inCity = c => `${c.name}, ${pop(c.pop)} people`;
const M = [300, 200], V = [300, 200];

J.land = () => {
  const w = w0(), W = w.W || 4194304, out = {};
  for (const [k, cl] of Object.entries(CL)) {
    let best = null, bs = -1;
    for (let q = 0; q < 26000 && bs < 24; q++) {
      const x = hash3(q, cl, 1) / 4294967296 * W, y = hash3(q, cl, 2) / 4294967296 * W; if (w.landClass(x, y) !== cl) continue;
      if (cl !== CL.WATER && w.cityAt(x, y)) continue;
      let s = 0; for (let a = 0; a < 24; a++) { const r = 250 + (a % 4) * 600; if (w.landClass(x + Math.cos(a) * r, y + Math.sin(a) * r) === cl) s++; }
      if (s > bs) { bs = s; best = [x, y]; }
    }
    if (!best) continue; const [x, y] = best;
    out['land_map_' + cl] = [S.map(x, y, 16000, ...M), at(x, y)]; out['land_3d_' + cl] = [S.view(x, y, { dist: 120, pitch: -0.22, r: 180, w: V[0], h: V[1] }), at(x, y)];
  }
  return out;
};
const overlay = (N, f) => (c, P, k, [x0, y0, x1, y1]) => { c.globalAlpha = 0.5; const s = (x1 - x0) / N; for (let j = 0; j * s < y1 - y0; j++) for (let i = 0; i < N; i++) { const col = f(x0 + (i + 0.5) * s, y0 + (j + 0.5) * s); if (!col) continue; c.fillStyle = col; const p = P(x0 + i * s, y0 + j * s); c.fillRect(p[0], p[1], s * k + 0.5, s * k + 0.5); } c.globalAlpha = 1; };
const REG_COL = S.REG_COL = Object.fromEntries(Object.keys(HINTER_REGIONS).map((k, i) => [k, `hsl(${i * 137.5 % 360},65%,${45 + i % 3 * 10}%)`]));
J.whole = () => {
  const w = w0(), W = 4194304, big = w.cities[0], dry = (x, y) => w.elev(x, y, 5) > 0;
  const q = w.cities.find(c => c.pop > 2.5e5 && c.pop < 1.2e6 && c.quarters && c.quarters.list.length > 5) || w.cities[5];
  return {
    world: [S.map(W / 2, W / 2, W, 900, 900), 'the world of seed “atlas”, 4,194 km across'],
    countries: [S.map(W / 2, W / 2, W, 900, 900, overlay(300, (x, y) => dry(x, y) && `hsl(${w.countries[w.countryAt(x, y)].hue},70%,50%)`)), 'the countries of seed “atlas”'],
    regions: [S.map(W / 2, W / 2, W, 900, 900, overlay(300, (x, y) => dry(x, y) && (REG_COL[(w.regionAt(x, y) || {}).id] || '#999'))), 'hinterland regions of seed “atlas”'],
    quarters: [S.map(q.x, q.y, q.R * 2.5, 900, 760, overlay(240, (x, y) => { const p = w.toLocal(q, x, y, [0, 0]); return w.density(q, p[0], p[1]) > 0 && QUARTERS[w.quarterAt(q, p[0], p[1]).type].col; })), inCity(q)],
    megalopolis: (m => { const L = m.members.map(c => typeof c === 'object' ? c : w.cities[c]), x = L.map(c => c.x), y = L.map(c => c.y), cx = (Math.min(...x) + Math.max(...x)) / 2, cy = (Math.min(...y) + Math.max(...y)) / 2; return [S.map(cx, cy, Math.max(Math.max(...x) - Math.min(...x), (Math.max(...y) - Math.min(...y)) * 1.5) + 70000, 620, 420), `${m.name}, ${pop(m.pop)} people`]; })(w.megalopolises[0]),
  };
};
J.rivers = () => {
  const w = w0(), out = {}, R = w.rivers, mid = r => { const m = (r.p.length >> 2) << 1; return [r.p[m], r.p[m + 1]]; }, free = r => { const p = mid(r); return !w.cityAt(...p); };
  const st = R.find(r => r.kind === 'stream' && free(r) && [CL.GRASS, CL.FOREST, CL.FARM].includes(w.landClass(...mid(r)))), rv = R.find(r => r.kind === 'river' && free(r) && r.maxW > 90), big = (a, b) => b.maxW - a.maxW;
  const ends = r => [[r.p[0], r.p[1]], [r.p[r.p.length - 2], r.p[r.p.length - 1]]].sort((a, b) => w.elev(...a, 12) - w.elev(...b, 12))[0];
  const sea = r => { const e = ends(r); let n = 0; for (const d of [9000, 25000, 45000]) for (let a = 0; a < 12; a++) n += w.elev(e[0] + Math.cos(a / 12 * TAU) * d, e[1] + Math.sin(a / 12 * TAU) * d, 8) < -0.004; return n > 9; };      // at the open sea, not at a lake
  const dl = R.filter(r => r.kind === 'delta' && free(r)).sort(big)[0], es = R.filter(r => r.kind === 'river' && r.maxW > 40).sort(big).find(sea);
  const put = (k, x, y, span, d, cap) => { out['river_' + k] = [S.map(x, y, span, ...M), cap + ', ' + at(x, y)]; if (d) out['river3d_' + k] = [S.view(x, y, { dist: d, pitch: -0.4, r: 200, w: V[0], h: V[1] }), cap]; };
  if (st) put('stream', ...mid(st), 5000, 90, st.name || 'a stream'); if (rv) put('river', ...mid(rv), 9000, 260, rv.name);
  if (es) put('estuary', ...ends(es), 16000, 0, es.name); if (dl) { const m = mid(dl); put('delta', m[0], m[1], 15000, 0, (R[dl.parent] || {}).name || 'a delta arm'); }
  let lake = null; for (let q = 0; q < 60000 && !lake; q++) { const x = hash3(q, 3, 8) % 4194304, y = hash3(q, 4, 8) % 4194304; if (w.elev(x, y, 10) >= 0) continue; let ok = true; for (let a = 0; a < 20 && ok; a++) ok = w.elev(x + Math.cos(a / 20 * TAU) * 6000, y + Math.sin(a / 20 * TAU) * 6000, 10) > 0.002; if (ok) lake = [x, y]; }
  if (lake) put('lake', ...lake, 14000, 0, 'a lake');
  return out;
};
J.cities = () => {
  const w = w0(), out = {};
  for (const f of CITY_FORMS) { const c = w.cities.find(c => c.form === f && c.pop < 420000 && c.pop > 60000 && !c.port) || w.cities.find(c => c.form === f); out['form_' + f] = [S.map(c.x, c.y, 4200, 400, 280), `${inCity(c)}, ${at(c.x, c.y)}`]; out['formall_' + f] = [S.map(c.x, c.y, c.R * 2.7, 400, 280), inCity(c)]; }
  for (const t of TIERS) { const c = w.cities.find(c => c.tier === t.key); if (c) out['tier_' + t.key] = [S.map(c.x, c.y, c.R * 2.8, ...M), `${inCity(c)}, ${at(c.x, c.y)}`]; }
  for (const k of ['satellite', 'industrial', 'campus', 'suburb']) for (const c of w.cities) { const s = (c.sat || []).find(s => s.kind === k); if (!s) continue; const p = w.toWorld(c, s.x, s.y, [0, 0]); out['out_' + k] = [S.map(p[0], p[1], s.r * 3.4, ...M), `${s.name}, part of ${c.name}`]; break; }
  for (const r of new Set(w.cities.map(c => c.role))) { const c = w.cities.find(c => c.role === r && c.pop < 3e6) || w.cities.find(c => c.role === r); out['role_' + r] = [S.map(c.x, c.y, c.R * 2.8, ...M), inCity(c)]; }
  return out;
};
const blocksOf = function* (c, R = 99) { const w = w0(), n = Math.min(R, w.cellRange(c)); for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { const cl = w.cell(c, i, j); if (cl) for (const b of w.blocks(c, cl)) yield b; } };
const mid = (c, b) => { const f = w0().frame(c, b), B = b.B; return w0().rigid(f, (B[0] + B[2]) / 2, (B[1] + B[3]) / 2, [0, 0]); };
const facing = (c, b) => { const f = w0().frame(c, b); return Math.atan2(f.ux, -f.uy) + 0.65; };      // looking at a corner
const shotOf = (c, b, k = 1.25, o = {}) => { const p = mid(c, b), s = Math.hypot(b.B[2] - b.B[0], b.B[3] - b.B[1]), top = Math.max(0, ...w0().buildings(c, b).map(q => q[6] * 3.4)); return S.view(p[0], p[1], { dist: Math.max(s * k, top * 1.5) + 18, yaw: facing(c, b), pitch: -0.62, r: Math.min(260, s * 0.7 + 40), w: V[0], h: V[1], far: 0, up: Math.min(top * 0.3, 40), ...o }); };
J.quarters = () => {
  const w = w0(), out = {};
  for (const t of Object.keys(QUARTERS)) for (const c of w.cities) {
    if (c.pop > 3e6 || c.pop < 9000 || !c.quarters) continue;
    let hit = null; for (const b of blocksOf(c, 14)) if (b.cell.q.type === t && b.L && b.dens > 0.05 && !/park|vacant|cemetery/.test(b.type)) { hit = b; if (b.cell.q.lx === undefined) break; const l = w.toLocal(c, ...mid(c, b), [0, 0]); if (Math.hypot(l[0] - b.cell.q.lx, l[1] - b.cell.q.ly) < 350) break; }
    if (!hit) continue; const p = mid(c, hit); out['quarter_' + t] = [S.map(p[0], p[1], 1300, ...M), `${hit.cell.q.name || QUARTERS[t].label}, ${inCity(c)}`]; out['quarter3d_' + t] = [S.view(p[0], p[1], { dist: 330, pitch: -0.85, r: 240, w: V[0], h: V[1] }), at(p[0], p[1])]; break;
  }
  return out;
};
J.modes = () => {
  const w = w0(), out = {}, want = new Set(['lanes', 'planned', 'crescents', 'boulevards', 'closes', 'grid', 'terraces']);
  for (const c of w.cities.filter(c => c.pop > 90000 && c.pop < 900000)) { if (!want.size) break; const n = Math.min(7, w.cellRange(c)); for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { const cl = w.cell(c, i, j); if (!cl || cl.kind !== 'urban' || cl.dens < 0.12 || cl.nearRiver || cl.nearRail) continue; const m = w.streetMode(c, cl) || 'grid'; if (!want.has(m)) continue; want.delete(m); const p = w.toWorld(c, (i + 0.5) * c.S, (j + 0.5) * c.S, [0, 0]); out['mode_' + m] = [S.map(p[0], p[1], 1150, 400, 300), `${inCity(c)}, ${at(p[0], p[1])}`]; } }
  return out;
};
// the first block of every type and form, in towns of a middling size first
J.blocks = () => {
  const w = w0(), out = {}, forms = { suburb: ['detached', 'semi', 'terrace', 'villa', 'bungalow', 'cottage', 'mixed'], res: ['rows', 'perimeter', 'slabs', 'towers', 'courts', 'shophouse'], downtown: ['rows', 'towers', 'perimeter'], offices: ['park', 'block', 'tower', 'lane', 'haus'] };
  const want = new Set(Object.entries(forms).flatMap(([t, L]) => L.map(f => t + '_' + f))); for (const t of ['industrial', 'park', 'plaza', 'cemetery', 'vacant', 'parking', 'market', 'stadium', 'playground']) want.add(t);
  for (const c of w.cities.filter(c => c.pop > 3e5 && c.pop < 1.5e6)) {
    if (!want.size) break;
    for (const b of blocksOf(c, 12)) { const f = want.has(b.type + '_' + b.form) ? b.type + '_' + b.form : b.type; if (!want.has(f) || b.dens < 0.02) continue; const n = w.buildings(c, b).length, open = /park|plaza|cemetery|vacant|parking|stadium|playground/.test(b.type), s = Math.min(b.B[2] - b.B[0], b.B[3] - b.B[1]); if ((!open && n < (/tower|slab|park|haus|market/.test(f) ? 1 : 4)) || s < 28 || s > 230) continue; want.delete(f); out['block_' + f] = [shotOf(c, b), inCity(c)]; }
  }
  return out;
};
// every planned facility, found in the cities' own plans
const facBlocks = () => {
  if (S._fac) return S._fac; const w = w0(), want = new Set(Object.keys(FAC)), got = S._fac = {};
  for (const ex of ['hospital', 'school', 'police', 'fire', 'cityhall', 'worship', 'busstation', 'trainstation']) want.add(ex);
  for (const c of [...w.cities.filter(c => c.pop < 2e6), ...w.cities.filter(c => c.pop >= 2e6).reverse()]) {
    if (!want.size) break;
    for (const P of [c.plan, c.plan2]) if (P) for (const [k, t] of P) {
      if (!want.has(t)) continue; const j = ((k % 65536) + 65536 + 32768) % 65536 - 32768, i = Math.round((k - j) / 65536), cl = w.cell(c, i, j); if (!cl) continue;
      const b = w.blocks(c, cl).find(b => b.type === t); if (!b) continue; const L = w.buildings(c, b); if (!L.length && !/golf|racecourse|allotments|playground/.test(t)) continue; want.delete(t); got[t] = [c, b];
    }
  }
  if (want.size) for (const c of w.cities.filter(c => c.pop > 2e5 && c.pop < 9e5).slice(0, 30)) { if (!want.size) break; for (const b of blocksOf(c, 10)) if (want.has(b.type) && w.buildings(c, b).length) { want.delete(b.type); got[b.type] = [c, b]; } }
  S.missing = [...want]; return got;
};
J.facilities = (a, n) => { const L = Object.entries(facBlocks()).slice(a, a + n), out = {}; for (const [t, [c, b]] of L) out['fac_' + t] = [shotOf(c, b), `${w0().blockName(c, b) || ''} — ${inCity(c)}`]; out._more = L.length === n; return out; };
J.homes = () => {      // the named kinds of homes, warehouses and factories
  const w = w0(), out = {};
  for (const c of w.cities.filter(c => c.pop > 2.5e5 && c.pop < 4e6).slice(0, 14)) for (const b of blocksOf(c, 11)) { if (!/suburb|res|downtown|industrial/.test(b.type)) continue; w.buildings(c, b).forEach((o, i) => { const k = 'kind_' + w.buildingKind(b, o).name; if (out[k] || o[5] > 20 || /^kind_(Shop|Comm|Office)/.test(k)) return; const p = w.rigid(w.frame(c, b), (o[0] + o[2]) / 2, (o[1] + o[3]) / 2, [0, 0]), s = Math.hypot(o[2] - o[0], o[3] - o[1]), h = o[6] * 3.2; out[k] = [S.view(p[0], p[1], { dist: Math.max(s * 1.9, h * 1.9) + 8, yaw: facing(c, b), pitch: -0.45, r: 60, w: V[0], h: V[1], far: 0, up: h * 0.4 }), inCity(c)]; }); }
  return out;
};
J.country = () => {
  const w = w0(), out = {}, frame = (p, L, o) => { const e = L.ext, s = Math.hypot(e[2] - e[0], e[3] - e[1]), u = (e[0] + e[2]) / 2, v = (e[1] + e[3]) / 2, x = p.x + u * p.ca - v * p.sa, y = p.y + u * p.sa + v * p.ca; return S.view(x, y, { dist: Math.min(900, s * 0.85 + 25), yaw: p.ang + 0.6, pitch: -0.6, r: Math.min(420, s * 0.55), w: V[0], h: V[1], far: 0, ...o }); };
  S.frame = frame;
  for (const t of new Set(w.places.map(p => p.type))) {
    if (t === 'reserve' || t === 'grounds' || t === 'pass') { const p = w.places.find(p => p.type === t); out['place_' + t] = [S.map(p.x, p.y, t === 'reserve' ? p.rad * 2.6 || 30000 : 6000, ...V), p.name || '']; continue; }
    const p = w.places.find(p => p.type === t && (t !== 'village' || p.n > 22)); out['place_' + t] = [frame(p, w.placeLayout(p)), `${p.name || ''}, ${at(p.x, p.y)}`];
  }
  for (const k of new Set(w.places.filter(p => p.type === 'hotel').map(p => p.kind || p.style))) { const p = w.places.find(p => p.type === 'hotel' && (p.kind || p.style) === k); out['hotel_' + k] = [frame(p, w.placeLayout(p)), p.name]; }
  for (const k of new Set(w.places.filter(p => p.type === 'reserve').map(p => p.kind || p.cls))) { const p = w.places.find(p => p.type === 'reserve' && (p.kind || p.cls) === k); out['reserve_' + k] = [S.map(p.x, p.y, (p.rad || 12000) * 2.4, ...V), p.name]; }
  for (const t of new Set(w.sites.map(s => s.type))) { const s = w.sites.find(s => s.type === t && (t !== 'power' || s.city.pop > 2e5)); out['site_' + t] = [S.view(s.x, s.y, { dist: Math.min(2300, Math.max(s.w, s.h) * 0.75), yaw: s.ang + 0.5, pitch: -0.5, r: Math.min(900, s.rad), w: 400, h: 270, far: 0 }), `${s.name}, ${at(s.x, s.y)}`]; out['sitemap_' + t] = [S.map(s.x, s.y, Math.max(s.w, s.h * 1.5) * 1.3, ...V), s.name]; }
  for (const k of new Set(w.ports.map(p => p.kind))) { const p = w.ports.filter(p => p.kind === k).sort((a, b) => a.city.pop - b.city.pop)[k === 'container' ? 0 : 3]; out['port_' + k] = [S.map(p.x, p.y, p.w * 1.7, ...V), p.name]; out['port3d_' + k] = [S.view(p.x, p.y, { dist: p.w * 0.55 + 60, yaw: p.ang + Math.PI + 0.6, pitch: -0.45, r: Math.min(700, p.w * 0.5), w: V[0], h: V[1], far: 0 }), at(p.x, p.y)]; }
  const f = w.ferries[0]; out.ferry = [S.map((f.x0 + f.x1) / 2, (f.y0 + f.y1) / 2, Math.max(f.x1 - f.x0, (f.y1 - f.y0) * 1.5) * 1.3, ...V), f.name];
  return out;
};
J.hinter = () => {
  const w = w0(), out = {}, want = new Set(Object.keys(HINTER_KINDS)), seen = {};
  for (let q = 0; q < 60000 && want.size; q++) { const x = hash3(q, 1, 77) % 4194304, y = hash3(q, 2, 77) % 4194304, e = w.elev(x, y, 6); if (e < -0.03) continue;
    if (q > 2600) {      // the rare ones: only where they can be
      const snow = want.has('ski') && e > 0.3 && e < 0.64 && w.temp(x, y, e) < 0.34, C = w.citiesInRect(x - 50000, y - 50000, x + 50000, y + 50000), far = want.has('frontier') && !C.length, close = want.has('waste') && C.some(c => c.pop > 8e4 && Math.hypot(c.x - x, c.y - y) < 30000);
      if (!snow && !far && !close) continue;
    }
    for (const p of w.hinterInRect(x, y, x + 16000, y + 16000)) { const k = p.kind; if (!want.has(k)) continue; want.delete(k); const L = w.placeLayout(p); out['hinter_' + k] = [S.frame(p, L), `${p.name || HINTER_KINDS[k].label}, ${at(p.x, p.y)}`]; } }
  S.missingH = [...want]; return out;
};
J.farms = () => {
  const w = w0(), out = {}, F = {}, W = 4194304;
  for (let q = 0; q < 24000 && Object.keys(F).length < 10; q++) { const x = hash3(q, 5, 9) % W, y = hash3(q, 6, 9) % W; if (w.landClass(x, y) !== CL.FARM) continue; for (const f of w.farmsteads(Math.floor(x / 3000), Math.floor(y / 3000))) if (!F[f.kind]) { F[f.kind] = f; const L = w.farmLayout(f); out['farm_' + f.kind] = [S.frame({ ...f, ang: f.ang }, { ext: L.yard }, { r: 90 }), `${f.name}, ${at(f.x, f.y)}`]; } }
  const names = ['wheat', 'maize', 'ploughed', 'vegetables', 'stubble', 'young cereal', 'barley', 'potatoes'], got = {}; let left = 11;
  for (const f of Object.values(F)) SeedRender.forEachField(w, f.x - 5000, f.y - 5000, f.x + 5000, f.y + 5000, (cx, cy, cs, sn, la, lb, va, vb, h, ft) => { const k = ft < 4 ? 'pasture' : ft < 6 ? 'orchard' : ft === 6 ? 'woodlot' : names[(h >>> 16) % 8]; if (got[k] || !left) return; left--; const u = (la + lb) / 2, v = (va + vb) / 2; got[k] = [cx + u * cs - v * sn, cy + u * sn + v * cs]; });
  for (const [k, [x, y]] of Object.entries(got)) out['field_' + k] = [S.view(x, y, { dist: 75, pitch: -0.42, r: 60, w: V[0], h: V[1], far: 0 }), at(x, y)];
  return out;
};
J.roads = () => {
  const w = w0(), out = {}, open = (x, y) => !w.cityAt(x, y) && w.elev(x, y, 12) > 0.004;
  const look = (r, k, o) => { const P = r.pts, x = P[k], y = P[k + 1], a = Math.atan2(P[k + 2] - P[k], -(P[k + 3] - P[k + 1])); return [S.view(x, y, { dist: 85, yaw: a + 0.35, pitch: -0.36, r: 150, w: V[0], h: V[1], ...o }), `${r.name || r.ref || 'a track'}, ${at(x, y)}`]; };
  for (let c = 0; c < 5; c++) for (const r of w.roads) { if (r.cls !== c || r.scenic || r.pts.length < 24) continue; const k = (r.pts.length >> 2) << 1; if (!open(r.pts[k], r.pts[k + 1]) || r.tun[k / 2]) continue; out['road_' + c] = look(r, k, { dist: [130, 90, 70, 45, 30][c] }); break; }
  for (const st of ['pass', 'coast', 'hill', 'country']) { const r = w.scenic.filter(r => r.scenic.style === st).sort((a, b) => b.scenic.corners + b.scenic.hairpins * 4 - a.scenic.corners - a.scenic.hairpins * 4)[0], k = (r.pts.length >> 2) << 1; out['scenic_' + st] = [S.map(r.pts[k], r.pts[k + 1], 5200, ...V), `${r.ref} ${r.name}: ${r.scenic.corners} bends, ${r.scenic.hairpins} hairpins`]; }
  const hp = w.roads.filter(r => r.hairpins > 2 && r.cls > 0).sort((a, b) => b.hairpins - a.hairpins)[0]; if (hp) { let bk = 4, bv = 0; for (let k = 6; k + 7 < hp.pts.length; k += 2) { const a = Math.atan2(hp.pts[k + 1] - hp.pts[k - 5], hp.pts[k] - hp.pts[k - 6]), b = Math.atan2(hp.pts[k + 7] - hp.pts[k + 1], hp.pts[k + 6] - hp.pts[k]), d = Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a))); if (d > bv && open(hp.pts[k], hp.pts[k + 1])) { bv = d; bk = k; } } out.road_hairpin = [S.map(hp.pts[bk], hp.pts[bk + 1], 2600, ...V), `${hp.ref}: ${hp.hairpins} hairpins`]; }
  const tn = w.roads.find(r => r.cls <= 1 && r.tun.some((t, k) => t && k > 3 && open(r.pts[k * 2], r.pts[k * 2 + 1]))); if (tn) { const k = tn.tun.findIndex(t => t); out.road_tunnel = [S.map(tn.pts[k * 2], tn.pts[k * 2 + 1], 5000, ...V), tn.ref]; }
  brg: for (const r of w.roads) if (r.cls <= 1) for (let k = 0; k + 3 < r.pts.length; k += 2) { const x = (r.pts[k] + r.pts[k + 2]) / 2, y = (r.pts[k + 1] + r.pts[k + 3]) / 2; if (w.riverDist(x, y) < -20 && !w.cityAt(x, y)) { out.road_bridge = look(r, k, { dist: 200, pitch: -0.3, r: 220 }); break brg; } }
  const X = {}; for (const rl of w.rails) { if (Object.keys(X).length > 4) break; if (rl.hs) continue; const m = (rl.p.length >> 2) << 1; for (const q of w.crossingsInRect(rl.p[m] - 9000, rl.p[m + 1] - 9000, rl.p[m] + 9000, rl.p[m + 1] + 9000)) if (!X[q.kind]) { X[q.kind] = 1; out['cross_' + q.kind] = [S.view(q.x, q.y, { dist: 34, yaw: Math.atan2(q.ux, -q.uy) + 0.5, pitch: -0.42, r: 60, w: V[0], h: V[1], far: 0 }), at(q.x, q.y)]; } }
  for (const k of ['main', 'town', 'halt']) { const s = w.stations.find(s => s.kind === k && (k !== 'main' || (s.city.pop < 9e5 && s.city.pop > 2e5))); out['station_' + k] = [S.view(s.x, s.y, { dist: k === 'main' ? 260 : 80, yaw: 0.7, pitch: -0.55, r: k === 'main' ? 230 : 90, w: V[0], h: V[1], far: 0 }), `${s.name}, ${at(s.x, s.y)}`]; }
  for (const [k, lo, hi] of [['small', 0, 6e4], ['mid', 6e4, 2.5e5], ['big', 2.5e5, 1e6], ['huge', 1e6, 1e9]]) { const y = w.yards.find(y => y.city.pop >= lo && y.city.pop < hi); if (y) out['yard_' + k] = [S.map(y.x, y.y, y.Lp * 1.8, ...V), `${y.city.name}: ${y.tracks.length} tracks, ${y.plats.length} platforms`]; }
  const hs = w.rails.find(r => r.hs), hk = (hs.p.length >> 2) << 1; for (const [k, r] of [['hs', hs], ['line', w.rails.find(r => !r.hs && r.p.length > 60 && !w.cityAt(r.p[(r.p.length >> 2) << 1], r.p[((r.p.length >> 2) << 1) + 1]))]]) { const m = (r.p.length >> 2) << 1; out['rail_' + k] = [S.view(r.p[m], r.p[m + 1], { dist: 80, yaw: Math.atan2(r.p[m + 2] - r.p[m], -(r.p[m + 3] - r.p[m + 1])) + 0.35, pitch: -0.35, r: 130, w: V[0], h: V[1] }), r.name]; }
  return out;
};
// floor plans: the ground floor of every facility and home, and one of every kind of floor, as drawings
J.plans = () => {
  const w = w0(), out = {}, FB = facBlocks(), one = (c, b, i, e, key) => { if (out[key]) return; try { const s = SeedPlan.specFor(w, c, b, i, e), P = SeedPlan.make(s), m = SeedPlan.summary(P); out[key] = [SeedPlan.svg(P).html.replace(/ data-h="\d+"/g, '').replace(/ class="(it|rm)"/g, ''), `${P.W.toFixed(0)} × ${P.D.toFixed(0)} m, ${m.rooms} spaces, ${m.items} fittings`]; } catch (err) { console.log(key, err.message); } };
  const all = (c, b) => w.buildings(c, b).forEach((o, i) => { const u = 'plan_' + USES[o[5]]; if (out[u] && (S.scan[u] = (S.scan[u] || 0) + 1) > 60) return; const fp = w.floorPlan(c, b, i); for (const e of fp) { if (e.lvl === '⇅') continue; if (e.lvl === 'G') one(c, b, i, e, u); if (!S.kinds.has(e.kind) && (o[2] - o[0]) * (o[3] - o[1]) < 4500) { S.kinds.add(e.kind); one(c, b, i, e, 'floor_' + e.kind); } } });
  S.kinds = new Set(); S.scan = {};
  for (const [c, b] of Object.values(FB)) all(c, b);
  for (const c of w.cities.filter(c => c.pop > 1.5e6 && c.pop < 5e6).slice(0, 2)) { let n = 0; for (const b of blocksOf(c, 6)) if (/suburb|res|downtown|offices|industrial|market/.test(b.type) && n++ < 1500) all(c, b); }
  // buildings outside the towns: one plan for each kind of place and farm
  const land = (key, owner, L, T) => L.B.slice(0, 3).forEach((o, i) => { try { const P = SeedPlan.make(SeedPlan.specForPlace(w, o, owner, 0, T)), m = SeedPlan.summary(P); out[`land_${key}_${i}`] = [SeedPlan.svg(P).html.replace(/ data-h="\d+"/g, '').replace(/ class="(it|rm)"/g, ''), `${o[5]}: ${P.W.toFixed(0)} × ${P.D.toFixed(0)} m, ${m.rooms} spaces, ${m.items} fittings`]; } catch (err) { console.log(key, err.message); } });
  for (const t of new Set(w.places.map(p => p.type))) { const p = w.places.find(p => p.type === t), L = !/reserve|grounds|pass/.test(t) && w.placeLayout(p); if (L && L.B.length) land(t, p, L, w.temp(p.x, p.y, 0.1)); }
  return out;
};
