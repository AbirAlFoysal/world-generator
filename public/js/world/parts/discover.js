// "Discover": one example of every feature in this world.
// Mixed into World (see ../World.js): `this` is the World instance.

import { FAC } from '../catalog/buildings.js';
import { CL } from '../catalog/landcover.js';

export class DiscoverMixin {
  // -------------------------------------------------------- "discover": one example of every feature in this world
  showcase() {
    if (this._show) return this._show;
    const out = [], P = this.places, add = (label, x, y, z) => { if (x !== undefined) out.push({ label, x, y, z }); };
    const first = (arr, f) => arr.find(f);
    const big = this.cities[0];
    add('🏙 Megacity', big.x, big.y, 11);
    const rc = first(this.cities, c => c.river && c.pop > 100000); if (rc) add('🌉 River city', rc.x, rc.y, 13);
    for (const k of ['container', 'ferry', 'harbour']) { const p = first(this.ports, q => q.kind === k); if (p) add({ container: '🚢 Container port', ferry: '⛴ Ferry terminal', harbour: '⚓ Town harbour' }[k], p.x + p.nx * 80, p.y + p.ny * 80, k === 'container' ? 14 : 15); }
    const cs = this.stations.find(s => s.kind === 'main' && s.city === big) || this.stations[0]; if (cs) add('🚆 Central station', cs.x, cs.y, 15);
    const hs = first(this.stations, s => s.kind === 'halt'); if (hs) add('🚉 Village halt', hs.x, hs.y, 15);
    let mt = null;
    for (const r of this.rails) { for (let k = 0; k < r.tun.length && !mt; k++) if (r.tun[k] && !this.cityAt(r.p[k * 2], r.p[k * 2 + 1])) mt = [r.p[k * 2], r.p[k * 2 + 1]]; if (mt) break; }
    if (mt) add('🚇 Mountain rail tunnel', mt[0], mt[1], 12.5);
    const ut = first(this.rails, r => r.tun.some(x => x)); if (ut) { const k = ut.tun.findIndex(x => x); add('🚇 City rail tunnel', ut.p[k * 2], ut.p[k * 2 + 1], 13); }
    const rt = first(this.roads, r => r.cls <= 1 && r.tun.some(x => x)); if (rt) { const k = rt.tun.findIndex(x => x); add('⛰ Road tunnel', rt.pts[k * 2], rt.pts[k * 2 + 1], 12); }
    // scenic driving roads: the hardest of each kind
    for (const [st, l] of [['pass', '🏁 Mountain pass (scenic road)'], ['coast', '🌊 Coast road (scenic road)'], ['hill', '🏁 Hill road (scenic road)'], ['country', '🌲 Country road (scenic road)']]) {
      let best = null;
      for (const r of this.scenic || []) if (r.scenic.style === st && (!best || r.scenic.corners + r.scenic.hairpins * 4 > best.scenic.corners + best.scenic.hairpins * 4)) best = r;
      if (best) { const m = (best.pts.length >> 2) << 1; add(l, best.pts[m], best.pts[m + 1], 13); }
    }
    // level crossings: one of each kind, looked for along the first railways
    const lxKinds = { full: '🚦 Level crossing (full barriers)', half: '🚦 Level crossing (half barriers)', open: '🚦 Open level crossing', gated: '🚧 Gated farm crossing', foot: '🚶 Footpath rail crossing' }, lxSeen = new Set();
    for (const rl of this.rails.slice(0, 60)) {
      if (rl.hs || lxSeen.size === 5) continue;
      const mk = (rl.p.length >> 2) << 1, mx = rl.p[mk], my = rl.p[mk + 1];
      for (const X of this.crossingsInRect(mx - 20000, my - 20000, mx + 20000, my + 20000)) if (!lxSeen.has(X.kind) && (X.kind !== 'full' || !X.town)) { lxSeen.add(X.kind); add(lxKinds[X.kind], X.x, X.y, 16.5); }
    }
    const T = t => first(P, p => p.type === t);
    const pl = (t, label, z, dv) => { const p = T(t); if (p) add(label, p.x - p.sa * (dv || 0), p.y + p.ca * (dv || 0), z); };
    for (const [t, l] of [['airport', '✈ International airport'], ['military', '⚑ Army base'], ['power', 'ϟ Power plant'], ['solar', '☀ Solar farm']]) { const s = first(this.sites, q => q.type === t); if (s) add(l, s.x, s.y, t === 'airport' ? 13 : 14); }
    pl('village', '🏘 Village', 15); pl('rest', '⛽ Motorway services', 15.5, 50); pl('beach', '🏖 Public beach', 15, -40); pl('resort', '🏨 Resort town', 14.5, -80);
    pl('fishing', '🎣 Fishing village', 15, -60); pl('grounds', '🐟 Fishing grounds', 10); pl('lighthouse', '🗼 Lighthouse', 16, -20);
    pl('reserve', '🦁 National park', 9.5); pl('lodge', '🛖 Safari / forest lodge', 15.5); pl('camp', '⛺ Campsite', 16); pl('hut', '🏔 Mountain hut', 15); pl('pass', '🛣 Mountain pass', 12);
    const peak = first(this.nature, n => n.type === 'peak'); if (peak) add('🗻 Summit', peak.x, peak.y, 11);
    for (const [cl, l] of [[CL.DESERT, '🏜 Desert'], [CL.JUNGLE, '🌴 Rainforest'], [CL.TAIGA, '🌲 Taiga'], [CL.MARSH, '🪷 Wetlands'], [CL.SNOW, '❄ Glacier'], [CL.SAVANNA, '🦒 Savanna'], [CL.TUNDRA, '🧊 Tundra']]) {
      const n = first(this.nature, q => q.type === 'biome' && q.cls === cl); if (n) add(l, n.x, n.y, 10);
    }
    // city facilities: the first built example of each, biggest cities first
    const bySize = [...this.cities].sort((a, b) => b.pop - a.pop).slice(0, 40);
    for (const [t, l] of [['parliament', '🏛 Parliament'], ['ministry', '🏢 Ministry'], ['court', '⚖ Courthouse'], ['embassy', '⚑ Embassy'], ['university', '🎓 University'],
      ['museum', '🖼 Museum'], ['opera', '🎭 Opera house'], ['mall', '🛍 Shopping mall'], ['hotel', '🏨 City hotel'], ['zoo', '🦓 Zoo'], ['botanic', '🌺 Botanical garden'],
      ['racecourse', '🏇 Race course'], ['golf', '⛳ Golf course'], ['themepark', '🎢 Theme park'], ['pool', '🏊 Swimming pool'], ['sports', '🎾 Sports centre'],
      ['allotments', '🥕 Allotments'], ['prison', '🔒 Prison'], ['waterworks', '💧 Waterworks'], ['sewage', '♒ Sewage works'], ['landfill', '🗑 Landfill'],
      ['substation', 'ϟ Substation'], ['telecom', '📡 TV tower'], ['datacentre', '🖥 Data centre'], ['fuel', '⛽ Fuel station'], ['cardealer', '🚗 Car showroom'], ['evhub', '🔌 EV charging station'], ['kindergarten', '🧸 Kindergarten'],
      ['metro', 'Ⓜ Metro station'], ['rescomplex', '🏙 Residential complex'], ['observatory', '🔭 Observatory'], ['casino', '🎰 Casino'], ['arena', '🏟 Indoor arena'],
      ['dormitory', '🛏 Student dormitory'], ['distribution', '📦 Distribution centre'], ['waterpark', '💦 Water park'], ['monastery', '⛪ Monastery'], ['pagoda', '⛩ Pagoda'],
      ['filmstudio', '🎬 Film studio'], ['militaryhq', '★ Military HQ'], ['crematorium', '⚱ Crematorium'], ['icerink', '⛸ Ice rink']]) {
      let hit = null;
      for (const c of bySize) {
        const entries = [...c.plan];
        for (const [key, l] of c.plan2) for (const v of l) entries.push([key, v]);
        for (const [key, pt] of entries) {
          if (pt !== t) continue;
          let j = ((key % 65536) + 65536) % 65536; if (j > 32768) j -= 65536;
          const i = (key - j) / 65536, cl = this.cell(c, i, j), b = cl && this.blocks(c, cl).find(q => q.type === t);
          if (b) { const f = this.frame(c, b); hit = [f.ox, f.oy, FAC[t].big ? 14.3 : 16]; break; }
        }
        if (!hit && !c.plan.size) continue;
        if (hit) break;
        // random facilities (fuel, kindergarten): search the inner cells
        if (t === 'fuel' || t === 'kindergarten') {
          for (let i = -4; i <= 4 && !hit; i++) for (let j = -4; j <= 4 && !hit; j++) { const cl = this.cell(c, i, j); const b = cl && this.blocks(c, cl).find(q => q.type === t); if (b) { const f = this.frame(c, b); hit = [f.ox, f.oy, 16.2]; } }
          if (hit) break;
        }
      }
      if (hit) add(l, hit[0], hit[1], hit[2]);
    }
    for (const [t, l, z2] of [['wind', '🌬 Wind farm', 12.3], ['nuclear', '☢ Nuclear power station', 13], ['hydro', '🌊 Hydro dam', 12.5]]) { const s2 = first(this.sites, q => q.type === t); if (s2) add(l, s2.x, s2.y, z2); }
    pl('toll', '🚧 Toll plaza', 15.5, 30); pl('hotel', '🏨 Country hotel', 15.5); pl('lookout', '🔥 Fire lookout', 15.5);
    // a fish farm beside a river
    fish: for (const c of this.cities) for (let a = 0; a < 40; a++) { const fx = c.x + Math.cos(a) * (c.R + 3000 + a * 200), fy = c.y + Math.sin(a) * (c.R + 3000 + a * 200); for (const f of this.farmsteads(Math.floor(fx / 3000), Math.floor(fy / 3000))) if (f.kind === 'fishfarm') { add('🐟 Fish farm', f.x, f.y, 15.5); break fish; } }
    // a farmstead near some village
    for (const v of P) { if (v.type !== 'village') continue; const f = this.farmsteads(Math.floor(v.x / 3000), Math.floor(v.y / 3000))[0]; if (f) { add('🚜 Farmstead', f.x, f.y, 15.3); break; } }
    return (this._show = out);
  }
}
