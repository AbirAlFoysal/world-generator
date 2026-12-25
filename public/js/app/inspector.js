// Hover inspector: what is under the mouse, at every zoom (cards for cities, buildings, stations, ports, places...).

import { SeedWorld, describeRoad, describeStreet } from '../world/index.js';
import { canvas, mppAt, view } from './context.js';
import { pointers } from './input.js';
import { ch, cw, invalidate, world } from './map.js';
import { state } from './state.js';

// ------------------------------------------------------------ hover inspector (works at every zoom)
export const POI = {
  cityhall: ['#6b5b95', '⌂', 12.5, 'City hall'], trainstation: ['#55558a', 'T', 12.5, 'Train station'], hospital: ['#d23f3f', '+', 13, 'Hospital'],
  stadium: ['#3b6fb6', '◎', 13, 'Stadium'], busstation: ['#2a7de1', 'B', 13, 'Bus terminal'], market: ['#d9822b', 'M', 13.3, 'Marketplace'],
  police: ['#3557b7', '★', 13.6, 'Police station'], fire: ['#d4532b', 'F', 13.6, 'Fire station'], school: ['#8d6e3f', 'A', 14, 'School'],
  worship: ['#8a6d3b', '✦', 14.2, 'Place of worship'], park: ['#2f7d32', '♣', 14.4, 'Park'], cemetery: ['#5a7a5a', '†', 14.8, 'Cemetery'],
  plaza: ['#7a6a4f', '◆', 15, 'Public square'], parking: ['#4a7bd0', 'P', 15.2, 'Parking lot'],
};
const FAC = SeedWorld.FAC;
for (const k in FAC) POI[k] = [FAC[k].col, FAC[k].g, FAC[k].z, FAC[k].label];
export const BLOCK_DESC = {
  res: 'Residential – apartment blocks', suburb: 'Residential – houses with gardens', downtown: 'Downtown – offices & commerce', offices: 'Offices',
  industrial: 'Industrial zone – factories & warehouses', vacant: 'Vacant lot / open green space', stadium: 'Stadium',
};
// how a neighbourhood's blocks are built (blk.form)
const FORM_DESC = {
  detached: 'detached houses with gardens', semi: 'semi-detached pairs', terrace: 'terraced (row) houses', villa: 'villas on large plots',
  bungalow: 'single-storey bungalows', cottage: 'small cottages on narrow plots', mixed: 'houses mixed with small blocks of flats',
  rows: 'apartment buildings along the street', perimeter: 'perimeter block round a courtyard', slabs: 'slab blocks in open green space',
  towers: 'towers in a park', courts: 'garden courts of low-rise flats', shophouse: 'shophouses: shops below, homes above',
  park: 'business park with car parks', block: 'office block round a service yard', tower: 'office towers on a plaza',
};
const FAC_INFO = {
  parliament: 'debating chamber, committee rooms, public gallery', ministry: 'national ministry headquarters', govoffice: 'tax office, land registry, civil records, permits',
  court: 'court rooms, judges’ chambers, holding cells', embassy: 'consulate, visa section, ambassador’s residence', postoffice: 'counters, parcel lockers, sorting room',
  prison: 'cell blocks, exercise yard, perimeter wall & watch posts', university: 'faculties, lecture halls, library, labs, sports hall, student union',
  kindergarten: 'classrooms, nap room, fenced garden with sandpit & swings', library: 'lending library, reading rooms, archives, study spaces',
  museum: 'galleries, exhibitions, café, museum shop', theatre: 'main auditorium, studio stage, foyer bar', opera: 'opera & ballet stage, 1,800 seats, orchestra pit',
  cinema: 'multi-screen cinema', zoo: 'animal enclosures, aquarium & reptile houses, petting farm', botanic: 'glasshouses, flower beds, arboretum, pond',
  clinic: 'GP practice, dentist, pharmacy, X-ray', nursing: 'residential care for the elderly, garden', mall: 'department stores, shops, food court, cinema, car park',
  hotel: 'rooms & suites, restaurant, pool, conference rooms', convention: 'exhibition halls, conference centre, car park', fuel: 'pumps under a canopy, shop, air & water, car wash', cardealer: 'new cars on show at the street, showroom, workshop, used cars', evhub: 'rapid chargers under a solar roof, lounge',
  busdepot: 'bus garage, workshop, overnight parking for city buses', pool: 'indoor pool, outdoor 50 m pool, diving, sunbathing lawn', sports: 'sports hall, football pitch, tennis courts, gym',
  playground: 'swings, slides, climbing frame, sandpit', community: 'meeting rooms, youth club, hall for hire, court', racecourse: 'turf & dirt track, grandstand, stables, betting hall',
  golf: '9–18 holes, fairways, greens, bunkers, clubhouse', themepark: 'roller coaster, big wheel, rides, lake, food stands', allotments: 'rented vegetable plots with garden sheds',
  substation: 'transformers & switchgear, fenced, unmanned', watertower: 'elevated drinking-water tank keeping up the town’s water pressure', telecom: 'TV / radio / mobile transmitter mast',
  datacentre: 'server halls, backup generators, cooling', recycling: 'containers for glass, metal, paper, garden waste', waterworks: 'filter beds, clear-water tanks, pumping station – drinking water',
  sewage: 'settling tanks, aeration basins, sludge treatment', landfill: 'capped waste mounds, sorting hall, weighbridge',
};
for (const k in FAC) BLOCK_DESC[k] = FAC[k].label + (FAC_INFO[k] ? ' – ' + FAC_INFO[k] : '');
const tip = document.getElementById('tip');
function inPoly(P, x, y) {
  let ins = false;
  for (let i = 0, j = P.length - 2; i < P.length; j = i, i += 2) {
    if ((P[i + 1] > y) !== (P[j + 1] > y) && x < (P[j] - P[i]) * (y - P[i + 1]) / (P[j + 1] - P[i + 1]) + P[i]) ins = !ins;
  }
  return ins;
}
const COMPASS = ['east', 'north-east', 'north', 'north-west', 'west', 'south-west', 'south', 'south-east'];
const compass = (dx, dy) => COMPASS[(Math.round(Math.atan2(-dy, dx) / (Math.PI / 4)) + 8) % 8];
const FORM_NAME = { grid: 'grid street plan', planned: 'planned sectors', organic: 'unplanned, crooked streets', radial: 'ring roads and avenues', garden: 'garden-suburb plan', suburban: 'suburban closes round a grid centre' };
const MODE_NAME = { terraces: 'terraces along the slope', lanes: 'grown without a plan', planned: 'laid-out estate', crescents: 'crescents and greens', boulevards: 'avenues meeting in stars', closes: 'cul-de-sacs' };
const inRing = (P, x, y) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > y) !== (P[j][1] > y) && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
const fmtArea = a => a >= 1e6 ? (a / 1e6).toFixed(a >= 1e7 ? 0 : 1) + ' km²' : a >= 1e4 ? (a / 1e4).toFixed(1) + ' ha' : Math.round(a).toLocaleString() + ' m²';
const sizeClass = p => SeedWorld.tierOf(p).label;
const ROLE = { capital: 'national capital', regional: 'regional centre', port: 'port town', fishing: 'fishing town', industrial: 'industrial town',
  agricultural: 'agricultural market town', mountain: 'mountain town', commuter: 'commuter town', market: 'market town' };
const quarterLabel = (c, q) => q.type === 'downtown' && c.pop < 30000 ? SeedWorld.QUARTERS.downtown.town : SeedWorld.QUARTERS[q.type].label;
const row = (k, v) => `<div class="r"><span>${k}</span><b>${v}</b></div>`;
const card = (title, sub, rows) => `<div class="t">${title}</div>${sub ? `<div class="s">${sub}</div>` : ''}${rows.join('')}`;
function sideVec(f, side) {
  const lx = side === 1 ? 1 : side === 3 ? -1 : 0, ly = side === 0 ? -1 : side === 2 ? 1 : 0;
  return [lx * f.ux - ly * f.uy, lx * f.uy + ly * f.ux];
}
// postal address, written the way a letter would be addressed
const addrHtml = (a, noNumber) => `${noNumber ? a.street : a.line1}<br><small>${a.line2}<br>${a.country}</small>`;
// countryside: no street grid, so the address is the place name, the road it is reached from and the nearest town
function ruralAddr(x, y, name, via) {
  let best = null, bd = 1e30;
  for (const c of world.citiesInRect(x - 60000, y - 60000, x + 60000, y + 60000)) { const d = Math.hypot(c.x - x, c.y - y); if (d < bd) { bd = d; best = c; } }
  const country = world.countries[world.countryAt(x, y)].name;
  const near = best ? `${(bd / 1000).toFixed(bd < 10000 ? 1 : 0)} km from ${best.name}` : 'remote area';
  return `${name}<br><small>${via ? via + ', ' : ''}${near}<br>${country}</small>`;
}
function cityCard(c) {
  const country = world.countries[c.country];
  const has = new Set([...c.plan.values()]);
  const fac = [];
  for (const s of c.sites) fac.push({ airport: 'international airport', airfield: 'regional airport', military: 'army base', power: 'power plant', solar: 'solar farm', wind: 'wind farm', nuclear: 'nuclear power station', hydro: 'hydro dam' }[s.type]);
  if (has.has('trainstation')) fac.push('train station');
  if (has.has('busstation')) fac.push('bus terminal');
  if (world.ferries.some(f => f.a === c || f.b === c)) fac.push('ferry port');
  const cnt = {};
  for (const t of c.plan.values()) cnt[t] = (cnt[t] || 0) + 1;
  for (const l of c.plan2.values()) for (const t of l) cnt[t] = (cnt[t] || 0) + 1;
  for (const t of Object.keys(cnt)) if (POI[t] && t !== 'trainstation' && t !== 'busstation' && t !== 'park' && t !== 'parking') fac.push((cnt[t] > 1 ? cnt[t] + ' × ' : '') + POI[t][3].toLowerCase());
  const pm = world.popModel(c);
  // the city's districts: its special quarters by name, the residential / suburban / fringe ones counted
  const ql = world.quarterList(c), spec = ql.filter(q => q.q.special), gen = {};
  for (const q of ql) if (!q.q.special) gen[q.label] = (gen[q.label] || 0) + 1;
  const mega = c.mega >= 0 ? world.megalopolises[c.mega] : null;
  return card(c.name, `${sizeClass(c.pop)} · ${ROLE[c.role] || c.role}${c.capital ? ' · capital of ' + country.name : ' · ' + country.name}`, [
    ...(mega ? [row('Megalopolis', `${mega.name}: ${mega.members.length} cities & towns, ≈ ${(mega.pop / 1e6).toFixed(1)} million people`)] : []),
    row('Districts', [...spec.map(q => `${q.name}${q.name.includes(q.label) ? '' : ' (' + q.label.toLowerCase() + ')'}`),
      ...Object.entries(gen).map(([k, n]) => `${n} ${k.toLowerCase()}${n > 1 && !k.endsWith('s') ? 's' : ''}`)].join(', ')),
    row('Population', c.pop.toLocaleString()), row('Urban area', '≈ ' + fmtArea(Math.PI * c.R * c.R * 0.8)),
    row('Density', '≈ ' + Math.round(c.pop / (Math.PI * c.R * c.R * 0.8 / 1e6)).toLocaleString() + ' people / km²'),
    ...(pm ? [row('Homes', `${pm.houses.toLocaleString()} houses, ${pm.apartments.toLocaleString()} apartment blocks`), row('Living space', `≈ ${Math.round(pm.m2pp)} m² per person`)] : [row('Homes', 'zoom in to count')]),
    ...(c.sat ? [row('Layout', `scattered: the main city plus ${c.sat.length} detached part${c.sat.length > 1 ? 's' : ''} across a green belt: ${c.sat.map(q => `${q.name} (${SeedWorld.OUTLIERS[q.kind].label.toLowerCase()})`).join(', ')}`)] : []),
    ...(c.wedge ? [row('Green wedges', `${c.wedge.n} wedges of countryside reach in toward the centre`)] : []),
    row('Farmland', `≈ ${fmtArea(c.farmArea)} of fields & pasture, mostly on the best land on ${c.farmCells > 40 ? 'one or two sides of the city' : 'one side of town'}, along its roads and in outlying patches (${(c.farmArea / c.pop / 1e4).toFixed(2)} ha per person)`),
    row('Setting', [c.coastal && 'coastal', c.river && 'on a river', FORM_NAME[c.form]].filter(Boolean).join(', ')),
    `<div class="f">${fac.map(f => `<i>${f}</i>`).join('')}</div>`,
  ]);
}
// the plot's walls, fences and gates (world/parts/boundaries.js)
function boundaryRows(c, b, bi) {
  let pb = null;
  try { pb = world.plotBoundary(c, b, bi); } catch (e) { pb = null; }
  if (!pb) return [];
  if (!pb.enclosed) return [row('Boundary', pb.sides.length ? `open front; ${pb.sides.join('; ')} at the sides and back` : 'none (an open plot)')];
  return [row('Boundary', pb.front), ...(pb.sides.length ? [row('Sides & back', pb.sides.join('; '))] : []), row('Gates', pb.gates.length ? pb.gates.join('; ') : 'none')];
}
export function inspect(mx, my) {
  if (!world) return '';
  const mpp = mppAt(view.z), left = view.x - cw / 2 * mpp, top = view.y - ch / 2 * mpp;
  const wx = left + mx * mpp, wy = top + my * mpp, z = view.z, tol = 5 * mpp;
  state.hoverShape = null; state.pick = { k: 'none', wx, wy, z };
  let hit = null;
  for (let i = state.hoverList.length - 1; i >= 0; i--) if (inPoly(state.hoverList[i].poly, mx, my)) { hit = state.hoverList[i]; break; }
  state.hovered = hit;
  if (hit) {
    const { bl, c, b, bi } = hit, f = world.frame(c, b);
    const USES = SeedWorld.USES, BUS = SeedWorld.BUSINESS;
    const [vx, vy] = sideVec(f, bl[7]);
    const ten = world.tenants(c, b, bi);
    const mixed = ten.length > 1 && bl[9] > 0;
    const single = bl[8] >= 0 && bl[6] === 1;
    const bk = world.buildingKind(b, bl);
    const title = single ? world.businessName(c, b, bi, bl[8]) : POI[b.type] && b.type !== 'market' ? world.blockName(c, b)
      : mixed ? `Mixed-use ${bl[5] === 2 ? 'tower' : 'building'}` : bk.name;
    const sub = single ? `${BUS[bl[8]]} · ${USES[bl[5]].toLowerCase()}` : mixed ? `${USES[bl[5]]} with shops on the ${bl[9] > 1 ? 'lower floors' : 'ground floor'}` : USES[bl[5]];
    const d = world.districtAt(c, f.ox, f.oy);
    const dir = ten.length && !single ? `<div class="dir"><div class="dh">Floor directory</div>${ten.map(t => `<div class="r"><span>${t.floors}</span><b>${t.what}</b></div>`).join('')}</div>` : '';
    const U = SeedWorld.U, home = bl[5] === U.HOUSE || bl[5] === U.APT;
    const resRows = home ? (() => {
      const n = world.residents(c, bl), pm = world.popModel(c), fa = (bl[2] - bl[0]) * (bl[3] - bl[1]) * (bl[6] - (bl[5] === U.HOUSE ? 0 : bl[9]));
      const hhN = bl[5] === U.HOUSE ? world.houseHouseholds(bl) : Math.max(1, Math.round(n / pm.hh));
      return [row('Residents', `≈ ${n} people`), row('Households', `${bl[5] === U.HOUSE ? hhN : '≈ ' + hhN} (${(n / hhN).toFixed(1)} people each, ≈ ${Math.round(fa * 0.8 / n)} m² living space per person)`)];
    })() : [];
    state.pick = { k: 'building', c, b, bi, bl, title };
    return card(title, sub, [
      row('Address', addrHtml(world.postal(c, b, bl))),
      ...resRows,
      row('Building type', bk.name), row('Structure', bk.structure),
      row('Floors', bl[6] + (bl[6] >= 40 ? ' (skyscraper)' : '')), row('Height', Math.round(bl[4]) + ' m'),
      row('Footprint', `${Math.round(bl[2] - bl[0])} × ${Math.round(bl[3] - bl[1])} m`),
      row(POI[b.type] ? 'Main gate' : 'Entrance', `faces ${compass(vx, vy)}, onto ${world.postal(c, b, bl).street}`),
      ...boundaryRows(c, b, bi),
      row('Area', `${d ? d.name + ', ' : ''}${c.name}`), dir,
    ]);
  }
  for (const X of state.crossList || []) if (Math.hypot(wx - X.x, wy - X.y) < Math.max(8, 8 * mpp)) {      // lights, officers or signs at a crossing
    state.pick = { k: 'crossing', X, wx, wy, z }; return card(SeedWorld.CONTROLS[X.kind].label, 'Crossing', world.describeCrossing(X).map(q => row(...q)));
  }
  for (const t of state.turnList || []) if (Math.hypot(wx - t.x, wy - t.y) < Math.max(12, 9 * mpp)) {      // a place to turn round
    const T = SeedWorld.TURNS[t.kind], near = world.nextTurns(t.road, t.m - 1), on = world.nextTurns(t.road, t.m + 1), km = v => v === null ? 'none before the end of the road' : (v / 1000).toFixed(1) + ' km';
    return card(t.label, t.road.ref || 'Divided road', [row('How', T.rule), row('Next one', `${km(on[1])} on, ${km(near[0])} back`)]);
  }
  for (const e of state.eventList || []) {      // what happens on the road there
    const dx = wx - e.x, dy = wy - e.y, s = dx * e.ux + dy * e.uy, d = -dx * e.uy + dy * e.ux; if (Math.hypot(dx, dy) > 9 * mpp && !(s > -6 && s < e.W + 6 && Math.abs(d + e.off) < e.half + 1)) continue;
    state.pick = { k: 'event', e, wx, wy, z };
    return card(e.name, SeedWorld.EVENT_GROUPS[e.group][0], e.rows.map(q => row(...q)));
  }
  for (const s of state.stopList) if (Math.hypot(s.x - mx, s.y - my) < 8) {
    state.pick = { k: 'stop', s };
    const r1 = 1 + (s.seed * 7) % 90, r2 = 1 + (s.seed * 13 + 5) % 120;
    return card('Bus stop', s.name, [row('Routes', `${r1}, ${r2}${s.seed % 3 ? ', ' + (100 + s.seed % 80) : ''}`), row('Frequency', `every ${5 + s.seed % 12} min`), row('City', s.c.name)]);
  }
  if (z >= 10) {
    for (const st of world.stationsInRect(wx - 16 * mpp, wy - 16 * mpp, wx + 16 * mpp, wy + 16 * mpp))
      if (Math.hypot(st.x - wx, st.y - wy) < 14 * mpp) { state.pick = { k: 'station', st }; return departures(st); }
    const pt = world.portAt(wx, wy);
    if (pt) { state.pick = { k: 'port', pt }; return portCard(pt); }
  }
  // thin line features first
  if (z >= 5) {
    const rd = world.riverDist(wx, wy), rv = SeedWorld.indexDist.hit;
    if (rd < tol && rv) {
      const sg = SeedWorld.indexDist.seg, wh = rv.w[Math.min(rv.w.length - 1, sg)];
      let L = 0; for (let q = 0; q + 3 < rv.p.length; q += 2) L += Math.hypot(rv.p[q + 2] - rv.p[q], rv.p[q + 3] - rv.p[q + 1]);
      const kind = rv.kind === 'delta' ? 'Delta arm (distributary)' : wh < 8 ? 'Mountain stream / creek' : wh < 25 ? 'Stream' : wh < 120 ? 'River' : 'Major river';
      const par = rv.kind === 'delta' ? world.rivers[rv.parent] : null;
      const q = Math.round(Math.pow(wh / 2.6, 1 / 0.6) * 1.6);
      state.pick = { k: 'river', rv };
      return card(rv.name || (par && par.name ? par.name + ' delta' : kind), kind, [row('Width here', Math.round(wh) + ' m'), row('Widest', Math.round(rv.maxW) + ' m (at the mouth)'),
        row('Flow here', '≈ ' + q.toLocaleString() + ' m³/s'), row('Length', '≈ ' + Math.round(L / 1000) + ' km'),
        row('Course', rv.kind === 'delta' ? 'splits off near the coast and fans out to the sea' : 'source in the hills → ' + (w2(rv) ? 'mouth at the sea' : 'joins a larger river'))]);
    }
    const lx = z >= 12.5 ? world.crossingNear(wx, wy, Math.max(tol, 14)) : null;
    if (lx) {
      const D = SeedWorld.CROSSING[lx.kind], svc = world.services.filter(s => s.lines.includes(lx.rail.id));
      const trains = Math.round(svc.reduce((a, s) => a + 2 * Math.max(0, s.last - s.first) / Math.max(5, s.headway || 60), 0));   // both directions
      const road = lx.town ? `main road in ${lx.town.name}` : lx.road.name ? lx.road.name + (lx.road.ref ? ' ' + lx.road.ref : '') : `${['', '', 'local road', 'unpaved track', 'footpath'][lx.road.cls]} ${lx.road.a.name} ↔ ${lx.road.b.name}`;
      const ang = Math.round(Math.acos(Math.min(1, Math.abs(lx.ux * lx.rx + lx.uy * lx.ry))) * 180 / Math.PI);
      state.pick = { k: 'crossing', lx };
      return card(D.label, `${lx.rail.name} × ${road}`, [row('Railway', lx.rail.name), row('Road', road), row('Protection', D.protect),
        row('Signal posts', D.posts + (D.lights ? ' with twin flashing red lights' : ' with signs')), row('Barrier arms', D.arms ? D.arms + ' (raised; lowered ~10 s after the lights start)' : 'none'),
        row('Warning time', D.lights ? '≈ 25–30 s before a train arrives' : 'look both ways – no warning'), row('Angle', ang + '° between road and track'),
        trains ? row('Trains', '≈ ' + trains + ' a day') : row('Services on the line', svc.length || 'freight only')]);
    }
    const ra = world.railDist(wx, wy), rl = SeedWorld.indexDist.hit;
    if (ra < tol && rl) {
      const sg = SeedWorld.indexDist.seg;
      const under = rl.tun[sg] && rl.tun[sg + 1];
      const level = under ? 'Underground (tunnel)' : (world.riverDist(wx, wy) < 5 || world.elev(wx, wy, 12) <= 0.001) ? 'On a bridge over water'
        : world.crossingNear(wx, wy, 30) ? 'At a level crossing' : world.onArterial(wx, wy) ? 'On a bridge over the main road' : 'At ground level';
      const svc = world.services.filter(s => s.lines.includes(rl.id));
      state.pick = { k: 'rail', rl };
      return card(rl.name, rl.hs ? 'High-speed railway' : 'Railway', [row('Here', level), row('Between', `${rl.a.name} and ${rl.b.name}`), row('Length', Math.round(rl.len / 1000) + ' km'),
        row('Stops', rl.stops.length + ' stations & halts'), row('Max speed', rl.hs ? '300 km/h' : '160 km/h'),
        `<div class="dir"><div class="dh">Trains on this line</div>${svc.slice(0, 7).map(s => `<div class="r"><span>${badge(s)}</span><b>${s.from.replace(' Central', '')} ↔ ${s.to.replace(' Central', '')}${s.nonstop ? ' · non-stop' : ` · ${s.stops.length} stops`}</b></div>`).join('')}</div>`]);
    }
    let bestRoad = null, bd = 1e9;
    for (const r of world.roadsInRect(wx - tol * 3, wy - tol * 3, wx + tol * 3, wy + tol * 3)) {
      const P = z >= 11 ? r.trim : r.pts;
      for (let i = 0; i + 3 < P.length; i += 2) {
        const ax = P[i], ay = P[i + 1], vx = P[i + 2] - ax, vy = P[i + 3] - ay, L = vx * vx + vy * vy;
        const u = L ? Math.max(0, Math.min(1, ((wx - ax) * vx + (wy - ay) * vy) / L)) : 0;
        const dd = Math.hypot(wx - ax - vx * u, wy - ay - vy * u);
        if (dd < bd) { bd = dd; bestRoad = r; }
      }
    }
    if (bestRoad && bd < Math.max(tol, 18)) {
      const c2 = bestRoad.cls, kind = bestRoad.name ? bestRoad.name : bestRoad.access ? (c2 === 3 ? 'Hotel track' : 'Hotel access road')
        : ['Motorway', 'Regional road', bestRoad.alt ? 'Old road' : 'Local road', 'Unpaved track', 'Hiking trail'][c2];
      // tunnel or bridge at this spot?
      const P = z >= 11 ? bestRoad.trim : bestRoad.pts, TT = z >= 11 ? bestRoad.trimTun : bestRoad.tun;
      let seg = 0, sd = 1e9;
      for (let i = 0; i + 3 < P.length; i += 2) {
        const ax = P[i], ay = P[i + 1], vx = P[i + 2] - ax, vy = P[i + 3] - ay, L = vx * vx + vy * vy;
        const u = L ? Math.max(0, Math.min(1, ((wx - ax) * vx + (wy - ay) * vy) / L)) : 0, dd = Math.hypot(wx - ax - vx * u, wy - ay - vy * u);
        if (dd < sd) { sd = dd; seg = i / 2; }
      }
      const here = c2 <= 2 && (TT[seg] || TT[seg + 1]) ? 'In a tunnel through the hills' : world.riverDist(wx, wy) < 2 ? 'On a bridge over the river'
        : world.railBridgeAt(wx, wy, c2, 8) ? 'On a bridge over the railway' : world.crossingNear(wx, wy, 30) ? 'At a level crossing' : world.elev(wx, wy, 10) > 0.3 ? 'Mountain road' : 'At ground level';
      const rows2 = c2 <= 2 ? [row('Here', here), row('Length', Math.round(bestRoad.len / 1000) + ' km'), ...describeRoad(world.roadSection(bestRoad)).map(q => row(...q)), row('Speed limit', ['120 km/h', '90 km/h', bestRoad.alt ? '60 km/h' : '70 km/h'][c2])]
        : [row('Length', (bestRoad.len / 1000).toFixed(1) + ' km'), ...describeRoad(world.roadSection(bestRoad)).map(q => row(...q)), row('Surface', c2 === 3 ? 'gravel / dirt' : 'footpath, marked trail'), row('Suitable for', c2 === 3 ? '4×4, bikes, walkers' : 'walkers only')];
      if (world.roadTurnCount(bestRoad)) {      // how far it is to the next place to turn round
        const A = world._roadMetres(bestRoad), T0 = bestRoad.trim || bestRoad.pts; let m = 0, bm = 1e18;
        for (let i = 0; i + 3 < T0.length; i += 2) { const vx = T0[i + 2] - T0[i], vy = T0[i + 3] - T0[i + 1], L = vx * vx + vy * vy || 1, u = Math.max(0, Math.min(1, ((wx - T0[i]) * vx + (wy - T0[i + 1]) * vy) / L)), d = Math.hypot(wx - T0[i] - vx * u, wy - T0[i + 1] - vy * u); if (d < bm) { bm = d; m = A[i / 2] + Math.sqrt(L) * u; } }
        const d = world.nextTurns(bestRoad, m).filter(v => v !== null); rows2.push(row('Turning round', d.length ? `nearest place ${(Math.min(...d) / 1000).toFixed(1)} km away` : 'only where the road ends'));
      }
      if (bestRoad.scenic) {
        const sc = bestRoad.scenic, col = { Easy: '#2f8f3f', Medium: '#2a6fd0', Hard: '#c0392b', Expert: '#222' }[sc.difficulty];
        rows2.splice(1, 1, row('Length', (sc.length / 1000).toFixed(1) + ' km (' + Math.round(sc.length / Math.hypot(bestRoad.a.x - bestRoad.b.x, bestRoad.a.y - bestRoad.b.y) * 100 - 100) + ' % longer than the main way)'));
        rows2.push(row('Route', `${sc.label.toLowerCase()} – a scenic driving road for racing & exploring`), row('Corners', `${sc.corners} (${sc.perKm} per km)`),
          row('Hairpins & tight bends', sc.hairpins || 'none'), row('Climb', `${sc.climb.toLocaleString()} m in total, highest point ${sc.top.toLocaleString()} m`),
          row('Difficulty', `<span style="color:${col}">●</span> ${sc.difficulty}`));
      }
      if (bestRoad.alt) rows2.push(row('Note', 'slower, older route through the villages'));
      if (bestRoad.back) rows2.push(row('Note', bestRoad.lonely ? 'long, lonely road through empty country – few houses, no fuel' : 'quiet back road linking two main roads – a short cut / alternative route'));
      if (bestRoad.access) rows2.push(row('Leads to', bestRoad.access + ' (dead end)'));
      state.pick = { k: 'road', rd: bestRoad };
      if (bestRoad.link) rows2.push(row('Note', `link road across the green belt to the detached district of ${bestRoad.link}`));
      return card(`${kind}${bestRoad.ref ? ' ' + bestRoad.ref : ''}`, `${bestRoad.a.name} ↔ ${bestRoad.b.name}`, rows2);
    }
  }
  const site = world.siteAt(wx, wy);
  if (site && z >= 6) {
    const s = site, T = (u, v) => [s.x + u * s.ca - v * s.sa, s.y + u * s.sa + v * s.ca];
    state.hoverShape = [T(-s.w / 2, -s.h / 2), T(s.w / 2, -s.h / 2), T(s.w / 2, s.h / 2), T(-s.w / 2, s.h / 2)];
    const area = row('Area', fmtArea(s.w * s.h)), serves = row('Serves', s.city.name);
    state.pick = { k: 'site', s };
    if (s.type === 'airport') return card(s.name, 'International airport', [row('Runways', `2 (${Math.round(s.w * 0.84)} m and ${Math.round(s.w * 0.68)} m)`), row('Facilities', 'passenger terminal, 3 hangars, control tower, apron'), row('Passengers', '≈ ' + (s.city.pop / 1e6 * 4).toFixed(1) + 'M / year'), area, serves]);
    if (s.type === 'airfield') return card(s.name, 'Regional airport', [row('Runway', `1 (${Math.round(s.w * 0.86)} m)`), row('Facilities', 'terminal, hangar, control tower'), area, serves]);
    if (s.type === 'military') return card(s.name, 'Military area – restricted', [row('Contains', 'barracks, parade ground, vehicle depot, firing range'), row('Access', 'guarded gate, perimeter fence'), area, row('Nearest city', s.city.name)]);
    if (s.type === 'power') return card(s.name, 'Power plant', [row('Output', '≈ ' + Math.round(300 + s.city.pop / 6000) + ' MW'), row('Contains', 'turbine hall, 3 cooling towers, switchyard'), area, serves]);
    if (s.type === 'wind') return card(s.name, 'Wind farm', [row('Turbines', '≈ ' + Math.round(s.w / 400 * s.h / 450) + ' × 3.5 MW, 120 m hub height'), row('Output', '≈ ' + Math.round(s.w / 400 * s.h / 450 * 3.5 * 0.35) + ' MW average'), area, serves]);
    if (s.type === 'nuclear') return card(s.name, 'Nuclear power station', [row('Output', '≈ ' + (1600 + (s.seed % 3) * 600) + ' MW'), row('Contains', '2 reactor containment domes, 2 cooling towers, turbine hall'), row('Access', 'high-security perimeter'), area, serves]);
    if (s.type === 'hydro') return card(s.name, 'Dam & hydro-electric power station', [row('Dam', `≈ ${Math.round(s.riverW + 300)} m long, gravity dam`), row('Output', '≈ ' + Math.round(80 + s.riverW * 3) + ' MW'), row('River', (world.rivers[s.river] && world.rivers[s.river].name) || 'river'), row('Reservoir', 'drinking water & flood control'), serves]);
    return card(s.name, 'Solar farm', [row('Output', '≈ ' + Math.round(s.w * s.h / 18000) + ' MW'), area, serves]);
  }
  const pc = z >= 10 ? placeCard(wx, wy, z) : null;
  if (pc) return pc;
  const c = world.cityAt(wx, wy);
  if (c && z >= 12) {
    const l = world.toLocal(c, wx, wy, [0, 0]);
    const cl = world.cell(c, Math.floor(l[0] / c.S), Math.floor(l[1] / c.S));
    if (cl) {
      const blk = world.blockAt(c, cl, wx, wy);
      if (blk) {
        const B = blk.B, p = [0, 0];
        state.hoverShape = [[B[0], B[1]], [B[2], B[1]], [B[2], B[3]], [B[0], B[3]]].map(([x, y]) => world.blkWorld(c, blk, x, y, [0, 0]));
        const nb = world.buildings(c, blk).length, d = world.districtAt(c, wx, wy);
        state.pick = { k: 'block', c, blk };
        const name = world.blockName(c, blk), poi = POI[blk.type];
        const f = world.frame(c, blk), [vx, vy] = sideVec(f, blk.front);
        void p;
        return card(name || BLOCK_DESC[blk.type] || 'City block', poi ? poi[3] : `${d ? d.name + ', ' : ''}${c.name}`, [
          ...(name && BLOCK_DESC[blk.type] ? [row('Use', BLOCK_DESC[blk.type])] : []),
          row('Block size', `${Math.round(B[2] - B[0])} × ${Math.round(B[3] - B[1])} m (${fmtArea((B[2] - B[0]) * (B[3] - B[1]))})`),
          row('Buildings', nb || 'none'), ...(() => { let n = 0; const U = SeedWorld.U; for (const B of world.buildings(c, blk)) if (B[5] === U.HOUSE || B[5] === U.APT) n += world.residents(c, B); return n ? [row('Residents', '≈ ' + n.toLocaleString())] : []; })(),
          row('Address', addrHtml(world.postal(c, blk, null), true)),
          ...(() => { const s = blk.type === 'stadium' && world.stadiumPlan(c, blk); if (!s) return []; const car = s.segs.find(g => g.way && g.way.kind === 'car'); return [row('Kind', s.label), row('Played here', s.sport), row('Field', s.size), row('Capacity', `${s.seats.toLocaleString()} seats · ${s.form}`), row('Ways in', `${s.gates.filter(g => g.kind === 'ped').length} public gates` + (car ? ` · vehicle entrance ${car.way.w.toFixed(0)} m wide, you can drive onto the field` : ''))]; })(),
          ...(poi ? [row('Gate / entrance', `on the ${compass(vx, vy)} side`)] : []),
          row('District', `${d ? d.name : '–'}, ${c.name}`),
          ...(blk.form && FORM_DESC[blk.form] ? [row('Built as', FORM_DESC[blk.form])] : []),
          ...(blk.q ? [row('Quarter', `${blk.q.name} · ${quarterLabel(c, blk.q).toLowerCase()}`)] : []),
        ]);
      }
      const de = [l[1] - cl.y0, cl.x1 - l[0], cl.y1 - l[1], l[0] - cl.x0];
      const k = de.indexOf(Math.min(...de));
      state.pick = { k: 'street', c, cl, side: k };
      const vertical = k === 1 || k === 3, line = k === 0 ? cl.j : k === 1 ? cl.i + 1 : k === 2 ? cl.j + 1 : cl.i, sec = world.mainSection(c, vertical, line, vertical ? cl.j : cl.i);
      const built = q => cl.net ? q : { ...q, pave: 2.5 };      // blocks of the rectangular grid have one width of pavement
      if (de[k] <= sec.half + 1) return card(world.streetName(c, vertical, line), sec.label, [...describeStreet(built(sec)).map(q => row(...q)), row('City', c.name)]);
      // a side street: the nearest kerb says what it is
      let near = null, nd = 14;
      for (const r of world.streetRuns(c, cl).runs) if (!r.main) for (const p of r.parts) { const t = (wx - p.a[0]) * p.ux + (wy - p.a[1]) * p.uy, d = (wx - p.a[0]) * p.ox + (wy - p.a[1]) * p.oy; if (t > -3 && t < p.L + 3 && d > -3 && d < nd) { nd = d; near = r.sec; } }
      if (near && !(cl.net && cl.net.polys.some(b => inRing(b.K, wx - c.x, wy - c.y)))) return card(near.label, c.name, [...describeStreet(built(near)).map(q => row(...q)), ...(cl.net ? [row('Street plan', MODE_NAME[cl.net.mode])] : [])]);
      if (cl.net) return cl.net.polys.some(b => inRing(b.K, wx - c.x, wy - c.y)) ? card('Yards and gardens', c.name, [row('Behind', 'the buildings of this block')]) : card(cl.net.mode === 'lanes' ? 'Lane' : 'Local street', c.name, [row('Street plan', MODE_NAME[cl.net.mode])]);
      return card('Local street', c.name, []);
    }
  }
  if (c) { state.pick = { k: 'city', c }; return cityCard(c); }
  const gp = world.groundsAt(wx, wy);
  if (gp && z >= 7) {
    const v = world.places[gp.village];
    state.pick = { k: 'grounds', gp };
    return card(gp.name, 'Fishing grounds', [row('Depth', '20–80 m'), row('Catch', fishCatch(v ? v.temp : 0.3)), row('Season', 'all year, best at dawn'), row('Home port', v ? v.name : '–')]);
  }
  const rs = world.reserveAt(wx, wy);
  if (rs && z >= 6) {
    const vc = world.places[rs.visitor];
    state.pick = { k: 'reserve', rs };
    return card(rs.name, 'Protected area · ' + SeedWorld.CL_NAME[rs.cls], [row('Area', fmtArea(Math.PI * rs.rad * rs.rad * 0.85)), row('Established', rs.est),
      row('Wildlife', rs.animals.join(', ')), row('Visitors', vc ? 'enter via ' + vc.name : 'no public access'), row('Activities', 'game drives, hiking, birdwatching, camping'), row('Rules', 'no hunting, no fires outside campsites')]);
  }
  // open land / water
  const e = world.elev(wx, wy, 12), dry = world._dry;
  const country = world.countries[world.countryAt(wx, wy)];
  state.pick = { k: e <= 0 ? 'water' : 'land', wx, wy, z, country };
  if (e <= 0) return card(dry > 0 ? 'Lake' : 'Sea', dry > 0 ? 'Freshwater lake' : 'Open water', [row('Depth', '≈ ' + Math.round(-e * (dry > 0 ? 300 : 3000)) + ' m')]);
  const m = world.moist(wx, wy);
  world.cover(wx, wy, e, m, 8);
  const cls = world.classify(e, world._forest, world._farm, world._temp, m);
  let nat = null, nd = 90000;
  for (const n of world.nature) { const dd = Math.hypot(n.x - wx, n.y - wy); if (dd < nd) { nd = dd; nat = n; } }
  return card(SeedWorld.CL_NAME[cls], nat ? 'near ' + nat.name : '', [
    row('Elevation', Math.round(e * 5200).toLocaleString() + ' m'),
    row('Avg. temperature', Math.round(world._temp * 38 - 4) + ' °C'),
    row('Rainfall', m > 0.15 ? 'high' : m > 0 ? 'moderate' : m > -0.1 ? 'low' : 'very low'),
    row('Country', country.name),
    ...(world.regionAt(wx, wy) ? [row('Region', `${world.regionAt(wx, wy).name} · ${world.regionAt(wx, wy).label}`)] : []),
    ...(cls === SeedWorld.CL.FARM ? [row('Crops', crops(world._temp)), row('Land use', 'fields, pastures, orchards & farmsteads')] : []),
  ]);
}
const TCOL = { HSR: '#c0392b', EX: '#d35400', IC: '#2c5fb8', RE: '#3c8d40' };
const badge = s => `<i style="font-style:normal;color:#fff;background:${TCOL[s.type]};border-radius:4px;padding:0 5px;font-size:11px;font-weight:700">${s.num}</i>`;
const hhmm = m => { m = ((Math.round(m) % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
function departures(st) {
  const now = new Date(), nowM = now.getHours() * 60 + now.getMinutes(), rows = [];
  for (const id of st.services || []) {
    const s = world.services[id], i = s.stops.findIndex(x => x.st === st.id), total = s.stops[s.stops.length - 1].t;
    for (const dir of [1, -1]) {
      const last = dir > 0 ? i === s.stops.length - 1 : i === 0;
      if (last) continue;
      const tAt = dir > 0 ? s.stops[i].t : total - s.stops[i].t;
      const dest = dir > 0 ? s.to : s.from;
      const nextStops = (dir > 0 ? s.stops.slice(i + 1) : s.stops.slice(0, i).reverse()).map(x => world.stations[x.st].name.replace(' Central', ''));
      const start0 = s.first + s.offset + (dir > 0 ? 0 : 7);
      let n = Math.ceil((nowM - start0 - tAt) / s.headway); if (n < 0) n = 0;
      for (let q = 0; q < 2; q++) {
        const dep = start0 + (n + q) * s.headway + tAt;
        if (dep - tAt > s.last) break;
        const arr = dep + (dir > 0 ? total - s.stops[i].t : s.stops[i].t);
        rows.push({ dep, html: `<div class="r"><span><b style="color:#222">${hhmm(dep)}</b> ${badge(s)}</span><b>→ ${dest.replace(' Central', '')}<small style="display:block;color:#888;font-weight:400">${s.nonstop ? 'non-stop' : 'via ' + nextStops.slice(0, 3).join(', ')} · arr ${hhmm(arr)} · pl. ${1 + (hash(s.id + dir) % (st.kind === 'main' ? 8 : 2))}</small></b></div>` });
      }
    }
  }
  rows.sort((a, b) => a.dep - b.dep);
  const kind = { main: 'Main station', town: 'Town station', halt: 'Request stop (halt)' }[st.kind];
  const where = st.city ? st.city.name : st.place ? st.place.name + ' (village)' : '';
  return card(st.name, `${kind} · ${where}`, [row('Lines', st.lines.length), row('Services', [...new Set((st.services || []).map(i => world.services[i].type))].join(', ') || '–'),
    `<div class="dir"><div class="dh">Departures · ${hhmm(nowM)}</div>${rows.slice(0, 8).map(r => r.html).join('') || '<div class="r"><span>No more trains today</span></div>'}</div>`]);
}
export const hash = n => { n = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b) >>> 0; return (n ^ (n >>> 13)) >>> 0; };
function portCard(p) {
  const L = world.portLayout(p), X = L.X, kind = { container: 'Container & cargo port', ferry: 'Ferry & passenger port', harbour: 'Town harbour & marina' }[p.kind];
  const r = hash(p.seed);
  const rows = [row('Quay length', `${Math.round(p.w).toLocaleString()} m`), row('Ships at berth', Object.entries(X.ships.reduce((m, s) => (m[s[4]] = (m[s[4]] || 0) + 1, m), {})).map(([n, c]) => `${c} ${n}${c > 1 ? 's' : ''}`).join(', ') || `${X.boats.length} boats`)];
  if (p.kind === 'container') rows.push(row('Cranes', X.cranes.length + ' ship-to-shore cranes'), row('Throughput', `≈ ${(1 + p.city.pop / 2e6).toFixed(1)}M containers / year`), row('Cargo', 'containers, bulk grain, steel, cars'));
  if (p.ferries && p.ferries.length) rows.push(row('Ferries to', p.ferries.join(', ')));
  if (p.kind !== 'container') rows.push(row('Marina', `${X.pontoons.length} pontoons, ${X.boats.length} moorings`));
  rows.push(row('Facilities', p.kind === 'container' ? 'customs, bonded warehouses, truck gate' : p.kind === 'ferry' ? 'terminal, ticket office, car queues, customs' : 'fish market, harbour master, slipway'), row('Depth', `${8 + r % (p.kind === 'container' ? 10 : 5)} m alongside`));
  return card(p.name, kind + ' · ' + p.city.name, rows);
}
const w2 = rv => { const n = rv.w.length; return world.elev(rv.p[n * 2 - 2], rv.p[n * 2 - 1], 9) <= 0; };
const crops = T => T > 0.55 ? 'cotton, millet, sorghum, dates' : T > 0.35 ? 'rice, maize, sugarcane, vegetables' : T > 0.15 ? 'wheat, maize, potatoes, sunflowers' : 'barley, oats, potatoes, rye';
const fishCatch = T => T > 0.45 ? 'tuna, snapper, prawns, squid' : T > 0.2 ? 'sardines, sea bass, mackerel, octopus' : 'cod, herring, haddock, crab';
export const PLACE_KIND = { village: 'Village', rest: 'Motorway service area', beach: 'Public beach', resort: 'Seaside resort town', fishing: 'Fishing village & harbour',
  lighthouse: 'Lighthouse', visitor: 'Park visitor centre', lodge: 'Lodge', camp: 'Campsite', viewpoint: 'Viewpoint', hut: 'Mountain hut',
  hotel: 'Hotel', toll: 'Motorway toll plaza', lookout: 'Fire lookout', hl: 'Settlement' };
// what a place is called in lists and cards (hinterland places carry their own kind)
export const placeKind = p => p.type === 'hl' ? SeedWorld.HINTER_KINDS[p.kind].label : PLACE_KIND[p.type] || p.type;
function hinterCard(p, L) {
  const K = SeedWorld.HINTER_KINDS[p.kind], B = L.B, rg = p.region, tr = world.hinterTrack(p);
  const svc = [...new Set(B.filter(b => b[6] !== 'h' && b[6] !== 'f').map(b => b[5]))];
  const econ = typeof K.econ === 'function' ? (p.kind === 'mining' ? `${p.product} mining` : p.kind === 'quarry' ? `quarrying ${p.product}` : p.kind === 'research' ? `${p.product} research`
    : p.kind === 'plantation' ? `${p.product.toLowerCase()} growing and processing` : `growing ${p.product}`) : K.econ;
  const rows = [row('Kind', K.label + (K.seasonal ? ' (seasonal – moves with the herds)' : '')), row('Region', rg ? `${rg.name} · ${rg.label}` : '–'),
    K.res ? row('Population', '≈ ' + p.pop.toLocaleString() + (p.houses ? ` in ${p.houses} ${p.kind === 'nomad' ? 'tents' : 'households'}` : '')) : row('Workforce', p.pop ? '≈ ' + p.pop.toLocaleString() : 'unmanned'),
    row('Living from', econ), row('Life here', K.life)];
  if (svc.length) rows.push(row(K.res ? 'Has' : 'Buildings', svc.slice(0, 7).join(', ')));
  if (p.built) rows.push(row('Founded', String(p.built)));
  if (K.res && p.faith) rows.push(row('Faith', { church: 'Christian (parish church)', mosque: 'Muslim (village mosque)', temple: 'temple worship', shrine: 'shrine worship' }[p.faith]));
  rows.push(row('Elevation', Math.round(world.elev(p.x, p.y, 12) * 5200).toLocaleString() + ' m'));
  if (K.road) { const rd = world.roads[p.road]; rows.push(row('On road', rd ? `${rd.ref || ''} ${rd.a.name} – ${rd.b.name}`.trim() : '–')); }
  else rows.push(row('Getting there', tr ? `${(p.trackLen / 1000).toFixed(1)} km gravel track to ${p.trackTo ? (p.trackTo.name || p.trackTo.ref || 'the road') : 'the next village'}` : 'no road – on foot, by 4×4 or by air'));
  return card(p.name, K.label, rows);
}
function placeCard(wx, wy, z) {
  const q = [0, 0];
  // farm buildings
  if (z >= 12) {
    const FR = 3000;
    for (const f of world.farmsteads(Math.floor(wx / FR), Math.floor(wy / FR))) {
      const dx = wx - f.x, dy = wy - f.y, u = dx * f.ca + dy * f.sa, v = -dx * f.sa + dy * f.ca, L = world.farmLayout(f);
      for (const b of L.B) if (u >= b[0] && u <= b[2] && v >= b[1] && v <= b[3]) {
        state.hoverShape = [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]].map(([a, c]) => [f.x + a * f.ca - c * f.sa, f.y + a * f.sa + c * f.ca]);
        state.pick = { k: 'farmbld', f, b };
        return card(b[5], f.name, [row('Address', ruralAddr(f.x, f.y, f.name, world.farmTrack(f) ? 'farm track off the main road' : 'by field path')), row('Floors', b[4]), row('Footprint', `${b[2] - b[0]} × ${b[3] - b[1]} m`), row('Farm type', f.kind === 'crop' ? 'arable (' + crops(f.T) + ')' : f.kind)]);
      }
      const y = L.yard;
      if (u >= y[0] && u <= y[2] && v >= y[1] && v <= y[3]) {
        state.pick = { k: 'farm', f, L };
        const extra = { crop: 'grain silos, machine shed, tractors', dairy: '≈ ' + (60 + (f.seed % 140)) + ' cows, milking parlour', poultry: '≈ ' + (8 + f.seed % 30) + ',000 chickens',
          greenhouse: 'tomatoes, peppers, cucumbers', orchard: ['apples', 'citrus', 'olives', 'mangoes', 'pears'][f.seed % 5] + ' trees', pigs: '≈ ' + (200 + f.seed % 600) + ' pigs',
          sheep: '≈ ' + (150 + f.seed % 500) + ' sheep, sheepfold, shearing shed', mushroom: 'climate-controlled growing houses (oyster & button mushrooms)',
          fishfarm: 'hatchery and 4 ponds (trout / carp / tilapia), fed by the nearby river', processing: 'grain drying, milling, cold storage – serves the farms around' }[f.kind];
        return card(f.name, 'Farmstead', [row('Address', ruralAddr(f.x, f.y, f.name, world.farmTrack(f) ? 'farm track off the main road' : 'by field path')), row('Farm type', f.kind), row('Has', extra), row('Fields', '≈ ' + (120 + f.seed % 180) + ' ha around the yard'), row('Access', world.farmTrack(f) ? 'farm track to the main road' : 'field paths')]);
      }
    }
  }
  for (const p of world.placesInRect(wx, wy, wx, wy)) {
    if (!PLACE_KIND[p.type]) continue;
    const L = world.placeLayout(p);
    world.toPlace(p, wx, wy, q);
    const e = L.ext;
    if (q[0] < e[0] || q[0] > e[2] || q[1] < e[1] || q[1] > e[3]) continue;
    if (z >= 12) for (const b of L.B) if (q[0] >= b[0] && q[0] <= b[2] && q[1] >= b[1] && q[1] <= b[3]) {
      state.hoverShape = [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]].map(([a, c]) => [p.x + a * p.ca - c * p.sa, p.y + a * p.sa + c * p.ca]);
      state.pick = { k: 'placebld', p, b };
      return card(b[5], `${placeKind(p)} · ${p.name}`, [row('Address', ruralAddr(p.x, p.y, p.name, p.type === 'village' || p.type === 'rest' ? 'on the main road' : 'by the lane')), row('Floors', b[4]), row('Height', Math.round([...Array(b[4])].reduce((h, _, q) => h + world.placeStoreyH(b[5], q, b[4]), 1)) + ' m'), row('Footprint', `${Math.round(b[2] - b[0])} × ${Math.round(b[3] - b[1])} m`),
        row('Entrance', p.type === 'village' || p.type === 'rest' ? 'from the main road' : 'from the lane')]);
    }
    state.hoverShape = [[e[0], e[1]], [e[2], e[1]], [e[2], e[3]], [e[0], e[3]]].map(([a, c]) => [p.x + a * p.ca - c * p.sa, p.y + a * p.sa + c * p.ca]);
    const rd = p.road !== undefined ? world.roads[p.road] : null, B = L.B, X = L.X;
    const names = t => B.filter(b => b[6] === t).map(b => b[5]);
    state.pick = { k: 'place', p, L };
    switch (p.type) {
      case 'hl': return hinterCard(p, L);
      case 'hotel': {
        const desc = { forest: 'Forest retreat – walking trails, lake, sauna', mountain: 'Mountain hotel – spa, ski & hiking base', roadside: 'Roadside motel – parking at your door, 24 h diner', country: 'Country house hotel – restaurant, gardens, events' }[p.kind];
        const ar = world.roads.find(q => q.access === p.name);
        return card(p.name, `${'★'.repeat(p.stars)} hotel for tourists`, [row('Type', desc), row('Rooms', p.rooms), row('Buildings', B.map(b => b[5]).join(', ')),
          row('Getting there', ar ? `${(ar.len / 1000).toFixed(1)} km ${ar.cls === 3 ? 'gravel track' : 'access road'} from ${ar.a.name}` : 'beside the road'),
          row('Price', `≈ ${(p.stars * 35 + p.seed % 40)} per night`)]);
      }
      case 'toll': return card(p.name, 'Motorway toll plaza', [row('Booths', (q => q ? `${q * 2} lanes (${q} each way), 4 of them for electronic tags` : 'closed, no longer in use')(world.plazaEvent(p) ? world.plazaEvent(p).props.filter(q => SeedWorld.PROP_LIST[q[0]].key === 'tollbooth').length / 2 : 0)), row('Toll', `${(2 + hash(p.id) % 6).toFixed(2)} for cars, ×3 for lorries`), row('Buildings', B.map(b => b[5]).join(', ')), row('Motorway', rd ? rd.ref : '–')]);
      case 'lookout': return card(p.name, 'Fire lookout tower', [row('Height', '≈ 20 m, 6 levels'), row('Manned', 'dry season, by forest rangers'), row('Watches over', world.places[p.parent] ? world.places[p.parent].name : 'the forest'), row('Access', 'unpaved forest track')]);
      case 'village': {
        const houses = B.filter(b => b[5] === 'House').length;
        return card(p.name, 'Village', [row('Population', '≈ ' + (houses * 4 + 10)), row('Houses', houses), row('Services', [...names('c'), ...names('s')].join(', ')),
          row('On road', rd ? `${rd.ref} (${rd.a.name} – ${rd.b.name})` : '–'), row('Around it', 'farmland, pastures and farmsteads')]);
      }
      case 'rest': return card(p.name, 'Motorway service area', [row('Facilities', B.map(b => b[5]).join(', ') + ', parking'), row('Open', '24 hours'), row('Motorway', rd ? rd.ref : '–')]);
      case 'beach': case 'resort': return card(p.name, PLACE_KIND[p.type], [
        row('Beach', `${Math.round(e[2] - e[0])} m of sand, public access`), row('Facilities', `${X.umbrellas.length} sun umbrellas, ${names('c').filter(n => n.startsWith('Lifeguard')).length} lifeguard towers, cafés, toilets & showers, parking`),
        ...(p.type === 'resort' ? [row('Hotels', names('t').filter(n => n.startsWith('Hotel')).length + ' hotels, holiday apartments, restaurants')] : []),
        row('Water', `${Math.round(12 + p.temp * 18)} °C in summer`), row('Best for', p.temp > 0.4 ? 'swimming, snorkelling, sunbathing' : 'walks, surfing, sea air')]);
      case 'fishing': return card(p.name, 'Fishing village & harbour', [row('Population', '≈ ' + (names('h').length * 5 + 20)), row('Boats', X.boats.length + ' fishing boats'),
        row('Catch', fishCatch(p.temp)), row('Harbour', 'pier, fish market & auction, ice plant, boat repairs'), ...(p.farm ? [row('Fish farm', `${X.cages.length} sea cages offshore`)] : []), row('Visitors', 'seafood restaurant, boat trips')]);
      case 'lighthouse': return card(p.name, 'Lighthouse', [row('Built', p.built), row('Height', (18 + p.seed % 30) + ' m'), row('Light', `visible ${(15 + p.seed % 15)} nautical miles`), row('Visitors', 'tower open in summer')]);
      default: {
        const par = p.parent !== undefined ? world.places[p.parent] : null;
        const info = { visitor: [['Open', '8:00–18:00'], ['Has', 'exhibition, ranger station, guided tours, parking']], lodge: [['Rooms', (8 + p.seed % 20) + ' cabins & rooms'], ['Offers', 'guided walks, wildlife tours, restaurant']],
          camp: [['Pitches', X.tents.length + ' tent pitches'], ['Has', 'toilets, showers, fire pits']], viewpoint: [['Elevation', (p.h || Math.round(world.elev(p.x, p.y, 12) * 5200)).toLocaleString() + ' m'], ['View', 'panorama over the valleys']],
          hut: [['Elevation', (p.h || 0).toLocaleString() + ' m'], ['Beds', (12 + p.seed % 40) + ' bunks, open in summer'], ['Access', 'hiking trail only']] }[p.type];
        return card(p.name, PLACE_KIND[p.type] + (par ? ' · ' + par.name : ''), info.map(([a, b]) => row(a, b)));
      }
    }
  }
  return null;
}
let lastMove = null;
canvas.addEventListener('pointermove', e => {
  if (pointers.size) { tip.style.display = 'none'; return; }
  lastMove = e;
  const html = inspect(e.offsetX, e.offsetY);
  invalidate();
  if (!html) { tip.style.display = 'none'; return; }
  tip.innerHTML = html;
  tip.style.display = 'block';
  const tw = tip.offsetWidth, th = tip.offsetHeight;
  tip.style.left = (e.clientX + 16 + tw > cw ? e.clientX - tw - 12 : e.clientX + 16) + 'px';
  tip.style.top = Math.min(ch - th - 8, e.clientY + 14) + 'px';
});
canvas.addEventListener('pointerleave', () => { tip.style.display = 'none'; state.hovered = null; state.hoverShape = null; invalidate(); });
canvas.addEventListener('wheel', () => { tip.style.display = 'none'; state.hoverShape = null; state.hovered = null; });

