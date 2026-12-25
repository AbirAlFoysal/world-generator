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
// ---- walls, fences, hedges and gates (kind 5): the pattern is drawn here, gaps are cut out.
// vUV = (metres along the boundary, metres above the layer's foot); vM.x = spacing code ((x/100)^2 m), vM.y = layer height x 20, vM.w = pattern
float px;
float cov(float d, float hw) { return clamp((hw - d) / px + 0.5, 0.0, 1.0); }
float lines(float x, float per, float w) { return cov(abs(fract(x / per) - 0.5) * per, w * 0.5); }   // bands centred at per*(k+0.5)
float joints(float x, float per, float w) { float f = fract(x / per); return cov(min(f, 1.0 - f) * per, w * 0.5); }  // lines at per*k
float h1(float a) { return fract(sin(a * 127.1) * 43758.5453); }
vec4 fence(float p, float u, float v, float H, float sp, vec3 c) {
  float a = 1.0, top = H - v, x, k, d;
  if (p < 0.5) { c *= 0.95 + 0.06 * hash(floor(vec2(u, v) * 3.0)); }
  else if (p < 1.5) {                                                // brick, stretcher bond
    float row = floor(v / 0.075); x = u + mod(row, 2.0) * 0.1125;
    c *= 0.86 + 0.2 * hash(vec2(floor(x / 0.225), row));
    c = mix(c, vec3(0.78, 0.76, 0.72), max(joints(v, 0.075, 0.01), joints(x, 0.225, 0.01)) * 0.8);
  } else if (p < 2.5) {                                              // coursed rubble
    float row = floor(v / 0.2); x = u + h1(row) * 3.0; k = floor(x / (0.3 + 0.25 * h1(row + 7.0)));
    c *= 0.72 + 0.4 * hash(vec2(k, row));
    c = mix(c, c * 0.45, max(joints(v, 0.2, 0.025), joints(x, 0.3 + 0.25 * h1(row + 7.0), 0.025)));
  } else if (p < 3.5) {                                              // ashlar
    float row = floor(v / 0.3); x = u + mod(row, 2.0) * 0.3;
    c *= 0.93 + 0.1 * hash(vec2(floor(x / 0.6), row));
    c = mix(c, c * 0.7, max(joints(v, 0.3, 0.008), joints(x, 0.6, 0.008)));
  } else if (p < 4.5) {                                              // knapped flint in lime mortar
    vec2 g = vec2(u, v) / 0.09, f = fract(g) - 0.5; float r = 0.32 + 0.12 * hash(floor(g));
    c = mix(vec3(0.86, 0.84, 0.78), vec3(0.22, 0.24, 0.28) + 0.1 * hash(floor(g) + 3.0), cov(length(f) * 0.09, r * 0.09));
  } else if (p < 5.5) {                                              // concrete block
    float row = floor(v / 0.2); x = u + mod(row, 2.0) * 0.2;
    c *= 0.92 + 0.12 * hash(vec2(floor(x / 0.4), row));
    c = mix(c, c * 0.72, max(joints(v, 0.2, 0.01), joints(x, 0.4, 0.01)));
  } else if (p < 6.5) { c *= (0.86 + 0.14 * smoothstep(-0.2, 0.5, v)) * (0.97 + 0.05 * hash(floor(vec2(u, v) * 2.0))); }   // render, grimy foot
  else if (p < 7.5) {                                                // board-marked concrete, tie holes
    c *= 0.94 + 0.08 * hash(vec2(0.0, floor(v / 0.15)));
    c = mix(c, c * 0.8, joints(v, 0.15, 0.006) * 0.6 + joints(u, 2.4, 0.012));
    c = mix(c, c * 0.45, cov(length(fract(vec2(u / 0.6, v / 0.6)) - 0.5) * 0.6, 0.015));
  } else if (p < 8.5) {                                              // precast panels between H posts
    c *= 0.95 + 0.06 * hash(vec2(floor(u / sp), floor(v / 0.5)));
    c = mix(c, c * 0.68, joints(v, 0.5, 0.012));
    c = mix(c, c * 0.8, joints(u, sp, 0.16));
  } else if (p < 9.5) {                                              // screen blocks with round holes
    vec2 g = vec2(u, v) / sp, f = fract(g) - 0.5;
    a = 1.0 - cov(length(f) * sp, sp * 0.32) * step(0.12, v) * step(0.12, top);
    c = mix(c, c * 0.8, max(joints(u, sp, 0.012), joints(v, sp, 0.012)));
  } else if (p < 10.5) { c *= 0.84 + 0.2 * hash(floor(vec2(u * 3.0, v * 9.0))) * (0.6 + 0.4 * sin(v * 23.0)); }   // adobe
  else if (p < 11.5) { c *= 0.8 + 0.28 * hash(vec2(0.0, floor(v / 0.07))) + 0.04 * sin(u * 3.0); }              // rammed earth layers
  else if (p < 12.5) {                                               // gabion: stones in a wire cage
    vec2 g = vec2(u, v) / 0.14; c *= 0.6 + 0.5 * hash(floor(g)) * cov(length(fract(g) - 0.5) * 0.14, 0.06);
    c = mix(c, vec3(0.6, 0.62, 0.63), max(joints(u, 0.1, 0.006), joints(v, 0.1, 0.006)) * 0.7);
  } else if (p < 13.5) {                                             // dry stone, ragged top
    float row = floor(v / 0.12); x = u + h1(row) * 2.0; float L = 0.25 + 0.3 * h1(row + 3.0);
    c *= 0.68 + 0.45 * hash(vec2(floor(x / L), row));
    c = mix(c, c * 0.3, max(joints(v, 0.12, 0.03), joints(x, L, 0.035)));
    if (top < 0.1 * hash(vec2(floor(u / 0.18), 1.0))) a = 0.0;
  } else if (p < 14.5) {                                             // bars between top and bottom rails
    a = max(lines(u, sp, 0.022), max(cov(abs(v - 0.1), 0.02), cov(abs(top - 0.08), 0.02)));
  } else if (p < 15.5) {                                             // spear-top railings
    x = abs(fract(u / sp) - 0.5) * sp;
    a = top > 0.14 ? cov(x, 0.011) : cov(x, 0.03 * clamp(top / 0.14, 0.0, 1.0) * (1.0 - smoothstep(0.08, 0.14, top)) + 0.011 * step(0.08, top));
    a = max(a, max(cov(abs(v - 0.12), 0.02), cov(abs(top - 0.25), 0.02)));
  } else if (p < 16.5) {                                             // ornamental: bars, scroll rings, collars
    x = fract(u / sp + 0.5) - 0.5; vec2 q = vec2(x * sp, v - H * 0.78);
    a = max(lines(u, sp, 0.02), cov(abs(length(q) - sp * 0.34), 0.008));
    vec2 q2 = vec2(x * sp, v - H * 0.22); a = max(a, cov(abs(length(q2) - sp * 0.3), 0.008));
    a = max(a, max(cov(abs(v - 0.1), 0.02), max(cov(abs(top - 0.06), 0.02), cov(abs(v - H * 0.5), 0.015))));
    if (top < 0.06) a *= cov(abs(fract(u / sp) - 0.5) * sp, 0.012 + 0.03 * top / 0.06);
  } else if (p < 17.5) { x = fract(u / sp); a = cov(abs(v - H * sin(3.14159 * x)), 0.012); }                   // low hoops
  else if (p < 18.5) {                                               // W-pale palisade with triple-point tips
    x = fract(u / sp) * sp;
    float inP = step(x, 0.07), xp = x / 0.07, tip = 0.1 * (1.0 - abs(2.0 * fract(xp * 3.0) - 1.0));
    a = inP * step(0.0, top - (0.1 - tip));
    c *= 0.85 + 0.25 * abs(xp - 0.5);
    a = max(a, max(cov(abs(v - 0.35), 0.03), cov(abs(top - 0.4), 0.03)));
  } else if (p < 19.5) {                                             // chain-link diamonds, top rail
    float d1 = fract((u + v) / sp), d2 = fract((u - v) / sp);
    a = max(cov(min(d1, 1.0 - d1) * sp * 0.707, 0.002), cov(min(d2, 1.0 - d2) * sp * 0.707, 0.002));
    a = max(a * 0.9, cov(abs(top - 0.02), 0.022)); c *= 0.95;
  } else if (p < 20.5) {                                             // welded mesh
    a = max(lines(u, sp, 0.005), lines(v, sp * 4.0, 0.005));
    a = max(a, cov(abs(top - 0.02), 0.012));
  } else if (p < 21.5) { a = max(lines(u, 0.0127, 0.004), lines(v, 0.076, 0.004)); }                             // 358 anti-climb
  else if (p < 22.5) {                                               // expanded metal
    float d1 = fract((u * 2.0 + v) / sp), d2 = fract((u * 2.0 - v) / sp);
    a = max(cov(min(d1, 1.0 - d1) * sp * 0.45, 0.005), cov(min(d2, 1.0 - d2) * sp * 0.45, 0.005));
    a = max(a, cov(abs(top - 0.03), 0.03));
  } else if (p < 23.5) { c *= 0.78 + 0.26 * (0.5 + 0.5 * sin(u * 6.2832 / sp)); c *= 0.9 + 0.12 * hash(vec2(floor(u / 0.8), 0.0)); }   // corrugated
  else if (p < 24.5) {                                               // sheet steel: frame and panel joints
    c *= 0.95 + 0.06 * hash(vec2(floor(u / sp), 0.0));
    c = mix(c, c * 0.72, max(max(cov(v, 0.04), cov(top, 0.04)), max(joints(u, sp, 0.03), cov(abs(v - H * 0.5), 0.015))));
  } else if (p < 25.5) {                                             // perforated / laser cut
    vec2 g = vec2(u, v) / sp, f = fract(g) - 0.5;
    a = 1.0 - cov(length(f) * sp, sp * 0.3) * step(0.08, v) * step(0.08, top);
  } else if (p < 26.5) { a = max(cov(abs(fract(v / sp) - 0.6) * sp, sp * 0.36), max(cov(top, 0.03), 0.0)); c *= 0.9 + 0.14 * fract(v / sp); }    // slats
  else if (p < 28.5) {                                               // pickets (pointed or square) on two rails
    x = abs(fract(u / sp) - 0.5) * sp; float w = 0.04;
    if (p < 27.5 && top < 0.07) w *= top / 0.07;
    a = cov(x, w) * step(0.05, v);
    a = max(a, max(cov(abs(v - 0.25), 0.04), cov(abs(top - 0.25), 0.04)) * 0.95);
  } else if (p < 29.5) { c *= 0.88 + 0.16 * hash(vec2(floor(u / sp), 0.0)); c = mix(c, c * 0.6, joints(u, sp, 0.006)); c *= 1.0 - 0.15 * cov(abs(top - 0.04), 0.03); }  // close boards
  else if (p < 30.5) { c *= 0.78 + 0.26 * fract(v / sp); c = mix(c, c * 0.75, joints(u, 1.83, 0.02)); }         // lap panels
  else if (p < 31.5) {                                               // post and rail
    float n = max(2.0, floor(sp + 0.5)); a = 0.0;
    for (int i = 0; i < 4; i++) { if (float(i) < n) a = max(a, cov(abs(v - (0.3 + float(i) * (H - 0.38) / (n - 1.0))), 0.055)); }
    c *= 0.88 + 0.2 * hash(vec2(floor(u / 2.4), 0.0));
  } else if (p < 32.5) {                                             // diagonal lattice in a frame
    a = max(lines(u + v, sp, 0.025), lines(u - v, sp, 0.025)); a = max(a, max(cov(v, 0.04), cov(top, 0.04)));
  } else if (p < 33.5) {                                             // pointed log palisade
    x = fract(u / sp); float ht = 0.25 * abs(2.0 * x - 1.0);
    a = step(ht, top) * step(0.004, min(x, 1.0 - x) * sp); c *= 0.62 + 0.45 * sin(3.14159 * x) * (0.85 + 0.2 * h1(floor(u / sp)));
  } else if (p < 34.5) {                                             // woven wattle / bamboo mat
    float row = floor(v / 0.04); x = u / sp + mod(row, 2.0) * 0.5;
    c *= 0.7 + 0.36 * (0.5 + 0.5 * sin(6.2832 * x)) * (0.85 + 0.15 * hash(vec2(row, floor(x))));
    if (top < 0.06 * hash(vec2(floor(u / 0.3), 2.0))) a = 0.0;
  } else if (p < 35.5) {                                             // chestnut paling
    x = abs(fract(u / sp) - 0.5) * sp; float ht = 0.1 * h1(floor(u / sp));
    a = cov(x, 0.017) * step(ht, top); a = max(a, max(cov(abs(v - 0.2), 0.006), cov(abs(top - 0.25), 0.006)));
    c *= 0.8 + 0.3 * h1(floor(u / sp) + 4.0);
  } else if (p < 36.5) {                                             // bamboo poles, touching
    x = fract(u / sp); c *= 0.7 + 0.4 * sin(3.14159 * x) * (0.9 + 0.15 * h1(floor(u / sp)));
    c = mix(c, c * 0.55, joints(v + h1(floor(u / sp)) * 0.3, 0.32, 0.012));
  } else if (p < 37.5) {                                             // bamboo poles with gaps, two ties
    x = abs(fract(u / sp) - 0.5) * sp; a = cov(x, 0.025); c *= 0.75 + 0.35 * (1.0 - x / 0.025);
    a = max(a, max(cov(abs(v - 0.3), 0.02), cov(abs(top - 0.2), 0.02)));
  } else if (p < 38.5) {                                             // yotsume-gaki: open bamboo grid
    a = max(lines(u, sp, 0.03), 0.0); float hs = (H - 0.1) / 4.0;
    a = max(a, cov(abs(fract((v - 0.1) / hs + 0.5) - 0.5) * hs, 0.013) * step(0.05, v));
    if (top < 0.0) a = 0.0;
  } else if (p < 39.5) {                                             // kenninji-gaki: split bamboo with battens
    x = fract(u / sp); c *= 0.78 + 0.3 * sin(3.14159 * x);
    float bt = max(cov(abs(v - 0.25), 0.03), max(cov(abs(v - H * 0.55), 0.03), cov(abs(top - 0.12), 0.03)));
    c = mix(c, c * 0.7, bt);
  } else if (p < 40.5) {                                             // takeho-gaki: bundles of branches
    float row = floor(v / sp); c *= 0.6 + 0.5 * hash(vec2(floor(u * 40.0), floor(v * 50.0))) * (0.8 + 0.3 * sin(fract(v / sp) * 3.14159));
    c = mix(c, c * 0.5, joints(v, sp, 0.012));
  } else if (p < 41.5) { c *= 0.75 + 0.35 * hash(vec2(floor(u / sp), 0.0)); c = mix(c, c * 0.6, max(cov(abs(v - 0.3), 0.012), cov(abs(top - 0.3), 0.012))); if (top < 0.05 * h1(floor(u / sp))) a = 0.0; }  // reeds
  else if (p < 42.5) { c *= 0.68 + 0.4 * fract((u * 2.0 + v) / 0.08) * (0.8 + 0.3 * hash(vec2(floor(u / 0.2), 0.0))); if (top < 0.15 * h1(floor(u / 0.12))) a = 0.0; }  // palm fronds
  else if (p < 44.5) {                                               // hedges (plain or flowering)
    float n1 = hash(floor(vec2(u, v) * 9.0)), n2 = hash(floor(vec2(u, v) * 3.0) + 9.0);
    c *= 0.66 + 0.34 * n1 + 0.16 * n2;
    if (top < 0.12 * hash(vec2(floor(u * 4.0), 5.0)) + 0.04 * n1) a = 0.0;
    if (p > 43.5 && hash(floor(vec2(u, v) * 14.0) + 2.0) > 0.86 && px < 0.05) c = mix(vec3(0.86, 0.24, 0.52), vec3(0.95, 0.55, 0.2), hash(floor(vec2(u, v) * 4.0)));
  } else if (p < 45.5) {                                             // barbed wire strands
    float s = fract((v - 0.1) / sp + 0.5) - 0.5; a = cov(abs(s) * sp, 0.003) * step(0.0, v - 0.05);
    float b = fract(u / 0.12); a = max(a, cov(abs(s) * sp, 0.012) * cov(abs(b - 0.5) * 0.12, 0.008) * step(0.0, v - 0.05));
    c = vec3(0.45, 0.47, 0.48);
  } else if (p < 46.5) { float s = fract((v - 0.1) / sp + 0.5) - 0.5; a = cov(abs(s) * sp, 0.008) * step(0.0, v - 0.05); }   // plain strands / tape
  else if (p < 47.5) {                                               // woven field fence, finer near the ground
    float yy = pow(max(v, 0.0) / max(H, 0.1), 0.75) * H; a = max(lines(yy, sp, 0.004), lines(u, 0.3, 0.004));
    a = max(a, cov(abs(top - 0.02), 0.005));
  } else if (p < 49.5) {                                             // rope or chain swags between posts
    x = fract(u / sp); float y = H - 0.04 - 0.2 * 4.0 * x * (1.0 - x);
    a = cov(abs(v - y), p < 48.5 ? 0.017 : 0.013);
    c *= p < 48.5 ? 0.85 + 0.25 * fract(u * 25.0) : (fract(u * 16.0) < 0.5 ? 0.7 : 1.15);
  } else if (p < 50.5) {                                             // razor-wire concertina
    float R = H * 0.5; a = 0.0;
    for (int i = -2; i <= 2; i++) { float cx = (floor(u / 0.22) + float(i)) * 0.22; a = max(a, cov(abs(length(vec2(u - cx, v - R)) - R * 0.95), 0.003)); }
    c = vec3(0.7, 0.72, 0.74);
  } else if (p < 51.5) { x = fract(u / 0.045); float ht = H * (0.4 + 0.6 * h1(floor(u / 0.045))); a = step(v, ht * (1.0 - abs(2.0 * x - 1.0))); c = mix(vec3(0.5, 0.75, 0.6), vec3(0.85, 0.9, 0.95), h1(floor(u / 0.045) + 2.0)); }  // glass shards
  else if (p < 52.5) {                                               // glass panels: see-through (screen door), clamped edges
    a = 0.3; c = mix(c, vec3(0.75, 0.85, 0.9), 0.3);
    a = max(a, max(joints(u, 1.2, 0.03), max(cov(v, 0.02), cov(top, 0.02))));
  } else if (p < 53.5) { c *= 0.92 + 0.1 * hash(vec2(floor(u / sp), floor(v / 1.22))); c = mix(c, c * 0.7, max(joints(u, sp, 0.012), joints(v, 1.22, 0.012))); }  // hoarding
  else if (p < 54.5) {                                               // plastic barrier blocks
    x = fract(u / sp); if (mod(floor(u / sp), 2.0) > 0.5) c = vec3(0.93);
    a = step(abs(x - 0.5) * sp, 0.48) * step(length(max(vec2(abs(x - 0.5) * sp - 0.35, v - H + 0.12), 0.0)), 0.12);
  } else if (p < 55.5) { c *= 0.7 + 0.4 * fract(v / sp); }                                                    // louvres
  else if (p < 56.5) { k = floor(u / (sp * 0.5)); c *= mod(k, 2.0) < 0.5 ? 1.0 : 0.78; c = mix(c, c * 0.6, joints(u, sp * 0.5, 0.008)); }  // shadow box
  else if (p < 58.5) {                                               // roll-top mesh
    a = max(lines(u, sp, 0.006), lines(v, sp * 4.0, 0.006)); a = max(a, cov(abs(top - 0.08), 0.06) * 0.9);
  } else if (p < 59.5) {                                             // five-bar field gate
    a = 0.0; for (int i = 0; i < 5; i++) a = max(a, cov(abs(v - 0.15 - float(i) * (H - 0.25) / 4.0), 0.045));
    float L = max(sp, 0.5); a = max(a, cov(abs(v - 0.15 - (u / L) * (H - 0.25)) * 0.8, 0.04));
    a = max(a, max(cov(u, 0.06), cov(abs(u - L), 0.06)));
  } else if (p < 60.5) { c = fract(u / 0.5) < 0.5 ? vec3(0.85, 0.12, 0.1) : vec3(0.95); }                     // boom stripes
  else if (p < 61.5) { c *= 0.75 + 0.3 * fract(v / sp); }                                                       // roller shutter ribs
  else if (p < 62.5) {                                               // tubular farm gate
    a = 0.0; for (int i = 0; i < 6; i++) a = max(a, cov(abs(v - 0.12 - float(i) * (H - 0.2) / 5.0), 0.022));
    a = max(a, lines(u, 0.6, 0.02) * step(v, H * 0.5));
  } else if (p < 63.5) { if (joints(v, 0.13, 0.07) > 0.5) c = vec3(0.07); }                                    // cattle grid (lies flat)
  else if (p < 64.5) { x = fract(u / sp); a = step(v, H * (1.0 - abs(2.0 * x - 1.0))); }                      // spikes
  return vec4(c, a);
}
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
if (kind > 2.5 && kind < 3.5) {   // country roads: lanes, dividers and shoulders from the cross-section packed into the vertices
  float hw = vM.w / 8.0, lw = vM.x / 50.0, bits0 = floor(vM.y + 0.5), open = step(127.5, bits0), bits = bits0 - 128.0 * open, yel = step(63.5, bits), nn = mod(bits, 64.0), nb = floor(nn / 8.0), na = nn - nb * 8.0;
  float med = vC.r * 12.75, sh = vC.g * 5.1, cls = vC.b * 2.55, a = abs(vUV.y), s = vUV.x, e = 0.075 + dist * 0.0006, fade = clamp(1.3 - dist / 500.0, 0.0, 1.0);
  c = cls < 0.5 ? vec3(0.290, 0.302, 0.322) : cls < 1.5 ? vec3(0.329, 0.341, 0.361) : vec3(0.369, 0.380, 0.400);
  vec3 white = vec3(0.93), mid = mix(white, vec3(0.93, 0.74, 0.22), yel);
  float m = 0.0; vec3 mc = white;
  if (med > 0.05) {
    float x0 = hw - sh - na * lw, d = a - x0, k = floor(d / lw + 0.5);
    if (a < med * 0.5 && open < 0.5) c = med > 1.9 ? vec3(0.47, 0.64, 0.35) * (0.97 + 0.06 * hash(floor(vUV * 0.7))) : vec3(0.70, 0.69, 0.66);
    else if (d > na * lw + 0.1) c *= 1.1;
    if (abs(d) < e) { m = open > 0.5 && fract(s / 3.0) > 0.5 ? 0.0 : 1.0; mc = mid; }
    else if (abs(d - na * lw) < e) m = 1.0;
    else if (k > 0.5 && k < na - 0.5 && abs(d - k * lw) < e && fract(s / 15.0) < 0.36) m = 1.0;
  } else {
    float half0 = (na + nb) * lw * 0.5, y = vUV.y + half0, k = floor(y / lw + 0.5), d = abs(y - k * lw);
    if (a > half0 + 0.1) c *= 1.1;
    if (abs(a - half0) < e && sh > 0.3) m = 1.0;
    else if (k > 0.5 && k < na + nb - 0.5) {
      if (abs(k - nb) < 0.5) { mc = mid; if (na != nb ? abs(d - 0.13) < e * 0.8 : d < e && fract(s / 12.0) < 0.4) m = 1.0; }
      else if (d < e && fract(s / 12.0) < 0.4) m = 1.0;
    }
  }
  c = mix(c, mc, m * fade);
}
if (kind > 5.5 && kind < 6.5) {   // strips of town streets: uv = (metres along, metres in from the kerb side of the strip)
  float w = vM.x / 20.0, n = vM.y, yel = step(15.5, vM.w), t = vM.w - 16.0 * yel, s = vUV.x, y = vUV.y, e = 0.06 + dist * 0.0006, fade = clamp(1.25 - dist / 320.0, 0.0, 1.0), m = 0.0;
  vec3 white = vec3(0.92), mc = white, mid = mix(white, vec3(0.93, 0.74, 0.22), yel);
  if (t < 0.5) { c *= 1.07; if (abs(y - w + 0.06) < e || abs(fract(s / 6.0 + 0.5) - 0.5) * 6.0 < e) m = 0.85; }                // parking bays
  else if (t < 2.5) { if (abs(y - w + 0.07) < e || abs(y - 0.07) < e) m = 0.9; }                                              // cycle lane
  else if (t < 3.5) { if (abs(y - w + 0.12) < e + 0.05) m = 0.95; }                                                            // bus lane
  else if (t < 7.5) {
    float lw = w / max(n, 1.0), k = floor(y / lw + 0.5);
    if (k > 0.5 && k < n - 0.5 && abs(y - k * lw) < e && fract(s / 9.0) < 0.34) m = 1.0;
    if (t > 4.5 && t < 5.5 && w - y < e * 2.0 && fract(s / 6.0) < 0.5) { m = 1.0; mc = mid; }
    if (t > 5.5 && t < 6.5 && abs(w - y - 0.14) < e * 0.8) { m = 1.0; mc = mid; }
    if (t > 6.5 && abs(w - y - 0.25) < e) { m = 1.0; mc = mid; }
  } else if (t < 8.5) { if (fract(y) < 0.5) m = 0.95; }                                                                        // zebra
  c = mix(c, mc, m * fade);
}
if (kind > 3.5 && kind < 4.5) {   // rail track: alternating black and white bands along its length
  c = fract(vUV.x / 3.0) < 0.5 ? vec3(0.07) : vec3(0.93);
}
if (kind > 4.5 && kind < 5.5) {   // walls, fences, hedges, gates
  px = max(dist * 0.0013, 0.0008);
  float spc = vM.x / 100.0;
  vec4 fc = fence(vM.w, vUV.x, vUV.y, vM.y / 20.0, spc * spc, c);
  if (fc.a < 0.999 && fc.a <= hash(gl_FragCoord.xy * 0.731 + 0.17)) discard;   // gaps; thin wires fade by screen-door
  c = fc.rgb;
  if (!gl_FrontFacing) n = -n;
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

