// Entry point. Boot: size the canvas, generate the seed from the URL (#seed=...&x=&y=&z=), start drawing.

import { W } from '../world/index.js';
import { MAXZ, MINZ, cache, clamp, view } from './context.js';
import { inspect } from './inspector.js';
import { flyTo, invalidate, resize, setSeed, world } from './map.js';
import { state } from './state.js';
import './map.js';   // every UI module, in the original order: they attach their event handlers on load
import './input.js';
import './labels.js';
import './inspector.js';
import './details.js';
import './streetview.js';
import './floorplans.js';
import './hud.js';
import './stats.js';
import './directions.js';

// ------------------------------------------------------------ boot
resize();
const h = new URLSearchParams(location.hash.slice(1));
setSeed(h.get('seed') || 'atlas', h.has('z'));
if (h.has('z')) {
  view.z = clamp(+h.get('z') || 3, MINZ, MAXZ);
  view.x = +h.get('x') || W / 2; view.y = +h.get('y') || W / 2;
}
window.__seedmap = { view, flyTo, inspect, get hoverCount() { return state.hoverList.length; }, get world() { return world; }, cache, setSeed, invalidate };
invalidate();

