// MB: growable interleaved vertex buffer (32-byte vertices) that the chunk builder fills.

// ------------------------------------------------------------------ mesh builder: 32-byte vertices (pos f32x3, normal i8x4, colour u8x4, material u8x4, uv f32x2)
export class MB {
  constructor(cap = 8192) { this.n = 0; this.alloc(cap); }
  alloc(cap) {
    const old = this.u8;
    this.cap = cap; this.buf = new ArrayBuffer(cap * 32);
    this.f = new Float32Array(this.buf); this.u8 = new Uint8Array(this.buf); this.uc = new Uint8ClampedArray(this.buf); this.i8 = new Int8Array(this.buf);
    if (old) this.u8.set(old.subarray(0, this.n * 32));
  }
  v(x, y, z, nx, ny, nz, c, m0, m1, kind, mw, u, w) {
    if (this.n >= this.cap) this.alloc(this.cap * 2);
    const o = this.n * 8, b = this.n * 32;
    this.f[o] = x; this.f[o + 1] = y; this.f[o + 2] = z;
    this.i8[b + 12] = nx * 127; this.i8[b + 13] = ny * 127; this.i8[b + 14] = nz * 127;
    this.uc[b + 16] = c[0]; this.uc[b + 17] = c[1]; this.uc[b + 18] = c[2]; this.u8[b + 19] = 255;   // clamped: bright colours never wrap
    this.u8[b + 20] = m0; this.u8[b + 21] = m1; this.u8[b + 22] = kind; this.u8[b + 23] = mw;
    this.f[o + 6] = u; this.f[o + 7] = w;
    this.n++;
  }
  // flat-shaded triangle; p = [x,y,z] (GL axes), uv optional
  tri(a, b, c, col, kind = 0, mw = 0, ua, ub, uc) {
    const e1x = b[0] - a[0], e1y = b[1] - a[1], e1z = b[2] - a[2], e2x = c[0] - a[0], e2y = c[1] - a[1], e2z = c[2] - a[2];
    let nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    if (ny < -0.01 || (Math.abs(ny) <= 0.01 && false)) { nx = -nx; ny = -ny; nz = -nz; }
    this.v(a[0], a[1], a[2], nx, ny, nz, col, 0, 0, kind, mw, ua ? ua[0] : 0, ua ? ua[1] : 0);
    this.v(b[0], b[1], b[2], nx, ny, nz, col, 0, 0, kind, mw, ub ? ub[0] : 0, ub ? ub[1] : 0);
    this.v(c[0], c[1], c[2], nx, ny, nz, col, 0, 0, kind, mw, uc ? uc[0] : 0, uc ? uc[1] : 0);
  }
  triC(a, b, c, col, ox, oy, oz) {
    const e1x = b[0] - a[0], e1y = b[1] - a[1], e1z = b[2] - a[2], e2x = c[0] - a[0], e2y = c[1] - a[1], e2z = c[2] - a[2];
    let nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    if (nx * ((a[0] + b[0] + c[0]) / 3 - ox) + ny * ((a[1] + b[1] + c[1]) / 3 - oy) + nz * ((a[2] + b[2] + c[2]) / 3 - oz) < 0) { nx = -nx; ny = -ny; nz = -nz; }
    for (const p of [a, b, c]) this.v(p[0], p[1], p[2], nx, ny, nz, col, 0, 0, 0, 0, 0, 0);
  }
  quad(a, b, c, d, col, kind, mw, ua, ub, uc, ud) { this.tri(a, b, c, col, kind, mw, ua, ub, uc); this.tri(a, c, d, col, kind, mw, ua, uc, ud); }
  // vertical wall quad with an outward normal (nx, nz); a,b at the bottom, heights y0..y1
  wall(ax, az, bx, bz, y0, y1, col, kind = 0, u0 = 0, base = 0, ocx, ocz) {
    let nx = bz - az, nz = -(bx - ax); const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
    if (ocx !== undefined && ((ax + bx) / 2 - ocx) * nx + ((az + bz) / 2 - ocz) * nz < 0) { nx = -nx; nz = -nz; }   // face outward
    const L = Math.hypot(bx - ax, bz - az), v0 = y0 - base, v1 = y1 - base;
    const P = [[ax, y0, az, u0, v0], [bx, y0, bz, u0 + L, v0], [bx, y1, bz, u0 + L, v1], [ax, y1, az, u0, v1]];
    for (const k of [0, 1, 2, 0, 2, 3]) { const p = P[k]; this.v(p[0], p[1], p[2], nx, 0, nz, col, 0, 0, kind, 0, p[3], p[4]); }
  }
}

