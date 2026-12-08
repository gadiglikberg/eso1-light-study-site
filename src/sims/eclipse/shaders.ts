// GLSL for the Eclipse studio. The shadow maths is a direct port of discCoverage / sunHiddenAt in src/physics.ts.

export const NOISE = /* glsl */ `
// Simplex 3D noise (Ian McEwan, Ashima Arts; MIT licence)
vec3 mod289(vec3 x){ return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 mod289(vec4 x){ return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 permute(vec4 x){ return mod289(((x * 34.0) + 1.0) * x); }
vec4 taylorInvSqrt(vec4 r){ return 1.79284291400159 - 0.85373472095314 * r; }
float snoise(vec3 v){
  const vec2 C = vec2(1.0/6.0, 1.0/3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
  vec3 i = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;
  i = mod289(i);
  vec4 p = permute(permute(permute(i.z + vec4(0.0, i1.z, i2.z, 1.0)) + i.y + vec4(0.0, i1.y, i2.y, 1.0)) + i.x + vec4(0.0, i1.x, i2.x, 1.0));
  float n_ = 0.142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;
  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);
  vec4 norm = taylorInvSqrt(vec4(dot(p0,p0), dot(p1,p1), dot(p2,p2), dot(p3,p3)));
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
  vec4 m = max(0.6 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m*m, vec4(dot(p0,x0), dot(p1,x1), dot(p2,x2), dot(p3,x3)));
}
float fbm(vec3 p, int oct){
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 7; i++) { if (i >= oct) break; s += a * snoise(p); p = p * 2.03 + vec3(1.7, -0.6, 2.3); a *= 0.5; }
  return s;
}
`;

export const SHADOW = /* glsl */ `
const float PI = 3.14159265358979;
// discCoverage(rs, rm, d): fraction of a bright disc hidden by a dark disc (physics.ts)
float discCoverage(float rs, float rm, float d){
  if (d >= rs + rm) return 0.0;
  if (d <= abs(rm - rs)) return rm >= rs ? 1.0 : (rm * rm) / (rs * rs);
  float a = acos(clamp((d * d + rs * rs - rm * rm) / (2.0 * d * rs), -1.0, 1.0));
  float b = acos(clamp((d * d + rm * rm - rs * rs) / (2.0 * d * rm), -1.0, 1.0));
  float lens = rs * rs * (a - sin(2.0 * a) / 2.0) + rm * rm * (b - sin(2.0 * b) / 2.0);
  return lens / (PI * rs * rs);
}
// sunHiddenAt(p, s, rs, c, r): how much of the Sun is hidden at p by a ball (physics.ts)
float sunHiddenAt(vec3 p, vec3 s, float rs, vec3 c, float r){
  vec3 ps = s - p, pc = c - p;
  float ds = length(ps), dc = length(pc);
  if (dc <= r) return 1.0;
  if (dot(ps, pc) <= 0.0 || dc > ds) return 0.0;
  float angS = asin(clamp(rs / ds, 0.0, 1.0)), angC = asin(clamp(r / dc, 0.0, 1.0));
  vec3 u = normalize(ps), w = normalize(pc);
  // same angle as acos(dot(u, w)), written with atan for float precision at small angles
  float sep = atan(length(cross(u, w)), dot(u, w));
  return discCoverage(angS, angC, sep);
}
`;

const COMMON_VERT = /* glsl */ `
varying vec3 vPos; varying vec3 vObj;
void main(){
  vObj = normalize(position);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const EARTH_VERT = COMMON_VERT;
export const EARTH_FRAG = /* glsl */ `
precision highp float;
uniform vec3 uSun; uniform float uSunR; uniform vec3 uMoon; uniform float uMoonR; uniform float uTime; uniform float uSpin;
varying vec3 vPos; varying vec3 vObj;
${NOISE}
${SHADOW}
void main(){
  vec3 n = normalize(vPos);
  vec3 q = vec3(cos(uSpin) * vObj.x - sin(uSpin) * vObj.z, vObj.y, sin(uSpin) * vObj.x + cos(uSpin) * vObj.z);
  vec3 V = normalize(cameraPosition - vPos);
  vec3 L = normalize(uSun - vPos);
  float ndl = dot(n, L);
  float hidden = sunHiddenAt(vPos, uSun, uSunR, uMoon, uMoonR);
  float sun = max(ndl, 0.0);  // the Moon's shadow is applied at the end

  // ---- surface: continents, oceans, ice ----
  float h = fbm(q * 1.35 + vec3(4.1, 1.3, 0.2), 6) + 0.18 * snoise(q * 0.7 + 9.0);
  float lat = abs(q.y);
  float land = smoothstep(0.03, 0.06, h);
  float coast = smoothstep(-0.10, 0.04, h) * (1.0 - land);
  vec3 ocean = mix(vec3(0.007, 0.03, 0.105), vec3(0.015, 0.10, 0.19), coast);
  float dry = smoothstep(0.05, 0.35, snoise(q * 2.3 + 3.0) * 0.5 + 0.5 - abs(lat - 0.38) * 1.4);
  vec3 green = mix(vec3(0.025, 0.09, 0.02), vec3(0.08, 0.14, 0.035), snoise(q * 6.0) * 0.5 + 0.5);
  vec3 desert = mix(vec3(0.34, 0.22, 0.10), vec3(0.45, 0.33, 0.17), snoise(q * 9.0) * 0.5 + 0.5);
  vec3 ground = mix(green, desert, dry);
  ground = mix(ground, vec3(0.16, 0.13, 0.10), smoothstep(0.30, 0.48, h));
  vec3 albedo = mix(ocean, ground, land);
  float ice = smoothstep(0.80, 0.86, lat + 0.06 * snoise(q * 5.0));
  albedo = mix(albedo, vec3(0.75, 0.80, 0.86), ice);

  // ---- clouds ----
  vec3 cq = q * 3.0 + vec3(uTime * 0.004, 0.0, -uTime * 0.003);
  vec3 warp = vec3(snoise(q * 1.7), snoise(q * 1.7 + 4.0), snoise(q * 1.7 + 8.0));
  float c = fbm(cq + 0.55 * warp, 6);
  float cloud = smoothstep(0.08, 0.5, c) * (0.55 + 0.45 * smoothstep(0.1, 0.6, c)) * 0.85;
  cloud *= 1.0 - 0.6 * smoothstep(0.25, 0.0, abs(lat - 0.4)) * smoothstep(0.0, 1.0, dry);

  vec3 col = mix(albedo, vec3(0.86, 0.88, 0.92), cloud);
  vec3 lit = col * sun * 1.6;
  vec3 dark = vec3(0.0);

  // sea glint
  vec3 H = normalize(L + V);
  lit += vec3(1.0, 0.92, 0.8) * pow(max(dot(n, H), 0.0), 400.0) * 0.1 * (1.0 - land) * (1.0 - cloud) * sun;
  // city lights on the night side (artificial light sources)
  float night = smoothstep(0.0, -0.2, ndl);
  float city = smoothstep(0.72, 0.9, snoise(q * 42.0) * 0.5 + 0.5) * smoothstep(0.45, 0.75, snoise(q * 6.0 + 2.0) * 0.5 + 0.5);
  dark += vec3(1.0, 0.66, 0.28) * city * land * (1.0 - ice) * (1.0 - cloud) * night * 0.12;
  // faint blue night side and a thin blue edge of air on the day side
  dark += vec3(0.002, 0.004, 0.011);
  float fres = pow(1.0 - max(dot(n, V), 0.0), 3.0);
  float dayRim = smoothstep(-0.3, 0.4, ndl);
  dark += vec3(0.20, 0.42, 0.95) * fres * 0.03;
  lit += vec3(0.20, 0.42, 0.95) * fres * 0.55 * dayRim;
  lit += vec3(0.015, 0.03, 0.07) * sun;

  // Sunlight is multiplied by the part of the Sun that is not hidden (1 - hidden).
  // The blend is done after the tone curve so a half-hidden Sun looks half as bright.
  vec3 full = pow(vec3(1.0) - exp(-(lit + dark) * 1.25), vec3(1.0 / 2.2));
  vec3 none = pow(vec3(1.0) - exp(-dark * 1.25), vec3(1.0 / 2.2));
  gl_FragColor = vec4(mix(full, none, hidden), 1.0);
}
`;

export const ATMO_VERT = /* glsl */ `
varying vec3 vPos; varying vec3 vN;
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vPos = wp.xyz; vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;
export const ATMO_FRAG = /* glsl */ `
precision highp float;
uniform vec3 uSun; uniform float uR0; uniform float uR1;
varying vec3 vPos; varying vec3 vN;
void main(){
  // glow from the thin air: brightest just outside the Earth's edge, fading outwards
  vec3 d = normalize(vPos - cameraPosition);
  float t = -dot(cameraPosition, d);
  vec3 c = cameraPosition + d * t;
  float hgt = (length(c) - uR0) / (uR1 - uR0);
  float g = pow(clamp(1.0 - hgt, 0.0, 1.0), 3.0);
  float day = smoothstep(-0.35, 0.3, dot(normalize(c), normalize(uSun - c)));
  vec3 col = vec3(0.30, 0.56, 1.0) * g * (0.04 + 0.75 * day);
  gl_FragColor = vec4(col, 1.0);
}
`;

export const MOON_VERT = COMMON_VERT;
export const MOON_FRAG = /* glsl */ `
precision highp float;
uniform vec3 uSun; uniform float uSunR; uniform vec3 uMoon; uniform float uEarthR;
uniform vec4 uMaria[20]; uniform vec4 uBright[4]; uniform mat3 uRot;
varying vec3 vPos; varying vec3 vObj;
${NOISE}
${SHADOW}
vec3 cellHash(vec3 p){ p = vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6))); return fract(sin(p) * 43758.5453); }
// craters: returns height (x) and its gradient in the noise space (yzw); bowl inside, raised rim
vec4 craters(vec3 p){
  vec3 i = floor(p), f = fract(p);
  vec4 h = vec4(0.0);
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec3 g = vec3(float(x), float(y), float(z));
    vec3 o = cellHash(i + g);
    if (o.y > 0.7) continue;
    float r = 0.16 + 0.26 * o.x;
    vec3 v = f - (g + o);
    float len = length(v);
    float d = len / r;
    if (d > 1.6) continue;
    float e = exp(-pow((d - 1.0) * 4.0, 2.0));
    float hv = (d < 1.0 ? (d * d - 1.0) * 0.8 : 0.0) + 0.3 * e;
    float dh = (d < 1.0 ? 1.6 * d : 0.0) + 0.3 * e * (-32.0 * (d - 1.0));
    h += vec4(hv, dh * v / max(len * r, 1e-4));
  }
  return h;
}
void main(){
  vec3 d = normalize(vObj);
  vec3 n = normalize(vPos - uMoon);
  vec3 V = normalize(cameraPosition - vPos);
  vec3 L = normalize(uSun - vPos);

  float n1 = snoise(d * 3.0 + 7.0);
  vec3 dw = normalize(d + 0.09 * vec3(snoise(d * 4.0 + 1.0), snoise(d * 4.0 + 11.0), snoise(d * 4.0 + 21.0)));
  float mare = 0.0;
  for (int i = 0; i < 20; i++) {
    float ang = acos(clamp(dot(dw, uMaria[i].xyz), -1.0, 1.0));
    mare = max(mare, smoothstep(uMaria[i].w * 1.35, uMaria[i].w * 0.55, ang));
  }
  mare *= 0.85 + 0.15 * snoise(d * 9.0);
  float bright = 0.0;
  for (int i = 0; i < 4; i++) bright = max(bright, smoothstep(uBright[i].w * 2.5, uBright[i].w * 0.4, acos(clamp(dot(d, uBright[i].xyz), -1.0, 1.0))));
  vec4 c1 = craters(d * 7.0), c2 = craters(d * 17.0 + 5.0);
  float small = 0.35 * (1.0 - 0.6 * mare);
  float hgt = c1.x + c2.x * small;
  vec3 grad = c1.yzw * 7.0 + c2.yzw * 17.0 * small;
  float albedo = 0.66 - 0.32 * mare + 0.05 * snoise(d * 13.0) + 0.04 * n1 + 0.3 * bright;
  albedo *= 0.93 + 0.07 * hgt;

  // tilt the surface normal with the crater slopes (all in the Moon's own frame)
  vec3 Lo = L * uRot, Vo = V * uRot;
  vec3 nb = normalize(d - 0.012 * (grad - d * dot(grad, d)));
  float ndl = max(dot(nb, Lo), 0.0), ndv = max(dot(d, Vo), 0.05);
  float shade = mix(ndl, 2.0 * ndl / (ndl + ndv + 1e-3), 0.55);
  shade *= smoothstep(-0.02, 0.06, dot(d, Lo)); // no light past the day / night line
  float hidden = sunHiddenAt(vPos, uSun, uSunR, vec3(0.0), uEarthR);
  vec3 tint = vec3(1.0, 0.98, 0.94);
  vec3 col = tint * albedo * shade * (1.0 - hidden) * 1.15;
  // deep in the Earth's shadow: red light bent through the Earth's air
  float red = smoothstep(0.55, 1.0, hidden);
  col += vec3(0.62, 0.17, 0.06) * albedo * red * (0.25 + 0.75 * max(dot(n, L), 0.0)) * 0.55;
  col += vec3(0.008, 0.009, 0.012) * albedo; // faint earthshine
  col = vec3(1.0) - exp(-col * 1.6);
  gl_FragColor = vec4(pow(col, vec3(1.0 / 2.2)), 1.0);
}
`;

export const SUN_VERT = /* glsl */ `
uniform float uSize;
varying vec2 vUv;
void main(){
  vUv = position.xy;
  vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  mv.xy += position.xy * uSize;
  gl_Position = projectionMatrix * mv;
}
`;
export const SUN_FRAG = /* glsl */ `
precision highp float;
uniform float uSize; uniform float uRadius; uniform float uTime;
varying vec2 vUv;
${NOISE}
void main(){
  float r = length(vUv) * uSize / uRadius;   // in Sun radii
  float ang = atan(vUv.y, vUv.x);
  vec3 col = vec3(0.0);
  if (r < 1.0) {
    float mu = sqrt(1.0 - r * r);
    float limb = 0.45 + 0.55 * pow(mu, 0.6);
    float gran = 0.94 + 0.06 * snoise(vec3(vUv * uSize * 9.0, uTime * 0.05));
    col = vec3(1.0, 0.93, 0.78) * limb * gran * 2.2;
  }
  float edge = smoothstep(1.0, 0.985, r);
  float x = max(r - 1.0, 0.0);
  float streak = 0.55 + 0.45 * snoise(vec3(cos(ang) * 2.2, sin(ang) * 2.2, x * 0.35 - uTime * 0.02));
  float glow = 0.55 * exp(-x * 2.6) + 0.22 * exp(-x * 0.65) * streak + 0.06 / (1.0 + x * x * 0.5);
  vec3 gcol = mix(vec3(1.0, 0.78, 0.42), vec3(1.0, 0.55, 0.25), clamp(x * 0.4, 0.0, 1.0));
  col = col * edge + gcol * glow * (1.0 - edge * 0.85);
  col *= smoothstep(1.0, 0.82, length(vUv));
  col = vec3(1.0) - exp(-col * 1.4);
  gl_FragColor = vec4(col, 1.0);
}
`;

export const STAR_VERT = /* glsl */ `
attribute float aSize; attribute vec3 aColor;
uniform float uPx;
varying vec3 vColor;
void main(){
  vColor = aColor;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize * uPx;
  gl_Position = projectionMatrix * mv;
}
`;
export const STAR_FRAG = /* glsl */ `
precision highp float;
varying vec3 vColor;
void main(){
  vec2 c = gl_PointCoord - 0.5;
  float d = length(c) * 2.0;
  float a = exp(-d * d * 4.0);
  gl_FragColor = vec4(vColor * a, 1.0);
}
`;

export const CONE_VERT = /* glsl */ `
varying vec3 vPos; varying vec3 vN; varying float vT;
uniform float uLen;
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vPos = wp.xyz; vN = normalize(mat3(modelMatrix) * normal);
  vT = position.y / uLen + 0.5;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;
export const CONE_FRAG = /* glsl */ `
precision highp float;
uniform vec3 uColor; uniform float uAlpha; uniform float uFadeEnd;
varying vec3 vPos; varying vec3 vN; varying float vT;
void main(){
  vec3 V = normalize(cameraPosition - vPos);
  float f = 1.0 - abs(dot(normalize(vN), V));
  float a = uAlpha * (0.22 + 0.78 * pow(f, 2.5));
  a *= mix(1.0, 1.0 - smoothstep(0.6, 1.0, vT), uFadeEnd);
  gl_FragColor = vec4(uColor, a);
}
`;

export const PLANE_VERT = /* glsl */ `
varying vec2 vXY;
void main(){ vXY = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;
export const PLANE_FRAG = /* glsl */ `
precision highp float;
uniform float uR; uniform vec3 uMoon;
varying vec2 vXY;
void main(){
  float r = length(vXY) / uR;
  float hole = 1.0;
  float a = 0.085 * (1.0 - smoothstep(0.55, 1.0, r));
  float rings = 0.0;
  for (int i = 1; i <= 4; i++) { float rr = float(i) * 0.25; rings += (1.0 - smoothstep(0.0, 0.004, abs(r - rr))) * 0.08; }
  gl_FragColor = vec4(vec3(0.45, 0.62, 1.0), (a + rings * (1.0 - r)) * hole);
}
`;
