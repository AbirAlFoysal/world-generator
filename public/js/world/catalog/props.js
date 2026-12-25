// Catalogue of everything small that stands around: garden, street, yard, park, market, farm and wild things.
// Pure data, no drawing: an item is a handful of geometric parts in real metres, so any engine can build it (see README, "Props").
//
// One item per line:   key|label|where|colour sets|parts
//   where    o open ground, e back against the edge of its plot, w back against a building wall;
//            n = natural: turned any way and 0.75-1.3 x its size (everything man-made keeps its real measures)
//   sets     up to three palettes; the parts paint with A, B, C. Every combination is a named variation ("Bench, teak, black iron")
//   parts    separated by ';'. x = along the item's width, z = towards its front, y = up, all from its middle on the ground
//     b x z w d y0 y1 M        box                          c x z r y0 y1 M [r1]     cylinder, or cone with top radius r1
//     s x y z r M [ry]         rounded blob (crowns, balls)  w x y z r t M [x]        wheel, t thick, axis across (or along x)
//     g x z w d y0 y1 M        gabled roof, ridge along x    l x y z x y z t M [w]    bar from point to point, t thick (round from 0.3 m up); with w a board that wide
//   M is A, B, C or a name in MATERIALS, or #rrggbb
//   where f = afloat: y = 0 is the surface of the water
//
// A line  +|name|parts  gives the item above another shape in the same colours ("Bench, teak & bronze, with armrests").
// Every prop carries a variant number 0-999, shown as its id ("bench-417"). The number alone decides shape and colours, so
// two props with one id always look alike, while two with different ids may look alike today and differ once a shape is added.

import { CONTROL_PROPS, SIGNAL_SHAPES } from './traffic-control.js';

export const MATERIALS = {
  wood: '#a07a4f', dwood: '#6b4a30', iron: '#2f3336', steel: '#9aa1a8', stone: '#b5afa3', dstone: '#8b867c', conc: '#bdb9b1', white: '#f1f0ec', black: '#1f2124', glass: '#9fc3d4',
  soil: '#6b4f37', water: '#4d93c9', leaf: '#4f8a3c', dleaf: '#356e2e', grass: '#79a852', straw: '#d2b45f', red: '#c23b2e', yellow: '#e3b32f', blue: '#2f69a8', green: '#3f8a4c', orange: '#e07b2c',
  rust: '#8a5236', brick: '#a5563f', terra: '#c26e48', tyre: '#26282a', lamp: '#fff3c4', bark: '#5f4632', cream: '#ece2c8', sand: '#e2cf9b', brass: '#b9923f', pink: '#e08aa8', bone: '#e4dcc6', mud: '#7a6146',
};
export const SETS = {
  wood: { oak: '#b08a57', teak: '#8d5b36', pine: '#cda86c', 'weathered grey': '#97928a', 'white-painted': '#eeece4', 'green-painted': '#3f6b4c', charcoal: '#45403c' },
  metal: { 'black iron': '#2b2e31', galvanised: '#a4abb0', 'bottle green': '#27493a', bronze: '#7a5c38', 'rusted steel': '#8f5030' },
  paint: { red: '#c8402f', blue: '#2f6fb5', yellow: '#e8b92f', green: '#459a4e', white: '#f0efea', orange: '#e27a2b', teal: '#2f9a96', purple: '#8059a8' },
  stone: { granite: '#97979a', sandstone: '#cdb384', limestone: '#d8d1c0', marble: '#ecebe8', slate: '#5f666e', concrete: '#b3b0a9' },
  fabric: { scarlet: '#c94a3f', navy: '#2f4470', cream: '#eee3c8', 'racing green': '#33614a', ochre: '#cf9a3c', turquoise: '#45a5a5' },
  car: { white: '#eeeeec', silver: '#b9bdc2', black: '#26282c', 'graphite grey': '#64696f', red: '#a82f26', blue: '#2c5590', green: '#3b5e48', beige: '#cdbd9c', yellow: '#dfb02e' },
  leaf: { 'mid green': '#4f8a3c', 'dark green': '#2f6431', 'light green': '#7fae4c', olive: '#7d8a4a', 'blue-green': '#4d7d68', copper: '#8a4a3a' },
  autumn: { green: '#5b9143', lime: '#8fb54a', gold: '#d2a835', 'russet red': '#b34f2f' },
  flower: { 'rose pink': '#e27d9f', marigold: '#ec9a2d', lavender: '#9b80cf', white: '#f5f3ee', 'tulip red': '#cf3438', 'daffodil yellow': '#f2d23f', 'cornflower blue': '#5a7fd6', magenta: '#c2408f' },
  pot: { terracotta: '#c26e48', 'glazed blue': '#33609a', concrete: '#b5b2ab', black: '#303234', whitewashed: '#ece9e0' },
  cloth: { denim: '#3f5a80', khaki: '#a8946a', black: '#2a2b2e', grey: '#77797d', white: '#e9e7e0', brown: '#6a4b35' },
  skin: { a: '#f0cdb0', b: '#d9a57e', c: '#b57a50', d: '#8a5a3a', e: '#5c3b28' },      // not named in the label
  cattle: { brown: '#7a4f33', black: '#2c2a29', tan: '#b88a58', cream: '#d9c9a6' },
  rock: { grey: '#8f8e8a', sandstone: '#c0a378', basalt: '#55565a', mossy: '#76805f', 'red rock': '#a8694a' },
};

const TABLE = `
# Seating & tables
bench|Slatted bench|e|wood metal|b 0 .05 1.8 .42 .42 .47 A;b 0 -.2 1.8 .05 .55 .85 A;b -.75 0 .07 .5 0 .42 B;b .75 0 .07 .5 0 .42 B
+|with armrests|b 0 .05 1.8 .42 .42 .47 A;b 0 -.2 1.8 .05 .55 .85 A;b -.88 0 .06 .5 0 .65 B;b .88 0 .06 .5 0 .65 B;b 0 0 .06 .5 0 .65 B
+|high back|b 0 .05 1.6 .45 .42 .48 A;l 0 .48 -.18 0 1.15 -.34 .05 A 1.6;b -.65 0 .1 .45 0 .42 B;b .65 0 .1 .45 0 .42 B
benchback|Backless bench|o|wood stone|b 0 0 1.8 .45 .4 .48 A;b -.65 0 .3 .4 0 .4 B;b .65 0 .3 .4 0 .4 B
benchstone|Stone block bench|o|stone|b 0 0 1.6 .5 0 .45 A
benchcurved|Curved bench|o|wood|b 0 0 1.2 .45 .4 .47 A;l -.6 .43 0 -1.2 .43 .35 .06 A .45;l .6 .43 0 1.2 .43 .35 .06 A .45;b -.5 0 .1 .35 0 .4 iron;b .5 0 .1 .35 0 .4 iron;b -1.1 .3 .1 .3 0 .4 iron;b 1.1 .3 .1 .3 0 .4 iron
benchlog|Split-log bench|o||b 0 0 1.7 .4 .3 .46 wood;c -.6 0 .17 0 .3 bark;c .6 0 .17 0 .3 bark
benchtree|Tree seat|o|wood leaf|c 0 0 1.05 .38 .46 A;c 0 0 .9 0 .38 dwood;c 0 0 .17 .4 3 bark;s 0 4.2 0 2 B 1.7
benchswing|Garden swing seat|e|metal fabric|l -1 0 .5 -1 1.9 0 .06 A;l -1 0 -.5 -1 1.9 0 .06 A;l 1 0 .5 1 1.9 0 .06 A;l 1 0 -.5 1 1.9 0 .06 A;b 0 0 2.2 1.1 1.9 1.97 B;b 0 .05 1.6 .5 .45 .55 B;b 0 -.2 1.6 .08 .55 1 B
picnic|Picnic table|o|wood|b 0 0 1.8 .72 .7 .76 A;b 0 .75 1.8 .27 .42 .47 A;b 0 -.75 1.8 .27 .42 .47 A;l -.65 0 .8 -.65 .7 .2 .08 A;l -.65 0 -.8 -.65 .7 -.2 .08 A;l .65 0 .8 .65 .7 .2 .08 A;l .65 0 -.8 .65 .7 -.2 .08 A
picnicround|Round picnic table|o|paint|c 0 0 .6 .7 .76 A;c 0 0 .07 0 .7 steel;b 0 .95 .9 .3 .42 .47 A;b 0 -.95 .9 .3 .42 .47 A;b .95 0 .3 .9 .42 .47 A;b -.95 0 .3 .9 .42 .47 A;b 0 0 .08 1.9 .1 .18 steel;b 0 0 1.9 .08 .1 .18 steel
bistro|Bistro table and chairs|o|paint|c 0 0 .33 .7 .73 A;c 0 0 .04 0 .7 iron;b -.65 0 .38 .38 .42 .46 A;b -.83 0 .04 .38 .46 .85 A;b .65 0 .38 .38 .42 .46 A;b .83 0 .04 .38 .46 .85 A;b -.65 0 .3 .3 0 .42 iron;b .65 0 .3 .3 0 .42 iron
cafeset|Café table with parasol|o|fabric wood|c 0 0 .4 .7 .74 B;c 0 0 .03 0 2.3 white;c 0 0 1.35 2.05 2.5 A 0;b -.75 0 .42 .42 .4 .46 B;b -.95 0 .05 .42 .46 .86 B;b .75 0 .42 .42 .4 .46 B;b .95 0 .05 .42 .46 .86 B;b 0 -.75 .42 .42 .4 .46 B;b 0 -.95 .42 .05 .46 .86 B
diningset|Garden dining set|o|wood|b 0 0 2 .9 .7 .75 A;b -.85 0 .08 .7 0 .7 A;b .85 0 .08 .7 0 .7 A;b -.55 .75 .45 .45 0 .45 A;b .55 .75 .45 .45 0 .45 A;b -.55 -.75 .45 .45 0 .45 A;b .55 -.75 .45 .45 0 .45 A;b -.55 .97 .45 .05 .45 .9 A;b .55 .97 .45 .05 .45 .9 A;b -.55 -.97 .45 .05 .45 .9 A;b .55 -.97 .45 .05 .45 .9 A
sofaset|Outdoor sofa set|e|fabric|b 0 -.6 2 .75 0 .4 dwood;b 0 -.6 1.9 .7 .4 .5 A;b 0 -.92 2 .15 .4 .8 A;b -1.35 .2 .75 .8 0 .45 A;b 0 .45 .9 .55 0 .38 dwood
adirondack|Adirondack chair|o|paint|b 0 .05 .6 .6 .3 .36 A;l 0 .35 -.2 0 1 -.5 .05 A .5;b -.38 .05 .14 .75 .52 .56 A;b .38 .05 .14 .75 .52 .56 A;b -.38 .25 .06 .08 0 .52 A;b .38 .25 .06 .08 0 .52 A
deckchair|Deckchair|o|fabric|l 0 .2 .45 0 .95 -.45 .04 A .5;b -.28 0 .04 1 .18 .24 wood;b .28 0 .04 1 .18 .24 wood
lounger|Sun lounger|o|fabric|b 0 .15 .65 1.4 .28 .38 A;l 0 .35 -.5 0 .75 -.95 .06 A .6;b 0 -.4 .6 .06 0 .28 white;b 0 .7 .6 .06 0 .28 white
hammock|Hammock on a stand|o|fabric wood|l -1.5 1.2 0 -.5 .55 0 .05 A .6;b 0 0 1.1 .8 .45 .52 A;l .5 .55 0 1.5 1.2 0 .05 A .6;l -.7 .06 0 -1.55 1.25 0 .09 B;l .7 .06 0 1.55 1.25 0 .09 B;b 0 0 1.6 .09 0 .1 B;b -.7 0 .09 1.1 0 .08 B;b .7 0 .09 1.1 0 .08 B
beanbags|Bean bags|o|paint|s -.5 .3 0 .45 A .35;s .5 .3 .15 .45 orange .35
charpoy|Charpoy rope bed|o|wood fabric|b 0 0 1.9 .95 .4 .47 B;b -.92 0 .07 .95 .38 .5 A;b .92 0 .07 .95 .38 .5 A;b -.9 -.43 .07 .07 0 .4 A;b .9 -.43 .07 .07 0 .4 A;b -.9 .43 .07 .07 0 .4 A;b .9 .43 .07 .07 0 .4 A
divan|Courtyard divan with cushions|e|fabric|b 0 0 2.2 .8 0 .35 stone;b 0 0 2.2 .8 .35 .48 A;b -.8 -.28 .5 .2 .48 .8 cream;b 0 -.28 .5 .2 .48 .8 A;b .8 -.28 .5 .2 .48 .8 cream
chesstable|Chess table|o|stone|b 0 0 .75 .75 .68 .76 A;b 0 0 .4 .4 .76 .78 black;b 0 0 .25 .25 0 .68 A;b -.8 0 .4 .4 0 .45 A;b .8 0 .4 .4 0 .45 A
plasticset|Plastic table and stools|o|paint|b 0 0 .8 .8 .65 .7 A;b 0 0 .6 .6 0 .65 white;b -.7 .1 .3 .3 0 .42 A;b .7 -.1 .3 .3 0 .42 A;b .1 .7 .3 .3 0 .42 A
# Barbecue, fire & outdoor kitchen
bbqkettle|Kettle barbecue|o|paint|s 0 .85 0 .3 A .27;l 0 .65 0 -.25 0 .2 .03 iron;l 0 .65 0 .25 0 .2 .03 iron;l 0 .65 0 0 0 -.28 .03 iron
bbqgas|Gas barbecue|w|metal|b 0 0 1 .55 0 .85 iron;b 0 0 .75 .5 .85 1.15 A;b -.7 0 .35 .5 .8 .85 A;b .7 0 .35 .5 .8 .85 A
bbqbrick|Brick barbecue|e|stone|b -.5 0 .2 .7 0 .9 brick;b .5 0 .2 .7 0 .9 brick;b 0 -.27 .8 .15 0 1.5 brick;b 0 .05 1.2 .7 .85 .92 A;b 0 -.2 .45 .35 1.5 2.1 brick
pizzaoven|Pizza oven|e|stone|b 0 0 1.2 1.1 0 .9 A;s 0 .95 0 .58 terra .6;c 0 .25 .1 1.2 2 iron;b 0 .5 .4 .2 .95 1.25 black
tandoor|Clay tandoor|w||c 0 0 .42 0 .85 terra .28;c 0 0 .2 .8 .87 black
firepit|Fire pit|o|metal|c 0 0 .3 0 .2 A;c 0 0 .3 .2 .45 A .5;c 0 0 .25 .42 .75 orange 0
campfire|Campfire ring|o|rock|s .5 .1 0 .17 A;s .25 .1 .43 .17 A;s -.25 .1 .43 .17 A;s -.5 .1 0 .17 A;s -.25 .1 -.43 .17 A;s .25 .1 -.43 .17 A;l -.3 .05 -.1 .3 .15 .1 .1 bark;l .1 .05 -.3 -.1 .15 .3 .1 bark
+|square of logs|l -.5 .12 -.4 .5 .12 -.4 .18 bark;l -.5 .12 .4 .5 .12 .4 .18 bark;l -.4 .3 -.5 -.4 .3 .5 .18 dwood;l .4 .3 -.5 .4 .3 .5 .18 dwood;c 0 0 .3 .1 .9 orange 0;s .7 .1 .6 .15 A;s -.7 .1 -.6 .15 A
+|burning high|s .55 .1 0 .17 A;s .28 .1 .47 .17 A;s -.28 .1 .47 .17 A;s -.55 .1 0 .17 A;s -.28 .1 -.47 .17 A;s .28 .1 -.47 .17 A;l -.3 .05 -.2 .1 .8 0 .1 bark;l .3 .05 -.2 -.1 .8 0 .1 bark;l 0 .05 .35 0 .8 0 .1 bark;c 0 0 .28 .15 1.2 orange 0;c .05 .05 .14 .4 1.4 yellow 0
smoker|Barrel smoker|w||l -.55 .8 0 .55 .8 0 .5 iron;b -.45 0 .06 .5 0 .6 iron;b .45 0 .06 .5 0 .6 iron;c .5 0 .07 1 1.6 iron
kitchenisland|Outdoor kitchen counter|w|stone|b 0 0 2.4 .65 0 .88 A;b 0 0 2.5 .72 .88 .93 dstone;b -.6 0 .7 .5 .93 1.15 steel;b .7 0 .45 .35 .93 .95 steel
patioheater|Patio heater|o||c 0 0 .23 0 .75 steel;c 0 0 .04 .75 2 steel;c 0 0 .1 2 2.15 iron;c 0 0 .42 2.15 2.3 steel .1
# Garden structures
shed|Garden shed|e|wood|b 0 0 2.4 1.8 0 1.95 A;g 0 0 2.6 2 1.95 2.45 dstone;b .4 .91 .75 .04 .1 1.8 dwood;b -.6 .91 .5 .03 1.1 1.6 glass
shedtin|Corrugated tin shed|e|paint|b 0 0 2.1 1.5 0 1.85 A;b 0 0 2.25 1.65 1.85 1.95 steel;b 0 .76 1 .03 .05 1.75 steel
shedlean|Lean-to store|w|wood|b 0 0 1.8 .8 0 1.6 A;l -.95 1.75 -.2 .95 1.75 -.2 .1 dwood;b 0 0 1.95 .95 1.6 1.68 dstone
greenhouse|Glass greenhouse|o|metal|b 0 0 2.5 1.9 0 1.5 glass;g 0 0 2.5 1.9 1.5 2.3 glass;b 0 0 2.56 1.96 0 .15 A;b 0 0 2.56 1.96 1.47 1.53 A;b 0 .97 .7 .03 .1 1.8 white;b -.6 0 .05 1.96 0 1.5 A;b .6 0 .05 1.96 0 1.5 A
polytunnel|Polytunnel|o||b 0 0 5 2.4 0 1.1 white;l -2.5 1.35 0 2.5 1.35 0 1.8 white;b 2.52 0 .03 .9 0 1.8 green
coldframe|Cold frame|e|wood|b 0 0 1.2 .7 0 .35 A;b 0 0 1.15 .65 .35 .4 glass
summerhouse|Summer house|e|wood paint|b 0 0 3 2.4 0 2.1 B;g 0 0 3.3 2.8 2.1 2.9 dstone;b 0 1.21 1.4 .04 .05 1.95 glass;b 0 1.6 3 .8 0 .12 A
gazebo|Gazebo|o|wood|c 0 0 1.8 0 .15 A;c 1.5 0 .06 .15 2.2 A;c .75 1.3 .06 .15 2.2 A;c -.75 1.3 .06 .15 2.2 A;c -1.5 0 .06 .15 2.2 A;c -.75 -1.3 .06 .15 2.2 A;c .75 -1.3 .06 .15 2.2 A;c 0 0 2 2.2 3.1 dstone 0
pergola|Pergola|o|wood|b -1.4 -1.1 .12 .12 0 2.3 A;b 1.4 -1.1 .12 .12 0 2.3 A;b -1.4 1.1 .12 .12 0 2.3 A;b 1.4 1.1 .12 .12 0 2.3 A;b 0 -1.1 3.4 .08 2.3 2.45 A;b 0 1.1 3.4 .08 2.3 2.45 A;b -1.2 0 .06 2.7 2.45 2.55 A;b -.6 0 .06 2.7 2.45 2.55 A;b 0 0 .06 2.7 2.45 2.55 A;b .6 0 .06 2.7 2.45 2.55 A;b 1.2 0 .06 2.7 2.45 2.55 A
pergolavine|Vine-covered pergola|o|wood flower|b -1.4 -1.1 .12 .12 0 2.3 A;b 1.4 -1.1 .12 .12 0 2.3 A;b -1.4 1.1 .12 .12 0 2.3 A;b 1.4 1.1 .12 .12 0 2.3 A;b 0 0 3.3 2.6 2.3 2.55 leaf;s -.8 2.6 .3 .5 B .2;s .7 2.6 -.4 .6 B .2;s -1.4 1.2 1.1 .3 leaf 1
rosearch|Rose arch|o|flower|b -.65 0 .06 .5 0 2.1 white;b .65 0 .06 .5 0 2.1 white;b 0 0 1.36 .5 2.1 2.2 white;s -.65 1.1 0 .3 leaf .9;s .65 1.3 0 .28 leaf .8;s 0 2.25 0 .5 A .25
canopytent|Pop-up canopy|o|fabric|b -1.4 -1.4 .05 .05 0 2.1 steel;b 1.4 -1.4 .05 .05 0 2.1 steel;b -1.4 1.4 .05 .05 0 2.1 steel;b 1.4 1.4 .05 .05 0 2.1 steel;b 0 0 3 3 2.1 2.3 A;c 0 0 1.9 2.3 2.95 A .05
decking|Timber deck|w|wood|b 0 0 3.6 2.6 0 .16 A;b 0 0 3.6 .03 .16 .17 dwood;b 0 .6 3.6 .03 .16 .17 dwood;b 0 -.6 3.6 .03 .16 .17 dwood
patio|Paved patio|w|stone|b 0 0 3.6 2.8 0 .07 A;b 0 0 3.6 .03 .07 .075 dstone;b -.9 0 .03 2.8 .07 .075 dstone;b .9 0 .03 2.8 .07 .075 dstone
playhouse|Children's playhouse|e|paint|b 0 0 1.5 1.3 0 1.2 A;g 0 0 1.7 1.5 1.2 1.75 red;b .3 .66 .45 .03 .05 1 white;b -.35 .66 .35 .03 .55 .9 glass
treehouse|Tree house|o|wood leaf|c 0 0 .28 0 4.5 bark;b 0 .3 2 2 2 2.12 A;b 0 .2 1.6 1.5 2.12 3.5 A;g 0 .2 1.9 1.8 3.5 4.1 red;l -.7 0 1.6 -.7 2 1.2 .1 dwood;s 0 5.4 0 2.4 B 1.5
sauna|Barrel sauna|e|wood|l -1.1 1.1 0 1.1 1.1 0 1.8 A;b -.8 0 .15 1.7 0 .4 dwood;b .8 0 .15 1.7 0 .4 dwood;c .8 0 .07 2 2.6 iron
hottub|Hot tub|o|wood|c 0 0 1 0 .85 A;c 0 0 .88 .85 .87 water;b 0 1.2 .7 .4 0 .3 A
yurt|Garden yurt|o|fabric|c 0 0 2.2 0 1.5 cream;c 0 0 2.3 1.5 2.5 A .35;b 0 2.2 .8 .08 0 1.4 dwood
teahouse|Tea house|e||b -1.1 -1.1 .15 .15 0 .2 stone;b 1.1 -1.1 .15 .15 0 .2 stone;b -1.1 1.1 .15 .15 0 .2 stone;b 1.1 1.1 .15 .15 0 .2 stone;b 0 0 2.7 2.7 .2 .35 dwood;b 0 -.1 2.4 2.3 .35 2.2 cream;c 0 0 2.2 2.2 3.2 dstone .2;b .5 1.06 .9 .04 .35 1.9 white
outhouse|Outhouse|e|wood|b 0 0 1.1 1.2 0 2 A;l -.65 2.1 .1 .65 2.1 .1 .12 dwood;b 0 0 1.25 1.4 2 2.08 steel;b 0 .61 .65 .03 .1 1.8 dwood
carport|Carport|o|metal|b -1.4 -2.3 .1 .1 0 2.3 A;b 1.4 -2.3 .1 .1 0 2.3 A;b -1.4 2.3 .1 .1 0 2.3 A;b 1.4 2.3 .1 .1 0 2.3 A;b 0 0 3.1 5.2 2.3 2.42 steel
bikestore|Bike store|w|wood|b 0 0 1.9 .8 0 1.25 A;b 0 0 2 .9 1.25 1.32 dstone;b 0 .41 .03 .02 .05 1.2 dwood
# Water
fountain|Tiered fountain|o|stone|c 0 0 1.4 0 .45 A;c 0 0 1.25 .45 .47 water;c 0 0 .2 .45 1.2 A;c 0 0 .3 1.2 1.35 A .7;c 0 0 .62 1.35 1.37 water;c 0 0 .1 1.35 1.9 A;c 0 0 .12 1.9 2 A .35
fountainbig|Grand fountain|o|stone|c 0 0 3.5 0 .5 A;c 0 0 3.25 .5 .52 water;c 0 0 .5 .5 1.6 A;c 0 0 .5 1.6 1.85 A 1.5;c 0 0 1.35 1.85 1.87 water;c 0 0 .25 1.85 2.9 A;c 0 0 .2 2.9 3.05 A .7;c 0 0 .12 3.05 4.1 white .02
fountainjet|Splash jets|o|stone|b 0 0 4 4 0 .05 A;c -1 -1 .06 .05 1 white .02;c 1 -1 .06 .05 1.5 white .02;c -1 1 .06 .05 1.5 white .02;c 1 1 .06 .05 1 white .02;c 0 0 .08 .05 2.2 white .02
wallfountain|Wall fountain|w|stone|b 0 -.15 1 .2 0 1.7 A;b 0 .2 .9 .55 0 .45 A;b 0 .2 .75 .4 .45 .46 water;b 0 0 .2 .15 1.05 1.2 brass
birdbath|Bird bath|o|stone|c 0 0 .2 0 .1 A;c 0 0 .08 .1 .75 A;c 0 0 .12 .75 .85 A .35;c 0 0 .3 .85 .86 water
pond|Garden pond|o|rock|c 0 0 1.4 0 .12 A;c 0 0 1.2 .12 .13 water;s 1.2 .15 .5 .3 A .25;s -.9 .15 1 .32 A .25;s -.4 .15 -.3 .3 leaf .04;s .4 .15 .2 .25 leaf .04
koipond|Koi pond|o|rock|b 0 0 3 1.8 0 .2 A;b 0 0 2.7 1.5 .2 .21 water;b -.5 .2 .35 .1 .21 .23 orange;b .6 -.3 .35 .1 .21 .23 white;b .3 .4 .3 .1 .21 .23 red
poolround|Paddling pool|o|paint|c 0 0 1 0 .3 A;c 0 0 .9 .3 .31 water
poolframe|Above-ground pool|o||c 0 0 2.2 0 1.05 blue;c 0 0 2.1 1.05 1.06 water;b 2.35 0 .4 .5 0 1.3 white
poolrect|Swimming pool|o|stone|b 0 0 7.6 4.2 0 .1 A;b 0 0 6.6 3.2 .1 .12 water;b 3 1.9 .05 .3 .1 .9 steel;b 2.6 1.9 .05 .3 .1 .9 steel
waterbutt|Water butt|w|paint|c 0 0 .3 .3 1.2 A;b 0 0 .55 .55 0 .3 conc;b 0 .33 .06 .1 .42 .48 brass
watertank|Plastic water tank|w|paint|c 0 0 .75 0 1.5 A;c 0 0 .75 1.5 1.75 A .25;c 0 0 .25 1.75 1.82 black
watertanktower|Water tank on a stand|e|paint|b -.7 -.7 .12 .12 0 2.6 steel;b .7 -.7 .12 .12 0 2.6 steel;b -.7 .7 .12 .12 0 2.6 steel;b .7 .7 .12 .12 0 2.6 steel;b 0 0 1.7 1.7 2.6 2.7 steel;c 0 0 .75 2.7 4.2 A
well|Stone well|o|stone|c 0 0 .7 0 .8 A;c 0 0 .5 .8 .81 black;b -.75 0 .1 .1 0 2 dwood;b .75 0 .1 .1 0 2 dwood;l -.75 1.6 0 .75 1.6 0 .12 dwood;g 0 0 1.9 1.4 2 2.5 terra
handpump|Hand pump|o|paint|b 0 0 1.4 1.4 0 .08 conc;c 0 0 .1 .08 1.1 A;l 0 1.1 0 -.7 .8 0 .05 A;l 0 .8 0 .3 .7 0 .07 A;c .35 0 .15 .08 .4 steel
drinkfountain|Drinking fountain|o|metal|c 0 0 .16 0 .9 A;c 0 0 .16 .9 1 A .25;c 0 0 .18 1 1.01 water
trough|Water trough|e|stone|b 0 0 1.8 .65 0 .55 A;b 0 0 1.6 .45 .55 .56 water
bamboospout|Bamboo water spout|o||s 0 .15 0 .35 stone .22;c 0 0 .2 .32 .33 water;l -.6 .75 0 0 .5 0 .07 grass;b -.6 0 .08 .08 0 .85 grass
standpipe|Garden tap|w||b 0 0 .08 .08 0 .75 wood;l 0 .65 0 0 .62 .14 .04 brass;c 0 .2 .14 0 .28 steel
hosereel|Hose reel|w|paint|w 0 .55 0 .28 .25 A;b 0 0 .4 .1 0 .55 iron
# Pots, beds & small planting
pot|Potted plant|w|pot leaf|c 0 0 .16 0 .35 A .22;s 0 .6 0 .3 B
potflower|Flower pot|w|pot flower|c 0 0 .15 0 .3 A .2;s 0 .4 0 .22 leaf .15;s 0 .5 0 .2 B .13
potrow|Row of pots|w|pot flower|c -.5 0 .14 0 .28 A .19;c 0 0 .16 0 .34 A .22;c .5 0 .13 0 .25 A .18;s -.5 .4 0 .2 B;s 0 .55 0 .27 leaf;s .5 .36 0 .19 B
potcitrus|Citrus in a pot|w|pot|c 0 0 .28 0 .5 A .36;c 0 0 .04 .5 1.1 bark;s 0 1.4 0 .45 dleaf;s .3 1.4 .25 .07 orange;s -.2 1.6 .3 .07 orange;s .1 1.2 .4 .07 orange
pottulsi|Tulsi pedestal|o|pot|b 0 0 .7 .7 0 .25 A;b 0 0 .45 .45 .25 .95 A;b 0 0 .55 .55 .95 1.05 A;s 0 1.3 0 .27 leaf
potcactus|Cactus in a pot|w|pot|c 0 0 .15 0 .3 A .2;c 0 0 .09 .3 .9 dleaf;s .16 .6 0 .09 dleaf
planterbox|Timber planter|w|wood flower|b 0 0 1.2 .45 0 .45 A;b 0 0 1.1 .35 .45 .47 soil;s -.35 .58 0 .25 leaf .2;s 0 .65 0 .24 B .18;s .35 .58 0 .25 leaf .2
planterstreet|Street planter|o|stone leaf|b 0 0 1.4 1.4 0 .65 A;b 0 0 1.2 1.2 .65 .67 soil;c 0 0 .05 .65 1.6 bark;s 0 2.1 0 .75 B;s .35 .8 .35 .3 leaf;s -.35 .8 -.35 .3 leaf
plantertub|Round street tub|o|pot flower|c 0 0 .45 0 .6 A .55;s 0 .7 0 .5 leaf .2;s .15 .85 .1 .3 B .14;s -.2 .85 -.1 .28 B .14
plantertrough|Railing trough|o|metal flower|b 0 0 1.5 .35 .15 .55 A;b -.6 0 .06 .3 0 .15 A;b .6 0 .06 .3 0 .15 A;s -.45 .65 0 .24 B .16;s 0 .65 0 .24 leaf .18;s .45 .65 0 .24 B .16
tyreplanter|Painted-tyre planter|o|paint flower|c 0 0 .33 0 .22 A;c 0 0 .24 .22 .23 soil;s 0 .35 0 .24 B .16
bathplanter|Old bath planter|o|flower|b 0 0 1.6 .7 .12 .55 white;b -.6 0 .1 .5 0 .12 iron;b .6 0 .1 .5 0 .12 iron;s -.4 .65 0 .3 leaf .2;s .3 .68 0 .32 A .2
barrowplanter|Wheelbarrow of flowers|o|flower wood|b .1 0 .9 .6 .3 .6 B;w -.6 .22 0 .22 .06 iron;l .5 .4 .25 1 .55 .25 .05 B;l .5 .4 -.25 1 .55 -.25 .05 B;b .45 0 .06 .5 0 .3 B;s .1 .7 0 .4 A .2
flowerbed|Flower bed|e|flower|b 0 0 2.2 .9 0 .08 soil;s -.8 .22 .1 .28 A .2;s -.3 .25 -.1 .28 leaf .22;s .2 .22 .1 .28 A .2;s .75 .25 -.05 .3 A .22
flowerbedround|Round flower bed|o|flower|c 0 0 1.4 0 .1 soil;s .8 .25 0 .4 A .2;s -.4 .25 .7 .4 A .2;s -.4 .25 -.7 .4 A .2;s 0 .4 0 .5 white .3;s .4 .22 .75 .05 leaf .35 .2;s .4 .22 -.75 .05 leaf .35 .2;s -.85 .22 0 .05 leaf .35 .2
parterre|Box-hedge parterre|o|flower|b 0 -2 4.4 .4 0 .5 dleaf;b 0 2 4.4 .4 0 .5 dleaf;b -2 0 .4 3.6 0 .5 dleaf;b 2 0 .4 3.6 0 .5 dleaf;b 0 0 2 2 0 .15 soil;s -.5 .3 -.5 .5 A .22;s .5 .3 .5 .5 A .22;s .5 .3 -.5 .5 white .22;s -.5 .3 .5 .5 white .22;s 0 .7 0 .35 dleaf .8
rockery|Rockery|o|rock flower|s -.6 .2 0 .55 A .35;s .4 .25 .2 .6 A .4;s 0 .35 -.5 .6 A .5;s -.1 .4 .35 .25 B .15;s .8 .3 -.3 .24 B .15;s -.7 .5 -.2 .22 leaf .15
raisedbed|Raised vegetable bed|o|wood|b 0 0 2.4 1.1 0 .35 A;b 0 0 2.25 .95 .35 .37 soil;s -.8 .45 0 .25 leaf .18;s -.3 .45 .15 .22 grass .18;s .3 .45 -.1 .24 leaf .18;s .85 .45 .1 .22 dleaf .18
vegrows|Vegetable rows|o|leaf|b 0 0 3 2 0 .06 soil;b 0 -.7 2.8 .3 .06 .3 A;b 0 0 2.8 .25 .06 .2 grass;b 0 .7 2.8 .3 .06 .35 A
beanpoles|Bean poles|o||l -.9 0 -.35 -.9 2 0 .04 wood;l -.9 0 .35 -.9 2 0 .04 wood;l 0 0 -.35 0 2 0 .04 wood;l 0 0 .35 0 2 0 .04 wood;l .9 0 -.35 .9 2 0 .04 wood;l .9 0 .35 .9 2 0 .04 wood;l -1 1.95 0 1 1.95 0 .04 wood;s -.5 1 0 .4 leaf .9;s .45 .9 0 .4 leaf .8
tomatoes|Tomato plants|e||b 0 0 2 .5 0 .06 soil;b -.7 0 .04 .04 0 1.5 wood;b 0 0 .04 .04 0 1.5 wood;b .7 0 .04 .04 0 1.5 wood;s -.7 .8 0 .28 leaf .6;s 0 .8 0 .28 leaf .6;s .7 .8 0 .28 leaf .6;s -.5 .7 .2 .08 red;s .15 .9 .25 .08 red;s .8 .6 .22 .08 red
pumpkins|Pumpkin patch|o||b 0 0 2 1.6 0 .05 soil;s -.5 .2 .3 .25 orange .2;s .4 .18 -.2 .22 orange .17;s 0 .15 -.4 .5 leaf .15;s .5 .15 .4 .45 leaf .15
bananaclump|Banana clump|n||c 0 0 .13 0 2.2 grass;c .6 .3 .11 0 1.8 grass;l 0 2.2 0 1.1 2.9 .3 .05 leaf .35;l 0 2.2 0 -1.1 2.8 .2 .05 leaf .35;l 0 2.2 0 .1 3.1 1 .05 leaf .35;l 0 2.2 0 -.2 2.9 -1.1 .05 leaf .35;l .6 1.8 .3 1.5 2.3 .8 .05 leaf .3;l .6 1.8 .3 .3 2.4 1.2 .05 leaf .3
picklejars|Row of preserve jars drying|w|paint|b 0 0 1.4 .4 .6 .66 wood;b -.6 0 .06 .35 0 .6 wood;b .6 0 .06 .35 0 .6 wood;c -.5 0 .09 .66 .9 terra;c -.2 0 .09 .66 .9 A;c .1 0 .09 .66 .9 terra;c .4 0 .09 .66 .9 A
topiaryball|Topiary ball|o|leaf|c 0 0 .05 0 .5 bark;s 0 .9 0 .5 A
topiarycone|Topiary cone|o|leaf|c 0 0 .5 .05 1.9 A .03
topiaryspiral|Tiered topiary|o|leaf|c 0 0 .05 0 1.9 bark;s 0 .5 0 .5 A .3;s 0 1.15 0 .38 A .25;s 0 1.7 0 .25 A .22
hedgeblock|Clipped hedge block|e|leaf|b 0 0 2 .6 0 1.2 A
# Bushes, grasses & trees
bush|Shrub|n|leaf|s 0 .4 0 .55 A .48
+|low and wide|s 0 .25 0 .65 A .32;s .4 .22 .2 .4 A .27
+|upright|s 0 .55 0 .42 A .62;s .18 .4 .15 .3 A .42
bushflower|Flowering shrub|n|flower|s 0 .42 0 .6 leaf .5;s .2 .62 .24 .32 A .28;s -.24 .54 -.08 .34 A .3
bushpair|Shrub group|n|leaf|s -.5 .5 0 .65 A .55;s .5 .4 .3 .55 dleaf .45;s .1 .6 -.4 .6 A .6
hydrangea|Hydrangea|n|flower|s 0 .5 0 .7 leaf .5;s .3 .8 .2 .22 A;s -.3 .75 .3 .22 A;s 0 .95 -.1 .24 A;s -.1 .6 .6 .2 A;s .5 .55 -.3 .2 A
bougainvillea|Bougainvillea|w|flower|c 0 0 .06 0 1.2 bark;s 0 1.5 0 .8 A .7;s -.5 2.1 0 .55 A .45;s .5 1 .1 .5 leaf .5
fern|Fern|n||s 0 .3 0 .6 leaf .35
grassclump|Ornamental grass|n||c 0 0 .12 0 .9 straw .4
grasstuft|Grass tuft|n||c 0 0 .08 0 .35 grass .25
reeds|Reeds|n||c 0 0 .25 0 1.6 grass .45;c .3 .2 .03 0 1.9 dwood
wildflowers|Wildflowers|n|flower|s -.4 .2 0 .3 grass .2;s .3 .2 .3 .35 grass .2;s -.3 .35 .1 .14 A;s .3 .35 .2 .14 A;s .1 .32 -.3 .12 A
lavender|Lavender row|e||s -.7 .3 0 .05 leaf .35 .25;s 0 .3 0 .05 leaf .35 .25;s .7 .3 0 .05 leaf .35 .25;s -.7 .5 0 .28 #9b80cf .18;s 0 .5 0 .28 #9b80cf .18;s .7 .5 0 .28 #9b80cf .18
agave|Agave|n||l 0 .1 0 .6 .6 0 .12 #7d9c86;l 0 .1 0 -.6 .6 0 .12 #7d9c86;l 0 .1 0 0 .6 .6 .12 #7d9c86;l 0 .1 0 0 .6 -.6 .12 #7d9c86;l 0 .1 0 .35 .8 .35 .12 #7d9c86;l 0 .1 0 -.35 .8 -.35 .12 #7d9c86
saguaro|Columnar cactus|n||c 0 0 .22 0 3.4 dleaf .17;l .2 1.5 0 .75 1.5 0 .22 dleaf;c .75 0 .13 1.4 2.5 dleaf;l -.2 1.1 0 -.65 1.1 0 .22 dleaf;c -.65 0 .12 1 1.9 dleaf
barrelcactus|Barrel cactus|n||s 0 .3 0 .35 dleaf .38;s 0 .68 0 .1 yellow .06
pricklypear|Prickly pear|n||s 0 .4 0 .3 green .4;s .4 .8 .1 .28 green .35;s -.35 .85 0 .28 green .35;s .45 1.15 .1 .07 red;s -.3 1.2 0 .07 red
bamboo|Bamboo clump|n||c 0 0 .05 0 4.5 grass;c .3 .2 .05 0 4 grass;c -.3 .1 .05 0 4.2 grass;c .1 -.3 .05 0 3.8 grass;s 0 3.8 0 .9 leaf 1.2;s .2 2.4 .1 .7 leaf .8
treeround|Round-crowned tree|n|autumn|c 0 0 .14 0 2.6 bark;s 0 4 0 1.9 A 1.7
+|leaning|l 0 0 0 .4 2 .1 .24 bark;s .6 3.4 .1 1.6 A 1.4
+|twin-stemmed|l 0 0 0 -.5 2 0 .18 bark;l 0 0 0 .55 2.2 .1 .18 bark;s -.6 3 0 1.2 A 1.1;s .7 3.4 .1 1.3 A 1.2
treeoak|Broad oak|n|leaf|c 0 0 .28 0 3 bark;s 0 4.6 0 2.6 A 1.8;s 1.4 4.2 .6 1.6 A 1.2;s -1.3 4.4 -.5 1.7 A 1.3
treebirch|Birch|n|autumn|c 0 0 .09 0 4.5 white;s 0 4 0 1.2 A 1.3;s .3 5.5 .1 .9 A 1.1
treepoplar|Poplar|n|leaf|c 0 0 .14 0 2 bark;s 0 5 0 1 A 3.8
treecypress|Cypress|n||c 0 0 .1 0 .6 bark;c 0 0 .55 .4 5.5 dleaf .05
treespruce|Spruce|n||c 0 0 .13 0 1.2 bark;c 0 0 1.7 .8 3 dleaf .5;c 0 0 1.25 2.4 4.4 dleaf .3;c 0 0 .8 3.9 6 dleaf 0
treepine|Umbrella pine|n||c 0 0 .18 0 4.6 bark;s 0 5.2 0 2.4 dleaf .9
treepalm|Palm|n||c 0 0 .18 0 5.5 #a08c6c .13;l 0 5.5 0 1.9 5 0 .05 leaf .35;l 0 5.5 0 -1.9 5 0 .05 leaf .35;l 0 5.5 0 0 5 1.9 .05 leaf .35;l 0 5.5 0 0 5 -1.9 .05 leaf .35;l 0 5.5 0 1.2 6 1.2 .05 leaf .35;l 0 5.5 0 -1.2 6 -1.2 .05 leaf .35;l 0 5.5 0 -1.2 5.9 1.2 .05 leaf .35;l 0 5.5 0 1.2 5.9 -1.2 .05 leaf .35
treeolive|Olive tree|n||c 0 0 .2 0 1.5 bark .12;s 0 2.4 0 1.4 #8a9a74 1;s .7 2 .4 .8 #8a9a74 .6
treeblossom|Blossom tree|n|flower|c 0 0 .11 0 1.8 bark;s 0 2.9 0 1.5 A 1.2;s .8 2.6 .5 .9 A .7
treefruit|Fruit tree|n|paint|c 0 0 .1 0 1.4 bark;s 0 2.4 0 1.3 leaf 1.1;s .9 2.2 .6 .09 A;s -.8 2.4 .8 .09 A;s .2 1.9 1.15 .09 A;s -1 2 -.5 .09 A
treemaple|Japanese maple|n||c 0 0 .08 0 1.1 bark;s 0 1.7 0 1 #a33a2c .6;s .5 1.4 .3 .7 #b5452f .4
treeplane|Pollarded plane|n||c 0 0 .2 0 3 #b3aa92;l 0 2.9 0 .8 3.6 .2 .15 #b3aa92;l 0 2.9 0 -.7 3.6 -.3 .15 #b3aa92;s .8 4 .2 .8 leaf;s -.7 4 -.3 .8 leaf;s 0 4.2 0 .9 leaf
treeyew|Churchyard yew|n||c 0 0 .3 0 1.2 bark;s 0 2.3 0 1.9 #2b4f2c 1.9
treewillow|Weeping willow|n||c 0 0 .25 0 2.6 bark;s 0 3.8 0 2.3 #8caf5c 1.4;c 0 0 2.4 1.3 3.8 #8caf5c 2.1
treeplumeria|Frangipani|n||c 0 0 .1 0 1.3 #a59a88;l 0 1.2 0 .7 2 .2 .1 #a59a88;l 0 1.2 0 -.6 2 -.3 .1 #a59a88;s .7 2.3 .2 .55 leaf .35;s -.6 2.3 -.3 .55 leaf .35;s .6 2.6 .2 .2 white .1;s -.5 2.6 -.2 .2 pink .1
treedead|Dead tree|n||c 0 0 .18 0 2.8 #8a7f70 .1;l 0 2 0 .9 3.4 .2 .1 #8a7f70;l 0 2.4 0 -.7 3.7 -.4 .09 #8a7f70;l 0 1.5 0 -.6 2.2 .5 .07 #8a7f70
treestaked|Newly planted tree|o|autumn|c 0 0 .5 0 .06 soil;c 0 0 .04 0 1.8 bark;b -.3 0 .06 .06 0 1.2 wood;b .3 0 .06 .06 0 1.2 wood;b 0 0 .6 .03 1 1.06 black;s 0 2.2 0 .55 A .7
# Ornaments & culture
gnome|Garden gnome|o|paint|c 0 0 .1 0 .25 blue;s 0 .32 0 .08 pink;c 0 0 .09 .37 .58 A 0
sundial|Sundial|o|stone|c 0 0 .18 0 .9 A .14;c 0 0 .24 .9 .96 A;l 0 .96 -.1 0 1.15 .1 .03 brass
urn|Garden urn|o|stone|b 0 0 .45 .45 0 .5 A;c 0 0 .1 .5 .65 A;c 0 0 .15 .65 1.05 A .32;s 0 1.15 0 .28 leaf .2
statuefigure|Statue on a plinth|o|stone metal|b 0 0 1 1 0 1.3 A;b 0 0 .4 .3 1.3 2.1 B;b 0 0 .55 .35 2.1 2.7 B;s 0 2.9 0 .17 B .2;l .25 2.6 0 .6 3 .2 .13 B
statuehorse|Equestrian statue|o|stone metal|b 0 0 2.8 1.4 0 2 A;b 0 0 1.7 .5 2.8 3.5 B;b -.7 .18 .15 .15 2 2.8 B;b -.7 -.18 .15 .15 2 2.8 B;b .7 .18 .15 .15 2 2.8 B;b .7 -.18 .15 .15 2 2.8 B;l .75 3.4 0 1.2 4.1 0 .3 B;l 1.1 4 0 1.5 3.8 0 .25 B;b 0 0 .35 .45 3.5 4.3 B;s 0 4.5 0 .16 B .2
statuebust|Bust|o|stone metal|b 0 0 .5 .5 0 1.4 A;b 0 0 .4 .25 1.4 1.65 B;s 0 1.85 0 .15 B .2
obelisk|Obelisk|o|stone|b 0 0 1.6 1.6 0 .5 A;b 0 0 1.1 1.1 .5 1 A;c 0 0 .5 1 6 A .28;c 0 0 .28 6 6.6 A 0
column|Memorial column|o|stone|b 0 0 1.8 1.8 0 1 A;c 0 0 .45 1 6 A .38;b 0 0 1 1 6 6.3 A;s 0 6.75 0 .45 brass
sculptcube|Abstract cubes|o|paint|b 0 0 1 1 0 1 A;b .2 .1 .8 .8 1 1.8 white;b -.1 0 .6 .6 1.8 2.4 A
sculptring|Ring sculpture|o|metal|l -1 .2 0 -1.3 1.4 0 .25 A;l -1.3 1.4 0 -.8 2.5 0 .25 A;l -.8 2.5 0 .3 2.8 0 .25 A;l .3 2.8 0 1.2 2.1 0 .25 A;l 1.2 2.1 0 1.2 .9 0 .25 A;l 1.2 .9 0 .4 .1 0 .25 A;l .4 .1 0 -1 .2 0 .25 A
sculptsphere|Stone sphere|o|stone|s 0 .6 0 .6 A
sculptspire|Twisted spire|o|metal|b 0 0 1.2 1.2 0 .2 conc;c 0 0 .4 .2 1.6 A .3;c .1 0 .3 1.6 3 A .2;c 0 .1 .2 3 5 A .03
lanternstone|Stone lantern|o|stone|c 0 0 .22 0 .15 A;c 0 0 .09 .15 .85 A;b 0 0 .4 .4 .85 .95 A;b 0 0 .25 .25 .95 1.25 lamp;c 0 0 .4 1.25 1.5 A .08
torii|Torii gate|o|paint|c -1.1 0 .11 0 2.6 A;c 1.1 0 .11 0 2.6 A;b 0 0 3.1 .22 2.6 2.8 A;b 0 0 3.3 .3 2.8 2.88 black;b 0 0 2.5 .14 2.1 2.25 A
zengravel|Raked gravel garden|o|rock|b 0 0 3.6 2.6 0 .05 cream;b 0 -.8 3.4 .04 .05 .07 stone;b 0 -.4 3.4 .04 .05 .07 stone;b 0 .4 3.4 .04 .05 .07 stone;b 0 .8 3.4 .04 .05 .07 stone;s -.8 .2 0 .5 A .45;s .5 .15 .2 .35 A .28;s 1 .12 -.6 .25 A .2
buddha|Seated Buddha|o|stone|b 0 0 1 .8 0 .5 A;s 0 .7 0 .5 A .25;s 0 1.05 0 .3 A .38;s 0 1.5 0 .16 A .2
shrinewayside|Wayside shrine|o|stone paint|b 0 0 .7 .6 0 .9 A;b 0 -.2 .7 .2 .9 1.6 A;b -.3 .1 .1 .4 .9 1.6 A;b .3 .1 .1 .4 .9 1.6 A;g 0 0 .9 .8 1.6 1.95 B;s 0 1.15 0 .12 brass .2
spirithouse|Spirit house|e|paint|b 0 0 .15 .15 0 1.2 white;b 0 0 .8 .7 1.2 1.3 A;b 0 0 .45 .4 1.3 1.75 cream;g 0 0 .75 .7 1.75 2.2 A;c .3 .25 .03 1.3 1.42 orange
prayerflags|Prayer flags|o||b -2 0 .06 .06 0 2.8 wood;b 2 0 .06 .06 0 2.8 wood;l -2 2.7 0 2 2.7 0 .02 white;b -1.5 0 .35 .02 2.35 2.7 blue;b -.9 0 .35 .02 2.35 2.7 white;b -.3 0 .35 .02 2.35 2.7 red;b .3 0 .35 .02 2.35 2.7 green;b .9 0 .35 .02 2.35 2.7 yellow;b 1.5 0 .35 .02 2.35 2.7 blue
cross|Stone cross|o|stone|b 0 0 1 1 0 .3 A;b 0 0 .7 .7 .3 .55 A;b 0 0 .25 .2 .55 2.8 A;b 0 0 1.1 .2 1.95 2.2 A
incense|Incense burner|o|metal|c 0 0 .3 .25 .75 A .42;b -.22 0 .08 .3 0 .25 A;b .22 0 .08 .3 0 .25 A;c -.1 0 .01 .75 1.05 red;c .1 .1 .01 .75 1.05 red
bellframe|Bell in a frame|o|wood|b -.9 0 .15 .15 0 2.5 A;b .9 0 .15 .15 0 2.5 A;b 0 0 2.1 .2 2.5 2.7 A;c 0 0 .4 1.2 2.1 brass .22;c 0 0 .03 2.1 2.5 iron
candlerack|Candle rack|w||b 0 0 1.2 .5 .6 .68 iron;b -.5 0 .05 .45 0 .6 iron;b .5 0 .05 .45 0 .6 iron;c -.4 0 .03 .68 .85 lamp;c -.1 .1 .03 .68 .9 lamp;c .2 0 .03 .68 .82 lamp;c .45 .1 .03 .68 .88 lamp
ablution|Ablution fountain|o|stone|c 0 0 1.1 0 1.1 A;c 0 0 1.5 0 .12 A;b 1.6 0 .35 .35 0 .4 A;b -1.6 0 .35 .35 0 .4 A;b 0 1.6 .35 .35 0 .4 A;b 0 -1.6 .35 .35 0 .4 A;c 0 0 2 2.4 2.9 dstone .2;c 0 0 .12 1.1 2.4 A
flagpole|Flagpole|o|paint|c 0 0 .25 0 .15 conc;c 0 0 .05 .15 7.5 white;b .65 0 1.2 .03 6.5 7.3 A
flagtriple|Three flagpoles|o|paint|b 0 0 4.4 .6 0 .15 conc;c -1.8 0 .05 .15 7 white;c 0 0 .05 .15 7.6 white;c 1.8 0 .05 .15 7 white;b -1.3 0 .9 .03 6.1 6.8 A;b .5 0 .9 .03 6.7 7.4 white;b 2.3 0 .9 .03 6.1 6.8 blue
totempole|Carved totem pole|o||c 0 0 .3 0 1.2 red;c 0 0 .3 1.2 2.2 green;c 0 0 .3 2.2 3.3 yellow;b 0 0 2 .15 2.8 3.1 blue;c 0 0 .28 3.3 4.2 white;l 0 3.8 .2 0 3.6 .7 .15 yellow
maypole|Maypole|o||c 0 0 .07 0 7 white;c 0 0 .6 6 6.1 leaf;l 0 6.9 0 1.6 .1 0 .03 red;l 0 6.9 0 -1.6 .1 0 .03 blue;l 0 6.9 0 0 .1 1.6 .03 yellow;l 0 6.9 0 0 .1 -1.6 .03 green
clockpost|Street clock|o|metal|c 0 0 .16 0 .6 A;c 0 0 .07 .6 3 A;w 0 3.35 0 .38 .22 A;w 0 3.35 0 .32 .25 white
menhir|Standing stone|n|rock|b 0 0 .7 .45 0 1.8 A
# Play
swings|Swing set|o|paint|l -1.6 0 .8 -1.6 2.2 0 .08 A;l -1.6 0 -.8 -1.6 2.2 0 .08 A;l 1.6 0 .8 1.6 2.2 0 .08 A;l 1.6 0 -.8 1.6 2.2 0 .08 A;l -1.6 2.2 0 1.6 2.2 0 .08 A;b -.7 0 .45 .18 .45 .49 black;b .7 0 .45 .18 .45 .49 black;l -.9 .48 0 -.9 2.2 0 .02 steel;l -.5 .48 0 -.5 2.2 0 .02 steel;l .5 .48 0 .5 2.2 0 .02 steel;l .9 .48 0 .9 2.2 0 .02 steel
slide|Slide|o|paint|l -1.1 1.5 0 1.2 .25 0 .06 A .45;b -1.35 0 .5 .5 1.4 1.5 A;b -1.55 .22 .05 .05 0 2.1 steel;b -1.55 -.22 .05 .05 0 2.1 steel;b -1.15 .22 .05 .05 0 1.4 steel;b -1.15 -.22 .05 .05 0 1.4 steel;b -1.55 0 .04 .4 .4 .45 steel;b -1.55 0 .04 .4 .85 .9 steel
slidetube|Tube slide tower|o|paint|b -1.2 0 1.3 1.3 1.7 1.82 wood;b -1.75 -.55 .1 .1 0 2.8 wood;b -1.75 .55 .1 .1 0 2.8 wood;b -.65 -.55 .1 .1 0 2.8 wood;b -.65 .55 .1 .1 0 2.8 wood;c -1.2 0 1.05 2.8 3.6 A 0;l -.6 2.1 0 1.7 .45 0 .7 A
seesaw|Seesaw|o|paint|l -1.5 .35 0 1.5 .85 0 .08 A .3;b 0 0 .25 .4 0 .55 iron;l -1.15 .4 0 -1.15 .75 0 .04 steel;l 1.15 .8 0 1.15 1.1 0 .04 steel
springrider|Spring rider|o|paint|c 0 0 .09 0 .4 steel;b 0 0 .75 .25 .4 .6 A;s .35 .8 0 .18 A;l .2 .75 -.2 .2 .75 .2 .04 black
roundabout|Playground roundabout|o|paint|c 0 0 1.1 .1 .2 A;c 0 0 .06 .2 .95 steel;l -.95 .85 0 .95 .85 0 .05 yellow;l 0 .85 -.95 0 .85 .95 .05 yellow;c .95 0 .03 .2 .85 yellow;c -.95 0 .03 .2 .85 yellow;c 0 .95 .03 .2 .85 yellow;c 0 -.95 .03 .2 .85 yellow
climbframe|Climbing frame|o|paint|b -1 -1 .06 .06 0 2.2 A;b 1 -1 .06 .06 0 2.2 A;b -1 1 .06 .06 0 2.2 A;b 1 1 .06 .06 0 2.2 A;b 0 -1 2 .06 .7 .76 A;b 0 1 2 .06 .7 .76 A;b -1 0 .06 2 1.1 1.16 A;b 1 0 .06 2 1.1 1.16 A;b 0 -1 2 .06 2.14 2.2 A;b 0 1 2 .06 2.14 2.2 A;b -1 0 .06 2 2.14 2.2 A;b 1 0 .06 2 2.14 2.2 A;b 0 0 2 .06 2.14 2.2 A
climbnet|Rope pyramid|o|paint|c 0 0 .1 0 4 steel;l 0 3.9 0 2 0 2 .05 A;l 0 3.9 0 -2 0 2 .05 A;l 0 3.9 0 2 0 -2 .05 A;l 0 3.9 0 -2 0 -2 .05 A;l 1.4 1.2 1.4 -1.4 1.2 1.4 .04 A;l 1.4 1.2 -1.4 -1.4 1.2 -1.4 .04 A;l 1.4 1.2 1.4 1.4 1.2 -1.4 .04 A;l -1.4 1.2 1.4 -1.4 1.2 -1.4 .04 A;l .7 2.5 .7 -.7 2.5 .7 .04 A;l .7 2.5 -.7 -.7 2.5 -.7 .04 A;l .7 2.5 .7 .7 2.5 -.7 .04 A;l -.7 2.5 .7 -.7 2.5 -.7 .04 A
playfort|Wooden play fort|o|wood paint|b 0 0 1.6 1.6 1.4 1.5 A;b -.75 -.75 .1 .1 0 2.9 A;b .75 -.75 .1 .1 0 2.9 A;b -.75 .75 .1 .1 0 2.9 A;b .75 .75 .1 .1 0 2.9 A;g 0 0 1.9 1.9 2.9 3.6 B;b 0 -.78 1.5 .05 1.5 2.1 A;l .8 1.4 0 2.6 .2 0 .06 B .45;l -.85 1.4 0 -1.6 0 0 .06 A .5
ropebridge|Rope bridge|o||b -1.8 0 .6 1 0 1 wood;b 1.8 0 .6 1 0 1 wood;l -1.5 .95 0 0 .75 0 .06 dwood .8;l 0 .75 0 1.5 .95 0 .06 dwood .8;l -1.5 1.7 .4 1.5 1.7 .4 .04 straw;l -1.5 1.7 -.4 1.5 1.7 -.4 .04 straw
sandpit|Sandpit|o|wood|b 0 0 2 2 0 .1 sand;b 0 -.95 2 .15 0 .25 A;b 0 .95 2 .15 0 .25 A;b -.95 0 .15 2 0 .25 A;b .95 0 .15 2 0 .25 A;c .3 .2 .15 .1 .3 red .1;c -.3 -.2 .25 .1 .4 sand 0
trampoline|Trampoline with net|o|paint|c 0 0 1.5 .78 .85 A;c 0 0 1.25 .85 .87 black;c 1.45 0 .03 0 2.5 steel;c .72 1.25 .03 0 2.5 steel;c -.72 1.25 .03 0 2.5 steel;c -1.45 0 .03 0 2.5 steel;c -.72 -1.25 .03 0 2.5 steel;c .72 -1.25 .03 0 2.5 steel
trampsmall|Small trampoline|o|paint|c 0 0 .95 .4 .47 A;c 0 0 .75 .47 .48 black;b .7 0 .05 .05 0 .4 steel;b -.7 0 .05 .05 0 .4 steel;b 0 .7 .05 .05 0 .4 steel;b 0 -.7 .05 .05 0 .4 steel
balancebeam|Balance beam|o|wood|b 0 0 2.6 .15 .3 .42 A;b -1.1 0 .15 .3 0 .3 A;b 1.1 0 .15 .3 0 .3 A
stumps|Stepping stumps|o||c -1 0 .2 0 .25 wood;c -.4 .25 .2 0 .4 wood;c .2 -.1 .2 0 .3 wood;c .8 .2 .2 0 .5 wood
hopscotch|Hopscotch court|o|paint|b 0 0 .45 .45 0 .03 A;b .5 -.24 .45 .45 0 .03 white;b .5 .24 .45 .45 0 .03 white;b 1 0 .45 .45 0 .03 A;b -.5 0 .45 .45 0 .03 white;b 1.5 -.24 .45 .45 0 .03 white;b 1.5 .24 .45 .45 0 .03 A;b -1 0 .45 .45 0 .03 A
tabletennis|Table-tennis table|o|paint|b 0 0 2.74 1.52 .72 .78 A;b 0 0 .04 1.7 .78 .93 white;b -.8 0 .1 1.1 0 .72 conc;b .8 0 .1 1.1 0 .72 conc
goal|Football goal|o||b -1.8 0 .1 .1 0 2 white;b 1.8 0 .1 .1 0 2 white;b 0 0 3.7 .1 2 2.1 white;l -1.8 2 0 -1.8 0 -1.1 .04 steel;l 1.8 2 0 1.8 0 -1.1 .04 steel;l -1.8 .02 -1.1 1.8 .02 -1.1 .04 steel
goalbig|Full-size goal|o||b -3.66 0 .12 .12 0 2.44 white;b 3.66 0 .12 .12 0 2.44 white;b 0 0 7.44 .12 2.44 2.56 white;l -3.66 2.4 0 -3.66 0 -2 .05 steel;l 3.66 2.4 0 3.66 0 -2 .05 steel;l -3.66 .03 -2 3.66 .03 -2 .05 steel
goalmini|Mini goal|o|paint|b -.6 0 .05 .05 0 .8 A;b .6 0 .05 .05 0 .8 A;b 0 0 1.25 .05 .8 .85 A;l -.6 .8 0 -.6 0 -.5 .03 A;l .6 .8 0 .6 0 -.5 .03 A;s .3 .11 .6 .11 white
hoop|Basketball hoop|e|paint|b 0 -.6 .15 .15 0 3.3 steel;l 0 3.2 -.6 0 3.2 -.05 .1 steel;b 0 0 1.8 .05 2.9 3.95 white;b 0 .03 .6 .02 3.1 3.5 A;c 0 .28 .23 3.03 3.07 orange
netcourt|Tennis net|o||b -5.5 0 .08 .08 0 1.07 iron;b 5.5 0 .08 .08 0 1.07 iron;b 0 0 11 .02 .1 .95 #4a4f55;b 0 0 11 .04 .95 1.02 white
toyballs|Scattered balls|o|paint|s -.6 .12 0 .12 A;s .3 .11 .4 .11 white;s .5 .09 -.4 .09 yellow
trike|Child's tricycle|o|paint|l -.25 .3 0 .3 .45 0 .07 A;w .3 .18 0 .18 .05 black;w -.25 .12 .2 .12 .05 black;w -.25 .12 -.2 .12 .05 black;l .3 .4 0 .28 .65 0 .04 A;l .28 .65 -.18 .28 .65 .18 .04 black
scooterkid|Kick scooter|o|paint|b 0 0 .6 .12 .1 .13 A;w .32 .08 0 .08 .04 black;w -.32 .08 0 .08 .04 black;l .32 .1 0 .25 .85 0 .04 steel;l .25 .85 -.18 .25 .85 .18 .04 A
gymbars|Outdoor pull-up bars|o|metal|c -1.5 0 .05 0 2.4 A;c 0 0 .05 0 2.4 A;c 1.5 0 .05 0 1.9 A;l -1.5 2.35 0 0 2.35 0 .05 A;l 0 1.85 0 1.5 1.85 0 .05 A
gymstepper|Outdoor cross-trainer|o|paint|b 0 0 .9 .5 0 .06 conc;c 0 0 .08 .06 1.4 A;l -.3 .4 .15 .3 .5 .15 .08 black;l -.3 .5 -.15 .3 .4 -.15 .08 black;l 0 .9 .2 .35 1.6 .2 .04 A;l 0 .9 -.2 .25 1.6 -.2 .04 A
gymbench|Outdoor sit-up bench|o|paint|l -.7 .35 0 .7 .65 0 .06 A .35;b -.5 0 .08 .4 0 .35 steel;b .5 0 .08 .4 0 .5 steel
skateramp|Skate ramp|o|wood|l -1 .05 0 .7 1.1 0 .1 A 2.2;b .9 0 .7 2.2 0 1.2 A;b -.1 0 1.4 2.2 0 .35 dwood;b .3 0 .6 2.2 .35 .75 dwood
skaterail|Skate rail and box|o|paint|b 0 0 2.4 .6 0 .4 conc;l -1.2 .75 .7 1.2 .75 .7 .06 A;b -1 .7 .05 .05 0 .75 A;b 1 .7 .05 .05 0 .75 A
petanque|Pétanque pitch|o||b 0 0 6 2.4 0 .04 sand;b 0 -1.2 6 .12 0 .16 wood;b 0 1.2 6 .12 0 .16 wood;s 1.6 .08 .2 .04 steel;s 1.9 .08 -.1 .04 steel;s 1.7 .07 0 .03 yellow
bouncycastle|Bouncy castle|o|paint|b 0 0 4 3.6 0 .5 A;b 0 -1.6 4 .4 .5 2.4 yellow;b -1.8 0 .4 3.6 .5 1.3 blue;b 1.8 0 .4 3.6 .5 1.3 blue;c -1.7 -1.5 .35 .5 3 A;c 1.7 -1.5 .35 .5 3 A;c -1.7 -1.5 .45 3 3.7 yellow 0;c 1.7 -1.5 .45 3 3.7 yellow 0
# Household & service
bin|Wheelie bin|w|paint|b 0 0 .55 .65 .1 1 A;b 0 0 .58 .7 1 1.07 A;w -.2 .1 -.3 .1 .1 black x;w .2 .1 -.3 .1 .1 black x
bins3|Recycling bin trio|w||b -.65 0 .55 .65 .05 1.05 green;b 0 0 .55 .65 .05 1.05 blue;b .65 0 .55 .65 .05 1.05 #54585c;b -.65 0 .58 .7 1.05 1.1 dleaf;b 0 0 .58 .7 1.05 1.1 black;b .65 0 .58 .7 1.05 1.1 black
dustbin|Metal dustbin|w||c 0 0 .22 0 .65 steel .25;c 0 0 .27 .65 .72 steel .1
binstore|Bin store|e|wood|b -1 0 .08 .9 0 1.4 A;b 1 0 .08 .9 0 1.4 A;b 0 -.42 2.08 .06 0 1.4 A;b -.5 0 .55 .6 0 1.05 green;b .4 0 .55 .6 0 1.05 #54585c
dumpster|Waste container|w|paint|b 0 0 1.35 1 .15 1.2 A;b 0 0 1.4 1.05 1.2 1.3 black;c -.5 .4 .08 0 .15 black;c .5 .4 .08 0 .15 black;c -.5 -.4 .08 0 .15 black;c .5 -.4 .08 0 .15 black
rubbishbags|Rubbish bags|w||s -.35 .28 0 .32 black .28;s .3 .25 .1 .3 black .25;s 0 .55 -.05 .28 #3b3f42 .22
acunit|Air-conditioning unit|w||b 0 0 .85 .35 .1 .75 white;w -.12 .42 .18 .25 .02 #54585c;b 0 0 .8 .3 0 .1 iron
heatpump|Heat pump|w||b 0 0 1.05 .45 .1 1.45 white;w 0 .45 .23 .28 .02 #54585c;w 0 1.05 .23 .28 .02 #54585c;b 0 0 1.1 .5 0 .1 conc
gasbottles|Gas bottles|w|paint|c -.2 0 .16 0 .85 A;c .2 0 .16 0 .85 A;c -.2 0 .06 .85 1 steel;c .2 0 .06 .85 1 steel
oiltank|Heating-oil tank|e||b 0 0 1.8 .75 .3 1.55 green;b -.6 0 .2 .75 0 .3 conc;b .6 0 .2 .75 0 .3 conc
gastank|Propane tank|e||l -.95 .75 0 .95 .75 0 .95 white;b -.6 0 .15 .7 0 .4 conc;b .6 0 .15 .7 0 .4 conc;c 0 0 .12 1.2 1.35 steel
generator|Generator|w|paint|b 0 0 1.4 .75 .1 1.05 A;b 0 0 1.5 .8 0 .1 iron;c .5 0 .05 1.05 1.35 iron
solarrack|Ground solar panels|o||l -1.6 .7 .1 1.6 .7 .1 .05 steel;l 0 .35 .6 0 1.45 -.6 .06 #24355a 3.2;b -1.2 -.3 .06 .06 0 1.1 steel;b 1.2 -.3 .06 .06 0 1.1 steel
satdish|Satellite dish|e||c 0 0 .05 0 1.4 steel;s 0 1.6 .05 .5 white .45;l 0 1.55 .3 0 1.75 .85 .03 steel
rotarydryer|Rotary clothes dryer|o|fabric|c 0 0 .04 0 2 steel;l 0 1.2 0 1.3 1.95 0 .03 steel;l 0 1.2 0 -1.3 1.95 0 .03 steel;l 0 1.2 0 0 1.95 1.3 .03 steel;l 0 1.2 0 0 1.95 -1.3 .03 steel;b .65 .65 .6 .02 1.15 1.9 A;b -.65 .65 .5 .02 1.3 1.9 white;b -.6 -.65 .02 .5 1.25 1.9 blue
clothesline|Clothes line|o|fabric|b -2 0 .08 .08 0 2 wood;b 2 0 .08 .08 0 2 wood;l -2 1.92 0 2 1.92 0 .02 white;b -1.3 0 .7 .02 1.1 1.9 A;b -.4 0 .6 .02 1.25 1.9 white;b .4 0 .5 .02 1.2 1.9 blue;b 1.2 0 .8 .02 .9 1.9 cream
airerstand|Folding clothes airer|o|fabric|l -.8 0 .3 .8 1 .3 .03 white;l -.8 1 .3 .8 0 .3 .03 white;b 0 0 1.7 .6 1 1.03 white;b -.3 .3 .4 .02 .5 1 A;b .35 .3 .5 .02 .45 1 cream
woodpile|Stacked firewood|w|wood|b 0 0 1.8 .45 0 1.2 A;b -.95 0 .08 .5 0 1.35 dwood;b .95 0 .08 .5 0 1.35 dwood;b 0 .23 1.7 .02 .35 .4 bark;b 0 .23 1.7 .02 .75 .8 bark
chopblock|Chopping block and axe|o||c 0 0 .3 0 .45 wood;l 0 .45 0 .4 .95 .1 .05 dwood;b .02 0 .18 .05 .43 .6 steel
compost|Compost bin|e|wood|b 0 -.5 1.1 .05 0 .95 A;b 0 .5 1.1 .05 0 .8 A;b -.53 0 .05 1 0 .95 A;b .53 0 .05 1 0 .95 A;b 0 0 1 .95 0 .6 mud
compostplastic|Compost dome|e||c 0 0 .42 0 .85 black .28;c 0 0 .28 .85 .95 #3d6b45
barrow|Wheelbarrow|o|paint|b .05 0 .85 .6 .35 .62 A;w -.6 .2 0 .2 .08 black;l .4 .45 .25 .95 .6 .25 .05 wood;l .4 .45 -.25 .95 .6 -.25 .05 wood;b .4 0 .05 .5 0 .35 iron
mower|Lawnmower|o|paint|b 0 0 .65 .5 .12 .35 A;b 0 0 .3 .3 .35 .5 black;w -.28 .12 .27 .12 .05 black;w -.28 .12 -.27 .12 .05 black;w .28 .12 .27 .12 .05 black;w .28 .12 -.27 .12 .05 black;l .3 .3 .2 .95 1 .2 .03 iron;l .3 .3 -.2 .95 1 -.2 .03 iron;l .95 1 -.2 .95 1 .2 .03 iron
ladder|Ladder|w||l -.2 0 .3 -.2 2.6 -.15 .06 steel;l .2 0 .3 .2 2.6 -.15 .06 steel;b 0 .22 .4 .04 .45 .49 steel;b 0 .12 .4 .04 1 1.04 steel;b 0 .03 .4 .04 1.55 1.59 steel;b 0 -.07 .4 .04 2.1 2.14 steel
toolrack|Spade, fork and rake|w||l -.2 0 .15 -.2 1.2 -.05 .04 wood;b -.2 .15 .18 .03 0 .25 steel;l .05 0 .15 .05 1.2 -.05 .04 wood;b .05 .15 .18 .03 0 .22 iron;l .3 0 .15 .3 1.5 -.05 .04 wood;b .3 .15 .4 .05 0 .06 iron
wateringcan|Watering can|o|metal|c 0 0 .12 0 .28 A;l .1 .1 0 .35 .32 0 .03 A;l -.1 .27 0 .1 .4 0 .03 A
letterbox|Letterbox on a post|e|paint|b 0 0 .09 .09 0 1.05 wood;b 0 0 .25 .45 1.05 1.3 A;b .14 0 .02 .12 1.25 1.42 red
boots|Boots by the door|w|paint|b -.08 0 .1 .28 0 .1 A;b -.08 -.08 .1 .12 .1 .35 A;b .1 0 .1 .28 0 .1 A;b .1 -.08 .1 .12 .1 .35 A
toolbox|Workbench|w|wood|b 0 0 1.8 .65 .8 .88 A;b -.8 0 .1 .55 0 .8 A;b .8 0 .1 .55 0 .8 A;b 0 0 1.6 .5 .2 .25 A;b -.4 0 .4 .25 .88 1.1 red;b .6 .1 .2 .2 .88 1.05 iron
sawhorse|Sawhorses with planks|o||l -.7 0 -.3 -.7 .7 0 .07 wood;l -.7 0 .3 -.7 .7 0 .07 wood;l .7 0 -.3 .7 .7 0 .07 wood;l .7 0 .3 .7 .7 0 .07 wood;b 0 0 2.4 .3 .7 .8 straw
doghouse|Kennel|e|paint|b 0 0 .8 1 0 .7 A;g 0 0 .95 1.15 .7 1.1 dstone;b 0 .51 .35 .03 .02 .5 black
dogbowl|Pet bowls|w|paint|c -.15 0 .1 0 .07 A;c .15 0 .1 0 .07 steel
hutch|Rabbit hutch|e|wood|b 0 0 1.4 .6 .35 .95 A;b 0 .31 .8 .02 .42 .88 steel;b 0 0 1.5 .7 .95 1.02 dstone;b -.6 0 .08 .5 0 .35 A;b .6 0 .08 .5 0 .35 A
coop|Chicken coop with run|e|wood|b -1 0 1.1 1.2 .4 1.5 A;g -1 0 1.3 1.4 1.5 2 red;l -.4 .45 0 .3 0 0 .04 dwood .3;b .6 -.6 2 .05 0 1.1 straw;b .6 .6 2 .05 0 .08 dwood;b 1.6 0 .05 1.2 0 1.1 dwood;b .6 .6 2 .05 1.05 1.1 dwood;s .5 .22 .1 .16 white;s 1 .22 -.2 .16 rust
hens|Hens|o||s -.4 .25 0 .17 white .14;s -.24 .42 0 .07 red;s .3 .25 .3 .17 rust .14;s .46 .42 .3 .07 red;s .1 .25 -.4 .17 #3b3431 .14
dog|Dog lying down|o||b 0 0 .65 .25 .05 .3 #a57a4a;s .4 .3 .05 .13 #a57a4a;b -.4 0 .3 .05 .1 .15 #a57a4a
cat|Cat sitting|o||c 0 0 .1 0 .28 #56514b .06;s 0 .34 .03 .08 #56514b;l -.05 .04 0 -.35 .06 .1 .04 #56514b
beehives|Beehives|e|paint|b -.7 0 .45 .5 .25 .9 A;b .1 0 .45 .5 .25 1.1 white;b .9 0 .45 .5 .25 .8 A;b -.7 0 .5 .55 .9 .96 steel;b .1 0 .5 .55 1.1 1.16 steel;b .9 0 .5 .55 .8 .86 steel;b .1 0 2.1 .4 0 .25 dwood
birdfeeder|Bird table|o|wood|b 0 0 .07 .07 0 1.4 A;b 0 0 .45 .45 1.4 1.45 A;b -.18 0 .03 .03 1.45 1.7 A;b .18 0 .03 .03 1.45 1.7 A;g 0 0 .5 .5 1.7 1.9 dstone
insecthotel|Insect hotel|e|wood|b 0 0 .8 .25 .3 1.3 A;b 0 .13 .7 .02 .4 .75 straw;b 0 .13 .7 .02 .85 1.2 bark;g 0 0 1 .35 1.3 1.6 red;b -.3 0 .07 .07 0 .3 A;b .3 0 .07 .07 0 .3 A
dovecote|Dovecote|o||c 0 0 .08 0 2.4 white;c 0 0 .4 2.4 3.1 white;c 0 0 .55 3.1 3.6 dstone 0;c 0 0 .5 2.35 2.4 white
scarecrow|Scarecrow|o|fabric|b 0 0 .07 .07 0 1.6 wood;b 0 0 1.3 .06 1.2 1.27 wood;b 0 0 .45 .2 .75 1.3 A;s 0 1.5 0 .15 straw;c 0 0 .27 1.6 1.63 dwood;c 0 0 .13 1.63 1.8 dwood
+|in a dress|c 0 0 .45 0 1.2 red .15;l -.8 1.3 0 .8 1.3 0 .1 wood;b 0 0 .4 .2 1 1.5 blue;s 0 1.7 0 .17 straw;c 0 0 .3 1.8 1.84 black;c 0 0 .15 1.84 2.1 black
sofaold|Abandoned sofa|e|fabric|b 0 0 1.8 .8 0 .4 A;b 0 -.32 1.8 .2 .4 .8 A;b -.82 0 .18 .8 .4 .6 A;b .82 0 .18 .8 .4 .6 A
fridgeold|Old fridge|w||b 0 0 .6 .6 0 1.6 white;b 0 .31 .58 .02 1.1 1.12 steel
bricks|Stack of bricks|e|stone|b 0 0 1 .8 0 .7 brick;b .2 0 .5 .6 .7 .85 brick;b .9 .1 .4 .4 0 .2 A
mixer|Cement mixer|o||s .1 .95 0 .42 orange .5;b 0 0 .7 .6 .1 .2 iron;l -.3 .1 .3 0 .8 .3 .06 iron;l -.3 .1 -.3 0 .8 -.3 .06 iron;w -.35 .15 .3 .15 .06 black;w -.35 .15 -.3 .15 .06 black
sandheap|Heap of sand|o||c 0 0 1.2 0 .8 sand 0
gravelheap|Heap of gravel|o||c 0 0 1.3 0 .85 dstone 0
tarpstack|Tarpaulin-covered pile|e|paint|b 0 0 1.8 1.1 0 .8 A;g 0 0 1.85 1.15 .8 1.05 A;s -.8 .1 .55 .12 brick;s .8 .1 .55 .12 brick
boatrailer|Boat on a trailer|e|paint|b 0 0 4 1.5 .5 1.1 white;l 2 .8 0 2.9 1.05 0 .5 white;b 0 0 4 1.55 .75 .85 A;b .3 0 1 1 1.1 1.7 glass;w -.4 .3 .85 .3 .18 black;w -.4 .3 -.85 .3 .18 black;l 1.5 .4 0 3.2 .4 0 .08 steel
trailer|Small trailer|e|paint|b 0 0 1.8 1.2 .45 .85 A;w 0 .28 .7 .28 .15 black;w 0 .28 -.7 .28 .15 black;l .9 .45 0 1.9 .4 0 .07 iron
canoe|Canoe on trestles|e|paint|b 0 0 3.4 .7 .65 .95 A;l 1.7 .85 0 2.2 .95 0 .25 A;l -1.7 .85 0 -2.2 .95 0 .25 A;b -1 0 .08 .8 0 .65 wood;b 1 0 .08 .8 0 .65 wood
# Bicycles, cars & other vehicles
bike|Bicycle|w|paint|w -.52 .34 0 .34 .04 black;w .52 .34 0 .34 .04 black;l -.52 .34 0 -.15 .8 0 .04 A;l -.15 .8 0 .4 .8 0 .04 A;l 0 .34 0 .4 .8 0 .04 A;l .52 .34 0 .38 1 0 .04 A;l .38 1 -.25 .38 1 .25 .03 black;b -.17 0 .25 .14 .92 .97 black
bikerack|Bike hoops with bikes|e|paint paint|l -.9 0 -.3 -.9 .8 -.3 .05 steel;l -.9 .8 -.3 -.9 .8 .3 .05 steel;l -.9 .8 .3 -.9 0 .3 .05 steel;l .1 0 -.3 .1 .8 -.3 .05 steel;l .1 .8 -.3 .1 .8 .3 .05 steel;l .1 .8 .3 .1 0 .3 .05 steel;w -.7 .34 .52 .34 .04 black x;w -.7 .34 -.52 .34 .04 black x;l -.7 .75 .4 -.7 .75 -.2 .05 A;l -.7 .34 .1 -.7 .75 .4 .05 A;w .3 .34 .52 .34 .04 black x;w .3 .34 -.52 .34 .04 black x;l .3 .75 .4 .3 .75 -.2 .05 B;l .3 .34 .1 .3 .75 .4 .05 B
bikehoops|Bike hoops|o|metal|l -.8 0 -.35 -.8 .8 -.35 .05 A;l -.8 .8 -.35 -.8 .8 .35 .05 A;l -.8 .8 .35 -.8 0 .35 .05 A;l 0 0 -.35 0 .8 -.35 .05 A;l 0 .8 -.35 0 .8 .35 .05 A;l 0 .8 .35 0 0 .35 .05 A;l .8 0 -.35 .8 .8 -.35 .05 A;l .8 .8 -.35 .8 .8 .35 .05 A;l .8 .8 .35 .8 0 .35 .05 A
bikeshelter|Cycle shelter|e|metal|b -1.9 -.8 .08 .08 0 2.2 A;b 1.9 -.8 .08 .08 0 2.2 A;b 0 -.85 4 .04 .4 2 glass;b 0 0 4.2 2 2.2 2.28 A;w -1.2 .34 .5 .34 .04 black x;w -1.2 .34 -.45 .34 .04 black x;l -1.2 .75 .4 -1.2 .75 -.3 .06 red;w 0 .34 .5 .34 .04 black x;w 0 .34 -.45 .34 .04 black x;l 0 .75 .4 0 .75 -.3 .06 blue;w 1.1 .34 .5 .34 .04 black x;w 1.1 .34 -.45 .34 .04 black x;l 1.1 .75 .4 1.1 .75 -.3 .06 green
bikeshare|Bike-share dock|o|paint|b 0 0 3.6 .3 0 .08 steel;b -1.75 0 .4 .25 0 1.9 A;w -.9 .34 .45 .34 .04 black x;w -.9 .34 -.45 .34 .04 black x;l -.9 .7 .4 -.9 .7 -.3 .1 A;w 0 .34 .45 .34 .04 black x;w 0 .34 -.45 .34 .04 black x;l 0 .7 .4 0 .7 -.3 .1 A;w .9 .34 .45 .34 .04 black x;w .9 .34 -.45 .34 .04 black x;l .9 .7 .4 .9 .7 -.3 .1 A
cargobike|Cargo bike|o|paint|w -.9 .33 0 .33 .05 black;w 1 .25 0 .25 .05 black;b .35 0 .8 .55 .3 .75 A;l -.9 .33 0 -.45 .85 0 .05 iron;l -.45 .6 0 .3 .4 0 .05 iron;b -.6 0 .25 .16 .9 .96 black;l 0 .5 0 -.1 1.05 0 .04 iron;l -.1 1.05 -.28 -.1 1.05 .28 .04 black
escooter|Electric scooter|o|paint|b 0 0 .85 .16 .14 .22 A;w .5 .11 0 .11 .06 black;w -.48 .11 0 .11 .06 black;l .5 .15 0 .38 1.15 0 .05 iron;l .38 1.15 -.22 .38 1.15 .22 .04 black
motorbike|Motorcycle|o|paint|w -.7 .31 0 .31 .13 black;w .7 .31 0 .31 .1 black;b 0 0 .55 .3 .3 .65 steel;b .12 0 .5 .28 .65 .95 A;b -.4 0 .6 .28 .72 .85 black;l .7 .31 0 .42 1 0 .07 steel;l .42 1.05 -.33 .42 1.05 .33 .04 black
moped|Moped|o|paint|w -.55 .22 0 .22 .1 black;w .6 .22 0 .22 .1 black;b -.4 0 .65 .28 .3 .75 A;b -.38 0 .6 .26 .75 .83 black;b .08 0 .45 .28 .2 .27 A;l .55 .3 0 .38 1 0 .16 A;l .38 1.02 -.3 .38 1.02 .3 .04 black
rickshaw|Cycle rickshaw|o|paint|w 1 .34 0 .34 .05 black;w -.6 .34 .5 .34 .05 black;w -.6 .34 -.5 .34 .05 black;b -.6 0 .7 .85 .5 .65 A;b -.95 0 .08 .85 .65 1.2 A;b -.6 0 1 1 1.85 1.92 A;l -1 .65 .45 -1 1.85 .45 .04 brass;l -1 .65 -.45 -1 1.85 -.45 .04 brass;l -.6 .4 0 1 .4 0 .05 iron;l .3 .4 0 .3 .9 0 .05 iron;l 1 .34 0 .85 1.05 0 .05 iron
autorick|Auto rickshaw|o|paint|b -.25 0 1.9 1.25 .3 1 A;l .7 .65 0 1.25 .6 0 .75 A;b -.35 0 1.8 1.3 1.65 1.75 black;b -1.15 0 .06 1.2 1 1.65 black;l .55 1 .55 .5 1.65 .55 .05 A;l .55 1 -.55 .5 1.65 -.55 .05 A;w 1.05 .22 0 .22 .12 black;w -.75 .22 .58 .22 .12 black;w -.75 .22 -.58 .22 .12 black
carhatch|Hatchback|o|car|b 0 0 3.9 1.7 .28 .85 A;b -.3 0 2.2 1.5 .85 1.42 glass;b -.35 0 1.9 1.45 1.42 1.47 A;w -1.2 .32 .75 .32 .22 tyre;w -1.2 .32 -.75 .32 .22 tyre;w 1.2 .32 .75 .32 .22 tyre;w 1.2 .32 -.75 .32 .22 tyre;b 1.94 0 .04 1.4 .55 .7 lamp;b -1.94 0 .04 1.4 .6 .72 red
carsaloon|Saloon car|o|car|b 0 0 4.6 1.8 .28 .85 A;b -.15 0 2.2 1.55 .85 1.38 glass;b -.15 0 1.8 1.5 1.38 1.43 A;w -1.4 .33 .8 .33 .22 tyre;w -1.4 .33 -.8 .33 .22 tyre;w 1.4 .33 .8 .33 .22 tyre;w 1.4 .33 -.8 .33 .22 tyre;b 2.29 0 .04 1.5 .55 .7 lamp;b -2.29 0 .04 1.5 .6 .72 red
carestate|Estate car|o|car|b 0 0 4.7 1.8 .28 .88 A;b -.6 0 3.1 1.55 .88 1.43 glass;b -.65 0 2.9 1.5 1.43 1.48 A;w -1.45 .33 .8 .33 .22 tyre;w -1.45 .33 -.8 .33 .22 tyre;w 1.45 .33 .8 .33 .22 tyre;w 1.45 .33 -.8 .33 .22 tyre;b 2.34 0 .04 1.5 .55 .7 lamp;b -2.34 0 .04 1.5 .7 .85 red
carsuv|SUV|o|car|b 0 0 4.6 1.9 .4 1.05 A;b -.4 0 3 1.7 1.05 1.68 glass;b -.45 0 2.8 1.65 1.68 1.74 A;w -1.4 .38 .84 .38 .24 tyre;w -1.4 .38 -.84 .38 .24 tyre;w 1.4 .38 .84 .38 .24 tyre;w 1.4 .38 -.84 .38 .24 tyre;b 2.29 0 .04 1.6 .75 .92 lamp;b -2.29 0 .04 1.6 .8 .95 red
carpickup|Pickup|o|car|b 0 0 5.2 1.9 .45 1 A;b .35 0 1.8 1.7 1 1.65 glass;b .3 0 1.6 1.65 1.65 1.72 A;b -1.6 0 1.9 1.7 1 1.05 black;b -1.6 .9 1.95 .08 1 1.25 A;b -1.6 -.9 1.95 .08 1 1.25 A;w -1.6 .38 .84 .38 .24 tyre;w -1.6 .38 -.84 .38 .24 tyre;w 1.7 .38 .84 .38 .24 tyre;w 1.7 .38 -.84 .38 .24 tyre
carvan|Delivery van|o|car|b -.5 0 4.2 2 .4 2.4 A;b 2.05 0 .9 1.95 .4 1.25 A;b 1.75 0 .6 1.8 1.25 2 glass;w -1.6 .35 .88 .35 .24 tyre;w -1.6 .35 -.88 .35 .24 tyre;w 1.7 .35 .88 .35 .24 tyre;w 1.7 .35 -.88 .35 .24 tyre
cartaxi|Taxi|o||b 0 0 4.6 1.8 .28 .85 yellow;b -.15 0 2.2 1.55 .85 1.38 glass;b -.15 0 1.8 1.5 1.38 1.43 yellow;b -.15 0 .25 .7 1.43 1.6 white;b 0 0 4.3 1.82 .6 .68 black;w -1.4 .33 .8 .33 .22 tyre;w -1.4 .33 -.8 .33 .22 tyre;w 1.4 .33 .8 .33 .22 tyre;w 1.4 .33 -.8 .33 .22 tyre
carcity|Microcar|o|car|b 0 0 2.7 1.55 .28 .85 A;b -.15 0 1.7 1.4 .85 1.5 glass;b -.2 0 1.4 1.35 1.5 1.55 A;w -.85 .28 .68 .28 .18 tyre;w -.85 .28 -.68 .28 .18 tyre;w .85 .28 .68 .28 .18 tyre;w .85 .28 -.68 .28 .18 tyre
carcovered|Car under a cover|o||b 0 0 4.4 1.85 .05 .9 #a9adb0;b -.2 0 2.4 1.6 .9 1.4 #a9adb0
carwreck|Rusting car|o||b 0 0 4.3 1.75 .05 .7 rust;b -.1 0 2 1.5 .7 1.2 #6e5a4c;b 1.6 0 1 1.6 .7 .74 black;b -1.3 .85 .55 .1 0 .3 tyre
camper|Camper van|o|paint|b -.6 0 4.6 2.2 .45 2.8 white;b 2.15 0 1.1 2 .45 1.4 white;b 1.8 0 .8 1.9 1.4 2 glass;b -.6 0 4.62 2.22 1.1 1.35 A;b -.8 1.11 .9 .02 1.6 2.1 glass;w -1.7 .36 .95 .36 .25 tyre;w -1.7 .36 -.95 .36 .25 tyre;w 1.8 .36 .95 .36 .25 tyre;w 1.8 .36 -.95 .36 .25 tyre
caravan|Caravan|e|paint|b 0 0 4.4 2.1 .4 2.4 white;b 0 0 4.42 2.12 .9 1.05 A;b .8 1.06 1.2 .02 1.4 2 glass;b -.9 1.06 .65 .02 .5 2.2 steel;w 0 .32 1 .32 .18 tyre;w 0 .32 -1 .32 .18 tyre;l 2.2 .45 0 3.2 .45 0 .08 steel
foodtruck|Food truck|o|paint|b -.4 0 4.6 2.1 .5 2.7 A;b 2.35 0 .9 2 .5 1.9 A;b 2.5 0 .65 1.8 1.4 1.95 glass;b -.5 1.06 2.4 .03 1.3 2.2 black;l -1.7 2.35 1.35 .7 2.35 1.35 .05 white .6;b -.5 1.2 2.4 .3 1.2 1.26 steel;w -1.6 .38 .92 .38 .24 tyre;w -1.6 .38 -.92 .38 .24 tyre;w 1.9 .38 .92 .38 .24 tyre;w 1.9 .38 -.92 .38 .24 tyre
lorry|Box lorry|o|paint|b -1 0 6 2.45 1 3.5 white;b 2.9 0 1.7 2.4 .6 2.7 A;b 3.6 0 .35 2.1 1.6 2.45 glass;b -.4 0 7.6 1 .6 1 iron;b -1 0 6.02 2.47 1.5 1.9 A;w -2.6 .48 1 .48 .35 tyre;w -2.6 .48 -1 .48 .35 tyre;w 2.7 .48 1 .48 .35 tyre;w 2.7 .48 -1 .48 .35 tyre
artic|Articulated trailer|o|paint|b 0 0 12 2.5 1.1 3.9 A;b 0 0 11.5 1 .8 1.1 iron;w -4.6 .5 1 .5 .35 tyre;w -4.6 .5 -1 .5 .35 tyre;w -3.4 .5 1 .5 .35 tyre;w -3.4 .5 -1 .5 .35 tyre;b 3.5 .8 .15 .15 0 .8 steel;b 3.5 -.8 .15 .15 0 .8 steel
tipper|Tipper truck|o|paint|b -1 0 4.6 2.4 1.1 2.4 A;b 2.4 0 1.7 2.4 .6 2.6 yellow;b 3.1 0 .35 2.1 1.6 2.35 glass;b -.2 0 6.4 1 .6 1.1 iron;c -1 0 1.1 2.3 2.8 mud 0;w -2.2 .5 1 .5 .35 tyre;w -2.2 .5 -1 .5 .35 tyre;w -1 .5 1 .5 .35 tyre;w -1 .5 -1 .5 .35 tyre;w 2.3 .5 1 .5 .35 tyre;w 2.3 .5 -1 .5 .35 tyre
minibus|Minibus|o|paint|b 0 0 5.9 2 .45 1.3 A;b 0 0 5.7 1.95 1.3 2.1 glass;b 0 0 5.8 2 2.1 2.45 white;w -1.8 .36 .88 .36 .24 tyre;w -1.8 .36 -.88 .36 .24 tyre;w 1.9 .36 .88 .36 .24 tyre;w 1.9 .36 -.88 .36 .24 tyre
ambulance|Ambulance|o||b -.6 0 4.2 2.1 .5 2.7 white;b 2.1 0 1.3 2 .5 1.4 white;b 1.8 0 .7 1.85 1.4 2.2 glass;b -.3 0 5 2.12 1.1 1.35 red;b 1.4 0 .3 1.4 2.7 2.85 blue;b -.8 1.07 .7 .02 1.7 1.9 red;b -.8 1.07 .2 .02 1.45 2.15 red;w -1.6 .37 .92 .37 .24 tyre;w -1.6 .37 -.92 .37 .24 tyre;w 1.8 .37 .92 .37 .24 tyre;w 1.8 .37 -.92 .37 .24 tyre
fireengine|Fire engine|o||b -.8 0 5.8 2.45 .7 2.9 red;b 3 0 1.8 2.45 .7 2.8 red;b 3.75 0 .35 2.2 1.6 2.6 glass;b -.8 0 5.82 2.47 1.2 1.4 lamp;l -3.4 3.1 0 2.4 3.1 0 .4 steel;b 3 0 .3 1.8 2.8 2.95 blue;w -2.4 .5 1 .5 .35 tyre;w -2.4 .5 -1 .5 .35 tyre;w 2.7 .5 1 .5 .35 tyre;w 2.7 .5 -1 .5 .35 tyre
policecar|Police car|o||b 0 0 4.7 1.8 .28 .88 white;b -.5 0 2.8 1.55 .88 1.43 glass;b -.5 0 2.5 1.5 1.43 1.48 white;b 0 0 4.4 1.82 .55 .75 blue;b -.3 0 .25 1.2 1.48 1.62 blue;w -1.45 .33 .8 .33 .22 tyre;w -1.45 .33 -.8 .33 .22 tyre;w 1.45 .33 .8 .33 .22 tyre;w 1.45 .33 -.8 .33 .22 tyre
golfcart|Golf buggy|o|paint|b 0 0 2.4 1.2 .3 .65 A;b -.3 0 .7 1.1 .65 .8 cream;b -.62 0 .1 1.1 .8 1.2 cream;b -.1 0 1.8 1.25 1.85 1.92 white;l .7 .65 .55 .55 1.85 .55 .04 iron;l .7 .65 -.55 .55 1.85 -.55 .04 iron;l -.9 .65 .55 -.8 1.85 .55 .04 iron;l -.9 .65 -.55 -.8 1.85 -.55 .04 iron;w -.8 .22 .52 .22 .16 tyre;w -.8 .22 -.52 .22 .16 tyre;w .8 .22 .52 .22 .16 tyre;w .8 .22 -.52 .22 .16 tyre
# Street furniture
litterbin|Litter bin|o|metal|c 0 0 .24 0 .95 A;c 0 0 .27 .95 1.02 A;c 0 0 .14 1.02 1.03 black
+|square|b 0 0 .5 .5 0 .95 A;b 0 0 .54 .54 .95 1.02 black;b 0 .26 .3 .01 .7 .85 black
litterbinopen|Post-mounted bin|o|paint|c 0 0 .04 0 1.2 steel;c 0 .22 .17 .45 1 A .2
bigbelly|Solar compactor bin|o|paint|b 0 0 .65 .7 0 1.35 A;b 0 0 .6 .6 1.35 1.4 #24355a;b 0 .36 .5 .02 .95 1.15 black
recyclebank|Bottle bank|o|paint|b 0 0 1.4 1.2 0 1.5 A;s 0 1.5 0 .68 A .4;w -.3 1.25 .6 .13 .06 black;w .3 1.25 .6 .13 .06 black
clothesbank|Clothes bank|o|paint|b 0 0 1.15 1.1 0 1.9 A;b 0 .56 .8 .03 1.2 1.55 steel;g 0 0 1.15 1.1 1.9 2.1 A
bollard|Bollard|o|metal|c 0 0 .08 0 .95 A;c 0 0 .1 .95 1.02 steel
bollardstone|Stone bollard|o|stone|c 0 0 .18 0 .7 A .15;s 0 .72 0 .17 A
bollardball|Concrete ball|o|stone|s 0 .25 0 .27 A
hydrant|Fire hydrant|o|paint|c 0 0 .12 0 .6 A;s 0 .62 0 .13 A;l -.2 .42 0 .2 .42 0 .11 A;l 0 .42 0 0 .42 .2 .12 A
postbox|Post box|o|paint|c 0 0 .23 0 1.35 A;c 0 0 .27 1.35 1.5 A .18;b 0 .23 .25 .03 1.12 1.18 black
postboxleg|Letter box on legs|o|paint|b 0 0 .55 .45 .55 1.25 A;l -.25 1.3 0 .25 1.3 0 .3 A;b -.2 0 .06 .35 0 .55 iron;b .2 0 .06 .35 0 .55 iron
phonebox|Telephone box|o|paint|b 0 0 .9 .9 0 2.3 A;b 0 0 .92 .7 .5 1.95 glass;b 0 0 .7 .92 .5 1.95 glass;b 0 0 .95 .95 2.3 2.45 A
parkmeter|Parking meter|o|metal|c 0 0 .04 0 1.1 steel;b 0 0 .18 .14 1.1 1.4 A;s 0 1.4 0 .09 glass
ticketmachine|Ticket machine|o|paint|b 0 0 .35 .3 0 1.6 A;b 0 .16 .25 .02 1.1 1.4 glass;b 0 0 .4 .3 1.6 1.65 #24355a;c 0 0 .03 1.6 2.3 steel;b 0 0 .4 .03 2.1 2.5 blue
evcharger|EV charger|o|paint|b 0 0 .4 .3 0 1.7 A;b 0 .16 .28 .02 1.15 1.5 black;l .2 1.1 .1 .35 .4 .2 .04 black
busshelter|Bus shelter|e|metal|b 0 -.65 3.6 .05 .3 2.2 glass;b -1.78 0 .05 1.3 .3 2.2 glass;b -1.75 .6 .08 .08 0 2.35 A;b 1.75 .6 .08 .08 0 2.35 A;b -1.75 -.65 .08 .08 0 2.35 A;b 1.75 -.65 .08 .08 0 2.35 A;b 0 0 3.9 1.6 2.35 2.45 A;b 0 -.4 2.2 .35 .42 .47 wood;b 1.78 0 .1 1.2 .4 2.1 white
busstop|Bus stop pole|o|paint|c 0 0 .04 0 2.7 steel;b .2 0 .45 .04 2.1 2.7 A;b 0 0 .35 .05 1.1 1.7 white
bench2sided|Double-sided bench|o|wood metal|b 0 .35 1.8 .4 .42 .47 A;b 0 -.35 1.8 .4 .42 .47 A;b 0 0 1.8 .06 .5 .9 A;b -.75 0 .07 1 0 .42 B;b .75 0 .07 1 0 .42 B
kiosk|News kiosk|o|paint|b 0 0 2.4 1.8 0 2.3 A;b 0 .92 1.8 .04 1 2 black;b 0 1.2 2.4 .7 2.15 2.22 A;c 0 0 1.7 2.3 2.9 dstone .3;b 0 1.05 1.9 .25 .9 .96 wood
kioskflower|Flower stall|o|fabric flower|b 0 -.4 2.4 .8 0 .5 wood;b 0 .25 2.4 .5 0 .25 wood;b 0 0 2.7 1.8 2.2 2.28 A;b -1.2 -.8 .06 .06 0 2.2 iron;b 1.2 -.8 .06 .06 0 2.2 iron;b -1.2 .8 .06 .06 0 2.2 iron;b 1.2 .8 .06 .06 0 2.2 iron;s -.8 .7 -.4 .33 B .28;s 0 .7 -.4 .33 yellow .28;s .8 .7 -.4 .33 B .28;s -.4 .42 .25 .25 white .2;s .4 .42 .25 .25 B .2
kioskicecream|Ice-cream cart|o|paint|b 0 0 1.3 .75 .35 1 A;b 0 0 1.4 .85 1 1.05 white;w -.4 .3 .4 .3 .05 black;w -.4 .3 -.4 .3 .05 black;c 0 0 .03 1.05 2.2 white;c 0 0 1 2.1 2.45 A 0;c .5 0 .12 1.05 1.4 straw .02
adcolumn|Advertising column|o|paint|c 0 0 .65 0 .3 stone;c 0 0 .6 .3 2.8 cream;c 0 0 .62 1 1.8 A;c 0 0 .75 2.8 2.95 iron;c 0 0 .6 2.95 3.5 iron 0
adpanel|Lit poster panel|o|paint|b 0 0 1.3 .18 .4 2.4 iron;b 0 0 1.15 .2 .55 2.25 A;b 0 0 .3 .15 0 .4 iron
infomap|Map board|o|wood paint|b -.7 0 .1 .1 0 2 A;b .7 0 .1 .1 0 2 A;b 0 0 1.4 .06 .9 1.85 B;b 0 .04 1.2 .02 1 1.75 cream;g 0 0 1.7 .4 2 2.25 dwood
fingerpost|Finger post|o|metal|c 0 0 .05 0 2.7 A;b .45 0 .8 .04 2.2 2.38 white;b -.4 0 .7 .04 2.42 2.6 white;b 0 .4 .04 .7 1.96 2.14 white
infototem|Wayfinding totem|o|paint|b 0 0 .6 .15 0 2.2 iron;b 0 .08 .5 .02 .9 1.9 white;b 0 0 .62 .17 1.95 2.2 A
noticeboard|Notice board|o|wood|b -.55 0 .08 .08 0 1.9 A;b .55 0 .08 .08 0 1.9 A;b 0 0 1.2 .08 .9 1.8 A;b -.25 .05 .4 .01 1.1 1.65 white;b .25 .05 .3 .01 1.2 1.6 yellow
aboard|Sandwich board|o|paint|l 0 0 .25 0 1 0 .03 A .55;l 0 0 -.25 0 1 0 .03 A .55
barrier|Crowd barrier|o||b -1.1 0 .04 .5 0 .05 steel;b 1.1 0 .04 .5 0 .05 steel;b 0 0 2.3 .04 1.02 1.07 steel;b 0 0 2.3 .04 .2 .24 steel;b -1.13 0 .04 .04 0 1.07 steel;b 1.13 0 .04 .04 0 1.07 steel;b -.55 0 .02 .02 .2 1.05 steel;b 0 0 .02 .02 .2 1.05 steel;b .55 0 .02 .02 .2 1.05 steel
railing|Pedestrian guard rail|o|metal|b 0 0 2 .05 1 1.06 A;b 0 0 2 .04 .15 .2 A;b -.98 0 .05 .05 0 1.06 A;b .98 0 .05 .05 0 1.06 A;b -.5 0 .02 .02 .15 1 A;b 0 0 .02 .02 .15 1 A;b .5 0 .02 .02 .15 1 A
utilbox|Utility cabinet|o|paint|b 0 0 1.1 .4 .08 1.25 A;b 0 0 1.15 .45 0 .08 conc;b 0 .21 .02 .01 .15 1.2 black
utilboxart|Painted utility cabinet|o|paint paint|b 0 0 1.1 .45 0 1.3 A;b .2 0 .5 .47 .3 .9 B;b -.35 0 .25 .47 .6 1.2 white
transformer|Pad-mounted transformer|e||b 0 0 1.6 1.4 .1 1.5 green;b 0 0 1.8 1.6 0 .1 conc;b 0 .71 .3 .01 .9 1.15 yellow
telepole|Telephone pole|e||c 0 0 .13 0 8 dwood .1;b 0 0 1.6 .12 7.2 7.35 dwood;c -.6 0 .05 7.35 7.55 glass;c .6 0 .05 7.35 7.55 glass
speedsign|Speed-limit sign|o||c 0 0 .035 0 2.5 steel;w 0 2.4 .05 .3 .03 red;w 0 2.4 .07 .23 .03 white
stopsign|Stop sign|o||c 0 0 .035 0 2.4 steel;w 0 2.3 .05 .38 .03 red;b 0 .07 .5 .01 2.24 2.36 white
parkingsign|Parking sign|o||c 0 0 .035 0 2.5 steel;b 0 .05 .45 .03 2 2.5 blue;b -.06 .07 .06 .01 2.1 2.4 white;b .03 .07 .18 .01 2.26 2.4 white
warnsign|Warning sign|o||c 0 0 .035 0 2.4 steel;l -.35 2 .05 0 2.55 .05 .08 red;l .35 2 .05 0 2.55 .05 .08 red;l -.35 2 .05 .35 2 .05 .08 red
streetname|Street-name sign|o|paint|c 0 0 .03 0 2.6 steel;b 0 0 .9 .03 2.4 2.6 A;b 0 0 .03 .8 2.2 2.38 A
${SIGNAL_SHAPES}
cone|Traffic cone|o||b 0 0 .38 .38 0 .04 orange;c 0 0 .14 .04 .72 orange .03;c 0 0 .1 .32 .48 white .07
roadworks|Roadworks|o||b 0 0 1.6 1 0 .04 mud;b 0 -.7 1.8 .06 .7 .95 red;b -.8 -.7 .06 .4 0 .95 white;b .8 -.7 .06 .4 0 .95 white;c -.9 .6 .14 0 .7 orange .03;c .9 .6 .14 0 .7 orange .03;c .2 0 .5 0 .4 dstone 0
manhole|Manhole cover|o||c 0 0 .33 0 .02 iron
drain|Drain grating|o||b 0 0 .5 .4 0 .02 iron
treegrate|Street tree in a grate|o|autumn|b 0 0 1.4 1.4 0 .03 iron;c 0 0 .1 0 2.6 bark;s 0 4 0 1.5 A 1.6
treeguard|Street tree with guard|o|autumn|b 0 0 1.2 1.2 0 .03 soil;c 0 0 .08 0 2.5 bark;b -.25 -.25 .03 .03 0 1.4 iron;b .25 -.25 .03 .03 0 1.4 iron;b -.25 .25 .03 .03 0 1.4 iron;b .25 .25 .03 .03 0 1.4 iron;s 0 3.6 0 1.3 A 1.4
treepalmst|Street palm|o||b 0 0 1.2 1.2 0 .04 sand;c 0 0 .17 0 6.5 #a08c6c .12;l 0 6.5 0 1.7 6 0 .05 leaf .32;l 0 6.5 0 -1.7 6 0 .05 leaf .32;l 0 6.5 0 0 6 1.7 .05 leaf .32;l 0 6.5 0 0 6 -1.7 .05 leaf .32;l 0 6.5 0 1.1 7 1.1 .05 leaf .32;l 0 6.5 0 -1.1 7 -1.1 .05 leaf .32
treecolumn|Columnar street tree|o|autumn|b 0 0 1.1 1.1 0 .03 soil;c 0 0 .08 0 1.8 bark;s 0 4.2 0 .9 A 2.8
parklet|Parklet|o|wood flower|b 0 0 4.6 1.9 0 .15 A;b 0 .85 4.6 .2 .15 .9 A;b -2.2 0 .2 1.9 .15 .9 A;b 2.2 0 .2 1.9 .15 .9 A;b 0 .55 3.6 .4 .15 .5 A;s -2.2 1 0 .3 B .2;s 2.2 1 0 .3 B .2;s 0 1 .85 .05 leaf .35 .2
toilet|Public toilet cabin|o|paint|b 0 0 2 2.2 0 2.5 A;b 0 0 2.2 2.4 2.5 2.6 steel;b .3 1.11 .85 .03 .05 2.1 steel;b -.6 1.11 .35 .02 1.5 1.85 white
portaloo|Portable toilet|e|paint|b 0 0 1.1 1.1 0 2.1 A;c 0 0 .7 2.1 2.3 white .4;b 0 .56 .75 .02 .1 1.95 white
shoeshine|Shoeshine stand|w||b 0 -.2 .7 .6 0 .8 dwood;b 0 -.45 .7 .1 .8 1.5 red;b 0 .35 .5 .3 0 .35 dwood;c .55 .3 .07 0 .15 brass
vending|Vending machine|w|paint|b 0 0 1 .8 0 1.85 A;b -.1 .41 .65 .02 .7 1.7 glass;b 0 .41 .8 .02 .15 .35 black
atm|Cash machine|w|paint|b 0 0 .7 .6 0 1.7 A;b 0 .31 .45 .02 1.05 1.4 glass;b 0 .31 .7 .02 1.45 1.65 white
luggage|Luggage trolleys|w||b 0 0 .6 1 .2 .26 steel;b 0 -.45 .6 .04 .2 1.05 steel;b 0 .25 .6 1 .3 .34 steel;b 0 .05 .5 .5 .34 .65 dwood;w -.25 .1 .4 .1 .05 black;w .25 .1 .4 .1 .05 black
trolleybay|Shopping-trolley bay|o|paint|b 0 -.85 4 .05 .9 .95 A;b 0 .85 4 .05 .9 .95 A;b -2 -.85 .06 .06 0 .95 A;b 2 -.85 .06 .06 0 .95 A;b -2 .85 .06 .06 0 .95 A;b 2 .85 .06 .06 0 .95 A;b -.4 0 2.8 .55 .45 .95 steel;b -.4 0 2.8 .4 .15 .2 steel
trolleylost|Lost shopping trolley|o||b 0 0 .8 .5 .4 .9 steel;l -.4 .9 0 -.55 1.05 0 .4 red;w -.3 .08 .2 .08 .04 black;w -.3 .08 -.2 .08 .04 black;w .3 .08 .2 .08 .04 black;w .3 .08 -.2 .08 .04 black;b 0 0 .75 .4 .16 .2 steel
smokeshelter|Smoking shelter|e|metal|b 0 -.55 2.2 .05 .2 2 glass;b -1.05 .5 .07 .07 0 2.2 A;b 1.05 .5 .07 .07 0 2.2 A;b -1.05 -.55 .07 .07 0 2.2 A;b 1.05 -.55 .07 .07 0 2.2 A;b 0 0 2.4 1.4 2.2 2.28 A;c .8 -.3 .06 .7 1.1 steel
pricetotem|Fuel price totem|e|paint|b 0 0 1.6 .35 0 5 A;b 0 .18 1.3 .02 1.2 1.9 black;b 0 .18 1.3 .02 2.1 2.8 black;b 0 .18 1.3 .02 3.6 4.7 white
airpump|Air and water point|e|paint|b 0 0 .5 .35 0 1.4 A;b 0 .18 .35 .02 .95 1.25 white;l .25 .9 0 .45 .15 .2 .04 black
heightbar|Height-limit barrier|o||b -2.6 0 .15 .15 0 2.2 yellow;b 2.6 0 .15 .15 0 2.2 yellow;b 0 0 5.4 .15 2.1 2.3 yellow;b -1 0 .5 .16 2.1 2.3 black;b 1 0 .5 .16 2.1 2.3 black
billboard|Billboard|e|paint|b -2 0 .25 .25 0 3 iron;b 2 0 .25 .25 0 3 iron;b 0 0 6 .25 2.6 5.6 iron;b 0 .13 5.7 .02 2.75 5.45 A;b -1.2 .15 2 .02 3.4 4.8 white
forsale|For-sale sign|e|paint|b 0 0 .08 .08 0 2 white;b .45 0 .8 .03 1.4 1.95 A
bandstand|Bandstand|o|paint|c 0 0 3.3 0 .8 stone;c 2.8 0 .08 .8 3.6 A;c 1.4 2.42 .08 .8 3.6 A;c -1.4 2.42 .08 .8 3.6 A;c -2.8 0 .08 .8 3.6 A;c -1.4 -2.42 .08 .8 3.6 A;c 1.4 -2.42 .08 .8 3.6 A;c 0 0 3.6 3.6 5 A .4;c 0 0 .4 5 5.7 A 0;b 0 3.7 1.4 1 0 .4 stone
stagesmall|Small open stage|e|paint|b 0 0 6 4 0 .9 iron;b 0 -1.9 6 .1 .9 4 black;b -2.9 1.8 .15 .15 .9 4.2 steel;b 2.9 1.8 .15 .15 .9 4.2 steel;b 0 0 6.4 4.4 4.2 4.35 A;b -2.4 1.6 .6 .6 .9 2.2 black;b 2.4 1.6 .6 .6 .9 2.2 black
telescope|Coin telescope|o||c 0 0 .12 0 1.2 steel;l -.25 1.4 -.1 .25 1.5 .1 .22 blue
dogbin|Dog-waste bin|o||c 0 0 .04 0 1.2 steel;b 0 .1 .3 .22 .7 1.1 red
buskerspot|Busker's pitch|o|paint|b 0 0 .9 .35 0 .08 black;b -.8 -.2 .4 .35 0 .5 black;b .7 -.3 .35 .35 0 .5 wood;l .7 .6 -.2 1 1.2 -.1 .1 A
pushcart|Street vendor's cart|o|fabric|b 0 0 1.6 .8 .7 .95 wood;b -.7 -.3 .04 .04 .95 2 iron;b .7 -.3 .04 .04 .95 2 iron;b -.7 .3 .04 .04 .95 2 iron;b .7 .3 .04 .04 .95 2 iron;g 0 0 1.8 1.1 2 2.35 A;w -.4 .35 .42 .35 .05 dwood;w -.4 .35 -.42 .35 .05 dwood;b .6 0 .06 .6 0 .7 wood;s -.4 1.02 0 .2 orange .12;s .1 1.02 0 .2 green .12;s .5 1.02 0 .18 red .12
# Market & shop goods
crates|Stacked fruit crates|w|paint|b 0 0 .55 .38 0 .3 wood;b 0 0 .55 .38 .32 .62 wood;b 0 0 .48 .3 .62 .72 A;b .65 0 .55 .38 0 .3 wood;b .65 0 .48 .3 .3 .4 orange
cratesplastic|Plastic crates|w|paint|b 0 0 .4 .3 0 .9 A;b .45 0 .4 .3 0 .6 A;b -.45 .02 .4 .3 0 .3 yellow
sacks|Sacks of grain|w||s -.35 .25 0 .32 straw .3;s .3 .25 0 .32 cream .3;s 0 .28 .4 .3 straw .3;c 0 .4 .2 .5 .56 orange
baskets|Baskets|o|flower|c -.35 0 .2 0 .28 straw .28;c .3 .1 .2 0 .28 straw .28;s -.35 .3 0 .23 A .12;s .3 .3 .1 .23 green .12
barrel|Wooden barrel|o||c 0 0 .27 0 .42 wood .34;c 0 0 .34 .42 .85 wood .27;c 0 0 .33 .3 .36 iron;c 0 0 .33 .5 .56 iron
barrelstack|Barrel stack|e||l -.35 .33 -.4 -.35 .33 .4 .6 wood;l .35 .33 -.4 .35 .33 .4 .6 wood;l 0 .9 -.4 0 .9 .4 .6 wood
kegs|Beer kegs|w||c -.45 0 .2 0 .6 steel;c 0 0 .2 0 .6 steel;c .45 0 .2 0 .6 steel;c -.2 0 .2 .6 1.2 steel;c .2 0 .2 .6 1.2 steel
marketstall|Market stall|o|fabric|b 0 0 2.4 1.1 .75 .85 wood;b -1.15 -.5 .05 .05 0 2.4 wood;b 1.15 -.5 .05 .05 0 2.4 wood;b -1.15 .5 .05 .05 0 2.1 wood;b 1.15 .5 .05 .05 0 2.1 wood;b 0 0 2.7 1.6 2.3 2.38 A;b 0 .55 2.4 .03 .3 .75 A;b -.7 0 .7 .8 .85 1 red;b 0 0 .6 .8 .85 1 green;b .7 0 .7 .8 .85 1 orange
fishslab|Fish stall|o||b 0 0 1.8 .9 .7 .85 steel;b -.8 0 .08 .8 0 .7 steel;b .8 0 .08 .8 0 .7 steel;b 0 0 1.7 .8 .85 .92 white;b -.4 0 .5 .15 .92 .97 #8fa3b0;b .3 .15 .5 .15 .92 .97 #b0806f;b .3 -.15 .5 .15 .92 .97 #8fa3b0
rugs|Rugs for sale|w|fabric fabric|b -.6 0 1 .05 .5 2 A;b .6 0 1 .05 .5 2 B;l -1.2 2 0 1.2 2 0 .05 wood;b -1.2 0 .06 .4 0 2 wood;b 1.2 0 .06 .4 0 2 wood;l -.8 .15 .4 .8 .15 .4 .28 A
clothesrail|Clothes rail|w|fabric|b -.7 0 .04 .5 0 .05 steel;b .7 0 .04 .5 0 .05 steel;b -.7 0 .04 .04 0 1.6 steel;b .7 0 .04 .04 0 1.6 steel;b 0 0 1.4 .04 1.56 1.6 steel;b -.4 0 .25 .4 .7 1.52 A;b 0 0 .25 .4 .6 1.52 blue;b .4 0 .25 .4 .75 1.52 white
bookcart|Second-hand book stand|w|wood|b 0 0 1.4 .5 .4 .5 A;b 0 -.2 1.4 .1 .5 1.5 A;b -.3 0 .6 .3 .5 .75 red;b .35 0 .5 .3 .5 .72 blue;b 0 -.1 1.2 .15 1 1.22 green;w -.5 .2 0 .2 .4 dwood;w .5 .2 0 .2 .4 dwood
potstack|Pottery for sale|o|pot|c -.4 0 .16 0 .45 A .25;c .2 .1 .2 0 .6 A .12;c .6 -.2 .13 0 .3 A .2;c -.1 -.4 .22 0 .5 A .14;c .1 .6 .15 0 .25 A .2
icechest|Ice chest|w||b 0 0 1.3 .7 0 .95 white;b 0 0 1.32 .72 .95 1 blue;b 0 .36 .9 .02 .3 .7 blue
flowerbuckets|Buckets of cut flowers|w|flower|c -.4 0 .13 0 .3 steel .16;c 0 .1 .13 0 .3 steel .16;c .4 0 .13 0 .3 steel .16;s -.4 .48 0 .2 A;s 0 .48 .1 .2 yellow;s .4 .48 0 .2 A
shisha|Low table and floor cushions|o|fabric|c 0 0 .4 .25 .3 brass;c 0 0 .15 0 .25 brass;c 0 0 .05 .3 .85 brass;b .8 0 .6 .6 0 .18 A;b -.8 0 .6 .6 0 .18 A;b 0 .8 .6 .6 0 .18 red
# Yards, works & building sites
pallets|Stack of pallets|e|wood|b 0 0 1.2 .8 0 .14 A;b 0 0 1.2 .8 .17 .31 A;b .03 0 1.2 .8 .34 .48 A;b 0 0 1.2 .8 .51 .65 A;b -.02 0 1.2 .8 .68 .82 A
palletload|Wrapped pallet load|o|paint|b 0 0 1.2 1 0 .14 wood;b 0 0 1.15 .95 .14 1.4 A
container|Shipping container (20 ft)|e|paint|b 0 0 6.06 2.44 .1 2.59 A;b 3.04 0 .03 .05 .2 2.5 steel;b 0 0 6 2.3 0 .1 iron;b 0 1.23 6 .02 .7 .75 iron;b 0 1.23 6 .02 1.9 1.95 iron
containerstack|Stacked containers|e|paint paint|b 0 0 6.06 2.44 .05 2.59 A;b 0 0 6.06 2.44 2.62 5.18 B;b 0 1.23 6 .02 2.57 2.64 iron
portacabin|Site cabin|e|paint|b 0 0 6 2.4 .3 2.8 A;b 0 0 6.1 2.5 2.8 2.9 white;b -1.6 1.21 1.4 .02 1.3 2.2 glass;b 1.6 1.21 .85 .02 .35 2.35 white;b 1.6 1.6 1 .7 0 .3 steel
skip|Skip|o|paint|b 0 0 2.2 1.6 .1 .5 A;b 0 0 2.9 1.7 .5 1.15 A;c -.5 0 .7 1.1 1.45 dstone 0;c .6 .1 .6 1.1 1.35 brick 0
rolloff|Roll-off container|e|paint|b 0 0 5.8 2.4 .2 1.9 A;b 0 0 5.6 2.2 1.9 1.95 mud;b -2 0 .2 2.2 0 .2 iron;b 2 0 .2 2.2 0 .2 iron
ibc|IBC tank|e||b 0 0 1.2 1 0 .15 wood;b 0 0 1.15 .95 .15 1.12 white;b 0 .49 1.2 .02 .4 .43 steel;b 0 .49 1.2 .02 .8 .83 steel;b -.59 0 .02 1 .15 1.15 steel;b .59 0 .02 1 .15 1.15 steel;c 0 0 .1 1.12 1.18 black
drums|Oil drums|e|paint|c -.32 0 .29 0 .88 A;c .32 0 .29 0 .88 A;c 0 .55 .29 0 .88 rust
drumpallet|Drums on a pallet|o|paint|b 0 0 1.2 1.2 0 .14 wood;c -.3 -.3 .29 .14 1.02 A;c .3 -.3 .29 .14 1.02 A;c -.3 .3 .29 .14 1.02 A;c .3 .3 .29 .14 1.02 blue
cablereel|Cable drum|e|wood|w 0 .7 .35 .7 .08 A;w 0 .7 -.35 .7 .08 A;w 0 .7 0 .45 .65 black
pipes|Stack of pipes|e|paint|l -2 .2 -.4 2 .2 -.4 .38 A;l -2 .2 0 2 .2 0 .38 A;l -2 .2 .4 2 .2 .4 .38 A;l -2 .55 -.2 2 .55 -.2 .38 A;l -2 .55 .2 2 .55 .2 .38 A
pipesconc|Concrete pipes|e||w -1.1 .6 0 .6 1.2 conc;w .15 .6 0 .6 1.2 conc;w 1.4 .6 0 .6 1.2 conc;w -1.1 .6 0 .48 1.22 black;w .15 .6 0 .48 1.22 black;w 1.4 .6 0 .48 1.22 black
steelbeams|Steel beams|e||b 0 0 4 .3 .1 .4 rust;b 0 .4 4 .3 .1 .4 rust;b 0 .2 4 .3 .42 .72 rust;b -1.4 .2 .15 .9 0 .1 wood;b 1.4 .2 .15 .9 0 .1 wood
timberstack|Sawn timber stack|e||b 0 0 3 1.1 .1 .4 straw;b 0 0 3 1.1 .45 .75 straw;b 0 0 3 1.1 .8 1.1 straw;b -1 0 .1 1.1 0 1.1 dwood;b 1 0 .1 1.1 0 1.1 dwood
logs|Log pile|e||l -1.5 .22 -.5 1.5 .22 -.5 .42 bark;l -1.5 .22 0 1.5 .22 0 .42 bark;l -1.5 .22 .5 1.5 .22 .5 .42 bark;l -1.5 .6 -.25 1.5 .6 -.25 .42 bark;l -1.5 .6 .25 1.5 .6 .25 .42 bark
forklift|Forklift|o|paint|b -.3 0 1.8 1.1 .25 .95 A;b -1.05 0 .4 1.1 .25 1.3 iron;b .75 .35 .1 .1 .05 2.2 iron;b .75 -.35 .1 .1 .05 2.2 iron;b 1.3 .3 1.1 .1 .08 .13 steel;b 1.3 -.3 1.1 .1 .08 .13 steel;b -.2 0 1.1 1 2 2.07 A;l .3 .95 .45 .15 2 .45 .06 iron;l .3 .95 -.45 .15 2 -.45 .06 iron;l -.75 .95 .45 -.7 2 .45 .06 iron;l -.75 .95 -.45 -.7 2 -.45 .06 iron;b -.3 0 .5 .5 .95 1.35 black;w .35 .3 .5 .3 .2 tyre;w .35 .3 -.5 .3 .2 tyre;w -.9 .25 .5 .25 .2 tyre;w -.9 .25 -.5 .25 .2 tyre
digger|Excavator|o|paint|b 0 .9 2.8 .45 0 .7 black;b 0 -.9 2.8 .45 0 .7 black;b -.2 0 2.4 1.9 .8 1.7 A;b .35 .45 1.2 .9 1.7 2.6 glass;b .35 .45 1.25 .95 2.6 2.68 A;l .9 1.6 -.3 2.7 3.3 -.3 .35 A;l 2.7 3.3 -.3 4 1.3 -.3 .28 A;b 3.9 -.3 .7 .7 .5 1.2 iron
minidigger|Mini digger|o||b 0 .45 1.4 .25 0 .4 black;b 0 -.45 1.4 .25 0 .4 black;b -.1 0 1.1 .95 .45 1 orange;b -.1 0 1 .95 2.1 2.18 orange;b -.5 .4 .05 .05 1 2.1 iron;b -.5 -.4 .05 .05 1 2.1 iron;l .4 .8 0 1.4 1.7 0 .16 orange;l 1.4 1.7 0 2 .7 0 .13 orange;b 1.95 0 .35 .4 .3 .7 iron
roller|Road roller|o||w 1 .5 0 .5 1.2 iron;w -1 .5 0 .5 1.2 iron;b 0 0 2 1 .7 1.2 yellow;b -.2 0 .5 .5 1.2 1.6 black;b -.1 0 1.4 1.1 2.4 2.47 yellow;b -.7 .45 .05 .05 1.2 2.4 iron;b -.7 -.45 .05 .05 1.2 2.4 iron
scaffold|Scaffold tower|w||b -1.1 -.6 .06 .06 0 4 steel;b 1.1 -.6 .06 .06 0 4 steel;b -1.1 .6 .06 .06 0 4 steel;b 1.1 .6 .06 .06 0 4 steel;b 0 0 2.4 1.3 1.9 1.97 straw;b 0 0 2.4 1.3 3 3.07 straw;l -1.1 0 .6 1.1 1.9 .6 .05 steel;l 1.1 2 .6 -1.1 3 .6 .05 steel;b 0 .6 2.2 .05 3.9 3.95 steel
rebar|Bundles of rebar|e||b 0 0 4 .25 .1 .25 rust;b .1 .4 4 .25 .1 .25 rust;b -1.2 .2 .1 .8 0 .1 wood;b 1.2 .2 .1 .8 0 .1 wood
tyres|Pile of tyres|e||c 0 0 .33 0 .22 tyre;c 0 .03 .33 .23 .45 tyre;c .03 0 .33 .46 .68 tyre;c .72 0 .33 0 .22 tyre;c .7 .04 .33 .23 .45 tyre
scrap|Scrap heap|o||c 0 0 1.8 0 1.4 rust .2;b .6 .5 .8 .6 .3 1 #6e7479;l -.8 .5 .2 .6 1.6 -.3 .12 steel;b -.8 -.5 .7 .5 .2 .9 #5d7a8c;w .3 .8 -.9 .32 .2 tyre
bales|Baled cardboard|e||b -.6 0 1.1 .9 0 .9 #b08d5f;b .6 0 1.1 .9 0 .9 #a5835a;b 0 0 1.1 .9 .92 1.8 #b9966a
silotank|Upright tank|e|paint|c 0 0 1.1 .6 4.6 A;c 0 0 1.1 4.6 5.1 A .2;b -.7 -.7 .15 .15 0 .7 steel;b .7 -.7 .15 .15 0 .7 steel;b -.7 .7 .15 .15 0 .7 steel;b .7 .7 .15 .15 0 .7 steel
tankhoriz|Horizontal storage tank|e|paint|l -1.9 1.3 0 1.9 1.3 0 1.7 A;b -1.2 0 .3 1.5 0 .6 conc;b 1.2 0 .3 1.5 0 .6 conc;c 0 0 .25 2.1 2.35 steel
pipework|Pipe manifold|e|paint|l -1.5 .5 0 1.5 .5 0 .25 A;l -1.5 1 0 1.5 1 0 .2 steel;l -1 0 0 -1 1.6 0 .2 A;l .3 0 0 .3 1.6 0 .2 A;w -1 1.65 0 .2 .06 red;w .3 1.65 0 .2 .06 red;b 1.3 0 .5 .5 0 .9 blue
gascylinders|Gas cylinder cage|e|paint|b 0 -.4 1.8 .04 0 1.8 steel;b -.9 0 .04 .8 0 1.8 steel;b .9 0 .04 .8 0 1.8 steel;b 0 0 1.85 .85 1.8 1.85 steel;c -.55 0 .12 0 1.45 A;c -.2 0 .12 0 1.45 black;c .2 0 .12 0 1.45 A;c .55 0 .12 0 1.45 #7a4a3a
weighbridge|Weighbridge|o||b 0 0 12 3 0 .25 steel;b 0 1.55 12 .15 .25 .5 yellow;b 0 -1.55 12 .15 .25 .5 yellow
lighttower|Lighting tower|o||b 0 0 1.6 .9 .3 1.2 yellow;c .5 0 .07 1.2 6 steel;b .5 0 1.4 .3 5.7 6.3 lamp;w 0 .25 .5 .25 .12 black;w 0 .25 -.5 .25 .12 black
gritbin|Salt and grit bin|o||b 0 0 .95 .65 0 .65 yellow;b 0 0 1 .7 .65 .78 yellow
conveyor|Conveyor|o||l -2.6 .5 0 2.6 2.7 0 .08 black .6;l -2.6 .4 .35 2.6 2.6 .35 .1 yellow;l -2.6 .4 -.35 2.6 2.6 -.35 .1 yellow;b 1.5 .35 .1 .1 0 2.1 steel;b 1.5 -.35 .1 .1 0 2.1 steel;c 2.9 0 1 0 1 sand 0
# School, health, office & civic extras
lectern|Assembly-ground lectern|o|wood|b 0 0 2.4 1.6 0 .3 conc;b 0 .3 .6 .4 .3 1.35 A;l -.3 1.35 .45 .3 1.35 .45 .05 A .35
scooterpod|Scooter pod|w|paint|b 0 0 1.4 .5 0 .1 A;l -.5 .1 0 -.5 .9 -.1 .05 red;l 0 .1 0 0 .9 -.1 .05 yellow;l .5 .1 0 .5 .9 -.1 .05 blue
wheelchair|Wheelchair|w||b 0 0 .45 .45 .45 .5 blue;b -.22 0 .04 .45 .5 .95 blue;w -.1 .3 .28 .3 .04 black;w -.1 .3 -.28 .3 .04 black;w .28 .1 .22 .1 .04 black;w .28 .1 -.22 .1 .04 black
oxygentank|Oxygen tank|e||c 0 0 .9 .5 5 white;s 0 5 0 .9 white .35;c -.6 0 .08 0 .6 steel;c .6 0 .08 0 .6 steel;c 0 .6 .08 0 .6 steel;c 0 -.6 .08 0 .6 steel;b 1.5 0 .9 .8 0 1.8 steel
reflectpool|Reflecting pool|o|stone|b 0 0 6 2.4 0 .35 A;b 0 0 5.6 2 .35 .36 water
signmonument|Name sign|e|stone|b 0 0 2.8 .35 0 1.2 A;b 0 .19 2.3 .02 .5 .95 white;s -1.7 .3 .1 .4 leaf .3;s 1.7 .3 .1 .4 leaf .3
hosetower|Hose-drying mast|e||c 0 0 .12 0 9 steel;b 0 0 1.4 .1 8.6 8.75 steel;l -.5 8.6 0 -.5 1 0 .12 red;l .5 8.6 0 .5 1 0 .12 cream
drilltower|Fire-drill tower|e||b 0 0 3 3 0 9 brick;b 0 1.51 1 .02 3.6 5 black;b 0 1.51 1 .02 6.4 7.8 black;b 0 0 3.2 3.2 9 9.2 conc
guardhut|Guard hut|o|paint|b 0 0 1.4 1.4 0 2.2 A;b 0 0 1.42 1.2 1 1.9 glass;b 0 0 1.7 1.7 2.2 2.32 white
cannon|Old cannon|o||l -.8 .75 0 .9 .95 0 .28 iron;w -.2 .5 .35 .5 .08 dwood;w -.2 .5 -.35 .5 .08 dwood;l -.4 .55 0 -1.4 .1 0 .2 dwood;b 0 0 3 1.6 0 .06 conc
sandbags|Sandbag wall|e||b 0 0 2.6 .8 0 .3 #b5a47c;b .1 0 2.4 .7 .3 .6 #a8976f;b 0 0 2.2 .6 .6 .9 #b5a47c
anchor|Ship's anchor|o|stone|b 0 0 1.8 1.2 0 .4 A;b 0 0 .18 .18 .4 2.4 iron;b 0 0 1.2 .14 2 2.14 iron;l 0 .5 0 .8 1.1 0 .18 iron;l 0 .5 0 -.8 1.1 0 .18 iron
weatherkit|Weather instruments|o||b 0 0 .55 .5 1.1 1.7 white;b -.2 -.18 .05 .05 0 1.1 white;b .2 -.18 .05 .05 0 1.1 white;b -.2 .18 .05 .05 0 1.1 white;b .2 .18 .05 .05 0 1.1 white;c 1.2 0 .1 0 .35 steel;c -1.2 0 .03 0 3 steel;l -1.5 3 0 -.9 3 0 .04 steel;s -1.5 3 0 .07 black;s -.9 3 0 .07 black
ticketbooth|Ticket booth|e|paint|b 0 0 1.6 1.4 0 2.2 A;b 0 .71 1 .02 1 1.7 glass;c 0 0 1.4 2.2 2.8 A .1;b 0 .85 1.1 .3 .9 .95 white
turnstile|Turnstiles|o||b -.6 0 .25 1 0 1 steel;b .3 0 .25 1 0 1 steel;l -.45 .85 0 .1 .85 0 .05 steel;b 1.2 0 .25 1 0 1 steel;l .45 .85 0 1 .85 0 .05 steel
popcorn|Popcorn wagon|o|fabric|b 0 0 1.1 .7 .5 1 red;b 0 0 1 .6 1 1.7 glass;b 0 0 .9 .5 1 1.3 lamp;b 0 0 1.3 .9 1.7 1.8 A;w -.35 .35 .4 .35 .05 yellow;w -.35 .35 -.4 .35 .05 yellow;b .45 0 .05 .5 0 .5 iron
photoboard|Photo cut-out board|o|paint|b 0 0 1.6 .06 0 1.9 A;w -.35 1.5 .04 .14 .02 black;w .35 1.4 .04 .14 .02 black;l -.6 0 -.6 -.6 1.2 0 .06 wood;l .6 0 -.6 .6 1.2 0 .06 wood
firstaid|Eye-wash and first-aid post|w||b 0 0 .5 .35 0 1.6 green;b 0 .18 .3 .02 1 1.1 white;b 0 .18 .1 .02 .9 1.2 white
# Graves & memorials
graveslab|Headstone|o|stone|b 0 -.85 .7 .12 0 .95 A
graveround|Round-topped headstone|o|stone|b 0 -.85 .7 .12 0 .75 A;w 0 .75 -.85 .35 .12 A
graveledger|Ledger grave|o|stone|b 0 0 .9 2 0 .25 A;b 0 -.95 .8 .12 .25 .9 A
gravecross|Grave cross|o|stone|b 0 -.85 .6 .35 0 .25 A;b 0 -.85 .14 .12 .25 1.4 A;b 0 -.85 .6 .12 .95 1.09 A
gravekerb|Kerbed grave with flowers|o|stone flower|b 0 0 .95 2 0 .15 A;b 0 0 .75 1.8 .15 .17 white;b 0 -.95 .8 .12 .15 .95 A;s 0 .28 .2 .25 B .16
gravetablet|Slender grave stele|o|stone|b 0 -.8 .55 .55 0 .3 A;b 0 -.8 .32 .28 .3 1.4 A;b -.18 -.4 .1 .1 0 .25 A;b .18 -.4 .1 .1 0 .25 A
graveangel|Angel monument|o|stone|b 0 -.5 .8 .8 0 .9 A;c 0 -.5 .22 .9 1.8 A .13;s 0 1.95 -.5 .13 A;l 0 1.5 -.6 .55 2 -.75 .14 A;l 0 1.5 -.6 -.55 2 -.75 .14 A
gravechest|Table tomb|o|stone|b 0 0 1.9 .9 0 .85 A;b 0 0 2.1 1.1 .85 .97 A
mausoleum|Family vault|e|stone|b 0 0 2.6 3 0 2.6 A;g 0 0 2.9 3.3 2.6 3.4 A;b 0 1.51 .9 .03 .1 2 iron;c -.9 1.75 .13 0 2.6 A;c .9 1.75 .13 0 2.6 A
columbarium|Urn wall|e|stone|b 0 0 3 .5 0 2 A;b 0 .26 2.7 .01 .65 .7 iron;b 0 .26 2.7 .01 1.25 1.3 iron;b -.7 .26 .04 .01 .15 1.85 iron;b 0 .26 .04 .01 .15 1.85 iron;b .7 .26 .04 .01 .15 1.85 iron
warmemorial|War memorial|o|stone|b 0 0 2.4 2.4 0 .3 A;b 0 0 1.6 1.6 .3 .6 A;b 0 0 .9 .9 .6 3.4 A;b 0 0 1.1 1.1 3.4 3.6 A;w 0 .85 .7 .28 .1 red
# Farm
tractor|Tractor|o|paint|b .5 0 1.9 .8 .7 1.35 A;b -.75 0 1.2 1.3 1 2.45 glass;b -.75 0 1.3 1.4 2.45 2.55 A;w -.8 .8 .85 .8 .4 tyre;w -.8 .8 -.85 .8 .4 tyre;w 1.1 .45 .7 .45 .28 tyre;w 1.1 .45 -.7 .45 .28 tyre;c .7 .25 .05 1.35 2.3 iron
haytrailer|Hay trailer|o|paint|b 0 0 4.6 2.1 .8 .95 A;b 0 0 4.2 2 .95 1.9 straw;b .2 0 3.4 1.9 1.9 2.7 straw;w -1.4 .4 .9 .4 .25 tyre;w -1.4 .4 -.9 .4 .25 tyre;w 1.4 .4 .9 .4 .25 tyre;w 1.4 .4 -.9 .4 .25 tyre;l 2.3 .8 0 3.4 .5 0 .1 iron
plough|Plough|e|paint|l -1.4 .8 0 1.4 .8 .5 .15 A;l -1 .75 .1 -.9 .1 .3 .2 steel;l -.2 .75 .25 -.1 .1 .45 .2 steel;l .6 .75 .4 .7 .1 .6 .2 steel;w -1.4 .3 .3 .3 .1 iron
harrow|Disc harrow|e|paint|b 0 0 2.6 .12 .6 .75 A;w -1 .3 .3 .3 .05 steel x;w -.5 .3 .3 .3 .05 steel x;w 0 .3 .3 .3 .05 steel x;w .5 .3 .3 .3 .05 steel x;w 1 .3 .3 .3 .05 steel x;l 0 .65 0 0 .5 -1.2 .1 A
combine|Combine harvester|o|paint|b -.6 0 5 2.8 1 3.2 A;b 2.2 0 1.4 1.8 1.7 3.4 glass;b 2.2 0 1.6 2 3.4 3.55 white;b 3.9 0 1.1 5.2 .2 1.1 A;w 1.6 .85 1.4 .85 .55 tyre;w 1.6 .85 -1.4 .85 .55 tyre;w -2.3 .5 1.2 .5 .35 tyre;w -2.3 .5 -1.2 .5 .35 tyre;l -1 3.1 1.2 -1.6 3.6 2.6 .3 A
baleround|Round bales|o||w -.8 .65 0 .65 1.2 straw;w .7 .65 .1 .65 1.2 straw;w 0 1.75 0 .65 1.2 straw
balewrapped|Wrapped silage bales|e|paint|w -.75 .62 0 .62 1.2 A;w .6 .62 0 .62 1.2 A;w 1.95 .62 0 .62 1.2 A
balestack|Straw bale stack|e||b 0 0 3.6 1.8 0 .9 straw;b .2 0 3 1.7 .9 1.8 #c9a953;b 0 0 2 1.6 1.8 2.6 straw
haystack|Haystack|o||c 0 0 1.5 0 1.3 straw 1.6;c 0 0 1.6 1.3 2.9 straw 0;c 0 0 .04 2.8 3.4 wood
+|round a pole|c 0 0 1.5 0 1.6 straw 1.3;c 0 0 1.4 1.6 2.6 straw .2;c 0 0 .05 2.5 3.3 wood
manure|Dung heap|e||c 0 0 1.7 0 1 mud .3
milkchurns|Milk churns|w||b 0 0 1.6 .6 0 .5 wood;c -.5 0 .17 .5 1.05 steel;c 0 0 .17 .5 1.05 steel;c .5 0 .17 .5 1.05 steel;c -.5 0 .11 1.05 1.2 steel;c 0 0 .11 1.05 1.2 steel;c .5 0 .11 1.05 1.2 steel
feedtrough|Feed trough|o||b 0 0 2.4 .5 .4 .7 wood;b -1 0 .1 .6 0 .5 wood;b 1 0 .1 .6 0 .5 wood;b 0 0 2.2 .35 .7 .74 straw
hayrack|Hay feeder|o||c 0 0 .8 0 .9 straw .95;c 0 0 1.05 .1 .15 steel;c 0 0 1.05 1.1 1.15 steel
cartold|Farm cart|e||b 0 0 2 1.1 .75 .85 wood;b 0 .53 2 .05 .85 1.2 wood;b 0 -.53 2 .05 .85 1.2 wood;w 0 .6 .65 .6 .08 dwood;w 0 .6 -.65 .6 .08 dwood;l 1 .75 .4 2.5 .4 .4 .08 wood;l 1 .75 -.4 2.5 .4 -.4 .08 wood
granary|Raised granary|e|wood|b 0 0 2.2 1.6 .9 2.5 A;g 0 0 2.6 2.1 2.5 3.4 straw;b -.9 -.6 .2 .2 0 .9 stone;b .9 -.6 .2 .2 0 .9 stone;b -.9 .6 .2 .2 0 .9 stone;b .9 .6 .2 .2 0 .9 stone
windpump|Wind pump|o||l -.9 0 -.9 0 8 0 .08 steel;l .9 0 -.9 0 8 0 .08 steel;l -.9 0 .9 0 8 0 .08 steel;l .9 0 .9 0 8 0 .08 steel;w 0 8.2 .3 1.3 .05 steel;l 0 8.2 -.2 0 8.2 -1.5 .06 steel;b 0 -1.6 .04 .8 7.8 8.6 red
pigs|Pigs|o||b -.6 0 1.1 .45 .2 .75 pink;b .1 .02 .3 .3 .3 .65 pink;b .7 .8 1 .42 .2 .7 pink;b 1.3 .8 .3 .28 .3 .6 pink;b -1 0 .12 .35 0 .2 pink;b -.25 0 .12 .35 0 .2 pink;b .35 .8 .12 .35 0 .2 pink;b 1.05 .8 .12 .35 0 .2 pink
goats|Goats|o||b -.5 0 .8 .3 .4 .8 white;b 0 0 .25 .18 .75 1.05 white;b .6 .7 .8 .3 .4 .8 #7a5a40;b 1.1 .7 .25 .18 .75 1.05 #7a5a40;b -.75 0 .08 .25 0 .4 white;b -.25 0 .08 .25 0 .4 white;b .35 .7 .08 .25 0 .4 #7a5a40;b .85 .7 .08 .25 0 .4 #7a5a40
geese|Geese|o||s -.4 .3 0 .24 white .18;l -.22 .35 0 -.15 .75 0 .07 white;s .4 .3 .3 .24 white .18;l .58 .35 .3 .65 .75 .3 .07 white
donkey|Donkey|o||b 0 0 1.1 .4 .65 1.15 #8a8078;b -.4 0 .12 .35 0 .65 #6f665f;b .4 0 .12 .35 0 .65 #6f665f;l .5 1.1 0 .85 1.45 0 .22 #8a8078;l .8 1.45 0 1.15 1.3 0 .2 #8a8078
camel|Camel|o||b 0 0 1.7 .55 1.2 1.8 sand;c 0 0 .4 1.75 2.2 sand .1;b -.65 0 .16 .45 0 1.2 #c0a878;b .65 0 .16 .45 0 1.2 #c0a878;l .8 1.6 0 1.5 1.5 0 .25 sand;l 1.5 1.5 0 1.7 2.3 0 .2 sand;l 1.65 2.3 0 2.05 2.2 0 .2 sand
# Coast & river
boatwood|Upturned rowing boat|n|paint|b 0 0 2.6 1.1 0 .35 A;b 0 0 3.4 .6 .1 .55 A
fishnets|Drying nets|o|paint|b -1.5 0 .08 .08 0 1.8 wood;b 1.5 0 .08 .08 0 1.8 wood;l -1.5 1.7 0 1.5 1.7 0 .05 wood;b 0 0 2.8 .04 .4 1.7 A;s -.8 .12 .3 .12 orange;s .2 .12 .35 .12 orange
lobsterpots|Lobster pots|w||b 0 0 .75 .5 0 .4 dwood;b 0 0 .75 .5 .42 .8 wood;b .8 .1 .75 .5 0 .4 wood;s .4 .12 .5 .13 orange
lifebuoy|Lifebuoy post|o||b 0 0 .1 .1 0 1.6 white;w 0 1.2 .1 .36 .1 red;w 0 1.2 .11 .2 .11 white
fishdryrack|Fish-drying rack|o||b -1.4 0 .08 .08 0 1.9 wood;b 1.4 0 .08 .08 0 1.9 wood;l -1.5 1.8 0 1.5 1.8 0 .06 wood;b -1 0 .1 .03 1.2 1.75 #b9a68a;b -.6 0 .1 .03 1.2 1.75 #b9a68a;b -.2 0 .1 .03 1.2 1.75 #b9a68a;b .2 0 .1 .03 1.2 1.75 #b9a68a;b .6 0 .1 .03 1.2 1.75 #b9a68a;b 1 0 .1 .03 1.2 1.75 #b9a68a
driftwood|Driftwood|n||l -1 .15 0 .9 .25 .2 .22 #b5a894;l .2 .2 .1 .7 .7 -.2 .1 #b5a894
+|root stock|s 0 .3 0 .4 #b5a894 .3;l 0 .3 0 1 .15 .3 .2 #b5a894;l 0 .4 0 -.5 .9 .1 .12 #b5a894;l 0 .4 0 -.6 .4 -.5 .12 #b5a894
+|sun-bleached planks|b 0 0 1.6 .25 0 .06 #cbbfa9;l -.5 .05 -.4 .7 .15 .5 .06 #cbbfa9 .22
kayaks|Kayak rack|e|paint|b -1 0 .08 .8 0 1.6 wood;b 1 0 .08 .8 0 1.6 wood;b 0 0 3.4 .6 .5 .75 A;b 0 0 3.4 .6 1.1 1.35 yellow
parasolbeach|Beach umbrella and towel|o|paint|c 0 0 .03 0 2 white;c 0 0 1.2 1.7 2.15 A .05;b .7 .3 .8 1.8 0 .03 white
+|two-tone|c 0 0 .03 0 2 white;c 0 0 1.25 1.65 1.9 A .65;c 0 0 .65 1.9 2.15 white .05;b .7 .3 .8 1.8 0 .03 A
+|straw|c 0 0 .05 0 2.1 wood;c 0 0 1.3 1.7 2.4 straw .08;b .7 .3 .7 1.9 .2 .3 A;b .7 -.5 .7 .1 .3 .7 A
beachtowel|Beach towels|o|paint|b -.55 0 .8 1.8 0 .03 A;b .55 .15 .8 1.8 0 .03 yellow;b .55 -.5 .3 .2 .03 .25 blue
+|one, striped|b 0 0 .9 1.9 0 .03 A;b 0 -.5 .9 .2 .03 .035 white;b 0 .1 .9 .2 .03 .035 white;b 0 .6 .9 .2 .03 .035 white
windbreak|Windbreak|o|paint|b -1.4 0 .05 .05 0 1.4 wood;b 0 0 .05 .05 0 1.4 wood;b 1.4 0 .05 .05 0 1.4 wood;b -.7 0 1.35 .03 .15 1.2 A;b .7 0 1.35 .03 .15 1.2 white
sandcastle|Sandcastle|o|paint|c 0 0 .5 0 .3 sand .4;c -.3 -.2 .16 0 .6 sand .13;c .3 -.2 .16 0 .6 sand .13;c 0 .1 .18 .3 .75 sand .14;c -.3 -.2 .16 .6 .8 sand 0;b 0 .1 .02 .02 .75 1 wood;b .08 .1 .16 .02 .9 1 A;c .6 .4 .1 0 .2 A
+|with a moat|c 0 0 .9 0 .03 #b39a68;c 0 0 .6 .03 .35 sand .5;c -.35 0 .15 .35 .7 sand;c .35 0 .15 .35 .7 sand;c 0 -.35 .15 .35 .7 sand;c 0 .35 .15 .35 .7 sand;c 0 0 .2 .35 1 sand .1
surfboard|Surfboard stuck in the sand|o|paint|b 0 0 .55 .07 .3 1.9 A;b 0 0 .35 .07 0 2.3 A;b 0 .04 .06 .01 .1 2.2 white
+|a pair|b -.4 0 .5 .07 0 2.1 A;b .4 0 .5 .07 0 1.8 white;b .4 .04 .5 .01 .9 1.1 A
surfrack|Rack of surfboards|e|paint|b -1.2 0 .08 .6 0 1.9 wood;b 1.2 0 .08 .6 0 1.9 wood;b 0 .1 3 .5 .5 .58 A;b 0 .1 2.7 .5 1 1.08 white;b 0 .1 3 .5 1.5 1.58 yellow
lifeguardchair|Lifeguard's high chair|o||l -.7 0 .6 -.4 2 .2 .09 white;l .7 0 .6 .4 2 .2 .09 white;l -.7 0 -.7 -.4 2 -.3 .09 white;l .7 0 -.7 .4 2 -.3 .09 white;b 0 0 1 .7 2 2.1 white;b 0 -.32 1 .06 2.1 2.9 white;b 0 .62 .9 .06 .5 .6 white;b 0 .48 .9 .06 1.1 1.2 white;b .6 .1 .05 .05 2 3.6 steel;b .85 .1 .5 .02 3.2 3.6 red;l .9 .6 .4 .7 .7 .5 .15 orange
beachhut|Beach hut|o|paint|b 0 0 2 2.2 .2 2 A;g 0 0 2.6 2.4 2 2.8 white;b 0 1.11 .9 .03 .2 1.8 white;b 0 1.5 2 .8 0 .2 wood
+|striped|b 0 0 2 2.2 .2 2 white;b -.75 1.11 .25 .03 .2 2 A;b -.25 1.11 .25 .03 .2 2 A;b .25 1.11 .25 .03 .2 2 A;b .75 1.11 .25 .03 .2 2 A;g 0 0 2.6 2.4 2 2.8 A;b 0 1.5 2 .8 0 .2 wood
volleynet|Beach volleyball net|o|paint|b -4.2 0 .1 .1 0 2.5 A;b 4.2 0 .1 .1 0 2.5 A;b 0 0 8.4 .03 1.5 1.6 white;b 0 0 8.4 .02 1.6 2.3 #dfe3e2;b 0 0 8.4 .03 2.3 2.4 white;s 1.5 .12 2 .12 white
beachshower|Beach shower|o||b 0 0 1.4 1.4 0 .08 conc;c 0 -.3 .06 .08 2.3 steel;l 0 2.25 -.3 0 2.25 .2 .05 steel;c 0 .2 .1 2.12 2.2 steel
pedalos|Pedalo pulled ashore|o|paint|b -.55 0 .5 2.6 0 .45 A;b .55 0 .5 2.6 0 .45 A;b 0 0 1.5 1.4 .45 .55 white;b 0 -.4 1.2 .1 .55 1 yellow
jetski|Jet ski on its trailer|o|paint|b 0 0 2.4 .7 .35 .7 A;b -.4 0 1 .4 .7 .95 black;l .4 .7 0 .25 1.15 0 .06 black;l .25 1.15 -.3 .25 1.15 .3 .05 black;w -.2 .22 .5 .22 .12 tyre;w -.2 .22 -.5 .22 .12 tyre
catamaran|Beach catamaran|o|paint|l -2 .3 1 2 .3 1 .4 white;l -2 .3 -1 2 .3 -1 .4 white;b 0 0 1.6 2 .5 .56 iron;c .5 0 .06 .5 7 steel;l -.8 3.3 0 -.8 3.4 0 .04 A 1;b -.5 0 1.9 .04 1 3.4 A;b -.2 0 1.3 .04 3.4 5 white;b .1 0 .7 .04 5 6.5 A
rowbeach|Rowing boat pulled ashore|o|paint|b 0 0 3 1.2 .05 .5 A;b 0 0 2.8 1 .4 .52 dwood;l 1.4 .3 0 2 .55 0 .5 A;b -.5 0 .3 1.1 .5 .56 wood;b .5 0 .3 1.1 .5 .56 wood;l -1 .6 .3 1.2 .6 .4 .05 wood
canoebeach|Outrigger canoe|o|paint|l -2.6 .35 0 2.6 .35 0 .6 A;l 2.6 .4 0 3.3 .75 0 .35 A;l -2.6 .4 0 -3.3 .75 0 .35 A;l -1.6 .2 1.6 1.6 .2 1.6 .18 wood;l -.9 .7 0 -.9 .3 1.6 .07 wood;l .9 .7 0 .9 .3 1.6 .07 wood
shells|Shells and seaweed|n|stone|s 0 .04 0 .07 A .05;s .3 .04 .2 .06 cream .04;s -.35 .04 .15 .06 pink .04;b .1 -.35 .8 .2 0 .03 #46583a;b -.4 -.2 .4 .12 0 .03 #46583a
seaweed|Line of seaweed|n||b 0 0 2.4 .3 0 .05 #46583a;b .9 .2 1.1 .25 0 .06 #5a5a34;b -.8 -.15 1 .2 0 .07 #3c4c34
crab|Crab|n||s 0 .1 0 .15 #c9502e .08;l -.14 .1 .08 -.26 .14 .2 .05 #c9502e;l .14 .1 .08 .26 .14 .2 .05 #c9502e;l -.12 .1 -.05 -.28 .01 -.12 .03 #a83f22;l .12 .1 -.05 .28 .01 -.12 .03 #a83f22
gulls|Gulls|o||s 0 .28 0 .16 white .12;b -.12 0 .3 .14 .28 .33 #9aa3aa;s .16 .42 0 .08 white;l .22 .42 0 .33 .4 0 .03 yellow;c 0 0 .02 0 .2 orange;s -.7 .28 .5 .16 white .12;s -.54 .42 .5 .08 white;b -.82 .5 .3 .14 .28 .33 #9aa3aa;c -.7 .5 .02 0 .2 orange;s .5 .28 .8 .16 white .12;s .34 .42 .8 .08 white;c .5 .8 .02 0 .2 orange
rockpool|Rock pool|n|rock|c 0 0 .9 0 .08 water;s .9 .15 0 .45 A .3;s .4 .15 .85 .4 A .3;s -.6 .15 .7 .5 A .35;s -.95 .15 -.2 .45 A .3;s -.2 .15 -.95 .5 A .3;s .65 .1 -.7 .35 A .25
seastack|Sea stack|n|rock|c 0 0 1.9 0 3 A 1.5;c .1 0 1.5 3 6 A 1.2;c .2 .1 1.2 6 7.5 A .7;s 1.6 .2 .8 .8 A .6
shipwreck|Wooden shipwreck|o||l -4 .4 0 4 .7 0 .5 dwood;l -3 .4 0 -3 2.2 1.6 .2 dwood;l -1.5 .4 0 -1.5 2.6 1.9 .2 dwood;l 0 .5 0 0 2.7 2 .2 dwood;l 1.5 .5 0 1.5 2.3 1.8 .2 dwood;l 3 .6 0 3 2 1.2 .2 dwood;l -3 .4 0 -3 1.3 -1.6 .2 dwood;l -1.5 .4 0 -1.5 1.6 -1.9 .2 dwood;l 1.5 .5 0 1.5 1.1 -1.8 .2 dwood;l -.5 .5 0 -1.4 5 .6 .28 bark;l -3 1.6 1.2 2 1.8 1.5 .06 dwood .5
trawlerwreck|Rusting trawler|o|paint|b 0 0 7 2.6 0 1.9 rust;l 3.4 1 0 5 2.2 0 1.6 rust;b 0 0 7.02 2.62 1.4 1.7 A;b -1.6 0 2.2 2 1.9 4 #c9c4b8;b -1.6 0 2.4 2.2 4 4.15 rust;c 1.2 0 .1 1.9 6.5 rust;l 1.2 5.5 0 3.6 2.4 0 .06 rust
seals|Seals|o||s 0 .28 0 .75 #6f6a66 .28;s .75 .5 0 .25 #6f6a66 .3;s -.2 .25 1.1 .7 #8a847d .25;s -.9 .42 1.1 .24 #8a847d .28;l -.7 .15 0 -1.05 .1 .1 .18 #6f6a66
penguins|Penguins|o||s 0 .4 0 .2 black .38;s 0 .38 .07 .15 white .3;s 0 .82 0 .12 black;l 0 .82 .1 0 .8 .24 .04 orange;s .7 .4 .3 .2 black .38;s .7 .38 .37 .15 white .3;s .7 .82 .3 .12 black;s -.6 .4 .5 .2 black .38;s -.6 .38 .57 .15 white .3;s -.6 .82 .5 .12 black;s .2 .3 .9 .15 #77797d .28;s .2 .62 .9 .1 black
turtlenest|Fenced turtle nest|o||c -.5 -.5 .03 0 .8 wood;c .5 -.5 .03 0 .8 wood;c -.5 .5 .03 0 .8 wood;c .5 .5 .03 0 .8 wood;l -.5 .6 -.5 .5 .6 -.5 .02 orange;l -.5 .6 .5 .5 .6 .5 .02 orange;l -.5 .6 -.5 -.5 .6 .5 .02 orange;l .5 .6 -.5 .5 .6 .5 .02 orange;b 0 .52 .4 .03 .4 .7 yellow;s 0 .05 0 .35 sand .15
hammockpalms|Hammock between two palms|o|fabric|l -1.9 0 0 -2.2 5 .2 .22 bark;l 1.9 0 0 2.3 5.4 -.2 .22 bark;l -1.9 1.5 0 0 .8 0 .05 A .8;l 0 .8 0 1.9 1.5 0 .05 A .8;s -2.2 5.1 .2 1.3 leaf .5;s 2.3 5.5 -.2 1.3 leaf .5
buoy|Navigation buoy|f|paint|c 0 0 .7 -.3 .5 A;c 0 0 .5 .5 2 A .15;s 0 2.2 0 .2 lamp
buoyline|Swimming-area buoys|f||s -3 .1 0 .25 yellow;s -1 .1 0 .25 orange;s 1 .1 0 .25 yellow;s 3 .1 0 .25 orange;l -3 .05 0 3 .05 0 .04 white
dinghy|Moored dinghy|f|paint|b 0 0 2.8 1.3 -.2 .45 A;b 0 0 2.5 1 .35 .46 cream;l 1.3 .2 0 1.9 .45 0 .5 A;b -.3 0 .3 1.2 .45 .52 wood;b -1.5 0 .25 .3 .2 .9 black
sailboat|Sailing boat|f|paint|b -.3 0 5 1.9 -.3 .9 white;l 2 .4 0 3.6 .9 0 1 white;b -.3 0 5.02 1.92 .55 .75 A;b 0 0 2.4 1.2 .9 1.4 white;b 0 .61 1.8 .02 1.05 1.25 glass;c .5 0 .06 .9 9.5 steel;l .5 1.7 0 -2.5 1.7 0 .08 steel;b -.7 0 2.2 .04 1.8 4 white;b -.35 0 1.5 .04 4 6.3 white;b 0 0 .8 .04 6.3 8.6 white;l .6 8 0 3.4 1 0 .03 A
+|sails furled|b -.3 0 5 1.9 -.3 .9 A;l 2 .4 0 3.6 .9 0 1 A;b 0 0 2.4 1.2 .9 1.4 white;b 0 .61 1.8 .02 1.05 1.25 glass;c .5 0 .06 .9 9.5 steel;l .5 1.8 0 -2.5 1.8 0 .25 white
fishingboat|Small fishing boat|f|paint|b 0 0 5.4 2.2 -.3 1 A;l 2.6 .5 0 4 1.3 0 1.3 A;b 0 0 5.42 2.22 .8 1 white;b -.9 0 1.6 1.5 1 2.8 white;b -.1 0 .02 1.3 1.9 2.6 glass;b -.9 0 1.9 1.8 2.8 2.9 A;c 1.2 0 .06 1 4 iron;s 1.8 1.15 .5 .25 orange;l 1.2 3.6 0 -2.6 1.4 0 .03 iron
motorboat|Motorboat|f|paint|b -.3 0 4 1.8 -.2 .7 white;l 1.6 .3 0 2.9 .7 0 1 white;b -.3 0 4.02 1.82 .35 .5 A;b .6 0 .05 1.4 .7 1.2 glass;b -.5 0 .5 1.3 .7 1.05 dwood;b -2.4 0 .3 .4 .1 1.1 black
swimplatform|Swimming platform|f||b 0 0 3.6 3 .15 .4 wood;c -1.4 -1.1 .35 -.3 .15 blue;c 1.4 -1.1 .35 -.3 .15 blue;c -1.4 1.1 .35 -.3 .15 blue;c 1.4 1.1 .35 -.3 .15 blue;l 1.8 -.3 .4 1.7 1.2 .4 .05 steel;l 1.8 -.3 .9 1.7 1.2 .9 .05 steel
swimmer|Swimmer|f|paint skin|s 0 .15 0 .14 B .17;l .1 .05 .1 .6 .2 .3 .1 B;c 0 0 .14 .22 .33 A .08;c 0 0 .5 0 .02 white
paddler|Paddle-boarder|f|paint skin|b 0 0 3 .75 0 .13 A;b 0 0 .2 .3 .13 .95 #3f5a80;b 0 0 .26 .42 .95 1.55 #e8b92f;s 0 1.73 0 .13 B .16;l .1 1.9 .1 .3 .1 .5 .04 black
kayaker|Kayaker|f|paint skin|l -1.7 .2 0 1.7 .2 0 .5 A;l 1.7 .2 0 2.3 .35 0 .25 A;l -1.7 .2 0 -2.3 .35 0 .25 A;b 0 0 .26 .4 .4 .95 orange;s 0 1.13 0 .13 B .16;l .25 1 -.9 .25 .6 .9 .04 black
raft|Bamboo raft|f||b 0 0 4 1.8 0 .25 #b99a55;b -1 0 1.4 1.5 1.7 1.8 straw;b -1.6 .7 .06 .06 .25 1.7 wood;b -1.6 -.7 .06 .06 .25 1.7 wood;b -.4 .7 .06 .06 .25 1.7 wood;b -.4 -.7 .06 .06 .25 1.7 wood
fishfarm|Fish-farm ring|f||w 0 .2 0 .01 .01 black;l -4 .15 0 0 .15 4 .25 black;l 0 .15 4 4 .15 0 .25 black;l 4 .15 0 0 .15 -4 .25 black;l 0 .15 -4 -4 .15 0 .25 black;c -4 0 .05 0 1.2 steel;c 4 0 .05 0 1.2 steel;c 0 4 .05 0 1.2 steel;c 0 -4 .05 0 1.2 steel;l -4 1 0 0 1 4 .04 steel;l 0 1 4 4 1 0 .04 steel;l 4 1 0 0 1 -4 .04 steel;l 0 1 -4 -4 1 0 .04 steel
# Wild & roadside
rock|Boulder|n|rock|s 0 .4 0 .8 A .6
+|split|s -.35 .35 0 .6 A .55;s .45 .3 .1 .5 A .45
+|upright slab|b 0 0 1 .5 0 1.3 A;s .3 .1 .35 .4 A .3
rocks|Rocks|n|rock|s -.4 .2 0 .45 A .35;s .5 .15 .2 .35 A .25;s 0 .12 .5 .25 A .2
rockslab|Rock outcrop|n|rock|b 0 0 2.6 1.6 0 .5 A;b .3 -.2 1.7 1 .5 1 A;s -1.1 .2 .7 .6 A .35
cairn|Cairn|o|rock|c 0 0 .6 0 .4 A .45;c 0 0 .42 .4 .8 A .3;c 0 0 .28 .8 1.15 A .15;s 0 1.2 0 .15 A
logfallen|Fallen trunk|n||l -2 .3 0 1.8 .35 .3 .45 bark;l .5 .4 0 1 1.1 -.3 .12 bark;s -.6 .55 .1 .3 green .1
stump|Tree stump|n||c 0 0 .4 0 .45 bark .32;c 0 0 .3 .45 .46 straw
mushrooms|Mushrooms|n|paint|c 0 0 .03 0 .15 cream;c 0 0 .12 .14 .22 A .02;c .25 .1 .03 0 .1 cream;c .25 .1 .1 .09 .16 A .02;c -.1 .25 .025 0 .12 cream;c -.1 .25 .09 .11 .18 A .02
anthill|Ant hill|n||c 0 0 .6 0 .7 mud .1
termite|Termite mound|n||c 0 0 .6 0 1.4 terra .35;c .2 0 .35 1.2 2.4 terra .05
bones|Animal bones|n||s .5 .12 0 .14 bone .12;l -.5 .08 0 .4 .1 0 .07 bone;l -.3 .1 -.25 -.3 .1 .25 .04 bone;l 0 .1 -.28 0 .1 .28 .04 bone
huntstand|Hunting hide|o||b 0 0 1.4 1.4 2.8 4.4 wood;b 0 0 1.7 1.7 4.4 4.5 dwood;b 0 .71 1 .02 3.6 4 black;l -.9 0 -.9 -.6 2.8 -.6 .12 dwood;l .9 0 -.9 .6 2.8 -.6 .12 dwood;l -.9 0 .9 -.6 2.8 .6 .12 dwood;l .9 0 .9 .6 2.8 .6 .12 dwood;l 0 0 1.6 0 2.8 .7 .3 wood
birdhide|Bird hide|o|wood|b 0 0 3 1.8 0 2.1 A;b 0 .91 2.4 .02 1.2 1.45 black;b 0 0 3.3 2.2 2.1 2.2 dwood
ruinwall|Ruined wall|n|rock|b -1.2 0 1.4 .5 0 1.7 A;b 0 0 1.1 .5 0 1 A;b 1.1 0 1.2 .5 0 .5 A;s .3 .2 .8 .35 A .25
ruinhut|Ruined hut|o|rock|b 0 -1.5 4 .4 0 2 A;b -1.8 0 .4 3 0 1.4 A;b 1.8 -.5 .4 2 0 1 A;b -1.2 1.5 1.4 .4 0 .9 A;s .8 .2 .6 .5 A .3
standingstones|Stone circle|o|rock|b 2.4 0 .4 .7 0 1.6 A;b 1.2 2.1 .7 .4 0 1.9 A;b -1.2 2.1 .7 .4 0 1.4 A;b -2.4 0 .4 .7 0 1.8 A;b -1.2 -2.1 .7 .4 0 1.5 A;b 1.2 -2.1 .7 .4 0 1.7 A
tentcamp|Tent and camp chair|o|paint|g 0 0 2.4 2 0 1.3 A;b 1.8 .6 .5 .5 .35 .42 blue;b 2.02 .6 .05 .5 .42 .85 blue;b 1.8 .6 .4 .4 0 .35 iron
shepherdhut|Shepherd's hut|o|paint|b 0 0 3 1.8 .7 2.5 A;l -1.6 2.5 0 1.6 2.5 0 1.3 steel;w -1 .4 .8 .4 .1 iron;w -1 .4 -.8 .4 .1 iron;w 1 .4 .8 .4 .1 iron;w 1 .4 -.8 .4 .1 iron;c .9 0 .06 3 3.6 iron;b -1.7 0 .4 .8 0 .5 wood
trailsign|Trail signpost|o||b 0 0 .1 .1 0 2.1 wood;l 0 1.9 0 .8 1.9 .1 .15 yellow;l 0 1.6 0 -.7 1.6 .2 .15 yellow
milestone|Milestone|o|stone|b 0 0 .4 .25 0 .75 A;w 0 .75 0 .2 .25 A;b 0 .13 .25 .01 .3 .6 black
kmpost|Kilometre post|o||b 0 0 .14 .1 0 1 white;b 0 0 .15 .11 .75 .85 red
delineator|Road marker post|o||b 0 0 .12 .08 0 1 white;b 0 0 .125 .085 .7 .85 black;b 0 .045 .06 .01 .73 .82 orange
sosphone|Emergency phone|o||b 0 0 .35 .3 0 1.6 orange;b 0 .16 .2 .02 1 1.35 black;c 0 0 .03 1.6 2.4 steel;b 0 0 .4 .03 2.1 2.5 blue
chevron|Bend chevron board|o||b 0 0 1.4 .05 .7 1.3 black;l -.35 1 .04 -.1 1.25 .04 .12 white;l -.35 1 .04 -.1 .75 .04 .12 white;l .15 1 .04 .4 1.25 .04 .12 white;l .15 1 .04 .4 .75 .04 .12 white;b -.5 0 .07 .07 0 .7 steel;b .5 0 .07 .07 0 .7 steel
crashbarrier|Crash barrier|o||b 0 0 4 .08 .45 .75 steel;b -1.6 -.08 .1 .1 0 .7 steel;b 0 -.08 .1 .1 0 .7 steel;b 1.6 -.08 .1 .1 0 .7 steel
firebell|Fire-watch bell|o||b -.6 0 .12 .12 0 2.4 dwood;b .6 0 .12 .12 0 2.4 dwood;b 0 0 1.5 .12 2.4 2.52 dwood;c 0 0 .16 1.9 2.3 brass .08
snowpole|Snow marker pole|o||c 0 0 .04 0 3 orange;c 0 0 .05 1 1.4 black;c 0 0 .05 2.2 2.6 black
puddle|Puddle|n||c 0 0 .8 0 .015 #7f94a3
weeds|Weeds|n||c 0 0 .1 0 .5 grass .3;c .4 .2 .08 0 .05 leaf .35 .25;s .1 .5 0 .08 yellow
rubble|Rubble|n|stone|s 0 .2 0 .6 A .3;b .5 .3 .4 .3 0 .25 brick;b -.4 .3 .5 .25 0 .2 A;l -.5 .2 -.4 .3 .4 -.2 .07 rust
# People
person|Person standing|o|fabric cloth skin|b -.1 0 .16 .2 0 .85 B;b .1 0 .16 .2 0 .85 B;b 0 0 .42 .24 .85 1.45 A;s 0 1.63 0 .13 C .16;s 0 1.73 -.03 .13 #3b2a20 .09;l -.26 1.4 0 -.29 .85 .05 .1 A;l .26 1.4 0 .29 .85 .05 .1 A
+|hands on hips|b -.1 0 .16 .2 0 .85 B;b .1 0 .16 .2 0 .85 B;b 0 0 .42 .24 .85 1.45 A;s 0 1.63 0 .13 C .16;s 0 1.73 -.03 .13 #3b2a20 .09;l -.22 1.4 0 -.42 1.12 0 .1 A;l -.42 1.12 0 -.22 .92 .08 .1 C;l .22 1.4 0 .42 1.12 0 .1 A;l .42 1.12 0 .22 .92 .08 .1 C
+|in a sun hat|b -.1 0 .16 .2 0 .85 B;b .1 0 .16 .2 0 .85 B;b 0 0 .42 .24 .85 1.45 A;s 0 1.63 0 .13 C .16;c 0 0 .27 1.7 1.73 straw;c 0 0 .14 1.73 1.85 straw;l -.26 1.4 0 -.29 .85 .05 .1 C;l .26 1.4 0 .2 1.05 .22 .1 C
+|in a long dress|c 0 0 .3 .02 .95 A .19;b 0 0 .42 .24 .85 1.45 A;s 0 1.63 0 .13 C .16;s 0 1.73 -.03 .13 #3b2a20 .09;l -.26 1.4 0 -.29 .85 .05 .1 C;l .26 1.4 0 .29 .85 .05 .1 C
+|in a cap|b -.1 0 .16 .2 0 .85 B;b .1 0 .16 .2 0 .85 B;b 0 0 .42 .24 .85 1.45 A;s 0 1.63 0 .13 C .16;b 0 .05 .25 .32 1.71 1.79 B;l -.26 1.4 0 -.1 1.1 .22 .1 A;l .26 1.4 0 .1 1.1 .22 .1 A
personwave|Person waving|o|fabric cloth skin|b -.1 0 .16 .2 0 .85 B;b .1 0 .16 .2 0 .85 B;b 0 0 .42 .24 .85 1.45 A;s 0 1.63 0 .13 C .16;s 0 1.73 -.03 .13 #3b2a20 .09;l -.26 1.4 0 -.29 .85 .05 .1 A;l .24 1.4 0 .42 1.95 .05 .1 C
persondance|Person dancing|o|fabric cloth skin|l -.1 .85 0 -.25 0 .1 .16 B;l .1 .85 0 .22 0 -.12 .16 B;b 0 0 .42 .24 .85 1.45 A;s 0 1.63 0 .13 C .16;s 0 1.73 -.03 .13 #3b2a20 .09;l -.22 1.4 0 -.4 1.95 .05 .1 C;l .22 1.4 0 .42 1.9 .1 .1 C
+|one arm up|l -.1 .85 0 -.12 0 .25 .16 B;l .1 .85 0 .25 0 -.1 .16 B;b 0 0 .42 .24 .85 1.45 A;s 0 1.63 0 .13 C .16;s 0 1.73 -.03 .13 #3b2a20 .09;l -.22 1.4 0 -.5 1.15 .15 .1 C;l .22 1.4 0 .3 2 .05 .1 C
+|clapping|b -.1 0 .16 .2 0 .85 B;b .1 0 .16 .2 0 .85 B;b 0 0 .42 .24 .85 1.45 A;s 0 1.63 0 .13 C .16;s 0 1.73 -.03 .13 #3b2a20 .09;l -.22 1.38 0 0 1.5 .4 .1 C;l .22 1.38 0 0 1.5 .4 .1 C
personsit|Person sitting on the ground|o|fabric cloth skin|b 0 -.05 .4 .26 0 .58 A;b -.1 .3 .16 .55 .02 .2 B;b .1 .3 .16 .55 .02 .2 B;s 0 .76 -.03 .13 C .16;s 0 .86 -.06 .13 #3b2a20 .09
+|knees drawn up|b 0 -.05 .4 .26 0 .58 A;l -.1 .1 .05 -.1 .5 .32 .15 B;l .1 .1 .05 .1 .5 .32 .15 B;l -.1 .5 .32 -.1 .02 .48 .14 B;l .1 .5 .32 .1 .02 .48 .14 B;s 0 .76 -.03 .13 C .16;s 0 .86 -.06 .13 #3b2a20 .09
+|with a mug|b 0 -.05 .4 .26 0 .58 A;b -.1 .3 .16 .55 .02 .2 B;b .1 .3 .16 .55 .02 .2 B;s 0 .76 -.03 .13 C .16;s 0 .86 -.06 .13 #3b2a20 .09;l .2 .5 0 .15 .42 .28 .09 A;c .15 .32 .045 .4 .52 white
personchair|Person in a camp chair|o|fabric cloth skin|b 0 0 .55 .5 .38 .44 B;b 0 -.25 .55 .05 .44 .9 B;l -.25 0 .25 .25 .4 -.25 .04 iron;l .25 0 .25 -.25 .4 -.25 .04 iron;b 0 -.08 .4 .24 .44 1.02 A;b -.1 .18 .15 .45 .44 .6 #54575c;b .1 .18 .15 .45 .44 .6 #54575c;b -.1 .4 .14 .14 0 .5 #54575c;b .1 .4 .14 .14 0 .5 #54575c;s 0 1.2 -.06 .13 C .16;s 0 1.3 -.09 .13 #3b2a20 .09
personlie|Sunbather on a towel|o|fabric paint skin|b 0 0 .8 1.9 0 .03 B;b 0 -.35 .4 .6 .03 .24 A;b 0 0 .38 .25 .03 .2 A;b -.1 .48 .14 .75 .03 .16 C;b .1 .48 .14 .75 .03 .16 C;s 0 .15 -.8 .13 C .13;s 0 .17 -.88 .12 #3b2a20 .1
+|with a sun hat|b 0 0 .8 1.9 0 .03 B;b 0 -.35 .4 .6 .03 .24 A;b 0 0 .38 .25 .03 .2 A;b -.1 .48 .14 .75 .03 .16 C;b .1 .48 .14 .75 .03 .16 C;c 0 -.8 .26 .2 .23 straw;c 0 -.8 .13 .03 .33 straw
personhike|Hiker with a backpack|o|fabric cloth skin|b -.1 0 .16 .2 0 .85 B;b .1 0 .16 .2 0 .85 B;b 0 0 .42 .24 .85 1.45 A;s 0 1.63 0 .13 C .16;s 0 1.73 -.03 .13 #3b2a20 .09;b 0 -.24 .36 .24 .85 1.6 orange;c 0 -.24 .12 1.6 1.72 blue;l .3 1.05 .2 .34 0 .28 .03 steel;l .26 1.4 0 .3 1.05 .2 .1 A;l -.26 1.4 0 -.29 .85 .05 .1 A
personfish|Angler with a rod|o|fabric cloth skin|b -.1 0 .16 .2 0 .85 B;b .1 0 .16 .2 0 .85 B;b 0 0 .42 .24 .85 1.45 A;s 0 1.63 0 .13 C .16;c 0 0 .24 1.7 1.73 green;c 0 0 .14 1.73 1.84 green;l -.22 1.4 0 0 1.1 .3 .1 A;l .22 1.4 0 0 1.1 .3 .1 A;l 0 1 .25 0 2.5 2.2 .03 dwood;c .5 0 .13 0 .28 blue
personguitar|Guitar player|o|fabric cloth skin|b 0 0 .4 .35 0 .42 dwood;b 0 0 .4 .24 .42 1 A;b -.1 .22 .15 .45 .42 .58 B;b .1 .22 .15 .45 .42 .58 B;b -.1 .42 .14 .14 0 .44 B;b .1 .42 .14 .14 0 .44 B;s 0 1.18 0 .13 C .16;s 0 1.28 -.03 .13 #3b2a20 .09;w .05 .75 .22 .2 .1 wood;l .15 .8 .24 .75 1 .24 .06 dwood
persondrum|Drummer with a hand drum|o|fabric cloth skin|b 0 0 .4 .35 0 .42 wood;b 0 0 .4 .24 .42 1 A;b -.22 .25 .15 .45 .42 .58 B;b .22 .25 .15 .45 .42 .58 B;b -.22 .45 .14 .14 0 .44 B;b .22 .45 .14 .14 0 .44 B;s 0 1.18 0 .13 C .16;s 0 1.28 -.03 .13 #3b2a20 .09;c 0 .4 .1 0 .65 dwood .18;c 0 .4 .17 .65 .67 cream
personphoto|Photographer with a tripod|o|fabric cloth skin|b -.1 0 .16 .2 0 .85 B;b .1 0 .16 .2 0 .85 B;b 0 0 .42 .24 .85 1.45 A;s 0 1.63 0 .13 C .16;s 0 1.73 -.03 .13 #3b2a20 .09;l -.22 1.4 0 -.08 1.45 .45 .09 A;l .22 1.4 0 .08 1.45 .45 .09 A;b 0 .55 .16 .2 1.4 1.53 black;l 0 1.4 .55 -.3 0 .4 .03 iron;l 0 1.4 .55 .3 0 .4 .03 iron;l 0 1.4 .55 0 0 .95 .03 iron
personchild|Child playing|o|paint cloth skin|b -.07 0 .11 .14 0 .5 B;b .07 0 .11 .14 0 .5 B;b 0 0 .3 .18 .5 .9 A;s 0 1.05 0 .12 C .14;s 0 1.13 -.02 .12 #3b2a20 .08;l -.16 .85 0 -.35 1.1 .05 .08 C;l .16 .85 0 .35 .7 .1 .08 C
+|with a balloon|b -.07 0 .11 .14 0 .5 B;b .07 0 .11 .14 0 .5 B;b 0 0 .3 .18 .5 .9 A;s 0 1.05 0 .12 C .14;s 0 1.13 -.02 .12 #3b2a20 .08;l .16 .85 0 .3 1 .1 .08 C;l .3 1 .1 .35 1.9 .1 .02 white;s .35 2.05 .1 .17 red .2
personpair|Two people talking|o|fabric cloth skin|b -.45 0 .3 .2 0 .85 B;b -.45 0 .24 .42 .85 1.45 A;s -.43 1.63 0 .13 C .16;s -.47 1.73 0 .13 #3b2a20 .09;b .45 0 .3 .2 0 .85 #4a4d55;b .45 0 .24 .42 .85 1.45 cream;s .43 1.6 0 .13 C .16;s .47 1.7 0 .13 #6a4326 .09
personwork|Worker in a hi-vis vest|o|paint cloth skin|b -.1 0 .16 .2 0 .85 B;b .1 0 .16 .2 0 .85 B;b 0 0 .44 .26 .85 1.45 orange;b 0 0 .45 .27 1.08 1.14 white;s 0 1.63 0 .13 C .16;c 0 0 .16 1.7 1.84 A .1;l -.26 1.4 0 -.29 .85 .05 .1 orange;l .26 1.4 0 .15 1.05 .25 .1 orange
personride|Rider on a horse|o|fabric cloth skin|b 0 0 1.5 0.45 0.83 1.5 #7a4f33;b -0.69 -0.16 0.13 0.13 0 0.83 #7a4f33;b -0.69 0.16 0.13 0.13 0 0.83 #7a4f33;b 0.69 -0.16 0.13 0.13 0 0.83 #7a4f33;b 0.69 0.16 0.13 0.13 0 0.83 #7a4f33;l 0.7 1.4 0 1.2 1.95 0 0.2 #7a4f33;l 1.15 1.95 0 1.6 1.89 0 0.23 #7a4f33;l -.75 1.45 0 -1 .8 0 .1 black;b 0 0 .5 .5 1.5 1.58 dwood;b 0 0 .28 .4 1.55 2.15 A;b .08 -.28 .2 .14 1 1.65 B;b .08 .28 .2 .14 1 1.65 B;s 0 2.33 0 .13 C .16;s 0 2.42 0 .15 black .1
# Camps & expeditions
tentdome|Dome tent|o|paint|s 0 .1 0 1.35 A 1.2;b 0 1.12 .9 .3 0 .85 black;c 0 0 1.45 0 .05 iron
+|with a porch|s 0 .1 -.3 1.35 A 1.2;g 0 1.1 1.3 1.2 0 1 A;b 0 1.7 .7 .03 0 .5 black
+|two-tone|s 0 .1 0 1.35 A 1.2;s 0 .72 0 .95 white .7;b 0 1.12 .9 .3 0 .85 black
+|with a flysheet awning|s 0 .1 0 1.35 A 1.2;l -.9 1.1 1 -.9 1.4 2.2 .03 A 1.8;b -1.6 2.2 .04 .04 0 1.4 steel;b 0 2.2 .04 .04 0 1.4 steel;b 0 1.12 .8 .3 0 .85 black
tentridge|Ridge tent|o|fabric|g 0 0 2.6 1.8 0 1.4 A;b 1.31 0 .02 .5 0 .8 black;l 1.3 1.4 0 2.1 0 0 .02 white;l -1.3 1.4 0 -2.1 0 0 .02 white
+|scout pattern|b 0 0 2.6 2 0 .5 A;g 0 0 2.8 2.2 .5 1.7 A;b 1.31 0 .02 .7 0 1.1 black;l 1.4 1.7 0 2.4 0 0 .02 white;l -1.4 1.7 0 -2.4 0 0 .02 white
tentbell|Bell tent|o|cloth|c 0 0 2.3 0 .7 cream;c 0 0 2.4 .7 2.9 cream .05;b 0 2.25 1 .1 0 1.5 A;c 0 0 .04 2.8 3.2 wood
+|striped|c 0 0 2.3 0 .7 A;c 0 0 2.4 .7 1.6 white 1.4;c 0 0 1.4 1.6 2.9 A .05;b 0 2.25 1 .1 0 1.5 cream
tenttunnel|Tunnel tent|o|paint|c -1.3 0 .9 0 1 A .5;b 0 0 2.4 1.9 0 1 A;b 0 0 2.4 1.2 1 1.4 A;b 1.21 0 .02 1.1 0 1.15 black;b .3 .96 .7 .02 .4 .8 glass
tentmess|Mess tent|o|fabric|b 0 0 5 3.4 1.9 2 A;g 0 0 5.2 3.6 2 3.1 A;b -2.4 -1.6 .08 .08 0 2 wood;b 2.4 -1.6 .08 .08 0 2 wood;b -2.4 1.6 .08 .08 0 2 wood;b 2.4 1.6 .08 .08 0 2 wood;b 0 -1.65 5 .03 0 2 A;b 0 0 3.2 .8 .7 .76 wood;b -1.4 0 .08 .7 0 .7 wood;b 1.4 0 .08 .7 0 .7 wood
tentsafari|Safari tent|o||b 0 0 4 3 .25 2.1 #c9b98c;g 0 .5 4.8 4.6 2.1 3.2 #a8966a;b 0 .8 4.8 4.8 0 .25 wood;b 0 1.51 1.2 .02 .25 2 dwood;b -2.2 2.9 .1 .1 .25 2.2 dwood;b 2.2 2.9 .1 .1 .25 2.2 dwood
tentblack|Black goat-hair tent|o|fabric|l -2.6 .9 -1.4 0 2 0 .06 #37302b 3.4;l 0 2 0 2.6 .9 -1.4 .06 #37302b 3.4;b 0 -1.4 4.8 .04 0 1.1 #37302b;b -1.6 1.2 .06 .06 0 1.5 wood;b 1.6 1.2 .06 .06 0 1.5 wood;b 0 0 3 1.6 0 .12 A
tipi|Tipi|o|fabric|c 0 0 1.9 0 3.6 cream .15;c 0 0 1.93 .1 .5 A 1.68;l 0 3.5 0 .5 4.3 .2 .05 dwood;l 0 3.5 0 -.4 4.3 -.3 .05 dwood;b 0 1.55 .8 .5 0 1.2 dwood
tarpshelter|Tarpaulin shelter|o|paint|l 0 1.9 -1.5 0 .6 1.5 .04 A 3;b -1.4 -1.5 .06 .06 0 1.9 wood;b 1.4 -1.5 .06 .06 0 1.9 wood;b 0 0 2 1.2 0 .06 cream
+|pitched like a roof|g 0 0 3 2.6 .5 1.9 A;b -1.5 0 .06 .06 0 1.9 wood;b 1.5 0 .06 .06 0 1.9 wood;b 0 0 2 1.2 0 .06 cream
bivouac|Branch shelter|o||l -1.2 0 -1 0 1.5 0 .15 bark 1.6;l 1.2 0 -1 0 1.5 0 .15 dleaf 1.6;l 0 1.5 0 0 0 -2 .1 bark
igloo|Igloo|o||s 0 0 0 1.9 white 1.7;b 0 1.9 1 1 0 1 white;b 0 2.41 .7 .02 0 .75 black
sleepingbag|Sleeping mat and bag|o|paint|b 0 0 .7 2 0 .04 blue;b 0 .1 .6 1.7 .04 .2 A;b 0 -.8 .4 .25 .04 .16 white
campchairs|Two folding chairs|o|fabric|b -.5 0 .5 .45 .36 .42 A;b -.5 -.22 .5 .05 .42 .85 A;b -.5 0 .4 .35 0 .36 iron;b .5 0 .5 .45 .36 .42 A;b .5 -.22 .5 .05 .42 .85 A;b .5 0 .4 .35 0 .36 iron
camptable|Camp table with a stove|o|metal|b 0 0 1.2 .6 .68 .72 A;l -.5 0 -.25 .5 .68 .25 .04 iron;l .5 0 -.25 -.5 .68 .25 .04 iron;b -.25 0 .5 .3 .72 .8 green;c -.25 0 .13 .82 .98 steel;c .35 .1 .05 .72 .95 blue
coolbox|Cool box|o|paint|b 0 0 .6 .38 0 .36 A;b 0 0 .62 .4 .36 .44 white
+|two, stacked|b 0 0 .6 .38 0 .36 A;b 0 0 .62 .4 .36 .44 white;b .02 0 .5 .34 .44 .72 white;b .02 0 .52 .36 .72 .78 A
backpack|Backpack|o|paint|b 0 0 .36 .26 0 .62 A;c 0 0 .13 .62 .78 iron;b 0 .16 .26 .08 .08 .35 black
+|three together|b -.4 0 .36 .26 0 .62 A;b .05 .1 .36 .26 0 .55 green;b .5 0 .34 .26 0 .6 black;c -.4 0 .12 .62 .76 blue
jerrycans|Jerrycans|o||b -.2 0 .16 .33 0 .45 #5a6340;b .05 0 .16 .33 0 .45 #5a6340;b .3 .05 .18 .33 0 .42 blue
cauldron|Pot over a fire|o||c 0 0 .4 0 .12 dstone;c 0 0 .2 .12 .45 orange 0;l -.7 0 .4 0 1.5 0 .05 dwood;l .7 0 .4 0 1.5 0 .05 dwood;l 0 0 -.8 0 1.5 0 .05 dwood;c 0 0 .02 .9 1.45 iron;c 0 0 .2 .6 .9 black .26
spitroast|Spit roast|o||c 0 0 .7 0 .12 dstone;c 0 0 .4 .12 .4 orange 0;b -.9 0 .07 .07 0 1 iron;b .9 0 .07 .07 0 1 iron;l -1.1 .95 0 1.1 .95 0 .04 steel;l -.45 .95 0 .45 .95 0 .3 #9a5a30
bonfire|Bonfire|o||c 0 0 1.3 0 1.4 bark .2;l -1 0 .3 .2 1.9 0 .16 dwood;l 1 0 .3 -.1 1.9 0 .16 dwood;l 0 0 -1.1 0 2 .1 .16 dwood;c 0 0 .8 .7 2.6 orange 0;c .1 .1 .45 1.2 3.1 yellow 0
+|pallet stack|b 0 0 1.4 1.4 0 .9 wood;b 0 0 1.1 1.1 .9 1.6 dwood;c 0 0 .7 1.4 3.2 orange 0;c .1 0 .4 1.8 3.6 yellow 0
embers|Burnt-out fire|n||c 0 0 .5 0 .06 dstone;l -.3 .05 -.1 .3 .1 .1 .08 black;s .4 .07 .3 .12 dstone;s -.45 .07 .1 .12 dstone
showertent|Shower tent|o|paint|b 0 0 1 1 0 2.1 A;c 0 0 .7 2.1 2.5 white .05
campkitchen|Field kitchen|o||b 0 0 2.4 .7 .8 .86 steel;b -1.1 0 .06 .6 0 .8 iron;b 1.1 0 .06 .6 0 .8 iron;c -.7 0 .22 .86 1.15 steel;c 0 0 .26 .86 1.25 black;b .7 0 .5 .4 .86 1.05 red;b 0 0 2.8 1.6 2.2 2.26 cream;b -1.3 -.7 .05 .05 0 2.2 iron;b 1.3 -.7 .05 .05 0 2.2 iron;b -1.3 .7 .05 .05 0 2.2 iron;b 1.3 .7 .05 .05 0 2.2 iron
telescopetripod|Astronomer's telescope|o||l 0 1.1 0 -.45 0 .3 .04 iron;l 0 1.1 0 .45 0 .3 .04 iron;l 0 1.1 0 0 0 -.5 .04 iron;l 0 1 -.4 0 1.8 .6 .2 white
easel|Painter's easel|o|paint|l -.35 0 .1 0 1.8 -.1 .04 wood;l .35 0 .1 0 1.8 -.1 .04 wood;l 0 0 -.6 0 1.6 -.1 .04 wood;b 0 .06 .8 .04 .8 1.4 white;b 0 .085 .7 .01 .85 1.1 green;b 0 .085 .7 .01 1.1 1.35 A
digpit|Archaeological dig|o||b 0 0 4 3 0 .04 mud;b -1 0 1.6 2.4 .04 .06 soil;b 1 .5 1.6 1.4 .04 .06 #4c3626;l -2 .3 -1.5 2 .3 -1.5 .02 white;l -2 .3 1.5 2 .3 1.5 .02 white;c -2 -1.5 .03 0 .5 red;c 2 -1.5 .03 0 .5 red;c -2 1.5 .03 0 .5 red;c 2 1.5 .03 0 .5 red;b 1 .5 .7 .3 .06 .2 bone
surveytripod|Surveyor's level|o||l 0 1.35 0 -.45 0 .3 .05 yellow;l 0 1.35 0 .45 0 .3 .05 yellow;l 0 1.35 0 0 0 -.5 .05 yellow;b 0 0 .2 .25 1.35 1.6 green
quadbike|Quad bike|o|paint|b 0 0 1.3 .5 .45 .8 A;b -.2 0 .7 .4 .8 .92 black;w -.6 .3 .42 .3 .22 tyre;w -.6 .3 -.42 .3 .22 tyre;w .6 .3 .42 .3 .22 tyre;w .6 .3 -.42 .3 .22 tyre;l .45 .8 0 .3 1.1 0 .05 iron;l .3 1.1 -.35 .3 1.1 .35 .04 black
jeep|Open off-roader|o|car|b 0 0 3.6 1.6 .5 1.05 A;b 1.2 0 1.1 1.5 1.05 1.2 A;b .55 0 .06 1.45 1.05 1.6 glass;b -.3 0 .5 1.2 1.05 1.4 dwood;b -1.1 0 .5 1.2 1.05 1.4 dwood;w -1.1 .4 .8 .4 .28 tyre;w -1.1 .4 -.8 .4 .28 tyre;w 1.2 .4 .8 .4 .28 tyre;w 1.2 .4 -.8 .4 .28 tyre;w -1.95 .85 0 .36 .22 tyre x
rooftent|Car with a roof tent|o|car fabric|b 0 0 4.3 1.8 .4 1 A;b -.4 0 2.6 1.6 1 1.6 glass;b -.4 0 2.5 1.62 1.55 1.7 A;b -.4 0 1.6 1.4 1.75 1.9 black;g -.4 0 1.7 2 1.9 3 B;l -.4 1.8 .9 -.4 0 1.7 .05 steel .4;w -1.3 .34 .8 .34 .22 tyre;w -1.3 .34 -.8 .34 .22 tyre;w 1.35 .34 .8 .34 .22 tyre;w 1.35 .34 -.8 .34 .22 tyre
campervanawn|Camper with an awning|o|paint fabric|b -.6 0 4.6 2.2 .45 2.6 A;b 2.1 0 1 2 .45 1.5 A;b 1.75 0 .7 1.9 1.4 2 glass;b -.6 .02 4.62 2.22 1.6 2.62 white;b -1 1.13 1.4 .02 1.7 2.2 glass;l -.8 2.4 1.1 -.8 2.05 3 .04 B 3.2;b -2.3 3 .04 .04 0 2.05 steel;b .7 3 .04 .04 0 2.05 steel;w -1.7 .36 .95 .36 .25 tyre;w -1.7 .36 -.95 .36 .25 tyre;w 1.7 .36 .95 .36 .25 tyre;w 1.7 .36 -.95 .36 .25 tyre
snowmobile|Snowmobile|o|paint|b 0 0 1.9 .5 .3 .7 A;b -.4 0 1 .4 .7 .95 black;l .6 .7 0 .4 1.1 0 .05 iron;l .4 1.1 -.3 .4 1.1 .3 .04 iron;b -.5 0 1.5 .4 0 .3 black;b .9 .4 1 .12 0 .06 steel;b .9 -.4 1 .12 0 .06 steel
sledge|Loaded sledge|o|fabric|b 0 .3 2.2 .06 0 .1 wood;b 0 -.3 2.2 .06 0 .1 wood;b 0 0 2 .7 .25 .32 wood;b -.8 0 .06 .6 .05 .25 wood;b .8 0 .06 .6 .05 .25 wood;b -.1 0 1.5 .6 .32 .7 A
skirack|Skis stuck in the snow|o|paint|l -.4 0 0 -.45 1.8 0 .04 A .1;l -.25 0 0 -.2 1.8 0 .04 A .1;l .2 0 0 .15 1.7 0 .04 blue .1;l .35 0 0 .4 1.7 0 .04 blue .1;c .6 0 .02 0 1.2 iron;c -.7 0 .02 0 1.2 iron
drillrig|Research drill|o||l 0 4 0 -.9 0 .7 .1 yellow;l 0 4 0 .9 0 .7 .1 yellow;l 0 4 0 0 0 -1.1 .1 yellow;c 0 0 .08 0 3.8 steel;b 0 -.6 .8 .6 0 .8 red
aeroplanewreck|Wrecked light aircraft|o|paint|l -3 .9 0 1.6 .6 0 1.1 A;l 1.5 .6 0 2.4 .5 0 .8 white;l .6 1 .4 1 .3 4.6 .15 A 1.2;l .6 1 -.4 .2 1.6 -3.2 .15 A 1.2;b -2.9 0 .8 .1 1.2 2.3 A;b 1 0 .8 .8 1.1 1.4 glass;l 2.5 1.3 .2 2.5 -.1 -.2 .1 iron
hermitcave|Hermit's stone hut|o|rock|c 0 0 1.8 0 1.4 A 1.5;c 0 0 1.5 1.4 2.4 A .2;b 0 1.55 .8 .5 0 1.3 black;c 1.3 1.6 .25 0 .3 dwood
# Parties & events
djbooth|DJ booth|o|paint|b 0 .2 2.2 .7 0 1.05 A;b 0 .2 2.3 .8 1.05 1.1 black;c -.5 .2 .2 1.1 1.14 steel;c .5 .2 .2 1.1 1.14 steel;b 0 .2 .4 .4 1.1 1.18 iron;b 0 -.45 .4 .24 .3 1.55 black;s 0 1.73 -.45 .13 #b57a50 .16;l -.2 1.45 -.45 -.45 1.15 .1 .1 #b57a50;l .2 1.45 -.45 .45 2 -.4 .1 #b57a50
speakerstack|Loudspeaker stack|o||b 0 0 1 .8 0 1 black;w 0 .5 .41 .35 .02 iron;b 0 0 .8 .7 1 2.2 #2d3034;w 0 1.35 .36 .22 .02 steel;w 0 1.85 .36 .16 .02 steel
partylights|String of lights|o|paint|b -3 0 .07 .07 0 2.8 wood;b 3 0 .07 .07 0 2.8 wood;l -3 2.7 0 0 2.2 0 .02 black;l 0 2.2 0 3 2.7 0 .02 black;s -2.2 2.5 0 .09 lamp;s -1.4 2.35 0 .09 A;s -.6 2.2 0 .09 lamp;s .2 2.15 0 .09 A;s 1 2.25 0 .09 lamp;s 1.8 2.4 0 .09 A;s 2.6 2.55 0 .09 lamp
+|paper lanterns|b -3 0 .07 .07 0 2.8 wood;b 3 0 .07 .07 0 2.8 wood;l -3 2.7 0 3 2.7 0 .02 black;s -2 2.4 0 .25 A;s -.7 2.4 0 .25 white;s .7 2.4 0 .25 A;s 2 2.4 0 .25 yellow
+|bunting|b -3 0 .07 .07 0 2.8 wood;b 3 0 .07 .07 0 2.8 wood;l -3 2.7 0 3 2.7 0 .02 white;b -2.3 0 .4 .02 2.35 2.68 A;b -1.4 0 .4 .02 2.35 2.68 yellow;b -.5 0 .4 .02 2.35 2.68 A;b .4 0 .4 .02 2.35 2.68 white;b 1.3 0 .4 .02 2.35 2.68 A;b 2.2 0 .4 .02 2.35 2.68 yellow
tikitorch|Garden torch|o||c 0 0 .03 0 1.4 wood;c 0 0 .05 1.4 1.6 dwood .08;c 0 0 .07 1.6 1.9 orange 0
partytable|Party buffet table|o|fabric|b 0 0 2 .8 0 .76 A;b -.6 0 .4 .3 .76 .84 white;c 0 0 .16 .76 .95 pink;c 0 0 .1 .95 1.1 white;c .5 .15 .05 .76 1.02 green;c .65 0 .05 .76 1.02 green;b .75 -.2 .3 .2 .76 .82 orange
+|with a punch bowl|b 0 0 2 .8 0 .76 A;c 0 0 .16 .76 1 glass .26;c 0 0 .24 .97 .99 red;c -.5 .1 .04 .76 .88 white;c -.6 -.1 .04 .76 .88 white;c -.7 .15 .04 .76 .88 white;b .6 0 .5 .35 .76 .84 straw
balloons|Bunch of balloons|o|paint|b 0 0 .18 .18 0 .15 stone;l 0 .15 0 -.25 1.5 0 .015 white;l 0 .15 0 .25 1.6 .05 .015 white;l 0 .15 0 0 1.8 -.1 .015 white;s -.27 1.68 0 .2 A .24;s .27 1.78 .05 .2 yellow .24;s 0 2 -.1 .2 white .24
balloonarch|Balloon arch|o|paint|l -1.4 0 0 -1.3 1.5 0 .12 A;l 1.4 0 0 1.3 1.5 0 .12 A;s -1.4 .3 0 .25 A;s -1.4 .8 0 .25 white;s -1.3 1.3 0 .25 A;s -1.05 1.75 0 .25 white;s -.6 2.1 0 .25 A;s 0 2.25 0 .25 white;s .6 2.1 0 .25 A;s 1.05 1.75 0 .25 white;s 1.3 1.3 0 .25 A;s 1.4 .8 0 .25 white;s 1.4 .3 0 .25 A
tikibar|Thatched bar|o||b 0 .6 2.6 .4 0 1.05 wood;b 0 .6 2.8 .6 1.05 1.12 dwood;b -1.3 -.7 .1 .1 0 2.2 bark;b 1.3 -.7 .1 .1 0 2.2 bark;b -1.3 .7 .1 .1 0 2.2 bark;b 1.3 .7 .1 .1 0 2.2 bark;g 0 0 3.6 2.8 2.1 3.1 straw;b 0 -.6 2.2 .3 .9 1.3 wood;c -.5 -.6 .05 1.3 1.6 green;c 0 -.6 .05 1.3 1.6 red;c .5 -.6 .05 1.3 1.6 yellow;c -.8 1.2 .18 0 .7 wood;c .1 1.25 .18 0 .7 wood
marquee|Marquee|o|fabric|b 0 0 8 5.6 2.1 2.2 white;g 0 0 8.4 6 2.2 3.9 white;b 0 -2.8 8 .04 0 2.2 white;b -4 0 .04 5.6 0 2.2 white;b -2 2.8 .1 .1 0 2.2 steel;b 2 2.8 .1 .1 0 2.2 steel;b -4 2.8 .1 .1 0 2.2 steel;b 4 2.8 .1 .1 0 2.2 steel;b 0 3 8.4 .05 2 2.3 A;c -2.2 0 .7 0 .75 A;c 2.2 0 .7 0 .75 A;c 0 -1 .7 0 .75 A
+|striped|b 0 0 8 5.6 2.1 2.2 A;g -3 0 2 6 2.2 3.9 A;g -1 0 2 6 2.2 3.9 white;g 1 0 2 6 2.2 3.9 A;g 3 0 2 6 2.2 3.9 white;b 0 -2.8 8 .04 0 2.2 A;b -4 2.8 .1 .1 0 2.2 steel;b 4 2.8 .1 .1 0 2.2 steel;b 0 0 5 .8 0 .75 white
festivalstage|Festival stage|o|paint|b 0 0 9 5.5 0 1.1 iron;b 0 -2.6 9 .15 1.1 5.4 black;b -4.4 2.5 .3 .3 1.1 5.6 steel;b 4.4 2.5 .3 .3 1.1 5.6 steel;b 0 0 9.6 6 5.6 5.85 A;b -3.7 2.2 .9 .8 1.1 3.6 black;b 3.7 2.2 .9 .8 1.1 3.6 black;b 0 -2.5 5 .05 2.2 4.8 A;b 0 2.5 9 .3 5.3 5.6 steel;s -2 5.2 2.5 .2 lamp;s 0 5.2 2.5 .2 lamp;s 2 5.2 2.5 .2 lamp;c -1.2 -.6 .4 1.1 1.7 red;c 1 .5 .03 1.1 2.6 steel;b 1 .2 .4 .24 1.1 2.5 blue;s 1 2.75 .2 .14 #8a5a3a
filmscreen|Open-air cinema screen|o||b 0 0 6 .12 1.3 4.7 white;b 0 -.08 6.3 .1 1.15 4.85 black;l -2.8 1.3 0 -2.8 0 0 .12 iron;l 2.8 1.3 0 2.8 0 0 .12 iron;l -2.8 3 -.1 -2.8 0 -1.6 .08 iron;l 2.8 3 -.1 2.8 0 -1.6 .08 iron
haybaleseat|Straw-bale seat|o||b 0 0 1.6 .5 0 .42 straw
+|with a blanket|b 0 0 1.6 .5 0 .42 straw;b -.2 0 .8 .54 .3 .45 red
picnicblanket|Picnic blanket with a basket|o|fabric|b 0 0 1.9 1.6 0 .03 A;b .5 -.3 .45 .3 .03 .3 #b08a50;c -.3 .2 .1 .03 .07 white;c .1 .4 .1 .03 .07 white;c -.4 -.3 .04 .03 .3 green
+|chequered|b 0 0 1.9 1.6 0 .03 white;b -.6 -.5 .35 .35 .03 .04 A;b .1 -.5 .35 .35 .03 .04 A;b .75 .2 .35 .35 .03 .04 A;b -.3 .2 .35 .35 .03 .04 A;b .3 .55 .45 .3 .03 .3 #b08a50;c -.6 .5 .1 .03 .07 white
hotairballoon|Hot-air balloon on its ropes|o|paint|b 0 0 1.3 1.3 0 1.1 #a87b48;l -.6 1.1 -.6 -1 3 -1 .03 iron;l .6 1.1 -.6 1 3 -1 .03 iron;l -.6 1.1 .6 -1 3 1 .03 iron;l .6 1.1 .6 1 3 1 .03 iron;c 0 0 1.4 3 5.2 A 3.6;c 0 0 3.6 5.2 6.4 white 4.2;c 0 0 4.2 6.4 8.4 A 4;c 0 0 4 8.4 10.6 yellow 2.4;c 0 0 2.4 10.6 11.6 A .3
paraglider|Paraglider laid out|o|paint|l -4 .1 -.6 0 .25 -1.1 .12 A 1.6;l 0 .25 -1.1 4 .1 -.6 .12 white 1.6;l -3 .1 0 0 .1 2.6 .02 white;l 3 .1 0 0 .1 2.6 .02 white;b 0 2.8 .5 .4 0 .7 black
kite|Kite in the air|o|paint fabric|b -.1 0 .16 .2 0 .85 #3f5a80;b .1 0 .16 .2 0 .85 #3f5a80;b 0 0 .42 .24 .85 1.45 B;s 0 1.63 0 .13 #b57a50 .16;l .1 1.3 .2 1.6 8 2.6 .02 white;l 1.2 7.6 2.5 2 9.4 2.8 .06 A 1.1;l 1.3 7.7 2.5 .9 6.6 2.3 .04 yellow .15
bbqparty|Barbecue grill, smoking|o|metal|w 0 .75 0 .32 1 A x;b 0 0 1 .6 .75 .8 steel;l -.4 .5 0 -.4 0 .25 .05 iron;l .4 .5 0 .4 0 .25 .05 iron;l -.4 .5 0 -.4 0 -.25 .05 iron;l .4 .5 0 .4 0 -.25 .05 iron;s .1 1.3 0 .16 #c9cccf;s .2 1.75 .05 .22 #d5d8da;s .35 2.3 0 .28 #dfe2e4
drinksbucket|Ice bucket with bottles|o|paint|c 0 0 .28 0 .35 steel .33;c -.1 0 .04 .3 .6 green;c .1 .08 .04 .3 .6 A;c 0 -.12 .04 .3 .6 dwood
photobackdrop|Flower arch|o|flower|l -1.1 0 0 -1.1 2 0 .1 wood;l 1.1 0 0 1.1 2 0 .1 wood;l -1.1 2 0 1.1 2 0 .1 wood;s -1.1 1.9 0 .35 A;s -.5 2.1 0 .3 leaf;s 0 2.15 0 .35 A;s .5 2.1 0 .3 leaf;s 1.1 1.9 0 .35 A;s -1.1 1.2 0 .25 leaf;s 1.1 1.2 0 .25 leaf
chairrows|Rows of chairs|o|fabric|b -1.2 -.6 1.6 .45 .4 .46 A;b -1.2 -.8 1.6 .05 .46 .9 A;b 1.2 -.6 1.6 .45 .4 .46 A;b 1.2 -.8 1.6 .05 .46 .9 A;b -1.2 .6 1.6 .45 .4 .46 A;b -1.2 .4 1.6 .05 .46 .9 A;b 1.2 .6 1.6 .45 .4 .46 A;b 1.2 .4 1.6 .05 .46 .9 A;b -1.2 -.6 1.4 .3 0 .4 iron;b 1.2 -.6 1.4 .3 0 .4 iron;b -1.2 .6 1.4 .3 0 .4 iron;b 1.2 .6 1.4 .3 0 .4 iron
filmcamera|Film camera on a dolly|o||b 0 0 1 .8 .12 .25 black;w -.4 .12 .4 .12 .08 tyre;w .4 .12 .4 .12 .08 tyre;w -.4 .12 -.4 .12 .08 tyre;w .4 .12 -.4 .12 .08 tyre;c 0 0 .06 .25 1.3 steel;b 0 .1 .3 .7 1.3 1.65 black;w 0 1.75 -.05 .16 .06 black x;b 0 .5 .22 .14 1.38 1.56 iron
partylitter|Left-over cups and cans|n|paint|c 0 0 .05 0 .13 A;c .3 .2 .05 0 .13 white;c -.35 .1 .04 0 .12 steel;b .1 -.35 .3 .2 0 .06 #b08a50;b -.2 .4 .12 .08 0 .03 white
# Animals of field and wild
sheep|Sheep|o||s 0 .6 0 .5 cream .33;s .55 .8 0 .16 #3a3632;b -.25 .1 .08 .25 0 .35 #3a3632;b .25 .1 .08 .25 0 .35 #3a3632;s 1 .6 1.1 .5 cream .33;s .45 .7 1.15 .16 #3a3632;b .8 1.1 .08 .25 0 .35 #3a3632;b 1.2 1.1 .08 .25 0 .35 #3a3632;s -1.1 .6 .9 .5 cream .33;s -1.6 .8 .9 .16 #3a3632;b -1.3 .9 .08 .25 0 .35 #3a3632;b -.9 .9 .08 .25 0 .35 #3a3632
cow|Cow|o|cattle|b 0 0 1.6 0.6 0.77 1.4 A;b -0.73 -0.23 0.14 0.14 0 0.77 A;b -0.73 0.23 0.14 0.14 0 0.77 A;b 0.73 -0.23 0.14 0.14 0 0.77 A;b 0.73 0.23 0.14 0.14 0 0.77 A;l 0.75 1.3 0 1.15 1.55 0 0.27 A;l 1.1 1.55 0 1.55 1.49 0 0.3 A;b -.1 0 .5 .62 .85 1.42 white;s -.4 .75 0 .18 pink .12;b 1.35 0 .06 .5 1.6 1.66 bone
+|lying down|b 0 0 1.6 .8 0 .75 A;b .1 0 .5 .82 .2 .77 white;l .7 .6 0 1.05 1 0 .3 A;l 1 1 0 1.4 .9 0 .28 A
+|grazing|b 0 0 1.6 0.6 0.77 1.4 A;b -0.73 -0.23 0.14 0.14 0 0.77 A;b -0.73 0.23 0.14 0.14 0 0.77 A;b 0.73 -0.23 0.14 0.14 0 0.77 A;b 0.73 0.23 0.14 0.14 0 0.77 A;l 0.75 1.3 0 1.2 0.65 0 0.27 A;l 1.15 0.65 0 1.55 0.59 0 0.3 A;b -.1 0 .5 .62 .85 1.42 white
horses|Horse|o|cattle|b 0 0 1.6 0.5 0.85 1.55 A;b -0.74 -0.18 0.13 0.13 0 0.85 A;b -0.74 0.18 0.13 0.13 0 0.85 A;b 0.74 -0.18 0.13 0.13 0 0.85 A;b 0.74 0.18 0.13 0.13 0 0.85 A;l 0.75 1.45 0 1.3 2.05 0 0.23 A;l 1.25 2.05 0 1.75 1.99 0 0.25 A;l -.78 1.5 0 -1.05 .8 0 .1 black;l .75 1.6 0 1.2 2.1 0 .08 black
deer|Deer|o||b 0 0 1.1 0.36 0.58 1.05 #9a6a40;b -0.51 -0.14 0.08 0.08 0 0.58 #9a6a40;b -0.51 0.14 0.08 0.08 0 0.58 #9a6a40;b 0.51 -0.14 0.08 0.08 0 0.58 #9a6a40;b 0.51 0.14 0.08 0.08 0 0.58 #9a6a40;l 0.5 0.95 0 0.8 1.5 0 0.16 #9a6a40;l 0.75 1.5 0 1.08 1.44 0 0.18 #9a6a40;l .8 1.5 .05 .75 2 .3 .04 bone;l .8 1.5 -.05 .75 2 -.3 .04 bone;l .75 1.8 .2 .95 2 .3 .03 bone;l .75 1.8 -.2 .95 2 -.3 .03 bone
+|doe and fawn|b 0 0 1.1 0.34 0.58 1.05 #a87849;b -0.51 -0.13 0.08 0.08 0 0.58 #a87849;b -0.51 0.13 0.08 0.08 0 0.58 #a87849;b 0.51 -0.13 0.08 0.08 0 0.58 #a87849;b 0.51 0.13 0.08 0.08 0 0.58 #a87849;l 0.5 0.95 0 0.8 1.45 0 0.15 #a87849;l 0.75 1.45 0 1.06 1.39 0 0.17 #a87849;b -0.2 0.8 0.6 0.2 0.33 0.6 #b98a58;b -0.47 0.73 0.05 0.05 0 0.33 #b98a58;b -0.47 0.88 0.05 0.05 0 0.33 #b98a58;b 0.07 0.73 0.05 0.05 0 0.33 #b98a58;b 0.07 0.88 0.05 0.05 0 0.33 #b98a58;l 0.05 0.5 0.8 0.25 0.82 0.8 0.09 #b98a58;l 0.2 0.82 0.8 0.41 0.76 0.8 0.1 #b98a58
boar|Wild boar|n||s 0 .5 0 .6 #4a3b30 .33;l .5 .5 0 .95 .4 0 .28 #4a3b30;b -.3 .1 .1 .3 0 .3 #3a2e26;b .3 .1 .1 .3 0 .3 #3a2e26;b .85 .1 .1 .04 .35 .45 bone
fox|Fox|n||s 0 .33 0 .32 #c8662c .14;s .38 .45 0 .13 #c8662c;l .45 .43 0 .62 .4 0 .07 white;l -.3 .35 0 -.75 .3 0 .13 #c8662c;b -.18 0 .06 .16 0 .25 black;b .18 0 .06 .16 0 .25 black
rabbits|Rabbits|n||s 0 .14 0 .17 #9a8670 .13;s .16 .27 0 .08 #9a8670;b .14 0 .03 .1 .3 .46 #9a8670;s -.5 .14 .4 .17 #b09a80 .13;s -.35 .27 .4 .08 #b09a80;b -.37 .4 .03 .1 .3 .46 #b09a80
antelope|Antelopes|o||b 0 0 0.95 0.3 0.52 0.95 #c79a62;b -0.44 -0.11 0.07 0.07 0 0.52 #c79a62;b -0.44 0.11 0.07 0.07 0 0.52 #c79a62;b 0.44 -0.11 0.07 0.07 0 0.52 #c79a62;b 0.44 0.11 0.07 0.07 0 0.52 #c79a62;l 0.42 0.85 0 0.69 1.35 0 0.14 #c79a62;l 0.64 1.35 0 0.93 1.29 0 0.15 #c79a62;l .65 1.35 .06 .5 1.85 .1 .035 black;l .65 1.35 -.06 .5 1.85 -.1 .035 black;b -0.6 1.3 0.9 0.3 0.5 0.9 #b98a52;b -1.02 1.19 0.07 0.07 0 0.5 #b98a52;b -1.02 1.42 0.07 0.07 0 0.5 #b98a52;b -0.18 1.19 0.07 0.07 0 0.5 #b98a52;b -0.18 1.42 0.07 0.07 0 0.5 #b98a52;l -0.2 0.8 1.3 0.15 0.5 1.3 0.14 #b98a52;l 0.1 0.5 1.3 0.35 0.44 1.3 0.15 #b98a52
zebra|Zebra|o||b 0 0 1.4 0.45 0.74 1.35 white;b -0.64 -0.17 0.11 0.11 0 0.74 white;b -0.64 0.17 0.11 0.11 0 0.74 white;b 0.64 -0.17 0.11 0.11 0 0.74 white;b 0.64 0.17 0.11 0.11 0 0.74 white;l 0.65 1.25 0 1.1 1.75 0 0.2 white;l 1.05 1.75 0 1.45 1.69 0 0.23 white;b -.45 0 .12 .47 .74 1.36 black;b -.15 0 .12 .47 .74 1.36 black;b .15 0 .12 .47 .74 1.36 black;b .45 0 .12 .47 .74 1.36 black;l .75 1.45 0 1.1 1.85 0 .08 black
elephant|Elephant|o||b 0 0 2.8 1.5 1.3 2.9 #85827f;b -1 .45 .45 .45 0 1.3 #7a7775;b -1 -.45 .45 .45 0 1.3 #7a7775;b 1 .45 .45 .45 0 1.3 #7a7775;b 1 -.45 .45 .45 0 1.3 #7a7775;s 1.8 2.7 0 .65 #85827f .7;l 2.3 2.5 0 2.7 .4 0 .3 #7a7775;b 1.6 .95 .12 .9 2 3.1 #75726f;b 1.6 -.95 .12 .9 2 3.1 #75726f;l 2.2 2.1 .3 2.9 1.9 .35 .1 bone;l 2.2 2.1 -.3 2.9 1.9 -.35 .1 bone
giraffe|Giraffe|o||b 0 0 1.6 0.6 1.49 2.7 #d9a95a;b -0.72 -0.22 0.16 0.16 0 1.49 #d9a95a;b -0.72 0.22 0.16 0.16 0 1.49 #d9a95a;b 0.72 -0.22 0.16 0.16 0 1.49 #d9a95a;b 0.72 0.22 0.16 0.16 0 1.49 #d9a95a;l 0.75 2.6 0 1.7 4.8 0 0.27 #d9a95a;l 1.65 4.8 0 2.15 4.74 0 0.3 #d9a95a;b -.3 0 .35 .62 1.8 2.5 #8a5a30;b .3 0 .3 .62 2 2.6 #8a5a30;b 1.5 0 .05 .2 4.8 5.05 #8a5a30
ostrich|Ostriches|o||s 0 1.4 0 .5 black .4;c 0 -.12 .04 0 1.1 pink;c 0 .12 .04 0 1.1 pink;l .35 1.5 0 .6 2.3 0 .08 pink;s .66 2.38 0 .11 pink;s -.5 1.45 0 .2 white;s -1 1.3 1.2 .45 #7a6a58 .36;c -1 1.1 .04 0 1 pink;c -1 1.3 .04 0 1 pink;l -.7 1.4 1.2 -.5 2.1 1.2 .08 pink;s -.44 2.18 1.2 .1 pink
reindeer|Reindeer|o||b 0 0 1.3 0.42 0.63 1.15 #8a7868;b -0.6 -0.16 0.1 0.1 0 0.63 #8a7868;b -0.6 0.16 0.1 0.1 0 0.63 #8a7868;b 0.6 -0.16 0.1 0.1 0 0.63 #8a7868;b 0.6 0.16 0.1 0.1 0 0.63 #8a7868;l 0.6 1.05 0 1 1.35 0 0.19 #8a7868;l 0.95 1.35 0 1.3 1.29 0 0.21 #8a7868;b -.65 0 .1 .3 .7 1.1 white;l .95 1.4 .08 .7 2 .4 .05 bone;l .95 1.4 -.08 .7 2 -.4 .05 bone;l .75 1.85 .32 1.05 2.05 .35 .04 bone;l .75 1.85 -.32 1.05 2.05 -.35 .04 bone
huskies|Sled dogs|o||s 0 .4 0 .38 #6f7680 .17;s .42 .58 0 .14 #6f7680;l -.32 .45 0 -.55 .75 0 .1 white;b -.2 0 .07 .2 0 .3 white;b .2 0 .07 .2 0 .3 white;s -.1 .4 .8 .38 white .17;s .32 .58 .8 .14 white;l -.42 .45 .8 -.65 .75 .8 .1 white;b -.3 .8 .07 .2 0 .3 white;b .1 .8 .07 .2 0 .3 white
kangaroo|Kangaroos|o||s 0 .75 0 .3 #a8764c .45;l 0 1 0 .15 1.45 0 .15 #a8764c;s .2 1.5 0 .12 #a8764c;b .15 1.55 .04 .14 1.55 1.75 #a8764c;l -.2 .45 0 -.95 .05 0 .13 #a8764c;b .1 .12 .5 .1 0 .1 #8a5c38;b .1 -.12 .5 .1 0 .1 #8a5c38;l .2 .9 .12 .4 .7 .12 .06 #8a5c38
flamingos|Flamingos|o||c 0 0 .025 0 .85 pink;s 0 1 0 .26 pink .18;l .2 1.05 0 .3 1.55 0 .06 pink;l .3 1.55 0 .5 1.45 0 .06 pink;c -.6 .5 .025 0 .85 pink;s -.6 1 .5 .26 pink .18;l -.4 1.05 .5 -.2 .5 .5 .06 pink;c .5 .8 .025 0 .85 pink;s .5 1 .8 .26 pink .18;l .3 1.05 .8 .2 1.55 .8 .06 pink
herons|Heron|n||c -.05 0 .02 0 .7 #7a6a40;c .05 0 .02 0 .7 #7a6a40;s 0 .85 0 .28 #8fa0ad .16;l .2 .9 0 .3 1.35 0 .05 white;l .3 1.37 0 .58 1.32 0 .04 yellow
ducks|Ducks|f||s 0 .1 0 .2 #7a5a3a .11;s .18 .26 0 .08 #2f6431;s -.6 .1 .5 .2 #8a7050 .11;s -.42 .26 .5 .08 #7a5a3a;s .5 .1 .7 .2 #7a5a3a .11;s .68 .26 .7 .08 #2f6431
nest|Eagle's nest on a post|o||c 0 0 .12 0 5 bark;c 0 0 .5 5 5.5 dwood .75;s 0 5.6 .1 .2 white .15
beardark|Bear|n||s 0 .75 0 .85 #4a3426 .45;s .85 .95 0 .3 #4a3426;l 1 .9 0 1.25 .82 0 .16 #7a5a40;b -.45 .2 .22 .22 0 .5 #3c2a1f;b -.45 -.2 .22 .22 0 .5 #3c2a1f;b .45 .2 .22 .22 0 .5 #3c2a1f;b .45 -.2 .22 .22 0 .5 #3c2a1f
# Fields
fieldgate|Field gate|o||b -1.7 0 .16 .16 0 1.3 dwood;b 1.7 0 .16 .16 0 1.3 dwood;l -1.6 .3 0 1.6 .3 0 .06 wood;l -1.6 .6 0 1.6 .6 0 .06 wood;l -1.6 .9 0 1.6 .9 0 .06 wood;l -1.6 1.2 0 1.6 1.2 0 .07 wood;l -1.6 .3 0 1.6 1.2 0 .05 wood
stile|Stile in a fence|o||b -1.4 0 .1 .1 0 1.1 dwood;b 0 0 .1 .1 0 1.4 dwood;b 1.4 0 .1 .1 0 1.1 dwood;l -1.4 .5 0 1.4 .5 0 .06 wood;l -1.4 .95 0 1.4 .95 0 .06 wood;b .4 0 .3 .9 .25 .32 wood
irrigator|Irrigation reel|o|paint|w 0 1.1 0 1 1 A;w 0 1.1 0 .8 1.04 black;b 0 0 2.6 .3 .3 .45 steel;w -.7 .35 .7 .35 .2 tyre;w -.7 .35 -.7 .35 .2 tyre;l 1.3 .4 0 2.4 .3 0 .08 steel
sprinkler|Field sprinkler|o||c 0 0 .04 0 1.2 steel;l -.2 1.2 0 .2 1.35 0 .05 brass;s .9 1.7 0 .25 #cfe3ee .15;s 1.7 1.7 .1 .3 #cfe3ee .15;l 0 .05 0 -2.5 .05 0 .08 steel
cropcrates|Crates of the harvest|o|flower|b -.35 0 .6 .4 0 .32 wood;b .35 0 .6 .4 0 .32 wood;b 0 0 .6 .4 .32 .64 wood;s -.35 .34 0 .2 orange .08;s .35 .34 0 .2 A .08;s 0 .66 0 .2 leaf .08
strawman|Straw figure for the harvest|o||c 0 0 .5 0 1.2 straw .2;c 0 0 .35 1.2 1.9 straw .15;s 0 2.1 0 .25 straw;l -.9 1.7 0 .9 1.7 0 .15 straw;c 0 0 .4 2.25 2.3 red
hedgepiece|Stretch of hedge|n|leaf|b 0 0 5 1.1 0 1.4 A;s -1.8 1.4 0 .6 A .4;s .2 1.45 0 .7 A .4;s 1.9 1.35 0 .6 A .4
fieldshelter|Animal shelter|o||b 0 -1.3 4 .1 0 2 wood;b -2 0 .1 2.6 0 2 wood;b 2 0 .1 2.6 0 2 wood;l 0 2 -1.6 0 2.4 1.6 .08 steel 4.4;b 0 -.4 3.6 1.6 0 .1 straw
# Cars & charging
bayev|EV charging bay|o||b 0 0 2.7 5.3 0 .1 #3f8f63;b -1.3 0 .1 5.3 0 .12 white;b 1.3 0 .1 5.3 0 .12 white;b .22 .75 .28 1.1 0 .12 white;b 0 .2 .72 .26 0 .12 white;b -.22 -.4 .28 1.1 0 .12 white
baycar|Parking bay|o||b 0 0 2.7 5.3 0 .1 #6d7076;b -1.3 0 .1 5.3 0 .12 white;b 1.3 0 .1 5.3 0 .12 white
baytaxi|Taxi bay|o||b 0 0 2.7 5.3 0 .1 #6d7076;b -1.3 0 .1 5.3 0 .12 yellow;b 1.3 0 .1 5.3 0 .12 yellow;b 0 2.2 2.5 .3 0 .12 yellow
bayhome|Paved parking place|o|stone|b 0 0 2.8 5.3 0 .08 A
evrapid|Rapid charger|o|paint|b 0 0 .75 .6 0 .12 conc;b 0 0 .6 .45 .12 2.1 white;b 0 0 .62 .47 1.75 2.15 A;b 0 .235 .4 .02 1.2 1.6 black;l .32 1.3 .1 .4 .4 .3 .05 black;l -.32 1.3 .1 -.4 .4 .3 .05 black
evsign|EV charging sign|o||c 0 0 .04 0 2.5 steel;b 0 .05 .6 .04 1.8 2.6 #2f8a57;b .07 .08 .1 .01 2.2 2.5 white;b 0 .08 .26 .01 2.14 2.24 white;b -.07 .08 .1 .01 1.88 2.18 white
taxisign|Taxi rank sign|o||c 0 0 .04 0 2.6 steel;b 0 .05 .8 .04 2 2.5 yellow;b 0 .08 .5 .01 2.18 2.32 black
fuelpump|Fuel pump island|o|paint|b 0 0 5 1.1 0 .16 conc;b -.9 0 .9 .5 .16 1.9 A;b .9 0 .9 .5 .16 1.9 A;b -.9 0 .7 .52 1.2 1.65 black;b .9 0 .7 .52 1.2 1.65 black;b 0 0 3.2 .3 2 2.25 white;l -1.36 1.3 0 -1.45 .4 .15 .06 black;l 1.36 1.3 0 1.45 .4 -.15 .06 black;c -2.3 0 .09 .16 1.1 yellow;c 2.3 0 .09 .16 1.1 yellow
vacpoint|Car vacuum|e|paint|b 0 0 .6 .45 0 1.3 A;c 0 0 .22 1.3 1.75 steel;l .3 1.2 0 .5 .2 .2 .07 black
carwash|Drive-through car wash|o|paint|b -2.25 0 .3 9 0 3.3 A;b 2.25 0 .3 9 0 3.3 A;b 0 0 4.8 9.2 3.3 3.7 white;b 0 4.55 4.8 .15 3 4.3 A;b 0 -4.55 4.8 .15 3 4.3 A;c -1.7 2 .4 .1 2.7 blue;c 1.7 2 .4 .1 2.7 blue;c -1.7 -2 .4 .1 2.7 red;c 1.7 -2 .4 .1 2.7 red
displaycar|New car on a display stand|o|car|b 0 0 5 2.4 0 .55 #dfe2e4;b 0 0 5.05 2.45 .4 .5 #2f6fb5;b 0 0 4.6 1.8 .83 1.4 A;b -.15 0 2.2 1.55 1.4 1.93 glass;b -.15 0 1.8 1.5 1.93 1.98 A;w -1.4 .88 .8 .33 .22 tyre;w -1.4 .88 -.8 .33 .22 tyre;w 1.4 .88 .8 .33 .22 tyre;w 1.4 .88 -.8 .33 .22 tyre
# On the road
workssign|Roadworks sign|o||b 0 -.12 .7 .05 0 .06 iron;b 0 -.08 .05 .05 0 .7 iron;l -.3 .62 0 .3 1.22 0 .85 orange .03;b 0 .02 .1 .01 .75 1.1 black;b .1 .02 .2 .01 .75 .85 black
+|on a post|c 0 0 .035 0 2.6 steel;l -.3 1.85 .04 .3 2.45 .04 .85 orange .03;b 0 .07 .1 .01 1.95 2.3 black;b .1 .07 .2 .01 1.95 2.05 black
diversionsign|Diversion sign|o||b -.5 0 .05 .3 0 .06 iron;b .5 0 .05 .3 0 .06 iron;b -.5 0 .05 .05 0 1.4 iron;b .5 0 .05 .05 0 1.4 iron;b 0 .03 1.3 .03 .75 1.35 yellow;b -.05 .055 .7 .01 1.01 1.09 black;l .15 1.05 .055 .4 1.05 .055 .22 black .01
roadclosed|Road-closed barrier|o||b -1.05 0 .08 .7 0 .08 iron;b 1.05 0 .08 .7 0 .08 iron;b -1.05 0 .07 .07 0 1.55 white;b 1.05 0 .07 .07 0 1.55 white;b 0 0 2.4 .05 .45 .65 red;b 0 0 2.4 .05 .85 1.05 red;b 0 0 2.4 .05 1.3 1.5 red;b -.6 0 .35 .06 .45 .65 white;b .6 0 .35 .06 .45 .65 white;b 0 0 .35 .06 .85 1.05 white;b -.9 0 .3 .06 .85 1.05 white;b .9 0 .3 .06 .85 1.05 white;b -.6 0 .35 .06 1.3 1.5 white;b .6 0 .35 .06 1.3 1.5 white;c -1.05 0 .07 1.55 1.72 orange;c 1.05 0 .07 1.55 1.72 orange
drumtraffic|Traffic drum|o||c 0 0 .3 0 .08 black;c 0 0 .26 .08 1 orange .2;c 0 0 .255 .35 .5 white .245;c 0 0 .235 .68 .83 white .225;c 0 0 .05 1 1.1 black
jersey|Concrete barrier block|o||b 0 0 3 .6 0 .22 conc;b 0 0 3 .36 .22 .4 conc;b 0 0 3 .22 .4 .85 conc
+|with reflectors|b 0 0 3 .6 0 .22 conc;b 0 0 3 .36 .22 .4 conc;b 0 0 3 .22 .4 .85 conc;b -1 0 .1 .26 .65 .75 yellow;b 1 0 .1 .26 .65 .75 yellow
plasticblock|Water-filled barrier|o||b 0 0 1.5 .45 0 .35 red;b 0 0 1.5 .3 .35 .9 red
+|white|b 0 0 1.5 .45 0 .35 white;b 0 0 1.5 .3 .35 .9 white
worksfence|Works barrier|o||b -.95 0 .06 .5 0 .06 black;b .95 0 .06 .5 0 .06 black;b 0 0 2 .05 .15 .3 orange;b 0 0 2 .05 .8 1 orange;b -.5 0 .3 .06 .8 1 white;b .5 0 .3 .06 .8 1 white;b -.95 0 .05 .05 0 1 orange;b .95 0 .05 .05 0 1 orange
tempsignal|Portable traffic light|o||b 0 0 .75 .5 0 .6 yellow;c 0 0 .05 .6 2.2 steel;b 0 .05 .34 .24 2.1 3 black;w 0 2.84 .18 .1 .03 red;w 0 2.55 .18 .1 .03 yellow;w 0 2.26 .18 .1 .03 green
stopgo|Worker with a stop-go sign|o|paint cloth skin|b -.1 0 .16 .2 0 .85 B;b .1 0 .16 .2 0 .85 B;b 0 0 .44 .26 .85 1.45 orange;b 0 0 .45 .27 1.08 1.14 white;s 0 1.63 0 .13 C .16;c 0 0 .16 1.7 1.84 A .1;l -.26 1.4 0 -.29 .85 .05 .1 orange;l .26 1.4 0 .45 1.15 .2 .1 orange;c .47 .22 .025 0 2 steel;w .47 2.2 .22 .3 .03 red;b .47 .24 .4 .01 2.15 2.25 white
+|showing go|b -.1 0 .16 .2 0 .85 B;b .1 0 .16 .2 0 .85 B;b 0 0 .44 .26 .85 1.45 orange;b 0 0 .45 .27 1.08 1.14 white;s 0 1.63 0 .13 C .16;c 0 0 .16 1.7 1.84 A .1;l -.26 1.4 0 -.29 .85 .05 .1 orange;l .26 1.4 0 .45 1.15 .2 .1 orange;c .47 .22 .025 0 2 steel;w .47 2.2 .22 .3 .03 green;b .47 .24 .4 .01 2.15 2.25 white
arrowboard|Flashing arrow trailer|o||b 0 0 1.5 1.1 .4 .6 yellow;w -.8 .32 0 .32 .18 tyre x;w .8 .32 0 .32 .18 tyre x;b 0 -.1 .1 .1 .6 1.6 iron;b 0 0 2.4 .1 1.5 2.7 black;b .1 .06 1.5 .02 2.05 2.15 lamp;l -.65 2.1 .06 -.25 2.5 .06 .1 lamp .02;l -.65 2.1 .06 -.25 1.7 .06 .1 lamp .02
crashtruck|Truck with a crash cushion|o||b -.6 0 4.8 2.4 1 1.9 yellow;b 2.6 0 1.7 2.4 .55 2.6 yellow;b 3.3 0 .35 2.1 1.6 2.35 glass;b 0 0 6.4 1 .6 1 iron;b -4.1 0 2.2 2.2 .45 1.05 #e9d24a;b -5.22 0 .05 2.2 .45 1.05 red;b -2.95 0 .1 2.2 2 3.2 black;l -3.02 2.6 -.8 -3.02 2.6 .8 .12 lamp;l -3.02 2.6 -.8 -3.02 2.95 -.4 .12 lamp;l -3.02 2.6 -.8 -3.02 2.25 -.4 .12 lamp;w -2 .5 1 .5 .35 tyre;w -2 .5 -1 .5 .35 tyre;w 2.4 .5 1 .5 .35 tyre;w 2.4 .5 -1 .5 .35 tyre
paver|Asphalt paver|o||b 0 0 3.4 2.4 .3 1.5 yellow;b 0 1.05 3.2 .4 0 .75 black;b 0 -1.05 3.2 .4 0 .75 black;b 2.4 0 1.5 2.9 .4 1.25 iron;b 2.4 0 1.2 2.4 1.25 1.3 black;b -2.3 0 .9 3.2 .02 .55 iron;b -.6 0 2 2.4 2.75 2.85 yellow;b -1.4 1 .07 .07 1.5 2.75 iron;b -1.4 -1 .07 .07 1.5 2.75 iron;b .3 1 .07 .07 1.5 2.75 iron;b .3 -1 .07 .07 1.5 2.75 iron;b -1 0 .5 .5 1.5 2 black
milling|Road milling machine|o||b 0 0 5.6 2.3 .7 2.2 orange;b -2.2 0 .9 .8 0 .75 black;b 2.2 0 .9 .8 0 .75 black;b 0 0 1.6 2.4 .1 .9 iron;l 2.8 1.6 0 6.2 3.4 0 .5 iron .9;b -.8 0 1.6 2 2.2 2.3 iron;b -.8 0 2 2.2 3 3.1 orange;b -1.6 0 .08 1.8 2.2 3 iron;b 0 0 .08 1.8 2.2 3 iron
linemarker|Line-marking machine|o||b 0 0 1.5 .7 .3 .9 orange;w -.5 .25 .3 .25 .1 tyre;w -.5 .25 -.3 .25 .1 tyre;w .55 .22 0 .22 .12 tyre;c .1 0 .22 .9 1.35 steel;l -.7 .8 0 -1.05 1.15 0 .05 black;l -1.05 1.15 -.3 -1.05 1.15 .3 .05 black
sweeper|Road sweeper|o||b -.7 0 3.6 2.2 .7 2.6 orange;b 1.9 0 1.6 2.2 .5 2.5 white;b 2.55 0 .35 2 1.4 2.3 glass;c .6 1 .4 0 .3 black;c .6 -1 .4 0 .3 black;w -1.6 .45 .9 .45 .3 tyre;w -1.6 .45 -.9 .45 .3 tyre;w 1.8 .45 .9 .45 .3 tyre;w 1.8 .45 -.9 .45 .3 tyre;b 1.9 0 .3 1.2 2.5 2.65 orange
mowertractor|Verge mower|o||b .4 0 2.6 1 .7 1.5 green;b -.6 0 1.3 1.5 1.3 2.6 glass;b -.6 0 1.4 1.6 2.6 2.7 green;w -.8 .75 .85 .75 .4 tyre;w -.8 .75 -.85 .75 .4 tyre;w 1.3 .45 .75 .45 .3 tyre;w 1.3 .45 -.75 .45 .3 tyre;l -1.5 1.2 .4 -1.6 2 1.8 .18 iron;l -1.6 2 1.8 -1.6 .5 3 .16 iron;b -1.6 3 .9 1.5 .1 .5 orange;b -.6 0 .25 .25 2.7 2.9 orange
platformtruck|Platform lift truck|o||b -.8 0 4.4 2.2 .9 1.2 white;b 2.2 0 1.6 2.2 .5 2.4 white;b 2.85 0 .35 2 1.4 2.2 glass;c -1 0 .4 1.2 1.8 orange;l -1 1.7 0 .8 6.2 0 .3 orange;l .8 6.2 0 -.9 9.4 0 .24 orange;b -1.3 0 1 1.3 9.2 10.2 yellow;w -1.9 .45 .9 .45 .3 tyre;w -1.9 .45 -.9 .45 .3 tyre;w 2 .45 .9 .45 .3 tyre;w 2 .45 -.9 .45 .3 tyre
mobilecrane|Mobile crane|o||b 0 0 9 2.5 .8 1.5 yellow;b 3.8 0 1.4 2.4 1.5 2.6 yellow;b 4.3 0 .5 2.1 1.8 2.5 glass;b -1.6 0 3 2.3 1.5 2.8 yellow;b -2.6 0 1 2.4 1.6 2.6 iron;l -1.6 2.8 0 5 11.8 0 .55 yellow;l 5 11.6 0 5 7 0 .04 black;b 5 0 .3 .3 6.6 7 orange;b -3.6 0 .4 5.4 .1 .5 yellow;b 2.4 0 .4 5.4 .1 .5 yellow;w -3 .6 1 .6 .4 tyre;w -3 .6 -1 .6 .4 tyre;w 0 .6 1 .6 .4 tyre;w 0 .6 -1 .6 .4 tyre;w 3.2 .6 1 .6 .4 tyre;w 3.2 .6 -1 .6 .4 tyre
snowplough|Snowplough|o||b -1 0 4.4 2.4 1.1 2.4 orange;b 2.1 0 1.7 2.4 .6 2.7 orange;b 2.8 0 .35 2.1 1.6 2.45 glass;b 0 0 6 1 .6 1.1 iron;l 3.9 .55 -1.6 4.5 .55 1.6 .9 yellow .15;c -3.4 0 .35 .4 .9 iron;b 2.1 0 .3 1.4 2.7 2.88 orange;w -2.2 .5 1 .5 .35 tyre;w -2.2 .5 -1 .5 .35 tyre;w 2 .5 1 .5 .35 tyre;w 2 .5 -1 .5 .35 tyre
workstent|Works tent|o||b 0 0 1.8 1.6 0 1.4 white;g 0 0 1.9 1.7 1.4 2 white;b 0 0 1.82 1.62 .5 .7 red
trench|Open trench|o||b 0 0 6 1.3 0 .03 mud;b 0 0 5.8 .8 .03 .04 #231a13;l -2.8 .06 0 2.8 .06 0 .2 yellow
+|water main|b 0 0 6 1.3 0 .03 mud;b 0 0 5.8 .8 .03 .04 #231a13;l -2.8 .08 0 2.8 .08 0 .28 blue
+|cables|b 0 0 6 1 0 .03 mud;b 0 0 5.8 .6 .03 .04 #231a13;l -2.8 .06 -.12 2.8 .06 -.1 .08 orange;l -2.8 .06 .05 2.8 .06 .08 .08 black;l -2.8 .06 .16 2.8 .06 .18 .06 red
spoil|Heap of dug-up earth|n||s 0 0 0 1.1 mud .75;s .9 0 .2 .8 mud .5;s -.9 0 -.1 .8 soil .5
freshasphalt|Fresh asphalt|o||b 0 0 12 3 0 .02 #1d1e20
milled|Milled road surface|o||b 0 0 12 3 0 .015 #77726a;b 0 -1 12 .12 .015 .02 #625d56;b 0 -.3 12 .12 .015 .02 #625d56;b 0 .4 12 .12 .015 .02 #625d56;b 0 1.1 12 .12 .015 .02 #625d56
asphaltpatch|Patched asphalt|o||b 0 0 3.2 1.8 0 .02 #2c2d30
+|small|b 0 0 1.4 1.1 0 .02 #2c2d30
potholes|Potholes|o||c 0 0 .5 0 .015 #3a332c;c 0 0 .34 .015 .02 #7f8a8c;c 1.2 .6 .32 0 .015 #3a332c;c -1.1 -.5 .4 0 .015 #3a332c;c -.4 .9 .22 0 .015 #2f2a25
+|deep|c 0 0 .8 0 .015 #3a332c;c .1 0 .55 .015 .02 #2a241f;c -1.2 .5 .45 0 .015 #3a332c;s .7 .02 .5 .12 dstone .06;s -.6 .02 -.6 .1 dstone .05
sinkhole|Sinkhole|o||c 0 0 2.7 0 .03 #5b5650;c .1 0 2.3 .03 .045 #3b2f25;c .15 .05 1.7 .045 .055 #0f0c0a;l 2.2 .1 1 2.9 .25 1.4 .12 #44464a .9;l -2.3 .1 -.8 -2.9 .22 -1.3 .12 #44464a .8
coach|Coach|o|paint|b 0 0 11.8 2.5 .4 1.4 A;b 0 0 11.7 2.45 1.4 2.6 glass;b 0 0 11.8 2.5 2.6 3.2 white;b 5.7 0 .3 2.3 1 2.6 glass;w -3.8 .5 1.1 .5 .3 tyre;w -3.8 .5 -1.1 .5 .3 tyre;w 3.6 .5 1.1 .5 .3 tyre;w 3.6 .5 -1.1 .5 .3 tyre
towtruck|Recovery truck|o||b -1.2 0 4.6 2.3 .9 1.15 iron;b 2 0 1.8 2.3 .55 2.4 yellow;b 2.7 0 .35 2 1.5 2.2 glass;l -2.6 1.1 0 -4 2.2 0 .22 yellow;l -4 2.2 0 -4 .8 0 .04 black;b 2 0 .3 1.4 2.4 2.6 orange;w -2 .45 1 .45 .3 tyre;w -2 .45 -1 .45 .3 tyre;w 2 .45 1 .45 .3 tyre;w 2 .45 -1 .45 .3 tyre
carcrashed|Crashed car|o|car|b -.4 0 3.5 1.8 .25 .85 A;b -.3 0 2.1 1.5 .85 1.35 glass;b -.35 0 1.7 1.45 1.35 1.4 A;l 1.3 .75 0 1.95 1.05 .1 .1 A 1.6;b 1.6 0 .7 1.5 .25 .6 iron;w -1.4 .33 .8 .33 .22 tyre;w -1.4 .33 -.8 .33 .22 tyre;w 1.25 .3 .85 .3 .22 tyre;w 1.3 .3 -.75 .3 .22 tyre
+|hit from behind|b .35 0 3.7 1.8 .28 .85 A;b .1 0 2.2 1.55 .85 1.38 glass;b .1 0 1.8 1.5 1.38 1.43 A;l -1.5 .8 0 -2 1.1 -.1 .1 A 1.6;b -1.75 0 .5 1.5 .25 .6 iron;w -1.3 .33 .8 .33 .22 tyre;w -1.3 .33 -.8 .33 .22 tyre;w 1.5 .33 .8 .33 .22 tyre;w 1.5 .33 -.8 .33 .22 tyre
+|hit in the side|b 0 -.15 4.4 1.5 .28 .85 A;b -.15 -.1 2.1 1.35 .85 1.3 glass;b -.15 -.1 1.7 1.3 1.3 1.35 A;l -.9 .55 .62 .9 .6 .5 .5 iron .1;w -1.4 .33 .8 .33 .22 tyre;w -1.4 .33 -.8 .33 .22 tyre;w 1.4 .33 .8 .33 .22 tyre;w 1.4 .33 -.8 .33 .22 tyre
caroverturned|Overturned car|o|car|b 0 0 4.4 1.8 .55 1.12 A;b .1 0 2 1.45 .1 .55 glass;b .1 0 1.8 1.4 0 .1 A;b 0 0 4 1.5 1.12 1.18 iron;w -1.4 1.2 .8 .33 .22 tyre;w -1.4 1.2 -.8 .33 .22 tyre;w 1.4 1.2 .8 .33 .22 tyre;w 1.4 1.2 -.8 .33 .22 tyre
lorryoverturned|Overturned lorry|o|paint|b -1 0 6.2 2.5 .02 2.4 A;b 3.1 .1 1.7 2 .02 2.3 white;b 3.95 .1 .1 1.2 .3 2 glass;b 0 -1.45 7.4 .4 .7 1.7 iron;c -2.5 -1.55 .5 .2 .55 tyre;c -2.5 -1.55 .5 1.85 2.2 tyre;c 2.6 -1.55 .5 .2 .55 tyre;c 2.6 -1.55 .5 1.85 2.2 tyre
motorbikedown|Motorcycle on its side|o|paint|c -.7 0 .31 .05 .18 black;c .7 .05 .31 .05 .18 black;b 0 0 1 .4 .08 .4 steel;b .1 .35 .6 .5 .1 .4 A
triangle|Warning triangle|o||l -.25 .06 0 .25 .06 0 .06 red;l -.25 .06 0 0 .48 0 .06 red;l .25 .06 0 0 .48 0 .06 red;b 0 0 .4 .12 0 .03 black
skidmarks|Skid marks|o||l -5 .01 -.7 5 .01 -.5 .02 #26272a .22;l -5 .01 .7 5 .01 .9 .02 #26272a .22
debris|Broken parts|o||b 0 0 .3 .2 0 .08 black;b .7 .5 .18 .12 0 .05 steel;b -.6 .4 .12 .1 0 .04 glass;b .3 -.6 .1 .14 0 .04 glass;b -.8 -.4 .35 .1 0 .06 red;b 1 -.2 .1 .08 0 .03 glass
tyreshreds|Shredded tyre|o||l -.7 .04 0 -.1 .1 .2 .06 tyre .2;l .2 .04 -.2 .8 .08 .1 .06 tyre .22;b -.3 .7 .3 .12 0 .05 tyre;b .9 .6 .2 .1 0 .04 tyre
oilslick|Oil on the road|o||c 0 0 1.4 0 .015 #17181b;c 1.1 .4 .8 0 .012 #17181b;c -1 -.3 .7 0 .012 #17181b
spilledload|Spilled load|o||b 0 0 .8 .6 0 .5 wood;b 1.1 .5 .8 .6 0 .5 wood;b -1 .6 .6 .8 0 .5 wood;l 2 .3 -.5 2.6 .3 .3 .6 wood;s -.3 .15 -1 .45 sand .2;s .9 .1 -.8 .5 sand .15
+|sacks|s 0 .15 0 .5 cream .18;s .9 .15 .4 .5 cream .18;s -.9 .15 .3 .5 cream .18;s .3 .15 -.9 .5 cream .18;s -.8 .15 -.8 .5 cream .18;s 1.7 .15 -.4 .5 cream .18
+|fruit|b 0 0 .6 .4 0 .3 wood;b 1 .6 .6 .4 0 .3 wood;s .5 .08 -.4 .08 orange;s .8 .08 -.7 .08 orange;s -.4 .08 .5 .08 orange;s -.7 .08 -.2 .08 orange;s -.9 .08 .7 .08 orange;s 1.5 .08 0 .08 orange;s .2 .08 .9 .08 orange;s -1.3 .08 .2 .08 orange
treedown|Fallen tree|o||l -4.6 .45 0 2.6 .5 .1 .55 bark;s -4.9 .3 0 .9 soil .7;l 1 .5 0 3.2 1.4 1.2 .2 bark;l .6 .5 0 2.8 1 -1.3 .2 bark;s 3.4 .9 .2 1.8 green 1.1;s 4.8 .8 -.6 1.4 dleaf .9;s 3.6 .8 -1.4 1.2 dleaf .8
+|bare|l -4.6 .45 0 4.4 .4 .1 .5 bark;s -4.9 .3 0 .9 soil .7;l .5 .5 0 3 1.5 1.5 .18 bark;l 1.2 .5 0 3.6 1 -1.4 .18 bark;l 2.4 .5 0 4.8 1.3 .9 .14 bark
polesdown|Fallen pole and wires|o||l -4.2 .16 0 3.6 .2 0 .3 dwood;l 3 .3 -.9 3 .3 .9 .14 dwood;l 3 .2 -.8 -5 .05 -2 .04 black;l 3 .2 .8 -5 .05 2.2 .04 black
mudslide|Landslide|o||s 0 -.2 0 3 mud 1.7;s 2.4 -.2 .8 2.2 mud 1.1;s -2.3 -.2 .5 2.3 soil 1.2;s .6 -.2 1.9 2.2 soil .8;s 1 .8 .6 .6 dstone .5;s -1.4 .5 1.2 .5 stone .4;s 2.6 .3 2 .4 dstone .35;l -1 1 0 1.6 1.7 .8 .2 bark
rockslide|Rockfall|o||s 0 .5 0 1.1 dstone .9;s 1.7 .3 .6 .7 stone .55;s -1.5 .3 -.4 .75 dstone .6;s .6 .2 1.6 .45 dstone .35;s -.8 .15 1.3 .35 stone .3;s 2.6 .12 -.6 .3 dstone .25;s -2.5 .12 .8 .3 stone .22
floodwater|Flood water|o||c 0 0 6 0 .04 #8d8266;c 3 1.5 3.4 0 .042 #8d8266;c -3 -1.2 3.6 0 .042 #8d8266
snowdrift|Snowdrift|o||s 0 -.1 0 3 white 1.1;s 2.3 -.1 .5 2.2 white .8;s -2.4 -.1 -.3 2.3 white .75
sanddrift|Sand drift|o||s 0 -.1 0 3.2 sand .8;s 2.6 -.1 .4 2.4 sand .55;s -2.6 -.1 -.4 2.5 sand .5
washout|Washed-out road edge|o||b 0 0 7 2.2 0 .02 mud;b 0 .3 6.4 1.6 .02 .03 #33271c;l -3 .1 -.9 -1 .2 -.8 .1 #44464a .7;l 1 .1 -1 3 .2 -.7 .1 #44464a .6
burstmain|Burst water main|o||c 0 0 2.4 0 .03 #7f94a3;c 0 0 .5 .03 .05 #2a2420;c 0 0 .22 0 2.6 #dfeef4 .08;s 0 2.7 0 .6 #dfeef4 .5;s .3 1.6 .1 .3 #dfeef4 .4
speedbump|Speed bump|o||b 0 0 3 .5 0 .04 black;b 0 0 3 .3 .04 .07 black;b -1.1 0 .4 .51 0 .045 yellow;b -.3 0 .4 .51 0 .045 yellow;b .5 0 .4 .51 0 .045 yellow;b 1.2 0 .3 .51 0 .045 yellow
speedcamera|Speed camera|o||c 0 0 .07 0 2.4 iron;b 0 0 .55 .75 2.4 3.05 yellow;b -.12 .38 .16 .02 2.65 2.85 black;b .14 .38 .16 .02 2.65 2.85 glass
+|grey column|c 0 0 .28 0 2.7 #6d7277;c 0 0 .285 1.7 1.95 black;c 0 0 .285 2.2 2.4 black
+|on an arm|c 0 0 .1 0 6 steel;l 0 5.9 0 -3 5.9 0 .1 steel;b -1.4 .1 .3 .5 5.4 5.8 white;b -2.8 .1 .3 .5 5.4 5.8 white
speeddisplay|Your-speed display|o||c 0 0 .05 0 2.2 steel;b 0 .06 .75 .1 1.6 2.6 black;b -.15 .12 .06 .01 1.75 2.25 #ff9d3a;b .15 .12 .06 .01 1.75 2.25 #ff9d3a;b .15 .12 .26 .01 2.2 2.26 #ff9d3a;b 0 -.12 .5 .3 2.62 2.66 #24355a
messageboard|Overhead message sign|o||b 5.6 0 .45 .45 0 7.4 steel;b 0 0 11.4 .3 6.9 7.3 steel;b -1.6 .25 7 .5 5.4 7.2 black;b -1.6 .51 5.6 .02 6.6 6.75 #ffb347;b -1.9 .51 5 .02 6.2 6.35 #ffb347;b -1.4 .51 4 .02 5.8 5.95 #ffb347
tollgantry|Electronic toll gantry|o||b 5.8 0 .5 .5 0 7.2 steel;b -.2 .5 12 .2 6.7 7.1 steel;b -.2 -.5 12 .2 6.7 7.1 steel;b -4.5 .7 .4 .5 6.1 6.7 white;b -1 .7 .4 .5 6.1 6.7 white;b 2.5 .7 .4 .5 6.1 6.7 white;b -2.7 -.7 1.2 .3 6.2 6.7 blue;b .8 -.7 1.2 .3 6.2 6.7 blue
tollbooth|Toll booth|o||b 0 0 13 1.5 0 .22 conc;b -5.9 0 1 1.3 .22 .9 yellow;b 0 0 2.4 1.2 .22 1.1 white;b 0 0 2.4 1.2 1.1 2.4 glass;b 0 0 2.6 1.4 2.4 2.6 blue;b 2.6 0 .5 .5 .22 5.3 conc;b 0 0 9 5 5.3 5.9 white;b -4.52 0 .04 5 5.4 5.8 blue;b -4.55 1.9 .04 .5 5.42 5.78 green;b 4.2 .5 .3 .3 .22 1.15 yellow;l 4.2 1 .5 4.2 1.05 3.4 .1 red
+|tag lane|b 0 0 13 1.5 0 .22 conc;b -5.9 0 1 1.3 .22 .9 yellow;b 0 0 .8 .6 .22 1.9 white;b 0 0 .82 .62 1.3 1.6 blue;b 2.6 0 .5 .5 .22 5.3 conc;b 0 0 9 5 5.3 5.9 white;b -4.52 0 .04 5 5.4 5.8 blue;b -4.55 1.9 .04 .5 5.42 5.78 #7a4fc0;b 4.2 .5 .3 .3 .22 1.15 yellow;l 4.2 1 .5 4.2 3.9 1.2 .1 red
tollhut|Toll keeper's hut|o|paint|b 0 0 2 1.6 0 1 A;b 0 0 1.95 1.55 1 2 glass;b 0 0 2.5 2.1 2 2.15 A;b 0 .82 .7 .04 1.1 1.4 white
boomgate|Barrier arm|o||b -1.9 0 .35 .35 0 1.1 yellow;l -1.9 1 0 1.9 1 0 .1 red;b -.8 0 .4 .11 .94 1.06 white;b .2 0 .4 .11 .94 1.06 white;b 1.2 0 .4 .11 .94 1.06 white
+|raised|b -1.9 0 .35 .35 0 1.1 yellow;l -1.9 1 0 -1.1 4.6 0 .1 red;l -1.7 1.9 0 -1.6 2.35 0 .11 white;l -1.45 3 0 -1.35 3.45 0 .11 white
rampgate|Pole across the road|o||c -2 0 .1 0 1.1 dwood;c 2 0 .1 0 1.1 dwood;l -2.6 1.05 0 2.2 1.05 0 .12 wood;s -2.7 1 0 .28 stone;b 0 0 .4 .14 .98 1.12 red
sandbagpost|Sandbag guard post|o||b 0 .9 2.8 .5 0 1 sand;b -1.2 0 .5 1.8 0 1 sand;b 1.2 0 .5 1.8 0 1 sand;b 0 .9 2.9 .52 .3 .34 mud;b 0 .9 2.9 .52 .64 .68 mud;c -1.2 -.8 .05 0 2.4 dwood;c 1.2 -.8 .05 0 2.4 dwood;c -1.2 .9 .05 1 2.4 dwood;c 1.2 .9 .05 1 2.4 dwood;b 0 0 3 2.3 2.4 2.5 #6b7350
spikestrip|Spike strip|o||b 0 0 3 .35 0 .05 black;b 0 0 2.8 .06 .05 .1 steel
oilbarrel|Striped oil drum|o||c 0 0 .29 0 .88 red;c 0 0 .295 .28 .58 white
armytruck|Army truck|o||b -1 0 4.6 2.4 1 1.7 #5b6344;b -1 0 4.5 2.35 1.7 3 #6f7753;b 2.4 0 1.7 2.4 .7 2.5 #5b6344;b 3.05 0 .35 2.1 1.7 2.35 glass;b 0 0 6.6 1 .6 1 iron;w -2.4 .55 1 .55 .35 tyre;w -2.4 .55 -1 .55 .35 tyre;w -1.2 .55 1 .55 .35 tyre;w -1.2 .55 -1 .55 .35 tyre;w 2.4 .55 1 .55 .35 tyre;w 2.4 .55 -1 .55 .35 tyre
radartripod|Speed radar on a tripod|o||l 0 1.1 0 -.3 0 .3 .03 iron;l 0 1.1 0 .3 0 .3 .03 iron;l 0 1.1 0 0 0 -.35 .03 iron;b 0 0 .3 .35 1.1 1.4 black;b 0 .18 .2 .02 1.15 1.35 glass
weighpads|Axle scales|o||b -1.1 0 .9 .8 0 .06 steel;b 1.1 0 .9 .8 0 .06 steel;l -1.1 .03 .4 2.4 .03 .9 .04 black;b 2.5 .9 .4 .3 0 .5 yellow
officer|Police officer|o|cloth skin|b -.1 0 .16 .2 0 .85 #26304a;b .1 0 .16 .2 0 .85 #26304a;b 0 0 .42 .25 .85 1.45 #2c3a5c;b 0 0 .43 .26 1.05 1.2 #d8e04a;s 0 1.63 0 .13 B .16;c 0 0 .15 1.72 1.82 A .14;l -.26 1.4 0 -.29 .85 .05 .1 #2c3a5c;l .26 1.4 0 .3 .85 .05 .1 #2c3a5c
+|stopping traffic|b -.1 0 .16 .2 0 .85 #26304a;b .1 0 .16 .2 0 .85 #26304a;b 0 0 .42 .25 .85 1.45 #2c3a5c;b 0 0 .43 .26 1.05 1.2 #d8e04a;s 0 1.63 0 .13 B .16;c 0 0 .15 1.72 1.82 A .14;l -.26 1.4 0 -.29 .85 .05 .1 #2c3a5c;l .26 1.4 0 .4 1.75 .3 .1 #2c3a5c;b .42 .35 .1 .04 1.75 1.95 white
soldier|Soldier|o|skin|b -.1 0 .16 .2 0 .85 #5f6648;b .1 0 .16 .2 0 .85 #5f6648;b 0 0 .44 .27 .85 1.45 #6b7350;s 0 1.63 0 .13 A .16;s 0 1.73 0 .16 #55603f .12;l -.26 1.4 0 -.1 1.1 .22 .1 #6b7350;l .26 1.4 0 .1 1.15 .22 .1 #6b7350
stretcher|Stretcher|o||b 0 0 1.9 .6 .7 .8 orange;b -.75 0 .3 .5 .8 .88 white;l -.8 .1 -.25 .8 .7 -.25 .04 steel;l .8 .1 -.25 -.8 .7 -.25 .04 steel;l -.8 .1 .25 .8 .7 .25 .04 steel;l .8 .1 .25 -.8 .7 .25 .04 steel;w -.8 .08 0 .08 .5 black;w .8 .08 0 .08 .5 black
personrun|Runner|o|paint cloth skin|l -.1 .85 0 -.14 .45 .28 .15 C;l -.14 .45 .28 -.14 .1 -.05 .12 C;l .1 .85 0 .12 .5 -.12 .15 C;l .12 .5 -.12 .12 .35 -.5 .12 C;b 0 .04 .4 .24 .85 1.42 A;b 0 .17 .22 .01 1.1 1.3 white;b 0 0 .4 .24 .72 .88 B;s 0 1.62 .08 .13 C .16;s 0 1.72 .05 .13 #3b2a20 .09;l -.25 1.38 0 -.28 1.1 .25 .09 C;l .25 1.38 0 .28 1.1 -.2 .09 C
cyclistrace|Racing cyclist|o|paint skin|w -.52 .34 0 .34 .04 black;w .52 .34 0 .34 .04 black;l -.52 .34 0 -.15 .8 0 .04 A;l -.15 .8 0 .4 .8 0 .04 A;l .52 .34 0 .38 .95 0 .04 A;l 0 .34 0 .4 .8 0 .04 A;l -.15 .95 .08 .1 .4 .1 .13 B;l -.15 .95 -.08 .05 .6 -.1 .13 B;l -.18 1 0 .3 1.35 0 .3 A;l .3 1.3 .12 .42 .97 .15 .08 B;l .3 1.3 -.12 .42 .97 -.15 .08 B;s .42 1.5 0 .14 white .14
racearch|Finish arch|o|paint|b -4.2 0 .9 .9 0 4.2 A;b 4.2 0 .9 .9 0 4.2 A;b 0 0 9.3 .9 4.2 5.4 A;b 0 .46 6 .02 4.5 5.1 white
banner|People with a banner|o|paint cloth|b -1.2 0 .16 .2 0 .85 B;b -1 0 .16 .2 0 .85 B;b -1.1 0 .42 .24 .85 1.45 A;s -1.1 1.63 0 .13 #b57a50 .16;b 1 0 .16 .2 0 .85 B;b 1.2 0 .16 .2 0 .85 B;b 1.1 0 .42 .24 .85 1.45 A;s 1.1 1.63 0 .13 #8d5a3a .16;b 0 .2 2.9 .03 .75 1.35 white;b 0 .22 2.4 .01 .98 1.12 red
placard|Person with a placard|o|paint cloth skin|b -.1 0 .16 .2 0 .85 B;b .1 0 .16 .2 0 .85 B;b 0 0 .42 .24 .85 1.45 A;s 0 1.63 0 .13 C .16;s 0 1.73 -.03 .13 #3b2a20 .09;l .26 1.4 0 .2 1.5 .25 .1 A;l -.26 1.4 0 -.29 .85 .05 .1 A;l .2 1.1 .28 .2 2.2 .28 .04 wood;b .2 .3 .75 .02 1.95 2.45 white;b .2 .315 .5 .01 2.15 2.25 red
tyrefire|Burning tyres|o||c 0 0 .33 0 .22 tyre;c .1 .05 .33 .23 .45 tyre;c .75 .1 .33 0 .22 tyre;c -.7 -.1 .33 0 .22 tyre;c 0 0 .3 .4 1.3 orange 0;c .3 .1 .2 .4 1 yellow 0;c -.5 0 .2 .2 .9 orange 0;s .3 2.2 0 .7 #3b3b3d .6;s .7 3.4 0 1 #4a4a4c .8
paradefloat|Carnival float|o|paint flower|b -.6 0 5.6 2.6 .3 .9 A;b -.6 0 5.8 2.8 .85 .95 white;b -.6 1.32 5.4 .1 .4 .8 B;b -.6 -1.32 5.4 .1 .4 .8 B;c -1.6 0 .9 .95 2.2 B .3;s -1.6 2.6 0 .7 A;c .8 0 .5 .95 1.9 white;s .8 2.2 0 .4 B;b 3.4 0 2 1.6 .3 1.2 A;b 3 0 .8 1.4 1.2 1.7 glass;w 3.8 .33 .75 .33 .22 tyre;w 3.8 .33 -.75 .33 .22 tyre;w -2 .3 1.1 .3 .2 tyre;w -2 .3 -1.1 .3 .2 tyre
wideload|Extra-wide load|o||b 5.2 0 1.9 2.5 .6 3 blue;b 5.95 0 .35 2.2 1.8 2.8 glass;b -.9 0 11 2.6 .6 .9 iron;b -1.4 0 8.6 4.4 .9 4.3 white;g -1.4 0 8.8 4.7 4.3 5.4 terra;b -1.4 2.21 1 .02 2 3.1 glass;b .8 2.21 1 .02 2 3.1 glass;b -5.72 0 .02 3 1 1.4 yellow;w -4.6 .45 1 .45 .3 tyre;w -4.6 .45 -1 .45 .3 tyre;w -3.4 .45 1 .45 .3 tyre;w -3.4 .45 -1 .45 .3 tyre;w 4.6 .5 1 .5 .3 tyre;w 4.6 .5 -1 .5 .3 tyre
+|transformer|b 5.2 0 1.9 2.5 .6 3 red;b 5.95 0 .35 2.2 1.8 2.8 glass;b -.9 0 11 2.8 .6 1 iron;b -1.4 0 6 3.6 1 3.9 #7e8a86;b -1.4 1.9 5 .3 1.3 3.5 #6d7875;b -1.4 -1.9 5 .3 1.3 3.5 #6d7875;c -2.6 0 .3 3.9 4.9 terra .15;c -1.4 0 .3 3.9 4.9 terra .15;c -.2 0 .3 3.9 4.9 terra .15;w -4.6 .45 1 .45 .3 tyre;w -4.6 .45 -1 .45 .3 tyre;w -3.4 .45 1 .45 .3 tyre;w -3.4 .45 -1 .45 .3 tyre;w 4.6 .5 1 .5 .3 tyre;w 4.6 .5 -1 .5 .3 tyre
escortcar|Escort car|o||b 0 0 4.4 1.8 .28 .9 white;b -.6 0 2.9 1.6 .9 1.5 glass;b -.65 0 2.8 1.55 1.5 1.55 white;b 0 0 4.2 1.82 .5 .65 orange;b -.3 0 .3 1.2 1.55 1.72 orange;b -.9 0 .1 1.5 1.6 2 yellow;w -1.4 .33 .8 .33 .22 tyre;w -1.4 .33 -.8 .33 .22 tyre;w 1.4 .33 .8 .33 .22 tyre;w 1.4 .33 -.8 .33 .22 tyre
${CONTROL_PROPS}
`;

// ---------------------------------------------------------------- the table, read
const num = v => +v;
function parsePart(s) {
  const f = s.trim().split(/\s+/), k = f[0], n = f.slice(1);
  if (k === 'b' || k === 'g') return { k, x: +n[0], z: +n[1], w: +n[2], d: +n[3], y0: +n[4], y1: +n[5], m: n[6] };
  if (k === 'c') return { k, x: +n[0], z: +n[1], r: +n[2], y0: +n[3], y1: +n[4], m: n[5], r1: n[6] === undefined ? +n[2] : +n[6] };
  if (k === 's') return { k, x: +n[0], y: +n[1], z: +n[2], r: +n[3], m: n[4], ry: n[5] === undefined ? +n[3] : +n[5] };
  if (k === 'w') return { k, x: +n[0], y: +n[1], z: +n[2], r: +n[3], t: +n[4], m: n[5], along: n[6] === 'x' };
  if (k === 'l') return { k, a: n.slice(0, 3).map(num), b: n.slice(3, 6).map(num), t: +n[6], m: n[7], w: n[8] === undefined ? 0 : +n[8] };
  throw new Error(`props: unknown part "${s}"`);
}
// the space a part takes: [x0, y0, z0, x1, y1, z1]
export function partBox(p) {
  if (p.k === 'b' || p.k === 'g') return [p.x - p.w / 2, p.y0, p.z - p.d / 2, p.x + p.w / 2, p.y1, p.z + p.d / 2];
  if (p.k === 'c') { const r = Math.max(p.r, p.r1); return [p.x - r, p.y0, p.z - r, p.x + r, p.y1, p.z + r]; }
  if (p.k === 's') return [p.x - p.r, p.y - p.ry, p.z - p.r, p.x + p.r, p.y + p.ry, p.z + p.r];
  if (p.k === 'w') { const ax = p.along ? p.t / 2 : p.r, az = p.along ? p.r : p.t / 2; return [p.x - ax, p.y - p.r, p.z - az, p.x + ax, p.y + p.r, p.z + az]; }
  const h = p.t / 2, L = Math.hypot(p.b[0] - p.a[0], p.b[2] - p.a[2]), hx = p.w ? Math.max(h, p.w / 2 * (L ? Math.abs(p.b[2] - p.a[2]) / L : 1)) : h, hz = p.w ? Math.max(h, p.w / 2 * (L ? Math.abs(p.b[0] - p.a[0]) / L : 1)) : h;
  return [Math.min(p.a[0], p.b[0]) - hx, Math.min(p.a[1], p.b[1]) - h, Math.min(p.a[2], p.b[2]) - hz, Math.max(p.a[0], p.b[0]) + hx, Math.max(p.a[1], p.b[1]) + h, Math.max(p.a[2], p.b[2]) + hz];
}
const isBig = it => it.h >= 2.2 || it.rx * it.rz >= 1.6;
export const PROPS = {}, PROP_LIST = [], PROP_CATEGORIES = [];
{
  let cat = '', last = null;
  const read = parts => parts.split(';').map(parsePart), room = P => { const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (const p of P) partBox(p).forEach((v, i) => { b[i] = i < 3 ? Math.min(b[i], v) : Math.max(b[i], v); }); return b; };
  for (const line of TABLE.trim().split('\n')) {
    if (line[0] === '+') {
      const [, name, parts] = line.split('|'), P = read(parts), b = room(P), it = last; it.shapes.push({ name, parts: P });
      it.rx = Math.max(it.rx, -b[0], b[3]); it.rz = Math.max(it.rz, -b[2], b[5]); it.h = Math.max(it.h, b[4]); it.variations += it.colours; it.big = isBig(it); continue;
    }
    if (line[0] === '#') { cat = line.slice(2); PROP_CATEGORIES.push(cat); continue; }
    const [key, label, where, sets, parts] = line.split('|');
    if (PROPS[key]) throw new Error(`props: "${key}" is there twice`);
    const P = read(parts), b = room(P), S = sets ? sets.split(' ') : [];
    // rx, rz: half the room it needs either way from its middle; h: height; small things are only worth drawing nearby
    const it = { id: PROP_LIST.length, key, label, cat, where, sets: S, parts: P, rx: Math.max(-b[0], b[3]), rz: Math.max(-b[2], b[5]), h: b[4], natural: where === 'n', shapes: [{ name: '', parts: P }], colours: S.reduce((n, s) => n * Object.keys(SETS[s]).length, 1) };
    it.variations = it.colours; it.big = isBig(it);
    PROPS[key] = last = it; PROP_LIST.push(it);
  }
}
// the variant number of a prop, and its id: the item and the number, "bench-417"
export const VARIANTS = 1000;
export const variantNo = h => (h >>> 0) % VARIANTS;
export const propId = (it, h) => `${it.key}-${String(variantNo(h)).padStart(3, '0')}`;
// what that variant looks like: { no, id, parts, colours for A, B, C, name }. Shapes first, then colours, so neighbouring numbers differ
export function propVariant(it, h) {
  const no = variantNo(h), shape = it.shapes[no % it.shapes.length], cols = {}, names = [];
  let n = Math.floor(no / it.shapes.length);
  it.sets.forEach((s, i) => { const K = Object.keys(SETS[s]), k = K[n % K.length]; n = Math.floor(n / K.length); cols['ABC'[i]] = SETS[s][k]; if (s !== 'skin') names.push(k); });
  return { no, id: propId(it, h), parts: shape.parts, cols, name: [it.label, names.join(' & '), shape.name].filter(Boolean).join(', ') };
}
export const propColour = (m, cols) => cols[m] || MATERIALS[m] || (m[0] === '#' ? m : null);
