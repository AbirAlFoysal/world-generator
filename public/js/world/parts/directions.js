// Directions: fastest route over the real road / rail / ferry network.
// Mixed into World (see ../World.js): `this` is the World instance.

import { RHeap } from '../util/heap.js';

export class DirectionsMixin {
  // -------------------------------------------------------- directions: fastest route over the real network
  // car: every road (split where side roads join), car ferries, and short drives across town between road ends;
  // train: the railway lines, with a short stop at every station passed through
  routeGraph(mode) {
    this._rg = this._rg || {};
    if (this._rg[mode]) return this._rg[mode];
    const adj = new Map(), nodes = new Map();
    const key = o => (o.pop !== undefined && o.cells !== undefined ? 'c' : typeof o.id === 'string' ? '' : 'p') + o.id;
    const node = o => { const k = key(o); if (!nodes.has(k)) nodes.set(k, { k, x: o.x, y: o.y, name: o.name, city: o.pop !== undefined && o.cells !== undefined ? o : null }); return k; };
    const edge = (u, v, e) => { for (const [a, b, dir] of [[u, v, 1], [v, u, -1]]) { if (!adj.has(a)) adj.set(a, []); adj.get(a).push(Object.assign({ to: b, dir }, e)); } };
    const arcLen = P => { const L = [0]; for (let k = 2; k < P.length; k += 2) L.push(L[L.length - 1] + Math.hypot(P[k] - P[k - 2], P[k + 1] - P[k - 1])); return L; };
    const project = (P, AL, x, y) => {
      let best = 1e18, at = 0;
      for (let k = 0; k + 3 < P.length; k += 2) {
        const ax = P[k], ay = P[k + 1], vx = P[k + 2] - ax, vy = P[k + 3] - ay, L2 = vx * vx + vy * vy;
        const u = L2 ? Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / L2)) : 0, d = Math.hypot(x - ax - vx * u, y - ay - vy * u);
        if (d < best) { best = d; at = AL[k / 2] + u * Math.sqrt(L2); }
      }
      return at;
    };
    // where two lines cross: an interchange / junction (unless one runs in a tunnel there, or a motorway bridges a minor road)
    const crossings = (lines, joinable) => {
      const B = new Map(), CS = 2000, out = [];
      lines.forEach((ln, li) => { const P = ln.P; for (let k = 0; k + 3 < P.length; k += 2) {
        if (ln.T && ln.T[k / 2] && ln.T[k / 2 + 1]) continue;
        const i0 = Math.floor(Math.min(P[k], P[k + 2]) / CS), i1 = Math.floor(Math.max(P[k], P[k + 2]) / CS), j0 = Math.floor(Math.min(P[k + 1], P[k + 3]) / CS), j1 = Math.floor(Math.max(P[k + 1], P[k + 3]) / CS);
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const key = i + j * 8192; let b = B.get(key); if (!b) B.set(key, b = []); b.push(li, k); }
      } });
      const seen = new Set();
      for (const [key, b] of B) for (let p1 = 0; p1 < b.length; p1 += 2) for (let p2 = p1 + 2; p2 < b.length; p2 += 2) {
        const la = b[p1], lb = b[p2]; if (la === lb || !joinable(lines[la], lines[lb])) continue;
        const A = lines[la].P, Bp = lines[lb].P, ka = b[p1 + 1], kb = b[p2 + 1];
        const ax = A[ka], ay = A[ka + 1], rx = A[ka + 2] - ax, ry = A[ka + 3] - ay, bx = Bp[kb], by = Bp[kb + 1], sx = Bp[kb + 2] - bx, sy = Bp[kb + 3] - by;
        const den = rx * sy - ry * sx; if (Math.abs(den) < 1e-9) continue;
        const t = ((bx - ax) * sy - (by - ay) * sx) / den, u = ((bx - ax) * ry - (by - ay) * rx) / den;
        if (t < 0 || t > 1 || u < 0 || u > 1) continue;
        const x = ax + rx * t, y = ay + ry * t, sk = la + ':' + lb + ':' + Math.round(x / 50) + ':' + Math.round(y / 50);
        // the crossing has to be in this bucket (segments are listed in every bucket they touch)
        if (Math.floor(x / CS) + Math.floor(y / CS) * 8192 !== key || seen.has(sk)) continue;
        seen.add(sk);
        out.push({ la, lb, x, y, sa: lines[la].AL[ka / 2] + t * Math.hypot(rx, ry), sb: lines[lb].AL[kb / 2] + u * Math.hypot(sx, sy) });
      }
      return out;
    };
    if (mode === 'car') {
      const SPD = [110, 80, 60, 30];                     // km/h by road class
      const att = new Map();                              // junctions sitting on a road
      for (const r of this.roads) for (const o of [r.a, r.b]) if (o.on && o.on.id !== r.id) { if (!att.has(o.on.id)) att.set(o.on.id, []); att.get(o.on.id).push({ o, s: null }); }
      const lines = this.roads.filter(r => r.cls <= 3).map(r => ({ r, P: r.trim, T: r.trimTun, AL: arcLen(r.trim) }));
      // interchanges where roads cross out in the country (in towns the street grid already joins them)
      let xn = 0;
      for (const X of crossings(lines, (p1, p2) => !((p1.r.cls === 0 && p2.r.cls >= 2) || (p2.r.cls === 0 && p1.r.cls >= 2)))) {
        if (this.cityAt(X.x, X.y)) continue;
        const o = { id: 'x' + xn++, x: X.x, y: X.y, name: `junction ${lines[X.la].r.ref || ''}/${lines[X.lb].r.ref || ''}`.replace(/ \/|\/$/, '') };
        for (const [li, sv] of [[X.la, X.sa], [X.lb, X.sb]]) { const id = lines[li].r.id; if (!att.has(id)) att.set(id, []); att.get(id).push({ o, s: sv }); }
      }
      for (const ln of lines) {
        const r = ln.r, P = r.trim, AL = ln.AL, total = AL[AL.length - 1];
        const stops = [{ o: r.a, s: 0 }, ...(att.get(r.id) || []).map(q => ({ o: q.o, s: q.s === null ? project(P, AL, q.o.x, q.o.y) : q.s })), { o: r.b, s: total }].sort((p, q) => p.s - q.s);
        const kmh = SPD[r.cls] * (r.hairpins ? 0.7 : 1) * (r.lonely ? 0.9 : 1) * (r.scenic ? 0.8 : 1);   // a scenic road is the slow, twisty way
        for (let q = 0; q + 1 < stops.length; q++) {
          const L = Math.max(0, stops[q + 1].s - stops[q].s);
          edge(node(stops[q].o), node(stops[q + 1].o), { kind: 'road', r, s0: stops[q].s, s1: stops[q + 1].s, len: L, time: L / 1000 / kmh * 60 });
        }
      }
      for (const f of this.ferries || []) edge(node(f.a), node(f.b), { kind: 'ferry', f, len: f.len, time: 45 + f.len / 1000 / 35 * 60 });
      // road ends inside or just outside a town are joined through its streets
      for (const [k, n] of nodes) {
        if (n.city) continue;
        const c = this.cityAt(n.x, n.y) || this.citiesInRect(n.x - 20000, n.y - 20000, n.x + 20000, n.y + 20000).find(c2 => Math.hypot(c2.x - n.x, c2.y - n.y) < c2.R * 1.3);
        if (!c) continue;
        const L = Math.hypot(c.x - n.x, c.y - n.y) * 1.3;
        edge(node(c), k, { kind: 'town', c, len: L, time: L / 1000 / 30 * 60 });
      }
    } else {
      const lines = this.rails.map(rl => ({ rl, P: rl.p, T: null, AL: arcLen(rl.p) })), att = new Map();
      const put = (li, o, sv) => { if (!att.has(li)) att.set(li, []); att.get(li).push({ o, s: sv }); };
      // a line that runs past a town's station calls there
      const rc = this.cities.filter(c => c.rail && c.station);
      lines.forEach((ln, li) => {
        const P = ln.P;
        for (const c of this.citiesInRect(ln.rl.x0 - 2000, ln.rl.y0 - 2000, ln.rl.x1 + 2000, ln.rl.y1 + 2000)) {
          if (!c.rail || !c.station || c === ln.rl.a || c === ln.rl.b) continue;
          const sv = project(P, ln.AL, c.station[0], c.station[1]);
          let k = 0; while (k < ln.AL.length - 2 && ln.AL[k + 1] < sv) k++;
          const u = (sv - ln.AL[k]) / (ln.AL[k + 1] - ln.AL[k] || 1), px = P[k * 2] + (P[k * 2 + 2] - P[k * 2]) * u, py = P[k * 2 + 1] + (P[k * 2 + 3] - P[k * 2 + 1]) * u;
          if (Math.hypot(px - c.station[0], py - c.station[1]) < 1500) put(li, c, sv);
        }
      });
      void rc;
      let xn = 0;
      const nearEnd = (ln, x, y) => Math.hypot(ln.rl.a.station[0] - x, ln.rl.a.station[1] - y) < 1500 || Math.hypot(ln.rl.b.station[0] - x, ln.rl.b.station[1] - y) < 1500;
      for (const X of crossings(lines, () => true)) {
        if (nearEnd(lines[X.la], X.x, X.y) || nearEnd(lines[X.lb], X.x, X.y)) continue;     // the station is the junction there
        const o = { id: 'j' + xn++, x: X.x, y: X.y, name: 'rail junction' };
        put(X.la, o, X.sa); put(X.lb, o, X.sb);
      }
      lines.forEach((ln, li) => {
        const rl = ln.rl, total = ln.AL[ln.AL.length - 1];
        const stops = [{ o: rl.a, s: 0 }, ...(att.get(li) || []), { o: rl.b, s: total }].sort((p, q) => p.s - q.s);
        for (let q = 0; q + 1 < stops.length; q++) {
          const L = Math.max(0, stops[q + 1].s - stops[q].s);
          edge(node(stops[q].o), node(stops[q + 1].o), { kind: 'rail', rl, s0: stops[q].s, s1: stops[q + 1].s, len: L, time: (stops[q + 1].o.pop !== undefined ? 3 : 0) + L / 1000 / (rl.hs ? 250 : 120) * 60 });
        }
      });
    }
    return (this._rg[mode] = { adj, nodes, key });
  }
  route(from, to, mode = 'car') {
    const G = this.routeGraph(mode), s = G.key(from), t = G.key(to);
    if (!G.adj.has(s) || !G.adj.has(t)) return null;
    const dist = new Map([[s, 0]]), prev = new Map(), done = new Set(), H = new RHeap();
    H.push(s, 0);
    while (H.size) {
      const u = H.pop();
      if (done.has(u)) continue;
      done.add(u);
      if (u === t) break;
      for (const e of G.adj.get(u) || []) {
        const nd = dist.get(u) + e.time;
        if (nd < (dist.has(e.to) ? dist.get(e.to) : Infinity)) { dist.set(e.to, nd); prev.set(e.to, [u, e]); H.push(e.to, nd); }
      }
    }
    if (!prev.has(t) && s !== t) return null;
    const steps = [];
    for (let v = t; v !== s;) { const [u, e] = prev.get(v); steps.push({ from: G.nodes.get(u), to: G.nodes.get(v), e }); v = u; }
    steps.reverse();
    // geometry of every step, in travel order
    const slice = (P, s0, s1) => {
      const out = [], AL = [0];
      for (let k = 2; k < P.length; k += 2) AL.push(AL[AL.length - 1] + Math.hypot(P[k] - P[k - 2], P[k + 1] - P[k - 1]));
      const at = sv => { let k = 0; while (k < AL.length - 2 && AL[k + 1] < sv) k++; const L = AL[k + 1] - AL[k] || 1, u = Math.max(0, Math.min(1, (sv - AL[k]) / L)); return [P[k * 2] + (P[k * 2 + 2] - P[k * 2]) * u, P[k * 2 + 1] + (P[k * 2 + 3] - P[k * 2 + 1]) * u, k]; };
      const a = at(s0), b = at(s1);
      out.push(a[0], a[1]); for (let k = a[2] + 1; k <= b[2]; k++) out.push(P[k * 2], P[k * 2 + 1]); out.push(b[0], b[1]);
      return out;
    };
    const rev = P => { const o = []; for (let k = P.length - 2; k >= 0; k -= 2) o.push(P[k], P[k + 1]); return o; };
    const legs = [];
    for (const st of steps) {
      const e = st.e;
      let poly, name, kind = e.kind, tunnels = 0;
      if (kind === 'road') {
        poly = slice(e.r.trim, e.s0, e.s1); if (e.dir < 0) poly = rev(poly);
        const T = e.r.trimTun; for (let k = 1; k < T.length; k++) if (T[k] && !T[k - 1]) tunnels++;
        name = e.r.ref || e.r.name || (e.r.access ? 'access road to ' + e.r.access : ['motorway', 'main road', 'road', 'track'][e.r.cls]);
      } else if (kind === 'ferry') { poly = Array.from(e.f.p); if (e.f.a !== st.from.city) poly = rev(poly); name = e.f.name; }
      else if (kind === 'rail') { poly = slice(e.rl.p, e.s0, e.s1); if (e.dir < 0) poly = rev(poly); name = e.rl.name; }
      else { poly = [st.from.x, st.from.y, st.to.x, st.to.y]; name = 'through ' + e.c.name; }
      const last = legs[legs.length - 1];
      // consecutive pieces of the same road are one instruction
      if (last && kind === 'road' && last.kind === 'road' && last.r === e.r) { last.len += e.len; last.time += e.time; last.poly.push(...poly.slice(2)); last.to = st.to; continue; }
      // one train ride: through junctions (the train switches lines there) and past stations on the same line
      if (last && kind === 'rail' && last.kind === 'rail' && (!st.from.city || last.rl === e.rl)) {
        last.len += e.len; last.time += e.time; last.poly.push(...poly.slice(2)); last.to = st.to;
        if (st.from.city) last.via = (last.via || []).concat(st.from.name);
        if (!last.lines.includes(e.rl)) last.lines.push(e.rl);
        last.hs = last.hs || e.rl.hs; continue;
      }
      legs.push({ kind, name, r: e.r, rl: e.rl, lines: e.rl ? [e.rl] : null, hs: e.rl ? e.rl.hs : false, cls: e.r ? e.r.cls : null, hairpins: e.r ? e.r.hairpins : 0, tunnels, len: e.len, time: e.time, from: st.from, to: st.to, poly });
    }
    const len = legs.reduce((a, l) => a + l.len, 0), time = legs.reduce((a, l) => a + l.time, 0);
    return { mode, from, to, legs, len, time };
  }
}
