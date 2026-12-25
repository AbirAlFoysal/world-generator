// Determinism fingerprint of the world generator: exercises the whole World API for a seed and
// returns one hash per area. Any change to these hashes means generated worlds changed.
import { createHash } from 'node:crypto';

// canonical, cycle-safe serialisation (shared / cyclic objects become stable back-references)
export function canon(v) {
  const seen = new Map(); let n = 0;
  const walk = x => {
    if (x === null || x === undefined) return String(x);
    const t = typeof x;
    if (t === 'number') return Object.is(x, -0) ? '-0' : String(x);
    if (t === 'string') return JSON.stringify(x);
    if (t === 'boolean' || t === 'bigint') return String(x);
    if (t === 'function' || t === 'symbol') return '';
    if (seen.has(x)) return '#' + seen.get(x);
    seen.set(x, n++);
    if (ArrayBuffer.isView(x)) return x.constructor.name + '[' + Array.from(x).map(walk).join(',') + ']';
    if (Array.isArray(x)) return '[' + x.map(walk).join(',') + ']';
    if (x instanceof Map) return 'Map{' + [...x].map(([k, v]) => walk(k) + ':' + walk(v)).join(',') + '}';
    if (x instanceof Set) return 'Set{' + [...x].map(walk).join(',') + '}';
    return '{' + Object.keys(x).map(k => JSON.stringify(k) + ':' + walk(x[k])).join(',') + '}';
  };
  return walk(v);
}
const H = v => createHash('sha1').update(canon(v)).digest('hex').slice(0, 16);

export function fingerprint(SW, seed) {
  const { World, W } = SW, out = {};
  out.api = H(Object.keys(SW).sort());
  out.constants = H({ W: SW.W, CL: SW.CL, CL_NAME: SW.CL_NAME, USES: SW.USES, U: SW.U, FAC: SW.FAC, GEN: SW.GEN, USE_GRP: SW.USE_GRP,
    GROUP_COLOR: SW.GROUP_COLOR, BUSINESS: SW.BUSINESS, ART: SW.ART, STR: SW.STR, FOREST_T: SW.FOREST_T, FARM_T: SW.FARM_T, TREE_CL: SW.TREE_CL, NETV: World.NETV });
  out.helpers = H([SW.strHash('abc'), SW.hash3(1, 2, 3), SW.rnd3(4, 5, 6), (r => [r(), r(), r()])(SW.rng(42)), SW.noise2(1.3, 2.7, 9), SW.fbm(0.3, 0.4, 6, 11)]);

  const w = new World(seed);
  out.world = H({ S: w.S, countries: w.countries, cities: w.cities, rivers: w.rivers, roads: w.roads, rails: w.rails, places: w.places, sites: w.sites,
    stations: w.stations, services: w.services, ports: w.ports, ferries: w.ferries, nature: w.nature, passes: w._passes });
  out.net = H(w.exportNet());
  // a fresh world rebuilt from the exported network must be identical
  const w2 = new World(seed, { net: w.exportNet() });
  out.netRoundtrip = H({ roads: w2.roads, rails: w2.rails });

  const terr = [];
  for (let j = 0; j < 48; j++) for (let i = 0; i < 48; i++) {
    const x = (i + 0.37) * W / 48, y = (j + 0.61) * W / 48;
    terr.push(w.elev(x, y, 12), w.moist(x, y), w.temp(x, y), w.landClass(x, y), w.countryAt(x, y), w.riverDist(x, y), w.railDist(x, y));
  }
  out.terrain = H(terr);
  out.rects = H([w.citiesInRect(0, 0, W / 3, W / 3).length, w.roadsInRect(W / 3, W / 3, W / 2, W / 2).length, w.riversInRect(0, 0, W / 2, W / 2).length,
    w.railsInRect(0, 0, W, W).length, w.placesInRect(0, 0, W / 2, W).length, w.stationsInRect(0, 0, W, W).length, w.portsInRect(0, 0, W, W).length, w.sitesInRect(0, 0, W, W).length]);

  // city detail: blocks, buildings, interiors, people, names for a few cities
  const cities = [...w.cities].sort((a, b) => b.pop - a.pop), pick = [cities[0], cities[3], cities[Math.floor(cities.length / 2)], cities[cities.length - 1]];
  const city = [];
  for (const c of pick) {
    city.push(w.popModel(c), w.districts(c).length);
    const R = Math.min(3, w.cellRange(c));
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
      const cl = w.cell(c, i, j); if (!cl) { city.push(null); continue; }
      const bls = w.blocks(c, cl);
      city.push(bls, w.streetName(c, true, i), w.streetName(c, false, j));
      bls.forEach((blk, bi) => {
        if (bi > 3) return;
        const b = w.buildings(c, blk); city.push(b, w.blockName(c, blk), w.trees(c, blk));
        b.forEach((bl, k) => { if (k > 2) return; city.push(w.floorPlan(c, blk, k), w.facade(c, blk, k), w.tenants(c, blk, k), w.postal(c, blk, bl), w.residents(c, bl), w.buildingKind(blk, bl)); });
      });
    }
  }
  out.cities = H(city);
  out.countryside = H([w.places.slice(0, 12).map(p => w.placeLayout(p)), w.ports.slice(0, 6).map(p => w.portLayout(p)),
    Array.from({ length: 40 }, (_, k) => w.farmsteads(300 + k * 17, 500 + k * 11))]);
  out.route = H(cities.length > 1 ? [w.route(cities[0], cities[1]), w.route(cities[1], cities[3], 'train')] : null);
  out.showcase = H(w.showcase());
  // plot boundaries (walls, fences, hedges, gates) of the same cities' central blocks, and of farmsteads
  const bnd = [];
  for (const c of pick) {
    const R = Math.min(2, w.cellRange(c));
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
      const cl = w.cell(c, i, j); if (!cl) continue;
      for (const blk of w.blocks(c, cl)) {
        const B = w.boundaries(c, blk);
        bnd.push(B.plots.map(p => [p.cls, p.bi, p.enclosed, p.frontSt && p.frontSt.name, p.sideSt && p.sideSt.name, p.gates.map(g => g.name + ' ' + g.w)]),
          B.segs.map(s => [s.a, s.b, s.st.id, s.st.layers, s.gates.map(g => [g.s0, g.s1, g.g.id, g.g.leaf])]));
      }
    }
  }
  bnd.push(Array.from({ length: 40 }, (_, k) => w.farmsteads(300 + k * 17, 500 + k * 11).map(f => { const F = w.farmBoundary(f); return F.st ? [F.st.name, F.segs.map(s => s.gates.map(g => [g.s0, g.g.id]))] : null; })));
  out.boundaries = H(bnd);
  // the small things: on plots, along the streets, in settlements, on farms and in the open country
  const props = [];
  for (const c of pick) for (const [i, j] of [[0, 0], [1, 0], [0, -1]]) { const cl = w.cell(c, i, j); if (cl) props.push(w.blocks(c, cl).slice(0, 25).map(b => w.blockProps(c, b)), w.streetProps(c, cl), w.streetEvents(c, cl).map(e => [e.key, e.variant, e.x, e.y, e.s1])); }
  props.push(w.roads.filter(r => r.cls < 4).slice(0, 60).map(r => Array.from({ length: w.roadSlots(r) }, (_, k) => { const e = w.roadEvent(r, k); return e && [k, e.key, e.variant, e.x, e.y]; })), w.places.filter(p => p.type === 'toll').slice(0, 5).map(p => w.plazaEvent(p) && w.plazaEvent(p).props));
  props.push(w.places.slice(0, 12).map(p => w.placeProps(p)), w.farmsteads(300, 500).map(f => w.farmProps(f)), pick.map(c => w.countryProps(Math.floor((c.x + c.R * 2) / 512), Math.floor(c.y / 512))));
  out.props = H(props);
  return out;
}
