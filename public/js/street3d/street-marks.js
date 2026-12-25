// What is painted and built on the streets of towns, in 3D: parking bays, cycle and bus lanes, lane and centre lines, raised dividers,
// zebra crossings, stop lines and arrows. Where they go comes from world.streetRuns (../world/parts/road-sections.js).
// Everything is cut along the triangles of the street surface, so it lies on it exactly, whatever the slope.

import { CONTROLS } from '../world/index.js';
import { hex } from './config.js';
import { ASPHALT, KIND } from './palette.js';

const ASPH = ASPHALT, BIKE = { red: hex('#8f5a50'), green: hex('#56795a') }, BUS = hex('#7d5450'), WHITE = hex('#eceae4'), LAWN = hex('#7fae5c'), STONE = hex('#b9b5ac'), KERB = hex('#8f8c86'), PAVE = hex('#c3beb4');
const PIECE = 12, LIFT = 0.045;
// arrows on the road, 4 m long: [along the way, to the right of it]
const SHAFT = [[-2, -0.08], [0.4, -0.08], [0.4, 0.08], [-2, 0.08]], HEAD = [[0.4, -0.38], [2, 0], [0.4, 0.38]];
const turn = s => [[[-0.6, 0.08 * -s], [-0.05, 0.62 * s], [0.12, 0.62 * s], [-0.3, 0.08 * -s]], [[-0.45, 0.6 * s], [0.03, 1.15 * s], [0.5, 0.6 * s]]];

export function createStreetMarks(t) {
  const { world, hill } = t, q = [0, 0];

  // a convex polygon [[x, y, u, v]] cut into the triangles of a cell's street surface: put(points [[x, height, y, u, v]], normal)
  function lay(sg, c, K, lift, put) {
    let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; const W1 = sg.nx + 1, sx = sg.nx / (sg.x1 - sg.x0), sy = sg.ny / (sg.y1 - sg.y0);
    for (const v of K) { world.toLocal(c, v[0], v[1], q); const a = (q[0] - sg.x0) * sx, b = (q[1] - sg.y0) * sy; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }
    a0 = Math.max(0, Math.floor(a0 - 0.02)); a1 = Math.min(sg.nx - 1, Math.floor(a1 + 0.02)); b0 = Math.max(0, Math.floor(b0 - 0.02)); b1 = Math.min(sg.ny - 1, Math.floor(b1 + 0.02));
    for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) {
      const i = b * W1 + a, A = sg.G[i], B = sg.G[i + 1], C = sg.G[i + W1 + 1], D = sg.G[i + W1];
      for (const T of [[A, B, C], [A, C, D]]) {
        const [P, Q, S] = T, det = (Q[0] - P[0]) * (S[2] - P[2]) - (S[0] - P[0]) * (Q[2] - P[2]); if (Math.abs(det) < 1e-6) continue;
        let R = K;
        for (let e = 0; e < 3 && R.length > 2; e++) {
          const m = T[e], n = T[(e + 1) % 3], ex = n[0] - m[0], ey = n[2] - m[2], N = [], D2 = R.map(v => (ex * (v[1] - m[2]) - ey * (v[0] - m[0])) * det);
          for (let k = 0; k < R.length; k++) { const j = (k + 1) % R.length, u = R[k], v = R[j], su = D2[k], sv = D2[j]; if (su >= 0) N.push(u); if ((su >= 0) !== (sv >= 0)) { const f = su / (su - sv); N.push(u.map((x, z) => x + (v[z] - x) * f)); } }
          R = N;
        }
        if (R.length < 3) continue;
        const h1 = Q[1] - P[1], h2 = S[1] - P[1], gx = (h1 * (S[2] - P[2]) - h2 * (Q[2] - P[2])) / det, gy = (h2 * (Q[0] - P[0]) - h1 * (S[0] - P[0])) / det, l = Math.hypot(gx, 1, gy);
        put(R.map(v => [v[0], P[1] + gx * (v[0] - P[0]) + gy * (v[1] - P[2]) + lift, v[1], v[2], v[3]]), [-gx / l, 1 / l, -gy / l]);
      }
    }
  }

  function city(out, X0, Y0, c, cl, sg) {
    const rule = world.trafficControl(c, cl).ends;
    const F = out.flat, O = out.obj, { runs, edges } = world.streetRuns(c, cl), H = (x, y) => { world.toLocal(c, x, y, q); return sg.heightAt(q[0], q[1]); };
    const paint = (K, col, m0, m1, mw, lift = LIFT, kind = KIND.STREET) => lay(sg, c, K, lift, (R, n) => {
      for (let k = 1; k + 1 < R.length; k++) for (const v of [R[0], R[k], R[k + 1]]) F.v(v[0] - X0, v[1], v[2] - Y0, n[0], n[1], n[2], col, m0, m1, kind, mw, v[3], v[4]);
    });
    for (const g of [...runs, ...edges]) {
      const { parts: P, from, L, sec, side } = g, N = P.length, outer = g.outer !== undefined;
      if (!side.length || L + g.e0 + g.e1 < 5) continue;
      const D = P[0].kerb, fwd = P[0].ox * P[0].uy - P[0].oy * P[0].ux > 0;      // fwd: the traffic at this kerb goes along the run
      // the point s along the kerb line and d out from the kerb; bends are mitred
      const J = (k, d) => { if (k === 0) return [P[0].a[0] + P[0].ox * d, P[0].a[1] + P[0].oy * d]; if (k === N) { const z = P[N - 1]; return [z.b[0] + z.ox * d, z.b[1] + z.oy * d]; } const a = P[k - 1], b = P[k], m = d / (1 + a.ox * b.ox + a.oy * b.oy); return [b.a[0] + (a.ox + b.ox) * m, b.a[1] + (a.oy + b.oy) * m]; };
      const at = (s, d) => {
        let k = 0; while (k < N - 1 && from[k + 1] < s) k++;
        const z = P[k], e = D + d, f = (s - from[k]) / z.L;
        if (s < 0) { const a = J(0, e); return [a[0] + z.ux * s, a[1] + z.uy * s]; }
        if (s > L) { const b = J(N, e); return [b[0] + z.ux * (s - L), b[1] + z.uy * (s - L)]; }
        const a = J(k, e), b = J(k + 1, e); return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
      };
      const wetAt = s => { if (!outer) return false; const m = at(s, 0); return world.elev(m[0], m[1], 12) <= 0.0008 || (cl.nearRiver && world.riverDist(m[0], m[1]) < 4) || (cl.nearPort && c.port && t.landmarks.inPort(c.port, m[0], m[1])); };
      // the marks keep back from the crossing: behind a zebra where main roads meet, a little way elsewhere
      const z0 = g.main && g.x0 ? 5.2 : g.x0 ? 2 : 0.6, z1 = g.main && g.x1 ? 5.2 : g.x1 ? 2 : 0.6;
      const lo = (d, z = z0) => -g.e0 + g.c0 * d + z, hi = (d, z = z1) => L + g.e1 - g.c1 * d - z;
      if (sec.steps) { if (g.first) hill.stairway(out, X0, Y0, at, -g.e0, L + g.e1, sec.car, H); continue; }      // stairs, from one street to the next
      // a strip between d = a and b from s0 to s1 (true ends slanted with the crossing when given null)
      const strip = (a, b, s0, s1, each) => {
        const A0 = s0 === null ? lo(a) : s0, B0 = s0 === null ? lo(b) : s0, A1 = s1 === null ? hi(a) : s1, B1 = s1 === null ? hi(b) : s1; if (A1 - A0 < 0.3 || B1 - B0 < 0.3) return;
        const cuts = [], i0 = Math.max(A0, B0), i1 = Math.min(A1, B1); for (let k = 1; k < N; k++) if (from[k] > i0 + 0.2 && from[k] < i1 - 0.2) cuts.push(from[k]);
        for (let s = Math.ceil(i0 / PIECE) * PIECE; s < i1 - 0.5; s += PIECE) if (s > i0 + 0.5) cuts.push(s);
        cuts.sort((x, y) => x - y);
        let pa = A0, pb = B0; for (const s of [...cuts, null]) { const na = s === null ? A1 : s, nb = s === null ? B1 : s; if (na - pa < 0.05 && nb - pb < 0.05) continue; if (!wetAt((na + pa) / 2)) each(pa, na, pb, nb); pa = na; pb = nb; }
      };
      const ribbon = (a, b, s0, s1, col, m1, mw) => strip(a, b, s0, s1, (pa, na, pb, nb) => paint([[...at(pa, a), pa, 0], [...at(na, a), na, 0], [...at(nb, b), nb, b - a], [...at(pb, b), pb, b - a]], col, (b - a) * 20, m1, mw));
      // a raised strip with kerbs: a divider, the verge beside a cycle track, the pavement on the outer side of the last road
      const raised = (a, b, col, walls, z) => {
        strip(a, b, z ? null : -g.e0, z ? null : L + g.e1, (pa, na, pb, nb) => {
          paint([[...at(pa, a), 0, 0], [...at(na, a), 0, 0], [...at(nb, b), 0, 0], [...at(pb, b), 0, 0]], col, 0, 0, 0, 0.16, 0);
          for (const [d, p, n, on] of [[a, pa, na, walls & 1], [b, pb, nb, walls & 2]]) if (on) for (let k = 0, m = Math.max(1, Math.ceil((n - p) / 4)); k < m; k++) {
            const x = at(p + (n - p) * k / m, d), y = at(p + (n - p) * (k + 1) / m, d), i = at(p + (n - p) * (k + 0.5) / m, (a + b) / 2), h0 = H(x[0], x[1]), h1 = H(y[0], y[1]);
            const X = x[0] - X0, Y = x[1] - Y0, Z = y[0] - X0, W = y[1] - Y0, dn = d < 0 ? 0.9 : 0.1, A = [X, h0 - dn, Y], C = [Z, h1 + 0.16, W], mid = [i[0] - X0, (h0 + h1) / 2, i[1] - Y0];      // sloping with the street
            O.triC(A, [Z, h1 - dn, W], C, KERB, ...mid); O.triC(A, C, [X, h0 + 0.16, Y], KERB, ...mid);
          }
        });
        if (z) for (const e of [0, 1]) { const x = at(e ? hi(a) : lo(a), a), y = at(e ? hi(b) : lo(b), b), i = at(L / 2, (a + b) / 2), h = [H(x[0], x[1]), H(y[0], y[1])]; if (hi(b) - lo(b) > 0.3) O.wall(x[0] - X0, x[1] - Y0, y[0] - X0, y[1] - Y0, Math.min(...h) - 0.1, Math.max(...h) + 0.16, KERB, 0, 0, 0, i[0] - X0, i[1] - Y0); }
      };
      const yellow = world.streetYellow(sec) ? 16 : 0;
      let d = 0, first = -1; const lanes = side.filter(b => b.t === 'lane').length;
      for (const b of side) {
        const e = d + b.w;
        if (b.t === 'park') {      // bays of 6 m, none near the corners
          const n = Math.floor((L - 6) / 6) * 6;
          if (n > 6) ribbon(d, e, 6, n, ASPH, 0, 0);
        } else if (b.t === 'bike') ribbon(d, e, null, null, yellow ? BIKE.green : BIKE.red, 0, 2);
        else if (b.t === 'bus') ribbon(d, e, null, null, BUS, 0, 3);
        else if (b.t === 'verge') raised(d, e, LAWN, 3, true);
        else if (first < 0) first = d;
        d = e;
      }
      if (lanes) {
        const e = first + lanes * side.find(b => b.t === 'lane').w, line = sec.centre === 'dash' ? (g.first ? 5 : 4) : sec.centre === 'double' ? 6 : sec.centre === 'median' ? 7 : 4;
        if (lanes > 1 || line !== 4) ribbon(first, e, null, null, ASPH, lanes, line + yellow);
        const w = (e - first) / lanes, ctl = (rule.get(g) || [])[fwd ? 1 : 0], stop = (fwd ? g.x1 : g.x0) || ctl === 'signals' || ctl === 'stop', zebra = g.main && (fwd ? g.x1 : g.x0), painted = ctl === undefined ? 'line' : ctl === 'go' ? '' : CONTROLS[ctl].paint, end = dd => fwd ? hi(dd) : lo(dd), sg2 = fwd ? 1 : -1, from0 = side.some(b => b.t === 'bus') ? first - side.find(b => b.t === 'bus').w : first;
        const bar = (a, b) => paint([[...at(end(a), a), 0, 0], [...at(end(a) - sg2 * 0.4, a), 0, 0], [...at(end(b) - sg2 * 0.4, b), 0, 0], [...at(end(b), b), 0, 0]], WHITE, 0, 0, 9, LIFT + 0.015);
        if (stop && painted && L > 12 && !wetAt(end(first))) { if (painted === 'line') bar(from0, e - 0.1); else for (let a = from0 + 0.15; a + 0.5 < e; a += 0.8) bar(a, a + 0.5); }      // a stop line, or the dashes of a give-way line
        // arrows: which lane goes where, before a crossing of main roads; the way through a one-way street
        const arrow = (s, dd, kinds) => { for (const K of kinds.flatMap(k => k === 'on' ? [SHAFT, HEAD] : k === 'left' ? [SHAFT, ...turn(-1)] : turn(1))) paint(K.map(([u, v]) => [...at(s + sg2 * u, dd - v), 0, 0]), WHITE, 0, 0, 9, LIFT + 0.015); };
        if (zebra && lanes > 1 && L > 60) for (let k = 0; k < lanes; k++) { const dd = first + (k + 0.5) * w, s = end(dd) - sg2 * 9; if (!wetAt(s)) arrow(s, dd, k === lanes - 1 ? ['left'] : k === 0 && from0 === first ? ['on', 'right'] : ['on']); }
        if (!sec.B.length && L > 30) arrow(fwd ? 14 : L - 14, first + w / 2, ['on']);
      }
      if (sec.med) raised(sec.car - sec.med / 2, sec.car, sec.med >= 2 ? LAWN : STONE, 1, true);
      // zebras where two main roads meet
      if (g.main) for (const e of [0, 1]) if (e ? g.x1 : g.x0) {
        const b = sec.car - sec.med / 2, s = dd => e ? hi(dd, 0.9) : lo(dd, 0.9), k = e ? -3.2 : 3.2; if (wetAt(s(0))) continue;
        paint([[...at(s(0), 0), 0, 0], [...at(s(0) + k, 0), 3.2, 0], [...at(s(b) + k, b), 3.2, b], [...at(s(b), b), 0, b]], ASPH, b * 20, 0, 8, LIFT + 0.01);
      }
      if (outer) raised(-sec.pave, 0, PAVE, 3, false);
    }
  }
  return { city };
}
