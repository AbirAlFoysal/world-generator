// Lamp posts, where a town would put them: along the kerbs of city streets (tall on main roads, lower on side streets, lanterns
// in old lanes), on squares and car parks, on the lanes, promenades and piers of settlements, and on country roads only where
// they run through a settlement, near a town or over a level crossing. The open countryside stays dark.

import { CS, hex } from './config.js';

const STEEL = hex('#5b6168'), IRON = hex('#2f3a36'), HEAD = hex('#d9dcdf'), GLOW = hex('#fff3c4');
const LIT = /^(village|fishing|resort|rest|toll|hotel|visitor|beach)$/, LIT_HL = /^(hamlet|commuter|market|border|truckstop|military|greenhouse|mining|river|agri)$/;
export const litPlace = p => p.type === 'hl' ? LIT_HL.test(p.kind) : LIT.test(p.type);

// t = { world, meshH, drape, box }
export function createLamps(t) {
  const { world, meshH, drape, box } = t;

  // is there room for a post? nothing built within `m` metres of it
  const free = (out, x, y, m = 0.6) => !out.blds.some(b => { const dx = x - b.x, dy = y - b.y; return Math.abs(dx * b.ux + dy * b.uy) < b.ha + m && Math.abs(-dx * b.uy + dy * b.ux) < b.hc + m; });
  // the roads and railways of a chunk as pieces [ax, ay, bx, by, half width, line], gathered once per chunk
  const M = 30;
  const near = (X0, Y0, ax, ay, bx, by, m) => Math.max(ax, bx) > X0 - m && Math.min(ax, bx) < X0 + CS + m && Math.max(ay, by) > Y0 - m && Math.min(ay, by) < Y0 + CS + m;
  function lines(out, X0, Y0) {
    if (out.lineSegs) return out.lineSegs;
    const S = out.lineSegs = [], add = (P, w, id) => { if (P) for (let k = 0; k + 3 < P.length; k += 2) if (near(X0, Y0, P[k], P[k + 1], P[k + 2], P[k + 3], M)) S.push([P[k], P[k + 1], P[k + 2], P[k + 3], w, id]); };
    for (const r of world.roadsInRect(X0 - 50, Y0 - 50, X0 + CS + 50, Y0 + CS + 50)) add(r.trim || r.pts, world.roadHalf(r), r);
    for (const r of world.railsInRect(X0 - 50, Y0 - 50, X0 + CS + 50, Y0 + CS + 50)) add(r.p, 3.5, r);
    return S;
  }
  const offRoad = (out, X0, Y0, x, y) => lines(out, X0, Y0).every(([ax, ay, bx, by, w]) => { const dx = bx - ax, dy = by - ay, f = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(x - ax - dx * f, y - ay - dy * f) > w + 0.5; });
  // one post at a world point on the ground height g; (dx, dy) = the way its arm reaches. kind: 'arm', 'twin', 'lantern', 'flood'
  function post(out, X0, Y0, x, y, g, dx, dy, H, kind = 'arm') {
    const L = out.lampAt = out.lampAt || [];
    if (L.some(q => Math.abs(q[0] - x) < 5 && Math.abs(q[1] - y) < 5) || !free(out, x, y) || !offRoad(out, X0, Y0, x, y)) return false;
    L.push([x, y]);
    const O = out.obj, X = x - X0, Z = y - Y0, part = (a, ha, hc, y0, y1, col, roof) => box(O, X + dx * a, Z + dy * a, dx, dy, ha, hc, g + y0, g + y1, col, roof);
    if (kind === 'lantern') {
      part(0, 0.13, 0.13, -0.3, 0.5, IRON); part(0, 0.06, 0.06, 0.5, H - 0.55, IRON); part(0, 0.17, 0.17, H - 0.55, H - 0.08, GLOW); part(0, 0.23, 0.23, H - 0.08, H + 0.06, IRON);
    } else {
      const w = H > 15 ? 0.22 : H > 7.5 ? 0.11 : 0.08, a = H > 7.5 ? 2.1 : 1.3;
      part(0, w * 1.6, w * 1.6, -0.4, 0.7, STEEL); part(0, w, w, 0.7, H, STEEL);
      if (kind === 'flood') { part(0, 0.3, 2, H, H + 1.1, STEEL); part(0.35, 0.08, 1.9, H + 0.1, H + 1, GLOW); }
      else for (const e of kind === 'twin' ? [1, -1] : [1]) { part(e * a / 2, a / 2, 0.05, H - 0.1, H, STEEL); part(e * (a + 0.25), 0.42, 0.16, H - 0.14, H + 0.04, HEAD); part(e * (a + 0.25), 0.34, 0.12, H - 0.19, H - 0.14, GLOW); }
    }
    out.blds.push({ x, y, ux: 1, uy: 0, ha: 0.14, hc: 0.14, y0: g - 0.4, y1: g + H, label: kind === 'flood' ? 'Floodlight mast' : 'Street lamp' });
    return true;
  }

  const inPoly = (K, x, y) => { let c = false; for (let i = 0, j = K.length - 1; i < K.length; j = i++) { const a = K[i], b = K[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };

  // the height of the pavement (or the block's own ground) at a world point of a city cell
  function floorOf(c, cl, sg, bases) {
    const p = [0, 0];
    return (x, y) => {
      world.toLocal(c, x, y, p);
      if (cl.net) { for (const b of bases) if (b.covers && b.covers(x, y)) return b.top(x, y); return sg.heightAt(p[0], p[1]) + 0.16; }
      for (const b of bases) { const r = b.rect; if (p[0] >= r[0] && p[0] <= r[2] && p[1] >= r[1] && p[1] <= r[3]) return b.top(x, y); }
      return sg.heightAt(p[0], p[1]);
    };
  }
  // the streets of one city cell: every block has its lamps on its own pavement, just inside the kerb
  function city(out, X0, Y0, c, cl, sg, blocks, bases) {
    const p = [0, 0], net = cl.net, outlines = [];
    if (net) for (const b of net.polys) outlines.push(b.K.map(v => [v[0] + c.x, v[1] + c.y]));
    else for (const base of bases) {
      const [u0, v0, u1, v1] = base.rect, C = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], K = [];
      C.forEach((a, i) => { const b = C[(i + 1) % 4], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 25)); for (let k = 0; k < n; k++) { world.toWorld(c, a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n, p); K.push([p[0], p[1]]); } });
      outlines.push(K);
    }
    const boxOf = K => { const b = [1e18, 1e18, -1e18, -1e18]; for (const q of K) { b[0] = Math.min(b[0], q[0]); b[1] = Math.min(b[1], q[1]); b[2] = Math.max(b[2], q[0]); b[3] = Math.max(b[3], q[1]); } return b; }, B = outlines.map(boxOf);
    const taken = (x, y, me) => outlines.some((K, k) => k !== me && x > B[k][0] && x < B[k][2] && y > B[k][1] && y < B[k][3] && inPoly(K, x, y));
    const mains = world.cellMains(c, cl), half = mains.map(m => net ? m.half : m.car);
    const floor = floorOf(c, cl, sg, bases);
    outlines.forEach((K, me) => {
      let A = 0; const n = K.length, L = [];
      for (let i = 0; i < n; i++) { const a = K[i], b = K[(i + 1) % n]; A += (a[0] - K[0][0]) * (b[1] - K[0][1]) - (b[0] - K[0][0]) * (a[1] - K[0][1]); L.push(Math.hypot(b[0] - a[0], b[1] - a[1])); }
      const sg2 = A > 0 ? 1 : -1; let next = 9;
      for (let i = 0, s = 0; i < n; s += L[i], i++) {
        const a = K[i], b = K[(i + 1) % n], l = L[i]; if (l < 0.01) continue;
        const ux = (b[0] - a[0]) / l, uy = (b[1] - a[1]) / l, ox = uy * sg2, oy = -ux * sg2;      // out over the street
        while (next < s + l) {
          const d = next - s, kx = a[0] + ux * d, ky = a[1] + uy * d;
          world.toLocal(c, kx, ky, p);
          const main = Math.min(p[0] - cl.x0 - half[0], cl.x1 - p[0] - half[1], p[1] - cl.y0 - half[2], cl.y1 - p[1] - half[3]) < 4;
          // on the pavement by the kerb: outside the outline of an irregular block, inside that of a grid block
          const w = net ? ((net.polys[me].K[i][2] || {}).sec || { pave: 0 }).pave : 0, io = net ? Math.max(0.1, w - 0.3) : -0.65;
          const x = kx + ox * io, y = ky + oy * io, old = !main && net && (net.mode === 'lanes' || net.mode === 'terraces');
          const ok = !taken(kx + ox * 2.5, ky + oy * 2.5, me) && !(cl.nearRiver && world.riverDist(kx + ox * 2, ky + oy * 2) < 1) && post(out, X0, Y0, x, y, floor(x, y), ox, oy, main ? 9 : old ? 4 : 6, old ? 'lantern' : 'arm');
          next += ok ? main ? 62 : old ? 60 : 78 : 5;      // no room here: try a little further on
        }
      }
    });
    // squares: lanterns in rows
    blocks.forEach((b, k) => {
      if (b.type !== 'plaza') return;
      const f = world.frame(c, b), [x0, y0, x1, y1] = b.B, nu = Math.floor((x1 - x0 - 8) / 40), nv = Math.floor((y1 - y0 - 8) / 40);
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        world.rigid(f, (x0 + x1) / 2 + (i - nu / 2) * 40, (y0 + y1) / 2 + (j - nv / 2) * 40, p); const x = p[0], y = p[1];
        if (!world.trees(c, b).some(q => { world.rigid(f, q[0], q[1], p); return Math.hypot(p[0] - x, p[1] - y) < 2; })) post(out, X0, Y0, x, y, bases[k].top(x, y), f.ux, f.uy, 4, 'lantern');
      }
    });
  }

  // which points beside country roads are lit: in a settlement, near a town, at a level crossing
  function litAt(X0, Y0, marks) {
    const lots = marks.lots.filter(l => litPlace(l.p)), X = world.crossingsInRect(X0 - 60, Y0 - 60, X0 + CS + 60, Y0 + CS + 60).filter(q => q.kind !== 'foot');
    const towns = world.citiesInRect(X0 - 25000, Y0 - 25000, X0 + CS + 25000, Y0 + CS + 25000);
    const town = (x, y) => towns.some(c => { const d = Math.hypot(c.x - x, c.y - y) || 1, f = Math.min(1, 350 / d); return d < c.R * 2 + 600 && world.inCity(x + (c.x - x) * f, y + (c.y - y) * f, [c]); });
    return (x, y) => lots.some(({ p, e }) => { const dx = x - p.x, dy = y - p.y, u = dx * p.ca + dy * p.sa, v = -dx * p.sa + dy * p.ca; return u > e[0] - 50 && u < e[2] + 50 && v > e[1] - 50 && v < e[3] + 50; }) || X.some(q => Math.hypot(q.x - x, q.y - y) < 35) || town(x, y);
  }
  // country roads: walked from their own start, so the spacing runs on from one chunk to the next
  function roads(out, X0, Y0, marks) {
    const R = world.roadsInRect(X0 - 50, Y0 - 50, X0 + CS + 50, Y0 + CS + 50);
    const lit = litAt(X0, Y0, marks), tolls = world.placesInRect(X0 - 150, Y0 - 150, X0 + CS + 150, Y0 + CS + 150).filter(p => p.type === 'toll' && world.plazaEvent(p)), turns = world.turnsInRect(X0, Y0, X0 + CS, Y0 + CS);
    for (const r of R) {
      if (r.cls > 2) continue;
      const P = r.trim || r.pts, T = r.trimTun, wide = r.cls === 0, gap = wide ? 80 : 72, hw = world.roadHalf(r) + 1.1; if (!P) continue;
      for (let k = 0, s = 0; k + 3 < P.length; k += 2) {
        const ax = P[k], ay = P[k + 1], dx = P[k + 2] - ax, dy = P[k + 3] - ay, l = Math.hypot(dx, dy), s0 = s; s += l;
        if (l < 0.01 || (T && T[k / 2] && T[k / 2 + 1]) || !near(X0, Y0, ax, ay, ax + dx, ay + dy, 15)) continue;
        for (let n = Math.ceil(s0 / gap); n * gap < s; n++) {
          const d = (n * gap - s0) / l;
          for (const sd of wide ? [1, -1] : [n % 2 ? 1 : -1]) {      // both sides of a motorway, else left and right in turn
            const nx = -dy / l * sd, ny = dx / l * sd, x = ax + dx * d + nx * hw, y = ay + dy * d + ny * hw;
            if (x < X0 || x >= X0 + CS || y < Y0 || y >= Y0 + CS || !lit(x, y) || meshH(x, y, 8) < 0.5 || world.riverDist(x, y) < 6 || tolls.some(p => Math.hypot(p.x - x, p.y - y) < 92) || turns.some(t => world.turnCovers(t, x, y, 1))) continue;      // not in the lanes of a toll plaza
            post(out, X0, Y0, x, y, drape(x, y, 8, 1) + 0.05, -nx, -ny, wide ? 11 : 8);
          }
        }
      }
    }
  }
  return { post, city, roads, litAt, offRoad, floorOf };
}
