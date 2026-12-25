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
  terrain  countries  rivers  cities  farmland  sites  roads  road-guard  scenic-roads  level-crossings  countryside
  railways  directions  transit  ports  discover  nature
  city-grid  city-quarters  city-blocks  city-buildings  interiors  city-people  boundaries  props
catalog/            building uses & facility types (buildings.js), land-cover classes (landcover.js),
                    settlement tiers & city quarters (settlements.js),
                    walls, fences, hedges, toppings & gates (boundaries.js),
                    small things and which of them belong together (props.js, scenes.js), camps, parties & herds (gatherings.js)
util/               hash & seeded random, noise, heaps, polyline geometry, spatial index
names.js            procedural languages and place names
config.js           world size and tuning constants
```

To add a feature, create `parts/<feature>.js` exporting a `class XxxMixin { ... }`, and add it to the list at the bottom of `World.js`. If a method name is defined twice, loading fails with an error saying so. If the feature generates data up front, call its `genXxx()` from the constructor, at the right point in the generation order.

### Settlements and city structure

`catalog/settlements.js` defines the hierarchy: **hamlet** (< 100), **village** (100+), **small town** (1k+), **town** (10k+), **city** (100k+), **metropolis** (1M+), **megacity** (10M+), and the **megalopolis**, a chain of big cities that have grown into one urban region. `parts/cities.js` places them in three passes:

1. **Primary cities**, one candidate per 32 km cell, sized by rank (Zipf), from a 12–26 million megacity down.
2. **Megalopolises**: big cities (250k+) whose edges are within ≈ 170–260 km are linked; a chain of 3+ with a metropolis and ≥ 6 million people becomes a named megalopolis, with commuter towns every 13–20 km along its corridors.
3. **Towns** on a 16 km grid in between (central-place spacing of ≈ 12–21 km). Each town's size comes from its surroundings: commuter towns near big cities, market towns on fertile plains, ports on the coast, small towns in the mountains.

Villages and hamlets come later, along the roads (`parts/countryside.js`).

A settlement's footprint comes from a realistic gross density: ≈ 1,500 people/km² in a town of 10,000, rising to ≈ 4,600 in a megacity, divided by the country's sprawl factor (0.8–1.3). Each city also has a role (port, industrial, agricultural, mountain, commuter, market, regional centre, capital). Residential blocks are capped at ≈ 125–150 m deep, so plots stay 30–60 m deep instead of leaving empty block interiors.

`parts/city-quarters.js` divides every city into **quarters**: downtown (or the town centre), old town, financial district, government quarter, cultural quarter, university quarter, medical district, entertainment district, commercial districts, industrial zones, the waterfront, the transport hub around the central station, then residential districts, suburbs and an agricultural fringe in named sectors. Rules place them: the old town and waterfront by the water, industry on the outskirts (and by the harbour in ports), government in capitals. A quarter decides what its blocks become (offices downtown, works in industry, houses in the suburbs) and pulls matching facilities (ministries, museums, the university, hospitals, depots). A city can be **scattered**: across a green belt it may have satellite towns, an industrial estate, a science park or commuter suburbs.

**Building forms.** A neighbourhood (a wobbly patch of ≈ 380 m) is built in one form, and a few blocks break the pattern. Houses can be detached, semi-detached pairs, terraces, villas, bungalows, cottages or mixed with small blocks of flats. Flats can be apartment rows, courtyard (perimeter) blocks, slab estates, towers in a park, garden courts or shophouses. Offices (the `offices` block type, common downtown, in the financial and commercial districts and by the station) can be business parks, office blocks or towers on a plaza. Each country has a favourite form and each city drifts from it (`cityTaste` in `parts/city-blocks.js`), so cities look different from each other. The 2D map also gives each neighbourhood a few roof and facade colours of its own (`bldTone` in `render/palette.js`).

### Roads and streets

How wide a road is, how many lanes it has and what divides them follows real design standards. `catalog/roads.js` holds six of them (North American, Central European, British, Japanese, East Asian, South Asian), taken from FHWA/AASHTO, the German RAA, the UK's CD 127, Japan's Road Structure Ordinance, China's CJJ 37, India's IRC:86 and Bangladesh's LGED standard. Every country builds by one of them, so lane widths, dividers, parking lanes and the colour of centre lines change at the border.

| Road | Lanes | Divider | Paved width |
|---|---|---|---|
| Motorway | 2 × 2 to 2 × 6, each 3.5–3.75 m | grass, hedge or barrier, 2–11 m | 23–57 m |
| Dual carriageway | 2 × 2 or 2 × 3 | crash barrier, 1.5 m | 17–25 m |
| Overtaking-lane road, two-lane highway | 2 + 1, 1 + 1 | painted lines | 8–13.5 m |
| Country road | 1 + 1, each 2.75–3.25 m | dashed line | 6.5–8 m |
| Unpaved road | none marked, two cars can pass | none | 5.5 m |
| Avenue, boulevard | 2 × 2 or 2 × 3, some with bus lanes, cycle lanes or parking | raised and planted, 2.5–8 m | 18–34 m between the kerbs |
| Main, high and collector streets | 1 + 1 or 2 × 2, parking at the kerb | dashed or double line | 10–18 m |
| Residential street, industrial road | 1 + 1, parking on one or both sides | none or dashed | 7.5–13.5 m |
| Old-town lane, one-way street, close | 1 + 1, or one lane and parking | none | 5.5–6.5 m |
| Main road of an unplanned town | 1 + 1, some with parking on one side | dashed line | 6.5–9.5 m |

No road for cars is narrower than 5.5 m (`MIN_CAR`), so two cars can always pass. Traffic keeps to the right everywhere.

`parts/road-sections.js` gives every road its cross-section (`roadSection(road)`, `mainSection`, `sideSection`) and lays out the lines of a street cell (`streetRuns(city, cell)`). The map, the 3D view, parked cars, lamps, level crossings and information cards all ask there, so they always agree. `street3d/street-marks.js` paints the lanes, bays, zebras and arrows and builds the dividers; `render/layers/street-marks.js` draws the same on the map from zoom 15.5. `test/roads.test.mjs` checks every cross-section.

**Lanes follow traffic.** A road's traffic grows with both towns it joins: √(people in one × people in the other). Two big cities are joined by 8 to 12 lanes, middling ones by 6, and a road between small towns keeps its two (`countryRoad` in `catalog/roads.js`).

**Turning round.** A divider would trap you on the wrong side, so every divided road has places to turn round, announced by blue signs (`catalog/road-turns.js`, `parts/road-turns.js`). Dual carriageways have a gap in the divider about every 1.5 km, with a widened edge opposite so that a car can finish its turn. Motorways have a turnaround about every 5 km: slip roads climb to a small roundabout on each side, joined by a bridge over the lanes. They need level open ground, so the distance grows in hills, by the sea and near towns. The map marks them from zoom 13, and the card of a road says how far the nearest one is. `street3d/turnarounds.js` builds the ramps and bridges.

**Markets and car parks** that fill a whole block are rare: most towns have a square in the middle and no market. Whether a town has one depends on its country, its role and its quarters (`blockShare` in `parts/city-blocks.js`).

### What happens on the roads

`catalog/road-events.js` lists 56 kinds of events in 107 variants, in nine-column text rows: road works, dug-up streets, bridge repairs, police and army checks, weigh stations, toll plazas and toll bars, crashes, breakdowns, fallen trees, landslides, floods, snowdrifts, potholes, animals, markets, races, weddings, extra-wide loads, speed cameras and more. Each kind has a rate per 1,000 km for each class of road (motorway, highway, country road, unpaved road, main street, side street) and the conditions it needs (climate, slope, a river, forest, a town nearby, a rich or strict country).

- **Rarity.** Long-lasting things (works, cameras, speed bumps) are as common as published figures suggest. Things that last minutes (breakdowns, crashes) are shown about ten times as often as at one moment in life, or nobody would ever meet one. Sinkholes, film sets and elephants stay a real find. The info card says how rare a thing is.
- **Layout.** `layEvent` closes a lane, half the road or all of it, puts out the taper of cones (its length follows the speed), signs, vehicles and people, and works out how much room is left for traffic.
- **Placement.** `parts/road-events.js` cuts every country road into pieces of 1 km and takes every street of a town as one piece. A piece has at most one event, drawn from its own hash. Events keep away from junctions, tunnels, railways and settlements, and parked cars keep out of events. No road changes, so the network cache stays valid.
- **Drawing.** `render/layers/road-events.js` (map, from zoom 15), icons and names in `app/labels.js` (from zoom 12.2 between towns, 14 in towns), and the 3D view, where vehicles and flat things lean with the road. Motorway toll plazas have their widened apron, booths, barriers and queues.

### Lights, police and signs at crossings

`catalog/traffic-control.js` holds the rules, `parts/traffic-control.js` works out each crossing. A crossing of two main roads has one of: working lights, lights with an officer beside them, lights that are dark or flash amber, an officer at dark lights, an officer alone, an all-way stop, stop or give-way signs on the smaller road, or nothing.

- **Who gets lights** depends on the traffic of both roads (their lanes), the number of arms, the size of the town and whether it is an unplanned old one. Small towns have none; most crossings of wide roads in big cities have them.
- **Whether they work** depends on how much money the country has for its roads (`roadCare`). Poor countries have more dark lights and more traffic police, standing in the middle, some on a stand or under a parasol.
- **How they look** follows the country's road standard: on arms over the far side (North America), on the near side (Central Europe), lying on arms (Japan, East Asia), on posts at both sides (Britain), on striped posts (South Asia).
- **Everything agrees:** up to four street cells share a crossing and find the same answer; crossing roads never show green together; people on foot have green where cars have red. Stop lines are painted only where drivers must stop, dashes where they give way.
- **Side streets** get a stop or give-way sign, or nothing, by the habits of the country; a few busy ones in big cities have lights.
- **Where to see it:** props and marks in 3D, icons on the map from zoom 15.6 (click any crossing for its card). The lights are still: each crossing shows one moment.

### Towns on slopes

A street cell whose ground rises more than 9 % is laid out the way real hill towns are (`world/parts/hillside.js`, the `terraces` engine in `world/streets/engines.js`, `street3d/hillside.js`):

- **The site:** a town that would stand on ground steeper than 32 % on average moves to the nearest buildable slope, at most 4 km away. In small hill towns the main roads run at 45° to the slope, so they climb less.
- **Streets** follow the contours and are nearly level. **Public stairways** with handrails join them, straight up the slope.
- **Plots** are level terraces behind retaining walls. A floor is never below the ground, steps lead up to the front door, and the lower storeys show on the downhill side.
- **Too steep:** blocks steeper than 62 % stay green, and there are no street cells above 38 % outside the middle of a town. Car parks, stadiums and works are not put on steep blocks unless they are planned there.

**Level streets and ways for cars.** In the 3D view a street has one height from side to side, that of the ground under its middle line (`street3d/street-levels.js`): it is cut into the slope on its upper side and stands on a fill on its lower side. The terrain under steep street cells is sunk out of sight, except beside shores, rivers, railways and country roads. A car cannot climb a terrace, so `world/parts/parking.js` works out the ground cars need. Marked bays and fuel stations lie on a shelf at street level, driveways climb gently from their gate, and a car park keeps a lane to the street or is left out. No way for cars leads to a stairway, and fuel stations, showrooms and charging stations are only built where the ground is gentle enough.

### Scenic roads

`parts/scenic-roads.js` adds winding alternative roads for racing and exploring. They run between neighbouring towns 14–50 km apart, where the country is hilly, on the coast or empty. They sit on top of the finished network and never change an existing road. There are about 550 per world, numbered S1, S2 and so on.

- **Four kinds:** mountain passes (over the high ground), coast roads (along the shore), hill roads and country roads.
- **Shape:** a smooth base line through chosen waypoints, with sweepers, S-bends, kinks and chicanes laid across it. Twisty sections alternate with calmer straights.
- **Hairpins:** where the climb is steeper than about 7 %, the road climbs a geometric ladder of hairpins: straight legs joined by 18 m turns, at most 48 on one road.
- **Fold guard:** no twists on the hairpin ladders, points where the line turns back are dropped, small loops are cut, and every bend is smoothed. Across both test worlds there are no self-crossings.
- **Map and card:** the map gives scenic roads a green edge. The road card shows corners per km, hairpins, total climb, highest point and a difficulty (Easy, Medium, Hard or Expert). *Discover* lists the twistiest one of each kind.
- **Directions:** treat them as slower than an ordinary local road.

### Level crossings

`parts/level-crossings.js` decides how each road meets each railway.

- **Bridges:** motorways and regional roads always bridge the railway, as do all roads crossing a high-speed line, and so do the main streets of towns with 50,000 or more people.
- **Level crossings:** everything else crosses on the level, with signal posts.

| Where | Kind | What is there |
|---|---|---|
| Local roads, scenic roads | full barriers or automatic half barriers | 2 or 4 signal posts with St Andrew's crosses and twin flashing red lights; red-and-white barrier arms |
| Unpaved tracks | open crossing or gated farm crossing | St Andrew's crosses, with or without lights, or gates |
| Footpaths | footpath crossing | kissing gates, “Stop – look – listen” signs, small warning lights |
| Main streets of towns under 50,000 | full barriers | 4 posts, 4 arms |

They're found lazily, 16 km tile by tile, from the finished roads and railways, and they change nothing else in the world. There are none in station throats, on water, or where either line is in a tunnel.

- **2D map:** shows the road surface carried across the track, the rails, the posts and the barrier arms (from zoom 14), and a small red sign further out.
- **3D street view:** builds the crossing deck, the posts and lights, and raised barrier arms.
- **Click a crossing:** the card shows the protection, the warning time and the trains a day.

### The hinterland (between the towns)

`world/parts/hinterland.js` fills the country between the cities and the roadside villages. Data lives in `world/catalog/hinterland.js`.

- **Regions.** The land is split into jittered 48 km regions. Each region's identity comes from sampling its terrain, its land cover and the nearest city:
  - farming country, grazing country, forest, mountain country, mining district, industrial belt, desert, tropical lowlands, wetlands, coastal strip, wilderness, or ice and rock.
  - Each region gets a name such as *Yordra Fields* or *Versto Fells*, labelled on the map at z 7.6–10.4.
  - The identity sets how dense the settlement is and the mix of kinds.
- **Settlements.** Every 3 km cell holds at most one settlement. Its kind is drawn from the region's mix, among the kinds the ground allows (temperature, rain, elevation, relief, river, roads, distance to a city, nature reserve).
  - **Inhabited places:** hamlet, farming village, market village, commuter village, forest village, river village, mountain village, ski village, desert oasis, herders' camp, mining settlement, fishing hamlet, frontier settlement.
  - **Facilities and outposts:** quarry, monastery (matching the country's faith), research station, military outpost, ranger station, transmitter, industrial estate, logistics park, glasshouses, plantation estate, waterworks, recycling centre.
  - **On the main roads:** truck stops, and border crossings where a road leaves the country.
- **What each settlement has:** buildings laid out to suit its kind, a population or workforce, an economy and a line on daily life (shown on its card), a founding year, and a gravel access track. The track runs to the nearest road, a village, or a neighbouring settlement that is nearer a road.
- **Cost.** Everything is computed lazily, cell by cell, and cached, so world generation time is unchanged.
- **Effect.** On `atlas`, the share of land more than 5 km from anything fell from 68 % to 20 %. Most of what is still empty is ice, bare rock and deep desert.
- **Lookups.** `placesInRect` returns hinterland places once the world is built. The original set is available as `basePlacesInRect`.

### Plot boundaries (walls, fences, gates)

Every plot (a house lot, a factory compound, a school, a park, a farmyard) can have a boundary. `catalog/boundaries.js` lists them:

- **Patterns.** 65 surface patterns, from brick and flint to chain-link, razor wire, bamboo and hedges.
- **Variants.** About 90 variants in 10 families: masonry, composite (a low wall with railings or rods on top), metal, timber, bamboo and reed, hedges, wire, rope and markers, modern, temporary.
- **Toppings.** Coping, spikes, a grill extension, barbed or razor wire, glass shards, an electric fence, trellis.
- **Gates.** 23 gate types and 17 leaf materials.

Each variant carries colour palettes, height ranges, a climate range, cost and security levels, and a weight for each plot class.

`parts/boundaries.js` makes the choice through a chain of child seeds:

1. **Country culture**, from the world seed and tilted by climate: how many plots are walled, how high and how secure they are, and a taste for each tradition.
2. **City drift** of those tastes.
3. **Estate**: one developer's style for a row of plots, which most plots keep.
4. **Plot**: `hash3(block seed, plot index)` picks the rest. That covers whether there is a boundary at all, the variant, height, colours, toppings, and the gates the plot needs. A car gate is only added where there is room for a driveway.

A plot therefore always gets the same boundary, whatever order things are generated in. Shared lines between neighbours are built once, by the plot with the stronger boundary. Pieces that would cut through a building are left out. `boundaryMap()` places the geometry so it follows the buildings inside a block and the curved kerb along streets.

The 3D view draws the patterns procedurally in the shader (kind 5). Gaps are cut out, and thin wire fades with distance.

### Stadiums

Nine kinds of stadium, so that anyone can see which one it is: football, athletics, cricket, rugby, gridiron, baseball, tennis, hockey and speedway. `catalog/stadiums.js` holds the data: the field with its markings, the things on it (goals, posts, wickets, dugouts, nets), the shapes the stands can have, colours and names. `parts/stadiums.js` lays out the block: `layoutStadium(B, {seed, pop, kind})` is pure and gives a plan with the ring of stand sections, the ways in, seats, roof, ring road, avenue, car parks, training grounds and buildings (main building, ticket offices, club shop, training centre, stores, garages). `world.stadiumPlan(city, block)` is the plan of a block in the world. Which sports a city has depends on its country and size.

There are three ways in: lettered gates for the public, the players' tunnel, and in about half of the stadiums a vehicle entrance 6 m wide or more, from the ring road onto the field. In the 3D view you can walk or drive through them, and climb the lower rows.

The map draws the plan in `render/layers/stadium.js`, the 3D view in `street3d/stadiums.js`, with block letters from `street3d/glyphs.js`. `test/stadiums.test.mjs` lays out every kind on small to large plots, checks that nothing overlaps, and goes in through every entrance with the collision rules of the viewer.

### Vehicles, fuel stations, showrooms and charging stations

No car, charger or pump stands on its own. `catalog/vehicles.js` lists rows of marked bays (charging bays, parking, taxi rank, police, ambulance and loading bays, a paved place in front of a house) and which plots may have them; `parts/vehicles.js` puts a row beside a drive, along an open plot edge that a car can reach from the street, or into a car park. The same file holds the plans of three places with a layout of their own:

- **Fuel station**: pump islands under a canopy, shop, charging bays, car wash, air and vacuum, a way in and a way out. Every town above about 1,500 people has one, and so has every service area on the main roads.
- **Car showroom**: new cars at the street, showroom hall, workshop and used cars behind.
- **EV charging station**: rapid chargers under a solar roof, with a lounge.

Each belongs to a chain, and its canopy, pumps, chargers and boards wear the colours of that chain. `street3d/autos.js` draws them, with block letters for the name, the kind and the prices, and puts name boards on other facilities too. `test/vehicles.test.mjs` lays out every kind on plots of many sizes and checks that nothing overlaps.

### Props (gardens, streets, yards, parks)

Everything small that stands around: benches, bins, sheds, barbecues, playgrounds, parked cars, street trees, market stalls, pallets, graves, tractors, boulders. The 2D map does not draw them, only the 3D view does.

- **`catalog/props.js`** is the list: 726 items in 26 categories, people and animals included. Each is one line of text with a name, how it stands (in the open, against an edge, against a wall, growing wild, or afloat), up to three palettes, and its parts. Parts are boxes, cylinders, cones, blobs, gables, wheels and bars in real metres, so any engine can build them. A `+|name|parts` line below an item gives it another shape. Items times shapes and colours make about 9,650 variations.
- **`catalog/scenes.js`** says what belongs together. A scene is a short list of items with chances: a cottage front, a vegetable garden, a scrapyard, a skate corner, a churchyard. Tables link scenes to block types, special buildings (`EXTRAS`), streets, settlements and land cover, and `CLIMATE` limits what grows where.
- **`catalog/formations.js`** says how each kind of thing stands: hedges and barriers end to end along a real edge, bollards and street trees in an even line, benches in a row facing the open ground with a bin at the end, café tables, pallets and graves in rows and files, seats in a ring round a fire, a pair of urns at the front door, the letterbox at the gate, a fountain in the middle, shrubs in drifts. It also says what comes in one look: a row, a household or a firm has one variant of a thing, while cars, bicycles, people and animals are all different. `test/formations.test.mjs` checks it for every scene.
- **`catalog/gatherings.js`** holds 92 small scenes with a plan, for the country outside the cities: a camp round its fire, a beach party, a wedding, a picnic stop, a dig, a herd at a water hole. A line gives the ground it wants (shore, river, road or a land cover), the climate, and a place for every item: in the middle, in a ring, scattered, or at an exact spot.
- **`parts/props.js`** decides where things stand. Country and city each like some scenes and items more than others; wealth and climate tilt the choice, so two cities do not furnish their gardens alike. Nothing is placed in a building, on a driveway, a path to a door, a river or a railway.

| Method | Gives the props of |
|---|---|
| `blockProps(city, block)` | the plots of one city block |
| `streetProps(city, cell)` | pavements (`pave`), carriageways with parked cars (`road`) and leftover ground (`verge`) of one street cell |
| `placeProps(place)`, `farmProps(farm)` | a settlement, a farmyard |
| `countryProps(i, j)` | a 512 m cell of open country, its shore, shallow water and roadsides |
| `gatherings(i, j)` | the gatherings of that cell: `[x, y, radius, name, key]` |

A prop is `[id, x, y, ux, uy, scale, hash]`: the item `PROP_LIST[id]` at world `(x, y)`, its width along `(ux, uy)`, its front towards `(-uy, ux)`. `propVariant(item, hash)` returns its id, shape, colours and name.

**Variant ids.** Every prop has a variant number from 0 to 999, and its id is the item and that number: `bench-417`. The number alone decides shape and colours, so the same id always looks the same. Two different ids may look alike for now, and can differ once the item gets more shapes or colours. The id of a placed prop never changes when that happens, only its look. Point at a prop in the 3D view to see its id.

To add an item, add a line to `props.js` and name it in a scene or a gathering. To give an item a new look, add a `+` line under it. `test/props.test.mjs` checks all three files in under a second.

### app/

`context.js` is the shared base: canvas, view, tile cache, zoom levels, constants. It imports no other UI module, so every module can use it while loading. `state.js` holds the UI state that several modules write (animation targets, hover, selection). `main.js` is the entry point. It loads every UI module and boots the map.

### street3d/

`chunk-builder.js` turns world data into plain vertex arrays (`gl/mesh-builder.js`) and does not touch WebGL. `viewer.js` does the WebGL work: streaming chunks around the camera, controls and the HUD. `props.js` builds the small things in tiles of 64 m around the camera: everything within 160 m, only big items up to 430 m. Their names float above the nearest ones (**Labels** button or `L`), and gatherings are named from 450 m away and dotted on the minimap. A port to a game engine would reuse the generator and the chunk-builder logic and replace the viewer.

## Determinism and the golden tests

Worlds must be identical for the same seed: same code, same world. `test/golden.json` stores fingerprints (hashes) of two complete worlds: terrain, countries, cities, roads, railways, buildings, interiors, routes, and so on. It also stores a fingerprint of about 12,000 floor-plan values. `npm test` (about 6–10 min) fails if any of them change. It also checks the props catalogue.

- **An unintended change** is a bug. Find it before committing.
- **An intended change** (a new feature, a tweak): run `npm run golden:update` and commit the new `golden.json` with the change. If road or rail generation changed, also bump `World.NETV` in `world/World.js`, so that road networks cached in visitors' browsers (IndexedDB) are rebuilt.

Never use `Math.random()` or the current time in `world/` or `plan/`. Use `rng(seed)` and `hash3(...)` from `world/util/hash.js`.
