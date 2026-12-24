// How things stand together. Scenes (scenes.js) say WHAT belongs in a place; this says HOW each kind of thing is set out there, so that
// a hedge runs along the edge, bollards make a line, benches face the open ground with a bin at the end, café tables stand in rows,
// and shrubs grow in drifts. Whatever is not named here stands alone, square to its plot. Pure data; parts/props.js sets them out.
//
//   border  end to end along a real edge of the plot (never across the middle of it)
//   edge    a row with even gaps along an edge, fronts to the open ground
//   line    the same, but it needs a real edge of the plot like `border`
//   wall    a row against a building
//   side    a row in which each stands with its long side to the next (parked two-wheelers)
//   row     a row out in the open
//   grid    rows and files
//   ring    seats and such round it
//   clump   a natural drift, the first against an edge
//   focus   one, in the very middle of the ground
//   door    a pair, one either side of the front door
//   gate    one, at the street beside the way to the door
//   strewn  one, anywhere and at any angle: toys and the like
// A line:  manner|how many|gap in metres|items|companion@place   (place: end = at the end of the row, round = the ring round it)
export const MANNERS = Object.fromEntries(`
border|3-8|0|hedgeblock lavender barrier railing
line|4-8|1.3|bollard bollardball bollardstone
line|3-6|3.4|treestaked treecolumn treeplane treepoplar
line|3-6|1.6|treecypress
line|2-4|1.6|treepalm
line|2-4|.8|flagpole
line|3-5|2.4|planterstreet
line|3-5|1|topiaryball topiarycone
edge|2-3|2.4|bench benchback benchstone|litterbin@end
edge|2-3|1.4|benchcurved bench2sided
edge|4-7|1|cone
edge|2-5|.2|portaloo
edge|2-4|.05|turnstile
edge|2-3|.6|ticketbooth transformer silotank
edge|2-4|.3|recyclebank clothesbank utilbox pallets drums ibc gascylinders tyres cropcrates
edge|2-3|.4|container pipesconc bricks timberstack steelbeams compost skip
edge|3-6|.7|marketstall beachhut
edge|2-5|.6|bikehoops
edge|2-4|.8|plantertub adirondack
edge|2-3|.5|vending luggage
wall|2-3|.15|bin dustbin crates cratesplastic sacks kegs baskets
wall|2-4|.4|acunit gasbottles
wall|2-4|.35|pot potflower potcactus planterbox
wall|2-3|.5|potrow
side|3-6|.35|moped motorbike escooter
side|2-4|.4|bike trike wheelchair
row|3-6|.8|lounger|parasolbeach@end
row|2-4|.7|deckchair
row|2-4|1.6|picnic chesstable tabletennis
row|2-3|.7|bistro stumps
grid|4-9|.7|cafeset|plantertub@end
grid|2-6|.9|plasticset
grid|4-9|1.2|treefruit
grid|2-6|.7|raisedbed vegrows
grid|2-4|.8|tomatoes beanpoles
grid|4-9|.35|palletload drumpallet
grid|4-10|.7|graveround gravecross graveslab
grid|2-6|1.5|tentdome tentcamp tentridge
ring|3-5|1|campfire firepit|benchlog@round
clump|3-5|0|bush bushflower wildflowers weeds bamboo
clump|4-8|0|grasstuft grassclump reeds
clump|2-4|0|hydrangea fern agave bananaclump treebirch
clump|2-3|0|treepine treespruce mushrooms rocks pricklypear
focus|1-1|0|fountain fountainjet fountainbig statuefigure statuebust statuehorse sculptcube sculptring sculptsphere sculptspire flowerbedround birdbath sundial parterre gazebo reflectpool obelisk column bandstand warmemorial buddha clockpost
door|2-2|0|urn potcitrus topiaryspiral lanternstone
gate|1-1|0|letterbox noticeboard signmonument infototem aboard infomap adcolumn postbox
strewn|1-1|0|toyballs trolleylost carwreck rubble sofaold fridgeold hens goats dog cat scooterkid hopscotch tarpstack person personsit personpair personchild personwork personguitar picnicblanket
`.trim().split('\n').flatMap(l => {
  const [how, n, gap, keys, mate] = l.split('|'), [n0, n1] = n.split('-').map(Number), m = mate ? mate.split('@') : null;
  return keys.split(' ').map(k => [k, { how, n0, n1, gap: +gap, mate: m && m[0], at: m && m[1] }]);
}));
// in which order a ground is laid out: what is in the middle, what lines the edges, the furniture, and the plants in what is left
export const ORDER = { focus: 0, gate: 1, door: 1, border: 2, line: 3, wall: 3, grid: 4, ring: 4, edge: 5, side: 5, row: 5, strewn: 7, clump: 8 };
// everybody has another one of these; of everything else a household, a firm or a park has one kind, bought together
export const EACH_ITS_OWN = /^(car|moped|motorbike|bike$|trike|person|dog$|cat$|hens|goats|sheep|cow|horses|tent|lorry|artic|container|crates|toyballs|picnicblanket|beachtowel|parasolbeach|surfboard|rubb|sculpt|statue|grave|scrap|bales|rugs|clothes)/;
