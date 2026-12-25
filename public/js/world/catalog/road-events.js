// What happens on roads: works, checks, tolls, blockades, crashes, breakdowns, hazards, fairs and convoys, and what stands over
// them for good (cameras, message signs, bumps). Data and pure functions only: where each one happens is decided in
// ../parts/road-events.js, which hands the list of things to the engine as ordinary props (./props.js).
//
// How often: `rates` is the number per 1,000 km of road at any one moment, on [motorways, highways, country roads, unpaved
// roads, main streets, side streets]. The anchors are real figures:
//   works      3,110–6,400 work zones at once on the 260,000 km of the US National Highway System = 12–24 per 1,000 km; 2.2 million street and road
//              works a year in England on about 300,000 km, some 5 days each = about 100 per 1,000 km, most of them in towns
//   tolls      at least 60 km apart (India, National Highways Fee Rules 2008)
//   checks     from almost none to 5 per 100 km (main roads of Somalia): it depends on the country, see `strict`
//   incidents  cleared in 15–40 minutes on average, so at any one moment a crash is very rare. What lasts less than an hour is
//              shown about ten times as often as in life, or nobody would ever meet it. Their order among each other is kept.
// `needs` are conditions of the place: hot warm mild cool cold dry wet (climate) · rich poor strict (the country) · near far remote (within
// 15 km of a town, none within 30, none within 5) · steep river forest farm desert (the land) · divided undivided (the road) · tolled (a toll road). `!` turns one round.
//
//   @key|label|group|rates|needs|minutes lost|cones|sign|what it means for traffic
//   variant|weight|closes|length|things
// closes   -  nothing · sh  the shoulder or parking lane · 1 2  so many lanes from the outside · in  the lane beside the divider
//          all  the whole road. Closing the only lane of a direction makes traffic take turns: 1s signals, 1f flaggers, 1p by priority
// length   metres of road, times 3 on motorways, 1.5 on highways, 0.9 and 0.75 in main and side streets; =20: the same everywhere
// things   key lane place [?chance] [xN-M] [turn];  lane: 1 2 … from the outside, i innermost, c middle of the road, h shoulder or parking lane,
//          e edge of the lanes, v verge or pavement; o before it: the other direction (o1, oh, ov); then +/- metres (+ is outwards)
//          place: metres from the start of the works, 50% of their length, or a..b anywhere between. turn: > along the road,
//          < against it, v facing the traffic that comes, ^ facing away, /30 degrees. `cars` is a queue of waiting traffic,
//          `row` in front of a key sets it out right across the road

export const EVENT_GROUPS = {
  works: ['Road works', '#e07b2c', '⚒'], check: ['Checks', '#2f5fa8', '✋'], toll: ['Tolls', '#7a4fc0', '₮'], blocked: ['Road blocked', '#c0392b', '⛔'],
  accident: ['Accidents', '#b3261e', '✸'], breakdown: ['Breakdowns', '#a8741a', '⚠'], hazard: ['Hazards', '#c9921a', '⚠'], animals: ['Animals on the road', '#6b7d2f', '❧'],
  gathering: ['Street life', '#b0508f', '♪'], convoy: ['Slow and special traffic', '#5b6b7a', '➤'], fixed: ['Traffic control', '#4a6f7f', '◉'],
};

const TABLE = `
# ---- works
@resurfacing|Road resurfacing|works|7 7 4 0 30 9||4-15|drum|workssign|One lane is closed while the surface is renewed.
laying new asphalt|3|1|60-140|paver 1 45% >;roller 1 25% >;freshasphalt 1 8 >;freshasphalt 1 20 >;tipper 1 65% >;personwork 1+1 52%;personwork 1-.8 32%;personwork h 40% ?.6;lighttower h 80% ?.3
milling off the old surface|2|1|60-140|milling 1 50% >;tipper 1 68% >;milled 1 10 >;milled 1 22 >;personwork h 45%;personwork 1+1 30%;sweeper 1 25% > ?.6
@patching|Pothole repair|works|2 6 12 2 25 14||1-4|cone|workssign|A short stretch is closed while holes are filled.
patching crew|3|1f|12-25|tipper 1 80% >;asphaltpatch 1 20% >;asphaltpatch 1-.4 45% >;personwork 1+.8 30%;personwork 1-.6 38%;barrow 1 55%
hand roller|2|1p|10-20|asphaltpatch 1 30% >;roller 1 60% >;personwork h 40%;carpickup h 90% >
@trench|Dug-up street|works|0 1 5 0 80 36||2-8|plastic|workssign|Part of the street is dug up for pipes or cables.
gas pipe|3|1s|24-42|trench 1 35% >;spoil 1 75%;minidigger 1 58% >;personwork 1+.9 22%;personwork h 45%;pipes h 70% > ?.7;carvan h 12% >
water main|3|1s|24-42|trench 1 30% >;trench 1 62% >;spoil h 45%;digger 1 88% >;personwork 1+.9 15%;pipesconc h 72% ?.6
telephone and data cables|3|sh|22-36|trench h 40% >;cablereel h 75%;minidigger h 12% > ?.6;personwork h 62%;workstent v 50% ?.4
power cables|2|1p|22-34|trench 1 40% >;cablereel 1 75%;generator h 85% ?.7;personwork 1+.9 25%;personwork h 55%;carvan h 8% >
@manholework|Work in a manhole|works|0 0 1 0 25 10||1-2|cone|workssign|Pass slowly round the open manhole.
tent over the manhole|3|1p|=8|workstent 1 4;carvan 1 9.5 >;personwork 1+1.1 2 ?.7;gascylinders h 5 ?.3
open manhole|2|1p|=7|manhole 1 3;worksfence 1 1.6;worksfence 1 4.6;personwork 1+.9 3.2;toolbox 1-.6 5.2 ?.6
@bridgework|Bridge repairs|works|30 30 20 0 20 0|river|5-20|jersey|workssign|One side of the bridge is closed for months.
new bridge joints|2|1s|24-50|steelbeams 1 70% >;mixer 1 40%;personwork 1+.7 30%;personwork 1-.6 50%;generator 1 88%;rebar 1 18% >
parapet repairs|2|sh|24-50|scaffold h 40% > ?.6;personwork h 60%;palletload h 75%;carpickup h 15% >
@barrierrepair|Crash barrier repair|works|3 1.5 0 0 0 0|divided|2-6|cone|workssign|The lane beside the divider is closed.
at the divider|3|in|30-50|crashbarrier i-.9 40% >;crashbarrier i-.9 60% >;personwork i 45%;personwork i+.5 55%;lorry i 80% >;crashtruck i 0 >
@widening|Road widening|works|2.5 2 .5 0 1 0|near|5-20|jersey|workssign|The road is being widened behind concrete blocks.
earthworks beside the road|3|sh|90-160|digger v+4 35% >;tipper v+4 55% >;spoil v+3 20%;spoil v+5 72%;roller v+4 84% >;personwork h 40%;personwork v+2 60%;portacabin v+8 10% > ?.6;lighttower h 90%
drainage and kerbs|2|sh|60-120|pipesconc v+2 25%;pipesconc v+2 50%;minidigger v+3 38% >;personwork h 45%;gravelheap v+4 70%;tipper h 85% >
@mobileworks|Works on the move|works|5 4 2 0 9 2||1-3|none|-|A slow convoy of road workers: overtake with care.
painting lines|3|-|=40|crashtruck 1 0 >;linemarker 1-1.2 22 >;personwork 1-.6 20;lorry 1 34 >;cone 1-1.6 12;cone 1-1.6 16
mowing the verge|3|-|=24|crashtruck h 0 > ?.5;mowertractor h 16 >
sweeping|2|-|=10|sweeper 1+.6 4 >
collecting litter|1|-|=30|carpickup h 0 >;personwork v 12;personwork v 20;rubbishbags v 7;rubbishbags v 25
@lighting|Street lamp repair|works|0 1 .5 0 14 6||0-2|cone|-|A lift truck stands at the kerb.
lift truck at a lamp|3|1p|=12|platformtruck 1 6 >;personwork h 1.5
tree pruning|2|1p|=16|platformtruck 1 6 >;logs h 13 >;personwork h 1;rubbishbags v 11
@cranework|Crane in the street|works|0 0 0 0 5 2||2-8|plastic|workssign|The street is closed on one side for a crane.
mobile crane|3|1s|=20|mobilecrane 1 9 >;steelbeams h 17 >;personwork h 2;personwork 1+1 16;skip h 19 ?.5 >
@scaffoldlane|Building site at the kerb|works|0 0 0 0 22 16||0-1|plastic|-|The parking lane is a building yard for a while.
skips and materials|3|sh|14-30|skip h 25% >;palletload h 48%;bricks h 60%;portaloo h 72%;personwork h 40%;sandheap h 85% ?.6
concrete delivery|1|sh|14-24|tipper h 35% >;mixer h 65%;personwork h 75%;personwork v 50%
@closedworks|Road closed for works|works|0 .5 2 0 6 5||8-25|none|workssign|Closed to all traffic. Follow the diversion.
whole width dug up|3|all|24-50|digger c 30% >;trench c 55% >;spoil c+2 78%;roller c 84% >;personwork c-1.6 45%;personwork c+1.8 62%;row diversionsign -14
new paving stones|2|all|20-40|palletload c+1.4 25%;palletload c-1.4 40%;sandheap c 60%;personwork c 48%;personwork c+1 72%;minidigger c-1 84% >
# ---- checks
@policecheck|Police check|check|1 4 2 .3 6 .6||2-6|cone|-|Officers wave some cars to the side. Have your papers ready.
papers and licences|4|sh|=30|policecar h 26 >;officer e+.3 12;officer e-.3 17;carsaloon h 15 >;officer h+.9 11.6 ?.5;cars 1 6 x1-3
drink-driving check|2|1f|=30|policecar h 27 >;policecar 1 22 > ?.6;officer 1 5;officer 1+.6 13;carhatch 1 16 > ?.7;tarpshelter v 14 ?.4
motorcycle patrol|1|-|=12|motorbike h 9 >;motorbike h 6 > ?.6;officer h 3
@speedtrap|Speed check|check|2.5 4 2 0 4 .5||0|none|-|Police measure speed here today.
radar on a tripod|3|-|=30|radartripod v 0;officer v 2.5;policecar v+1.8 14 >
patrol car at the roadside|2|-|=8|policecar v+1.8 4 >;officer v 0
unmarked van|1|-|=8|carvan v+1.4 4 >;radartripod v 0
@checkpost|Permanent checkpoint|check|.3 3 1.6 .8 .3 0|strict|3-12|oilbarrel|stopsign|Everybody stops. Slow down for the bends between the blocks.
police post|3|1f|=34|guardhut v+1 17;boomgate 1 20 v;officer 1+1.3 17.5;officer e 14;jersey 1 0;jersey 1 9 /60;policecar v+3 28 >;flagpole v+2 12;cars 1 -12 x1-4;lighttower v+1 32 ?.5
army checkpoint|2|1f|=40|sandbagpost v+1.4 20;soldier e 17;soldier 1+1 22;spikestrip 1 24 v;jersey 1 0;jersey 1 10 /60;armytruck v+4 32 >;flagpole v+2.6 15;cars 1 -12 x1-4
@lorrycheck|Lorry inspection|check|1.6 1.6 .2 0 .4 0||0|cone|-|Lorries are weighed and checked; cars drive on.
axle scales|3|sh|=46|artic h 24 >;weighpads h 14 v;officer h 12;personwork h 34;carvan h 41 >
customs patrol|1|sh|=40|lorry h 18 >;carvan h 32 >;officer h 11;officer h 25;dog h 13.5 ?.7;crates v 16
@fruitcheck|Plant and animal quarantine post|check|0 .5 .2 0 0 0|farm|1-3|cone|stopsign|Fruit, plants and animals must be shown.
quarantine hut|1|1p|=24|guardhut v+1 12;personwork e 10;stopgo e 14;crates v 9;cars 1 -6 x1-3
# ---- tolls
@etoll|Electronic toll gantry|toll|16 3 0 0 .8 0|tolled|0|none|-|Tag or number plate is read at full speed. Nobody stops.
gantry|1|-|=6|tollgantry e-3 0;tollgantry oe-3 5;speedcamera v 4 ?.4
@tollbar|Toll bar|toll|0 9 1.5 0 0 0|tolled undivided|1-4|none|stopsign|Stop and pay at the bar.
toll huts with bars|3|-|=30|tollhut v+.4 14;boomgate 1 17 v;tollhut ov+.4 14;boomgate o1 11;personwork e+.3 12.4;speedbump 1 3 v;speedbump o1 25 v;cars 1 8 x1-4;cars o1 20 x1-3
@villagetoll|Village toll|toll|0 .2 1.2 1.6 0 0|poor|1-3|none|-|People of the village ask for a small sum for looking after the road.
pole across the road|3|-|=14|rampgate c 7 v;person v 5.6;personsit v 8;tarpshelter v+2 7;drums v 10 ?.6
# ---- the road is blocked
@treefall|Fallen tree|blocked|.2 .8 1.6 1.4 .4 .5|!desert|10-60|none|warnsign|A tree lies across the road.
across the whole road|3|-|=12|treedown c 5 /-100;personwork c-1.4 1.4 ?.5;tractor 1 -5 > ?.4;cars 1 -12 x1-4
half the road is free|3|-|=12|treedown e+1.2 5 /-115;cone 1-1.5 -3;cone 1-1.6 1;cone 1-1.6 10;personwork h -1 ?.6
with power lines|1|all|=16|polesdown c 6 /80;platformtruck 1 14 >;personwork 1 1;personwork o1 4
@landslide|Landslide|blocked|1 9 16 20 0 1|steep|20-240|none|warnsign|Earth and rock have come down the slope.
one lane buried|3|1p|=18|mudslide e 6 >;rocks 1+.6 12;rock 1 1 ?.7;digger 1 14.5 > ?.5
road buried|1|all|=26|mudslide 1 9 >;mudslide o1 15 >;rockslide c 21;digger c 1 > ?.7;personwork c+2 -1 ?.7
rockfall|3|-|=16|rockslide e 5;rock 1 9;rocks h 12;cone 1-1.4 0;cone 1-1.5 -4;cone 1-1.5 10
@flood|Flooded road|blocked|2 15 30 30 6 4|river|5-60|none|warnsign|Water over the road. Drive through only if you can see the ground.
shallow water|3|-|=26|floodwater c 6 >;floodwater c 17 >;snowpole v 12 ?.6;snowpole ov 12 ?.6;carhatch o1 12 < ?.25
deep water|1|all|=36|floodwater c 6 >;floodwater c 17 >;floodwater c 28 >;carsaloon 1 18 > ?.5;sandbagpost v+2 2 ?.3
washed-out edge|1|1p|=16|washout e 7 >;puddle 1 12;oilbarrel 1-1.3 2;oilbarrel 1-1.3 12
@snow|Snowdrifts|blocked|3 6 9 6 3 4|cold|5-40|none|-|Snow has blown over the road.
drift with a plough at work|3|-|=30|snowdrift e 8 >;snowdrift e 16 >;snowplough 1 25 >
half the road|4|-|=22|snowdrift e 5 >;snowdrift e 13 >;snowpole v 1;snowpole v 19
closed for the winter|1|all|=30|snowdrift c 7 >;snowdrift o1 14 >;snowdrift 1 21 >
@sand|Sand on the road|blocked|2 7 10 8 1 1|desert|2-20|none|warnsign|Wind has blown sand over the road.
drift|3|-|=24|sanddrift e 6 >;sanddrift e 15 >
being cleared|1|1p|=26|sanddrift 1 6 >;sanddrift 1 14 >;digger 1 24 >;personwork h 1
@sinkhole|Sinkhole|blocked|0 .05 .06 .05 .3 .2||10-30|plastic|workssign|The road has fallen in.
hole in the road|1|all|=14|sinkhole c 7;officer c -2 ?.5;policecar c 15 > ?.5
@burst|Burst water main|blocked|0 0 .05 0 .9 .6||3-10|cone|-|Water shoots out of the road.
fountain in the street|1|1p|=12|burstmain 1 5;puddle 1 9;puddle o1 6;carvan 1 11.5 > ?.7;personwork h 2
@protest|Protest on the road|blocked|.05 .25 .06 0 .8 .05|near|30-180|none|-|The road is blocked by a demonstration.
march with banners|3|all|=40|banner c 14;banner c 20 ?.7;placard c+2 17;placard c-2 18;person c+1 23;person c-1.6 24;personpair c 27;person c+2.4 28;placard c-.4 31;policecar 1 -2 >;officer 1+1 4
farmers with tractors|1|all|=40|tractor 1 12 >;tractor c 19 >;tractor o1 13 <;manure c 26;placard 1 7;person o1 7;personpair c 8;firepit c 31 ?.4
burning tyres|1|all|=20|tyrefire c 9;tyrefire c+2 10 ?.7;logs c-2.4 8;person c 13;person c+1.8 14.5;officer 1 -3
@policeline|Road closed by the police|blocked|.05 .1 .1 0 .6 .2||20-120|none|-|Nobody may pass. Turn round.
two cars across the road|1|all|=14|policecar 1 5 /75;policecar o1 8 /-75;officer c 2;officer c+1.4 11 ?.6
# ---- accidents
@bump|Minor crash|accident|1.6 1.4 .5 .2 3 .9||3-15|none|-|Two cars have touched. Nobody is hurt.
rear-end bump|4|-|=22|carcrashed 1 14 >;carcrashed 1 9 >;triangle 1 -6 v;debris 1-1.2 11.6;person h 12;person h 9.5;skidmarks 1 2 >
at an angle|2|-|=20|carcrashed 1 12 /25;carcrashed c 8.5 /-40;triangle 1 -8 v;debris c 10.5;person e+.6 6;personpair v 14 ?.6
moved to the side|3|-|=20|carcrashed h 13 >;carcrashed h 7.5 >;triangle h 0 v;personpair v 10
@crash|Serious crash|accident|.6 .8 .4 .1 .6 .12||20-60|cone|-|Rescue workers need room: follow the police.
rescue at work|3|1f|=46|carcrashed 1 24 /20;carcrashed 1 29.5 /-50;debris 1-1 26.6;skidmarks 1 14 >;fireengine 1 9 >;ambulance 1 37 >;policecar 1 0 >;officer 1 -5;personwork 1+1.3 21.6;personwork 1-1.3 22;stretcher h 34 > ?.6;towtruck 1 45 > ?.5
car on its roof|2|1f|=40|caroverturned 1 20 /35;debris 1 16;skidmarks 1 10 >;ambulance 1 29 >;policecar 1 3 >;officer 1 -2;personwork 1+1.2 17
off the road|3|-|=26|carcrashed v+1.8 14 /35;skidmarks e 5 /12;triangle e -8 v;policecar h 2 > ?.6;officer h 6 ?.6;personpair v 11
into the barrier|1|in|=36|carcrashed i-.3 18 /15;crashbarrier i-1.2 21 /10;debris i 15;policecar i 6 >;officer i 2;towtruck i 28 >
@lorrycrash|Overturned lorry|accident|.5 .45 .1 0 .04 0||60-300|cone|-|The clear-up takes hours.
lost its load|3|1f|=60|lorryoverturned 1 28 /12;spilledload 1 21;spilledload 1+.8 17.5;oilslick 1 35;policecar 1 2 >;officer 1 -3;fireengine 1 10 >;personwork 1+1 24 ?.7;mobilecrane 1 48 > ?.5;cars 1 -30 x3-7
closes the road|1|all|=50|lorryoverturned c 24 /70;spilledload c+2 31;spilledload c-2 32.5;oilslick 1 18;fireengine 1 7 >;policecar o1 41 <;officer c 3;towtruck 1 45 >
@motorcrash|Motorcycle accident|accident|.2 .5 .3 .1 1 .3||10-30|none|-|An ambulance is at the scene.
rider is being helped|1|-|=20|motorbikedown 1 9 /40;skidmarks 1 2 >;ambulance 1 16 >;stretcher h 12 > ?.5;personwork h 9.5;person h 7;triangle 1 -8 v
# ---- breakdowns
@breakdowncar|Broken-down car|breakdown|11 9 4 1.5 9 2.5||0-3|none|-|Give them room when you pass.
waiting for help|4|-|=14|carhatch h 7 >;triangle h -8 v;person v 5;personpair v 9 ?.4
bonnet up|2|-|=12|carsaloon h 6 >;triangle h -6 v;person h 9.4;toolbox h 10 ?.5
recovery truck has come|2|-|=20|towtruck h 13 >;carestate h 6 >;personwork h 9.2;person v 5;triangle h -4 v
flat tyre|3|-|=12|carsuv h 6 >;triangle h -6 v;personsit h+.9 4.8;tyres v 8 ?.5
@breakdownlorry|Broken-down lorry|breakdown|3 4 1.8 .8 1.6 .2||1-8|none|-|A lorry stands half on the road.
changing a wheel|3|-|=20|lorry h 9 >;triangle h -8 v;personwork h 3.6;tyres v 6;person v 11 ?.5
branches laid out as a warning|2|-|=18|tipper 1+.7 9 >;logfallen 1 -3;rock 1 -6;person v 6;personsit v 9
@breakdownbus|Broken-down bus|breakdown|.5 1.4 .9 .3 1.6 .1||1-6|none|-|Passengers wait beside the road.
passengers waiting|1|-|=26|coach h 12 >;triangle h -4 v;personpair v 6;person v 9;personsit v 12;personsit v 13.5;luggage v 16;person v 18;personwave v 21 ?.5
# ---- hazards
@potholes|Potholes|hazard|0 9 26 45 16 30|poor|0-2|none|-|Slow down: the surface is broken.
a field of holes|3|-|=24|potholes 1 3;potholes 1-.6 10;potholes c 14;potholes o1 7;potholes o1 19;potholes 1 21
marked with a branch|1|-|=10|potholes 1 5;logfallen 1 1 ?.6;tyres 1 8 ?.4
@debris|Things on the road|hazard|3 2 .8 0 1 .2||0-1|none|-|Something fell from a vehicle.
burst lorry tyre|3|-|=12|tyreshreds 1 3;tyreshreds 1-1 9
lost load|2|-|=14|spilledload 1 6;debris 1 11;carpickup h 18 > ?.5;person h 12 ?.5
oil|1|-|=12|oilslick 1 6;warnsign e+.8 -10
@animalsroad|Farm animals crossing|animals|0 2.5 6 6 0 .4|farm|2-8|none|warnsign|Wait until the herd is over.
flock of sheep|3|-|=22|sheep c 5;sheep c+1.6 6.5;sheep 1 8;sheep o1 7;sheep c 9.5;sheep o1 10.5;sheep 1 11;sheep v 9;sheep ov 6;personhike v 12;dog o1 13;cars 1 -4 x1-3
cows on the way home|3|-|=26|cow c 4 /80;cow 1 7 /70;cow o1 9 /95;cow c 12 /85;cow 1 15 /75;cow v 11 /90;personhike e 18;cars 1 -6 x1-3
goats|2|-|=18|goats c 6;goats 1 9;goats ov 8;personhike v 11
@strays|Animals on the road|animals|0 2 4 5 4 6|warm poor|0-3|none|-|They will not move for a horn.
cows lying down|3|-|=14|cow 1 4 /20;cow c 8 /70;cow e 11 /-30 ?.6
donkeys|1|-|=12|donkey c 4 /40;donkey 1 8 /10 ?.7
camels|1|-|=16|camel c 4 /80;camel 1 9 /60;camel e 12 /85 ?.6
@wildlife|Wild animals on the road|animals|.1 .8 1.6 2 0 .1|forest|0-3|none|-|Stop, switch off the lights and wait.
deer|3|-|=12|deer c 3 /80;deer 1 6 /70;deer v 8 /90
@bigwildlife|Elephants on the road|animals|0 3 6 10 0 0|hot remote|5-30|none|-|Keep your distance. They have right of way.
a family crossing|1|-|=26|elephant c 6 /85;elephant 1 14 /80;elephant v+3 20 /90 ?.7;cars 1 -16 x1-3
# ---- street life
@streetmarket|Street market|gathering|0 0 .3 0 1.2 5||closed|none|-|Closed to cars on market day.
stalls on both sides|3|all|34-90|marketstall 1 12%;marketstall 1 30%;marketstall 1 48%;marketstall 1 66%;marketstall 1 84%;marketstall o1 20% v;marketstall o1 38% v;marketstall o1 56% v;marketstall o1 74% v;personpair c 25%;person c 42%;personpair c 58%;person c 71%;person c 15%;cropcrates c 90%;sacks c 8% ?.5
@marathon|Road race|gathering|0 .04 .06 0 .5 .04||closed|none|-|Closed for the runners.
city marathon|3|all|=70|racearch c 60 ^;personrun c 8 v;personrun c+1.4 12 v;personrun c-1.2 15 v;personrun c+.6 20 v;personrun c-1.8 24 v;personrun c+1.8 30 v;personrun c 34 v;personrun c-1 41 v;personrun c+1 48 v;personwave v 50;personpair v 44;partytable v 27 >;personwave ov 38
bicycle race|2|all|=60|cyclistrace c 10 >;cyclistrace c+1.1 13 >;cyclistrace c-1 14.5 >;cyclistrace c+.3 18 >;cyclistrace c+1.6 21 >;cyclistrace c-1.4 24 >;motorbike c 40 >;escortcar 1 50 >;personwave v 26;personwave ov 20
@parade|Parade|gathering|0 0 0 0 .4 .06||closed|none|-|Closed while the parade goes by.
carnival floats|3|all|=70|paradefloat c 12 >;paradefloat c 34 >;persondance c+2 22;persondance c-1.8 24;persondance c 26;persondrum c+1 43;persondrum c-1 43;persondrum c 46;personwave v 20;personchild v 30;personwave ov 36;personpair ov 14;policecar c 60 >
@streetparty|Street party|gathering|0 0 0 0 .05 .9||closed|none|-|The neighbours have closed their street.
long tables|3|all|30-50|partytable c 30% >;partytable c 45% >;partytable c 60% >;persondance c+1.6 78%;personpair c-1.6 52%;personchild c+1.7 38%;partylights c 15%;bbqkettle c+1.6 88%;balloons c-1.6 20% ?.7;djbooth c 93% ?.4
@weddingtent|Wedding tent in the street|gathering|0 0 .2 .2 .1 2.2|warm poor|closed|none|-|Closed for a wedding.
marquee across the street|1|all|=34|marquee c 15 >;chairrows c 25;partylights c 5;personpair c+1 4;person c-1 7;cauldron c+1.5 30 ?.7;balloonarch c 1 ?.6
@filming|Film shoot|gathering|0 .06 .1 0 .25 .2||closed|none|-|Closed for filming.
camera and lights|1|all|=44|filmcamera c 14;carsaloon c 24 >;lighttower c-1.6 9;lighttower c+1.6 33;personpair c 19.4;personwork c+1.2 12;chairrows v+1 6 ?.4;lorry c 39 >
# ---- slow and special traffic
@wideload|Extra-wide load|convoy|.9 .8 .05 0 .06 0||2-15|none|-|Wait behind it until the escort waves you past.
with escort cars|1|-|=60|escortcar 1 0 >;wideload 1-.4 24 >;escortcar 1 46 >
@farmtraffic|Tractor on the road|convoy|0 4 7 6 0 .4|farm|1-5|none|-|Slow vehicle: overtake only where you can see far ahead.
tractor and trailer|3|-|=16|tractor 1 10 >;haytrailer 1 3.6 >
combine harvester|1|-|=20|combine 1-.5 10 >;cars 1 0 x1-3
@armyconvoy|Army convoy|convoy|.25 .35 .1 .1 0 0||2-10|none|-|Do not drive between its vehicles.
lorries in a row|1|-|=70|jeep h 62 >;armytruck h 48 >;armytruck h 34 >;armytruck h 20 >;jeep h 6 >;soldier v 41;soldier v 27
@funeral|Funeral procession|convoy|0 .05 .15 .1 .3 .15||2-8|none|-|Do not overtake.
on foot|1|-|=30|carestate 1 24 >;person 1 17 ^;personpair 1 14 ^;personpair 1-.4 11 ^;person 1+.5 8 ^;personpair 1 5 ^
# ---- there for good
@messagesign|Message sign|fixed|34 3 0 0 0 0|rich|0|none|-|Shows jams, works and speed limits ahead.
over the road|1|-|=2|messageboard e-3.4 0
@speedcam|Speed camera|fixed|10 16 3 0 24 1||0|none|-|It takes a picture of whoever is too fast.
fixed camera|1|-|=2|speedcamera v-.3 0
@bumps|Speed bumps|fixed|0 0 2 0 5 70||0|none|-|Slow to walking pace.
bump across the street|3|-|=2|row speedbump 0
three in a row|1|-|=16|row speedbump 0;row speedbump 7;row speedbump 14
@speedsignal|Your-speed display|fixed|0 1 2.5 0 6 3|rich|0|none|-|Shows how fast you are driving.
display|1|-|=2|speeddisplay v-.3 0
`;

// ---------------------------------------------------------------- the table, read
export const CLASSES = ['motorway', 'highway', 'country road', 'unpaved road', 'main street', 'side street'];
const LONG = [3, 1.5, 1, 1, 0.9, 0.75];
const ALONG = /^(lorry|artic|tipper|minibus|ambulance|fireengine|policecar|car|crashtruck|coach|towtruck|snowplough|sweeper|jersey|crashbarrier|plasticblock)/;
const LANE = /^(o?)(\d|i|c|h|e|v)([+-][\d.]+)?$/, SPOT = /^(-?[\d.]+)(%?)$/;
function item(q, where) {
  const t = q.trim().split(/\s+/), o = { row: t[0] === 'row', p: 1, n0: 1, n1: 1, turn: null }; if (o.row) t.shift();
  o.key = t.shift(); if (!o.row) { const m = LANE.exec(t.shift()); if (!m) throw new Error(`road events: ${where}: lane in "${q}"`); o.opp = !!m[1]; o.at = m[2]; o.off = +(m[3] || 0); } else { o.opp = false; o.at = 'c'; o.off = 0; }
  const m = SPOT.exec(t.shift()); if (!m) throw new Error(`road events: ${where}: place in "${q}"`); o.s = m[2] ? 0 : +m[1]; o.f = m[2] ? +m[1] / 100 : 0;
  for (const w of t) if (w[0] === '?') o.p = +w.slice(1); else if (w[0] === 'x') { const [a, b] = w.slice(1).split('-').map(Number); o.n0 = a; o.n1 = b === undefined ? a : b; }
    else if (w === '>') o.turn = 0; else if (w === '<') o.turn = 180; else if (w === 'v') o.turn = 90; else if (w === '^') o.turn = -90; else if (w[0] === '/') o.turn = +w.slice(1); else throw new Error(`road events: ${where}: "${w}"`);
  if (o.turn === null) o.turn = ALONG.test(o.key) ? 0 : 90;
  return o;
}
export const ROAD_EVENTS = [];
for (const line of TABLE.trim().split('\n')) {
  if (line[0] === '#') continue;
  if (line[0] === '@') { const [key, label, group, rates, needs, delay, dev, sign, info] = line.slice(1).split('|'); ROAD_EVENTS.push({ key, label, group, rates: rates.split(' ').map(Number), needs: needs ? needs.split(' ') : [], delay, dev, sign, info, variants: [], weight: 0 }); continue; }
  const E = ROAD_EVENTS[ROAD_EVENTS.length - 1], [name, w, closes, len, items] = line.split('|'), [a, b] = len.replace('=', '').split('-').map(Number);
  E.variants.push({ name, w: +w, closes, fixed: len[0] === '=', len: [a, b === undefined ? a : b], items: items.split(';').map(q => item(q, E.key)) }); E.weight += +w;
}
export const ROAD_EVENT = Object.fromEntries(ROAD_EVENTS.map(e => [e.key, e]));

// how rare something is, from its number per 1,000 km on the roads it belongs to
export const RARITY = [[20, 'common'], [5, 'uncommon'], [1, 'rare'], [0.2, 'very rare'], [0, 'once in a lifetime']];
// places that are rare themselves (a river beside the road, a steep slope) make their events rarer than their rate
const SELDOM = { river: 0.05, steep: 0.12, remote: 0.05, forest: 0.4, desert: 0.3, strict: 0.3 };
export const rarity = (e, v) => { const r = Math.max(...e.rates) * e.needs.reduce((t, w) => t * (SELDOM[w] || 1), 1) * (v ? v.w / e.weight : 1); return RARITY.find(q => r >= q[0])[1]; };

// ---------------------------------------------------------------- the road as an event sees it
// Everything is measured from the middle of the road, + towards the side the event is on, whose traffic drives in the direction of s:
// { cls: 0–5, near, opp: lanes [[middle, width]] from the outside in, mid: where the two directions meet, edge, oppEdge: the outer edge of the lanes,
//   end, oppEnd: the edge of the paved road, divided, town, pave: width of the pavement }
export function countryLanes(sec, cls) {
  const lw = sec.lane, three = sec.n[0] !== sec.n[1], n = three ? 1 : sec.n[0], e = sec.med / 2 + sec.ish + (three ? 1.5 : n) * lw, near = Array.from({ length: n }, (_, k) => [e - (k + 0.5) * lw, lw]);
  return { cls, near, opp: near.map(([x, w]) => [-x, w]), mid: 0, edge: e, oppEdge: -e, end: sec.hw, oppEnd: -sec.hw, divided: sec.med > 0, town: false, pave: 0 };
}
export function streetLanes(sec, side, main) {
  const other = side === sec.A ? sec.B : sec.A, half = (H, sg) => { let d = 0, e = null; const L = []; for (const b of H) { if (b.t === 'lane' || b.t === 'bus') { if (e === null) e = sec.car - d; L.push([(sec.car - d - b.w / 2) * sg, b.w]); } d += b.w; } return [L, (e === null ? sec.car - d : e) * sg, d]; };
  const [near, edge, d] = half(side, 1), [opp, oppEdge] = half(other, -1);
  return { cls: main ? 4 : 5, near, opp, mid: sec.car - d - sec.med / 2, edge, oppEdge, end: sec.car, oppEnd: -sec.car, divided: sec.centre === 'median', town: true, pave: sec.pave };
}
// how long the variant is on this road; r = 0–1
export const eventLength = (v, cls, r) => (v.len[0] + (v.len[1] - v.len[0]) * r) * (v.fixed ? 1 : LONG[cls]);

// m of slanted line of cones to close w metres of road (MUTCD: w v² / 155 up to 60 km/h, w v / 1.6 above), kept shorter than that on fast roads
const SPEED = [110, 80, 60, 30, 50, 30], TAPER = [110, 60, 30, 15, 24, 8], GAP = [10, 8, 5, 5, 3, 2], WARN = [[200, 100], [120, 60], [70, 35], [30], [22], [10]];
const taper = (cls, w) => { const v = SPEED[cls]; return Math.max(4, Math.min(TAPER[cls], v <= 60 ? w * v * v / 155 : w * v / 1.6)); };
const NO_ROOM = /^(messageboard|tollgantry|racearch|marquee|partylights|manhole|floodwater|balloonarch|tollbooth|boomgate|rampgate|snowdrift|sanddrift|mudslide)$/;      // stands over other things, or they stand in it
const QUEUE = ['carhatch', 'carsaloon', 'carestate', 'carsuv', 'carcity', 'carpickup', 'carvan', 'lorry', 'motorbike'];

// The things of a variant on road S, W m long: { props: [[item, s, x, turn in radians]], s0, s1: how much road it needs, free: width left for traffic (m), 0 if closed,
// lanes: lanes closed, turns: do both directions take turns? }, or null where it does not fit. items = PROPS, R = random numbers
export function layEvent(E, V, S, W, R, items) {
  const { near, opp, cls } = S, out = [], boxes = []; if (!near.length) return null;
  const sh = S.end - S.edge, osh = S.edge && Math.abs(S.oppEnd) - Math.abs(S.oppEdge);
  const X = (o, y) => {      // the place across the road that a lane name means
    const sg = o.opp ? -1 : 1, L = o.opp ? opp : near, e = o.opp ? S.oppEdge : S.edge, end = o.opp ? S.oppEnd : S.end; if (o.opp && !L.length) return null;
    const at = o.at === 'i' ? L[L.length - 1][0] : o.at === 'c' ? (S.divided ? (near[0][0] + near[near.length - 1][0]) / 2 : (S.edge + S.oppEdge) / 2) : o.at === 'e' ? e : o.at === 'v' ? end + sg * (S.town ? Math.min(1, S.pave * 0.5) : 0.9)
      : o.at === 'h' ? (Math.abs(end - e) >= 1.5 ? (end + e) / 2 : end - sg * Math.min(0.2, Math.abs(end - e))) : L[Math.min(L.length, +o.at) - 1][0];
    return at + sg * (o.off || 0) + (y || 0);
  };
  const clash = (it, s, x, a) => {      // two boxes that stand askew
    const c = Math.cos(a), n = Math.sin(a), rx = it.rx * 0.96, rz = it.rz * 0.96;
    for (const b of boxes) {
      const ds = b[0] - s, dx = b[1] - x; if (Math.hypot(ds, dx) > Math.hypot(rx, rz) + Math.hypot(b[4], b[5])) continue;
      const axes = [[c, n, rx, rz, 0], [-n, c, rz, rx, 0], [b[2], b[3], b[4], b[5], 1], [-b[3], b[2], b[5], b[4], 1]];
      if (!axes.some(([ux, uy, r0, r1, k]) => { const [p, q, h0, h1] = k ? [c, n, rx, rz] : [b[2], b[3], b[4], b[5]]; return Math.abs(ds * ux + dx * uy) > r0 + h0 * Math.abs(p * ux + q * uy) + h1 * Math.abs(-q * ux + p * uy); })) return true;
    }
    return false;
  };
  // loose = +1 / -1: it may step aside, along the road or outwards on that side
  const put = (key, s, x, turn, must, loose) => {
    const it = items[key]; if (!it) throw new Error(`road events: no prop "${key}"`);
    const flat = it.h < 0.2 || NO_ROOM.test(key);
    if (!flat && !must && clash(it, s, x, turn)) {
      const small = it.rx * it.rz < 0.9, q = loose && [[1.5, 0], [-1.5, 0], [0, 0.8], [3, 0], [-3, 0], [1.5, 0.8], [-1.5, 0.8], [0, 1.6], [4.5, 0], [-4.5, 0], [6, 0.8], [7.5, 0], [-6, 0]].find(([a, b]) => (small || !b) && !clash(it, s + a, x + b * loose, turn)); if (!q) return false;
      s += q[0]; x += q[1] * loose;
    }
    if (!flat) boxes.push([s, x, Math.cos(turn), Math.sin(turn), it.rx, it.rz]); out.push([it, s, x, turn]); return true;
  };
  // which lanes are closed, and what is left
  let close = V.closes, ctl = ''; if (/^\d[sfp]$/.test(close)) { ctl = close[1]; close = close[0]; }
  let from = null, to = null, lanes = 0, turns = false, free;      // closed: from x = to (inside) out to from
  const width = L => L.reduce((t, l) => t + l[1], 0);
  if (close === 'sh') { if (sh < 1.8) { if (S.town) return null; } else { from = S.end; to = S.edge + 0.1; } }
  else if (close === 'in') { if (near.length < 2) return null; lanes = 1; const l = near[near.length - 1]; to = l[0] + l[1] / 2 - 0.2; from = l[0] - l[1] / 2; }
  else if (/\d/.test(close)) {
    lanes = Math.min(+close, Math.max(1, near.length - 1)); const l = near[lanes - 1]; to = l[0] - l[1] / 2 + 0.25; from = S.end;
    if (near.length === 1) { if (!opp.length || S.divided) return null; turns = true; }
  } else if (close === 'all') lanes = near.length + opp.length;
  free = close === 'all' ? 0 : turns ? to - 0.2 - (osh >= 1.5 && S.town ? S.oppEdge : S.oppEnd) : width(near) - (lanes ? near.slice(close === 'in' ? -lanes : 0, close === 'in' ? undefined : lanes).reduce((t, l) => t + l[1], 0) : 0);
  if (close !== 'all' && free < 2.5) return null;
  const jam = [];
  for (const o of V.items) {
    if (R() > o.p) continue; const s = o.s + o.f * W;
    if (o.row) { const it = items[o.key], w = it.rx * 2 + 0.15, a = S.divided ? near[near.length - 1][0] - near[near.length - 1][1] / 2 : S.oppEdge, n = Math.max(1, Math.round((S.edge - a) / w)); for (let k = 0; k < n; k++) put(o.key, s, a + (S.edge - a) * (k + 0.5) / n, Math.PI / 2); continue; }
    if (o.key === 'cars') { jam.push([o, s]); continue; }
    const x = X(o); if (x === null) continue;
    put(o.key, s, x, (o.turn + (o.opp ? 180 : 0)) * Math.PI / 180, false, x < S.mid ? -1 : 1);
  }
  let s0 = 0, s1 = W; const fast = cls <= 1, b = fast ? 8 : S.town ? 2 : 4, gap = GAP[cls], dev = E.dev === 'none' ? null : E.dev, DEV = { cone: 'cone', drum: 'drumtraffic', jersey: 'jersey', plastic: 'plasticblock', oilbarrel: 'oilbarrel' }, solid = /^(jersey|plastic)$/.test(dev || '');
  const V2 = Math.PI / 2;
  if (close === 'all') {
    const a = S.divided ? near[near.length - 1][0] - near[near.length - 1][1] / 2 : S.oppEnd, n = Math.max(1, Math.round((S.end - a) / 2.7));      // of a divided road only one carriageway
    for (const [s, t] of [[-5, V2], ...(S.divided ? [] : [[W + 5, -V2]])]) for (let k = 0; k < n; k++) put('roadclosed', s, a + (S.end - a) * (k + 0.5) / n, t, true);
    if (E.group === 'works' || E.group === 'gathering') { put('diversionsign', -9, S.end - 0.7, V2); if (!S.divided) put('diversionsign', W + 9, S.oppEnd + 0.7, -V2); }
    s0 = -10; s1 = W + 10;
  } else if (from !== null && (dev || E.group !== 'works')) {
    const w = Math.abs(from - to), T = turns ? Math.min(taper(cls, w), fast ? 24 : 12) : taper(cls, w), Te = Math.min(T, fast ? 20 : S.town ? 3 : 8), mark = DEV[dev] || 'cone', small = solid ? 'cone' : mark, n = Math.max(3, Math.ceil(T / gap));
    for (let k = 0; k <= n; k++) { const f = k / n; put(small, -b - T * (1 - f), from + (to - from) * f, V2); }
    const step = solid ? items[mark].rx * 2 + (S.town ? 0.4 : 1) : gap, m = Math.max(1, Math.round((W + b) / step)); for (let k = 1; k <= m; k++) put(mark, -b + (W + b) * k / m, to, solid ? 0 : V2);
    for (let k = 1; k <= 3; k++) put(small, W + Te * k / 3, to + (from - to) * k / 3, V2);
    s0 = -b - T; s1 = W + Te;
    if (lanes && fast && near.length > 1) put('arrowboard', -b + 2.5, (from + to) / 2, V2);
    if (turns) {      // one direction at a time
      const kind = ctl === 's' ? 'tempsignal' : ctl === 'f' ? (E.group === 'works' ? 'stopgo' : 'officer') : null, a = s0 - 3, z = s1 + 3;
      if (kind) { put(kind, a, S.end + (S.town ? 0.5 : -0.3), V2); put(kind, z, S.oppEnd - (S.town ? 0.5 : -0.3), -V2); }
      const q = kind ? 3 : 1; jam.push([{ at: '1', off: 0, opp: false, n0: 0, n1: q }, a - 2], [{ at: '1', off: 0, opp: true, n0: 0, n1: q }, z + 2]); s0 = a; s1 = z;
    }
  }
  // the warning signs before it, for both directions where they share the road
  if (E.sign !== '-') for (const d of WARN[cls]) { const x = S.town ? 0.4 : 0.8; put(E.sign, s0 - d, S.end + x, V2); if (!S.divided && opp.length) put(E.sign, s1 + d, S.oppEnd - x, -V2); }
  // cars that wait, one behind the other
  for (const [o, s] of jam) { const x = X(o), n = o.n0 + Math.floor(R() * (o.n1 - o.n0 + 1)), sg = o.opp ? 1 : -1; let p = s; if (x === null) continue; for (let k = 0; k < n; k++) { const key = QUEUE[Math.floor(R() * R() * QUEUE.length)], it = items[key]; p += sg * (it.rx + 0.8); put(key, p, x, o.opp ? Math.PI : 0); p += sg * (it.rx + 0.7); } }
  for (const [it, s, , a] of out) { const r = Math.abs(Math.cos(a)) * it.rx + Math.abs(Math.sin(a)) * it.rz; s0 = Math.min(s0, s - r); s1 = Math.max(s1, s + r); }
  return { props: out, s0, s1, free, lanes, turns, closed: close === 'all' };
}

// ---------------------------------------------------------------- a toll plaza on a motorway: islands with booths across a widened road
export const TOLL_PITCH = 5.1;      // lane 3.2 + island 1.9 m (IRC:SP:84)
export const plazaLanes = sec => Math.max(3, Math.min(8, sec.n[0] + 2));
export const plazaHalf = sec => Math.max(1.5, sec.med / 2) + plazaLanes(sec) * TOLL_PITCH + 1.6;
export function layPlaza(sec, R, items) {
  const out = [], n = plazaLanes(sec), m = Math.max(1.5, sec.med / 2);
  for (const sg of [1, -1]) for (let k = 0; k < n; k++) {
    const x = m + (k + 1) * TOLL_PITCH - 0.95, lane = x - 0.95 - 1.6, a = sg > 0 ? 0 : Math.PI, tag = k < 2 ? 1 : 0; out.push([items.tollbooth, 0, sg * x, a, tag]);
    const q = tag ? 0 : Math.floor(R() * 4); let s = -4; for (let c = 0; c < q; c++) { const it = items[QUEUE[Math.floor(R() * R() * 8)]]; s -= it.rx + 0.8; out.push([it, sg * s, sg * lane, a]); s -= it.rx + 0.9; }
    if (k % 2 === 0) out.push([items.cone, sg * -9, sg * x, 0], [items.cone, sg * -12, sg * x, 0]);
  }
  return out;
}
export const describeEvent = (E, V, L) => [['What', V.name], ['Road', L.closed ? 'closed' : L.turns ? 'one lane left, both directions take turns' : L.lanes ? `${L.lanes} lane${L.lanes > 1 ? 's' : ''} closed, ${L.free.toFixed(1)} m left` : V.closes === 'sh' ? 'shoulder or parking lane closed' : 'open'],
  ['For drivers', E.info], ...(E.delay && E.delay !== '0' && E.delay !== 'closed' ? [['Time lost', `${E.delay} minutes`]] : []), ['How often', rarity(E, V)]];
