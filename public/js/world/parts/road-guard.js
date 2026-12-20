// Route guard: path finding that keeps roads and railways realistic (gradients, curves, tunnels).
// Mixed into World (see ../World.js): `this` is the World instance.

import { RHeap } from '../util/heap.js';
import { densifyLine, filletLine, simplifyLine } from '../util/lines.js';

export class RoadGuardMixin {
  // -------------------------------------------------------- route guard
  // every road and railway is checked against what real ones obey: gentle gradients (or a tunnel),
  // short bridges only, never across an airport / base / plant, around other towns rather than over their buildings,
  // no second road laid on top of an existing one, and curves a train (or fast traffic) can actually take
  guardSetup() {
    const SB = 20000, m = new Map();
    for (const st of this.sites) {
      for (let j = Math.floor((st.y - st.rad) / SB); j <= Math.floor((st.y + st.rad) / SB); j++)
        for (let i = Math.floor((st.x - st.rad) / SB); i <= Math.floor((st.x + st.rad) / SB); i++) {
          const k = i + j * 4096; let b = m.get(k); if (!b) m.set(k, b = []); b.push(st);
        }
    }
    this._siteB = m;
  }
  siteFast(x, y) {
    const b = this._siteB && this._siteB.get(Math.floor(x / 20000) + Math.floor(y / 20000) * 4096);
    if (!b) return null;
    for (const s of b) {
      if (s.type === 'wind') continue;          // turbines stand far apart: roads and lines run between them
      const dx = x - s.x, dy = y - s.y;
      if (dx * dx + dy * dy > s.rad * s.rad) continue;
      const u = dx * s.ca + dy * s.sa, v = -dx * s.sa + dy * s.ca;
      if (Math.abs(u) <= s.w / 2 + 60 && Math.abs(v) <= s.h / 2 + 60) return s;
    }
    return null;
  }
  // points on a line curving tighter than R
  tightCount(P, R) {
    let n = 0;
    for (let k = 2; k + 3 < P.length; k += 2) {
      const ax = P[k - 2], ay = P[k - 1], bx = P[k], by = P[k + 1], cx = P[k + 2], cy = P[k + 3];
      const cr = Math.abs((bx - ax) * (cy - ay) - (by - ay) * (cx - ax));
      if (cr > 1e-6 && Math.hypot(bx - ax, by - ay) * Math.hypot(cx - bx, cy - by) * Math.hypot(cx - ax, cy - ay) / (2 * cr) < R) n++;
    }
    return n;
  }
  // inside the built-up area of a town that is not exempt
  townAt(x, y, exempt, list) {
    for (const c of list || this.citiesInRect(x - 40000, y - 40000, x + 40000, y + 40000)) {
      if (exempt.includes(c)) continue;
      const dx = x - c.x, dy = y - c.y;
      if (dx * dx + dy * dy > c.R * c.R * 2.25) continue;
      const lx = dx * c.cos + dy * c.sin, ly = -dx * c.sin + dy * c.cos;
      if (this.density(c, lx, ly) > 0.12) return c;
    }
    return null;
  }
  townsNear(x0, y0, x1, y1, exempt) {
    return this.citiesInRect(Math.min(x0, x1) - 30000, Math.min(y0, y1) - 30000, Math.max(x0, x1) + 30000, Math.max(y0, y1) + 30000).filter(c => !exempt.includes(c));
  }
  occKey(x, y) { return Math.floor(x / 400) + Math.floor(y / 400) * 16384; }
  occMark(P, id) {
    const o = this._occ; if (!o) return;
    for (let k = 0; k + 3 < P.length; k += 2) {
      const ax = P[k], ay = P[k + 1], bx = P[k + 2], by = P[k + 3], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 200));
      for (let q = 0; q <= n; q++) { const key = this.occKey(ax + (bx - ax) * q / n, ay + (by - ay) * q / n); if (!o.has(key)) o.set(key, id); }
    }
  }
  routeOpts(kind, a, b, extra) {
    const rail = kind === 'rail' || kind === 'hs', cls = rail ? -1 : kind;
    const exempt = [];
    for (const e of [a, b]) {
      if (e.cells !== undefined && e.pop !== undefined) exempt.push(e);
      const c = this.cityAt(e.x, e.y); if (c && !exempt.includes(c)) exempt.push(c);
      // a junction or gate just outside a town still belongs to it
      for (const c2 of this.citiesInRect(e.x - 20000, e.y - 20000, e.x + 20000, e.y + 20000)) if (!exempt.includes(c2) && Math.hypot(c2.x - e.x, c2.y - e.y) < c2.R * 1.6) exempt.push(c2);
    }
    return Object.assign({
      rail, cls, hs: kind === 'hs',
      lim: kind === 'hs' ? 0.04 : rail ? 0.03 : [0.06, 0.08, 0.12, 0.18, 1][cls],   // real limits: HSL 4 %, mountain railway 3 %
      tunnel: rail || cls <= 1,
      waterMax: rail ? 3000 : [6000, 4000, 2000, 300, 100][cls],      // longest bridge / causeway allowed

      town: !rail, exempt, ends: [a, b], endZone: 2500,
    }, extra || {});
  }
  // what is wrong with an alignment (lengths in metres)
  routeCheck(P, o, selfId) {
    const r = { steep: 0, steepRaw: 0, maxWater: 0, site: 0, town: 0, len: 0 }, SD = 500;
    const n = P.length / 2, ax = P[0], ay = P[1], bx = P[n * 2 - 2], by = P[n * 2 - 1], ez2 = o.endZone * o.endZone;
    let run = 0, tunRun = 0, bx0 = 1e30, by0 = 1e30, bx1 = -1e30, by1 = -1e30;
    for (let k = 0; k < n; k++) { const x = P[k * 2], y = P[k * 2 + 1]; if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y; }
    const towns = o.town ? this.townsNear(bx0, by0, bx1, by1, o.exempt) : null, hasT = towns && towns.length > 0, sites = !!this._siteB;
    let e2 = NaN, e1 = NaN, cnt = 0;          // the last two samples: gradient is taken over 1 km (two samples back)
    for (let k = 0; k < n - 1; k++) {
      const x0 = P[k * 2], y0 = P[k * 2 + 1], x1 = P[k * 2 + 2], y1 = P[k * 2 + 3], L = Math.hypot(x1 - x0, y1 - y0), m = Math.max(1, Math.ceil(L / SD)), d = L / m;
      for (let q = 0; q < m; q++) {
        const x = x0 + (x1 - x0) * q / m, y = y0 + (y1 - y0) * q / m, e = this.elev(x, y, 8);
        r.len += d;
        if (e <= 0) { run += d; if (run > r.maxWater) r.maxWater = run; } else run = 0;
        if (++cnt > 2 && e > 0 && e2 > 0) {
          const g = Math.abs(e - e2) * 5200 / (2 * d);
          // a railway or main road can take a high ridge in a tunnel of up to ~9 km
          if (g > o.lim) { r.steepRaw += d; if (o.tunnel && e > 0.02 && tunRun < 9000) tunRun += d; else r.steep += d; } else tunRun = 0;
        }
        e2 = e1; e1 = e;
        const da = (x - ax) * (x - ax) + (y - ay) * (y - ay), db = (x - bx) * (x - bx) + (y - by) * (y - by);
        if (da < ez2 || db < ez2) continue;
        if (sites && this.siteFast(x, y)) r.site += d;
        if (hasT && this.townAt(x, y, o.exempt, towns)) r.town += d;
      }
    }
    r.score = r.steep + Math.max(0, r.maxWater - o.waterMax * 0.5) * 3 + r.site * 30 + r.town * 4 + r.len * 0.02;
    r.bad = r.steep > (o.rail ? 400 : 700) || r.maxWater > o.waterMax || r.site > 0 || r.town > 300;
    return r;
  }
  // least-cost search on a corridor grid between the two ends: valleys over ridges, land over water, round towns and sites
  routeFind(ax, ay, bx, by, o, selfId) {
    const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy);
    if (len < 300) return null;
    const g = Math.max(o.rail ? 400 : 250, Math.min(3000, len / 32));
    const ux = dx / len, uy = dy / len, vx = -uy, vy = ux;
    const band = Math.max(6000, len * 0.4), bu = Math.ceil(band * 0.4 / g) * g;
    const nu = Math.ceil((len + 2 * bu) / g) + 1, half = Math.ceil(band / g), nv = 2 * half + 1, N = nu * nv;
    if (N > 400000) return null;
    const E = new Float32Array(N).fill(NaN), PEN = new Float32Array(N).fill(NaN);
    const towns = o.town ? this.townsNear(ax - vx * band, ay - vy * band, bx + vx * band, by + vy * band, o.exempt).concat(this.townsNear(ax + vx * band, ay + vy * band, bx - vx * band, by - vy * band, o.exempt)) : null;
    const X = id => ax + ux * ((id % nu) * g - bu) + vx * ((Math.floor(id / nu) - half) * g);
    const Y = id => ay + uy * ((id % nu) * g - bu) + vy * ((Math.floor(id / nu) - half) * g);
    const el = id => { let e = E[id]; if (e !== e) { e = E[id] = this.elev(X(id), Y(id), 8); } return e; };
    const pen = id => {
      let p = PEN[id];
      if (p !== p) {
        const x = X(id), y = Y(id); p = 0;
        const de = Math.min(Math.hypot(x - ax, y - ay), Math.hypot(x - bx, y - by));
        if (de > o.endZone) {
          if (this.siteFast(x, y)) p += 40;
          if (towns && towns.length && this.townAt(x, y, o.exempt, towns)) p += 6;
        }
        PEN[id] = p;
      }
      return p;
    };
    const s0 = Math.round(bu / g) + half * nu;
    const gu = Math.min(nu - 1, Math.round((len + bu) / g)), goal = gu + half * nu;
    const G = new Float32Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), done = new Uint8Array(N);
    const H = new RHeap();
    G[s0] = 0; H.push(s0, 0);
    const MV = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
    const gx = X(goal), gy = Y(goal);
    let found = false, it = 0;
    while (H.size) {
      const cur = H.pop();
      if (done[cur]) continue;
      done[cur] = 1;
      if (cur === goal) { found = true; break; }
      if (++it > 250000) break;
      const iu = cur % nu, iv = Math.floor(cur / nu), e1 = el(cur);
      for (const [du, dv] of MV) {
        const ju = iu + du, jv = iv + dv;
        if (ju < 0 || jv < 0 || ju >= nu || jv >= nv) continue;
        const nb = ju + jv * nu;
        if (done[nb]) continue;
        const dist = g * Math.hypot(du, dv), e2 = el(nb);
        let c;
        if (e2 <= 0 || e1 <= 0) c = o.rail ? 16 : 10;                       // bridge or causeway
        else {
          const over = Math.abs(e2 - e1) * 5200 / dist / o.lim;
          c = 1 + e2 * 0.6 + (over <= 1 ? over * 0.25 : o.tunnel && Math.max(e1, e2) > 0.2 ? 7 : 3 + 12 * (over - 1) * (over - 1));
        }
        c = dist * (c + pen(nb));
        const ng = G[cur] + c;
        if (ng < G[nb]) { G[nb] = ng; from[nb] = cur; H.push(nb, ng + 1.6 * Math.hypot(X(nb) - gx, Y(nb) - gy)); }
      }
    }
    if (!found) return null;
    const path = [];
    for (let id = goal; id >= 0; id = from[id]) path.push(id);
    path.reverse();
    const out = [ax, ay];
    for (let k = 1; k < path.length - 1; k++) out.push(X(path[k]), Y(path[k]));
    out.push(bx, by);
    return { P: out, g };
  }
  // straights + curves: simplify the grid path, round every corner with a proper radius, then resample evenly
  routeShape(P, g, R, step) {
    let Q = simplifyLine(P, g * 0.45);
    Q = filletLine(Q, R, Math.min(step, Math.max(40, R / 6)));
    return densifyLine(Q, step);
  }
  // hairpin bends: where a road has to climb more steeply than it may, it is walked up the hillside the way a road
  // engineer would lay it: heading as directly for the top as the gradient allows (along the contours when it must),
  // and turning back in a hairpin whenever it strays too far from its line
  serpentine(P, lim, maxAmp) {
    const S = densifyLine(P, 250), n = S.length / 2, el = new Float32Array(n);
    for (let k = 0; k < n; k++) el[k] = this.elev(S[k * 2], S[k * 2 + 1], 8);
    const steepAt = k => { const k2 = Math.min(n - 1, k + 4); return el[k] > 0 && el[k2] > 0 && Math.abs(el[k2] - el[k]) * 5200 / ((k2 - k) * 250 || 1) > lim; };
    const out = [S[0], S[1]];
    let k = 0, hp = 0;
    while (k < n - 1) {
      if (!steepAt(k)) { k++; out.push(S[k * 2], S[k * 2 + 1]); continue; }
      let k1 = k; while (k1 < n - 1 && (steepAt(k1) || steepAt(Math.max(0, k1 - 2)))) k1++;
      k1 = Math.min(n - 1, k1 + 2);
      const w = this.switchbacks(S[k * 2], S[k * 2 + 1], S[k1 * 2], S[k1 * 2 + 1], lim * 0.92, maxAmp);
      if (w) { for (let q = 2; q < w.P.length; q++) out.push(w.P[q]); hp += w.turns; }
      else for (let q = k + 1; q <= k1; q++) out.push(S[q * 2], S[q * 2 + 1]);
      k = k1;
    }
    return { P: out, hp };
  }
  switchbacks(ax, ay, bx, by, lim, maxAmp) {
    const L = Math.hypot(bx - ax, by - ay); if (L < 200) return null;
    const ux = (bx - ax) / L, uy = (by - ay) / L, st = 70, h = 50, out = [ax, ay], eB = this.elev(bx, by, 8);
    let x = ax, y = ay, side = 1, turns = 0, steps = 0, legLen = 0;
    while (Math.hypot(bx - x, by - y) > st * 2) {
      if (++steps > Math.ceil(L / st) * 8) return null;                // no sensible way: keep the direct climb
      const e = this.elev(x, y, 8), goal = Math.atan2(by - y, bx - x);
      // terrain gradient (rise per metre, uphill direction)
      const gx = (this.elev(x + h, y, 8) - e) * 5200 / h, gy = (this.elev(x, y + h, 8) - e) * 5200 / h;
      const sl = Math.hypot(gx, gy), need = eB - e;
      let head = goal;
      const gGoal = gx * Math.cos(goal) + gy * Math.sin(goal);
      if (Math.abs(gGoal) > lim && Math.abs(need) * 5200 > 3) {
        // climb (or descend) at exactly the limit: across the slope at angle acos(lim/slope) from the fall line
        const fall = Math.atan2(gy, gx) + (need < 0 ? Math.PI : 0), da = Math.acos(Math.min(1, lim / Math.max(sl, 1e-9)));
        const c1 = fall + da, c2 = fall - da;
        const off = (x - ax) * -uy + (y - ay) * ux;
        // stay on this side until the leg strays too far from the line, then a hairpin to the other
        if (Math.abs(off) > maxAmp && Math.sign(off) === side && legLen > st * 3) { side = -side; turns++; legLen = 0; }
        const sideOf = a => Math.sign(Math.cos(a) * -uy + Math.sin(a) * ux) || 1;
        head = sideOf(c1) === side ? c1 : sideOf(c2) === side ? c2 : (Math.cos(c1 - goal) > Math.cos(c2 - goal) ? c1 : c2);
      }
      x += Math.cos(head) * st; y += Math.sin(head) * st; legLen += st;
      if (this.elev(x, y, 8) <= 0.002) return null;                      // would run into water
      out.push(x, y);
    }
    out.push(bx, by);
    // round the hairpins (about 15 m radius, the tightest a car can take)
    return { P: filletLine(simplifyLine(out, 6), 15, 6), turns };
  }
  // the guard itself: keep the alignment when it is fine, otherwise find and shape a better one
  routeGuard(P, o, step, R, selfId) {
    const chk = this.routeCheck(P, o, selfId);
    if (!chk.bad) return { P, chk, moved: false };
    // a road that is only too steep is handled on the spot (tunnels for main roads, hairpins for the rest)
    if (!o.rail && chk.maxWater <= o.waterMax && !chk.site && chk.town <= 300) return { P, chk, moved: false };
    const n = P.length / 2, f = this.routeFind(P[0], P[1], P[n * 2 - 2], P[n * 2 - 1], o, selfId);
    if (!f) return { P, chk, moved: false };
    const Q = this.routeShape(f.P, f.g, R, step), c2 = this.routeCheck(Q, o, selfId);
    return c2.score < chk.score ? { P: Q, chk: c2, moved: true } : { P, chk, moved: false };
  }
}
