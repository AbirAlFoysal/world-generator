// Map labels: country, city, district, street, facility and POI names, chosen per zoom level.

import { SeedWorld } from '../world/index.js';
import { clamp, ctx, view } from './context.js';
import { drawRoute } from './directions.js';
import { POI } from './inspector.js';
import { ch, cw, world } from './map.js';
import { state } from './state.js';

// ------------------------------------------------------------ labels
export function drawLabels(left, top, mpp) {
  const z = view.z, boxes = [];
  const fits = (x0, y0, x1, y1) => {
    if (x1 < 0 || y1 < 0 || x0 > cw || y0 > ch) return false;
    for (const b of boxes) if (x0 < b[2] && x1 > b[0] && y0 < b[3] && y1 > b[1]) return false;
    boxes.push([x0, y0, x1, y1]);
    return true;
  };
  const S = (x, y) => [(x - left) / mpp, (y - top) / mpp];
  ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  const text = (s, x, y, font, color, align = 'center', halo = 3.2) => {
    ctx.font = font; ctx.textAlign = align;
    ctx.strokeStyle = 'rgba(255,255,255,0.92)'; ctx.lineWidth = halo; ctx.strokeText(s, x, y);
    ctx.fillStyle = color; ctx.fillText(s, x, y);
  };
  const spaced = s => s.toUpperCase().split('').join(' ');
  const icon = (x, y, color, glyph, label, r, small) => {
    const font = small ? '500 10.5px system-ui, sans-serif' : '600 11.5px system-ui, sans-serif';
    ctx.font = font;
    const w = label ? ctx.measureText(label).width : 0;
    if (!fits(x - r - 1, y - r - 1, x + r + 4 + w + 2, y + r + 1)) return false;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill();
    ctx.lineWidth = 1.5; ctx.strokeStyle = '#fff'; ctx.stroke();
    if (!small) { ctx.font = `700 ${Math.round(r * 1.3)}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.fillText(glyph, x, y + 0.5); }
    if (label) text(label, x + r + 4, y, font, color, 'left', 3.2);
    return true;
  };

  // country names
  if (z < 7.2) {
    const a = clamp(7.2 - z, 0, 1);
    const list = world.countries.filter(c => c.land > 0).sort((p, q) => q.land - p.land);
    for (const c of list) {
      const [x, y] = S(c.lx, c.ly);
      const size = clamp(Math.sqrt(c.land) / mpp * 0.07, 10, 22);
      if (size < 10.5 && z < 3) continue;
      const label = spaced(c.name);
      ctx.font = `600 ${size}px system-ui, sans-serif`;
      const w = ctx.measureText(label).width;
      if (!fits(x - w / 2 - 4, y - size / 2 - 3, x + w / 2 + 4, y + size / 2 + 3)) continue;
      text(label, x, y, ctx.font, `rgba(105,95,128,${0.95 * a})`, 'center', 3.5);
    }
  }
  // megalopolises: the urban region's name over its chain of cities
  if (z >= 4 && z < 8.2) {
    for (const M of world.megalopolises) {
      let sx = 0, sy = 0, sw = 0;
      for (const id of M.members) { const c = world.cities[id]; sx += c.x * c.pop; sy += c.y * c.pop; sw += c.pop; }
      const [x, y] = S(sx / sw, sy / sw + 40 * mpp);
      if (x < -300 || y < -30 || x > cw + 300 || y > ch + 30) continue;
      const font = 'italic 650 12.5px system-ui, sans-serif', label = spaced(M.name);
      ctx.font = font;
      const w = ctx.measureText(label).width;
      if (!fits(x - w / 2 - 4, y - 9, x + w / 2 + 4, y + 9)) continue;
      text(label, x, y, font, 'rgba(150,70,60,0.85)', 'center', 3.4);
    }
  }
  // cities (megacities get bigger type)
  if (z < 15.2) {
    const m = 40 * mpp;
    const vis = world.citiesInRect(left - m, top - m, left + cw * mpp + m, top + ch * mpp + m);
    const minZ = c => (c.pop >= 1e6 ? 1.5 : c.pop >= 3e5 ? 2.8 : c.pop >= 1e5 ? 4 : c.pop >= 3e4 ? 5.2 : c.pop >= 1e4 ? 6.4 : c.pop >= 4000 ? 7.8 : 8.6) - (c.capital ? 1.4 : 0);
    const list = vis.filter(c => z >= minZ(c)).sort((a, b) => (b.pop * (b.capital ? 4 : 1)) - (a.pop * (a.capital ? 4 : 1)));
    const dots = z < 11.5;
    for (const c of list) {
      const [x, y] = S(c.x, c.y);
      const mega = c.pop >= 1e7, big = c.pop >= 1e6 || c.capital, med = c.pop >= 1e5;
      const size = mega ? 17 : big ? 14.5 : med ? 13 : 11.5;
      const font = `${mega ? 700 : big ? 650 : med ? 560 : 500} ${size}px system-ui, sans-serif`;
      ctx.font = font;
      const w = ctx.measureText(c.name).width;
      let ok;
      if (dots) ok = fits(x - 6, y - size / 2 - 2, x + 9 + w + 2, y + size / 2 + 2);
      else ok = fits(x - w / 2 - 3, y - size / 2 - 2, x + w / 2 + 3, y + size / 2 + 2);
      if (!ok) continue;
      if (dots) {
        const r = mega ? 5.5 : c.capital ? 4.2 : 3;
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = mega ? 2 : 1.4; ctx.strokeStyle = '#5f5a6d'; ctx.stroke();
        if (c.capital || mega) { ctx.beginPath(); ctx.arc(x, y, r * 0.42, 0, Math.PI * 2); ctx.fillStyle = '#5f5a6d'; ctx.fill(); }
        text(c.name, x + r + 5, y, font, '#2f2c36', 'left');
      } else text(c.name, x, y, font, '#2f2c36', 'center', 3.8);
    }
  }
  // rivers (rotated along their course)
  if (z >= 5.5 && z < 12.5) {
    ctx.font = 'italic 500 12px system-ui, sans-serif';
    for (const r of world.rivers) {
      if (!r.name || (z < 7 && r.maxW < 150)) continue;
      const [x, y] = S(r.lx, r.ly);
      if (x < -100 || y < -50 || x > cw + 100 || y > ch + 50) continue;
      const w = ctx.measureText(r.name).width;
      if (!fits(x - w / 2, y - 10, x + w / 2, y + 10)) continue;
      let a = r.la; if (a > Math.PI / 2) a -= Math.PI; if (a < -Math.PI / 2) a += Math.PI;
      ctx.save(); ctx.translate(x, y); ctx.rotate(a);
      text(r.name, 0, 0, ctx.font, '#3f78b5', 'center', 3);
      ctx.restore();
    }
  }
  // airports, army bases, power plants
  if (z >= 7) {
    const SITE = { airport: ['#5b6bb0', '✈', 7], airfield: ['#5b6bb0', '✈', 9], military: ['#a8524a', '⚑', 9.5], power: ['#6b5f8f', 'ϟ', 10], solar: ['#4f6fa8', '☀', 10.5],
      wind: ['#4f8fa8', '✣', 10], nuclear: ['#8a7a1a', '☢', 9.5], hydro: ['#2a7fb0', '≋', 9.5] };
    for (const s of world.sitesInRect(left, top, left + cw * mpp, top + ch * mpp)) {
      const [color, glyph, mz] = SITE[s.type];
      if (z < mz) continue;
      const [x, y] = S(s.x, s.y);
      icon(x, y, color, glyph, s.name, 9.5);
    }
  }
  // ports and stations
  if (z >= 9.5) {
    for (const p of world.portsInRect(left, top, left + cw * mpp, top + ch * mpp)) {
      if (z < (p.kind === 'container' ? 9.5 : 11)) continue;
      const [x, y] = S(p.x + p.nx * p.reach * 0.5, p.y + p.ny * p.reach * 0.5);
      icon(x, y, '#2f6fb0', '⚓', p.name, 8);
    }
    for (const st of world.stationsInRect(left, top, left + cw * mpp, top + ch * mpp)) {
      if (st.kind === 'main' ? (z < 10 || z >= 12.5) : z < (st.kind === 'town' ? 11.5 : 12.5)) continue;
      const [x, y] = S(st.x, st.y);
      icon(x, y, st.kind === 'halt' ? '#7b78a8' : '#55558a', 'T', st.name, st.kind === 'halt' ? 6.5 : 7.5);
    }
  }
  // countryside places
  if (z >= 6.5) {
    const PL = {
      village: ['#6a6470', '', 10.2], fishing: ['#2f6fb0', '⚓', 9.8], beach: ['#d38a1c', '≈', 9.8], resort: ['#c2508a', '★', 9.6],
      lighthouse: ['#c0392b', '✷', 11.2], rest: ['#2a7de1', '⛽', 11.5], visitor: ['#2f7d32', 'i', 10.8], lodge: ['#7b5a2f', '⌂', 11.5],
      camp: ['#4f7d2f', '▲', 11.8], viewpoint: ['#7a5fa0', '◉', 11.8], hut: ['#7b5a2f', '⌂', 11.2],
      toll: ['#2a7de1', '₮', 11.5], lookout: ['#a0522d', '⊼', 11.8], hotel: ['#c2508a', 'H', 11.6],
    };
    const vis = world.placesInRect(left, top, left + cw * mpp, top + ch * mpp);
    for (const p of vis) {
      const [x, y] = S(p.x, p.y);
      if (p.type === 'reserve') {
        if (z < 6.5 || z > 12.5) continue;
        const font = `italic 600 ${z < 9 ? 12 : 13.5}px system-ui, sans-serif`;
        ctx.font = font; const w = ctx.measureText(p.name).width;
        if (fits(x - w / 2, y - 9, x + w / 2, y + 9)) text(p.name, x, y, font, '#3a7a34', 'center', 3);
      } else if (p.type === 'grounds') {
        if (z < 7.5 || z > 12.5) continue;
        const font = 'italic 500 12px system-ui, sans-serif';
        ctx.font = font; const w = ctx.measureText(p.name).width;
        if (fits(x - w / 2, y - 8, x + w / 2, y + 8)) text(p.name, x, y, font, '#4f7fc4', 'center', 3);
      } else if (p.type === 'pass') {
        if (z < 9) continue;
        const label = `${p.name} · ${p.h.toLocaleString()} m`, font = 'italic 500 11.5px system-ui, sans-serif';
        ctx.font = font; const w = ctx.measureText(label).width;
        if (!fits(x - 6, y - 8, x + 10 + w, y + 8)) continue;
        ctx.beginPath(); ctx.moveTo(x - 6, y + 4); ctx.lineTo(x, y - 5); ctx.lineTo(x + 6, y + 4); ctx.strokeStyle = '#7a6448'; ctx.lineWidth = 2; ctx.stroke();
        text(label, x + 9, y, font, '#7a6448', 'left', 3);
      } else if (p.type === 'hl') {
        const K = SeedWorld.HINTER_KINDS[p.kind];
        if (z < K.minZ) continue;
        if (K.res) {
          const font = `${p.kind === 'hamlet' || p.kind === 'nomad' ? 500 : 600} ${p.kind === 'hamlet' || p.kind === 'nomad' ? 10.5 : 11}px system-ui, sans-serif`;
          ctx.font = font; const w = ctx.measureText(p.name).width;
          if (fits(x - w / 2 - 2, y - 8, x + w / 2 + 2, y + 8)) text(p.name, x, y, font, p.kind === 'hamlet' ? '#6f6973' : '#5b5560', 'center', 3);
        } else { const ic = SeedWorld.HINTER_ICON[p.kind] || ['#6f6a7a', '•']; icon(x, y, ic[0], ic[1], p.name, 7.5); }
      } else {
        const st = PL[p.type];
        if (!st || z < st[2]) continue;
        if (p.type === 'village') {
          const font = `600 ${p.n > 30 ? 12 : 11}px system-ui, sans-serif`;
          ctx.font = font; const w = ctx.measureText(p.name).width;
          if (fits(x - w / 2 - 2, y - 8, x + w / 2 + 2, y + 8)) text(p.name, x, y, font, '#5b5560', 'center', 3);
        } else icon(x, y, st[0], st[1], p.name, 7.5);
      }
    }
    if (z >= 7.6 && z < 10.4) {   // regional identities: the farming plains, mining districts, forests and deserts between the towns
      for (const g of world.regionsInRect(left, top, left + cw * mpp, top + ch * mpp)) {
        if (world.elev(g.x, g.y, 8) <= 0.004) continue;   // not on a lake or the sea
        const [x, y] = S(g.x, g.y), label = g.name.toUpperCase(), font = 'italic 600 10.5px system-ui, sans-serif';
        ctx.font = font; ctx.letterSpacing = '1.5px'; const w = ctx.measureText(label).width;
        if (fits(x - w / 2, y - 7, x + w / 2, y + 7)) text(label, x, y, font, 'rgba(110,96,80,0.85)', 'center', 3);
        ctx.letterSpacing = '0px';
      }
    }
    if (z >= 13.3) {   // farm names
      const FR = 3000;
      for (let rj = Math.floor(top / FR); rj <= Math.floor((top + ch * mpp) / FR); rj++)
        for (let ri = Math.floor(left / FR); ri <= Math.floor((left + cw * mpp) / FR); ri++)
          for (const f of world.farmsteads(ri, rj)) {
            const [x, y] = S(f.x, f.y), font = 'italic 500 11px system-ui, sans-serif';
            ctx.font = font; const w = ctx.measureText(f.name).width;
            if (fits(x - w / 2, y + 22, x + w / 2, y + 36)) text(f.name, x, y + 29, font, '#7d6a48', 'center', 3);
          }
    }
  }
  // biomes, forests, mountains
  if (z >= 4.5 && z < 11.5) {
    const col = { 1: '#3d7a37', 3: '#7a8452', 5: '#a7843f', 6: '#8e8a3c', 7: '#2f7a2a', 8: '#3f6e4a', 9: '#7b8a83', 10: '#6d89a3', 11: '#4b8a72', 4: '#7a6448' };
    const bigBiome = { 5: 1, 7: 1, 8: 1, 9: 1, 10: 1 };
    for (const n of world.nature) {
      if (n.type === 'biome' && !bigBiome[n.cls] && z < 6.5) continue;
      if (n.type !== 'biome' && n.type !== 'peak' && z < 6.5) continue;
      if (n.type === 'peak' && z < 5.5) continue;
      const [x, y] = S(n.x, n.y);
      if (x < -100 || y < -30 || x > cw + 100 || y > ch + 30) continue;
      const label = n.type === 'peak' ? `${n.name} · ${n.h.toLocaleString()} m` : n.name;
      const font = `italic 500 ${n.type === 'peak' ? 11.5 : 12.5}px system-ui, sans-serif`;
      ctx.font = font;
      const w = ctx.measureText(label).width;
      if (!fits(x - w / 2 - 2, y - 9, x + w / 2 + 2, y + 16)) continue;
      if (n.type === 'peak') {
        ctx.beginPath(); ctx.moveTo(x, y - 9); ctx.lineTo(x + 5.5, y - 1); ctx.lineTo(x - 5.5, y - 1); ctx.closePath();
        ctx.fillStyle = '#8a7356'; ctx.fill(); ctx.lineWidth = 1; ctx.strokeStyle = '#fff'; ctx.stroke();
        text(label, x, y + 8, font, col[4]);
      } else text(label, x, y, font, col[n.cls] || '#557');
    }
  }
  // what happens on the roads
  state.eventList = []; state.crossList = [];
  const events = (L, zf) => { for (const e of L) { if (e.group === 'fixed' && z < zf) continue; state.eventList.push(e); const [x, y] = S(e.x, e.y), G = SeedWorld.EVENT_GROUPS[e.group]; if (x > -20 && y > -20 && x < cw + 20 && y < ch + 20) icon(x, y, G[1], G[2], z >= 14.5 ? e.name : '', e.group === 'fixed' ? 6 : 7.5); } };
  if (z >= 12.2) events(world.roadEventsInRect(left, top, left + cw * mpp, top + ch * mpp), 14.5);
  // places to turn round on divided roads
  state.turnList = z >= 13 ? world.turnsInRect(left, top, left + cw * mpp, top + ch * mpp) : [];
  for (const t of state.turnList) { const [x, y] = S(t.x, t.y); if (x > -20 && y > -20 && x < cw + 20 && y < ch + 20) icon(x, y, '#2a7de1', '↶', z >= 14.5 ? t.label : '', 6.5); }
  // districts, places, streets, buildings
  state.hoverList = []; state.stopList = [];
  if (z >= 11.8) {
    const vis = world.citiesInRect(left - 30000, top - 30000, left + cw * mpp + 30000, top + ch * mpp + 30000);
    const vblocks = [], vcells = [];
    if (z >= 12.4) {
      for (const c of vis) {
        const [lx0, ly0, lx1, ly1] = world.localBounds(c, left, top, left + cw * mpp, top + ch * mpp);
        const M = 100, n = world.cellRange(c);
        for (let j = Math.max(-n, Math.floor((ly0 - M) / c.S)); j <= Math.min(n, Math.floor((ly1 + M) / c.S)); j++)
          for (let i = Math.max(-n, Math.floor((lx0 - M) / c.S)); i <= Math.min(n, Math.floor((lx1 + M) / c.S)); i++) {
            const cl = world.cell(c, i, j);
            if (!cl) continue;
            vcells.push([c, cl]);
            for (const b of world.blocks(c, cl)) vblocks.push([c, b]);
          }
      }
    }
    if (z >= 14) for (const [c, cl] of vcells) events(world.streetEvents(c, cl), 16);
    if (z >= 15.6) for (const [c, cl] of vcells) for (const X of world.trafficControl(c, cl).crossings) {      // who goes first where main roads cross
      state.crossList.push(X); const K = SeedWorld.CONTROLS[X.kind], [x, y] = S(X.x, X.y); if (K.icon && x > -20 && y > -20 && x < cw + 20 && y < ch + 20) icon(x, y, K.icon, /police|assisted/.test(X.kind) ? '✋' : '⋮', z >= 17 ? K.label : '', 6.5);
    }
    // buildings on screen (hover targets, floors, shop names)
    if (z >= 14 && vblocks.length) {
      const p = [0, 0], liftK = Math.round(z) >= 16 ? 0.1 / mpp : 0;
      for (const [c, b] of vblocks) {
        const list = world.buildings(c, b);
        if (!list.length) continue;
        const f = world.frame(c, b);
        for (let bi = 0; bi < list.length; bi++) {
          const bl = list[bi], lift = Math.min(bl[4], 150) * liftK;
          const poly = [];
          for (const [lx, ly] of [[bl[0], bl[1]], [bl[2], bl[1]], [bl[2], bl[3]], [bl[0], bl[3]]]) {
            world.rigid(f, lx, ly, p);
            poly.push((p[0] - left) / mpp, (p[1] - top) / mpp - lift);
          }
          const cx = (poly[0] + poly[2] + poly[4] + poly[6]) / 4, cy = (poly[1] + poly[3] + poly[5] + poly[7]) / 4;
          if (cx < -60 || cy < -60 || cx > cw + 60 || cy > ch + 60) continue;
          state.hoverList.push({ poly, bl, c, b, bi, key: b.seed + ':' + bi, cy: Math.max(poly[1], poly[3], poly[5], poly[7]) + lift });
        }
      }
      state.hoverList.sort((a, b) => a.cy - b.cy);
    }
    // facilities with icons
    if (vblocks.length) {
      const order = Object.keys(POI);
      const cand = vblocks.filter(([, b]) => POI[b.type] && z >= POI[b.type][2])
        .sort((a, b) => (b[1].central - a[1].central) || order.indexOf(a[1].type) - order.indexOf(b[1].type));
      for (const [c, b] of cand) {
        const f = world.frame(c, b);
        const [x, y] = S(f.ox, f.oy);
        if (x < -50 || y < -20 || x > cw + 50 || y > ch + 20) continue;
        const [color, glyph] = POI[b.type];
        icon(x, y, color, glyph, world.blockName(c, b), 7.5);
      }
    }
    // business names on shops (close up)
    if (z >= 16) {
      for (const hb of state.hoverList) {
        const { poly, bl, c, b, bi } = hb;
        if (bl[8] < 0) continue;
        const cx = (poly[0] + poly[2] + poly[4] + poly[6]) / 4, cy = (poly[1] + poly[3] + poly[5] + poly[7]) / 4;
        icon(cx, cy, '#e0782f', '•', world.businessName(c, b, bi, bl[8]), 5.5, true);
      }
    }
    // street names along arterials
    if (z >= 14.2 && vcells.length) {
      const p = [0, 0], q = [0, 0];
      ctx.font = '500 11px system-ui, sans-serif';
      for (const [c, cl] of vcells) {
        for (const vertical of [true, false]) {
          const lx = vertical ? cl.x1 : (cl.x0 + cl.x1) / 2, ly = vertical ? (cl.y0 + cl.y1) / 2 : cl.y1;
          world.toWorld(c, lx, ly, p);
          world.toWorld(c, lx + (vertical ? 0 : 20), ly + (vertical ? 20 : 0), q);
          const [x, y] = S(p[0], p[1]);
          if (x < 0 || y < 0 || x > cw || y > ch) continue;
          const name = world.streetName(c, vertical, vertical ? cl.i + 1 : cl.j + 1);
          const w = ctx.measureText(name).width;
          let a = Math.atan2(q[1] - p[1], q[0] - p[0]);
          if (a > Math.PI / 2) a -= Math.PI; if (a < -Math.PI / 2) a += Math.PI;
          const ex = Math.abs(Math.cos(a)) * w / 2 + 6, ey = Math.abs(Math.sin(a)) * w / 2 + 6;
          if (!fits(x - ex, y - ey, x + ex, y + ey)) continue;
          ctx.save(); ctx.translate(x, y); ctx.rotate(a);
          text(name, 0, 0, ctx.font, '#5d5a63', 'center', 3.4);
          ctx.restore();
          // bus stops along the arterial
          if (z >= 15.3) for (const t of [0.22, 0.78]) {
            const sx = vertical ? cl.x1 - 22 : cl.x0 + (cl.x1 - cl.x0) * t, sy = vertical ? cl.y0 + (cl.y1 - cl.y0) * t : cl.y1 - 22;
            world.toWorld(c, sx, sy, p);
            const [bx, by] = S(p[0], p[1]);
            if (bx < 0 || by < 0 || bx > cw || by > ch) continue;
            if (!fits(bx - 7, by - 7, bx + 7, by + 7)) continue;
            ctx.fillStyle = '#2a7de1'; ctx.beginPath(); ctx.roundRect(bx - 6.5, by - 6.5, 13, 13, 3); ctx.fill();
            ctx.lineWidth = 1.5; ctx.strokeStyle = '#fff'; ctx.stroke();
            ctx.fillStyle = '#fff'; ctx.font = '700 9px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('B', bx, by + 0.5);
            ctx.font = '500 11px system-ui, sans-serif';
            state.stopList.push({ x: bx, y: by, c, name: world.streetName(c, vertical, vertical ? cl.i + 1 : cl.j + 1), seed: cl.i * 31 + cl.j * 17 + (vertical ? 7 : 3) + Math.round(t * 10) });
          }
        }
      }
    }
    // the city's quarters (downtown, old town, industrial zones...) before the neighbourhoods
    if (z < 14.4) {
      const font = `700 ${z < 13 ? 11 : 12.5}px system-ui, sans-serif`, Q = SeedWorld.QUARTERS;
      for (const c of vis) {
        if (c.pop < 30000) continue;
        for (const q of world.quarterList(c)) {
          if (!q.q.special) continue;
          const [x, y0] = S(q.x, q.y), y = q.type === 'downtown' && !q.q.lx && !q.q.ly ? y0 + 26 : y0;   // below the city's own name
          if (x < -100 || y < -20 || x > cw + 100 || y > ch + 20) continue;
          const label = q.name.toUpperCase();
          ctx.font = font;
          const w = ctx.measureText(label).width;
          if (!fits(x - w / 2 - 8, y - 10, x + w / 2 + 8, y + 10)) continue;
          text(label, x, y, font, Q[q.type].col, 'center', 3.4);
        }
      }
    }
    if (z < 16.2) {
      const font = `600 ${z < 13 ? 10.5 : 11.5}px system-ui, sans-serif`;
      for (const c of vis) for (const d of world.districts(c)) {
        const [x, y] = S(d.x, d.y);
        if (x < -100 || y < -20 || x > cw + 100 || y > ch + 20) continue;
        const label = spaced(d.name);
        ctx.font = font;
        const w = ctx.measureText(label).width;
        if (!fits(x - w / 2 - 6, y - 9, x + w / 2 + 6, y + 9)) continue;
        text(label, x, y, font, 'rgba(98,94,104,0.9)', 'center', 3);
      }
    }
    // floor counts on roofs
    if (z >= 15.4) {
      for (const hb of state.hoverList) {
        const { poly, bl } = hb, fl = bl[6];
        if (bl[8] >= 0 && z >= 16) continue;
        const wpx = Math.min(bl[2] - bl[0], bl[3] - bl[1]) / mpp;
        if (wpx < 22) continue;
        const label = wpx > 64 ? `${fl} floor${fl > 1 ? 's' : ''}` : `${fl}F`;
        const cx = (poly[0] + poly[2] + poly[4] + poly[6]) / 4, cy = (poly[1] + poly[3] + poly[5] + poly[7]) / 4;
        ctx.font = '600 10.5px system-ui, sans-serif';
        const w = ctx.measureText(label).width;
        if (!fits(cx - w / 2 - 1, cy - 6, cx + w / 2 + 1, cy + 6)) continue;
        text(label, cx, cy, ctx.font, '#6f665a', 'center', 2.6);
      }
    }
  }
  drawRoute(S);
  // hover highlight
  if (state.hovered && state.hovered.poly) {
    const hb = state.hoverList.find(h => h.key === state.hovered.key);
    if (hb) outline(hb.poly);
  } else if (state.hoverShape) {
    outline(state.hoverShape.flatMap(([x, y]) => S(x, y)));
  }
}
function outline(P) {
  ctx.beginPath(); ctx.moveTo(P[0], P[1]); for (let q = 2; q < P.length; q += 2) ctx.lineTo(P[q], P[q + 1]); ctx.closePath();
  ctx.fillStyle = 'rgba(75,107,251,0.14)'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#4b6bfb'; ctx.stroke();
}

