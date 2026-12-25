// Streets that are level from side to side, however the hill leans. A street takes the height of the ground under its middle line for
// its whole width, pavements included: its upper side is cut into the slope, its lower side stands on a fill. The slope is taken up
// between the streets, by terraces and retaining walls (hillside.js).
// The terrain itself is a fixed grid, so under steep town cells, which the street surface and the plots cover completely, it is
// sunk out of the way (`sink`); `landH` is the land as it was.

import { clamp } from './config.js';

const SINK = 12, MARGIN = 14, KEEP = 24, STEEP = 0.045, ease = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

// t = { world, landH, meshH, cityList }
export function createStreetLevels({ world, landH, meshH, cityList }) {
  // may the terrain under a street cell be sunk? Not at quays, nor on level ground; { roads: the pieces of country road that reach into it }
  const canSink = (c, cl) => {
    if (cl._sink !== undefined) return cl._sink;
    if (cl.kind !== 'urban' || cl.nearPort || world.cellSlope(c, cl.i, cl.j) < STEEP) return cl._sink = null;
    const P = [[0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0.5]].map(([a, b]) => world.toWorld(c, cl.x0 + (cl.x1 - cl.x0) * a, cl.y0 + (cl.y1 - cl.y0) * b, [0, 0]).slice()), roads = [];
    const x0 = Math.min(...P.map(p => p[0])) - 30, y0 = Math.min(...P.map(p => p[1])) - 30, x1 = Math.max(...P.map(p => p[0])) + 30, y1 = Math.max(...P.map(p => p[1])) + 30;
    for (const r of world.roadsInRect(x0, y0, x1, y1)) { const T = r.trim || r.pts, w = world.roadHalf(r) + KEEP; for (let k = 0; k + 3 < T.length; k += 2) if (Math.max(T[k], T[k + 2]) > x0 && Math.min(T[k], T[k + 2]) < x1 && Math.max(T[k + 1], T[k + 3]) > y0 && Math.min(T[k + 1], T[k + 3]) < y1) roads.push([T[k], T[k + 1], T[k + 2] - T[k], T[k + 3] - T[k + 1], w]); }
    return cl._sink = { roads };
  };
  // where a shore, river, railway or country road needs the terrain it stays as it is
  const needed = (cl, S, x, y) => landH(x, y) < 6 || (cl.nearRiver && world.riverDist(x, y) < KEEP) || (cl.nearRail && world.railDist(x, y) < KEEP) || S.roads.some(([a, b, dx, dy, w]) => { const f = clamp(((x - a) * dx + (y - b) * dy) / (dx * dx + dy * dy || 1), 0, 1); return Math.hypot(x - a - dx * f, y - b - dy * f) < w; });
  const near = new Map(), q = [0, 0];
  // how far the terrain is lowered at a point
  function sink(x, y) {
    const k = Math.floor(x / 1024) * 65536 + Math.floor(y / 1024); let L = near.get(k); if (!L) { if (near.size > 4000) near.clear(); const X = Math.floor(x / 1024) * 1024, Y = Math.floor(y / 1024) * 1024; near.set(k, L = cityList(X, Y, X + 1024, Y + 1024)); }
    for (const c of L) {
      world.toLocal(c, x, y, q); const u = q[0], v = q[1], S = c.S; if (!world.cell(c, Math.floor(u / S), Math.floor(v / S))) continue;
      for (const [a, b] of [[0, 0], [MARGIN, MARGIN], [-MARGIN, MARGIN], [MARGIN, -MARGIN], [-MARGIN, -MARGIN]]) { const cl = world.cell(c, Math.floor((u + a) / S), Math.floor((v + b) / S)); if (!cl || !canSink(c, cl)) return 0; }
      const cl = world.cell(c, Math.floor(u / S), Math.floor(v / S)); return needed(cl, canSink(c, cl), x, y) ? 0 : SINK;
    }
    return 0;
  }

  // the level of a street at a point of its middle line, (ux, uy) along it: the land there, evened out over 24 m, and where the
  // terrain could not be sunk raised to clear it (3 m at most)
  function level(x, y, ux, uy, half) {
    let h = 0; for (const s of [-12, -6, 0, 6, 12]) h += landH(x + ux * s, y + uy * s) / 5; h += 0.15;
    let up = 0; for (const e of [-1, -0.5, 0, 0.5, 1]) up = Math.max(up, meshH(x - uy * half * e, y + ux * half * e, 8) + 0.15 - h); return h + Math.min(up, 3);
  }
  // half the width of a main road at s along it: the wider one where two stretches meet, so that all cells there agree
  const mainHalf = (c, vert, line, s) => { const S = c.S, a = Math.floor(s / S), f = s - a * S; let h = world.mainSection(c, vert, line, a).half; if (f < 15) h = Math.max(h, world.mainSection(c, vert, line, a - 1).half); if (f > S - 15) h = Math.max(h, world.mainSection(c, vert, line, a + 1).half); return h; };
  const p = [0, 0], p2 = [0, 0], FADE = 12;
  // [weight 0-1, level] of the main roads round cell cl at (lx, ly)
  function mains(c, cl, lx, ly, memo) {
    let tm = 0, sw = 0, sl = 0;
    for (const [vert, line] of [[true, cl.i], [true, cl.i + 1], [false, cl.j], [false, cl.j + 1]]) {
      const at = line * c.S, d = Math.abs((vert ? lx : ly) - at); if (d > 70) continue; const s = vert ? ly : lx, key = `${vert ? 1 : 0},${line},${s}`; let m = memo.get(key);
      if (!m) { const half = mainHalf(c, vert, line, s); world.toWorld(c, vert ? at : s, vert ? s : at, p); world.toWorld(c, vert ? at : s + 1, vert ? s + 1 : at, p2); const l = Math.hypot(p2[0] - p[0], p2[1] - p[1]) || 1; memo.set(key, m = [half, level(p[0], p[1], (p2[0] - p[0]) / l, (p2[1] - p[1]) / l, half)]); }
      const half = m[0], t = 1 - ease((d - half - 1) / FADE); if (t <= 0) continue; const w = t * (1e-3 + (1 - clamp(d / (half + 1 + FADE), 0, 1)) ** 2);
      sw += w; sl += w * m[1]; tm = Math.max(tm, t);
    }
    return sw ? [tm, sl / sw] : [0, 0];
  }
  // the heights of the street surface at the nodes G ([x, h, y, , lx, ly]) of a cell: W1 nodes a row, axis-aligned from (x0, y0) in steps (sx, sy)
  function shape(c, cl, G, W1, x0, y0, sx, sy, bridge) {
    const N = G.length, sw = new Float64Array(N), sl = new Float64Array(N), st = new Float64Array(N), H = G.length / W1;
    const sides = cl.net && world.cellSlope(c, cl.i, cl.j) > 0.02 ? world.streetRuns(c, cl).runs : [];
    for (const g of sides) {
      if (g.main || g.sec.steps || !g.parts) continue;
      g.parts.forEach((l, k) => {
        const e = l.kerb + g.sec.car, half = g.sec.half, a = k ? 0 : -Math.max(0, g.e0), z = l.L + (k === g.parts.length - 1 ? Math.max(0, g.e1) : 0), n = Math.max(1, Math.ceil((z - a) / 6)), at = s => [l.a[0] + l.ux * s + l.ox * e, l.a[1] + l.uy * s + l.oy * e], Z = [];
        for (let i = 0; i <= n; i++) { const m = at(a + (z - a) * i / n); Z.push(level(m[0], m[1], l.ux, l.uy, half)); }
        const A = at(a), B = at(z), R = half + 7, u0 = [0, 0], u1 = [0, 0]; world.toLocal(c, A[0], A[1], u0); world.toLocal(c, B[0], B[1], u1);
        const i0 = Math.max(0, Math.floor((Math.min(u0[0], u1[0]) - R - 4 - x0) / sx)), i1 = Math.min(W1 - 1, Math.ceil((Math.max(u0[0], u1[0]) + R + 4 - x0) / sx)), j0 = Math.max(0, Math.floor((Math.min(u0[1], u1[1]) - R - 4 - y0) / sy)), j1 = Math.min(H - 1, Math.ceil((Math.max(u0[1], u1[1]) + R + 4 - y0) / sy));
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
          const K = j * W1 + i, v = G[K], dx = v[0] - A[0], dy = v[2] - A[1], s = clamp(dx * l.ux + dy * l.uy, 0, z - a), d = Math.hypot(dx - l.ux * s, dy - l.uy * s), t = 1 - ease((d - half - 2) / 5); if (t <= 0) continue;
          const f = Math.min(n - 1e-6, s / (z - a) * n), m = Math.floor(f), w = t * (1e-3 + (1 - clamp(d / R, 0, 1)) ** 2); sw[K] += w; sl[K] += w * (Z[m] + (Z[m + 1] - Z[m]) * (f - m)); st[K] = Math.max(st[K], t);
        }
      });
    }
    const memo = new Map();
    for (let K = 0; K < N; K++) {
      const v = G[K]; if (bridge(v)) continue; const [tm, lm] = mains(c, cl, v[4], v[5], memo), sunk = landH(v[0], v[2]) - meshH(v[0], v[2], 8) > 4;
      let h = sunk ? landH(v[0], v[2]) + 0.15 : v[1]; if (sw[K]) h += (sl[K] / sw[K] - h) * st[K]; h += (lm - h) * tm; v[1] = sunk ? h : Math.max(h, v[1]);
    }
  }
  return { sink, shape };
}
