// Catalogue of building uses and urban facilities.
// Importing this module also expands GEN_TABLE (the long tail of facility types) into USES, FAC, GEN and POI_SUF.

// building uses
export const USES = ['House', 'Apartment block', 'Office tower', 'Warehouse', 'School', 'Hospital', 'Shop', 'Commercial building',
  'Market hall', 'Police station', 'Fire station', 'City hall', 'Place of worship', 'Bus terminal', 'Train station',
  'Barracks', 'Airport terminal', 'Power plant', 'Hangar', 'Control tower', 'Factory',
  'Government office', 'Courthouse', 'Post office', 'University building', 'Public library', 'Museum', 'Theatre', 'Cinema',
  'Shopping mall', 'Hotel', 'Health clinic', 'Sports hall', 'Swimming-pool building', 'Prison block', 'Electrical substation',
  'Water treatment building', 'Grandstand', 'Clubhouse', 'Kindergarten', 'Fuel station', 'Bus depot', 'Telecom tower',
  'Convention centre', 'Parliament', 'Embassy', 'Ministry', 'Data centre', 'Animal house', 'Glasshouse', 'Community centre',
  'Nursing home', 'Recycling centre', 'Water tower', 'Opera house', 'Stables', 'Sewage works building', 'Fairground ride'];
export const U = {
  HOUSE: 0, APT: 1, OFFICE: 2, WAREHOUSE: 3, SCHOOL: 4, HOSPITAL: 5, SHOP: 6, COMMERCIAL: 7, MARKET: 8, POLICE: 9, FIRE: 10,
  CITYHALL: 11, WORSHIP: 12, BUS: 13, TRAIN: 14, BARRACKS: 15, TERMINAL: 16, POWER: 17, HANGAR: 18, TOWER: 19, FACTORY: 20,
  GOV: 21, COURT: 22, POST: 23, UNI: 24, LIB: 25, MUSEUM: 26, THEATRE: 27, CINEMA: 28, MALL: 29, HOTEL: 30, CLINIC: 31, SPORTS: 32,
  POOL: 33, PRISON: 34, SUBST: 35, WATER: 36, STAND: 37, CLUB: 38, KINDER: 39, FUEL: 40, DEPOT: 41, TELECOM: 42, CONV: 43,
  PARL: 44, EMBASSY: 45, MINISTRY: 46, DATA: 47, ZOOH: 48, GLASS: 49, COMM: 50, NURSE: 51, RECYC: 52, WTOWER: 53, OPERA: 54,
  STABLE: 55, SEWAGE: 56, RIDE: 57,
};
// every kind of urban facility: label, icon, colour, min zoom for its label, ground colour, big = takes a whole street cell
export const FAC = {
  parliament: { label: 'Parliament', g: '⌂', col: '#5b4b85', z: 12, ground: '#efe9dc', grp: 'Government' },
  ministry: { label: 'Ministry', g: '⌂', col: '#6b5b95', z: 13.5, ground: '#ece8f0', grp: 'Government' },
  govoffice: { label: 'Government offices', g: 'G', col: '#6b5b95', z: 14, ground: '#ece8f0', grp: 'Government' },
  court: { label: 'Courthouse', g: '⚖', col: '#6b5b95', z: 14, ground: '#ece8f0', grp: 'Government' },
  embassy: { label: 'Embassy', g: '⚑', col: '#4b6b95', z: 14.5, ground: '#e6ecd8', grp: 'Government' },
  postoffice: { label: 'Post office', g: '✉', col: '#c9862b', z: 14.5, ground: '#efe8de', grp: 'Government' },
  prison: { label: 'Prison', g: '▦', col: '#555566', z: 13.5, ground: '#e2e1e4', grp: 'Public safety' },
  university: { label: 'University campus', g: 'U', col: '#8d6e3f', z: 12.5, ground: '#efe8dc', big: true, grp: 'Education' },
  kindergarten: { label: 'Kindergarten', g: 'k', col: '#8d6e3f', z: 15, ground: '#f3e8d8', grp: 'Education' },
  library: { label: 'Public library', g: 'L', col: '#7a5c3a', z: 14.3, ground: '#f0e9dc', grp: 'Education' },
  museum: { label: 'Museum', g: 'M', col: '#8a5a9a', z: 13.6, ground: '#efe8e6', grp: 'Culture' },
  theatre: { label: 'Theatre', g: '♪', col: '#a04a7a', z: 14, ground: '#f0e6ea', grp: 'Culture' },
  opera: { label: 'Opera house', g: '♪', col: '#a04a7a', z: 13, ground: '#f0e6ea', grp: 'Culture' },
  cinema: { label: 'Cinema', g: '▶', col: '#a04a7a', z: 14.5, ground: '#ece7ea', grp: 'Culture' },
  zoo: { label: 'Zoo', g: 'Z', col: '#3f7d32', z: 12.5, ground: '#d6eacb', big: true, grp: 'Culture' },
  botanic: { label: 'Botanical garden', g: '✿', col: '#3f7d32', z: 12.5, ground: '#cfe8c4', big: true, grp: 'Culture' },
  clinic: { label: 'Health clinic', g: '+', col: '#d23f3f', z: 14.5, ground: '#f6e6e4', grp: 'Health' },
  nursing: { label: 'Nursing home', g: '+', col: '#c06060', z: 15, ground: '#eef0e2', grp: 'Health' },
  mall: { label: 'Shopping mall', g: 'S', col: '#d9822b', z: 13.5, ground: '#e6e5e3', grp: 'Commerce' },
  hotel: { label: 'Hotel', g: 'H', col: '#b0569a', z: 14.5, ground: '#efe8ec', grp: 'Commerce' },
  convention: { label: 'Convention centre', g: 'C', col: '#5a6fb0', z: 13.5, ground: '#e6e5e3', grp: 'Commerce' },
  fuel: { label: 'Fuel station', g: '⛽', col: '#d4532b', z: 15, ground: '#d3e4c0', grp: 'Transport' },
  busdepot: { label: 'Bus depot', g: 'B', col: '#2a7de1', z: 14.5, ground: '#e3e2e6', grp: 'Transport' },
  pool: { label: 'Swimming pool', g: '≈', col: '#2a8fd0', z: 14, ground: '#dcecd6', grp: 'Sport & leisure' },
  sports: { label: 'Sports centre', g: '◎', col: '#3b6fb6', z: 14, ground: '#dcecd6', grp: 'Sport & leisure' },
  playground: { label: 'Playground', g: '☺', col: '#2f7d32', z: 15.2, ground: '#d3eac8', grp: 'Sport & leisure' },
  community: { label: 'Community centre', g: '☼', col: '#8a6d3b', z: 15, ground: '#efe8de', grp: 'Sport & leisure' },
  racecourse: { label: 'Race course', g: '∩', col: '#3b6fb6', z: 12, ground: '#cfe8c0', big: true, grp: 'Sport & leisure' },
  golf: { label: 'Golf course', g: '⛳', col: '#3f7d32', z: 12.5, ground: '#cde6bd', big: true, grp: 'Sport & leisure' },
  themepark: { label: 'Theme park', g: '✺', col: '#c0392b', z: 12.5, ground: '#efe6e0', big: true, grp: 'Sport & leisure' },
  allotments: { label: 'Allotment gardens', g: '❀', col: '#4a8a3a', z: 13.5, ground: '#dfeacd', big: true, grp: 'Sport & leisure' },
  substation: { label: 'Electrical substation', g: 'ϟ', col: '#8a7a1a', z: 14.5, ground: '#e2e1dc', grp: 'Utilities' },
  watertower: { label: 'Water tower', g: '◍', col: '#2a7fb0', z: 15, ground: '#dcecd6', grp: 'Utilities' },
  telecom: { label: 'Telecom tower', g: '⌁', col: '#666677', z: 14.5, ground: '#e2e1dc', grp: 'Utilities' },
  datacentre: { label: 'Data centre', g: '▤', col: '#555566', z: 14.5, ground: '#e3e2e6', grp: 'Utilities' },
  recycling: { label: 'Recycling centre', g: '♻', col: '#4a8a4a', z: 14.5, ground: '#e3e0d6', grp: 'Utilities' },
  waterworks: { label: 'Water treatment works', g: '◍', col: '#2a7fb0', z: 13, ground: '#e4e8ea', big: true, grp: 'Utilities' },
  sewage: { label: 'Sewage treatment works', g: '◌', col: '#6a7a5a', z: 13, ground: '#e6e6e0', big: true, grp: 'Utilities' },
  landfill: { label: 'Landfill & waste depot', g: '▲', col: '#8a6a3a', z: 13, ground: '#e3dccb', big: true, grp: 'Utilities' },
};
export const MINISTRIES = ['Finance', 'Foreign Affairs', 'Defence', 'Health', 'Education', 'Transport', 'Agriculture', 'Justice', 'Interior', 'Energy', 'Culture', 'Trade'];
export const BUSINESS = ['Restaurant', 'Café', 'Bakery', 'Pharmacy', 'Supermarket', 'Bank', 'Hotel', 'Bookshop', 'Clothing store',
  'Hardware store', 'Car parts shop', 'Post office', 'Gym', 'Cinema', 'Barber'];
export const POI_SUF = {
  park: [' Park', ' Gardens', ' Green', ' Commons', ' Meadow', ' Playground'],
  plaza: [' Plaza', ' Square'], market: [' Market', ' Bazaar', ' Market Square', ' Food Market', ' Flea Market'],
  school: [' School', ' Academy', ' High School', ' Primary School', ' College'], hospital: [' General Hospital', ' Medical Center', ' Hospital'],
  cemetery: [' Cemetery', ' Memorial Gardens'], stadium: [' Sports Park'],
  police: [' Police Station', ' Police Precinct'], fire: [' Fire Station', ' Fire & Rescue'],
  worship: [' Cathedral', ' Mosque', ' Temple', ' Church', ' Synagogue', ' Shrine'], busstation: [' Bus Terminal', ' Bus Station'],
  trainstation: [' Central Station', ' Railway Station'], parking: [' Parking'], cityhall: [' City Hall'],
  govoffice: [' Government Offices', ' Civic Centre', ' Administration Building', ' Tax Office'], court: [' Law Courts', ' Courthouse', ' Court of Justice'],
  postoffice: [' Post Office'], prison: [' Prison', ' Correctional Facility'], university: [' University', ' Institute of Technology', ' State University'],
  kindergarten: [' Kindergarten', ' Nursery School'], library: [' Public Library', ' Library'], museum: [' Museum', ' Art Gallery', ' History Museum', ' Science Museum'],
  theatre: [' Theatre', ' Playhouse'], cinema: [' Cinema', ' Cineplex'], botanic: [' Botanical Garden'], clinic: [' Health Clinic', ' Medical Centre', ' Polyclinic'],
  nursing: [' Care Home', ' Senior Residence'], mall: [' Mall', ' Shopping Centre', ' Plaza Mall'], hotel: [' Grand Hotel', ' Hotel', ' Inn & Suites'],
  convention: [' Convention Centre', ' Expo Centre'], fuel: [' Fuel'], busdepot: [' Bus Depot'], pool: [' Swimming Pool', ' Aquatic Centre', ' Lido'],
  sports: [' Sports Centre', ' Leisure Centre', ' Athletics Ground'], playground: [' Playground'], community: [' Community Centre'],
  golf: [' Golf Club', ' Golf & Country Club'], themepark: [' Adventure Park', ' Fun Park', ' Land'], allotments: [' Allotments', ' Community Gardens'],
  substation: [' Substation'], watertower: [' Water Tower'], telecom: [' TV Tower', ' Telecom Tower'], datacentre: [' Data Centre'],
  recycling: [' Recycling Centre'], waterworks: [' Waterworks'], sewage: [' Wastewater Plant'], landfill: [' Landfill'],
  ministry: [''], parliament: [''], embassy: [''], opera: [''], zoo: [''], racecourse: [''],
};

// ---- the long tail of real-world building types: one line each.
// key|label|group|glyph|minPop|perPop|cap|ringFrom|ringTo|form|minFloors|maxFloors|grounds|name suffixes
// forms: c compound, s small, h hall, t tower, w two wings, x towers in a park, d domed, m metro entrance
const GEN_TABLE = `
dormitory|Student dormitory|Housing|D|150000|300000|10|.25|.7|t|5|10|green| Student Halls; Dormitory; Student Residences
hostel|Hostel|Housing|h|50000|150000|8|0|.4|c|3|6|-| Youth Hostel; Backpackers; Hostel
guesthouse|Guest house|Housing|g|8000|40000|10|.1|.6|s|2|3|green| Guest House; Inn; Lodge
rescomplex|Residential complex|Housing|R|200000|150000|20|.3|.85|x|10|22|green| Residences; Towers; Park Residences; Gardens
orphanage|Orphanage|Housing|o|50000|500000|3|.3|.8|c|2|3|green| Children's Home; Orphanage
shelter|Homeless shelter|Housing|s|100000|400000|6|.1|.5|c|2|4|-| Shelter; Night Shelter
staffquarters|Staff quarters|Housing|q|100000|1000000|4|.4|.9|w|3|4|green| Staff Quarters
supermarket|Supermarket|Commerce|S|5000|15000|40|.1|.85|h|1|1|lot| Supermarket; Hypermarket; Foods; Fresh Market
deptstore|Department store|Commerce|D|80000|400000|6|0|.25|c|4|7|-| Department Store; & Sons; Galleria
arcade|Shopping arcade|Commerce|A|30000|200000|6|0|.3|h|1|2|-| Arcade; Passage; Shopping Arcade
cardealer|Car dealership|Commerce|C|6000|45000|60|.15|.9|h|1|1|lot| Motors; Auto Centre; Car Showroom
bizcentre|Business centre|Commerce|B|100000|300000|10|0|.35|t|8|20|lot| Business Centre; Trade Tower; Business Park
coworking|Coworking space|Commerce|W|50000|200000|8|0|.4|c|3|6|-| Hub; Works; Coworking
exhibition|Exhibition hall|Commerce|E|300000|2000000|3|.3|.8|h|1|2|lot| Exhibition Halls; Fairgrounds
casino|Casino|Commerce|$|500000|3000000|3|0|.4|c|3|8|lot| Casino; Grand Casino
foodcourt|Restaurant complex|Commerce|F|50000|200000|6|0|.5|h|1|2|lot| Food Hall; Eatery Court; Food Village
restaurant|Restaurant|Commerce|r|5000|10000|50|0|.8|s|1|2|-| Grill; Kitchen; Bistro; Restaurant; Diner
cafe|Café|Commerce|c|5000|15000|40|0|.7|s|1|1|-| Coffee House; Café; Tea Room
bank|Bank|Commerce|$|10000|30000|30|0|.6|c|2|4|-| Bank; Savings Bank; Commercial Bank
pharmacy|Pharmacy|Health|+|3000|10000|50|0|.8|s|1|1|-| Pharmacy; Chemist
medcentre|Medical centre|Health|+|20000|80000|20|.1|.8|c|3|5|lot| Medical Centre; Health Centre
dental|Dental clinic|Health|+|5000|25000|20|0|.7|s|1|2|-| Dental Clinic; Dentistry
vet|Veterinary clinic|Health|v|5000|50000|10|.2|.9|s|1|1|lot| Veterinary Clinic; Animal Hospital
maternity|Maternity hospital|Health|+|150000|1000000|4|.2|.7|c|4|8|lot| Maternity Hospital; Women's Hospital
psychiatric|Psychiatric hospital|Health|+|300000|2000000|3|.5|.9|w|2|4|green| Psychiatric Hospital; Mental Health Centre
rehab|Rehabilitation centre|Health|+|150000|1000000|4|.4|.9|c|2|4|green| Rehabilitation Centre
diagnostic|Diagnostic centre|Health|+|50000|300000|6|.1|.6|c|2|4|lot| Diagnostic Centre; Imaging Centre
bloodbank|Blood bank|Health|+|200000|2000000|3|.1|.6|s|2|2|lot| Blood Bank; Blood Donation Centre
medlab|Medical laboratory|Health|+|100000|600000|5|.2|.7|c|2|3|lot| Medical Laboratory; Pathology Lab
ambulance|Ambulance station|Health|+|20000|120000|12|.1|.8|s|1|1|pad| Ambulance Station
morgue|City morgue|Health|+|500000|5000000|2|.3|.8|s|2|2|lot| Morgue; Forensic Institute
emshelter|Emergency shelter|Public safety|!|200000|1000000|6|.2|.8|s|1|1|green| Emergency Shelter; Civil Protection Shelter
college|College|Education|C|30000|200000|8|.2|.7|c|3|5|green| College; Sixth-Form College
techcollege|Technical college|Education|T|80000|400000|5|.3|.8|w|2|4|lot| Technical College; Polytechnic
vocational|Vocational school|Education|V|40000|200000|8|.3|.85|c|2|3|lot| Vocational School; Trade School
training|Training centre|Education|T|80000|500000|5|.2|.8|c|2|4|lot| Training Centre; Skills Centre
research|Research institute|Education|R|200000|1000000|5|.3|.8|w|3|6|green| Research Institute; Institute of Science
laboratory|Laboratory building|Education|L|300000|1500000|4|.3|.8|c|2|4|lot| Laboratories; Research Labs
observatory|Observatory|Education|O|300000|3000000|2|.85|1|d|1|2|green| Observatory
sciencecentre|Science centre|Culture|S|500000|3000000|2|.1|.6|c|2|3|pad| Science Centre; Discovery Centre
planetarium|Planetarium|Culture|P|700000|5000000|2|.1|.6|d|1|2|pad| Planetarium
examcentre|Examination centre|Education|E|300000|2000000|2|.2|.7|h|1|2|lot| Examination Centre
musicschool|Music school|Education|♪|50000|400000|4|.1|.6|c|2|3|-| School of Music; Conservatory
artschool|Art school|Education|A|100000|600000|3|.1|.6|c|2|4|-| School of Art; Academy of Fine Arts
boarding|Boarding school|Education|B|100000|800000|3|.6|.95|w|3|4|turf| Boarding School; Academy
metro|Metro station|Transport|M|1000000|120000|60|0|.7|m|1|1|pad| Station
tramdepot|Tram depot|Transport|T|300000|1500000|3|.4|.8|h|1|1|lot| Tram Depot
raildepot|Railway depot|Transport|R|150000|2000000|3|.5|.9|h|1|2|gravel| Railway Depot; Rail Yard
railworks|Railway maintenance works|Transport|R|400000|3000000|2|.5|.9|h|1|2|gravel| Railway Works
parkgarage|Parking garage|Transport|P|50000|100000|30|0|.4|c|4|8|-| Car Park; Parking Garage
trafficctl|Transport control centre|Transport|C|500000|5000000|2|.2|.7|c|3|5|lot| Traffic Control Centre
taxi|Taxi stand|Transport|t|50000|200000|10|0|.5|s|1|1|pad| Taxi Rank
inspection|Vehicle inspection centre|Transport|I|50000|400000|5|.5|.95|h|1|1|lot| Vehicle Testing Centre
drivingschool|Driving school|Transport|d|20000|150000|8|.3|.9|s|1|1|pad| Driving School
boiler|Boiler house|Utilities|b|50000|500000|6|.3|.9|s|2|2|gravel| Heating Plant; Boiler House
pumping|Water pumping station|Utilities|p|10000|100000|8|.3|.95|s|1|1|green| Pumping Station
generator|Generator house|Utilities|g|30000|500000|4|.3|.9|s|1|1|gravel| Generator House
incinerator|Waste incineration plant|Utilities|I|500000|4000000|2|.8|1|w|3|5|gravel| Energy-from-Waste Plant; Incinerator
recyclingplant|Recycling plant|Utilities|♻|300000|2000000|3|.75|1|h|1|2|gravel| Recycling Plant
maintdepot|Municipal maintenance depot|Utilities|m|30000|300000|6|.5|.95|h|1|1|gravel| Works Depot
distribution|Distribution centre|Industry|D|100000|300000|12|.65|1|h|1|2|lot| Distribution Centre; Fulfilment Centre
logistics|Logistics centre|Industry|L|300000|1000000|6|.7|1|h|1|2|lot| Logistics Park; Freight Terminal
coldstore|Cold storage facility|Industry|C|100000|600000|5|.6|1|h|1|2|lot| Cold Store
foodplant|Food processing plant|Industry|F|50000|400000|6|.6|1|h|1|3|lot| Foods; Dairy Works; Canning Factory
brewery|Brewery|Industry|B|50000|600000|4|.4|.95|c|2|4|lot| Brewery
distillery|Distillery|Industry|D|150000|2000000|2|.5|.95|c|2|3|lot| Distillery
chemical|Chemical plant|Industry|C|500000|3000000|2|.85|1|w|2|4|gravel| Chemicals; Chemical Works
workshop|Industrial workshop|Industry|W|10000|50000|20|.5|1|s|1|2|lot| Workshop; Engineering; Metalworks
manufacturing|Manufacturing plant|Industry|M|50000|200000|12|.6|1|h|1|3|lot| Manufacturing; Industries; Works
printing|Printing house|Media|P|100000|800000|3|.4|.9|h|2|2|lot| Printing House; Press
arena|Indoor arena|Sport & leisure|A|300000|2000000|3|.2|.8|h|2|3|lot| Arena; Dome; Indoor Arena
gymnasium|Gymnasium|Sport & leisure|G|10000|60000|15|.2|.8|h|1|2|-| Sports Hall; Gymnasium
fitness|Fitness centre|Sport & leisure|F|10000|30000|25|0|.7|c|1|3|-| Fitness; Gym; Health Club
sportsclub|Sports club|Sport & leisure|S|10000|80000|10|.4|.95|s|1|2|turf| Sports Club; Athletic Club; Football Club
bowling|Bowling alley|Sport & leisure|B|50000|300000|5|.2|.8|h|1|1|lot| Bowl; Bowling Centre
icerink|Ice rink|Sport & leisure|I|100000|1000000|3|.2|.8|h|1|2|lot| Ice Rink; Ice Arena
tennis|Indoor tennis centre|Sport & leisure|T|100000|800000|4|.3|.9|h|1|1|court| Tennis Centre; Tennis Club
squash|Squash centre|Sport & leisure|Q|200000|2000000|3|.2|.8|s|1|2|-| Squash Club
martialarts|Martial arts centre|Sport & leisure|K|30000|200000|6|.1|.7|s|1|2|-| Dojo; Martial Arts Centre
boxing|Boxing gym|Sport & leisure|X|50000|400000|4|.1|.7|s|1|2|-| Boxing Club
yoga|Yoga studio|Sport & leisure|Y|30000|150000|8|0|.6|s|1|1|-| Yoga Studio
recreation|Recreation centre|Sport & leisure|R|30000|200000|8|.2|.8|c|2|2|green| Recreation Centre; Leisure Centre
gamearcade|Gaming arcade|Sport & leisure|G|50000|300000|6|0|.5|s|1|2|-| Arcade; Game Zone
waterpark|Water park|Sport & leisure|W|500000|4000000|2|.5|.95|h|1|1|pools| Water Park; Aqua Park
indoorplay|Indoor playground|Sport & leisure|P|50000|300000|6|.1|.7|h|1|1|lot| Play Centre; Kids Zone
youth|Youth centre|Sport & leisure|Y|20000|150000|8|.2|.8|c|2|2|court| Youth Centre; Youth Club
scouthut|Scout hut|Sport & leisure|S|5000|50000|8|.4|.95|s|1|1|green| Scout Hut; Scout Hall
monastery|Monastery|Religion & memorial|†|100000|2000000|2|.75|1|w|2|2|green| Monastery; Abbey
convent|Convent|Religion & memorial|†|200000|3000000|2|.5|.95|w|2|3|green| Convent
chapel|Chapel|Religion & memorial|✝|5000|40000|10|.1|.9|s|1|1|green| Chapel
pagoda|Pagoda|Religion & memorial|⛩|300000|3000000|2|.2|.8|s|5|7|pad| Pagoda
relschool|Religious school|Education|R|30000|200000|6|.1|.8|c|2|3|court| Religious School; Seminary; Madrasa
culturalcentre|Cultural centre|Culture|C|50000|400000|5|0|.6|c|2|4|pad| Cultural Centre; Arts Centre
artgallery|Art gallery|Culture|A|50000|300000|6|0|.5|c|2|3|-| Art Gallery; Gallery of Modern Art
gallery|Exhibition gallery|Culture|E|300000|2000000|3|0|.5|h|1|2|-| Exhibition Gallery; Kunsthalle
archive|Archive|Culture|A|200000|3000000|2|.2|.7|c|3|5|lot| City Archives; National Archives
heritage|Heritage centre|Culture|H|30000|500000|3|0|.6|c|2|2|green| Heritage Centre
memorial|Memorial hall|Religion & memorial|M|100000|1000000|3|0|.6|c|1|2|green| Memorial Hall; War Memorial
mausoleum|Mausoleum|Religion & memorial|M|500000|5000000|2|.2|.8|s|2|2|green| Mausoleum
crematorium|Crematorium|Religion & memorial|C|50000|1000000|3|.6|1|c|1|2|green| Crematorium
funeralhome|Funeral home|Services|F|10000|60000|10|.1|.9|s|1|2|lot| Funeral Home; Funeral Services
taxoffice|Tax office|Government|T|30000|300000|5|0|.6|c|3|6|lot| Tax Office; Revenue Office
immigration|Immigration office|Government|I|300000|2000000|3|0|.6|c|3|5|lot| Immigration Office
passport|Passport office|Government|P|200000|2000000|3|0|.6|c|2|4|lot| Passport Office
customs|Customs house|Government|C|20000|2000000|2|0|.5|c|2|4|lot| Customs House
registry|Registry office|Government|R|20000|200000|5|0|.6|c|2|3|-| Registry Office; Civil Registry
election|Election commission|Government|E|0|99000000|1|0|.4|c|3|5|lot| Election Commission
civildef|Civil defence centre|Public safety|C|200000|2000000|3|.2|.8|c|2|3|lot| Civil Defence Centre
publicsvc|Public service centre|Government|P|20000|150000|8|.1|.8|c|2|3|lot| Public Service Centre; Citizens' Office
detention|Detention centre|Public safety|D|1000000|5000000|2|.8|1|w|2|3|wall| Detention Centre
militaryhq|Military headquarters|Public safety|★|0|99000000|1|.1|.6|c|5|8|gravel| Defence Headquarters
milacademy|Military academy|Public safety|★|2000000|5000000|1|.6|.95|w|3|4|turf| Military Academy
weather|Weather station|Media|W|100000|3000000|2|.8|1|s|1|1|green| Weather Station; Meteorological Station
radio|Radio station|Media|R|100000|1000000|4|.1|.7|c|2|4|-| Radio; FM Studios
tvstudio|Television studio|Media|T|300000|2000000|3|.2|.8|h|2|3|lot| Television Studios; TV Centre
broadcasting|Broadcasting centre|Media|B|1000000|5000000|2|.1|.6|t|8|15|lot| Broadcasting House; Media Centre
filmstudio|Film studio|Media|F|1000000|5000000|2|.6|.95|h|2|3|lot| Film Studios
recording|Recording studio|Media|R|100000|600000|4|0|.6|s|2|2|-| Recording Studios; Sound Studio
newspaper|Newspaper office|Media|N|50000|500000|4|0|.5|c|4|8|-| Times; Herald; Daily News; Gazette
restroom|Public toilets|Services|WC|20000|50000|20|0|.8|s|1|1|green| Public Toilets
laundry|Laundromat|Services|L|20000|80000|12|0|.8|s|1|1|-| Laundry; Laundromat
bathhouse|Bathhouse|Services|B|50000|300000|4|0|.7|c|1|2|-| Baths; Bathhouse; Hammam
sauna|Sauna|Services|S|50000|400000|4|0|.7|s|1|1|green| Sauna
evhub|EV charging station|Transport|ϟ|6000|35000|70|.05|.9|s|1|1|-| EV Charging; Charge Park; Power Stop
`;
export const GEN = {};
export const GROUP_COLOR = { Housing: '#8a6d3b', Commerce: '#d9822b', Health: '#d23f3f', Education: '#8d6e3f', Transport: '#2a7de1', Industry: '#7a6a5a',
  Utilities: '#6a7a8a', 'Sport & leisure': '#3b6fb6', 'Religion & memorial': '#8a6d3b', Culture: '#a04a7a', Government: '#6b5b95', 'Public safety': '#555566',
  Services: '#3f8a7a', Media: '#7a5aa0' };
const GROUP_GROUND = { Housing: '#e9e6dd', Commerce: '#ece6dc', Health: '#f4e6e4', Education: '#f0e9dc', Transport: '#e4e3ea', Industry: '#e9e6ee',
  Utilities: '#e2e1dc', 'Sport & leisure': '#dcecd6', 'Religion & memorial': '#ebe7dd', Culture: '#efe8e6', Government: '#ece8f0', 'Public safety': '#e5e4e8',
  Services: '#e6ece8', Media: '#ece8f0' };
export const USE_GRP = USES.map(() => null);
Object.assign(USE_GRP, ['Housing', 'Housing', 'Commerce', 'Industry', 'Education', 'Health', 'Commerce', 'Commerce', 'Commerce', 'Public safety', 'Public safety',
  'Government', 'Religion & memorial', 'Transport', 'Transport', 'Public safety', 'Transport', 'Utilities', 'Transport', 'Transport', 'Industry',
  'Government', 'Government', 'Services', 'Education', 'Culture', 'Culture', 'Culture', 'Culture', 'Commerce', 'Commerce', 'Health', 'Sport & leisure',
  'Sport & leisure', 'Public safety', 'Utilities', 'Utilities', 'Sport & leisure', 'Sport & leisure', 'Education', 'Commerce', 'Transport', 'Utilities', 'Commerce',
  'Government', 'Government', 'Government', 'Utilities', 'Culture', 'Industry', 'Services', 'Health', 'Utilities', 'Utilities', 'Culture', 'Sport & leisure', 'Utilities', 'Sport & leisure']);
for (const line of GEN_TABLE.trim().split('\n')) {
  const f = line.split('|');
  const g = { key: f[0], label: f[1], grp: f[2], glyph: f[3], min: +f[4], per: +f[5], cap: +f[6], r0: +f[7], r1: +f[8], form: f[9], fmin: +f[10], fmax: +f[11], back: f[12], suf: f[13].split(';').map(x => ' ' + x.trim()) };
  g.use = USES.length; USES.push(f[1]); USE_GRP.push(f[2]);
  GEN[g.key] = g;
  FAC[g.key] = { label: g.label, g: g.glyph, col: GROUP_COLOR[g.grp], z: g.min >= 300000 ? 14.3 : 15, ground: GROUP_GROUND[g.grp], grp: g.grp, gen: true };
  POI_SUF[g.key] = g.suf;
}
for (const k of ['cardealer', 'evhub']) FAC[k].ground = FAC.fuel.ground;      // lawn round the forecourt
// the buildings of a stadium (see catalog/stadiums.js)
for (const [k, n] of [['ST_MAIN', 'Stadium main building'], ['ST_TICKET', 'Ticket office'], ['ST_SHOP', 'Club shop & museum'], ['ST_TRAIN', 'Training centre'], ['ST_STORE', 'Groundkeeper’s store'], ['ST_GARAGE', 'Team garages']]) { U[k] = USES.length; USES.push(n); USE_GRP.push('Sport & leisure'); }
// forms of homes and variants of industrial buildings (structure vs. use, kept apart)
export const WAREHOUSE_KINDS = ['Warehouse', 'Distribution centre', 'Logistics warehouse', 'Cold storage facility', 'Agricultural warehouse', 'Maintenance depot', 'Builders’ merchant'];
export const FACTORY_KINDS = ['Factory', 'Manufacturing plant', 'Food processing plant', 'Brewery', 'Textile mill', 'Furniture factory', 'Chemical plant', 'Industrial workshop', 'Printing works', 'Metalworks'];

