// Railways, station yards and ferries.
// Mixed into World (see ../World.js): `this` is the World instance.

import { ART } from '../config.js';
import { FAC } from '../catalog/buildings.js';
import { hash3 } from '../util/hash.js';
import { filletLine } from '../util/lines.js';
import { clamp } from '../util/math.js';
import { noise2 } from '../util/noise.js';
import { buildIndex, indexDist } from '../util/polyline-index.js';

export class RailwaysMixin {
  // -------------------------------------------------------- railways & ferries
  stationPos(c) {
    // (cell keys can be negative: -1 is the cell just north of the centre, so "not found" is null, not -1)
    let k = null;
    for (const [key, t] of c.plan) if (t === 'trainstation') k = key;
    c.yardF = null;
    if (k === null) return [c.x, c.y];
    const stBlk = key => {
      const ii = Math.round(key / 65536), jj = key - ii * 65536, cc = this.cell(c, ii, jj);
      return cc && cc.kind === 'urban' ? this.blocks(c, cc).find(b => b.type === 'trainstation') : null;
    };
    const longSide = b => b ? Math.max(b.B[2] - b.B[0], b.B[3] - b.B[1]) : 0;
    const wetShare = b => {
      if (!b) return 1;
      const P = [0, 0], [x0, y0, x1, y1] = b.B, nx = Math.max(2, Math.ceil((x1 - x0) / 30)), ny = Math.max(2, Math.ceil((y1 - y0) / 30));
      this.blkWorld(c, b, (x0 + x1) / 2, (y0 + y1) / 2, P);
      const rv = b.cell.nearRiver && this.riverDist(P[0], P[1]) < Math.hypot(x1 - x0, y1 - y0) / 2 + 40;
      let wet = 0;
      for (let q = 0; q <= ny; q++) for (let a = 0; a <= nx; a++) { this.blkWorld(c, b, x0 + (x1 - x0) * a / nx, y0 + (y1 - y0) * q / ny, P); if (this.elev(P[0], P[1], 16) <= 0.001 || (rv && this.riverDist(P[0], P[1]) < 5)) wet++; }
      return wet / ((nx + 1) * (ny + 1));
    };
    const good = b => b && wetShare(b) <= 0.1 && (c.pop < 100000 || longSide(b) >= 260);
    if (!good(stBlk(k))) {
      // a station block half in the river, or a big city's station squeezed between river, port and shore:
      // move it to a nearby cell with dry land (and room for long platforms)
      const i0 = Math.round(k / 65536), j0 = k - i0 * 65536, cand = [];
      for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) if (di || dj) cand.push([di * di + dj * dj, (i0 + di) * 65536 + (j0 + dj)]);
      cand.sort((a, b) => a[0] - b[0]);
      for (const [, k2] of cand) {
        const other = c.plan.get(k2) || null;
        if (other && FAC[other] && FAC[other].big) continue;
        const swap = () => { c.plan.set(k2, 'trainstation'); if (other) c.plan.set(k, other); else c.plan.delete(k); c.cells.delete(k); c.cells.delete(k2); };
        const undo = () => { c.plan.set(k, 'trainstation'); if (other) c.plan.set(k2, other); else c.plan.delete(k2); c.cells.delete(k); c.cells.delete(k2); };
        swap();
        if (good(stBlk(k2))) { k = k2; break; }
        undo();
      }
    }
    const i = Math.round(k / 65536), j = k - i * 65536;
    const cl = this.cell(c, i, j);
    if (cl && cl.kind === 'urban') {
      const b = this.blocks(c, cl).find(b => b.type === 'trainstation');
      if (b) { c.yardF = this.yardFrame(c, b); return [c.yardF.x, c.yardF.y]; }
    }
    return [c.x, c.y];
  }
  // the platform area of a station block: from just behind the (actual) station building to the back of the block,
  // tracks along the front street
  yardFrame(c, b) {
    const [x0, y0, x1, y1] = b.B, F = b.front, horiz = F === 0 || F === 2;
    // across-axis coordinate measured from the front edge towards the back
    const back = F === 0 ? (x, y) => y - y0 : F === 2 ? (x, y) => y1 - y : F === 1 ? (x, y) => x1 - x : (x, y) => x - x0;
    const dim = horiz ? y1 - y0 : x1 - x0;
    let bBack = 0;
    for (const B of this.buildings(c, b)) bBack = Math.max(bBack, back(B[0], B[1]), back(B[2], B[3]), back(B[0], B[3]), back(B[2], B[1]));
    const a0 = bBack + 7, a1 = dim - 5, depth = Math.max(0, a1 - a0);
    const f = this.frame(c, b), P = [0, 0], Q = [0, 0];
    // local point at across-coordinate a, along the middle of the block
    const loc = a => F === 0 ? [(x0 + x1) / 2, y0 + a] : F === 2 ? [(x0 + x1) / 2, y1 - a] : F === 1 ? [x1 - a, (y0 + y1) / 2] : [x0 + a, (y0 + y1) / 2];
    this.rigid(f, ...loc(a0), P); this.rigid(f, ...loc(a0 + 1), Q);
    const bx = Q[0] - P[0], by = Q[1] - P[1], bl = Math.hypot(bx, by) || 1;
    const ux = horiz ? f.ux : -f.uy, uy = horiz ? f.uy : f.ux, vx = -uy, vy = ux;
    const mid = this.rigid(f, ...loc(a0 + depth / 2), [0, 0]);
    // front = which way along v the station building is
    return { x: mid[0], y: mid[1], sx: P[0], sy: P[1], bkx: bx / bl, bky: by / bl, ux, uy, Lp: (horiz ? x1 - x0 : y1 - y0) - 8, depth, front: Math.sign(-(bx * vx + by * vy)) || 1, blk: true };
  }
  // station track layouts: platform tracks, points fanning out to the lines at each end, buffer stops at a terminus;
  // every line's last kilometre is bent so it runs straight into the station along its axis
  genYards(rails) {
    const yards = this.yards = [], ends = new Map();
    this.yardByCity = new Map();
    for (const rl of rails) for (const e of [0, 1]) { const c = e ? rl.b : rl.a; if (!ends.has(c)) ends.set(c, []); ends.get(c).push({ rl, e }); }
    const dist = (P, k, x, y) => Math.hypot(P[k * 2] - x, P[k * 2 + 1] - y);
    const oriented = ({ rl, e }) => { const A = Array.from(rl.p); if (e === 1) return A; const B = []; for (let k = A.length - 2; k >= 0; k -= 2) B.push(A[k], A[k + 1]); return B; };
    for (const [c, list] of ends) {
      let Y = c.yardF;
      const [sx0, sy0] = c.station;
      if (!Y) {
        // no station block: lay the station along the average direction of its lines
        let sx = 0, sy = 0;
        for (const it of list) { const A = oriented(it), np = A.length / 2; let k = np - 1; while (k > 0 && dist(A, k, sx0, sy0) < 1500) k--; let dx = A[k * 2] - sx0, dy = A[k * 2 + 1] - sy0; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l; if (sx * dx + sy * dy < 0) { dx = -dx; dy = -dy; } sx += dx; sy += dy; }
        const l = Math.hypot(sx, sy) || 1;
        Y = { x: sx0, y: sy0, ux: sx / l || 1, uy: sy / l, Lp: 180, depth: 34, front: 1, blk: false };
      }
      const big = c.pop >= 1e6 ? 3 : c.pop >= 250000 ? 2 : c.pop >= 60000 ? 1 : 0;
      const vx = -Y.uy, vy = Y.ux;
      // platform & track pattern across the strip: P T T P T T P … (side + island platforms)
      const want = clamp(Math.max(list.length + 1, [2, 3, 5, 8][big]), 2, 12), PW0 = big >= 2 ? 8 : 6, TW = 4.6;
      let n = want, width = 0, PW = PW0;
      const nP = m => Math.ceil(m / 2) + 1, wOf = m => nP(m) * PW + m * TW;
      while (n > 2 && wOf(n) > Y.depth) n--;
      if (wOf(n) > Y.depth) PW = clamp((Y.depth - n * TW) / nP(n), 3, PW0);      // a small station: narrow platforms
      const items = []; for (let i = 0; i < n; i++) { if (i % 2 === 0) items.push('P'); items.push('T'); } items.push('P');
      for (const it of items) width += it === 'P' ? PW : TW;
      const tracks = [], plats = []; let o = -width / 2;
      for (const it of items) { if (it === 'P') { plats.push([o, o + PW]); o += PW; } else { tracks.push(o + TW / 2); o += TW; } }
      // the platforms sit just behind the station building, not out at the back of a big block
      let cx = c.station[0], cy = c.station[1];
      if (Y.blk && Y.depth >= width) { cx = Y.sx + Y.bkx * width / 2; cy = Y.sy + Y.bky * width / 2; c.station = [cx, cy]; }
      // platforms only on dry land: the longest dry stretch along the axis (a river through the block cuts them short)
      let Lp = Math.max(90, Y.Lp - 6);
      {
        const st = 10, ok = [], rv = this.riverDist(cx, cy) < Math.hypot(Lp / 2, width / 2) + 6;   // (no river within reach: skip the lookups)
        for (let u = -Lp / 2; u <= Lp / 2 + 0.01; u += st) {
          let dryU = true;
          for (const v of [-width / 2, 0, width / 2]) { const x = cx + Y.ux * u + vx * v, y = cy + Y.uy * u + vy * v; if (this.elev(x, y, 16) <= 0.001 || (rv && this.riverDist(x, y) < 5)) { dryU = false; break; } }
          ok.push(dryU);
        }
        let bs = 0, bl = 0;
        for (let q = 0; q < ok.length;) { if (!ok[q]) { q++; continue; } let e = q; while (e < ok.length && ok[e]) e++; if (e - q > bl) { bl = e - q; bs = q; } q = e; }
        if (bl < ok.length && bl * st >= 70) {
          const u0 = -Lp / 2 + bs * st + 5, u1 = -Lp / 2 + (bs + bl - 1) * st - 5, um = (u0 + u1) / 2;
          cx += Y.ux * um; cy += Y.uy * um; Lp = u1 - u0; c.station = [cx, cy];
        }
      }
      const Lx = 25, maxO = Math.max(...tracks.map(Math.abs)), Lfan = Math.max(60, maxO * 8);
      // which end each line comes in at
      const sides = list.map(it => {
        const A = oriented(it), np = A.length / 2;
        let k = np - 1; while (k > 0 && dist(A, k, cx, cy) < 900) k--;
        return { it, A, s: Math.sign((A[k * 2] - cx) * Y.ux + (A[k * 2 + 1] - cy) * Y.uy) || 1 };
      });
      const yard = { id: yards.length, city: c, x: cx, y: cy, ux: Y.ux, uy: Y.uy, vx, vy, Lp, Lx, Lfan, tracks, plats, front: Y.front, blk: Y.blk,
        open: { '-1': sides.some(q => q.s < 0), '1': sides.some(q => q.s > 0) }, lines: list.length };
      for (const { it, A, s } of sides) {
        const np = A.length / 2, Lth = Lp / 2 + Lx + Lfan;
        const Tx = cx + Y.ux * s * Lth, Ty = cy + Y.uy * s * Lth;
        // join the line to the station axis with circular curves of at least R: a corner X on the axis beyond the points,
        // the line left at P[j] (far enough out that both bends fit), the old track from P[jm] to P[j] as the lead-in
        const R = it.rl.hs ? 1200 : 600, ang = (ax, ay, bx, by) => Math.acos(clamp((ax * bx + ay * by) / ((Math.hypot(ax, ay) * Math.hypot(bx, by)) || 1), -1, 1));
        let best = null;
        for (let j = np - 2; j >= Math.max(2, np >> 1); j--) {
          const dj = dist(A, j, cx, cy); if (dj < Lth + 150) continue;
          if (dj > Lth + 6000) break;
          let jm = j; while (jm > 0 && dist(A, jm, A[j * 2], A[j * 2 + 1]) < 500) jm--;
          const px = A[j * 2], py = A[j * 2 + 1], lx = px - A[jm * 2], ly = py - A[jm * 2 + 1], la = Math.hypot(lx, ly);
          let dx = Math.max(60, (px - Tx) * Y.ux * s + (py - Ty) * Y.uy * s) * 0.5, ok = false, Xx = 0, Xy = 0, need = 0;
          for (let it2 = 0; it2 < 4; it2++) {
            Xx = Tx + Y.ux * s * dx; Xy = Ty + Y.uy * s * dx;
            const th1 = ang(lx, ly, Xx - px, Xy - py), th2 = ang(Xx - px, Xy - py, -Y.ux * s, -Y.uy * s);
            const t1 = R * Math.tan(th1 / 2), t2 = R * Math.tan(th2 / 2), mid = Math.hypot(Xx - px, Xy - py);
            need = Math.max(t1 - la * 0.95, t1 - mid * 0.5, t2 - (mid - t1) * 0.5, t2 - dx * 0.95);   // as filletLine caps each bend
            if (need <= 0) { ok = true; break; }
            dx = Math.max(60, t2 / 0.9);
          }
          if (ok || !best || need < best.need) best = { j, jm, Xx, Xy, need };
          if (ok) break;
        }
        let out;
        if (!best) out = A.slice(0, Math.max(2, A.length - 2)).concat([Tx, Ty]);
        else {
          const { j, jm, Xx, Xy } = best;
          out = A.slice(0, jm * 2).concat(filletLine([A[jm * 2], A[jm * 2 + 1], A[j * 2], A[j * 2 + 1], Xx, Xy, Tx, Ty], R, 25));
        }
        const rl = it.rl;
        let P = out;
        if (it.e === 0) { const B = []; for (let k = P.length - 2; k >= 0; k -= 2) B.push(P[k], P[k + 1]); P = B; }
        rl.p = Float64Array.from(P);
        if (it.e === 0) rl.yardA = yard.id; else rl.yardB = yard.id;
      }
      let x0 = 1e30, y0 = 1e30, x1 = -1e30, y1 = -1e30;
      for (const [px, py] of this.yardPolys(yard).flatMap(L => [[L[0], L[1]], [L[L.length - 2], L[L.length - 1]]])) { x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py); }
      Object.assign(yard, { x0: x0 - 40, y0: y0 - 40, x1: x1 + 40, y1: y1 + 40 });
      yards.push(yard); this.yardByCity.set(c.id, yard);
    }
    for (const rl of rails) {
      const P = rl.p; let x0 = 1e30, y0 = 1e30, x1 = -1e30, y1 = -1e30, len = 0;
      for (let q = 0; q < P.length; q += 2) { x0 = Math.min(x0, P[q]); x1 = Math.max(x1, P[q]); y0 = Math.min(y0, P[q + 1]); y1 = Math.max(y1, P[q + 1]); if (q) len += Math.hypot(P[q] - P[q - 2], P[q + 1] - P[q - 1]); }
      Object.assign(rl, { x0, y0, x1, y1, len });
    }
  }
  // a station's tracks as world polylines: each platform track end to end, plus the points fanning in at an open end
  yardPolys(Y) {
    if (Y._polys) return Y._polys;
    const out = [], at = (u, v) => [Y.x + Y.ux * u + Y.vx * v, Y.y + Y.uy * u + Y.vy * v];
    const half = Y.Lp / 2 + Y.Lx;
    for (const v of Y.tracks) {
      const L = [];
      if (Y.open['-1']) L.push(...at(-half - Y.Lfan, 0));
      L.push(...at(Y.open['-1'] ? -half : -Y.Lp / 2 - 6, v), ...at(Y.open['1'] ? half : Y.Lp / 2 + 6, v));
      if (Y.open['1']) L.push(...at(half + Y.Lfan, 0));
      out.push(L);
    }
    Y._polys = out;
    return out;
  }
  yardsInRect(x0, y0, x1, y1) { return (this.yards || []).filter(y => y.x1 >= x0 && y.x0 <= x1 && y.y1 >= y0 && y.y0 <= y1); }
  genRails() {
    const S = this.S, rc = this.cities.filter(c => c.rail), seen = new Set(), rails = [];
    for (const c of rc) c.station = this.stationPos(c);
    const add = (a, b) => {
      const key = a.id < b.id ? a.id + ':' + b.id : b.id + ':' + a.id;
      if (seen.has(key)) return;
      seen.add(key);
      const [ax, ay] = a.station, [bx, by] = b.station;
      const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy);
      const n = Math.max(3, Math.ceil(len / 200));
      const amp = Math.min(len * 0.05, 5000), ns = hash3(a.id, b.id, S + 77);
      const nxp = -dy / len, nyp = dx / len;
      const base = t => noise2(t * len / 40000, 3.3, ns) * amp * Math.sin(Math.PI * t) * 1.4;
      // railways can't climb: steer through valleys on a 2 km control grid
      const nc = Math.max(2, Math.ceil(len / 2000)), co = new Float64Array(nc + 1);
      for (let q = 1; q < nc; q++) {
        const t = q / nc, o0 = base(t), x = ax + dx * t + nxp * o0, y = ay + dy * t + nyp * o0, e = this.elev(x, y, 8);
        if (e > 0.006 && e < 0.2) continue;
        const cost = v => (v <= 0.006 ? 1 : v);           // around lakes and bays, through valleys
        let best = cost(e), bo = 0;
        for (const o of [-8000, -4000, -2000, 2000, 4000, 8000]) { const eo = this.elev(x + nxp * o, y + nyp * o, 8), c2 = cost(eo) + Math.abs(o) / 50000; if (c2 < best) { best = c2; bo = o; } }
        co[q] = bo;
      }
      for (let pass = 0; pass < 2; pass++) { const c2 = Float64Array.from(co); for (let q = 1; q < nc; q++) co[q] = (c2[q - 1] + 2 * c2[q] + c2[q + 1]) / 4; }
      let pts = [];
      for (let k = 0; k <= n; k++) {
        const t = k / n, ft = t * nc, qi = Math.min(nc - 1, Math.floor(ft));
        const off = base(t) + co[qi] + (co[qi + 1] - co[qi]) * (ft - qi);
        pts.push(ax + dx * t + nxp * off, ay + dy * t + nyp * off);
      }
      // realism guard: a railway needs gentle gradients (or tunnels), short bridges, no airport or plant in the way,
      // and real curves: long straights joined by arcs of at least ~1.2 km radius (4 km on high-speed lines)
      const hs0 = (a.pop + b.pop) > 2e6, Rmin = hs0 ? 4000 : 1200;
      const o = this.routeOpts(hs0 ? 'hs' : 'rail', { x: ax, y: ay, id: a.id }, { x: bx, y: by, id: b.id }, { exempt: [a, b] });
      const nk = `l${a.id}|${b.id}`, cached = this._net ? this._net.get(nk) : undefined;
      if (cached !== undefined) { this._netOut.set(nk, cached); if (cached === null) return false; pts = Array.from(cached.P); }
      else {
      // several candidate alignments; the one with no site in the way, then the fewest problems and tight curves wins
      const cands = [], Rt = hs0 ? 3000 : 800;
      const cand = P => { const c = this.routeCheck(P, o, -1); cands.push({ P, c, sc: c.score + (c.site ? 1e6 : 0) + this.tightCount(P, Rt) * 150 }); };
      cand(this.routeShape(pts, hs0 ? 400 : 250, Rmin, 200));
      const ok = q => !q.c.bad && q.sc < q.c.score + 150 * 3;
      if (!ok(cands[0])) cand(this.routeShape(pts, 90, Rmin * 0.6, 200));
      if (cands.every(q => q.c.bad)) {
        const f = this.routeFind(ax, ay, bx, by, o, -1);
        if (f) { cand(this.routeShape(f.P, f.g * 0.6, Rmin, 200)); cand(this.routeShape(f.P, f.g * 0.25, Rmin * 0.6, 200)); }
      }
      cands.sort((p2, q2) => p2.sc - q2.sc);
      const F = Float32Array.from(cands[0].P);
      pts = Array.from(F);
      let run = 0, maxRun = 0;
      for (let k = 3; k < pts.length / 2 - 1; k += 3) {
        if (this.elev(pts[k * 2], pts[k * 2 + 1], 9) <= 0) { run += 600; maxRun = Math.max(maxRun, run); } else run = 0;
      }
      if (maxRun > 3000) { this._netOut.set(nk, null); return false; }
      this._netOut.set(nk, { P: F, hp: 0 });
      }
      let x0 = 1e30, y0 = 1e30, x1 = -1e30, y1 = -1e30;
      for (let q = 0; q < pts.length; q += 2) {
        x0 = Math.min(x0, pts[q]); x1 = Math.max(x1, pts[q]); y0 = Math.min(y0, pts[q + 1]); y1 = Math.max(y1, pts[q + 1]);
      }
      const hs = (a.pop + b.pop) > 2e6;
      rails.push({ id: rails.length, a, b, p: new Float64Array(pts), x0, y0, x1, y1, len, hs,
        name: `${a.name} – ${b.name} ${hs ? 'High-Speed Line' : 'Railway'}` });
    };
    // trunk lines between the big cities
    const trunk = rc.filter(c => c.pop >= 250000);
    for (const a of trunk) {
      const near = trunk.filter(b => b !== a).map(b => [b, Math.hypot(b.x - a.x, b.y - a.y)]).filter(p => p[1] < 700000).sort((p, q) => p[1] - q[1]);
      for (let m = 0; m < Math.min(3, near.length); m++) add(a, near[m][0]);
    }
    // main lines and branch lines to the towns
    for (const a of rc) {
      const reach = a.pop >= 40000 ? 260000 : 90000;
      const near = rc.filter(b => b !== a && Math.abs(b.x - a.x) < reach && Math.abs(b.y - a.y) < reach).map(b => [b, Math.hypot(b.x - a.x, b.y - a.y)])
        .filter(p => p[1] < reach).sort((p, q) => p[1] - q[1]);
      for (let m = 0; m < Math.min(a.pop > 500000 ? 3 : a.pop >= 40000 ? 2 : 1, near.length); m++) add(a, near[m][0]);
    }
    // join isolated pieces of the network to the nearest station of a bigger piece
    for (let pass = 0; pass < 3; pass++) {
      const comp = new Map(), adj = new Map();
      for (const r of rails) for (const [u, v] of [[r.a, r.b], [r.b, r.a]]) { if (!adj.has(u.id)) adj.set(u.id, []); adj.get(u.id).push(v); }
      const groups = [];
      for (const c of rc) {
        if (comp.has(c.id)) continue;
        const g = [], st = [c]; comp.set(c.id, groups.length);
        while (st.length) { const u = st.pop(); g.push(u); for (const v of adj.get(u.id) || []) if (!comp.has(v.id)) { comp.set(v.id, groups.length); st.push(v); } }
        groups.push(g);
      }
      if (groups.length < 2) break;
      for (const g of groups) {
        const cand = [];
        for (const a of g) for (const b of rc) if (comp.get(b.id) !== comp.get(a.id)) { const d = Math.hypot(a.x - b.x, a.y - b.y); if (d < 300000) cand.push([d, a, b]); }
        cand.sort((p2, q2) => p2[0] - q2[0]);
        for (const [, a, b] of cand.slice(0, 6)) if (add(a, b) !== false && seen.has(a.id < b.id ? a.id + ':' + b.id : b.id + ':' + a.id) && rails[rails.length - 1] && (rails[rails.length - 1].a === a || rails[rails.length - 1].b === a)) break;
      }
    }
    {
      const idx = new Map(rc.map((c, i) => [c.id, i]));
      // rails are only ever appended: the adjacency grows with them instead of being rebuilt
      const adjCache = rc.map(() => []);
      let seen = 0;
      const edgesOf = () => {
        for (; seen < rails.length; seen++) { const r = rails[seen], i = idx.get(r.a.id), j = idx.get(r.b.id); if (i === undefined || j === undefined) continue; adjCache[i].push([j, r.len * 1.1]); adjCache[j].push([i, r.len * 1.1]); }
        return adjCache;
      };
      this.shortcutNetwork(edgesOf, rc, (a, b) => { const n0 = rails.length; add(a, b); return rails.length > n0; },
        { minPop: 40000, minD: 25000, maxD: 240000, ratio: 1.9, perTown: 2 });
    }
    this.genYards(rails);
    // big-city cores: the line runs underground and surfaces ~500 m before each station
    const q = [0, 0], big = this.cities.filter(c => c.pop >= 300000);
    for (const rl of rails) {
      const P = rl.p, np = P.length / 2, tun = new Uint8Array(np);
      for (let k = 0; k < np; k++) {
        const x = P[k * 2], y = P[k * 2 + 1];
        let c = null;
        for (const b of big) if (Math.abs(b.x - x) < b.R * 1.5 && Math.abs(b.y - y) < b.R * 1.5 && this.inCity(x, y, [b])) { c = b; break; }
        if (!c) continue;
        if (c.station && Math.hypot(x - c.station[0], y - c.station[1]) < 500) continue;
        this.toLocal(c, x, y, q);
        if (this.density(c, q[0], q[1]) > 0.62) tun[k] = 1;
      }
      // no tunnel stubs shorter than 600 m, no daylight gaps shorter than 400 m
      const runs = (val, minLen, set) => {
        for (let k = 0; k < np;) {
          if (tun[k] !== val) { k++; continue; }
          let e = k; while (e < np && tun[e] === val) e++;
          if (e - k < minLen && k > 0 && e < np) for (let q2 = k; q2 < e; q2++) tun[q2] = set;
          k = e;
        }
      };
      runs(0, 2, 1); runs(1, 3, 0);
      // gradient tunnels: wherever the ground is steeper than a train can climb (3 %, 4 % high-speed), bore through
      {
        const lim = (rl.hs ? 0.04 : 0.03) * 0.9, st = new Uint8Array(np);
        for (let k = 1; k < np - 1; k++) {
          if (tun[k]) continue;
          const x = P[k * 2], y = P[k * 2 + 1], tx = P[k * 2 + 2] - P[k * 2 - 2], ty = P[k * 2 + 3] - P[k * 2 - 1], tl = Math.hypot(tx, ty) || 1;
          const e1 = this.elev(x + tx / tl * 500, y + ty / tl * 500, 8), e0 = this.elev(x - tx / tl * 500, y - ty / tl * 500, 8);
          if (e0 > 0.004 && e1 > 0.004 && Math.abs(e1 - e0) * 5200 / 1000 > lim) st[k] = 1;
        }
        for (let k = 0; k < np;) {
          if (!st[k]) { k++; continue; }
          let e = k; while (e < np && st[e]) e++;
          // portals a little beyond the steep ground; very long ones (> 15 km) are left as a steep climb
          if ((e - k) * 200 < 15000) for (let q = Math.max(1, k - 2); q < Math.min(np - 1, e + 2); q++) tun[q] = 1;
          k = e;
        }
      }
      // mountain tunnels: short ridges the line can't go around
      const E = [], step = 5;
      for (let k = 0; k < np; k += step) E.push(this.elev(P[k * 2], P[k * 2 + 1], 9));
      for (let q = 1; q < E.length - 1;) {
        if (E[q] < 0.3) { q++; continue; }
        let e2 = q; while (e2 < E.length - 1 && E[e2] >= 0.3) e2++;
        const climb = Math.max(...E.slice(q, e2)) - Math.min(E[q - 1], E[e2]);
        if (climb > 0.04 && (e2 - q) * step * 200 < 9000) for (let k = (q - 1) * step + 2; k <= Math.min(np - 1, e2 * step - 2); k++) tun[k] = 1;
        q = e2;
      }
      rl.tun = tun;
    }
    this.rails = rails;
    this.railIndex = buildIndex(rails);
  }
  // distance to a railway at ground level or on a bridge (tunnels don't count)
  railSurfDist(x, y) {
    const d = this.railDist(x, y), rl = indexDist.hit, sg = indexDist.seg;
    if (rl && rl.tun && rl.tun[sg] && rl.tun[sg + 1]) return 1e9;
    return d;
  }
  // is (x,y) on a city arterial road?
  onArterial(x, y) {
    const c = this.cityAt(x, y);
    if (!c) return false;
    const l = this.toLocal(c, x, y, [0, 0]), i = Math.floor(l[0] / c.S), j = Math.floor(l[1] / c.S);
    const cl = this.cell(c, i, j);
    if (!cl) return false;
    return l[0] - cl.x0 < this.mainHalf(c, true, i, j) || cl.x1 - l[0] < this.mainHalf(c, true, i + 1, j) || l[1] - cl.y0 < this.mainHalf(c, false, j, i) || cl.y1 - l[1] < this.mainHalf(c, false, j + 1, i);
  }
  // rail points (local coords, every 8 m) that run at ground level through a cell
  cellRailPts(c, cell) {
    if (cell.railPts) return cell.railPts;
    const out = [], q = [0, 0], S = c.S;
    const cp = this.toWorld(c, (cell.x0 + cell.x1) / 2, (cell.y0 + cell.y1) / 2, [0, 0]);
    const reach = S * 0.75 + 80;
    for (const rl of this.railsInRect(cp[0] - reach, cp[1] - reach, cp[0] + reach, cp[1] + reach)) {
      const P = rl.p;
      for (let k = 0; k < P.length / 2 - 1; k++) {
        if (rl.tun[k] && rl.tun[k + 1]) continue;
        const ax = P[k * 2], ay = P[k * 2 + 1], bx = P[k * 2 + 2], by = P[k * 2 + 3];
        if (Math.max(Math.abs(ax - cp[0]), Math.abs(ay - cp[1])) > reach + 220 && Math.max(Math.abs(bx - cp[0]), Math.abs(by - cp[1])) > reach + 220) continue;
        const L = Math.hypot(bx - ax, by - ay), n = Math.ceil(L / 8);
        for (let t = 0; t <= n; t++) {
          const x = ax + (bx - ax) * t / n, y = ay + (by - ay) * t / n;
          if (Math.abs(x - cp[0]) > reach || Math.abs(y - cp[1]) > reach) continue;
          this.toLocal(c, x, y, q);
          if (q[0] > cell.x0 - 20 && q[0] < cell.x1 + 20 && q[1] > cell.y0 - 20 && q[1] < cell.y1 + 20) out.push(q[0], q[1]);
        }
      }
    }
    for (const Y of this.yardsInRect(cp[0] - reach, cp[1] - reach, cp[0] + reach, cp[1] + reach)) for (const L of this.yardPolys(Y)) {
      for (let k = 0; k + 3 < L.length; k += 2) {
        const ax = L[k], ay = L[k + 1], bx = L[k + 2], by = L[k + 3], n = Math.ceil(Math.hypot(bx - ax, by - ay) / 8);
        for (let t = 0; t <= n; t++) {
          const x = ax + (bx - ax) * t / n, y = ay + (by - ay) * t / n;
          if (Math.abs(x - cp[0]) > reach || Math.abs(y - cp[1]) > reach) continue;
          this.toLocal(c, x, y, q);
          if (q[0] > cell.x0 - 20 && q[0] < cell.x1 + 20 && q[1] > cell.y0 - 20 && q[1] < cell.y1 + 20) out.push(q[0], q[1]);
        }
      }
    }
    cell.railPts = out;
    return out;
  }
  railsInRect(x0, y0, x1, y1) { return this.rails.filter(r => r.x1 >= x0 && r.x0 <= x1 && r.y1 >= y0 && r.y0 <= y1); }
  genFerries() {
    const coast = this.cities.filter(c => c.coastal && c.pop >= 40000), out = [], seen = new Set();
    for (const a of coast) {
      const cands = coast.filter(b => b !== a).map(b => [b, Math.hypot(b.x - a.x, b.y - a.y)])
        .filter(p => p[1] > 40000 && p[1] < 320000).sort((p, q) => p[1] - q[1]);
      for (const [b, len] of cands.slice(0, 4)) {
        const key = a.id < b.id ? a.id + ':' + b.id : b.id + ':' + a.id;
        if (seen.has(key)) continue;
        const A = a.port ? { x: a.port.terminal[0], y: a.port.terminal[1] } : a, Bp = b.port ? { x: b.port.terminal[0], y: b.port.terminal[1] } : b;
        let water = 0;
        for (let k = 1; k < 20; k++) if (this.elev(A.x + (Bp.x - A.x) * k / 20, A.y + (Bp.y - A.y) * k / 20, 8) <= 0) water++;
        if (water < 13) continue;
        seen.add(key);
        const pts = [], ns = hash3(a.id, b.id, this.S + 88);
        for (let k = 0; k <= 30; k++) {
          const t = k / 30, off = noise2(t * 2, 0.5, ns) * len * 0.12 * Math.sin(Math.PI * t);
          pts.push(A.x + (Bp.x - A.x) * t - (Bp.y - A.y) / len * off, A.y + (Bp.y - A.y) * t + (Bp.x - A.x) / len * off);
        }
        if (a.port) a.port.ferries = (a.port.ferries || []).concat(b.name);
        if (b.port) b.port.ferries = (b.port.ferries || []).concat(a.name);
        out.push({ a, b, p: new Float64Array(pts), len, name: `Ferry ${a.name} – ${b.name}`,
          x0: Math.min(a.x, b.x) - len * 0.15, x1: Math.max(a.x, b.x) + len * 0.15, y0: Math.min(a.y, b.y) - len * 0.15, y1: Math.max(a.y, b.y) + len * 0.15 });
        break;
      }
    }
    this.ferries = out;
  }
}
