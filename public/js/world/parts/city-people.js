// Building kinds, population model, residents, trees, names, tenants, addresses, districts.
// Mixed into World (see ../World.js): `this` is the World instance.

import { STR } from '../config.js';
import { DIST_PRE, DIST_SUF, cap, makeWord } from '../names.js';
import { BUSINESS, FACTORY_KINDS, MINISTRIES, POI_SUF, U, USES, WAREHOUSE_KINDS } from '../catalog/buildings.js';
import { STADIUMS } from '../catalog/stadiums.js';
import { hash3, rng } from '../util/hash.js';
import { clamp } from '../util/math.js';

export class CityPeopleMixin {
  // what a building is (use, incl. home form / industrial variant) and how it is built (structure)
  buildingKind(blk, B) {
    const use = B[5], fl = B[6], w = B[2] - B[0], d = B[3] - B[1], area = w * d, h = hash3(Math.round(B[0] * 10), Math.round(B[1] * 10), 991);
    let name = USES[use];
    if (use === U.HOUSE) name = fl === 1 ? (area > 260 ? 'Ranch bungalow' : 'Bungalow') : area > 430 ? 'Mansion'
      : blk.type === 'suburb' && blk.dens < 0.25 && area > 190 ? 'Villa' : Math.min(w, d) < 8.5 ? 'Townhouse' : h % 4 === 0 ? 'Duplex (two-family house)' : 'Detached house';
    else if (use === U.APT) name = fl <= 4 ? 'Low-rise apartment block' : fl <= 9 ? 'Apartment block' : fl <= 20 ? 'High-rise residential tower' : 'Residential skyscraper';
    else if (use === U.WAREHOUSE) name = WAREHOUSE_KINDS[h % WAREHOUSE_KINDS.length];
    else if (use === U.FACTORY) name = FACTORY_KINDS[h % FACTORY_KINDS.length];
    const structure = use === U.TELECOM || use === U.WTOWER ? 'Tower / mast' : use === U.HOUSE ? (fl === 1 ? 'Single-storey house' : `${fl}-storey house`)
      : fl === 1 && area > 1200 ? 'Single-storey hall / shed' : fl <= 3 ? 'Low-rise' : fl <= 9 ? 'Mid-rise' : fl <= 39 ? 'High-rise' : 'Skyscraper';
    return { name, structure: structure + (area > 5000 ? ', large footprint' : '') };
  }
  // population model: residents from the homes actually built (floor area ÷ living space per person)
  popModel(c) {
    if (c.pm) return c.pm;
    const n = this.cellRange(c), step = n > 24 ? 3 : n > 12 ? 2 : 1;
    let fa = 0, houses = 0, apts = 0, bld = 0, floors = 0, blocks = 0, shopsG = 0, hBase = 0, aptFA = 0;
    const hh = c.pop < 30000 ? 3.1 : c.pop < 1e6 ? 2.7 : 2.4;
    const types = {}, uses = new Array(USES.length).fill(0), kinds = {};
    for (let i = -n; i <= n; i += step) for (let j = -n; j <= n; j += step) {
      const cell = this.cell(c, i, j); if (!cell) continue;
      for (const b of this.blocks(c, cell)) {
        blocks++;
        if (!b.planned) types[b.type] = (types[b.type] || 0) + 1;
        for (const B of this.buildings(c, b)) {
        bld++; uses[B[5]]++; floors += B[6]; if (B[9]) shopsG++;
        if (B[5] === U.HOUSE || B[5] === U.APT || B[5] === U.WAREHOUSE || B[5] === U.FACTORY) { const nm = this.buildingKind(b, B).name; kinds[nm] = (kinds[nm] || 0) + 1; }
        if (B[5] === U.HOUSE) { houses++; fa += (B[2] - B[0]) * (B[3] - B[1]) * B[6]; hBase += this.houseBase(B, hh); }
        else if (B[5] === U.APT) { apts++; const a = (B[2] - B[0]) * (B[3] - B[1]) * (B[6] - B[9]); fa += a; aptFA += a; }
        }
      }
    }
    const k = step * step;
    for (const t in types) types[t] *= k;
    for (const t in kinds) kinds[t] *= k;
    // a house holds one household (two in a duplex); the rest of the population lives in the apartment blocks.
    // Towns without flats put bigger (extended) families in their houses instead.
    const HP = hBase * k, AF = aptFA * k;
    let houseScale = 1;
    if (!AF) houseScale = clamp(c.pop / Math.max(1, HP), 0.6, 2.5);
    else if (c.pop - HP < c.pop * 0.15) houseScale = Math.max(0.6, c.pop * 0.85 / Math.max(1, HP));
    const aptPop = Math.max(1, c.pop - HP * houseScale), aptM2pp = AF ? Math.max(10, AF / aptPop) : fa * k / c.pop;
    c.pm = { m2pp: fa * k / c.pop, floorArea: fa * k, houseScale, aptM2pp, houses: houses * k, apartments: apts * k, buildings: bld * k, floors: floors * k, blocks: blocks * k,
      mixed: shopsG * k, types, kinds, uses: uses.map(v => v * k), sampled: step > 1, hh };
    return c.pm;
  }
  // households in a house: duplexes hold two families, every other house one
  houseHouseholds(B) {
    const w = B[2] - B[0], d = B[3] - B[1], h = hash3(Math.round(B[0] * 10), Math.round(B[1] * 10), 991);
    return B[6] > 1 && w * d <= 430 && Math.min(w, d) >= 8.5 && h % 4 === 0 ? 2 : 1;
  }
  houseBase(B, hh) {
    const w = B[2] - B[0], d = B[3] - B[1], h = hash3(Math.round(B[0] * 10), Math.round(B[1] * 10), 991);
    return hh * (0.75 + ((h >>> 8) % 61) / 100) * this.houseHouseholds(B) + (w * d * B[6] > 600 ? 2 : 0);   // big houses: live-in staff / relatives
  }
  residents(c, B) {
    const pm = this.popModel(c);
    if (B[5] === U.HOUSE) return Math.max(1, Math.round(this.houseBase(B, pm.hh) * pm.houseScale));
    const fa = (B[2] - B[0]) * (B[3] - B[1]) * (B[6] - B[9]);
    return Math.max(1, Math.round(fa / pm.aptM2pp));
  }
  trees(c, blk) {
    if (blk.trees) return blk.trees;
    const out = [];
    const r = rng(blk.seed ^ 0x5eed);
    const [x0, y0, x1, y1] = blk.B;
    const area = (x1 - x0) * (y1 - y0);
    const per = blk.type === 'park' ? 200 : blk.type === 'cemetery' ? 600 : blk.type === 'vacant' ? 500 : blk.type === 'suburb' ? 260 : 900;
    const n = Math.min(1200, Math.floor(area / per));
    // realism guard: the whole crown stays inside its own block (never over a street, footpath edge or rail),
    // on dry land, off the river, and clear of every building and paved feature in the block
    const f = this.frame(c, blk), p = [0, 0], q = [0, 0];
    const bld = blk.type === 'suburb' || blk.type === 'vacant' ? this.buildings(c, blk) : [];
    const ex = blk.extra || {}, hard = (ex.sh || []).filter(s => !/^(grass|rough|infield|savanna|enclos)$/.test(s[0]));
    const railPts = blk.cell.nearRail ? this.blkRailPts(c, blk) : null;
    const M = 1.5;   // kerb / verge left free between the crown and the street
    const ok = (u, v, rad) => {
      if (u - rad < x0 + M || u + rad > x1 - M || v - rad < y0 + M || v + rad > y1 - M) return false;
      for (const o of bld) if (u + rad > o[0] - 1 && u - rad < o[2] + 1 && v + rad > o[1] - 1 && v - rad < o[3] + 1) return false;
      for (const o of hard) if (u + rad > o[2] && u - rad < o[4] && v + rad > o[3] && v - rad < o[5]) return false;
      for (const [du, dv] of [[0, 0], [rad, 0], [-rad, 0], [0, rad], [0, -rad]]) {
        this.rigid(f, u + du, v + dv, p);
        this.blkLocal(c, blk, p[0], p[1], q);
        if (q[0] - rad * 0.3 < blk.B[0] || q[0] + rad * 0.3 > blk.B[2] || q[1] - rad * 0.3 < blk.B[1] || q[1] + rad * 0.3 > blk.B[3]) return false;
        if (this.elev(p[0], p[1], 16) <= 0.001) return false;
        if (blk.cell.nearRiver && this.riverDist(p[0], p[1]) < 4) return false;
      }
      if (railPts) for (let k = 0; k < railPts.length; k += 2) if (Math.abs(railPts[k] - q[0]) < 12 + rad && Math.abs(railPts[k + 1] - q[1]) < 12 + rad) return false;
      return true;
    };
    for (let k = 0; k < n; k++) {
      const u = x0 + 4 + r() * (x1 - x0 - 8), v = y0 + 4 + r() * (y1 - y0 - 8), rad = 2.5 + r() * 3.5;
      if (ok(u, v, rad)) out.push([u, v, rad]);
      else if (ok(u, v, 2.2)) out.push([u, v, 2.2]);   // a smaller tree still fits
    }
    blk.trees = out;
    return out;
  }
  blockName(c, blk) {
    if (blk.name !== null) return blk.name;
    const suf = POI_SUF[blk.type];
    if (!suf) return (blk.name = '');
    const r = rng(blk.seed ^ 0xabc);
    const lang = this.countries[c.country].lang;
    if (blk.type === 'ministry') { const k = [...c.plan.entries()].filter(e => e[1] === 'ministry').findIndex(e => e[0] === blk.cell.i * 65536 + blk.cell.j); return (blk.name = 'Ministry of ' + MINISTRIES[Math.max(0, k) % MINISTRIES.length]); }
    if (blk.type === 'parliament') return (blk.name = 'National Parliament of ' + this.countries[c.country].name);
    if (blk.type === 'embassy') { const o = this.countries.filter(q => q.land > 0 && q.id !== c.country); return (blk.name = 'Embassy of ' + (o.length ? o[blk.seed % o.length].name : 'the Republic')); }
    if (blk.type === 'opera') return (blk.name = c.name + ' Opera House');
    if (blk.type === 'zoo') return (blk.name = c.name + ' Zoo');
    if (blk.type === 'racecourse') return (blk.name = c.name + ' Racecourse');
    if (blk.type === 'stadium') { const P = this.stadiumPlan(c, blk), w = cap(makeWord(lang, r, 2)), S = P ? STADIUMS[P.kind].suf : suf; return (blk.name = w + S[Math.floor(r() * S.length)]); }
    if (blk.type === 'market' && blk.central) blk.name = ['Grand Bazaar', 'Central Market', 'Old Market', c.name + ' Market'][Math.floor(r() * 4)];
    else if (blk.type === 'cityhall') blk.name = c.name + ' City Hall';
    else if (blk.type === 'trainstation') blk.name = c.name + suf[Math.floor(r() * suf.length)];
    else if (blk.type === 'busstation' && blk.cell.plan === 'busstation') blk.name = c.name + ' Central Bus Terminal';
    else blk.name = cap(makeWord(lang, r, 2)) + suf[Math.floor(r() * suf.length)];
    return blk.name;
  }
  businessName(c, blk, idx, kind) {
    const r = rng(hash3(blk.seed, idx, 0xb12));
    const word = cap(makeWord(this.countries[c.country].lang, r, r() < 0.6 ? 1 : 2));
    const k = BUSINESS[kind];
    return kind === 6 ? 'Hotel ' + word : kind === 10 ? word + ' Car Parts' : word + ' ' + k;
  }
  // floor-by-floor directory of a building: [{floors:'G', what:'...'}...]
  tenants(c, blk, idx) {
    const bl = this.buildings(c, blk)[idx];
    if (!bl) return [];
    const [, , , , , use, F, , biz, retail] = bl;
    const r = rng(hash3(blk.seed, idx, 0x7e7));
    const lang = this.countries[c.country].lang;
    const word = () => cap(makeWord(lang, r, r() < 0.6 ? 1 : 2));
    const pick = a => a[Math.floor(r() * a.length)];
    const SHOPS = ['Bakery', 'Pharmacy', 'Grocery', 'Café', 'Restaurant', 'Mobile shop', 'Clothing store', 'Barber', 'Bank branch',
      'Electronics store', 'Bookshop', 'Florist', 'Sweet shop', 'Optician', 'Shoe store', 'Fast food', 'Tea house', 'Laundry'];
    const UPPER = ['Dental clinic', 'Medical clinic', 'Gym', 'Language school', 'Coaching centre', 'Beauty salon', 'Law office',
      'Accounting firm', 'Travel agency', 'Insurance office', 'Yoga studio', 'Architects', 'Co-working space', 'Diagnostic lab'];
    const label = (a, b) => a === b ? (a === 1 ? 'Ground floor' : `Floor ${a - 1}`) : `${a === 1 ? 'G' : a - 1}–${b - 1}`;
    const L = (a, b) => ({ floors: label(a, b), a, b });
    const out = [];
    const shopUnits = (n) => {
      const list = [];
      if (biz >= 0) list.push(this.businessName(c, blk, idx, biz));
      while (list.length < n) list.push(word() + ' ' + pick(SHOPS));
      return list.join(' · ');
    };
    let f = 1;
    if (retail) {
      const units = use === U.HOUSE ? 1 : 1 + Math.floor(r() * 3);
      out.push({ ...L(1, 1), what: shopUnits(units) });
      f = 2;
      if (retail >= 2) { out.push({ ...L(2, 2), what: [word() + ' ' + pick(['Restaurant', 'Café', 'Fashion store', 'Food court']), r() < 0.5 ? word() + ' ' + pick(SHOPS) : null].filter(Boolean).join(' · ') }); f = 3; }
    }
    const rest = F - f + 1;
    if (rest <= 0) return out;
    if (use === U.HOUSE) out.push({ ...L(f, F), what: this.houseHouseholds(bl) === 2 ? `Duplex – 2 family homes (≈ ${this.residents(c, bl)} residents)` : `Family home (≈ ${this.residents(c, bl)} residents)` });
    else if (use === U.MALL) { for (let q = f; q <= F; q++) out.push({ ...L(q, q), what: q === F ? 'Food court & cinema' : `${8 + Math.floor(r() * 30)} shops` }); }
    else if (use === U.HOTEL) { out.push({ ...L(f, f), what: 'Reception, restaurant & bar' }); if (F > f) out.push({ ...L(f + 1, F), what: `${(F - f) * (14 + Math.floor(r() * 10))} guest rooms` }); }
    else if (use === U.GOV || use === U.MINISTRY) { out.push({ ...L(f, f), what: 'Public service desks' }); if (F > f) out.push({ ...L(f + 1, F), what: pick(['Tax & revenue', 'Land registry', 'Civil records', 'Planning department', 'Social services', 'Licensing office']) + ', ' + pick(['archives', 'IT department', 'legal unit', 'statistics office']) }); }
    else if (use === U.APT || use === U.SHOP) {
      if (rest >= 4 && r() < 0.35) { out.push({ ...L(f, f), what: word() + ' ' + pick(UPPER) }); f++; }
      const res = this.residents(c, bl), flats = Math.max(F - f + 1, Math.round(res / this.popModel(c).hh));
      out.push({ ...L(f, F), what: `Apartments (${flats} flats, ≈ ${res} residents)` });
    } else if (use === U.COMMERCIAL || use === U.OFFICE) {
      if (f === 1) { out.push({ ...L(1, 1), what: 'Lobby & reception' + (F >= 10 ? ', security desk' : '') }); f = 2; }
      if (f > F) return out;
      let top = F;
      const tall = F >= 25;
      if (rest >= 3 && r() < 0.6) { const n = Math.min(rest - 2, 1 + Math.floor(r() * 2)); out.push({ ...L(f, f + n - 1), what: word() + ' ' + pick(UPPER) }); f += n; }
      let topUse = null;
      if (tall && r() < 0.6) { topUse = pick(['Sky bar & restaurant', 'Observation deck', 'Rooftop restaurant']); top = F - 1; }
      if (top - f >= 6 && r() < 0.35) {
        const hf = Math.max(f, top - Math.floor((top - f) * (0.3 + r() * 0.3)));
        out.push({ ...L(f, hf - 1), what: `Offices – ${word()} ${pick(['Group', 'Holdings', 'Bank', 'Tech', 'Insurance', 'Partners'])}` });
        out.push({ ...L(hf, top), what: `Hotel ${word()} (${(top - hf + 1) * 18} rooms)` });
      } else if (top >= f) out.push({ ...L(f, top), what: `Offices – ${1 + Math.floor((top - f + 1) * (1 + r() * 2))} companies` });
      if (topUse) out.push({ ...L(F, F), what: topUse });
    } else return [];
    return out;
  }
  // address of a point (local coords) on the nearest arterial
  address(c, cell, lx, ly) {
    const d = [ly - cell.y0, cell.x1 - lx, cell.y1 - ly, lx - cell.x0];
    let k = 0; for (let q = 1; q < 4; q++) if (d[q] < d[k]) k = q;
    const vertical = k === 1 || k === 3;
    const idx = k === 0 ? cell.j : k === 1 ? cell.i + 1 : k === 2 ? cell.j + 1 : cell.i;
    const along = vertical ? ly : lx;
    const no = Math.max(1, Math.round((along + 20000) / 12) * 2 % 400 + (k === 1 || k === 2 ? 1 : 0));
    return { street: this.streetName(c, vertical, idx), no, side: k };
  }
  // full postal address of a building (or block): the arterial its entrance faces, house number, district, postcode, city, country
  postal(c, blk, bl) {
    const base = this.postal1(c, blk, bl);
    if (!bl) return base;
    // two buildings on one plot (front & rear) share the street number: 106A, 106B ...
    const L = this.buildings(c, blk), same = [];
    for (const o of L) if (this.postal1(c, blk, o, true) === base.no) same.push(o);
    if (same.length > 1) {
      const k = same.indexOf(bl);
      base.no = base.no + String.fromCharCode(65 + Math.max(0, k) % 26);
      base.line1 = `${base.no} ${base.street}`;
      base.full = `${base.line1}, ${base.line2}, ${base.country}`;
    }
    return base;
  }
  postal1(c, blk, bl, numOnly) {
    const cl = blk.cell, L = blk.L, pad = blk.pad || L;
    // does side s (0:y0 1:x1 2:y1 3:x0) of the block lie on an arterial?
    const onArt = s => pad[(s + 1) % 4] !== L[(s + 1) % 4];
    const lx = bl ? (bl[0] + bl[2]) / 2 : (blk.B[0] + blk.B[2]) / 2, ly = bl ? (bl[1] + bl[3]) / 2 : (blk.B[1] + blk.B[3]) / 2;
    let ad;
    if (blk.own) {      // a plot area faces one street: a main road of the cell, or a side street with a name of its own
      const id = blk.street === undefined ? -1 : blk.street, s = id <= -10 ? -10 - id : -1, vertical = s === 1 || s === 3, idx = s === 0 ? cl.j : s === 1 ? cl.i + 1 : s === 2 ? cl.j + 1 : cl.i;
      const along = vertical ? ly : lx;
      ad = { street: s >= 0 ? this.streetName(c, vertical, idx) : this.sideStreetName(c, cl, id), no: s >= 0 ? 2 * Math.max(1, Math.round((along + c.R * 1.6) / 9)) - (s === 1 || s === 2 ? 1 : 0) : 1 + Math.round(Math.abs(lx - cl.x0 + ly - cl.y0) / 6), side: bl ? bl[7] : blk.front };
    }
    const s = bl && onArt(bl[7]) ? bl[7] : onArt(blk.front) ? blk.front : -1;
    if (ad) { /* named above */ } else if (s >= 0) {
      const vertical = s === 1 || s === 3, idx = s === 0 ? cl.j : s === 1 ? cl.i + 1 : s === 2 ? cl.j + 1 : cl.i;
      const along = vertical ? ly : lx;
      // numbered from where the avenue starts at the city edge, odd on one side, even on the other
      ad = { street: this.streetName(c, vertical, idx), no: 2 * Math.max(1, Math.round((along + c.R * 1.6) / 9)) - (s === 1 || s === 2 ? 1 : 0), side: s };
    } else {
      // an inner block: it faces one of the cell's own side streets, which gets its own name
      const fs = bl ? bl[7] : blk.front, vertical = fs === 1 || fs === 3;
      const edge = fs === 0 ? L[1] - STR : fs === 1 ? L[2] + STR : fs === 2 ? L[3] + STR : L[0] - STR;
      const key = hash3(Math.round(edge / 4), vertical ? cl.i : cl.j, c.ns + (vertical ? 811 : 812));
      const r = rng(key), lang = this.countries[c.country].lang;
      const street = cap(makeWord(lang, r, 2)) + ' ' + ['Lane', 'Close', 'Mews', 'Row', 'Passage', 'Court'][Math.floor(r() * 6)];
      const along = vertical ? ly : lx;
      const start = vertical ? cl.y0 : cl.x0;
      ad = { street, no: 2 * Math.max(1, Math.round((along - start) / 6)) - (fs === 1 || fs === 2 ? 1 : 0), side: fs };
    }
    if (numOnly) return ad.no;
    const p = [0, 0];
    this.blkWorld(c, blk, lx, ly, p);
    const d = this.districtAt(c, p[0], p[1]);
    const country = this.countries[c.country];
    const h = hash3(c.ns, d ? d.i * 131 + d.j : 0, 0x9057);
    const postcode = String(10 + (hash3(c.ns, 7, 0x9057) % 89)) + String(h % 1000).padStart(3, '0');
    const line1 = `${ad.no} ${ad.street}`;
    const line2 = `${d ? d.name + ', ' : ''}${postcode} ${c.name}`;
    return { no: ad.no, street: ad.street, district: d ? d.name : '', postcode, city: c.name, country: country.name, line1, line2, full: `${line1}, ${line2}, ${country.name}` };
  }
  districts(c) {
    if (c.districts) return c.districts;
    const D = 1500, n = Math.ceil(c.R * (c.sat ? 1.45 : 1.2) / D), out = [], lang = this.countries[c.country].lang, p = [0, 0];
    if (c.sat) for (const s of c.sat) {
      this.toWorld(c, s.x, s.y, p);
      if (this.elev(p[0], p[1], 12) > 0) out.push({ x: p[0], y: p[1], name: s.name, i: 9999, j: out.length, sat: true });
    }
    for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
      const r = rng(hash3(i, j, c.ns + 77));
      const lx = (i + 0.25 + r() * 0.5) * D, ly = (j + 0.25 + r() * 0.5) * D;
      if (this.density(c, lx, ly) < 0.12) continue;
      if (c.sat && c.sat.some(s => Math.hypot(lx - s.x, ly - s.y) < s.r * 1.1)) continue;
      this.toWorld(c, lx, ly, p);
      if (this.elev(p[0], p[1], 12) <= 0) continue;
      const pre = DIST_PRE[Math.floor(r() * DIST_PRE.length)];
      const name = pre + cap(makeWord(lang, r, 1 + (r() < 0.6 ? 1 : 0))) + DIST_SUF[Math.floor(r() * DIST_SUF.length)];
      const q = this.quarterAt(c, lx, ly);
      out.push({ x: p[0], y: p[1], name, i, j, quarter: q.name, qtype: q.type });
    }
    c.districts = out;
    return out;
  }
  districtAt(c, x, y) {
    let best = null, bd = 1e30;
    for (const d of this.districts(c)) { const dd = Math.hypot(d.x - x, d.y - y); if (dd < bd) { bd = dd; best = d; } }
    return best;
  }
}
