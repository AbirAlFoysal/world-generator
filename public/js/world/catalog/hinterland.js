// The hinterland: settlements, outposts and facilities in the country between the towns (see parts/hinterland.js).
// REGIONS give each stretch of country an identity (a farming plain, a mining district, a forest, a desert...) that sets
// how many settlements there are and of which kinds. KINDS describe each settlement: where it can stand (need),
// its size (rad, metres), how it is laid out (lay, with the helpers H from parts/hinterland.js) and what life there is
// like (econ, life) for the inspector.
import { CL } from './landcover.js';

// ------------------------------------------------------------------ regional identities
// dens: chance that a 3 km cell holds a settlement; w: weights of the kinds found there
export const REGIONS = {
  farming: { label: 'farming country', suf: [' Plain', ' Vale', ' Farmlands', ' Fields'], dens: 0.42,
    w: { hamlet: 3, agri: 5, market: 1.2, commuter: 1, greenhouse: 0.6, river: 1.4, ranch: 0.4, monastery: 0.15, comms: 0.2, water: 0.25, industrial: 0.25 } },
  pastoral: { label: 'grazing country', suf: [' Downs', ' Steppe', ' Range', ' Grasslands'], dens: 0.3,
    w: { hamlet: 2.5, ranch: 4, nomad: 1, agri: 1, market: 0.6, river: 0.8, monastery: 0.25, comms: 0.3, military: 0.06, frontier: 0.3 } },
  forest: { label: 'forest country', suf: [' Woods', ' Forest', ' Timberlands', ' Weald'], dens: 0.24,
    w: { forest: 4, hamlet: 2, ranger: 0.8, monastery: 0.4, frontier: 0.5, river: 1, comms: 0.2, quarry: 0.2 } },
  mountain: { label: 'mountain country', suf: [' Highlands', ' Uplands', ' Mountains', ' Fells'], dens: 0.2,
    w: { mountain: 4, hamlet: 1.5, mining: 1, quarry: 0.7, monastery: 0.8, ski: 0.9, comms: 0.6, military: 0.1, research: 0.2, ranger: 0.3 } },
  mining: { label: 'mining district', suf: [' Mining District', ' Coalfield', ' Orefields', ' Mines'], dens: 0.3,
    w: { mining: 4, quarry: 2, industrial: 1, hamlet: 1.5, comms: 0.3, waste: 0.3, frontier: 0.3 } },
  industrial: { label: 'industrial belt', suf: [' Industrial Belt', ' Works', ' Corridor'], dens: 0.4,
    w: { industrial: 4, logistics: 2, waste: 0.8, water: 0.8, hamlet: 1.5, commuter: 1.5, agri: 1, greenhouse: 1, quarry: 0.4 } },
  desert: { label: 'desert', suf: [' Desert', ' Sands', ' Barrens', ' Waste'], dens: 0.07,
    w: { oasis: 3, nomad: 2, mining: 1, research: 0.5, military: 0.25, frontier: 0.4, comms: 0.2 } },
  tropical: { label: 'tropical lowlands', suf: [' Lowlands', ' Basin', ' Estates'], dens: 0.26,
    w: { plantation: 3, forest: 1.2, hamlet: 2.5, river: 2, ranger: 0.5, agri: 1, market: 0.6, monastery: 0.2 } },
  wetland: { label: 'wetlands', suf: [' Fens', ' Marshes', ' Levels', ' Mires'], dens: 0.2,
    w: { river: 3, hamlet: 2.5, agri: 1, ranger: 0.4, monastery: 0.2 } },
  coast: { label: 'coastal strip', suf: [' Coast', ' Shore', ' Riviera', ' Strand'], dens: 0.34,
    w: { fishing: 3, hamlet: 2, agri: 1, market: 0.6, river: 0.8, comms: 0.2, monastery: 0.2 } },
  wilderness: { label: 'wilderness', suf: [' Wilds', ' Wilderness', ' Barrens', ' Frontier'], dens: 0.08,
    w: { frontier: 2, nomad: 1, research: 0.7, ranger: 0.7, hamlet: 0.6, mining: 0.6, military: 0.12 } },
  polar: { label: 'ice and rock', suf: [' Icefield', ' Glacier', ' Peaks'], dens: 0.025,
    w: { research: 3, military: 0.4, comms: 0.4 } },
};

// ------------------------------------------------------------------ settlement kinds
const isWild = c => c.cl === CL.TAIGA || c.cl === CL.TUNDRA || c.cl === CL.FOREST || c.cl === CL.GRASS || c.cl === CL.DESERT || c.cl === CL.SAVANNA;
const flat = c => c.relief < 0.035;
const CROPS = c => c.T > 0.6 ? (c.m > 0.1 ? ['Cocoa', 'Rubber', 'Oil palm'] : ['Sugarcane', 'Cotton', 'Sisal']) : c.T > 0.45 ? (c.m > 0.05 ? ['Tea', 'Coffee', 'Banana'] : ['Citrus', 'Tobacco', 'Sugarcane']) : ['Hops', 'Vineyard', 'Orchard'];

export const KINDS = {
  hamlet: {
    label: 'Hamlet', res: true, rad: 170, minZ: 12.2, house: 'House',
    need: c => c.e < 0.5 && c.cl !== CL.SNOW && c.cl !== CL.ROCK,
    econ: 'small family farms, a few commuters', life: 'a handful of families, a post box and a bus stop on the lane',
    lay(H) { H.cluster(4 + Math.floor(H.r() * 9), 70); if (H.r() < 0.5) H.keys([[24, 14, 1, 'Barn', 'f']]); if (H.r() < 0.3) H.keys([[10, 16, 1, H.worship('small'), 'c']]); },
  },
  agri: {
    label: 'Farming village', res: true, rad: 330, minZ: 11.2, house: 'Farmhouse',
    need: c => flat(c) && c.e < 0.35 && (c.cl === CL.FARM || c.cl === CL.GRASS || c.cl === CL.SAVANNA) && c.T > 0.02,
    econ: 'grain, vegetables and livestock; a farmers’ co-operative', life: 'harvest festival in autumn, school and church at the centre, tractors on the lanes',
    lay(H) {
      H.keys([[18, 26, 2, H.worship(), 'c'], [30, 16, 1, 'Village school', 'c'], [14, 10, 1, `${H.word()} Village Shop`, 's'], [40, 18, 1, 'Farmers’ co-op grain store', 'f'], [26, 16, 1, 'Tractor & machinery depot', 'i']]);
      H.cross(15 + Math.floor(H.r() * 25));
      for (let q = 0; q < 3; q++) H.keys([[22 + H.r() * 14, 14 + H.r() * 6, 1, 'Barn', 'f']]);
      const su = (H.r() - 0.5) * 120; for (let q = 0; q < 2 + Math.floor(H.r() * 3); q++) H.round(su + q * 9, -150, 4, '#d3d0cb');
    },
  },
  market: {
    label: 'Market village', res: true, rad: 340, minZ: 11, house: 'House',
    need: c => flat(c) && c.e < 0.38 && c.road < 1500,
    econ: 'the market for the farms around: livestock, produce, tools', life: 'weekly market day on the square, an inn for travellers, a bank and a post office',
    lay(H) {
      H.green(22 + Math.floor(H.r() * 28), 34, true);
      H.keys([[30, 20, 1, 'Covered market hall', 's'], [18, 24, 2, H.worship(), 'c'], [20, 14, 2, `The ${H.word()} Inn`, 't'], [14, 12, 2, 'Bank & post office', 's'], [12, 10, 1, `${H.word()} Hardware`, 's'], [12, 10, 1, 'Bakery', 's'], [30, 16, 1, 'Primary school', 'c'], [14, 12, 1, 'Clinic', 'c']]);
    },
  },
  commuter: {
    label: 'Commuter village', res: true, rad: 320, minZ: 11.2, house: 'Modern house',
    need: c => c.cityD < 26000 && c.cityD > 6000 && c.cityPop >= 80000 && c.e < 0.35 && flat(c),
    econ: 'most people work in the city and drive or take the bus in', life: 'new-build closes, a primary school, a convenience store and a park-and-ride',
    lay(H) {
      H.rows(24 + Math.floor(H.r() * 30), 4, 26);
      H.keys([[30, 18, 1, 'Primary school', 'c'], [16, 12, 1, `${H.word()} Convenience Store`, 's'], [14, 10, 1, 'Community centre', 'c']]);
      H.lot(-40, 150, 40, 190);
    },
  },
  forest: {
    label: 'Forestry village', res: true, rad: 300, minZ: 11.2, house: 'Timber house',
    need: c => (c.cl === CL.FOREST || c.cl === CL.TAIGA || c.cl === CL.JUNGLE) && c.e < 0.45,
    econ: 'timber: logging crews, a sawmill and a forestry office', life: 'log lorries in the morning, a sauna by the stream, hunting in the autumn',
    lay(H) {
      H.street(10 + Math.floor(H.r() * 22));
      H.keys([[46, 22, 1, `${H.word()} Sawmill`, 'i'], [18, 12, 1, 'Forestry office', 'c'], [12, 10, 1, 'General store', 's'], [14, 18, 1, H.worship('small'), 'c']]);
      const v = -110; H.fill(-90, v - 50, 90, v, '#d2bb92'); for (let u = -80; u < 80; u += 9) H.X.racks.push([u, v - 40, u + 6, v - 10]);
    },
  },
  river: {
    label: 'Riverside village', res: true, rad: 300, minZ: 11.2, house: 'House',
    need: c => c.riv > 110 && c.riv < 520 && c.e < 0.4,
    econ: 'a watermill, fishing, boat hire and the farms of the river meadows', life: 'a jetty on the river, an old mill, anglers on the bank at dawn',
    lay(H) {
      H.street(12 + Math.floor(H.r() * 26));
      H.keys([[22, 14, 2, 'Old watermill', 'i'], [18, 24, 2, H.worship(), 'c'], [18, 12, 2, `The ${H.word()} Arms`, 't'], [14, 10, 1, 'Boathouse', 'i'], [12, 10, 1, 'Village shop', 's']]);
    },
  },
  mountain: {
    label: 'Mountain village', res: true, rad: 280, minZ: 11.2, house: 'Stone house',
    need: c => c.e > 0.2 && c.e < 0.55,
    econ: 'dairy cattle on the high pastures, cheese, walkers and climbers', life: 'cowbells, a guesthouse for hikers, the church on the rock above the houses',
    lay(H) {
      H.cluster(8 + Math.floor(H.r() * 22), 110);
      H.keys([[14, 22, 2, H.worship(), 'c'], [24, 14, 3, `${H.word()} Guesthouse`, 't'], [20, 12, 1, 'Dairy & cheese house', 'f'], [10, 8, 1, 'Mountain rescue post', 'c']]);
      for (let q = 0; q < 4; q++) { const v = -150 - q * 16; H.fill(-90, v, 90, v + 10, q % 2 ? '#cfe0b8' : '#d9e8c3'); }
    },
  },
  ski: {
    label: 'Ski village', res: true, rad: 420, minZ: 11, house: 'Chalet', uphill: true,
    need: c => c.e > 0.32 && c.e < 0.62 && c.T < 0.3 && c.relief > 0.04,
    econ: 'winter sports and summer hiking: hotels, lifts, ski schools', life: 'busy in winter and in high summer; lift passes, après-ski and mountain bikes',
    lay(H) {
      H.keys([[34, 22, 5, `Hotel ${H.word()}`, 't'], [30, 20, 4, `${H.word()} Alpine Hotel`, 't'], [26, 18, 4, 'Apartment hotel', 't'], [24, 14, 1, 'Lift valley station', 'i'], [18, 12, 1, 'Ski school & hire', 's'], [16, 12, 2, 'Après-ski bar', 's']]);
      H.cluster(10 + Math.floor(H.r() * 14), 120);
      for (const u of [-60, 30, 110]) if (H.r() < 0.85) H.lift(u, 30, u + (H.r() - 0.5) * 120, 380 + H.r() * 220);
    },
  },
  oasis: {
    label: 'Oasis', res: true, rad: 260, minZ: 11.2, house: 'Mud-brick house',
    need: c => (c.cl === CL.DESERT || c.cl === CL.SAVANNA) && c.T > 0.4,
    econ: 'date palms, gardens under the palms, a caravan stop on the desert road', life: 'water from the spring, shade under the palms, the caravanserai full of travellers',
    lay(H) {
      H.round(0, 0, 16 + H.r() * 12, '#8fc7ea');
      for (let q = 0; q < 70; q++) { const a = H.r() * 6.28, d = 30 + H.r() * 120; H.round(Math.cos(a) * d, Math.sin(a) * d * 0.8, 3 + H.r() * 2, '#7fae5a'); }
      H.fill(-110, 60, 110, 120, '#d8e6b6');
      // the caravanserai: four ranges round a courtyard
      const cu = 120, cv = -40; H.bAt(cu - 26, cv - 26, cu + 26, cv - 18, 2, 'Caravanserai', 't'); H.bAt(cu - 26, cv + 18, cu + 26, cv + 26, 2, 'Caravanserai', 't');
      H.bAt(cu - 26, cv - 18, cu - 18, cv + 18, 2, 'Caravanserai', 't'); H.bAt(cu + 18, cv - 18, cu + 26, cv + 18, 2, 'Caravanserai', 't');
      H.keys([[16, 16, 2, H.worship(), 'c'], [10, 8, 1, 'Well house', 'c'], [12, 10, 1, 'Souk stalls', 's']]);
      H.cluster(10 + Math.floor(H.r() * 20), 140);
    },
  },
  nomad: {
    label: 'Herders’ camp', res: true, rad: 150, minZ: 12, house: 'Yurt', seasonal: true,
    need: c => (c.cl === CL.DESERT || c.cl === CL.SAVANNA || c.cl === CL.GRASS || c.cl === CL.TUNDRA) && c.e < 0.4,
    econ: 'herding: goats, sheep, camels or reindeer, moved with the seasons', life: 'felt tents round a fire, milk and meat from the herd, the camp moves twice a year',
    lay(H) {
      const n = 6 + Math.floor(H.r() * 11);
      for (let q = 0; q < n; q++) { const a = q / n * 6.28 + H.r() * 0.3, d = 34 + H.r() * 14; H.round(Math.cos(a) * d, Math.sin(a) * d, 3.5 + H.r(), '#f4efe4'); }
      H.round(0, 0, 2.5, '#e08a4a');
      H.pen(60, -30, 120, 30); H.pen(-120, -20, -70, 30);
      H.X.yurts = n;
    },
  },
  mining: {
    label: 'Mining settlement', res: true, rad: 420, minZ: 11, house: 'Miner’s cottage',
    need: c => (c.relief > 0.025 || c.e > 0.15 || c.cl === CL.DESERT) && c.e < 0.55,
    econ: () => ['coal', 'iron ore', 'copper', 'tin', 'gold', 'lithium', 'zinc'],
    life: 'shift changes at the headframe, the company store, the miners’ hall on Saturday night',
    lay(H) {
      const v = 170;
      H.bAt(-6, v - 6, 6, v + 6, 9, 'Mine headframe', 'i'); H.bAt(14, v - 12, 40, v + 10, 2, 'Winding house', 'i');
      H.bAt(-80, v - 20, -26, v + 20, 3, 'Ore processing plant', 'i'); H.lift(-26, v, -6, v);
      H.round(120 + H.r() * 40, v + 30, 40 + H.r() * 25, '#a59a8a');
      H.lot(50, v + 20, 90, v + 50);
      H.rows(16 + Math.floor(H.r() * 26), 3 + Math.floor(H.r() * 2), 22, -60);
      H.keys([[22, 14, 1, 'Company store', 's'], [26, 16, 2, 'Miners’ hall', 'c'], [14, 12, 1, 'Clinic', 'c'], [18, 12, 1, 'Canteen', 's']]);
    },
  },
  quarry: {
    label: 'Quarry', res: false, rad: 330, minZ: 11.6,
    need: c => c.relief > 0.02 && c.e > 0.04 && c.e < 0.5,
    econ: () => ['limestone', 'granite', 'sand & gravel', 'sandstone', 'slate', 'basalt'],
    life: 'blasting at noon, lorries on the haul road, a crusher running all day', workers: [25, 90],
    lay(H) {
      const W2 = 110 + H.r() * 70, D2 = 80 + H.r() * 50;
      ['#d9cfbb', '#cdc1aa', '#bfb196', '#b1a283'].forEach((col, q) => H.fill(-W2 + q * 18, -D2 + q * 14, W2 - q * 18, D2 - q * 14, col));
      H.bAt(W2 + 20, -30, W2 + 60, 0, 3, 'Primary crusher', 'i'); H.bAt(W2 + 20, 10, W2 + 70, 40, 2, 'Screening plant', 'i');
      H.bAt(W2 + 80, -40, W2 + 100, -26, 1, 'Quarry office & weighbridge', 'c');
      H.lot(W2 + 76, -10, W2 + 120, 40); H.lane(0, 0, W2 + 20, -15);
      for (let q = 0; q < 3; q++) H.round(W2 + 90 + q * 14, 60, 6, '#c9bfae');
    },
  },
  monastery: {
    label: 'Monastery', res: true, rad: 200, minZ: 11.6, house: 'Hermitage',
    need: c => (c.e > 0.12 || c.cl === CL.FOREST) && c.cityD > 15000 && c.e < 0.55,
    econ: 'prayer, a guesthouse for pilgrims, honey, wine and herbs', life: 'bells for the hours, pilgrims on the old path, a library of old books',
    lay(H) {
      H.bAt(-14, -50, 14, -24, 3, H.worship('great'), 'c');
      // cloister: four ranges round a garden court
      H.bAt(-30, -20, 30, -12, 2, 'Cloister & cells', 'c'); H.bAt(-30, 22, 30, 30, 2, 'Refectory & library', 'c');
      H.bAt(-30, -12, -22, 22, 2, 'Cloister & cells', 'c'); H.bAt(22, -12, 30, 22, 2, 'Chapter house', 'c');
      H.X.green.push([-22, -12, 22, 22]);
      H.bAt(44, -10, 70, 10, 2, 'Pilgrims’ guesthouse', 't'); H.bAt(-70, 0, -44, 16, 1, 'Barn & cellars', 'f');
      H.fill(-80, 40, 80, 110, '#d8e8c4'); for (let q = 0; q < 30; q++) H.round(-70 + (q % 10) * 15, 52 + Math.floor(q / 10) * 18, 3, '#8fbf6a');
    },
  },
  research: {
    label: 'Research station', res: false, rad: 160, minZ: 11.6,
    need: c => c.cl === CL.SNOW || c.cl === CL.TUNDRA || c.cl === CL.ROCK || c.cl === CL.DESERT || c.e > 0.4,
    econ: () => ['glaciology', 'climate & weather', 'astronomy', 'seismology', 'ecology', 'geology'],
    life: 'a dozen scientists and support staff, supply flights every few weeks', workers: [8, 40],
    lay(H) {
      H.bAt(-40, -16, 0, 4, 2, 'Laboratory block', 'c'); H.bAt(6, -16, 36, 2, 2, 'Accommodation & mess', 't');
      H.bAt(-40, 14, -16, 30, 1, 'Generator & fuel store', 'i'); H.round(60, -6, 9, '#ffffff'); H.round(-70, -10, 2, '#b9b2a6');
      H.round(20, 50, 11, '#cfcfcf'); H.round(-26, 46, 4, '#d6d0c2'); H.round(-14, 46, 4, '#d6d0c2');
    },
  },
  military: {
    label: 'Military outpost', res: false, rad: 180, minZ: 11.6,
    need: c => c.cl !== CL.SNOW && c.e < 0.5,
    econ: 'border and area security, a company-sized garrison', life: 'restricted area – no photography; patrols leave at dawn', workers: [40, 160],
    lay(H) {
      H.pen(-80, -60, 80, 60, '#dcd8c8');
      H.bAt(-70, -50, -20, -38, 2, 'Barracks', 'c'); H.bAt(-70, -30, -20, -18, 2, 'Barracks', 'c'); H.bAt(0, -50, 40, -30, 2, 'Headquarters', 'c');
      H.bAt(50, -54, 58, -46, 4, 'Watchtower', 'c'); H.bAt(-76, 44, -68, 52, 4, 'Watchtower', 'c');
      H.bAt(0, 10, 60, 30, 1, 'Motor pool', 'i'); H.lot(0, 32, 60, 52); H.round(-40, 25, 10, '#cfcfcf');
    },
  },
  ranger: {
    label: 'Ranger station', res: false, rad: 110, minZ: 11.8,
    need: c => c.cl === CL.FOREST || c.cl === CL.TAIGA || c.cl === CL.JUNGLE || c.reserve,
    econ: 'forest and wildlife protection, fire watch, visitor safety', life: 'rangers on patrol, a fire tower above the trees, a helicopter in the dry season', workers: [4, 18],
    lay(H) {
      H.bAt(-20, -12, 10, 6, 1, 'Ranger station', 'c'); H.bAt(20, -20, 26, -14, 6, 'Fire watchtower', 'c');
      H.bAt(-20, 12, 6, 26, 1, 'Vehicle shed', 'i'); H.round(40, 20, 10, '#cfcfcf');
      for (let q = 0; q < 3; q++) H.bAt(-50 + q * 14, 34, -42 + q * 14, 42, 1, 'Staff cabin', 'h');
    },
  },
  comms: {
    label: 'Transmitter station', res: false, rad: 90, minZ: 11.8,
    need: c => c.e > 0.1 && c.hill,
    econ: 'radio, television and mobile masts for the country around', life: 'unmanned; an engineer drives up once a month', workers: [0, 2],
    lay(H) {
      H.pen(-30, -30, 30, 30); H.bAt(-10, 8, 10, 20, 1, 'Equipment building', 'i');
      for (let q = 0; q < 1 + Math.floor(H.r() * 3); q++) H.round(-16 + q * 14, -12, 1.8, '#d0453b');
      H.round(18, -14, 6, '#ffffff');
    },
  },
  industrial: {
    label: 'Industrial estate', res: false, rad: 340, minZ: 11.4,
    need: c => c.cityD < 35000 && c.cityPop >= 50000 && c.road < 2500 && flat(c) && c.e < 0.35,
    econ: 'manufacturing for the cities around', life: 'shift work, lorries day and night, a canteen at the gate', workers: [200, 1800],
    lay(H) {
      const names = ['Steelworks', 'Packaging plant', 'Cement works', 'Food processing plant', 'Brickworks', 'Chemical plant', 'Furniture factory', 'Textile mill',
        'Machine works', 'Auto parts plant', 'Glassworks', 'Paper mill', 'Plastics factory', 'Distribution warehouse'];
      H.lane(-220, 0, 220, 0); H.lane(0, -200, 0, 200);
      for (let q = 0, n = 5 + Math.floor(H.r() * 8); q < n; q++)
        H.keys([[40 + H.r() * 60, 24 + H.r() * 40, 1 + Math.floor(H.r() * 2), `${H.word()} ${names[Math.floor(H.r() * names.length)]}`, 'i']], 30);
      H.keys([[16, 12, 1, 'Estate canteen', 's'], [14, 10, 1, 'Security gate', 'c']]);
      H.lot(-200, 16, -110, 60); H.lot(110, -60, 200, -16);
    },
  },
  logistics: {
    label: 'Logistics hub', res: false, rad: 360, minZ: 11.4,
    need: c => c.motorway < 2500 && c.cityD < 50000 && flat(c) && c.e < 0.35,
    econ: 'warehousing and distribution by road for the region', life: 'hundreds of lorries a day, night shifts, a truckers’ café', workers: [150, 1200],
    lay(H) {
      H.lane(-260, 0, 260, 0);
      for (let q = 0, n = 2 + Math.floor(H.r() * 3); q < n; q++) {
        const w = 120 + H.r() * 90, d = 60 + H.r() * 30, u = -200 + q * 150;
        H.bAt(u, 20, u + Math.min(w, 140), 20 + d, 2, `${H.word()} Distribution Centre`, 'i'); H.lot(u, 20 + d + 6, u + Math.min(w, 140), 20 + d + 60);
      }
      H.lot(-240, -120, 240, -20); H.bAt(-40, -150, 0, -128, 2, 'Offices & truckers’ café', 's');
    },
  },
  greenhouse: {
    label: 'Greenhouse complex', res: false, rad: 280, minZ: 11.6,
    need: c => c.cityD < 40000 && flat(c) && c.e < 0.3 && (c.cl === CL.FARM || c.cl === CL.GRASS) && c.T > -0.05,
    econ: () => ['tomatoes', 'peppers', 'cucumbers', 'cut flowers', 'lettuce', 'strawberries'],
    life: 'glass as far as you can see, lit at night; packing for the city markets', workers: [40, 260],
    lay(H) {
      for (let q = 0, n = 6 + Math.floor(H.r() * 8); q < n; q++) { const v = -180 + q * 30; H.bAt(-120, v, -120 + 120 + H.r() * 120, v + 24, 1, 'Glasshouse', 'g'); }
      H.bAt(150, -40, 200, 10, 2, 'Packing & cold store', 'f'); H.lot(150, 20, 220, 70); H.round(180, -110, 22, '#8fc7ea');
    },
  },
  plantation: {
    label: 'Plantation estate', res: true, rad: 360, minZ: 11.4, house: 'Worker’s house',
    need: c => c.T > 0.42 && c.m > -0.05 && (c.cl === CL.JUNGLE || c.cl === CL.SAVANNA || c.cl === CL.FARM || c.cl === CL.GRASS) && c.e < 0.35,
    econ: c => CROPS(c), life: 'the estate house and the workers’ lines, harvest by hand, a factory that runs in season',
    lay(H) {
      for (let q = 0; q < 14; q++) H.fill(-220, -240 + q * 14, 220, -240 + q * 14 + 9, q % 2 ? '#9cc27e' : '#86b06a');
      H.bAt(80, 40, 116, 64, 2, 'Estate house', 'h'); H.X.green.push([70, 30, 130, 80]);
      H.bAt(-60, 20, -10, 50, 2, 'Estate factory', 'i'); H.bAt(-120, 20, -80, 44, 1, 'Drying shed', 'f'); H.bAt(-120, 54, -80, 78, 1, 'Drying shed', 'f');
      H.rows(10 + Math.floor(H.r() * 16), 2, 20, 110);
      H.keys([[14, 10, 1, 'Estate shop', 's'], [16, 12, 1, 'Estate school', 'c'], [12, 10, 1, 'Dispensary', 'c']]);
    },
  },
  water: {
    label: 'Waterworks', res: false, rad: 160, minZ: 11.8,
    need: c => c.riv < 1500 && c.riv > 90 && c.cityD < 40000 && c.e < 0.35,
    econ: 'drinking water for the towns: river intake, settling, filtering, pumping', life: 'unmanned at night; tanks and filter beds behind a fence', workers: [8, 40],
    lay(H) {
      H.pen(-80, -60, 80, 60);
      for (let q = 0; q < 6; q++) H.round(-55 + (q % 3) * 30, -30 + Math.floor(q / 3) * 30, 11, '#8fc7ea');
      H.bAt(30, -40, 70, -10, 2, 'Filter house', 'i'); H.bAt(30, 0, 64, 22, 1, 'Pumping station', 'i'); H.bAt(30, 30, 50, 46, 1, 'Office & laboratory', 'c');
    },
  },
  waste: {
    label: 'Recycling & waste centre', res: false, rad: 260, minZ: 11.8,
    need: c => c.cityD < 30000 && c.cityPop >= 80000 && c.e < 0.35,
    econ: 'sorting, recycling, composting and a lined landfill for the city', life: 'refuse lorries all morning, gulls over the tipping face', workers: [30, 140],
    lay(H) {
      H.fill(-160, -150, 60, 60, '#c8bc9f'); for (let q = 0; q < 4; q++) H.fill(-150 + q * 52, -140, -108 + q * 52, 50, q % 2 ? '#bdb090' : '#d2c7ab');
      H.bAt(90, -60, 150, -20, 2, 'Sorting & recycling hall', 'i'); H.bAt(90, 0, 130, 20, 1, 'Weighbridge & office', 'c');
      for (let q = 0; q < 5; q++) H.fill(80, 40 + q * 12, 170, 46 + q * 12, '#9a8a6a');
      H.lot(140, 0, 200, 30);
    },
  },
  frontier: {
    label: 'Frontier settlement', res: true, rad: 360, minZ: 11.2, house: 'Log cabin',
    need: c => c.cityD > 50000 && isWild(c) && c.e < 0.45 && flat(c),
    econ: 'trapping, guiding, a little mining and the supply run', life: 'one store for everything, a bush plane on the strip, everyone knows everyone',
    lay(H) {
      H.cluster(6 + Math.floor(H.r() * 14), 110);
      H.keys([[20, 14, 2, `${H.word()} General Store & Post`, 's'], [18, 14, 2, `${H.word()} Saloon & Rooms`, 't'], [10, 8, 1, 'Fuel pumps', 'i'], [12, 16, 1, H.worship('small'), 'c']]);
      H.fill(-300, 190, 300, 214, '#d6cfbf'); H.lane(-300, 202, 300, 202); H.bAt(-280, 150, -240, 180, 1, 'Hangar', 'i');
    },
  },
  // tied to a road (placed from the road network, not by region): rw is the road's half width
  truckstop: {
    label: 'Truck stop', res: false, rad: 160, minZ: 11.4, road: true,
    econ: 'fuel, food and rest for long-distance drivers', life: 'open 24 hours; showers, a diner and a hundred lorries parked overnight', workers: [15, 50],
    lay(H, p) {
      const o = p.rw + 8;
      H.lane(-110, o - 8, -80, o + 20); H.lane(120, o - 8, 90, o + 20);
      H.lot(-80, o + 20, 110, o + 140); H.bAt(-60, o + 4, -20, o + 18, 1, 'Fuel canopy & pumps', 'i'); H.bAt(0, o + 2, 50, o + 18, 1, `${H.word()} Diner & shop`, 's');
      H.bAt(60, o + 2, 90, o + 18, 2, 'Drivers’ rooms & showers', 't'); H.bAt(-100, o + 146, -60, o + 160, 1, 'Truck wash', 'i');
    },
  },
  border: {
    label: 'Border crossing', res: false, rad: 140, minZ: 11, road: true,
    econ: 'customs, passport control and vehicle inspection', life: 'queues of lorries at the weekend, a duty-free shop, the flags of both countries', workers: [20, 80],
    lay(H, p) {
      const o = p.rw + 6;
      H.fill(-24, -o + 1, 24, o - 1, '#e9e4da');
      for (const s2 of [-1, 1]) {
        H.bAt(-60, s2 > 0 ? o + 4 : -o - 26, -10, s2 > 0 ? o + 26 : -o - 4, 2, s2 > 0 ? `${p.cA} customs & passport control` : `${p.cB} customs & passport control`, 'c');
        H.lot(10, s2 > 0 ? o + 4 : -o - 60, 80, s2 > 0 ? o + 60 : -o - 4);
        H.round(-30, s2 * (o + 34), 1.6, s2 > 0 ? '#d0453b' : '#2f6fb0');
      }
      H.bAt(30, o + 64, 60, o + 80, 1, 'Duty-free shop', 's'); H.bAt(-100, -o - 40, -70, -o - 10, 1, 'Lorry inspection shed', 'i');
    },
  },
  fishing: { label: 'Fishing village & harbour', res: true, rad: 300, minZ: 9.8 },   // drawn by the countryside's own fishing-village layout
};
export const KIND_ICON = {
  quarry: ['#8b7355', '⛏'], mining: ['#6b5a45', '⚒'], monastery: ['#7a5fa0', '✝'], research: ['#2f7da0', '⚗'], military: ['#5a6b4a', '⚑'], ranger: ['#2f7d32', '⌂'],
  comms: ['#c0392b', '⊥'], industrial: ['#6f6a7a', '⚙'], logistics: ['#6f6a7a', '▦'], greenhouse: ['#4f9a6a', '▤'], water: ['#2f6fb0', '◍'], waste: ['#8b7355', '♻'],
  nomad: ['#a0743a', '◠'], oasis: ['#3f8f4a', '✱'], ski: ['#2a7de1', '❄'], truckstop: ['#2a7de1', '⛽'], border: ['#b03a2e', '⊟'],
};
