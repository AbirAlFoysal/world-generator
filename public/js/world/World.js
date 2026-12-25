// World — the seed-driven world generator.
// The class is assembled from feature mixins in ./parts (terrain, rivers, cities, roads, ...).
// Everything is a pure function of the seed: no DOM, runs in the page, in workers and in Node.

import { FG } from './config.js';
import { BoundariesMixin } from './parts/boundaries.js';
import { CitiesMixin } from './parts/cities.js';
import { CityBlocksMixin } from './parts/city-blocks.js';
import { CityBuildingsMixin } from './parts/city-buildings.js';
import { CityGridMixin } from './parts/city-grid.js';
import { CityPeopleMixin } from './parts/city-people.js';
import { CityQuartersMixin } from './parts/city-quarters.js';
import { CityStreetsMixin } from './parts/city-streets.js';
import { CountriesMixin } from './parts/countries.js';
import { CountrysideMixin } from './parts/countryside.js';
import { DirectionsMixin } from './parts/directions.js';
import { DiscoverMixin } from './parts/discover.js';
import { FarmlandMixin } from './parts/farmland.js';
import { HillsideMixin } from './parts/hillside.js';
import { InteriorsMixin } from './parts/interiors.js';
import { NatureMixin } from './parts/nature.js';
import { PortsMixin } from './parts/ports.js';
import { PropsMixin } from './parts/props.js';
import { RailwaysMixin } from './parts/railways.js';
import { RiversMixin } from './parts/rivers.js';
import { ParkingMixin } from './parts/parking.js';
import { RoadEventsMixin } from './parts/road-events.js';
import { RoadTurnsMixin } from './parts/road-turns.js';
import { TrafficControlMixin } from './parts/traffic-control.js';
import { RoadGuardMixin } from './parts/road-guard.js';
import { RoadSectionsMixin } from './parts/road-sections.js';
import { RoadsMixin } from './parts/roads.js';
import { ScenicRoadsMixin } from './parts/scenic-roads.js';
import { LevelCrossingsMixin } from './parts/level-crossings.js';
import { HinterlandMixin } from './parts/hinterland.js';
import { SitesMixin } from './parts/sites.js';
import { StadiumsMixin } from './parts/stadiums.js';
import { TerrainMixin } from './parts/terrain.js';
import { TransitMixin } from './parts/transit.js';
import { strHash } from './util/hash.js';

// ======================================================================
export class World {
  constructor(seedStr, opts) {
    this.seedStr = String(seedStr);
    // checked road & rail alignments from an earlier visit (same seed, same code), so the realism guard runs once
    this._net = opts && opts.net ? World.importNet(opts.net) : null;
    this._netOut = new Map();
    this.S = strHash(this.seedStr) % 1000000007;
    this.rails = []; this.railIndex = new Map();
    this.genCountries();
    this.genRivers();
    this.genCities();
    this.farm = new Uint8Array(FG * FG);
    this.genSites();
    this.genPorts();
    this.genRoads();
    this.genFarm();
    this.genNature();
    this.genPlaces();
    this.genVillageFarms();
    this.genScenicRoads();     // winding alternative roads for racing & exploring, on top of the finished network
    this.indexRoads();
    this.indexPlaces();
    this.genRails();
    this.genStops();
    this.genFerries();
    for (const c of this.cities) { c.cells = new Map(); }   // recompute layouts now rails exist
    this._hinterReady = true;  // the hinterland (parts/hinterland.js) is placed lazily from here on, around everything above
  }

  // network cache: one Float32Array of all points + an index, small enough for IndexedDB
  exportNet() {
    const keys = [], idx = [], parts = []; let off = 0;
    for (const [k, v] of this._netOut) { keys.push(k); if (v === null) idx.push(-1, 0, 0); else { idx.push(off, v.P.length, v.hp); parts.push(v.P); off += v.P.length; } }
    const data = new Float32Array(off); let o = 0; for (const P of parts) { data.set(P, o); o += P.length; }
    return { v: World.NETV, seed: this.seedStr, keys, idx: Int32Array.from(idx), data };
  }
  static importNet(N) {
    if (!N || N.v !== World.NETV) return null;
    const m = new Map();
    N.keys.forEach((k, i) => { const o = N.idx[i * 3]; m.set(k, o < 0 ? null : { P: N.data.subarray(o, o + N.idx[i * 3 + 1]), hp: N.idx[i * 3 + 2] }); });
    return m;
  }
}

World.NETV = 'net-12';      // bump whenever road / rail generation changes, so stale caches are ignored

// copy every feature's methods onto World.prototype (a method defined twice is a bug)
for (const M of [TerrainMixin, CountriesMixin, RiversMixin, CitiesMixin, FarmlandMixin, SitesMixin, RoadsMixin, RoadSectionsMixin, RoadEventsMixin, RoadTurnsMixin, TrafficControlMixin, ParkingMixin, RoadGuardMixin, ScenicRoadsMixin, LevelCrossingsMixin, HinterlandMixin, CountrysideMixin,
  RailwaysMixin, DirectionsMixin, TransitMixin, PortsMixin, DiscoverMixin, NatureMixin, CityGridMixin, HillsideMixin, CityQuartersMixin, CityStreetsMixin, CityBlocksMixin, CityBuildingsMixin, StadiumsMixin, InteriorsMixin, CityPeopleMixin, BoundariesMixin, PropsMixin]) {
  for (const k of Object.getOwnPropertyNames(M.prototype)) {
    if (k === 'constructor') continue;
    if (Object.prototype.hasOwnProperty.call(World.prototype, k)) throw new Error(`World.${k} is defined twice (${M.name})`);
    Object.defineProperty(World.prototype, k, Object.getOwnPropertyDescriptor(M.prototype, k));
  }
}
