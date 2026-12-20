// app.js — slippy-map viewer: view state, tile cache/scheduler, input, labels, UI.
(function () {
  'use strict';
  const { World, W } = window.SeedWorld;
  const { renderTile, deepColor } = window.SeedRender;

  const DPR = Math.min(2, window.devicePixelRatio || 1);
  const RES = Math.round(256 * DPR);
  const MINZ = 1, MAXZ = 17, MAXTZ = 17;
  const CACHE_MAX = DPR > 1.5 ? 220 : 400;
  const mppAt = z => W / (256 * Math.pow(2, z));
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

  const canvas = document.getElementById('map');
  const ctx = canvas.getContext('2d');
  let cw = 0, ch = 0;

  let world = null;
  const view = { x: W / 2, y: W / 2, z: 2 };
  let zoomTarget = null, zoomAnchor = [0, 0];
  let fly = null, inertia = null;
  const cache = new Map();
  let queued = 0;

  // ------------------------------------------------------------ levels of detail
  const LODS = [
    { z: 1.5, name: 'World' }, { z: 4, name: 'Country' }, { z: 7, name: 'Region' },
    { z: 9.5, name: 'City' }, { z: 12, name: 'District' }, { z: 14.3, name: 'Street' }, { z: 16, name: 'Building' },
  ];
  const lodIndex = z => { let k = 0; for (let i = 0; i < LODS.length; i++) if (z >= LODS[i].z - 1.25) k = i; return k; };

  // ------------------------------------------------------------ seed / world
  // the checked road & rail network of a seed is kept in IndexedDB, so the realism guard only runs on the first visit
  const NET_DB = 'seedmap-net';
  const idb = (mode, fn) => new Promise((res, rej) => {
    if (!window.indexedDB) return res(null);
    const rq = indexedDB.open(NET_DB, 1);
    rq.onupgradeneeded = () => rq.result.createObjectStore('net');
    rq.onerror = () => res(null);
    rq.onsuccess = () => { try { const tx = rq.result.transaction('net', mode), r = fn(tx.objectStore('net')); tx.oncomplete = () => res(r && r.result); tx.onerror = () => res(null); } catch (e) { res(null); } };
  });
  const netKey = seed => `${window.SeedWorld.World.NETV}:${seed}`;
  let genToken = 0;
  async function setSeed(seed, keepView) {
    seed = (seed || '').trim() || 'atlas';
    const my = ++genToken, info = document.getElementById('worldInfo');
    info.textContent = `Generating “${seed}”…`;
    document.body.classList.add('busy');
    const net = await idb('readonly', st => st.get(netKey(seed))).catch(() => null);
    if (my !== genToken) return;
    if (!net) info.textContent = `Generating “${seed}” – checking every road and railway (first visit only)…`;
    await new Promise(r => setTimeout(r, 30));            // let the status paint before the heavy work
    if (my !== genToken) return;
    const t0 = performance.now();
    world = new World(seed, { net });
    cache.clear(); if (window.clearRoute) window.clearRoute();
    document.body.classList.remove('busy');
    document.getElementById('seed').value = seed;
    info.textContent =
      `${world.cities.length.toLocaleString()} cities · ${world.countries.filter(c => c.land > 0).length} countries · generated in ${Math.round(performance.now() - t0)} ms${net ? '' : ' (first visit)'}`;
    if (!keepView) fitWorld();
    buildDiscover();
    if (window.buildDirections) window.buildDirections();
    invalidate();
    if (!net) { const out = world.exportNet(); setTimeout(() => idb('readwrite', st => st.put(out, netKey(seed))), 500); }
  }
  function buildDiscover() {
    const box = document.getElementById('discover');
    if (!box) return;
    box.innerHTML = '';
    for (const it of world.showcase()) {
      const b = document.createElement('button');
      b.className = 'chip'; b.textContent = it.label;
      b.onclick = () => flyTo(it.x, it.y, it.z);
      box.appendChild(b);
    }
  }
  function fitWorld() {
    view.x = W / 2; view.y = W / 2;
    view.z = clamp(Math.log2(Math.min(cw, ch) * 0.98 / 256), MINZ, 6);
    zoomTarget = null; fly = null;
  }

  // ------------------------------------------------------------ resize
  function resize() {
    cw = window.innerWidth; ch = window.innerHeight;
    canvas.width = Math.round(cw * DPR); canvas.height = Math.round(ch * DPR);
    canvas.style.width = cw + 'px'; canvas.style.height = ch + 'px';
    invalidate();
  }
  window.addEventListener('resize', resize);

  // ------------------------------------------------------------ frame loop
  let rafPending = false;
  function invalidate() { if (!rafPending) { rafPending = true; requestAnimationFrame(frame); } }

  function frame(now) {
    rafPending = false;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.fillStyle = deepColor; ctx.fillRect(0, 0, cw, ch);
    if (!world) return;                        // still generating
    let animating = step(now);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';

    const tz = clamp(Math.round(view.z), 0, MAXTZ);
    const mpp = mppAt(view.z), TW = W / Math.pow(2, tz), tpx = TW / mpp;
    const left = view.x - cw / 2 * mpp, top = view.y - ch / 2 * mpp;
    const tx0 = Math.floor(left / TW), tx1 = Math.floor((left + cw * mpp) / TW);
    const ty0 = Math.floor(top / TW), ty1 = Math.floor((top + ch * mpp) / TW);
    const need = [];
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
      const sx = (tx * TW - left) / mpp, sy = (ty * TW - top) / mpp;
      const dx = Math.floor(sx), dy = Math.floor(sy), dw = Math.ceil(sx + tpx) - dx, dh = Math.ceil(sy + tpx) - dy;
      const k = tz + '/' + tx + '/' + ty;
      const t = cache.get(k);
      if (t) { cache.delete(k); cache.set(k, t); ctx.drawImage(t.canvas, dx, dy, dw, dh); continue; }
      drawFallback(tz, tx, ty, dx, dy, dw, dh);
      need.push({ k, tz, tx, ty, d: Math.hypot(sx + tpx / 2 - cw / 2, sy + tpx / 2 - ch / 2) });
    }
    // generate missing tiles within a per-frame time budget (centre first)
    if (need.length) {
      need.sort((a, b) => a.d - b.d);
      const t0 = performance.now();
      let made = 0;
      for (const n of need) {
        if (made > 0 && performance.now() - t0 > (animating ? 8 : 22)) break;
        const t = renderTile(world, n.tz, n.tx, n.ty, RES);
        cache.set(n.k, t); made++;
        const sx = (n.tx * TW - left) / mpp, sy = (n.ty * TW - top) / mpp;
        const dx = Math.floor(sx), dy = Math.floor(sy);
        ctx.drawImage(t.canvas, dx, dy, Math.ceil(sx + tpx) - dx, Math.ceil(sy + tpx) - dy);
      }
      while (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value);
      queued = need.length - made;
      if (queued > 0) animating = true;
    } else queued = 0;

    drawLabels(left, top, mpp);
    drawScale(mpp);
    updateHud();
    if (animating) invalidate();
  }

  function drawFallback(tz, tx, ty, dx, dy, dw, dh) {
    for (let up = 1; up <= 8 && tz - up >= 0; up++) {           // nearest ancestor, cropped
      const f = 1 << up, ax = Math.floor(tx / f), ay = Math.floor(ty / f);
      const t = cache.get((tz - up) + '/' + ax + '/' + ay);
      if (!t) continue;
      const s = RES / f;
      ctx.drawImage(t.canvas, (tx - ax * f) * s, (ty - ay * f) * s, s, s, dx, dy, dw, dh);
      break;
    }
    if (tz + 1 <= MAXTZ) for (let q = 0; q < 4; q++) {           // children (when zooming out)
      const cx = tx * 2 + (q & 1), cy = ty * 2 + (q >> 1);
      const t = cache.get((tz + 1) + '/' + cx + '/' + cy);
      if (t) ctx.drawImage(t.canvas, dx + (q & 1) * dw / 2, dy + (q >> 1) * dh / 2, dw / 2 + 0.5, dh / 2 + 0.5);
    }
  }

  // ------------------------------------------------------------ animation
  function zoomAround(nz, ax, ay) {
    nz = clamp(nz, MINZ, MAXZ);
    const m0 = mppAt(view.z), m1 = mppAt(nz);
    const wx = view.x + (ax - cw / 2) * m0, wy = view.y + (ay - ch / 2) * m0;
    view.z = nz;
    view.x = wx - (ax - cw / 2) * m1; view.y = wy - (ay - ch / 2) * m1;
    clampView();
  }
  function clampView() {
    view.x = clamp(view.x, -0.05 * W, 1.05 * W);
    view.y = clamp(view.y, -0.05 * W, 1.05 * W);
  }
  let lastT = 0;
  function step(now) {
    const dt = Math.min(50, lastT ? now - lastT : 16); lastT = now;
    let anim = false;
    if (fly) {
      const t = clamp((now - fly.t0) / fly.dur, 0, 1);
      const s = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      view.z = fly.z0 + (fly.z1 - fly.z0) * s - fly.dip * Math.sin(Math.PI * s);
      view.x = fly.x0 + (fly.x1 - fly.x0) * s; view.y = fly.y0 + (fly.y1 - fly.y0) * s;
      if (t >= 1) fly = null; else anim = true;
    }
    if (zoomTarget !== null) {
      const nz = view.z + (zoomTarget - view.z) * Math.min(1, dt / 70);
      if (Math.abs(zoomTarget - nz) < 0.002) { zoomAround(zoomTarget, zoomAnchor[0], zoomAnchor[1]); zoomTarget = null; }
      else { zoomAround(nz, zoomAnchor[0], zoomAnchor[1]); anim = true; }
    }
    if (inertia) {
      const m = mppAt(view.z);
      view.x -= inertia.vx * dt * m; view.y -= inertia.vy * dt * m;
      const k = Math.pow(0.994, dt);
      inertia.vx *= k; inertia.vy *= k;
      clampView();
      if (Math.hypot(inertia.vx, inertia.vy) < 0.02) inertia = null; else anim = true;
    }
    return anim;
  }
  function flyTo(x, y, z) {
    zoomTarget = null; inertia = null;
    const dist = Math.hypot(x - view.x, y - view.y);
    const zFit = Math.log2(W / (256 * Math.max(1e-6, dist / (0.5 * Math.min(cw, ch)))));
    const zp = Math.min(view.z, z, zFit);
    const dip = Math.max(0, (view.z + z) / 2 - zp);
    const dur = clamp(900 + Math.abs(view.z - z) * 110 + dip * 160, 900, 3800);
    fly = { x0: view.x, y0: view.y, z0: view.z, x1: x, y1: y, z1: clamp(z, MINZ, MAXZ), dip, dur, t0: performance.now() };
    invalidate();
  }
  function zoomBy(dz, ax = cw / 2, ay = ch / 2) {
    fly = null;
    zoomTarget = clamp((zoomTarget ?? view.z) + dz, MINZ, MAXZ);
    zoomAnchor = [ax, ay];
    invalidate();
  }
  const cityZoom = c => clamp(Math.log2(W / (256 * (c.R * 2.6 / Math.min(cw, ch)))), 8, 14);

  // ------------------------------------------------------------ input
  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    const k = e.deltaMode === 1 ? 0.06 : e.deltaMode === 2 ? 1 : 0.0024;
    zoomBy(clamp(-e.deltaY * k, -1.2, 1.2), e.offsetX, e.offsetY);
  }, { passive: false });

  const pointers = new Map();
  let lastPinch = null, velo = { vx: 0, vy: 0, t: 0 };
  let downAt = null;
  canvas.addEventListener('pointerdown', e => {
    downAt = { x: e.clientX, y: e.clientY, t: performance.now(), n: pointers.size };
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    fly = null; inertia = null; lastPinch = null;
    velo = { vx: 0, vy: 0, t: performance.now() };
    canvas.classList.add('grabbing');
  });
  canvas.addEventListener('pointermove', e => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (pointers.size === 1) {
      const m = mppAt(view.z);
      view.x -= dx * m; view.y -= dy * m; clampView();
      const now = performance.now(), dtv = Math.max(1, now - velo.t);
      velo = { vx: velo.vx * 0.6 + dx / dtv * 0.4, vy: velo.vy * 0.6 + dy / dtv * 0.4, t: now };
    } else if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      if (lastPinch) {
        const m = mppAt(view.z);
        view.x -= (mx - lastPinch.mx) * m; view.y -= (my - lastPinch.my) * m;
        zoomAround(view.z + Math.log2(d / lastPinch.d), mx, my);
      }
      lastPinch = { d, mx, my };
    }
    invalidate();
  });
  const up = e => {
    if (e.type === 'pointerup' && downAt && downAt.n === 0 && pointers.size === 1 && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) < 5 && performance.now() - downAt.t < 450) {
      const r = canvas.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
      if (svDrop) { const m = mppAt(view.z); enterStreetView(view.x + (mx - cw / 2) * m, view.y + (my - ch / 2) * m); }
      else { clearTimeout(clickTimer); clickTimer = setTimeout(() => openDetail(mx, my), 260); }
    }
    pointers.delete(e.pointerId);
    lastPinch = null;
    if (pointers.size === 0) {
      canvas.classList.remove('grabbing');
      if (performance.now() - velo.t < 60 && Math.hypot(velo.vx, velo.vy) > 0.15) { inertia = { ...velo }; invalidate(); }
    }
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('dblclick', e => clearTimeout(clickTimer) || zoomBy(e.shiftKey ? -1 : 1, e.offsetX, e.offsetY));
  window.addEventListener('keydown', e => {
    if (svOpen) return;
    if (e.key === 'Escape' && svDrop) { svSetDrop(false); return; }
    if (e.target.tagName === 'INPUT') return;
    const m = mppAt(view.z) * 120;
    if (e.key === '+' || e.key === '=') zoomBy(1);
    else if (e.key === '-' || e.key === '_') zoomBy(-1);
    else if (e.key === 'ArrowLeft') { view.x -= m; invalidate(); }
    else if (e.key === 'ArrowRight') { view.x += m; invalidate(); }
    else if (e.key === 'ArrowUp') { view.y -= m; invalidate(); }
    else if (e.key === 'ArrowDown') { view.y += m; invalidate(); }
    else if (e.key === 'r') randomCity();
  });

  // ------------------------------------------------------------ labels
  function drawLabels(left, top, mpp) {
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
    // cities (megacities get bigger type)
    if (z < 15.2) {
      const m = 40 * mpp;
      const vis = world.citiesInRect(left - m, top - m, left + cw * mpp + m, top + ch * mpp + m);
      const minZ = c => (c.pop >= 1e6 ? 1.5 : c.pop >= 3e5 ? 2.8 : c.pop >= 1e5 ? 4 : c.pop >= 3e4 ? 5.2 : c.pop >= 1e4 ? 6.4 : 7.8) - (c.capital ? 1.4 : 0);
      const list = vis.filter(c => z >= minZ(c)).sort((a, b) => (b.pop * (b.capital ? 4 : 1)) - (a.pop * (a.capital ? 4 : 1)));
      const dots = z < 11.5;
      for (const c of list) {
        const [x, y] = S(c.x, c.y);
        const mega = c.pop >= 5e6, big = c.pop >= 1e6 || c.capital, med = c.pop >= 1e5;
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
    // districts, places, streets, buildings
    hoverList = []; stopList = [];
    if (z >= 11.8) {
      const vis = world.citiesInRect(left - 30000, top - 30000, left + cw * mpp + 30000, top + ch * mpp + 30000);
      const vblocks = [], vcells = [];
      if (z >= 12.4) {
        const q = [0, 0];
        for (const c of vis) {
          let lx0 = 1e30, ly0 = 1e30, lx1 = -1e30, ly1 = -1e30;
          for (const [x, y] of [[left, top], [left + cw * mpp, top], [left, top + ch * mpp], [left + cw * mpp, top + ch * mpp]]) {
            world.toLocalRot(c, x, y, q);
            lx0 = Math.min(lx0, q[0]); lx1 = Math.max(lx1, q[0]); ly0 = Math.min(ly0, q[1]); ly1 = Math.max(ly1, q[1]);
          }
          const M = c.warpA + 100, n = world.cellRange(c);
          for (let j = Math.max(-n, Math.floor((ly0 - M) / c.S)); j <= Math.min(n, Math.floor((ly1 + M) / c.S)); j++)
            for (let i = Math.max(-n, Math.floor((lx0 - M) / c.S)); i <= Math.min(n, Math.floor((lx1 + M) / c.S)); i++) {
              const cl = world.cell(c, i, j);
              if (!cl) continue;
              vcells.push([c, cl]);
              for (const b of world.blocks(c, cl)) vblocks.push([c, b]);
            }
        }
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
            hoverList.push({ poly, bl, c, b, bi, key: b.seed + ':' + bi, cy: Math.max(poly[1], poly[3], poly[5], poly[7]) + lift });
          }
        }
        hoverList.sort((a, b) => a.cy - b.cy);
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
        for (const hb of hoverList) {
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
              stopList.push({ x: bx, y: by, c, name: world.streetName(c, vertical, vertical ? cl.i + 1 : cl.j + 1), seed: cl.i * 31 + cl.j * 17 + (vertical ? 7 : 3) + Math.round(t * 10) });
            }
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
        for (const hb of hoverList) {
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
    if (hovered && hovered.poly) {
      const hb = hoverList.find(h => h.key === hovered.key);
      if (hb) outline(hb.poly);
    } else if (hoverShape) {
      outline(hoverShape.flatMap(([x, y]) => S(x, y)));
    }
  }
  function outline(P) {
    ctx.beginPath(); ctx.moveTo(P[0], P[1]); for (let q = 2; q < P.length; q += 2) ctx.lineTo(P[q], P[q + 1]); ctx.closePath();
    ctx.fillStyle = 'rgba(75,107,251,0.14)'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#4b6bfb'; ctx.stroke();
  }

  // ------------------------------------------------------------ hover inspector (works at every zoom)
  const POI = {
    cityhall: ['#6b5b95', '⌂', 12.5, 'City hall'], trainstation: ['#55558a', 'T', 12.5, 'Train station'], hospital: ['#d23f3f', '+', 13, 'Hospital'],
    stadium: ['#3b6fb6', '◎', 13, 'Stadium'], busstation: ['#2a7de1', 'B', 13, 'Bus terminal'], market: ['#d9822b', 'M', 13.3, 'Marketplace'],
    police: ['#3557b7', '★', 13.6, 'Police station'], fire: ['#d4532b', 'F', 13.6, 'Fire station'], school: ['#8d6e3f', 'A', 14, 'School'],
    worship: ['#8a6d3b', '✦', 14.2, 'Place of worship'], park: ['#2f7d32', '♣', 14.4, 'Park'], cemetery: ['#5a7a5a', '†', 14.8, 'Cemetery'],
    plaza: ['#7a6a4f', '◆', 15, 'Public square'], parking: ['#4a7bd0', 'P', 15.2, 'Parking lot'],
  };
  const FAC = window.SeedWorld.FAC;
  for (const k in FAC) POI[k] = [FAC[k].col, FAC[k].g, FAC[k].z, FAC[k].label];
  const BLOCK_DESC = {
    res: 'Residential – apartment blocks', suburb: 'Residential – houses with gardens', downtown: 'Downtown – offices & commerce',
    industrial: 'Industrial zone – factories & warehouses', vacant: 'Vacant lot / open green space', stadium: 'Stadium',
  };
  const FAC_INFO = {
    parliament: 'debating chamber, committee rooms, public gallery', ministry: 'national ministry headquarters', govoffice: 'tax office, land registry, civil records, permits',
    court: 'court rooms, judges’ chambers, holding cells', embassy: 'consulate, visa section, ambassador’s residence', postoffice: 'counters, parcel lockers, sorting room',
    prison: 'cell blocks, exercise yard, perimeter wall & watch posts', university: 'faculties, lecture halls, library, labs, sports hall, student union',
    kindergarten: 'classrooms, nap room, fenced garden with sandpit & swings', library: 'lending library, reading rooms, archives, study spaces',
    museum: 'galleries, exhibitions, café, museum shop', theatre: 'main auditorium, studio stage, foyer bar', opera: 'opera & ballet stage, 1,800 seats, orchestra pit',
    cinema: 'multi-screen cinema', zoo: 'animal enclosures, aquarium & reptile houses, petting farm', botanic: 'glasshouses, flower beds, arboretum, pond',
    clinic: 'GP practice, dentist, pharmacy, X-ray', nursing: 'residential care for the elderly, garden', mall: 'department stores, shops, food court, cinema, car park',
    hotel: 'rooms & suites, restaurant, pool, conference rooms', convention: 'exhibition halls, conference centre, car park', fuel: 'pumps, car wash, shop',
    busdepot: 'bus garage, workshop, overnight parking for city buses', pool: 'indoor pool, outdoor 50 m pool, diving, sunbathing lawn', sports: 'sports hall, football pitch, tennis courts, gym',
    playground: 'swings, slides, climbing frame, sandpit', community: 'meeting rooms, youth club, hall for hire, court', racecourse: 'turf & dirt track, grandstand, stables, betting hall',
    golf: '9–18 holes, fairways, greens, bunkers, clubhouse', themepark: 'roller coaster, big wheel, rides, lake, food stands', allotments: 'rented vegetable plots with garden sheds',
    substation: 'transformers & switchgear, fenced, unmanned', watertower: 'elevated drinking-water tank keeping up the town’s water pressure', telecom: 'TV / radio / mobile transmitter mast',
    datacentre: 'server halls, backup generators, cooling', recycling: 'containers for glass, metal, paper, garden waste', waterworks: 'filter beds, clear-water tanks, pumping station – drinking water',
    sewage: 'settling tanks, aeration basins, sludge treatment', landfill: 'capped waste mounds, sorting hall, weighbridge',
  };
  for (const k in FAC) BLOCK_DESC[k] = FAC[k].label + (FAC_INFO[k] ? ' – ' + FAC_INFO[k] : '');
  let hoverList = [], stopList = [], hovered = null, hoverShape = null;
  const tip = document.getElementById('tip');
  function inPoly(P, x, y) {
    let ins = false;
    for (let i = 0, j = P.length - 2; i < P.length; j = i, i += 2) {
      if ((P[i + 1] > y) !== (P[j + 1] > y) && x < (P[j] - P[i]) * (y - P[i + 1]) / (P[j + 1] - P[i + 1]) + P[i]) ins = !ins;
    }
    return ins;
  }
  const COMPASS = ['east', 'north-east', 'north', 'north-west', 'west', 'south-west', 'south', 'south-east'];
  const compass = (dx, dy) => COMPASS[(Math.round(Math.atan2(-dy, dx) / (Math.PI / 4)) + 8) % 8];
  const fmtArea = a => a >= 1e6 ? (a / 1e6).toFixed(a >= 1e7 ? 0 : 1) + ' km²' : a >= 1e4 ? (a / 1e4).toFixed(1) + ' ha' : Math.round(a).toLocaleString() + ' m²';
  const sizeClass = p => p >= 5e6 ? 'Megacity' : p >= 1e6 ? 'Major city' : p >= 1e5 ? 'City' : p >= 1e4 ? 'Town' : 'Small town';
  const row = (k, v) => `<div class="r"><span>${k}</span><b>${v}</b></div>`;
  const card = (title, sub, rows) => `<div class="t">${title}</div>${sub ? `<div class="s">${sub}</div>` : ''}${rows.join('')}`;
  function sideVec(f, side) {
    const lx = side === 1 ? 1 : side === 3 ? -1 : 0, ly = side === 0 ? -1 : side === 2 ? 1 : 0;
    return [lx * f.ux - ly * f.uy, lx * f.uy + ly * f.ux];
  }
  // postal address, written the way a letter would be addressed
  const addrHtml = (a, noNumber) => `${noNumber ? a.street : a.line1}<br><small>${a.line2}<br>${a.country}</small>`;
  // countryside: no street grid, so the address is the place name, the road it is reached from and the nearest town
  function ruralAddr(x, y, name, via) {
    let best = null, bd = 1e30;
    for (const c of world.citiesInRect(x - 60000, y - 60000, x + 60000, y + 60000)) { const d = Math.hypot(c.x - x, c.y - y); if (d < bd) { bd = d; best = c; } }
    const country = world.countries[world.countryAt(x, y)].name;
    const near = best ? `${(bd / 1000).toFixed(bd < 10000 ? 1 : 0)} km from ${best.name}` : 'remote area';
    return `${name}<br><small>${via ? via + ', ' : ''}${near}<br>${country}</small>`;
  }
  function cityCard(c) {
    const country = world.countries[c.country];
    const has = new Set([...c.plan.values()]);
    const fac = [];
    for (const s of c.sites) fac.push({ airport: 'international airport', airfield: 'regional airport', military: 'army base', power: 'power plant', solar: 'solar farm', wind: 'wind farm', nuclear: 'nuclear power station', hydro: 'hydro dam' }[s.type]);
    if (has.has('trainstation')) fac.push('train station');
    if (has.has('busstation')) fac.push('bus terminal');
    if (world.ferries.some(f => f.a === c || f.b === c)) fac.push('ferry port');
    const cnt = {};
    for (const t of c.plan.values()) cnt[t] = (cnt[t] || 0) + 1;
    for (const l of c.plan2.values()) for (const t of l) cnt[t] = (cnt[t] || 0) + 1;
    for (const t of Object.keys(cnt)) if (POI[t] && t !== 'trainstation' && t !== 'busstation' && t !== 'park' && t !== 'parking') fac.push((cnt[t] > 1 ? cnt[t] + ' × ' : '') + POI[t][3].toLowerCase());
    const pm = world.popModel(c);
    return card(c.name, `${sizeClass(c.pop)}${c.capital ? ' · capital of ' + country.name : ' · ' + country.name}`, [
      row('Population', c.pop.toLocaleString()), row('Urban area', '≈ ' + fmtArea(Math.PI * c.R * c.R * 0.8)),
      row('Density', '≈ ' + Math.round(c.pop / (Math.PI * c.R * c.R * 0.8 / 1e6)).toLocaleString() + ' people / km²'),
      ...(pm ? [row('Homes', `${pm.houses.toLocaleString()} houses, ${pm.apartments.toLocaleString()} apartment blocks`), row('Living space', `≈ ${Math.round(pm.m2pp)} m² per person`)] : [row('Homes', 'zoom in to count')]),
      ...(c.sat ? [row('Layout', `main city plus ${c.sat.length} detached district${c.sat.length > 1 ? 's' : ''} across a green belt: ${c.sat.map(q => q.name).join(', ')}`)] : []),
      ...(c.wedge ? [row('Green wedges', `${c.wedge.n} wedges of countryside reach in toward the centre`)] : []),
      row('Farmland', `≈ ${fmtArea(c.farmArea)} of fields & pasture, mostly on the best land on ${c.farmCells > 40 ? 'one or two sides of the city' : 'one side of town'}, along its roads and in outlying patches (${(c.farmArea / c.pop / 1e4).toFixed(2)} ha per person)`),
      row('Setting', [c.coastal && 'coastal', c.river && 'on a river', c.warpA ? 'organic street plan' : 'grid street plan'].filter(Boolean).join(', ')),
      `<div class="f">${fac.map(f => `<i>${f}</i>`).join('')}</div>`,
    ]);
  }
  let pick = null;
  function inspect(mx, my) {
    if (!world) return '';
    const mpp = mppAt(view.z), left = view.x - cw / 2 * mpp, top = view.y - ch / 2 * mpp;
    const wx = left + mx * mpp, wy = top + my * mpp, z = view.z, tol = 5 * mpp;
    hoverShape = null; pick = { k: 'none', wx, wy, z };
    let hit = null;
    for (let i = hoverList.length - 1; i >= 0; i--) if (inPoly(hoverList[i].poly, mx, my)) { hit = hoverList[i]; break; }
    hovered = hit;
    if (hit) {
      const { bl, c, b, bi } = hit, f = world.frame(c, b);
      const USES = window.SeedWorld.USES, BUS = window.SeedWorld.BUSINESS;
      const [vx, vy] = sideVec(f, bl[7]);
      const ten = world.tenants(c, b, bi);
      const mixed = ten.length > 1 && bl[9] > 0;
      const single = bl[8] >= 0 && bl[6] === 1;
      const bk = world.buildingKind(b, bl);
      const title = single ? world.businessName(c, b, bi, bl[8]) : POI[b.type] && b.type !== 'market' ? world.blockName(c, b)
        : mixed ? `Mixed-use ${bl[5] === 2 ? 'tower' : 'building'}` : bk.name;
      const sub = single ? `${BUS[bl[8]]} · ${USES[bl[5]].toLowerCase()}` : mixed ? `${USES[bl[5]]} with shops on the ${bl[9] > 1 ? 'lower floors' : 'ground floor'}` : USES[bl[5]];
      const d = world.districtAt(c, f.ox, f.oy);
      const dir = ten.length && !single ? `<div class="dir"><div class="dh">Floor directory</div>${ten.map(t => `<div class="r"><span>${t.floors}</span><b>${t.what}</b></div>`).join('')}</div>` : '';
      const U = window.SeedWorld.U, home = bl[5] === U.HOUSE || bl[5] === U.APT;
      const resRows = home ? (() => {
        const n = world.residents(c, bl), pm = world.popModel(c), fa = (bl[2] - bl[0]) * (bl[3] - bl[1]) * (bl[6] - (bl[5] === U.HOUSE ? 0 : bl[9]));
        const hhN = bl[5] === U.HOUSE ? world.houseHouseholds(bl) : Math.max(1, Math.round(n / pm.hh));
        return [row('Residents', `≈ ${n} people`), row('Households', `${bl[5] === U.HOUSE ? hhN : '≈ ' + hhN} (${(n / hhN).toFixed(1)} people each, ≈ ${Math.round(fa * 0.8 / n)} m² living space per person)`)];
      })() : [];
      pick = { k: 'building', c, b, bi, bl, title };
      return card(title, sub, [
        row('Address', addrHtml(world.postal(c, b, bl))),
        ...resRows,
        row('Building type', bk.name), row('Structure', bk.structure),
        row('Floors', bl[6] + (bl[6] >= 40 ? ' (skyscraper)' : '')), row('Height', Math.round(bl[4]) + ' m'),
        row('Footprint', `${Math.round(bl[2] - bl[0])} × ${Math.round(bl[3] - bl[1])} m`),
        row(POI[b.type] ? 'Main gate' : 'Entrance', `faces ${compass(vx, vy)}, onto ${world.postal(c, b, bl).street}`),
        row('Area', `${d ? d.name + ', ' : ''}${c.name}`), dir,
      ]);
    }
    for (const s of stopList) if (Math.hypot(s.x - mx, s.y - my) < 8) {
      pick = { k: 'stop', s };
      const r1 = 1 + (s.seed * 7) % 90, r2 = 1 + (s.seed * 13 + 5) % 120;
      return card('Bus stop', s.name, [row('Routes', `${r1}, ${r2}${s.seed % 3 ? ', ' + (100 + s.seed % 80) : ''}`), row('Frequency', `every ${5 + s.seed % 12} min`), row('City', s.c.name)]);
    }
    if (z >= 10) {
      for (const st of world.stationsInRect(wx - 16 * mpp, wy - 16 * mpp, wx + 16 * mpp, wy + 16 * mpp))
        if (Math.hypot(st.x - wx, st.y - wy) < 14 * mpp) { pick = { k: 'station', st }; return departures(st); }
      const pt = world.portAt(wx, wy);
      if (pt) { pick = { k: 'port', pt }; return portCard(pt); }
    }
    // thin line features first
    if (z >= 5) {
      const rd = world.riverDist(wx, wy), rv = window.SeedWorld.indexDist.hit;
      if (rd < tol && rv) {
        const sg = window.SeedWorld.indexDist.seg, wh = rv.w[Math.min(rv.w.length - 1, sg)];
        let L = 0; for (let q = 0; q + 3 < rv.p.length; q += 2) L += Math.hypot(rv.p[q + 2] - rv.p[q], rv.p[q + 3] - rv.p[q + 1]);
        const kind = rv.kind === 'delta' ? 'Delta arm (distributary)' : wh < 8 ? 'Mountain stream / creek' : wh < 25 ? 'Stream' : wh < 120 ? 'River' : 'Major river';
        const par = rv.kind === 'delta' ? world.rivers[rv.parent] : null;
        const q = Math.round(Math.pow(wh / 2.6, 1 / 0.6) * 1.6);
        pick = { k: 'river', rv };
        return card(rv.name || (par && par.name ? par.name + ' delta' : kind), kind, [row('Width here', Math.round(wh) + ' m'), row('Widest', Math.round(rv.maxW) + ' m (at the mouth)'),
          row('Flow here', '≈ ' + q.toLocaleString() + ' m³/s'), row('Length', '≈ ' + Math.round(L / 1000) + ' km'),
          row('Course', rv.kind === 'delta' ? 'splits off near the coast and fans out to the sea' : 'source in the hills → ' + (w2(rv) ? 'mouth at the sea' : 'joins a larger river'))]);
      }
      const ra = world.railDist(wx, wy), rl = window.SeedWorld.indexDist.hit;
      if (ra < tol && rl) {
        const sg = window.SeedWorld.indexDist.seg;
        const under = rl.tun[sg] && rl.tun[sg + 1];
        const level = under ? 'Underground (tunnel)' : (world.riverDist(wx, wy) < 5 || world.elev(wx, wy, 12) <= 0.001) ? 'On a bridge over water'
          : world.onArterial(wx, wy) ? 'On a bridge over the main road' : 'At ground level';
        const svc = world.services.filter(s => s.lines.includes(rl.id));
        pick = { k: 'rail', rl };
        return card(rl.name, rl.hs ? 'High-speed railway' : 'Railway', [row('Here', level), row('Between', `${rl.a.name} and ${rl.b.name}`), row('Length', Math.round(rl.len / 1000) + ' km'),
          row('Stops', rl.stops.length + ' stations & halts'), row('Max speed', rl.hs ? '300 km/h' : '160 km/h'),
          `<div class="dir"><div class="dh">Trains on this line</div>${svc.slice(0, 7).map(s => `<div class="r"><span>${badge(s)}</span><b>${s.from.replace(' Central', '')} ↔ ${s.to.replace(' Central', '')}${s.nonstop ? ' · non-stop' : ` · ${s.stops.length} stops`}</b></div>`).join('')}</div>`]);
      }
      let bestRoad = null, bd = 1e9;
      for (const r of world.roadsInRect(wx - tol * 3, wy - tol * 3, wx + tol * 3, wy + tol * 3)) {
        const P = z >= 11 ? r.trim : r.pts;
        for (let i = 0; i + 3 < P.length; i += 2) {
          const ax = P[i], ay = P[i + 1], vx = P[i + 2] - ax, vy = P[i + 3] - ay, L = vx * vx + vy * vy;
          const u = L ? Math.max(0, Math.min(1, ((wx - ax) * vx + (wy - ay) * vy) / L)) : 0;
          const dd = Math.hypot(wx - ax - vx * u, wy - ay - vy * u);
          if (dd < bd) { bd = dd; bestRoad = r; }
        }
      }
      if (bestRoad && bd < Math.max(tol, 18)) {
        const c2 = bestRoad.cls, kind = bestRoad.name ? bestRoad.name : bestRoad.access ? (c2 === 3 ? 'Hotel track' : 'Hotel access road')
          : ['Motorway', 'Regional road', bestRoad.alt ? 'Old road' : 'Local road', 'Unpaved track', 'Hiking trail'][c2];
        // tunnel or bridge at this spot?
        const P = z >= 11 ? bestRoad.trim : bestRoad.pts, TT = z >= 11 ? bestRoad.trimTun : bestRoad.tun;
        let seg = 0, sd = 1e9;
        for (let i = 0; i + 3 < P.length; i += 2) {
          const ax = P[i], ay = P[i + 1], vx = P[i + 2] - ax, vy = P[i + 3] - ay, L = vx * vx + vy * vy;
          const u = L ? Math.max(0, Math.min(1, ((wx - ax) * vx + (wy - ay) * vy) / L)) : 0, dd = Math.hypot(wx - ax - vx * u, wy - ay - vy * u);
          if (dd < sd) { sd = dd; seg = i / 2; }
        }
        const here = c2 <= 2 && (TT[seg] || TT[seg + 1]) ? 'In a tunnel through the hills' : world.riverDist(wx, wy) < 2 ? 'On a bridge over the river'
          : world.railSurfDist(wx, wy) < 8 ? 'On a bridge over the railway' : world.elev(wx, wy, 10) > 0.3 ? 'Mountain road' : 'At ground level';
        const rows2 = c2 <= 2 ? [row('Here', here), row('Length', Math.round(bestRoad.len / 1000) + ' km'), row('Lanes', ['2 × 3', '2 × 1', '1 + 1'][c2]), row('Speed limit', ['120 km/h', '90 km/h', bestRoad.alt ? '60 km/h' : '70 km/h'][c2])]
          : [row('Length', (bestRoad.len / 1000).toFixed(1) + ' km'), row('Surface', c2 === 3 ? 'gravel / dirt' : 'footpath, marked trail'), row('Suitable for', c2 === 3 ? '4×4, bikes, walkers' : 'walkers only')];
        if (bestRoad.alt) rows2.push(row('Note', 'slower, older route through the villages'));
        if (bestRoad.back) rows2.push(row('Note', bestRoad.lonely ? 'long, lonely road through empty country – few houses, no fuel' : 'quiet back road linking two main roads – a short cut / alternative route'));
        if (bestRoad.access) rows2.push(row('Leads to', bestRoad.access + ' (dead end)'));
        pick = { k: 'road', rd: bestRoad };
        if (bestRoad.link) rows2.push(row('Note', `link road across the green belt to the detached district of ${bestRoad.link}`));
        return card(`${kind}${bestRoad.ref ? ' ' + bestRoad.ref : ''}`, `${bestRoad.a.name} ↔ ${bestRoad.b.name}`, rows2);
      }
    }
    const site = world.siteAt(wx, wy);
    if (site && z >= 6) {
      const s = site, T = (u, v) => [s.x + u * s.ca - v * s.sa, s.y + u * s.sa + v * s.ca];
      hoverShape = [T(-s.w / 2, -s.h / 2), T(s.w / 2, -s.h / 2), T(s.w / 2, s.h / 2), T(-s.w / 2, s.h / 2)];
      const area = row('Area', fmtArea(s.w * s.h)), serves = row('Serves', s.city.name);
      pick = { k: 'site', s };
      if (s.type === 'airport') return card(s.name, 'International airport', [row('Runways', `2 (${Math.round(s.w * 0.84)} m and ${Math.round(s.w * 0.68)} m)`), row('Facilities', 'passenger terminal, 3 hangars, control tower, apron'), row('Passengers', '≈ ' + (s.city.pop / 1e6 * 4).toFixed(1) + 'M / year'), area, serves]);
      if (s.type === 'airfield') return card(s.name, 'Regional airport', [row('Runway', `1 (${Math.round(s.w * 0.86)} m)`), row('Facilities', 'terminal, hangar, control tower'), area, serves]);
      if (s.type === 'military') return card(s.name, 'Military area – restricted', [row('Contains', 'barracks, parade ground, vehicle depot, firing range'), row('Access', 'guarded gate, perimeter fence'), area, row('Nearest city', s.city.name)]);
      if (s.type === 'power') return card(s.name, 'Power plant', [row('Output', '≈ ' + Math.round(300 + s.city.pop / 6000) + ' MW'), row('Contains', 'turbine hall, 3 cooling towers, switchyard'), area, serves]);
      if (s.type === 'wind') return card(s.name, 'Wind farm', [row('Turbines', '≈ ' + Math.round(s.w / 400 * s.h / 450) + ' × 3.5 MW, 120 m hub height'), row('Output', '≈ ' + Math.round(s.w / 400 * s.h / 450 * 3.5 * 0.35) + ' MW average'), area, serves]);
      if (s.type === 'nuclear') return card(s.name, 'Nuclear power station', [row('Output', '≈ ' + (1600 + (s.seed % 3) * 600) + ' MW'), row('Contains', '2 reactor containment domes, 2 cooling towers, turbine hall'), row('Access', 'high-security perimeter'), area, serves]);
      if (s.type === 'hydro') return card(s.name, 'Dam & hydro-electric power station', [row('Dam', `≈ ${Math.round(s.riverW + 300)} m long, gravity dam`), row('Output', '≈ ' + Math.round(80 + s.riverW * 3) + ' MW'), row('River', (world.rivers[s.river] && world.rivers[s.river].name) || 'river'), row('Reservoir', 'drinking water & flood control'), serves]);
      return card(s.name, 'Solar farm', [row('Output', '≈ ' + Math.round(s.w * s.h / 18000) + ' MW'), area, serves]);
    }
    const pc = z >= 10 ? placeCard(wx, wy, z) : null;
    if (pc) return pc;
    const c = world.cityAt(wx, wy);
    if (c && z >= 12) {
      const l = world.toLocal(c, wx, wy, [0, 0]);
      const cl = world.cell(c, Math.floor(l[0] / c.S), Math.floor(l[1] / c.S));
      if (cl) {
        const blk = world.blocks(c, cl).find(b => l[0] >= b.L[0] && l[0] <= b.L[2] && l[1] >= b.L[1] && l[1] <= b.L[3]);
        if (blk && l[0] >= blk.B[0] && l[0] <= blk.B[2] && l[1] >= blk.B[1] && l[1] <= blk.B[3]) {
          const B = blk.B, p = [0, 0];
          hoverShape = [[B[0], B[1]], [B[2], B[1]], [B[2], B[3]], [B[0], B[3]]].map(([x, y]) => world.toWorld(c, x, y, [0, 0]));
          const nb = world.buildings(c, blk).length, d = world.districtAt(c, wx, wy);
          pick = { k: 'block', c, blk };
          const name = world.blockName(c, blk), poi = POI[blk.type];
          const f = world.frame(c, blk), [vx, vy] = sideVec(f, blk.front);
          void p;
          return card(name || BLOCK_DESC[blk.type] || 'City block', poi ? poi[3] : `${d ? d.name + ', ' : ''}${c.name}`, [
            ...(name && BLOCK_DESC[blk.type] ? [row('Use', BLOCK_DESC[blk.type])] : []),
            row('Block size', `${Math.round(B[2] - B[0])} × ${Math.round(B[3] - B[1])} m (${fmtArea((B[2] - B[0]) * (B[3] - B[1]))})`),
            row('Buildings', nb || 'none'), ...(() => { let n = 0; const U = window.SeedWorld.U; for (const B of world.buildings(c, blk)) if (B[5] === U.HOUSE || B[5] === U.APT) n += world.residents(c, B); return n ? [row('Residents', '≈ ' + n.toLocaleString())] : []; })(),
            row('Address', addrHtml(world.postal(c, blk, null), true)),
            ...(poi ? [row('Gate / entrance', `on the ${compass(vx, vy)} side`)] : []),
            row('District', `${d ? d.name : '–'}, ${c.name}`),
          ]);
        }
        const de = [l[1] - cl.y0, cl.x1 - l[0], cl.y1 - l[1], l[0] - cl.x0];
        const k = de.indexOf(Math.min(...de));
        pick = { k: 'street', c, cl, side: k };
        if (de[k] <= window.SeedWorld.ART + 1) {
          const vertical = k === 1 || k === 3;
          return card(world.streetName(c, vertical, k === 0 ? cl.j : k === 1 ? cl.i + 1 : k === 2 ? cl.j + 1 : cl.i), 'Main road (arterial)', [row('Width', `${window.SeedWorld.ART * 2} m, 4 lanes`), row('City', c.name)]);
        }
        return card('Local street', c.name, [row('Width', `${window.SeedWorld.STR * 2} m, 2 lanes`)]);
      }
    }
    if (c) { pick = { k: 'city', c }; return cityCard(c); }
    const gp = world.groundsAt(wx, wy);
    if (gp && z >= 7) {
      const v = world.places[gp.village];
      pick = { k: 'grounds', gp };
      return card(gp.name, 'Fishing grounds', [row('Depth', '20–80 m'), row('Catch', fishCatch(v ? v.temp : 0.3)), row('Season', 'all year, best at dawn'), row('Home port', v ? v.name : '–')]);
    }
    const rs = world.reserveAt(wx, wy);
    if (rs && z >= 6) {
      const vc = world.places[rs.visitor];
      pick = { k: 'reserve', rs };
      return card(rs.name, 'Protected area · ' + window.SeedWorld.CL_NAME[rs.cls], [row('Area', fmtArea(Math.PI * rs.rad * rs.rad * 0.85)), row('Established', rs.est),
        row('Wildlife', rs.animals.join(', ')), row('Visitors', vc ? 'enter via ' + vc.name : 'no public access'), row('Activities', 'game drives, hiking, birdwatching, camping'), row('Rules', 'no hunting, no fires outside campsites')]);
    }
    // open land / water
    const e = world.elev(wx, wy, 12), dry = world._dry;
    const country = world.countries[world.countryAt(wx, wy)];
    pick = { k: e <= 0 ? 'water' : 'land', wx, wy, z, country };
    if (e <= 0) return card(dry > 0 ? 'Lake' : 'Sea', dry > 0 ? 'Freshwater lake' : 'Open water', [row('Depth', '≈ ' + Math.round(-e * (dry > 0 ? 300 : 3000)) + ' m')]);
    const m = world.moist(wx, wy);
    world.cover(wx, wy, e, m, 8);
    const cls = world.classify(e, world._forest, world._farm, world._temp, m);
    let nat = null, nd = 90000;
    for (const n of world.nature) { const dd = Math.hypot(n.x - wx, n.y - wy); if (dd < nd) { nd = dd; nat = n; } }
    return card(window.SeedWorld.CL_NAME[cls], nat ? 'near ' + nat.name : '', [
      row('Elevation', Math.round(e * 5200).toLocaleString() + ' m'),
      row('Avg. temperature', Math.round(world._temp * 38 - 4) + ' °C'),
      row('Rainfall', m > 0.15 ? 'high' : m > 0 ? 'moderate' : m > -0.1 ? 'low' : 'very low'),
      row('Country', country.name),
      ...(cls === window.SeedWorld.CL.FARM ? [row('Crops', crops(world._temp)), row('Land use', 'fields, pastures, orchards & farmsteads')] : []),
    ]);
  }
  // ------------------------------------------------------------------ click: details & immediate contents
  const sw = (hex, text) => `<span class="sw" style="background:${hex}"></span>${text}`;
  const list = (title, items, more) => items.length ? `<div class="dir"><div class="dh">${title}</div>${items.join('')}${more ? `<div class="r"><span></span><b style="color:#888;font-weight:400">${more}</b></div>` : ''}</div>` : '';
  const li = (k, v) => `<div class="r"><span>${k}</span><b>${v}</b></div>`;
  const SHAPE_NAME = { grass: 'lawn', turf: 'sports pitch', rough: 'rough grass', fair: 'fairway', putt: 'putting green', sand: 'sand / bunker', dirt: 'dirt track', water: 'pond', pool: 'swimming pool',
    pad: 'paved yard', gravel: 'gravel yard', canopy: 'canopy', court: 'tennis / ball court', ride: 'ride', coaster: 'roller coaster', wheel: 'big wheel', savanna: 'savanna enclosure', enclos: 'animal enclosure',
    rock: 'rock enclosure', bed0: 'flower bed', bed1: 'flower bed', bed2: 'flower bed', plot0: 'vegetable plot', plot1: 'vegetable plot', plot2: 'vegetable plot', shed: 'garden shed', tank: 'tank',
    sludge: 'sludge bed', sludge2: 'sludge bed', aerate: 'aeration basin', mound: 'waste mound', mound2: 'capped mound', xfmr: 'transformer', bus: 'parked bus', yard: 'yard', box0: 'container stack',
    box1: 'container stack', box2: 'container stack', box3: 'container stack', infield: 'infield lawn', padTop: 'paved plaza', dome: 'dome', field: 'sports field', lot: 'car park', platforms: 'platforms' };
  const PREV_COL = () => window.SeedRender && window.SeedRender.USE_COL;
  function buildingName(c, b, idx, B) {
    const single = B[8] >= 0 && B[6] === 1;
    return single ? world.businessName(c, b, idx, B[8]) : world.buildingKind(b, B).name;
  }
  function details() {
    const P = pick;
    if (!P) return '';
    const SW = window.SeedWorld, USES = SW.USES;
    switch (P.k) {
      case 'building': {
        const { c, b, bi, bl } = P, fp = world.floorPlan(c, b, bi), fa = world.facade(c, b, bi);
        P.fp = fp;
        const mapCol = PREV_COL() ? PREV_COL()[bl[5]] : null;
        const vtx = (() => { try { const e0 = fp.find(f => f.lvl !== '⇅' && f.kind !== 'roof' && f.q > 0 && f.kind !== 'shops') || fp.find(f => f.lvl !== '⇅' && f.kind !== 'roof'); return e0 && window.SeedPlan ? window.SeedPlan.transport(window.SeedPlan.specFor(world, c, b, bi, e0)) : null; } catch (er) { return null; } })();
        const floors = fp.map((f, i) => [f, i]).reverse().map(([f, i]) => f.lvl === '⇅' ? (vtx === null && window.SeedPlan ? '' : li(`<b class="lvl">${f.lvl}</b>`, `${f.what}<small>${vtx || f.det}</small>`))
          : `<div class="r fl" data-fi="${i}"><span><b class="lvl">${f.lvl}</b>${f.h ? `<em>${f.h.toFixed(1)} m</em>` : ''}</span><b>${f.what}${f.det ? `<small>${f.det}</small>` : ''}</b><i class="pv">plan ▸</i></div>`);
        return list('Exterior & colours', [li('Walls', sw(fa.wall[1], fa.wall[0])), li('Roof', sw(fa.roof[1], fa.roof[0])), li('Windows', sw(fa.win[1], fa.win[0])), li('Detail', sw(fa.accent[1], fa.accent[0])),
          ...(mapCol ? [li('On the map', sw(mapCol, 'drawn in this colour (' + USES[bl[5]].toLowerCase() + ')'))] : [])])
          + list(`Floor by floor (${bl[6]} storey${bl[6] > 1 ? 's' : ''}, top first) · click a floor for its plan`, floors);
      }
      case 'block': {
        const { c, blk } = P, L = world.buildings(c, blk), ex = blk.extra || {};
        const items = L.slice(0, 40).map((B, i) => li(`${B[6]} fl.`, `${buildingName(c, blk, i, B)}${B[9] ? ' <small>shops on the ground floor</small>' : ''}<small>${Math.round(B[2] - B[0])} × ${Math.round(B[3] - B[1])} m · ${USES[B[5]].toLowerCase()}</small>`));
        const g = {};
        for (const s of ex.sh || []) { const n = SHAPE_NAME[s[0]] || s[0]; g[n] = (g[n] || 0) + 1; }
        for (const k of ['field', 'lot', 'platforms']) if (ex[k]) g[SHAPE_NAME[k]] = (g[SHAPE_NAME[k]] || 0) + 1;
        if (ex.stalls) g['market stalls'] = ex.stalls.length;
        if (['park', 'cemetery', 'vacant'].includes(blk.type) || (blk.type === 'suburb')) { const t = world.trees(c, blk).length; if (t) g['trees'] = t; }
        if (blk.type === 'park') Object.assign(g, { 'footpaths': 'gravel paths', 'benches': 4 + blk.seed % 12, 'playground': blk.seed % 3 ? 1 : 0 });
        if (blk.type === 'cemetery') g['graves'] = '≈ ' + Math.round((blk.B[2] - blk.B[0]) * (blk.B[3] - blk.B[1]) / 22).toLocaleString();
        if (blk.type === 'parking') g['parking spaces'] = '≈ ' + Math.round((blk.B[2] - blk.B[0]) * (blk.B[3] - blk.B[1]) / 26);
        const SC = (window.SeedRender && window.SeedRender.SHAPE_COL) || {}, colOf = {};
        for (const s2 of ex.sh || []) colOf[SHAPE_NAME[s2[0]] || s2[0]] = SC[s2[0]];
        Object.assign(colOf, { 'sports field': '#8fcf7e', 'car park': '#d8d6d4', trees: '#7fb069', 'market stalls': '#e8b04a', 'vegetable plot': colOf['vegetable plot'] });
        const grounds = Object.entries(g).filter(([, n]) => n).map(([n, k]) => li(typeof k === 'number' ? k + ' ×' : k, colOf[n] ? sw(colOf[n], n) : n));
        return list(`Buildings in this block (${L.length})`, items, L.length > 40 ? `… and ${L.length - 40} more` : '') + list('Grounds', grounds) + (L.length || grounds.length ? '' : list('Contents', [li('', 'open ground, no buildings')]));
      }
      case 'street': {
        const { c, cl } = P, bl = world.blocks(c, cl);
        const t = {}; for (const b of bl) { const n = world.blockName(c, b) || (BLOCK_DESC[b.type] || b.type).split(' – ')[0]; t[n] = (t[n] || 0) + 1; }
        return list('Blocks along this street (this side)', Object.entries(t).map(([n, k]) => li(k + ' ×', n)))
          + list('Street furniture', [li('', 'pavements both sides, street lights every ≈ 30 m, drains, bus stops on main roads, trees on wider streets')]);
      }
      case 'city': {
        const { c } = P, ds = world.districts(c);
        const dirb = `<div class="dirbtns"><button data-dfrom="${c.id}">🧭 Directions from here</button><button data-dto="${c.id}">To here</button></div>`;
        const cnt = {}; for (const t of c.plan.values()) cnt[t] = (cnt[t] || 0) + 1; for (const l of c.plan2.values()) for (const t of l) cnt[t] = (cnt[t] || 0) + 1;
        const byG = {}; for (const [t, n] of Object.entries(cnt)) { const g = (SW.FAC[t] && SW.FAC[t].grp) || 'Other'; (byG[g] = byG[g] || []).push(`${n > 1 ? n + ' × ' : ''}${(SW.FAC[t] ? SW.FAC[t].label : t).toLowerCase()}`); }
        return dirb + list(`Districts (${ds.length})`, ds.slice(0, 30).map(d => li(d.sat ? 'detached' : '', d.name)), ds.length > 30 ? `… and ${ds.length - 30} more` : '')
          + list('Facilities by sector', Object.entries(byG).sort().map(([g, a]) => li(g, a.join(', '))))
          + list('Outside the city', c.sites.map(s => li(s.type, s.name)).concat(world.stations.filter(s => s.city === c).map(s => li('station', s.name)), world.ports.filter(p => p.city === c).map(p => li('port', p.name))));
      }
      case 'road': {
        const { rd } = P, on = world.places.filter(p => p.road === rd.id);
        const links = world.roads.filter(r => r !== rd && (r.a.name === 'junction with ' + rd.ref || r.b.name === 'junction with ' + rd.ref));
        let tn = 0; for (let q = 1; q < rd.tun.length; q++) if (rd.tun[q] && !rd.tun[q - 1]) tn++;
        return list('Along this road', [li('From', rd.a.name), ...on.map(p => li(PLACE_KIND[p.type] || p.type, p.name)), li('To', rd.b.name)])
          + list('Junctions & structures', [li('Side roads', links.length ? links.map(r => r.name || r.access || 'lane').slice(0, 8).join(', ') : 'none'), li('Tunnels', tn), ...(rd.hairpins ? [li('Hairpin bends', `${rd.hairpins} – climbs the hillside in switchbacks to keep the gradient ≤ ${[6, 8, 12, 18][rd.cls]} %`)] : []), li('Surface', rd.cls <= 2 ? 'asphalt, white lane markings, crash barriers on bends' : 'gravel / dirt')]);
      }
      case 'river': {
        const { rv } = P, n = rv.p.length / 2, ex = rv.p[n * 2 - 2], ey = rv.p[n * 2 - 1];
        const tribs = world.riversInRect(rv.x0, rv.y0, rv.x1, rv.y1).filter(o => o !== rv && o.parent !== rv.id && (() => { const m = o.p.length / 2, x = o.p[m * 2 - 2], y = o.p[m * 2 - 1]; for (let q = 0; q < rv.p.length; q += 8) if (Math.hypot(rv.p[q] - x, rv.p[q + 1] - y) < 600) return true; return false; })());
        const towns = world.citiesInRect(rv.x0, rv.y0, rv.x1, rv.y1).filter(c => { for (let q = 0; q < rv.p.length; q += 10) if (Math.hypot(rv.p[q] - c.x, rv.p[q + 1] - c.y) < c.R) return true; return false; });
        return list('Tributaries joining it', tribs.slice(0, 15).map(t => li(Math.round(t.maxW) + ' m', t.name || 'unnamed stream')))
          + list('Towns on its banks', towns.slice(0, 15).map(c => li(c.pop.toLocaleString(), c.name)))
          + list('Course', [li('Source', `${Math.round(world.elev(rv.p[0], rv.p[1], 9) * 5200)} m up in the hills`), li('Mouth', world.elev(ex, ey, 9) <= 0 ? 'the sea' : 'a larger river')]);
      }
      case 'rail': {
        const { rl } = P;
        return list(`Stations on the line (${rl.stops.length})`, rl.stops.slice(0, 30).map((id, i) => { const st = world.stations[typeof id === 'object' ? id.st : id]; return st ? li(i + 1, `${st.name} <small>${{ main: 'main station', town: 'town station', halt: 'halt' }[st.kind] || ''}</small>`) : ''; }));
      }
      case 'site': {
        const { s } = P, a = s.w * s.h;
        const parts = {
          airport: [['Runways', '2 parallel, asphalt with white markings'], ['Passenger terminal', '3 floors: arrivals (G), departures & security (1), lounges (2)'], ['Control tower', '≈ 45 m'], ['Hangars', '3 maintenance hangars'], ['Apron', `${8 + s.seed % 12} aircraft stands`], ['Car parks', 'multi-storey + long-stay']],
          airfield: [['Runway', '1, asphalt'], ['Terminal', '1 floor'], ['Hangar', 'general aviation'], ['Fuel farm', 'Jet A-1 tanks']],
          military: [['Barracks', `${4 + s.seed % 6} blocks, 3 floors`], ['Parade ground', 'asphalt square'], ['Vehicle depot', 'workshops & garages'], ['Firing range', 'earth banks'], ['Perimeter', 'double fence, guarded gate']],
          power: [['Turbine hall', 'gas turbines & generators'], ['Cooling towers', '3 × ≈ 110 m'], ['Switchyard', 'transformers & pylons'], ['Control building', 'control room, offices']],
          solar: [['Panel rows', `≈ ${Math.round(a / 9).toLocaleString()} panels`], ['Inverter stations', `${Math.max(2, Math.round(a / 120000))}`], ['Substation', 'grid connection']],
          wind: [['Turbines', `≈ ${Math.round(s.w / 400 * s.h / 450)} × 3.5 MW, white towers, 3 blades`], ['Access tracks', 'gravel'], ['Substation', 'grid connection']],
          nuclear: [['Reactor buildings', '2 containment domes'], ['Turbine hall', 'steam turbines'], ['Cooling towers', '2 × ≈ 150 m'], ['Spent-fuel store', 'shielded'], ['Security', 'triple fence, guard posts']],
          hydro: [['Dam', 'concrete gravity dam with spillway'], ['Power house', 'turbines below the dam'], ['Reservoir', 'drinking water & flood storage'], ['Fish ladder', 'beside the spillway']],
        }[s.type] || [];
        return list('What is inside', parts.map(([k, v]) => li(k, v)));
      }
      case 'place': case 'farm': {
        const L = P.L, B = L.B, X = L.X || {};
        const items = B.slice(0, 40).map((b, i) => `<div class="r fl" data-pb="${i}"><span>${b[4]} fl.</span><b>${b[5]}<small>${Math.round(b[2] - b[0])} × ${Math.round(b[3] - b[1])} m</small></b><i class="pv">floors ▸</i></div>`);
        const extra = [];
        if (L.silos && L.silos.length) extra.push(li(L.silos.length + ' ×', 'grain silos'));
        if (L.ponds && L.ponds.length) extra.push(li(L.ponds.length + ' ×', 'fish ponds'));
        for (const [k, n] of [['boats', 'boats'], ['umbrellas', 'sun umbrellas'], ['tents', 'tent pitches'], ['cages', 'fish cages'], ['lots', 'car parks'], ['pier', 'pier sections']]) if (X[k] && X[k].length) extra.push(li(X[k].length + ' ×', n));
        if (P.k === 'farm') extra.push(li('Fields', `≈ ${120 + P.f.seed % 180} ha around the yard`));
        return list(`Buildings (${B.length})`, items, B.length > 40 ? `… and ${B.length - 40} more` : '') + list('Grounds & equipment', extra);
      }
      case 'farmbld': case 'placebld': {
        const b = P.b, fl = b[4], T = P.f ? P.f.T : (P.p.temp !== undefined ? P.p.temp : world.temp(P.p.x, P.p.y, 0.05)), nm = b[5];
        const hs = hash(Math.round(b[0] * 13 + b[1] * 7) + (P.f ? P.f.seed : P.p.seed)), area = (b[2] - b[0]) * (b[3] - b[1]);
        // what is on each storey, by the kind of building (matched on its name)
        const PROG = [
          [/hotel|inn|motel|lodge|travel|resort/i, q => q === 0 ? 'reception, lobby, restaurant & bar, kitchen' : `guest rooms ${q}01–${q}${String(Math.max(4, Math.round(area * 0.75 / 30))).padStart(2, '0')}, linen room`],
          [/spa|pool/i, q => q === 0 ? 'indoor pool, sauna, changing rooms' : 'treatment rooms, gym'],
          [/restaurant|diner|café|cafe|orangery/i, q => q === 0 ? 'dining room, kitchen, toilets' : 'private dining room, staff room'],
          [/chalet|cabin|cottage|bungalow/i, q => q === 0 ? 'living room with kitchenette, shower room, bedroom' : 'sleeping loft'],
          [/farmhouse|house$|^house|home/i, q => q === 0 ? 'kitchen, living room, bathroom, boot room' : 'bedrooms'],
          [/church|chapel|mosque|temple/i, q => q === 0 ? 'prayer hall / nave' : 'gallery'],
          [/lighthouse/i, q => q === 0 ? 'entrance, store' : 'spiral stair; lantern room at the top'],
          [/tower|lookout/i, q => q === 0 ? 'entrance & stair' : q === fl - 1 ? 'look-out cab with all-round windows' : 'stair landing'],
          [/toll|office|control|visitor|ranger/i, q => q === 0 ? 'public counter / exhibition, toilets' : 'offices, control room, staff room'],
          [/market|auction/i, q => q === 0 ? 'auction floor & fish stalls, cold room' : 'offices'],
          [/garage|repair|workshop|maintenance|ski|store/i, q => q === 0 ? 'workshop / storage bays, tool room' : 'storage'],
          [/greenhouse|glass/i, q => 'growing benches, irrigation & heating pipes'],
          [/barn|shed|sty|fold|parlour|coop|stable|hall/i, q => q === 0 ? 'open hall for animals / machinery / feed' : 'hayloft'],
        ];
        const prog = (PROG.find(([re]) => re.test(nm)) || [null, q => q === 0 ? 'main room, entrance' : 'upper rooms'])[1];
        const rows = [`<div class="r fl" data-fi="${fl}"><span><b class="lvl">Roof</b></span><b>${T > 0.55 && !farmy ? 'Flat roof terrace' : 'Roof'}</b><i class="pv">plan ▸</i></div>`];
        P.T = T;
        for (let q = fl - 1; q >= 0; q--) rows.push(`<div class="r fl" data-fi="${q}"><span><b class="lvl">${q === 0 ? 'G' : q}</b><em>${world.placeStoreyH(nm, q, fl).toFixed(1)} m</em></span><b>${prog(q)}</b><i class="pv">plan ▸</i></div>`);
        const farmy = /barn|shed|sty|fold|parlour|coop|stable|hall|garage|store|workshop/i.test(nm);
        const wall = /greenhouse|glass/i.test(nm) ? ['glass & aluminium frame', '#d8ecf2']
          : farmy ? (T > 0.5 ? ['corrugated steel, sun-faded grey', '#b9b3a6'] : hs % 2 ? ['red-painted timber boarding', '#9b3b2a'] : ['green steel cladding', '#5f7d5a'])
          : T > 0.55 ? [['whitewashed render', '#efe9dc'], ['ochre render', '#e3c48c']][hs % 2] : T < 0.25 ? [['dark-stained timber', '#5a4232'], ['red-painted timber', '#9b3b2a']][hs % 2] : [['stone and render', '#cfc5b2'], ['local stone', '#a9a294'], ['white render', '#f1efe8']][hs % 3];
        const roof = /greenhouse|glass/i.test(nm) ? ['glass roof', '#d8ecf2'] : T > 0.55 ? (farmy ? ['corrugated metal roof', '#a8a49b'] : ['flat roof terrace', '#e6e2d8'])
          : farmy ? ['pitched corrugated steel roof', '#6c6f73'] : [['dark slate roof', '#4a4e55'], ['red clay tile roof', '#a9472f'], ['grey steel roof', '#6c6f73']][hs % 3];
        return list('Exterior & colours', [li('Walls', sw(wall[1], wall[0])), li('Roof', sw(roof[1], roof[0]))]) + list(`Floor by floor (${fl} storey${fl > 1 ? 's' : ''}) · click a floor for its plan`, rows);
      }
      case 'reserve': {
        const { rs } = P, inside = world.places.filter(p => p.parent === rs.id || p.id === rs.visitor);
        return list('Inside the park', inside.map(p => li(PLACE_KIND[p.type] || p.type, p.name))) + list('Wildlife', rs.animals.map(a => li('', a)));
      }
      case 'station': {
        const { st } = P;
        return list('Station layout', [li('Platforms', st.kind === 'main' ? '6–10, covered by a train shed' : st.kind === 'town' ? '2–3 with shelters' : '1–2 short platforms'), li('Concourse', st.kind === 'halt' ? 'ticket machine & shelter' : 'ticket hall, shops, cafés, toilets'), li('Interchange', st.kind === 'main' ? 'bus & taxi ranks, bike parking' : 'bus stop, car park')]);
      }
      case 'port': {
        const { pt } = P, X = world.portLayout(pt).X;
        return list('Port contents', [X.cranes && li(X.cranes.length + ' ×', 'ship-to-shore cranes'), X.ships && li(X.ships.length + ' ×', 'ships at berth'), X.boats && li(X.boats.length + ' ×', 'boats'), X.pontoons && li(X.pontoons.length + ' ×', 'marina pontoons')].filter(Boolean));
      }
      case 'land': case 'water': {
        const { wx, wy, country } = P;
        if (P.z < 7) {
          const cs = world.cities.filter(c => c.country === country.id).sort((a, b) => b.pop - a.pop);
          return list(`${country.name}: largest of ${cs.length} cities`, cs.slice(0, 15).map(c => li(c.pop.toLocaleString(), c.name + (c.capital ? ' ★ capital' : ''))));
        }
        const near = world.placesInRect(wx - 8000, wy - 8000, wx + 8000, wy + 8000).filter(p => PLACE_KIND[p.type]).sort((a, b) => Math.hypot(a.x - wx, a.y - wy) - Math.hypot(b.x - wx, b.y - wy));
        const farms = world.farmsteads(Math.floor(wx / 3000), Math.floor(wy / 3000));
        return list('Nearby', near.slice(0, 10).map(p => li(`${(Math.hypot(p.x - wx, p.y - wy) / 1000).toFixed(1)} km`, `${p.name} <small>${(PLACE_KIND[p.type] || '').toLowerCase()}</small>`)).concat(farms.slice(0, 5).map(f => li(`${(Math.hypot(f.x - wx, f.y - wy) / 1000).toFixed(1)} km`, `${f.name} <small>farmstead</small>`))));
      }
      default: return '';
    }
  }
  const detailBox = document.getElementById('detail'), detailBody = document.getElementById('detailBody');
  let clickTimer = null;
  let sel = null; // what the detail panel shows; hover keeps changing pick, so the panel keeps its own copy
  function openDetail(mx, my) {
    const html = inspect(mx, my);
    if (!html) return;
    const m0 = mppAt(view.z), swx = view.x + (mx - cw / 2) * m0, swy = view.y + (my - ch / 2) * m0;
    detailBody.innerHTML = (pick && pick.k === 'building' ? html.replace(/<div class="dir"><div class="dh">Floor directory<\/div>[\s\S]*?<\/div><\/div>$/, '') : html) + details()
      + `<div class="dirbtns"><button data-sv="${swx.toFixed(1)},${swy.toFixed(1)}">🚶 Street View here</button></div>`;
    sel = pick;
    detailBox.style.display = 'block';
    detailBody.scrollTop = 0;
  }
  document.getElementById('detailClose').addEventListener('click', () => { detailBox.style.display = 'none'; planTip.style.display = 'none'; });
  detailBody.addEventListener('click', e => { const b = e.target.closest('[data-sv]'); if (b) { const [x, y] = b.dataset.sv.split(',').map(Number); enterStreetView(x, y); } });

  // ------------------------------------------------------------------ 3D Street View (street3d.js is only loaded when first used)
  let svDrop = false, svOpen = false, svTipT = null;
  const svBtn = document.getElementById('svBtn'), svTip = document.getElementById('svTip');
  function svSetDrop(on) {
    svDrop = on; document.body.classList.toggle('svdrop', on); svBtn.classList.toggle('on', on);
    svTip.textContent = 'Click a spot on the map to drop into Street View · Esc cancels';
  }
  function svToast(t, ms = 5000) { svTip.textContent = t; svTip.classList.add('show'); clearTimeout(svTipT); svTipT = setTimeout(() => svTip.classList.remove('show'), ms); }
  svBtn.addEventListener('click', () => svSetDrop(!svDrop));
  let svLoading = null;
  function loadStreet3D() {
    if (window.Street3D) return Promise.resolve();
    if (!svLoading) svLoading = new Promise((res, rej) => {
      const sc = document.createElement('script');
      sc.src = 'street3d.js';
      sc.onload = () => window.Street3D ? res() : rej(new Error('the 3D module did not initialise'));
      sc.onerror = () => { svLoading = null; sc.remove(); rej(new Error('could not load street3d.js')); };
      document.head.appendChild(sc);
    });
    return svLoading;
  }
  async function enterStreetView(wx, wy) {
    svSetDrop(false);
    if (!world || svOpen) return;
    svOpen = true;
    svToast('Loading Street View…', 20000);
    try {
      await loadStreet3D();
      detailBox.style.display = 'none'; planTip.style.display = 'none';
      window.Street3D.open({ world, x: wx, y: wy, render: window.SeedRender, onClose: () => { svOpen = false; invalidate(); } });
      svTip.classList.remove('show');
    } catch (err) {
      svOpen = false;
      console.error(err);
      svToast('Street View could not start: ' + err.message, 7000);
    }
  }
  window.enterStreetView = enterStreetView;
  // ------------------------------------------------------------------ floor plans (click a floor row)
  const planTip = document.createElement('div'); planTip.id = 'planTip'; document.body.appendChild(planTip);
  const planFull = document.createElement('div'); planFull.id = 'planFull'; document.body.appendChild(planFull);
  function planFor(fi) {
    const P = sel, SP = window.SeedPlan;
    if (!P || !SP) return null;
    let S = null;
    if (P.k === 'building') { const e = P.fp && P.fp[fi]; if (!e || e.lvl === '⇅') return null; S = SP.specFor(world, P.c, P.b, P.bi, e); }
    else if (P.k === 'farmbld' || P.k === 'placebld') S = SP.specForPlace(world, P.b, P.f || P.p, fi, P.T);
    if (!S) return null;
    const t0 = performance.now(), plan = SP.make(S);
    plan.ms = performance.now() - t0;
    return plan;
  }
  function planHead(plan) {
    const S = plan.S, sm = window.SeedPlan.summary(plan), lvl = S.lvl === 'G' ? 'Ground floor' : S.lvl === 'Roof' ? 'Roof plan' : /^B/.test(S.lvl) ? 'Basement ' + S.lvl : 'Floor ' + S.lvl;
    const clear = S.H ? (S.H - (plan.kind === 'office' || plan.kind === 'lobby' ? 0.95 : S.H > 4.5 ? 0.6 : 0.3)) : 0;
    return `<div class="ph"><b>${lvl}</b> · ${plan.W.toFixed(1)} × ${plan.D.toFixed(1)} m (${sm.area.toLocaleString()} m²)${S.H ? ` · floor-to-floor ${S.H.toFixed(2)} m, clear ceiling ≈ ${clear.toFixed(2)} m` : ''} · ${sm.rooms} spaces · ${sm.items.toLocaleString()} pieces${sm.notes.length ? ' · ' + sm.notes.join(' · ') : ''}</div>`;
  }
  function mountPlan(box, plan) {
    const g = window.SeedPlan.svg(plan);
    box._plan = plan; box._hov = g.hov;
    box.querySelector('.pc').innerHTML = g.html;
    const svgEl = box.querySelector('svg');
    const vb0 = svgEl.getAttribute('viewBox').split(' ').map(Number);
    let vb = vb0.slice();
    const setVB = () => svgEl.setAttribute('viewBox', vb.map(v => v.toFixed(2)).join(' '));
    svgEl.addEventListener('wheel', e => {
      e.preventDefault();
      const r = svgEl.getBoundingClientRect(), k = e.deltaY > 0 ? 1.2 : 1 / 1.2;
      const s = Math.max(vb[2] / r.width, vb[3] / r.height), ox = (r.width - vb[2] / s) / 2, oy = (r.height - vb[3] / s) / 2;
      const px = vb[0] + (e.clientX - r.left - ox) * s, py = vb[1] + (e.clientY - r.top - oy) * s;
      const nw = Math.min(vb0[2] * 1.5, Math.max(2, vb[2] * k)), nh = nw * vb[3] / vb[2];
      vb = [px - (px - vb[0]) * nw / vb[2], py - (py - vb[1]) * nh / vb[3], nw, nh];
      setVB();
    }, { passive: false });
    let drag = null;
    svgEl.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, vb: vb.slice() }; svgEl.setPointerCapture(e.pointerId); });
    svgEl.addEventListener('pointermove', e => {
      if (!drag) return;
      const r = svgEl.getBoundingClientRect(), s = Math.max(vb[2] / r.width, vb[3] / r.height);
      vb[0] = drag.vb[0] - (e.clientX - drag.x) * s; vb[1] = drag.vb[1] - (e.clientY - drag.y) * s; setVB();
    });
    svgEl.addEventListener('pointerup', () => { drag = null; });
    svgEl.addEventListener('dblclick', e => { e.stopPropagation(); vb = vb0.slice(); setVB(); });
  }
  function planBox(plan, full) {
    const box = document.createElement('div');
    box.className = full ? 'planbox full' : 'planbox';
    box.innerHTML = `${planHead(plan)}<div class="pt">${full ? '<button class="pclose" title="Close">×</button>' : '<button class="pbig" title="Open large">⤢ enlarge</button>'}<span>hover anything for sizes & heights · scroll to zoom · drag to pan · double-click to reset</span></div><div class="pc"></div>`;
    mountPlan(box, plan);
    return box;
  }
  function planHover(e) {
    const box = e.target.closest && e.target.closest('.planbox');
    const el = box && e.target.closest('[data-h]');
    if (!el || !box._plan) { planTip.style.display = 'none'; return; }
    const h = box._hov[+el.getAttribute('data-h')];
    planTip.innerHTML = window.SeedPlan.describe(box._plan, h);
    planTip.style.display = 'block';
    const x = Math.min(e.clientX + 14, innerWidth - planTip.offsetWidth - 8), y = Math.min(e.clientY + 14, innerHeight - planTip.offsetHeight - 8);
    planTip.style.left = x + 'px'; planTip.style.top = y + 'px';
  }
  detailBody.addEventListener('mousemove', planHover);
  planFull.addEventListener('mousemove', planHover);
  detailBody.addEventListener('mouseleave', () => { planTip.style.display = 'none'; });
  detailBody.addEventListener('click', e => {
    const big = e.target.closest('.pbig');
    if (big) { const box = big.closest('.planbox'); planFull.innerHTML = ''; planFull.appendChild(planBox(box._plan, true)); planFull.style.display = 'flex'; return; }
    const back = e.target.closest('.pback');
    if (back && back._prev) { sel = pick = back._prev.pick; detailBody.innerHTML = back._prev.html; e.preventDefault(); return; }
    const pb = e.target.closest('.fl[data-pb]');
    if (pb && sel && (sel.k === 'farm' || sel.k === 'place')) {
      const prev = { pick: sel, html: detailBody.innerHTML }, b = sel.L.B[+pb.getAttribute('data-pb')];
      const owner = sel.k === 'farm' ? { f: sel.f } : { p: sel.p };
      sel = pick = Object.assign({ k: sel.k === 'farm' ? 'farmbld' : 'placebld', b }, owner);
      detailBody.innerHTML = `<div class="t">${b[5]}</div><div class="s"><a href="#" class="pback">← back to ${(owner.f || owner.p).name}</a> · ${b[4]} storey${b[4] > 1 ? 's' : ''} · ${Math.round(b[2] - b[0])} × ${Math.round(b[3] - b[1])} m</div>` + details();
      detailBody.querySelector('.pback')._prev = prev;
      e.preventDefault();
      return;
    }
    const row = e.target.closest('.fl[data-fi]');
    if (!row) return;
    const open = row.nextElementSibling && row.nextElementSibling.classList.contains('planbox');
    detailBody.querySelectorAll('.planbox').forEach(b => b.remove());
    detailBody.querySelectorAll('.fl.on').forEach(r => r.classList.remove('on'));
    planTip.style.display = 'none';
    if (open) return;
    row.classList.add('on');
    let box;
    try {
      if (!window.SeedPlan) throw new Error('the floor-plan module (plan.js) did not load – press Ctrl+Shift+R to reload the page');
      const plan = planFor(+row.getAttribute('data-fi'));
      if (!plan) throw new Error('no plan for this level');
      box = planBox(plan, false);
    } catch (err) {
      console.error(err);
      box = document.createElement('div'); box.className = 'planbox';
      box.innerHTML = `<div class="ph" style="color:#b03030">Could not draw this floor: ${String(err && err.message || err).replace(/</g, '&lt;')}</div>`;
    }
    row.after(box);
    // keep the clicked row and its plan in view inside the scrolling panel
    requestAnimationFrame(() => {
      const d0 = detailBox.getBoundingClientRect().top - detailBox.scrollTop;
      const top = row.getBoundingClientRect().top - d0, bottom = box.getBoundingClientRect().bottom - d0;
      const vis = detailBox.clientHeight;
      if (bottom > detailBox.scrollTop + vis || top < detailBox.scrollTop) detailBox.scrollTo({ top: Math.max(0, Math.min(top - 8, bottom - vis + 8)), behavior: 'smooth' });
    });
  });
  planFull.addEventListener('click', e => { if (e.target === planFull || e.target.closest('.pclose')) { planFull.style.display = 'none'; planTip.style.display = 'none'; } });
  window.addEventListener('keydown', e => { if (e.key === 'Escape') { planFull.style.display = 'none'; planTip.style.display = 'none'; } });
  window.__seedmapPlan = fi => { const row = detailBody.querySelector(`.fl[data-fi="${fi}"]`); if (row) row.click(); return !!row; };
  window.addEventListener('keydown', e => { if (e.key === 'Escape') detailBox.style.display = 'none'; });
  const TCOL = { HSR: '#c0392b', EX: '#d35400', IC: '#2c5fb8', RE: '#3c8d40' };
  const badge = s => `<i style="font-style:normal;color:#fff;background:${TCOL[s.type]};border-radius:4px;padding:0 5px;font-size:11px;font-weight:700">${s.num}</i>`;
  const hhmm = m => { m = ((Math.round(m) % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
  function departures(st) {
    const now = new Date(), nowM = now.getHours() * 60 + now.getMinutes(), rows = [];
    for (const id of st.services || []) {
      const s = world.services[id], i = s.stops.findIndex(x => x.st === st.id), total = s.stops[s.stops.length - 1].t;
      for (const dir of [1, -1]) {
        const last = dir > 0 ? i === s.stops.length - 1 : i === 0;
        if (last) continue;
        const tAt = dir > 0 ? s.stops[i].t : total - s.stops[i].t;
        const dest = dir > 0 ? s.to : s.from;
        const nextStops = (dir > 0 ? s.stops.slice(i + 1) : s.stops.slice(0, i).reverse()).map(x => world.stations[x.st].name.replace(' Central', ''));
        const start0 = s.first + s.offset + (dir > 0 ? 0 : 7);
        let n = Math.ceil((nowM - start0 - tAt) / s.headway); if (n < 0) n = 0;
        for (let q = 0; q < 2; q++) {
          const dep = start0 + (n + q) * s.headway + tAt;
          if (dep - tAt > s.last) break;
          const arr = dep + (dir > 0 ? total - s.stops[i].t : s.stops[i].t);
          rows.push({ dep, html: `<div class="r"><span><b style="color:#222">${hhmm(dep)}</b> ${badge(s)}</span><b>→ ${dest.replace(' Central', '')}<small style="display:block;color:#888;font-weight:400">${s.nonstop ? 'non-stop' : 'via ' + nextStops.slice(0, 3).join(', ')} · arr ${hhmm(arr)} · pl. ${1 + (hash(s.id + dir) % (st.kind === 'main' ? 8 : 2))}</small></b></div>` });
        }
      }
    }
    rows.sort((a, b) => a.dep - b.dep);
    const kind = { main: 'Main station', town: 'Town station', halt: 'Request stop (halt)' }[st.kind];
    const where = st.city ? st.city.name : st.place ? st.place.name + ' (village)' : '';
    return card(st.name, `${kind} · ${where}`, [row('Lines', st.lines.length), row('Services', [...new Set((st.services || []).map(i => world.services[i].type))].join(', ') || '–'),
      `<div class="dir"><div class="dh">Departures · ${hhmm(nowM)}</div>${rows.slice(0, 8).map(r => r.html).join('') || '<div class="r"><span>No more trains today</span></div>'}</div>`]);
  }
  const hash = n => { n = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b) >>> 0; return (n ^ (n >>> 13)) >>> 0; };
  function portCard(p) {
    const L = world.portLayout(p), X = L.X, kind = { container: 'Container & cargo port', ferry: 'Ferry & passenger port', harbour: 'Town harbour & marina' }[p.kind];
    const r = hash(p.seed);
    const rows = [row('Quay length', `${Math.round(p.w).toLocaleString()} m`), row('Ships at berth', Object.entries(X.ships.reduce((m, s) => (m[s[4]] = (m[s[4]] || 0) + 1, m), {})).map(([n, c]) => `${c} ${n}${c > 1 ? 's' : ''}`).join(', ') || `${X.boats.length} boats`)];
    if (p.kind === 'container') rows.push(row('Cranes', X.cranes.length + ' ship-to-shore cranes'), row('Throughput', `≈ ${(1 + p.city.pop / 2e6).toFixed(1)}M containers / year`), row('Cargo', 'containers, bulk grain, steel, cars'));
    if (p.ferries && p.ferries.length) rows.push(row('Ferries to', p.ferries.join(', ')));
    if (p.kind !== 'container') rows.push(row('Marina', `${X.pontoons.length} pontoons, ${X.boats.length} moorings`));
    rows.push(row('Facilities', p.kind === 'container' ? 'customs, bonded warehouses, truck gate' : p.kind === 'ferry' ? 'terminal, ticket office, car queues, customs' : 'fish market, harbour master, slipway'), row('Depth', `${8 + r % (p.kind === 'container' ? 10 : 5)} m alongside`));
    return card(p.name, kind + ' · ' + p.city.name, rows);
  }
  const w2 = rv => { const n = rv.w.length; return world.elev(rv.p[n * 2 - 2], rv.p[n * 2 - 1], 9) <= 0; };
  const crops = T => T > 0.55 ? 'cotton, millet, sorghum, dates' : T > 0.35 ? 'rice, maize, sugarcane, vegetables' : T > 0.15 ? 'wheat, maize, potatoes, sunflowers' : 'barley, oats, potatoes, rye';
  const fishCatch = T => T > 0.45 ? 'tuna, snapper, prawns, squid' : T > 0.2 ? 'sardines, sea bass, mackerel, octopus' : 'cod, herring, haddock, crab';
  const PLACE_KIND = { village: 'Village', rest: 'Motorway service area', beach: 'Public beach', resort: 'Seaside resort town', fishing: 'Fishing village & harbour',
    lighthouse: 'Lighthouse', visitor: 'Park visitor centre', lodge: 'Lodge', camp: 'Campsite', viewpoint: 'Viewpoint', hut: 'Mountain hut',
    hotel: 'Hotel', toll: 'Motorway toll plaza', lookout: 'Fire lookout' };
  function placeCard(wx, wy, z) {
    const q = [0, 0];
    // farm buildings
    if (z >= 12) {
      const FR = 3000;
      for (const f of world.farmsteads(Math.floor(wx / FR), Math.floor(wy / FR))) {
        const dx = wx - f.x, dy = wy - f.y, u = dx * f.ca + dy * f.sa, v = -dx * f.sa + dy * f.ca, L = world.farmLayout(f);
        for (const b of L.B) if (u >= b[0] && u <= b[2] && v >= b[1] && v <= b[3]) {
          hoverShape = [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]].map(([a, c]) => [f.x + a * f.ca - c * f.sa, f.y + a * f.sa + c * f.ca]);
          pick = { k: 'farmbld', f, b };
          return card(b[5], f.name, [row('Address', ruralAddr(f.x, f.y, f.name, world.farmTrack(f) ? 'farm track off the main road' : 'by field path')), row('Floors', b[4]), row('Footprint', `${b[2] - b[0]} × ${b[3] - b[1]} m`), row('Farm type', f.kind === 'crop' ? 'arable (' + crops(f.T) + ')' : f.kind)]);
        }
        const y = L.yard;
        if (u >= y[0] && u <= y[2] && v >= y[1] && v <= y[3]) {
          pick = { k: 'farm', f, L };
          const extra = { crop: 'grain silos, machine shed, tractors', dairy: '≈ ' + (60 + (f.seed % 140)) + ' cows, milking parlour', poultry: '≈ ' + (8 + f.seed % 30) + ',000 chickens',
            greenhouse: 'tomatoes, peppers, cucumbers', orchard: ['apples', 'citrus', 'olives', 'mangoes', 'pears'][f.seed % 5] + ' trees', pigs: '≈ ' + (200 + f.seed % 600) + ' pigs',
            sheep: '≈ ' + (150 + f.seed % 500) + ' sheep, sheepfold, shearing shed', mushroom: 'climate-controlled growing houses (oyster & button mushrooms)',
            fishfarm: 'hatchery and 4 ponds (trout / carp / tilapia), fed by the nearby river', processing: 'grain drying, milling, cold storage – serves the farms around' }[f.kind];
          return card(f.name, 'Farmstead', [row('Address', ruralAddr(f.x, f.y, f.name, world.farmTrack(f) ? 'farm track off the main road' : 'by field path')), row('Farm type', f.kind), row('Has', extra), row('Fields', '≈ ' + (120 + f.seed % 180) + ' ha around the yard'), row('Access', world.farmTrack(f) ? 'farm track to the main road' : 'field paths')]);
        }
      }
    }
    for (const p of world.placesInRect(wx, wy, wx, wy)) {
      if (!PLACE_KIND[p.type]) continue;
      const L = world.placeLayout(p);
      world.toPlace(p, wx, wy, q);
      const e = L.ext;
      if (q[0] < e[0] || q[0] > e[2] || q[1] < e[1] || q[1] > e[3]) continue;
      if (z >= 12) for (const b of L.B) if (q[0] >= b[0] && q[0] <= b[2] && q[1] >= b[1] && q[1] <= b[3]) {
        hoverShape = [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]].map(([a, c]) => [p.x + a * p.ca - c * p.sa, p.y + a * p.sa + c * p.ca]);
        pick = { k: 'placebld', p, b };
        return card(b[5], `${PLACE_KIND[p.type]} · ${p.name}`, [row('Address', ruralAddr(p.x, p.y, p.name, p.type === 'village' || p.type === 'rest' ? 'on the main road' : 'by the lane')), row('Floors', b[4]), row('Height', Math.round([...Array(b[4])].reduce((h, _, q) => h + world.placeStoreyH(b[5], q, b[4]), 1)) + ' m'), row('Footprint', `${Math.round(b[2] - b[0])} × ${Math.round(b[3] - b[1])} m`),
          row('Entrance', p.type === 'village' || p.type === 'rest' ? 'from the main road' : 'from the lane')]);
      }
      hoverShape = [[e[0], e[1]], [e[2], e[1]], [e[2], e[3]], [e[0], e[3]]].map(([a, c]) => [p.x + a * p.ca - c * p.sa, p.y + a * p.sa + c * p.ca]);
      const rd = p.road !== undefined ? world.roads[p.road] : null, B = L.B, X = L.X;
      const names = t => B.filter(b => b[6] === t).map(b => b[5]);
      pick = { k: 'place', p, L };
      switch (p.type) {
        case 'hotel': {
          const desc = { forest: 'Forest retreat – walking trails, lake, sauna', mountain: 'Mountain hotel – spa, ski & hiking base', roadside: 'Roadside motel – parking at your door, 24 h diner', country: 'Country house hotel – restaurant, gardens, events' }[p.kind];
          const ar = world.roads.find(q => q.access === p.name);
          return card(p.name, `${'★'.repeat(p.stars)} hotel for tourists`, [row('Type', desc), row('Rooms', p.rooms), row('Buildings', B.map(b => b[5]).join(', ')),
            row('Getting there', ar ? `${(ar.len / 1000).toFixed(1)} km ${ar.cls === 3 ? 'gravel track' : 'access road'} from ${ar.a.name}` : 'beside the road'),
            row('Price', `≈ ${(p.stars * 35 + p.seed % 40)} per night`)]);
        }
        case 'toll': return card(p.name, 'Motorway toll plaza', [row('Booths', '8 lanes (4 each way), 2 electronic-tag lanes'), row('Toll', `${(2 + hash(p.id) % 6).toFixed(2)} for cars, ×3 for lorries`), row('Buildings', B.map(b => b[5]).join(', ')), row('Motorway', rd ? rd.ref : '–')]);
        case 'lookout': return card(p.name, 'Fire lookout tower', [row('Height', '≈ 20 m, 6 levels'), row('Manned', 'dry season, by forest rangers'), row('Watches over', world.places[p.parent] ? world.places[p.parent].name : 'the forest'), row('Access', 'unpaved forest track')]);
        case 'village': {
          const houses = B.filter(b => b[5] === 'House').length;
          return card(p.name, 'Village', [row('Population', '≈ ' + (houses * 4 + 10)), row('Houses', houses), row('Services', [...names('c'), ...names('s')].join(', ')),
            row('On road', rd ? `${rd.ref} (${rd.a.name} – ${rd.b.name})` : '–'), row('Around it', 'farmland, pastures and farmsteads')]);
        }
        case 'rest': return card(p.name, 'Motorway service area', [row('Facilities', B.map(b => b[5]).join(', ') + ', parking'), row('Open', '24 hours'), row('Motorway', rd ? rd.ref : '–')]);
        case 'beach': case 'resort': return card(p.name, PLACE_KIND[p.type], [
          row('Beach', `${Math.round(e[2] - e[0])} m of sand, public access`), row('Facilities', `${X.umbrellas.length} sun umbrellas, ${names('c').filter(n => n.startsWith('Lifeguard')).length} lifeguard towers, cafés, toilets & showers, parking`),
          ...(p.type === 'resort' ? [row('Hotels', names('t').filter(n => n.startsWith('Hotel')).length + ' hotels, holiday apartments, restaurants')] : []),
          row('Water', `${Math.round(12 + p.temp * 18)} °C in summer`), row('Best for', p.temp > 0.4 ? 'swimming, snorkelling, sunbathing' : 'walks, surfing, sea air')]);
        case 'fishing': return card(p.name, 'Fishing village & harbour', [row('Population', '≈ ' + (names('h').length * 5 + 20)), row('Boats', X.boats.length + ' fishing boats'),
          row('Catch', fishCatch(p.temp)), row('Harbour', 'pier, fish market & auction, ice plant, boat repairs'), ...(p.farm ? [row('Fish farm', `${X.cages.length} sea cages offshore`)] : []), row('Visitors', 'seafood restaurant, boat trips')]);
        case 'lighthouse': return card(p.name, 'Lighthouse', [row('Built', p.built), row('Height', (18 + p.seed % 30) + ' m'), row('Light', `visible ${(15 + p.seed % 15)} nautical miles`), row('Visitors', 'tower open in summer')]);
        default: {
          const par = p.parent !== undefined ? world.places[p.parent] : null;
          const info = { visitor: [['Open', '8:00–18:00'], ['Has', 'exhibition, ranger station, guided tours, parking']], lodge: [['Rooms', (8 + p.seed % 20) + ' cabins & rooms'], ['Offers', 'guided walks, wildlife tours, restaurant']],
            camp: [['Pitches', X.tents.length + ' tent pitches'], ['Has', 'toilets, showers, fire pits']], viewpoint: [['Elevation', (p.h || Math.round(world.elev(p.x, p.y, 12) * 5200)).toLocaleString() + ' m'], ['View', 'panorama over the valleys']],
            hut: [['Elevation', (p.h || 0).toLocaleString() + ' m'], ['Beds', (12 + p.seed % 40) + ' bunks, open in summer'], ['Access', 'hiking trail only']] }[p.type];
          return card(p.name, PLACE_KIND[p.type] + (par ? ' · ' + par.name : ''), info.map(([a, b]) => row(a, b)));
        }
      }
    }
    return null;
  }
  window.__seedmapDetail = (mx, my) => { openDetail(mx, my); return detailBody.innerHTML; };
  let lastMove = null;
  canvas.addEventListener('pointermove', e => {
    if (pointers.size) { tip.style.display = 'none'; return; }
    lastMove = e;
    const html = inspect(e.offsetX, e.offsetY);
    invalidate();
    if (!html) { tip.style.display = 'none'; return; }
    tip.innerHTML = html;
    tip.style.display = 'block';
    const tw = tip.offsetWidth, th = tip.offsetHeight;
    tip.style.left = (e.clientX + 16 + tw > cw ? e.clientX - tw - 12 : e.clientX + 16) + 'px';
    tip.style.top = Math.min(ch - th - 8, e.clientY + 14) + 'px';
  });
  canvas.addEventListener('pointerleave', () => { tip.style.display = 'none'; hovered = null; hoverShape = null; invalidate(); });
  canvas.addEventListener('wheel', () => { tip.style.display = 'none'; hoverShape = null; hovered = null; });

  function drawScale(mpp) {
    const maxPx = 110, maxM = maxPx * mpp;
    const p = Math.pow(10, Math.floor(Math.log10(maxM)));
    const nice = [5, 2, 1].map(f => f * p).find(v => v <= maxM);
    const px = nice / mpp;
    const label = nice >= 1000 ? `${nice / 1000} km` : `${nice} m`;
    const x = cw - px - 18, y = ch - 22;
    ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fillRect(x - 6, y - 16, px + 12, 24);
    ctx.strokeStyle = '#444'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(x, y - 4); ctx.lineTo(x, y + 2); ctx.lineTo(x + px, y + 2); ctx.lineTo(x + px, y - 4); ctx.stroke();
    ctx.fillStyle = '#333'; ctx.font = '500 11px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(label, x + px / 2, y - 4);
  }

  // ------------------------------------------------------------ HUD / UI
  const hud = document.getElementById('hud'), lodEl = document.getElementById('lod');
  LODS.forEach((l, i) => {
    const b = document.createElement('button');
    b.textContent = l.name; b.title = `Zoom to ${l.name.toLowerCase()} level`;
    b.onclick = () => {
      if (i >= 3 && !nearestCity(view.x, view.y, 3)) {   // pick a city to look at
        const c = nearestCity(view.x, view.y, 1e9);
        flyTo(c.x, c.y, l.z);
      } else flyTo(view.x, view.y, l.z);
    };
    lodEl.appendChild(b);
  });
  function nearestCity(x, y, within) {
    let best = null, bd = 1e30;
    const r = within > 1e8 ? W : 40000;
    for (const c of world.citiesInRect(x - r, y - r, x + r, y + r)) {
      const d = Math.hypot(c.x - x, c.y - y);
      if (d < bd && d < c.R * within) { bd = d; best = c; }
    }
    if (!best && within > 1e8) for (const c of world.cities) { const d = Math.hypot(c.x - x, c.y - y); if (d < bd) { bd = d; best = c; } }
    return best;
  }
  let lastHud = '', hashTimer = 0;
  function updateHud() {
    const li = lodIndex(view.z);
    [...lodEl.children].forEach((b, i) => b.classList.toggle('on', i === li));
    let where = '';
    if (world.elev(view.x, view.y, 12) > 0) {
      const c = nearestCity(view.x, view.y, 1.3);
      const country = world.countries[world.countryAt(view.x, view.y)];
      where = (c ? c.name + ', ' : '') + country.name;
    } else where = 'Open sea';
    const mpp = mppAt(view.z);
    const s = `<b>${LODS[li].name}</b> · zoom ${view.z.toFixed(1)} · ${mpp >= 1000 ? (mpp / 1000).toFixed(1) + ' km' : mpp.toFixed(mpp < 10 ? 2 : 0) + ' m'}/px · ${where}` +
      (queued ? ` · <span class="busy">rendering ${queued}</span>` : '');
    if (s !== lastHud) { hud.innerHTML = s; lastHud = s; }
    clearTimeout(hashTimer);
    hashTimer = setTimeout(() => {
      history.replaceState(null, '', `#seed=${encodeURIComponent(world.seedStr)}&z=${view.z.toFixed(2)}&x=${Math.round(view.x)}&y=${Math.round(view.y)}`);
    }, 300);
  }

  function randomCity() {
    const big = world.cities.filter(c => c.pop > 15000);
    const c = big[Math.floor(Math.random() * big.length)] || world.cities[0];
    flyTo(c.x, c.y, cityZoom(c) + 2);
  }

  const seedEl = document.getElementById('seed');
  document.getElementById('go').onclick = () => setSeed(seedEl.value);
  seedEl.addEventListener('keydown', e => { if (e.key === 'Enter') setSeed(seedEl.value); });
  const WORDS = ['amber', 'basalt', 'cobalt', 'delta', 'ember', 'fjord', 'granite', 'harbor', 'iris', 'juniper', 'kestrel', 'lumen', 'meridian', 'nimbus', 'orchid', 'pioneer', 'quartz', 'riviera', 'saffron', 'tundra', 'umber', 'vesper', 'willow', 'zephyr'];
  document.getElementById('dice').onclick = () => setSeed(WORDS[Math.floor(Math.random() * WORDS.length)] + '-' + Math.floor(Math.random() * 1000));
  document.getElementById('randCity').onclick = randomCity;

  // ------------------------------------------------------------ Bureau of Statistics
  const statsCache = new Map();
  let statsWorker = null;
  const OLD_FAC = {
    cityhall: ['City hall', 'Government'], police: ['Police station', 'Public safety'], fire: ['Fire station', 'Public safety'], 'site:military': ['Army base', 'Public safety'],
    school: ['School', 'Education'], hospital: ['Hospital', 'Health'], market: ['Marketplace', 'Commerce'], worship: ['Place of worship', 'Religion & memorial'],
    cemetery: ['Cemetery', 'Religion & memorial'], park: ['Park', 'Sport & leisure'], plaza: ['Public square', 'Sport & leisure'], stadium: ['Stadium', 'Sport & leisure'],
    parking: ['Car park', 'Transport'], trainstation: ['Railway station building', 'Transport'], busstation: ['Bus terminal', 'Transport'],
    'site:airport': ['International airport', 'Transport'], 'site:airfield': ['Regional airport', 'Transport'], 'site:power': ['Power plant', 'Utilities'], 'site:solar': ['Solar farm', 'Utilities'],
    'site:wind': ['Wind farm', 'Utilities'], 'site:nuclear': ['Nuclear power station', 'Utilities'], 'site:hydro': ['Hydro-electric dam', 'Utilities'],
    industrial: ['Industrial block', 'Commerce'], downtown: ['Downtown office block', 'Commerce'], res: ['Apartment-block city block', 'Housing'], suburb: ['Suburban house block', 'Housing'], vacant: ['Vacant lot', 'Housing'],
  };
  const GROUPS = ['Government', 'Public safety', 'Education', 'Health', 'Culture', 'Commerce', 'Services', 'Media', 'Transport', 'Industry', 'Sport & leisure', 'Religion & memorial', 'Utilities', 'Housing'];
  const nf = v => Math.round(v).toLocaleString();
  const plural = l => /us$/.test(l) ? l + 'es' : /s$/.test(l) ? l : /[^aeiou]y$/.test(l) ? l.slice(0, -1) + 'ies' : l + 's';
  const km = m => nf(m / 1000) + ' km';
  const km2 = a => nf(a / 1e6) + ' km²';
  function openStats() {
    const box = document.getElementById('stats'), body = document.getElementById('statsBody');
    box.style.display = 'block';
    const seed = world.seedStr;
    if (statsCache.has(seed)) { body.innerHTML = statsHTML(statsCache.get(seed)); return; }
    body.innerHTML = `<h2>📊 Bureau of Statistics</h2><div class="note">Census of seed “${seed}” in progress — counting every city, building, road and farm…</div><div class="prog"><i id="sprog"></i></div><div class="note" id="smsg"></div>`;
    if (statsWorker) statsWorker.terminate();
    statsWorker = new Worker('stats-worker.js');
    statsWorker.onmessage = e => {
      const m = e.data;
      if (m.type === 'progress') { const p = document.getElementById('sprog'), t = document.getElementById('smsg'); if (p) p.style.width = Math.round(m.p * 100) + '%'; if (t) t.textContent = m.msg; return; }
      statsCache.set(m.stats.seed, m.stats); statsWorker.terminate(); statsWorker = null;
      if (world.seedStr === m.stats.seed && box.style.display === 'block') body.innerHTML = statsHTML(m.stats);
    };
    statsWorker.onerror = err => { body.innerHTML += `<div class="note">Census failed: ${err.message}</div>`; };
    statsWorker.postMessage({ seed });
  }
  function statsHTML(S) {
    const kv = (k, v) => `<div class="kv"><span>${k}</span><b>${v}</b></div>`;
    const tile = (v, k) => `<div class="tile"><b>${v}</b><span>${k}</span></div>`;
    const B = S.buildings, T = S.transport, C = S.countryside, P = S.pop;
    // facilities grouped
    const groups = {};
    for (const [t, v] of Object.entries(S.facilities)) {
      const meta = S.FACLABEL[t] || OLD_FAC[t];
      if (!meta) continue;
      const n = v.exact + v.est;
      if (!n) continue;
      (groups[meta[1]] = groups[meta[1]] || []).push([meta[0], n, v.est > 0]);
    }
    groups.Transport = (groups.Transport || []).concat([['Sea port', Object.values(T.ports).reduce((a, b) => a + b, 0), false], ['Ferry route', T.ferries, false]]);
    const facHTML = GROUPS.filter(g => groups[g]).map(g => `<div class="grp"><h4>${g}</h4>${groups[g].sort((a, b) => b[1] - a[1]).map(([l, n, e]) => kv(n === 1 ? l : plural(l), (e ? '≈ ' : '') + nf(n))).join('')}</div>`).join('');
    const bmax = Math.max(...S.land.biomes.map(b => b[1]));
    const roadN = ['Motorways', 'Regional roads', 'Local roads', 'Unpaved tracks', 'Hiking trails'];
    const placeN = { village: 'Villages', fishing: 'Fishing villages', beach: 'Public beaches', resort: 'Seaside resorts', lighthouse: 'Lighthouses', grounds: 'Fishing grounds',
      reserve: 'Nature reserves & parks', visitor: 'Visitor centres', lodge: 'Safari lodges', camp: 'Campsites', viewpoint: 'Viewpoints', hut: 'Mountain huts', pass: 'Mountain passes', rest: 'Motorway rest areas',
      toll: 'Motorway toll plazas', lookout: 'Fire lookout towers', hotel: 'Country & roadside hotels' };
    const farmN = { crop: 'Arable farms', dairy: 'Dairy farms', poultry: 'Poultry farms', greenhouse: 'Greenhouse nurseries', orchard: 'Orchards', pigs: 'Pig farms',
      sheep: 'Sheep farms', mushroom: 'Mushroom farms', fishfarm: 'Fish farms (aquaculture)', processing: 'Agricultural processing plants' };
    return `<h2>📊 Bureau of Statistics</h2><div class="note">Official census of the world generated from seed “${S.seed}”. Values marked ≈ are estimated from a sample of city blocks; all others are exact counts.</div>
    <div class="tiles">${tile(nf(P.total), 'people')}${tile(nf(P.cityCount), 'cities & towns')}${tile(nf(P.villageCount), 'villages')}${tile(S.countries.length, 'countries')}
      ${tile('≈ ' + nf(B.total), 'buildings')}${tile('≈ ' + nf(B.houses + B.apartments), 'homes (buildings)')}${tile(km2(S.land.farmland), 'farmland')}${tile(km(T.railKm), 'of railway')}</div>
    <h3>People & housing</h3><div class="cols">
      <div class="grp"><h4>Population</h4>${kv('Total', nf(P.total))}${kv('In cities & towns', nf(P.urban) + ' (' + (P.urban / P.total * 100).toFixed(1) + '%)')}${kv('In villages', nf(P.villages))}
        ${kv('Average city size', nf(P.urban / P.cityCount))}</div>
      <div class="grp"><h4>Housing stock</h4>${kv('Family houses', '≈ ' + nf(B.houses))}${kv('Apartment blocks', '≈ ' + nf(B.apartments))}${kv('Residential floor area', '≈ ' + km2(B.homesFA))}
        ${kv('Living space per person', '≈ ' + B.m2pp.toFixed(0) + ' m²')}${kv('Mixed-use (shops below homes/offices)', '≈ ' + nf(B.mixed))}${kv('Average floors per building', (B.floors / B.total).toFixed(1))}</div>
      <div class="grp"><h4>Settlements by size</h4>${Object.entries(S.cities).map(([k, v]) => kv(k, nf(v))).join('')}${kv('Villages', nf(P.villageCount))}</div></div>
    <h3>Largest cities</h3><table><tr><th>#</th><th>City</th><th>Country</th><th>Population</th></tr>${S.top.map((c, i) => `<tr><td>${i + 1}</td><td>${c.name}${c.capital ? ' ★' : ''}</td><td>${c.country}</td><td>${nf(c.pop)}</td></tr>`).join('')}</table>
    <h3>Facilities & services</h3><div class="cols">${facHTML}</div>
    <h3>Transport</h3><div class="cols">
      <div class="grp"><h4>Roads</h4>${roadN.map((n, k) => kv(n, `${nf(T.roads[k])} · ${km(T.roadKm[k])}`)).join('')}${kv('Back roads (road-to-road links)', nf(T.backRoads || 0))}${kv('Lonely long-distance roads', nf(T.lonelyRoads || 0))}${kv('Hotel access roads', nf(T.hotelRoads || 0))}${kv('Road tunnels', nf(T.roadTunnels))}${kv('Mountain passes', nf(T.passes))}</div>
      <div class="grp"><h4>Railways</h4>${kv('Lines', nf(T.railLines))}${kv('Network length', km(T.railKm))}${kv('High-speed', km(T.hsKm))}${kv('Rail tunnels', nf(T.railTunnels))}
        ${kv('Central stations', nf(T.stations.main))}${kv('Town stations', nf(T.stations.town))}${kv('Village halts', nf(T.stations.halt))}</div>
      <div class="grp"><h4>Train services</h4>${kv('Regional (all stops)', nf(T.services.RE || 0))}${kv('InterCity (major stops)', nf(T.services.IC || 0))}${kv('Express (non-stop)', nf(T.services.EX || 0))}${kv('High-speed (non-stop)', nf(T.services.HSR || 0))}</div>
      <div class="grp"><h4>Air & sea</h4>${kv('International airports', nf(T.airports))}${kv('Regional airports', nf(T.airfields))}${kv('Container ports', nf(T.ports.container || 0))}${kv('Ferry terminals', nf(T.ports.ferry || 0))}${kv('Town harbours', nf(T.ports.harbour || 0))}${kv('Ferry routes', nf(T.ferries))}</div></div>
    <h3>Land & countryside</h3><div class="cols">
      <div class="grp"><h4>Land use</h4>${kv('Land', km2(S.land.land))}${kv('Sea & lakes', km2(S.land.water))}${S.land.biomes.map(([n, a]) => `<div class="kv"><span><i class="bar" style="width:${Math.max(2, a / bmax * 60)}px"></i>${n}</span><b>${km2(a)}</b></div>`).join('')}
        ${kv('Farmland per person', S.people.farmPerPerson.toFixed(2) + ' ha')}</div>
      <div class="grp"><h4>Farms</h4>${kv('Farmsteads', '≈ ' + nf(C.farmsteads))}${Object.entries(C.farmKinds).sort((a, b) => b[1] - a[1]).map(([k, v]) => kv(farmN[k] || k, '≈ ' + nf(v))).join('')}
        ${kv('Average farm size', '≈ ' + nf(S.land.farmland / 1e4 / Math.max(1, C.farmsteads + P.villageCount * 8)) + ' ha')}</div>
      <div class="grp"><h4>Countryside & coast</h4>${Object.entries(C.places).filter(([k]) => placeN[k]).map(([k, v]) => kv(placeN[k], nf(v))).join('')}${kv('Rivers', nf(C.rivers))}${kv('Named peaks', nf(C.peaks))}${kv('Army bases', nf(C.sites.military))}</div></div>
    <h3>Homes & industry by type</h3><div class="cols">${Object.entries(B.kinds || {}).sort((a, b) => b[1] - a[1]).map(([u, n]) => kv(u, '≈ ' + nf(n))).join('')}</div>
    <h3>Buildings by use</h3><div class="cols">${B.uses.map(([u, n]) => kv(u, '≈ ' + nf(n))).join('')}</div>
    <h3>Countries</h3><table><tr><th>Country</th><th>Capital</th><th>Cities</th><th>Urban population</th><th>Land area</th></tr>${S.countries.map(c => `<tr><td>${c.name}</td><td>${c.capital}</td><td>${c.cities}</td><td>${nf(c.pop)}</td><td>${km2(c.area)}</td></tr>`).join('')}</table>
    <div class="note" style="margin-top:14px">Housing model: residents of each home = its residential floor area ÷ the city's living space per person; farmland: ≈0.45 ha per person in towns (less per head in big cities), ≈6 ha per village household.</div>`;
  }
  document.getElementById('statsBtn').onclick = openStats;
  document.getElementById('statsClose').onclick = () => { document.getElementById('stats').style.display = 'none'; };
  document.getElementById('stats').onclick = e => { if (e.target.id === 'stats') e.target.style.display = 'none'; };

  document.getElementById('home').onclick = () => flyTo(W / 2, W / 2, clamp(Math.log2(Math.min(cw, ch) * 0.98 / 256), MINZ, 6));
  document.getElementById('zin').onclick = () => zoomBy(1);
  document.getElementById('zout').onclick = () => zoomBy(-1);

  const search = document.getElementById('search'), results = document.getElementById('results');
  search.addEventListener('input', () => {
    const q = search.value.trim().toLowerCase();
    results.innerHTML = '';
    if (!q) return;
    const hits = world.cities.filter(c => c.name.toLowerCase().includes(q))
      .sort((a, b) => (b.name.toLowerCase().startsWith(q) - a.name.toLowerCase().startsWith(q)) || b.pop - a.pop).slice(0, 8);
    for (const c of hits) {
      const li = document.createElement('li');
      li.innerHTML = `<span>${c.capital ? '★ ' : ''}${c.name}</span><small>${world.countries[c.country].name} · ${c.pop.toLocaleString()}</small>`;
      li.onclick = () => { flyTo(c.x, c.y, cityZoom(c)); results.innerHTML = ''; search.value = c.name; search.blur(); };
      results.appendChild(li);
    }
  });
  search.addEventListener('keydown', e => { if (e.key === 'Enter' && results.firstChild) results.firstChild.click(); });

  // ------------------------------------------------------------ directions
  let route = null, dMode = 'car';
  const dFrom = document.getElementById('dFrom'), dTo = document.getElementById('dTo'), dOut = document.getElementById('dOut'), dList = document.getElementById('dCities');
  let cityByLabel = new Map();
  const cityLabel = c => c._dl || c.name;
  window.buildDirections = () => {
    // unique, readable labels: "Name, Country" (and the size when two towns share a name in one country)
    const seen = new Map();
    for (const c of world.cities) { const k = c.name + ', ' + world.countries[c.country].name; seen.set(k, (seen.get(k) || 0) + 1); }
    cityByLabel = new Map();
    const opts = [];
    for (const c of world.cities.slice().sort((a, b) => b.pop - a.pop)) {
      let k = c.name + ', ' + world.countries[c.country].name;
      if (seen.get(k) > 1) k += ` (${c.pop >= 1e6 ? (c.pop / 1e6).toFixed(1) + 'M' : Math.round(c.pop / 1000) + 'k'})`;
      while (cityByLabel.has(k)) k += '·';
      c._dl = k; cityByLabel.set(k, c); opts.push(`<option value="${k}">`);
    }
    dList.innerHTML = opts.join('');
  };
  const findCity = v => {
    v = v.trim(); if (!v) return null;
    if (cityByLabel.has(v)) return cityByLabel.get(v);
    const lo = v.toLowerCase().split(',')[0].trim();
    return world.cities.filter(c => c.name.toLowerCase() === lo).sort((a, b) => b.pop - a.pop)[0]
      || world.cities.filter(c => c.name.toLowerCase().startsWith(lo)).sort((a, b) => b.pop - a.pop)[0] || null;
  };
  const fmtT = m => { m = Math.max(1, Math.round(m)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ' ' + (m % 60) + ' min' : ''}`; };
  const fmtD = L => L < 10000 ? (L / 1000).toFixed(1) + ' km' : Math.round(L / 1000).toLocaleString() + ' km';
  const CLS_N = ['motorway', 'main road', 'local road', 'track'];
  function fitPoly(P) {
    let x0 = 1e30, y0 = 1e30, x1 = -1e30, y1 = -1e30;
    for (let k = 0; k < P.length; k += 2) { x0 = Math.min(x0, P[k]); x1 = Math.max(x1, P[k]); y0 = Math.min(y0, P[k + 1]); y1 = Math.max(y1, P[k + 1]); }
    // fit into the part of the screen the side panel does not cover
    const pr = document.getElementById('panel').getBoundingClientRect(), dt = document.getElementById('detail');
    const padL = cw > 700 ? pr.right + 12 : 0, padR = cw > 900 && dt && getComputedStyle(dt).display !== 'none' ? cw - dt.getBoundingClientRect().left + 12 : 0, availW = Math.max(200, cw - padL - padR);
    const z = clamp(Math.log2(W / (256 * Math.max((x1 - x0) / (availW * 0.85), (y1 - y0) / (ch * 0.8), 2))), MINZ, 15), mpp = mppAt(z);
    flyTo((x0 + x1) / 2 - (padL - padR) / 2 * mpp, (y0 + y1) / 2, z);
  }
  function showRoute() {
    const a = findCity(dFrom.value), b = findCity(dTo.value);
    if (!a || !b) { dOut.innerHTML = `<div class="dnote">Pick a ${!a ? 'start' : 'destination'} from the list.</div>`; return; }
    if (a === b) { dOut.innerHTML = '<div class="dnote">Start and destination are the same town.</div>'; return; }
    dFrom.value = cityLabel(a); dTo.value = cityLabel(b);
    const t0 = performance.now(), r = world.route(a, b, dMode), ms = Math.round(performance.now() - t0);
    if (!r) {
      route = null; invalidate();
      dOut.innerHTML = `<div class="dnote">No ${dMode === 'car' ? 'road or ferry' : 'rail'} connection between ${a.name} and ${b.name}${dMode === 'train' && (!a.rail || !b.rail) ? ` – ${!a.rail ? a.name : b.name} has no railway station` : ''}.</div>`;
      return;
    }
    route = r;
    const via = [...new Set(r.legs.filter(l => l.kind === 'road' && l.cls <= 1 && l.len > 15000).map(l => l.name))].slice(0, 4);
    const straight = Math.hypot(a.x - b.x, a.y - b.y);
    const icon = l => l.kind === 'ferry' ? '⛴' : l.kind === 'rail' ? '🚆' : l.kind === 'town' ? '🏙' : l.cls === 0 ? '🛣' : l.hairpins ? '⛰' : '➜';
    const rows = r.legs.map((l, i) => {
      const extra = [fmtD(l.len), fmtT(l.time)];
      if (l.kind === 'road') { extra.unshift(CLS_N[l.cls]); if (l.tunnels) extra.push(`${l.tunnels} tunnel${l.tunnels > 1 ? 's' : ''}`); if (l.hairpins) extra.push(`mountain road, ${l.hairpins} hairpins`); }
      if (l.kind === 'rail') { extra.unshift(l.lines.every(q => q.hs) ? 'high-speed' : l.hs ? 'partly high-speed' : 'regional train'); if (l.via && l.via.length) extra.push(`calls at ${l.via.slice(0, 4).join(', ')}${l.via.length > 4 ? ` +${l.via.length - 4}` : ''}`); }
      if (l.kind === 'ferry') extra.push('incl. boarding');
      const what = l.kind === 'road' ? `${i ? 'Continue on' : 'Take'} <b>${l.name}</b> to ${l.to.name}`
        : l.kind === 'ferry' ? `Ferry from ${l.from.name} to <b>${l.to.name}</b>`
        : l.kind === 'rail' ? `${i ? 'Change for the' : 'Take the'} train ${l.from.name} → <b>${l.to.name}</b>` : `Drive across <b>${l.name.replace('through ', '')}</b>`;
      return `<div class="dst" data-leg="${i}"><i>${icon(l)}</i><div>${what}<small>${extra.join(' · ')}</small></div></div>`;
    }).join('');
    dOut.innerHTML = `<div class="dsum">${dMode === 'car' ? '🚗' : '🚆'} ${fmtD(r.len)} · ${fmtT(r.time)}</div>`
      + `<div class="dvia">${via.length ? 'via ' + via.join(', ') + ' · ' : ''}${(r.len / straight).toFixed(2)}× the straight line · ${r.legs.length} step${r.legs.length > 1 ? 's' : ''} · found in ${ms} ms</div>`
      + rows + `<div class="dst" data-leg="end"><i>🏁</i><div>Arrive in <b>${b.name}</b></div></div><div class="dclear">✕ clear route</div>`;
    fitPoly(r.legs.flatMap(l => l.poly));
    invalidate();
  }
  window.clearRoute = () => { route = null; dOut.innerHTML = ''; invalidate(); };
  dOut.addEventListener('click', e => {
    if (e.target.closest('.dclear')) return window.clearRoute();
    const st = e.target.closest('.dst'); if (!st || !route) return;
    if (st.dataset.leg === 'end') flyTo(route.to.x, route.to.y, cityZoom(route.to)); else fitPoly(route.legs[+st.dataset.leg].poly);
  });
  document.getElementById('dGo').onclick = showRoute;
  for (const el of [dFrom, dTo]) el.addEventListener('keydown', e => { if (e.key === 'Enter') showRoute(); });
  document.getElementById('dSwap').onclick = () => { [dFrom.value, dTo.value] = [dTo.value, dFrom.value]; if (route) showRoute(); };
  for (const b of document.querySelectorAll('.dm')) b.onclick = () => { dMode = b.dataset.m; document.querySelectorAll('.dm').forEach(x => x.classList.toggle('on', x === b)); if (dFrom.value && dTo.value) showRoute(); };
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-dfrom],[data-dto]'); if (!b) return;
    const c = world.cities.find(q => q.id === +(b.dataset.dfrom || b.dataset.dto)); if (!c) return;
    (b.dataset.dfrom ? dFrom : dTo).value = cityLabel(c);
    document.getElementById('dirs').open = true;
    if (dFrom.value && dTo.value) showRoute(); else (b.dataset.dfrom ? dTo : dFrom).focus();
  });
  function drawRoute(S) {
    if (!route) return;
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    for (const pass of [0, 1]) for (const l of route.legs) {
      ctx.beginPath();
      let lx = -1e9, ly = -1e9;
      for (let k = 0; k < l.poly.length; k += 2) {
        const [x, y] = S(l.poly[k], l.poly[k + 1]);
        if (k && k < l.poly.length - 2 && Math.abs(x - lx) + Math.abs(y - ly) < 1.5) continue;   // skip sub-pixel steps
        if (k) ctx.lineTo(x, y); else ctx.moveTo(x, y);
        lx = x; ly = y;
      }
      if (pass === 0) { ctx.setLineDash([]); ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 9; }
      else { ctx.setLineDash(l.kind === 'ferry' ? [9, 7] : []); ctx.strokeStyle = l.kind === 'ferry' ? '#1e88e5' : l.kind === 'rail' ? '#7a3fc0' : '#3d5afe'; ctx.lineWidth = 5; }
      ctx.stroke();
    }
    ctx.setLineDash([]);
    for (const [c, col, t] of [[route.from, '#2e9d4f', 'A'], [route.to, '#d93b3b', 'B']]) {
      const [x, y] = S(c.x, c.y);
      ctx.beginPath(); ctx.arc(x, y, 10, 0, Math.PI * 2); ctx.fillStyle = col; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = '#fff'; ctx.stroke();
      ctx.font = '700 11px system-ui, sans-serif'; ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(t, x, y + 0.5);
    }
  }

  // ------------------------------------------------------------ boot
  resize();
  const h = new URLSearchParams(location.hash.slice(1));
  setSeed(h.get('seed') || 'atlas', h.has('z'));
  if (h.has('z')) {
    view.z = clamp(+h.get('z') || 3, MINZ, MAXZ);
    view.x = +h.get('x') || W / 2; view.y = +h.get('y') || W / 2;
  }
  window.__seedmap = { view, flyTo, inspect, get hoverCount() { return hoverList.length; }, get world() { return world; }, cache, setSeed, invalidate };
  invalidate();
})();
