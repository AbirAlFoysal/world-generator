// Catalogue of plot boundaries: walls, fences, hedges, toppings and gates.
//
// A boundary is built from layers stacked on the ground line: an optional plinth (a low wall), the body, and toppings
// (coping, spikes, a grill extension, barbed or razor wire, glass shards, ...), with optional posts or piers.
// Every layer names a surface pattern (P) that the 3D view draws procedurally and the 2D map styles by family.
//
// Which variant a plot gets is decided in ../parts/boundaries.js from: the plot class (house, factory, prison, ...),
// the country's boundary culture, the local climate, how well-off the area is, and the plot's own child seed.

// ------------------------------------------------------------------ surface patterns (shared with the 3D shader: keep the numbers)
export const P = {
  SOLID: 0, BRICK: 1, STONE: 2, ASHLAR: 3, FLINT: 4, BLOCK: 5, RENDER: 6, CONCRETE: 7, PANEL: 8, JALI: 9, ADOBE: 10, RAMMED: 11,
  GABION: 12, DRYSTONE: 13, BARS: 14, SPEAR: 15, SCROLL: 16, HOOP: 17, PALISADE: 18, CHAIN: 19, MESH: 20, MESHFINE: 21,
  EXPANDED: 22, CORRUGATED: 23, SHEET: 24, PERFORATED: 25, SLATS: 26, PICKET: 27, PICKETF: 28, BOARDS: 29, LAP: 30, RAILS: 31,
  LATTICE: 32, LOG: 33, WATTLE: 34, PALING: 35, BAMBOO: 36, BAMBOOGAP: 37, YOTSUME: 38, KENNINJI: 39, TAKEHO: 40, REED: 41,
  THATCH: 42, HEDGE: 43, CACTUS: 44, BARBED: 45, WIRE: 46, FIELD: 47, ROPE: 48, CHAINSAG: 49, RAZOR: 50, SHARDS: 51, GLASS: 52,
  HOARD: 53, BARRIER: 54, LOUVRE: 55, SHADOW: 56, FLOWERHEDGE: 57, ROLLTOP: 58, FIVEBAR: 59, BOOM: 60, SHUTTER: 61, TUBULAR: 62,
  GRID: 63, SPIKES: 64,
};

// ------------------------------------------------------------------ colour palettes: [name, hex]
const C = {
  brick: [['red brick', '#a4503a'], ['dark red brick', '#7e3a2b'], ['buff brick', '#cfae7c'], ['brown brick', '#7a5240'], ['yellow stock brick', '#c9a860'], ['white-painted brick', '#ecebe4'], ['blue engineering brick', '#4c4f5a']],
  stone: [['grey granite', '#8f8f8a'], ['honey sandstone', '#c9a66b'], ['pale limestone', '#d8d0bc'], ['dark basalt', '#55575a'], ['red sandstone', '#a2614a'], ['mossy fieldstone', '#7d8070']],
  render: [['white-rendered', '#f1efe8'], ['cream-rendered', '#eee3c6'], ['ochre-rendered', '#d9b066'], ['terracotta-rendered', '#c0704f'], ['pink-rendered', '#e8b9ae'], ['pale blue-rendered', '#c6d6df'], ['mint-rendered', '#bcd8c3'], ['grey-rendered', '#a9a8a3'], ['lime-washed', '#f4f0de'], ['yellow-rendered', '#ecd27a']],
  concrete: [['bare concrete', '#a4a29c'], ['weathered concrete', '#8f8c84'], ['white-painted concrete', '#e6e4dc'], ['pale concrete', '#bdbab2']],
  block: [['grey concrete-block', '#9d9b95'], ['buff concrete-block', '#c3b597'], ['charcoal concrete-block', '#5e5e5c']],
  laterite: [['red laterite', '#a2543a'], ['rust laterite', '#8d4a30']],
  earth: [['mud-brown', '#9b7650'], ['sun-baked ochre', '#b98d5a'], ['pale clay', '#c9aa82']],
  metal: [['black', '#1f2022'], ['dark green', '#24402e'], ['galvanised', '#a6abae'], ['white', '#e9ebea'], ['anthracite', '#3a3e43'], ['red-oxide', '#7c3226'], ['royal blue', '#2a4b8c'], ['bronze', '#6a5233'], ['grey', '#7d8186']],
  steelSheet: [['grey', '#808489'], ['dark green', '#2e4a36'], ['maroon', '#6c2a2a'], ['blue', '#2f5288'], ['black', '#25272a'], ['cream', '#d8cfb4'], ['silver', '#b9bcbf']],
  galv: [['galvanised', '#a6abae'], ['green plastic-coated', '#2f5a3a'], ['black plastic-coated', '#2a2c2e']],
  timber: [['natural pine', '#c39a63'], ['red cedar', '#9a5a3a'], ['weathered grey', '#8e8a80'], ['dark-stained', '#5a3f2c'], ['white-painted', '#efefe9'], ['green-painted', '#4d6b4c'], ['black-tarred', '#2c2a28'], ['honey-stained', '#b07a3c']],
  painted: [['white-painted', '#f2f2ee'], ['cream-painted', '#ece2c4'], ['pale blue-painted', '#bcd0dc'], ['sage-painted', '#a7b89c'], ['natural', '#c7a06b']],
  bamboo: [['fresh green', '#9aa85a'], ['straw-yellow', '#cdb36b'], ['aged brown', '#8f7348'], ['smoked black', '#4a3e30']],
  reed: [['straw', '#c9b27a'], ['brown reed', '#9a8058']],
  hedge: [['privet', '#4f7a3a'], ['box', '#36592e'], ['copper beech', '#7a4a33'], ['hawthorn', '#5c7d3c'], ['laurel', '#3d6b35'], ['conifer', '#2f4d33'], ['yew', '#2a4430']],
  flowerHedge: [['bougainvillea', '#4f7a3a'], ['hibiscus', '#3f6e36'], ['oleander', '#557a45'], ['lantana', '#5a7d3a']],
  cactus: [['prickly-pear', '#6f8f4a'], ['euphorbia', '#5e7d45'], ['agave', '#7c9a7a']],
  glass: [['clear glass', '#b8d4dc'], ['frosted glass', '#dfe8ea'], ['tinted glass', '#7f9aa3']],
  rope: [['manila rope', '#c9a96b'], ['white rope', '#e8e4d8'], ['red rope', '#9c2f2a'], ['blue rope', '#2c4f8a']],
  plastic: [['orange', '#e07a2a'], ['red and white', '#c33b32'], ['yellow', '#e0b62a']],
  hoard: [['plywood', '#c9a978'], ['blue-painted', '#2f5c94'], ['green-painted', '#3b6b45'], ['white-painted', '#ebebe6']],
  corten: [['rusted corten', '#8a4a2a']],
  gabion: [['grey-stone', '#8d8b84'], ['golden-stone', '#b39a6a'], ['dark-stone', '#5f5e5a']],
  thatch: [['palm-frond', '#a58f55'], ['dried-leaf', '#8c7448']],
  wire: [['galvanised wire', '#8f969b'], ['white tape', '#ecebe6'], ['dark wire', '#4a4d50']],
};

// ------------------------------------------------------------------ toppings (added on top of the body)
// p: pattern, h: [min, max] height, t: 'wall' = sits on the wall (thickness of the wall × k), 0 = thin panel
export const TOPS = {
  none: { name: '' },
  coping: { name: 'with a stone coping', p: P.SOLID, h: [0.05, 0.08], wide: 0.06, col: 'light' },
  brickcap: { name: 'with a brick-on-edge coping', p: P.BRICK, h: [0.1, 0.12], wide: 0.04, col: 'same' },
  spikes: { name: 'topped with steel spikes', p: P.SPIKES, h: [0.2, 0.35], sp: [0.1, 0.15], col: 'metal' },
  grill: { name: 'with a steel-rod grill on top', p: P.BARS, h: [0.45, 0.9], sp: [0.1, 0.15], col: 'metal' },
  spear: { name: 'with spear-headed railings on top', p: P.SPEAR, h: [0.5, 0.9], sp: [0.11, 0.14], col: 'metal' },
  barbed: { name: 'topped with barbed wire', p: P.BARBED, h: [0.35, 0.5], sp: [0.12, 0.16], col: 'wire' },
  razor: { name: 'topped with razor-wire coils', p: P.RAZOR, h: [0.5, 0.75], col: 'wire' },
  glass: { name: 'with broken glass set in the coping', p: P.SHARDS, h: [0.08, 0.14], wide: -0.05, col: 'glass' },
  electric: { name: 'with an electric fence on top', p: P.WIRE, h: [0.55, 0.8], sp: [0.1, 0.13], col: 'wire' },
  trellis: { name: 'with a trellis top', p: P.LATTICE, h: [0.3, 0.45], sp: [0.1, 0.15], col: 'same' },
  rolltop: { name: 'with an anti-climb roll top', p: P.ROLLTOP, h: [0.25, 0.35], sp: [0.05, 0.05], col: 'same' },
};

// ------------------------------------------------------------------ variants
// fam: family (for the 2D map and the description), p: body pattern, t: thickness (0 = a thin fence plane),
// h: height range (m), sp: pattern spacing (m), col: palette, plinth: low wall under the body, posts / piers,
// tops: allowed toppings with weights, cult: which culture trait favours it, clim: [Tmin, Tmax, Mmin, Mmax] where it is
// at home, cost 0..1 (cheap .. luxurious), sec 0..1 (how much it keeps people out), use: weight per plot class.
// Plot classes: house (front of a home), party (between neighbours, back fences), apt, shop, tower, ind, sec, school,
// health, civic, park, cem, sport, vacant, farm, hotel
const V = [];
const def = (id, fam, name, o) => V.push({ id, fam, name, t: 0, sp: [0.12, 0.12], tops: { none: 1 }, cost: 0.5, sec: 0.3, clim: [-9, 9, -9, 9], ...o });
const WALLTOPS = { none: 3, coping: 3, brickcap: 1, glass: 0.6, spikes: 0.6, grill: 1, barbed: 0.4, razor: 0.25, electric: 0.2 };
const MW = { house: 3, party: 2, apt: 3, shop: 0.4, ind: 1, sec: 1, school: 1, health: 1, civic: 1.2, cem: 3, park: 0.5, hotel: 1, sport: 0.4, vacant: 0.3, farm: 0.4 };

// --- masonry walls
def('brick_wall', 'masonry', 'brick wall', { p: P.BRICK, t: 0.23, h: [0.9, 2.4], col: 'brick', cult: 'brick', tops: WALLTOPS, piers: { sp: [2.5, 4], w: 0.36, k: 0.6 }, cost: 0.55, sec: 0.6, use: MW });
def('brick_low', 'masonry', 'low brick wall', { p: P.BRICK, t: 0.23, h: [0.45, 0.9], col: 'brick', cult: 'brick', tops: { coping: 2, brickcap: 2, none: 1 }, piers: { sp: [2.5, 3.5], w: 0.34, k: 0.4 }, cost: 0.45, sec: 0.15, use: { house: 3, civic: 1, cem: 1, park: 1, shop: 0.5, hotel: 0.5 } });
def('brick_honeycomb', 'masonry', 'honeycomb brick screen wall', { p: P.JALI, t: 0.12, h: [1.0, 1.8], sp: [0.2, 0.25], col: 'brick', cult: 'brick', tops: { coping: 2, none: 1 }, piers: { sp: [2.5, 3.5], w: 0.34, k: 0.5 }, cost: 0.4, sec: 0.35, clim: [0.4, 9, -9, 9], use: { house: 1.5, party: 0.6, apt: 1, school: 0.5, civic: 0.4 } });
def('stone_wall', 'masonry', 'mortared stone wall', { p: P.STONE, t: 0.4, h: [0.8, 2.2], col: 'stone', cult: 'stone', tops: { coping: 3, none: 2, glass: 0.3, spikes: 0.3, grill: 0.4 }, cost: 0.7, sec: 0.55, use: { ...MW, cem: 4, farm: 1 } });
def('ashlar_wall', 'masonry', 'dressed ashlar wall', { p: P.ASHLAR, t: 0.45, h: [1.0, 2.6], col: 'stone', cult: 'stone', tops: { coping: 4, spear: 1, none: 1 }, piers: { sp: [4, 7], w: 0.6, k: 0.8 }, cost: 0.95, sec: 0.6, use: { house: 0.8, civic: 3, cem: 2, sec: 0.6, hotel: 1 } });
def('flint_wall', 'masonry', 'flint wall with brick quoins', { p: P.FLINT, t: 0.4, h: [0.9, 2.0], col: 'stone', cult: 'stone', tops: { brickcap: 3, coping: 1 }, piers: { sp: [3, 5], w: 0.45, k: 0.4 }, cost: 0.75, sec: 0.5, clim: [0.15, 0.6, -0.15, 9], use: { house: 1, party: 0.5, cem: 2, civic: 0.6, farm: 0.4 } });
def('drystone', 'masonry', 'dry-stone wall', { p: P.DRYSTONE, t: 0.55, h: [0.9, 1.5], col: 'stone', cult: 'stone', tops: { none: 1 }, cost: 0.35, sec: 0.3, clim: [-9, 0.6, -9, 9], use: { farm: 4, park: 0.6, house: 0.4, party: 0.4, cem: 0.8 } });
def('fieldstone_low', 'masonry', 'low fieldstone wall', { p: P.DRYSTONE, t: 0.5, h: [0.4, 0.8], col: 'stone', cult: 'stone', tops: { none: 1 }, cost: 0.3, sec: 0.1, use: { house: 1, farm: 2, park: 1, cem: 1 } });
def('block_render', 'masonry', 'block wall', { p: P.RENDER, t: 0.2, h: [1.4, 2.8], col: 'render', cult: 'render', tops: WALLTOPS, piers: { sp: [2.8, 4], w: 0.3, k: 0.5 }, cost: 0.4, sec: 0.7, clim: [0.3, 9, -9, 9], use: { ...MW, house: 4, party: 3, apt: 3, ind: 1.5 } });
def('block_raw', 'masonry', 'unrendered concrete-block wall', { p: P.BLOCK, t: 0.2, h: [1.2, 2.6], col: 'block', cult: 'render', tops: { none: 3, glass: 1, barbed: 1, razor: 0.5, grill: 0.6 }, piers: { sp: [2.8, 4], w: 0.3, k: 0.4 }, cost: 0.2, sec: 0.65, use: { house: 1.5, party: 3, ind: 2, vacant: 1, sec: 0.6, farm: 0.4 } });
def('laterite_wall', 'masonry', 'laterite-block wall', { p: P.BLOCK, t: 0.25, h: [1.0, 2.2], col: 'laterite', cult: 'render', tops: { none: 2, coping: 1, grill: 1, glass: 0.5 }, cost: 0.3, sec: 0.55, clim: [0.7, 9, 0.05, 9], use: { house: 2, party: 2, apt: 1, school: 1, farm: 0.6 } });
def('screen_block', 'masonry', 'decorative screen-block wall', { p: P.JALI, t: 0.15, h: [1.0, 2.0], sp: [0.3, 0.4], col: 'concrete', cult: 'render', tops: { coping: 2, none: 1 }, piers: { sp: [2.4, 3.6], w: 0.3, k: 0.5 }, cost: 0.4, sec: 0.4, clim: [0.45, 9, -9, 9], use: { house: 1.5, party: 0.8, apt: 1, civic: 0.4 } });
def('cast_concrete', 'masonry', 'board-marked concrete wall', { p: P.CONCRETE, t: 0.25, h: [1.2, 3.0], col: 'concrete', cult: 'render', tops: { none: 3, razor: 0.6, barbed: 0.6, spikes: 0.4 }, cost: 0.55, sec: 0.75, use: { house: 0.6, apt: 1, ind: 1.5, sec: 2, civic: 0.6 } });
def('precast_panel', 'masonry', 'precast concrete panel wall', { p: P.PANEL, t: 0.14, h: [1.8, 3.0], sp: [2.0, 2.4], col: 'concrete', cult: 'render', tops: { none: 3, barbed: 1, razor: 1 }, cost: 0.3, sec: 0.75, use: { ind: 3, sec: 1.5, vacant: 0.6, party: 0.8, sport: 0.5 } });
def('adobe_wall', 'masonry', 'adobe mud-brick wall', { p: P.ADOBE, t: 0.4, h: [1.2, 2.4], col: 'earth', cult: 'earth', tops: { none: 3, glass: 0.6 }, cost: 0.2, sec: 0.5, clim: [0.6, 9, -9, -0.08], use: { house: 3, party: 3, farm: 2, cem: 1, apt: 0.5 } });
def('rammed_earth', 'masonry', 'rammed-earth wall', { p: P.RAMMED, t: 0.4, h: [1.2, 2.2], col: 'earth', cult: 'earth', tops: { none: 2, coping: 1 }, cost: 0.6, sec: 0.5, clim: [0.5, 9, -9, 0], use: { house: 1, party: 1, civic: 0.4, farm: 0.6 } });
def('gabion_wall', 'masonry', 'gabion wall', { p: P.GABION, t: 0.5, h: [0.9, 1.8], col: 'gabion', cult: 'modern', tops: { none: 1 }, cost: 0.6, sec: 0.5, use: { house: 0.8, party: 0.4, civic: 0.6, park: 0.6, ind: 0.4 } });
def('high_wall', 'masonry', 'high perimeter wall', { p: P.CONCRETE, t: 0.35, h: [3.2, 5.5], col: 'concrete', cult: 'secure', tops: { razor: 3, barbed: 1, electric: 1 }, cost: 0.6, sec: 1, use: { sec: 3, ind: 0.3 } });

// --- composite: a low wall with something lighter above
def('wall_railings', 'composite', 'railings on a low wall', { p: P.SPEAR, sp: [0.11, 0.14], h: [1.2, 2.0], col: 'metal', cult: 'iron', plinth: { p: P.BRICK, t: 0.25, h: [0.35, 0.7], col: 'brick' }, piers: { sp: [2.4, 3.4], w: 0.4, k: 0.9 }, tops: { none: 1 }, cost: 0.75, sec: 0.55, use: { house: 3, apt: 2, civic: 3, cem: 2, park: 1.5, health: 1.5, school: 1, hotel: 2, shop: 0.4 } });
def('stone_railings', 'composite', 'iron railings on a stone plinth', { p: P.SPEAR, sp: [0.11, 0.14], h: [1.3, 2.4], col: 'metal', cult: 'iron', plinth: { p: P.ASHLAR, t: 0.35, h: [0.4, 0.8], col: 'stone' }, piers: { sp: [3, 4.5], w: 0.55, k: 1 }, tops: { none: 1 }, cost: 0.95, sec: 0.6, use: { civic: 4, cem: 2, park: 2, house: 0.6, hotel: 1.5, health: 1 } });
def('wall_rods', 'composite', 'steel-rod grill on a rendered wall', { p: P.BARS, sp: [0.1, 0.15], h: [1.5, 2.4], col: 'metal', cult: 'rods', plinth: { p: P.RENDER, t: 0.2, h: [0.6, 1.2], col: 'render' }, piers: { sp: [2.5, 3.5], w: 0.3, k: 0.4 }, tops: { none: 3, spikes: 1, barbed: 0.3 }, cost: 0.4, sec: 0.65, clim: [0.35, 9, -9, 9], use: { house: 4, apt: 3, party: 0.6, school: 2, health: 1.5, civic: 1.5, ind: 1, shop: 0.6, hotel: 1 } });
def('wall_ornate', 'composite', 'ornamental iron grill on a wall', { p: P.SCROLL, sp: [0.12, 0.16], h: [1.4, 2.2], col: 'metal', cult: 'iron', plinth: { p: P.RENDER, t: 0.22, h: [0.5, 1.0], col: 'render' }, piers: { sp: [2.5, 3.5], w: 0.38, k: 0.6 }, tops: { none: 2, spikes: 1 }, cost: 0.8, sec: 0.55, use: { house: 2.5, apt: 1, civic: 1.5, hotel: 1.5, cem: 1 } });
def('wall_mesh', 'composite', 'welded mesh on a low wall', { p: P.MESH, sp: [0.05, 0.05], h: [1.6, 2.4], col: 'galv', cult: 'chain', plinth: { p: P.BLOCK, t: 0.2, h: [0.3, 0.6], col: 'block' }, posts: { sp: [2.5, 2.5], w: 0.06 }, tops: { none: 3, barbed: 1 }, cost: 0.35, sec: 0.6, use: { school: 2, ind: 1.5, sport: 1.5, apt: 0.6, health: 0.6, party: 0.4 } });
def('wall_chain', 'composite', 'chain-link on a concrete kerb', { p: P.CHAIN, sp: [0.06, 0.06], h: [1.5, 2.4], col: 'galv', cult: 'chain', plinth: { p: P.CONCRETE, t: 0.18, h: [0.15, 0.4], col: 'concrete' }, posts: { sp: [3, 3], w: 0.06 }, tops: { none: 3, barbed: 2 }, cost: 0.25, sec: 0.5, use: { ind: 1.5, school: 1, vacant: 1, sport: 1, party: 0.6 } });
def('wall_slats', 'composite', 'horizontal slats over a rendered base', { p: P.SLATS, sp: [0.12, 0.16], h: [1.4, 2.0], col: 'timber', cult: 'modern', plinth: { p: P.RENDER, t: 0.22, h: [0.4, 0.8], col: 'render' }, piers: { sp: [2.4, 3.2], w: 0.35, k: 0.3 }, tops: { none: 1 }, cost: 0.8, sec: 0.45, use: { house: 2, apt: 1, hotel: 1 } });
def('wall_jali', 'composite', 'screen-block panels between piers', { p: P.JALI, t: 0.12, sp: [0.2, 0.3], h: [1.2, 2.0], col: 'concrete', cult: 'render', plinth: { p: P.RENDER, t: 0.2, h: [0.4, 0.7], col: 'render' }, piers: { sp: [2.0, 3.0], w: 0.35, k: 0.5 }, tops: { coping: 1 }, cost: 0.45, sec: 0.45, clim: [0.45, 9, -9, 9], use: { house: 2, apt: 1, civic: 0.6, school: 0.6 } });
def('wall_glass', 'composite', 'glass panels on a stone base', { p: P.GLASS, h: [1.2, 1.8], col: 'glass', cult: 'modern', plinth: { p: P.ASHLAR, t: 0.3, h: [0.4, 0.7], col: 'stone' }, piers: { sp: [1.8, 2.4], w: 0.12, k: 0.1 }, tops: { none: 1 }, cost: 1, sec: 0.4, use: { house: 0.8, hotel: 1.5, civic: 0.8, tower: 0.5 } });
def('wall_bamboo', 'composite', 'bamboo screen on a stone footing', { p: P.KENNINJI, h: [1.6, 2.0], col: 'bamboo', cult: 'bamboo', plinth: { p: P.STONE, t: 0.3, h: [0.25, 0.45], col: 'stone' }, posts: { sp: [1.8, 1.8], w: 0.1 }, tops: { none: 1 }, cost: 0.75, sec: 0.35, clim: [0.3, 9, 0, 9], use: { house: 1.5, civic: 0.6, hotel: 0.6, cem: 0.6 } });
def('piers_boards', 'composite', 'timber boards between brick piers', { p: P.BOARDS, h: [1.5, 2.0], col: 'timber', cult: 'timber', plinth: { p: P.BRICK, t: 0.23, h: [0.3, 0.5], col: 'brick' }, piers: { sp: [2.4, 3.2], w: 0.36, k: 0.7 }, tops: { none: 1 }, cost: 0.6, sec: 0.5, use: { house: 2, party: 1.2 } });

// --- metal fences
def('railings_spear', 'metal', 'spear-top iron railings', { p: P.SPEAR, sp: [0.11, 0.14], h: [1.1, 2.4], col: 'metal', cult: 'iron', posts: { sp: [2.4, 3], w: 0.08 }, cost: 0.7, sec: 0.6, use: { house: 2, apt: 2, civic: 3, park: 3, cem: 2, school: 2, health: 2, hotel: 1, sport: 0.6 } });
def('railings_flat', 'metal', 'flat-top tubular steel railings', { p: P.BARS, sp: [0.1, 0.13], h: [1.0, 2.0], col: 'metal', cult: 'iron', posts: { sp: [2.4, 2.5], w: 0.06 }, cost: 0.5, sec: 0.5, use: { house: 1.5, apt: 2, school: 2, health: 1.5, park: 1.5, shop: 0.6, tower: 0.6, sport: 1 } });
def('railings_ornate', 'metal', 'ornamental wrought-iron railings', { p: P.SCROLL, sp: [0.12, 0.16], h: [1.2, 2.2], col: 'metal', cult: 'iron', posts: { sp: [2.4, 3], w: 0.08 }, cost: 0.9, sec: 0.5, use: { house: 1.2, civic: 2, park: 1.5, cem: 1.5, hotel: 1 } });
def('hoop_low', 'metal', 'low hoop-top railing', { p: P.HOOP, sp: [0.35, 0.5], h: [0.35, 0.6], col: 'metal', cult: 'iron', cost: 0.3, sec: 0.05, use: { park: 3, civic: 1, tower: 1, shop: 0.6, health: 0.6 } });
def('ms_rods', 'metal', 'steel-rod grill fence', { p: P.BARS, sp: [0.1, 0.15], h: [1.5, 2.4], col: 'metal', cult: 'rods', posts: { sp: [2.2, 2.8], w: 0.06 }, tops: { none: 3, spikes: 1.5, barbed: 0.5 }, cost: 0.35, sec: 0.6, clim: [0.3, 9, -9, 9], use: { house: 2, apt: 2, ind: 1, school: 1.5, health: 1, shop: 0.4 } });
def('palisade_w', 'metal', 'W-pale steel palisade', { p: P.PALISADE, sp: [0.2, 0.22], h: [1.8, 3.0], col: 'metal', cult: 'secure', posts: { sp: [2.75, 2.75], w: 0.1 }, cost: 0.45, sec: 0.85, use: { ind: 3, sec: 2.5, school: 0.8, vacant: 0.3 } });
def('chain_link', 'metal', 'chain-link fence', { p: P.CHAIN, sp: [0.05, 0.06], h: [1.2, 2.4], col: 'galv', cult: 'chain', posts: { sp: [3, 3], w: 0.06 }, tops: { none: 3, barbed: 1.5 }, cost: 0.15, sec: 0.4, use: { party: 2, ind: 2, vacant: 2, sport: 2.5, school: 1, house: 0.5, farm: 0.6, sec: 0.6 } });
def('chain_barbed', 'metal', 'chain-link fence with barbed-wire arms', { p: P.CHAIN, sp: [0.05, 0.06], h: [1.8, 2.4], col: 'galv', cult: 'secure', posts: { sp: [3, 3], w: 0.07 }, tops: { barbed: 1 }, cost: 0.25, sec: 0.75, use: { ind: 2, sec: 1.5, vacant: 1 } });
def('welded_mesh', 'metal', 'welded-mesh panel fence', { p: P.MESH, sp: [0.05, 0.05], h: [1.0, 2.4], col: 'metal', cult: 'chain', posts: { sp: [2.5, 2.5], w: 0.06 }, cost: 0.3, sec: 0.55, use: { school: 3, ind: 2, sport: 2, park: 1, party: 1, apt: 1, health: 1, house: 0.4 } });
def('v_mesh', 'metal', 'V-mesh 3D panel fence', { p: P.MESH, sp: [0.05, 0.05], h: [1.2, 2.0], col: 'metal', cult: 'modern', posts: { sp: [2.5, 2.5], w: 0.06 }, cost: 0.35, sec: 0.5, use: { party: 1.2, house: 0.8, school: 1.5, ind: 1, apt: 1, sport: 1 } });
def('anti_climb', 'metal', 'anti-climb 358 mesh fence', { p: P.MESHFINE, sp: [0.076, 0.076], h: [2.4, 3.6], col: 'metal', cult: 'secure', posts: { sp: [2.5, 2.5], w: 0.08 }, tops: { none: 2, razor: 2 }, cost: 0.6, sec: 0.95, use: { sec: 3, ind: 1 } });
def('prison_fence', 'metal', 'double-height mesh fence', { p: P.MESHFINE, sp: [0.076, 0.076], h: [4.0, 5.2], col: 'galv', cult: 'secure', posts: { sp: [3, 3], w: 0.12 }, tops: { razor: 1 }, cost: 0.7, sec: 1, use: { sec: 1.5 } });
def('rolltop', 'metal', 'roll-top mesh fence', { p: P.MESH, sp: [0.05, 0.05], h: [1.1, 1.8], col: 'metal', cult: 'chain', posts: { sp: [2.5, 2.5], w: 0.06 }, tops: { rolltop: 1 }, cost: 0.35, sec: 0.4, use: { school: 1.5, park: 1.5, sport: 1, health: 0.6 } });
def('expanded', 'metal', 'expanded-metal fence', { p: P.EXPANDED, sp: [0.04, 0.05], h: [1.8, 2.6], col: 'metal', cult: 'secure', posts: { sp: [2.5, 2.5], w: 0.08 }, cost: 0.5, sec: 0.8, use: { ind: 1.5, sec: 1.5 } });
def('corrugated', 'metal', 'corrugated-iron fence', { p: P.CORRUGATED, sp: [0.076, 0.076], h: [1.6, 2.4], col: 'steelSheet', cult: 'tin', posts: { sp: [2.4, 2.4], w: 0.07 }, tops: { none: 3, barbed: 1 }, cost: 0.1, sec: 0.55, use: { house: 0.8, party: 1.5, ind: 1.5, vacant: 2, farm: 0.6 } });
def('sheet_steel', 'metal', 'sheet-steel fence', { p: P.SHEET, sp: [1.2, 1.2], h: [1.8, 2.4], col: 'steelSheet', cult: 'tin', posts: { sp: [2.4, 2.4], w: 0.07 }, tops: { none: 2, spikes: 1 }, cost: 0.3, sec: 0.7, use: { ind: 1, party: 0.6, vacant: 1 } });
def('perforated', 'metal', 'perforated metal screen', { p: P.PERFORATED, sp: [0.05, 0.08], h: [1.4, 2.2], col: 'metal', cult: 'modern', posts: { sp: [2.0, 2.0], w: 0.08 }, cost: 0.75, sec: 0.6, use: { house: 0.8, apt: 0.8, tower: 0.6, civic: 0.6 } });
def('corten', 'metal', 'corten-steel screen panels', { p: P.SHEET, sp: [1.0, 1.5], h: [1.2, 2.2], col: 'corten', cult: 'modern', cost: 0.85, sec: 0.6, use: { house: 0.6, civic: 0.6, tower: 0.4, hotel: 0.6 } });
def('alu_slats', 'metal', 'aluminium slat fence', { p: P.SLATS, sp: [0.1, 0.13], h: [1.2, 2.0], col: 'metal', cult: 'modern', posts: { sp: [1.8, 2.4], w: 0.07 }, cost: 0.75, sec: 0.45, use: { house: 1.5, party: 0.8, apt: 0.8, hotel: 0.6 } });
def('pool_glass', 'modern', 'frameless glass balustrade', { p: P.GLASS, h: [1.0, 1.3], col: 'glass', cult: 'modern', cost: 1, sec: 0.25, use: { house: 0.3, hotel: 1, tower: 1, civic: 0.4 } });

// --- timber fences
def('picket', 'timber', 'picket fence', { p: P.PICKET, sp: [0.12, 0.16], h: [0.8, 1.2], col: 'painted', cult: 'timber', posts: { sp: [2.4, 2.4], w: 0.09 }, cost: 0.4, sec: 0.1, clim: [-9, 0.75, -9, 9], use: { house: 3, park: 0.6, school: 0.4, civic: 0.3, farm: 0.4 } });
def('picket_flat', 'timber', 'square-top picket fence', { p: P.PICKETF, sp: [0.12, 0.16], h: [0.8, 1.2], col: 'painted', cult: 'timber', posts: { sp: [2.4, 2.4], w: 0.09 }, cost: 0.4, sec: 0.1, clim: [-9, 0.75, -9, 9], use: { house: 2, park: 0.5 } });
def('close_board', 'timber', 'close-boarded fence', { p: P.BOARDS, sp: [0.1, 0.15], h: [1.5, 2.0], col: 'timber', cult: 'timber', posts: { sp: [2.4, 3], w: 0.1 }, tops: { none: 3, trellis: 1 }, cost: 0.35, sec: 0.45, clim: [-9, 0.8, -9, 9], use: { party: 4, house: 0.8, vacant: 0.4 } });
def('lap_panel', 'timber', 'overlap timber panel fence', { p: P.LAP, sp: [0.15, 0.15], h: [1.5, 1.85], col: 'timber', cult: 'timber', posts: { sp: [1.83, 1.83], w: 0.1 }, tops: { none: 3, trellis: 1 }, cost: 0.25, sec: 0.4, clim: [-9, 0.7, -9, 9], use: { party: 3, house: 0.4 } });
def('slat_fence', 'timber', 'horizontal slatted fence', { p: P.SLATS, sp: [0.1, 0.16], h: [1.2, 2.0], col: 'timber', cult: 'modern', posts: { sp: [1.8, 2.4], w: 0.09 }, cost: 0.6, sec: 0.4, use: { house: 2, party: 2, hotel: 0.6 } });
def('shadow_box', 'timber', 'shadow-box fence', { p: P.SHADOW, sp: [0.13, 0.15], h: [1.5, 1.9], col: 'timber', cult: 'timber', posts: { sp: [2.4, 2.4], w: 0.1 }, cost: 0.45, sec: 0.4, use: { party: 2, house: 1 } });
def('louvre_fence', 'timber', 'louvred timber fence', { p: P.LOUVRE, sp: [0.1, 0.1], h: [1.5, 1.9], col: 'timber', cult: 'timber', posts: { sp: [1.8, 1.8], w: 0.1 }, cost: 0.55, sec: 0.4, use: { party: 1, house: 0.6 } });
def('lattice_fence', 'timber', 'trellis lattice fence', { p: P.LATTICE, sp: [0.1, 0.15], h: [1.2, 1.8], col: 'timber', cult: 'timber', posts: { sp: [1.8, 1.8], w: 0.08 }, cost: 0.3, sec: 0.15, use: { house: 0.8, party: 0.8, park: 0.3 } });
def('post_rail', 'timber', 'post-and-rail fence', { p: P.RAILS, sp: [3, 3], h: [1.1, 1.4], col: 'timber', cult: 'rural', posts: { sp: [2.5, 3.5], w: 0.12 }, cost: 0.25, sec: 0.1, use: { farm: 4, park: 1, house: 0.5, sport: 0.4 } });
def('ranch_rail', 'timber', 'white ranch rail fence', { p: P.RAILS, sp: [4, 4], h: [1.2, 1.5], col: 'painted', cult: 'rural', posts: { sp: [2.4, 2.4], w: 0.12 }, cost: 0.4, sec: 0.1, use: { farm: 1.5, sport: 1, house: 0.4 } });
def('split_rail', 'timber', 'split-rail fence', { p: P.RAILS, sp: [2, 2], h: [0.9, 1.2], col: 'timber', cult: 'rural', posts: { sp: [3, 3.5], w: 0.14 }, cost: 0.2, sec: 0.05, clim: [-9, 0.6, -9, 9], use: { farm: 1.5, park: 0.6, house: 0.3 } });
def('log_palisade', 'timber', 'pointed log palisade', { p: P.LOG, sp: [0.2, 0.26], h: [1.6, 2.6], col: 'timber', cult: 'rural', cost: 0.3, sec: 0.6, clim: [-9, 0.5, -9, 9], use: { house: 0.4, party: 0.4, farm: 0.8 } });
def('wattle', 'timber', 'woven wattle fence', { p: P.WATTLE, sp: [0.4, 0.5], h: [0.8, 1.6], col: 'timber', cult: 'rural', cost: 0.2, sec: 0.2, use: { house: 0.5, farm: 1.2, party: 0.5, park: 0.3 } });
def('paling', 'timber', 'chestnut paling', { p: P.PALING, sp: [0.08, 0.1], h: [0.9, 1.5], col: 'timber', cult: 'rural', cost: 0.12, sec: 0.15, clim: [-9, 0.6, -9, 9], use: { vacant: 1, farm: 1, party: 0.6, park: 0.3 } });
def('hoarding', 'temporary', 'plywood site hoarding', { p: P.HOARD, sp: [1.22, 1.22], h: [2.0, 2.44], col: 'hoard', cult: 'temporary', cost: 0.2, sec: 0.6, use: { vacant: 2 } });

// --- bamboo, reed, palm
def('bamboo_poles', 'bamboo', 'bamboo pole fence', { p: P.BAMBOO, sp: [0.05, 0.07], h: [1.5, 2.2], col: 'bamboo', cult: 'bamboo', posts: { sp: [1.8, 1.8], w: 0.1 }, cost: 0.2, sec: 0.35, clim: [0.45, 9, -0.05, 9], use: { house: 2, party: 2, farm: 1, park: 0.4 } });
def('bamboo_open', 'bamboo', 'open bamboo fence', { p: P.BAMBOOGAP, sp: [0.12, 0.2], h: [1.0, 1.6], col: 'bamboo', cult: 'bamboo', cost: 0.15, sec: 0.15, clim: [0.45, 9, -0.05, 9], use: { house: 1.5, party: 1, farm: 1.5, vacant: 0.5 } });
def('yotsume', 'bamboo', 'four-eyed bamboo lattice (yotsume-gaki)', { p: P.YOTSUME, sp: [0.3, 0.4], h: [0.8, 1.4], col: 'bamboo', cult: 'bamboo', posts: { sp: [1.8, 1.8], w: 0.09 }, cost: 0.4, sec: 0.05, clim: [0.25, 9, -0.05, 9], use: { house: 1, park: 1, civic: 0.4, cem: 0.6 } });
def('kenninji', 'bamboo', 'split-bamboo screen (kenninji-gaki)', { p: P.KENNINJI, sp: [0.03, 0.04], h: [1.6, 2.0], col: 'bamboo', cult: 'bamboo', posts: { sp: [1.8, 1.8], w: 0.1 }, cost: 0.7, sec: 0.4, clim: [0.25, 9, -0.05, 9], use: { house: 1.5, party: 1, civic: 0.6, hotel: 0.6 } });
def('takeho', 'bamboo', 'bamboo-branch fence (takeho-gaki)', { p: P.TAKEHO, sp: [0.25, 0.3], h: [1.5, 2.0], col: 'bamboo', cult: 'bamboo', posts: { sp: [1.8, 1.8], w: 0.1 }, cost: 0.6, sec: 0.35, clim: [0.25, 9, -0.05, 9], use: { house: 1, party: 0.6, hotel: 0.4 } });
def('bamboo_mat', 'bamboo', 'woven bamboo-mat fence', { p: P.WATTLE, sp: [0.08, 0.1], h: [1.5, 2.0], col: 'bamboo', cult: 'bamboo', posts: { sp: [2, 2], w: 0.09 }, cost: 0.12, sec: 0.35, clim: [0.55, 9, -0.05, 9], use: { house: 1.2, party: 1.5, farm: 0.8, vacant: 0.6 } });
def('reed_screen', 'bamboo', 'reed screen', { p: P.REED, sp: [0.015, 0.02], h: [1.2, 1.8], col: 'reed', cult: 'rural', posts: { sp: [2, 2], w: 0.08 }, cost: 0.15, sec: 0.25, use: { house: 0.6, party: 1, farm: 0.6 } });
def('palm_frond', 'bamboo', 'palm-frond fence', { p: P.THATCH, sp: [0.15, 0.2], h: [1.4, 2.0], col: 'thatch', cult: 'earth', posts: { sp: [2, 2], w: 0.1 }, cost: 0.08, sec: 0.25, clim: [0.75, 9, -9, 9], use: { house: 1, party: 1.2, farm: 1 } });

// --- living boundaries
def('hedge_low', 'hedge', 'clipped box hedge', { p: P.HEDGE, t: 0.5, h: [0.5, 0.9], col: 'hedge', cult: 'hedge', cost: 0.5, sec: 0.05, clim: [0.1, 0.8, -0.15, 9], use: { house: 2, civic: 1, park: 1.5, cem: 0.8, hotel: 1 } });
def('hedge', 'hedge', 'clipped hedge', { p: P.HEDGE, t: 0.8, h: [1.2, 2.0], col: 'hedge', cult: 'hedge', cost: 0.55, sec: 0.3, clim: [0.05, 0.8, -0.15, 9], use: { house: 3, party: 2, park: 2, cem: 1.5, civic: 0.6, health: 0.6, farm: 0.6 } });
def('hedge_tall', 'hedge', 'tall conifer screen', { p: P.HEDGE, t: 1.1, h: [2.4, 3.6], col: 'hedge', cult: 'hedge', cost: 0.6, sec: 0.5, clim: [0, 0.75, -0.15, 9], use: { house: 1, party: 1.2, hotel: 0.4 } });
def('hedgerow', 'hedge', 'field hedgerow', { p: P.HEDGE, t: 1.4, h: [1.6, 2.8], col: 'hedge', cult: 'hedge', cost: 0.1, sec: 0.35, clim: [0.05, 0.75, -0.1, 9], use: { farm: 3, park: 0.6 } });
def('flower_hedge', 'hedge', 'flowering hedge', { p: P.FLOWERHEDGE, t: 0.8, h: [1.2, 2.2], col: 'flowerHedge', cult: 'hedge', cost: 0.5, sec: 0.3, clim: [0.6, 9, -0.1, 9], use: { house: 2.5, party: 1, park: 1, hotel: 1.5, civic: 0.6 } });
def('cactus', 'hedge', 'cactus fence', { p: P.CACTUS, t: 0.9, h: [1.2, 2.2], col: 'cactus', cult: 'earth', cost: 0.05, sec: 0.55, clim: [0.65, 9, -9, -0.12], use: { house: 1, party: 1, farm: 2.5 } });

// --- wire, rope, chain, markers
def('barbed_strand', 'wire', 'barbed-wire fence', { p: P.BARBED, sp: [0.25, 0.3], h: [1.1, 1.5], col: 'galv', cult: 'rural', posts: { sp: [3, 4], w: 0.1, timber: 1 }, cost: 0.08, sec: 0.35, use: { farm: 4, vacant: 1.5, ind: 0.3 } });
def('field_fence', 'wire', 'woven field fence with a barbed strand', { p: P.FIELD, sp: [0.15, 0.15], h: [1.0, 1.3], col: 'galv', cult: 'rural', posts: { sp: [3, 3.5], w: 0.1, timber: 1 }, cost: 0.12, sec: 0.25, use: { farm: 3, vacant: 0.4 } });
def('electric', 'wire', 'electric tape fence', { p: P.WIRE, sp: [0.35, 0.4], h: [0.9, 1.3], col: 'wire', cult: 'rural', posts: { sp: [5, 6], w: 0.04 }, cost: 0.06, sec: 0.2, use: { farm: 2 } });
def('deer_fence', 'wire', 'high deer fence', { p: P.FIELD, sp: [0.15, 0.15], h: [1.9, 2.4], col: 'galv', cult: 'rural', posts: { sp: [3.5, 4], w: 0.12, timber: 1 }, cost: 0.2, sec: 0.3, clim: [-9, 0.6, -9, 9], use: { farm: 1, park: 0.4 } });
def('rope_posts', 'rope', 'rope between timber posts', { p: P.ROPE, sp: [2, 2], h: [0.6, 0.9], col: 'rope', cult: 'marker', posts: { sp: [2, 2.5], w: 0.12, timber: 1 }, cost: 0.15, sec: 0.02, use: { park: 2, house: 0.4, civic: 0.6, tower: 0.6, hotel: 0.6 } });
def('rope_bollards', 'rope', 'rope swags between bollards', { p: P.ROPE, sp: [1.8, 1.8], h: [0.7, 0.9], col: 'rope', cult: 'marker', posts: { sp: [1.6, 2], w: 0.16, bollard: 1 }, cost: 0.4, sec: 0.02, use: { civic: 1.5, tower: 1, hotel: 1.2, cem: 0.4 } });
def('chain_posts', 'rope', 'chain between posts', { p: P.CHAINSAG, sp: [1.8, 1.8], h: [0.5, 0.8], col: 'metal', cult: 'marker', posts: { sp: [1.6, 2.2], w: 0.12, bollard: 1 }, cost: 0.3, sec: 0.03, use: { civic: 1, tower: 1.5, shop: 1, park: 0.8, health: 0.8, hotel: 0.6 } });
def('bollards', 'rope', 'bollards', { p: P.SOLID, h: [0.9, 1.0], col: 'metal', cult: 'marker', bollardsOnly: 1, posts: { sp: [1.4, 1.8], w: 0.2, bollard: 1 }, cost: 0.4, sec: 0.2, use: { tower: 3, civic: 1.5, shop: 2, health: 1, hotel: 1 } });
def('plastic_barrier', 'temporary', 'plastic barrier blocks', { p: P.BARRIER, sp: [1, 1], h: [0.8, 1.0], col: 'plastic', cult: 'temporary', cost: 0.1, sec: 0.1, use: { vacant: 0.8 } });
def('heras', 'temporary', 'temporary mesh fence panels', { p: P.MESH, sp: [0.1, 0.1], h: [2.0, 2.0], col: 'galv', cult: 'temporary', posts: { sp: [3.5, 3.5], w: 0.05 }, cost: 0.1, sec: 0.35, use: { vacant: 2 } });
export const VARIANTS = V;
export const VARIANT_BY_ID = Object.fromEntries(V.map(v => [v.id, v]));

// ------------------------------------------------------------------ gates
// kind: ped (people) or car; w: opening width range (m); leaves: 0 (an open gap), 1, 2; motion: swing, slide, fold, boom, roll, none;
// frame: what stands at each side (post, pier, tall pier); extra: booth, arch, roof, grid, bollards, turnstile, chain
export const GATES = {
  opening: { name: 'open entrance', kind: 'ped', w: [1.0, 1.8], leaves: 0, motion: 'none', frame: 'end' },
  ped_swing: { name: 'pedestrian gate', kind: 'ped', w: [0.9, 1.2], leaves: 1, motion: 'swing', frame: 'post' },
  ped_double: { name: 'double pedestrian gate', kind: 'ped', w: [1.6, 2.2], leaves: 2, motion: 'swing', frame: 'post' },
  ped_arch: { name: 'arched pedestrian gate', kind: 'ped', w: [0.9, 1.3], leaves: 1, motion: 'swing', frame: 'pier', extra: 'arch' },
  wicket: { name: 'door in the wall', kind: 'ped', w: [0.85, 1.0], leaves: 1, motion: 'swing', frame: 'wall', solid: 1 },
  lych: { name: 'roofed lychgate', kind: 'ped', w: [1.4, 2.2], leaves: 2, motion: 'swing', frame: 'post', extra: 'roof' },
  kissing: { name: 'kissing gate', kind: 'ped', w: [1.2, 1.5], leaves: 1, motion: 'swing', frame: 'post', extra: 'kiss' },
  turnstile: { name: 'full-height turnstile', kind: 'ped', w: [1.2, 1.4], leaves: 0, motion: 'none', frame: 'post', extra: 'turnstile' },
  car_swing2: { name: 'double swing gate', kind: 'car', w: [2.8, 4.5], leaves: 2, motion: 'swing', frame: 'pier' },
  car_swing1: { name: 'single swing driveway gate', kind: 'car', w: [2.4, 3.6], leaves: 1, motion: 'swing', frame: 'pier' },
  car_slide: { name: 'sliding gate', kind: 'car', w: [3.2, 6.0], leaves: 1, motion: 'slide', frame: 'post' },
  cantilever: { name: 'cantilever sliding gate', kind: 'car', w: [5.0, 9.0], leaves: 1, motion: 'slide', frame: 'post' },
  bifold: { name: 'bi-folding gate', kind: 'car', w: [3.0, 5.0], leaves: 2, motion: 'fold', frame: 'pier' },
  roller: { name: 'roller-shutter gate', kind: 'car', w: [2.6, 4.0], leaves: 1, motion: 'roll', frame: 'wall', solid: 1, extra: 'box' },
  boom: { name: 'boom barrier with a guard booth', kind: 'car', w: [3.5, 6.0], leaves: 0, motion: 'boom', frame: 'post', extra: 'booth' },
  grand: { name: 'grand ornamental gates', kind: 'car', w: [4.0, 6.5], leaves: 2, motion: 'swing', frame: 'tall', extra: 'lamps' },
  gatehouse: { name: 'gatehouse arch', kind: 'car', w: [4.0, 7.0], leaves: 2, motion: 'slide', frame: 'tall', extra: 'gatehouse' },
  bollards_rise: { name: 'rising security bollards', kind: 'car', w: [4.0, 6.0], leaves: 0, motion: 'none', frame: 'post', extra: 'bollards' },
  field5: { name: 'five-bar field gate', kind: 'car', w: [3.0, 4.2], leaves: 1, motion: 'swing', frame: 'post', leaf: 'fivebar' },
  tubular: { name: 'tubular farm gate', kind: 'car', w: [3.6, 4.8], leaves: 1, motion: 'swing', frame: 'post', leaf: 'tubular' },
  cattle_grid: { name: 'cattle grid', kind: 'car', w: [3.0, 4.0], leaves: 0, motion: 'none', frame: 'post', extra: 'grid' },
  chain_across: { name: 'chain across the entrance', kind: 'car', w: [3.0, 5.0], leaves: 0, motion: 'none', frame: 'post', extra: 'chain' },
  car_open: { name: 'open driveway entrance', kind: 'car', w: [3.0, 4.5], leaves: 0, motion: 'none', frame: 'end' },
};
// gate leaf materials: pattern, palette, height factor
export const LEAVES = {
  sheet: { name: 'sheet-steel', p: P.SHEET, sp: 0.5, col: 'steelSheet' },
  bars: { name: 'steel-bar', p: P.BARS, sp: 0.12, col: 'metal' },
  spear: { name: 'spear-top iron', p: P.SPEAR, sp: 0.12, col: 'metal' },
  ornate: { name: 'ornamental wrought-iron', p: P.SCROLL, sp: 0.14, col: 'metal' },
  boards: { name: 'timber', p: P.BOARDS, sp: 0.12, col: 'timber' },
  slats: { name: 'slatted timber', p: P.SLATS, sp: 0.12, col: 'timber' },
  picket: { name: 'picket', p: P.PICKET, sp: 0.14, col: 'painted' },
  alu: { name: 'aluminium-slat', p: P.SLATS, sp: 0.1, col: 'metal' },
  mesh: { name: 'mesh-panel', p: P.MESH, sp: 0.05, col: 'metal' },
  chain: { name: 'chain-link', p: P.CHAIN, sp: 0.06, col: 'galv' },
  palisade: { name: 'palisade', p: P.PALISADE, sp: 0.2, col: 'metal' },
  perforated: { name: 'laser-cut steel', p: P.PERFORATED, sp: 0.06, col: 'metal' },
  bamboo: { name: 'bamboo', p: P.BAMBOO, sp: 0.06, col: 'bamboo' },
  corrugated: { name: 'corrugated-iron', p: P.CORRUGATED, sp: 0.076, col: 'steelSheet' },
  fivebar: { name: 'timber five-bar', p: P.FIVEBAR, sp: 0.3, col: 'timber' },
  tubular: { name: 'galvanised tubular', p: P.TUBULAR, sp: 0.3, col: 'galv' },
  shutter: { name: 'steel roller-shutter', p: P.SHUTTER, sp: 0.08, col: 'steelSheet' },
};
// which leaves suit a family of boundary
export const LEAF_FOR = {
  masonry: { sheet: 4, bars: 2, ornate: 1.5, boards: 1.5, spear: 1, alu: 0.8, perforated: 0.5, corrugated: 0.4 },
  composite: { bars: 3, spear: 2, ornate: 2, sheet: 2, alu: 0.8 },
  metal: { same: 5, bars: 1, mesh: 1, sheet: 0.6 },
  modern: { same: 3, alu: 2, perforated: 1 },
  timber: { same: 5, boards: 2, slats: 1 },
  bamboo: { same: 4, boards: 1 },
  hedge: { boards: 2, picket: 2, spear: 2, ornate: 1, bars: 1 },
  wire: { fivebar: 2, tubular: 3, mesh: 1 },
  rope: { same: 1 },
  temporary: { same: 1 },
};
export const PALETTES = C;
