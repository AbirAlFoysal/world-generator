// Procedural languages and place names.

// ---------------------------------------------------------------- names
const SYL = ['ka', 'ri', 'to', 'mel', 'an', 'bor', 'va', 'len', 'dor', 'si', 'ra', 'mo', 'tel', 'ul', 'ze', 'fa',
  'gro', 'ne', 'po', 'lis', 'ta', 'ver', 'ham', 'ost', 'nik', 'bel', 'cor', 'dra', 'eth', 'fin', 'gar', 'hol',
  'isk', 'jor', 'kel', 'lun', 'mar', 'nor', 'oda', 'pra', 'qua', 'ros', 'sar', 'tur', 'umb', 'vel', 'wen', 'xa',
  'yor', 'zan', 'bra', 'chi', 'del', 'esh', 'fla', 'gan', 'hel', 'ila', 'kra', 'lom', 'mir', 'nal', 'or', 'pel',
  'ran', 'sol', 'tam', 'ur', 'vin', 'wal', 'yen', 'zor', 'aru', 'bea', 'cel', 'dun', 'el', 'fos', 'gil', 'sha',
  'tho', 'kai', 'mun', 'res', 'lia', 'quo', 'bri', 'sto', 'ven', 'har'];
const CITY_SUF = ['ton', 'burg', 'ville', 'grad', 'polis', 'stad', 'ford', 'mouth', 'heim', 'ia', 'era', 'ov',
  'by', 'wick', 'sk', 'port', 'dale', 'mont', 'haven', 'abad', 'pur', 'ase', 'ino'];
const COUNTRY_SUF = ['ia', 'land', 'stan', 'a', 'ora', 'onia', 'mark', 'ar', 'eth', 'ica', 'ovia', 'esh'];
export const DIST_PRE = ['Old ', 'New ', 'North ', 'South ', 'East ', 'West ', 'Upper ', 'Lower ', '', '', '', '', '', ''];
export const DIST_SUF = [' Heights', ' Park', ' Hill', ' Quarter', ' Gardens', ' Square', ' Market', ' Docks', ' Green',
  ' Village', ' Row', ' Commons', ' Fields', ' Bay', ' Gate', '', '', '', '', ''];
export const STREET_V = ['Avenue', 'Boulevard', 'Road', 'Way'], STREET_H = ['Street', 'Road', 'Lane', 'Drive'];
export const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

export function makeLanguage(r) {
  const syl = [], used = new Set();
  while (syl.length < 14) { const s = SYL[Math.floor(r() * SYL.length)]; if (!used.has(s)) { used.add(s); syl.push(s); } }
  const suf = [];
  for (let i = 0; i < 4; i++) suf.push(CITY_SUF[Math.floor(r() * CITY_SUF.length)]);
  return { syl, suf, csuf: COUNTRY_SUF[Math.floor(r() * COUNTRY_SUF.length)] };
}
export function makeWord(lang, r, n) {
  let w = '';
  for (let i = 0; i < n; i++) w += lang.syl[Math.floor(r() * lang.syl.length)];
  return w;
}
export function cityName(lang, r) {
  const n = r() < 0.65 ? 2 : (r() < 0.6 ? 1 : 3);
  let w = makeWord(lang, r, n);
  if (n < 3 && r() < 0.45) w += lang.suf[Math.floor(r() * lang.suf.length)];
  if (w.length < 4) w += lang.syl[Math.floor(r() * lang.syl.length)];
  return cap(w);
}

