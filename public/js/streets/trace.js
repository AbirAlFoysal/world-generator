// Evenly spaced streets that follow a direction field (after Chen et al. 2008, "Interactive Procedural Street Modeling").
// Two families of lines: family 0 runs along the field, family 1 across it.

import { cross } from './geom.js';

export class LineHash {
  constructor(cell) { this.cell = cell; this.m = new Map(); this.n = 0; }
  add(x, y, fam, line, s) {
    const k = Math.floor(x / this.cell) * 1e6 + Math.floor(y / this.cell), l = this.m.get(k), e = [x, y, fam, line, s];
    if (l) l.push(e); else this.m.set(k, [e]);
  }
  // is a point of the same family nearer than d? (for the line itself, only parts more than `own` metres back count)
  near(x, y, fam, d, line, s, own) {
    const C = this.cell, i0 = Math.floor((x - d) / C), i1 = Math.floor((x + d) / C), j0 = Math.floor((y - d) / C), j1 = Math.floor((y + d) / C), d2 = d * d;
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const l = this.m.get(i * 1e6 + j);
      if (l) for (const e of l) {
        if (e[2] !== fam) continue;
        const dx = e[0] - x, dy = e[1] - y;
        if (dx * dx + dy * dy < d2 && (e[3] !== line || Math.abs(e[4] - s) > own)) return e;
      }
    }
    return null;
  }
}

// o: { angle(x, y), ok(x, y, fam), sep(fam, x, y), seeds: [[x, y, fam]...], hash, h (step), cls, maxLen(fam, x, y), minLen, limit, minR (tightest bend, m) }
export function traceLines(o) {
  const { angle, ok, sep, hash, h } = o, tight = Math.cos(h / (o.minR || 1)), lines = [], Q = o.seeds.slice();
  for (let qi = 0; qi < Q.length && lines.length < (o.limit || 1e5); qi++) {
    const [sx, sy, fam] = Q[qi];
    if (!ok(sx, sy, fam)) continue;
    const d0 = sep(fam, sx, sy);
    if (hash.near(sx, sy, fam, d0 * 0.93, -1, 0, 0)) continue;
    const id = hash.n++, max = o.maxLen ? o.maxLen(fam, sx, sy) : 1e9;
    const dir = (x, y, px, py) => {
      const a = angle(x, y) + (fam ? Math.PI / 2 : 0), ux = Math.cos(a), uy = Math.sin(a);
      return ux * px + uy * py < 0 ? [-ux, -uy] : [ux, uy];
    };
    const side = [], loose = [];
    let closed = false;
    hash.add(sx, sy, fam, id, 0);
    for (const sg of [1, -1]) {
      const pts = [];
      side.push(pts);
      if (closed) break;
      const a0 = angle(sx, sy) + (fam ? Math.PI / 2 : 0);
      let x = sx, y = sy, px = Math.cos(a0) * sg, py = Math.sin(a0) * sg, s = 0;
      let open = false;                                                       // stopped in the open, not at the border
      while (s < max / 2) {
        open = true;
        const [mx, my] = dir(x, y, px, py), [ux, uy] = dir(x + mx * h / 2, y + my * h / 2, px, py);
        if (s > 0 && ux * px + uy * py < tight) break;                       // the field swirls here: no road bends this hard
        const nx = x + ux * h, ny = y + uy * h;
        s += h;
        if (!ok(nx, ny, fam)) { pts.push([nx, ny]); open = false; break; }                      // one step over the edge, so it meets the border
        const d = sep(fam, nx, ny), e = hash.near(nx, ny, fam, d * 0.55, id, s * sg, d * 2.5);
        if (e) { if (e[3] === id && Math.abs(e[4] - s * sg) > d * 5 && Math.hypot(e[0] - x, e[1] - y) < h * 3) { closed = true; open = false; pts.push([e[0], e[1]]); } break; }
        pts.push([nx, ny]);
        hash.add(nx, ny, fam, id, s * sg);
        x = nx; y = ny; px = ux; py = uy;
      }
      if (open) loose.push([x, y, px, py, 2.6 * Math.max(sep(0, x, y), sep(1, x, y))]);
    }
    const pts = [...side[1].reverse(), [sx, sy], ...side[0]];
    if (pts.length * h < (o.minLen || 0)) continue;
    lines.push({ pts, cls: o.cls, fam, id, loose });
    pushSeeds(Q, pts, fam, sep);
  }
  return lines;
}
// Loose ends: a road that stopped in the open goes straight on to the first road it meets. Without this every such road is
// pruned back to its last junction, and where several stop near each other the area between them is never enclosed.
export function joinLoose(lines, ok, h) {
  const C = 80, grid = new Map(), out = [];
  const walk = (a, b, f) => {
    const i0 = Math.floor(Math.min(a[0], b[0]) / C), i1 = Math.floor(Math.max(a[0], b[0]) / C), j0 = Math.floor(Math.min(a[1], b[1]) / C), j1 = Math.floor(Math.max(a[1], b[1]) / C);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) f(i * 1e6 + j);
  };
  const add = (a, b, cls) => { const s = [a, b, cls]; walk(a, b, k => { const l = grid.get(k); if (l) l.push(s); else grid.set(k, [s]); }); };
  for (const L of lines) for (let i = 0; i + 1 < L.pts.length; i++) add(L.pts[i], L.pts[i + 1]);
  for (const L of lines) for (const [x, y, dx, dy, len] of L.loose || []) {
    const a = [x, y];
    let end = 0, hit = false;
    for (let s = 0; s < len && !hit; s += h) {
      const p = [x + dx * (s + 0.01), y + dy * (s + 0.01)], q = [x + dx * (s + h), y + dy * (s + h)];
      let t = 2;
      walk(p, q, k => { for (const g of grid.get(k) || []) { const c = cross(p, q, g[0], g[1]); if (c && c[0] < t && s + c[0] * h > 0.5) t = c[0]; } });
      if (t <= 1) { hit = true; end = s + t * h; } else if (!ok(q[0], q[1], L.fam)) break;
    }
    if (!hit) continue;
    const b = [x + dx * (end + 0.6), y + dy * (end + 0.6)];
    out.push({ pts: [a, b], cls: L.cls, fam: L.fam }); add(a, b);
  }
  return out;
}
// new seeds: parallel neighbours on both sides, and cross streets along the line
export function pushSeeds(Q, pts, fam, sep) {
  let run = 0, next = 0;
  for (let i = 0; i + 1 < pts.length; i++) {
    const [x, y] = pts[i], dx = pts[i + 1][0] - x, dy = pts[i + 1][1] - y, l = Math.hypot(dx, dy) || 1;
    if (i % 4 === 0) { const d = sep(fam, x, y); Q.push([x - dy / l * d, y + dx / l * d, fam], [x + dy / l * d, y - dx / l * d, fam]); }
    if (run >= next) { Q.push([x, y, 1 - fam]); next = run + sep(1 - fam, x, y); }
    run += l;
  }
}
