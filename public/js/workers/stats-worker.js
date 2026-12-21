// Statistics worker — the "Bureau of Statistics": rebuilds the same world from the seed in a background
// thread and counts everything in it, so the map stays responsive while it works.
import { SeedWorld } from '../world/index.js';

// the same checked road & rail network the map stored for this seed (see app.js), if there is one
const readNet = key => new Promise(res => {
  try {
    const rq = indexedDB.open('seedmap-net', 1);
    rq.onupgradeneeded = () => rq.result.createObjectStore('net');
    rq.onerror = () => res(null);
    rq.onsuccess = () => { try { const g = rq.result.transaction('net', 'readonly').objectStore('net').get(key); g.onsuccess = () => res(g.result || null); g.onerror = () => res(null); } catch (er) { res(null); } };
  } catch (er) { res(null); }
});
onmessage = async e => {
  const { World, W, CL, CL_NAME, USES, FAC } = SeedWorld;
  const seed = e.data.seed;
  const post = (p, msg) => postMessage({ type: 'progress', p, msg });
  post(0, 'Generating world');
  const net = await readNet(`${World.NETV}:${seed}`);
  const w = new World(seed, { net });
  const S = { seed, cities: {}, pop: {}, people: {}, land: {}, transport: {}, countryside: {}, facilities: {}, buildings: {}, countries: [] };

  // ---- land use (sample grid)
  post(0.02, 'Surveying land use');
  const N = 360, cell = (W / N) ** 2, cls = new Array(CL_NAME.length).fill(0);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) cls[w.landClass((i + 0.5) * W / N, (j + 0.5) * W / N)]++;
  const landCells = N * N - cls[CL.WATER];
  S.land.total = W * W; S.land.land = landCells * cell; S.land.water = cls[CL.WATER] * cell;
  S.land.biomes = CL_NAME.map((n, k) => [n, cls[k] * cell]).filter(b => b[1] > 0 && b[0] !== 'Water').sort((a, b) => b[1] - a[1]);
  S.land.farmland = cls[CL.FARM] * cell;

  // ---- cities & people
  const cities = w.cities, sizes = { 'Megalopolises (urban regions)': w.megalopolises.length, 'Megacities (10M+)': 0, 'Metropolises (1M+)': 0, 'Cities (100k+)': 0, 'Towns (10k+)': 0, 'Small towns (1k+)': 0 };
  const tierKey = { megacity: 'Megacities (10M+)', metropolis: 'Metropolises (1M+)', city: 'Cities (100k+)', town: 'Towns (10k+)', smalltown: 'Small towns (1k+)' };
  let urban = 0;
  for (const c of cities) {
    urban += c.pop;
    sizes[tierKey[c.tier] || 'Small towns (1k+)']++;
  }
  const villages = w.places.filter(p => p.type === 'village');
  const rural = villages.reduce((a, p) => a + Math.round(p.n * 3.1), 0);
  S.cities = sizes;
  S.pop = { urban, villages: rural, total: urban + rural, cityCount: cities.length, villageCount: villages.length };
  const biggest = [...cities].sort((a, b) => b.pop - a.pop);
  S.top = biggest.slice(0, 12).map(c => ({ name: c.name, pop: c.pop, country: w.countries[c.country].name, capital: c.capital }));

  // ---- buildings & facilities in every city (big cities are sampled and scaled)
  const uses = new Array(USES.length).fill(0), types = {}, planned = {}, kinds = {};
  let homesFA = 0, bld = 0, houses = 0, apts = 0, floors = 0, blocks = 0, mixed = 0, sampled = 0;
  cities.forEach((c, k) => {
    if (k % 20 === 0) post(0.05 + 0.85 * k / cities.length, `Counting buildings · ${c.name}`);
    const pm = w.popModel(c);
    bld += pm.buildings; houses += pm.houses; apts += pm.apartments; floors += pm.floors; blocks += pm.blocks; mixed += pm.mixed; homesFA += pm.floorArea;
    if (pm.sampled) sampled++;
    pm.uses.forEach((v, u) => { uses[u] += v; });
    for (const t in pm.types) types[t] = (types[t] || 0) + pm.types[t];
    for (const t in pm.kinds) kinds[t] = (kinds[t] || 0) + pm.kinds[t];
    // planned facilities: counted exactly (only those actually built)
    const byCell = new Map();
    for (const [key, t] of c.plan) byCell.set(key, [t]);
    for (const [key, l] of c.plan2) byCell.set(key, (byCell.get(key) || []).concat(l));
    for (const [key, ts] of byCell) {
      let j = ((key % 65536) + 65536) % 65536; if (j > 32768) j -= 65536;
      const i = (key - j) / 65536, cl = w.cell(c, i, j);
      if (!cl) continue;
      const bl = w.blocks(c, cl);
      const want = {}; for (const t of ts) want[t] = (want[t] || 0) + 1;
      for (const t in want) planned[t] = (planned[t] || 0) + Math.min(want[t], bl.filter(b => b.type === t && b.planned).length);
    }
    for (const s of c.sites) planned['site:' + s.type] = (planned['site:' + s.type] || 0) + 1;
    c.cells = new Map(); c.pm = pm;   // free memory
  });
  const allTypes = new Set([...Object.keys(types), ...Object.keys(planned)]);
  const fac = {};
  for (const t of allTypes) fac[t] = { exact: planned[t] || 0, est: Math.round(types[t] || 0) };
  S.facilities = fac;
  S.buildings = { kinds: Object.fromEntries(Object.entries(kinds).map(([k, v]) => [k, Math.round(v)])), total: bld, houses, apartments: apts, floors, blocks, mixed, homesFA, m2pp: homesFA / urban, sampled,
    uses: uses.map((v, u) => [USES[u], Math.round(v)]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]) };

  // ---- transport
  post(0.92, 'Counting roads, railways and ports');
  const rc = [0, 0, 0, 0, 0], rk = [0, 0, 0, 0, 0];
  let tunnels = 0;
  for (const r of w.roads) {
    rc[r.cls]++; rk[r.cls] += r.len;
    for (let q = 1; q < r.tun.length; q++) if (r.tun[q] && !r.tun[q - 1]) tunnels++;
  }
  let railKm = 0, hsKm = 0, railTun = 0;
  for (const r of w.rails) { railKm += r.len; if (r.hs) hsKm += r.len; for (let q = 1; q < r.tun.length; q++) if (r.tun[q] && !r.tun[q - 1]) railTun++; }
  const st = { main: 0, town: 0, halt: 0 }; for (const s of w.stations) st[s.kind]++;
  const sv = {}; for (const s of w.services) sv[s.type] = (sv[s.type] || 0) + 1;
  const pk = {}; for (const p of w.ports) pk[p.kind] = (pk[p.kind] || 0) + 1;
  const backRoads = w.roads.filter(r => r.back && !r.lonely).length, lonelyRoads = w.roads.filter(r => r.lonely).length, hotelRoads = w.roads.filter(r => r.access).length;
  S.transport = { backRoads, lonelyRoads, hotelRoads, roads: rc, roadKm: rk, roadTunnels: tunnels, passes: w._passes.length, railLines: w.rails.length, railKm, hsKm, railTunnels: railTun,
    stations: st, services: sv, ports: pk, ferries: w.ferries.length,
    airports: w.sites.filter(s => s.type === 'airport').length, airfields: w.sites.filter(s => s.type === 'airfield').length };

  // ---- countryside
  post(0.95, 'Surveying the countryside');
  const pc = {}; for (const p of w.places) pc[p.type] = (pc[p.type] || 0) + 1;
  // farmsteads: sample 3 km regions on land and scale up
  let fs = 0, kindsF = {}, smp = 0;
  const RG = Math.floor(W / 3000), rnd = SeedWorld.rng(12345);
  for (let q = 0; q < 6000; q++) {
    const ri = Math.floor(rnd() * RG), rj = Math.floor(rnd() * RG);
    smp++;
    for (const f of w.farmsteads(ri, rj)) { fs++; kindsF[f.kind] = (kindsF[f.kind] || 0) + 1; }
  }
  const scale = RG * RG / smp;
  S.countryside = { places: pc, farmsteads: Math.round(fs * scale), farmKinds: Object.fromEntries(Object.entries(kindsF).map(([k, v]) => [k, Math.round(v * scale)])),
    sites: { military: w.sites.filter(s => s.type === 'military').length, power: w.sites.filter(s => s.type === 'power').length, solar: w.sites.filter(s => s.type === 'solar').length },
    rivers: w.rivers.length, nature: w.nature.length, peaks: w.nature.filter(n => n.type === 'peak').length };
  S.people = { farmPerPerson: S.land.farmland / (urban + rural) / 1e4 };

  // ---- countries
  S.countries = w.countries.filter(c => c.land > 0).map(co => {
    const cs = cities.filter(c => c.country === co.id);
    return { name: co.name, cities: cs.length, pop: cs.reduce((a, c) => a + c.pop, 0), capital: co.capital ? co.capital.name : '–', area: co.land };
  }).sort((a, b) => b.pop - a.pop);
  S.FACLABEL = Object.fromEntries(Object.entries(FAC).map(([k, v]) => [k, [v.label, v.grp]]));
  postMessage({ type: 'done', stats: S });
};
