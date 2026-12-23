// Tenant documents 01-04: the ground, the water, the countries, wild nature.
import { CL, CL_NAME, TIERS } from '../../public/js/world/index.js';
import { gallery, h3, ol, p, pic, table, ul } from './lib.mjs';

const land = [
  [CL.WATER, 'elevation at or below 0', 'sea, lakes'],
  [CL.SNOW, 'elevation above 0.72, or temperature below −0.1', 'peaks and the polar north'],
  [CL.ROCK, 'elevation above 0.5 (2,600 m)', 'high mountains'],
  [CL.DESERT, 'temperature above 0.55 and moisture below −0.06 (or temperature above 0.72 on any dry ground)', 'hot and dry; dunes in 3D'],
  [CL.SAVANNA, 'hot and only slightly dry, or temperature above 0.6 with moisture below 0.1', 'grass with acacias'],
  [CL.MARSH, 'elevation below 0.05, moisture above 0.16, temperature above 0.12, little forest and no farming', 'low wet ground'],
  [CL.TAIGA, 'forest where temperature is below 0.26', 'spruce, fir, pine, birch'],
  [CL.JUNGLE, 'forest where temperature is above 0.6 and moisture above 0.02', 'tall rainforest, palms'],
  [CL.FOREST, 'any other forest: forest value above 0.16', 'oak, maple, birch and others'],
  [CL.TUNDRA, 'no forest and temperature below 0.1', 'cold open ground'],
  [CL.FARM, 'farming value above 0.1 (0.55 in hot dry land: irrigated)', 'fields and farmsteads'],
  [CL.GRASS, 'everything that is left', 'meadow and steppe'],
];
export default [
  {
    no: '01', id: 'terrain-and-climate', title: 'Terrain, climate and land cover', lead: 'The ground everything else stands on: how high it is, how warm and how wet, and which of the twelve kinds of land that makes it.',
    hero: pic('whole', 'world', 110),
    needs: [['Seed', 'the text you type is turned into one number; every noise field starts from it'], ['Nothing else', 'terrain is the first layer and can be asked for at any point without generating the rest'], ['Farmland', 'the farming value is only known once the towns are placed, so land cover is final after that step']],
    feeds: [['Rivers', 'run down the elevation'], ['Countries and cities', 'size, coast, hills, climate'], ['Roads and railways', 'gradients, tunnels, bridges'], ['Forests, animals and props', 'what grows and lives where'], ['Walls and fences', 'materials that suit the climate']],
    forms: ol([
      '<b>Elevation</b> is layered noise whose coordinates are first bent by other noise, so coastlines and ranges look eroded instead of round. It is scaled by 1.25 and raised by 0.09.',
      'The edge of the map is pushed down, starting a little over half way out, so the world is always surrounded by sea.',
      'A ridge noise, cubed, adds mountain chains. Where a separate noise is above 0.4 and the land is lower than 0.4, a small lake is pressed into it.',
      '<b>Height in metres</b> is elevation × 5,200. Zero is sea level.',
      '<b>Temperature</b> is cold in the north and hot in the south, varied by noise, and falls with height: −1.6 × (elevation − 0.12).',
      '<b>Moisture</b> is its own noise field; positive is wet, negative is dry.',
      '<b>Land cover</b> is then read from a list of tests, in the order of the table below. The first test that holds wins.',
    ]) + p('The world is a square 4,194 km wide. The same seed always gives the same ground, and any single point can be calculated without its neighbours.'),
    variants: table(['Land', ['On the map', 47], ['In 3D', 47], 'Rule (tested in this order)'], land.map(([c, rule, look]) => [`<b>${CL_NAME[c]}</b><br>${look}`, pic('land', 'land_map_' + c), pic('land', 'land_3d_' + c, 44, false), rule])),
    choice: ul(['Land cover has no random draw of its own. It follows entirely from elevation, temperature, moisture, the forest noise and the farmland around towns.', 'Forest gives way to farmland where the farming value is more than 0.25 above the forest value.', 'Changing a threshold moves the border of that land everywhere in every world, so it also changes the golden tests.']),
    files: [['world/parts/terrain.js', 'elevation, temperature, moisture, classification'], ['world/util/noise.js', 'the noise itself'], ['world/catalog/landcover.js', 'names and numbers of the classes']],
  },
  {
    no: '02', id: 'rivers-lakes-and-coast', title: 'Rivers, lakes and coast', lead: 'Rivers are found by letting rain run downhill over the whole world, then drawn as winding lines that widen towards the sea.',
    needs: [['Terrain', 'the slope the water follows'], ['Moisture', 'how much rain each square gives (weight 0.25 to 2)']],
    feeds: [['Cities', 'a river raises the chance of a town and gives it a waterfront quarter'], ['Roads and railways', 'must bridge it'], ['Dams, fish farms, river settlements', 'need running water nearby'], ['Gatherings', 'anglers, swimmers, campers on the bank']],
    forms: ol([
      'The world is laid out in squares of 16 km. Starting from the sea, every square is joined to the neighbour its water would leave through, so no river can end in a hollow.',
      'Each square passes on its own rain and everything it received. A river starts where the sum reaches 7 squares.',
      'Width follows the drained area: 2.6 × area<sup>0.6</sup> metres, never below 3 m or above 1,400 m.',
      'The longest river is drawn first; the others end where they meet it.',
      'On flat land the line is bent into meanders about 11 river widths long. In the mountains it stays nearly straight.',
      'The last 6 km before the sea widen up to 3.2 times: an estuary.',
      'A river is named when it runs through at least 5 squares.',
    ]) + p('Lakes are not part of the river system. They come from the terrain, wherever a low basin was pressed below sea level inland.'),
    variants: table(['Kind', ['On the map', 47], ['In 3D', 47], 'Rule'], [
      ['<b>Stream</b>', pic('rivers', 'river_stream'), pic('rivers', 'river3d_stream', 44, false), 'less than 12 m wide at its widest'],
      ['<b>River</b>', pic('rivers', 'river_river'), pic('rivers', 'river3d_river', 44, false), '12 m or wider'],
      ['<b>Estuary</b>', pic('rivers', 'river_estuary'), '', 'the last 6 km of any river that reaches the sea'],
      ['<b>Delta</b>', pic('rivers', 'river_delta'), '', 'mouth at least 55 m wide on a low coast: two side arms leave the river about 12 km upstream'],
      ['<b>Lake</b>', pic('rivers', 'river_lake'), '', 'inland ground below 0; made by the terrain'],
    ]),
    choice: ul(['The kind follows from the width and from the shape of the coast. Nothing is drawn at random except the phase of the bends and the name.', 'Two rivers with the same drained area have the same width, wherever they are.']),
    files: [['world/parts/rivers.js', 'drainage, widths, meanders, deltas'], ['render/layers/rivers.js', 'drawing on the map']],
  },
  {
    no: '03', id: 'countries', title: 'Countries, languages and national taste', lead: 'Each of the 36 countries has a border, a language for its names, and lasting preferences that make its towns, homes and fences look like they belong together.',
    hero: pic('whole', 'countries', 110),
    needs: [['Seed', 'position of the 36 capitals-to-be'], ['Terrain', 'only land counts towards the area'], ['Cities', 'the largest city of a country becomes its capital']],
    feeds: [['Names', 'every place, street, shop and person’s surname'], ['City form', 'planning tradition'], ['Homes', 'favourite building forms'], ['Boundaries', 'materials, height, gates'], ['Worship', 'church, mosque, temple or shrine'], ['Border crossings', 'where a road changes country']],
    forms: ol([
      '36 seed points are placed on a 6 × 6 grid, each moved at random inside its square.',
      'Every point of the world belongs to the nearest seed. The distance is disturbed by up to 90 km, which makes borders wander.',
      'One country is made a giant: its head start is increased step by step until it covers about 2.6 million km².',
      'Each country draws a language: 14 syllables out of about 92, four endings for towns and one ending for the country itself, out of 12.',
      'The largest city becomes the capital and receives the parliament, the ministries and the embassies.',
    ]),
    variants: p('A country is not one of a list. It is a combination of independent traits, so no two are alike:') + table(['Trait', 'Range', 'What it changes'], [
      ['Language', '14 of about 92 syllables, 4 town endings, 1 of 12 country endings', 'all names'],
      ['Sprawl', '0.8 (compact) to 1.3 (spread out)', 'area of its cities, share of suburban and garden forms'],
      ['Planning tradition', 'a weight for each of the 6 city forms, one of them × 3.5', 'street pattern of its cities (document 05)'],
      ['Building taste', 'a weight for each form of block, one national favourite × 3', 'terraces here, villas there (document 08)'],
      ['Faith', 'church, mosque, temple, church, shrine, temple, mosque: by country number, in sevens', 'places of worship in the countryside'],
      ['Boundary culture', '16 materials with their own weight, plus how often plots are enclosed, how high, how guarded, and how alike neighbours are (0.3 to 0.9)', 'walls, fences, hedges and gates (document 12)'],
      ['Prop taste', 'every scene and item is up to a few times more or less common', 'what stands in gardens and streets (document 20)'],
    ]),
    choice: ul(['All traits are drawn from the country number and the seed, so they never change with zoom or with the order in which places are visited.', 'A city adds its own drift to the national taste. That is why towns of one country are related but not identical.', 'Climate can overrule taste: a country that loves cactus hedges still has none in the north.']),
    files: [['world/parts/countries.js', 'borders, languages, capitals'], ['world/parts/city-streets.js', 'planTradition'], ['world/parts/city-blocks.js', 'cityTaste'], ['world/parts/boundaries.js', 'boundaryCulture'], ['world/util/names.js', 'names from syllables']],
  },
  {
    no: '04', id: 'natural-landmarks-and-reserves', title: 'Natural landmarks, reserves and mountain paths', lead: 'Named mountains and landscapes, protected reserves with their animals and buildings, and the trails that lead up to the summits.',
    needs: [['Terrain and land cover', 'which landscape, and where the peaks are'], ['Cities and sites', 'reserves keep clear of them'], ['Villages', 'a trail starts at the nearest one']],
    feeds: [['Roads', 'access roads, tracks and trails'], ['Places', 'visitor centres, lodges, camps, viewpoints, huts'], ['Labels', 'names on the map']],
    forms: h3('Named landscapes') + ul(['The world is divided into 56 × 56 squares, and 60 % of them look for something to name.', 'Elevation above 0.5 becomes a peak, “Mount …”, with its height. Above 0.34 it is named as hills. Otherwise the land cover gives the ending: pinewoods, desert, marshes and so on.', '40 % of deserts are called “Great”.'])
      + h3('Reserves') + ul(['18 × 18 squares, 60 % of them try. The centre must lie between 0.01 and 0.5 in elevation, on natural land, with hardly any farming, and clear of every town and site by its own radius plus 2 km.', 'The radius is 6 to 15 km. Four or five animals are drawn from the list of its landscape.', 'A visitor centre stands at 82 % of the radius on the side of the nearest city and gets a local road. A lodge, a campsite, a viewpoint (the highest of 7 tries) and, in forests, a fire lookout are joined to it by tracks.'])
      + h3('Mountains') + ul(['A hut stands 2.5 km from each peak, at the lowest of 8 directions. A trail runs to it from the nearest village within 30 km, or a city within 25 km, and on to the summit.', 'Where a road had to cross a range and no tunnel was possible, the highest point is named as a pass.']),
    variants: h3('The eight kinds of reserve') + table(['Land', ['Example', 47], 'Names', 'Animals it draws from'], [
      [CL.FOREST, 'National Park, Nature Reserve, Forest Reserve', 'red deer, wild boar, wolf, lynx, brown bear, fox, owls, woodpeckers'], [CL.TAIGA, 'National Park, Wilderness Area', 'moose, reindeer, wolf, brown bear, wolverine, lynx, capercaillie'],
      [CL.JUNGLE, 'Rainforest Reserve, National Park', 'tiger, orangutan, tapir, hornbills, gibbons, king cobra, elephants'], [CL.SAVANNA, 'Game Reserve, Wildlife Reserve, National Park', 'elephant, lion, giraffe, zebra, wildebeest, cheetah, rhino, hyena'],
      [CL.GRASS, 'Wildlife Reserve, Nature Reserve', 'bison, wild horses, deer, hares, eagles, foxes, cranes'], [CL.MARSH, 'Wetland Sanctuary, Bird Sanctuary', 'flamingos, herons, otters, crocodiles, storks, pelicans, frogs'],
      [CL.TUNDRA, 'Wilderness Area, National Park', 'reindeer, arctic fox, musk ox, snowy owl, lemmings, ptarmigan'], [CL.DESERT, 'Desert Reserve', 'oryx, fennec fox, camels, gazelles, scorpions, falcons'],
    ].map(([c, n, a]) => [`<b>${CL_NAME[c]}</b>`, pic('country', 'reserve_' + c), n, a])) + h3('What stands in them') + gallery('country', [['place_visitor', 'Visitor centre'], ['place_lodge', 'Lodge'], ['place_camp', 'Campsite'], ['place_viewpoint', 'Viewpoint'], ['place_lookout', 'Fire lookout'], ['place_hut', 'Mountain hut'], ['place_pass', 'Pass']], 43),
    choice: ul(['The land cover at the centre decides the kind of reserve; name ending and animals are drawn from the list of that kind.', 'A lodge in the savanna is called a Safari Lodge. Fire lookouts exist only in the three forest types.', 'Rock, snow, farmland and water have no reserves.']),
    files: [['world/parts/nature.js', 'named landscapes and peaks'], ['world/parts/countryside.js', 'reserves (part 3), mountains (part 4), passes (part 6)']],
  },
];
