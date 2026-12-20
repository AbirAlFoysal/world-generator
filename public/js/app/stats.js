// Bureau of Statistics: census of the whole world, computed in a background worker.

import { world } from './map.js';

// ------------------------------------------------------------ Bureau of Statistics
const statsCache = new Map();
let statsWorker = null;
const OLD_FAC = {
  cityhall: ['City hall', 'Government'], police: ['Police station', 'Public safety'], fire: ['Fire station', 'Public safety'], 'site:military': ['Army base', 'Public safety'],
  school: ['School', 'Education'], hospital: ['Hospital', 'Health'], market: ['Marketplace', 'Commerce'], worship: ['Place of worship', 'Religion & memorial'],
  cemetery: ['Cemetery', 'Religion & memorial'], park: ['Park', 'Sport & leisure'], plaza: ['Public square', 'Sport & leisure'], stadium: ['Stadium', 'Sport & leisure'],
  parking: ['Car park', 'Transport'], trainstation: ['Railway station building', 'Transport'], busstation: ['Bus terminal', 'Transport'],
  'site:airport': ['International airport', 'Transport'], 'site:airfield': ['Regional airport', 'Transport'], 'site:power': ['Power plant', 'Utilities'], 'site:solar': ['Solar farm', 'Utilities'],
  'site:wind': ['Wind farm', 'Utilities'], 'site:nuclear': ['Nuclear power station', 'Utilities'], 'site:hydro': ['Hydro-electric dam', 'Utilities'],
  industrial: ['Industrial block', 'Commerce'], downtown: ['Downtown office block', 'Commerce'], res: ['Apartment-block city block', 'Housing'], suburb: ['Suburban house block', 'Housing'], vacant: ['Vacant lot', 'Housing'],
};
const GROUPS = ['Government', 'Public safety', 'Education', 'Health', 'Culture', 'Commerce', 'Services', 'Media', 'Transport', 'Industry', 'Sport & leisure', 'Religion & memorial', 'Utilities', 'Housing'];
const nf = v => Math.round(v).toLocaleString();
const plural = l => /us$/.test(l) ? l + 'es' : /s$/.test(l) ? l : /[^aeiou]y$/.test(l) ? l.slice(0, -1) + 'ies' : l + 's';
const km = m => nf(m / 1000) + ' km';
const km2 = a => nf(a / 1e6) + ' km²';
function openStats() {
  const box = document.getElementById('stats'), body = document.getElementById('statsBody');
  box.style.display = 'block';
  const seed = world.seedStr;
  if (statsCache.has(seed)) { body.innerHTML = statsHTML(statsCache.get(seed)); return; }
  body.innerHTML = `<h2>📊 Bureau of Statistics</h2><div class="note">Census of seed “${seed}” in progress — counting every city, building, road and farm…</div><div class="prog"><i id="sprog"></i></div><div class="note" id="smsg"></div>`;
  if (statsWorker) statsWorker.terminate();
  statsWorker = new Worker(new URL('../workers/stats-worker.js', import.meta.url), { type: 'module' });
  statsWorker.onmessage = e => {
    const m = e.data;
    if (m.type === 'progress') { const p = document.getElementById('sprog'), t = document.getElementById('smsg'); if (p) p.style.width = Math.round(m.p * 100) + '%'; if (t) t.textContent = m.msg; return; }
    statsCache.set(m.stats.seed, m.stats); statsWorker.terminate(); statsWorker = null;
    if (world.seedStr === m.stats.seed && box.style.display === 'block') body.innerHTML = statsHTML(m.stats);
  };
  statsWorker.onerror = err => { body.innerHTML += `<div class="note">Census failed: ${err.message}</div>`; };
  statsWorker.postMessage({ seed });
}
function statsHTML(S) {
  const kv = (k, v) => `<div class="kv"><span>${k}</span><b>${v}</b></div>`;
  const tile = (v, k) => `<div class="tile"><b>${v}</b><span>${k}</span></div>`;
  const B = S.buildings, T = S.transport, C = S.countryside, P = S.pop;
  // facilities grouped
  const groups = {};
  for (const [t, v] of Object.entries(S.facilities)) {
    const meta = S.FACLABEL[t] || OLD_FAC[t];
    if (!meta) continue;
    const n = v.exact + v.est;
    if (!n) continue;
    (groups[meta[1]] = groups[meta[1]] || []).push([meta[0], n, v.est > 0]);
  }
  groups.Transport = (groups.Transport || []).concat([['Sea port', Object.values(T.ports).reduce((a, b) => a + b, 0), false], ['Ferry route', T.ferries, false]]);
  const facHTML = GROUPS.filter(g => groups[g]).map(g => `<div class="grp"><h4>${g}</h4>${groups[g].sort((a, b) => b[1] - a[1]).map(([l, n, e]) => kv(n === 1 ? l : plural(l), (e ? '≈ ' : '') + nf(n))).join('')}</div>`).join('');
  const bmax = Math.max(...S.land.biomes.map(b => b[1]));
  const roadN = ['Motorways', 'Regional roads', 'Local roads', 'Unpaved tracks', 'Hiking trails'];
  const placeN = { village: 'Villages', fishing: 'Fishing villages', beach: 'Public beaches', resort: 'Seaside resorts', lighthouse: 'Lighthouses', grounds: 'Fishing grounds',
    reserve: 'Nature reserves & parks', visitor: 'Visitor centres', lodge: 'Safari lodges', camp: 'Campsites', viewpoint: 'Viewpoints', hut: 'Mountain huts', pass: 'Mountain passes', rest: 'Motorway rest areas',
    toll: 'Motorway toll plazas', lookout: 'Fire lookout towers', hotel: 'Country & roadside hotels' };
  const farmN = { crop: 'Arable farms', dairy: 'Dairy farms', poultry: 'Poultry farms', greenhouse: 'Greenhouse nurseries', orchard: 'Orchards', pigs: 'Pig farms',
    sheep: 'Sheep farms', mushroom: 'Mushroom farms', fishfarm: 'Fish farms (aquaculture)', processing: 'Agricultural processing plants' };
  return `<h2>📊 Bureau of Statistics</h2><div class="note">Official census of the world generated from seed “${S.seed}”. Values marked ≈ are estimated from a sample of city blocks; all others are exact counts.</div>
  <div class="tiles">${tile(nf(P.total), 'people')}${tile(nf(P.cityCount), 'cities & towns')}${tile(nf(P.villageCount), 'villages')}${tile(S.countries.length, 'countries')}
    ${tile('≈ ' + nf(B.total), 'buildings')}${tile('≈ ' + nf(B.houses + B.apartments), 'homes (buildings)')}${tile(km2(S.land.farmland), 'farmland')}${tile(km(T.railKm), 'of railway')}</div>
  <h3>People & housing</h3><div class="cols">
    <div class="grp"><h4>Population</h4>${kv('Total', nf(P.total))}${kv('In cities & towns', nf(P.urban) + ' (' + (P.urban / P.total * 100).toFixed(1) + '%)')}${kv('In villages', nf(P.villages))}
      ${kv('Average city size', nf(P.urban / P.cityCount))}</div>
    <div class="grp"><h4>Housing stock</h4>${kv('Family houses', '≈ ' + nf(B.houses))}${kv('Apartment blocks', '≈ ' + nf(B.apartments))}${kv('Residential floor area', '≈ ' + km2(B.homesFA))}
      ${kv('Living space per person', '≈ ' + B.m2pp.toFixed(0) + ' m²')}${kv('Mixed-use (shops below homes/offices)', '≈ ' + nf(B.mixed))}${kv('Average floors per building', (B.floors / B.total).toFixed(1))}</div>
    <div class="grp"><h4>Settlements by size</h4>${Object.entries(S.cities).map(([k, v]) => kv(k, nf(v))).join('')}${kv('Villages', nf(P.villageCount))}</div></div>
  <h3>Largest cities</h3><table><tr><th>#</th><th>City</th><th>Country</th><th>Population</th></tr>${S.top.map((c, i) => `<tr><td>${i + 1}</td><td>${c.name}${c.capital ? ' ★' : ''}</td><td>${c.country}</td><td>${nf(c.pop)}</td></tr>`).join('')}</table>
  <h3>Facilities & services</h3><div class="cols">${facHTML}</div>
  <h3>Transport</h3><div class="cols">
    <div class="grp"><h4>Roads</h4>${roadN.map((n, k) => kv(n, `${nf(T.roads[k])} · ${km(T.roadKm[k])}`)).join('')}${kv('Back roads (road-to-road links)', nf(T.backRoads || 0))}${kv('Lonely long-distance roads', nf(T.lonelyRoads || 0))}${kv('Hotel access roads', nf(T.hotelRoads || 0))}${kv('Road tunnels', nf(T.roadTunnels))}${kv('Mountain passes', nf(T.passes))}</div>
    <div class="grp"><h4>Railways</h4>${kv('Lines', nf(T.railLines))}${kv('Network length', km(T.railKm))}${kv('High-speed', km(T.hsKm))}${kv('Rail tunnels', nf(T.railTunnels))}
      ${kv('Central stations', nf(T.stations.main))}${kv('Town stations', nf(T.stations.town))}${kv('Village halts', nf(T.stations.halt))}</div>
    <div class="grp"><h4>Train services</h4>${kv('Regional (all stops)', nf(T.services.RE || 0))}${kv('InterCity (major stops)', nf(T.services.IC || 0))}${kv('Express (non-stop)', nf(T.services.EX || 0))}${kv('High-speed (non-stop)', nf(T.services.HSR || 0))}</div>
    <div class="grp"><h4>Air & sea</h4>${kv('International airports', nf(T.airports))}${kv('Regional airports', nf(T.airfields))}${kv('Container ports', nf(T.ports.container || 0))}${kv('Ferry terminals', nf(T.ports.ferry || 0))}${kv('Town harbours', nf(T.ports.harbour || 0))}${kv('Ferry routes', nf(T.ferries))}</div></div>
  <h3>Land & countryside</h3><div class="cols">
    <div class="grp"><h4>Land use</h4>${kv('Land', km2(S.land.land))}${kv('Sea & lakes', km2(S.land.water))}${S.land.biomes.map(([n, a]) => `<div class="kv"><span><i class="bar" style="width:${Math.max(2, a / bmax * 60)}px"></i>${n}</span><b>${km2(a)}</b></div>`).join('')}
      ${kv('Farmland per person', S.people.farmPerPerson.toFixed(2) + ' ha')}</div>
    <div class="grp"><h4>Farms</h4>${kv('Farmsteads', '≈ ' + nf(C.farmsteads))}${Object.entries(C.farmKinds).sort((a, b) => b[1] - a[1]).map(([k, v]) => kv(farmN[k] || k, '≈ ' + nf(v))).join('')}
      ${kv('Average farm size', '≈ ' + nf(S.land.farmland / 1e4 / Math.max(1, C.farmsteads + P.villageCount * 8)) + ' ha')}</div>
    <div class="grp"><h4>Countryside & coast</h4>${Object.entries(C.places).filter(([k]) => placeN[k]).map(([k, v]) => kv(placeN[k], nf(v))).join('')}${kv('Rivers', nf(C.rivers))}${kv('Named peaks', nf(C.peaks))}${kv('Army bases', nf(C.sites.military))}</div></div>
  <h3>Homes & industry by type</h3><div class="cols">${Object.entries(B.kinds || {}).sort((a, b) => b[1] - a[1]).map(([u, n]) => kv(u, '≈ ' + nf(n))).join('')}</div>
  <h3>Buildings by use</h3><div class="cols">${B.uses.map(([u, n]) => kv(u, '≈ ' + nf(n))).join('')}</div>
  <h3>Countries</h3><table><tr><th>Country</th><th>Capital</th><th>Cities</th><th>Urban population</th><th>Land area</th></tr>${S.countries.map(c => `<tr><td>${c.name}</td><td>${c.capital}</td><td>${c.cities}</td><td>${nf(c.pop)}</td><td>${km2(c.area)}</td></tr>`).join('')}</table>
  <div class="note" style="margin-top:14px">Housing model: residents of each home = its residential floor area ÷ the city's living space per person; farmland: ≈0.45 ha per person in towns (less per head in big cities), ≈6 ha per village household.</div>`;
}
document.getElementById('statsBtn').onclick = openStats;
document.getElementById('statsClose').onclick = () => { document.getElementById('stats').style.display = 'none'; };
document.getElementById('stats').onclick = e => { if (e.target.id === 'stats') e.target.style.display = 'none'; };

