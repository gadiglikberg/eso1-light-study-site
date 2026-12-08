// Physics core. Every simulation draws what these functions compute.
export type V2 = { x: number; y: number };
export const v = (x: number, y: number): V2 => ({ x, y });
export const add = (a: V2, b: V2) => v(a.x + b.x, a.y + b.y);
export const sub = (a: V2, b: V2) => v(a.x - b.x, a.y - b.y);
export const mul = (a: V2, s: number) => v(a.x * s, a.y * s);
export const dot = (a: V2, b: V2) => a.x * b.x + a.y * b.y;
export const len = (a: V2) => Math.hypot(a.x, a.y);
export const norm = (a: V2) => { const l = len(a) || 1; return v(a.x / l, a.y / l); };
export const fromAngle = (deg: number) => v(Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180));
export const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

/** Law of reflection: mirror the direction d about the unit normal n. */
export function reflect(d: V2, n: V2): V2 {
  const k = 2 * dot(d, n);
  return v(d.x - k * n.x, d.y - k * n.y);
}

/** Angle in degrees between a ray direction and the normal line (0..90). */
export function angleFromNormal(d: V2, n: V2): number {
  const c = Math.abs(dot(norm(d), norm(n)));
  return (Math.acos(clamp(c, -1, 1)) * 180) / Math.PI;
}

export type Segment = { a: V2; b: V2; kind: 'mirror' | 'wall' };

/** Intersection of ray o + t*d with segment; returns t and the segment normal facing the ray. */
export function hitSegment(o: V2, d: V2, s: Segment): { t: number; n: V2 } | null {
  const e = sub(s.b, s.a);
  const den = d.x * e.y - d.y * e.x;
  if (Math.abs(den) < 1e-9) return null;
  const ao = sub(s.a, o);
  const t = (ao.x * e.y - ao.y * e.x) / den;
  const u = (ao.x * d.y - ao.y * d.x) / den;
  if (t < 1e-6 || u < 0 || u > 1) return null;
  let n = norm(v(-e.y, e.x));
  if (dot(n, d) > 0) n = mul(n, -1);
  return { t, n };
}

/** Trace a beam through mirrors and walls. Returns the polyline of the path. */
export function traceRay(o: V2, d: V2, segs: Segment[], maxBounces = 8, maxLen = 5000): V2[] {
  const pts = [o];
  let pos = o, dir = norm(d);
  for (let i = 0; i <= maxBounces; i++) {
    let best: { t: number; n: V2; s: Segment } | null = null;
    for (const s of segs) {
      const h = hitSegment(pos, dir, s);
      if (h && (!best || h.t < best.t)) best = { ...h, s };
    }
    if (!best) { pts.push(add(pos, mul(dir, maxLen))); break; }
    pos = add(pos, mul(dir, best.t));
    pts.push(pos);
    if (best.s.kind === 'wall') break;
    dir = reflect(dir, best.n);
  }
  return pts;
}

/** Shortest distance from point p to a polyline. */
export function distToPath(p: V2, pts: V2[]): number {
  let best = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], ab = sub(b, a);
    const t = clamp(dot(sub(p, a), ab) / (dot(ab, ab) || 1), 0, 1);
    best = Math.min(best, len(sub(p, add(a, mul(ab, t)))));
  }
  return best;
}

/**
 * Shadow of an opaque bar on a screen, for a lamp that is a vertical line of light.
 * Light travels in straight lines, so a screen point is lit by the part of the lamp
 * it can "see" past the bar. Returns the lit fraction 0..1 (0 = full shadow).
 */
export function litFraction(
  lampX: number, lampY: number, lampHalf: number,
  barX: number, barY: number, barHalf: number,
  screenX: number, y: number,
): number {
  const k = (barX - lampX) / (screenX - lampX); // where the bar sits between lamp and screen
  // A lamp point at height L is blocked when |L + (y - L) * k - barY| <= barHalf
  const lo = (barY - barHalf - y * k) / (1 - k);
  const hi = (barY + barHalf - y * k) / (1 - k);
  if (lampHalf <= 1e-9) return lampY >= lo && lampY <= hi ? 0 : 1;
  const a = lampY - lampHalf, b = lampY + lampHalf;
  const blocked = Math.max(0, Math.min(b, hi) - Math.max(a, lo));
  return 1 - blocked / (b - a);
}

/**
 * Fraction of a bright disc (angular radius rs) hidden by a dark disc (angular radius rm)
 * whose centres are d apart. This is the eclipse calculation: 1 = total, 0 = none.
 */
export function discCoverage(rs: number, rm: number, d: number): number {
  if (d >= rs + rm) return 0;
  if (d <= Math.abs(rm - rs)) return rm >= rs ? 1 : (rm * rm) / (rs * rs);
  const a = Math.acos(clamp((d * d + rs * rs - rm * rm) / (2 * d * rs), -1, 1));
  const b = Math.acos(clamp((d * d + rm * rm - rs * rs) / (2 * d * rm), -1, 1));
  const lens = rs * rs * (a - Math.sin(2 * a) / 2) + rm * rm * (b - Math.sin(2 * b) / 2);
  return lens / (Math.PI * rs * rs);
}

export type V3 = [number, number, number];
export const sub3 = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const len3 = (a: V3) => Math.hypot(a[0], a[1], a[2]);
export const dot3 = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const norm3 = (a: V3): V3 => { const l = len3(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** How much of the Sun is hidden at point p by a ball (centre c, radius r). Sun at s with radius rs. */
export function sunHiddenAt(p: V3, s: V3, rs: number, c: V3, r: number): number {
  const ps = sub3(s, p), pc = sub3(c, p);
  const ds = len3(ps), dc = len3(pc);
  if (dc <= r) return 1;
  if (dot3(ps, pc) <= 0 || dc > ds) return 0; // ball is not between p and the Sun
  const as = Math.asin(clamp(rs / ds, 0, 1)), ac = Math.asin(clamp(r / dc, 0, 1));
  const sep = Math.acos(clamp(dot3(norm3(ps), norm3(pc)), -1, 1));
  return discCoverage(as, ac, sep);
}

/** Model used by the eclipse studio (display units, not to scale; see the page note). */
export const ECL = { sunDist: 400, sunR: 20, earthR: 1, moonR: 0.27, moonDist: 6.4, tiltDeg: 20 };

/** Moon position. Sun sits on the -x axis. phase 0 = new Moon (between Earth and Sun). */
export function moonPos(phaseDeg: number, nodeDeg: number, tiltOn: boolean, dist = ECL.moonDist): V3 {
  const a = (phaseDeg * Math.PI) / 180;
  const x = -Math.cos(a) * dist, z = Math.sin(a) * dist;
  const tilt = tiltOn ? (ECL.tiltDeg * Math.PI) / 180 : 0;
  // height above Earth's orbital plane; zero where the Moon crosses it (the nodes)
  const y = Math.sin(tilt) * dist * Math.sin(((phaseDeg - nodeDeg) * Math.PI) / 180);
  const h = Math.sqrt(Math.max(0, 1 - (y / dist) ** 2));
  return [x * h, y, z * h];
}

export const SUN: V3 = [-ECL.sunDist, 0, 0];

/** Deepest solar eclipse anywhere on Earth for a Moon position: max hidden fraction over the day side. */
export function bestSolarEclipse(m: V3, step = 0.025): { hidden: number; point: V3 } {
  let best = { hidden: 0, point: [-1, 0, 0] as V3 };
  if (m[0] > 0) return best; // Moon is behind the Earth
  for (let y = -1; y <= 1; y += step) for (let z = -1; z <= 1; z += step) {
    const r2 = y * y + z * z;
    if (r2 > 1) continue;
    const p: V3 = [-Math.sqrt(1 - r2), y, z];
    const h = sunHiddenAt(p, SUN, ECL.sunR, m, ECL.moonR);
    if (h > best.hidden) best = { hidden: h, point: p };
  }
  return best;
}

/** How much of the Sun the Earth hides at the Moon's centre (lunar eclipse depth). */
export const lunarEclipse = (m: V3) => sunHiddenAt(m, SUN, ECL.sunR, [0, 0, 0], ECL.earthR);

/** Lit fraction of the Moon's face seen from Earth (0 new, 1 full). */
export const moonLitFraction = (phaseDeg: number) => (1 - Math.cos((phaseDeg * Math.PI) / 180)) / 2;

// ---------- Scattering ----------
/** Share of a beam that gets straight through a cloudy liquid (Beer-Lambert law). */
export const transmitted = (density: number, path: number) => Math.exp(-density * path);

export type Sky = {
  name: string; planetR: number; atmoR: number;
  rayleigh: V3; hR: number;          // gas scattering per metre for red, green, blue; scale height
  mie: V3; mieAbs: V3; hM: number; g: V3; // dust or haze
  ozone?: V3;                         // absorption by the ozone layer (Earth only)
};
export const SKIES: Record<string, Sky | null> = {
  earth: { name: 'Earth', planetR: 6360e3, atmoR: 6420e3, rayleigh: [5.8e-6, 13.5e-6, 33.1e-6], hR: 8000,
    mie: [4e-6, 4e-6, 4e-6], mieAbs: [0.4e-6, 0.4e-6, 0.4e-6], hM: 1200, g: [0.76, 0.76, 0.76],
    ozone: [0.65e-6, 1.88e-6, 0.085e-6] },
  // Thin CO2 gas, lots of fine rust dust that absorbs blue and throws blue light forward. Approximate values.
  mars: { name: 'Mars', planetR: 3390e3, atmoR: 3470e3, rayleigh: [0.09e-6, 0.2e-6, 0.5e-6], hR: 11000,
    mie: [22e-6, 19e-6, 14e-6], mieAbs: [1e-6, 4e-6, 11e-6], hM: 11000, g: [0.6, 0.7, 0.88] },
  moon: null, // no atmosphere
};

/** Ozone sits in a layer centred about 25 km up. */
const ozoneAt = (h: number) => Math.max(0, 1 - Math.abs(h - 25000) / 15000);

const raySphere = (o: V3, d: V3, r: number): number => {
  const b = dot3(o, d), c = dot3(o, o) - r * r, disc = b * b - c;
  return disc < 0 ? -1 : -b + Math.sqrt(disc);
};

/** Colour of the sky in direction `view` for an observer on the ground, by single scattering. */
export function skyColor(sky: Sky | null, view: V3, sunDir: V3, steps = 10): V3 {
  if (!sky) return [0, 0, 0];
  const o: V3 = [0, sky.planetR + 2, 0];
  const tMax = raySphere(o, view, sky.atmoR);
  if (tMax <= 0) return [0, 0, 0];
  const ds = tMax / steps, mu = dot3(view, sunDir);
  const phR = (3 / (16 * Math.PI)) * (1 + mu * mu);
  const phM = sky.g.map(g => (3 / (8 * Math.PI)) * ((1 - g * g) * (1 + mu * mu)) / ((2 + g * g) * Math.pow(1 + g * g - 2 * g * mu, 1.5))) as V3;
  let odR = 0, odM = 0, odO = 0; const sum: V3 = [0, 0, 0]; const oz = sky.ozone || [0, 0, 0];
  for (let i = 0; i < steps; i++) {
    const t = (i + 0.5) * ds;
    const p: V3 = [o[0] + view[0] * t, o[1] + view[1] * t, o[2] + view[2] * t];
    const h = len3(p) - sky.planetR;
    const dR = Math.exp(-h / sky.hR) * ds, dM = Math.exp(-h / sky.hM) * ds;
    odR += dR; odM += dM; odO += ozoneAt(h) * ds;
    // light path from this point to the Sun
    const NL = 12, tl = raySphere(p, sunDir, sky.atmoR), dl = tl / NL;
    let lR = 0, lM = 0, lO = 0, shadow = false;
    for (let j = 0; j < NL; j++) {
      const q: V3 = [p[0] + sunDir[0] * (j + 0.5) * dl, p[1] + sunDir[1] * (j + 0.5) * dl, p[2] + sunDir[2] * (j + 0.5) * dl];
      const hq = len3(q) - sky.planetR;
      if (hq < 0) { shadow = true; break; }
      lR += Math.exp(-hq / sky.hR) * dl; lM += Math.exp(-hq / sky.hM) * dl; lO += ozoneAt(hq) * dl;
    }
    if (shadow) continue;
    for (let c = 0; c < 3; c++) {
      const tau = sky.rayleigh[c] * (odR + lR) + (sky.mie[c] + sky.mieAbs[c]) * (odM + lM) + oz[c] * (odO + lO);
      sum[c] += Math.exp(-tau) * (sky.rayleigh[c] * phR * dR + sky.mie[c] * phM[c] * dM);
    }
  }
  const E = 20;
  return [sum[0] * E, sum[1] * E, sum[2] * E];
}

/** Colour of the Sun's own disc after its light crosses the air (why sunsets look red). */
export function sunColor(sky: Sky | null, sunDir: V3): V3 {
  if (!sky) return [1, 1, 1];
  const o: V3 = [0, sky.planetR + 2, 0];
  const tMax = raySphere(o, sunDir, sky.atmoR), n = 16, ds = tMax / n;
  let odR = 0, odM = 0, odO = 0; const oz = sky.ozone || [0, 0, 0];
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) * ds, p: V3 = [sunDir[0] * t, o[1] + sunDir[1] * t, sunDir[2] * t];
    const h = Math.max(0, len3(p) - sky.planetR);
    odR += Math.exp(-h / sky.hR) * ds; odM += Math.exp(-h / sky.hM) * ds; odO += ozoneAt(h) * ds;
  }
  return [0, 1, 2].map(c => Math.exp(-(sky.rayleigh[c] * odR + (sky.mie[c] + sky.mieAbs[c]) * odM + oz[c] * odO))) as V3;
}
