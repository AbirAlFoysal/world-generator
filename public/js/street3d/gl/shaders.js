// GLSL shaders: lit terrain / objects with fog, and the sky dome.

// ------------------------------------------------------------------ shaders
export const VS = `
attribute vec3 aPos; attribute vec4 aNrm; attribute vec4 aCol; attribute vec4 aMat; attribute vec2 aUV;
uniform mat4 uVP; uniform mat4 uModel; uniform float uPull;
varying vec3 vN; varying vec3 vC; varying vec4 vM; varying vec2 vUV; varying vec3 vRel;
void main() {
vec4 w = uModel * vec4(aPos, 1.0);
w.xyz *= 1.0 - uPull;          // scaling about the eye keeps the pixel, only moves the depth closer
vRel = w.xyz;
vN = (uModel * vec4(aNrm.xyz, 0.0)).xyz;
vC = aCol.rgb; vM = aMat; vUV = aUV;
gl_Position = uVP * w;
}`;
export const FS = `
precision highp float;
varying vec3 vN; varying vec3 vC; varying vec4 vM; varying vec2 vUV; varying vec3 vRel;
uniform vec3 uSun; uniform vec3 uFog; uniform float uFogD;
const float TAU = 6.2831853;
float hash(vec2 c) { return fract(sin(dot(c, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
vec3 n = normalize(vN);
vec3 c = vC;
float farm = vM.x / 255.0, dune = vM.y / 255.0, kind = vM.z, dist = length(vRel);
float near1 = clamp(1.0 - dist / 140.0, 0.0, 1.0), near2 = clamp(1.0 - dist / 450.0, 0.0, 1.0);   // fine stripes fade out before they alias
if (kind < 0.5 && farm > 0.01) {            // crop furrows, a different direction and tint for each 64 m field (1024 m periodic: aligned across chunks)
  vec2 cell = mod(floor(vUV / 64.0), 16.0);
  float h = hash(cell);
  float u = h < 0.5 ? vUV.x : vUV.y;
  float fur = 0.5 + 0.5 * sin(u * TAU / 2.0);
  vec3 tint = mix(vec3(0.9, 0.98, 0.82), vec3(1.1, 1.02, 0.86), hash(cell + 7.0));
  c = mix(c, c * tint * (0.95 + 0.1 * mix(0.5, fur, near1)), farm);
}
if (kind < 0.5 && dune > 0.01) {            // wind-shaped dune ripples (integer frequencies over 1024 m)
  float ph = TAU * (100.0 * vUV.x + 70.0 * vUV.y) / 1024.0 + 2.6 * sin(TAU * 3.0 * vUV.y / 1024.0) + 1.9 * sin(TAU * 2.0 * vUV.x / 1024.0);
  float rip = 0.5 + 0.5 * sin(ph);
  float big = 0.5 + 0.5 * sin(TAU * (9.0 * vUV.x - 5.0 * vUV.y) / 1024.0 + 1.3 * sin(TAU * 4.0 * vUV.y / 1024.0));
  c = mix(c, c * (0.86 + 0.12 * mix(0.33, rip * rip, near2) + 0.08 * big), dune);
}
if (kind > 0.5 && kind < 1.5) {
  // facades: uv.x counts window bays (whole bays per wall, centred, plain corners), uv.y counts storeys.
  // vM.x = bays on this wall, vM.y = storeys, vM.w = style + 8 when the wall faces the street
  float bays = vM.x, floors = vM.y, st = mod(vM.w, 8.0), front = step(7.5, vM.w);
  float u = vUV.x, v = vUV.y, bi = floor(u), fl = floor(v), fx = fract(u), fy = fract(v);
  vec3 glass = vec3(0.27, 0.35, 0.44);
  if (v < 0.0) c *= 0.78;                                   // plinth below the ground floor
  else if (u >= 0.0 && u < bays && v < floors) {
    float mid = floor(bays * 0.5);
    bool ground = fl < 0.5;
    if (st < 0.5) {                                         // homes, flats, hotels: punched windows, a front door
      if (ground && front > 0.5 && abs(bi - mid) < 0.5) { if (fx > 0.3 && fx < 0.7 && fy < 0.72) c = vec3(0.36, 0.25, 0.17); }
      else if (fx > 0.24 && fx < 0.76 && fy > 0.34 && fy < 0.8) c = mix(c, glass, 0.78);
      else if (fx > 0.2 && fx < 0.8 && fy > 0.3 && fy < 0.34) c *= 0.82;   // sill
    } else if (st < 1.5) {                                  // civic / office: larger regular windows, glazed entrance
      if (ground && front > 0.5 && abs(bi - mid) < 0.5) { if (fx > 0.12 && fx < 0.88 && fy < 0.82) c = mix(c, glass, 0.85); }
      else if (fx > 0.14 && fx < 0.86 && fy > 0.24 && fy < 0.84) c = mix(c, glass, 0.75);
    } else if (st < 2.5) {                                  // glass curtain wall: mullions and floor spandrels
      if (fx > 0.05 && fx < 0.95 && fy > 0.12 && fy < 0.96) c = mix(c, vec3(0.42, 0.55, 0.66), 0.8);
      else c *= 0.9;
    } else if (st < 3.5) {                                  // shops below, homes or offices above
      if (ground) { if (front > 0.5 && fx > 0.06 && fx < 0.94 && fy > 0.04 && fy < 0.74) c = mix(c, vec3(0.33, 0.42, 0.48), 0.8); }
      else if (fx > 0.24 && fx < 0.76 && fy > 0.32 && fy < 0.8) c = mix(c, glass, 0.78);
    } else if (st < 4.5) {                                  // sheds, factories, depots: high strip windows, loading doors
      if (ground && front > 0.5 && mod(bi, 3.0) > 0.5 && mod(bi, 3.0) < 1.5) { if (fx > 0.1 && fx < 0.9 && fy < 0.72) c = vec3(0.55, 0.57, 0.6) * (0.9 + 0.1 * step(0.5, fract(v * 14.0))); }
      else if (fl > floors - 1.5 && fx > 0.08 && fx < 0.92 && fy > 0.66 && fy < 0.86) c = mix(c, glass, 0.7);
    } else if (st < 5.5) {                                  // plant, towers, utility: a single service door only
      if (ground && front > 0.5 && abs(bi - mid) < 0.5 && fx > 0.3 && fx < 0.7 && fy < 0.6) c = vec3(0.4, 0.42, 0.45);
    }
  }
}
if (kind > 2.5 && kind < 3.5) {   // road markings: dashed centre line, solid edge lines
  float hw = vM.w, a = abs(vUV.y);
  if (hw > 2.5 && a < 0.12 && fract(vUV.x / 12.0) < 0.5) c = vec3(0.95);
  if (hw > 2.5 && abs(a - (hw - 0.45)) < 0.1) c = vec3(0.92);
}
if (kind > 3.5 && kind < 4.5) {   // rail track: alternating black and white bands along its length
  c = fract(vUV.x / 3.0) < 0.5 ? vec3(0.07) : vec3(0.93);
}
float dif = max(dot(n, uSun), 0.0);
float hemi = 0.5 + 0.5 * n.y;
vec3 amb = mix(vec3(0.40, 0.38, 0.35), vec3(0.56, 0.62, 0.72), hemi);
vec3 col = c * (amb * 0.92 + vec3(1.0, 0.96, 0.88) * dif * 0.6);
if (kind > 1.5 && kind < 2.5) {   // water: sky reflection and sun glint
  vec3 v = normalize(-vRel), hv = normalize(v + uSun);
  float sp = pow(max(dot(n, hv), 0.0), 90.0);
  float fr = pow(1.0 - max(dot(v, n), 0.0), 3.0);
  col = mix(col, vec3(0.62, 0.76, 0.92), fr * 0.6) + sp * 0.55;
}
float d = length(vRel) * uFogD;
float f = 1.0 - exp(-d * d);
gl_FragColor = vec4(mix(col, uFog, clamp(f, 0.0, 1.0)), 1.0);
}`;
export const SKY_VS = `attribute vec2 aP; varying float vY; void main() { vY = aP.y; gl_Position = vec4(aP, 0.999, 1.0); }`;
export const SKY_FS = `precision mediump float; varying float vY; uniform float uHorizon; uniform vec3 uFog;
void main() { float t = clamp((vY - uHorizon) * 0.9, 0.0, 1.0); vec3 top = vec3(0.30, 0.55, 0.88);
gl_FragColor = vec4(mix(uFog, top, sqrt(t)), 1.0); }`;

