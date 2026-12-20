// Furniture helpers shared by many room types.

// ------------------------------------------------------------------ furniture helpers
export function chairsAround(P, R, t, n, c, H) {
  // n chairs spread on the long sides of table t (then the ends)
  const hor = t.w >= t.h, L = hor ? t.w : t.h, per = Math.max(1, Math.floor(L / 0.6)), cs = 0.46, out = [];
  const sides = [];
  for (let k = 0; k < Math.min(per, Math.ceil(n / 2)); k++) sides.push(['a', k], ['b', k]);
  if (n > 2 * per || (n % 2 === 1 && n > 2)) sides.push(['e1', 0], ['e2', 0]);
  let placed = 0;
  const m = Math.min(per, Math.ceil(n / 2)), step = L / m;
  for (const [sd, k] of sides) {
    if (placed >= n) break;
    let x, y;
    const off = step * (k + 0.5) - cs / 2;
    if (hor) {
      if (sd === 'a') { x = t.x + off; y = t.y - cs - 0.02; } else if (sd === 'b') { x = t.x + off; y = t.y + t.h + 0.02; }
      else if (sd === 'e1') { x = t.x - cs - 0.02; y = t.y + t.h / 2 - cs / 2; } else { x = t.x + t.w + 0.02; y = t.y + t.h / 2 - cs / 2; }
    } else {
      if (sd === 'a') { y = t.y + off; x = t.x - cs - 0.02; } else if (sd === 'b') { y = t.y + off; x = t.x + t.w + 0.02; }
      else if (sd === 'e1') { y = t.y - cs - 0.02; x = t.x + t.w / 2 - cs / 2; } else { y = t.y + t.h + 0.02; x = t.x + t.w / 2 - cs / 2; }
    }
    if (P.free(R, x, y, cs, cs)) { out.push(P.put(R, x, y, cs, cs, 'Chair', 0.82, 'chair', 'seat height 46 cm', c || P.pal.wood2[0])); placed++; }
  }
  return out;
}
// table + chairs centred in the free part of a room
export function tableSet(P, R, tw, th, seats, name, info, c, round, cx, cy) {
  cx = cx === undefined ? R.x + R.w / 2 : cx; cy = cy === undefined ? R.y + R.h / 2 : cy;
  const tries = [[0, 0], [0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4], [0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8], [1.2, 0.4], [-1.2, -0.4], [1.2, -0.4], [-1.2, 0.4]];
  for (const [dx, dy] of tries) {
    for (const [w, h] of [[tw, th], [th, tw]]) {
      const x = cx + dx - w / 2, y = cy + dy - h / 2;
      // the chairs need ~0.55 m around the table
      if (!P.free(R, x - 0.5, y - 0.5, w + 1.0, h + 1.0) && seats > 0) continue;
      if (!P.free(R, x, y, w, h)) continue;
      const t = P.put(R, x, y, w, h, name, 0.75, round ? 'rtable' : 'table', info, c || P.pal.wood2[0]);
      if (seats) chairsAround(P, R, t, seats);
      return t;
    }
  }
  return null;
}
export const W2 = P => P.pal.wood2;

