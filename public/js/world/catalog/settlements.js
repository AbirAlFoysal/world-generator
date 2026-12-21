// Settlement hierarchy and urban districts (quarters).
//
// Sizes follow the usual census / Degree-of-Urbanisation classes: a hamlet is a handful of houses, a village a few hundred
// people with a shop and a church, a town has a centre, a market and local industry, a city has districts, a metropolis
// has several centres, a megacity tens of millions, and a megalopolis is a chain of metropolitan areas that have grown
// into one urban region.
//
// Spacing follows central-place theory (Christaller, k = 3: each level ≈ √3 further apart than the one below):
//   hamlets ≈ 4 km · villages ≈ 7 km · small towns ≈ 12 km · towns ≈ 21 km · cities ≈ 36–62 km · metropolises ≈ 100–190 km.
// Gross urban density (people per km² of the built-up area, parks and roads included) grows with size:
// ≈ 1,500 /km² in a town of 10,000 or less to ≈ 4,600 /km² in a megacity (OECD / UN cities: ≥ 1,500 /km²), less in sprawling countries.

export const TIERS = [
  { key: 'hamlet', label: 'Hamlet', min: 0 },
  { key: 'village', label: 'Village', min: 100 },
  { key: 'smalltown', label: 'Small town', min: 1000 },
  { key: 'town', label: 'Town', min: 10000 },
  { key: 'city', label: 'City', min: 100000 },
  { key: 'metropolis', label: 'Metropolis', min: 1000000 },
  { key: 'megacity', label: 'Megacity', min: 10000000 },
];
export const MEGALOPOLIS = { key: 'megalopolis', label: 'Megalopolis' };
export function tierOf(pop) {
  let t = TIERS[0];
  for (const x of TIERS) if (pop >= x.min) t = x;
  return t;
}

// gross density of the built-up area (people / km²) for a settlement of this size; sprawl > 1 = car-oriented, spread out
export const grossDensity = (pop, sprawl = 1) => 1500 * Math.pow(Math.max(pop, 1e4) / 1e4, 0.16) / sprawl;
// radius (m) of the urban circle: the density field builds on ≈ 80 % of it
export function urbanRadius(pop, sprawl = 1) {
  const area = Math.max(pop, 1000) / grossDensity(pop, sprawl) * 1e6;
  return Math.sqrt(area / (0.8 * Math.PI));
}

// Detached parts of a scattered city: what grows across the green belt from the main city
export const OUTLIERS = {
  satellite: { label: 'Satellite town', suf: [' New Town', ' Heights', ' Garden City', ' Vale', ' Hill', ' Park'] },
  industrial: { label: 'Industrial estate', suf: [' Industrial Estate', ' Works', ' Trading Estate', ' Logistics Park'] },
  campus: { label: 'Science park & campus', suf: [' Science Park', ' Campus', ' Technopole', ' Research Park'] },
  suburb: { label: 'Commuter suburb', suf: [' Village', ' Green', ' Fields', ' Meadows', ' Grove'] },
};

// Districts (quarters) a city is made of. `blocks` weights the block types a non-planned block of the district becomes
// (whatever is left over is the district's `base` block); `dens` shifts the building density; `fac` lists the planned
// facilities that prefer to be built in this kind of district.
export const QUARTERS = {
  downtown: { label: 'Downtown', town: 'Town centre', col: '#c0563a', dens: 0.25, base: 'downtown',
    blocks: { offices: 0.22, plaza: 0.06, parking: 0.04, hotel: 0.03, cinema: 0.012, market: 0.025, worship: 0.01, res: 0.12 },
    fac: ['cityhall', 'mall', 'hotel', 'postoffice', 'convention'] },
  oldtown: { label: 'Old Town', col: '#a8743a', dens: 0.1, base: 'res', small: 0.7,
    blocks: { market: 0.07, plaza: 0.08, worship: 0.05, park: 0.03, downtown: 0.14, hotel: 0.02 },
    fac: ['museum', 'worship', 'library', 'market'] },
  financial: { label: 'Financial District', col: '#3a5ea8', dens: 0.35, base: 'downtown', tall: 1.5,
    blocks: { offices: 0.35, plaza: 0.08, parking: 0.04, hotel: 0.03 },
    fac: ['convention', 'hotel', 'datacentre'] },
  government: { label: 'Government Quarter', col: '#6b5b95', dens: 0.15, base: 'downtown',
    blocks: { govoffice: 0.1, offices: 0.15, court: 0.03, plaza: 0.1, park: 0.1, police: 0.02, res: 0.2 },
    fac: ['parliament', 'ministry', 'embassy', 'court', 'govoffice', 'election', 'militaryhq'] },
  cultural: { label: 'Cultural Quarter', col: '#a04a7a', dens: 0.05, base: 'res',
    blocks: { museum: 0.05, theatre: 0.04, library: 0.03, plaza: 0.1, park: 0.12, downtown: 0.3, cinema: 0.02 },
    fac: ['museum', 'theatre', 'opera', 'library', 'botanic'] },
  university: { label: 'University Quarter', col: '#8d6e3f', dens: 0, base: 'res',
    blocks: { park: 0.12, offices: 0.06, library: 0.03, school: 0.03, downtown: 0.1, sports: 0.03, plaza: 0.04, playground: 0.01 },
    fac: ['university', 'library', 'sports', 'pool'] },
  healthcare: { label: 'Medical District', col: '#d23f3f', dens: 0, base: 'res',
    blocks: { clinic: 0.08, offices: 0.08, nursing: 0.05, park: 0.08, parking: 0.06, downtown: 0.1 },
    fac: ['hospital', 'clinic', 'nursing'] },
  entertainment: { label: 'Entertainment District', col: '#c0392b', dens: 0.1, base: 'downtown',
    blocks: { cinema: 0.06, offices: 0.1, plaza: 0.08, hotel: 0.06, parking: 0.08, sports: 0.04, res: 0.25 },
    fac: ['cinema', 'theatre', 'sports', 'pool', 'zoo', 'themepark', 'racecourse'] },
  commercial: { label: 'Commercial District', col: '#d9822b', dens: 0.05, base: 'downtown',
    blocks: { offices: 0.22, market: 0.07, parking: 0.1, fuel: 0.02, hotel: 0.03, cinema: 0.02, res: 0.25 },
    fac: ['mall', 'market', 'cinema', 'hotel'] },
  residential: { label: 'Residential District', col: '#8a7a5a', dens: 0, base: 'res',
    blocks: { offices: 0.06, park: 0.07, school: 0.03, kindergarten: 0.01, playground: 0.012, worship: 0.014, clinic: 0.005, community: 0.004, market: 0.012,
      fuel: 0.004, police: 0.004, fire: 0.003, postoffice: 0.002, parking: 0.008, suburb: 0.1 },
    fac: ['school', 'clinic', 'community', 'pool', 'kindergarten', 'nursing', 'worship'] },
  suburban: { label: 'Suburbs', col: '#7a9a5a', dens: -0.12, base: 'suburb',
    blocks: { offices: 0.02, park: 0.08, school: 0.03, playground: 0.015, worship: 0.015, fuel: 0.01, market: 0.01, vacant: 0.05, cemetery: 0.015,
      community: 0.005, kindergarten: 0.006, res: 0.04 },
    fac: ['school', 'sports', 'golf', 'allotments', 'nursing', 'community'] },
  industrial: { label: 'Industrial Zone', col: '#7a6a5a', dens: -0.05, base: 'industrial', big: 1.4,
    blocks: { offices: 0.1, vacant: 0.06, parking: 0.05, fuel: 0.03, substation: 0.02, recycling: 0.01, park: 0.02, suburb: 0.04 },
    fac: ['substation', 'recycling', 'busdepot', 'datacentre', 'telecom', 'raildepot', 'railworks', 'customs', 'landfill', 'sewage', 'waterworks'] },
  waterfront: { label: 'Waterfront', col: '#2a7fb0', dens: 0.05, base: 'res',
    blocks: { offices: 0.12, plaza: 0.08, park: 0.15, hotel: 0.05, market: 0.04, downtown: 0.2, parking: 0.03 },
    fac: ['hotel', 'museum', 'convention', 'pool'] },
  transport: { label: 'Transport Hub', col: '#2a7de1', dens: 0.05, base: 'res',
    blocks: { offices: 0.18, parking: 0.12, industrial: 0.12, busdepot: 0.02, downtown: 0.22, hotel: 0.05, fuel: 0.02 },
    fac: ['trainstation', 'busstation', 'busdepot', 'hotel', 'parking'] },
  fringe: { label: 'Agricultural Fringe', col: '#9aae5a', dens: -0.2, base: 'suburb', big: 1.6,
    blocks: { vacant: 0.22, park: 0.08, cemetery: 0.03, industrial: 0.05, fuel: 0.01 },
    fac: ['allotments', 'landfill', 'sewage', 'waterworks', 'recycling', 'golf'] },
};
export const QUARTER_KEYS = Object.keys(QUARTERS);
