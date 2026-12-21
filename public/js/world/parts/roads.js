// Intercity road network: construction, grouping, indexing, queries.
// Mixed into World (see ../World.js): `this` is the World instance.

import { ROAD_BUCKET } from '../config.js';
import { hash3 } from '../util/hash.js';
import { RHeap } from '../util/heap.js';
import { noise2 } from '../util/noise.js';

export class RoadsMixin {
  // -------------------------------------------------------- roads
  // where a road coming from outside first meets the town's street grid: snapped to an arterial crossing
  roadEntry(c, P, rev) {
    const n = P.length / 2, q = [0, 0];
    const X = k => P[(rev ? n - 1 - k : k) * 2], Y = k => P[(rev ? n - 1 - k : k) * 2 + 1];
    let kOut = 1;
    while (kOut < n - 1 && Math.hypot(X(kOut) - c.x, Y(kOut) - c.y) < c.R * 1.5) kOut++;
    for (let k = kOut; k >= 1; k--) {
      const ax = X(k), ay = Y(k), bx = X(k - 1), by = Y(k - 1);
      const m = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 90));
      for (let s = 0; s <= m; s++) {
        const x = ax + (bx - ax) * s / m, y = ay + (by - ay) * s / m;
        this.toLocal(c, x, y, q);
        const i = Math.floor(q[0] / c.S), j = Math.floor(q[1] / c.S);
        if (!this.cell(c, i, j)) continue;
        const cx = (q[0] - i * c.S < c.S / 2 ? i : i + 1) * c.S, cy = (q[1] - j * c.S < c.S / 2 ? j : j + 1) * c.S;
        const w = this.toWorld(c, cx, cy, [0, 0]);
        return { k, x: w[0], y: w[1] };
      }
    }
    return { k: 1, x: X(0), y: Y(0) };
  }
  // cls: 0 motorway, 1 regional, 2 local, 3 unpaved track, 4 hiking trail
  // pre: a ready-made alignment { P, hp, tag } (scenic roads): used as it is, no tunnels, a road of its own beside any other
  addRoad(a, b, cls, force, alt, pre) {
    const S = this.S;
    const key = (a.id < b.id ? a.id + ':' + b.id : b.id + ':' + a.id) + (alt ? 'a' : '') + (pre ? pre.tag : '');
    if (this._roadSeen.has(key)) return null;
    this._roadSeen.add(key);
    const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
    if (len < 60) return null;
    let n, pts;
    if (pre) { pts = Float64Array.from(pre.P); n = pts.length / 2 - 1; this._hp = pre.hp || 0; } else {
    n = Math.max(2, Math.ceil(len / (cls >= 3 ? 400 : 2500)));
    const nxp = -dy / len, nyp = dx / len;
    const amp = cls >= 3 ? Math.min(len * 0.12, 1500) : Math.min(len * (alt ? 0.15 : 0.07), alt ? 11000 : 7000);
    const ns = hash3(a.id % 1e7, b.id % 1e7, S + (alt ? 8 : 7));
    const sg = alt ? -1 : 1;
    const off = new Float64Array(n + 1);
    for (let k = 0; k <= n; k++) off[k] = sg * noise2(k / n * len / 25000 + (alt ? 3.7 : 0), 0.5, ns) * amp * Math.sin(Math.PI * k / n) * 1.6;
    if (cls <= 2) {          // steer around high ground, lakes and bays, airports and plants
      let moved = false;
      const bad = (x, y) => { const e = this.elev(x, y, 9); return (e <= 0.004 ? 1.5 : e >= 0.24 ? e : 0) + (this._siteB && this.siteFast(x, y) ? 2 : 0); };
      for (let k = 1; k < n; k++) {
        const bx = a.x + dx * k / n, by = a.y + dy * k / n;
        const b0 = bad(bx + nxp * off[k], by + nyp * off[k]);
        if (b0 === 0) continue;
        let best = b0, bo = off[k];
        for (const o of [-6400, -3200, -1600, 1600, 3200, 6400]) {
          const oo = off[k] + o, c2 = bad(bx + nxp * oo, by + nyp * oo) + Math.abs(o) / 80000;
          if (c2 < best) { best = c2; bo = oo; }
        }
        if (bo !== off[k]) { off[k] = bo; moved = true; }
      }
      if (moved) { const o2 = Float64Array.from(off); for (let k = 1; k < n; k++) off[k] = (o2[k - 1] + 2 * o2[k] + o2[k + 1]) / 4; }
    }
    pts = new Float64Array((n + 1) * 2);
    for (let k = 0; k <= n; k++) { pts[k * 2] = a.x + dx * k / n + nxp * off[k]; pts[k * 2 + 1] = a.y + dy * k / n + nyp * off[k]; }
    // realism guard: re-route an alignment that is too steep, too long over water, crosses a site, runs over a town or
    // doubles an existing road; fast roads get proper curves
    const link = a.id >= 4e6 || b.id >= 4e6;
    const nk = `r${a.id}@${Math.round(a.x)},${Math.round(a.y)}|${b.id}@${Math.round(b.x)},${Math.round(b.y)}|${cls}${alt ? 'a' : ''}${force ? 'f' : ''}`;
    const cached = this._net ? this._net.get(nk) : undefined;
    if (cached !== undefined && this._siteB && cls <= 3 && !link) {
      this._netOut.set(nk, cached);
      if (cached === null) return null;
      pts = Float64Array.from(cached.P); n = pts.length / 2 - 1; this._hp = cached.hp;
    } else if (this._siteB && cls <= 3 && !link) {
      const id = this.roads.length, o = this.routeOpts(cls, a, b);
      const gr = this.routeGuard(pts, o, cls <= 2 ? Math.min(1200, Math.max(300, len / 40)) : 200, [800, 400, 120, 40][cls], id);
      let P2 = gr.P;
      if (!gr.moved && cls <= 1) P2 = this.routeShape(P2, 200, cls === 0 ? 800 : 400, Math.min(1200, Math.max(300, len / 40)));
      // mountain roads climb in hairpins rather than straight up the slope
      if (cls >= 1 && cls <= 3 && gr.chk.steepRaw > 0) {
        const sp = this.serpentine(P2, o.lim, [0, 600, 400, 250][cls]);
        if (sp.hp) { P2 = sp.P; this._hp = sp.hp; }
      }
      // an essential link that still breaks the rules is refused rather than drawn wrong (forced links excepted)
      if (!force && gr.chk.bad && (gr.chk.site > 0 || gr.chk.town > 1500 || gr.chk.maxWater > o.waterMax * 1.6)) { this._netOut.set(nk, null); this._hp = 0; return null; }
      // stored at float precision, used at the same precision, so a fresh build and a cached one are identical
      const F = Float32Array.from(P2);
      this._netOut.set(nk, { P: F, hp: this._hp || 0 });
      pts = Float64Array.from(F); n = pts.length / 2 - 1;
    }
    }
    const E = new Float32Array(n + 1);
    let run = 0, maxRun = 0;
    for (let k = 1; k < n; k++) {
      E[k] = this.elev(pts[k * 2], pts[k * 2 + 1], 9);
      if (E[k] <= 0) { run += Math.hypot(pts[k * 2] - pts[k * 2 - 2], pts[k * 2 + 1] - pts[k * 2 - 1]); maxRun = Math.max(maxRun, run); } else run = 0;
    }
    if (!force && maxRun > (cls >= 3 ? 300 : 5000)) return null;
    // short crossings of high ridges go through a tunnel; long climbs become a mountain pass.
    // main roads also tunnel where the hillside is too steep for their gradient limit
    const tun = new Uint8Array(n + 1);
    if (cls <= 2 && !pre) {
      const ra = (a.R || 0) * 1.4 + 3000, rb = (b.R || 0) * 1.4 + 3000, lim = [0.06, 0.08, 0.12][cls], steepAt = [];
      for (let k = 1; k < n; k++) {
        const x = pts[k * 2], y = pts[k * 2 + 1];
        if (Math.hypot(x - a.x, y - a.y) <= ra || Math.hypot(x - b.x, y - b.y) <= rb) continue;
        let st = false;
        if (cls <= 1 && E[k] > 0.02) {
          const tx = pts[k * 2 + 2] - pts[k * 2 - 2], ty = pts[k * 2 + 3] - pts[k * 2 - 1], tl = Math.hypot(tx, ty) || 1;
          st = Math.abs(this.elev(x + tx / tl * 500, y + ty / tl * 500, 8) - this.elev(x - tx / tl * 500, y - ty / tl * 500, 8)) * 5200 / 1000 > lim;
        }
        steepAt[k] = st;
        if (E[k] > 0.33 || st) tun[k] = 1;
      }
      const segLen = (k0, k1) => { let L = 0; for (let q = Math.max(1, k0); q <= k1; q++) L += Math.hypot(pts[q * 2] - pts[q * 2 - 2], pts[q * 2 + 1] - pts[q * 2 - 1]); return L; };
      for (let k = 1; k < n;) {
        if (!tun[k]) { k++; continue; }
        let e2 = k; while (e2 < n && tun[e2]) e2++;
        let steep = false; for (let q = k; q < e2; q++) if (steepAt[q]) steep = true;
        const climb = Math.max(...Array.from(E.subarray(k, e2))) - Math.min(E[k - 1] || 0, E[e2] || 0);
        const L = segLen(k - 1, e2);
        if (!steep && climb < 0.05) { for (let q = k; q < e2; q++) tun[q] = 0; k = e2; continue; }
        if (L > 9000) {                       // too long to bore: a mountain pass road instead
          let mk = k; for (let q = k; q < e2; q++) if (E[q] > E[mk]) mk = q;
          for (let q = k; q < e2; q++) tun[q] = 0;
          this._passes.push({ x: pts[mk * 2], y: pts[mk * 2 + 1], e: E[mk] });
        }
        k = e2;
      }
    }
    const ea = a.cells ? this.roadEntry(a, pts, false) : { k: 1, x: pts[0], y: pts[1] };
    const eb = b.cells ? this.roadEntry(b, pts, true) : { k: 1, x: pts[n * 2], y: pts[n * 2 + 1] };
    const tr = [ea.x, ea.y], tt = [0];
    for (let k = ea.k; k <= n - eb.k; k++) { tr.push(pts[k * 2], pts[k * 2 + 1]); tt.push(tun[k]); }
    tr.push(eb.x, eb.y); tt.push(0);
    let x0 = 1e30, y0 = 1e30, x1 = -1e30, y1 = -1e30;
    for (const A of [pts, tr]) for (let k = 0; k < A.length; k += 2) {
      x0 = Math.min(x0, A[k]); x1 = Math.max(x1, A[k]); y0 = Math.min(y0, A[k + 1]); y1 = Math.max(y1, A[k + 1]);
    }
    this._roadNum = this._roadNum || [0, 0, 0, 0, 0];
    const num = this._roadNum[cls]++;
    const ref = cls <= 2 ? (cls === 0 ? 'M' : cls === 1 ? 'R' : 'L') + (1 + num % 97 + cls * 100) : '';
    const e = { id: this.roads.length, a, b, cls, pts, tun, trim: new Float64Array(tr), trimTun: Uint8Array.from(tt), x0, y0, x1, y1, len, ref, alt: !!alt, hairpins: this._hp || 0 };
    this._hp = 0;
    this.roads.push(e);

    return e;
  }
  genRoads() {
    this.roads = []; this._roadSeen = new Set(); this._passes = [];
    this.guardSetup();
    for (const a of this.cities) {
      const near = this.citiesInRect(a.x - 110000, a.y - 110000, a.x + 110000, a.y + 110000)
        .filter(b => b !== a).map(b => [b, Math.hypot(b.x - a.x, b.y - a.y)])
        .filter(p => p[1] < 110000).sort((p, q) => p[1] - q[1]);
      const k = a.pop > 100000 ? 4 : a.pop > 20000 ? 3 : 2;
      for (let m = 0; m < Math.min(k, near.length); m++) {
        const b = near[m][0];
        const lo = Math.min(a.pop, b.pop), hi = Math.max(a.pop, b.pop);
        const cls = lo >= 80000 ? 0 : (lo >= 15000 || hi >= 150000) ? 1 : 2;
        this.addRoad(a, b, cls);
        // a second, older road between neighbouring towns (through the villages)
        if (m < 2 && lo >= 8000 && near[m][1] > 18000 && cls <= 1) this.addRoad(a, b, 2, false, true);
      }
    }
    const big = this.cities.filter(c => c.pop >= 120000);
    for (const a of big) {
      const near = big.filter(b => b !== a).map(b => [b, Math.hypot(b.x - a.x, b.y - a.y)])
        .filter(p => p[1] < 480000).sort((p, q) => p[1] - q[1]);
      for (let m = 0; m < Math.min(3, near.length); m++) this.addRoad(a, near[m][0], 0);
    }
    // link roads: each detached district is joined to the main city along the line of one of its arterials
    for (const c of this.cities) {
      if (!c.sat) continue;
      c.sat.forEach((s, k) => {
        const hz = Math.abs(Math.cos(s.a)) > Math.abs(Math.sin(s.a)), S2 = c.S;
        const fixed = Math.round((hz ? s.y : s.x) / S2) * S2, start = hz ? s.x : s.y, dir = -Math.sign(start) || -1;
        const exists = t => {
          const lx = hz ? t : fixed, ly = hz ? fixed : t;
          const i = Math.floor(lx / S2), j = Math.floor(ly / S2);
          return hz ? !!(this.cell(c, i, j) || this.cell(c, i, j - 1)) : !!(this.cell(c, i, j) || this.cell(c, i - 1, j));
        };
        let t = start, state = exists(t) ? 1 : 0, p1 = null, p2 = null;
        for (let q = 0; q < 400 && Math.abs(t) > S2 * 0.5; q++) {
          const nt = t + dir * S2 * 0.25, e = exists(nt);
          if (state === 1 && !e) { p1 = t; state = 2; }
          else if (state === 2 && e) { p2 = nt; break; }
          else if (state === 0 && e) state = 1;
          t = nt;
        }
        if (p1 === null || p2 === null || Math.abs(p2 - p1) < S2 * 0.6) return;
        const A = this.toWorld(c, hz ? p1 : fixed, hz ? fixed : p1, [0, 0]), B = this.toWorld(c, hz ? p2 : fixed, hz ? fixed : p2, [0, 0]);
        const rd = this.addRoad({ id: 4e6 + c.id * 8 + k, x: A[0], y: A[1], R: 0, name: s.name }, { id: 4.5e6 + c.id * 8 + k, x: B[0], y: B[1], R: 0, name: c.name + ' centre' }, 2, true);
        if (rd) { rd.link = s.name; s.road = rd.id; }
      });
      for (const c2 of [c]) c2.cells = new Map();
    }
    this.linkRoadGroups();
    {
      const cities = this.cities, idx = new Map(cities.map((c, i) => [c.id, i]));
      // roads are only ever appended: the adjacency grows with them instead of being rebuilt
      const adjCache = cities.map(() => []);
      let seen = 0;
      const edgesOf = () => {
        for (; seen < this.roads.length; seen++) { const r = this.roads[seen], i = idx.get(r.a.id), j = idx.get(r.b.id); if (i === undefined || j === undefined || r.a.pop === undefined || r.b.pop === undefined) continue; const L = r.len * 1.15; adjCache[i].push([j, L]); adjCache[j].push([i, L]); }
        return adjCache;
      };
      this.shortcutNetwork(edgesOf, cities, (a, b) => {
        const lo = Math.min(a.pop, b.pop), hi = Math.max(a.pop, b.pop);
        const rd = this.addRoad(a, b, lo >= 80000 ? 0 : (lo >= 15000 || hi >= 150000) ? 1 : 2);
        if (rd) rd.shortcut = true;
        return !!rd;
      }, { minPop: 12000, minD: 15000, maxD: 120000, ratio: 2.1, perTown: 1 });
    }
    // access roads end at the gate of airports, bases and power plants
    for (const s of this.sites) {
      const g = [s.x - (s.h / 2 + 40) * s.sa, s.y + (s.h / 2 + 40) * s.ca];
      s.gate = g;
      this.addRoad(s.city, { id: 1e6 + s.id, x: g[0], y: g[1], R: 0, name: s.name }, s.type === 'airport' ? 0 : 2, true);
    }
  }
  // connectivity guard: every town that can be reached over land is on one road network.
  // groups of towns left on their own get a road to the nearest town of another group (if land joins them)
  roadGroups() {
    const par = new Map(), f = x => { while (par.get(x) !== x) { const p = par.get(par.get(x)); par.set(x, p); x = p; } return x; };
    for (const c of this.cities) par.set(c.id, c.id);
    for (const rd of this.roads) if (par.has(rd.a.id) && par.has(rd.b.id) && rd.a.pop !== undefined && rd.b.pop !== undefined) par.set(f(rd.a.id), f(rd.b.id));
    const g = new Map();
    for (const c of this.cities) { const r = f(c.id); if (!g.has(r)) g.set(r, []); g.get(r).push(c); }
    return [...g.values()].sort((p, q) => q.length - p.length || q[0].id - p[0].id);
  }
  // efficiency guard: a network where getting to a town 60 km away means a 200 km detour is not one people would
  // have built. Where the shortest way between two nearby towns is more than ~2x the straight line, add a direct link
  // (it still has to pass the realism guard, so nothing is laid across open sea)
  shortcutNetwork(edgesOf, nodesList, addLink, o) {
    const ids = new Map(); nodesList.forEach((c, i) => ids.set(c.id, i));
    let added = 0;
    const dist = new Float64Array(nodesList.length).fill(Infinity), touched = [];
    for (const a of nodesList) {
      if (a.pop < o.minPop) continue;
      // the towns to check, then Dijkstra over the current network, only as far as the furthest of them needs
      const cand = [];
      let far = 0;
      for (const b of this.citiesInRect(a.x - o.maxD, a.y - o.maxD, a.x + o.maxD, a.y + o.maxD)) {
        if (b === a || b.pop < o.minPop || !ids.has(b.id)) continue;
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (d < o.minD || d > o.maxD) continue;
        cand.push([b, d]); far = Math.max(far, d);
      }
      if (!cand.length) continue;
      for (const k of touched) dist[k] = Infinity;
      touched.length = 0;
      const adj = edgesOf(), H = new RHeap(), src = ids.get(a.id), lim = far * o.ratio;
      dist[src] = 0; touched.push(src); H.push(src, 0);
      while (H.size) {
        const u = H.pop(); const du = dist[u];
        if (du > lim) break;
        const A = adj[u];
        if (A) for (let q = 0; q < A.length; q++) { const v = A[q][0], nd = du + A[q][1]; if (nd < dist[v]) { if (dist[v] === Infinity) touched.push(v); dist[v] = nd; H.push(v, nd); } }
      }
      const bad = [];
      for (const [b, d] of cand) {
        const g = dist[ids.get(b.id)];
        if (g / d > o.ratio) bad.push([g > lim ? 99 : g / d, b, d]);
      }
      bad.sort((p, q) => q[0] - p[0] || p[2] - q[2]);
      let n = 0;
      for (const [, b] of bad) { if (n >= o.perTown) break; if (addLink(a, b)) { n++; added++; } }
    }
    return added;
  }
  linkRoadGroups() {
    const tried = new Set();
    for (let pass = 0; pass < 6; pass++) {
      const groups = this.roadGroups();
      if (groups.length < 2) break;
      let joined = 0;
      const gid = new Map(); groups.forEach((G, i) => { for (const c of G) gid.set(c.id, i); });
      for (let gi = groups.length - 1; gi >= 1; gi--) {
        const G = groups[gi], cand = [];
        for (const a of G) for (const b of this.citiesInRect(a.x - 400000, a.y - 400000, a.x + 400000, a.y + 400000)) {
          if (gid.get(b.id) === gi) continue;
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d < 400000) cand.push([d, a, b]);
        }
        cand.sort((p, q) => p[0] - q[0]);
        let n = 0;
        for (const [d, a, b] of cand) {
          if (n >= 5) break;
          const key = a.id + ':' + b.id;
          if (tried.has(key)) continue;
          tried.add(key); n++;
          // a quick look: mostly water in between means they are on different islands (ferries serve those)
          let wet = 0; for (let t = 0.05; t < 1; t += 0.05) if (this.elev(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, 8) <= 0) wet++;
          if (wet > 8 && d > 20000) continue;
          const lo = Math.min(a.pop, b.pop), hi = Math.max(a.pop, b.pop);
          const rd = this.addRoad(a, b, lo >= 80000 ? 0 : (lo >= 15000 || hi >= 150000) ? 1 : 2);
          if (rd) { rd.linkGroup = true; joined++; break; }
        }
      }
      if (!joined) break;
    }
  }
  indexRoads() {
    this.roadBuckets = new Map();
    this.roads.forEach((e, idx) => {
      for (let j = Math.floor(e.y0 / ROAD_BUCKET); j <= Math.floor(e.y1 / ROAD_BUCKET); j++)
        for (let i = Math.floor(e.x0 / ROAD_BUCKET); i <= Math.floor(e.x1 / ROAD_BUCKET); i++) {
          const k = i + j * 4096;
          let b = this.roadBuckets.get(k);
          if (!b) this.roadBuckets.set(k, b = []);
          b.push(idx);
        }
    });
  }
  roadsInRect(x0, y0, x1, y1) {
    const set = new Set();
    for (let j = Math.floor(y0 / ROAD_BUCKET); j <= Math.floor(y1 / ROAD_BUCKET); j++)
      for (let i = Math.floor(x0 / ROAD_BUCKET); i <= Math.floor(x1 / ROAD_BUCKET); i++) {
        const b = this.roadBuckets.get(i + j * 4096);
        if (b) for (const idx of b) set.add(idx);
      }
    const out = [];
    for (const idx of set) {
      const e = this.roads[idx];
      if (e.x1 >= x0 && e.x0 <= x1 && e.y1 >= y0 && e.y0 <= y1) out.push(e);
    }
    return out;
  }
}
