// Props: the small things that fill the ground between buildings, on pavements, in settlements and out in the country.
// Mixed into World (see ../World.js): `this` is the World instance. What things there are: ../catalog/props.js,
// what belongs together: ../catalog/scenes.js. This part only decides where they stand; drawing them is up to the engine.
//
// Every prop is [id, x, y, ux, uy, scale, hash]: the item PROP_LIST[id] with its middle at world (x, y), its width along
// (ux, uy) and its front towards (-uy, ux); propVariant(item, hash) gives its id, shape, colours and name.

import { lookIn, lotChargers, plotRows, putRow } from './vehicles.js';
import { CL } from '../catalog/landcover.js';
import { FAC } from '../catalog/buildings.js';
import { EACH_ITS_OWN, MANNERS, ORDER } from '../catalog/formations.js';
import { GATHERINGS } from '../catalog/gatherings.js';
import { PROPS, PROP_LIST } from '../catalog/props.js';
import { CLIMATE, EXTRAS, GRAVES, GROUP_SCENE, HOUSE_SCENE, KERB_CARS, PLACE_SCENE, SCENES, STREET, STREET_TREES, TYPE_SCENE } from '../catalog/scenes.js';
import { hash3, rng } from '../util/hash.js';
import { clamp } from '../util/math.js';

const TAU = Math.PI * 2, MAX_BLOCK = 900, MAX_PLACE = 2200, MAX_STREET = 9000;
const CHAIN = /^(fuelpump|evrapid|vacpoint|carwash|airpump|flagpole)$/;      // what a chain paints in its colours
export const PROP_CELL = 512;                 // size of a cell of countryProps (m)
const SOFT = /^(grass|rough|pad|padTop|gravel|yard|savanna|fair)$/;          // ground shapes things may stand on
const PUBLIC = /^(park|plaza|parkmid|school|campus|health|civic|culture|transit|officefront|stadium|zoo|fair|botanic|cemetery|verge)$/;
const inPoly = (K, x, y) => { let c = false; for (let i = 0, j = K.length - 1; i < K.length; j = i++) { const a = K[i], b = K[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const segDist = (x, y, ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, f = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1); return Math.hypot(x - ax - dx * f, y - ay - dy * f); };
const pick = (R, list, w) => { let t = 0; for (const q of list) t += w(q); if (!(t > 0)) return null; let x = R() * t; for (const q of list) { x -= w(q); if (x <= 0) return q; } return list[list.length - 1]; };

// a piece of ground in its own axes (u, v): remembers what stands where, so nothing is put on top of something else
class Ground {
  constructor() { this.m = new Map(); }
  add(u0, v0, u1, v1, wall = false) {
    const b = [u0, v0, u1, v1, wall];
    for (let j = Math.floor(v0 / 8); j <= Math.floor(v1 / 8); j++) for (let i = Math.floor(u0 / 8); i <= Math.floor(u1 / 8); i++) { const k = i * 100003 + j; let L = this.m.get(k); if (!L) this.m.set(k, L = []); L.push(b); }
  }
  hit(u0, v0, u1, v1, walls = false) {
    for (let j = Math.floor(v0 / 8); j <= Math.floor(v1 / 8); j++) for (let i = Math.floor(u0 / 8); i <= Math.floor(u1 / 8); i++) {
      const L = this.m.get(i * 100003 + j);
      if (L) for (const b of L) if ((!walls || b[4]) && b[0] < u1 && b[2] > u0 && b[1] < v1 && b[3] > v0) return true;
    }
    return false;
  }
  // a strip from (a, b) to (d, e), w wide
  strip(a, b, d, e, w) {
    if (Math.abs(a - d) < 0.01 || Math.abs(b - e) < 0.01) { this.add(Math.min(a, d) - w / 2, Math.min(b, e) - w / 2, Math.max(a, d) + w / 2, Math.max(b, e) + w / 2); return; }
    const n = Math.max(1, Math.ceil(Math.hypot(d - a, e - b) / Math.max(1, w)));
    for (let k = 0; k <= n; k++) { const u = a + (d - a) * k / n, v = b + (e - b) * k / n; this.add(u - w / 2, v - w / 2, u + w / 2, v + w / 2); }
  }
}

export class PropsMixin {
  // ---------------------------------------------------------------- taste: climate, wealth, and what a country and a city like
  propTaste(x, y, country, city, aff = 0.5) {
    const T = this.temp(x, y, 0.05), M = this.moist(x, y);
    const is = { hot: T > 0.7, warm: T > 0.52, mild: T > 0.25 && T < 0.8, cool: T < 0.5, cold: T < 0.24, dry: M < -0.03, wet: M > -0.08, rich: aff > 0.55, poor: aff < 0.4, any: true };
    const S = this.S, memo = new Map(), h01 = (a, b) => hash3(a, b, S + 0x9a0) / 4294967296;
    let n = 0; const code = s => { let k = 7; for (let i = 0; i < s.length; i++) k = k * 31 + s.charCodeAt(i) | 0; return k; };
    return { T, M, is, aff, country, city, n,
      // how much more (or less) this place likes a scene or an item than others do
      like(key, spread) { let v = memo.get(key + spread); if (v === undefined) { const k = code(key); v = Math.exp((h01(k, country) - 0.5) * spread + (h01(k + 1, city) - 0.5) * spread * 0.6); memo.set(key + spread, v); } return v; },
      grows(key) { const c = CLIMATE[key]; return !c || is[c]; },
      scene(list, R) { return pick(R, SCENES[list], s => s.clim.every(c => is[c]) ? s.w * this.like(s.key, 2.4) : 0); } };
  }
  // ---------------------------------------------------------------- putting things down on one piece of ground
  // f = frame { ox, oy, cx, cy, ux, uy } from (u, v) to the world; ok(x, y) = extra test at a world point (dry, off the rails)
  _propBed(f, taste, seed, max, ok) {
    const G = new Ground(), out = [], q = [0, 0], self = this;
    const bed = { G, out, taste, full: () => out.length >= max,
      // an item exactly there, for things laid out by a plan; dry = no river, track or edge of the block there
      set(it, u, v, rot, look) { self.rigid(f, u, v, q); const x = q[0], y = q[1]; if (ok && !ok(x, y, 0.2)) return; const co = Math.cos(rot), si = Math.sin(rot); out.push([it.id, x, y, f.ux * co - f.uy * si, f.uy * co + f.ux * si, 1, look === undefined ? hash3(Math.round(x * 10), Math.round(y * 10), seed + it.id) : look]); },
      dry(u, v, r) { self.rigid(f, u, v, q); return !ok || ok(q[0], q[1], r); },
      // the item with its middle at (u, v), turned by `rot` (radians, 0 = front towards +v); rect = where all of it must be
      put(it, u, v, rot, R, rect, pub = false, walls = false, look) {
        if (!it || out.length >= max || !taste.grows(it.key)) return false;
        const s = it.natural ? 0.75 + R() * 0.55 : 1, bx = bed.fits(it, u, v, rot, s, rect, walls); if (!bx) return false;
        // things a town buys come from one catalogue: the same bench and bin all over
        bed.place(it, u, v, rot, s, bx, pub && !it.natural && R() < 0.8 ? hash3(taste.city, it.id, 0x9a7) : look); return true;
      },
      // the ground an item takes there as boxes, or null if it is not free
      fits(it, u, v, rot, s, rect, walls = false) {
        const G = bed.G, co = Math.cos(rot), si = Math.sin(rot), tr = it.natural && it.h > 2.5 ? 0.55 : 1;
        const hu = (Math.abs(co) * it.rx + Math.abs(si) * it.rz) * s, hv = (Math.abs(si) * it.rx + Math.abs(co) * it.rz) * s;
        if (rect && (u - hu < rect[0] || u + hu > rect[2] || v - hv < rect[1] || v + hv > rect[3])) return null;
        // a long thing that stands askew is several short boxes: one box round all of it would claim twice its ground
        const lo = Math.max(it.rx, it.rz), sh = Math.min(it.rx, it.rz), n = Math.abs(co * si) > 0.1 && lo > sh * 1.3 ? Math.min(5, Math.ceil(lo / Math.max(sh, 0.25))) : 1, bx = [];
        if (n === 1) bx.push([u, v, hu * tr + 0.12, hv * tr + 0.12]);
        else {
          const X = it.rx >= it.rz, ax = X ? co : -si, ay = X ? si : co, hl = lo * s / n;
          for (let k = 0; k < n; k++) { const t = lo * s * ((2 * k + 1) / n - 1); bx.push([u + ax * t, v + ay * t, (Math.abs(ax) * hl + Math.abs(ay) * sh * s) * tr + 0.12, (Math.abs(ay) * hl + Math.abs(ax) * sh * s) * tr + 0.12]); }
        }
        if (bx.some(o => G.hit(o[0] - o[2], o[1] - o[3], o[0] + o[2], o[1] + o[3], walls)) || (tr < 1 && G.hit(u - hu, v - hv, u + hu, v + hv, true))) return null;
        self.rigid(f, u, v, q); return ok && !ok(q[0], q[1], Math.max(hu, hv)) ? null : bx;
      },
      place(it, u, v, rot, s, bx, look) {
        const co = Math.cos(rot), si = Math.sin(rot); self.rigid(f, u, v, q); const x = q[0], y = q[1];
        for (const o of bx) bed.G.add(o[0] - o[2], o[1] - o[3], o[0] + o[2], o[1] + o[3]);
        out.push([it.id, x, y, f.ux * co - f.uy * si, f.uy * co + f.ux * si, s, look === undefined ? hash3(Math.round(x * 10), Math.round(y * 10), seed + it.id) : look]);
      },
      // somewhere in rect, the way this kind of item stands: open, against an edge, against a wall
      somewhere(it, rect, R, o = {}) {
        if (!it) return false;
        const [u0, v0, u1, v1] = rect, w = u1 - u0, d = v1 - v0, tries = o.tries || 5, walls = o.walls || [];
        for (let t = 0; t < tries; t++) {
          let side, u, v;
          if (it.where === 'w' && walls.length) {
            const B = walls[Math.floor(R() * walls.length)]; side = Math.floor(R() * 4);
            const e = it.rz + 0.26, s = R();
            [u, v] = side === 0 ? [B[0] + s * (B[2] - B[0]), B[3] + e] : side === 1 ? [B[0] - e, B[1] + s * (B[3] - B[1])] : side === 2 ? [B[0] + s * (B[2] - B[0]), B[1] - e] : [B[2] + e, B[1] + s * (B[3] - B[1])];
          } else if (it.where === 'e' || it.where === 'w') {
            const E = o.edges || [0, 1, 2, 3]; side = E[Math.floor(R() * E.length)]; const e = it.rz + 0.45, s = R();
            [u, v] = side === 0 ? [u0 + s * w, v0 + e] : side === 1 ? [u1 - e, v0 + s * d] : side === 2 ? [u0 + s * w, v1 - e] : [u0 + e, v0 + s * d];
          } else { side = Math.floor(R() * 4); u = u0 + R() * w; v = v0 + R() * d; }
          const rot = it.where === 'n' ? R() * TAU : side * Math.PI / 2 + ((MANNERS[it.key] || {}).how === 'strewn' ? (R() - 0.5) * 2 : 0);
          if (bed.put(it, u, v, rot, R, rect, o.pub, false, o.look)) return true;
        }
        return false;
      },
      order(scene) { return scene.sorted || (scene.sorted = scene.items.map((q, i) => [q, (MANNERS[q[0]] ? ORDER[MANNERS[q[0]].how] : PROPS[q[0]].big ? 3.5 : 6) + i * 0.001]).sort((a, b) => a[1] - b[1]).map(q => q[0])); },
      // several of one kind set out together, the way that kind stands (catalog/formations.js). rect = the ground, part = the piece of it this round is about
      group(it, M, rect, part, R, o) {
        const how = M.how === 'gate' && !o.door ? 'edge' : M.how, { gap } = M, P = Math.PI / 2, many = M.n0 + Math.floor(R() * (M.n1 - M.n0 + 1)), mate = M.mate && PROPS[M.mate], out0 = out.length;
        // sets as many of the spots [u, v, turn] as fit from the first on; none if that is fewer than `least`
        const set = (spots, least, own) => {
          const fit = []; for (const [u, v, rot] of spots) { const s = it.natural ? 0.75 + R() * 0.45 : 1, b = bed.fits(it, u, v, rot, s, rect); if (b) fit.push([u, v, rot, s, b]); else if (!own) break; }
          if (fit.length < least || out.length + fit.length > max) return null; for (const [u, v, rot, s, b] of fit) bed.place(it, u, v, rot, s, b, o.look); return fit;
        };
        // the sides of `r` as [middle line start u, v, along, inwards, length, turn]; e = how far in from the edge
        const side = (r, k, e) => [[r[0], r[1] + e, 1, 0, r[2] - r[0], 0], [r[2] - e, r[1], 0, 1, r[3] - r[1], P], [r[0], r[3] - e, 1, 0, r[2] - r[0], 2 * P], [r[0] + e, r[1], 0, 1, r[3] - r[1], 3 * P]][k];
        const around = L => { const a = Math.floor(R() * L.length); return [...L.slice(a), ...L.slice(0, a)]; };
        if (how === 'focus') { const [u0, v0, u1, v1] = part; return it.rx * 2 < (u1 - u0) * 0.8 && it.rz * 2 < (v1 - v0) * 0.8 ? set([[(u0 + u1) / 2, (v0 + v1) / 2, Math.floor(R() * 4) * P]], 1) : null; }
        if (how === 'door' || how === 'gate') {
          if (!o.door) return bed.somewhere(it, part, R, o);
          const [u, v, du, dv, far, w] = o.door, turn = Math.atan2(-du, dv), e = how === 'door' ? it.rz + 0.35 : far - it.rz - 0.5, a = w / 2 + it.rx + 0.3; if (e < it.rz) return null;
          const at = k => [u + du * e - dv * a * k, v + dv * e + du * a * k, turn]; return how === 'door' ? set([at(1), at(-1)], 2) : set([at(1)], 1) || set([at(-1)], 1);
        }
        if (how === 'clump') {      // shoulder to shoulder, the first one near an edge
          const k = around(o.edges || [0, 1, 2, 3])[0], [a, b, ax, ay, L] = side(part, k, it.rz * 1.25 + 0.1), s = R() * L, u = a + ax * s, v = b + ay * s, m = Math.max(it.rx, it.rz) * 1.35, S = [];
          for (let i = 0; i < many * 2; i++) { const t = i * 2.4 + s, r = m * Math.sqrt(i) * 1.25; S.push([u + Math.cos(t) * r * (ax ? 1.5 : 0.8), v + Math.sin(t) * r * (ay ? 1.5 : 0.8), R() * TAU]); }
          let n = 0; for (const q of S) if (n < many && bed.put(it, ...q, R, rect)) n++; return n;
        }
        if (how === 'ring') {
          const c = [part[0] + (0.3 + 0.4 * R()) * (part[2] - part[0]), part[1] + (0.3 + 0.4 * R()) * (part[3] - part[1])]; if (!set([[...c, 0]], 1) || !mate) return null;
          const r = Math.max(it.rx, it.rz) + mate.rz + 0.7, n = Math.min(many, Math.floor(TAU * r / (mate.rx * 2 + 0.3)));
          for (let i = 0; i < n; i++) { const t = i / n * TAU; bed.put(mate, c[0] + Math.cos(t) * r, c[1] + Math.sin(t) * r, t + P, R, rect, false, false, o.look); } return n;
        }
        const deep = how === 'side', pw = (deep ? it.rz : it.rx) * 2 + Math.max(gap, how === 'border' ? 0 : 0.26), w = part[2] - part[0], d = part[3] - part[1];
        if (how === 'grid') {
          const ph = it.rz * 2 + Math.max(gap, 0.26), turn = w >= d ? 0 : P, A = turn ? ph : pw, B = turn ? pw : ph;
          let nu = Math.min(Math.floor(w / A), Math.ceil(Math.sqrt(many * (w >= d ? 1.6 : 0.6)))), nv = nu && Math.min(Math.floor(d / B), Math.max(1, Math.round(many / nu)));
          for (let t = 0; t < 5 && nu > 0 && nv > 0; t++) {
            const u = part[0] + A / 2 + R() * (w - nu * A), v = part[1] + B / 2 + R() * (d - nv * B), S = []; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) S.push([u + i * A, v + j * B, turn]);
            if (set(S, Math.max(1, Math.ceil(S.length * 0.75)), true)) return true; if (t > 1) { if (nu > 1) nu--; else nv--; }
          }
          return null;
        }
        // all kinds of rows: a line to stand on, its length, and which way they face
        const real = how === 'border' || how === 'line', E = real && o.border ? (o.edges || [0, 1, 2, 3]).filter(k => o.border.includes(k)) : o.edges || [0, 1, 2, 3], lines = [];
        if (how === 'wall' && o.walls && o.walls.length) { const B = o.walls[Math.floor(R() * o.walls.length)]; for (const k of around([0, 1, 2, 3])) { const l = side(B, k, -it.rz - 0.26); l[5] += 2 * P; lines.push(l); } }
        else if (how === 'row') { const across = w >= d ? 0 : 1; for (let t = 0; t < 3; t++) { const l = side(part, across, 0), m = it.rz + R() * Math.max(0, (across ? w : d) - it.rz * 2); if (across) l[0] = part[0] + m; else l[1] = part[1] + m; if (R() < 0.5) l[5] += 2 * P; lines.push(l); } }
        else for (const k of around(E)) lines.push(side(real ? rect : part, k, (deep ? it.rx : it.rz) + 0.3));
        for (const [a, b, ax, ay, L, turn] of lines) for (let t = 0; t < 2; t++) {
          const n = Math.min(many, Math.floor((L - 0.1) / pw)); if (n < 1) break;
          const s0 = pw / 2 + R() * (L - n * pw), rot = turn + (deep ? P : 0), S = []; for (let i = 0; i < n; i++) S.push([a + ax * (s0 + i * pw), b + ay * (s0 + i * pw), rot]);
          const got = set(S, Math.min(M.n0, real ? 99 : n)); if (!got) continue;
          if (mate) { const e = got.length * pw - pw / 2 + (gap - Math.max(gap, 0.26)) / 2 + mate.rx + 0.05; bed.put(mate, a + ax * (s0 + e - (pw - it.rx * 2) / 2 + 0.15), b + ay * (s0 + e - (pw - it.rx * 2) / 2 + 0.15), turn, R, rect, false, false, hash3(taste.city, mate.id, 0x9a7)); }
          return true;
        }
        return out.length > out0;
      },
      // one scene dealt out over rect
      deal(scene, rect, R, o = {}) {
        if (!scene) return;
        const w = rect[2] - rect[0], d = rect[3] - rect[1]; if (w < 0.9 || d < 0.9) return;
        const A = w * d * (o.share || 1), want = A / scene.per * (0.65 + 0.6 * R()), n = Math.floor(want) + (R() < want % 1 ? 1 : 0), size = Math.sqrt(scene.per) * 1.7;
        const had = {}, most = (M, key) => M.n1 === 1 || M.how === 'door' || M.how === 'side' || key === 'bikehoops' ? 1 : (M.how === 'clump' ? 3 : 1) + Math.floor(w * d / 500);      // so many groups of one kind on one ground
        for (let k = 0; k < Math.min(n, 400) && out.length < max; k++) {
          // things of one round stand near each other
          const cu = rect[0] + R() * w, cv = rect[1] + R() * d, part = w > size * 1.4 || d > size * 1.4 ? [Math.max(rect[0], cu - size / 2), Math.max(rect[1], cv - size / 2), Math.min(rect[2], cu + size / 2), Math.min(rect[3], cv + size / 2)] : rect;
          for (const [key, p, times] of bed.order(scene)) {
            const it = PROPS[key], M = MANNERS[key], pr = p * clamp(taste.like(key, 1.8), 0.25, 1.8), loose = it.where === 'o' || it.where === 'n' ? part : rect; if (!taste.grows(key)) continue;
            // a household or a firm has one kind of everything it bought; a town one kind all over
            const look = it.natural || EACH_ITS_OWN.test(key) ? undefined : o.pub ? hash3(taste.city, it.id, 0x9a7) : hash3(seed, it.id, Math.round(rect[0]) * 31 + Math.round(rect[1])), o2 = { ...o, look, pub: false };
            if (!M || M.how === 'strewn') { for (let t = 0; t < times; t++) if (R() < pr) bed.somewhere(it, loose, R, o2); continue; }
            if ((had[key] || 0) >= most(M, key)) continue; const before = out.length;
            if (M.n1 === 1 || M.how === 'door') { if (R() < pr) bed.group(it, M, rect, loose, R, o2); if (out.length > before) had[key] = (had[key] || 0) + 1; continue; }
            const mean = (M.n0 + M.n1) / 2; if (R() < Math.min(0.9, pr * times * 1.7 / Math.sqrt(mean) / 1.2)) bed.group(it, M, rect, loose, R, o2);      // fewer groups than there were single things, but whole ones
            if (out.length > before) had[key] = (had[key] || 0) + 1;
          }
        }
      },
      // a big ground as a patchwork: every patch of it another scene of the list
      patches(list, rect, R, size, o) {
        const w = rect[2] - rect[0], d = rect[3] - rect[1], nu = Math.max(1, Math.round(w / size)), nv = Math.max(1, Math.round(d / size)), share = Math.min(1, max / Math.max(1, w * d / 16)), L = [];
        for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) L.push([rect[0] + w * i / nu, rect[1] + d * j / nv, rect[0] + w * (i + 1) / nu, rect[1] + d * (j + 1) / nv]);
        L.forEach((r, k) => { const i = k % nu, j = Math.floor(k / nu), on = [j === 0, i === nu - 1, j === nv - 1, i === 0]; bed.deal(taste.scene(list, R), r, R, { ...o, share, border: [0, 1, 2, 3].filter(e => on[e]) }); });
      },
    };
    return bed;
  }
  // ---------------------------------------------------------------- one city block
  // strips [u0, v0, u1, v1, width, direction out of the gate] of the paths of a park or cemetery: from its gates (or the middle of each side) to the centre, and a round
  greenPaths(c, b) {
    const [x0, y0, x1, y1] = b.B, w = x1 - x0, h = y1 - y0, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, P = [];
    if (w < 16 || h < 16) return P;
    let doors = []; for (const s of this.boundaries(c, b).segs) for (const g of s.gates) { const L = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) || 1, f = (g.s0 + g.s1) / 2 / L; doors.push([s.a[0] + (s.b[0] - s.a[0]) * f, s.a[1] + (s.b[1] - s.a[1]) * f]); }
    if (!doors.length) doors = [[cx, y0], [x1, cy], [cx, y1], [x0, cy]];
    for (const d of doors) { const s = [Math.abs(d[1] - y0), Math.abs(d[0] - x1), Math.abs(d[1] - y1), Math.abs(d[0] - x0)], k = s.indexOf(Math.min(...s)); P.push([d[0], d[1], cx, cy, 2.4, [[0, -1], [1, 0], [0, 1], [-1, 0]][k]]); }
    if (b.type === 'cemetery') { P.push([cx, y0 + 4, cx, y1 - 4, 2.4], [x0 + 4, cy, x1 - 4, cy, 2.4]); return P; }
    if (w > 45 && h > 45) { const n = 24, at = k => [cx + Math.cos(k / n * TAU) * w * 0.36, cy + Math.sin(k / n * TAU) * h * 0.36]; for (let k = 0; k < n; k++) P.push([...at(k), ...at(k + 1), 2.2]); }      // the round
    return P;
  }
  blockProps(c, b) {
    const C = this._propB || (this._propB = new WeakMap()); if (C.has(b)) return C.get(b);
    const t = b.type, B = b.B, [x0, y0, x1, y1] = B, W = x1 - x0, D = y1 - y0, R = rng(hash3(b.seed, 0x9a1, this.S)), f = this.frame(c, b);
    if (W < 6 || D < 6) { C.set(b, []); return []; }
    const list = this.buildings(c, b), bd = this.boundaries(c, b), pl0 = bd.plots[0], taste = this.propTaste(c.x, c.y, c.country, c.ns, pl0 && pl0.aff !== undefined ? pl0.aff : 0.5);
    const rail = b.cell.nearRail ? this.blkRailPts(c, b) : null, wet = b.cell.nearRiver, q = [0, 0];
    const ok = (x, y, r) => {
      this.blkLocal(c, b, x, y, q); if (q[0] < x0 + 0.3 || q[0] > x1 - 0.3 || q[1] < y0 + 0.3 || q[1] > y1 - 0.3) return false;      // a straight frame on a bent street grid
      if (rail) for (let k = 0; k < rail.length; k += 2) if (Math.abs(rail[k] - q[0]) < 8 + r && Math.abs(rail[k + 1] - q[1]) < 8 + r) return false;
      return !(wet && this.riverDist(x, y) < 4 + r);
    };
    const bed = this._propBed(f, taste, b.seed, MAX_BLOCK, ok), { G, out } = bed;
    // how far it is from (u, v) straight on along (du, dv) to the pavement of the street (99: too far for a car to cross)
    let ring; bed.reach = (u, v, du, dv) => {
      if (ring === undefined) { this.rigid(f, (x0 + x1) / 2, (y0 + y1) / 2, q); const n = b.own && b.cell && b.cell.net; ring = n ? (n.polys.find(o => inPoly(o.K, q[0] - c.x, q[1] - c.y)) || {}).K || null : null; }
      if (!ring) return 0; for (let L = 0; L < 14; L++) { this.rigid(f, u + du * (L + 0.8), v + dv * (L + 0.8), q); if (!inPoly(ring, q[0] - c.x, q[1] - c.y)) return L; } return 99;
    };
    for (const o of list) G.add(o[0] - 0.1, o[1] - 0.1, o[2] + 0.1, o[3] + 0.1, true);
    const ex = b.extra || {};
    for (const s of ex.sh || []) if (!SOFT.test(s[0])) G.add(s[2] - 0.3, s[3] - 0.3, s[4] + 0.3, s[5] + 0.3, true);
    const park = this.carLot(c, b);
    for (const a of [ex.lot, park && park.lane, ex.field, ex.platforms, ...(ex.lines || []), ...(ex.stalls || [])]) if (a) G.add(a[0], a[1], a[2], a[3], true);
    if (t === 'parking') G.add(x0 + 2, y0 + 2, x1 - 2, y1 - 2, true);
    const SP = t === 'stadium' && this.stadiumPlan(c, b);
    if (SP) {      // the bowl with its ring road, the roads, car parks and training grounds
      G.add(SP.cx - SP.a, SP.cy - SP.b, SP.cx + SP.a, SP.cy + SP.b, true);
      for (const g of SP.segs) { const D = SP.dr + SP.road + 0.5, X = [g.x0, g.x1, g.x0 + g.nx0 * D, g.x1 + g.nx1 * D], Y = [g.y0, g.y1, g.y0 + g.ny0 * D, g.y1 + g.ny1 * D]; G.add(SP.cx + Math.min(...X), SP.cy + Math.min(...Y), SP.cx + Math.max(...X), SP.cy + Math.max(...Y), true); }
      for (const r of SP.roads) G.strip(...r); for (const a of [...SP.lots, ...SP.pitches, ...SP.courts]) G.add(a[0] - 1, a[1] - 1, a[2] + 1, a[3] + 1, true);
      for (const [u, v] of SP.masts) G.add(u - 1.5, v - 1.5, u + 1.5, v + 1.5, true);
    }
    if (/^(park|cemetery|vacant|suburb|plaza)$/.test(t)) for (const o of this.trees(c, b)) G.add(o[0] - 0.7, o[1] - 0.7, o[0] + 0.7, o[1] + 0.7);
    // ways that stay clear: driveways, gates and front doors
    const drives = new Map(), cars = ['carhatch', 'carsaloon', 'carestate', 'carsuv', 'carpickup', 'carcity', 'carvan', 'motorbike'];
    for (const s of bd.segs) {
      const L = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) || 1, hor = Math.abs(s.a[1] - s.b[1]) < Math.abs(s.a[0] - s.b[0]);
      const pl = bd.plots[s.plot], o = pl && pl.bi >= 0 ? list[pl.bi] : null;
      // the wall or fence itself
      if (hor) G.add(Math.min(s.a[0], s.b[0]), s.a[1] - 0.3, Math.max(s.a[0], s.b[0]), s.a[1] + 0.3); else G.add(s.a[0] - 0.3, Math.min(s.a[1], s.b[1]), s.a[0] + 0.3, Math.max(s.a[1], s.b[1]));
      for (const g of s.gates) {
        const e = (g.s0 + g.s1) / 2 / L, u = s.a[0] + (s.b[0] - s.a[0]) * e, v = s.a[1] + (s.b[1] - s.a[1]) * e, w = Math.max(1.4, Math.min(5, g.s1 - g.s0)), car = g.g && g.g.kind === 'car';
        const cu = o ? (o[0] + o[2]) / 2 : (pl.rect[0] + pl.rect[2]) / 2, cv = o ? (o[1] + o[3]) / 2 : (pl.rect[1] + pl.rect[3]) / 2, du = hor ? 0 : Math.sign(cu - u) || 1, dv = hor ? Math.sign(cv - v) || 1 : 0;
        const gap = o ? hor ? Math.min(Math.abs(o[1] - v), Math.abs(o[3] - v)) : Math.min(Math.abs(o[0] - u), Math.abs(o[2] - u)) : 6, len = Math.min(45, s.street ? gap + (car ? 4 : 0) : 2);
        // a car on the drive
        if (car && s.street && pl.cls === 'house' && R() < 0.5) { const it = PROPS[pick(R, cars, k => taste.like(k, 1.8))], d = it.rx + 0.7 + R() * Math.max(0, len - it.rx * 2 - 0.5); bed.put(it, u + du * d, v + dv * d, (hor ? Math.PI / 2 : 0) + (R() < 0.7 ? Math.PI : 0) * (du + dv), R, pl.rect, false, true); }
        G.strip(u, v, u + du * len, v + dv * len, w);
        if (car && s.street) { if (!drives.has(s.plot)) drives.set(s.plot, []); drives.get(s.plot).push([u, v, du, dv, len, w]); }
      }
    }
    list.forEach(o => {      // the way from the street to a front door
      const fr = o[7]; if (!(fr >= 0 && fr <= 3)) return;
      const hor = fr === 0 || fr === 2, wall = [o[1], o[2], o[3], o[0]][fr], edge = [y0, x1, y1, x0][fr], gap = Math.abs(wall - edge), m = hor ? (o[0] + o[2]) / 2 : (o[1] + o[3]) / 2, w = o[6] <= 3 && (hor ? o[2] - o[0] : o[3] - o[1]) < 22 ? 1.5 : 3.2;
      if (gap < 45) { if (hor) G.strip(m, wall, m, edge, w); else G.strip(wall, m, edge, m, w); }
    });
    // goals on the pitch, a net or hoops on every court
    const mark = (it, u, v, rot) => { this.rigid(f, u, v, q); const x = q[0], y = q[1], co = Math.cos(rot), si = Math.sin(rot); if (ok(x, y, 1)) out.push([it.id, x, y, f.ux * co - f.uy * si, f.uy * co + f.ux * si, 1, hash3(x | 0, y | 0, b.seed)]); };
    const ends = (a, it, m) => { const [u0, v0, u1, v1] = a, cu = (u0 + u1) / 2, cv = (v0 + v1) / 2; if (u1 - u0 > v1 - v0) { mark(it, u0 + m, cv, -Math.PI / 2); mark(it, u1 - m, cv, Math.PI / 2); } else { mark(it, cu, v0 + m, 0); mark(it, cu, v1 - m, Math.PI); } };
    if (ex.field) { const s = Math.min(ex.field[2] - ex.field[0], ex.field[3] - ex.field[1]); if (s > 16) ends(ex.field, s > 40 ? PROPS.goalbig : PROPS.goal, 2.1); }
    for (const [k, , u0, v0, u1, v1] of ex.sh || []) if (k === 'court') { const a = u1 - u0, d = v1 - v0, s = Math.min(a, d); if (s >= 12.5 && s < 24 && !/school|youth|college/.test(t)) mark(PROPS.netcourt, (u0 + u1) / 2, (v0 + v1) / 2, a > d ? Math.PI / 2 : 0); else if (s > 7) ends([u0, v0, u1, v1], PROPS.hoop, 1.3); }
    // vehicles stand in marked bays: beside the drive, along an open street edge, in the car park
    if (ex.auto) { const A = ex.auto; G.add(...A.site, true); for (const [u, v, w] of A.ways) G.strip(u, v, u + A.dir[0] * 14, v + A.dir[1] * 14, w); const chain = lookIn(A.brand[0]); for (const [k, u, v, rot] of A.props) bed.set(PROPS[k], u, v, rot, CHAIN.test(k) ? chain : undefined); }
    else if (!SP && !/^(park|cemetery|plaza|playground|market)$/.test(t)) {
      if (t === 'parking') { if (R() < 0.5) lotChargers(bed, [x0 + 2, y0 + 2, x1 - 2, y1 - 2], R); } else if (park && R() < 0.35) lotChargers(bed, park.lot, R);
      const own = this.plotLots(b);
      if (t !== 'parking') bd.plots.forEach((pl, k) => {
        const whole = !own || pl.whole, r = pl.rect, m = whole ? 0.6 : 0.4, sides = whole ? [0, 1, 2, 3] : [pl.front], open = [];
        for (const e of sides) { if (bd.segs.some(s => s.plot === k && s.side === e)) continue; const o = [[r[0], r[1] + m, 1, 0, r[2] - r[0], 0, -1], [r[2] - m, r[1], 0, 1, r[3] - r[1], 1, 0], [r[0], r[3] - m, 1, 0, r[2] - r[0], 0, 1], [r[0] + m, r[1], 0, 1, r[3] - r[1], -1, 0]][e]; if (o[4] > 5 && (!this.onTerraces(b) || this.carSide(c, b, e, o[0] + o[2] * o[4] / 2, o[1] + o[3] * o[4] / 2))) open.push(o); }
        const D = drives.get(k) || [];
        if (pl.cls === 'house') { if (!D.length && open.length && R() < 0.35) { const o = open[0], s = R() < 0.5 ? 0.6 : o[4] - 3.6; if (bed.reach(o[0] + o[2] * (s + 1.4), o[1] + o[3] * (s + 1.4), o[5], o[6]) < 12) putRow(bed, 'hardstand', o[0] + o[2] * s, o[1] + o[3] * s, o[2], o[3], o[5], o[6], 3, r, R); } }
        else plotRows(bed, whole ? t : '', pl.cls === 'vacant' && !whole ? 'none-' : pl.cls, r, D, open, R);
      });
    }
    // what a special building always has outside
    const pub = PUBLIC.test(TYPE_SCENE[t] || '');
    for (const [key, n] of EXTRAS[t] || []) {
      const it = PROPS[key], M = MANNERS[key], look = EACH_ITS_OWN.test(key) ? undefined : hash3(b.seed, it.id, 5), o = { tries: 14, walls: list, look };
      if (M && n > 1 && /^(border|line|edge|side|row|grid|wall)$/.test(M.how) && bed.group(it, { ...M, n0: Math.min(n, 2), n1: n }, B, B, R, o)) continue;
      for (let k = 0; k < n; k++) bed.somewhere(it, B, R, o);
    }
    if (t === 'park' || t === 'cemetery' || t === 'plaza') this._propGreen(c, b, bed, R);
    else {
      const lots = this.plotLots(b);
      for (const pl of bd.plots) {
        if (bed.full()) break;
        const o = pl.bi >= 0 ? list[pl.bi] : null; let r = pl.rect; taste.is.rich = (pl.aff || 0.5) > 0.55; taste.is.poor = (pl.aff || 0.5) < 0.4;
        r = [r[0] + 0.35, r[1] + 0.35, r[2] - 0.35, r[3] - 0.35];
        if (!lots || pl.whole) {      // one owner for the whole block
          const L = TYPE_SCENE[t] || (FAC[t] && GROUP_SCENE[FAC[t].grp]) || (list.length ? 'service' : 'vacant');
          bed.patches(SCENES[L] ? L : 'service', r, R, L === 'golf' ? 60 : 30, { walls: list, pub });
        } else if (!o) bed.deal(taste.scene(pl.cls === 'ind' ? 'works' : 'vacant', R), r, R);
        else {
          const fr = pl.front, hor = fr === 0 || fr === 2, walls = [o];
          const front = fr === 0 ? [r[0], r[1], r[2], o[1]] : fr === 1 ? [o[2], r[1], r[2], r[3]] : fr === 2 ? [r[0], o[3], r[2], r[3]] : [r[0], r[1], o[0], r[3]];
          const back = fr === 0 ? [r[0], o[3], r[2], r[3]] : fr === 1 ? [r[0], r[1], o[0], r[3]] : fr === 2 ? [r[0], r[1], r[2], o[1]] : [o[2], r[1], r[2], r[3]];
          const sides = hor ? [[r[0], o[1], o[0], o[3]], [o[2], o[1], r[2], o[3]]] : [[o[0], r[1], o[2], o[1]], [o[0], o[3], o[2], r[3]]];
          const [F, K, S] = { house: ['front', 'back', 'side'], apt: ['aptfront', 'aptback', 'side'], shop: ['shopfront', 'service', 'service'], ind: ['works', 'works', 'works'], tower: ['officefront', 'service', 'officefront'] }[pl.cls] || ['officefront', 'service', 'service'];
          const door = [[(o[0] + o[2]) / 2, o[1], 0, -1, o[1] - r[1]], [o[2], (o[1] + o[3]) / 2, 1, 0, r[2] - o[2]], [(o[0] + o[2]) / 2, o[3], 0, 1, r[3] - o[3]], [o[0], (o[1] + o[3]) / 2, -1, 0, o[0] - r[0]]][fr]; door.push(o[6] <= 3 && (hor ? o[2] - o[0] : o[3] - o[1]) < 22 ? 1.5 : 3.2);
          bed.deal(taste.scene(F, R), front, R, { walls, edges: hor ? [1, 3, fr] : [0, 2, fr], door });
          // a deep back garden is two: the terrace by the house, the far end something else
          const A = (back[2] - back[0]) * (back[3] - back[1]), long = hor ? back[3] - back[1] : back[2] - back[0], o2 = { walls };
          if (A > 170 && long > 13) {
            const m = 0.45 + R() * 0.15, near = back.slice(), far = back.slice();
            if (fr === 0) near[3] = far[1] = back[1] + long * m; else if (fr === 1) near[0] = far[2] = back[2] - long * m; else if (fr === 2) near[1] = far[3] = back[3] - long * m; else near[2] = far[0] = back[0] + long * m;
            bed.deal(taste.scene(K, R), near, R, o2); bed.deal(taste.scene(K, R), far, R, o2);
          } else bed.deal(taste.scene(K, R), back, R, o2);
          for (const s of sides) bed.deal(taste.scene(S, R), s, R, { walls });
        }
      }
    }
    C.set(b, out);
    return out;
  }
  // parks, squares and cemeteries: something in the middle, benches along the paths, then the patchwork
  _propGreen(c, b, bed, R) {
    const [x0, y0, x1, y1] = b.B, W = x1 - x0, D = y1 - y0, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, { G, taste } = bed, rect = [x0 + 0.8, y0 + 0.8, x1 - 0.8, y1 - 0.8], t = b.type;
    const P = t === 'plaza' ? [] : this.greenPaths(c, b), mid = PROPS[(taste.scene('parkmid', R) || SCENES.parkmid[0]).items[0][0]];
    if (t !== 'cemetery' && Math.min(W, D) > 24) for (const it of [mid, PROPS.statuefigure, PROPS.fountain]) if (it.rx < Math.min(W, D) / 7 && bed.put(it, cx, cy, Math.floor(R() * 4) * Math.PI / 2, R, rect)) break;
    if (t === 'park' && P.length) G.add(cx - Math.min(7, W / 6), cy - Math.min(7, D / 6), cx + Math.min(7, W / 6), cy + Math.min(7, D / 6));
    for (const [a, e, d, g, w] of P) G.strip(a, e, d, g, w);
    const beside = ['bench', 'bench', 'litterbin', 'bench', 'benchcurved', 'flowerbed', 'dogbin', 'infomap', 'topiaryball', 'benchback'];
    let run = 6; for (const [a, e, d, g, w] of P) {
      const L = Math.hypot(d - a, g - e) || 1, du = (d - a) / L, dv = (g - e) / L;
      for (; run < L; run += 9 + R() * 14) { const sd = R() < 0.5 ? 1 : -1, it = PROPS[beside[Math.floor(R() * beside.length)]], m = w / 2 + it.rz + 0.9; bed.put(it, a + du * run - dv * sd * m, e + dv * run + du * sd * m, Math.atan2(dv, du) + (sd > 0 ? Math.PI : 0), R, rect, true); }
      run -= L;
    }
    if (t === 'cemetery') {      // rows of graves: a country keeps to a few shapes of stone, all facing the same way
      const gap = Math.max(1, Math.sqrt(W * D / 12000)), kinds = GRAVES.slice().sort((a, d) => taste.like(d, 3) - taste.like(a, 3)).slice(0, 3), turn = R() < 0.5 ? 0 : Math.PI;
      for (let v = y0 + 4; v < y1 - 3; v += 3.6 * gap) for (let u = x0 + 3; u < x1 - 2; u += 2.3 * gap) if (R() < 0.8) bed.put(PROPS[kinds[Math.floor(R() * R() * 3)]], u + (R() - 0.5) * 0.2, v, turn, R, rect);
    }
    bed.patches(t, rect, R, t === 'park' ? 34 : 26, { pub: true, walls: this.buildings(c, b) });
  }

  // ---------------------------------------------------------------- the streets of one city cell
  // the kerb lines: runs along every block { a, b (world points), ux, uy, L, ox, oy (out over the street), kerb (m from the line out to the kerb), pave, half (carriageway), sec (cross-section), side (its strips on this side), first, main, me, type }
  kerbLines(c, cl) {
    const blocks = this.blocks(c, cl), net = cl.net, polys = [], q = [0, 0];      // the blocks first: they lay out cl.net
    if (net) for (const o of net.polys) polys.push({ K: o.K.map(v => [v[0] + c.x, v[1] + c.y, v[2]]), type: o.type });
    else for (const b of blocks) {
      const [u0, v0, u1, v1] = [b.B[0] - 2.5, b.B[1] - 2.5, b.B[2] + 2.5, b.B[3] + 2.5], K = [];
      [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].forEach((a, i, C) => { const e = C[(i + 1) % 4], n = c.warpA || c.ring ? Math.max(1, Math.ceil(Math.hypot(e[0] - a[0], e[1] - a[1]) / 25)) : 1; for (let k = 0; k < n; k++) { this.toWorld(c, a[0] + (e[0] - a[0]) * k / n, a[1] + (e[1] - a[1]) * k / n, q); K.push([q[0], q[1], { side: i, b }]); } });
      polys.push({ K, type: b.type });
    }
    const M = this.cellMains(c, cl);
    for (const o of polys) { const x = o.K.map(v => v[0]), y = o.K.map(v => v[1]); o.box = [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)]; }
    const out = [];
    polys.forEach(({ K, type }, me) => {
      const n = K.length; let A = 0; for (let i = 0; i < n; i++) { const a = K[i], e = K[(i + 1) % n]; A += (a[0] - K[0][0]) * (e[1] - K[0][1]) - (e[0] - K[0][0]) * (a[1] - K[0][1]); }
      const sg = A > 0 ? 1 : -1;
      for (let i = 0; i < n; i++) {
        const a = K[i], e = K[(i + 1) % n], L = Math.hypot(e[0] - a[0], e[1] - a[1]); if (L < 0.5) continue;
        const ux = (e[0] - a[0]) / L, uy = (e[1] - a[1]) / L, ox = uy * sg, oy = -ux * sg, mx = (a[0] + e[0]) / 2, my = (a[1] + e[1]) / 2;
        // its cross-section, its half of the street (A or B), and whether this is the side that draws the middle line
        let sec, kerb, main, isA, first;
        if (net) {
          const t = a[2]; if (!t || !t.sec) continue;
          sec = t.sec; main = !!t.main; kerb = sec.pave;
          isA = main || (t.mid ? ox * (mx - c.x - t.mid[0]) + oy * (my - c.y - t.mid[1]) > 0 : t.ref[0] * oy - t.ref[1] * ox > 0); first = main ? t.id === -10 || t.id === -13 : isA;
        } else {
          const { side, b } = a[2], at = b.L[[1, 2, 3, 0][side]], e = [cl.y0 + this.gridHalf(c, false, cl.j, cl.i), cl.x1 - this.gridHalf(c, true, cl.i + 1, cl.j), cl.y1 - this.gridHalf(c, false, cl.j + 1, cl.i), cl.x0 + this.gridHalf(c, true, cl.i, cl.j)][side];
          main = Math.abs(at - e) < 0.01; kerb = 0; sec = main ? M[[2, 1, 3, 0][side]] : this.sideSection(c, side % 2 === 1, at, cl);
          isA = main || side === 1 || side === 2; first = main ? side === 0 || side === 3 : isA;
        }
        const half = sec.car, pave = net ? sec.pave : 2.5;
        const tx = mx + ox * (kerb + 2), ty = my + oy * (kerb + 2);
        if (polys.some((o, z) => z !== me && tx > o.box[0] && tx < o.box[2] && ty > o.box[1] && ty < o.box[3] && inPoly(o.K, tx, ty))) continue;      // no street on this side
        out.push({ a, b: e, ux, uy, L, ox, oy, kerb, pave, half, sec, side: isA ? sec.A : sec.B, first, main, me, type });
      }
    });
    return { lines: out, polys };
  }
  // { props on the pavement, props on the carriageway (gutter drains, parked cars), props on the ground between plots and pavement }
  streetProps(c, cl) {
    const C = this._propS || (this._propS = new WeakMap()); if (C.has(cl)) return C.get(cl);
    const pave = [], road = [], verge = [], event = [], res = { pave, road, verge, event }, blocks = this.blocks(c, cl); C.set(cl, res);
    if (!blocks.length) return res;
    const { polys } = this.kerbLines(c, cl), R = rng(hash3(cl.i * 7919 + 13, cl.j, c.ns + 0x9a2)), taste = this.propTaste(c.x, c.y, c.country, c.ns), q = [0, 0], S = this.S;
    const f = { ox: c.x, oy: c.y, cx: 0, cy: 0, ux: 1, uy: 0 }, rail = cl.nearRail;
    // one look per 32 m square tells that most of them are far from any river or track
    const far = (f, m) => { const M = new Map(); return (x, y, r) => { const i = Math.floor(x / 32), j = Math.floor(y / 32), k = i * 1000003 + j; let d = M.get(k); if (d === undefined) M.set(k, d = f((i + 0.5) * 32, (j + 0.5) * 32)); return d > 48 + r || f(x, y) >= m + r; }; };
    const offRiver = cl.nearRiver ? far((x, y) => this.riverDist(x, y), 5) : null, offRail = rail ? far((x, y) => this.railDist(x, y), 6) : null;
    const ok = (x, y, r) => (!offRiver || offRiver(x, y, r)) && (!offRail || offRail(x, y, r));
    const sea = c.coastal || c.port, dryAt = (x, y) => this.elev(x, y, 12) > 0.0008;
    const bed = this._propBed(f, taste, c.ns, MAX_STREET, ok), foot = bed.G, lane = new Ground();      // a tree or a meter on the pavement does not keep a car from standing beside it
    // ways in from the street: keep the kerb clear in front of them
    const mouths = new Map(), p = [0, 0];
    for (const b of blocks) {
      const fr = this.frame(c, b), add = (u, v, side, w) => { const d = [[0, -1], [1, 0], [0, 1], [-1, 0]][side]; this.rigid(fr, u, v, p); const x = p[0], y = p[1]; this.rigid(fr, u + d[0] * 14, v + d[1] * 14, p); const m = [x, y, p[0], p[1], w]; for (let j = Math.floor((Math.min(y, p[1]) - 6) / 24); j <= Math.floor((Math.max(y, p[1]) + 6) / 24); j++) for (let i = Math.floor((Math.min(x, p[0]) - 6) / 24); i <= Math.floor((Math.max(x, p[0]) + 6) / 24); i++) { const k = i * 1000003 + j, L = mouths.get(k); if (L) L.push(m); else mouths.set(k, [m]); } };
      for (const s of this.boundaries(c, b).segs) if (s.street) for (const g of s.gates) { const L = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) || 1, e = (g.s0 + g.s1) / 2 / L; add(s.a[0] + (s.b[0] - s.a[0]) * e, s.a[1] + (s.b[1] - s.a[1]) * e, s.side, g.g && g.g.kind === 'car' ? 2.4 : 0.8); }
    }
    const clear = (x, y, r, foot) => !(mouths.get(Math.floor(x / 24) * 1000003 + Math.floor(y / 24)) || []).some(m => (foot || m[4] > 1) && segDist(x, y, m[0], m[1], m[2], m[3]) < m[4] + r);
    const { runs } = this.streetRuns(c, cl);
    const part = (g, s) => { let k = g.parts.length - 1; while (k > 0 && g.from[k] > s) k--; return k; };
    const at = (g, s, d) => { const k = part(g, s), l = g.parts[k], t = s - g.from[k]; return [l.a[0] + l.ux * t + l.ox * (l.kerb - d) - c.x, l.a[1] + l.uy * t + l.oy * (l.kerb - d) - c.y, l]; };      // s along the kerb, d in from it
    const stand = (to, it, l, s, d, face, r) => {      // face: 1 looks at the street, 0 at the houses, 2 along the street
      if (!it) return false; const P = at(l, s, d); if (!clear(P[0] + c.x, P[1] + c.y, r === undefined ? it.rx : r, to === pave)) return false;
      const e = P[2], [fx, fy] = face === 1 ? [e.ox, e.oy] : face === 0 ? [-e.ox, -e.oy] : [e.ux, e.uy], n = bed.out.length;
      bed.G = to === road ? lane : foot;
      if (!bed.put(it, P[0], P[1], Math.atan2(-fx, fy), R, null, true)) return false;
      to.push(bed.out[n]); return true;
    };
    const kinds = { suburb: 'home', res: 'home', industrial: 'works', park: 'green', cemetery: 'green', vacant: 'home', downtown: 'centre', offices: 'centre', plaza: 'centre', market: 'centre', hotel: 'centre' };
    const kindOf = t => { const k = kinds[t] || (FAC[t] && FAC[t].grp === 'Industry' ? 'works' : FAC[t] && FAC[t].grp === 'Utilities' ? 'works' : 'centre'); return (k === 'centre' || k === 'home') && taste.is.warm && hash3(cl.i, cl.j, c.ns + 0x9a4) / 4294967296 < clamp(0.25 * taste.like('bazaar', 3), 0, 0.6) ? 'bazaar' : k; };
    const treesOf = STREET_TREES[taste.is.cold ? 'cold' : taste.is.warm ? 'warm' : 'any'], carful = clamp(0.5 * taste.like('kerbcars', 1.6), 0.18, 0.85), leafy = clamp(0.55 * taste.like('streettrees', 1.8), 0.15, 0.95);
    // what happens in the streets comes first: nobody parks in it
    for (const e of this.streetEvents(c, cl)) {
      const w = e.half * 2 + 3; for (let s = e.s0; s < e.s1; s += 8) { const x = e.x + e.ux * s - c.x, y = e.y + e.uy * s - c.y; if (e.closed) lane.strip(x, y, x + e.ux * 8, y + e.uy * 8, w); }
      for (const q of e.props) { const it = PROP_LIST[q[0]], r = [Math.abs(q[3]) * it.rx + Math.abs(q[4]) * it.rz, Math.abs(q[4]) * it.rx + Math.abs(q[3]) * it.rz], x = q[1] - c.x, y = q[2] - c.y; lane.add(x - r[0], y - r[1], x + r[0], y + r[1], true); foot.add(x - r[0], y - r[1], x + r[0], y + r[1], true); event.push([q, Math.abs((q[1] - e.x) * -e.uy + (q[2] - e.y) * e.ux - e.mid) > e.half]); }
    }
    // then lights, signs and officers at the crossings
    const T = this.trafficControl(c, cl), room = (q, r) => { const x = q[1] - c.x, y = q[2] - c.y; foot.add(x - r, y - r, x + r, y + r, true); };
    for (const q of T.props) { room(q, PROP_LIST[q[0]].key === 'policebooth' ? 1 : 0.35); pave.push(q); }
    for (const q of T.middle) event.push([q, false]);
    for (const l of runs) {
      if (l.sec.steps) continue;      // a stairway stays clear
      if (sea && !l.parts.every(e => dryAt(e.a[0] + e.ox * 4, e.a[1] + e.oy * 4) && dryAt(e.b[0] + e.ox * 4, e.b[1] + e.oy * 4))) continue;      // a quay or a beach, not a street
      const kind = kindOf(l.type), hs = hash3(Math.round((l.a[0] + l.b[0]) / 2), Math.round((l.a[1] + l.b[1]) / 2), S + 0x9a3), hh = k => (hs >>> k & 255) / 255, end = 6, old = cl.net && cl.net.mode === 'lanes';
      // the corner: the street's name
      if (l.L > 14 && l.pave > 1 && hh(0) < 0.5) stand(pave, PROPS.streetname, l, 1.6, 0.35, 2);
      if (l.L < 12) continue;
      if (l.main && l.pave >= 2.4 && l.L > 45 && hh(4) < 0.45) { const s = l.L * (0.35 + 0.3 * hh(12)); if (stand(pave, PROPS.busshelter, l, s, l.pave - 0.95, 1)) { stand(pave, PROPS.busstop, l, s + 3, 0.4, 2); lane.add(...(P => [P[0] - 5, P[1] - 5, P[0] + 5, P[1] + 5, true])(at(l, s, -3))); } }
      // trees in a row, all of one kind along a street
      if (l.pave >= 1.5 && hh(20) < leafy * (kind === 'works' ? 0.35 : old ? 0.3 : l.main ? 1.3 : 0.8)) {
        const it = PROPS[(pick(rng(hash3(Math.round(l.ox * 9), Math.round(l.oy * 9), hs & 3)), treesOf, k => k[1] * taste.like(k[0], 2)) || ['treegrate'])[0]], gap = 8 + 5 * hh(6);
        for (let s = end; s < l.L - end; s += gap) stand(pave, it, l, s, Math.min(0.85, l.pave / 2), 2, 0.7);
      }
      const parks = l.side.some(b => b.t === 'park'), charge = parks && l.pave > 1.2 && kind !== 'green' && hh(18) < 0.05;      // may cars stand at this kerb, and do they charge there
      // a planted divider: trees down the middle, set by one side for both
      if (l.sec.centre === 'median' && l.first && l.sec.med >= 2 && l.L > 40) {
        const it = PROPS[(pick(rng(hash3(Math.round(l.ox * 9), Math.round(l.oy * 9), 7)), treesOf, k => /treegrate|treeguard/.test(k[0]) ? 0 : k[1] * taste.like(k[0], 2)) || ['treeround'])[0]];
        if (hh(22) < 0.4 + leafy * 0.6) for (let s = 16; s < l.L - 14; s += 14) stand(pave, it, l, s, -l.half, 2, 0.6);
      }
      // everything else a pavement has
      if (l.pave >= 0.8) for (let s = end + R() * 5; s < l.L - end; s += (kind === 'bazaar' ? 4 : kind === 'centre' ? 5.5 : 9) * (0.6 + R())) {
        const k = pick(R, STREET[kind], w => !parks && /^(parkmeter|ticketmachine|parkingsign)$/.test(w[0]) ? 0 : w[1] * clamp(taste.like(w[0], 2.2), 0.2, 4)), it = k && PROPS[k[0]]; if (!it) continue;
        const slim = it.rz < 0.3; if (!slim && it.rz * 2 > l.pave - 0.7) continue;
        stand(pave, it, l, s, slim ? 0.35 : it.rz + 0.2, /^(bench|cafe|kiosk|post|vend|atm|ticket|ad|push|book)/.test(it.key) ? 0 : 1);
      }
      // parked cars: both sides of a wide street, one side of a narrow one
      if (parks) {
        const p1 = carful * (kind === 'works' ? 0.7 : kind === 'green' ? 0.6 : 1), dir = hh(2) < 0.5 ? 0 : 1;
        for (let bay = 1; bay * 6 + 6 < l.L - end; bay++) {      // one car to a bay (bays of 6 m, drawn by the 3D view and the map)
          if (R() > p1) continue; const s = bay * 6 + 3 + (R() - 0.5) * 0.5;
          const it = PROPS[pick(R, KERB_CARS, k => k[1] * taste.like(k[0], 1.8))[0]], P = at(l, s, -((it.rx < 1.2 ? it.rx : it.rz) + 0.12));      // motorbikes stand nose to the kerb
          if (!clear(P[0] + c.x, P[1] + c.y, it.rx, false)) continue;
          const n = bed.out.length, a = Math.atan2(P[2].uy, P[2].ux) + (dir ? Math.PI : 0) + (it.rx < 1.2 ? Math.PI / 2 : 0);
          bed.G = lane; if (bed.put(it, P[0], P[1], a, R, null)) { road.push(bed.out[n]); if (charge && it.rx > 1.2 && /^car(hatch|saloon|suv|city)$/.test(it.key)) stand(pave, PROPS.evcharger, l, s, 0.35, 1); }
        }
      }
      for (let s = Math.min(l.L / 2, 12 + R() * 20); s < l.L - 6; s += 30 + R() * 14) stand(road, PROPS.drain, l, s, -0.3, 1);
      if (l.half > 3 && hh(10) < 0.4) stand(road, PROPS.manhole, l, l.L * 0.4, -l.half * 0.8, 1);
    }
    bed.G = foot;
    // ground of irregular blocks that belongs to no plot
    if (cl.net) {
      const all = blocks.map(b => { const g = this.frame(c, b), B = b.B; this.rigid(g, (B[0] + B[2]) / 2, (B[1] + B[3]) / 2, p); return [g, B, p[0], p[1], Math.hypot(B[2] - B[0], B[3] - B[1]) / 2 + 8]; });
      polys.forEach(({ K, box, type }) => {
        const A = (box[2] - box[0]) * (box[3] - box[1]), sc = taste.scene(type === 'park' ? 'park' : type === 'plaza' ? 'plaza' : 'verge', R); if (!sc) return;
        const n = Math.min(60, Math.ceil(A / sc.per)), frames = all.filter(e => e[2] + e[4] > box[0] && e[2] - e[4] < box[2] && e[3] + e[4] > box[1] && e[3] - e[4] < box[3]);
        for (let k = 0; k < n; k++) for (const [key, pr, times] of sc.items) for (let t = 0; t < times; t++) {
          if (R() > pr * 0.8) continue;
          const it = PROPS[key], x = box[0] + R() * (box[2] - box[0]), y = box[1] + R() * (box[3] - box[1]), r = Math.max(it.rx, it.rz) * (it.natural ? it.h > 2.5 ? 0.7 : 1.2 : 1) + 0.3;
          if (!inPoly(K, x, y) || frames.some(([g, B]) => { this.unrigid(g, x, y, q); return q[0] > B[0] - r - 0.4 && q[0] < B[2] + r + 0.4 && q[1] > B[1] - r - 0.4 && q[1] < B[3] + r + 0.4; })) continue;
          let near = false; for (let i = 0; i < K.length && !near; i++) { const a = K[i], e = K[(i + 1) % K.length]; near = segDist(x, y, a[0], a[1], e[0], e[1]) < r; }
          if (near || !clear(x, y, r + 0.6, true) || (sea && !dryAt(x, y))) continue;
          const m = bed.out.length; if (bed.put(it, x - c.x, y - c.y, Math.atan2(cl.net ? c.sin : 0, c.cos) + Math.floor(R() * 4) * Math.PI / 2, R, null)) verge.push(bed.out[m]);
        }
      });
    }
    return res;
  }

  // ---------------------------------------------------------------- gatherings: camps, parties, stops, herds
  // g laid out round (u, v) of the bed's ground, its +v turned to `ang`
  _gather(bed, g, u, v, ang, R, rect) {
    const co = Math.cos(ang), si = Math.sin(ang), n = bed.out.length;
    for (const o of g.items) {
      if (R() > o.p) continue;
      const it = PROPS[o.key], N = o.n0 + Math.floor(R() * (o.n1 - o.n0 + 1)), th0 = R() * TAU;
      for (let k = 0; k < N; k++) {
        if (o.mode === 'c') { bed.put(it, u, v, ang, R, rect); continue; }
        if (o.mode === 'p' || o.mode === 'q') { bed.put(it, u + o.a * co - o.b * si, v + o.a * si + o.b * co, ang + (o.mode === 'q' ? Math.PI : 0) + (R() - 0.5) * 0.12, R, rect); continue; }
        for (let t = 0; t < 4; t++) {      // a few tries to find room
          const a = o.mode === 'a' ? R() * TAU : th0 + (k + (R() - 0.5) * 0.3 + t * 0.35) / N * TAU, q = o.mode === 'a' ? Math.sqrt(o.a * o.a + (o.b * o.b - o.a * o.a) * R()) : o.a;
          const fx = -Math.cos(a), fy = -Math.sin(a), rot = o.mode === 'a' && R() < 0.6 ? R() * TAU : Math.atan2(-fx, fy) + (o.mode === 'o' ? Math.PI : 0) + (R() - 0.5) * 0.3;
          if (bed.put(it, u - fx * q, v - fy * q, rot, R, rect)) break;
        }
      }
    }
    return bed.out.length - n;
  }
  // the gatherings of a country cell: [x, y, radius, name, key]
  gatherings(i, j) { return this.countryProps(i, j).sites; }

  // ---------------------------------------------------------------- settlements and farms
  // nothing on roads, rails, rivers or in the sea: a test for points in a world rectangle
  _propDry(x0, y0, x1, y1, m) {
    const S = [], add = (P, w) => { if (P) for (let k = 0; k + 3 < P.length; k += 2) if (Math.max(P[k], P[k + 2]) > x0 - 40 && Math.min(P[k], P[k + 2]) < x1 + 40 && Math.max(P[k + 1], P[k + 3]) > y0 - 40 && Math.min(P[k + 1], P[k + 3]) < y1 + 40) S.push([P[k], P[k + 1], P[k + 2], P[k + 3], w]); };
    for (const r of this.roadsInRect(x0 - 40, y0 - 40, x1 + 40, y1 + 40)) add(r.trim || r.pts, this.roadHalf(r) + 1);
    for (const r of this.railsInRect(x0 - 40, y0 - 40, x1 + 40, y1 + 40)) add(r.p, 6);
    const turns = this.turnsInRect(x0 - 40, y0 - 40, x1 + 40, y1 + 40);
    return (x, y, r, lo = 0.0002) => !S.some(s => segDist(x, y, s[0], s[1], s[2], s[3]) < s[4] + r + m) && !turns.some(t => this.turnCovers(t, x, y, r + m)) && this.riverDist(x, y) > 5 + r && this.elev(x, y, 13) > lo;
  }
  placeProps(p) {
    const C = this._propP || (this._propP = new WeakMap()); if (C.has(p)) return C.get(p);
    if (/^(reserve|grounds|pass)$/.test(p.type)) { C.set(p, []); return []; }
    const L = this.placeLayout(p), X = L.X, e = L.ext, seed = hash3(Math.round(p.x), Math.round(p.y), this.S + 0x9a5), R = rng(seed), taste = this.propTaste(p.x, p.y, this.countryAt(p.x, p.y), seed & 0xffff, R());
    const rad = Math.hypot(Math.max(-e[0], e[2]), Math.max(-e[1], e[3])) + 20, dry = this._propDry(p.x - rad, p.y - rad, p.x + rad, p.y + rad, 0.4), kind = p.type === 'hl' ? p.kind : p.type;
    const bed = this._propBed({ ox: p.x, oy: p.y, cx: 0, cy: 0, ux: p.ca, uy: p.sa }, taste, seed, MAX_PLACE, dry), { G, out } = bed;
    for (const b of L.B) G.add(b[0] - 0.2, b[1] - 0.2, b[2] + 0.2, b[3] + 0.2, true);
    for (const l of X.lanes) G.strip(l[0], l[1], l[2], l[3], 10.4);
    if (p.type === 'village') G.add(e[0] - 50, -(p.rw || 6) - 1, e[2] + 50, (p.rw || 6) + 1, true);
    for (const a of [...X.lots, ...(X.pens || []), ...(X.auto ? [X.auto.site] : [])]) G.add(a[0], a[1], a[2], a[3], true);
    for (const a of X.pier || []) G.add(a[0], a[1], a[2], a[3], true);
    for (const o of X.round || []) G.add(o[0] - o[2], o[1] - o[2], o[0] + o[2], o[1] + o[2], true);
    for (const u of X.umbrellas || []) G.add(u[0] - 1.6, u[1] - 1.6, u[0] + 1.6, u[1] + 1.6);
    for (const o of X.tents || []) G.add(o[0] - 2.5, o[1] - 2.5, o[0] + 2.5, o[1] + 2.5);
    for (const o of X.racks || []) G.add(o[0], o[1], o[2], o[3]);
    for (const o of X.lifts || []) G.strip(o[0], o[1], o[2], o[3], 8);
    // a way to every door
    for (const b of L.B) { const m = (b[0] + b[2]) / 2; G.strip(m, b[1], m, b[1] - 3, 1.6); }
    const base = PLACE_SCENE[kind], grow = (a, m) => [a[0] - m, a[1] - m, a[2] + m, a[3] + m];
    if (kind === 'fishing') { bed.patches('harbour', [-75, -52, 75, -8], R, 22, {}); for (let u = -170; u < 170; u += 30) bed.deal(SCENES.harbour[0], [u, -22, u + 30, -4], R); }
    for (const a of X.sand) if (/^(beach|resort)$/.test(kind)) bed.patches('beach', [a[0], a[1], a[2], Math.min(a[3], 2)], R, 40, {});
    for (const a of X.green || []) bed.deal(taste.scene(R() < 0.5 ? 'village' : 'park', R), a, R);
    for (const a of X.paved || []) if (kind !== 'fishing') bed.patches(R() < 0.6 ? 'plaza' : 'market', a, R, 24, { pub: true });
    if (/^(market|oasis)$/.test(kind)) bed.patches('market', [-26, -26, 26, 26], R, 20, {});
    for (const b of L.B) {
      if (bed.full()) break;
      const g = b[6], own = g === 'h' ? kind === 'nomad' ? 'nomad' : 'village' : /church|mosque|temple|chapel|monaster|shrine|cloister/i.test(b[5]) ? 'worship' : /school/i.test(b[5]) ? 'school' : /fuel|pump/i.test(b[5]) ? 'fuel' : base || HOUSE_SCENE[g] || 'village', list = SCENES[own] ? own : 'village';
      bed.deal(taste.scene(list, R), grow(b, g === 'h' ? 9 : 8), R, { walls: [b], share: 0.9 });
    }
    if (kind === 'camp') for (let k = 0; k < 2; k++) {
      const g = pick(R, GATHERINGS, o => /camp$|^hikers$|^birthday$/.test(o.key) && o.r < 26 && o.where.some(w => w === 'grass' || w === 'land') && o.clim.every(c => c === 'near' || taste.is[c]) ? o.w : 0);
      if (g && e[2] - e[0] > g.r && e[3] - e[1] > g.r) this._gather(bed, g, e[0] + g.r / 2 + R() * (e[2] - e[0] - g.r), e[1] + g.r / 2 + R() * (e[3] - e[1] - g.r), R() * TAU, R);
    }
    if (kind === 'camp' || kind === 'nomad') bed.patches(base, e, R, 30, {});
    if (X.auto) { const chain = lookIn(X.auto.brand[0]); for (const [k, u, v, rot] of X.auto.props) bed.set(PROPS[k], u, v, rot, CHAIN.test(k) ? chain : undefined); }
    for (const a of X.lots) { bed.deal(SCENES.parking[0], grow(a, 2), R, { share: 0.12 }); if (/^(rest|truckstop|resort)$/.test(kind) && R() < 0.6) lotChargers(bed, a, R); }
    C.set(p, out);
    return out;
  }
  farmProps(fm) {
    const C = this._propF || (this._propF = new WeakMap()); if (C.has(fm)) return C.get(fm);
    const L = this.farmLayout(fm), y = L.yard, seed = hash3(fm.seed | 0, 0x9a6, this.S), R = rng(seed), taste = this.propTaste(fm.x, fm.y, this.countryAt(fm.x, fm.y), seed & 0xffff, R());
    const bed = this._propBed({ ox: fm.x, oy: fm.y, cx: 0, cy: 0, ux: fm.ca, uy: fm.sa }, taste, seed, 500, null), { G, out } = bed;
    for (const b of L.B) { G.add(b[0] - 0.2, b[1] - 0.2, b[2] + 0.2, b[3] + 0.2, true); const m = (b[0] + b[2]) / 2; G.strip(m, b[1], m, b[1] - 4, 2.6); G.strip(m, b[3], m, b[3] + 4, 2.6); }
    for (const [u, v, r] of L.silos) G.add(u - r - 0.4, v - r - 0.4, u + r + 0.4, v + r + 0.4, true);
    for (const a of L.ponds || []) G.add(a[0] - 0.5, a[1] - 0.5, a[2] + 0.5, a[3] + 0.5, true);
    G.strip(0, -6, 0, y[1], 4); G.strip(y[0], -4, y[2], -4, 4);      // through the yard
    const r = [y[0] + 1, y[1] + 1, y[2] - 1, y[3] - 1], house = L.B[0];
    bed.deal(taste.scene('village', R), [house[0] - 5, house[1] - 5, house[2] + 7, house[3] + 7], R, { walls: [house] });
    bed.patches('farm', r, R, 26, { walls: L.B });
    C.set(fm, out);
    return out;
  }

  // The shore, and every gathering of a country cell. The rest of the country grows round them.
  _outings(bed, X0, Y0, cities, dry, free, rect) {
    const { taste, G } = bed, sites = [], S = PROP_CELL, R = rng(hash3(X0 / S, Y0 / S, this.S + 0x9ab)), H = (x, y) => this.elev(x, y, 12) * 5200;
    const gap = Math.min(1e9, ...cities.map(c => Math.hypot(c.x - X0 - S / 2, c.y - Y0 - S / 2) - c.R)); taste.is.near = gap < 15000; taste.is.far = gap > 30000;
    const busy = taste.is.near ? 1 : taste.is.far ? 0.5 : 0.75;
    // one gathering for ground of these kinds at (x, y); aim(g) moves it to where it wants to be and gives [x, y, angle]
    const settle = (words, x, y, aim) => {
      const g = pick(R, GATHERINGS, o => o.where.some(w => words.includes(w)) && o.clim.every(c => taste.is[c]) ? o.w * taste.like(o.key, 2) : 0), P = g && aim(g); if (!P) return false;
      const [a, b, ang, shore] = P, r = g.r; if (a < X0 + r + 1 || a > X0 + S - r - 1 || b < Y0 + r + 1 || b > Y0 + S - r - 1) return false;
      if (!free(a, b) || !dry(a, b, Math.min(r * 0.4, g.front - 1.5), shore ? 0.00002 : undefined) || sites.some(s => Math.hypot(s[0] - a, s[1] - b) < s[2] + r + 12)) return false;
      const h = [[r, 0], [-r, 0], [0, r], [0, -r], [0, 0]].map(([u, v]) => H(a + u * 0.7, b + v * 0.7)); if (Math.max(...h) - Math.min(...h) > r * 0.3) return false;      // too steep to sit down
      bed.on = shore ? 'shore' : ''; const n = this._gather(bed, g, a - X0, b - Y0, ang, R, rect); bed.on = '';
      if (n < 2) return false;
      sites.push([a, b, r, g.label, g.key]); G.add(a - X0 - r * 0.75, b - Y0 - r * 0.75, a - X0 + r * 0.75, b - Y0 + r * 0.75); return true;
    };
    // the waterline, looked for in squares of 64 m
    const E = []; for (let b = 0; b <= 8; b++) for (let a = 0; a <= 8; a++) E.push(this.elev(X0 + a * 64, Y0 + b * 64, 12));
    const beach = [];
    if (Math.min(...E) < 0) for (let b = 0; b < 8; b++) for (let a = 0; a < 8; a++) {
      const C = [[a, b], [a + 1, b], [a, b + 1], [a + 1, b + 1]].map(([p, q]) => [X0 + p * 64, Y0 + q * 64, E[q * 9 + p]]), wet = C.filter(c => c[2] < 0), land = C.filter(c => c[2] >= 0);
      if (!wet.length || !land.length) continue;
      let p = land[Math.floor(R() * land.length)], q = wet[Math.floor(R() * wet.length)];
      for (let k = 0; k < 8; k++) { const x = (p[0] + q[0]) / 2, y = (p[1] + q[1]) / 2; if (this.elev(x, y, 12) >= 0) p = [x, y]; else q = [x, y]; }
      const gx = H(p[0] + 8, p[1]) - H(p[0] - 8, p[1]), gy = H(p[0], p[1] + 8) - H(p[0], p[1] - 8), l = Math.hypot(gx, gy); if (l < 1e-6) continue;
      const nx = gx / l, ny = gy / l; let d = 1; while (d < 60 && H(p[0] + nx * d, p[1] + ny * d) < 0.35) d += 3;      // nx, ny: inland; d: where it is dry underfoot
      beach.push({ x: p[0], y: p[1], nx, ny, d, steep: H(p[0] + nx * 30, p[1] + ny * 30) > 9, ang: Math.atan2(nx, -ny) });
    }
    for (const w of beach) if (!w.steep && R() < 0.28 * busy) settle(['shore'], w.x, w.y, g => [w.x + w.nx * (w.d + 2 + g.front), w.y + w.ny * (w.d + 2 + g.front), w.ang, true]);
    // rivers and roads, then the open land
    const roads = this.roadsInRect(X0 - 30, Y0 - 30, X0 + S + 30, Y0 + S + 30);
    for (const rd of roads) {
      const P = rd.trim || rd.pts, T = rd.trimTun; if (!P || rd.cls < 1 || rd.cls > 3) continue;
      const hr = hash3(Math.round(rd.pts[0]), Math.round(rd.pts[1]), this.S + 0x9ac), hw = this.roadHalf(rd);
      for (let k = 0, s = 0; k + 3 < P.length; k += 2) {
        const dx = P[k + 2] - P[k], dy = P[k + 3] - P[k + 1], l = Math.hypot(dx, dy), s0 = s; s += l; if (l < 0.01 || (T && T[k / 2])) continue;
        if (Math.max(P[k], P[k + 2]) < X0 || Math.min(P[k], P[k + 2]) > X0 + S || Math.max(P[k + 1], P[k + 3]) < Y0 || Math.min(P[k + 1], P[k + 3]) > Y0 + S) continue;
        for (let n = Math.ceil(s0 / 300); n * 300 < s; n++) {
          const h = hash3(n, hr, 0x9ad); if ((h & 255) / 255 > 0.45 * busy) continue;
          const f = (n * 300 - s0) / l, sd = h & 256 ? 1 : -1, nx = -dy / l * sd, ny = dx / l * sd, x = P[k] + dx * f, y = P[k + 1] + dy * f;
          settle(['road'], x, y, g => [x + nx * (hw + 1.6 + g.front), y + ny * (hw + 1.6 + g.front), Math.atan2(nx, -ny)]);
        }
      }
    }
    const NAME = Object.fromEntries(Object.entries(CL).map(([k, v]) => [v, k.toLowerCase()]));
    for (let b = 0; b < 2; b++) for (let a = 0; a < 2; a++) {
      const x = X0 + (a + 0.15 + R() * 0.7) * S / 2, y = Y0 + (b + 0.15 + R() * 0.7) * S / 2, D = this.riverDist(x, y);
      if (D < 130 && R() < 0.7 * busy) settle(['river'], x, y, g => {
        let u = x, v = y, gx = 0, gy = 0; const want = g.front + 6;
        for (let k = 0; k < 5; k++) { const d = this.riverDist(u, v); gx = this.riverDist(u + 2, v) - this.riverDist(u - 2, v); gy = this.riverDist(u, v + 2) - this.riverDist(u, v - 2); const l = Math.hypot(gx, gy); if (l < 0.1) return null; gx /= l; gy /= l; u -= gx * (d - want); v -= gy * (d - want); }
        return Math.abs(this.riverDist(u, v) - want) < 3 ? [u, v, Math.atan2(gx, -gy)] : null;
      });
      const c = this.landClass(x, y); if (c === CL.WATER || c === CL.MARSH || R() > 0.3 * busy) continue;
      settle([NAME[c], 'land'], x, y, () => [x, y, R() * TAU]);
    }
    // what the sea leaves along the rest of the shore, and what floats off it
    bed.on = 'shore'; const strand = taste.scene('wild_shore', R), cliff = SCENES.wild_cliff[0];
    for (const w of beach) for (const [k, p, times] of (w.steep ? cliff : strand || cliff).items) for (let t = 0; t < times; t++) if (R() < p) {
      const d = 0.6 + (w.d + 24) * R() ** 1.6, e = (R() - 0.5) * 64; bed.put(PROPS[k], w.x + w.nx * d - w.ny * e - X0, w.y + w.ny * d + w.nx * e - Y0, PROPS[k].natural ? R() * TAU : w.ang + (R() - 0.5) * 0.5, R, rect);
    }
    bed.on = 'sea'; const afloat = taste.scene('wild_sea', R);
    if (afloat && Math.min(...E) < 0) for (let b = 0; b < 8; b++) for (let a = 0; a < 8; a++) { const e = E[b * 9 + a]; if (e < -0.0002 && e > -0.02) for (const [k, p, times] of afloat.items) for (let t = 0; t < times; t++) if (R() < p) bed.put(PROPS[k], (a + R()) * 64, (b + R()) * 64, R() * TAU, R, rect); }
    bed.on = '';
    return sites;
  }

  // ---------------------------------------------------------------- open country: cell (i, j) of PROP_CELL metres
  countryProps(i, j) {
    const C = this._propC || (this._propC = new Map()), key = i * 65536 + j; if (C.has(key)) return C.get(key);
    if (C.size > 260) C.clear();
    const X0 = i * PROP_CELL, Y0 = j * PROP_CELL, X1 = X0 + PROP_CELL, Y1 = Y0 + PROP_CELL, R = rng(hash3(i, j, this.S + 0x9a8)), mx = X0 + 256, my = Y0 + 256, taste = this.propTaste(mx, my, this.countryAt(mx, my), 0);
    const cities = this.citiesInRect(X0 - 40000, Y0 - 40000, X1 + 40000, Y1 + 40000), dry = this._propDry(X0, Y0, X1, Y1, 0.8);
    const spots = [];      // [x, y, radius] of settlements and works: they have their own
    for (const p of this.placesInRect(X0 - 1500, Y0 - 1500, X1 + 1500, Y1 + 1500)) if (!/^(reserve|grounds|pass)$/.test(p.type)) { const e = this.placeLayout(p).ext; spots.push([p, e[0] - 6, e[1] - 6, e[2] + 6, e[3] + 6]); }
    for (const s of this.sitesInRect(X0 - 1500, Y0 - 1500, X1 + 1500, Y1 + 1500)) spots.push([s, -s.w / 2 - 10, -s.h / 2 - 10, s.w / 2 + 10, s.h / 2 + 10]);
    for (let b = Math.floor((Y0 - 100) / 3000); b <= Math.floor((Y1 + 100) / 3000); b++) for (let a = Math.floor((X0 - 100) / 3000); a <= Math.floor((X1 + 100) / 3000); a++) for (const fm of this.farmsteads(a, b)) { const y = this.farmLayout(fm).yard; spots.push([fm, y[0] - 4, y[1] - 4, y[2] + 4, y[3] + 4]); }
    const free = (x, y) => !spots.some(([p, a, b, d, e]) => { const dx = x - p.x, dy = y - p.y, u = dx * p.ca + dy * p.sa, v = -dx * p.sa + dy * p.ca; return u > a && u < d && v > b && v < e; }) && !(cities.length && this.inCity(x, y, cities));
    const turns = this.turnsInRect(X0, Y0, X1, Y1);
    const bed = this._propBed({ ox: X0, oy: Y0, cx: 0, cy: 0, ux: 1, uy: 0 }, taste, this.S, 2600, (x, y, r) => free(x, y) && (bed.on === 'kerb' ? !turns.some(t => this.turnCovers(t, x, y, r)) : (bed.on === 'sea' ? this.elev(x, y, 12) < -0.0002 : dry(x, y, r, bed.on === 'shore' ? 0.00002 : undefined)))), rect = [0, 0, PROP_CELL, PROP_CELL];
    const sites = bed.out.sites = this._outings(bed, X0, Y0, cities, dry, free, rect);
    for (const q of this.eventPropsInRect(X0, Y0, X1, Y1)) { const it = PROP_LIST[q[0]], a = Math.abs(q[3]) * it.rx + Math.abs(q[4]) * it.rz, b = Math.abs(q[4]) * it.rx + Math.abs(q[3]) * it.rz; bed.G.add(q[1] - X0 - a, q[2] - Y0 - b, q[1] - X0 + a, q[2] - Y0 + b, true); }      // room for what happens on them
    // beside the roads, walked from their own start so that rows run on from cell to cell
    for (const rd of this.roadsInRect(X0 - 30, Y0 - 30, X1 + 30, Y1 + 30)) {
      const P = rd.trim || rd.pts, T = rd.trimTun; if (!P || rd.cls > 2) continue;
      const hr = hash3(Math.round(rd.pts[0]), Math.round(rd.pts[1]), this.S + 0x9a9), poles = rd.cls > 0 && (hr & 7) < 3, side = hr & 8 ? 1 : -1, hw = this.roadHalf(rd);
      for (let k = 0, s = 0; k + 3 < P.length; k += 2) {
        const ax = P[k], ay = P[k + 1], dx = P[k + 2] - ax, dy = P[k + 3] - ay, l = Math.hypot(dx, dy), s0 = s; s += l;
        if (l < 0.01 || (T && T[k / 2] && T[k / 2 + 1]) || Math.max(ax, ax + dx) < X0 - 30 || Math.min(ax, ax + dx) > X1 + 30 || Math.max(ay, ay + dy) < Y0 - 30 || Math.min(ay, ay + dy) > Y1 + 30) continue;
        for (let n = Math.ceil(s0 / 25); n * 25 < s; n++) {
          const h = hash3(n, hr, 0x9aa), d = (n * 25 - s0) / l, r = rng(h), pole = poles && n % 2 === 0; if (!pole && r() > 0.4) continue;
          const it = pole ? PROPS.telepole : PROPS[pick(r, SCENES.roadside[0].items, q => (poles && q[0] === 'telepole') || !taste.grows(q[0]) ? 0 : q[1] * (rd.cls === 0 && /telepole|bench|cross|fingerpost|busstop|milestone|cart|shrine|trail/.test(q[0]) ? 0 : 1))[0]];
          const sd = pole ? side : r() < 0.5 ? 1 : -1, nx = -dy / l * sd, ny = dx / l * sd, o = hw + (pole ? 3.4 : 1.3) + it.rz, x = ax + dx * d + nx * o - X0, y = ay + dy * d + ny * o - Y0;
          if (x < 0 || y < 0 || x >= PROP_CELL || y >= PROP_CELL || this.riverDist(x + X0, y + Y0) < 9 || this.elev(x + X0, y + Y0, 12) <= 0.0005) continue;
          // boards and signs look along the road, benches and shrines at it
          const along = /sign|chevron|billboard|post$|totem|mile/.test(it.key), fx = along ? -dx / l * sd : -nx, fy = along ? -dy / l * sd : -ny;
          bed.on = 'kerb'; bed.put(it, x, y, Math.atan2(-fx, fy), r, rect); bed.on = '';
        }
      }
    }
    // the wild: what the land cover brings, thinly
    for (let b = 0; b < 8; b++) for (let a = 0; a < 8; a++) {
      const u0 = a * 64, v0 = b * 64, x = X0 + u0 + 32, y = Y0 + v0 + 32, e = this.elev(x, y, 12); if (e <= 0.0006) continue;
      const m = this.moist(x, y); this.cover(x, y, e, m, 8); const cl = this.classify(e, this._forest, this._farm, this._temp, m);
      const L = cl === CL.FOREST ? 'wild_forest' : cl === CL.JUNGLE ? 'wild_jungle' : cl === CL.TAIGA ? 'wild_taiga' : cl === CL.DESERT ? 'wild_desert' : cl === CL.SAVANNA ? 'wild_savanna' : cl === CL.MARSH ? 'wild_marsh' : cl === CL.TUNDRA ? 'wild_tundra' : cl === CL.ROCK ? 'wild_rock' : cl === CL.SNOW ? 'wild_snow' : cl === CL.GRASS ? 'wild_grass' : cl === CL.FARM ? 'wild_farm' : null;
      if (!L) continue;
      for (const [k, p, times] of SCENES[L][0].items) for (let t = 0; t < times; t++) if (R() < p) bed.put(PROPS[k], u0 + R() * 64, v0 + R() * 64, R() * TAU, R, rect);
    }
    C.set(key, bed.out);
    return bed.out;
  }
}
