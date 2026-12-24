// Close up, the streets of a town on the map: parking bays, cycle and bus lanes, lane lines, dividers and zebras.
// The same runs as in the 3D view (world.streetRuns, ../../world/parts/road-sections.js).

export function drawStreetMarks(ctx, world, c, cl, X0, Y0, mpp, res) {
  const { runs, edges } = world.streetRuns(c, cl), sx = x => (x - X0) / mpp, sy = y => (y - Y0) / mpp, m = 40 / mpp;
  const P = { bike: new Path2D(), bus: new Path2D(), med: new Path2D(), solid: new Path2D(), dash: new Path2D(), bay: new Path2D(), mid: new Path2D(), midDash: new Path2D(), zebra: new Path2D() };
  let amber = false;
  for (const g of [...runs, ...edges]) {
    const { parts, from, L, sec, side } = g, n = parts.length; if (!side.length || L < 5) continue;
    const X = parts.map(p => sx(p.a[0])), Y = parts.map(p => sy(p.a[1])); X.push(sx(parts[n - 1].b[0])); Y.push(sy(parts[n - 1].b[1]));
    if (Math.max(...X) < -m || Math.min(...X) > res + m || Math.max(...Y) < -m || Math.min(...Y) > res + m) continue;
    amber = amber || world.streetYellow(sec);
    const kerb = parts[0].kerb, z0 = g.main && g.x0 ? 5.2 : g.x0 ? 2 : 0.6, z1 = g.main && g.x1 ? 5.2 : g.x1 ? 2 : 0.6;
    const at = (s, d) => { let k = 0; while (k < n - 1 && from[k + 1] < s) k++; const p = parts[k], t = s - from[k], e = kerb + d; return [sx(p.a[0] + p.ux * t + p.ox * e), sy(p.a[1] + p.uy * t + p.oy * e)]; };
    const lo = d => -g.e0 + g.c0 * d + z0, hi = d => L + g.e1 - g.c1 * d - z1;
    const line = (p, d, s0 = lo(d), s1 = hi(d), on = false) => { if (s1 - s0 < 0.5) return; const S = [s0, ...from.filter(s => s > s0 && s < s1), s1]; S.forEach((s, i) => { const q = at(s, d); if (i || on) p.lineTo(q[0], q[1]); else p.moveTo(q[0], q[1]); }); };
    const area = (p, a, b) => { if (hi(b) - lo(b) < 1 || hi(a) - lo(a) < 1) return; line(p, a); for (const s of [hi(b), ...from.filter(s => s > lo(b) && s < hi(b)).reverse(), lo(b)]) { const q = at(s, b); p.lineTo(q[0], q[1]); } p.closePath(); };
    if (sec.steps) { if (g.first) for (let s = 0.6; s < L; s += 1.2) { const q = at(s, 0), r = at(s, sec.car * 2); P.zebra.moveTo(q[0], q[1]); P.zebra.lineTo(r[0], r[1]); } continue; }      // a public stairway
    let d = 0, prev = '';
    for (const b of side) {
      const e = d + b.w;
      if (b.t === 'park') { const N = Math.floor((L - 6) / 6) * 6; if (N > 6) { line(P.bay, e, 6, N); for (let s = 6; s <= N; s += 6) { const q = at(s, d), r = at(s, e); P.bay.moveTo(q[0], q[1]); P.bay.lineTo(r[0], r[1]); } } }
      else if (b.t === 'verge') area(P.med, d, e);
      else if (b.t === 'bike' || b.t === 'bus') area(P[b.t], d, e);
      else if (prev === 'lane') line(P.dash, d);
      prev = b.t; d = e;
    }
    if (sec.med) area(P.med, sec.car - sec.med / 2, sec.car);
    else if (sec.centre === 'dash') { if (g.first) line(P.midDash, sec.car); } else if (sec.centre === 'double') line(P.mid, sec.car - 0.15);
    if (g.main) for (const e of [0, 1]) if (e ? g.x1 : g.x0) for (let x = 0.25; x < sec.car - sec.med / 2; x += 1) { const s = e ? L + g.e1 - g.c1 * x - 0.9 : -g.e0 + g.c0 * x + 0.9, q = at(s, x), r = at(s + (e ? -3.2 : 3.2), x); P.zebra.moveTo(q[0], q[1]); P.zebra.lineTo(r[0], r[1]); }
  }
  const mid = amber ? '#d39a22' : '#a9a294', w = Math.max(0.6, 0.15 / mpp);
  ctx.save(); ctx.lineCap = 'butt'; ctx.lineJoin = 'round';
  ctx.fillStyle = '#f1cfc6'; ctx.fill(P.bike); ctx.fillStyle = '#f3dccb'; ctx.fill(P.bus); ctx.fillStyle = '#c9e8c1'; ctx.fill(P.med);
  ctx.lineWidth = w; ctx.strokeStyle = '#cdc7ba'; ctx.stroke(P.bay);
  ctx.strokeStyle = mid; ctx.stroke(P.mid);
  ctx.strokeStyle = '#b9b2a4'; ctx.lineWidth = 0.5 / mpp; ctx.stroke(P.zebra);
  ctx.lineWidth = w; ctx.setLineDash([3 / mpp, 5 / mpp]); ctx.strokeStyle = '#b9b2a4'; ctx.stroke(P.dash); ctx.strokeStyle = mid; ctx.stroke(P.midDash);
  ctx.restore();
}
