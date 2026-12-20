# Seed Atlas

A whole procedural world from one seed: a 2D slippy map from continents down to furnished floor plans, and a 3D street view you can walk, fly or drive through.

```
make run         # http://localhost:5000   (no dependencies, no build step; other port: make run PORT=8080)
make test        # golden tests: generated worlds and floor plans must not change unintentionally
make golden      # re-record the golden fingerprints after an intentional generation change
```

## Architecture

Native ES modules, served as they are. The layers depend only downwards:

```
app/  (map UI)      street3d/  (3D view)          workers/
   │                    │                            │
   ├── render/  (2D map tiles, canvas)               │
   ├── plan/    (floor plans, SVG)                   │
   └────────────────────┴────────────► world/  ◄─────┘   (generator: pure, no DOM)
```

| Folder | What it is | Runs in |
|---|---|---|
| `public/js/world/` | **The world generator.** Everything is a pure function of the seed. | page, worker, Node |
| `public/js/render/` | 2D map renderer: draws one 256 px tile per call, layer by layer. | page |
| `public/js/plan/` | Floor-plan generator: furnished plan of one storey, drawn as SVG. | page, Node |
| `public/js/street3d/` | 3D street view: WebGL viewer plus a chunk builder (world data to meshes). Loaded on first use. | page |
| `public/js/app/` | The map UI: view, input, labels, inspector, panels, directions, statistics. | page |
| `public/js/workers/` | Statistics worker (counts the whole world in the background). | worker |
| `test/` | Golden fingerprints of worlds and floor plans. | Node |

Each folder has an `index.js`. Import a folder through it, not through the files inside.

### world/

```
World.js            the World class: constructor (generation order), network cache; assembled from parts/
parts/              one file per feature, each a mixin of World methods (`this` is the world)
  terrain  countries  rivers  cities  farmland  sites  roads  road-guard  countryside
  railways  directions  transit  ports  discover  nature
  city-grid  city-blocks  city-buildings  interiors  city-people
catalog/            building uses & facility types (buildings.js), land-cover classes (landcover.js)
util/               hash & seeded random, noise, heaps, polyline geometry, spatial index
names.js            procedural languages and place names
config.js           world size and tuning constants
```

To add a feature, create `parts/<feature>.js` exporting a `class XxxMixin { ... }`, and add it to the list at the bottom of `World.js`. If a method name is defined twice, loading fails with an error saying so. If the feature generates data up front, call its `genXxx()` from the constructor, at the right point in the generation order.

### app/

`context.js` is the shared base: canvas, view, tile cache, zoom levels, constants. It imports no other UI module, so every module can use it while loading. `state.js` holds the UI state that several modules write (animation targets, hover, selection). `main.js` is the entry point. It loads every UI module and boots the map.

### street3d/

`chunk-builder.js` turns world data into plain vertex arrays (`gl/mesh-builder.js`) and does not touch WebGL. `viewer.js` does the WebGL work: streaming chunks around the camera, controls and the HUD. A port to a game engine would reuse the generator and the chunk-builder logic and replace the viewer.

## Determinism and the golden tests

Worlds must be identical for the same seed: same code, same world. `test/golden.json` stores fingerprints (hashes) of two complete worlds: terrain, countries, cities, roads, railways, buildings, interiors, routes, and so on. It also stores a fingerprint of about 12,000 floor-plan values. `npm test` (about 2–3 min) fails if any of them change.

- **An unintended change** is a bug. Find it before committing.
- **An intended change** (a new feature, a tweak): run `npm run golden:update` and commit the new `golden.json` with the change. If road or rail generation changed, also bump `World.NETV` in `world/World.js`, so that road networks cached in visitors' browsers (IndexedDB) are rebuilt.

Never use `Math.random()` or the current time in `world/` or `plan/`. Use `rng(seed)` and `hash3(...)` from `world/util/hash.js`.
