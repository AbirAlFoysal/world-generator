// Building heights, floor lists, floor plans and facades.
// Mixed into World (see ../World.js): `this` is the World instance.

import { cap, makeWord } from '../names.js';
import { U, USES, USE_GRP } from '../catalog/buildings.js';
import { hash3, rng } from '../util/hash.js';

export class InteriorsMixin {
  // ---------------------------------------------------------------- building interiors & exteriors (shown on click)
  // floor-by-floor programme: basements, every storey (G, 1, 2 …) and the roof, worked out from use, footprint and height
  // floor-to-floor height of storey q (0 = ground, <0 basement), by what the floor is used for
  storeyH(use, q, F, retail) {
    if (q < 0) return use === U.HOUSE ? 2.4 : 3.1;                      // car park / plant: 2.2 m clear under ducts & sprinklers
    if (retail && q === 0) return 4.5;                                   // shopfronts, deliveries, signage
    if (retail >= 2 && q === 1) return 4.2;
    const g = USE_GRP[use] || 'Commerce', one = F === 1;
    switch (use) {
      case U.HOUSE: return q === 0 ? 2.9 : 2.75;
      case U.APT: return q === 0 ? 3.3 : 3.0;
      case U.OFFICE: case U.COMMERCIAL: case 69: case 70: return q === 0 ? (F >= 10 ? 6.0 : 4.5) : 3.8;   // raised floor + ceiling void
      case U.HOTEL: return q === 0 ? 5.0 : 3.2;
      case U.ST_MAIN: return q === 0 ? 4.6 : 4.0;
      case U.ST_TICKET: return 3.0;
      case U.ST_SHOP: case U.ST_TRAIN: return q === 0 ? 4.4 : 3.6;
      case U.ST_STORE: case U.ST_GARAGE: return 5.0;
      case U.MALL: case 66: case 67: case 65: return q === F - 1 && use === U.MALL ? 7.0 : 5.5;
      case U.WAREHOUSE: case 118: case 119: return q === 0 ? 11.0 : 3.6;   // high-bay racking, mezzanine offices
      case 120: return q === 0 ? 10.0 : 3.6;
      case U.FACTORY: case 121: case 122: case 123: case 124: case 125: case 126: case 127: return q === 0 ? 8.0 : 3.8;
      case U.MARKET: return q === 0 ? 7.5 : 3.8;
      case U.WORSHIP: case 145: case 146: case 147: case 148: return q === 0 ? (one ? 9.0 : 7.5) : 4.0;
      case U.THEATRE: case U.OPERA: case U.CINEMA: case 43: case 71: return q === 0 ? 9.0 : 4.5;
      case U.TRAIN: case U.BUS: case 16: case 103: return q === 0 ? 7.0 : 4.0;
      case 107: return 3.0;
      case U.FIRE: case 87: return q === 0 ? 5.5 : 3.4;
      case 18: case 104: case 105: case 106: case 41: return q === 0 ? 9.0 : 3.6;
      case 128: case 133: return q === 0 ? 14.0 : 4.5;
      case U.HOSPITAL: case 81: case 82: return q === 0 ? 4.5 : 4.2;
    }
    if (g === 'Sport & leisure') return q === 0 ? (one ? 8.0 : 7.0) : 4.0;
    if (g === 'Industry') return q === 0 ? 8.0 : 3.6;
    if (g === 'Utilities') return q === 0 ? 6.0 : 3.6;
    if (g === 'Health') return 4.0;
    if (g === 'Education') return 3.8;
    if (g === 'Government') return q === 0 ? 4.5 : 3.9;
    if (g === 'Culture') return q === 0 ? 5.5 : 4.5;
    if (g === 'Media') return q === 0 ? 5.0 : 4.2;
    if (g === 'Religion & memorial') return q === 0 ? 7.0 : 4.0;
    if (g === 'Housing') return 3.0;
    if (g === 'Transport') return q === 0 ? 6.0 : 3.8;
    return q === 0 ? 4.0 : 3.5;
  }
  bldHeight(use, F, retail) {
    let h = 0;
    for (let q = 0; q < F; q++) h += this.storeyH(use, q, F, retail);
    return Math.round((h + (use === U.HOUSE ? 2.2 : 1.1)) * 10) / 10;      // pitched roof / parapet
  }
  // countryside buildings, matched on their name
  placeStoreyH(name, q, F) {
    if (/barn|parlour|stable|fold/i.test(name)) return q === 0 ? 6.5 : 3.0;
    if (/shed|garage|workshop|store|depot|hangar/i.test(name)) return 6.0;
    if (/greenhouse|glass/i.test(name)) return 4.5;
    if (/church|chapel|mosque|temple/i.test(name)) return q === 0 ? 8.0 : 4.0;
    if (/market|auction|hall/i.test(name)) return 6.0;
    if (/hotel|inn|lodge|resort|motel/i.test(name)) return q === 0 ? 4.2 : 3.1;
    if (/restaurant|café|cafe|diner/i.test(name)) return 3.6;
    if (/tower|lighthouse|lookout/i.test(name)) return 3.2;
    return q === 0 ? 2.9 : 2.7;
  }
  flatList(blk, idx, q, n, net) {
    const L = 'ABCDEFGHJKLMNPQRSTUVWXYZ', fl = q === 0 ? 'G' : q, out = [], mean = net / n;
    for (let k = 0; k < n; k++) {
      const sz = mean * (0.7 + ((hash3(idx, q, k) >>> 5) % 61) / 100);
      out.push({ id: fl + L[Math.min(L.length - 1, k)], sz, t: sz < 38 ? 'studio' : sz < 58 ? '1-bed' : sz < 82 ? '2-bed' : sz < 110 ? '3-bed' : '4-bed' });
    }
    return out;
  }
  floorPlan(c, blk, idx) {
    const bl = this.buildings(c, blk)[idx];
    if (!bl) return [];
    const use = bl[5], F = bl[6], w = bl[2] - bl[0], d = bl[3] - bl[1], area = w * d, net = area * 0.8;
    const r = rng(hash3(blk.seed, idx, 0xf10)), lang = this.countries[c.country].lang;
    const word = () => cap(makeWord(lang, r, r() < 0.6 ? 1 : 2)), pick = a => a[Math.floor(r() * a.length)];
    const name = q => q === 0 ? 'Ground floor' : `Floor ${q}`;
    const out = [], put = (lvl, what, det, x) => out.push(Object.assign({ lvl, what, det: det || '', q: lvl === 'Roof' ? F : /^B\d/.test(lvl) ? -(+lvl.slice(1)) : lvl === 'G' ? 0 : +lvl, kind: 'prog' }, x || {}));
    const T = this.temp(this.frame(c, blk).ox, this.frame(c, blk).oy, 0.05);
    const grp = USE_GRP[use] || 'Commerce', label = USES[use];
    const home = use === U.HOUSE, big = F >= 6 && !home;
    // basements
    if (big && [U.APT, U.OFFICE, U.COMMERCIAL, U.HOTEL, U.MALL, U.HOSPITAL, U.GOV, U.MINISTRY, U.SHOP, U.CONV, U.UNI].includes(use)) {
      const spaces = Math.max(8, Math.round(area * 0.85 / 28));
      if (F >= 20) put('B2', 'Car park & plant', `${spaces} parking spaces, water tanks, sprinkler pumps, standby generator`);
      put('B1', 'Underground car park', `${spaces} spaces, bicycle store, bin store, lift lobby`, { kind: 'parking', spaces });
    } else if (!home && F >= 3 && r() < 0.5) put('B1', 'Basement', grp === 'Government' ? 'records archive & strong room' : 'storage, boiler / plant room', { kind: grp === 'Government' ? 'archive' : 'plant' });
    else if (home && T < 0.3 && r() < 0.45) put('B1', 'Cellar', 'boiler, laundry & storage', { kind: 'cellar' });
    for (const o of out) if (o.lvl === 'B2') Object.assign(o, { kind: 'parking', spaces: Math.max(8, Math.round(area * 0.85 / 28)) });
    // storeys
    const ten = this.tenants(c, blk, idx);
    // flats on one floor: the building's flat count spread over its residential floors, sizes varying ±30 %, bedrooms from size
    const aptT = ten.find(t => /^Apartments/.test(t.what)), aptFloors = aptT ? aptT.b - aptT.a + 1 : 1;
    const perFloor = aptT ? Math.max(1, Math.round(+((aptT.what.match(/\((\d+) flats/) || [0, 4])[1]) / aptFloors)) : 4;
    const flatsOn = q => {
      const n = perFloor, kinds = {};
      const L = 'ABCDEFGHJKLMNPQRSTUVWXYZ', fl = q === 0 ? 'G' : q;
      for (const f of this.flatList(blk, idx, q, n, net)) (kinds[f.t] = kinds[f.t] || []).push(f.sz);
      const parts = ['studio', '1-bed', '2-bed', '3-bed', '4-bed'].filter(t => kinds[t]).map(t => `${kinds[t].length} × ${t} (≈ ${Math.round(kinds[t].reduce((a, b) => a + b, 0) / kinds[t].length)} m²)`);
      return `${n} flat${n > 1 ? 's' : ''} ${fl}${L[0]}${n > 1 ? '–' + fl + L[Math.min(L.length - 1, n - 1)] : ''}: ${parts.join(', ')}`;
    };
    let cos = null;
    const officeOn = q => {
      const desks = Math.round(net / 10);
      if (r() < 0.5 && desks > 40) { const n = `${word()} ${pick(['Group', 'Holdings', 'Bank', 'Tech', 'Insurance', 'Partners', 'Logistics', 'Media'])}`; cos = [n]; return `${n} – open-plan, ≈ ${desks} desks, meeting rooms, kitchen`; }
      const k = 2 + Math.floor(r() * 4);
      cos = [];
      for (let i = 0; i < k; i++) cos.push(word() + ' ' + pick(i % 2 ? ['Associates', 'Studio', 'Labs', 'Agency', '& Co'] : ['Law', 'Consulting', 'Design', 'Software', 'Travel', 'Accounting']));
      return `${k} companies: ${cos.slice(0, 2).join(', ')}${k > 2 ? ', ' + cos.slice(2).join(', ') : ''}`;
    };
    if (ten.length && ten.every(t => t.a)) {
      for (const t of ten) for (let q = t.a; q <= t.b; q++) {
        const fl = q - 1;
        let det = '', x = { kind: 'generic' };
        if (/^Apartments/.test(t.what)) { det = flatsOn(fl); x = { kind: 'flats', flats: this.flatList(blk, idx, fl, perFloor, net) }; }
        else if (/^Offices/.test(t.what)) { det = officeOn(fl); x = { kind: 'office', cos, open: cos.length === 1 }; }
        else if (/guest rooms|Hotel .*rooms/.test(t.what)) { const n = Math.max(2, Math.round(net / 32)); det = `rooms ${fl}01–${fl}${String(n).padStart(2, '0')}, linen store, ice machine`; x = { kind: 'hotel', rooms: n }; }
        else if (/shops$/.test(t.what)) { const an = `${word()} ${pick(['Department Store', 'Hypermarket', 'Fashion', 'Electronics'])}`; det = `anchor: ${an}; ${pick(['fashion', 'shoes & sportswear', 'phones & electronics', 'beauty & jewellery'])} units, toilets, escalators`; x = { kind: 'mall', anchor: an, n: +t.what.split(' ')[0] }; }
        else if (/^Food court/.test(t.what)) x = { kind: 'foodcourt' };
        else if (/^Duplex/.test(t.what)) { det = (fl % 2 === 0 ? 'lower home' : 'upper home') + `: ${fl === 0 ? 'own front door, living room, kitchen, ' : 'own stair, '}2–3 bedrooms, bathroom`; x = { kind: 'house', duplex: fl % 2 === 0 ? 'lower' : 'upper' }; }
        else if (/Family home/.test(t.what)) {
          const rooms = Math.max(2, Math.min(5, Math.round(area / 35)));
          det = F === 1 ? `living room, kitchen-diner, ${rooms} bedrooms, bathroom, WC` : fl === 0 ? 'hallway, living room, kitchen-diner, WC, utility room' : fl === F - 1 && F >= 3 ? 'loft bedroom / study, shower room' : `${Math.max(2, rooms - 1)} bedrooms, family bathroom`;
          x = { kind: 'house', beds: F === 1 ? rooms : Math.max(2, rooms - 1) };
        } else if (/^Lobby/.test(t.what)) x = { kind: 'lobby' };
        else if (/^Reception, restaurant/.test(t.what)) x = { kind: 'hotellobby' };
        else if (/^Public service desks/.test(t.what)) x = { kind: 'counters' };
        else if (/Sky bar|Rooftop restaurant/.test(t.what)) x = { kind: 'skybar' };
        else if (/Observation deck/.test(t.what)) x = { kind: 'deck' };
        else if (t === ten[0] && bl[9] && fl === 0 || (bl[9] >= 2 && fl === 1 && t === ten[1])) { x = { kind: 'shops', units: t.what.split(' · ') }; if (fl === 0) det = 'shopfronts to the street, separate entrance & stairs to the floors above'; }
        else if (use === U.GOV || use === U.MINISTRY) x = { kind: 'govoffice' };
        else x = { kind: 'service', svc: t.what };
        put(fl === 0 ? 'G' : String(fl), t.what.replace(/ \(\d+ flats.*\)$/, '').replace(/ – \d+ companies$/, ''), det, x);
      }
    } else {
      // floor programmes by kind of building
      const P = {
        [U.SCHOOL]: q => q === 0 ? ['Entrance, offices & hall', 'reception, head teacher’s office, canteen & kitchen, sports hall'] : [`Classrooms`, `${Math.min(24, Math.max(3, Math.round(net / 70)))} classrooms, ${q === 1 ? 'science labs' : 'art & music rooms'}, toilets${q === F - 1 ? ', library & computer room' : ''}`],
        [U.HOSPITAL]: q => q === 0 ? ['Emergency & reception', 'A&E with ambulance bay, triage, main reception, pharmacy, café'] : q === 1 ? ['Diagnostics & outpatients', 'X-ray, CT & MRI, laboratories, outpatient clinics'] : q === 2 ? ['Surgery', `${Math.min(14, Math.max(2, Math.round(net / 220)))} operating theatres, recovery, intensive care`] : (() => { const beds = Math.min(64, Math.max(12, Math.round(net / 26))), wd = Math.ceil(beds / 32); return ['Wards', `${wd} ward${wd > 1 ? 's' : ''}, ${beds} beds in 1–4 bed rooms, nurses’ station, day room`]; })(),
        [U.POLICE]: q => q === 0 ? ['Front desk & custody', 'public enquiry desk, interview rooms, custody cells'] : q === 1 ? ['Operations', 'control room, CID offices, briefing room'] : ['Offices', 'admin offices, locker rooms, gym'],
        [U.FIRE]: q => q === 0 ? ['Engine bay', `${Math.max(2, Math.round(w / 6))} fire engines, hose & equipment store, workshop`] : ['Crew quarters', 'watch room, dormitory, kitchen & mess, gym'],
        [U.CITYHALL]: q => q === 0 ? ['Citizens’ service centre', 'registry office, permits & payments counters'] : q === 1 ? ['Council floor', 'council chamber, mayor’s office, committee rooms'] : ['Municipal departments', pick(['planning & building control', 'finance & tax', 'parks & roads', 'housing & social services'])],
        [U.WORSHIP]: q => q === 0 ? ['Main hall', 'prayer hall / nave with seating for ≈ ' + Math.round(net / 1.2) + ' people'] : ['Gallery & community rooms', 'women’s / choir gallery, classrooms, office'],
        [U.MARKET]: () => ['Market hall', `≈ ${Math.round(net / 9)} stalls: fresh produce, meat & fish, spices, household goods`],
        [U.WAREHOUSE]: q => q === 0 ? ['Storage hall', `${Math.round(net).toLocaleString()} m² of racking, ${Math.max(2, Math.round(w / 12))} loading docks, forklift charging`] : ['Mezzanine offices', 'dispatch office, staff room, toilets'],
        [U.FACTORY]: q => q === 0 ? ['Production hall', 'machines & assembly lines, goods-in / goods-out bays'] : ['Offices & welfare', 'offices, canteen, changing rooms & showers'],
        [U.BUS]: q => q === 0 ? ['Concourse', 'ticket office, waiting area, cafés & kiosks, departure gates to the bus bays'] : ['Operations', 'control room, drivers’ rest room, offices'],
        [U.TRAIN]: q => q === 0 ? ['Concourse', 'ticket hall & machines, departure boards, shops & cafés, stairs and lifts to the platforms'] : ['Station offices', 'station management, staff rooms, first-class lounge'],
        [U.COURT]: q => q === 0 ? ['Public hall & security', 'security screening, information desk, witness service'] : ['Courtrooms', `${Math.max(2, Math.round(net / 160))} courtrooms, judges’ chambers, holding cells below`],
        [U.LIB]: q => q === 0 ? ['Lending library', 'issue desk, new books, children’s library, café'] : ['Reading rooms', 'reference collection, study desks, computers, local archive'],
        [U.MUSEUM]: q => q === 0 ? ['Foyer & galleries', 'tickets, cloakroom, shop, temporary exhibition hall'] : ['Permanent galleries', pick(['history & archaeology', 'natural history', 'art & design', 'science & industry'])],
        [U.THEATRE]: q => q === 0 ? ['Foyer & stalls', `box office, bars, stalls seating (≈ ${Math.round(net / 1.5)})`] : ['Circle & backstage', 'dress circle & balconies, dressing rooms, rehearsal room'],
        [U.OPERA]: q => q === 0 ? ['Grand foyer & stalls', 'box office, bars, cloakrooms, orchestra pit'] : ['Tiers & backstage', 'boxes & upper tiers, dressing rooms, scenery workshops'],
        [U.CINEMA]: q => q === 0 ? ['Lobby', 'ticket & snack counter, arcade games'] : ['Screens', `${Math.max(2, Math.round(net / 220))} screens, projection booths`],
        [U.UNI]: q => q === 0 ? ['Entrance & lecture theatres', 'student services, 2 lecture theatres, café'] : ['Teaching floor', `seminar rooms, ${pick(['laboratories', 'computer labs', 'studios', 'research offices'])}, staff offices`],
        [U.PRISON]: q => q === 0 ? ['Reception & services', 'gatehouse, visits hall, kitchens, healthcare'] : ['Cell wing', `${Math.round(net / 12)} cells, landing office, association room`],
        [U.PARL]: q => q === 0 ? ['Public hall & chamber', 'visitor entrance, debating chamber, public gallery above'] : ['Members’ offices', 'committee rooms, library, members’ offices'],
        [U.KINDER]: q => q === 0 ? ['Nursery groups', `${Math.max(2, Math.round(net / 60))} group rooms, nap room, kitchen, garden doors`] : ['Staff & storage', 'staff room, office, storage'],
        [U.NURSE]: q => q === 0 ? ['Day rooms', 'reception, dining room, lounge, therapy room'] : ['Residents’ rooms', `${Math.round(net / 22)} en-suite rooms, nurses’ station`],
      };
      Object.assign(P, {
        [U.ST_MAIN]: q => q === 0 ? ['Players’ floor', 'home & away changing rooms, players’ tunnel to the field, match officials, medical and doping-control rooms, press room'] : q === F - 1 ? ['Hospitality & control', 'boxes overlooking the field, directors’ lounge, stadium control room, commentary'] : q === 1 ? ['Club offices', 'ticketing, club management, board room, media offices'] : ['Lounge & concourse', 'members’ lounge, bars, kitchens, ways to the seats'],
        [U.ST_TICKET]: () => ['Ticket counters', 'ticket windows, collection desk, cash office, information'],
        [U.ST_SHOP]: q => q === 0 ? ['Club shop', 'shirts, scarves, equipment, name printing'] : ['Club museum', 'trophies, old shirts, film room'],
        [U.ST_TRAIN]: q => q === 0 ? ['Gym & changing rooms', 'gym, changing rooms, treatment room, equipment store'] : ['Coaching floor', 'coaches’ offices, video analysis room, canteen, classroom for the youth teams'],
        [U.ST_STORE]: () => ['Grounds store', 'mowers, line markers, goal parts, turf and seed, workshop'],
        [U.ST_GARAGE]: () => ['Garages', 'race team bays, tyre store, tool shop, scrutineering'],
      });
      const GP = {
        Health: q => q === 0 ? ['Reception & waiting', 'reception, waiting area, pharmacy counter'] : ['Treatment', 'consultation & treatment rooms, staff room'],
        Education: q => q === 0 ? ['Entrance & administration', 'reception, offices, hall'] : ['Teaching', `${Math.max(2, Math.round(net / 70))} rooms for lessons / lectures`],
        Government: q => q === 0 ? ['Public counters', 'waiting hall, ticket machine, service counters'] : q === F - 1 && F > 2 ? ['Management', 'director’s office, meeting rooms'] : ['Departments', 'case officers’ offices, records'],
        Culture: q => q === 0 ? ['Foyer', 'ticket desk, shop, café'] : ['Halls & galleries', 'exhibition / performance spaces'],
        Commerce: q => q === 0 ? ['Sales floor', 'shop floor, tills, customer toilets'] : ['Upper floor', 'more sales space, stock rooms, offices'],
        Services: q => q === 0 ? ['Service counter', 'front counter, waiting area'] : ['Back rooms', 'workrooms, staff room, storage'],
        Media: q => q === 0 ? ['Reception', 'reception & security, café'] : ['Studios', 'studios, editing suites, newsroom'],
        Transport: q => q === 0 ? ['Ticket hall', 'tickets, waiting area, toilets'] : ['Operations', 'control room, staff facilities'],
        Industry: q => q === 0 ? ['Workshop hall', 'machines, workbenches, goods doors'] : ['Offices', 'offices, canteen, changing rooms'],
        'Sport & leisure': q => q === 0 ? ['Main hall', 'reception, changing rooms, main hall / pool'] : ['Upper floor', 'gym, studios, café overlooking the hall'],
        'Religion & memorial': q => q === 0 ? ['Main hall', 'hall for prayer / ceremonies'] : ['Gallery', 'classrooms, community rooms'],
        Utilities: q => q === 0 ? ['Plant hall', 'pumps / transformers / machinery, control room'] : ['Control floor', 'control & monitoring room, workshop'],
        Housing: q => q === 0 ? ['Reception & common room', 'reception, lounge, laundry, kitchen'] : ['Rooms', `${Math.max(4, Math.round(net / 18))} rooms with shared bathrooms`],
        'Public safety': q => q === 0 ? ['Vehicle bay & desk', 'vehicle garage, front desk'] : ['Offices & crew rooms', 'offices, crew rooms, stores'],
      };
      const prog = P[use] || GP[grp] || GP.Commerce;
      for (let q = 0; q < F; q++) { const [what, det] = prog(q); put(q === 0 ? 'G' : String(q), q === 0 && label !== what ? what : what, det); }
    }
    // roof
    const nb = out.length;
    if (home) put('Roof', T > 0.55 ? 'Flat roof terrace' : 'Pitched roof', T > 0.55 ? 'water tank, solar water heater, washing lines' : T < 0.25 ? 'steep roof for snow, chimney' : 'tiled roof, chimney, loft space');
    else if (F >= 40) put('Roof', 'Crown & plant', 'mechanical floors, window-cleaning cradle, aircraft warning lights, decorative crown / spire');
    else if (F >= 10) put('Roof', 'Roof plant', 'lift motor room, water tanks, cooling towers, window-cleaning rails');
    else if (use === U.WAREHOUSE || use === U.FACTORY || F === 1 && area > 1500) put('Roof', 'Steel roof', 'shallow pitched roof with roof lights' + (r() < 0.5 ? ', solar panels' : ''));
    else put('Roof', 'Flat roof', pick(['solar panels & air-conditioning units', 'green roof with sedum', 'water tank & satellite dishes', 'roof terrace']));
    for (let k = nb; k < out.length; k++) Object.assign(out[k], { kind: 'roof', q: F, pitched: home && T <= 0.55, T });
    for (const o of out) o.h = o.kind === 'roof' ? 0 : this.storeyH(use, o.q, F, bl[9]);
    // lifts & stairs
    if ((F >= 2 || out.some(o => o.q < 0)) && !home) out.push({ lvl: '⇅', what: 'Lifts & stairs', det: `${Math.max(1, Math.ceil(F * area / 4000))} lift${F * area > 4000 ? 's' : ''}, ${F >= 4 ? 2 : 1} escape stair${F >= 4 ? 's' : ''}` });
    return out;
  }
  // what the building looks like from the street, in real materials and colours (with hex swatches)
  facade(c, blk, idx) {
    const bl = this.buildings(c, blk)[idx];
    if (!bl) return null;
    const f = this.frame(c, blk), T = this.temp(f.ox, f.oy, 0.05), use = bl[5], F = bl[6];
    const h = hash3(Math.round(bl[0] * 7), Math.round(bl[1] * 7), blk.seed);
    const pick = (a, k = 0) => a[(h >>> (k * 4)) % a.length];
    const grp = USE_GRP[use];
    let wall, roof, win, accent;
    if (use === U.HOUSE) {
      wall = T > 0.55 ? pick([['white lime render', '#f4f1ea'], ['pale ochre render', '#e8cf9a'], ['sand-coloured plaster', '#dcc8a4'], ['pastel pink render', '#efc9c1']])
        : T < 0.25 ? pick([['red-painted timber boarding', '#a33a2a'], ['yellow-painted timber', '#e2c25a'], ['dark brown log walls', '#5a3d2b'], ['grey render', '#b8b6b0']])
        : pick([['red brick', '#a5513a'], ['buff brick', '#d2b27f'], ['cream render', '#efe6cc'], ['grey stone', '#9c988f'], ['white weatherboard', '#f2f2ee']]);
      roof = T > 0.55 ? pick([['flat white roof terrace', '#ecebe6'], ['terracotta barrel tiles', '#b75a37']], 1)
        : T < 0.25 ? pick([['black steel roof', '#2e2e30'], ['dark green steel roof', '#2f4a36'], ['grey slate', '#5d6166']], 1)
        : pick([['dark grey slate', '#4a4e55'], ['red clay tiles', '#a9472f'], ['brown concrete tiles', '#6f4b37']], 1);
      win = pick([['white uPVC window frames', '#ffffff'], ['black window frames', '#222'], ['natural timber window frames', '#9a6b3f']], 2);
      accent = pick([['navy front door', '#1f2f57'], ['red front door', '#a52a2a'], ['sage-green front door', '#8aa585'], ['oak front door', '#8b5a2b'], ['black front door', '#1b1b1b']], 3);
    } else if (F >= 12 && use === U.APT) {
      wall = pick([['white concrete with glass balconies', '#e9e9e4'], ['light grey precast panels with recessed balconies', '#c9cac8'], ['terracotta-coloured cladding with glass balconies', '#c77a55'],
        ['pale blue glass and white floor bands', '#b8cfdc'], ['beige render with projecting balconies', '#ddd0b5']]);
      roof = ['flat roof with lift motor room & water tanks', '#6a6c70'];
      win = pick([['white window frames', '#ffffff'], ['grey aluminium frames', '#8e9399']], 2);
      accent = pick([['glass balustrades', '#cfe3ea'], ['coloured balcony soffits', '#e0a14a'], ['landscaped podium garden', '#7aa66a']], 3);
    } else if ((F >= 12 || use === U.OFFICE && F >= 6) && (use === U.OFFICE || use === U.COMMERCIAL || use === U.HOTEL || grp === 'Commerce' || grp === 'Media')) {
      wall = pick([['blue-tinted glass curtain wall', '#6f8fae'], ['dark grey glass with black steel fins', '#3e454d'], ['pale limestone cladding with ribbon windows', '#ddd3bf'],
        ['green-tinted glass with white horizontal bands', '#86a8a0'], ['bronze-tinted glass and copper panels', '#8c6a4a']]);
      roof = ['flat roof with plant screens', '#8d8f93'];
      win = pick([['silver aluminium mullions', '#c8ccd0'], ['black mullions', '#2a2a2a'], ['white spandrel panels', '#f0f0f0']], 2);
      accent = F >= 40 ? ['illuminated crown at night', '#f6d77a'] : ['double-height glass lobby', '#bcd3e3'];
    } else if (use === U.APT || use === U.SHOP || use === U.COMMERCIAL) {
      wall = T > 0.55 ? pick([['white render with shaded balconies', '#f1eee6'], ['sand render with timber shutters', '#dcc6a0'], ['pale blue render', '#cfdde4']])
        : pick([['beige render with white balconies', '#e6dcc6'], ['red brick with glass balcony fronts', '#9e4f3a'], ['light grey fibre-cement panels', '#c4c6c6'],
          ['yellow brick with green balcony panels', '#d6b46a'], ['white render with timber cladding', '#eeeae2']]);
      roof = ['flat bitumen roof with lift housing', '#55575b'];
      win = pick([['white window frames', '#ffffff'], ['dark grey window frames', '#4a4d52'], ['wood-effect frames', '#a0714a']], 2);
      accent = bl[9] ? pick([['colourful shop signs and awnings at street level', '#d9534f'], ['green shop awnings', '#3f8a5a'], ['striped canvas awnings', '#e2a33c']], 3)
        : pick([['orange accent panels', '#e08a3c'], ['teal accent panels', '#3c9a96'], ['plain', '#cccccc']], 3);
    } else if (use === U.WAREHOUSE || use === U.FACTORY || grp === 'Industry' || grp === 'Utilities') {
      wall = pick([['light grey profiled steel cladding', '#bfc3c7'], ['white sandwich panels', '#eef0f0'], ['brick plinth with grey steel cladding above', '#8d8f92'], ['beige steel cladding', '#d8cdb5']]);
      roof = ['shallow steel roof with roof lights', '#8a9096'];
      win = ['high strip windows', '#9fb3c4'];
      accent = pick([['blue loading doors', '#2f5d9a'], ['red loading doors', '#b03a2e'], ['yellow safety bollards & doors', '#e3b52b'], ['green trim', '#3f7a4a']], 3);
    } else if (use === U.WORSHIP || grp === 'Religion & memorial') {
      wall = pick([['white render', '#f4f2ec'], ['pale stone', '#d9cfba'], ['red brick', '#a5513a']]);
      roof = pick([['green copper dome', '#5f9c84'], ['gilded dome', '#d1ad4a'], ['slate roof with a spire', '#4a4e55'], ['tiled roof with a bell tower', '#a9472f']], 1);
      win = ['tall arched windows', '#c9d6e6'];
      accent = pick([['minaret / tower', '#e9e3d4'], ['carved wooden doors', '#7a4b28'], ['stained-glass rose window', '#7f5aa8']], 2);
    } else {
      wall = pick([['red brick with stone dressings', '#a5513a'], ['sandstone with a columned entrance', '#d8c49a'], ['white render with blue trim', '#f2f2ee'], ['exposed concrete and glass', '#a9a9a6'], ['grey granite', '#8f9196']]);
      roof = pick([['flat roof', '#6a6c70'], ['hipped slate roof', '#4a4e55'], ['green roof', '#7aa66a']], 1);
      win = pick([['tall white sash windows', '#ffffff'], ['dark framed glazing', '#2a2a2a']], 2);
      accent = pick([['flagpole & name sign over the entrance', '#c0392b'], ['canopy over the entrance', '#5d6d7e'], ['clock above the door', '#c8a24a']], 3);
    }
    return { wall, roof, win, accent };
  }
  // realism guard for everything on the ground of a block (lawns, pitches, yards, car parks, platforms, fences):
  //  1. it must lie inside its own block – large areas shrink evenly about the block centre, small items shrink or are dropped
  //  2. a ground area may carry a building only wholly (a tower on its lawn); one that runs under part of a building is cut back
  //  3. two different ground areas may nest (a pool in a lawn) but never half-overlap – the later one is cut back
  groundGuard(blk, out, fits) {
    const ex = blk.extra, BB = blk._B || blk.B;
    const bx = (BB[0] + BB[2]) / 2, by = (BB[1] + BB[3]) / 2, bArea = (BB[2] - BB[0]) * (BB[3] - BB[1]);
    const fitRect = (R0, cover) => {
      if (fits(...R0)) return R0;
      const [a, b, cc, d] = R0, mx = (a + cc) / 2, my = (b + d) / 2;
      if (cover) {
        for (let k = 0.95; k >= 0.45; k -= 0.05) {
          const R1 = [bx + (a - bx) * k, by + (b - by) * k, bx + (cc - bx) * k, by + (d - by) * k];
          if (fits(...R1)) return R1;
        }
        return null;
      }
      for (const k of [0.85, 0.7]) {
        const hw = (cc - a) / 2 * k, hh = (d - b) / 2 * k, R1 = [mx - hw, my - hh, mx + hw, my + hh];
        if (fits(...R1)) return R1;
      }
      return null;
    };
    const inter = (A, B, m) => A[0] < B[2] - m && B[0] < A[2] - m && A[1] < B[3] - m && B[1] < A[3] - m;
    const inside = (I, O) => I[0] >= O[0] - 0.6 && I[2] <= O[2] + 0.6 && I[1] >= O[1] - 0.6 && I[3] <= O[3] + 0.6;
    // cut rectangle G back so it no longer reaches into X; keep the biggest remaining piece, or null if too little is left
    const cut = (G, X) => {
      const g = 1.5, opts = [[G[0], G[1], Math.min(G[2], X[0] - g), G[3]], [Math.max(G[0], X[2] + g), G[1], G[2], G[3]],
        [G[0], G[1], G[2], Math.min(G[3], X[1] - g)], [G[0], Math.max(G[1], X[3] + g), G[2], G[3]]];
      let best = null, ba = 0;
      for (const o of opts) { const ww = o[2] - o[0], hh = o[3] - o[1]; if (ww < 4 || hh < 4) continue; if (ww * hh > ba) { ba = ww * hh; best = o; } }
      return best && ba > (G[2] - G[0]) * (G[3] - G[1]) * 0.3 ? best : null;
    };
    const OBJ = k => k === 'shed' || k === 'xfmr' || k === 'bus' || k.startsWith('box') || k === 'tank';
    const items = [];
    if (ex.sh) for (const s of ex.sh) items.push({ key: s[0], ell: s[1], r: s.slice(2), src: s });
    for (const k of ['field', 'lot', 'platforms']) if (ex[k]) items.push({ key: k, ell: 0, r: ex[k], prop: k });
    const keep = [];
    for (const it of items) {
      const A = (it.r[2] - it.r[0]) * (it.r[3] - it.r[1]);
      let r = fitRect(it.r, A > bArea * 0.25);
      if (!r) continue;
      // 2) buildings: whole or nothing
      for (let pass = 0, dirty = true; dirty && r && pass < 4; pass++) {
        dirty = false;
        for (const b of out) {
          if (!r) break;
          if (!inter(r, b, 0.3) || inside(b, r)) continue;
          r = OBJ(it.key) ? null : cut(r, b); dirty = true;
        }
      }
      if (!r) continue;
      // 3) other ground areas: nest or keep apart
      if (!it.ell) for (const o of keep) {
        if (!r) break;
        if (o.ell || o.key === it.key || !inter(r, o.r, 0.3) || inside(r, o.r) || inside(o.r, r)) continue;
        r = OBJ(it.key) ? null : cut(r, o.r);
      }
      if (!r) continue;
      it.r = r; keep.push(it);
    }
    if (ex.sh) ex.sh = keep.filter(k => k.src).map(k => [k.key, k.ell, ...k.r]);
    for (const k of ['field', 'lot', 'platforms']) if (ex[k]) { const it = keep.find(q => q.prop === k); ex[k] = it ? it.r : null; }
    for (const k of ['fence', 'wall']) if (ex[k]) ex[k] = fitRect(ex[k], true);
    if (ex.lines) ex.lines = ex.lines.map(L => fitRect(L, true)).filter(Boolean);
    blk._B = null;
  }
}
