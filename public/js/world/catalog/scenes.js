// Scenes: which props (props.js) belong together, and in which kind of place. Pure data.
// A line:  key|weight|climate|m² per round|items
//   weight    how common the scene is among the others of its list; every country and city tilts it to its own taste
//   climate   words that must hold: hot (T > .55), warm (> .38), cool (< .5), cold (< .22), dry, wet, rich, poor; empty = anywhere
//   m²        the scene is dealt out once per that much free ground
//   items     "key chance [xN]", tried N times a round

const T = s => s.trim().split('\n').filter(l => l && l[0] !== '#').map(l => {
  const [key, w, clim, per, items] = l.split('|')
  return { key, w: +w, clim: clim ? clim.split(' ') : [], per: +per, items: items.split(';').map(q => { const f = q.trim().split(' '); return [f[0], +f[1], f[2] ? +f[2].slice(1) : 1]; }) }
})

export const SCENES = {
  // ---------------------------------------------------------------- homes: in front of the house
  front: T(`
lawn|2||45|bush .5 x2;treeround .22;flowerbed .35;letterbox .4;gnome .12;birdbath .1;bin .4;potflower .4;grasstuft .4 x2
cottage|1.4|cool|22|flowerbed .7 x2;hydrangea .5;lavender .4;rosearch .2;bushflower .6 x2;wateringcan .25;birdfeeder .2;potflower .5;letterbox .3;barrowplanter .12;benchlog .12
formal|.8|rich|35|topiaryball .6 x2;topiarycone .5 x2;hedgeblock .4;urn .3;flowerbedround .3;sundial .12;lanternstone .06;potcitrus .2
gravelgarden|.9||35|grassclump .7 x3;rocks .5;rock .35;lavender .3;agave .15;bollardball .12;sculptsphere .1;bin .3
parkedup|1.3||38|carhatch .3;carsaloon .25;carsuv .2;carestate .15;moped .15;motorbike .1;carcovered .07;bin .6;caravan .05;boatrailer .04;potrow .2
busyporch|1||20|bin .6;bins3 .25;bike .4;potrow .4;boots .3;scooterkid .2;trike .15;dogbowl .15;gasbottles .15;plantertrough .3;milkchurns .04
frontyard_hot|1.6|hot|24|potrow .6;bougainvillea .4;pottulsi .3;moped .45;plasticset .3;watertank .3;treepalm .15;charpoy .15;bananaclump .15;handpump .08;spirithouse .12
desertfront|1.3|hot dry|30|agave .5 x2;saguaro .25;barrelcactus .4;pricklypear .35;rocks .5;potcactus .5;urn .15;treeolive .2;carpickup .15
edible|.7||26|raisedbed .4;planterbox .5;treefruit .3;tomatoes .25;compostplastic .15;insecthotel .12;waterbutt .3;beanpoles .2
zenfront|.5|rich|28|lanternstone .35;treemaple .4;bamboo .25;rocks .5;fern .5;bamboospout .15;topiaryspiral .25;bollardstone .15
work|.5||30|carport .15;carvan .4;ladder .25;toolbox .2;bricks .3;mixer .15;trailer .2;sawhorse .2;pallets .2;bin .5;sandheap .12
`),
  // ---------------------------------------------------------------- homes: behind the house
  back: T(`
family|2||70|trampoline .35;swings .35;slide .3;sandpit .3;toyballs .5;playhouse .2;goalmini .3;trike .25;shed .4;bush .5 x2;diningset .3;poolround .15;treeround .2;treehouse .06;trampsmall .1
terrace|1.6||55|patio .6;pot .4;mower .15;diningset .4;bbqgas .35;bbqkettle .25;sofaset .25;lounger .3 x2;cafeset .2;patioheater .15;potrow .4;planterbox .4;hosereel .2;bushflower .4 x2;treeround .15
deck|.9|cool|60|decking .7;hottub .2;firepit .3;adirondack .4 x2;woodpile .4;bbqkettle .3;bush .5 x2;treebirch .25;sauna .08
veg|1.3||50|raisedbed .6 x2;vegrows .5;beanpoles .4;tomatoes .4;greenhouse .22;coldframe .25;compost .4;compostplastic .2;waterbutt .4;barrow .3;toolrack .3;treefruit .3;scarecrow .1;pumpkins .15;shed .3
pool|.8|warm rich|150|poolrect .85;lounger .7 x3;cafeset .4;sofaset .3;treepalm .3;hedgeblock .4 x2;kitchenisland .3;pergola .2;potcitrus .3
framepool|.5||90|poolframe .7;deckchair .5 x2;rotarydryer .4;shed .4;toyballs .5;grasstuft .6 x3;bbqkettle .3
workshop|.8||55|shed .5;shedtin .3;timberstack .15;sawhorse .4;toolbox .35;carwreck .12;tarpstack .3;tyres .25;drums .2;ladder .2;trailer .2;canoe .1;bike .3;chopblock .2
animals|.9||50|coop .5;hens .7;hutch .3;doghouse .35;dog .3;cat .2;dogbowl .4;goats .12;beehives .12;dovecote .06;feedtrough .15;compost .3;treefruit .3
laundry|1||45|rotarydryer .4;clothesline .45;airerstand .3;grasstuft .6 x3;bin .3;bush .5;gasbottles .2;potflower .4;bike .3
orchard|.8||45|treefruit .8 x2;wildflowers .5 x2;beehives .15;ladder .15;hammock .15;grasstuft .6 x3;compost .2;benchlog .2
nature|.8||35|pond .3;wildflowers .7 x3;insecthotel .2;birdfeeder .3;logfallen .2;stump .3;fern .4 x2;treebirch .3;bushflower .4;benchlog .2;reeds .2
zen|.45|rich|50|zengravel .5;koipond .3;lanternstone .4;treemaple .5;bamboo .4;rocks .5;teahouse .1;bamboospout .25;fern .4;torii .04
courtyard|1.5|warm dry|40|fountain .25;potcitrus .6 x2;divan .4;shisha .3;treeolive .3;pergolavine .25;potrow .5;pot .5;potcactus .3;bougainvillea .4;tandoor .15;wallfountain .15;rugs .08;treepalm .15
tropical|1.5|hot wet|40|bananaclump .5;treepalm .35;hammock .3;watertank .3;treeplumeria .3;plasticset .4;spirithouse .15;charpoy .2;handpump .12;clothesline .3;hens .3;bougainvillea .3;watertanktower .12;tandoor .1;picklejars .15
rooftopish|.8|hot|35|watertank .4;satdish .4;clothesline .5;acunit .5;plasticset .3;generator .15;potrow .4;solarrack .2;moped .2;gasbottles .3
hobbyist|.6||60|summerhouse .3;gazebo .2;smoker .2;pizzaoven .25;bbqbrick .25;benchswing .3;firepit .3;parterre .1;rosearch .2;statuebust .06;sundial .15;rockery .3;birdbath .2;treeblossom .3
overgrown|.7||22|weeds .7 x3;bush .6 x2;grasstuft .7 x3;bathplanter .1;sofaold .06;fridgeold .06;tyres .1;treedead .06;rubble .1;boatrailer .04;outhouse .05
woodland|.8|cool|40|treeoak .2;treepine .25;treespruce .3;fern .6 x2;woodpile .4;chopblock .25;campfire .25;hammock .15;stump .25;mushrooms .2;bushpair .4;treehouse .08
party|.3||90|bouncycastle .4;canopytent .5;picnic .5;toyballs .6;plasticset .5 x2;bbqgas .5
yurty|.2|cool|90|yurt .4;firepit .5;deckchair .5 x2;wildflowers .6 x2;prayerflags .3;treebirch .3
`),
  side: T(`
sidepassage|1||14|bin .5;waterbutt .2;acunit .2;heatpump .1;hosereel .1;ladder .1;woodpile .12;bike .25;gasbottles .15;toolrack .12;shedlean .2;bikestore .2;standpipe .15;oiltank .05;gastank .04;dustbin .12;fern .2
`),
  // ---------------------------------------------------------------- flats
  aptfront: T(`
greenfront|1||30|bush .6 x2;bikehoops .3;bench .25;planterstreet .3;binstore .25;flowerbed .3;treeround .25;noticeboard .12;plantertub .3
bikefront|1||22|bikerack .5;moped .5 x2;bins3 .5;potrow .4;plantertrough .4;scooterpod .15
`),
  aptback: T(`
playcourt|1.2||80|swings .3;slidetube .2;springrider .5 x2;climbframe .25;roundabout .2;sandpit .35;bench .6 x2;litterbin .4;hopscotch .3;treeround .4;bikehoops .3
greencourt|1.3||60|treeround .5;treeblossom .3;bush .6 x3;bench .5;flowerbedround .3;planterbox .4 x2;picnic .35;birdfeeder .1;bikeshelter .2;chesstable .2
servicecourt|1||50|binstore .5;bins3 .5;dumpster .3;clothesline .4;bikeshelter .3;carhatch .3;carsaloon .3;acunit .4;clothesbank .1;recyclebank .15;moped .3
communal|1||60|raisedbed .6 x3;compost .4;greenhouse .15;barrow .3;bench .4;tabletennis .35;bbqbrick .2;treefruit .4;waterbutt .3;insecthotel .2;scarecrow .1;beehives .1
parkingcourt|1||45|carhatch .5;carsaloon .5;carestate .3;carsuv .3;carvan .15;motorbike .2;evcharger .15;treestaked .3;bush .4 x2;carcovered .08
bazaarcourt|.9|hot|40|plasticset .5;moped .6 x2;watertank .4;clothesline .5;charpoy .3;autorick .2;treepalm .3;tandoor .1;sacks .2;generator .2;hens .2
sportcourt|.7||90|hoop .4;goalmini .5;tabletennis .5;gymbars .4;gymbench .4;gymstepper .3;bench .5;litterbin .4;treecolumn .5;skaterail .15
`),
  // ---------------------------------------------------------------- shops, offices, hotels, industry
  shopfront: T(`
terrasse|1.3||18|cafeset .6 x2;bistro .4;aboard .5;plantertub .4;plantertrough .4;patioheater .15;bike .2
display|1.2||16|crates .6;cratesplastic .3;flowerbuckets .3;aboard .5;clothesrail .25;bookcart .2;potstack .15;icechest .2;vending .25;baskets .2;sacks .15;atm .15
bazaar|1.2|warm|14|sacks .5;crates .5;rugs .35;baskets .4;potstack .4;moped .5;plasticset .4;pushcart .3;shoeshine .1;barrel .2;clothesrail .3
`),
  service: T(`
yard|1||32|dumpster .5;pallets .4;cratesplastic .4;crates .2;kegs .25;acunit .5;rubbishbags .4;carvan .25;bike .2;gasbottles .2;palletload .2;oiltank .08;generator .1;cat .1;bins3 .3;moped .15
loading|.7||60|lorry .2;carvan .4;palletload .5 x2;pallets .5;dumpster .5;bales .25;forklift .1;luggage .15;cablereel .1
`),
  officefront: T(`
plazalet|1||45|planterstreet .5 x2;benchstone .5;bikehoops .4;treestaked .4;sculptcube .08;sculptspire .06;litterbin .4;plantertub .4;evcharger .15;infototem .15;flagpole .12;bollard .4 x2
lawnwork|1||60|treecolumn .5 x2;picnic .3;hedgeblock .5 x2;benchcurved .3;flowerbedround .2;signmonument .2;smokeshelter .15;bikeshelter .2;sculptring .1;flagtriple .08;grassclump .6 x3;reflectpool .05
`),
  hotel: T(`
hotelgarden|1||70|lounger .5 x3;cafeset .5 x2;treepalm .3;treeround .3;planterstreet .3;urn .2;fountain .1;flagtriple .1;luggage .15;minibus .1;cartaxi .2;pergolavine .15;parterre .1;benchcurved .3;golfcart .06
`),
  works: T(`
storageyard|1.4||75|pallets .5 x2;palletload .5 x2;container .3;containerstack .12;ibc .4;drums .4;drumpallet .3;forklift .2;cablereel .25;pipes .25;bin .2;carvan .15;lighttower .05;gritbin .1
builders|1||80|bricks .4 x2;timberstack .4;pipesconc .3;steelbeams .3;rebar .25;sandheap .35;gravelheap .35;digger .12;minidigger .12;tipper .12;portacabin .15;skip .3;mixer .15;scaffold .1;cone .3 x2;roller .06
process|1||85|silotank .35;tankhoriz .3;pipework .4;ibc .4;gascylinders .3;transformer .15;drums .4;conveyor .12;generator .2;weatherkit .03;firstaid .15;lighttower .08
transport|1||110|artic .4;lorry .4;container .3;weighbridge .1;pallets .4;tyres .3;portacabin .2;forklift .2;oiltank .2;carvan .3;minibus .1;cone .3
scrapyard|.6||55|scrap .4;carwreck .5;tyres .5;rolloff .35;skip .4;bales .3;digger .1;drums .4;fridgeold .3;pallets .3;weeds .4 x2;dog .1
staffside|.8||50|picnic .3;smokeshelter .25;bikeshelter .25;carhatch .4;carsaloon .4;carpickup .3;treecolumn .4;bush .5 x2;hedgeblock .3;signmonument .12;flagtriple .08;evcharger .15
`),
  // ---------------------------------------------------------------- empty plots
  vacant: T(`
weedy|2||28|weeds .7 x3;bush .6 x2;grasstuft .6 x3;rubble .25;rocks .2;treebirch .2;puddle .2;trolleylost .05;tyres .06;forsale .05;stump .1
flytip|.8||35|sofaold .25;fridgeold .2;tyres .4;rubbishbags .4;rubble .5;carwreck .12;trolleylost .15;weeds .6 x3;tarpstack .15;pallets .25;campfire .06;cat .1
site|.9||80|digger .22;minidigger .2;portacabin .25;skip .35;bricks .5;sandheap .4;gravelheap .3;scaffold .2;mixer .3;rebar .3;timberstack .3;portaloo .3;cone .4 x3;lighttower .1;pipesconc .25;billboard .08
pocketpark|1||45|bench .6;treeround .5;flowerbedround .3;bush .5 x2;litterbin .4;springrider .2;picnic .3;chesstable .15;drinkfountain .1;statuebust .06
community|.9||40|raisedbed .7 x2;beanpoles .4;compost .4;waterbutt .3;barrow .3;scarecrow .2;shed .25;treefruit .4;tyreplanter .4;bathplanter .15;insecthotel .2;polytunnel .1
stand|.8||48|carhatch .5;carsaloon .5;carsuv .3;carpickup .25;moped .3;ticketmachine .15;billboard .12;weeds .4 x2;carvan .2;parkingsign .15
streetfood|.6||60|foodtruck .4;plasticset .6 x2;picnic .4;canopytent .3;bins3 .3;pushcart .4;patioheater .15;generator .2;aboard .4
kickabout|.6||110|goal .5;goalmini .4;hoop .3;skateramp .25;skaterail .25;weeds .4 x3;tyres .15;benchlog .4;toyballs .4
`),
  // ---------------------------------------------------------------- parks and squares: a patchwork of these
  park: T(`
playground|1.2||110|swings .5;slide .35;slidetube .3;seesaw .4;roundabout .3;climbframe .35;climbnet .22;playfort .25;springrider .5 x2;sandpit .35;balancebeam .3;stumps .35;ropebridge .15;bench .6 x2;litterbin .5;trampsmall .1
picnic|1.3||80|picnic .6 x2;picnicround .3;bbqbrick .15;litterbin .4;treeoak .2;bush .3;drinkfountain .1;toyballs .15;gazebo .1;hammock .08
flowers|1.3||60|flowerbed .4;flowerbedround .5;bushflower .5 x2;hydrangea .3;bench .5;rosearch .2;pergolavine .15;topiaryball .3;birdbath .15;parterre .2;treeblossom .4;lavender .3
quiet|1.2||80|bench .5 x2;benchtree .15;treeoak .2;treewillow .15;pond .2;reeds .2;birdfeeder .15;fern .3;statuebust .15;sculptsphere .1;dogbin .15;sundial .06
fitness|.7||80|gymbars .5;gymstepper .5;gymbench .5;tabletennis .4;hoop .15;petanque .25;benchback .5;drinkfountain .2;litterbin .3;goalmini .3
skate|.35||110|skateramp .6;skaterail .7;benchback .5;litterbin .5;scooterkid .3
culture|.6||120|statuefigure .3;sculptring .25;sculptcube .25;sculptspire .25;infomap .3;bench2sided .4;planterstreet .4;telescope .06;photoboard .08;totempole .05;cannon .06
wild|1.1||45|wildflowers .6 x3;bushpair .5;grasstuft .6 x2;logfallen .2;stump .2;treebirch .3;treepine .15;insecthotel .1;trailsign .1;mushrooms .2;rocks .2
refresh|.5||110|kiosk .35;kioskicecream .4;cafeset .6 x3;litterbin .5;toilet .2;recyclebank .15;popcorn .15;bikehoops .4;noticeboard .3;patioheater .1
eastern|.35|rich|80|lanternstone .5;torii .15;koipond .4;zengravel .3;treemaple .6;bamboo .5;teahouse .12;buddha .12;prayerflags .15
palmgarden|1|hot|60|treepalm .6 x2;bananaclump .3;treeplumeria .4;bench .5;agave .4;fountain .12;potcitrus .2;flowerbedround .3
sunnyday|.9||85|picnicblanket .5;personsit .5 x2;personpair .4;personchild .4;person .3;kite .06;dog .2;bench .5;litterbin .25;bush .5;flowerbed .3;treeround .4;bike .2;personguitar .08
`),
  plaza: T(`
cafes|1.4||55|cafeset .7 x4;plantertub .5;aboard .3;patioheater .2;litterbin .3;bistro .4 x2
seating|1.4||70|bench2sided .5;benchstone .5;planterstreet .5 x2;treeplane .5;litterbin .5;drinkfountain .15;benchtree .15
stalls|1.1||60|marketstall .5 x2;pushcart .4;kioskflower .3;foodtruck .15;canopytent .2;bookcart .2;crates .3;popcorn .1
games|.8||70|chesstable .6 x2;tabletennis .3;petanque .2;fountainjet .25;benchback .5;springrider .2;toyballs .1
civicart|.9||110|sculptcube .25;sculptspire .25;statuefigure .3;infototem .3;adcolumn .3;clockpost .2;infomap .3;telescope .05;buskerspot .3;flagtriple .15;photoboard .1
wheels|.7||70|bikeshare .5;bikehoops .5;escooter .5 x2;bikerack .4;planterstreet .4;evcharger .1;cartaxi .1
heat|1|hot|50|treepalm .5;pushcart .5 x2;shoeshine .2;autorick .3;rickshaw .3;plasticset .5 x2;fountain .15;kioskicecream .3
`),
  parkmid: T(`
mid|1||9999|fountainbig 1
mid2|1||9999|bandstand 1
mid3|1||9999|statuehorse 1
mid4|.8||9999|obelisk 1
mid5|.7||9999|column 1
mid6|.7||9999|gazebo 1
mid7|.7||9999|fountain 1
mid8|.5||9999|sculptring 1
mid9|.4||9999|treeoak 1
mid10|.3||9999|maypole 1
mid11|.5||9999|warmemorial 1
mid12|.5||9999|fountainjet 1
`),
  // ---------------------------------------------------------------- public buildings and special grounds
  school: T(`
schoolyard|1||85|climbframe .25;hopscotch .4;hoop .3;picnic .5 x2;bench .4 x2;bikeshelter .25;scooterpod .25;tabletennis .3;stumps .3;balancebeam .3;goalmini .3;treeround .5;litterbin .4;raisedbed .2;flagpole .12;lectern .06;noticeboard .15;toyballs .3
nurseryyard|.6||60|sandpit .5;springrider .6 x2;playhouse .5;slide .4;trike .6 x2;toyballs .6;balancebeam .3;stumps .4;planterbox .4;canopytent .2;treeround .4
`),
  campus: T(`
campusgreen|1||85|bench .5 x2;picnic .4 x2;bikerack .5;bikehoops .4;treeoak .35;treeround .4;infomap .2;sculptspire .1;noticeboard .3;litterbin .4;hedgeblock .3;statuefigure .1;benchcurved .3;foodtruck .05;beanbags .2;wildflowers .3
`),
  health: T(`
healthgrounds|1||75|bench .5 x2;treeround .4;ambulance .2;wheelchair .25;smokeshelter .2;hedgeblock .4;oxygentank .1;planterstreet .3;litterbin .4;generator .15;bikeshelter .2;bush .5 x2;cartaxi .12;flowerbed .3;infototem .15
`),
  guard: T(`
guarded|1||80|policecar .4;carsuv .3;motorbike .2;guardhut .15;flagpole .2;bollard .5 x3;barrier .4 x2;bikehoops .2;generator .15;hedgeblock .3;doghouse .12;dog .1;litterbin .3;cone .3 x2;satdish .15
`),
  fire: T(`
fireyard|1||110|fireengine .6;hosetower .35;drilltower .22;hydrant .4;carsuv .3;cone .4 x3;carwreck .15;pallets .2;hoop .25;picnic .25;flagpole .3;ambulance .15
`),
  worship: T(`
churchyard|1||60|treeyew .35;graveround .4 x2;gravecross .3;cross .15;bench .4;noticeboard .3;bellframe .1;flowerbed .3;lanternstone .06;birdbath .1;candlerack .1;statuefigure .1;bikehoops .15;hedgeblock .3
templeyard|1|warm|55|incense .4;lanternstone .4;prayerflags .3;buddha .2;spirithouse .2;pottulsi .3;treeplumeria .4;bellframe .25;torii .1;ablution .12;shrinewayside .2;bench .3;well .08;baskets .15
mosquecourt|1|warm dry|60|ablution .35;treepalm .4;treecypress .4;fountain .15;rugs .15;benchstone .4;potcitrus .4;watertank .1;bikehoops .15;bench .3
`),
  civic: T(`
forecourt|1||85|flagtriple .3;bench .5 x2;planterstreet .4 x2;statuebust .2;statuefigure .15;hedgeblock .4 x2;treecolumn .4 x2;flowerbedround .3;infototem .2;litterbin .4;bikehoops .3;reflectpool .08;signmonument .2;cannon .06;topiarycone .3 x2
`),
  culture: T(`
artgarden|1||85|sculptcube .3;sculptring .3;sculptspire .3;sculptsphere .3;bench2sided .4;cafeset .4 x2;infototem .3;adcolumn .2;planterstreet .4;treeblossom .3;bikehoops .3;litterbin .4;photoboard .1;anchor .08;totempole .06;ticketbooth .1
`),
  transit: T(`
stationyard|1||60|bench .5 x2;vending .4;luggage .4;bikeshelter .35;bikeshare .2;cartaxi .4 x2;minibus .15;ticketmachine .3;infomap .3;adpanel .3;litterbin .5;kiosk .2;escooter .3 x2;phonebox .15;clockpost .15;planterstreet .3;barrier .2;cone .2
`),
  utility: T(`
plantyard|1||90|transformer .3;pipework .35;generator .3;cablereel .3;utilbox .5;silotank .2;portacabin .2;carvan .3;drums .3;lighttower .1;gascylinders .2;weatherkit .06;weeds .4 x2;bush .3 x2;gritbin .2;container .15
`),
  sportsground: T(`
clubside|1||95|benchback .6 x2;picnic .4;goalmini .3;flagtriple .15;litterbin .5;golfcart .12;bikerack .4;treeround .4;kioskicecream .1;roller .06;gymbars .2;drinkfountain .2;ticketbooth .1;hedgeblock .3 x2;tabletennis .15
`),
  golf: T(`
links|1||420|golfcart .5;bench .5;flagpole .15;treeoak .6 x2;treepine .5 x2;bushpair .6 x2;litterbin .3;pond .15;stump .15;signmonument .06;grassclump .6 x3
`),
  stadium: T(`
matchday|1||70|ticketbooth .4;turnstile .4;barrier .7 x3;foodtruck .3;kiosk .2;portaloo .3 x2;flagtriple .3;litterbin .6;popcorn .2;adcolumn .2;infomap .2;treecolumn .3;recyclebank .1;bollardball .4 x2;minibus .1
`),
  zoo: T(`
zoopaths|1||120|bench .5 x2;infomap .4;photoboard .4;kioskicecream .3;litterbin .5;bamboo .4;treepalm .3;treeoak .3;rockslab .3;picnic .4;toilet .08;popcorn .15;goats .15;feedtrough .2;bushpair .5;totempole .06;hayrack .15
`),
  fair: T(`
fairground|1||65|popcorn .5;kioskicecream .4;foodtruck .3;ticketbooth .4;photoboard .4;bouncycastle .2;bench .5;litterbin .6;canopytent .3;cafeset .4;flagpole .3;portaloo .2;plantertub .4;statuefigure .04;barrier .3 x2
`),
  botanic: T(`
collections|1||55|flowerbedround .5;treemaple .3;treepalm .2;treecypress .25;bamboo .3;agave .25;saguaro .1;rockery .3;pergolavine .15;rosearch .25;bench .4;infomap .12;fern .4;hydrangea .4;topiaryspiral .25;lavender .4;sundial .06;greenhouse .06;treewillow .1;koipond .08
`),
  allotment: T(`
plots|1||60|vegrows .4;beanpoles .4;scarecrow .2;waterbutt .3;compost .3;barrow .3;greenhouse .12;polytunnel .08;deckchair .3;tomatoes .4;toolrack .1;wateringcan .3;pumpkins .3;coldframe .25;treefruit .2;bathplanter .08
`),
  cemetery: T(`
gravegarden|1||160|bench .4;treeyew .4;treecypress .3;graveangel .25;gravechest .2;mausoleum .12;columbarium .1;litterbin .2;standpipe .15;wateringcan .15;urn .3;flowerbed .2;hedgeblock .3
`),
  market: T(`
marketground|1||45|crates .5 x2;sacks .4;baskets .4;barrel .3;pushcart .4;carvan .15;rugs .15;potstack .25;fishslab .25;flowerbuckets .3;clothesrail .25;cratesplastic .5;kioskicecream .1;rubbishbags .3;hens .1;icechest .2;plasticset .3;bookcart .15
`),
  parking: T(`
carparkedge|1||24|ticketmachine .25;parkingsign .3;evcharger .3;bollard .3;recyclebank .15;clothesbank .12;bush .4;treestaked .4;litterbin .2;heightbar .06
`),
  fuel: T(`
forecourtfuel|1||70|airpump .5;pricetotem .5;icechest .4;gascylinders .4;carsaloon .4;carhatch .3;litterbin .5;gritbin .2;flowerbuckets .3;woodpile .2;carpickup .2;vending .3;lorry .06;cone .3
`),
  // ---------------------------------------------------------------- settlements, farms
  village: T(`
crofter|1||60|vegrows .5;woodpile .5;hens .5;clothesline .4;shed .3;treefruit .4;bush .4 x2;waterbutt .3;barrow .2;chopblock .3;benchlog .3;flowerbed .3;dog .15;beehives .1;outhouse .12;carpickup .15;tractor .05
gardener|1||55|flowerbed .5;raisedbed .5;greenhouse .15;diningset .2;rotarydryer .3;hydrangea .4;carhatch .25;carestate .2;bin .3;treeround .3;birdfeeder .2;swings .15;trampoline .12;potrow .3
compound|1.6|warm|50|charpoy .4;tandoor .3;watertank .3;handpump .15;hens .6;goats .3;potstack .2;sacks .25;clothesline .4;treepalm .25;bananaclump .25;cartold .2;haystack .12;plasticset .3;moped .3;pottulsi .2;donkey .08;well .06
workhorse|.8||70|tractor .15;trailer .3;logs .3;tarpstack .3;drums .25;pallets .25;carwreck .08;doghouse .3;dog .3;shedtin .3;weeds .4 x2;boatrailer .06;generator .1;satdish .2
`),
  farm: T(`
farmyard|1||110|tractor .3;haytrailer .2;baleround .3;balewrapped .3;balestack .2;manure .2;feedtrough .35;hayrack .15;milkchurns .12;hens .5;geese .2;pallets .3;ibc .25;plough .25;harrow .2;drums .3;gastank .15;oiltank .15;logs .2;trough .3;cartold .1;pigs .1;goats .15;dog .2;barrow .3;combine .06;carpickup .2;tyres .25;windpump .04;granary .05;weeds .4 x2
livestock|.9||130|cow .4;sheep .3;horses .2;hayrack .3;trough .4;fieldgate .2;fieldshelter .15;personwork .2;manure .3;baleround .3;irrigator .1;hens .3
`),
  camping: T(`
campsite|1||90|tentcamp .4;campfire .3;picnic .4;clothesline .2;deckchair .4;camper .15;caravan .12;treepine .3;logs .1;benchlog .4;canoe .1;bike .3;litterbin .2;standpipe .15;bbqkettle .25
tentfield|1.4||70|tentdome .7 x2;tenttunnel .3;tentridge .3;campchairs .5;campfire .3;camptable .3;coolbox .5;personchair .3;personsit .3;person .2;personchild .25;bike .3;litterbin .15;backpack .3;clothesline .15
vanpitch|1||95|campervanawn .5;rooftent .3;caravan .3;camper .2;campchairs .5;personchair .4;personpair .15;bbqkettle .3;clothesline .3;dog .2;standpipe .15;toyballs .2;treeround .3
belltents|.6||110|tentbell .6;firepit .3;adirondack .4 x2;hammock .2;personchair .25;partylights .15;potflower .4;picnic .2
`),
  beach: T(`
strand|1||260|deckchair .5 x2;driftwood .3;lifebuoy .12;kayaks .12;boatwood .15;toyballs .3;kioskicecream .06;canopytent .15;rocks .2;treepalm .12;campfire .05;beanbags .06
sunbathing|1.6|warm|75|personlie .6 x2;parasolbeach .6 x2;beachtowel .5;personsit .3;coolbox .3;personchild .3;sandcastle .3;person .2;toyballs .15;lounger .2
beachsport|.5|warm|230|volleynet .6;personwave .5;person .5 x2;surfrack .2;surfboard .4 x2;lifeguardchair .3;personpair .3;backpack .3;pedalos .3
beachstalls|.5|warm|150|tikibar .4;kioskicecream .4;beachhut .4 x2;beachshower .2;personpair .5;lounger .5 x2;pedalos .25;jetski .2;catamaran .2;litterbin .2
coldbeach|1|cool|190|windbreak .4;personpair .3;dog .3;personfish .3;driftwood .4;kite .15;beachhut .3;gulls .4;seaweed .6;shells .5 x2
`),
  harbour: T(`
quayside|1||60|lobsterpots .6;fishnets .5;crates .4;cratesplastic .5;barrel .3;lifebuoy .3;boatwood .3;fishdryrack .3;anchor .06;bench .25;fishslab .15;cat .25;drums .2;telescope .05;boatrailer .2;bollard .4 x2
slipway|.7||90|rowbeach .5;fishnets .4;lobsterpots .5;person .4;personwork .3;personfish .3;gulls .5;catamaran .15;jetski .1;cratesplastic .4;anchor .08
`),
  military: T(`
outpost|1||95|sandbags .5 x2;guardhut .2;carsuv .3;tipper .1;lorry .2;drums .4;container .3;generator .3;tentcamp .2;flagpole .3;ibc .2;satdish .3;watertanktower .15;lighttower .15;cratesplastic .3;firebell .06
`),
  nomad: T(`
herders|1||110|yurt .15;goats .5;camel .3;donkey .2;campfire .3;rugs .3;hayrack .1;cartold .3;baskets .3;woodpile .3;clothesline .2;prayerflags .2;trough .2;moped .15;solarrack .1;satdish .12
blacktents|1|dry|130|tentblack .4;camel .4;goats .5;personsit .4;personchild .3;campfire .3;rugs .3;jerrycans .3;sacks .3;moped .1
`),
  science: T(`
station|1||110|weatherkit .4;satdish .4;solarrack .3;container .3;snowpole .3 x2;generator .3;carsuv .2;gastank .2;flagpole .3;drums .3;picnic .1
`),
  // ---------------------------------------------------------------- the corner of ground between a plot and the street
  verge: T(`
verge|1||60|bush .5 x2;grasstuft .6 x2;treeround .3;treebirch .15;flowerbed .1;bin .15;utilbox .1;bike .12;planterstreet .08;weeds .3;benchlog .04;rocks .12;carhatch .08;moped .08;telepole .06;wildflowers .3
`),
  // ---------------------------------------------------------------- open country, per 64 m cell (chances, not per m²)
  wild_grass: T(`
g|1||1|grasstuft .9 x4;wildflowers .8 x3;rock .3;rocks .35;bush .4 x2;anthill .1;stump .06;cairn .02;menhir .015;standingstones .003;ruinwall .01;trailsign .02;shepherdhut .004;beehives .008;treedead .02;well .003;bones .01;birdhide .002;rabbits .06;deer .015;sheep .02;horses .008;personhike .01;fox .01;hedgepiece .03;kite .002
`),
  wild_forest: T(`
f|1||1|fern .9 x4;mushrooms .6 x2;logfallen .4;stump .4;rocks .3;rock .25;bush .4 x2;logs .05;huntstand .015;treedead .06;campfire .01;trailsign .02;birdfeeder .01;ruinhut .003;shrinewayside .004;anthill .2;tentcamp .004;deer .04;boar .02;fox .015;personhike .012;bivouac .004;rabbits .03
`),
  wild_jungle: T(`
j|1||1|fern .9 x5;bananaclump .4 x2;bamboo .4;termite .1;logfallen .4;mushrooms .4;rock .2;treepalm .3;ruinwall .01;totempole .002;bushflower .3;bivouac .004;personhike .005;boar .02;hammock .003
`),
  wild_taiga: T(`
t|1||1|logfallen .5;stump .4;rock .5;rocks .5;mushrooms .4;fern .3;bush .4;logs .06;huntstand .015;cairn .02;treedead .1;shepherdhut .003;woodpile .02;anthill .25;deer .03;beardark .008;fox .015;reindeer .02;bivouac .005
`),
  wild_desert: T(`
d|1||1|rock .3;rocks .4;rockslab .06;bones .06;agave .12;barrelcactus .1;treedead .03;saguaro .1;cairn .02;tyres .004;ruinhut .004;camel .008;weeds .2;carwreck .001;kangaroo .015;tentblack .002;jeep .001;personhike .003
`),
  wild_savanna: T(`
s|1||1|termite .3;grasstuft .9 x4;rock .2;bones .06;bush .5 x2;treedead .08;agave .1;grassclump .6 x2;ruinwall .004;goats .01;well .003;antelope .06;zebra .03;ostrich .02;elephant .008;giraffe .01;kangaroo .008
`),
  wild_marsh: T(`
m|1||1|reeds .9 x5;puddle .6 x2;grassclump .6 x2;logfallen .2;treedead .1;birdhide .012;fern .3;treewillow .08;boatwood .008;herons .1;boar .02;flamingos .02
`),
  wild_tundra: T(`
u|1||1|rock .6;rocks .7 x2;cairn .05;snowpole .02;grasstuft .5 x2;bones .03;rockslab .1;menhir .01;reindeer .05;rabbits .04;fox .02;personhike .005
`),
  wild_rock: T(`
r|1||1|rockslab .4;rock .7 x3;rocks .8 x3;cairn .05;treedead .04;snowpole .01;goats .03;personhike .01;nest .004
`),
  wild_snow: T(`
w|1||1|snowpole .03;rock .15;rockslab .05;cairn .02;reindeer .01;huskies .002;personhike .003;igloo .001
`),
  // fields between the farms
  wild_farm: T(`
fm|1||1|grasstuft .5 x2;weeds .4 x2;hedgepiece .22;baleround .12;scarecrow .05;treeround .06;fieldgate .05;stile .03;irrigator .02;sprinkler .06;haystack .02;cropcrates .03;trough .03;rocks .12;wildflowers .4;rabbits .04;sheep .03;cow .03;plough .012;windpump .004;beehives .01;personwork .02
`),
  // the shore, per 64 m of waterline: where = the climate; and what floats off it, per 64 m cell of shallow water
  wild_shore: T(`
warmsand|2|warm|1|shells .8 x3;seaweed .5 x2;driftwood .4;treepalm .5;crab .3 x2;gulls .3;rocks .3;personlie .12;parasolbeach .15;personpair .08;hammockpalms .05;canoebeach .04;rowbeach .04;lifeguardchair .04;rockpool .1;agave .08;grasstuft .4 x2
mildsand|1.6|mild|1|shells .7 x3;seaweed .8 x2;driftwood .5;gulls .5;crab .2;rocks .4 x2;rockpool .2;grassclump .6 x3;personpair .08;personfish .06;dog .04;rowbeach .05;beachhut .03;windbreak .04;lifebuoy .05;bench .05;catamaran .02
coldshore|1.4|cool|1|rocks .8 x3;rock .5 x2;driftwood .6 x2;seaweed .8 x2;gulls .6;seals .12;rockpool .25;cairn .05;grasstuft .5 x2;personhike .03
polarshore|4|cold|1|rocks .7 x3;rock .5;seals .3;penguins .3;gulls .4;snowpole .03;bones .05
`),
  wild_cliff: T(`
rockcoast|1||1|rock .9 x3;rocks .9 x3;rockslab .5;seastack .05;gulls .5;rockpool .15;nest .04;bush .3;cairn .05;personhike .03;telescope .01;personphoto .02
`),
  wild_sea: T(`
offwarm|1.6|warm|1|buoy .02;buoyline .04;dinghy .05;sailboat .04;motorboat .03;swimmer .07;paddler .05;kayaker .03;swimplatform .012;raft .01;fishingboat .025
offcool|1|cool|1|buoy .03;dinghy .04;sailboat .03;fishingboat .05;fishfarm .02;kayaker .02;ducks .06;motorboat .015
offcold|3|cold|1|buoy .015;fishingboat .02
`),
  // ---------------------------------------------------------------- beside country roads, one at a time
  roadside: T(`
rs|1||1|kmpost .22;warnsign .1;speedsign .1;delineator .5;milestone .06;billboard .05;chevron .06;telepole .3;shrinewayside .03;bench .03;busstop .04;gritbin .04;crashbarrier .1;fingerpost .05;litterbin .04;roadworks .012;carwreck .005;cross .01;rocks .1;bush .3;wildflowers .3;pushcart .008;trailsign .03;sosphone .02
`),
}
// what a special building keeps outside, on top of its scene: type -> "key count" pairs
export const EXTRAS = Object.fromEntries(`
brewery|kegs 4;barrelstack 2;silotank 2
distillery|barrelstack 4;barrel 4;tankhoriz 1
weather|weatherkit 2;satdish 1
observatory|telescope 2;satdish 1
militaryhq|cannon 2;flagtriple 1;guardhut 1
milacademy|cannon 2;flagpole 2;sandbags 2;gymbars 2
memorial|warmemorial 1;flagtriple 1;bench 2
mausoleum|column 1;urn 4;treecypress 4
crematorium|columbarium 3;urn 3;reflectpool 1
funeralhome|urn 2;flowerbuckets 1
pagoda|incense 2;lanternstone 4;bellframe 1;buddha 1
monastery|bellframe 1;well 1;vegrows 4;beehives 2;treefruit 5
convent|well 1;cross 1;vegrows 3;lavender 4
chapel|cross 1;graveround 4;treeyew 1
sauna|sauna 2;hottub 2;woodpile 2
bathhouse|hottub 1;bench 2
vet|doghouse 2;trough 1;dogbin 1
ambulance|ambulance 3
drivingschool|carhatch 2;cone 8;motorbike 2
inspection|cone 4;carhatch 3;tyres 2
taxi|cartaxi 5
cardealer|carsuv 4;carsaloon 4;carhatch 4;flagpole 3
tvstudio|satdish 4;carvan 2
radio|satdish 3
broadcasting|satdish 4;flagtriple 1
filmstudio|satdish 1;lighttower 2;caravan 3;foodtruck 1
scouthut|campfire 1;tentcamp 2;benchlog 3;flagpole 1
youth|tabletennis 2;hoop 2;skaterail 1;bikerack 2
sportsclub|roller 1;benchback 3;goalmini 2
waterpark|lounger 8;deckchair 4;kioskicecream 1
pool|lounger 6;deckchair 5;kioskicecream 1
hostel|bikerack 2;hammock 1;picnic 2
orphanage|swings 1;slide 1;sandpit 1
indoorplay|bouncycastle 1;springrider 2
supermarket|trolleybay 2;recyclebank 2;atm 1;icechest 1
mall|trolleybay 3;recyclebank 2;atm 2;adcolumn 2
restaurant|cafeset 4;kegs 1
cafe|cafeset 5;bike 2
foodcourt|cafeset 6;foodtruck 2
embassy|flagpole 1;guardhut 1;policecar 1
prison|guardhut 1;lighttower 2;policecar 1
detention|guardhut 1;lighttower 2
court|statuefigure 1;column 1
parliament|flagtriple 2;statuehorse 1;cannon 2;reflectpool 1
cityhall|clockpost 1;flagtriple 1;statuefigure 1
museum|cannon 1;anchor 1;sculptring 1;photoboard 1
heritage|cannon 1;cartold 1;well 1
sciencecentre|telescope 2;solarrack 2;sculptsphere 1
planetarium|sculptsphere 2;telescope 2
datacentre|generator 3;acunit 5;transformer 2
telecom|satdish 4;utilbox 3
substation|transformer 2;utilbox 3;cablereel 2
recycling|recyclebank 4;clothesbank 2;bales 4;tyres 2
recyclingplant|bales 6;scrap 2;rolloff 3
landfill|digger 2;tipper 2;scrap 2;tyres 4
incinerator|rolloff 3;scrap 1;tipper 1
foodplant|silotank 3;palletload 4
coldstore|palletload 4;acunit 4
chemical|silotank 4;tankhoriz 3;pipework 4;firstaid 2
printing|palletload 4;bales 3
workshop|gascylinders 1;steelbeams 1;scrap 1
artschool|sculptcube 1;sculptring 1;sculptspire 1;totempole 1
musicschool|stagesmall 1;benchcurved 2
theatre|adcolumn 2;adpanel 2
opera|adcolumn 2;fountain 1
cinema|adpanel 3;popcorn 1
culturalcentre|stagesmall 1;noticeboard 1
community|stagesmall 1;noticeboard 1;recyclebank 1
library|bookcart 2;bench2sided 2
hospital|ambulance 3;oxygentank 1;wheelchair 2
police|policecar 4
busstation|busshelter 4;minibus 2;ticketmachine 2
restroom|drinkfountain 1;litterbin 1
taxoffice|flagpole 1
customs|container 2;flagpole 1;barrier 3
morgue|carvan 1
tramdepot|cablereel 3;pallets 2
raildepot|pipes 2;cablereel 2;pallets 3
railworks|steelbeams 3;scrap 1;cablereel 2
election|flagtriple 1;barrier 3
racecourse|hayrack 3;barrier 6;ticketbooth 2
hotel|cartaxi 2;luggage 2
emshelter|tentcamp 3;ibc 1;portaloo 2
convention|flagtriple 2;adcolumn 1;barrier 3
nursing|benchswing 2;wheelchair 2;birdfeeder 2
kindergarten|playhouse 1;trike 3;springrider 2
`.trim().split('\n').map(l => { const [k, v] = l.split('|'); return [k, v.split(';').map(q => { const [a, n] = q.split(' '); return [a, +n]; })]; }))
// block type -> scene list of its open ground
export const TYPE_SCENE = Object.fromEntries(`
school:school kindergarten:school orphanage:school boarding:school indoorplay:school
university:campus college:campus techcollege:campus vocational:campus training:campus research:campus laboratory:campus library:campus dormitory:campus examcentre:campus musicschool:campus artschool:campus relschool:campus
hospital:health clinic:health nursing:health medcentre:health maternity:health psychiatric:health rehab:health diagnostic:health bloodbank:health medlab:health dental:health pharmacy:health morgue:health ambulance:health vet:health
police:guard prison:guard detention:guard embassy:guard militaryhq:military milacademy:military civildef:guard emshelter:guard fire:fire
worship:worship chapel:worship monastery:worship convent:worship pagoda:worship
trainstation:transit busstation:transit busdepot:transit metro:transit taxi:transit tramdepot:works raildepot:works railworks:works
fuel:fuel market:market mall:service supermarket:service deptstore:service cinema:culture hotel:hotel casino:hotel guesthouse:hotel hostel:hotel
industrial:works recycling:works landfill:works distribution:works logistics:works coldstore:works foodplant:works brewery:works distillery:works chemical:works workshop:works manufacturing:works printing:works recyclingplant:works maintdepot:works incinerator:works cardealer:works
substation:utility watertower:utility telecom:utility datacentre:utility waterworks:utility sewage:utility boiler:utility pumping:utility generator:utility
museum:culture theatre:culture opera:culture artgallery:culture gallery:culture culturalcentre:culture sciencecentre:culture planetarium:culture heritage:culture convention:culture exhibition:culture
stadium:stadium arena:stadium zoo:zoo themepark:fair waterpark:fair botanic:botanic allotments:allotment golf:golf racecourse:sportsground sports:sportsground pool:sportsground gymnasium:sportsground sportsclub:sportsground tennis:sportsground
playground:park cemetery:cemetery park:park plaza:plaza parking:parking vacant:vacant offices:officefront downtown:officefront res:aptback suburb:back rescomplex:aptback community:campus youth:school recreation:sportsground scouthut:camping
`.trim().split(/\s+/).map(q => q.split(':')))
export const GROUP_SCENE = { Housing: 'aptback', Commerce: 'service', Industry: 'works', Education: 'campus', Health: 'health', 'Public safety': 'guard', Government: 'civic', 'Religion & memorial': 'civic', Transport: 'transit', Utilities: 'utility',
  'Sport & leisure': 'sportsground', Culture: 'culture', Services: 'service', Media: 'officefront' }
export const GRAVES = ['graveslab', 'graveround', 'graveledger', 'gravecross', 'gravekerb', 'gravetablet', 'gravechest']
// ---------------------------------------------------------------- along the kerb: "key weight" by the kind of street
const W8 = s => s.trim().split(/;\s*/).map(q => { const [k, w] = q.split(' '); return [k, +w]; });
export const STREET = {
  home: W8('bin 3; litterbin 1; bench 1; postbox .6; postboxleg .4; hydrant 1.2; utilbox 1.2; utilboxart .3; bikehoops .8; speedsign .6; parkingsign .8; telepole 1; planterstreet .4; bollard 1; dogbin .4; recyclebank .3; bins3 .6; stopsign .4; gritbin .2; moped .6; bike .6; bookcart .1; escooter .5; vending .1; treestaked .5; person .9; personpair .5; personchild .4; dog .2'),
  centre: W8('person 2.4; personpair 1.4; personphoto .15; personguitar .12; litterbin 3; litterbinopen .8; bigbelly .6; bench 1.6; benchback 1; bollard 2; bollardstone .6; bikehoops 1.6; bikerack .8; bikeshare .4; parkmeter 1.4; ticketmachine .8; adcolumn .5; adpanel .8; infototem .5; phonebox .3; postbox .7; kiosk .3; kioskflower .3; plantertub 1; planterstreet .8; hydrant .7; utilboxart .4; aboard 1.4; cafeset 1; clockpost .15; railing .8; moped 1.2; motorbike .7; escooter 1.2; cargobike .4; evcharger .5; atm .2; vending .3; fingerpost .3; parklet .15; shoeshine .1; buskerspot .15; manhole .1; toilet .08'),
  works: W8('personwork .9; person .4; litterbin 1; hydrant 1.2; utilbox 2; speedsign 1; parkingsign .8; bollard 1.5; telepole 1.6; pallets .4; cone .8; smokeshelter .2; gritbin .6; bikehoops .5; warnsign .7; transformer .2; dumpster .6; roadworks .25; sosphone .15'),
  green: W8('person 1.2; personpair 1; personchild .6; bench 2.5; litterbin 2; dogbin 1; bikehoops 1; noticeboard .4; infomap .5; drinkfountain .6; bollard 1; bikeshare .3; kioskicecream .3; fingerpost .5; hydrant .5; bench2sided .5'),
  bazaar: W8('person 3; personpair 1.8; personchild .8; personsit .5; pushcart 2; moped 2.5; motorbike 1.5; autorick 1.4; rickshaw 1; plasticset 1.2; crates 1.4; sacks .8; barrel .3; gasbottles .5; litterbin .8; telepole 1.2; cratesplastic 1; bike 1.4; charpoy .4; shoeshine .3; baskets .6; watertank .3; utilbox .7; rubbishbags .8; bench .6; cartold .15'),
};
export const STREET_TREES = { any: W8('treegrate 3; treeguard 2; treecolumn 2; treeplane 1.4; treeround 1; treestaked .4; treeblossom .6'), warm: W8('treepalmst 3; treegrate 1.5; treeolive .8; treeplane .8; treeplumeria .6; treecypress .3; treepine .5'), cold: W8('treebirch 2; treecolumn 1.5; treepoplar 1; treespruce .5; treeguard 1') };
export const KERB_CARS = W8('carhatch 4; carsaloon 4; carestate 2.2; carsuv 2.6; carcity 1.2; carvan 1; carpickup .7; cartaxi .4; motorbike .6; moped .6; carcovered .15; camper .12; skip .08; minibus .1; foodtruck .04; carwreck .03; trailer .08');
// what only grows or makes sense in some climates (same words as above)
export const CLIMATE = Object.fromEntries('treepalm:warm treepalmst:warm bananaclump:hot treeplumeria:hot agave:warm saguaro:warm barrelcactus:warm pricklypear:warm bougainvillea:warm potcactus:warm treeolive:warm treecypress:warm potcitrus:warm camel:hot treebirch:cool treespruce:cool snowpole:cold gritbin:cool heatpump:cool oiltank:cool woodpile:cool gazebo:mild charpoy:warm autorick:warm rickshaw:warm pottulsi:warm tandoor:warm handpump:warm spirithouse:warm termite:warm reeds:wet treewillow:wet hydrangea:mild fern:wet hammock:warm sandbags:any parasolbeach:warm personlie:warm tikibar:warm tikitorch:mild penguins:cold seals:cool flamingos:hot turtlenest:warm hammockpalms:warm igloo:cold snowmobile:cold huskies:cool reindeer:cool zebra:hot elephant:hot giraffe:hot ostrich:hot antelope:warm kangaroo:warm beardark:cool swimmer:warm paddler:warm crab:mild volleynet:mild canoebeach:warm'.split(' ').map(q => q.split(':')));
// scene lists of settlements: by the kind of building (letter in the layouts), and by the kind of settlement
export const HOUSE_SCENE = { h: 'village', s: 'shopfront', t: 'hotel', c: 'civic', i: 'works', f: 'farm', g: 'farm' };
export const PLACE_SCENE = { nomad: 'nomad', research: 'science', comms: 'science', military: 'military', border: 'guard', mining: 'works', quarry: 'works', industrial: 'works', logistics: 'works', waste: 'works', water: 'utility', river: 'works', greenhouse: 'farm', agri: 'farm', plantation: 'farm', camp: 'camping', beach: 'hotel', resort: 'hotel', truckstop: 'transit', rest: 'fuel', monastery: 'worship', toll: 'utility' };
