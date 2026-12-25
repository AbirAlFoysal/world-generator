// Which crossing has traffic lights, traffic police, signs or nothing, and where the posts and officers stand (the rules: ../catalog/traffic-control.js).
// Mixed into World (see ../World.js): `this` is the World instance. Main roads cross at the corners of the street cells: up to four
// cells share a crossing, so what it has depends on its place in the net alone. Side streets are settled inside their cell.

import { PROPS } from '../catalog/props.js';
import { AMBER, CONTROLS, DARK, GREEN, HAS_LIGHTS, HAS_POLICE, RED, SIGNAL_STYLE, chooseControl, roadFlow } from '../catalog/traffic-control.js';
import { hash3 } from '../util/hash.js';

const unit = h => (h >>> 0) / 4294967296;

export class TrafficControlMixin {
  // the crossing of the main roads I (vertical) and J (horizontal) of a town, or null where fewer than three roads meet
  // { x, y, kind, arms [north, south, east, west], a, b (flows of the vertical and the horizontal road), go: the road that has green or priority (0 vertical, 1 horizontal, -1 neither), owner [i, j] }
  mainCrossing(c, I, J) {
    const C = this._crossings || (this._crossings = new WeakMap()); let M = C.get(c); if (!M) C.set(c, M = new Map());
    const key = I * 65536 + J; if (M.has(key)) return M.get(key);
    const cells = [[I - 1, J - 1], [I, J - 1], [I - 1, J], [I, J]], on = cells.map(q => !!this.cell(c, q[0], q[1])), arms = [on[2] || on[3], on[0] || on[1], on[1] || on[3], on[0] || on[2]], n = arms.filter(Boolean).length;
    let o = null; const p = this.toWorld(c, I * c.S, J * c.S, [0, 0]);
    if (n > 2 && this.elev(p[0], p[1], 12) > 0.0008) {
      const F = (on, sec) => on ? roadFlow(sec) : 0, a = Math.max(F(arms[0], this.mainSection(c, true, I, J)), F(arms[1], this.mainSection(c, true, I, J - 1))), b = Math.max(F(arms[2], this.mainSection(c, false, J, I)), F(arms[3], this.mainSection(c, false, J, I - 1)));
      const u = k => unit(hash3(I * 31 + k, J, c.ns + 0x7c1)), old = c.form === 'organic', tier = c.pop >= 1e6 ? 3 : c.pop >= 150000 ? 2 : c.pop >= 20000 ? 1 : 0;
      const kind = chooseControl({ a, b, arms: n, tier, old, money: this.roadCare(c.country).money, style: SIGNAL_STYLE[this.roadStandard(c.country)] }, [u(1), u(2), u(3), u(4)]);
      const signs = kind === 'stop' || kind === 'give', go = signs ? (n < 4 ? (arms[0] && arms[1] ? 0 : 1) : a === b ? (u(5) < 0.5 ? 0 : 1) : a > b ? 0 : 1) : u(5) < 0.08 ? -1 : u(5) < 0.54 ? 0 : 1;
      o = { x: p[0], y: p[1], kind, arms, n, a, b, go, owner: cells[on.indexOf(true)], country: c.country };
    }
    M.set(key, o); return o;
  }
  // everything that rules the traffic of a cell: { crossings (those this cell looks after), props (on the pavement), middle (in the
  // middle of a crossing), ends: run => [what its start has, what its end has] (a key of CONTROLS, 'go' = has priority, or undefined) }
  trafficControl(c, cl) {
    const C = this._traffic || (this._traffic = new WeakMap()); let o = C.get(cl); if (o) return o;
    o = { crossings: [], props: [], middle: [], ends: new Map() }; C.set(cl, o); if (!this.blocks(c, cl).length) return o;
    const { runs, edges } = this.streetRuns(c, cl), q = [0, 0], S = SIGNAL_STYLE[this.roadStandard(c.country)], money = this.roadCare(c.country).money, tier = c.pop >= 1e6 ? 3 : c.pop >= 150000 ? 2 : c.pop >= 20000 ? 1 : 0;
    // s along the kerb of a run, d in from it: [x, y, part]; past the ends the kerb goes straight on
    const at = (g, s, d) => { let k = g.parts.length - 1; while (k > 0 && g.from[k] > s) k--; const l = g.parts[k], t = s - g.from[k], e = l.kerb - d; return [l.a[0] + l.ux * t + l.ox * e, l.a[1] + l.uy * t + l.oy * e, l]; };
    const dry = p => this.elev(p[0], p[1], 12) > 0.0008 && !(cl.nearRiver && this.riverDist(p[0], p[1]) < 3) && !(cl.nearRail && this.railDist(p[0], p[1]) < 4);
    // a prop whose front looks along (fx, fy)
    const put = (key, p, fx, fy, look, list = o.props) => { const it = PROPS[key]; if (!it) throw new Error('traffic control: no prop ' + key); if (dry(p)) list.push([it.id, p[0], p[1], fy, -fx, 1, look === undefined ? hash3(Math.round(p[0] * 10), Math.round(p[1] * 10), this.S + it.id) : look]); };
    const forward = g => { const l = g.parts[0]; return l.ox * l.uy - l.oy * l.ux > 0; };      // does the traffic at this kerb go along the run?
    const mark = (g, end, v) => { const e = o.ends.get(g) || [undefined, undefined]; e[end] = v; o.ends.set(g, e); };
    const lanes = g => g.side.filter(b => b.t === 'lane' || b.t === 'bus').length;
    // the posts for the traffic that arrives at (arrive) or has just left through (leave) one end of a run
    const post = (g, end, arrive, look, walk) => {
      const fwd = forward(g), sg = end ? 1 : -1, corner = end ? g.L + g.e1 : -g.e0, p = at(g, corner - sg * 5.6, 0.45), l = p[2], tx = fwd ? l.ux : -l.ux, ty = fwd ? l.uy : -l.uy, wide = lanes(g) > 1, long = lanes(g) > 2 || g.side.some(b => b.t === 'park' || b.t === 'verge') && wide;
      let key = arrive ? S.near : S.far; const over = S.over === (arrive ? 'near' : 'far');
      if (over) key = S.far === 'signalflat' ? (long ? 'signalflatlong' : 'signalflat') : wide ? (long ? 'signalmastlong' : 'signalmast') : arrive ? 'trafficlight' : 'signalmast';
      if (key) put(key, p, -tx, -ty, look);
      if (walk !== undefined) { const w = at(g, corner - sg * 0.4, 0.4); put('signalwalk', w, l.ox, l.oy, walk); }
    };
    const signAt = (g, end, kind) => { const sg = end ? 1 : -1, corner = end ? g.L + g.e1 : -g.e0, p = at(g, corner - sg * (g.main ? 5.6 : 2.4), 0.4), l = p[2], k = forward(g) ? -1 : 1; put(kind, p, l.ux * k, l.uy * k); };

    // ---- main roads: which corner of the cell each end lies at, and whether its road is a vertical one
    for (const g of [...runs, ...edges]) {
      if (!g.main || g.L < 12) continue; const z = g.parts[g.parts.length - 1], A = this.toLocal(c, g.parts[0].a[0], g.parts[0].a[1], [0, 0]), B = this.toLocal(c, z.b[0], z.b[1], [0, 0]), vert = Math.abs(B[1] - A[1]) > Math.abs(B[0] - A[0]);
      for (const end of [0, 1]) {
        if (!(end ? g.x1 : g.x0)) continue; const P = end ? B : A, I = cl.i + (P[0] - cl.x0 > cl.x1 - P[0] ? 1 : 0), J = cl.j + (P[1] - cl.y0 > cl.y1 - P[1] ? 1 : 0), X = this.mainCrossing(c, I, J); if (!X) continue;
        const arrive = forward(g) === (end === 1), axis = vert ? 0 : 1, own = X.go === axis, signs = X.kind === 'stop' || X.kind === 'give';
        mark(g, end, signs && own ? 'go' : X.kind);
        if (HAS_LIGHTS.has(X.kind)) {
          const look = X.kind === 'dead' || X.kind === 'deadpolice' ? DARK : X.kind === 'flashing' ? AMBER : own ? GREEN : RED;
          // the lights behind the crossing are for those who come from the other side
          if (arrive || X.arms[vert ? (P[1] - cl.y0 > cl.y1 - P[1] ? 0 : 1) : (P[0] - cl.x0 > cl.x1 - P[0] ? 2 : 3)]) post(g, end, arrive, look, arrive && money > 0.3 ? (look === DARK || look === AMBER ? DARK : own ? RED : GREEN) : undefined);
        } else if (arrive && g.pave !== 0) {
          if (X.kind === 'allstop') signAt(g, end, 'allstop'); else if (signs) { if (!own) signAt(g, end, X.kind === 'stop' ? 'stopsign' : 'giveway'); else if (S.sign === 'give' && money > 0.35) signAt(g, end, 'prioritysign'); }
        }
      }
    }
    for (const [I, J] of [[cl.i, cl.j], [cl.i + 1, cl.j], [cl.i, cl.j + 1], [cl.i + 1, cl.j + 1]]) {
      const X = this.mainCrossing(c, I, J); if (!X || X.owner[0] !== cl.i || X.owner[1] !== cl.j) continue; o.crossings.push(X);
      if (!HAS_POLICE.has(X.kind)) continue;
      const h = hash3(I, J, c.ns + 0x7c2), v = this.toWorld(c, I * c.S, J * c.S + 10, [0, 0]), w = this.toWorld(c, I * c.S + 10, J * c.S, [0, 0]), [a, b] = X.go === 1 ? [v, w] : [w, v], l = Math.hypot(b[0] - X.x, b[1] - X.y) || 1, s = h & 1 ? 1 : -1, fx = (b[0] - X.x) / l * s, fy = (b[1] - X.y) / l * s;
      put(X.kind === 'assisted' || unit(h) < 0.45 ? 'trafficcop' : 'policestand', [X.x, X.y], fx, fy, undefined, o.middle);
    }
    // a booth for the officers at some of the corners
    for (const X of o.crossings) if (HAS_POLICE.has(X.kind) && unit(hash3(Math.round(X.x), Math.round(X.y), 0x7c3)) < 0.4) {
      let best = null, bd = 60; for (const g of runs) if (g.main && g.pave >= 2.4 && g.L > 30) for (const end of [0, 1]) if (end ? g.x1 : g.x0) { const p = at(g, end ? g.L + g.e1 - 9 : 9 - g.e0, 1.15), d = Math.hypot(p[0] - X.x, p[1] - X.y); if (d < bd) { bd = d; best = p; } }
      if (best) put('policebooth', best, best[2].ox, best[2].oy);
    }

    // ---- side streets
    const mouths = [];
    for (const g of runs) {
      if (g.main || g.sec.steps || !g.side.length && !g.sec.B.length || g.L < 12) continue;
      const fwd = forward(g), end = fwd ? 1 : 0, meets = end ? g.x1 : g.x0, e = end ? g.e1 : g.e0; if (!g.side.length || !(e > 0 || meets)) continue;      // a one-way street has nobody waiting on one side
      const m = at(g, end ? g.L + g.e1 : -g.e0, -g.sec.car), h = k => unit(hash3(Math.round(m[0] * 2), Math.round(m[1] * 2), this.S + 0x7c4 + k)); let kind = 'none';
      if (meets) {
        const far = Math.min(...[0, 1].flatMap(i => [0, 1].map(j => { this.toWorld(c, i ? cl.x1 : cl.x0, j ? cl.y1 : cl.y0, q); return Math.hypot(q[0] - m[0], q[1] - m[1]); }))), busy = /^(local2|avenue2|works)$/.test(g.sec.key);
        if (busy && tier > 1 && far > 85 && money > 0.35 && g.L > 24 && h(1) < 0.22 && this.cell(c, cl.i, cl.j).net) kind = 'signals';
        else if (h(2) > (1 - money) * 0.7) kind = S.sign === 'none' ? (h(3) < money ? 'give' : 'none') : S.sign === 'give' && h(3) < 0.12 ? 'stop' : S.sign;
      } else if (S.all > 0.1 ? h(2) < 0.35 * money + 0.1 : h(2) < 0.07) kind = 'stop';
      if (kind === 'none') { mark(g, end, 'none'); continue; }
      mark(g, end, kind); if (kind === 'signals') mouths.push({ g, end, m, wide: g.sec.car + g.sec.pave }); else signAt(g, end, kind === 'stop' ? 'stopsign' : 'giveway');
    }
    // lights where a side street meets a main road: a post for the side street, and one for each direction of the main road
    for (const { g, end, m, wide } of mouths) {
      let near = null, off = null;
      for (const r of runs) if (r.main) for (const e of [0, 1]) if (!(e ? r.x1 : r.x0)) { const p = at(r, e ? r.L + r.e1 : -r.e0, 0), d = Math.hypot(p[0] - m[0], p[1] - m[1]); if (d < wide + 5 && r.L > 20) { if (forward(r) === (e === 1)) near = [r, e]; else off = [r, e]; } }
      if (!near) { mark(g, end, 'stop'); signAt(g, end, 'stopsign'); continue; }
      const green = unit(hash3(Math.round(m[0]), Math.round(m[1]), 0x7c5)) < 0.7, look = green ? GREEN : RED, [r, e] = near, p = at(r, e ? r.L + r.e1 - 1.4 : 1.4 - r.e0, 0.45), l = p[2], k = forward(r) ? 1 : -1;
      { const s = at(g, end ? g.L + g.e1 - 2.6 : 2.6 - g.e0, 0.4), z = s[2], f = forward(g) ? -1 : 1; put('trafficlight', s, z.ux * f, z.uy * f, green ? RED : GREEN); }
      put('trafficlight', p, -l.ux * k, -l.uy * k, look); put('trafficlight', at(r, e ? r.L + r.e1 - 2.2 : 2.2 - r.e0, 0.45), l.ux * k, l.uy * k, look); mark(r, e, 'signals');
      if (off) { const [r2, e2] = off, p2 = at(r2, e2 ? r2.L + r2.e1 - 1.4 : 1.4 - r2.e0, 0.45), l2 = p2[2], k2 = forward(r2) ? -1 : 1; put('trafficlight', p2, l2.ux * k2, l2.uy * k2, look); }
      o.crossings.push({ x: m[0], y: m[1], kind: 'signals', side: true, n: 3, country: c.country });
    }
    return o;
  }
  // what the information card of a crossing says
  describeCrossing(X) {
    const K = CONTROLS[X.kind], st = SIGNAL_STYLE[this.roadStandard(X.country)], rows = [['Who goes first', K.rule], ['Roads', X.side ? 'a side street meets a main road' : `${X.n} arms`]];
    if (HAS_LIGHTS.has(X.kind)) rows.push(['Lights', X.side ? 'on posts' : st.label]);
    return rows;
  }
}
