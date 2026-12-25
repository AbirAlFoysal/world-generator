// Streets in a whole world. What happens on them: a complete table, layouts that leave traffic its room, and rare things that stay
// rare. And on hillsides: streets level from side to side, and a way to the street for every car.

import test from 'node:test';
import assert from 'node:assert/strict';
import { CONTROLS, EVENT_GROUPS, HAS_LIGHTS, HAS_POLICE, PROPS, PROP_LIST, ROAD_EVENTS, SIGNAL_STYLE, World, chooseControl, countryLanes, describeEvent, eventLength, layEvent, signalNeed } from '../public/js/world/index.js';
import { createChunkBuilder } from '../public/js/street3d/chunk-builder.js';
import { rng } from '../public/js/world/util/hash.js';

let W = null; const world = () => W || (W = new World('atlas'));

test('every kind of event has rates, variants, a group and props that exist', () => {
  assert.ok(ROAD_EVENTS.length >= 50 && new Set(ROAD_EVENTS.map(e => e.key)).size === ROAD_EVENTS.length);
  for (const e of ROAD_EVENTS) {
    assert.ok(EVENT_GROUPS[e.group], e.key); assert.equal(e.rates.length, 6, e.key); assert.ok(e.rates.some(v => v > 0) && e.rates.every(v => v >= 0), e.key);
    assert.ok(e.variants.length && e.variants.every(v => v.w > 0), e.key);
  }
  assert.ok(ROAD_EVENTS.reduce((t, e) => t + e.variants.length, 0) >= 100);
});

test('layouts: nothing in the room left for traffic, the same every time', () => {
  const S = countryLanes({ n: [1, 1], lane: 3.65, sh: 1.5, med: 0, ish: 0, hw: 5.15 }, 1); let laid = 0;
  for (const E of ROAD_EVENTS) for (const V of E.variants) {
    const lay = () => { const R = rng(77), w = eventLength(V, 1, 0.5); return layEvent(E, V, S, w, R, PROPS); }, a = lay(), b = lay();
    assert.equal(JSON.stringify(a), JSON.stringify(b), `${E.key}/${V.name}`); if (!a) continue; laid++;
    assert.ok(a.s1 > a.s0 && a.props.every(p => p.slice(1, 4).every(Number.isFinite)), `${E.key}/${V.name}`);
    assert.ok(describeEvent(E, V, a).length >= 2, E.key);
  }
  assert.ok(laid > 90, `${laid} laid`);
});

test('country roads: events are the same in any order, lie on their road, and the rare ones are rare', { timeout: 300000 }, () => {
  const w = world(), roads = w.roads.filter(r => r.cls < 4 && w.roadSlots(r) > 3).filter((_, i) => i % 9 === 0), n = {}; let km = 0, all = 0;
  for (const r of roads) for (let k = 0; k < w.roadSlots(r); k++) {
    km++; const e = w.roadEvent(r, k); if (!e) continue; all++; n[e.key] = (n[e.key] || 0) + 1;
    if (all % 40) continue;
    assert.deepEqual(w._roadEvent(r, k), e);
    const h = w.roadHalf(r); let d = 1e9; const P = r.trim; for (let i = 0; i + 3 < P.length; i += 2) { const dx = P[i + 2] - P[i], dy = P[i + 3] - P[i + 1], f = Math.max(0, Math.min(1, ((e.mx - P[i]) * dx + (e.my - P[i + 1]) * dy) / (dx * dx + dy * dy || 1))); d = Math.min(d, Math.hypot(P[i] + dx * f - e.mx, P[i + 1] + dy * f - e.my)); }
    assert.ok(d < h, `${e.key} is ${d.toFixed(1)} m from its road`);
    assert.ok(!w.cityAt(e.mx, e.my) && w.elev(e.mx, e.my, 12) > 0, e.key);
    const box = w.roadEventsInRect(e.mx - 20, e.my - 20, e.mx + 20, e.my + 20); assert.ok(box.some(q => q.key === e.key && q.x === e.x), `${e.key} is found again`);
  }
  const rate = all / km * 1000; assert.ok(rate > 40 && rate < 130, `${rate.toFixed(0)} events per 1000 km`);
  const t = k => (n[k] || 0); assert.ok(t('breakdowncar') > 5 * t('crash'), 'far more breakdowns than serious crashes');
  assert.ok(t('patching') > 20 * t('sinkhole') && t('sinkhole') + t('parade') + t('filming') < all * 0.01, 'sinkholes and film sets are rare');
});

test('towns: no event on a stairway, none on another, cars are not parked in them', { timeout: 300000 }, () => {
  const w = world(); let seen = 0;
  for (const c of w.cities.filter((_, i) => i % 400 === 7)) for (const [i, j] of [[0, 0], [-1, 0], [0, -1]]) {
    const cl = w.cell(c, i, j); if (!cl) continue; w.blocks(c, cl); const E = w.streetEvents(c, cl); seen += E.length;
    for (const e of E) assert.ok(!e.run.sec.steps && e.s1 - e.s0 <= e.run.L, e.key);
    for (let a = 0; a < E.length; a++) for (let b = 0; b < a; b++) assert.ok(Math.hypot(E[a].mx - E[b].mx, E[a].my - E[b].my) >= (E[a].s1 - E[a].s0 + E[b].s1 - E[b].s0) / 2, 'two events on one spot');
    const P = w.streetProps(c, cl), ev = P.event.map(q => q[0]).filter(q => PROP_LIST[q[0]].rx > 1.8), parked = P.road.filter(q => PROP_LIST[q[0]].rx > 1.8);
    for (const p of ev) for (const q of parked) assert.ok(Math.hypot(p[1] - q[1], p[2] - q[2]) > 1.2, 'a parked car in an event');
  }
  assert.ok(seen > 3, `${seen} events seen`);
});

test('motorway toll plazas have booths', () => {
  const w = world(), T = w.places.filter(p => p.type === 'toll'), with_ = T.filter(p => { const e = w.plazaEvent(p); return e && e.props.some(q => PROP_LIST[q[0]].key === 'tollbooth'); });
  assert.ok(T.length && with_.length > T.length * 0.8, `${with_.length} of ${T.length}`);
});

test('hill towns: streets are level from side to side, and cars can drive from their plots to the street', { timeout: 300000 }, () => {
  const w = world(), b = createChunkBuilder(w, null), q = [0, 0], lean = [], land = [], step = []; let cells = 0, bays = 0, out = 0;
  for (const c of w.cities.filter((c, i) => c.name === 'Finhelera' || i % 211 === 4)) for (const [i, j] of [[0, 0], [-1, 0], [0, -1], [1, 0], [0, 1], [-1, -3], [1, -2], [0, -2]]) {
    const cl = w.cell(c, i, j); if (!cl || cells > 7 || w.cellSlope(c, i, j) < 0.12) continue; w.blocks(c, cl); if (!cl.net) continue; cells++;
    const sg = b.streetGrid(c, cl), h = (x, y) => { w.toLocal(c, x, y, q); return sg.heightAt(q[0], q[1]); };
    for (const g of w.streetRuns(c, cl).runs) for (const l of g.parts) {
      if (g.main || g.sec.steps || l.L < 25) continue; const at = d => [l.a[0] + l.ux * l.L / 2 + l.ox * (l.kerb + d), l.a[1] + l.uy * l.L / 2 + l.oy * (l.kerb + d)], W = g.sec.car * 2, A = at(0), Z = at(W);
      lean.push(Math.abs(h(...A) - h(...Z)) / W); land.push(Math.abs(b.landH(...A) - b.landH(...Z)) / W);
    }
    for (const bl of w.blocks(c, cl)) {
      const S = sg.shelves.get(bl); if (S) w.carAreas(c, bl).forEach((a, k) => { if (a.via) return; const r = a.r, m = a.side === 1 ? [r[2], (r[1] + r[3]) / 2] : a.side === 3 ? [r[0], (r[1] + r[3]) / 2] : [(r[0] + r[2]) / 2, a.side ? r[3] : r[1]], p = w.rigid(w.frame(c, bl), ...m, [0, 0]).slice(); step.push(Math.abs(S[k].z(...m) - h(p[0], p[1]))); });
      if (!w.onTerraces(bl)) continue; const A = w.carAreas(c, bl), f = w.frame(c, bl);
      for (const p of w.blockProps(c, bl)) if (/^bay/.test(PROP_LIST[p[0]].key)) { bays++; w.unrigid(f, p[1], p[2], q); if (A.some(({ r }) => q[0] > r[0] && q[0] < r[2] && q[1] > r[1] && q[1] < r[3])) out++; }
      const lot = w.carLot(c, bl); assert.ok(!lot || lot.lane, 'a car park on a hillside has a lane to the street');
    }
  }
  const mid = (A, f) => A.sort((x, y) => x - y)[Math.floor(A.length * f)];
  assert.ok(cells > 2 && lean.length > 100, `${cells} cells, ${lean.length} streets`);
  assert.ok(mid(land, 0.5) > 0.12, 'the land leans'); assert.ok(mid(lean, 0.5) < 0.01 && mid(lean, 0.9) < 0.12, `the streets do not: ${mid(lean, 0.5).toFixed(3)}, ${mid(lean, 0.9).toFixed(3)}`);
  assert.ok(step.length > 10 && mid(step, 0.95) < 0.5, `cars meet the street within ${mid(step, 0.95).toFixed(2)} m of its height`);
  assert.ok(bays > 5 && out >= bays * 0.95, `${out} of ${bays} bays lie on a shelf at the street`);
});

test('crossings: lights only where traffic wants them, more of them working in rich countries, police mostly in poor ones', () => {
  const S = SIGNAL_STYLE.british, tally = (a, b, tier, money) => { const n = {}; for (let k = 0; k < 4000; k++) { const R = rng(k * 7 + 1), q = chooseControl({ a, b, arms: 4, tier, old: false, money, style: S }, [R(), R(), R(), R()]); n[q] = (n[q] || 0) + 1 / 4000; } return n; };
  const sum = (n, set) => [...set].reduce((t, k) => t + (n[k] || 0), 0);
  assert.ok(sum(tally(4, 4, 3, 0.95), HAS_LIGHTS) > 0.9); assert.ok(sum(tally(1, 1, 0, 0.95), HAS_LIGHTS) === 0); assert.ok(sum(tally(1, 1, 3, 0.95), HAS_LIGHTS) < 0.25);
  const rich = tally(3, 3, 3, 0.95), poor = tally(3, 3, 3, 0.05); assert.ok(rich.signals > 0.85 && poor.signals < 0.3, `${rich.signals} ${poor.signals}`);
  assert.ok(sum(poor, HAS_POLICE) > 0.4 && sum(rich, HAS_POLICE) < 0.05, `${sum(poor, HAS_POLICE)} ${sum(rich, HAS_POLICE)}`);
  for (const a of [1, 1.6, 2, 2.5, 3, 4]) for (let t = 1; t < 4; t++) assert.ok(signalNeed(a, a, 4, t, false) >= signalNeed(a, a, 4, t - 1, false) && signalNeed(a, a, 3, t, false) <= signalNeed(a, a, 4, t, false));
});

test('crossings in towns: all arms agree, crossing roads never have green together, posts stand off the road and face the traffic', { timeout: 300000 }, () => {
  const w = world(), kinds = new Set(), seen = new Map(), owners = new Map(); let posts = 0, off = 0;
  for (const c of w.cities.filter((c, i) => c.pop > 150000 ? i % 5 === 0 : i % 160 === 7).slice(0, 12)) for (const [i, j] of [[0, 0], [1, 0], [0, 1]]) {
    const cl = w.cell(c, i, j); if (!cl) continue; const T = w.trafficControl(c, cl), { runs } = w.streetRuns(c, cl);
    assert.equal(w.trafficControl(c, cl), T); for (const e of T.ends.values()) for (const k of e) if (k) { assert.ok(k === 'go' || CONTROLS[k], k); kinds.add(k); }
    for (const X of T.crossings) if (!X.side) { const k = `${c.id} ${X.x.toFixed(1)} ${X.y.toFixed(1)}`; assert.ok(!owners.has(k), 'looked after by one cell only'); owners.set(k, 1); assert.ok(X.n > 2); }
    for (const q of T.props) {
      const it = PROP_LIST[q[0]]; assert.ok(q.slice(1, 5).every(Number.isFinite) && Math.abs(Math.hypot(q[3], q[4]) - 1) < 1e-6, it.key); posts++;
      // the nearest kerb of its cell: the post stands between it and the houses
      let d = 1e9; for (const g of runs) for (const l of g.parts) { const s = (q[1] - l.a[0]) * l.ux + (q[2] - l.a[1]) * l.uy; if (s > -9 && s < l.L + 9) { const e = (q[1] - l.a[0]) * l.ox + (q[2] - l.a[1]) * l.oy - l.kerb; if (Math.abs(e) < Math.abs(d)) d = e; } }
      if (d > 0.05 && d < 1e8) off++;
      if (/^(trafficlight|signal)/.test(it.key) && it.key !== 'signalwalk') { const X = T.crossings.filter(X => !X.side).find(X => Math.hypot(X.x - q[1], X.y - q[2]) < 40); if (X && q[6] < 3 && X.go >= 0 && X.kind === 'signals') { const v = Math.abs(-q[4] * -c.sin + q[3] * c.cos) > 0.9 ? 0 : 1, k = `${c.id} ${X.x} ${X.y}`, M = seen.get(k) || [new Set(), new Set()]; M[v].add(q[6]); seen.set(k, M); } }
    }
  }
  assert.ok(posts > 100 && off < posts * 0.03, `${off} of ${posts} posts stand on the road`);
  assert.ok(kinds.has('signals') && kinds.has('go') && kinds.size >= 5, [...kinds].join());
  assert.ok(seen.size > 2, `${seen.size} lit crossings`); for (const [k, [a, b]] of seen) assert.ok(!(a.has(2) && b.has(2)), `green both ways at ${k}`);
});

test('public car parks and crossings of every kind can be built in 3D', { timeout: 300000 }, () => {
  const w = world(), b = createChunkBuilder(w, null), spots = new Map();      // a chunk has the cells whose middle lies in it
  for (const c of w.cities.filter((c, i) => c.pop > 60000 && i % 3 === 0)) {
    if (spots.size > 5) break;
    for (let i = -2; i < 3; i++) for (let j = -2; j < 3; j++) { const X = w.mainCrossing(c, i, j); if (X && /^(signals|assisted|police|deadpolice|give)$/.test(X.kind) && !spots.has(X.kind)) spots.set(X.kind, w.toWorld(c, (X.owner[0] + 0.5) * c.S, (X.owner[1] + 0.5) * c.S, [0, 0])); }
  }
  // car parks as big as a block are rare: look in the quarters that may have one
  search: for (const c of w.cities.filter(c => c.pop > 60000)) { const n = Math.min(8, w.cellRange(c)); for (let i = -n; i < n; i++) for (let j = -n; j < n; j++) { const cl = w.cell(c, i, j); if (cl && w.blockShare(c, cl.q, 'parking') && w.blocks(c, cl).some(b => b.type === 'parking')) { spots.set('parking', w.toWorld(c, (i + 0.5) * c.S, (j + 0.5) * c.S, [0, 0])); break search; } } }
  assert.ok(spots.has('parking') && spots.has('signals') && spots.size > 3, [...spots.keys()].join());
  for (const [k, [x, y]] of spots) { const g = b.buildChunk(Math.floor(x / 512), Math.floor(y / 512), 8); let r; do r = g.next(); while (!r.done); assert.ok(r.value.flat.n > 1000, k); if (k === 'signals') assert.ok(r.value.props.some(p => /^(trafficlight|signal)/.test(PROP_LIST[p[0]].key)), 'lights are there'); if (k === 'police') assert.ok(r.value.props.some(p => /^(trafficcop|policestand)$/.test(PROP_LIST[p[0]].key)), 'an officer is there'); }
});
