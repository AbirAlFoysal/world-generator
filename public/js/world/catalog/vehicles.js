// Where vehicles may stand. A car, a taxi or a charger is never thrown down somewhere: it comes in a row of marked bays beside a drive,
// along an open street edge or in a car park. Pure data; parts/vehicles.js puts the rows down.

const CARS = 'carhatch carhatch carsaloon carsaloon carestate carsuv carsuv carcity carpickup'.split(' ');
// a row: the bay on the ground, what stands at the head of every bay, the sign at the end of the row, who parks there, how many bays, how full
const row = l => { const [key, label, bay, head, sign, cars, n, full] = l.split('|'), [n0, n1] = n.split('-').map(Number); return [key, { key, label, bay, head: head || null, sign: sign || null, cars: cars ? cars.split(' ') : CARS, n0, n1, full: +full }]; };
export const ROWS = Object.fromEntries(`
evbays|EV charging bays|bayev|evcharger|evsign|carhatch carsaloon carsuv carcity|2-5|.65
parkrow|Parking bays|baycar||parkingsign||3-9|.6
hardstand|Parking place in front of a house|bayhome||||1-1|1
taxirank|Taxi rank|baytaxi||taxisign|cartaxi|2-5|.75
policebays|Police car bays|baycar||parkingsign|policecar|2-4|.75
ambulancebays|Ambulance bays|baycar|||ambulance|2-3|.8
vanbays|Loading bays|baycar|||carvan|1-3|.7
`.trim().split('\n').map(row));

// which rows a plot may have: "row chance", tried in this order. By block type first, else by the kind of plot
const T = s => Object.fromEntries(s.trim().split('\n').map(l => { const [k, v] = l.split('|'); return [k, v.split(';').map(q => { const [a, p] = q.trim().split(' '); return [a, +p]; })]; }));
export const TYPE_ROWS = T(`
hotel|taxirank .6;evbays .3;parkrow .5
trainstation|taxirank 1
busstation|taxirank .9
metro|taxirank .6
taxi|taxirank 1;taxirank .8
police|policebays 1;parkrow .5
embassy|policebays .4
prison|policebays .6
hospital|ambulancebays 1;parkrow .7;evbays .3
ambulance|ambulancebays 1;ambulancebays .8
drivingschool|parkrow 1
inspection|parkrow 1
vacant|parkrow .2
morgue|vanbays .8
tvstudio|vanbays 1;parkrow .6
market|vanbays .8
`);
export const PLOT_ROWS = T(`
apt|parkrow .65;evbays .25
tower|evbays .15;parkrow .6
ind|vanbays .5;parkrow .6;evbays .1
shop|vanbays .3;parkrow .4;evbays .15
school|parkrow .5;evbays .15
health|parkrow .6;evbays .2
civic|parkrow .5;evbays .2
sport|parkrow .7;evbays .2
sec|vanbays .5;parkrow .4
none|parkrow .4;evbays .12
`);
// things that make no sense alone: scenes may not name them (test/vehicles.test.mjs), only rows, layouts and streets put them down
export const NEVER_ALONE = 'evcharger evrapid evsign fuelpump pricetotem airpump vacpoint carwash displaycar parkingsign ticketmachine taxisign bayev baycar baytaxi bayhome cartaxi policecar ambulance carhatch carsaloon carestate carsuv carcity carcovered carpickup carvan minibus heightbar'.split(' ');
// scene lists of the open country and of settlements, where a car stands by a house or a camp without a marked bay
export const LOOSE_OK = /^(wild_|village|farm|camping|harbour|military|science|roadside|nomad|beach)/;

export const AUTO = {
  fuel: { label: 'Fuel station', sign: 'FUEL STATION' }, cardealer: { label: 'Car showroom', sign: 'CAR SHOWROOM' }, evhub: { label: 'EV charging station', sign: 'EV CHARGING' },
};
// the colours of a chain: main, second. Every country has a few of them
export const BRANDS = [['#c8362c', '#f4f4f0'], ['#1f5fa8', '#f0c52e'], ['#1f8a5b', '#f4f4f0'], ['#e8792a', '#24324a'], ['#6a3fa0', '#f0e36a'], ['#15808a', '#f4f4f0'], ['#24324a', '#e8b92f'], ['#b3203c', '#f0d9a8']];
