// Scenic roads: winding alternative routes between neighbouring towns, for racing and exploring.
// They climb over passes in hairpins, follow the coast, roll over hills and wander across empty country, with
// S-bends, chicanes and fast sweepers between straights. They are added on top of the ordinary road network, which
// they never change (they are generated after it, and after the villages along it).
// Mixed into World (see ../World.js): `this` is the World instance.

import { cap, makeWord } from '../names.js';
import { hash3, rnd3, rng } from '../util/hash.js';
import { densifyLine, filletLine, simplifyLine } from '../util/lines.js';
import { clamp } from '../util/math.js';
import { noise2 } from '../util/noise.js';

const STYLE = {
  pass: { suf: [' Pass', ' Pass Road', ' Summit Road', ' Col'], lam: [240, 600], amp: 85, label: 'Mountain pass' },
  coast: { suf: [' Coast Road', ' Cliff Road', ' Shore Drive', ' Bay Road'], lam: [320, 900], amp: 120, label: 'Coast road' },
  hill: { suf: [' Ridge Road', ' Hill Road', ' Hillclimb', ' Downs Road'], lam: [280, 800], amp: 130, label: 'Hill road' },
  country: { suf: [' Forest Road', ' Moor Road', ' Back Road', ' Wolds Road', ' Rally Road'], lam: [320, 950], amp: 110, label: 'Country road' },
};
export const SCENIC_STYLE = STYLE;
const EH = 5200;          // metres of height per unit of elevation (as in the road guard)

export class ScenicRoadsMixin {
  genScenicRoads() {
    const S = this.S, OC = 3000, occ = new Set(), key = (x, y) => Math.floor(x / OC) + Math.floor(y / OC) * 2e6;
    // where the ordinary network already runs: scenic roads go where it does not
    for (const r of this.roads) {
      const P = r.pts;
      for (let k = 0; k + 3 < P.length; k += 2) {
        const m = Math.max(1, Math.ceil(Math.hypot(P[k + 2] - P[k], P[k + 3] - P[k + 1]) / 1000));
        for (let q = 0; q < m; q++) occ.add(key(P[k] + (P[k + 2] - P[k]) * q / m, P[k + 1] + (P[k + 3] - P[k + 1]) * q / m));
      }
    }
    const cand = [];
    for (const a of this.cities) {
      if (a.pop < 1500) continue;
      for (const b of this.citiesInRect(a.x - 55000, a.y - 55000, a.x + 55000, a.y + 55000)) {
        if (b.id <= a.id || b.pop < 1500) continue;
        const L = Math.hypot(b.x - a.x, b.y - a.y);
        if (L < 14000 || L > 50000 || rnd3(a.id, b.id, S + 8101) > 0.25) continue;
        // the country in between: relief, shore, how empty it is
        let eMin = 1, eMax = 0, coast = 0, empty = 0, wet = 0;
        const n = 12;
        for (let q = 1; q < n; q++) {
          const x = a.x + (b.x - a.x) * q / n, y = a.y + (b.y - a.y) * q / n, e = this.elev(x, y, 8);
          if (e <= 0.004) { wet++; continue; }
          eMin = Math.min(eMin, e); eMax = Math.max(eMax, e);
          if (e < 0.03) coast++;
          if (!occ.has(key(x, y))) empty++;
        }
        if (wet > 3) continue;
        const relief = Math.max(0, eMax - eMin);
        const score = (0.3 + relief * 6 + coast / n * 1.5 + empty / n) * (0.6 + rnd3(a.id, b.id, S + 8102));
        cand.push({ a, b, L, score, relief, coast: coast / n, eMax });
      }
    }
    cand.sort((p, q) => q.score - p.score || p.a.id - q.a.id || p.b.id - q.b.id);
    // spread out: one scenic road per 24 km of country (by its midpoint), at most two per town
    const used = new Set(), per = new Map(), out = [];
    const maxN = Math.round(this.cities.length * 0.09);
    for (const c of cand) {
      if (out.length >= maxN) break;
      const mk = Math.floor((c.a.x + c.b.x) / 48000) + Math.floor((c.a.y + c.b.y) / 48000) * 1e6;
      if (used.has(mk) || (per.get(c.a.id) || 0) >= 2 || (per.get(c.b.id) || 0) >= 2) continue;
      const style = c.relief > 0.1 && c.eMax > 0.14 ? 'pass' : c.coast > 0.3 ? 'coast' : c.relief > 0.04 ? 'hill' : 'country';
      const rd = this.addScenic(c.a, c.b, style, out.length);
      if (!rd) continue;
      used.add(mk); per.set(c.a.id, (per.get(c.a.id) || 0) + 1); per.set(c.b.id, (per.get(c.b.id) || 0) + 1);
      out.push(rd);
    }
    this.scenic = out;
  }
  addScenic(a, b, style, num) {
    const nk = `s${a.id}|${b.id}|${style}`, cached = this._net ? this._net.get(nk) : undefined;
    let F, hp = 0;
    if (cached !== undefined) {
      this._netOut.set(nk, cached);
      if (cached === null) return null;
      F = cached.P; hp = cached.hp;
    } else {
      let res = null;
      for (let t = 0; t < 3 && !res; t++) res = this.scenicPath(a, b, style, hash3(a.id, b.id, this.S + 8200 + t), t);
      if (!res) { this._netOut.set(nk, null); return null; }
      F = Float32Array.from(res.P); hp = res.hp;
      this._netOut.set(nk, { P: F, hp });
    }
    const P = Float64Array.from(F);
    const lang = this.countries[this.countryAt((a.x + b.x) / 2, (a.y + b.y) / 2)].lang, r = rng(hash3(a.id, b.id, this.S + 8300));
    const st = STYLE[style], info = this.scenicStats(P, hp);
    const rd = this.addRoad(a, b, 2, true, false, { P, hp, tag: 's' });
    if (!rd) return null;
    rd.len = info.length;
    rd.scenic = { style, label: st.label, ...info };
    rd.name = cap(makeWord(lang, r, r() < 0.6 ? 2 : 1)) + st.suf[Math.floor(r() * st.suf.length)];
    rd.ref = 'S' + (1 + num);
    return rd;
  }
  // a winding line from a to b: detours over the high ground / along the shore / through empty country, then twists
  scenicPath(a, b, style, seed, tryNo) {
    const r = rng(seed), dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L, vx = -uy, vy = ux;
    const o = this.routeOpts(2, a, b), towns = this.townsNear(Math.min(a.x, b.x) - L * 0.4, Math.min(a.y, b.y) - L * 0.4, Math.max(a.x, b.x) + L * 0.4, Math.max(a.y, b.y) + L * 0.4, o.exempt);
    const bad = (x, y) => this.elev(x, y, 8) <= 0.006 || (this._siteB && this.siteFast(x, y)) || (towns.length && this.townAt(x, y, o.exempt, towns));
    // waypoints across the corridor, chosen for the style
    const m = clamp(Math.round(L / 11000), 1, 4), spread = [0.3, 0.17, 0.07][tryNo] * L, wp = [a.x, a.y];
    let prevV = 0;
    for (let k = 1; k <= m; k++) {
      const t = k / (m + 1), bx = a.x + dx * t, by = a.y + dy * t;
      let best = null, bv = -1e9;
      for (let q = 0; q < 9; q++) {
        const v = (q / 8 * 2 - 1) * spread + (r() - 0.5) * spread * 0.2, x = bx + vx * v, y = by + vy * v;
        if (bad(x, y)) continue;
        const e = this.elev(x, y, 8);
        let val = r() * 0.3 - Math.abs(v - prevV) / L;          // no wild zig-zags between waypoints
        if (style === 'pass') val += e < 0.42 ? e * 4 : -2;
        else if (style === 'coast') val -= Math.abs(e - 0.015) * 40;
        else if (style === 'hill') val += (Math.abs(this.elev(x + 400, y, 8) - this.elev(x - 400, y, 8)) + Math.abs(this.elev(x, y + 400, 8) - this.elev(x, y - 400, 8))) * 25;
        else val += noise2(x / 6000, y / 6000, this.S + 8401) * 0.5;
        if (val > bv) { bv = val; best = [x, y, v]; }
      }
      if (best) { wp.push(best[0], best[1]); prevV = best[2]; }
    }
    wp.push(b.x, b.y);
    // a smooth base line through the waypoints (Catmull-Rom); where it is too steep for a car it climbs in hairpins,
    // and a pass takes its steepest stretch in a ladder of hairpins
    let B = catmull(wp, 250), hp = 0;
    const ladders = [];                                   // [first, last] vertex of every hairpin ladder in B
    if (style === 'pass' || style === 'hill') {
      // stretches steeper than a car should climb (a pass: also its steepest 1.25 km, the classic ladder of hairpins)
      const lim = style === 'pass' ? 0.07 : 0.08, N = B.length / 2, E = [];
      for (let k = 0; k < N; k++) E.push(this.elev(B[k * 2], B[k * 2 + 1], 8));
      const grade = (k0, k1) => Math.abs(E[k1] - E[k0]) * EH / Math.max(1, Math.hypot(B[k1 * 2] - B[k0 * 2], B[k1 * 2 + 1] - B[k0 * 2 + 1]));
      const runs = [];
      for (let k = 4; k < N - 5; k++) {
        if (E[k] <= 0.006 || E[k + 1] <= 0.006 || grade(k, k + 1) <= lim) continue;
        let k1 = k + 1; while (k1 < N - 4 && E[k1 + 1] > 0.006 && grade(k1, k1 + 1) > lim * 0.8) k1++;
        runs.push([Math.max(1, k - 1), Math.min(N - 2, k1 + 1)]); k = k1 + 2;
      }
      if (!runs.length && style === 'pass') {
        let bk = -1, bg = 0.03;
        for (let k = 6; k + 5 < N - 6; k++) if (E[k] > 0.006 && E[k + 5] > 0.006 && grade(k, k + 5) > bg) { bg = grade(k, k + 5); bk = k; }
        if (bk >= 0) runs.push([bk, bk + 5]);
      }
      const out = [];
      let at = 0;
      for (const [k0, k1] of runs) {
        const w = this.hairpinLadder(B[k0 * 2], B[k0 * 2 + 1], B[k1 * 2], B[k1 * 2 + 1], (E[k1] - E[k0]) * EH, runs.length === 1 && style === 'pass' && !(grade(k0, k1) > lim) ? 0.04 : lim, style === 'pass' ? 200 : 140, r,
          [B[k0 * 2 - 2], B[k0 * 2 - 1]], [B[k1 * 2 + 2], B[k1 * 2 + 3]]);
        if (!w || hp + w.turns > 48) continue;
        for (let q = at * 2; q < k0 * 2; q++) out.push(B[q]);
        const v0 = out.length / 2;
        for (const v of w.P) out.push(v);
        ladders.push([v0, out.length / 2 - 1]);
        at = k1 + 1; hp += w.turns;
      }
      if (hp) { for (let q = at * 2; q < B.length; q++) out.push(B[q]); B = out; }
    }
    // then the twists, laid across the line: sweepers, S-bends, kinks and chicanes, in twisty sections with calmer
    // straights between, and none where the line already bends hard (the hairpins)
    let P = densifyLine(B, 12);
    const st = STYLE[style], lam1 = st.lam[0] + r() * (st.lam[1] - st.lam[0]), lam2 = lam1 * (0.33 + r() * 0.2);
    const amp1 = Math.min(lam1 / 5.5, st.amp) * (tryNo ? 0.6 : 1), amp2 = Math.min(lam2 / 9, 10), ph1 = r() * 6.3, ph2 = r() * 6.3, ns = seed & 0xffff;
    const n = P.length / 2, Q = new Float64Array(n * 2), S0 = new Float64Array(n), HD = new Float64Array(n);
    for (let k = 0; k < n; k++) {
      if (k) S0[k] = S0[k - 1] + Math.hypot(P[k * 2] - P[k * 2 - 2], P[k * 2 + 1] - P[k * 2 - 1]);
      const k0 = Math.max(0, k - 1), k1 = Math.min(n - 1, k + 1);
      HD[k] = Math.atan2(P[k1 * 2 + 1] - P[k0 * 2 + 1], P[k1 * 2] - P[k0 * 2]);
    }
    const total = S0[n - 1];
    // where the hairpin ladders are, by distance along the road (P keeps every vertex of B, in order)
    const LS = [];
    if (ladders.length) {
      let sb = 0, li = 0, kk = 0;
      for (let v = 0; v < B.length / 2 && li < ladders.length; v++) {
        if (v) sb += Math.hypot(B[v * 2] - B[v * 2 - 2], B[v * 2 + 1] - B[v * 2 - 1]);
        if (v === ladders[li][0]) kk = sb;
        if (v === ladders[li][1]) { LS.push([kk, sb]); li++; }
      }
    }
    const quiet = s => { let q = 1; for (const [a2, b2] of LS) q = Math.min(q, smooth((Math.max(a2 - s, s - b2, 0)) / 250)); return q; };
    // corner features every 350–1500 m: chicanes (a quick sideways jink), kinks and S-bends (a lasting sideways shift)
    const feat = [];
    for (let f = 1500 + r() * 800, sg = 1; f < total - 1500; f += 350 + r() * 1150, sg = -sg) {
      const kind = r(), D = kind < 0.4 ? 30 + r() * 25 : kind < 0.75 ? 40 + r() * 50 : 80 + r() * 80;
      feat.push({ s: f, D: D * sg, w: kind < 0.4 ? 45 + r() * 30 : kind < 0.75 ? 70 + r() * 50 : 150 + r() * 110, back: kind < 0.4 });
    }
    const drift = feat.reduce((acc, F) => acc + (F.back ? 0 : F.D), 0);   // the shifts add up: drift them back slowly
    // calm: 0 where the line turns more than ~45° within 150 m either side
    const calm = new Float32Array(n);
    for (let k = 0, j0 = 0, j1 = 0; k < n; k++) {
      while (S0[k] - S0[j0] > 150) j0++;
      while (j1 < n - 1 && S0[j1 + 1] - S0[k] <= 150) j1++;
      let da = Math.abs(HD[j1] - HD[j0]); if (da > Math.PI) da = 2 * Math.PI - da;
      calm[k] = (1 - smooth((da - 0.4) / 0.5)) * (LS.length ? quiet(S0[k]) : 1);
    }
    let fi = 0, passed = 0;
    for (let k = 0; k < n; k++) {
      const s = S0[k];
      while (fi < feat.length && s > feat[fi].s + feat[fi].w * 3) { if (!feat[fi].back) passed += feat[fi].D; fi++; }
      let fo = passed;
      for (let q = fi; q < feat.length; q++) {
        const F = feat[q];
        if (s < F.s - F.w * 3) break;
        const t = (s - F.s) / F.w;
        fo += F.back ? F.D * Math.exp(-t * t * 2.2) : F.D * smooth((t + 1) / 2);    // a chicane comes back; a kink stays
      }
      const env = smooth(Math.min(s, total - s) / 1500) * calm[k], mod = smooth(noise2(s / 2800, 0.5, ns) * 2.2 + 0.45);
      const off = env * (amp1 * mod * Math.sin(2 * Math.PI * s / lam1 + ph1) + amp2 * Math.sin(2 * Math.PI * s / lam2 + ph2) + fo - drift * s / total);
      Q[k * 2] = P[k * 2] - Math.sin(HD[k]) * off; Q[k * 2 + 1] = P[k * 2 + 1] + Math.cos(HD[k]) * off;
    }
    P = chaikin(chaikin(unfold(Array.from(Q))));          // no folds, no kinks: every bend a proper curve
    // the check: no long crossing of water, no running through a town, an airport or a plant
    const ez = o.endZone;
    let run = 0, walked = 0;
    for (let k = 0; k < P.length; k += 2) {
      if (k) walked += Math.hypot(P[k] - P[k - 2], P[k + 1] - P[k - 1]);
      if (k && k < P.length - 2 && walked < 60) continue;           // a check every 60 m
      const x = P[k], y = P[k + 1], d = walked; walked = 0;
      if (this.elev(x, y, 8) <= 0.004) { run += d; if (run > 260) return null; } else run = 0;
      if (Math.hypot(x - a.x, y - a.y) < ez || Math.hypot(x - b.x, y - b.y) < ez) continue;
      if ((this._siteB && this.siteFast(x, y)) || (towns.length && this.townAt(x, y, o.exempt, towns))) return null;
    }
    if (hp > 48) return null;                              // more hairpins than any real pass: try a gentler line
    return { P: simplifyLine(P, 0.8), hp };
  }
  // a ladder of hairpins from (ax,ay) to (bx,by), climbing dh metres at no more than `lim`: straight legs zig-zag across
  // the slope in a band up to `maxW` either side, joined by 18 m hairpin turns. Built from its geometry, so the legs never
  // cross and every turn is a true curve
  // pa, pb: the road's points before and after, so the joins are rounded too
  hairpinLadder(ax, ay, bx, by, dh, lim, maxW, r, pa, pb) {
    const L = Math.hypot(bx - ax, by - ay), need = Math.abs(dh) / lim, R = 18;
    if (L < 300 || need < L * 1.15) return null;
    const ux = (bx - ax) / L, uy = (by - ay) / L, vx = -uy, vy = ux;
    // n legs, each advancing du along the line (du > 3R leaves room for the turn) and swinging h either side
    let n = Math.max(2, Math.round(need / (2 * maxW * 0.8)));
    n = Math.min(n, Math.floor(L / (3.2 * R)));
    if (n < 2) return null;
    const du = L / n, h = Math.min(maxW, Math.max(60, Math.sqrt(Math.max(0, (need / n) ** 2 - du * du)) / 2));
    const Z = [pa[0], pa[1], ax, ay];
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) * du, v = (i % 2 ? -1 : 1) * h * (0.9 + r() * 0.2);
      Z.push(ax + ux * u + vx * v, ay + uy * u + vy * v);
    }
    Z.push(bx, by, pb[0], pb[1]);
    for (let k = 2; k < Z.length - 2; k += 2) if (this.elev(Z[k], Z[k + 1], 8) <= 0.006) return null;    // no ladder into a lake
    const F = filletLine(Z, R, 4);
    return { P: densifyLine(F.slice(2, F.length - 2), 12), turns: n };
  }
  // what a driver gets: length, corners, hairpins, climb, highest point, difficulty
  scenicStats(P, hp) {
    const D = densifyLine(P, 20), n = D.length / 2;
    let length = 0, corners = 0, tight = 0, inC = false, turn = 0, climb = 0, top = 0, pe = this.elev(D[0], D[1], 8);
    for (let k = 1; k < n; k++) {
      const sx = D[k * 2] - D[k * 2 - 2], sy = D[k * 2 + 1] - D[k * 2 - 1], sl = Math.hypot(sx, sy);
      length += sl;
      if (k % 5 === 0) { const e = this.elev(D[k * 2], D[k * 2 + 1], 8); if (e > pe) climb += (e - pe) * EH; pe = e; top = Math.max(top, e); }
      if (k < n - 1) {
        const tx = D[k * 2 + 2] - D[k * 2], ty = D[k * 2 + 3] - D[k * 2 + 1];
        let da = Math.atan2(ty, tx) - Math.atan2(sy, sx);
        if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI;
        const curved = Math.abs(da) / Math.max(1, sl) > 1 / 120;     // tighter than a 120 m radius
        if (curved) { if (!inC) { inC = true; turn = 0; } turn += Math.abs(da); }
        else if (inC) { inC = false; if (turn > 0.5) { corners++; if (turn > 2.4) tight++; } }
      }
    }
    const perKm = corners / (length / 1000), pts = perKm * 2 + (hp + tight) * 0.3 + climb / 500;
    const difficulty = pts < 5 ? 'Easy' : pts < 9 ? 'Medium' : pts < 14 ? 'Hard' : 'Expert';
    return { length, corners, hairpins: hp + tight, climb: Math.round(climb), top: Math.round(top * EH), perKm: +perKm.toFixed(1), difficulty };
  }
}

// Chaikin corner cutting: one pass turns every vertex into two, a quarter of the way along each side
function chaikin(P) {
  const n = P.length / 2, out = [P[0], P[1]];
  for (let k = 0; k < n - 1; k++) {
    const ax = P[k * 2], ay = P[k * 2 + 1], bx = P[k * 2 + 2], by = P[k * 2 + 3];
    out.push(ax * 0.75 + bx * 0.25, ay * 0.75 + by * 0.25, ax * 0.25 + bx * 0.75, ay * 0.25 + by * 0.75);
  }
  out.push(P[n * 2 - 2], P[n * 2 - 1]);
  return out;
}
// the guard against folds: an offset laid on a bend tighter than itself doubles back. Drop any point where the line
// turns back on itself, then cut out any small loop (a segment crossing one of the next 80)
function unfold(P) {
  let Q = P;
  for (let pass = 0; pass < 6; pass++) {
    const out = [Q[0], Q[1]];
    let drop = 0;
    for (let k = 1; k < Q.length / 2 - 1; k++) {
      const px = out[out.length - 2], py = out[out.length - 1], x = Q[k * 2], y = Q[k * 2 + 1], nx = Q[k * 2 + 2], ny = Q[k * 2 + 3];
      const ax = x - px, ay = y - py, bx = nx - x, by = ny - y, la = Math.hypot(ax, ay), lb = Math.hypot(bx, by);
      if (la < 0.5 || (la * lb > 0 && (ax * bx + ay * by) / (la * lb) < -0.2)) { drop++; continue; }   // a turn of more than ~100° at one point
      out.push(x, y);
    }
    out.push(Q[Q.length - 2], Q[Q.length - 1]);
    Q = out;
    if (!drop) break;
  }
  const n = Q.length / 2, out = [];
  for (let i = 0; i < n; i++) {
    out.push(Q[i * 2], Q[i * 2 + 1]);
    if (i >= n - 2) continue;
    const ax = Q[i * 2], ay = Q[i * 2 + 1], bx = Q[i * 2 + 2], by = Q[i * 2 + 3];
    for (let j = Math.min(n - 2, i + 80); j >= i + 2; j--) {
      const cx = Q[j * 2], cy = Q[j * 2 + 1], dx = Q[j * 2 + 2], dy = Q[j * 2 + 3];
      const den = (bx - ax) * (dy - cy) - (by - ay) * (dx - cx);
      if (!den) continue;
      const t = ((cx - ax) * (dy - cy) - (cy - ay) * (dx - cx)) / den, u = ((cx - ax) * (by - ay) - (cy - ay) * (bx - ax)) / den;
      if (t > 0 && t < 1 && u > 0 && u < 1) { out.push(ax + (bx - ax) * t, ay + (by - ay) * t); i = j; break; }
    }
  }
  return out;
}
const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
// Catmull-Rom spline through [x,y,...] control points, sampled every `step` metres
function catmull(C, step) {
  const n = C.length / 2, out = [C[0], C[1]];
  const at = k => [C[Math.max(0, Math.min(n - 1, k)) * 2], C[Math.max(0, Math.min(n - 1, k)) * 2 + 1]];
  for (let k = 0; k < n - 1; k++) {
    const [x0, y0] = at(k - 1), [x1, y1] = at(k), [x2, y2] = at(k + 1), [x3, y3] = at(k + 2);
    const m = Math.max(1, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / step));
    for (let q = 1; q <= m; q++) {
      const t = q / m, t2 = t * t, t3 = t2 * t;
      out.push(0.5 * (2 * x1 + (-x0 + x2) * t + (2 * x0 - 5 * x1 + 4 * x2 - x3) * t2 + (-x0 + 3 * x1 - 3 * x2 + x3) * t3),
        0.5 * (2 * y1 + (-y0 + y2) * t + (2 * y0 - 5 * y1 + 4 * y2 - y3) * t2 + (-y0 + 3 * y1 - 3 * y2 + y3) * t3));
    }
  }
  return out;
}
