# How a Seed Atlas world is built

_As of 2026-12-23_

## The hierarchy

The real order is world → country → city → street cell → block → building → floor → room. **There is no continent level and no division, state or province level in the code.**

```mermaid
flowchart TD
  subgraph start["Made once, when the world is built"]
    World["World<br/>4,194 km square, all from one seed"]
    Country["Country (36)<br/>Borders, language for names, a capital"]
    City["City or town<br/>Population, radius, street plan, angle and spacing"]
    Terrain["Terrain and rivers<br/>Height, moisture, warmth; land and sea"]
    Countryside["Countryside<br/>Villages, farmland, forests, peaks"]
    Roads["Roads, railways, ferries<br/>Join cities, but belong to none of them"]
    Quarter["Quarter<br/>A zone laid over cells; guides block types"]
  end
  subgraph demand["Made only when something asks for it"]
    Cell["Street cell<br/>The land between four main streets, 430–730 m"]
    Block["Block<br/>Cut from the cell by a street engine; any shape"]
    Building["Building<br/>Footprint, height, use, plot boundary"]
    Floor["Floor<br/>Flats, shops or offices on one level"]
    Room["Room<br/>Walls, doors and furniture"]
    Tenants["Residents and tenants<br/>Households, businesses, addresses"]
  end
  World --> Country --> City --> Cell --> Block --> Building --> Floor --> Room
  World --> Terrain
  World --> Countryside
  World --> Roads
  City --> Quarter
  Building --> Tenants
```

- **Continent:** only a shape you can see. Land appears wherever the terrain formula gives a height above sea level, so continents have no name, border or record.
- **Country:** 36 starting points on a jittered 6 × 6 grid. Each spot on the map belongs to the nearest one, with wobbly borders. One country is enlarged on purpose, to about 2.6 million km² of land.
- **Division:** missing. A city belongs directly to a country.
- **Road:** two separate things. Roads between cities are world-level objects. Streets inside a city are the edges of its cells and blocks.

## Order of formation

Cities come before roads, and roads come before villages and railways. The steps below run once, in this order, when a world is created (`public/js/world/World.js`).

Terrain is not a step. Height, moisture and temperature are formulas that any step can ask about any point.

| # | Step | What it makes | What it needs first |
| --- | --- | --- | --- |
| 1 | Countries | Borders, languages, land area | Terrain |
| 2 | Rivers | Drainage from high ground to the sea | Terrain |
| 3 | Cities | Large cities, then city chains, then towns; each with quarters and a plan for public buildings | Terrain, rivers, countries |
| 4 | Sites | Airports, military bases, power plants, dams | Cities, terrain, rivers |
| 5 | Ports | Harbours and ferry terminals | Coastal cities, terrain |
| 6 | Roads | Motorways, regional and local roads, access roads to sites | Cities, sites, terrain |
| 7 | Farmland | Fields around each city and along its roads | Cities, roads, terrain, rivers |
| 8 | Nature | Named forests, peaks and other natural areas | Terrain, rivers, countries |
| 9 | Places | Villages, hamlets, coast and nature reserves | Roads, sites, nature, terrain, rivers |
| 10 | Village farms | Small fields beside each village | Places, land quality |
| 11 | Scenic roads | Winding roads where the normal network is empty | Cities, finished roads, terrain |
| 12 | Railways | Tracks, yards, tunnels | Cities and their station blocks, sites, terrain |
| 13 | Stops | Stations, village halts, train services | Railways, cities, villages |
| 14 | Ferries | Sea routes between coastal cities | Cities, ports, sea |
| 15 | Clear city layouts | Nothing new; early city layouts are thrown away | Railways |

Step 15 matters because blocks avoid railway tracks. Steps 6 and 12 need a few city layouts early, before the tracks exist, so those layouts must be made again.

## Inside a city

Streets come first and buildings last. Quarters and the public-building plan are made with the city; everything below them waits until the map, the 3D view or another step asks for it.

1. **Quarters.** Downtown, old town, waterfront, industry, housing and so on. They depend on population, terrain, water and the city's role, not on roads or railways.
2. **Public-building plan.** Station, city hall, schools and hospitals are each given a street cell, in a matching quarter where possible.
3. **Street cell.** The main streets form a net turned to the city's own angle. The city's street plan bends that net, or wraps it into rings and avenues.
4. **Blocks.** A street engine cuts each cell into blocks (next section). The quarter and the plan decide the block type; the country and city decide its style.
5. **Buildings.** Each block is filled with footprints, heights and uses.
6. **Plot boundaries.** Walls, fences and hedges are added after the buildings, in the country's style.
7. **Residents and tenants.** Households and businesses are assigned to finished buildings.
8. **Floors, then rooms.** Floor plans follow from the building's shape and use; furniture comes last.

## Street plans and engines

Two choices decide how a city looks from above: the **street plan** of the whole city, and the **engine** that lays out each neighbourhood.

The street plan is drawn by chance, with odds set by the country's own planning tradition and by the site (`shapeCity` in `public/js/world/parts/city-streets.js`):

| Street plan | Main streets | More likely where | Real example |
| --- | --- | --- | --- |
| Grid | Straight, wide | Flat land, spread-out countries | US city centres |
| Planned | Straight sectors, some turned 90° | Flat land, towns over 15,000 | Uttara, Dhaka |
| Organic | Narrow, wandering | Hills, wet land, small towns, rivers | Kawlar, Dhaka |
| Radial | Rings and avenues | Capitals and cities over 300,000; never under 25,000 | Paris |
| Garden | Long, gently curved | Spread-out countries | London suburbs |
| Suburban | Curved, round a small grid centre | Spread-out countries | North American suburbs |

The engines are in `public/js/world/streets/engines.js`. Each neighbourhood takes the one that suits its quarter, so an old town of lanes can stand beside a planned estate.

| Engine | What it makes |
| --- | --- |
| `lanes` | Crooked lanes, T-junctions, small uneven blocks, houses close together |
| `planned` | Long parallel streets with plots back to back |
| `crescents` | Loops, curved avenues and greens |
| `boulevards` | Diagonal avenues meeting in stars, wedge-shaped blocks, buildings wall to wall |
| `closes` | Curved collector streets with cul-de-sacs |
| rectangular grid | The original blocks (`city-blocks.js`) |

An engine makes polygons. Buildings need straight walls, so straight plot areas are cut from each polygon along its streets (`streets/plots.js`). Each plot area is an ordinary block with its own angle, which is why floor plans, fences and addresses work the same everywhere.

Every street starts at another street and either joins one at its far end or is properly closed. About half the cul-de-sacs in the suburbs have a turning circle, fewer in old lanes and dense centres (`turn` in `streets/engines.js`); the rest simply stop, square across. A street never ends at the line between two neighbours' plots. The ends are part of the block polygons (`inset` in `streets/geom.js`), so the map, the 3D view and the plots all follow the same shape.

## Dependencies

A change flows downwards: the higher the step, the more of the world it moves. An arrow means "is needed by".

```mermaid
flowchart TD
  Terrain --> Rivers
  Terrain --> Countries
  Terrain --> Cities["Cities and quarters"]
  Rivers --> Cities
  Countries --> Cities
  Cities --> Sites["Sites and ports"]
  Cities --> Layouts["Cells and blocks"]
  Cities --> Roads["Roads between cities"]
  Sites --> Roads
  Layouts --> Roads
  Layouts --> Railways
  Railways -->|then redone| Layouts
  Roads --> Farmland["Farmland, scenic roads"]
  Roads --> Villages
  Railways --> Stops["Train stops"]
  Villages --> Stops
```

The one loop is between railways and blocks. Railways need the station's block, and blocks then need the finished tracks.

| If you change | This also changes | This stays the same |
| --- | --- | --- |
| Terrain | Everything | Nothing you can rely on |
| Countries | City names, sprawl, building and fence styles, then all steps after cities | Terrain, rivers |
| City position or size | Roads, railways, sites, farmland, villages | Terrain, rivers, countries |
| Street cells or blocks | Buildings and rooms; also where roads enter a city and where its station stands | City position, size and quarters |
| Buildings | Plot boundaries, tenants, floors, rooms | Streets and blocks |
| Rooms or furniture | Nothing else | The rest of the world |

A new country or city setting must not use up extra random numbers from an existing sequence, or everything drawn after it shifts too. The golden tests catch this.

## What is not done yet

- **Roads between cities** do not follow a landscape style yet, such as prairie roads on straight north–south and east–west lines.
- **Villages** still use their own older layout and none of these engines.
- **River islands and scattered small lakes** are not generated.
- **Division level:** if wanted, it would fit between countries and cities. It could group existing cities into regions without moving any of them.
