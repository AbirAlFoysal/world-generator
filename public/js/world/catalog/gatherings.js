// Gatherings: small scenes with a plan, out in the open: a camp round its fire, a beach party, a picnic lay-by. Pure data.
// A line:  key|label|weight|where|climate|radius|items
//   where     shore, river, road, or land cover: grass forest jungle taiga desert savanna tundra rock snow farm; land = any dry open ground
//   climate   words that must hold, as in scenes.js; also near (a city within 15 km), far (none within 30 km)
//   radius    metres of ground it needs; +v looks at the sea, the river or the road, anywhere else at random
//   items     "key place [xN or xN-M] [?chance]", separated by ';'
//     place   c middle   rR in a ring of radius R, facing in   oR the same, facing out   aR-S anywhere between R and S from the middle
//             pU,V at (U, V), facing +v   qU,V the same, facing -v
const LINES = `
# ---- the sea shore
beachparty|Beach party|3|shore|warm|22|djbooth q0,7;speakerstack q-3,7;speakerstack q3,7;persondance a1.2-5 x9-18;partylights p-6,0;partylights p6,0 ?.7;tikibar q-11,3 ?.7;tikitorch r9.5 x5-8;coolbox a6-10 x1-3;drinksbucket a6-9 x1-2;personpair a6-12 x2-4;balloons a7-10 x0-2;partylitter a2-10 x2-5;portaloo p13,-10 ?.4;campfire p11,5 ?.5
bonfirenight|Bonfire on the beach|2.4|shore||13|bonfire c;benchlog r4 x3-5;personsit r3.6 x3-7;personguitar r3.4 ?.7;persondrum r3.4 ?.3;coolbox a5-8 x1-2;woodpile a7-10 ?.6;personpair a5-9 x0-2;tikitorch r9 x0-4;person r5 x0-3
beachfamily|Family day on the beach|3|shore|warm|13|parasolbeach a1-4 x1-3;beachtowel a2-6 x1-2;personlie a2-7 x1-3;personchild a3-8 x2-4;sandcastle p1,6;sandcastle p-3,7 ?.5;windbreak q0,-5 ?.6;coolbox a1-4;toyballs a4-9 ?.6;personsit a2-6 x1-2;personwave p5,8 ?.4
sunbathers|Sunbathers|2.6|shore|warm|16|personlie a1-14 x4-9;parasolbeach a1-13 x3-7;beachtowel a2-14 x1-4;personsit a2-13 x1-3;coolbox a2-12 x1-3;kioskicecream q0,-13 ?.5;personpair a3-13 x0-2;lounger a3-12 x0-3
surfcamp|Surf camp|2|shore||17|surfrack p-6,0;surfboard a3-9 x2-5;campervanawn p6,-7;rooftent p-7,-9 ?.6;tentdome p1,-10 x1;campfire p0,-2;campchairs r2.6 x2;personsit r2.6 x1-3;person a3-8 x1-3;clothesline p11,-4 ?.5;coolbox a2-5;hammockpalms p-12,-3 ?.3
volleyball|Beach volleyball game|2|shore|warm|13|volleynet c;personwave p-2,3;person q2,-3;personwave p2.6,4.5;person q-2.5,-4.5;person p0,6 ?.7;personpair a8-12 x1-2;personsit r9 x1-4;coolbox a8-11;backpack a8-11 x1-2;beachtowel a9-12 x0-2
seapicnic|Picnic by the sea|2|shore||8|picnicblanket c;personsit r1.7 x2-4;coolbox a2-4 ?.6;bike a4-7 x0-2;dog a2-4 ?.4;personchild a3-6 x0-2;kite p-2,5 ?.25
dawnanglers|Anglers on the beach|2|shore||12|personfish p-6,4;personfish p0,5;personfish p6,4 ?.6;campchairs p2,0;coolbox a1-4;tarpshelter p-3,-4 ?.5;drinksbucket a2-5 ?.4;carpickup p7,-8 ?.3;gulls a5-9 ?.7
beachwedding|Wedding on the beach|.8|shore|warm|18|photobackdrop q0,8;personpair q0,6.6;chairrows p-3,1.5;chairrows p3,1.5;chairrows p-3,-2;chairrows p3,-2;partytable p-9,-3;balloonarch p0,-7;personphoto p4.6,4.5;partylights p9,-2;person p-6,-7;personpair p6,-7
yogaclass|Yoga on the beach|1.2|shore|warm|10|persondance q0,6;persondance p-3,0;persondance p0,0;persondance p3,0;persondance p-3,-3.5;persondance p0,-3.5 ?.8;persondance p3,-3.5 ?.7;sleepingbag p-5.5,-1;backpack a7-9 x1-3
seavans|Campers by the sea|2|shore||18|campervanawn p-6,-6;camper p4,-7;rooftent p11,-6 ?.6;campfire p-1,3;campchairs p-3,4;personchair p1.6,4.6;personchair p-.5,5.6 ?.6;clothesline p8,1 ?.5;surfboard p-11,-1 ?.6;kayaks p13,1 ?.3;dog a3-7 ?.4;solarrack p1,-11 ?.3
boatlanding|Boat landing|2|shore||16|rowbeach p-5,3;rowbeach p-1.5,4 ?.7;canoebeach p5,4 ?.4;fishnets p-6,-4;fishdryrack p1,-5 ?.7;lobsterpots a3-9 x1-3;baskets a3-9 x0-2;cratesplastic a3-9 x1-2;person a3-8 x1-3;personsit a3-8 x0-2;barrel a4-9 x0-2;tarpshelter p8,-5 ?.4;gulls a6-12
castaway|Castaway's camp|.6|shore|warm|10|tarpshelter p0,-3;campfire c;driftwood a3-8 x2-4;personsit r1.8;crates a3-6;flagpole p5,4 ?.4;sacks a2-5;barrel a3-7 ?.6;hammockpalms p-6,-2 ?.6
sealcolony|Seal colony|1.5|shore|cool|15|seals a0-13 x5-11;gulls a4-13 x1-3;rocks a2-13 x2-5;driftwood a4-12 x0-2
penguincolony|Penguin colony|3|shore|cold|15|penguins a0-13 x8-16;rocks a2-13 x3-6;gulls a5-13 x0-2
flamingoflock|Flamingos at the water's edge|1.2|shore|hot|13|flamingos a0-11 x4-9;reeds a6-12 x0-4
wreck|Old shipwreck|.8|shore||13|shipwreck c;driftwood a6-11 x2-4;barrel a5-10 x0-2;personphoto r9 ?.3;gulls a6-11;anchor a6-10 ?.3
trawler|Stranded trawler|.5|shore||13|trawlerwreck c;seaweed a5-11 x2-4;tyres a6-10 ?.4;fishnets a6-10 ?.4;personphoto r10 ?.4
turtlewatch|Turtle nesting beach|1|shore|warm|13|turtlenest a1-10 x2-5;warnsign p0,-9;tentmess p5,-9 ?.3;personsit a4-10 x0-2;personphoto a4-10 ?.4
kayaktour|Kayak tour setting off|1.4|shore||12|kayaks p-5,-3;canoebeach p2,4;rowbeach p-3,5 ?.4;personwave p0,1;person a2-6 x2-4;backpack a3-8 x1-2;carpickup p6,-7;aboard p-8,-4 ?.5
beachhuts|Row of beach huts|1.8|shore||17|beachhut p-12,-5;beachhut p-8.5,-5;beachhut p-5,-5;beachhut p-1.5,-5;beachhut p2,-5;beachhut p5.5,-5 ?.8;beachhut p9,-5 ?.6;deckchair p-8,0;deckchair p-1,0;windbreak p5,1;personlie p2,3;bench p12.5,-2 ?.5;personpair p-5,2
sandart|Sandcastle contest|1|shore|warm|13|sandcastle a1-10 x6-11;personchild a2-11 x3-6;personsit a2-11 x1-3;person a2-11 x2-4;gazebo p0,-10 ?.3;partylights p0,-8
cleanup|Beach clean-up|.8|shore||15|personwork a1-13 x4-8;rubbishbags a2-13 x3-6;driftwood a3-13 x1-3;skip p0,-12 ?.4;carpickup p5,-12;aboard p-4,-10
# ---- by a river
riverfish|Anglers' spot|3|river||9|personfish p-3,3;personfish p3,3 ?.6;campchairs p0,0;coolbox a1-4;tentdome p-3,-5 ?.4;bike a4-7 ?.4;embers p3,-3 ?.4
rivercamp|Riverside camp|2|river||13|campfire c;tentdome r7 x1-3;canoe r8;personsit r2 x2-3;campchairs r2.8;clothesline p5,-7 ?.5;coolbox a3-6;backpack a3-7 x1-2
riverswim|Swimming hole|2|river|warm|10|beachtowel a1-7 x2-3;personlie a2-7 x1-2;personchild a2-7 x1-3;personsit a2-7 x1-2;personwave p0,5;bike a5-9 x1-3;picnicblanket a2-6 ?.7
washday|Washing at the river|2|river|warm|9|clothesline a2-7 x2-3;baskets a1-6 x2-4;personsit p-2,4;person p1,4;personchild a2-7 x1-2;rugs p5,-2 ?.6
goldpan|Gold panners' claim|.6|river|far|10|tentridge p0,-6;personsit p-2,4;person p2,4;toolrack p4,-3;campfire p-2,-1;barrow p3,1;crates a4-8;donkey p-7,-3 ?.4
birders|Bird watchers|1.4|river||8|birdhide p0,0;herons p-4,6;personphoto p4,2;bench p-4,-2;backpack p5,0
# ---- a stop by the road
picnicstop|Picnic stop|3|road||12|picnic p-3,-3;picnic p3,-4 ?.6;litterbin p0,-1;carestate p-4,3;carhatch p4,3 ?.6;personpair a3-8 ?.7;personchild a3-8 x0-2;infomap p8,0 ?.4;treeround p-8,-6;treeround p7,-8
fruitstand|Roadside fruit stand|3|road||9|marketstall p0,0;cropcrates p-3,1;cropcrates p3.4,.6 ?.7;aboard p5,3;carpickup p-1,-4;person p0,2.6;person q0,-1.9;pumpkins p6,-2 ?.4;baskets p-4.6,-1 ?.5
breakdown|Broken-down car|1.4|road||8|carsaloon p0,1;cone p-4,1;person p3,1;personsit p-1,-3 ?.7;luggage p-2.6,-2 ?.2;warnsign p-6.5,1
coffeevan|Coffee van|2|road||9|foodtruck p0,-1;bistro p-3,3;bistro p3,3 ?.7;aboard p6,3;personpair p0,2.6;partylights p0,5 ?.4;motorbike p6.5,-1 ?.5
lorrystop|Lorry drivers' rest|1.6|road||18|lorry p-7,-2;lorry p2,-2.6 ?.8;artic p0,-9 ?.4;campchairs p0,3;camptable p2.4,3;person p-2,3;litterbin p7,2;portaloo p11,-3 ?.5
hitchhikers|Hitchhikers|1.4|road||5|personwave p0,2;personhike p1.4,1.6 ?.6;backpack p-1.2,1.6
cyclists|Cyclists taking a break|1.8|road||7|bike a2-6 x2-5;personsit a1-5 x1-3;personpair a2-5;benchlog p0,-3;fingerpost p4,3 ?.5
checkpoint|Checkpoint|.7|road||9|policecar p-3,1;guardhut p3,-2;barrier p0,3.4;cone p-5.5,3;cone p5,3;personwork p1,1.8;personwork p-6,2 ?.5
bikerstop|Bikers' meeting|1.4|road||12|motorbike p-6,2;motorbike p-4.4,2;motorbike p-2.8,2;motorbike p-1.2,2;motorbike p.4,2 ?.7;motorbike p2,2 ?.6;personpair a3-8 x2-3;person a4-9 x1-3;bbqparty p6,-3;partytable p2,-5;flagpole p9,-1 ?.4
roadcrew|Road crew's yard|1|road||15|portacabin p-5,-5;gravelheap p5,-5;roller p1,0 ?.6;tipper p-6,2 ?.6;roadworks p6,3;personwork a3-9 x2-4;cone a4-9 x3-6;portaloo p10,-3;lighttower p10,3 ?.4
villagebus|Waiting for the bus|1.6|road|warm|7|busshelter p0,1;personpair p-3,2;person p2.6,2;luggage p4,1;personsit p-4.6,1 ?.6;sacks p5.4,1 ?.4;moped p-6.4,0 ?.4
# ---- camps
familycamp|Family camp|3|grass forest savanna farm||14|campfire c;tentdome r7.5 x1-2;tenttunnel r8 ?.7;campchairs r2.8 x1-2;personchair r2.8 x1-2;personchild a4-10 x1-3;camptable a4-7;coolbox a4-7;carestate p0,-12 ?.7;toyballs a5-11 ?.5;clothesline a7-11 ?.4;bike a6-11 x0-2
hikers|Hikers' overnight stop|3|land||8|campfire c;tentdome r4.8 x1-3;personsit r1.9 x1-3;backpack a2-5 x1-3;personhike a3-7 ?.6;sleepingbag a3-6 ?.4;trailsign p7,2 ?.3
scoutcamp|Scout camp|1.2|grass forest farm||24|bonfire c;tentridge r14 x6-9;benchlog r4.5 x4-6;personsit r4 x4-8;flagpole p0,9;tentmess p0,-19;campkitchen p7,-17;personchild a6-12 x3-7;person a5-12 x2-3;canoe a17-22 ?.4;woodpile a17-21
glamping|Glamping field|1.4|grass savanna farm forest|near|24|tentbell r15 x4-6;tentsafari p0,-16 ?.4;firepit c;adirondack r3 x3-5;partylights p0,6;hammock a8-12 x0-2;personchair r3.4 x1-2;picnic a8-13 x1-2;hottub a9-13 ?.4;potflower a11-18 x3-6
expedition|Expedition base camp|1.8|tundra snow rock taiga desert|far|22|tentmess p0,0;tenttunnel r11 x3-5;generator p7,-5;satdish p-6,-5;crates a5-12 x2-4;jerrycans a5-12 x1-3;drums a6-12 x1-2;flagpole p0,6;personhike a5-13 x1-3;person a5-13 x1-3;solarrack p-8,4 ?.6;weatherkit p10,6 ?.6
arcticcamp|Polar camp|2.4|snow tundra|cold|18|tentdome r8 x2-4;igloo p0,-9 ?.6;snowmobile r11 x1-3;sledge r9 x1-2;huskies a4-12 x2-3;skirack a4-9 x1-2;personhike a3-8 x1-3;flagpole p0,4;crates a4-9 x1-2;drillrig p12,4 ?.4
climbers|Climbers' base|2.4|rock snow||10|tentdome a3-8 x2-4;personsit a2-6 x1-2;backpack a2-7 x2-4;camptable a2-5;prayerflags p0,6 ?.6;cairn p6,5;personhike a4-8
nomadcamp|Nomads' camp|3|desert savanna tundra|dry|22|tentblack p0,-6;tentblack p-11,-2 ?.7;tentblack p10,-3 ?.6;campfire p0,4;rugs p4,3;personsit p-1.8,4;personsit p1.8,5;camel a10-18 x2-5;goats a10-19 x1-4;jerrycans a4-9;hayrack p13,6 ?.4;personchild a6-12 x0-2
caravanhalt|Camel caravan at rest|2|desert||15|camel a3-13 x5-9;personsit p-1.6,0;personsit p1.6,0;campfire c;sacks a3-9 x2-4;rugs p0,3;baskets a3-9 x1-3;potstack a5-9 ?.5
rallycamp|Desert rally bivouac|1|desert||24|jeep a7-19 x3-5;quadbike a6-18 x2-3;motorbike a6-18 x2-4;tentmess p0,0;tentdome a9-20 x3-6;tyres a7-15 x1-2;generator p6,-4;lighttower p-7,-6;drums a7-14 x1-2;personwork a4-14 x2-4;person a4-14 x2-4;flagtriple p0,9
safaricamp|Safari camp|2.4|savanna jungle||24|tentsafari r15 x3-4;campfire c;adirondack r3 x3-4;personchair r3.4 x1-2;jeep p5,-8;jeep p-6,-8 ?.6;campkitchen p10,-4;watertanktower p-12,-7 ?.4;showertent p13,3;personphoto a6-11;tikitorch r8 x3-6
hunters|Hunters' camp|1.2|forest taiga tundra savanna||12|tentridge r7 x1-3;campfire c;benchlog r2.8 x2;personsit r2.8 x1-2;spitroast p5,3;carpickup p0,-9;dog a3-6 x1-2;logs a6-10 ?.6;huntstand p-9,6 ?.4
bushcraft|Bushcraft camp|1.6|forest taiga jungle||11|bivouac r6 x2-3;cauldron c;personsit r2.3 x2-4;chopblock p4,3;woodpile p-5,3;logs p6,-3;tarpshelter p-6,-4 ?.5;stump a3-8 x1-3
overlanders|Overlanders' camp|2|desert savanna grass rock||13|rooftent p-5,-3;jeep p5,-3;campervanawn p0,-8 ?.4;campfire p0,3;campchairs p-2.6,3.6;personchair p2.4,3.6;camptable p0,-.6;jerrycans p7,1;solarrack p-8,3 ?.3;dog a3-6 ?.3
jungleresearch|Jungle research camp|1.4|jungle||16|tarpshelter r7 x2-3;tentmess p0,0;hammock r10 x2-3;crates a5-10 x1-3;generator p8,-6;personhike a4-10 x1-2;person a4-9 x1-3;cauldron p-5,6;watertank p9,4
refuge|Hermit's place|.6|rock forest taiga desert|far|11|hermitcave p0,-3;vegrows p5,2;personsit p0,2;woodpile p-4,-3;goats p-6,4 ?.6;cairn p7,-5;well p-4,3 ?.4
abandoned|Abandoned camp|1|land|far|11|embers c;tentridge p4,-3;sleepingbag p-2,2;backpack p2,3 ?.6;partylitter a1-6 x2-4;crates a3-8 ?.6;tarpstack a4-8 ?.4
# ---- parties and days out
birthday|Birthday picnic|2|grass savanna farm forest|near|14|partytable c;personchild a2-8 x4-7;person a2-7 x2-4;balloons a2-7 x2-3;partylights p0,-5;bouncycastle p0,-10 ?.5;picnicblanket a4-9 x1-3;personsit a4-9 x1-3;toyballs a4-10 ?.6;personpair a4-9
woodrave|Party in the woods|2|forest grass savanna jungle taiga|near|22|djbooth q0,9;speakerstack q-3.4,9;speakerstack q3.4,9;persondance a0-6 x12-22;partylights p-6,0;partylights p6,0;tikitorch r11 x3-6;generator p6,14;carvan p-7,14;partytable p-11,0;personpair a8-14 x2-5;tentdome a14-20 x1-4;partylitter a2-14 x3-7;portaloo p14,-6 ?.5
festival|Open-air festival|1.4|grass farm savanna|near|38|festivalstage q0,22;speakerstack q-7,21;speakerstack q7,21;persondance a0-11 x18-30;personpair a8-17 x5-9;barrier p-3.5,14;barrier p0,14;barrier p3.5,14;foodtruck p-22,2;foodtruck p-22,-6 ?.8;marketstall p22,0;marketstall p22,-6;tikibar p20,8 ?.7;partylights p-10,-6;partylights p10,-6;marquee p0,-20;portaloo p26,-14;portaloo p27.6,-14;portaloo p29.2,-14;tentdome a27-36 x7-14;flagtriple p-15,-15;hotairballoon p-28,-18 ?.3;litterbin a12-20 x3-5;partylitter a4-24 x5-10;ambulance p18,20 ?.5
weddingfield|Country wedding|1.4|grass farm savanna|near|26|marquee p0,-10;photobackdrop q0,12;personpair q0,10.4;chairrows p-3,5;chairrows p3,5;chairrows p-3,1.5;chairrows p3,1.5;partylights p-8,-3;partylights p8,-3;person a5-15 x4-8;personpair a7-16 x3-5;personphoto p5,9;carsaloon p15,-8;carestate p15,-12;minibus p-15,-10;balloonarch p0,-4;haybaleseat a10-15 x2-4
cinema|Open-air cinema|1.2|grass farm savanna desert|near warm|22|filmscreen q0,14;chairrows p-3,3;chairrows p3,3;chairrows p-3,-1;chairrows p3,-1;personsit q-2,7;personsit q0,7;personsit q2,7;beanbags p-6,7;beanbags p6,7;popcorn p-10,-4;partylights p0,-7;foodtruck p9,-9 ?.6;personpair a8-14 x1-3
balloonfield|Balloon launch|1.2|grass farm savanna desert||26|hotairballoon p0,0;hotairballoon p-15,9 ?.7;hotairballoon p14,10 ?.6;carpickup p5,-6;trailer p8,-9;personphoto p-5,-7;person a6-14 x3-5;personpair a7-14 x1-3;personchild a7-13 x0-2
haydance|Barn dance in the field|1.4|farm grass||17|haybaleseat r8 x5-8;persondance a0-5 x6-12;personguitar q-1,7;persondrum q1,7;partylights p0,-6;partylights p0,5;partytable p-10,-2;barrel p-10,2;tractor p11,-6 ?.6;balestack p9,8;personpair a8-13 x1-3
carmeet|Classic car meeting|1.2|grass farm|near|24|carsaloon p-10,2;carsuv p-10,-3;carestate p-10,7;carpickup p10,2;carhatch p10,-3;carsaloon p10,7;camper p0,-12;personpair a2-8 x3-5;person a2-8 x2-4;foodtruck p0,14 ?.6;partylights p0,0;aboard p4,12
kitefliers|Kite fliers|1.6|grass shore tundra||14|kite a1-10 x2-4;personchild a2-11 x1-3;picnicblanket a4-9 ?.6;person a3-10 x1-2
paragliders|Paragliders' launch|1.2|grass rock||16|paraglider p-5,0;paraglider p6,-3 ?.7;personhike a4-10 x1-3;backpack a3-9 x1-3;flagpole p0,8;carvan p0,-12 ?.6
stargazers|Stargazers|1.6|desert grass tundra rock savanna|far|8|telescopetripod c;telescopetripod p3.4,1 ?.6;campchairs p-2,-2;person p1.2,-1;personsit p-3,1;carsuv p0,-6 ?.6;sleepingbag p4,-2 ?.4
painters|Painters outdoors|1.4|grass savanna river shore||8|easel p-2.4,1;easel p.6,1.4;easel p3.4,1 ?.6;person p-2.4,-.4;person p.6,0;person p3.4,-.4 ?.6;coolbox p0,-3;parasolbeach p5.6,-2 ?.4
filmcrew|Film crew at work|.7|land||20|filmcamera p0,-2;personwork p1.4,-3;personpair p0,4;lighttower p-5,2;lighttower p5,2 ?.7;personphoto p-3,-3;lorry p-8,-12;campervanawn p5,-13;tentmess p12,-6;crates a6-11 x2-4;person a5-11 x2-5;generator p-13,-6
dig|Archaeologists' dig|1|grass desert savanna farm||17|digpit p-3,3;digpit p3,3 ?.7;digpit p-3,-1.5 ?.6;personsit p-3,5.4;personwork a4-9 x1-3;person a4-9 x1-2;tentmess p6,-8;barrow a4-9;sandheap p-9,2;toolrack p0,-5;ruinwall p8,5;surveytripod p0,8;carsuv p-7,-9
surveyors|Survey crew|1.2|land||9|surveytripod c;personwork p-1,-1;personwork p6,3;carpickup p-5,-4;cone p2,2;snowpole p6.8,4 ?.4
artcamp|Sculptors' camp|.6|grass desert forest||18|sculptspire p0,0;sculptring p-8,4;totempole p8,3;tentbell p0,-11;person p2,2;logs p-5,-5;campfire p6,-5;personsit p4.4,-5
ruinvisit|Visitors at the ruins|1.2|land||15|ruinhut p0,0;ruinwall p-7,3;ruinwall p6,-4;column p5,5;column p-5,-5 ?.6;personphoto p0,7;personhike p3,8;personpair p-4,7;infomap p-1,10;bench p6,9 ?.5
wreckedplane|Crashed aeroplane|.5|desert snow tundra jungle taiga savanna|far|11|aeroplanewreck c;crates a5-9 x1-3;luggage a5-9 ?.5;tarpshelter p6,-6 ?.4;embers p5,5 ?.4
# ---- fields and animals
sheepflock|Shepherd with a flock|3|grass farm rock tundra||20|sheep a2-18 x8-14;personhike p0,0;dog a3-7;shepherdhut p-14,-12 ?.3;feedtrough a5-12 ?.4
cowherd|Cows at pasture|3|grass farm savanna||24|cow a1-22 x7-14;trough p0,0;hayrack a4-10 ?.6;fieldshelter p-15,-13 ?.6;fieldgate p20,0 ?.4
horsepasture|Horses at pasture|2|grass farm||22|horses a1-20 x4-8;fieldshelter p-12,-12;trough p-7,-7;balestack p-6,-14 ?.6;personride p8,8 ?.3
riders|Riders out on a trail|1.6|grass savanna desert forest||9|personride p-4,0;personride p0,1;personride p4,-.6 ?.7;dog a3-6 ?.4;fingerpost p6,5 ?.4
harvesters|Harvesters in the field|3|farm||16|cropcrates a1-13 x4-8;personwork a1-12 x3-6;person a2-12 x2-3;tractor p-6,-7;haytrailer p-1,-7;baskets a3-11 x1-3;coolbox a3-8;parasolbeach p6,-6 ?.4
haymaking|Haymaking|2.4|farm grass||24|baleround a3-22 x6-11;tractor p0,0;person a4-12 x2-3;haytrailer p-7,2;picnicblanket p8,-8 ?.4;personsit p9.4,-8 ?.4
strawfestival|Harvest supper|1|farm||16|strawman p-5,6;strawman p5,6;partytable p-1.6,0;partytable p1.6,0 ?.7;haybaleseat r5.5 x4-7;personpair a3-8 x2-4;personguitar p0,6;partylights p0,-5;barrel p7,-3;pumpkins a7-12 x1-2
beeyard|Bee yard|1.6|farm grass forest||10|beehives a1-8 x4-8;wildflowers a2-9 x4-9;personwork p0,0;shed p-6,-6 ?.4;fieldgate p8,0 ?.3
watering|Animals at a water hole|2.4|savanna desert|warm|24|pond c;puddle a3-8 x1-3;zebra a5-20 x2-5;antelope a5-21 x3-6;ostrich a8-20 x1-2;elephant a8-20 x0-3;giraffe a10-21 x0-2;herons a3-6 x0-2;reeds a2-5 x2-5
elephants|Elephant family|1.6|savanna jungle|hot|18|elephant a2-15 x3-5;treedead a8-16 ?.6;manure a3-14 x1-2
deerherd|Deer|2.6|forest grass taiga||18|deer a1-16 x4-8;grasstuft a1-16 x2-5
reindeerherd|Reindeer herd|3|tundra snow taiga|cold|24|reindeer a1-22 x6-13;personhike p0,0 ?.4;tipi p-14,-10 ?.35;sledge p-10,-10 ?.35
kangaroomob|Kangaroos|1.4|desert savanna|warm|18|kangaroo a1-16 x4-8;termite a5-16 x0-2
boars|Wild boar rooting about|1.4|forest farm jungle||9|boar a1-8 x3-6;mushrooms a2-8 x1-3
warren|Rabbit warren|1.8|grass farm||10|rabbits a1-9 x4-8;anthill a2-9 x2-4;fox a8-9.6 ?.3
bearhaunt|Bear country|1|taiga forest|cool far|9|beardark a0-3;logfallen a3-8;warnsign p6,5 ?.4;beehives p-5,3 ?.2
standing|Ancient stones|1|grass tundra rock forest||13|standingstones c;menhir p0,8;menhir p-8,0 ?.6;personphoto p7,6 ?.4;personhike p-6,7 ?.4;cairn p8,-6 ?.4
`;

const PLACE = /^(c|r|o|a|p|q)(.*)$/;
export const GATHERINGS = LINES.trim().split('\n').filter(l => l && l[0] !== '#').map(l => {
  const [key, label, w, where, clim, r, items] = l.split('|');
  return { key, label, w: +w, where: where.split(' '), clim: clim ? clim.split(' ') : [], r: +r, items: items.split(';').map(q => {
    const [item, place, ...opt] = q.trim().split(' '), [, mode, at] = PLACE.exec(place), o = { key: item, mode, a: 0, b: 0, n0: 1, n1: 1, p: 1 };
    if (mode === 'p' || mode === 'q') [o.a, o.b] = at.split(',').map(Number); else if (mode === 'a') [o.a, o.b] = at.split('-').map(Number); else if (mode !== 'c') o.a = +at;
    for (const t of opt) if (t[0] === 'x') { const [n0, n1] = t.slice(1).split('-').map(Number); o.n0 = n0; o.n1 = n1 === undefined ? n0 : n1; } else o.p = +t.slice(1);
    return o;
  }) };
});
// how far each reaches towards +v: that much room is left before the water or the road
for (const g of GATHERINGS) g.front = Math.max(3, ...g.items.map(o => (o.mode === 'p' || o.mode === 'q' ? o.b : o.mode === 'a' ? o.b * 0.7 : o.a * 0.8) + 1.3));
