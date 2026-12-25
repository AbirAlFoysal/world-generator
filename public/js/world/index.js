// Public API of the world generator. Import from here, not from the files inside.
//   import { World, W, CL } from './world/index.js';
// `SeedWorld` bundles the same names as one object (the shape the app has always used).
import { W, FOREST_T, FARM_T, ART, STR } from './config.js';
import { CL, CL_NAME, TREE_CL } from './catalog/landcover.js';
import { FAC, GEN, USE_GRP, GROUP_COLOR, USES, U, BUSINESS } from './catalog/buildings.js';
import { strHash, hash3, rnd3, rng } from './util/hash.js';
import { noise2, fbm } from './util/noise.js';
import { indexDist } from './util/polyline-index.js';
import { CROSSING } from './parts/level-crossings.js';
import { KINDS as HINTER_KINDS, KIND_ICON as HINTER_ICON, REGIONS as HINTER_REGIONS } from './catalog/hinterland.js';
import { TIERS, QUARTERS, MEGALOPOLIS, OUTLIERS, tierOf } from './catalog/settlements.js';
import { PROPS, PROP_LIST, PROP_CATEGORIES, VARIANTS, variantNo, propId, propVariant, propColour, partBox } from './catalog/props.js';
import { PROP_CELL } from './parts/props.js';
import { MIN_CAR, STANDARDS, countryRoad, describeRoad, describeStreet, mainStreet, oldRoad, sideStreet } from './catalog/roads.js';
export { MIN_CAR, STANDARDS, countryRoad, describeRoad, describeStreet, mainStreet, oldRoad, sideStreet };
import { EVENT_GROUPS, RARITY, ROAD_EVENT, ROAD_EVENTS, countryLanes, describeEvent, eventLength, layEvent, plazaHalf, rarity, streetLanes } from './catalog/road-events.js';
export { EVENT_GROUPS, RARITY, ROAD_EVENT, ROAD_EVENTS, countryLanes, describeEvent, eventLength, layEvent, plazaHalf, rarity, streetLanes };
import { RACING, STADIUMS, STADIUM_KEYS, THINGS } from './catalog/stadiums.js';
import { ROW, layoutStadium, stepHeight } from './parts/stadiums.js';
import { AUTO, LOOSE_OK, NEVER_ALONE, ROWS } from './catalog/vehicles.js';
import { layoutAuto, placeAuto } from './parts/vehicles.js';
import { EACH_ITS_OWN, MANNERS, ORDER } from './catalog/formations.js';
export { EACH_ITS_OWN, MANNERS, ORDER };
export { AUTO, LOOSE_OK, NEVER_ALONE, ROWS, layoutAuto, placeAuto };
import { World } from './World.js';

export { World, W, FOREST_T, FARM_T, ART, STR, CL, CL_NAME, TREE_CL, FAC, GEN, USE_GRP, GROUP_COLOR, USES, U, BUSINESS, strHash, hash3, rnd3, rng, noise2, fbm, indexDist, TIERS, QUARTERS, MEGALOPOLIS, OUTLIERS, tierOf, CROSSING, HINTER_KINDS, HINTER_ICON, HINTER_REGIONS, PROPS, PROP_LIST, PROP_CATEGORIES, propVariant, propColour, partBox, VARIANTS, variantNo, propId, PROP_CELL, RACING, STADIUMS, STADIUM_KEYS, THINGS, ROW, layoutStadium, stepHeight };
export { DECK, ISLAND, LOON, OPENING, RAMP, RISE, ROUND, TURNS, layTurnaround, turnKind } from './catalog/road-turns.js';
export { CONTROLS, HAS_LIGHTS, HAS_POLICE, SIGNAL_STYLE, chooseControl, roadFlow, signalNeed } from './catalog/traffic-control.js';
import { CONTROLS } from './catalog/traffic-control.js';
import { DECK, ISLAND, LOON, OPENING, RAMP, RISE, ROUND, TURNS } from './catalog/road-turns.js';
export const SeedWorld = { DECK, ISLAND, LOON, OPENING, RAMP, RISE, ROUND, TURNS, PROP_LIST, CONTROLS, EVENT_GROUPS, ROAD_EVENTS, plazaHalf, FAC, GEN, USE_GRP, GROUP_COLOR, World, W, noise2, fbm, hash3, rnd3, rng, strHash, CL, CL_NAME, TREE_CL, USES, U, BUSINESS, FOREST_T, FARM_T, ART, STR, indexDist, TIERS, QUARTERS, MEGALOPOLIS, OUTLIERS, tierOf, CROSSING, HINTER_KINDS, HINTER_ICON, HINTER_REGIONS };
