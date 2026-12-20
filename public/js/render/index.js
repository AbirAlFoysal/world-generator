// Public API of the 2D map renderer.

import { C, S, SHAPE_COL, USE_COL } from './palette.js';
import { renderTile } from './tile.js';
import { forEachField } from './layers/fields.js';

export const SeedRender = { renderTile, forEachField, FIELD_COLS: S.fields, USE_COL, SHAPE_COL, deepColor: `rgb(${C.deep.join(',')})` };

export { renderTile, forEachField, USE_COL, SHAPE_COL };
