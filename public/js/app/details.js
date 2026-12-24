// Click details panel: the full description of the picked feature.

import { SeedPlan } from '../plan/index.js';
import { SeedRender } from '../render/index.js';
import { SeedWorld } from '../world/index.js';
import { detailBody, detailBox, mppAt, view } from './context.js';
import { planTip } from './floorplans.js';
import { BLOCK_DESC, PLACE_KIND, hash, inspect, placeKind } from './inspector.js';
import { ch, cw, world } from './map.js';
import { state } from './state.js';
import { enterStreetView } from './streetview.js';

// ------------------------------------------------------------------ click: details & immediate contents
const sw = (hex, text) => `<span class="sw" style="background:${hex}"></span>${text}`;
const list = (title, items, more) => items.length ? `<div class="dir"><div class="dh">${title}</div>${items.join('')}${more ? `<div class="r"><span></span><b style="color:#888;font-weight:400">${more}</b></div>` : ''}</div>` : '';
const li = (k, v) => `<div class="r"><span>${k}</span><b>${v}</b></div>`;
const SHAPE_NAME = { grass: 'lawn', turf: 'sports pitch', rough: 'rough grass', fair: 'fairway', putt: 'putting green', sand: 'sand / bunker', dirt: 'dirt track', water: 'pond', pool: 'swimming pool',
  pad: 'paved yard', gravel: 'gravel yard', canopy: 'canopy', court: 'tennis / ball court', ride: 'ride', coaster: 'roller coaster', wheel: 'big wheel', savanna: 'savanna enclosure', enclos: 'animal enclosure',
  rock: 'rock enclosure', bed0: 'flower bed', bed1: 'flower bed', bed2: 'flower bed', plot0: 'vegetable plot', plot1: 'vegetable plot', plot2: 'vegetable plot', shed: 'garden shed', tank: 'tank',
  sludge: 'sludge bed', sludge2: 'sludge bed', aerate: 'aeration basin', mound: 'waste mound', mound2: 'capped mound', xfmr: 'transformer', bus: 'parked bus', yard: 'yard', box0: 'container stack',
  box1: 'container stack', box2: 'container stack', box3: 'container stack', infield: 'infield lawn', padTop: 'paved plaza', dome: 'dome', field: 'sports field', lot: 'car park', platforms: 'platforms' };
const PREV_COL = () => SeedRender && SeedRender.USE_COL;
function buildingName(c, b, idx, B) {
  const single = B[8] >= 0 && B[6] === 1;
  return single ? world.businessName(c, b, idx, B[8]) : world.buildingKind(b, B).name;
}
export function details() {
  const P = state.pick;
  if (!P) return '';
  const SW = SeedWorld, USES = SW.USES;
  switch (P.k) {
    case 'building': {
      const { c, b, bi, bl } = P, fp = world.floorPlan(c, b, bi), fa = world.facade(c, b, bi);
      P.fp = fp;
      const mapCol = PREV_COL() ? PREV_COL()[bl[5]] : null;
      const vtx = (() => { try { const e0 = fp.find(f => f.lvl !== '⇅' && f.kind !== 'roof' && f.q > 0 && f.kind !== 'shops') || fp.find(f => f.lvl !== '⇅' && f.kind !== 'roof'); return e0 && SeedPlan ? SeedPlan.transport(SeedPlan.specFor(world, c, b, bi, e0)) : null; } catch (er) { return null; } })();
      const floors = fp.map((f, i) => [f, i]).reverse().map(([f, i]) => f.lvl === '⇅' ? (vtx === null && SeedPlan ? '' : li(`<b class="lvl">${f.lvl}</b>`, `${f.what}<small>${vtx || f.det}</small>`))
        : `<div class="r fl" data-fi="${i}"><span><b class="lvl">${f.lvl}</b>${f.h ? `<em>${f.h.toFixed(1)} m</em>` : ''}</span><b>${f.what}${f.det ? `<small>${f.det}</small>` : ''}</b><i class="pv">plan ▸</i></div>`);
      return list('Exterior & colours', [li('Walls', sw(fa.wall[1], fa.wall[0])), li('Roof', sw(fa.roof[1], fa.roof[0])), li('Windows', sw(fa.win[1], fa.win[0])), li('Detail', sw(fa.accent[1], fa.accent[0])),
        ...(mapCol ? [li('On the map', sw(mapCol, 'drawn in this colour (' + USES[bl[5]].toLowerCase() + ')'))] : [])])
        + list(`Floor by floor (${bl[6]} storey${bl[6] > 1 ? 's' : ''}, top first) · click a floor for its plan`, floors);
    }
    case 'block': {
      const { c, blk } = P, L = world.buildings(c, blk), ex = blk.extra || {};
      const items = L.slice(0, 40).map((B, i) => li(`${B[6]} fl.`, `${buildingName(c, blk, i, B)}${B[9] ? ' <small>shops on the ground floor</small>' : ''}<small>${Math.round(B[2] - B[0])} × ${Math.round(B[3] - B[1])} m · ${USES[B[5]].toLowerCase()}</small>`));
      const g = {};
      for (const s of ex.sh || []) { const n = SHAPE_NAME[s[0]] || s[0]; g[n] = (g[n] || 0) + 1; }
      for (const k of ['field', 'lot', 'platforms']) if (ex[k]) g[SHAPE_NAME[k]] = (g[SHAPE_NAME[k]] || 0) + 1;
      if (ex.stalls) g['market stalls'] = ex.stalls.length;
      if (['park', 'cemetery', 'vacant'].includes(blk.type) || (blk.type === 'suburb')) { const t = world.trees(c, blk).length; if (t) g['trees'] = t; }
      if (blk.type === 'park') Object.assign(g, { 'footpaths': 'gravel paths', 'benches': 4 + blk.seed % 12, 'playground': blk.seed % 3 ? 1 : 0 });
      if (blk.type === 'cemetery') g['graves'] = '≈ ' + Math.round((blk.B[2] - blk.B[0]) * (blk.B[3] - blk.B[1]) / 22).toLocaleString();
      if (ex.auto) {
        const n = k => ex.auto.props.filter(q => k.test(q[0])).length, ev = ex.auto.bays.filter(q => q[4] === 'ev').length;
        Object.assign(g, { 'pump islands': n(/^fuelpump/), 'charging bays': ev, 'marked parking bays': ex.auto.bays.length - ev, 'car wash': n(/^carwash/), 'air & water point': n(/^airpump/), 'cars on show or in the bays': n(/^(car(?!wash)|displaycar)/) });
      }
      const st = blk.type === 'stadium' && world.stadiumPlan(c, blk);
      if (st) {
        const side = ['main', 'right-hand', 'far', 'left-hand'];
        g[st.sport + ' field'] = st.size; [0, 1, 2, 3].forEach(k => { const a = st.segs.filter(q => q.side === k), n = a.reduce((x, q) => x + q.seats, 0); if (n) g[side[k] + ' stand'] = n.toLocaleString() + ' seats' + (a.some(q => q.roof) ? ', roofed' : ''); });
        g['ways in'] = st.gates.map(q => q.name).join(', '); g['scoreboards'] = st.screens.length; g['floodlight masts'] = st.masts.length; g['car parks'] = st.lots.length; g[st.kind === 'tennis' ? 'outside courts' : 'training courts'] = st.courts.length; g['training pitches'] = st.pitches.length;
      }
      if (blk.type === 'parking') g['parking spaces'] = '≈ ' + Math.round((blk.B[2] - blk.B[0]) * (blk.B[3] - blk.B[1]) / 26);
      const SC = (SeedRender && SeedRender.SHAPE_COL) || {}, colOf = {};
      for (const s2 of ex.sh || []) colOf[SHAPE_NAME[s2[0]] || s2[0]] = SC[s2[0]];
      Object.assign(colOf, { 'sports field': '#8fcf7e', 'car park': '#d8d6d4', trees: '#7fb069', 'market stalls': '#e8b04a', 'vegetable plot': colOf['vegetable plot'] });
      const grounds = Object.entries(g).filter(([, n]) => n).map(([n, k]) => li(typeof k === 'number' ? k + ' ×' : k, colOf[n] ? sw(colOf[n], n) : n));
      return list(`Buildings in this block (${L.length})`, items, L.length > 40 ? `… and ${L.length - 40} more` : '') + list('Grounds', grounds) + (L.length || grounds.length ? '' : list('Contents', [li('', 'open ground, no buildings')]));
    }
    case 'street': {
      const { c, cl } = P, bl = world.blocks(c, cl);
      const t = {}; for (const b of bl) { const n = world.blockName(c, b) || (BLOCK_DESC[b.type] || b.type).split(' – ')[0]; t[n] = (t[n] || 0) + 1; }
      return list('Blocks along this street (this side)', Object.entries(t).map(([n, k]) => li(k + ' ×', n)))
        + list('Street furniture', [li('', 'pavements both sides, street lights every ≈ 60 m, drains, bus stops on main roads, trees on wider streets')]);
    }
    case 'city': {
      const { c } = P, ds = world.districts(c);
      const dirb = `<div class="dirbtns"><button data-dfrom="${c.id}">🧭 Directions from here</button><button data-dto="${c.id}">To here</button></div>`;
      const cnt = {}; for (const t of c.plan.values()) cnt[t] = (cnt[t] || 0) + 1; for (const l of c.plan2.values()) for (const t of l) cnt[t] = (cnt[t] || 0) + 1;
      const byG = {}; for (const [t, n] of Object.entries(cnt)) { const g = (SW.FAC[t] && SW.FAC[t].grp) || 'Other'; (byG[g] = byG[g] || []).push(`${n > 1 ? n + ' × ' : ''}${(SW.FAC[t] ? SW.FAC[t].label : t).toLowerCase()}`); }
      return dirb + list(`Districts (${ds.length})`, ds.slice(0, 30).map(d => li(d.sat ? 'detached' : '', d.name)), ds.length > 30 ? `… and ${ds.length - 30} more` : '')
        + list('Facilities by sector', Object.entries(byG).sort().map(([g, a]) => li(g, a.join(', '))))
        + list('Outside the city', c.sites.map(s => li(s.type, s.name)).concat(world.stations.filter(s => s.city === c).map(s => li('station', s.name)), world.ports.filter(p => p.city === c).map(p => li('port', p.name))));
    }
    case 'road': {
      const { rd } = P, on = world.places.filter(p => p.road === rd.id);
      const links = world.roads.filter(r => r !== rd && (r.a.name === 'junction with ' + rd.ref || r.b.name === 'junction with ' + rd.ref));
      let tn = 0; for (let q = 1; q < rd.tun.length; q++) if (rd.tun[q] && !rd.tun[q - 1]) tn++;
      return list('Along this road', [li('From', rd.a.name), ...on.map(p => li(placeKind(p), p.name)), li('To', rd.b.name)])
        + list('Junctions & structures', [li('Side roads', links.length ? links.map(r => r.name || r.access || 'lane').slice(0, 8).join(', ') : 'none'), li('Tunnels', tn), ...(rd.hairpins ? [li('Hairpin bends', `${rd.hairpins} – climbs the hillside in switchbacks to keep the gradient ≤ ${[6, 8, 12, 18][rd.cls]} %`)] : []), li('Surface', rd.cls <= 2 ? 'asphalt, white lane markings, crash barriers on bends' : 'gravel / dirt')]);
    }
    case 'river': {
      const { rv } = P, n = rv.p.length / 2, ex = rv.p[n * 2 - 2], ey = rv.p[n * 2 - 1];
      const tribs = world.riversInRect(rv.x0, rv.y0, rv.x1, rv.y1).filter(o => o !== rv && o.parent !== rv.id && (() => { const m = o.p.length / 2, x = o.p[m * 2 - 2], y = o.p[m * 2 - 1]; for (let q = 0; q < rv.p.length; q += 8) if (Math.hypot(rv.p[q] - x, rv.p[q + 1] - y) < 600) return true; return false; })());
      const towns = world.citiesInRect(rv.x0, rv.y0, rv.x1, rv.y1).filter(c => { for (let q = 0; q < rv.p.length; q += 10) if (Math.hypot(rv.p[q] - c.x, rv.p[q + 1] - c.y) < c.R) return true; return false; });
      return list('Tributaries joining it', tribs.slice(0, 15).map(t => li(Math.round(t.maxW) + ' m', t.name || 'unnamed stream')))
        + list('Towns on its banks', towns.slice(0, 15).map(c => li(c.pop.toLocaleString(), c.name)))
        + list('Course', [li('Source', `${Math.round(world.elev(rv.p[0], rv.p[1], 9) * 5200)} m up in the hills`), li('Mouth', world.elev(ex, ey, 9) <= 0 ? 'the sea' : 'a larger river')]);
    }
    case 'rail': {
      const { rl } = P;
      return list(`Stations on the line (${rl.stops.length})`, rl.stops.slice(0, 30).map((id, i) => { const st = world.stations[typeof id === 'object' ? id.st : id]; return st ? li(i + 1, `${st.name} <small>${{ main: 'main station', town: 'town station', halt: 'halt' }[st.kind] || ''}</small>`) : ''; }));
    }
    case 'site': {
      const { s } = P, a = s.w * s.h;
      const parts = {
        airport: [['Runways', '2 parallel, asphalt with white markings'], ['Passenger terminal', '3 floors: arrivals (G), departures & security (1), lounges (2)'], ['Control tower', '≈ 45 m'], ['Hangars', '3 maintenance hangars'], ['Apron', `${8 + s.seed % 12} aircraft stands`], ['Car parks', 'multi-storey + long-stay']],
        airfield: [['Runway', '1, asphalt'], ['Terminal', '1 floor'], ['Hangar', 'general aviation'], ['Fuel farm', 'Jet A-1 tanks']],
        military: [['Barracks', `${4 + s.seed % 6} blocks, 3 floors`], ['Parade ground', 'asphalt square'], ['Vehicle depot', 'workshops & garages'], ['Firing range', 'earth banks'], ['Perimeter', 'double fence, guarded gate']],
        power: [['Turbine hall', 'gas turbines & generators'], ['Cooling towers', '3 × ≈ 110 m'], ['Switchyard', 'transformers & pylons'], ['Control building', 'control room, offices']],
        solar: [['Panel rows', `≈ ${Math.round(a / 9).toLocaleString()} panels`], ['Inverter stations', `${Math.max(2, Math.round(a / 120000))}`], ['Substation', 'grid connection']],
        wind: [['Turbines', `≈ ${Math.round(s.w / 400 * s.h / 450)} × 3.5 MW, white towers, 3 blades`], ['Access tracks', 'gravel'], ['Substation', 'grid connection']],
        nuclear: [['Reactor buildings', '2 containment domes'], ['Turbine hall', 'steam turbines'], ['Cooling towers', '2 × ≈ 150 m'], ['Spent-fuel store', 'shielded'], ['Security', 'triple fence, guard posts']],
        hydro: [['Dam', 'concrete gravity dam with spillway'], ['Power house', 'turbines below the dam'], ['Reservoir', 'drinking water & flood storage'], ['Fish ladder', 'beside the spillway']],
      }[s.type] || [];
      return list('What is inside', parts.map(([k, v]) => li(k, v)));
    }
    case 'place': case 'farm': {
      const L = P.L, B = L.B, X = L.X || {};
      const items = B.slice(0, 40).map((b, i) => `<div class="r fl" data-pb="${i}"><span>${b[4]} fl.</span><b>${b[5]}<small>${Math.round(b[2] - b[0])} × ${Math.round(b[3] - b[1])} m</small></b><i class="pv">floors ▸</i></div>`);
      const extra = [];
      if (L.silos && L.silos.length) extra.push(li(L.silos.length + ' ×', 'grain silos'));
      if (L.ponds && L.ponds.length) extra.push(li(L.ponds.length + ' ×', 'fish ponds'));
      for (const [k, n] of [['boats', 'boats'], ['umbrellas', 'sun umbrellas'], ['tents', 'tent pitches'], ['cages', 'fish cages'], ['lots', 'car parks'], ['pier', 'pier sections']]) if (X[k] && X[k].length) extra.push(li(X[k].length + ' ×', n));
      if (P.k === 'farm') extra.push(li('Fields', `≈ ${120 + P.f.seed % 180} ha around the yard`));
      return list(`Buildings (${B.length})`, items, B.length > 40 ? `… and ${B.length - 40} more` : '') + list('Grounds & equipment', extra);
    }
    case 'farmbld': case 'placebld': {
      const b = P.b, fl = b[4], T = P.f ? P.f.T : (P.p.temp !== undefined ? P.p.temp : world.temp(P.p.x, P.p.y, 0.05)), nm = b[5];
      const hs = hash(Math.round(b[0] * 13 + b[1] * 7) + (P.f ? P.f.seed : P.p.seed)), area = (b[2] - b[0]) * (b[3] - b[1]);
      // what is on each storey, by the kind of building (matched on its name)
      const PROG = [
        [/hotel|inn|motel|lodge|travel|resort/i, q => q === 0 ? 'reception, lobby, restaurant & bar, kitchen' : `guest rooms ${q}01–${q}${String(Math.max(4, Math.round(area * 0.75 / 30))).padStart(2, '0')}, linen room`],
        [/spa|pool/i, q => q === 0 ? 'indoor pool, sauna, changing rooms' : 'treatment rooms, gym'],
        [/restaurant|diner|café|cafe|orangery/i, q => q === 0 ? 'dining room, kitchen, toilets' : 'private dining room, staff room'],
        [/chalet|cabin|cottage|bungalow/i, q => q === 0 ? 'living room with kitchenette, shower room, bedroom' : 'sleeping loft'],
        [/farmhouse|house$|^house|home/i, q => q === 0 ? 'kitchen, living room, bathroom, boot room' : 'bedrooms'],
        [/church|chapel|mosque|temple/i, q => q === 0 ? 'prayer hall / nave' : 'gallery'],
        [/lighthouse/i, q => q === 0 ? 'entrance, store' : 'spiral stair; lantern room at the top'],
        [/tower|lookout/i, q => q === 0 ? 'entrance & stair' : q === fl - 1 ? 'look-out cab with all-round windows' : 'stair landing'],
        [/toll|office|control|visitor|ranger/i, q => q === 0 ? 'public counter / exhibition, toilets' : 'offices, control room, staff room'],
        [/market|auction/i, q => q === 0 ? 'auction floor & fish stalls, cold room' : 'offices'],
        [/garage|repair|workshop|maintenance|ski|store/i, q => q === 0 ? 'workshop / storage bays, tool room' : 'storage'],
        [/greenhouse|glass/i, q => 'growing benches, irrigation & heating pipes'],
        [/barn|shed|sty|fold|parlour|coop|stable|hall/i, q => q === 0 ? 'open hall for animals / machinery / feed' : 'hayloft'],
      ];
      const prog = (PROG.find(([re]) => re.test(nm)) || [null, q => q === 0 ? 'main room, entrance' : 'upper rooms'])[1];
      const rows = [`<div class="r fl" data-fi="${fl}"><span><b class="lvl">Roof</b></span><b>${T > 0.55 && !farmy ? 'Flat roof terrace' : 'Roof'}</b><i class="pv">plan ▸</i></div>`];
      P.T = T;
      for (let q = fl - 1; q >= 0; q--) rows.push(`<div class="r fl" data-fi="${q}"><span><b class="lvl">${q === 0 ? 'G' : q}</b><em>${world.placeStoreyH(nm, q, fl).toFixed(1)} m</em></span><b>${prog(q)}</b><i class="pv">plan ▸</i></div>`);
      const farmy = /barn|shed|sty|fold|parlour|coop|stable|hall|garage|store|workshop/i.test(nm);
      const wall = /greenhouse|glass/i.test(nm) ? ['glass & aluminium frame', '#d8ecf2']
        : farmy ? (T > 0.5 ? ['corrugated steel, sun-faded grey', '#b9b3a6'] : hs % 2 ? ['red-painted timber boarding', '#9b3b2a'] : ['green steel cladding', '#5f7d5a'])
        : T > 0.55 ? [['whitewashed render', '#efe9dc'], ['ochre render', '#e3c48c']][hs % 2] : T < 0.25 ? [['dark-stained timber', '#5a4232'], ['red-painted timber', '#9b3b2a']][hs % 2] : [['stone and render', '#cfc5b2'], ['local stone', '#a9a294'], ['white render', '#f1efe8']][hs % 3];
      const roof = /greenhouse|glass/i.test(nm) ? ['glass roof', '#d8ecf2'] : T > 0.55 ? (farmy ? ['corrugated metal roof', '#a8a49b'] : ['flat roof terrace', '#e6e2d8'])
        : farmy ? ['pitched corrugated steel roof', '#6c6f73'] : [['dark slate roof', '#4a4e55'], ['red clay tile roof', '#a9472f'], ['grey steel roof', '#6c6f73']][hs % 3];
      return list('Exterior & colours', [li('Walls', sw(wall[1], wall[0])), li('Roof', sw(roof[1], roof[0]))]) + list(`Floor by floor (${fl} storey${fl > 1 ? 's' : ''}) · click a floor for its plan`, rows);
    }
    case 'reserve': {
      const { rs } = P, inside = world.places.filter(p => p.parent === rs.id || p.id === rs.visitor);
      return list('Inside the park', inside.map(p => li(placeKind(p), p.name))) + list('Wildlife', rs.animals.map(a => li('', a)));
    }
    case 'station': {
      const { st } = P;
      return list('Station layout', [li('Platforms', st.kind === 'main' ? '6–10, covered by a train shed' : st.kind === 'town' ? '2–3 with shelters' : '1–2 short platforms'), li('Concourse', st.kind === 'halt' ? 'ticket machine & shelter' : 'ticket hall, shops, cafés, toilets'), li('Interchange', st.kind === 'main' ? 'bus & taxi ranks, bike parking' : 'bus stop, car park')]);
    }
    case 'port': {
      const { pt } = P, X = world.portLayout(pt).X;
      return list('Port contents', [X.cranes && li(X.cranes.length + ' ×', 'ship-to-shore cranes'), X.ships && li(X.ships.length + ' ×', 'ships at berth'), X.boats && li(X.boats.length + ' ×', 'boats'), X.pontoons && li(X.pontoons.length + ' ×', 'marina pontoons')].filter(Boolean));
    }
    case 'land': case 'water': {
      const { wx, wy, country } = P;
      if (P.z < 7) {
        const cs = world.cities.filter(c => c.country === country.id).sort((a, b) => b.pop - a.pop);
        return list(`${country.name}: largest of ${cs.length} cities`, cs.slice(0, 15).map(c => li(c.pop.toLocaleString(), c.name + (c.capital ? ' ★ capital' : ''))));
      }
      const near = world.placesInRect(wx - 8000, wy - 8000, wx + 8000, wy + 8000).filter(p => PLACE_KIND[p.type]).sort((a, b) => Math.hypot(a.x - wx, a.y - wy) - Math.hypot(b.x - wx, b.y - wy));
      const farms = world.farmsteads(Math.floor(wx / 3000), Math.floor(wy / 3000));
      return list('Nearby', near.slice(0, 10).map(p => li(`${(Math.hypot(p.x - wx, p.y - wy) / 1000).toFixed(1)} km`, `${p.name} <small>${placeKind(p).toLowerCase()}</small>`)).concat(farms.slice(0, 5).map(f => li(`${(Math.hypot(f.x - wx, f.y - wy) / 1000).toFixed(1)} km`, `${f.name} <small>farmstead</small>`))));
    }
    default: return '';
  }
}
export function openDetail(mx, my) {
  const html = inspect(mx, my);
  if (!html) return;
  const m0 = mppAt(view.z), swx = view.x + (mx - cw / 2) * m0, swy = view.y + (my - ch / 2) * m0;
  detailBody.innerHTML = (state.pick && state.pick.k === 'building' ? html.replace(/<div class="dir"><div class="dh">Floor directory<\/div>[\s\S]*?<\/div><\/div>$/, '') : html) + details()
    + `<div class="dirbtns"><button data-sv="${swx.toFixed(1)},${swy.toFixed(1)}">🚶 Street View here</button></div>`;
  state.sel = state.pick;
  detailBox.style.display = 'block';
  detailBody.scrollTop = 0;
}
document.getElementById('detailClose').addEventListener('click', () => { detailBox.style.display = 'none'; planTip.style.display = 'none'; });
detailBody.addEventListener('click', e => { const b = e.target.closest('[data-sv]'); if (b) { const [x, y] = b.dataset.sv.split(',').map(Number); enterStreetView(x, y); } });
window.__seedmapDetail = (mx, my) => { openDetail(mx, my); return detailBody.innerHTML; };

