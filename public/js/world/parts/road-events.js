// Where things happen on the roads: works, checks, tolls, crashes, fairs ... (what they are and how often: ../catalog/road-events.js).
// Mixed into World (see ../World.js): `this` is the World instance. Every road between towns is cut into pieces of SLOT metres, every
// street of a town is one piece; each piece has at most one event, drawn from the rates of its kind of road, the climate, the land
// and the country. Nothing here changes a road: events are laid over the finished network and found lazily.
//
// An event: { key, name, group, x, y, ux, uy (the way the traffic beside it drives), s0, s1 (metres before and after x, y), half, rows (for a card),
// rarity, props: [[id, x, y, ux, uy, scale, hash]], town } — props are the same as everywhere (./props.js)

import { CL } from '../catalog/landcover.js';
import { PROPS } from '../catalog/props.js';
import { ROAD_EVENTS, countryLanes, describeEvent, eventLength, layEvent, layPlaza, plazaHalf, rarity, streetLanes } from '../catalog/road-events.js';
import { hash3, rng } from '../util/hash.js';

const SLOT = 1000, EH = 5200, PLAZA = 70;
const FARMS = new Set([CL.FARM, CL.GRASS, CL.SAVANNA].filter(v => v !== undefined)), WOODS = new Set([CL.FOREST, CL.JUNGLE, CL.TAIGA].filter(v => v !== undefined));
const GROUND = /river|steep|forest|farm|desert/;      // must stay where the land is so
const code = s => { let k = 7; for (let i = 0; i < s.length; i++) k = k * 31 + s.charCodeAt(i) | 0; return k; };
const TOP = [0, 1, 2, 3, 4, 5].map(c => ROAD_EVENTS.reduce((t, e) => t + e.rates[c], 0));
const drawn = (R, L, w) => { let t = 0; for (const q of L) t += w(q); let x = R() * t; for (const q of L) { x -= w(q); if (x <= 0 && w(q) > 0) return q; } return null; };

export class RoadEventsMixin {
  // how the roads of a country are kept: money 0–1, strict 0–1 (checkpoints), like(key): how much more or less than elsewhere
  roadCare(country) {
    const C = this._care || (this._care = new Map()); let o = C.get(country); if (o) return o;
    const h = k => hash3(k, country, this.S + 0xe70) / 4294967296;
    o = { money: h(1), strict: h(2), like: key => Math.exp((h(code(key)) - 0.5) * 1.6) }; C.set(country, o); return o;
  }
  // does the condition hold? P = what is known of the place, filled in when it is asked for
  _eventNeeds(E, P) { for (const w of E.needs) if (w[0] === '!' ? P.is(w.slice(1)) : !P.is(w)) return false; return true; }
  _eventPlace(x, y, country, road) {
    const care = this.roadCare(country), memo = {}, T = this.temp(x, y, 0.05), M = this.moist(x, y);
    const ask = {
      hot: () => T > 0.7, warm: () => T > 0.52, mild: () => T > 0.25 && T < 0.8, cool: () => T < 0.5, cold: () => T < 0.24, dry: () => M < -0.03, wet: () => M > -0.08,
      rich: () => care.money > 0.4, poor: () => care.money < 0.5, strict: () => care.strict > 0.72,
      near: () => road.town || this.citiesInRect(x - 15000, y - 15000, x + 15000, y + 15000).length > 0, far: () => !road.town && !this.citiesInRect(x - 30000, y - 30000, x + 30000, y + 30000).length,
      remote: () => !road.town && !this.citiesInRect(x - 5000, y - 5000, x + 5000, y + 5000).length,
      steep: () => { const h = (a, b) => this.elev(x + a, y + b, 12) * EH; return Math.max(Math.abs(h(40, 0) - h(-40, 0)), Math.abs(h(0, 40) - h(0, -40))) / 80 > 0.16; },
      river: () => this.riverDist(x, y) < (road.town ? 160 : 260), farm: () => FARMS.has(this.landClass(x, y)), forest: () => WOODS.has(this.landClass(x, y)), desert: () => this.landClass(x, y) === CL.DESERT,
      divided: () => road.S.divided, undivided: () => !road.S.divided, tolled: () => road.tolled,
    };
    return { care, is: w => w in memo ? memo[w] : (memo[w] = ask[w]()) };
  }
  // which event a piece of road has: h = its hash, km = its length, or null
  _drawEvent(x, y, country, road, h, km) {
    const cls = road.S.cls, u = (h >>> 0) / 4294967296 * 1000 / km; if (u > TOP[cls] * 3) return null;      // most pieces have none: no need to look at the place
    const P = this._eventPlace(x, y, country, road); let t = 0;
    for (const E of ROAD_EVENTS) { if (!E.rates[cls] || !this._eventNeeds(E, P)) continue; t += E.rates[cls] * P.care.like(E.key); if (u < t) return E; }
    return null;
  }
  // a variant laid out on road S with `room` metres, or null: { V, L, W }
  _layDrawn(E, S, room, R) {
    const left = E.variants.slice();
    while (left.length) {
      const V = drawn(R, left, v => v.w), r = R(); for (const q of [r, 0]) { const W = eventLength(V, S.cls, q), L = layEvent(E, V, S, W, R, PROPS); if (L && L.s1 - L.s0 <= room) return { V, L, W }; }
      left.splice(left.indexOf(V), 1);
    }
    return null;
  }
  // the props of a layout, in the world: at(s, x) = [x, y, ux, uy] on the road
  _eventProps(L, at, seed) {
    return L.map(([it, s, x, a, look]) => { const p = at(s, x), c = Math.cos(a), n = Math.sin(a), nx = -p[3], ny = p[2]; return [it.id, p[0], p[1], p[2] * c + nx * n, p[3] * c + ny * n, 1, look === undefined ? hash3(Math.round(p[0] * 10), Math.round(p[1] * 10), seed + it.id) : look]; });
  }
  _makeEvent(E, { V, L, W }, at, S, seed, town) {
    const mid = at((L.s0 + L.s1) / 2, 0), o = at(0, S.mid);
    return { key: E.key, name: E.label, variant: V.name, group: E.group, x: o[0], y: o[1], ux: o[2], uy: o[3], mx: mid[0], my: mid[1], s0: L.s0, s1: L.s1, half: S.end, mid: -S.mid, rows: describeEvent(E, V, L), rarity: rarity(E, V), closed: L.closed, W, off: S.mid, lanes: L.lanes, free: L.free, town, props: this._eventProps(L.props, at, seed) };
  }

  // ---------------------------------------------------------------- between towns
  // the length of a road up to each of its points
  _roadMetres(r) { const C = this._roadM || (this._roadM = new WeakMap()); let A = C.get(r); if (A) return A; const P = r.trim || r.pts; A = new Float64Array(P.length / 2); for (let k = 1; k < A.length; k++) A[k] = A[k - 1] + Math.hypot(P[k * 2] - P[k * 2 - 2], P[k * 2 + 1] - P[k * 2 - 1]); C.set(r, A); return A; }
  // the point m metres along a road: [x, y, ux, uy, piece]
  _roadPoint(r, m) {
    const P = r.trim || r.pts, A = this._roadMetres(r); let a = 0, b = A.length - 2; while (a < b) { const c = (a + b + 1) >> 1; if (A[c] <= m) a = c; else b = c - 1; }
    const l = A[a + 1] - A[a] || 1, f = (m - A[a]) / l, ux = (P[a * 2 + 2] - P[a * 2]) / l, uy = (P[a * 2 + 3] - P[a * 2 + 1]) / l; return [P[a * 2] + (P[a * 2 + 2] - P[a * 2]) * f, P[a * 2 + 1] + (P[a * 2 + 3] - P[a * 2 + 1]) * f, ux, uy, a];
  }
  roadSlots(r) { const A = this._roadMetres(r); return r.cls > 3 ? 0 : Math.floor(A[A.length - 1] / SLOT); }
  roadTolled(r) { const P = r.pts; return r.cls < 3 && !r.scenic && !r.access && hash3(Math.round(P[0]), Math.round(P[1]), this.S + 0xe71) / 4294967296 < 0.15 + 0.4 * this.roadCare(Math.max(0, this.countryAt(P[0], P[1]))).money; }
  // the event on piece n of road r, or null
  roadEvent(r, n) {
    const C = this._roadEv || (this._roadEv = new WeakMap()); let M = C.get(r); if (!M) C.set(r, M = new Map()); if (M.has(n)) return M.get(n);
    const o = this._roadEvent(r, n); M.set(n, o); return o;
  }
  _roadEvent(r, n) {
    const P = r.pts, id = hash3(Math.round(P[0]), Math.round(P[1]), Math.round(P[P.length - 2])), seed = hash3(n, id, this.S + 0xe72), u = hash3(n, id, this.S + 0xe73);
    if ((u >>> 0) / 4294967296 * 1000 / (SLOT / 1000) > TOP[r.cls] * 3) return null;
    const S = countryLanes(this.roadSection(r), r.cls), m = (n + 0.5) * SLOT, p = this._roadPoint(r, m); if (this.elev(p[0], p[1], 12) <= 0.0006) return null;
    const E = this._drawEvent(p[0], p[1], Math.max(0, this.countryAt(p[0], p[1])), { S, town: false, tolled: this.roadTolled(r) }, u, SLOT / 1000); if (!E) return null;
    const R = rng(seed), sd = R() < 0.5 ? 1 : -1, d = this._layDrawn(E, S, SLOT - 20, R); if (!d) return null;
    const { L } = d, slack = Math.min((SLOT - 20 - (L.s1 - L.s0)) / 2, E.needs.some(q => GROUND.test(q)) ? 60 : 1e9), c = m + (R() * 2 - 1) * slack, z = c - sd * (L.s0 + L.s1) / 2;      // z: where on the road s = 0 lies
    const at = (s, x) => { const q = this._roadPoint(r, z + s * sd), ux = q[2] * sd, uy = q[3] * sd; return [q[0] - uy * x, q[1] + ux * x, ux, uy]; };
    if (this.roadTurnsBetween(r, c - (L.s1 - L.s0) / 2 - 20, c + (L.s1 - L.s0) / 2 + 20).length || !this._roadFree(r, at, L, S, E)) return null;
    return this._makeEvent(E, d, at, S, seed, false);
  }
  // is that piece of road open country: no town, tunnel, bridge, junction, railway or settlement?
  _roadFree(r, at, L, S, E) {
    const T = r.trimTun, wet = E.needs.includes('river') ? -1 : S.end + 4, q = [0, 0.25, 0.5, 0.75, 1].map(f => at(L.s0 + (L.s1 - L.s0) * f, 0)), x0 = Math.min(...q.map(p => p[0])) - 60, y0 = Math.min(...q.map(p => p[1])) - 60, x1 = Math.max(...q.map(p => p[0])) + 60, y1 = Math.max(...q.map(p => p[1])) + 60;
    const n = Math.max(4, Math.ceil((L.s1 - L.s0) / 25)), pts = Array.from({ length: n + 1 }, (_, k) => at(L.s0 + (L.s1 - L.s0) * k / n, 0)), cities = this.citiesInRect(x0, y0, x1, y1);
    for (const p of pts) { if (this.elev(p[0], p[1], 12) <= 0.0006 || (cities.length && this.inCity(p[0], p[1], cities)) || this.riverDist(p[0], p[1]) < wet || this.railDist(p[0], p[1]) < S.end + 6) return false; }
    if (T && T.some(Boolean)) { const P = r.trim; for (let k = 0; k < T.length; k++) if (T[k] && P[k * 2] > x0 - 100 && P[k * 2] < x1 + 100 && P[k * 2 + 1] > y0 - 100 && P[k * 2 + 1] < y1 + 100) return false; }
    for (const o of this.roadsInRect(x0, y0, x1, y1)) if (o !== r) { const P = o.trim || o.pts, w = this.roadHalf(o) + S.end + 6; for (let k = 0; k + 3 < P.length; k += 2) { if (Math.max(P[k], P[k + 2]) < x0 || Math.min(P[k], P[k + 2]) > x1 || Math.max(P[k + 1], P[k + 3]) < y0 || Math.min(P[k + 1], P[k + 3]) > y1) continue; const dx = P[k + 2] - P[k], dy = P[k + 3] - P[k + 1], l = dx * dx + dy * dy || 1; for (const p of pts) { const f = Math.max(0, Math.min(1, ((p[0] - P[k]) * dx + (p[1] - P[k + 1]) * dy) / l)); if (Math.hypot(p[0] - P[k] - dx * f, p[1] - P[k + 1] - dy * f) < w) return false; } } }
    for (const p of this.placesInRect(x0 - 1500, y0 - 1500, x1 + 1500, y1 + 1500)) if (!/^(reserve|grounds|pass)$/.test(p.type)) { const d = Math.min(...pts.map(a => Math.hypot(a[0] - p.x, a[1] - p.y))); if (d < 60 + (p.type === 'toll' ? 200 : p.type === 'village' ? p.n * 5 + 60 : /^(rest|hl|fishing|resort)$/.test(p.type) ? 160 : 60)) return false; }
    return true;
  }
  plazaHalf(sec) { return plazaHalf(sec); }
  // the booths of a motorway toll plaza (a place of type toll): props, or none
  plazaEvent(p) {
    const C = this._plaza || (this._plaza = new WeakMap()); if (C.has(p)) return C.get(p);
    let best = null, bd = 40; for (const r of this.roadsInRect(p.x - 40, p.y - 40, p.x + 40, p.y + 40)) if (r.cls === 0) { const P = r.trim || r.pts, A = this._roadMetres(r); for (let k = 0; k + 3 < P.length; k += 2) { const dx = P[k + 2] - P[k], dy = P[k + 3] - P[k + 1], l = dx * dx + dy * dy || 1, f = Math.max(0, Math.min(1, ((p.x - P[k]) * dx + (p.y - P[k + 1]) * dy) / l)), d = Math.hypot(P[k] + dx * f - p.x, P[k + 1] + dy * f - p.y); if (d < bd) { bd = d; best = [r, A[k / 2] + Math.sqrt(l) * f]; } } }
    let o = null; if (best) {
      const [r, m] = best, sec = this.roadSection(r), seed = hash3(Math.round(p.x), Math.round(p.y), this.S + 0xe74), end = this._roadMetres(r)[this._roadMetres(r).length - 1];
      if (m > PLAZA * 2 && m < end - PLAZA * 2) { const at = (s, x) => { const q = this._roadPoint(r, m + s); return [q[0] - q[3] * x, q[1] + q[2] * x, q[2], q[3]]; }; o = { road: r, m, sec, at, props: this._eventProps(layPlaza(sec, rng(seed), PROPS), at, seed) }; }
    }
    C.set(p, o); return o;
  }
  // the events of the country roads in a rectangle
  roadEventsInRect(x0, y0, x1, y1) {
    const out = [];
    for (const r of this.roadsInRect(x0 - 500, y0 - 500, x1 + 500, y1 + 500)) {
      if (r.cls > 3) continue; const P = r.trim || r.pts, A = this._roadMetres(r), N = this.roadSlots(r); let last = -1;
      for (let k = 0; k + 3 < P.length; k += 2) {
        if (Math.max(P[k], P[k + 2]) < x0 - 500 || Math.min(P[k], P[k + 2]) > x1 + 500 || Math.max(P[k + 1], P[k + 3]) < y0 - 500 || Math.min(P[k + 1], P[k + 3]) > y1 + 500) continue;
        for (let n = Math.max(last + 1, Math.floor(A[k / 2] / SLOT)); n < N && n * SLOT <= A[k / 2 + 1]; n++) { last = n; const e = this.roadEvent(r, n); if (e && Math.abs(e.mx - (x0 + x1) / 2) < (x1 - x0) / 2 + (e.s1 - e.s0) / 2 && Math.abs(e.my - (y0 + y1) / 2) < (y1 - y0) / 2 + (e.s1 - e.s0) / 2) out.push(e); }
      }
    }
    return out;
  }
  // everything events put into a rectangle (the booths of toll plazas too)
  eventPropsInRect(x0, y0, x1, y1) {
    const out = [], add = L => { for (const q of L) if (q[1] >= x0 && q[1] < x1 && q[2] >= y0 && q[2] < y1) out.push(q); };
    for (const e of this.roadEventsInRect(x0, y0, x1, y1)) add(e.props);
    for (const p of this.placesInRect(x0 - 100, y0 - 100, x1 + 100, y1 + 100)) if (p.type === 'toll') { const e = this.plazaEvent(p); if (e) add(e.props); }
    return out;
  }

  // ---------------------------------------------------------------- in towns
  // the events in the streets of a city cell
  streetEvents(c, cl) {
    const C = this._streetEv || (this._streetEv = new WeakMap()); if (C.has(cl)) return C.get(cl);
    const out = []; C.set(cl, out); if (!this.blocks(c, cl).length) return out;
    for (const g of this.streetRuns(c, cl).runs) {
      if (g.sec.steps || !g.side.length || g.L < 26) continue;
      const mid = g.parts[g.parts.length >> 1], x = (mid.a[0] + mid.b[0]) / 2, y = (mid.a[1] + mid.b[1]) / 2, u = hash3(Math.round(x * 4), Math.round(y * 4), this.S + 0xe75), S = streetLanes(g.sec, g.side, g.main);
      const E = this._drawEvent(x, y, c.country, { S, town: true, tolled: false }, u, g.L / 1000 * (g.sec.B.length ? 0.5 : 1)); if (!E) continue;      // two kerbs share a street
      const seed = hash3(u, 5, this.S + 0xe76), R = rng(seed), d = this._layDrawn(E, S, g.L - 8, R); if (!d) continue;
      const { L } = d, P = g.parts, fwd = P[0].ox * P[0].uy - P[0].oy * P[0].ux > 0, sd = fwd ? 1 : -1, slack = (g.L - 8 - (L.s1 - L.s0)) / 2, z = g.L / 2 + (R() * 2 - 1) * slack - sd * (L.s0 + L.s1) / 2;
      const at = (s, off) => { const m = z + s * sd; let k = P.length - 1; while (k > 0 && g.from[k] > m) k--; const l = P[k], t = m - g.from[k], e = l.kerb + S.end - off; return [l.a[0] + l.ux * t + l.ox * e, l.a[1] + l.uy * t + l.oy * e, l.ux * sd, l.uy * sd]; };
      const ends = [L.s0, (L.s0 + L.s1) / 2, L.s1].map(s => at(s, 0));
      if (ends.some(p => this.elev(p[0], p[1], 12) <= 0.0008 || (cl.nearRiver && this.riverDist(p[0], p[1]) < S.end + 4) || (cl.nearRail && this.railDist(p[0], p[1]) < S.end + 6))) continue;
      const e = this._makeEvent(E, d, at, S, seed, true); if (out.some(o => Math.hypot(o.mx - e.mx, o.my - e.my) < (o.s1 - o.s0 + e.s1 - e.s0) / 2 + 6)) continue;
      e.kerb = S.end; e.run = g; out.push(e);
    }
    return out;
  }
}
