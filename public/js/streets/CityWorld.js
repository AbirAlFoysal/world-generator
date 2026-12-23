// The real world generator without the network between the cities (roads, railways, villages, sites): the city layouts are
// all this prototype compares, and those steps take most of the ≈ 30 s a full world needs.
import { World } from '../world/index.js';

export class CityWorld extends World {
  genSites() { this.sites = this.sites || []; }
  genPorts() {} genRoads() {} genFarm() {} genNature() {} genPlaces() {} genVillageFarms() {} genScenicRoads() {}
  indexRoads() {} indexPlaces() {} genRails() {} genStops() {} genFerries() {}
  yardsInRect() { return []; }
}
