// One WebGL canvas that takes meshes of the 3D view (same vertices, same shaders) and gives back a picture as a JPEG data URL.
import { M4 } from '/public/js/street3d/gl/matrix.js';
import { FS, SKY_FS, SKY_VS, VS } from '/public/js/street3d/gl/shaders.js';

const cv = document.createElement('canvas'), gl = cv.getContext('webgl', { antialias: true, alpha: false, preserveDrawingBuffer: true });
const shader = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
const program = (v, f) => { const p = gl.createProgram(); gl.attachShader(p, shader(gl.VERTEX_SHADER, v)); gl.attachShader(p, shader(gl.FRAGMENT_SHADER, f)); gl.linkProgram(p); return p; };
const P = program(VS, FS), K = program(SKY_VS, SKY_FS), A = {}, U = {};
for (const [k, n] of [['pos', 'aPos'], ['nrm', 'aNrm'], ['col', 'aCol'], ['mat', 'aMat'], ['uv', 'aUV']]) A[k] = gl.getAttribLocation(P, n);
for (const [k, n] of [['vp', 'uVP'], ['model', 'uModel'], ['sun', 'uSun'], ['fog', 'uFog'], ['fogD', 'uFogD'], ['pull', 'uPull']]) U[k] = gl.getUniformLocation(P, n);
const kA = gl.getAttribLocation(K, 'aP'), kH = gl.getUniformLocation(K, 'uHorizon'), kF = gl.getUniformLocation(K, 'uFog');
const tri = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, tri); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
const SUN = (() => { const v = [0.45, 0.78, 0.43], l = Math.hypot(...v); return v.map(x => x / l); })(), FOG = [0.74, 0.83, 0.93];
const out = document.createElement('canvas'), octx = out.getContext('2d');

export function upload(mb) { if (!mb || !mb.n) return null; const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(mb.buf, 0, mb.n * 32), gl.STATIC_DRAW); return { b, n: mb.n }; }
export const free = m => { if (m) gl.deleteBuffer(m.b); };

// parts = [{ m: uploaded mesh, x, y, z: its origin (east, height, south), flat }]; the eye is at `eye`, looking along yaw, pitch
export function shoot(parts, { eye, yaw, pitch, fov = 0.7, w, h, ss = 2, near = 0.1, far = 6000, bg = [0.957, 0.949, 0.929], sky = false, fog = 0, fit = null, q = 0.84, sun = SUN }) {
  const Wd = w * ss, Hd = h * ss;
  if (cv.width !== Wd || cv.height !== Hd) { cv.width = Wd; cv.height = Hd; }
  gl.viewport(0, 0, Wd, Hd); gl.clearColor(...bg, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  if (sky) {
    gl.disable(gl.DEPTH_TEST); gl.useProgram(K); for (const a of Object.values(A)) if (a >= 0) gl.disableVertexAttribArray(a);
    gl.bindBuffer(gl.ARRAY_BUFFER, tri); gl.enableVertexAttribArray(kA); gl.vertexAttribPointer(kA, 2, gl.FLOAT, false, 0, 0);
    gl.uniform1f(kH, -Math.tan(pitch) / Math.tan(fov / 2)); gl.uniform3fv(kF, FOG); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disableVertexAttribArray(kA);
  }
  gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.useProgram(P); for (const a of Object.values(A)) if (a >= 0) gl.enableVertexAttribArray(a);
  let VP = M4.mul(M4.persp(fov, w / h, near, far), M4.view(yaw, pitch));
  if (fit) VP = M4.mul(fit(VP), VP);
  gl.uniformMatrix4fv(U.vp, false, VP); gl.uniform3fv(U.sun, sun); gl.uniform3fv(U.fog, FOG); gl.uniform1f(U.fogD, fog);
  for (const p of parts) {
    if (!p.m) continue;
    gl.uniformMatrix4fv(U.model, false, M4.model(p.x - eye[0], p.y - eye[1], p.z - eye[2])); gl.uniform1f(U.pull, p.flat ? 0.004 : 0);
    if (p.flat) { gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-2, -4); }
    gl.bindBuffer(gl.ARRAY_BUFFER, p.m.b);
    gl.vertexAttribPointer(A.pos, 3, gl.FLOAT, false, 32, 0); gl.vertexAttribPointer(A.nrm, 4, gl.BYTE, true, 32, 12); gl.vertexAttribPointer(A.col, 4, gl.UNSIGNED_BYTE, true, 32, 16);
    gl.vertexAttribPointer(A.mat, 4, gl.UNSIGNED_BYTE, false, 32, 20); gl.vertexAttribPointer(A.uv, 2, gl.FLOAT, false, 32, 24);
    gl.drawArrays(gl.TRIANGLES, 0, p.m.n); if (p.flat) gl.disable(gl.POLYGON_OFFSET_FILL);
  }
  out.width = w; out.height = h; octx.imageSmoothingQuality = 'high'; octx.drawImage(cv, 0, 0, w, h);
  return out.toDataURL('image/jpeg', q);
}

// a picture of one mesh builder's things, seen from the front right and above, filling the frame
export function portrait(mb, { w, h, yaw = -0.55, pitch = -0.36, pad = 0.06, bg, ss, floor = -0.02, q, sun } = {}) {
  const n = mb.n, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], V = [];
  for (let i = 0; i < n; i++) { const o = i * 8, p = [mb.f[o], Math.max(floor, mb.f[o + 1]), mb.f[o + 2]]; V.push(p); for (let k = 0; k < 3; k++) { if (p[k] < lo[k]) lo[k] = p[k]; if (p[k] > hi[k]) hi[k] = p[k]; } }
  const c = lo.map((v, k) => (v + hi[k]) / 2), r = Math.max(0.05, Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2), fov = 0.42, D = r / Math.sin(fov / 2) * 1.05;
  const eye = [c[0] - Math.sin(yaw) * Math.cos(pitch) * D, c[1] - Math.sin(pitch) * D, c[2] + Math.cos(yaw) * Math.cos(pitch) * D];
  const fit = VP => {
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const p of V) { const X = p[0] - eye[0], Y = p[1] - eye[1], Z = p[2] - eye[2], cw = VP[3] * X + VP[7] * Y + VP[11] * Z + VP[15], cx = (VP[0] * X + VP[4] * Y + VP[8] * Z + VP[12]) / cw, cy = (VP[1] * X + VP[5] * Y + VP[9] * Z + VP[13]) / cw; x0 = Math.min(x0, cx); x1 = Math.max(x1, cx); y0 = Math.min(y0, cy); y1 = Math.max(y1, cy); }
    const s = Math.min((2 - pad * 4) / Math.max(1e-6, x1 - x0), (2 - pad * 4) / Math.max(1e-6, y1 - y0)), F = new Float32Array(16);
    F[0] = s; F[5] = s; F[10] = 1; F[15] = 1; F[12] = -s * (x0 + x1) / 2; F[13] = -s * (y0 + y1) / 2; return F;
  };
  const m = upload(mb), url = shoot([{ m, x: 0, y: 0, z: 0 }], { eye, yaw, pitch, fov, w, h, bg, ss, near: Math.max(0.01, D - r * 1.6), far: D + r * 2, fit, q, sun }); free(m);
  return url;
}
