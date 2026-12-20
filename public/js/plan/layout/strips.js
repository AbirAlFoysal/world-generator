// Layout helpers: dividing a strip of floor into rooms.

// ------------------------------------------------------------------ layout helpers
// allocate weighted pieces along strips: strips = [{x0, x1, y0, y1}] (horizontal strips)
// share pieces (weights ws) between strips in proportion to strip area, then split each strip by weight
export function alloc(strips, ws, minW, mins) {
  minW = minW || 2.4;
  strips = strips.filter(st => st.x1 - st.x0 >= Math.min(minW, 2.0));
  const out = [];
  if (!strips.length || !ws.length) return out;
  const A = strips.map(st => (st.x1 - st.x0) * (st.y1 - st.y0)), At = A.reduce((a, b) => a + b, 0), N = ws.length;
  // largest-remainder counts, capped by how many minimum-width pieces a strip can hold
  const cap = strips.map(st => Math.max(1, Math.floor((st.x1 - st.x0) / minW)));
  const raw = A.map(a => N * a / At), cnt = raw.map((v, i) => Math.min(cap[i], Math.floor(v)));
  let left = N - cnt.reduce((a, b) => a + b, 0);
  const ord = raw.map((v, i) => [v - Math.floor(v), i]).sort((a, b) => b[0] - a[0]);
  for (let guard = 0; left > 0 && guard < 50; guard++) { let moved = false; for (const [, i] of ord) { if (left > 0 && cnt[i] < cap[i]) { cnt[i]++; left--; moved = true; } } if (!moved) break; }
  let k = 0;
  strips.forEach((st, si) => {
    const n = cnt[si];
    if (!n || k >= N) { out.push({ x: st.x0, y: st.y0, w: st.x1 - st.x0, h: st.y1 - st.y0, strip: st, filler: true }); return; }
    const idx = []; for (let q = 0; q < n && k < N; q++) idx.push(k++);
    const L = st.x1 - st.x0;
    // proportional widths, but no piece narrower than its minimum (the others give way)
    let wsz = idx.map(q => ws[q]), fixed = idx.map(() => false);
    // minimums only when they leave the flexible pieces at least as much as they need themselves
    const useMins = mins && idx.reduce((a, q) => a + mins[q], 0) <= L * 0.92;
    for (let it = 0; it < 3 && useMins; it++) {
      const freeL = L - idx.reduce((a, q, m) => a + (fixed[m] ? mins[q] : 0), 0), tw2 = idx.reduce((a, q, m) => a + (fixed[m] ? 0 : wsz[m]), 0) || 1;
      let changed = false;
      idx.forEach((q, m) => { if (!fixed[m] && freeL * wsz[m] / tw2 < mins[q]) { fixed[m] = true; changed = true; } });
      if (!changed) break;
    }
    if (fixed.every(Boolean)) fixed = idx.map(() => false);
    const freeL = L - idx.reduce((a, q, m) => a + (fixed[m] ? mins[q] : 0), 0), tw = idx.reduce((a, q, m) => a + (fixed[m] ? 0 : wsz[m]), 0) || 1;
    let x = st.x0;
    idx.forEach((q, m) => { const w = m === idx.length - 1 ? st.x1 - x : fixed[m] ? mins[q] : Math.max(0.5, freeL * wsz[m] / tw); out.push({ x, y: st.y0, w, h: st.y1 - st.y0, strip: st, k: q }); x += w; });
  });
  return out;
}
// a leftover piece of floor becomes a store / plant room
export function filler(P, p, cor) {
  // spare floor: big pieces extend the building's main use, small ones are stores / plant
  const a = p.w * p.h, z = P.fillZ;
  if (a > 120 && z && !/^(stair|lift|plant|store)$/.test(z.t)) { const R = P.room(p.x, p.y, p.w, p.h, (z.base || z.n).replace(/ \d.*$/, '') + (z.big ? ' (continued)' : ''), z.t, Object.assign({ cside: p.strip && p.strip.cside }, z.o)); if (cor) P.link(R, cor, z.big ? 1.8 : 0.9); return R; }
  const R = P.room(p.x, p.y, p.w, p.h, a > 30 ? (a > 120 ? 'Storage' : P.S.q === 0 ? 'Bicycle store & plant room' : 'Plant & storage') : 'Store', a > 30 && a <= 120 ? 'plant' : 'store');
  if (cor) P.link(R, cor, 0.9); return R;
}

