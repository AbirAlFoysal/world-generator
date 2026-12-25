// Tile compositor: draws all layers of one tile in order. The level of detail of each layer depends on the zoom.

import { W } from '../world/index.js';
import { C } from './palette.js';
import { cityGround, cityTop } from './layers/city.js';
import { drawFields } from './layers/fields.js';
import { drawPlaces } from './layers/places.js';
import { drawPorts, riverBoats, riverQuays } from './layers/ports.js';
import { drawRails, drawStations, drawYards } from './layers/rails.js';
import { drawRivers } from './layers/rivers.js';
import { drawLevelCrossings, drawRoads } from './layers/roads.js';
import { drawRoadEvents } from './layers/road-events.js';
import { drawSites } from './layers/sites.js';
import { drawTerrain } from './layers/terrain.js';
import { drawWild } from './layers/wild.js';

export function renderTile(world, z, tx, ty, res) {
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
  drawLevelCrossings(ctx, world, z, X0, Y0, TW, res);
  drawRoadEvents(ctx, world, z, X0, Y0, TW, res);
  return { canvas: cv, info };
}

