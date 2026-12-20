// Farmland: crop-field patchwork.
// Every draw* function paints one map tile: (ctx, world, z, X0, Y0, TW, res) = canvas, world, zoom, tile origin (m), tile width (m), pixels.

import { S } from '../palette.js';
import { CL, hash3, rng } from '../../world/index.js';
import { inPlaces, smallPlaces } from './places.js';

// ------------------------------------------------------------ farmland: crop-field patchwork
// every farm field near a rectangle, the same ones the 2D map and the 3D view draw:
// cb(cx, cy, cs, sn, la, lb, va, vb, h, ft) — field frame centre/rotation, extent along (la..lb) and across (va..vb),
// its hash and type (0-3 pasture, 4-5 orchard, 6 woodlot, else crops)
export function forEachField(world, tx0, ty0, tx1, ty1, cb) {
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
export function drawFields(ctx, world, z, X0, Y0, TW, res) {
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

