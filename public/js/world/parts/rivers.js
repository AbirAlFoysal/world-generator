// Rivers: drainage network, distance queries.
// Mixed into World (see ../World.js): `this` is the World instance.

import { RB, RCS, RG, W } from '../config.js';
import { hash3, rnd3, rng } from '../util/hash.js';
import { Heap } from '../util/heap.js';
import { clamp } from '../util/math.js';
import { fbm, noise2 } from '../util/noise.js';
import { buildIndex, indexDist } from '../util/polyline-index.js';

export class RiversMixin {
  // -------------------------------------------------------- rivers
  genRivers() {
    const N = RG, cs = RCS, S = this.S;
    const E = new Float32Array(N * N), Mo = new Float32Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = (i + 0.5) * cs, y = (j + 0.5) * cs, k = j * N + i;
      E[k] = this.elev(x, y, 9); Mo[k] = this.moist(x, y);
    }
    const dir = new Int32Array(N * N).fill(-1), done = new Uint8Array(N * N), H = new Float32Array(N * N);
    const heap = new Heap(), order = [];
    for (let k = 0; k < N * N; k++) if (E[k] <= 0) { done[k] = 1; H[k] = E[k]; heap.push(E[k], k); }
    while (heap.size) {
      const k = heap.pop(); order.push(k);
      const i = k % N, j = (k / N) | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const ni = i + di, nj = j + dj;
        if (ni < 0 || nj < 0 || ni >= N || nj >= N) continue;
        const n = nj * N + ni;
        if (done[n]) continue;
        done[n] = 1; H[n] = Math.max(E[n], H[k] + 1e-6); dir[n] = k; heap.push(H[n], n);
      }
    }
    this.gridE = E;
    const acc = new Float32Array(N * N);
    for (let o = order.length - 1; o >= 0; o--) {
      const k = order[o];
      if (E[k] > 0) { acc[k] += clamp(1 + Mo[k] * 2, 0.25, 2); if (dir[k] >= 0) acc[dir[k]] += acc[k]; }
    }
    // streams start once ~7 cells of rain-weighted catchment drain together; width follows hydraulic
    // geometry (w ∝ Q^0.6): 3 m creeks in the hills, hundreds of metres on the lower course.
    const T = 7;
    const isR = k => E[k] > 0 && acc[k] >= T;
    const up = new Uint8Array(N * N);
    for (let k = 0; k < N * N; k++) if (isR(k) && dir[k] >= 0) up[dir[k]]++;
    const center = k => {
      const i = k % N, j = (k / N) | 0;
      return [(i + 0.5 + (rnd3(i, j, S + 501) - 0.5) * 0.6) * cs, (j + 0.5 + (rnd3(i, j, S + 502) - 0.5) * 0.6) * cs];
    };
    const width = a => clamp(2.6 * Math.pow(a, 0.6), 3, 1400);
    // shared displacement field (identical for every river, so confluences stay joined)
    const disp = (x, y, out) => {
      const nx = x / W * 350, ny = y / W * 350;
      out[0] = x + fbm(nx, ny, 2, S + 601) * 3800 + noise2(x / 2300, y / 2300, S + 603) * 380 + noise2(x / 640, y / 640, S + 605) * 120 + noise2(x / 230, y / 230, S + 607) * 30;
      out[1] = y + fbm(nx + 3.7, ny + 1.9, 2, S + 602) * 3800 + noise2(x / 2300 + 5.1, y / 2300 + 2.3, S + 604) * 380 + noise2(x / 640 + 7.7, y / 640 + 3.1, S + 606) * 120 + noise2(x / 230 + 4.4, y / 230 + 9.9, S + 608) * 30;
      return out;
    };
    const vis = new Uint8Array(N * N), ctl = new Map(), rivers = [];
    const finish = (pts, ws, extra) => {
      let x0 = 1e30, y0 = 1e30, x1 = -1e30, y1 = -1e30;
      for (let q = 0; q < pts.length; q += 2) { x0 = Math.min(x0, pts[q]); x1 = Math.max(x1, pts[q]); y0 = Math.min(y0, pts[q + 1]); y1 = Math.max(y1, pts[q + 1]); }
      let mw = 0; for (const v of ws) mw = Math.max(mw, v);
      const rv = Object.assign({ id: rivers.length, p: new Float64Array(pts), w: new Float32Array(ws), x0, y0, x1, y1, maxW: mw, name: null }, extra);
      rivers.push(rv);
      return rv;
    };
    // the longest course to the sea is traced first, so it owns the trunk (and its name)
    const toOut = new Int32Array(N * N);
    for (const k of order) if (dir[k] >= 0) toOut[k] = toOut[dir[k]] + 1;
    const srcs = [];
    for (let k = 0; k < N * N; k++) if (isR(k) && !up[k]) srcs.push(k);
    srcs.sort((a, b) => toOut[b] - toOut[a] || a - b);
    for (const src of srcs) {
      const cells = [];
      let k = src, join = -1;
      for (;;) {
        cells.push(k);
        if (E[k] <= 0) break;
        if (vis[k] && cells.length > 1) { join = k; break; }
        vis[k] = 1;
        if (dir[k] < 0) break;
        k = dir[k];
      }
      if (cells.length < 3) continue;
      // control points, smoothed (removes the grid's 45° zig-zag); confluence = receiver's own control point
      const raw = cells.map(center), cp = raw.map(q => q.slice());
      for (let q = 1; q < raw.length - 1; q++) { cp[q][0] = raw[q - 1][0] * 0.25 + raw[q][0] * 0.5 + raw[q + 1][0] * 0.25; cp[q][1] = raw[q - 1][1] * 0.25 + raw[q][1] * 0.5 + raw[q + 1][1] * 0.25; }
      if (join >= 0 && ctl.has(join)) cp[cp.length - 1] = ctl.get(join).slice();
      const kl = cells[cells.length - 1];
      if (E[kl] <= 0) cp[cp.length - 1] = [(kl % N + 0.5) * cs, (((kl / N) | 0) + 0.5) * cs];   // the mouth sits on a true sea cell
      for (let q = 0; q < cells.length; q++) if (!ctl.has(cells[q])) ctl.set(cells[q], cp[q]);
      const toSea = E[cells[cells.length - 1]] <= 0;
      const cw = cells.map((c, q) => width(acc[c] || acc[cells[Math.max(0, q - 1)]]));
      if (toSea) cw[cw.length - 1] = cw[cw.length - 2];
      const pts = [], ws = [], o = [0, 0], rr = rng(hash3(src, 77, S + 640));
      const nLeg = cp.length - 1;
      for (let s2 = 0; s2 < nLeg; s2++) {
        const [ax, ay] = cp[s2], [bx, by] = cp[s2 + 1];
        const L = Math.hypot(bx - ax, by - ay) || 1, nx = -(by - ay) / L, ny = (bx - ax) / L;
        const wa = cw[s2], wb = cw[s2 + 1], wm = (wa + wb) / 2;
        // meanders: wavelength ≈ 11 widths, strongest on flat lowland, none in steep valleys
        // gentle gradient → meanders (plateau rivers meander too); steep mountain reaches stay straight
        const ea = Math.max(0, E[cells[s2]]), eb = Math.max(0, E[cells[s2 + 1]] || 0), drop = Math.max(0, ea - eb);
        const flat = clamp(1 - (drop - 0.006) / 0.035, 0, 1) * clamp(1 - (Math.max(ea, eb) - 0.5) / 0.15, 0, 1);
        const lam = Math.max(11 * wm, 420), nh = Math.max(1, Math.round(L / (lam / 2)));
        const amps = []; for (let h = 0; h < nh; h++) amps.push(flat * Math.min(lam * 0.3, wm * (1.2 + rr() * 2.2)) * (0.45 + rr() * 0.75));
        const n = Math.max(2, Math.ceil(L / (flat > 0.15 ? Math.min(160, lam / 12) : 160)));
        const estuary = toSea && s2 === nLeg - 1;
        for (let t = 0; t < n; t++) {
          const u = t / n, hu = u * nh, h = Math.min(nh - 1, Math.floor(hu));
          const off = amps[h] * Math.sin(Math.PI * hu) * (1 + 0.25 * Math.sin(2 * Math.PI * hu));   // slightly skewed loops
          const px = ax + (bx - ax) * u + nx * off, py = ay + (by - ay) * u + ny * off;
          disp(px, py, o);
          if (estuary) { o[0] = o[0] + (px - o[0]) * u; o[1] = o[1] + (py - o[1]) * u; }   // wobble fades out at the mouth
          pts.push(o[0], o[1]);
          const w0 = wa + (wb - wa) * u;
          ws.push(w0); void estuary;
        }
      }
      const last = cp[cp.length - 1];
      if (toSea) { o[0] = last[0]; o[1] = last[1]; } else disp(last[0], last[1], o);
      pts.push(o[0], o[1]); ws.push(toSea ? cw[cw.length - 1] * 3.2 : cw[cw.length - 1]);
      if (toSea) {
        // the mouth must really meet the sea: cut where the river first reaches it, or carry on downhill until it does
        const n2 = pts.length / 2, wetAt = q => this.elev(pts[q * 2], pts[q * 2 + 1], 9) <= 0;
        let cut = -1;
        for (let q = Math.floor(n2 * 0.6); q < n2; q++) if (wetAt(q)) { cut = q; break; }
        if (cut >= 0) { pts.length = (cut + 1) * 2; ws.length = cut + 1; }
        else {
          let x = pts[pts.length - 2], y = pts[pts.length - 1], a = Math.atan2(y - pts[pts.length - 3], x - pts[pts.length - 4]);
          const w0 = ws[ws.length - 1];
          for (let q = 0; q < 250; q++) {
            let best = a, be = 1e9;
            for (const da of [-0.5, -0.25, 0, 0.25, 0.5]) { const e = this.elev(x + Math.cos(a + da) * 400, y + Math.sin(a + da) * 400, 9) + Math.abs(da) * 0.004; if (e < be) { be = e; best = a + da; } }
            a = a * 0.4 + best * 0.6; x += Math.cos(a) * 160; y += Math.sin(a) * 160;
            pts.push(x, y); ws.push(w0);
            if (this.elev(x, y, 9) <= 0) { pts.push(x + Math.cos(a) * 300, y + Math.sin(a) * 300); ws.push(w0); break; }
          }
        }
        // estuary flare over the last ~6 km
        const m = ws.length, fl = Math.min(m - 1, 38);
        const base = ws[Math.max(0, m - 1 - fl)];
        for (let q = 0; q <= fl; q++) { const u = q / fl; ws[m - 1 - fl + q] = Math.max(ws[m - 1 - fl + q] * 0 + base * (1 + 2.2 * u * u), 0); }
      }
      const rv = finish(pts, ws, { legs: cells.length, kind: cw[cw.length - 1] < 12 ? 'stream' : 'river' });
      // deltas: big rivers split into distributary arms where they reach a low coast
      if (toSea && cw[cw.length - 1] >= 55 && pts.length > 120) {
        const si = Math.max(0, (pts.length >> 1) - Math.round(12000 / 160)) * 2;   // ≈ 12 km upstream of the mouth
        const sx = pts[si], sy = pts[si + 1], ex = pts[pts.length - 2], ey = pts[pts.length - 1];
        if (this.elev(sx, sy, 10) < 0.1) {
          const base = Math.atan2(ey - sy, ex - sx), dl = Math.hypot(ex - sx, ey - sy);
          for (const side of [-1, 1]) {
            const a = base + side * (0.45 + rr() * 0.3), dp = [sx, sy], dw = [cw[cw.length - 1] * (0.25 + rr() * 0.15)];
            let x = sx, y = sy, wet = false;
            for (let q = 1; q < 170; q++) {
              const turn = side * 0.25 * Math.sin(q / 9);
              x += Math.cos(a - side * q * 0.004 + turn) * 160; y += Math.sin(a - side * q * 0.004 + turn) * 160;
              dp.push(x, y); dw.push(dw[0] * (1 + q / 200));
              if (q * 160 > dl * 0.5 && this.elev(x, y, 10) <= 0) { wet = true; break; }
            }
            if (wet) finish(dp, dw, { legs: 2, kind: 'delta', parent: rv.id });
          }
        }
      }
    }
    this.rivers = rivers;
    this.riverIndex = buildIndex(rivers);
  }
  riverDist(x, y) { return indexDist(this.riverIndex, this.rivers, x, y, 0); }
  railDist(x, y) { return this.rails.length ? indexDist(this.railIndex, this.rails, x, y, 5) : 1e9; }
  riversInRect(x0, y0, x1, y1) {
    return this.rivers.filter(r => r.x1 >= x0 && r.x0 <= x1 && r.y1 >= y0 && r.y0 <= y1);
  }
  riverPointIn(x0, y0, x1, y1, minW) {
    let best = null, bd = 1e30;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    for (let bj = Math.floor(y0 / RB); bj <= Math.floor(y1 / RB); bj++)
      for (let bi = Math.floor(x0 / RB); bi <= Math.floor(x1 / RB); bi++) {
        const b = this.riverIndex.get(bi + bj * 4096);
        if (!b) continue;
        for (let t = 0; t < b.length; t += 2) {
          const r = this.rivers[b[t]], s = b[t + 1];
          if (r.w[s] < minW) continue;
          const x = r.p[s * 2], y = r.p[s * 2 + 1];
          if (x < x0 || x > x1 || y < y0 || y > y1) continue;
          const d = Math.hypot(x - cx, y - cy);
          if (d < bd) { bd = d; best = [x, y, r.w[s]]; }
        }
      }
    return best;
  }
}
