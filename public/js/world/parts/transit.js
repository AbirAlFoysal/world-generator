// Train stops and timetabled services.
// Mixed into World (see ../World.js): `this` is the World instance.

import { hash3, rng } from '../util/hash.js';

export class TransitMixin {
  // -------------------------------------------------------- train stops & services
  genStops() {
    const stations = this.stations = [], byKey = new Map();
    const station = (key, make) => { let s = byKey.get(key); if (!s) { s = make(); s.id = stations.length; s.lines = []; stations.push(s); byKey.set(key, s); } return s; };
    const DIRS = ['East', 'South-East', 'South', 'South-West', 'West', 'North-West', 'North', 'North-East'];
    for (const rl of this.rails) {
      const P = rl.p, np = P.length / 2, cum = new Float64Array(np);
      for (let k = 1; k < np; k++) cum[k] = cum[k - 1] + Math.hypot(P[k * 2] - P[k * 2 - 2], P[k * 2 + 1] - P[k * 2 - 1]);
      rl.cum = cum;
      const near = (x, y) => { let bi = 0, bd = 1e18; for (let k = 0; k < np; k++) { const d = (P[k * 2] - x) ** 2 + (P[k * 2 + 1] - y) ** 2; if (d < bd) { bd = d; bi = k; } } return [bi, Math.sqrt(bd)]; };
      const stops = [];
      const central = c => station('c' + c.id, () => ({ name: `${c.name} Central`, x: c.station[0], y: c.station[1], kind: 'main', city: c }));
      stops.push({ st: central(rl.a), k: 0 }, { st: central(rl.b), k: np - 1 });
      // towns the line runs through get their own station
      for (const c of this.citiesInRect(rl.x0 - 30000, rl.y0 - 30000, rl.x1 + 30000, rl.y1 + 30000)) {
        if (c === rl.a || c === rl.b || c.pop < 2500) continue;
        const [k, d] = near(c.x, c.y);
        if (d > c.R * 0.85 + 300 || k < 5 || k > np - 6) continue;
        const x = P[k * 2], y = P[k * 2 + 1];
        if (c.station && Math.hypot(x - c.station[0], y - c.station[1]) < 1500) { stops.push({ st: central(c), k }); continue; }
        const dir = DIRS[(Math.round(Math.atan2(y - c.y, x - c.x) / (Math.PI / 4)) + 8) % 8];
        stops.push({ st: station(`t${c.id}:${Math.round(x / 1500)}:${Math.round(y / 1500)}`, () => ({ name: c.rail ? `${c.name} ${dir}` : `${c.name} Station`, x, y, kind: 'town', city: c })), k });
      }
      // village halts
      for (const v of this.placesInRect(rl.x0 - 600, rl.y0 - 600, rl.x1 + 600, rl.y1 + 600)) {
        if (v.type !== 'village') continue;
        const [k, d] = near(v.x, v.y);
        if (d > 550 || k < 10 || k > np - 11 || (rl.tun[k])) continue;
        stops.push({ st: station(`v${v.id}`, () => ({ name: `${v.name} Halt`, x: P[k * 2], y: P[k * 2 + 1], kind: 'halt', place: v })), k });
      }
      stops.sort((a, b) => a.k - b.k);
      const RANK = { main: 3, town: 2, halt: 1 }, out = [];
      for (const s of stops) {
        const last = out[out.length - 1];
        if (last && cum[s.k] - cum[last.k] < 2500) { if (RANK[s.st.kind] > RANK[last.st.kind] && out.length > 1) out[out.length - 1] = s; continue; }
        out.push(s);
      }
      if (out[out.length - 1].st !== stops[stops.length - 1].st) out.push(stops[stops.length - 1]);
      rl.stops = out.map(s => ({ st: s.st.id, km: cum[s.k] / 1000, k: s.k }));
      for (const s of rl.stops) stations[s.st].lines.push(rl.id);
    }
    this.genServices();
  }
  genServices() {
    const S = this.S, rails = this.rails, st = this.stations, adj = new Map(), svc = this.services = [];
    for (const rl of rails) for (const [u, v] of [[rl.a, rl.b], [rl.b, rl.a]]) { if (!adj.has(u.id)) adj.set(u.id, []); adj.get(u.id).push([v, rl]); }
    // stop list of a journey along a chain of lines
    const journey = (path) => {          // path: [city0, [city1, rl1], [city2, rl2] ...]
      const out = []; let base = 0;
      for (let q = 1; q < path.length; q++) {
        const [, rl] = path[q], fwd = rl.a === path[q - 1][0] || rl.a === path[q - 1];
        const list = fwd ? rl.stops : rl.stops.slice().reverse();
        for (const s of list) {
          const km = base + (fwd ? s.km : rl.len / 1000 - s.km);
          if (out.length && out[out.length - 1].st === s.st) continue;
          out.push({ st: s.st, km });
        }
        base += rl.len / 1000;
      }
      return out;
    };
    const timing = (stops, speed, dwellMain, dwellOther) => {
      let t = 0, prevKm = 0;
      for (let q = 0; q < stops.length; q++) {
        const s = stops[q]; t += (s.km - prevKm) / speed * 60; prevKm = s.km;
        s.t = Math.round(t); if (q && q < stops.length - 1) t += st[s.st].kind === 'main' ? dwellMain : dwellOther;
      }
      return stops;
    };
    const add = (type, path, stops, extra) => {
      const r = rng(hash3(svc.length, stops.length, S + 9191));
      const a = st[stops[0].st], b = st[stops[stops.length - 1].st];
      const num = { HSR: 1, EX: 50, IC: 100, RE: 300 }[type] + svc.filter(s => s.type === type).length;
      svc.push({ id: svc.length, type, num: `${type} ${num}`, from: a.name, to: b.name, stops, lines: [...new Set(path.slice(1).map(p => p[1].id))],
        headway: extra.headway, offset: Math.floor(r() * extra.headway), first: 5 * 60 + Math.floor(r() * 40), last: 23 * 60 + Math.floor(r() * 50), nonstop: stops.length === 2 && extra.nonstop });
    };
    // regional trains: every line, every stop
    for (const rl of rails) {
      const stops = rl.stops.map(s => ({ st: s.st, km: s.km }));
      add('RE', [rl.a, [rl.b, rl]], timing(stops, 75, 1, 1), { headway: rl.a.pop + rl.b.pop > 400000 ? 30 : 60 });
    }
    // shortest paths over the line network
    const paths = (src, maxHops) => {
      const dist = new Map([[src.id, 0]]), prev = new Map(), hops = new Map([[src.id, 0]]), todo = [src];
      while (todo.length) {
        todo.sort((a, b) => dist.get(a.id) - dist.get(b.id));
        const u = todo.shift();
        if (hops.get(u.id) >= maxHops) continue;
        for (const [v, rl] of adj.get(u.id) || []) {
          const d = dist.get(u.id) + rl.len;
          if (d < (dist.has(v.id) ? dist.get(v.id) : 1e18)) { dist.set(v.id, d); prev.set(v.id, [u, rl]); hops.set(v.id, hops.get(u.id) + 1); todo.push(v); }
        }
      }
      const pathTo = v => { const out = []; let cur = v; while (prev.has(cur.id)) { const [u, rl] = prev.get(cur.id); out.unshift([cur, rl]); cur = u; } out.unshift([src]); return out; };
      return { dist, pathTo };
    };
    const seen = new Set();
    const cities = [...new Set(rails.flatMap(r => [r.a, r.b]))].sort((a, b) => b.pop - a.pop);
    // intercity: major towns, skipping the small stops
    for (const a of cities.filter(c => c.pop >= 120000)) {
      const { dist, pathTo } = paths(a, 5);
      const dests = cities.filter(b => b !== a && b.pop >= 120000 && dist.has(b.id) && dist.get(b.id) > 60000).sort((x, y) => dist.get(y.id) - dist.get(x.id)).slice(0, 2);
      for (const b of dests) {
        const key = 'IC' + Math.min(a.id, b.id) + ':' + Math.max(a.id, b.id);
        if (seen.has(key)) continue; seen.add(key);
        const path = pathTo(b), all = journey(path);
        const stops = all.filter((s, q) => q === 0 || q === all.length - 1 || (st[s.st].city && st[s.st].city.pop >= (st[s.st].kind === 'main' ? 60000 : 150000)));
        add('IC', path, timing(stops, 135, 3, 2), { headway: 120 });
      }
    }
    // non-stop expresses / high-speed trains between the biggest cities
    for (const a of cities.filter(c => c.pop >= 700000)) {
      const { dist, pathTo } = paths(a, 3);
      for (const b of cities.filter(c => c !== a && c.pop >= 700000 && dist.has(c.id))) {
        const key = 'EX' + Math.min(a.id, b.id) + ':' + Math.max(a.id, b.id);
        if (seen.has(key)) continue; seen.add(key);
        const path = pathTo(b), hs = path.slice(1).every(p => p[1].hs), all = journey(path);
        add(hs ? 'HSR' : 'EX', path, timing([all[0], all[all.length - 1]], hs ? 260 : 160, 0, 0), { headway: hs ? 60 : 120, nonstop: true });
      }
    }
    for (const s of svc) for (const x of s.stops) { const o = st[x.st]; (o.services || (o.services = [])).push(s.id); }
  }
  stationsInRect(x0, y0, x1, y1) { return this.stations.filter(s => s.x >= x0 && s.x <= x1 && s.y >= y0 && s.y <= y1); }
}
