// Vertical transport (stairs, lifts, risers) and shared services, fixed per building so floors line up.

import { sidesOf } from '../Plan.js';
import { hs } from '../core.js';

// ------------------------------------------------------------------ vertical transport & services (one policy per building)
// Lifts: any non-residential building of 2+ levels needs an accessible lift (step-free access to every floor);
//   flats from 4 storeys (3-storey walk-ups only sometimes); about one passenger lift per 4,000 m² of offices / 6,000 m² of flats.
// Firefighting lift + dry riser when the top floor is more than 18 m up; a wet riser above 50 m.
// A second escape stair above 11 m (non-residential) / 18 m (flats), or when a floor is long enough for travel distance to need it.
// Hospitals & care homes get a bed lift; hotels, hospitals, big shops & industry a goods / service lift.
export function vt(P) {
  const S = P.S;
  if (S._vt) return S._vt;
  const use = S.use || '', F = S.F || 1, bas = S.bas || 0, area = S.W * S.D, levels = F + bas;
  const topH = S.topH !== undefined ? S.topH : (F - 1) * (S.H || 3);
  const res = /^(House|Apartment block|Residential complex|Student dormitory|Hostel|Guest house|Staff quarters|Orphanage|Homeless shelter)$/.test(use) || S.kind === 'flats';
  const farm = S.place && !/hotel|inn|lodge|motel|resort|restaurant|café|cafe|church|chapel|mosque|temple|shrine|market/i.test(S.name || '');
  const house = use === 'House' || S.kind === 'house' || S.kind === 'farmhouse' || (S.place && /house|home|cottage|bungalow|chalet|cabin/i.test(S.name || '') && !/guest|hotel/i.test(S.name || ''));
  let lifts = 0;
  if (!house && !farm && levels >= 2) {
    if (res) lifts = F >= 4 || topH > 11 || (F === 3 && hs(S.seed, 0x11f) % 3 !== 0) ? Math.max(1, Math.ceil(F * area / 6000)) : 0;
    else lifts = Math.max(1, Math.ceil(F * area / 4000));
  }
  const bed = lifts > 0 && /Hospital|Nursing|Medical centre|Health|Psychiatric|Maternity|Rehabilitation|Diagnostic/.test(use);
  const goods = lifts > 0 && levels >= 2 && (/Hotel|Hospital|Department store|Shopping mall|Supermarket|Warehouse|Factory|Distribution|Logistics|Cold storage|Food processing|Brewery|Distillery|Manufacturing|Printing|Industrial|Convention|Exhibition|Opera|Theatre|Museum|Data centre/.test(use) || S.grp === 'Industry');
  if (goods && !bed) lifts = Math.max(lifts, 2);
  if (bed) lifts = Math.max(lifts, 2);
  lifts = Math.min(lifts, 8);
  const fire = lifts > 0 && topH > 18;
  const stairs = house || farm ? 1 : (res ? topH > 18 : topH > 11) ? 2 : 1;
  return (S._vt = { lifts, bed, goods, fire, stairs, topH, dry: topH > 18, wet: topH > 50, res, house, farm, levels });
}
export function liftName(V, k, n) {
  if (k === 0 && V.fire) return ['Firefighting lift', 'fire'];
  if (k === n - 1 && V.bed) return ['Bed lift', 'bed'];
  if (k === n - 1 && V.goods && n > 1) return ['Goods / service lift', 'goods'];
  return [n > 1 ? `Lift ${k + 1}` : 'Lift', 'pass'];
}
// fire safety & services fittings on every floor of a non-house building
export function fittings(P, sc) {
  const V = vt(P), S = P.S;
  if (!sc) return;
  for (const L of (sc.coreRooms || []).filter(r => r.t === 'lift')) {
    if (P.doors.some(d => d.into === L)) continue;
    const cands = [...(sc.coreRooms || []).filter(r => r.t === 'lliftlobby' || r.t === 'lobby'), sc.lobby, sc.cor].filter(Boolean);
    cands.find(c => P.link(L, c, 1.0, 0.5, 'lift')) || P.rooms.find(c => c !== L && !/lift|stair|riser/.test(c.t) && P.link(L, c, 1.0, 0.5, 'lift'));
  }
  if (V.house || V.farm) return;
  const cor = sc.cor;
  for (const st of (sc.coreRooms || []).filter(r => r.t === 'stair').concat(sc.stair2 ? [sc.stair2] : [])) {
    if (V.dry) P.put(st, st.x + 0.12, st.y + 0.12, 0.3, 0.22, V.wet ? 'Wet riser landing valve' : 'Dry riser outlet', 0.9, 'safety', V.wet ? 'pressurised wet riser, 65 mm landing valve at 0.9 m (building over 50 m)' : '65 mm landing valve at 0.9 m, fed by fire engines from the inlet at the street (building over 18 m)', '#c0392b', null, true);
    P.put(st, st.x + st.w - 0.45, st.y + 0.12, 0.3, 0.2, 'Emergency light & exit sign', 2.3, 'safety', '3-hour battery, green running-man sign at 2.3 m', '#3aa55d', null, true);
  }
  if (S.q === F_TOP(P) && V.levels >= 3) for (const st of (sc.coreRooms || []).filter(r => r.t === 'stair')) P.put(st, st.x + st.w / 2 - Math.min(0.8, st.w - 0.2, st.h - 0.2) / 2, st.y + st.h / 2 - Math.min(0.8, st.w - 0.2, st.h - 0.2) / 2, Math.min(0.8, st.w - 0.2, st.h - 0.2), Math.min(0.8, st.w - 0.2, st.h - 0.2), 'Smoke vent (AOV)', 3, 'safety', '1 m² automatic opening vent at the stair head, opens on fire alarm', '#9fb6c2', null, true);
  if (cor && cor.walls !== undefined) {
    const ends = cor.w >= cor.h ? ['W', 'E'] : ['N', 'S'];
    P.walls(cor, ends, Math.min(0.6, Math.min(cor.w, cor.h) - 0.4), 0.2, V.res ? 'Fire extinguisher & call point' : 'Fire hose reel & extinguisher', 1.2, 'safety', V.res ? '6 l foam extinguisher, red manual call point at 1.4 m' : '30 m hose reel, 6 kg CO₂ & foam extinguishers, manual call point at 1.4 m', '#c0392b', 'mid', { force: true });
  }
  const lobby = sc.lobby || (sc.coreRooms || []).find(r => r.t === 'lliftlobby');
  if (S.q === 0 && (sc.lobby || cor)) {
    const h = sc.lobby || cor;
    P.walls(h, sidesOf(h), 0.6, 0.15, 'Fire-alarm control panel', 1.6, 'panel', 'addressable fire-alarm panel by the entrance for the fire brigade, zone chart, sprinkler & lift status', '#b8463a', 'end', { force: true });
  }
  for (const L of (sc.coreRooms || []).filter(r => r.t === 'lliftlobby')) { if (V.fire) { L.n = 'Firefighting lobby'; L.info = 'protected lobby: 1-hour fire doors, smoke ventilation, dry riser'; } }
}
const F_TOP = P => (P.S.F || 1) - 1;

