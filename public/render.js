// render.js — draws one map tile (z, x, y) for a World. Level of detail is
// decided here: what gets drawn (and how finely) depends on the zoom level.
(function (G) {
  'use strict';
  const { W, hash3, rng, CL, FOREST_T, FARM_T, ART } = G.SeedWorld;

  // ------------------------------------------------------------ palette
  const rgb = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const darken = (h, f) => { const c = rgb(h); return `rgb(${c.map(v => Math.round(v * f)).join(',')})`; };

  const C = {
    deep: rgb('#86bbea'), water: rgb('#aad3f7'), shallow: rgb('#b9ddfb'),
    sand: rgb('#f3ecd2'), dry: rgb('#ebe8cc'), grass: rgb('#e0ecce'), meadow: rgb('#d3e7c2'),
    hill: rgb('#e2ddcb'), mount: rgb('#d3cab7'), snow: rgb('#fbfbfb'), border: rgb('#9f97b4'),
  };
  // biome overlay colours: [light, deep, strength]
  const BIOME = [];
  BIOME[CL.FOREST] = [rgb('#b6d8a0'), rgb('#9fcb88'), 0.92];
  BIOME[CL.TAIGA] = [rgb('#a8c8a6'), rgb('#8db48d'), 0.92];
  BIOME[CL.JUNGLE] = [rgb('#9dd089'), rgb('#7ebf6b'), 0.95];
  BIOME[CL.DESERT] = [rgb('#f6e6b8'), rgb('#ecd296'), 0.95];
  BIOME[CL.SAVANNA] = [rgb('#ede4ad'), rgb('#e2d99c'), 0.9];
  BIOME[CL.TUNDRA] = [rgb('#e1e6d8'), rgb('#d3d9cb'), 0.9];
  BIOME[CL.SNOW] = [rgb('#f8fafc'), rgb('#eef3f7'), 1];
  BIOME[CL.MARSH] = [rgb('#cde4d2'), rgb('#bcdac4'), 0.9];
  BIOME[CL.FARM] = [rgb('#e4e7bd'), rgb('#d9e0a8'), 0.85];   // cultivated: a fresher yellow-green than desert or savanna
  const WATER_CSS = '#aad3f7';
  const S = {
    urbanFar: '#e0dad1', urban: '#e9e5de', arterial: '#ffffff', street: '#fdfcfa',
    blocks: {
      res: '#ece9e2', suburb: '#e6ecda', downtown: '#e8e4dd', industrial: '#ebe8f0', park: '#c9e8c1', plaza: '#f4f0e7',
      market: '#f6e7cf', school: '#f3e8d8', hospital: '#f6e0de', cemetery: '#d3e6c8', stadium: '#e9e6e0', vacant: '#e2ead2',
      parking: '#e6e5e3', police: '#e6e8f3', fire: '#f6e2db', cityhall: '#efe9dc', worship: '#efe8de', busstation: '#e7e6ef', trainstation: '#e7e5ee',
    },
    treeDark: '#93c988', bush: '#cfe2b6',
    canopy: { [CL.FOREST]: ['#a3cc8f', '#93c27f'], [CL.TAIGA]: ['#94b994', '#80aa82'], [CL.JUNGLE]: ['#86c374', '#72b660'] },
    road: [{ fill: '#f7c45c', case: '#de9f33', w: 34, px: 2.6, z: 3 },
           { fill: '#fde6a2', case: '#d9c17d', w: 22, px: 1.8, z: 5 },
           { fill: '#ffffff', case: '#cfc8bd', w: 13, px: 1.2, z: 7 }],
    fields: ['#efe3ad', '#e0ebb9', '#e9dcc0', '#d6e7bd', '#f1e8c2', '#dde6b4', '#eadfb3', '#e4e9c6'],
    stalls: ['#e57368', '#f2a54a', '#5f9fe0', '#6fbf73', '#b07cc6', '#f0d35a'],
  };
  const USE_COL = ['#e4ded4', '#dcd5ca', '#cfc9c1', '#dbd8e1', '#ead8bf', '#efd2cf', '#e8d8c3', '#d9d3c9', '#e6cfae',
    '#cfd5ea', '#efc9bd', '#e6dcc4', '#e9dcc8', '#d8d6e6', '#d6d3e3', '#ddd2cf', '#d4d2df', '#d4cfdc', '#d9d7df', '#cfcbd8', '#d8d5de'];
  // facilities (uses 21+): civic lilac, culture rose, leisure blue-green, utilities grey
  USE_COL.push('#d9d3e6', '#d6d0e2', '#ecd9bf', '#e6d6bd', '#e8dcc6', '#e7d3dc', '#e6cfda', '#e2d0dc', '#e8d3b8', '#e9d0de',
    '#efd6d3', '#d3dcec', '#cfe0ee', '#bdbcc4', '#cfcab4', '#cfdbe4', '#d8d4cc', '#e6dcc4', '#f1dcc0', '#f0c9b8', '#d6d8e6', '#c9c9d2',
    '#d8d6e6', '#e3dac4', '#dcd6e4', '#d8d0e6', '#c8cad6', '#e2d6c0', '#d8eef0', '#ecdcc6', '#efdcd6', '#d6d3c4', '#c9d8e6', '#e6cfd8',
    '#dcc9a8', '#d4d6c8', '#f2b8b0');
  // the long tail of building types: a pale tint of their sector colour
  { const SW = G.SeedWorld; for (let u = USE_COL.length; u < SW.USES.length; u++) { const c = rgb(SW.GROUP_COLOR[SW.USE_GRP[u]] || '#888888'); USE_COL.push(`rgb(${c.map(v => Math.round(v * 0.22 + 236 * 0.78)).join(',')})`); } }
  const USE_WALL = USE_COL.map(c => c.startsWith('rgb') ? c.replace(/\d+/g, v => Math.round(v * 0.86)) : darken(c, 0.86));
  const FAC = G.SeedWorld.FAC;
  for (const k in FAC) S.blocks[k] = FAC[k].ground;
  const BIGK = Object.keys(FAC).filter(k => FAC[k].big);
  const SHAPE_COL = {
    grass: '#c6e6b6', turf: '#9fd58c', rough: '#bfe0a8', fair: '#a9dc93', putt: '#8fd27a', sand: '#efe2b0', dirt: '#d6b58a',
    water: '#aad3f7', pool: '#6ec3ef', pad: '#eae6df', gravel: '#dcd9d2', canopy: '#f2f1ee', court: '#cf8f6c', ride: '#f29b8e',
    coaster: '#e06c5c', wheel: '#7cb4e6', savanna: '#e9dca4', enclos: '#b5dca0', rock: '#d4cfc4', bed0: '#f3b6c8', bed1: '#f6d77e',
    bed2: '#c9a7e8', plot0: '#bcd99b', plot1: '#d8c99a', plot2: '#a8d08a', shed: '#b59a7a', tank: '#9fcdea', sludge: '#b9b49a',
    sludge2: '#a7a688', aerate: '#a9c2b8', mound: '#cdb995', mound2: '#bfa982', xfmr: '#8a8a7a', bus: '#e0a33a', yard: '#d7d4ce',
    box0: '#d9534f', box1: '#3a7bd5', box2: '#f0ad4e', box3: '#5cb85c',
  };
  SHAPE_COL.infield = '#c6e6b6'; SHAPE_COL.padTop = '#eae6df'; SHAPE_COL.dome = '#d4d2e2';
  // painter's order: base surfaces, then tracks/rings, then what sits on them
  const SHAPE_ORDER = ['rough', 'grass', 'pad', 'gravel', 'yard', 'savanna', 'enclos', 'rock', 'plot0', 'plot1', 'plot2', 'mound', 'mound2', 'dirt', 'coaster', 'turf',
    'infield', 'padTop', 'fair', 'putt', 'sand', 'water', 'pool', 'tank', 'sludge', 'sludge2', 'aerate', 'court', 'canopy', 'bus', 'box0', 'box1', 'box2', 'box3',
    'xfmr', 'shed', 'ride', 'wheel', 'bed0', 'bed1', 'bed2', 'dome'];
  const BLD_LINE = '#c9c2b6';

  const LAND = new Uint8Array(256 * 16 * 3);
  for (let ei = 0; ei < 256; ei++) for (let mi = 0; mi < 16; mi++) {
    const e = ei / 255, m = mi / 15;
    let c = m < 0.5 ? mix(C.dry, C.grass, m * 2) : mix(C.grass, C.meadow, (m - 0.5) * 2);
    if (e < 0.006) c = mix(C.sand, c, e / 0.006);
    if (e > 0.25) c = mix(c, C.hill, clamp((e - 0.25) / 0.15, 0, 1));
    if (e > 0.45) c = mix(c, C.mount, clamp((e - 0.45) / 0.15, 0, 1));
    if (e > 0.72) c = mix(c, C.snow, clamp((e - 0.72) / 0.05, 0, 1));
    const k = (ei * 16 + mi) * 3;
    LAND[k] = c[0]; LAND[k + 1] = c[1]; LAND[k + 2] = c[2];
  }
  const WATER = new Uint8Array(256 * 3);
  for (let i = 0; i < 256; i++) {
    const e = -i / 255 * 0.6;
    const c = e > -0.02 ? mix(C.shallow, C.water, -e / 0.02) : mix(C.water, C.deep, clamp((-e - 0.02) / 0.4, 0, 1));
    WATER[i * 3] = c[0]; WATER[i * 3 + 1] = c[1]; WATER[i * 3 + 2] = c[2];
  }
  function countryTint(hue) {
    const h = hue / 60, x = 1 - Math.abs(h % 2 - 1);
    const [r, g, b] = h < 1 ? [1, x, 0] : h < 2 ? [x, 1, 0] : h < 3 ? [0, 1, x] : h < 4 ? [0, x, 1] : h < 5 ? [x, 0, 1] : [1, 0, x];
    return [r * 255, g * 255, b * 255];
  }

  // ------------------------------------------------------------ terrain + biomes
  function drawTerrain(ctx, world, z, X0, Y0, TW, res) {
    const N = z <= 6 ? 128 : 64, GN = N + 3, step = TW / N;
    const oct = clamp(z + 6, 6, 16), foct = clamp(z - 1, 3, 9);
    const NN = GN * GN;
    const E = new Float32Array(NN), M = new Float32Array(NN), B = new Float32Array(NN), D = new Float32Array(NN);
    const F = new Float32Array(NN), A = new Float32Array(NN), T = new Float32Array(NN), CI = new Int16Array(NN);
    for (let gj = 0; gj < GN; gj++) for (let gi = 0; gi < GN; gi++) {
      const x = X0 + (gi - 1) * step, y = Y0 + (gj - 1) * step, k = gj * GN + gi;
      const e = world.elev(x, y, oct), m = world.moist(x, y);
      E[k] = e; M[k] = m; D[k] = world._dry;
      CI[k] = world.countryAt(x, y); B[k] = world._edge;
      if (e > -0.05) { world.cover(x, y, e, m, foct); F[k] = world._forest; A[k] = world._farm; T[k] = world._temp; }
    }
    const SH = new Float32Array(NN).fill(1);
    const relief = 5200 / (2 * step) * (z < 6 ? 1 : 1.4);
    for (let gj = 1; gj < GN - 1; gj++) for (let gi = 1; gi < GN - 1; gi++) {
      const k = gj * GN + gi;
      if (E[k] <= 0) continue;
      const gx = (D[k + 1] - D[k - 1]) * relief, gy = (D[k + GN] - D[k - GN]) * relief;
      SH[k] = 1 + clamp((gx + gy) * 0.35, -0.32, 0.16);
    }
    const tintA = z <= 3 ? 0.1 : z < 6 ? 0.1 * (6 - z) / 3 : 0;
    const tints = world.countries.map(c => countryTint(c.hue));
    const img = ctx.createImageData(res, res);
    const px = new Uint32Array(img.data.buffer);
    const mppR = TW / res, bw = mppR * Math.max(1, res / 256) * 0.75;
    const scale = N / res;
    for (let py = 0; py < res; py++) {
      const fy = py * scale + 1, j = Math.floor(fy), ty = fy - j;
      for (let pxi = 0; pxi < res; pxi++) {
        const fx = pxi * scale + 1, i = Math.floor(fx), tx = fx - i;
        const k = j * GN + i, k2 = k + GN;
        const w00 = (1 - tx) * (1 - ty), w10 = tx * (1 - ty), w01 = (1 - tx) * ty, w11 = tx * ty;
        const e = E[k] * w00 + E[k + 1] * w10 + E[k2] * w01 + E[k2 + 1] * w11;
        let r, g, b;
        if (e <= 0) {
          const wi = Math.min(255, Math.floor(-e / 0.6 * 255)) * 3;
          r = WATER[wi]; g = WATER[wi + 1]; b = WATER[wi + 2];
        } else {
          const m = M[k] * w00 + M[k + 1] * w10 + M[k2] * w01 + M[k2 + 1] * w11;
          const ei = Math.min(255, Math.floor(e * 255)), mi = clamp(Math.floor((m + 0.3) / 0.6 * 15.99), 0, 15);
          const li = (ei * 16 + mi) * 3;
          r = LAND[li]; g = LAND[li + 1]; b = LAND[li + 2];
          if (e > 0.004) {
            const f = F[k] * w00 + F[k + 1] * w10 + F[k2] * w01 + F[k2 + 1] * w11;
            const a = A[k] * w00 + A[k + 1] * w10 + A[k2] * w01 + A[k2 + 1] * w11;
            const t = T[k] * w00 + T[k + 1] * w10 + T[k2] * w01 + T[k2 + 1] * w11;
            const cl = world.classify(e, f, a, t, m);
            const bio = BIOME[cl];
            if (bio) {
              const d = cl === CL.DESERT ? clamp(-m * 4, 0, 1) : cl === CL.FARM ? clamp((a - FARM_T) * 3, 0, 1) : clamp((f - FOREST_T) * 2.5, 0, 1);
              let s = bio[2] * (cl === CL.SNOW ? 1 : 1 - clamp((e - 0.35) / 0.2, 0, 0.6));
              if (cl === CL.FARM) s = clamp((a - FARM_T) * 6, 0, 0.8);
              const L = bio[0], Dp = bio[1];
              r += (L[0] + (Dp[0] - L[0]) * d - r) * s; g += (L[1] + (Dp[1] - L[1]) * d - g) * s; b += (L[2] + (Dp[2] - L[2]) * d - b) * s;
            }
          }
          const sh = SH[k] * w00 + SH[k + 1] * w10 + SH[k2] * w01 + SH[k2 + 1] * w11;
          r *= sh; g *= sh; b *= sh;
          if (tintA) {
            const c00 = CI[k], c10 = CI[k + 1], c01 = CI[k2], c11 = CI[k2 + 1];
            let best = c00;
            if (!(c00 === c10 && c00 === c01 && c00 === c11)) {
              let bw0 = 0;
              for (const cc of [c00, c10, c01, c11]) {
                const ws = (c00 === cc ? w00 : 0) + (c10 === cc ? w10 : 0) + (c01 === cc ? w01 : 0) + (c11 === cc ? w11 : 0);
                if (ws > bw0) { bw0 = ws; best = cc; }
              }
            }
            const tc = tints[best];
            r += (tc[0] - r) * tintA; g += (tc[1] - g) * tintA; b += (tc[2] - b) * tintA;
          }
        }
        if (e > -0.004) {
          const ed = B[k] * w00 + B[k + 1] * w10 + B[k2] * w01 + B[k2 + 1] * w11;
          if (ed < bw) {
            const al = clamp(1.6 - ed / bw * 1.2, 0, 1) * 0.85;
            r += (C.border[0] - r) * al; g += (C.border[1] - g) * al; b += (C.border[2] - b) * al;
          }
        }
        px[py * res + pxi] = 0xff000000 | (clamp(b, 0, 255) << 16) | (clamp(g, 0, 255) << 8) | clamp(r, 0, 255);
      }
    }
    ctx.putImageData(img, 0, 0);
    return function cls(wx, wy) {
      const fx = clamp((wx - X0) / step + 1, 0, GN - 1.001), fy = clamp((wy - Y0) / step + 1, 0, GN - 1.001);
      const i = Math.floor(fx), j = Math.floor(fy), tx = fx - i, ty = fy - j, k = j * GN + i, k2 = k + GN;
      const w00 = (1 - tx) * (1 - ty), w10 = tx * (1 - ty), w01 = (1 - tx) * ty, w11 = tx * ty;
      const L = arr => arr[k] * w00 + arr[k + 1] * w10 + arr[k2] * w01 + arr[k2 + 1] * w11;
      return world.classify(L(E), L(F), L(A), L(T), L(M));
    };
  }

  // ------------------------------------------------------------ farmland: crop-field patchwork
  // every farm field near a rectangle, the same ones the 2D map and the 3D view draw:
  // cb(cx, cy, cs, sn, la, lb, va, vb, h, ft) — field frame centre/rotation, extent along (la..lb) and across (va..vb),
  // its hash and type (0-3 pasture, 4-5 orchard, 6 woodlot, else crops)
  function forEachField(world, tx0, ty0, tx1, ty1, cb) {
    const FR = 3000;
    const near = world.citiesInRect(tx0 - 40000, ty0 - 40000, tx1 + 40000, ty1 + 40000);
    const sites = world.sitesInRect(tx0, ty0, tx1, ty1);
    const smalls = smallPlaces(world, tx0 - 500, ty0 - 500, tx1 + 500, ty1 + 500);
    const farms = [];
    for (let rj = Math.floor((ty0 - 300) / FR); rj <= Math.floor((ty1 + 300) / FR); rj++)
      for (let ri = Math.floor((tx0 - 300) / FR); ri <= Math.floor((tx1 + 300) / FR); ri++) for (const f of world.farmsteads(ri, rj)) farms.push(f);
    for (let rj = Math.floor((ty0 - 500) / FR); rj <= Math.floor((ty1 + 500) / FR); rj++)
      for (let ri = Math.floor((tx0 - 500) / FR); ri <= Math.floor((tx1 + 500) / FR); ri++) {
        const rr = rng(hash3(ri, rj, world.S + 700));
        const ang = rr() * Math.PI, cs = Math.cos(ang), sn = Math.sin(ang);
        const fw = 90 + rr() * 150, fl = 130 + rr() * 260;
        const cx = (ri + 0.5) * FR, cy = (rj + 0.5) * FR, ext = FR * 0.75;
        const rx0 = ri * FR, ry0 = rj * FR;
        for (let j = -Math.ceil(ext / fw); j <= Math.ceil(ext / fw); j++) {
          const off = (hash3(j, ri * 7919 + rj, world.S + 701) / 4294967296) * fl;
          for (let i = -Math.ceil(ext / fl) - 1; i <= Math.ceil(ext / fl); i++) {
            const h = hash3(i, j, hash3(ri, rj, world.S + 702));
            const la = i * fl + off, lb = la + fl * (h & 1 ? 1 : 0.6 + ((h >>> 8) & 255) / 640);
            const va = j * fw, vb = va + fw;
            const lcx = (la + lb) / 2, lcy = (va + vb) / 2;
            const wx = cx + lcx * cs - lcy * sn, wy = cy + lcx * sn + lcy * cs;
            if (wx < rx0 || wx >= rx0 + FR || wy < ry0 || wy >= ry0 + FR) continue;
            const half = Math.max(lb - la, fw) * 0.75;
            if (wx + half < tx0 || wx - half > tx1 || wy + half < ty0 || wy - half > ty1) continue;
            if (world.landClass(wx, wy) !== CL.FARM) continue;
            if (near.length && world.inCity(wx, wy, near)) continue;
            if (sites.length && world.siteAt(wx, wy)) continue;
            if (world.riverDist(wx, wy) < 30 || world.railDist(wx, wy) < 15) continue;
            if (smalls.length && inPlaces(world, smalls, wx, wy)) continue;
            let nearFarm = false;
            for (const f of farms) if (Math.abs(f.x - wx) < 90 + half && Math.abs(f.y - wy) < 90 + half && Math.hypot(f.x - wx, f.y - wy) < 70 + half * 0.6) { nearFarm = true; break; }
            if (nearFarm) continue;
            cb(cx, cy, cs, sn, la, lb, va, vb, h, (h >>> 12) % 23);
          }
        }
      }
  }
  function drawFields(ctx, world, z, X0, Y0, TW, res) {
    if (z < 9) return;
    const mpp = TW / res, M = 60;
    const tx0 = X0 - M, ty0 = Y0 - M, tx1 = X0 + TW + M, ty1 = Y0 + TW + M;
    const paths = S.fields.map(() => new Path2D());
    const stripes = new Path2D(), pasture = new Path2D(), orchard = new Path2D(), wood = new Path2D(), fences = new Path2D();
    const animals = new Path2D(), orTrees = new Path2D(), woodTrees = new Path2D();
    let any = false;
    forEachField(world, tx0, ty0, tx1, ty1, (cx, cy, cs, sn, la, lb, va, vb, h, ft0) => {
            const g = 2.5;
            const ft = ft0;
            const pts = [[la + g, va + g], [lb - g, va + g], [lb - g, vb - g], [la + g, vb - g]].map(([u, v]) =>
              [(cx + u * cs - v * sn - X0) / mpp, (cy + u * sn + v * cs - Y0) / mpp]);
            const P = ft < 4 ? pasture : ft < 6 ? orchard : ft === 6 ? wood : paths[(h >>> 16) % paths.length];
            P.moveTo(pts[0][0], pts[0][1]); for (let q = 1; q < 4; q++) P.lineTo(pts[q][0], pts[q][1]); P.closePath();
            any = true;
            const at = (u, v) => [(cx + u * cs - v * sn - X0) / mpp, (cy + u * sn + v * cs - Y0) / mpp];
            if (ft < 4) {
              if (z >= 14) { fences.moveTo(pts[0][0], pts[0][1]); for (let q = 1; q < 4; q++) fences.lineTo(pts[q][0], pts[q][1]); fences.closePath(); }
              if (z >= 13) {
                const n = 3 + (h >>> 20) % 9;
                for (let q = 0; q < n; q++) {
                  const hq = hash3(q, h, 77), u = la + 8 + (hq & 1023) / 1023 * (lb - la - 16), v = va + 8 + ((hq >>> 10) & 1023) / 1023 * (vb - va - 16);
                  const [ax, ay] = at(u, v), r = Math.max(0.9, 1.3 / mpp); animals.moveTo(ax + r, ay); animals.arc(ax, ay, r, 0, Math.PI * 2);
                }
              }
              return;
            }
            if (ft < 6) {
              if (z >= 13) for (let u = la + 6; u < lb - 4; u += 7) for (let v = va + 6; v < vb - 4; v += 7) { const [ax, ay] = at(u, v), r = Math.max(0.8, 2.4 / mpp); orTrees.moveTo(ax + r, ay); orTrees.arc(ax, ay, r, 0, Math.PI * 2); }
              return;
            }
            if (ft === 6) {
              if (z >= 12) for (let u = la + 5; u < lb - 3; u += 9) for (let v = va + 5; v < vb - 3; v += 9) {
                const hq = hash3(Math.round(u), Math.round(v), h); const [ax, ay] = at(u + (hq & 7) - 3, v + ((hq >>> 3) & 7) - 3), r = Math.max(0.8, (4 + (hq >>> 6 & 3)) / mpp);
                woodTrees.moveTo(ax + r, ay); woodTrees.arc(ax, ay, r, 0, Math.PI * 2);
              }
              return;
            }
            if (z >= 13 && ((h >>> 4) & 3) !== 0) {
              for (let v = va + 6; v < vb - 4; v += 4.5) {
                stripes.moveTo((cx + (la + g) * cs - v * sn - X0) / mpp, (cy + (la + g) * sn + v * cs - Y0) / mpp);
                stripes.lineTo((cx + (lb - g) * cs - v * sn - X0) / mpp, (cy + (lb - g) * sn + v * cs - Y0) / mpp);
              }
            }
    });
    if (!any) return;
    paths.forEach((p, i) => { ctx.fillStyle = S.fields[i]; ctx.fill(p); });
    ctx.fillStyle = '#d3e7b6'; ctx.fill(pasture);
    ctx.fillStyle = '#d6e6c0'; ctx.fill(orchard);
    ctx.fillStyle = '#b7d7a3'; ctx.fill(wood);
    ctx.fillStyle = '#98c787'; ctx.fill(orTrees);
    ctx.fillStyle = '#93c27f'; ctx.fill(woodTrees);
    ctx.strokeStyle = 'rgba(150,130,95,0.55)'; ctx.lineWidth = Math.max(0.6, 0.6 / mpp); ctx.stroke(fences);
    ctx.fillStyle = '#fbfbf7'; ctx.fill(animals); ctx.strokeStyle = '#8b8379'; ctx.lineWidth = 0.5; ctx.stroke(animals);
    if (z >= 13) { ctx.strokeStyle = 'rgba(130,115,60,0.13)'; ctx.lineWidth = Math.max(0.6, 1.1 / mpp); ctx.stroke(stripes); }
  }

  // ------------------------------------------------------------ biome textures (trees, dunes, tufts...)
  function drawWild(ctx, world, z, X0, Y0, TW, res, cls) {
    if (z < 6) return;
    const mpp = TW / res, k = res / 256;
    const near = world.citiesInRect(X0 - 40000, Y0 - 40000, X0 + TW + 40000, Y0 + TW + 40000)
      .filter(c => Math.abs(c.x - X0 - TW / 2) < c.R * 1.5 + TW && Math.abs(c.y - Y0 - TW / 2) < c.R * 1.5 + TW);
    const sites = world.sitesInRect(X0 - 3000, Y0 - 3000, X0 + TW + 3000, Y0 + TW + 3000);
    const smalls = smallPlaces(world, X0 - 500, Y0 - 500, X0 + TW + 500, Y0 + TW + 500);
    const blocked = (x, y) => (near.length && world.inCity(x, y, near)) || (sites.length && world.siteAt(x, y)) || (smalls.length && inPlaces(world, smalls, x, y));
    // 1) symbol texture on a ~13px world-aligned grid
    const sp = 13 * TW / 256;
    const P = { dune: new Path2D(), tuft: new Path2D(), acacia: new Path2D(), dot: new Path2D(), tree: new Path2D(), taiga: new Path2D(), jungle: new Path2D() };
    const fine = z >= 11;
    for (let j = Math.floor((Y0 - sp) / sp); j <= Math.floor((Y0 + TW + sp) / sp); j++)
      for (let i = Math.floor((X0 - sp) / sp); i <= Math.floor((X0 + TW + sp) / sp); i++) {
        const h = hash3(i, j, world.S + 31 + z);
        const x = (i + (h & 255) / 255) * sp, y = (j + ((h >>> 8) & 255) / 255) * sp;
        const c = cls(x, y);
        const X = (x - X0) / mpp, Y = (y - Y0) / mpp, s = 3.2 * k;
        if (c === CL.DESERT) {
          if (blocked(x, y)) continue;
          P.dune.moveTo(X - s * 1.6, Y + s * 0.3); P.dune.quadraticCurveTo(X, Y - s * 1.1, X + s * 1.6, Y + s * 0.3);
        } else if (c === CL.MARSH) {
          if (blocked(x, y)) continue;
          for (const dx of [-1, 0, 1]) { P.tuft.moveTo(X + dx * s * 0.6, Y + s * 0.5); P.tuft.lineTo(X + dx * s * 0.9, Y - s * (dx ? 0.5 : 0.8)); }
          P.tuft.moveTo(X - s * 1.2, Y + s * 0.5); P.tuft.lineTo(X + s * 1.2, Y + s * 0.5);
        } else if (c === CL.SAVANNA && (h >>> 20 & 1)) {
          if (blocked(x, y)) continue;
          P.acacia.moveTo(X + s * 1.1, Y); P.acacia.ellipse(X, Y, s * 1.1, s * 0.55, 0, 0, Math.PI * 2);
        } else if (c === CL.TUNDRA && (h >>> 20 & 1)) {
          if (blocked(x, y)) continue;
          P.dot.moveTo(X + s * 0.45, Y); P.dot.arc(X, Y, s * 0.45, 0, Math.PI * 2);
        } else if (!fine && (c === CL.FOREST || c === CL.TAIGA || c === CL.JUNGLE)) {
          if (blocked(x, y)) continue;
          const path = c === CL.TAIGA ? P.taiga : c === CL.JUNGLE ? P.jungle : P.tree;
          if (c === CL.TAIGA) { path.moveTo(X, Y - s * 1.2); path.lineTo(X + s * 0.8, Y + s * 0.6); path.lineTo(X - s * 0.8, Y + s * 0.6); path.closePath(); }
          else { path.moveTo(X + s * 0.9, Y); path.arc(X, Y, s * 0.9, 0, Math.PI * 2); }
        }
      }
    ctx.lineCap = 'round'; ctx.lineWidth = 1.1 * k;
    ctx.strokeStyle = '#d9bf85'; ctx.stroke(P.dune);
    ctx.strokeStyle = '#7fb293'; ctx.stroke(P.tuft);
    ctx.fillStyle = '#c3cf8a'; ctx.fill(P.acacia);
    ctx.fillStyle = '#c2cab7'; ctx.fill(P.dot);
    ctx.fillStyle = '#93c27f'; ctx.fill(P.tree);
    ctx.fillStyle = '#7ea781'; ctx.fill(P.taiga);
    ctx.fillStyle = '#74b763'; ctx.fill(P.jungle);
    if (!fine) return;
    // 2) close up: individual tree crowns and bushes
    const fsp = z >= 16 ? 6 : z >= 15 ? 7 : z >= 14 ? 9 : z >= 13 ? 12 : z >= 12 ? 16 : 24;
    const crowns = {};
    for (const c of [CL.FOREST, CL.TAIGA, CL.JUNGLE]) crowns[c] = [new Path2D(), new Path2D()];
    const pb = new Path2D();
    for (let j = Math.floor((Y0 - fsp) / fsp); j <= Math.floor((Y0 + TW + fsp) / fsp); j++)
      for (let i = Math.floor((X0 - fsp) / fsp); i <= Math.floor((X0 + TW + fsp) / fsp); i++) {
        const h = hash3(i, j, world.S + fsp);
        const x = (i + (h & 255) / 255) * fsp, y = (j + ((h >>> 8) & 255) / 255) * fsp;
        const c = cls(x, y);
        const tree = c === CL.FOREST || c === CL.TAIGA || c === CL.JUNGLE;
        const bush = (c === CL.GRASS || c === CL.SAVANNA) && z >= 13 && ((h >>> 24) & 15) === 0;
        if (!tree && !bush) continue;
        if (blocked(x, y)) continue;
        const X = (x - X0) / mpp, Y = (y - Y0) / mpp;
        if (tree) {
          const r = fsp * (0.5 + ((h >>> 16) & 255) / 255 * 0.35) / mpp;
          const Pp = crowns[c][(h >>> 24) & 1];
          Pp.moveTo(X + r, Y); Pp.arc(X, Y, r, 0, Math.PI * 2);
        } else { const r = fsp * 0.3 / mpp; pb.moveTo(X + r, Y); pb.arc(X, Y, r, 0, Math.PI * 2); }
      }
    for (const c of [CL.FOREST, CL.TAIGA, CL.JUNGLE]) {
      ctx.fillStyle = S.canopy[c][0]; ctx.fill(crowns[c][0]);
      ctx.fillStyle = S.canopy[c][1]; ctx.fill(crowns[c][1]);
    }
    ctx.fillStyle = S.bush; ctx.fill(pb);
  }

  // ------------------------------------------------------------ rivers
  function drawRivers(ctx, world, z, X0, Y0, TW, res) {
    const mpp = TW / res, k = res / 256, M = 800;
    const x0 = X0 - M, y0 = Y0 - M, x1 = X0 + TW + M, y1 = Y0 + TW + M;
    const rivers = world.riversInRect(x0, y0, x1, y1);
    if (!rivers.length) return;
    const minW = z < 3 ? 300 : z < 4 ? 150 : z < 5 ? 80 : z < 6 ? 40 : z < 7 ? 20 : z < 8.5 ? 8 : 0;
    const stride = Math.max(1, Math.floor(mpp * 2 / 160));
    const bins = new Map();
    for (const r of rivers) {
      const P = r.p, Wd = r.w, n = Wd.length;
      for (let s = 0; s < n - 1; s += stride) {
        const e = Math.min(n - 1, s + stride);
        const w = Wd[s];
        if (w < minW) continue;
        const ax = P[s * 2], ay = P[s * 2 + 1], bx = P[e * 2], by = P[e * 2 + 1];
        if (Math.max(ax, bx) < x0 || Math.min(ax, bx) > x1 || Math.max(ay, by) < y0 || Math.min(ay, by) > y1) continue;
        const bin = Math.round(Math.log2(w) * 3);
        let path = bins.get(bin);
        if (!path) bins.set(bin, path = new Path2D());
        if (stride === 1 && s > 0 && e < n - 1) {
          // smooth curve through the points: from mid(prev, a) via a to mid(a, b)
          const px = P[s * 2 - 2], py = P[s * 2 - 1];
          path.moveTo(((px + ax) / 2 - X0) / mpp, ((py + ay) / 2 - Y0) / mpp);
          path.quadraticCurveTo((ax - X0) / mpp, (ay - Y0) / mpp, ((ax + bx) / 2 - X0) / mpp, ((ay + by) / 2 - Y0) / mpp);
          if (e === n - 2) { path.moveTo(((ax + bx) / 2 - X0) / mpp, ((ay + by) / 2 - Y0) / mpp); path.lineTo((bx - X0) / mpp, (by - Y0) / mpp); }
        } else { path.moveTo((ax - X0) / mpp, (ay - Y0) / mpp); path.lineTo((bx - X0) / mpp, (by - Y0) / mpp); }
      }
    }
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = WATER_CSS;
    for (const [bin, path] of [...bins].sort((a, b) => a[0] - b[0])) {
      const w = Math.pow(2, bin / 3);
      ctx.lineWidth = Math.max(w / mpp, (0.3 + Math.log2(1 + w / 25) * 0.55) * k);
      ctx.stroke(path);
    }
  }

  // ------------------------------------------------------------ airports, army bases, power plants
  function drawSites(ctx, world, z, X0, Y0, TW, res) {
    if (z < 6) return;
    const mpp = TW / res, k = res / 256;
    const sites = world.sitesInRect(X0 - 500, Y0 - 500, X0 + TW + 500, Y0 + TW + 500);
    for (const s of sites) {
      const T = (u, v) => [(s.x + u * s.ca - v * s.sa - X0) / mpp, (s.y + u * s.sa + v * s.ca - Y0) / mpp];
      const rectP = (P, u0, v0, u1, v1) => { const a = T(u0, v0), b = T(u1, v0), c = T(u1, v1), d = T(u0, v1); P.moveTo(a[0], a[1]); P.lineTo(b[0], b[1]); P.lineTo(c[0], c[1]); P.lineTo(d[0], d[1]); P.closePath(); };
      const fill = (style, fn) => { const P = new Path2D(); fn(P); ctx.fillStyle = style; ctx.fill(P); return P; };
      const line = (style, wpx, fn, dash) => { const P = new Path2D(); fn(P); ctx.strokeStyle = style; ctx.lineWidth = wpx; ctx.setLineDash(dash || []); ctx.stroke(P); ctx.setLineDash([]); };
      const w = s.w, h = s.h, r = rng(s.seed);
      const areaCol = { airport: '#e3e2ec', airfield: '#e3e2ec', military: '#f1e0de', power: '#e4e1ec', solar: '#e6e9e2', nuclear: '#e4e1ec', wind: 'rgba(230,236,226,0.5)', hydro: '#e4e1ec' }[s.type];
      const area = fill(areaCol, P => rectP(P, -w / 2, -h / 2, w / 2, h / 2));
      if (z < 9) {
        if (s.type === 'airport' || s.type === 'airfield') line('#bcbac8', Math.max(60 / mpp, 1.3 * k), P => { const a = T(-w * 0.42, -h * 0.2), b = T(w * 0.42, -h * 0.2); P.moveTo(a[0], a[1]); P.lineTo(b[0], b[1]); });
        continue;
      }
      // fence
      line(s.type === 'military' ? '#c99089' : '#c6c3d1', 1 * k, P => rectP(P, -w / 2, -h / 2, w / 2, h / 2), [4 * k, 3 * k]);
      const blds = new Path2D();
      if (s.type === 'airport' || s.type === 'airfield') {
        const intl = s.type === 'airport';
        const runways = intl ? [[-h * 0.22, w * 0.84, 0], [h * 0.06, w * 0.68, w * 0.06]] : [[-h * 0.12, w * 0.86, 0]];
        fill('#d4d2dc', P => rectP(P, -w * 0.28, h * (intl ? 0.18 : 0.16), w * 0.28, h * 0.33));            // apron
        line('#d0ced8', Math.max(25 / mpp, 1 * k), P => { const a = T(-w * 0.4, runways[0][0] + h * 0.09), b = T(w * 0.4, runways[0][0] + h * 0.09); P.moveTo(a[0], a[1]); P.lineTo(b[0], b[1]); for (const f of [-0.3, 0, 0.3]) { const c = T(w * f, runways[0][0]), d = T(w * f, h * 0.2); P.moveTo(c[0], c[1]); P.lineTo(d[0], d[1]); } });
        for (const [v, len, du] of runways) {
          fill('#bfbcc9', P => rectP(P, du - len / 2, v - 30, du + len / 2, v + 30));
          if (z >= 12) line('#ffffff', Math.max(1, 1 / mpp), P => { const a = T(du - len / 2 + 80, v), b = T(du + len / 2 - 80, v); P.moveTo(a[0], a[1]); P.lineTo(b[0], b[1]); }, [30 / mpp, 25 / mpp]);
        }
        if (z >= 11) {
          rectP(blds, -w * 0.2, h * 0.33, w * 0.2, h * 0.41);                       // terminal
          for (let q = 0; q < (intl ? 3 : 1); q++) rectP(blds, w * 0.3 + q * 110, h * 0.18, w * 0.3 + q * 110 + 80, h * 0.3);   // hangars
          rectP(blds, w * 0.24, h * 0.34, w * 0.24 + 18, h * 0.34 + 18);              // tower
        }
      } else if (s.type === 'military') {
        ctx.save(); ctx.clip(area);
        if (z >= 10) line('rgba(200,140,130,0.35)', 1 * k, P => { for (let q = -w; q < w; q += 90) { const a = T(q - h / 2, -h / 2), b = T(q + h / 2, h / 2); P.moveTo(a[0], a[1]); P.lineTo(b[0], b[1]); } });
        fill('#e3dbcf', P => rectP(P, w * 0.05, -h * 0.25, w * 0.32, h * 0.2));        // parade ground
        fill('#cfe2bd', P => rectP(P, w * 0.36, -h * 0.45, w * 0.48, h * 0.45));       // firing range
        fill('#d9d7dc', P => rectP(P, -w * 0.45, h * 0.25, -w * 0.05, h * 0.44));      // vehicle depot
        ctx.restore();
        if (z >= 11) for (let a = -w * 0.44; a < -w * 0.02; a += 95) for (let b = -h * 0.42; b < h * 0.2; b += 38) rectP(blds, a, b, a + 70, b + 16);
      } else if (s.type === 'power') {
        if (z >= 11) {
          rectP(blds, -w * 0.4, -h * 0.35, w * 0.05, h * 0.05);
          rectP(blds, w * 0.08, -h * 0.4, w * 0.13, -h * 0.33);
          const towers = new Path2D();
          for (let q = 0; q < 3; q++) { const [cx, cy] = T(-w * 0.3 + q * 130, h * 0.28); const rr = 48 / mpp; towers.moveTo(cx + rr, cy); towers.arc(cx, cy, rr, 0, Math.PI * 2); }
          ctx.fillStyle = '#d2cdd9'; ctx.fill(towers); ctx.strokeStyle = '#b5afbf'; ctx.lineWidth = Math.max(1, 6 / mpp); ctx.stroke(towers);
          line('#bdb8c6', Math.max(0.8, 1.5 / mpp), P => { for (let a = w * 0.15; a < w * 0.45; a += 25) { const p = T(a, -h * 0.1), q = T(a, h * 0.4); P.moveTo(p[0], p[1]); P.lineTo(q[0], q[1]); } });
        }
      } else if (s.type === 'nuclear') {
        if (z >= 11) {
          const domes = new Path2D(), towers = new Path2D();
          for (let q = 0; q < 2; q++) { const [cx, cy] = T(-w * 0.3 + q * 120, -h * 0.15); const rr = 30 / mpp; domes.moveTo(cx + rr, cy); domes.arc(cx, cy, rr, 0, Math.PI * 2); }
          for (let q = 0; q < 2; q++) { const [cx, cy] = T(w * 0.15 + q * 170, h * 0.2); const rr = 70 / mpp; towers.moveTo(cx + rr, cy); towers.arc(cx, cy, rr, 0, Math.PI * 2); }
          rectP(blds, -w * 0.42, h * 0.05, -w * 0.05, h * 0.3);
          ctx.fillStyle = '#d2cdd9'; ctx.fill(towers); ctx.strokeStyle = '#b5afbf'; ctx.lineWidth = Math.max(1, 8 / mpp); ctx.stroke(towers);
          ctx.fillStyle = '#c9c4d6'; ctx.fill(domes); ctx.strokeStyle = '#a49db3'; ctx.lineWidth = Math.max(1, 3 / mpp); ctx.stroke(domes);
        }
      } else if (s.type === 'wind') {
        if (z >= 10) {
          const tw = new Path2D(), blades = new Path2D(), rot = (s.seed % 628) / 100;
          for (let a = -w * 0.45; a <= w * 0.45; a += 400) for (let b = -h * 0.4; b <= h * 0.4; b += 450) {
            const [cx, cy] = T(a + ((b / 450) % 2) * 200, b), rr = Math.max(2 * k, 3 / mpp), L = Math.max(5 * k, 55 / mpp);
            tw.moveTo(cx + rr, cy); tw.arc(cx, cy, rr, 0, Math.PI * 2);
            for (let q = 0; q < 3; q++) { const an = rot + q * 2.094; blades.moveTo(cx, cy); blades.lineTo(cx + Math.cos(an) * L, cy + Math.sin(an) * L); }
          }
          ctx.strokeStyle = '#8f96a8'; ctx.lineWidth = Math.max(0.8 * k, 3 / mpp); ctx.stroke(blades); ctx.fillStyle = '#f5f6f8'; ctx.fill(tw); ctx.strokeStyle = '#7c8396'; ctx.lineWidth = 0.6 * k; ctx.stroke(tw);
        }
      } else if (s.type === 'hydro') {
        // dam wall across the river, reservoir upstream, power house below
        const [ax, ay] = T(-w * 0.1, -h / 2), [bx, by] = T(-w * 0.1, h / 2);
        // reservoir: a drowned valley, a lobed ellipse reaching upstream from the dam wall
        const res = new Path2D(); {
          const L = w * 2.4 + 300, Wd = h * 0.75, N = 48;
          for (let q = 0; q <= N; q++) {
            const t = q / N * Math.PI * 2, wob = 1 + 0.22 * G.SeedWorld.noise2(Math.cos(t) * 2 + s.seed % 97, Math.sin(t) * 2, 7) + 0.1 * Math.sin(t * 5 + s.seed);
            const u = -w * 0.1 - L / 2 + Math.cos(t) * L / 2 * wob, v = Math.sin(t) * Wd * wob * (0.55 + 0.45 * Math.sin(t / 2 + 0.6));
            const [X, Y] = T(Math.min(u, -w * 0.1), v); q ? res.lineTo(X, Y) : res.moveTo(X, Y);
          }
          res.closePath();
        }
        ctx.fillStyle = WATER_CSS; ctx.fill(res);
        ctx.strokeStyle = '#8d8a96'; ctx.lineWidth = Math.max(2 * k, 14 / mpp); ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
        if (z >= 12) rectP(blds, w * 0.05, -h * 0.12, w * 0.35, h * 0.12);
      } else if (s.type === 'solar') {
        if (z >= 11) fill('#8798c2', P => { for (let b = -h * 0.45; b < h * 0.45; b += 12) rectP(P, -w * 0.46, b, w * 0.46, b + 6); });
        else fill('#a8b6d4', P => rectP(P, -w * 0.46, -h * 0.45, w * 0.46, h * 0.45));
      }
      if (z >= 11) {
        const air = s.type === 'airport' || s.type === 'airfield';
        if (air) fill('#dcdad6', P => rectP(P, -w * 0.12, h * 0.42, w * 0.12, h * 0.48));       // car park
        line('#d4ccc0', Math.max(2 * k, 11 / mpp), P => { const a = T(0, h / 2 + 45), b = T(0, air ? h * 0.41 : h * 0.3); P.moveTo(a[0], a[1]); P.lineTo(b[0], b[1]); });
        line('#ffffff', Math.max(1.2 * k, 8 / mpp), P => { const a = T(0, h / 2 + 45), b = T(0, air ? h * 0.41 : h * 0.3); P.moveTo(a[0], a[1]); P.lineTo(b[0], b[1]); });
        rectP(blds, 10, h / 2 - 14, 22, h / 2 - 4);                                       // gatehouse
      }
      ctx.fillStyle = '#d5d2dd'; ctx.fill(blds); ctx.strokeStyle = '#b9b5c4'; ctx.lineWidth = 0.6 * k; ctx.stroke(blds);
      void r;
    }
    // power lines from plants to their towns
    if (z >= 8) {
      const P = new Path2D(), pyl = new Path2D();
      for (const s of world.sitesInRect(X0 - 40000, Y0 - 40000, X0 + TW + 40000, Y0 + TW + 40000)) {
        if (s.type !== 'power' && s.type !== 'solar') continue;
        const c = s.city, dx = c.x - s.x, dy = c.y - s.y, L = Math.hypot(dx, dy), end = L - c.R * 0.85;
        if (end <= 0) continue;
        const a = [(s.x - X0) / mpp, (s.y - Y0) / mpp], b = [(s.x + dx / L * end - X0) / mpp, (s.y + dy / L * end - Y0) / mpp];
        P.moveTo(a[0], a[1]); P.lineTo(b[0], b[1]);
        if (z >= 12) for (let d = 0; d < end; d += 320) { const X = (s.x + dx / L * d - X0) / mpp, Y = (s.y + dy / L * d - Y0) / mpp; pyl.rect(X - 1.5 * k, Y - 1.5 * k, 3 * k, 3 * k); }
      }
      ctx.strokeStyle = 'rgba(120,112,140,0.75)'; ctx.lineWidth = 0.8 * k; ctx.stroke(P);
      ctx.fillStyle = '#857d96'; ctx.fill(pyl);
    }
  }

  // ------------------------------------------------------------ countryside places: villages, coast, reserves, farmsteads
  const SMALL = p => p.type !== 'reserve' && p.type !== 'grounds' && p.type !== 'pass';
  function smallPlaces(world, x0, y0, x1, y1) { return world.placesInRect(x0, y0, x1, y1).filter(SMALL); }
  function inPlaces(world, list, x, y) {
    for (const p of list) {
      const e = world.placeLayout(p).ext, dx = x - p.x, dy = y - p.y, u = dx * p.ca + dy * p.sa, v = -dx * p.sa + dy * p.ca;
      if (u >= e[0] - 15 && u <= e[2] + 15 && v >= e[1] - 15 && v <= e[3] + 15) return true;
    }
    return false;
  }
  const GROUP_COL = { h: '#d9d1c4', s: '#e6cfae', c: '#e2d3bd', t: '#e2c49e', i: '#d3d0dc', f: '#cfc3b1', g: '#e3eef2' };
  const UMB = ['#e57368', '#f2a54a', '#5f9fe0', '#6fbf73', '#f0d35a'];
  function drawPlaces(ctx, world, z, X0, Y0, TW, res) {
    if (z < 6) return;
    const mpp = TW / res, k = res / 256, sx = x => (x - X0) / mpp, sy = y => (y - Y0) / mpp;
    const list = world.placesInRect(X0 - 2000, Y0 - 2000, X0 + TW + 2000, Y0 + TW + 2000);
    // protected areas and fishing grounds
    for (const p of list) {
      if (p.type === 'reserve') {
        const P = new Path2D();
        for (let q = 0; q <= 96; q++) { const th = q / 96 * Math.PI * 2, R = world.reserveR(p, th); const X = sx(p.x + Math.cos(th) * R), Y = sy(p.y + Math.sin(th) * R); if (q) P.lineTo(X, Y); else P.moveTo(X, Y); }
        ctx.fillStyle = 'rgba(110,185,100,0.12)'; ctx.fill(P);
        ctx.setLineDash([6 * k, 4 * k]); ctx.strokeStyle = 'rgba(70,150,70,0.75)'; ctx.lineWidth = 1.4 * k; ctx.stroke(P); ctx.setLineDash([]);
      } else if (p.type === 'grounds' && z >= 7) {
        ctx.save(); ctx.translate(sx(p.x), sy(p.y)); ctx.rotate(p.ang);
        ctx.beginPath(); ctx.ellipse(0, 0, p.rad / mpp, p.rad * 0.6 / mpp, 0, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(70,120,210,0.07)'; ctx.fill();
        ctx.setLineDash([5 * k, 4 * k]); ctx.strokeStyle = 'rgba(70,120,210,0.5)'; ctx.lineWidth = 1.1 * k; ctx.stroke(); ctx.setLineDash([]);
        if (z >= 10) {   // fishing boats out at sea
          const r = rng(p.seed);
          for (let q = 0; q < 9; q++) { const a = r() * 6.28, d = Math.sqrt(r()) * 0.85; ctx.save(); ctx.translate(Math.cos(a) * d * p.rad / mpp, Math.sin(a) * d * p.rad * 0.6 / mpp); ctx.rotate(r() * 6.28);
            ctx.beginPath(); ctx.ellipse(0, 0, Math.max(2 * k, 9 / mpp), Math.max(0.9 * k, 3 / mpp), 0, 0, Math.PI * 2); ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.strokeStyle = '#6d7f99'; ctx.lineWidth = 0.7 * k; ctx.stroke(); ctx.restore(); }
        }
        ctx.restore();
      }
    }
    if (z < 9) return;
    // farmsteads
    if (z >= 11) {
      const FR = 3000, yards = new Path2D(), blds = {}, silos = new Path2D(), tracks = new Path2D(), ponds = new Path2D();
      for (let rj = Math.floor((Y0 - 200) / FR); rj <= Math.floor((Y0 + TW + 200) / FR); rj++)
        for (let ri = Math.floor((X0 - 200) / FR); ri <= Math.floor((X0 + TW + 200) / FR); ri++)
          for (const f of world.farmsteads(ri, rj)) {
            const T = (u, v) => [sx(f.x + u * f.ca - v * f.sa), sy(f.y + u * f.sa + v * f.ca)];
            const rect = (P, a) => { const q = [T(a[0], a[1]), T(a[2], a[1]), T(a[2], a[3]), T(a[0], a[3])]; P.moveTo(q[0][0], q[0][1]); for (let i = 1; i < 4; i++) P.lineTo(q[i][0], q[i][1]); P.closePath(); };
            const L = world.farmLayout(f), tr = world.farmTrack(f);
            if (tr) { tracks.moveTo(sx(tr[0]), sy(tr[1])); tracks.lineTo(sx(tr[2]), sy(tr[3])); tracks.lineTo(sx(tr[4]), sy(tr[5])); }
            rect(yards, L.yard);
            for (const b of L.B) { const P = blds[b[6]] || (blds[b[6]] = new Path2D()); rect(P, b); }
            for (const [u, v, rr] of L.silos) { const [X, Y] = T(u, v); silos.moveTo(X + rr / mpp, Y); silos.arc(X, Y, rr / mpp, 0, Math.PI * 2); }
            if (L.ponds) for (const pd of L.ponds) rect(ponds, pd);
          }
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#d9cfbd'; ctx.lineWidth = Math.max(1.6 * k, 6 / mpp); ctx.stroke(tracks);
      ctx.strokeStyle = '#fbf8f1'; ctx.lineWidth = Math.max(0.9 * k, 4 / mpp); ctx.stroke(tracks);
      ctx.fillStyle = '#e8e0cb'; ctx.fill(yards);
      ctx.fillStyle = WATER_CSS; ctx.fill(ponds); ctx.strokeStyle = '#c9bfa8'; ctx.lineWidth = 0.6 * k; ctx.stroke(ponds);
      if (z >= 12) {
        for (const g in blds) { ctx.fillStyle = GROUP_COL[g]; ctx.fill(blds[g]); ctx.strokeStyle = BLD_LINE; ctx.lineWidth = 0.6 * k; ctx.stroke(blds[g]); }
        ctx.fillStyle = '#d3d0cb'; ctx.fill(silos); ctx.strokeStyle = '#a9a39a'; ctx.lineWidth = 0.6 * k; ctx.stroke(silos);
      } else for (const g in blds) { ctx.fillStyle = '#cfc7bb'; ctx.fill(blds[g]); }
    }
    // villages, beaches, harbours, lodges...
    for (const p of list) {
      if (!SMALL(p)) continue;
      const L = world.placeLayout(p), e = L.ext;
      const T = (u, v) => [sx(p.x + u * p.ca - v * p.sa), sy(p.y + u * p.sa + v * p.ca)];
      const rect = (P, a) => { const q = [T(a[0], a[1]), T(a[2], a[1]), T(a[2], a[3]), T(a[0], a[3])]; P.moveTo(q[0][0], q[0][1]); for (let i = 1; i < 4; i++) P.lineTo(q[i][0], q[i][1]); P.closePath(); };
      const [cx, cy] = T((e[0] + e[2]) / 2, (e[1] + e[3]) / 2), rad = Math.hypot(e[2] - e[0], e[3] - e[1]) / 2 / mpp;
      if (cx < -rad - 20 || cy < -rad - 20 || cx > res + rad + 20 || cy > res + rad + 20) continue;
      if (z < 11) {
        if (p.type === 'village' || p.type === 'fishing' || p.type === 'resort') {
          const P = new Path2D();
          for (const b of L.B) rect(P, [b[0] - 14, b[1] - 14, b[2] + 14, b[3] + 14]);
          ctx.fillStyle = '#d6cfc3'; ctx.fill(P);
        }
        if (L.X.sand.length) { const P = new Path2D(); for (const a of L.X.sand) rect(P, a); ctx.fillStyle = '#f3e2b0'; ctx.fill(P); }
        continue;
      }
      const X = L.X, fillR = (arr, col) => { if (!arr.length) return; const P = new Path2D(); for (const a of arr) rect(P, a); ctx.fillStyle = col; ctx.fill(P); return P; };
      fillR(X.green, '#dcebcf');
      fillR(X.sand, '#f4e3b2');
      fillR(X.paved, '#efe9df');
      const lots = fillR(X.lots, '#dcdad6');
      if (lots && z >= 15) { ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1; ctx.stroke(lots); }
      if (X.lanes.length) {
        const P = new Path2D();
        for (const [a, b, c, d] of X.lanes) { const A = T(a, b), B2 = T(c, d); P.moveTo(A[0], A[1]); P.lineTo(B2[0], B2[1]); }
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#d4ccc0'; ctx.lineWidth = Math.max(2 * k, 9 / mpp); ctx.stroke(P);
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1.2 * k, 7 / mpp); ctx.stroke(P);
      }
      if (X.pier.length) { const P = fillR(X.pier, '#c9ae86'); ctx.strokeStyle = '#a48a63'; ctx.lineWidth = 0.6 * k; ctx.stroke(P); }
      fillR(X.racks, '#b9a27f');
      if (z >= 13) {
        if (X.cages.length) { const P = new Path2D(); for (const [u, v, r] of X.cages) { const [a, b] = T(u, v); P.moveTo(a + r / mpp, b); P.arc(a, b, r / mpp, 0, Math.PI * 2); } ctx.strokeStyle = '#6f88a6'; ctx.lineWidth = Math.max(1, 1.2 / mpp); ctx.stroke(P); }
        for (const [u, v, len, a] of X.boats) {
          const [bx, by] = T(u, v);
          ctx.save(); ctx.translate(bx, by); ctx.rotate(p.ang + a);
          ctx.beginPath(); ctx.ellipse(0, 0, len / 2 / mpp, len / 6 / mpp, 0, 0, Math.PI * 2);
          ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.strokeStyle = '#61758f'; ctx.lineWidth = 0.8 * k; ctx.stroke(); ctx.restore();
        }
        if (z >= 14) {
          const U = UMB.map(() => new Path2D());
          for (const [u, v, c] of X.umbrellas) { const [a, b] = T(u, v), r = Math.max(1, 1.4 / mpp); U[c].moveTo(a + r, b); U[c].arc(a, b, r, 0, Math.PI * 2); }
          U.forEach((P, i) => { ctx.fillStyle = UMB[i]; ctx.fill(P); });
          const TP = new Path2D();
          for (const [u, v] of X.tents) rect(TP, [u - 2, v - 1.6, u + 2, v + 1.6]);
          ctx.fillStyle = '#e2894f'; ctx.fill(TP);
        }
      }
      for (const [u, v, r, col] of X.round) {
        const [a, b] = T(u, v); ctx.beginPath(); ctx.arc(a, b, Math.max(1.5 * k, r / mpp), 0, Math.PI * 2);
        ctx.fillStyle = col; ctx.fill(); ctx.strokeStyle = p.type === 'lighthouse' ? '#d0453b' : '#b9b2a6'; ctx.lineWidth = p.type === 'lighthouse' ? Math.max(1.5 * k, 2 / mpp) : 0.6 * k; ctx.stroke();
      }
      if (L.B.length) {
        const G = {};
        for (const b of L.B) { const P = G[b[6]] || (G[b[6]] = new Path2D()); rect(P, b); }
        for (const g in G) { ctx.fillStyle = GROUP_COL[g]; ctx.fill(G[g]); ctx.strokeStyle = '#b5ab9c'; ctx.lineWidth = 0.7 * k; ctx.stroke(G[g]); }
      }
    }
  }

  // ------------------------------------------------------------ sea ports, river quays
  const BOX = ['#d9534f', '#3a7bd5', '#f0ad4e', '#5cb85c', '#8e6fc1', '#e8e2d6'];
  function drawPorts(ctx, world, z, X0, Y0, TW, res) {
    if (z < 10) return;
    const mpp = TW / res, k = res / 256, sx = x => (x - X0) / mpp, sy = y => (y - Y0) / mpp;
    for (const p of world.portsInRect(X0 - 500, Y0 - 500, X0 + TW + 500, Y0 + TW + 500)) {
      const L = world.portLayout(p), X = L.X;
      const T = (u, v) => [sx(p.x + u * p.ca - v * p.sa), sy(p.y + u * p.sa + v * p.ca)];
      const rect = (P, a) => { const q = [T(a[0], a[1]), T(a[2], a[1]), T(a[2], a[3]), T(a[0], a[3])]; P.moveTo(q[0][0], q[0][1]); for (let i = 1; i < 4; i++) P.lineTo(q[i][0], q[i][1]); P.closePath(); };
      const fillR = (arr, col, stroke) => { if (!arr.length) return; const P = new Path2D(); for (const a of arr) rect(P, a); ctx.fillStyle = col; ctx.fill(P); if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 0.8 * k; ctx.stroke(P); } };
      fillR(X.quay, '#dcd9e2', '#bdb8c8');
      fillR(X.piers, '#d2cfd8', '#aaa5b6');
      if (z < 12) continue;
      fillR(X.lots, '#d6d4d1');
      fillR(X.pontoons, '#c9ae86');
      const boxes = BOX.map(() => new Path2D());
      if (z >= 13) for (const b of X.boxes) rect(boxes[b[4]], b);
      boxes.forEach((P, i) => { ctx.fillStyle = BOX[i]; ctx.fill(P); });
      // ships at berth
      for (const [u, v, len, beam] of X.ships) {
        const pts = [[u - len / 2, v - beam / 2], [u + len / 2 - beam, v - beam / 2], [u + len / 2, v], [u + len / 2 - beam, v + beam / 2], [u - len / 2, v + beam / 2]].map(([a, b]) => T(a, b));
        ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (const q of pts.slice(1)) ctx.lineTo(q[0], q[1]); ctx.closePath();
        ctx.fillStyle = '#f7f7f9'; ctx.fill(); ctx.strokeStyle = '#5c6b82'; ctx.lineWidth = Math.max(1, 1.2 * k); ctx.stroke();
        if (z >= 14) { const P = new Path2D(); for (let a = u - len / 2 + 15; a < u + len / 2 - beam - 10; a += 14) rect(P, [a, v - beam / 2 + 4, a + 12, v + beam / 2 - 4]); ctx.fillStyle = 'rgba(90,110,140,0.35)'; ctx.fill(P); }
      }
      if (X.cranes.length) {   // ship-to-shore cranes straddling the quay edge
        const P = new Path2D();
        for (const u of X.cranes) { const a = T(u, 20), b = T(u, 105), c = T(u + 14, 20), d = T(u + 14, 105); P.moveTo(a[0], a[1]); P.lineTo(b[0], b[1]); P.moveTo(c[0], c[1]); P.lineTo(d[0], d[1]); }
        ctx.strokeStyle = '#d0453b'; ctx.lineWidth = Math.max(1.2 * k, 3 / mpp); ctx.stroke(P);
      }
      if (z >= 13) for (const [u, v, len] of X.boats) {
        const [bx, by] = T(u, v); ctx.save(); ctx.translate(bx, by); ctx.rotate(p.ang + Math.PI / 2);
        ctx.beginPath(); ctx.ellipse(0, 0, len / 2 / mpp, len / 6 / mpp, 0, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = '#61758f'; ctx.lineWidth = 0.7 * k; ctx.stroke(); ctx.restore();
      }
      const G = {};
      for (const b of L.B) { const P = G[b[6]] || (G[b[6]] = new Path2D()); rect(P, b); }
      for (const g in G) { ctx.fillStyle = GROUP_COL[g]; ctx.fill(G[g]); ctx.strokeStyle = '#b5ab9c'; ctx.lineWidth = 0.7 * k; ctx.stroke(G[g]); }
    }
  }
  // paved quays along rivers inside towns (drawn under the river, so only the banks show)
  function riverQuays(ctx, world, z, X0, Y0, TW, res) {
    if (z < 13) return;
    const mpp = TW / res, near = world.citiesInRect(X0 - 30000, Y0 - 30000, X0 + TW + 30000, Y0 + TW + 30000);
    if (!near.length) return;
    const P = new Path2D(), byW = new Map();
    for (const r of world.riversInRect(X0 - 200, Y0 - 200, X0 + TW + 200, Y0 + TW + 200)) {
      for (let s = 0; s < r.w.length - 1; s++) {
        const ax = r.p[s * 2], ay = r.p[s * 2 + 1], bx = r.p[s * 2 + 2], by = r.p[s * 2 + 3];
        if (Math.max(ax, bx) < X0 - 100 || Math.min(ax, bx) > X0 + TW + 100 || Math.max(ay, by) < Y0 - 100 || Math.min(ay, by) > Y0 + TW + 100) continue;
        if (!world.inCity((ax + bx) / 2, (ay + by) / 2, near)) continue;
        if (r.w[s] < 25) continue;                 // creeks get no stone embankment
        const w = Math.round(r.w[s] / 4) * 4;
        let path = byW.get(w); if (!path) byW.set(w, path = new Path2D());
        path.moveTo((ax - X0) / mpp, (ay - Y0) / mpp); path.lineTo((bx - X0) / mpp, (by - Y0) / mpp);
      }
    }
    ctx.lineCap = 'round';
    for (const [w, path] of byW) { ctx.strokeStyle = '#e6dfd2'; ctx.lineWidth = (w + 22) / mpp; ctx.stroke(path); ctx.strokeStyle = '#b9b2a6'; ctx.lineWidth = (w + 4) / mpp; ctx.stroke(path); }
    void P;
  }
  // river boats moored along town quays
  function riverBoats(ctx, world, z, X0, Y0, TW, res) {
    if (z < 14) return;
    const mpp = TW / res, k = res / 256, near = world.citiesInRect(X0 - 30000, Y0 - 30000, X0 + TW + 30000, Y0 + TW + 30000);
    if (!near.length) return;
    for (const r of world.riversInRect(X0 - 100, Y0 - 100, X0 + TW + 100, Y0 + TW + 100)) {
      for (let s = 0; s < r.w.length - 1; s++) {
        const h = hash3(r.id, s, world.S + 3);
        if ((h & 3) !== 0 || r.w[s] < 25) continue;
        const ax = r.p[s * 2], ay = r.p[s * 2 + 1], bx = r.p[s * 2 + 2], by = r.p[s * 2 + 3];
        const t = ((h >>> 4) & 255) / 255, x = ax + (bx - ax) * t, y = ay + (by - ay) * t;
        if (x < X0 - 50 || x > X0 + TW + 50 || y < Y0 - 50 || y > Y0 + TW + 50 || !world.inCity(x, y, near)) continue;
        const a = Math.atan2(by - ay, bx - ax), side = (h >>> 12) & 1 ? 1 : -1, off = r.w[s] / 2 - 6;
        const len = (h >>> 13) & 1 ? 40 + (h >>> 14) % 40 : 12 + (h >>> 14) % 10;     // barge or river cruiser / small boat
        ctx.save(); ctx.translate((x - Math.sin(a) * off * side - X0) / mpp, (y + Math.cos(a) * off * side - Y0) / mpp); ctx.rotate(a);
        ctx.beginPath(); ctx.roundRect(-len / 2 / mpp, -3.5 / mpp, len / mpp, 7 / mpp, 2 / mpp);
        ctx.fillStyle = len > 30 ? '#8e7f6a' : '#ffffff'; ctx.fill(); ctx.strokeStyle = '#5f6d80'; ctx.lineWidth = 0.7 * k; ctx.stroke(); ctx.restore();
      }
    }
  }
  // platforms & shelters for stations outside the big station blocks
  function drawStations(ctx, world, z, X0, Y0, TW, res) {
    if (z < 12) return;
    const mpp = TW / res, k = res / 256;
    for (const st of world.stationsInRect(X0 - 300, Y0 - 300, X0 + TW + 300, Y0 + TW + 300)) {
      if (st.kind === 'main') continue;
      const rl = world.rails[st.lines[0]], P = rl.p;
      let bk = 0, bd = 1e18;
      for (let q = 0; q < P.length / 2; q++) { const d = (P[q * 2] - st.x) ** 2 + (P[q * 2 + 1] - st.y) ** 2; if (d < bd) { bd = d; bk = q; } }
      const q2 = Math.min(P.length / 2 - 1, bk + 1), q1 = q2 - 1, a = Math.atan2(P[q2 * 2 + 1] - P[q1 * 2 + 1], P[q2 * 2] - P[q1 * 2]);
      const len = st.kind === 'town' ? 220 : 110;
      ctx.save(); ctx.translate((st.x - X0) / mpp, (st.y - Y0) / mpp); ctx.rotate(a);
      ctx.fillStyle = '#d6d2de'; ctx.strokeStyle = '#a9a3b7'; ctx.lineWidth = 0.7 * k;
      for (const side of st.kind === 'town' ? [-1, 1] : [1]) { ctx.beginPath(); ctx.rect(-len / 2 / mpp, (side > 0 ? 6 : -12) / mpp, len / mpp, 6 / mpp); ctx.fill(); ctx.stroke(); }
      ctx.fillStyle = '#e2d3bd'; ctx.strokeStyle = '#b5ab9c';
      ctx.beginPath(); ctx.rect(-12 / mpp, 14 / mpp, 24 / mpp, (st.kind === 'town' ? 14 : 8) / mpp); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
  }

  // ------------------------------------------------------------ cities: ground layer
  function cityGround(ctx, world, z, X0, Y0, TW, res, info) {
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
    const p = [0, 0], q = [0, 0];
    const extr = z >= 16 ? 60 : 0;
    const segStep = Math.max(45, mpp * 6);
    const rect = (c, x0, y0, x1, y1, stepM) => {
      const pts = [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]];
      let first = true;
      for (const [ax, ay, bx, by] of pts) {
        const len = Math.abs(bx - ax) + Math.abs(by - ay);
        const n = c.warpA ? Math.max(1, Math.ceil(len / stepM)) : 1;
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
      const M = c.warpA * 0.6 + 200 + extr;
      let lx0 = 1e30, ly0 = 1e30, lx1 = -1e30, ly1 = -1e30;
      for (const [x, y] of [[X0 - M, Y0 - M], [X1 + M, Y0 - M], [X0 - M, Y1 + M], [X1 + M, Y1 + M]]) {
        world.toLocalRot(c, x, y, q);
        lx0 = Math.min(lx0, q[0]); lx1 = Math.max(lx1, q[0]); ly0 = Math.min(ly0, q[1]); ly1 = Math.max(ly1, q[1]);
      }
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
      if (z < 10) { fillAll(cells, S.urbanFar, cl => rect(c, cl.x0, cl.y0, cl.x1, cl.y1, 1e9)); continue; }
      if (z < 12) {
        const A = Math.max(ART, mpp * 0.9);
        fillAll(cells, S.arterial, cl => rect(c, cl.x0, cl.y0, cl.x1, cl.y1, segStep));
        for (const kind of ['urban', 'park', 'stadium', ...BIGK])
          fillAll(cells.filter(cl => cl.kind === kind), kind === 'urban' ? S.urban : S.blocks[kind], cl => rect(c, cl.x0 + A, cl.y0 + A, cl.x1 - A, cl.y1 - A, segStep));
        continue;
      }
      const blocks = [];
      for (const cl of cells) for (const b of world.blocks(c, cl)) blocks.push(b);
      entry.blocks = blocks;
      info.blocks += blocks.length;
      // riverside / railside cells: keep the main-road ring, open land inside
      const openCells = cells.filter(cl => cl.nearRiver || cl.nearRail);
      fillAll(openCells, S.arterial, cl => rect(c, cl.x0, cl.y0, cl.x1, cl.y1, segStep));
      fillAll(openCells.filter(cl => cl.nearRiver), '#d6e9cc', cl => rect(c, cl.x0 + ART, cl.y0 + ART, cl.x1 - ART, cl.y1 - ART, segStep));
      fillAll(openCells.filter(cl => !cl.nearRiver), '#e4e1dc', cl => rect(c, cl.x0 + ART, cl.y0 + ART, cl.x1 - ART, cl.y1 - ART, segStep));
      fillAll(blocks, S.arterial, b => rect(c, b.pad[0], b.pad[1], b.pad[2], b.pad[3], segStep));
      fillAll(blocks, S.street, b => rect(c, b.L[0], b.L[1], b.L[2], b.L[3], segStep));
      const byType = {};
      for (const b of blocks) (byType[b.type] = byType[b.type] || []).push(b);
      for (const t in byType) fillAll(byType[t], S.blocks[t] || S.blocks.res, b => rect(c, b.B[0], b.B[1], b.B[2], b.B[3], segStep));
    }
    return out;
  }

  // ------------------------------------------------------------ cities: bridges, facilities, buildings
  function cityTop(ctx, world, z, X0, Y0, TW, res, info, entries) {
    if (z < 10 || !entries.length) return;
    const mpp = TW / res, k = res / 256, p = [0, 0];
    const bridge = new Path2D();
    let anyBridge = false;
    const edgePt = (c, cl, vertical, t) => {
      world.toWorld(c, vertical ? cl.x1 : cl.x0 + c.S * t, vertical ? cl.y0 + c.S * t : cl.y1, p);
      return p;
    };
    for (const { c, cells } of entries) {
      for (const cl of cells) {
        if (!cl.nearRiver) continue;
        for (const [ni, nj, vertical] of [[cl.i + 1, cl.j, true], [cl.i, cl.j + 1, false]]) {
          if (!world.cell(c, ni, nj)) continue;
          const steps = Math.ceil(c.S / 15);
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
              anyBridge = true; run = -1;
            }
          }
        }
      }
    }
    if (anyBridge) {
      const bw = Math.max(2 * ART / mpp, 1.8 * k);
      ctx.lineCap = 'butt'; ctx.lineJoin = 'round';
      ctx.strokeStyle = '#b9b2a6'; ctx.lineWidth = bw + 2 * k; ctx.stroke(bridge);
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = bw; ctx.stroke(bridge);
    }
    if (z < 12) return;

    const lim = 60 / mpp + 40;
    const blds = [], doors = [];
    const featGreen = new Path2D(), featLines = new Path2D(), stands = new Path2D(), track = new Path2D();
    const graves = new Path2D(), parkTrees = new Path2D(), lots = new Path2D(), lotLines = new Path2D();
    const platforms = new Path2D(), tracks = new Path2D();
    const stallPaths = S.stalls.map(() => new Path2D());
    const shapeP = {}, fences = new Path2D(), walls = new Path2D();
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
        const [x0, y0, x1, y1] = b.B, w = x1 - x0, h = y1 - y0, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
        if (b.type === 'stadium') {
          const rx = Math.min(140, w * 0.38), ry = Math.min(rx * 0.8, h * 0.38);
          ellipse(stands, f, cx, cy, rx, ry);
          if (z >= 13) ellipse(track, f, cx, cy, rx * 0.74, ry * 0.7);
          const s = Math.min(1, rx / 140);
          rectPath(featGreen, f, cx - 52 * s, cy - 34 * s, cx + 52 * s, cy + 34 * s);
          if (z >= 14) { rectPath(featLines, f, cx - 50 * s, cy - 32 * s, cx + 50 * s, cy + 32 * s); segPath(featLines, f, cx, cy - 32 * s, cx, cy + 32 * s); }
          parkingLot(f, x0 + 4, y0 + 4, x0 + w * 0.25, y0 + h * 0.3);
          continue;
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
        const list = world.buildings(c, b);
        const ex = b.extra;
        if (ex && z >= 13) {
          if (ex.field) { const [a0, b0, a1, b1] = ex.field; rectPath(featGreen, f, a0, b0, a1, b1); if (z >= 14) rectPath(featLines, f, a0 + 3, b0 + 3, a1 - 3, b1 - 3); }
          if (ex.lot) parkingLot(f, ...ex.lot);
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
            if (ex.lot) parkingLot(f, ...ex.lot);
          }
        }
        if (z < 14) continue;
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
          blds.push({ poly, h: bl[4], use: bl[5], cy: mxy, retail: bl[9] || 0 });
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
    ctx.fillStyle = '#cdc6bb'; ctx.fill(stands);
    ctx.fillStyle = '#d98d70'; ctx.fill(track);
    ctx.fillStyle = '#8fcf7e'; ctx.fill(featGreen);
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = Math.max(0.6, 1.2 / mpp); ctx.stroke(featLines);
    ctx.fillStyle = '#b9c4b5'; ctx.fill(graves);
    stallPaths.forEach((P, i) => { ctx.fillStyle = S.stalls[i]; ctx.fill(P); });
    if (z < 14) return;

    info.buildings += blds.length;
    ctx.lineWidth = k * 0.6; ctx.strokeStyle = BLD_LINE;
    if (z < 16) {
      const byUse = new Map();
      for (const b of blds) { let P = byUse.get(b.use); if (!P) byUse.set(b.use, P = new Path2D()); polyPath(P, b.poly, 0, 0); }
      for (const [use, P] of byUse) { ctx.fillStyle = USE_COL[use]; ctx.fill(P); if (z >= 15) ctx.stroke(P); }
    } else {
      blds.sort((a, b) => a.cy - b.cy);
      for (const b of blds) {
        const lift = Math.min(b.h, 150) * 0.1 / mpp, P = b.poly;
        ctx.fillStyle = USE_WALL[b.use];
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
        ctx.fillStyle = USE_COL[b.use]; ctx.fill(); ctx.stroke();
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

  // ------------------------------------------------------------ railways & ferries
  function drawRails(ctx, world, z, X0, Y0, TW, res) {
    if (z < 5) return;
    const mpp = TW / res, k = res / 256, M = 1000;
    const rails = world.railsInRect(X0 - M, Y0 - M, X0 + TW + M, Y0 + TW + M);
    const ferries = world.ferries.filter(f => f.x1 >= X0 && f.x0 <= X0 + TW && f.y1 >= Y0 && f.y0 <= Y0 + TW);
    if (ferries.length) {
      const P = new Path2D();
      for (const f of ferries) for (let i = 0; i < f.p.length; i += 2) { const X = (f.p[i] - X0) / mpp, Y = (f.p[i + 1] - Y0) / mpp; if (i) P.lineTo(X, Y); else P.moveTo(X, Y); }
      ctx.setLineDash([5 * k, 4 * k]); ctx.strokeStyle = '#5b8fd4'; ctx.lineWidth = 1.1 * k; ctx.stroke(P); ctx.setLineDash([]);
    }
    if (!rails.length) return;
    const surf = new Path2D(), tun = new Path2D(), portals = [], bridges = new Path2D();
    const sx = x => (x - X0) / mpp, sy = y => (y - Y0) / mpp;
    const inView = (ax, ay, bx, by, m) => Math.max(ax, bx) > X0 - m && Math.min(ax, bx) < X0 + TW + m && Math.max(ay, by) > Y0 - m && Math.min(ay, by) < Y0 + TW + m;
    let anyBridge = false;
    for (const r of rails) {
      const P = r.p, T = r.tun, n = P.length / 2;
      let prev = -1;
      for (let s = 0; s < n - 1; s++) {
        const ax = P[s * 2], ay = P[s * 2 + 1], bx = P[s * 2 + 2], by = P[s * 2 + 3];
        const under = T[s] && T[s + 1];
        if (!inView(ax, ay, bx, by, 300)) { prev = -1; continue; }
        const path = under ? tun : surf;
        if (prev !== (under ? 1 : 0)) path.moveTo(sx(ax), sy(ay));
        path.lineTo(sx(bx), sy(by));
        if (prev >= 0 && prev !== (under ? 1 : 0)) portals.push([ax, ay, bx - ax, by - ay]);
        prev = under ? 1 : 0;
        // bridges: where the line crosses water or a city main road
        if (!under && z >= 11 && inView(ax, ay, bx, by, 40)) {
          const L = Math.hypot(bx - ax, by - ay), st = Math.max(3, mpp * 1.5), m = Math.ceil(L / st);
          let run = -1;
          for (let q = 0; q <= m + 1; q++) {
            let on = false;
            if (q <= m) {
              const x = ax + (bx - ax) * q / m, y = ay + (by - ay) * q / m;
              on = world.riverDist(x, y) < 5 || world.elev(x, y, 12) <= 0.001 || world.onArterial(x, y);
            }
            if (on && run < 0) run = q;
            if (!on && run >= 0) {
              const t0 = Math.max(0, (run - 1.5) / m), t1 = Math.min(1, (q + 0.5) / m);
              bridges.moveTo(sx(ax + (bx - ax) * t0), sy(ay + (by - ay) * t0));
              bridges.lineTo(sx(ax + (bx - ax) * t1), sy(ay + (by - ay) * t1));
              anyBridge = true; run = -1;
            }
          }
        }
      }
    }
    ctx.lineCap = 'butt'; ctx.lineJoin = 'round';
    // tunnels: faded dashed line, drawn over whatever is above ground
    if (z >= 7) {
      const tw = z < 8 ? 1 * k : Math.max(2 * k, 7 / mpp);
      ctx.setLineDash([tw * 1.8, tw * 1.4]);
      ctx.strokeStyle = 'rgba(120,116,134,0.5)'; ctx.lineWidth = tw; ctx.stroke(tun);
      ctx.setLineDash([]);
    }
    if (z < 8) { ctx.strokeStyle = '#a19eaa'; ctx.lineWidth = 1 * k; ctx.stroke(surf); return; }
    const w = Math.max(2.2 * k, 9 / mpp);
    if (z >= 13) { ctx.strokeStyle = '#dedad3'; ctx.lineWidth = Math.max(w, 22 / mpp); ctx.stroke(surf); }
    if (anyBridge) {   // viaduct deck with dark parapets
      const bw = Math.max(w * 1.8, 20 / mpp);
      ctx.strokeStyle = '#6f6a7a'; ctx.lineWidth = bw + Math.max(4 * k, 3 / mpp); ctx.stroke(bridges);
      ctx.strokeStyle = '#f3f1ee'; ctx.lineWidth = bw; ctx.stroke(bridges);
    }
    ctx.strokeStyle = '#9d99a6'; ctx.lineWidth = w; ctx.stroke(surf);
    ctx.setLineDash([w * 2.2, w * 2.2]); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = w * 0.45; ctx.stroke(surf); ctx.setLineDash([]);
    // tunnel portals: a dark bracket where the line goes underground
    if (z >= 11) {
      const pp = new Path2D(), h = Math.max(w * 1.4, 10 / mpp);
      for (const [x, y, dx, dy] of portals) {
        const L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, X = sx(x), Y = sy(y);
        pp.moveTo(X - uy * h, Y + ux * h); pp.lineTo(X + uy * h, Y - ux * h);
      }
      ctx.strokeStyle = '#5d5867'; ctx.lineWidth = Math.max(2.2 * k, 3 / mpp); ctx.lineCap = 'round'; ctx.stroke(pp);
    }
  }

  // ------------------------------------------------------------ station track layouts
  // platform tracks, platforms with canopies and a footbridge, the points fanning out to the lines, buffer stops at a terminus
  function drawYards(ctx, world, z, X0, Y0, TW, res) {
    if (z < 8) return;
    const mpp = TW / res, k = res / 256;
    const yards = world.yardsInRect(X0 - 100, Y0 - 100, X0 + TW + 100, Y0 + TW + 100);
    if (!yards.length) return;
    const sx = x => (x - X0) / mpp, sy = y => (y - Y0) / mpp;
    const tracks = new Path2D();
    for (const Y of yards) for (const L of world.yardPolys(Y)) {
      tracks.moveTo(sx(L[0]), sy(L[1]));
      for (let q = 2; q < L.length; q += 2) tracks.lineTo(sx(L[q]), sy(L[q + 1]));
    }
    ctx.lineCap = 'butt'; ctx.lineJoin = 'round';
    if (z < 13) {   // small scale: the station reads as a widening of the line
      ctx.strokeStyle = '#9d99a6'; ctx.lineWidth = Math.max(1.4 * k, 4.6 / mpp); ctx.stroke(tracks);
      return;
    }
    const at = (Y, u, v) => [sx(Y.x + Y.ux * u + Y.vx * v), sy(Y.y + Y.uy * u + Y.vy * v)];
    const quad = (path, Y, u0, v0, u1, v1) => { const a = at(Y, u0, v0), b = at(Y, u1, v0), c = at(Y, u1, v1), d = at(Y, u0, v1); path.moveTo(a[0], a[1]); path.lineTo(b[0], b[1]); path.lineTo(c[0], c[1]); path.lineTo(d[0], d[1]); path.closePath(); };
    // ballast bed
    ctx.strokeStyle = '#d6d1c7'; ctx.lineWidth = Math.max(2 * k, 6.5 / mpp); ctx.stroke(tracks);
    const plat = new Path2D(), canopy = new Path2D(), bridge = new Path2D(), buf = new Path2D();
    for (const Y of yards) {
      const hl = Y.Lp / 2;
      for (const [o0, o1] of Y.plats) {
        quad(plat, Y, -hl, o0 + 0.3, hl, o1 - 0.3);
        if (z >= 14) quad(canopy, Y, -hl * 0.55, o0 + 0.9, hl * 0.55, o1 - 0.9);
      }
      if (z >= 15 && Y.plats.length > 1) {   // footbridge (stairs & lifts) over the tracks, from the station building's side
        const v0 = Y.plats[0][0], v1 = Y.plats[Y.plats.length - 1][1], u = hl * 0.3 * (Y.front > 0 ? 1 : -1);
        quad(bridge, Y, u - 2, v0, u + 2, v1);
      }
      for (const side of [-1, 1]) if (!Y.open[String(side)]) for (const v of Y.tracks) quad(buf, Y, side * (hl + 6) - 1, v - 1.6, side * (hl + 6) + 1, v + 1.6);
    }
    ctx.fillStyle = '#d3d0da'; ctx.fill(plat); ctx.strokeStyle = '#a7a1b5'; ctx.lineWidth = Math.max(0.6 * k, 0.5 / mpp); ctx.stroke(plat);
    if (z >= 14) { ctx.fillStyle = 'rgba(150,143,168,0.45)'; ctx.fill(canopy); }
    // the rails: a dark track with a light gap between the two rails when close enough to see them
    ctx.strokeStyle = '#6f6a7a'; ctx.lineWidth = Math.max(1 * k, 1.9 / mpp); ctx.stroke(tracks);
    if (1.9 / mpp > 3) { ctx.strokeStyle = '#c9c3b8'; ctx.lineWidth = 1.1 / mpp; ctx.stroke(tracks); }
    if (z >= 15) { ctx.fillStyle = '#efe9df'; ctx.fill(bridge); ctx.strokeStyle = '#8f889c'; ctx.lineWidth = Math.max(0.8 * k, 0.6 / mpp); ctx.stroke(bridge); }
    ctx.fillStyle = '#c0392b'; ctx.fill(buf);
  }

  // ------------------------------------------------------------ intercity roads
  function drawRoads(ctx, world, z, X0, Y0, TW, res) {
    if (z < 3) return;
    const mpp = TW / res, k = res / 256, M = 300 * mpp;
    const roads = world.roadsInRect(X0 - M, Y0 - M, X0 + TW + M, Y0 + TW + M);
    const width = st => Math.max(st.w / mpp, st.px * k * (z < 6 ? 0.7 : 1));
    const sx = x => (x - X0) / mpp, sy = y => (y - Y0) / mpp;
    const inView = (ax, ay, bx, by, m) => Math.max(ax, bx) > X0 - m && Math.min(ax, bx) < X0 + TW + m && Math.max(ay, by) > Y0 - m && Math.min(ay, by) < Y0 + TW + m;
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // unpaved tracks and hiking trails
    if (z >= 11) {
      const tr = new Path2D(), tl = new Path2D();
      for (const r of roads) if (r.cls >= 3) {
        const P = r.trim, path = r.cls === 3 ? tr : tl;
        for (let i = 0; i < P.length; i += 2) { if (i) path.lineTo(sx(P[i]), sy(P[i + 1])); else path.moveTo(sx(P[i]), sy(P[i + 1])); }
      }
      ctx.strokeStyle = '#d6cbb6'; ctx.lineWidth = Math.max(1.8 * k, 6 / mpp); ctx.stroke(tr);
      ctx.strokeStyle = '#fbf9f4'; ctx.lineWidth = Math.max(1 * k, 4 / mpp); ctx.stroke(tr);
      if (z >= 12) { ctx.setLineDash([2.5 * k, 2.5 * k]); ctx.strokeStyle = '#b5664e'; ctx.lineWidth = 1.3 * k; ctx.stroke(tl); ctx.setLineDash([]); }
    }
    const norm = [new Path2D(), new Path2D(), new Path2D()], tun = [new Path2D(), new Path2D(), new Path2D()], bri = [new Path2D(), new Path2D(), new Path2D()];
    const portals = [];
    let anyB = false, anyT = false;
    for (const r of roads) {
      if (r.cls > 2 || z < S.road[r.cls].z) continue;
      const trimmed = z >= 11, P = trimmed ? r.trim : r.pts, T = trimmed ? r.trimTun : r.tun, n = P.length / 2;
      let prev = -1;
      for (let s = 0; s < n - 1; s++) {
        const ax = P[s * 2], ay = P[s * 2 + 1], bx = P[s * 2 + 2], by = P[s * 2 + 3];
        if (!inView(ax, ay, bx, by, M + 200)) { prev = -1; continue; }
        const tn = (T[s] || T[s + 1]) && z >= 7 ? 1 : 0;
        const path = tn ? tun[r.cls] : norm[r.cls];
        if (prev !== tn) path.moveTo(sx(ax), sy(ay));
        path.lineTo(sx(bx), sy(by));
        if (prev >= 0 && prev !== tn && z >= 11) portals.push([ax, ay, bx - ax, by - ay, r.cls]);
        prev = tn;
        if (tn) { anyT = true; continue; }
        // bridges over rivers, lakes and railways
        if (z >= 10 && inView(ax, ay, bx, by, 60)) {
          const L = Math.hypot(bx - ax, by - ay), st = Math.max(6, mpp * 2), m = Math.ceil(L / st);
          let run = -1;
          for (let q = 0; q <= m + 1; q++) {
            let on = false;
            if (q <= m) {
              const x = ax + (bx - ax) * q / m, y = ay + (by - ay) * q / m;
              on = world.riverDist(x, y) < 2 || (z >= 11 && world.railSurfDist(x, y) < 8);
            }
            if (on && run < 0) run = q;
            if (!on && run >= 0) {
              const t0 = Math.max(0, (run - 1.5) / m), t1 = Math.min(1, (q + 0.5) / m);
              bri[r.cls].moveTo(sx(ax + (bx - ax) * t0), sy(ay + (by - ay) * t0)); bri[r.cls].lineTo(sx(ax + (bx - ax) * t1), sy(ay + (by - ay) * t1));
              anyB = true; run = -1;
            }
          }
        }
      }
    }
    if (anyT) {   // tunnels: faded dashed casing
      for (let cls = 2; cls >= 0; cls--) {
        const st = S.road[cls];
        ctx.setLineDash([width(st) * 1.2 + 2 * k, width(st) + 2 * k]);
        ctx.lineCap = 'butt';
        ctx.strokeStyle = 'rgba(150,135,110,0.6)'; ctx.lineWidth = width(st) + 1.4 * k; ctx.stroke(tun[cls]);
        ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = width(st) * 0.7; ctx.stroke(tun[cls]);
      }
      ctx.setLineDash([]); ctx.lineCap = 'round';
    }
    if (z >= 6) for (let cls = 2; cls >= 0; cls--) { const st = S.road[cls]; ctx.strokeStyle = st.case; ctx.lineWidth = width(st) + 1.4 * k; ctx.stroke(norm[cls]); }
    if (anyB) {
      ctx.lineCap = 'butt';
      for (let cls = 2; cls >= 0; cls--) { const st = S.road[cls]; ctx.strokeStyle = '#6f6a7a'; ctx.lineWidth = width(st) + Math.max(4 * k, 4 / mpp); ctx.stroke(bri[cls]); ctx.strokeStyle = st.case; ctx.lineWidth = width(st) + 1.4 * k; ctx.stroke(bri[cls]); }
      ctx.lineCap = 'round';
    }
    for (let cls = 2; cls >= 0; cls--) { const st = S.road[cls]; ctx.strokeStyle = st.fill; ctx.lineWidth = width(st); ctx.stroke(norm[cls]); }
    if (portals.length) {
      const pp = new Path2D();
      for (const [x, y, dx, dy, cls] of portals) {
        const L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, h = width(S.road[cls]) * 0.9 + 2 * k;
        pp.moveTo(sx(x) - uy * h, sy(y) + ux * h); pp.lineTo(sx(x) + uy * h, sy(y) - ux * h);
      }
      ctx.strokeStyle = '#5d5867'; ctx.lineWidth = 2.4 * k; ctx.stroke(pp);
    }
  }

  function renderTile(world, z, tx, ty, res) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = res;
    const ctx = cv.getContext('2d');
    const n = 2 ** z, TW = W / n, X0 = tx * TW, Y0 = ty * TW;
    const info = { cells: 0, blocks: 0, buildings: 0 };
    if (tx < -n || ty < -n || tx >= 2 * n || ty >= 2 * n) {
      ctx.fillStyle = `rgb(${C.deep.join(',')})`; ctx.fillRect(0, 0, res, res);
      return { canvas: cv, info };
    }
    const cls = drawTerrain(ctx, world, z, X0, Y0, TW, res);
    drawFields(ctx, world, z, X0, Y0, TW, res);
    drawWild(ctx, world, z, X0, Y0, TW, res, cls);
    drawSites(ctx, world, z, X0, Y0, TW, res);
    drawPlaces(ctx, world, z, X0, Y0, TW, res);
    const entries = cityGround(ctx, world, z, X0, Y0, TW, res, info);
    riverQuays(ctx, world, z, X0, Y0, TW, res);
    drawRivers(ctx, world, z, X0, Y0, TW, res);
    riverBoats(ctx, world, z, X0, Y0, TW, res);
    cityTop(ctx, world, z, X0, Y0, TW, res, info, entries);
    drawPorts(ctx, world, z, X0, Y0, TW, res);
    drawRails(ctx, world, z, X0, Y0, TW, res);
    drawYards(ctx, world, z, X0, Y0, TW, res);
    drawStations(ctx, world, z, X0, Y0, TW, res);
    drawRoads(ctx, world, z, X0, Y0, TW, res);
    return { canvas: cv, info };
  }

  G.SeedRender = { renderTile, forEachField, FIELD_COLS: S.fields, USE_COL, SHAPE_COL, deepColor: `rgb(${C.deep.join(',')})` };
})(window);
