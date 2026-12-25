// Cities: ground layer (blocks, streets) and top layer (bridges, facilities, buildings).
// Every draw* function paints one map tile: (ctx, world, z, X0, Y0, TW, res) = canvas, world, zoom, tile origin (m), tile width (m), pixels.

import { BIGK, BLD_LINE, FAC, S, SHAPE_COL, SHAPE_ORDER, USE_COL, USE_WALL, bldTone } from '../palette.js';
import { drawStreetMarks } from './street-marks.js';
import { ART, hash3 } from '../../world/index.js';
import { drawStadium } from './stadium.js';

// ------------------------------------------------------------ cities: ground layer
const shadeCol = (h, k) => '#' + [1, 3, 5].map(i => Math.max(0, Math.min(255, Math.round(parseInt(h.slice(i, i + 2), 16) * (1 + k)))).toString(16).padStart(2, '0')).join('');
export function cityGround(ctx, world, z, X0, Y0, TW, res, info) {
  if (z < 4) return [];
  const mpp = TW / res, X1 = X0 + TW, Y1 = Y0 + TW;
  const cities = world.citiesInRect(X0 - 36000, Y0 - 36000, X1 + 36000, Y1 + 36000);
  if (!cities.length) return [];
  if (z < 7) {
    for (const c of cities) {
      const x = (c.x - X0) / mpp, y = (c.y - Y0) / mpp, r = c.R * 1.1 / mpp;
      if (r < 0.6) continue;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(196,188,178,0.85)'); g.addColorStop(0.6, 'rgba(203,196,186,0.5)'); g.addColorStop(1, 'rgba(210,204,196,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
    return [];
  }
  const p = [0, 0];
  const extr = z >= 16 ? 60 : 0;
  const segStep = Math.max(45, mpp * 6);
  const rect = (c, x0, y0, x1, y1, stepM) => {
    const pts = [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]];
    let first = true;
    for (const [ax, ay, bx, by] of pts) {
      const len = Math.abs(bx - ax) + Math.abs(by - ay);
      const n = c.warpA || c.ring ? Math.max(1, Math.ceil(len / stepM)) : 1;
      for (let k = 0; k < n; k++) {
        const t = k / n;
        world.toWorld(c, ax + (bx - ax) * t, ay + (by - ay) * t, p);
        const X = (p[0] - X0) / mpp, Y = (p[1] - Y0) / mpp;
        if (first) { ctx.moveTo(X, Y); first = false; } else ctx.lineTo(X, Y);
      }
    }
    ctx.closePath();
  };
  const fillAll = (list, style, fn) => { if (!list.length) return; ctx.beginPath(); for (const it of list) fn(it); ctx.fillStyle = style; ctx.fill(); };
  const out = [];
  for (const c of cities) {
    const M = 200 + extr, [lx0, ly0, lx1, ly1] = world.localBounds(c, X0 - M, Y0 - M, X1 + M, Y1 + M);
    const n = world.cellRange(c);
    const i0 = Math.max(-n, Math.floor(lx0 / c.S)), i1 = Math.min(n, Math.floor(lx1 / c.S));
    const j0 = Math.max(-n, Math.floor(ly0 / c.S)), j1 = Math.min(n, Math.floor(ly1 / c.S));
    if (i0 > i1 || j0 > j1) continue;
    const cells = [];
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const cl = world.cell(c, i, j);
      if (cl) cells.push(cl);
    }
    if (!cells.length) continue;
    info.cells += cells.length;
    const entry = { c, cells, blocks: null };
    out.push(entry);
    if (z < 10) { fillAll(cells, S.urbanFar, cl => rect(c, cl.x0, cl.y0, cl.x1, cl.y1, c.ring ? c.S / 4 : 1e9)); continue; }
    if (z < 12) {
      const A = Math.max(c.form === 'grid' ? ART : 8, mpp * 0.9);
      fillAll(cells, S.arterial, cl => rect(c, cl.x0, cl.y0, cl.x1, cl.y1, segStep));
      for (const kind of ['urban', 'park', 'stadium', ...BIGK])
        fillAll(cells.filter(cl => cl.kind === kind), kind === 'urban' ? S.urban : S.blocks[kind], cl => rect(c, cl.x0 + A, cl.y0 + A, cl.x1 - A, cl.y1 - A, segStep));
      continue;
    }
    // the main road at the edge of town is whole: its outer half lies past the cell
    const whole = (c, cl) => { const M = world.cellMains(c, cl), o = (i, j, k) => world.cell(c, cl.i + i, cl.j + j) ? 0 : M[k].half; return [cl.x0 - o(-1, 0, 0), cl.y0 - o(0, -1, 2), cl.x1 + o(1, 0, 1), cl.y1 + o(0, 1, 3)]; };
    const blocks = [];
    for (const cl of cells) for (const b of world.blocks(c, cl)) blocks.push(b);
    entry.blocks = blocks;
    info.blocks += blocks.length;
    // riverside / railside cells: keep the main-road ring, open land inside
    const nets = cells.filter(cl => cl.net), grid = blocks.filter(b => !b.own);
    const openCells = cells.filter(cl => !cl.net && (cl.nearRiver || cl.nearRail));
    fillAll(openCells, S.arterial, cl => rect(c, ...whole(c, cl), segStep));
    fillAll(openCells.filter(cl => cl.nearRiver), '#d6e9cc', cl => rect(c, cl.x0 + world.mainHalf(c, true, cl.i, cl.j), cl.y0 + world.mainHalf(c, false, cl.j, cl.i), cl.x1 - world.mainHalf(c, true, cl.i + 1, cl.j), cl.y1 - world.mainHalf(c, false, cl.j + 1, cl.i), segStep));
    fillAll(openCells.filter(cl => !cl.nearRiver), '#e4e1dc', cl => rect(c, cl.x0 + world.mainHalf(c, true, cl.i, cl.j), cl.y0 + world.mainHalf(c, false, cl.j, cl.i), cl.x1 - world.mainHalf(c, true, cl.i + 1, cl.j), cl.y1 - world.mainHalf(c, false, cl.j + 1, cl.i), segStep));
    if (z >= 13) fillAll(cells.filter(cl => !cl.net && !cl.nearRiver && !cl.nearRail && [[-1, 0], [1, 0], [0, -1], [0, 1]].some(([i, j]) => !world.cell(c, cl.i + i, cl.j + j))), S.arterial, cl => rect(c, ...whole(c, cl), segStep));
    fillAll(grid, S.arterial, b => rect(c, b.pad[0], b.pad[1], b.pad[2], b.pad[3], segStep));
    fillAll(grid, S.street, b => rect(c, b.L[0], b.L[1], b.L[2], b.L[3], segStep));
    const byType = {};
    for (const b of grid) (byType[b.type] = byType[b.type] || []).push(b);
    for (const t in byType) fillAll(byType[t], S.blocks[t] || S.blocks.res, b => rect(c, b.B[0], b.B[1], b.B[2], b.B[3], segStep));
    // cells with an irregular street plan: main roads round them, streets as the gaps between the block polygons
    if (nets.length) {
      const poly = K => { for (let k = 0; k < K.length; k++) { const X = (K[k][0] + c.x - X0) / mpp, Y = (K[k][1] + c.y - Y0) / mpp; if (k) ctx.lineTo(X, Y); else ctx.moveTo(X, Y); } ctx.closePath(); };
      const disc = (o, r) => { const X = (o.x + c.x - X0) / mpp, Y = (o.y + c.y - Y0) / mpp; ctx.moveTo(X + r / mpp, Y); ctx.arc(X, Y, r / mpp, 0, Math.PI * 2); };
      const dry = nets.filter(cl => !cl.net.shore), shore = nets.filter(cl => cl.net.shore);
      fillAll(dry, S.arterial, cl => rect(c, ...whole(c, cl), segStep));
      fillAll(dry.filter(cl => cl.net.inner), S.street, cl => poly(cl.net.inner));
      if (shore.length) {      // on the shore: only the streets round the blocks, none out on the water
        ctx.beginPath(); for (const cl of shore) { for (const b of cl.net.polys) poly(b.K); for (const K of cl.net.open) poly(K); }
        ctx.lineJoin = 'round'; ctx.strokeStyle = S.arterial; ctx.lineWidth = 16 / mpp; ctx.stroke(); ctx.fillStyle = S.street; ctx.fill();
      }
      const kinds = {};
      for (const cl of nets) for (const b of cl.net.polys) (kinds[b.type] = kinds[b.type] || []).push(b.K);
      for (const t in kinds) fillAll(kinds[t], S.blocks[t] || S.blocks.res, poly);
      fillAll(nets.flatMap(cl => cl.nearRiver ? cl.net.open : []), '#d6e9cc', poly);
      fillAll(nets.flatMap(cl => cl.nearRiver ? [] : cl.net.open), '#e4e1dc', poly);
      const circles = dry.flatMap(cl => cl.net.circles);
      fillAll(circles, S.street, o => disc(o, o.r));
      fillAll(circles.filter(o => o.kind === 'round'), S.blocks.park, o => disc(o, o.r * 0.5));
    }
  }
  return out;
}

// ------------------------------------------------------------ cities: bridges, facilities, buildings
export function cityTop(ctx, world, z, X0, Y0, TW, res, info, entries) {
  if (z < 10 || !entries.length) return;
  const mpp = TW / res, k = res / 256, p = [0, 0];
  const bridges = new Map();      // by the width of the road
  const edgePt = (c, cl, vertical, t) => {
    world.toWorld(c, vertical ? cl.x1 : cl.x0 + c.S * t, vertical ? cl.y0 + c.S * t : cl.y1, p);
    return p;
  };
  for (const { c, cells } of entries) {
    for (const cl of cells) {
      if (!cl.nearRiver) continue;
      for (const [ni, nj, vertical] of [[cl.i + 1, cl.j, true], [cl.i, cl.j + 1, false]]) {
        if (!world.cell(c, ni, nj)) continue;
        const steps = Math.ceil(c.S / 15), half = world.mainHalf(c, vertical, vertical ? ni : nj, vertical ? cl.j : cl.i);
        let bridge = bridges.get(half); if (!bridge) bridges.set(half, bridge = new Path2D());
        let run = -1;
        for (let s = 0; s <= steps + 1; s++) {
          let wet = false;
          if (s <= steps) { edgePt(c, cl, vertical, s / steps); wet = world.riverDist(p[0], p[1]) < 18; }
          if (wet && run < 0) run = s;
          if (!wet && run >= 0) {
            const a = Math.max(0, run - 1), b = Math.min(steps, s);
            for (let q = a; q <= b; q++) {
              edgePt(c, cl, vertical, q / steps);
              const X = (p[0] - X0) / mpp, Y = (p[1] - Y0) / mpp;
              if (q === a) bridge.moveTo(X, Y); else bridge.lineTo(X, Y);
            }
            run = -1;
          }
        }
      }
    }
  }
  for (const [half, bridge] of bridges) {
    const bw = Math.max(2 * half / mpp, 1.8 * k);
    ctx.lineCap = 'butt'; ctx.lineJoin = 'round';
    ctx.strokeStyle = '#b9b2a6'; ctx.lineWidth = bw + 2 * k; ctx.stroke(bridge);
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = bw; ctx.stroke(bridge);
  }
  if (z < 12) return;

  if (z >= 15.5) for (const { c, cells } of entries) for (const cl of cells) drawStreetMarks(ctx, world, c, cl, X0, Y0, mpp, res);

  const lim = 60 / mpp + 40;
  const blds = [], doors = [];
  const featGreen = new Path2D(), featLines = new Path2D();
  const graves = new Path2D(), parkTrees = new Path2D(), lots = new Path2D(), lotLines = new Path2D();
  const platforms = new Path2D(), tracks = new Path2D();
  const stallPaths = S.stalls.map(() => new Path2D());
  const shapeP = {}, fences = new Path2D(), walls = new Path2D();
  const bnd = [];      // blocks whose plot boundaries are drawn (z >= 16)
  for (const k in SHAPE_COL) shapeP[k] = new Path2D();
  const rectPath = (P, f, x0, y0, x1, y1) => {
    const cs = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
    for (let q = 0; q < 4; q++) {
      world.rigid(f, cs[q][0], cs[q][1], p);
      const X = (p[0] - X0) / mpp, Y = (p[1] - Y0) / mpp;
      if (q === 0) P.moveTo(X, Y); else P.lineTo(X, Y);
    }
    P.closePath();
  };
  const segPath = (P, f, ax, ay, bx, by) => {
    world.rigid(f, ax, ay, p); P.moveTo((p[0] - X0) / mpp, (p[1] - Y0) / mpp);
    world.rigid(f, bx, by, p); P.lineTo((p[0] - X0) / mpp, (p[1] - Y0) / mpp);
  };
  const ellipse = (P, f, cx, cy, rx, ry) => {
    for (let q = 0; q <= 40; q++) {
      const a = q / 40 * Math.PI * 2;
      world.rigid(f, cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, p);
      const X = (p[0] - X0) / mpp, Y = (p[1] - Y0) / mpp;
      if (q === 0) P.moveTo(X, Y); else P.lineTo(X, Y);
    }
    P.closePath();
  };
  const carPark = (c, b, f) => { const P = world.carLot(c, b); if (!P) return; if (P.lane) rectPath(lots, f, ...P.lane); parkingLot(f, ...P.lot); };      // with its lane to the street
  const parkingLot = (f, a0, b0, a1, b1) => {
    if (a1 - a0 < 10 || b1 - b0 < 10) return;
    rectPath(lots, f, a0, b0, a1, b1);
    if (z >= 15) for (let a = a0 + 3; a < a1 - 2; a += 2.6) { segPath(lotLines, f, a, b0 + 1, a, b0 + 5.5); segPath(lotLines, f, a, b1 - 5.5, a, b1 - 1); }
  };

  for (const { c, blocks } of entries) {
    if (!blocks) continue;
    for (const b of blocks) {
      const f = world.frame(c, b);
      const X = (f.ox - X0) / mpp, Y = (f.oy - Y0) / mpp;
      const rad = (Math.hypot(b.L[2] - b.L[0], b.L[3] - b.L[1]) / 2 + 70) / mpp;
      if (X < -rad || Y < -rad || X > res + rad || Y > res + rad) continue;
      if (z >= 16) bnd.push([c, b]);
      const [x0, y0, x1, y1] = b.B, w = x1 - x0, h = y1 - y0, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
      if (b.type === 'stadium') {
        const P = world.stadiumPlan(c, b); if (!P) continue;
        drawStadium(ctx, world, f, P, z, mpp, X0, Y0);
      }
      if (b.type === 'parking') { parkingLot(f, x0 + 2, y0 + 2, x1 - 2, y1 - 2); continue; }
      const treeBlock = b.type === 'park' || b.type === 'cemetery' || b.type === 'vacant' || (b.type === 'suburb' && z >= 15);
      if (treeBlock && z >= 14) {
        for (const t of world.trees(c, b)) {
          world.rigid(f, t[0], t[1], p);
          const tx = (p[0] - X0) / mpp, ty = (p[1] - Y0) / mpp, r = t[2] / mpp;
          if (tx < -r || ty < -r || tx > res + r || ty > res + r) continue;
          parkTrees.moveTo(tx + r, ty); parkTrees.arc(tx, ty, r, 0, Math.PI * 2);
        }
      }
      if (b.type === 'cemetery' && z >= 15) {
        for (let gy = y0 + 6; gy < y1 - 6; gy += 5) for (let gx = x0 + 6; gx < x1 - 6; gx += 4)
          if ((hash3(gx | 0, gy | 0, b.seed) & 3) !== 0) rectPath(graves, f, gx, gy, gx + 1.3, gy + 2.3);
      }
      if (b.type === 'park' || b.type === 'cemetery' || b.type === 'vacant' || b.type === 'plaza') continue;
      if (z < 14 && /^(res|suburb|downtown|industrial)$/.test(b.type)) continue;      // nothing of these shows before their buildings do
      const list = world.buildings(c, b);
      const ex = b.extra;
      if (ex && ex.auto && z >= 13) {      // a fuel station, showroom or charging station
        for (const [k, ...a] of ex.auto.ground) rectPath(shapeP[k === 'grass' ? 'verge' : k], f, ...a);
        if (z >= 15) for (const [a0, b0, a1, b1, k] of ex.auto.bays) rectPath(shapeP[k === 'ev' ? 'bayev' : 'baycar'], f, a0 + 0.2, b0 + 0.2, a1 - 0.2, b1 - 0.2);
        for (const o of ex.auto.canopies) rectPath(shapeP.canopy, f, ...o.r);
      }
      if (ex && z >= 13) {
        if (ex.field) { const [a0, b0, a1, b1] = ex.field; rectPath(featGreen, f, a0, b0, a1, b1); if (z >= 14) rectPath(featLines, f, a0 + 3, b0 + 3, a1 - 3, b1 - 3); }
        if (ex.lot) carPark(c, b, f);
        if (ex.platforms) {
          const [a0, b0, a1, b1] = ex.platforms, horiz = a1 - a0 > b1 - b0;
          const n = Math.max(2, Math.floor((horiz ? b1 - b0 : a1 - a0) / 16));
          for (let q = 0; q < n; q++) {
            if (horiz) { const v = b0 + (q + 0.5) * (b1 - b0) / n; rectPath(platforms, f, a0, v - 3, a1, v + 3); segPath(tracks, f, a0 - 20, v + 5.5, a1 + 20, v + 5.5); }
            else { const u = a0 + (q + 0.5) * (a1 - a0) / n; rectPath(platforms, f, u - 3, b0, u + 3, b1); segPath(tracks, f, u + 5.5, b0 - 20, u + 5.5, b1 + 20); }
          }
        }
      }
      if (b.type === 'market' && ex && z >= 14) for (const s of ex.stalls) rectPath(stallPaths[s[4]], f, s[0], s[1], s[2], s[3]);
      if (ex && ex.sh && z >= (FAC[b.type].big ? 12 : 13)) {
        for (const [key, ell, a0, b0, a1, b1] of ex.sh) {
          if (z < 14 && (key === 'shed' || key === 'xfmr' || key === 'bus' || key.startsWith('box'))) continue;
          if (ell) ellipse(shapeP[key], f, (a0 + a1) / 2, (b0 + b1) / 2, (a1 - a0) / 2, (b1 - b0) / 2); else rectPath(shapeP[key], f, a0, b0, a1, b1);
        }
        if (z >= 14) {
          if (ex.fence) rectPath(fences, f, ...ex.fence);
          if (ex.wall) rectPath(walls, f, ...ex.wall);
          if (ex.lines) for (const L of ex.lines) rectPath(featLines, f, ...L);
          if (ex.lot) carPark(c, b, f);
        }
      }
      if (z < 14) continue;
      // the neighbourhood (≈ 380 m patch) a block belongs to sets its colours
      const hN = hash3(Math.floor((b.L[0] + b.L[2]) / 760), Math.floor((b.L[1] + b.L[3]) / 760), c.ns + 0x70e);
      for (const bl of list) {
        const poly = new Float32Array(8);
        const cs = [[bl[0], bl[1]], [bl[2], bl[1]], [bl[2], bl[3]], [bl[0], bl[3]]];
        let mnx = 1e9, mny = 1e9, mxx = -1e9, mxy = -1e9;
        for (let q = 0; q < 4; q++) {
          world.rigid(f, cs[q][0], cs[q][1], p);
          const PX = (p[0] - X0) / mpp, PY = (p[1] - Y0) / mpp;
          poly[q * 2] = PX; poly[q * 2 + 1] = PY;
          mnx = Math.min(mnx, PX); mxx = Math.max(mxx, PX); mny = Math.min(mny, PY); mxy = Math.max(mxy, PY);
        }
        if (mxx < -lim || mxy < -lim || mnx > res + lim || mny > res + lim) continue;
        const tone = bldTone(bl[5], hN, hash3(Math.round(bl[0] * 10), Math.round(bl[1] * 10), b.seed));
        blds.push({ poly, h: bl[4], use: bl[5], cy: mxy, retail: bl[9] || 0, col: tone ? tone[0] : USE_COL[bl[5]], wall: tone ? tone[1] : USE_WALL[bl[5]] });
        if (z >= 16) {   // entrance on the front wall
          const fs = bl[7], mx = (bl[0] + bl[2]) / 2, my = (bl[1] + bl[3]) / 2, dw = Math.min(3, (bl[2] - bl[0]) / 3), dh = Math.min(3, (bl[3] - bl[1]) / 3);
          const d = fs === 0 ? [mx - dw / 2, bl[1] - 1.4, mx + dw / 2, bl[1] + 0.2] : fs === 2 ? [mx - dw / 2, bl[3] - 0.2, mx + dw / 2, bl[3] + 1.4]
            : fs === 1 ? [bl[2] - 0.2, my - dh / 2, bl[2] + 1.4, my + dh / 2] : [bl[0] - 1.4, my - dh / 2, bl[0] + 0.2, my + dh / 2];
          doors.push([f, d]);
        }
      }
    }
  }
  ctx.fillStyle = '#d8d6d4'; ctx.fill(lots);
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = Math.max(0.5, 0.25 / mpp); ctx.stroke(lotLines);
  ctx.fillStyle = '#d3d0da'; ctx.fill(platforms);
  ctx.strokeStyle = '#8e8a97'; ctx.lineWidth = Math.max(0.8, 1.6 / mpp); ctx.stroke(tracks);
  ctx.fillStyle = S.treeDark; ctx.fill(parkTrees);
  for (const k of SHAPE_ORDER) { ctx.fillStyle = SHAPE_COL[k]; ctx.fill(shapeP[k]); }
  ctx.setLineDash([3 * k, 2 * k]); ctx.strokeStyle = '#8f8b84'; ctx.lineWidth = Math.max(0.6, 0.6 / mpp); ctx.stroke(fences); ctx.setLineDash([]);
  ctx.strokeStyle = '#77736c'; ctx.lineWidth = Math.max(1.2, 1.5 / mpp); ctx.stroke(walls);
  ctx.fillStyle = '#8fcf7e'; ctx.fill(featGreen);
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = Math.max(0.6, 1.2 / mpp); ctx.stroke(featLines);
  ctx.fillStyle = '#b9c4b5'; ctx.fill(graves);
  stallPaths.forEach((P, i) => { ctx.fillStyle = S.stalls[i]; ctx.fill(P); });
  // plot boundaries: walls as thick lines in their own colour, hedges green, fences thin, wire dashed; gates as gaps with a leaf line
  for (const [c, b] of bnd) {
    let B; try { B = world.boundaries(c, b); } catch (e) { continue; }
    if (!B.segs.length) continue;
    for (const sg of B.segs) {
      const st = sg.st, L = Math.hypot(sg.b[0] - sg.a[0], sg.b[1] - sg.a[1]); if (L < 0.3) continue;
      const line = (d0, d1) => {
        const n = Math.max(1, Math.ceil((d1 - d0) / 4));
        for (let q = 0; q <= n; q++) { world.boundaryPoint(sg, d0 + (d1 - d0) * q / n, p); const X = (p[0] - X0) / mpp, Y = (p[1] - Y0) / mpp; if (q) ctx.lineTo(X, Y); else ctx.moveTo(X, Y); }
      };
      const fam = st.fam, solid = st.t > 0, hedge = fam === 'hedge', wire = fam === 'wire' || fam === 'rope' || fam === 'temporary';
      ctx.beginPath();
      let from = 0;
      for (const G of [...sg.gates].sort((a, b2) => a.s0 - b2.s0)) { if (G.s0 > from) line(from, G.s0); from = G.s1; }
      if (from < L) line(from, L);
      ctx.strokeStyle = hedge ? st.col : solid ? shadeCol(st.col, -0.25) : shadeCol(st.col, -0.35);
      ctx.lineWidth = hedge ? Math.max(2, st.t / mpp) : solid ? Math.max(1.4, st.t / mpp) : Math.max(0.7, 0.08 / mpp);
      ctx.setLineDash(wire ? [Math.max(2, 0.6 / mpp), Math.max(2, 0.6 / mpp)] : []);
      ctx.stroke();
      ctx.setLineDash([]);
      for (const G of sg.gates) {       // the gate leaf, or a dotted line across an open entrance
        ctx.beginPath(); line(G.s0, G.s1);
        ctx.strokeStyle = G.g.leaf ? G.g.leaf.col : '#9a958c'; ctx.lineWidth = Math.max(0.8, 0.12 / mpp);
        ctx.setLineDash(G.g.leaf ? [] : [1.5, 2.5]); ctx.stroke(); ctx.setLineDash([]);
      }
    }
  }
  if (z < 14) return;

  info.buildings += blds.length;
  ctx.lineWidth = k * 0.6; ctx.strokeStyle = BLD_LINE;
  if (z < 16) {
    const byCol = new Map();
    for (const b of blds) { let P = byCol.get(b.col); if (!P) byCol.set(b.col, P = new Path2D()); polyPath(P, b.poly, 0, 0); }
    for (const [col, P] of byCol) { ctx.fillStyle = col; ctx.fill(P); if (z >= 15) ctx.stroke(P); }
  } else {
    blds.sort((a, b) => a.cy - b.cy);
    for (const b of blds) {
      const lift = Math.min(b.h, 150) * 0.1 / mpp, P = b.poly;
      ctx.fillStyle = b.wall;
      ctx.beginPath();
      for (let q = 0; q < 4; q++) {
        const q2 = (q + 1) % 4;
        ctx.moveTo(P[q * 2], P[q * 2 + 1]); ctx.lineTo(P[q2 * 2], P[q2 * 2 + 1]);
        ctx.lineTo(P[q2 * 2], P[q2 * 2 + 1] - lift); ctx.lineTo(P[q * 2], P[q * 2 + 1] - lift); ctx.closePath();
      }
      ctx.fill();
      if (b.retail) {      // shopfronts on the lower floors of mixed-use buildings
        const band = Math.min(lift * 0.6, Math.max(lift * (b.retail * 4.4 + 0.6) / b.h, 1.3 * b.retail / mpp));
        ctx.fillStyle = '#efc595';
        ctx.beginPath();
        for (let q = 0; q < 4; q++) {
          const q2 = (q + 1) % 4;
          ctx.moveTo(P[q * 2], P[q * 2 + 1]); ctx.lineTo(P[q2 * 2], P[q2 * 2 + 1]);
          ctx.lineTo(P[q2 * 2], P[q2 * 2 + 1] - band); ctx.lineTo(P[q * 2], P[q * 2 + 1] - band); ctx.closePath();
        }
        ctx.fill();
        ctx.strokeStyle = '#c98c4f'; ctx.lineWidth = Math.max(1, 0.5 / mpp);
        ctx.beginPath();
        for (let q = 0; q < 4; q++) { const q2 = (q + 1) % 4; ctx.moveTo(P[q * 2], P[q * 2 + 1] - band); ctx.lineTo(P[q2 * 2], P[q2 * 2 + 1] - band); }
        ctx.stroke();
        ctx.strokeStyle = BLD_LINE; ctx.lineWidth = k * 0.6;
      }
      ctx.beginPath(); polyPath(ctx, P, 0, -lift);
      ctx.fillStyle = b.col; ctx.fill(); ctx.stroke();
    }
    const DP = new Path2D();
    for (const [f, d] of doors) rectPath(DP, f, d[0], d[1], d[2], d[3]);
    ctx.fillStyle = '#7d6c58'; ctx.fill(DP);
  }
}
function polyPath(ctx, P, dx, dy) {
  ctx.moveTo(P[0] + dx, P[1] + dy);
  for (let k = 2; k < P.length; k += 2) ctx.lineTo(P[k] + dx, P[k + 1] + dy);
  ctx.closePath();
}

