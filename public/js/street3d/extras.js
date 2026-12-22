// 3D for everything the map draws that the city, road and farm builders do not: sea ports (quays, piers, cranes, container
// stacks, ships, marinas), the big sites (airports, army bases, power stations, wind and solar farms, dams), every
// countryside and hinterland place with its grounds, and the paved and planted shapes inside city facility blocks.
// Pure geometry like chunk-builder.js, which creates one of these with its own helpers (H).

import { SHAPE_COL } from '../render/palette.js';
import { CS, hex } from './config.js';
import { KIND, WATER } from './palette.js';

const HC = new Map(), C = h => { let c = HC.get(h); if (!c) { c = hex(h); HC.set(h, c); } return c; };
const BOX = ['#d9534f', '#3a7bd5', '#f0ad4e', '#5cb85c', '#8e6fc1', '#e8e2d6'];
const GW = { h: '#e8dcc6', c: '#efe9dc', f: '#b8a27c', i: '#c9c7c2', g: '#dfeef0', t: '#efe2cc', s: '#eadbc2' }, GR = { h: '#a9472f', f: '#7a4a32', g: '#cfe3e6', i: '#8d9196', t: '#8a4b38' };
// city-block shapes that stand up: their height above the block (the rest lie flat on it)
const TALL = { shed: 3, tank: 7, xfmr: 3, bus: 3.2, box0: 2.6, box1: 2.6, box2: 2.6, box3: 2.6, ride: 4, canopy: 0 };

export function makeExtras(H) {
  const { world, meshH, box, building, blob } = H;
  const gnd = (x, y) => Math.max(meshH(x, y, 8), meshH(x, y, 16));
  const inC = (X0, Y0, x, y) => x >= X0 && x < X0 + CS && y >= Y0 && y < Y0 + CS;
  // a thing placed by (x, y, ca, sa): its own (u, v) to the world
  const W = (o, u, v) => [o.x + u * o.ca - v * o.sa, o.y + u * o.sa + v * o.ca];
  // keep wild trees (chunk-builder buildTrees, 8 m occupancy grid) off a rect of a thing's ground, with a margin m
  let OCC = null;
  function occRect(X0, Y0, o, u0, v0, u1, v1, m = 3) {
    if (!OCC) return;
    let bx0 = 1e9, by0 = 1e9, bx1 = -1e9, by1 = -1e9;
    for (const [u, v] of [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]) { const p = W(o, u, v); bx0 = Math.min(bx0, p[0]); bx1 = Math.max(bx1, p[0]); by0 = Math.min(by0, p[1]); by1 = Math.max(by1, p[1]); }
    const i0 = Math.max(0, Math.floor((bx0 - m - X0) / 8)), i1 = Math.min(63, Math.floor((bx1 + m - X0) / 8)), j0 = Math.max(0, Math.floor((by0 - m - Y0) / 8)), j1 = Math.min(63, Math.floor((by1 + m - Y0) / 8));
    const e = m + 5.7;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const dx = X0 + i * 8 + 4 - o.x, dy = Y0 + j * 8 + 4 - o.y, u = dx * o.ca + dy * o.sa, v = -dx * o.sa + dy * o.ca;
      if (u > u0 - e && u < u1 + e && v > v0 - e && v < v1 + e) OCC[j * 64 + i] = 1;
    }
  }
  // a flat sheet over the ground (or at a fixed level), cut into cells; only cells centred in this chunk are drawn
  function sheet(F, X0, Y0, o, u0, v0, u1, v1, col, lift, cell, level = null, minH = -1e9) {
    const nu = Math.max(1, Math.ceil((u1 - u0) / cell)), nv = Math.max(1, Math.ceil((v1 - v0) / cell)), c = C(col);
    const hAt = (x, y) => (level !== null ? level : Math.max(gnd(x, y), minH)) + lift;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a0 = u0 + (u1 - u0) * i / nu, a1 = u0 + (u1 - u0) * (i + 1) / nu, b0 = v0 + (v1 - v0) * j / nv, b1 = v0 + (v1 - v0) * (j + 1) / nv;
      const m = W(o, (a0 + a1) / 2, (b0 + b1) / 2);
      if (!inC(X0, Y0, m[0], m[1])) continue;
      const P = [[a0, b0], [a1, b0], [a1, b1], [a0, b1]].map(([u, v]) => { const p = W(o, u, v); return [p[0] - X0, hAt(p[0], p[1]), p[1] - Y0]; });
      F.quad(P[0], P[1], P[2], P[3], c);
    }
  }
  // a solid slab (quay, pier, jetty) from below the sea bed up to `top`, in cells; walkable (the camera stands on it)
  let SURF = null;
  function slab(O, X0, Y0, o, u0, v0, u1, v1, col, top, cell = 30) {
    const nu = Math.max(1, Math.ceil((u1 - u0) / cell)), nv = Math.max(1, Math.ceil((v1 - v0) / cell)), c = C(col), du = (u1 - u0) / nu, dv = (v1 - v0) / nv;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const u = u0 + du * (i + 0.5), v = v0 + dv * (j + 0.5), m = W(o, u, v);
      if (!inC(X0, Y0, m[0], m[1])) continue;
      let g = -1e9, lo = 1e9;
      for (const [a, b] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5], [0, 0]]) { const q = W(o, u + du * a, v + dv * b), h = gnd(q[0], q[1]); g = Math.max(g, h); lo = Math.min(lo, h); }
      const tp = Math.max(top, g + 0.3);
      box(O, m[0] - X0, m[1] - Y0, o.ca, o.sa, du / 2, dv / 2, Math.min(lo, 0) - 3, tp, c);
      if (SURF) for (const [a, b] of [[0, 0], [-0.3, -0.3], [0.3, -0.3], [0.3, 0.3], [-0.3, 0.3]]) { const q = W(o, u + du * a, v + dv * b); SURF.push(q[0], q[1], Math.max(du, dv) * 0.45, tp); }
    }
  }
  // an upright cylinder (silo, cooling tower, stack, dome base), open or capped
  function cyl(O, X0, Y0, x, y, r, y0, y1, col, n = 14, cap = true) {
    const c = C(col), cx = x - X0, cz = y - Y0;
    for (let k = 0; k < n; k++) {
      const a = k / n * Math.PI * 2, b = (k + 1) / n * Math.PI * 2;
      O.wall(cx + Math.cos(a) * r, cz + Math.sin(a) * r, cx + Math.cos(b) * r, cz + Math.sin(b) * r, y0, y1, c, 0, 0, 0, cx, cz);
      if (cap) O.tri([cx, y1, cz], [cx + Math.cos(a) * r, y1, cz + Math.sin(a) * r], [cx + Math.cos(b) * r, y1, cz + Math.sin(b) * r], c);
    }
  }
  // a flat disc on the ground
  function disc(F, X0, Y0, x, y, r, col, lift, n = 16) {
    const c = C(col), h = gnd(x, y) + lift, cx = x - X0, cz = y - Y0;
    for (let k = 0; k < n; k++) {
      const a = k / n * Math.PI * 2, b = (k + 1) / n * Math.PI * 2;
      F.tri([cx, h, cz], [cx + Math.cos(a) * r, h, cz + Math.sin(a) * r], [cx + Math.cos(b) * r, h, cz + Math.sin(b) * r], c);
    }
  }
  const bldg = (out, X0, Y0, o, u0, v0, u1, v1, floors, label, g, floor = null, fh = 3.2, style = null) => {
    const u = (u0 + u1) / 2, v = (v0 + v1) / 2, [x, y] = W(o, u, v);
    if (!inC(X0, Y0, x, y)) return;
    const ha = Math.abs(u1 - u0) / 2, hc = Math.abs(v1 - v0) / 2;
    const g0 = floor !== null ? Math.max(floor, H.drape(x, y, 8, Math.max(ha, hc) * 0.7)) : H.drape(x, y, 8, Math.max(ha, hc) * 0.7), top = g0 + (floors || 1) * fh + 1.2;
    building(out, X0, Y0, x, y, o.ca, o.sa, ha, hc, g0 - 1.5, top, C(GW[g] || '#d9d4cb'), C(GR[g] || '#6a6c70'), null,
      `${label || 'Building'} · ${floors || 1} floor${(floors || 1) > 1 ? 's' : ''} · ${Math.round(top - g0)} m`, g0, { floors: floors || 1, style: style !== null ? style : g === 'h' ? 0 : g === 'c' ? 1 : g === 'i' ? 4 : 3, front: -1, gable: g === 'h' || g === 'f' });
  };
  // a boat or ship: hull along its axis (ux, uy), with a cabin or superstructure
  function vessel(O, X0, Y0, x, y, ux, uy, len, beam, kind) {
    if (!inC(X0, Y0, x, y)) return;
    const cx = x - X0, cz = y - Y0, big = len > 60;
    const hull = kind === 'ferry' ? '#eef0f3' : big ? '#3b4656' : '#f7f7f5', dk = big ? 2.2 + len / 60 : 0.9;
    box(O, cx, cz, ux, uy, len / 2, beam / 2, -1.5, dk, C(hull), C(big ? '#8a3d34' : '#d9d4c8'));
    if (big) {
      const st = -len / 2 + len * 0.12;
      if (kind === 'ferry') box(O, cx, cz, ux, uy, len * 0.36, beam * 0.42, dk, dk + 10, C('#ffffff'), C('#d5d8de'));
      else {
        box(O, cx + ux * st, cz + uy * st, ux, uy, len * 0.05, beam * 0.45, dk, dk + 16, C('#f4f4f2'), C('#c9cbd0'));
        if (kind === 'container ship') for (let a = st + len * 0.08; a < len / 2 - len * 0.08; a += 14) box(O, cx + ux * a, cz + uy * a, ux, uy, 6, beam * 0.42, dk, dk + 5 + ((Math.abs(a) * 7) % 3) * 2.6, C(BOX[Math.floor(Math.abs(a)) % 6]));
      }
    } else box(O, cx - ux * len * 0.1, cz - uy * len * 0.1, ux, uy, len * 0.18, beam * 0.3, dk, dk + 1.4, C('#ffffff'), C('#5d7590'));
  }

  // ---------------------------------------------------------------- sea ports
  function ports(out, X0, Y0, s) {
    const F = out.flat, O = out.obj;
    for (const p of world.portsInRect(X0 - 1500, Y0 - 1500, X0 + CS + 1500, Y0 + CS + 1500)) {
      const L = world.portLayout(p), X = L.X, o = p;
      // the quay stands 2.4 m over the sea and just over the ground where it reaches the land (each 30 m cell its own top)
      const Q = 2.4, qh = (x, y) => Math.max(Q, H.drape(x, y, 8, 15) + 0.3);
      for (const a of X.quay) { slab(O, X0, Y0, o, a[0], a[1], a[2], a[3], '#b9b6bf', Q); occRect(X0, Y0, o, a[0], a[1], a[2], a[3]); }
      for (const a of X.piers) slab(O, X0, Y0, o, a[0], a[1], a[2], a[3], '#aca8b4', Q - 0.4, 20);
      for (const a of X.lots) sheet(F, X0, Y0, o, a[0], a[1], a[2], a[3], '#9d9b98', 0.35, 30, null, Q);
      for (const a of X.pontoons) slab(O, X0, Y0, o, a[0], a[1], a[2], a[3], '#8a6d4b', 0.6, 15);
      if (s <= 8) for (const b of X.boxes) {
        const [x, y] = W(o, (b[0] + b[2]) / 2, (b[1] + b[3]) / 2);
        if (inC(X0, Y0, x, y)) { const q = qh(x, y); box(O, x - X0, y - Y0, o.ca, o.sa, (b[2] - b[0]) / 2, (b[3] - b[1]) / 2, q, q + 2.6 * (1 + ((b[0] * 13 + b[1] * 7) & 3) % 3), C(BOX[b[4]])); }
      }
      for (const u of X.cranes) {
        for (const du of [0, 14]) {
          for (const v of [25, 55]) { const [x, y] = W(o, u + du, v); if (inC(X0, Y0, x, y)) { const q = qh(x, y); box(O, x - X0, y - Y0, o.ca, o.sa, 0.8, 0.8, q, q + 40, C('#c8453b')); } }
          const [x, y] = W(o, u + du, 55);
          if (inC(X0, Y0, x, y)) { const q = qh(x, y); box(O, x - X0, y - Y0, -o.sa, o.ca, 52, 0.9, q + 38, q + 42, C('#c8453b')); }   // the boom, out over the water
        }
      }
      for (const [u, v, len, beam, kind] of X.ships) {
        const [x, y] = W(o, u, v);
        vessel(O, X0, Y0, x, y, o.ca, o.sa, len, beam, /ferry/.test(kind || '') ? 'ferry' : kind);
      }
      if (s <= 8) for (const [u, v, len] of X.boats) { const [x, y] = W(o, u, v); vessel(O, X0, Y0, x, y, -o.sa, o.ca, len, len / 3); }
      for (const b of L.B) bldg(out, X0, Y0, o, b[0], b[1], b[2], b[3], b[4], b[5], b[6], Q + 0.3);
    }
  }

  // ---------------------------------------------------------------- sites: airports, army bases, power, wind, solar, dams
  function sites(out, X0, Y0, s) {
    const F = out.flat, O = out.obj;
    for (const st of world.sitesInRect(X0 - 4000, Y0 - 4000, X0 + CS + 4000, Y0 + CS + 4000)) {
      const o = st, w = st.w, h = st.h, t = st.type, cell = s <= 8 ? 24 : 48;
      if (t !== 'wind' && t !== 'hydro') occRect(X0, Y0, o, -w / 2, -h / 2, w / 2, h / 2, 0);
      if (t === 'airport' || t === 'airfield') {
        const intl = t === 'airport', runways = intl ? [[-h * 0.22, w * 0.84, 0], [h * 0.06, w * 0.68, w * 0.06]] : [[-h * 0.12, w * 0.86, 0]];
        sheet(F, X0, Y0, o, -w * 0.28, h * (intl ? 0.18 : 0.16), w * 0.28, h * 0.33, '#8e8d93', 0.3, cell);        // apron
        const tv = runways[0][0] + h * 0.09;
        sheet(F, X0, Y0, o, -w * 0.4, tv - 12, w * 0.4, tv + 12, '#6d6c72', 0.32, cell);                         // taxiway
        for (const f of [-0.3, 0, 0.3]) sheet(F, X0, Y0, o, w * f - 12, runways[0][0], w * f + 12, h * 0.2, '#6d6c72', 0.32, cell);
        for (const [v, len, du] of runways) {
          sheet(F, X0, Y0, o, du - len / 2, v - 30, du + len / 2, v + 30, '#55555b', 0.36, cell);
          if (s <= 16) for (let a = du - len / 2 + 80; a < du + len / 2 - 110; a += 55) sheet(F, X0, Y0, o, a, v - 0.6, a + 30, v + 0.6, '#f2f2f2', 0.42, 40);
        }
        bldg(out, X0, Y0, o, -w * 0.2, h * 0.33, w * 0.2, h * 0.41, 3, intl ? 'Airport terminal' : 'Terminal', 't', null, 5, 3);
        for (let q = 0; q < (intl ? 3 : 1); q++) bldg(out, X0, Y0, o, w * 0.3 + q * 110, h * 0.18, w * 0.3 + q * 110 + 80, h * 0.3, 4, 'Hangar', 'i', null, 5, 4);
        const [tx, ty] = W(o, w * 0.24 + 9, h * 0.34 + 9);
        if (inC(X0, Y0, tx, ty)) { const g = gnd(tx, ty); cyl(O, X0, Y0, tx, ty, 4, g - 1, g + 34, '#d8d6dc', 10); box(O, tx - X0, ty - Y0, o.ca, o.sa, 7, 7, g + 34, g + 40, C('#7e98b5'), C('#4b5563')); }
        sheet(F, X0, Y0, o, -w * 0.12, h * 0.42, w * 0.12, h * 0.48, '#a3a19e', 0.25, cell);                       // car park
      } else if (t === 'military') {
        sheet(F, X0, Y0, o, w * 0.05, -h * 0.25, w * 0.32, h * 0.2, '#cbbda6', 0.25, cell);
        sheet(F, X0, Y0, o, w * 0.36, -h * 0.45, w * 0.48, h * 0.45, '#9fbf86', 0.2, cell);
        sheet(F, X0, Y0, o, -w * 0.45, h * 0.25, -w * 0.05, h * 0.44, '#a9a7ad', 0.25, cell);
        for (let a = -w * 0.44; a < -w * 0.02; a += 95) for (let b = -h * 0.42; b < h * 0.2; b += 38) bldg(out, X0, Y0, o, a, b, a + 70, b + 16, 2, 'Barracks', 'c', null, 3.2, 1);
      } else if (t === 'power' || t === 'nuclear') {
        const nuc = t === 'nuclear';
        if (nuc) bldg(out, X0, Y0, o, -w * 0.42, h * 0.05, -w * 0.05, h * 0.3, 6, 'Turbine hall', 'i', null, 5, 4);
        else { bldg(out, X0, Y0, o, -w * 0.4, -h * 0.35, w * 0.05, h * 0.05, 6, 'Power station hall', 'i', null, 5, 4); }
        if (!nuc) { const [x, y] = W(o, w * 0.105, -h * 0.365); if (inC(X0, Y0, x, y)) { const g = gnd(x, y); cyl(O, X0, Y0, x, y, 5, g - 1, g + 140, '#b9b4ad', 10); } }
        const towers = nuc ? [0, 1].map(q => [w * 0.15 + q * 170, h * 0.2, 70, 150]) : [0, 1, 2].map(q => [-w * 0.3 + q * 130, h * 0.28, 48, 95]);
        for (const [u, v, r, ht] of towers) { const [x, y] = W(o, u, v); if (inC(X0, Y0, x, y)) { const g = gnd(x, y); cyl(O, X0, Y0, x, y, r, g - 2, g + ht, '#cfcbd4', 20, false); cyl(O, X0, Y0, x, y, r * 0.9, g - 2, g + ht - 4, '#a8a4ad', 20, false); } }
        if (nuc) for (let q = 0; q < 2; q++) { const [x, y] = W(o, -w * 0.3 + q * 120, -h * 0.15); if (inC(X0, Y0, x, y)) { const g = gnd(x, y); cyl(O, X0, Y0, x, y, 30, g - 1, g + 40, '#c9c4d6', 18, false); blob(O, x - X0, g + 40, y - Y0, 30, 22, 30, C('#c9c4d6'), () => 0.5, 10); } }
        if (!nuc && s <= 16) for (let a = w * 0.15; a < w * 0.45; a += 25) sheet(F, X0, Y0, o, a - 1, -h * 0.1, a + 1, h * 0.4, '#8f8b98', 0.3, 40);
      } else if (t === 'wind') {
        const rot = (st.seed % 628) / 100;
        for (let a = -w * 0.45; a <= w * 0.45; a += 400) for (let b = -h * 0.4; b <= h * 0.4; b += 450) {
          const [x, y] = W(o, a + ((b / 450) % 2) * 200, b);
          if (!inC(X0, Y0, x, y)) continue;
          const g = gnd(x, y), hub = g + 90, cx = x - X0, cz = y - Y0;
          cyl(O, X0, Y0, x, y, 2.2, g - 1, hub, '#f3f4f6', 10);
          box(O, cx, cz, o.ca, o.sa, 5, 1.8, hub - 1.8, hub + 1.8, C('#eceef1'));
          // three blades in the vertical plane across the wind (o.ca, o.sa)
          const px = -o.sa, pz = o.ca, hx = cx + o.ca * 5.5, hz = cz + o.sa * 5.5;
          for (let q = 0; q < 3; q++) {
            const an = rot + q * 2.094, dx = Math.cos(an) * px, dy = Math.sin(an), dz = Math.cos(an) * pz, nx = -Math.sin(an) * px, ny = Math.cos(an), nz = -Math.sin(an) * pz;
            const A = [hx + nx * 1.2, hub + ny * 1.2, hz + nz * 1.2], B = [hx - nx * 1.2, hub - ny * 1.2, hz - nz * 1.2], T = [hx + dx * 55, hub + dy * 55, hz + dz * 55];
            O.tri(A, B, T, C('#f6f7f8'));
          }
        }
      } else if (t === 'solar') {
        for (let b = -h * 0.45; b < h * 0.45; b += 12) sheet(F, X0, Y0, o, -w * 0.46, b, w * 0.46, b + 6, '#2b3d63', 1.4, s <= 8 ? 40 : 80);
      } else if (t === 'hydro') {
        const [ax, ay] = W(o, -w * 0.1, -h / 2), [bx, by] = W(o, -w * 0.1, h / 2), mx = (ax + bx) / 2, my = (ay + by) / 2;
        if (inC(X0, Y0, mx, my)) {
          let lo = 1e9; for (let k = 0; k <= 10; k++) lo = Math.min(lo, gnd(ax + (bx - ax) * k / 10, ay + (by - ay) * k / 10));
          const top = Math.max(gnd(ax, ay), gnd(bx, by), lo + 20), L = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / L, uy = (by - ay) / L;
          box(O, mx - X0, my - Y0, ux, uy, L / 2, 7, lo - 4, top, C('#a9a6ae'));
          // the reservoir behind it: a water surface a few metres under the crest, over the drowned valley
          const lv = top - 4, Lr = w * 2.4 + 300, Wd = h * 0.75, N = 48, cu = -w * 0.1 - Lr / 2, P = [];
          for (let q = 0; q < N; q++) {
            const tt = q / N * Math.PI * 2, wob = 1 + 0.1 * Math.sin(tt * 5 + st.seed);
            const u = Math.min(cu + Math.cos(tt) * Lr / 2 * wob, -w * 0.1 - 8), v = Math.sin(tt) * Wd * wob * (0.55 + 0.45 * Math.sin(tt / 2 + 0.6));
            const p = W(o, u, v); P.push([p[0] - X0, lv, p[1] - Y0]);
          }
          const c0 = W(o, cu, 0), Cc = [c0[0] - X0, lv, c0[1] - Y0];
          for (let q = 0; q < N; q++) F.tri(Cc, P[q], P[(q + 1) % N], WATER, KIND.WATER, 0);
        }
        bldg(out, X0, Y0, o, w * 0.05, -h * 0.12, w * 0.35, h * 0.12, 3, 'Power house', 'i', null, 5, 4);
      }
      bldg(out, X0, Y0, o, 10, h / 2 - 14, 22, h / 2 - 4, 1, 'Gatehouse', 'c');
    }
  }

  // ---------------------------------------------------------------- countryside and hinterland places: buildings and grounds
  function places(out, X0, Y0, s) {
    const F = out.flat, O = out.obj;
    for (const pl of world.placesInRect(X0 - 600, Y0 - 600, X0 + CS + 600, Y0 + CS + 600)) {
      let L; try { L = world.placeLayout(pl); } catch (e) { continue; }
      if (!L || !L.B) continue;
      const X = L.X || {}, o = pl, cell = 16;
      for (const b of L.B) occRect(X0, Y0, o, b[0], b[1], b[2], b[3], 4);
      for (const k of ['lots', 'paved', 'fill', 'pens', 'sand', 'pier', 'racks']) for (const a of X[k] || []) occRect(X0, Y0, o, a[0], a[1], a[2], a[3], 1);
      if (s <= 8) {
        for (const a of X.lots || []) sheet(F, X0, Y0, o, a[0], a[1], a[2], a[3], '#a3a19e', 0.12, cell);
        for (const a of X.paved || []) sheet(F, X0, Y0, o, a[0], a[1], a[2], a[3], '#c9c3b8', 0.12, cell);
        for (const a of X.sand || []) sheet(F, X0, Y0, o, a[0], a[1], a[2], a[3], '#e8d9a8', 0.08, cell, null, 0.05);
        for (const a of X.green || []) sheet(F, X0, Y0, o, a[0], a[1], a[2], a[3], '#8fc27a', 0.1, cell);
        for (const a of X.fill || []) sheet(F, X0, Y0, o, a[0], a[1], a[2], a[3], a[4], 0.1, cell);
        for (const a of X.pens || []) sheet(F, X0, Y0, o, a[0], a[1], a[2], a[3], a[4], 0.1, cell);
        for (const a of X.racks || []) { const [x, y] = W(o, (a[0] + a[2]) / 2, (a[1] + a[3]) / 2); if (inC(X0, Y0, x, y)) { const g = gnd(x, y); box(O, x - X0, y - Y0, o.ca, o.sa, (a[2] - a[0]) / 2, (a[3] - a[1]) / 2, g, g + 1.6, C('#b9a27f')); } }
        for (const [u, v, r, col] of X.round || []) { const [x, y] = W(o, u, v); if (inC(X0, Y0, x, y)) disc(F, X0, Y0, x, y, r, col, 0.12); }
        for (const [u, v, c] of X.umbrellas || []) { const [x, y] = W(o, u, v); if (inC(X0, Y0, x, y)) { const g = gnd(x, y); box(O, x - X0, y - Y0, 1, 0, 0.05, 0.05, g, g + 2.2, C('#ffffff')); box(O, x - X0, y - Y0, 1, 0, 1.3, 1.3, g + 2.1, g + 2.3, C(['#e74c3c', '#f1c40f', '#3498db', '#2ecc71', '#ffffff'][c % 5])); } }
        for (const [u, v] of X.tents || []) { const [x, y] = W(o, u, v); if (inC(X0, Y0, x, y)) { const g = gnd(x, y); box(O, x - X0, y - Y0, o.ca, o.sa, 2, 1.6, g, g + 1.6, C('#e7d9b5'), C('#c9a96b')); } }
        for (const [u, v, len, a] of X.boats || []) { const [x, y] = W(o, u, v), an = Math.atan2(o.sa, o.ca) + (a || 0); vessel(O, X0, Y0, x, y, Math.cos(an), Math.sin(an), len, len / 3); }
        for (const a of X.pier || []) slab(O, X0, Y0, o, a[0], a[1], a[2], a[3], '#9c7b55', 1.2, 12);
      }
      // buildings (hinterland and village places drew theirs in the chunk builder before: now every kind of place does)
      for (const b of L.B) bldg(out, X0, Y0, o, b[0], b[1], b[2], b[3], b[4], b[5], b[6]);
    }
  }

  // ---------------------------------------------------------------- paved and planted shapes inside city facility blocks
  function blockExtras(out, X0, Y0, c, b, base, f) {
    const ex = b.extra;
    if (!ex) return;
    const F = out.flat, O = out.obj, p = [0, 0];
    const at = (u, v) => { world.rigid(f, u, v, p); return [p[0], p[1]]; };
    const flat = (u0, v0, u1, v1, col, lift, ell) => {
      const c2 = C(col), n = ell ? 16 : 0;
      if (ell) {
        const cu = (u0 + u1) / 2, cv = (v0 + v1) / 2, ru = (u1 - u0) / 2, rv = (v1 - v0) / 2, m = at(cu, cv), M = [m[0] - X0, base.top(m[0], m[1]) + lift, m[1] - Y0];
        for (let k = 0; k < n; k++) {
          const a = k / n * Math.PI * 2, bb = (k + 1) / n * Math.PI * 2, A = at(cu + Math.cos(a) * ru, cv + Math.sin(a) * rv), B = at(cu + Math.cos(bb) * ru, cv + Math.sin(bb) * rv);
          F.tri(M, [A[0] - X0, base.top(A[0], A[1]) + lift, A[1] - Y0], [B[0] - X0, base.top(B[0], B[1]) + lift, B[1] - Y0], c2);
        }
        return;
      }
      const nu = Math.max(1, Math.ceil((u1 - u0) / 8)), nv = Math.max(1, Math.ceil((v1 - v0) / 8));
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
        const P = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, d]) => { const q = at(u0 + (u1 - u0) * a / nu, v0 + (v1 - v0) * d / nv); return [q[0] - X0, base.top(q[0], q[1]) + lift, q[1] - Y0]; });
        F.quad(P[0], P[1], P[2], P[3], c2);
      }
    };
    if (ex.field) flat(...ex.field, '#8fcf7e', 0.06);
    if (ex.lot) flat(...ex.lot, '#a3a19e', 0.05);
    if (ex.platforms) flat(...ex.platforms, '#bdbac4', 0.4);
    if (ex.sh) for (const [key, ell, a0, b0, a1, b1] of ex.sh) {
      const col = SHAPE_COL[key];
      if (!col) continue;
      const tall = TALL[key];
      if (tall) {
        const m = at((a0 + a1) / 2, (b0 + b1) / 2), g = base.top(m[0], m[1]);
        if (ell) cyl(O, X0, Y0, m[0], m[1], (a1 - a0) / 2, g - 0.3, g + tall, col, 12);
        else box(O, m[0] - X0, m[1] - Y0, f.ux, f.uy, (a1 - a0) / 2, (b1 - b0) / 2, g - 0.3, g + tall, C(col));
      } else flat(a0, b0, a1, b1, col, key === 'water' || key === 'pool' ? 0.04 : 0.07, ell);
    }
  }

  function* build(out, X0, Y0, s) {
    SURF = s <= 8 ? out.surf : null; OCC = s <= 8 ? out.occ || null : null;
    ports(out, X0, Y0, s); yield;
    sites(out, X0, Y0, s); yield;
    if (s <= 16) { places(out, X0, Y0, s); yield; }
  }
  return { build, blockExtras };
}
