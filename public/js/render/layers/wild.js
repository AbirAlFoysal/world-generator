// Biome textures: trees, dunes, tufts.
// Every draw* function paints one map tile: (ctx, world, z, X0, Y0, TW, res) = canvas, world, zoom, tile origin (m), tile width (m), pixels.

import { S } from '../palette.js';
import { CL, hash3 } from '../../world/index.js';
import { inPlaces, smallPlaces } from './places.js';

// ------------------------------------------------------------ biome textures (trees, dunes, tufts...)
export function drawWild(ctx, world, z, X0, Y0, TW, res, cls) {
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

