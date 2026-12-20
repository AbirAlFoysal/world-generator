// Sea ports and their layout.
// Mixed into World (see ../World.js): `this` is the World instance.

import { hash3, rng } from '../util/hash.js';

export class PortsMixin {
  // -------------------------------------------------------- sea ports
  genPorts() {
    this.ports = [];
    for (const c of this.cities) {
      if (!c.coastal || c.pop < 15000) continue;
      let best = null;
      for (let q = 0; q < 24; q++) {
        const a = q / 24 * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
        for (let d = 150; d < c.R * 1.5 + 600; d += 150)
          if (this.elev(c.x + ca * d, c.y + sa * d, 12) <= 0) { if (!best || d < best[0]) best = [d, ca, sa]; break; }
      }
      if (!best) continue;
      let [d, ca, sa] = best, lx = c.x, ly = c.y, ok = false;
      for (let s = Math.max(0, d - 400); s < d + 400; s += 15) {
        const x = c.x + ca * s, y = c.y + sa * s;
        if (this.elev(x, y, 16) <= 0.0005) { ok = true; break; }
        lx = x; ly = y;
      }
      if (!ok) continue;
      const g = 150;
      let nx = -(this.elev(lx + g, ly, 16) - this.elev(lx - g, ly, 16)), ny = -(this.elev(lx, ly + g, 16) - this.elev(lx, ly - g, 16));
      const nl = Math.hypot(nx, ny); if (nl < 1e-7) { nx = ca; ny = sa; } else { nx /= nl; ny /= nl; }
      const kind = c.pop >= 900000 ? 'container' : c.pop >= 120000 ? 'ferry' : 'harbour';
      const w = { container: 2200, ferry: 900, harbour: 420 }[kind], depth = { container: 420, ferry: 220, harbour: 120 }[kind], reach = { container: 300, ferry: 230, harbour: 150 }[kind];
      if (this.elev(lx + nx * reach, ly + ny * reach, 12) > 0 || this.elev(lx - nx * depth * 0.7, ly - ny * depth * 0.7, 12) <= 0) continue;
      const ang = Math.atan2(ny, nx) - Math.PI / 2;
      const p = { id: this.ports.length, city: c, kind, x: lx, y: ly, nx, ny, ang, ca: Math.cos(ang), sa: Math.sin(ang), w, depth, reach, lay: null,
        seed: hash3(c.id, 77, this.S + 4040), name: kind === 'container' ? `Port of ${c.name}` : kind === 'ferry' ? `${c.name} Port & Ferry Terminal` : `${c.name} Harbour` };
      p.terminal = [lx + nx * reach * 0.8, ly + ny * reach * 0.8];
      c.port = p;
      this.ports.push(p);
    }
  }
  portsInRect(x0, y0, x1, y1) { return this.ports.filter(p => p.x + p.w >= x0 && p.x - p.w <= x1 && p.y + p.w >= y0 && p.y - p.w <= y1); }
  portAt(x, y) {
    for (const p of this.ports) {
      if (Math.abs(x - p.x) > p.w || Math.abs(y - p.y) > p.w) continue;
      const dx = x - p.x, dy = y - p.y, u = dx * p.ca + dy * p.sa, v = -dx * p.sa + dy * p.ca;
      if (Math.abs(u) <= p.w / 2 && v >= -p.depth && v <= p.reach) return p;
    }
    return null;
  }
  portLayout(p) {
    if (p.lay) return p.lay;
    const r = rng(p.seed), w = p.w, D = p.depth, R = p.reach, B = [], X = { quay: [], piers: [], boxes: [], cranes: [], ships: [], pontoons: [], boats: [], lots: [] };
    X.quay.push([-w / 2, -D, w / 2, 0]);
    if (p.kind === 'container') {
      X.quay.push([-w / 2, 0, w / 2, 70]);                                           // reclaimed quay
      for (let u = -w / 2 + 40; u < w / 2 - 60; u += 85) X.cranes.push(u);
      for (let u = -w / 2 + 30; u < w / 2 - 300; u += 260 + r() * 80) X.ships.push([u + 140, 92, 250 + r() * 60, 38, 'container ship']);
      X.piers.push([w / 2 - 260, 0, w / 2 - 200, R], [-w / 2 + 120, 0, -w / 2 + 170, R * 0.8]);
      X.ships.push([w / 2 - 300, R * 0.6, 200, 32, 'bulk carrier']);
      for (let u = -w / 2 + 40; u < w / 2 - 40; u += 70) for (let v = -D + 60; v < -30; v += 18) if (r() < 0.8) X.boxes.push([u, v, u + 60, v + 12, Math.floor(r() * 6)]);
      B.push([-w / 2 + 20, -D + 10, -w / 2 + 180, -D + 50, 1, 'Bonded warehouse', 'i'], [-w / 2 + 200, -D + 10, -w / 2 + 360, -D + 50, 1, 'Warehouse', 'i'],
        [w / 2 - 140, -D + 10, w / 2 - 70, -D + 50, 4, 'Port authority & customs', 'c'], [w / 2 - 60, -D + 10, w / 2 - 20, -D + 40, 2, 'Truck gate', 'c']);
      X.lots.push([-w / 2 + 380, -D + 8, -w / 2 + 600, -D + 52]);
    } else if (p.kind === 'ferry') {
      X.piers.push([-25, 0, 25, R - 30], [-130, R - 30, 130, R]);
      X.ships.push([-10, R + 16, 150, 26, 'car ferry'], [10, R + 50, 110, 22, 'passenger ferry']);
      B.push([-60, -90, 60, -30, 2, 'Ferry terminal', 't'], [80, -100, 130, -60, 2, 'Customs & ticket office', 'c'], [-w / 2 + 20, -D + 20, -w / 2 + 160, -D + 80, 1, 'Cargo shed', 'i']);
      X.lots.push([-200, -D + 10, -80, -20], [150, -D + 10, 300, -110]);
      for (let q = 0; q < 6; q++) { const u = -w / 2 + 30 + q * 22; X.pontoons.push([u, 0, u + 3, R * 0.6]); for (let v = 10; v < R * 0.6; v += 9) if (r() < 0.7) X.boats.push([u + (r() < 0.5 ? -4 : 7), v, 7 + r() * 4]); }
    } else {
      X.piers.push([-4, 0, 4, R], [-4, R - 6, 40, R]);
      for (let q = 0; q < 10; q++) X.boats.push([(r() < 0.5 ? -1 : 1) * (10 + r() * 30), 15 + r() * (R - 30), 8 + r() * 7]);
      B.push([-40, -60, 0, -25, 1, 'Fish market', 's'], [20, -55, 60, -25, 2, 'Harbour master', 'c']);
      for (let q = 0; q < 3; q++) { const u = w / 2 - 120 + q * 30; X.pontoons.push([u, 0, u + 3, R * 0.7]); for (let v = 10; v < R * 0.7; v += 9) if (r() < 0.7) X.boats.push([u + 7, v, 6 + r() * 3]); }
    }
    p.lay = { B, X };
    return p.lay;
  }
}
