// Pure helpers for the Eclipse studio (no DOM, no WebGL). Every number comes from src/physics.ts.
import {
  ECL, SUN, moonPos, sunHiddenAt, bestSolarEclipse, lunarEclipse, moonLitFraction,
  sub3, len3, dot3, norm3, clamp, type V3,
} from '../../physics';

export const D2R = Math.PI / 180;
export const cross3 = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const scale3 = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
export const add3 = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

/** Wrap an angle in degrees to 0..360. */
export const wrap360 = (d: number) => ((d % 360) + 360) % 360;

/** Name of the Moon's phase for an orbit angle (0 = new Moon, 180 = full Moon). */
export function phaseName(phaseDeg: number): string {
  const names = ['New Moon', 'Waxing crescent', 'First quarter', 'Waxing gibbous', 'Full Moon', 'Waning gibbous', 'Last quarter', 'Waning crescent'];
  return names[Math.floor(wrap360(phaseDeg + 22.5) / 45) % 8];
}

/** Words for the Moon distance slider (no numbers, no units). */
export function distWord(dist: number): string {
  if (dist < 6.1) return 'near';
  if (dist <= 6.7) return 'middle';
  return 'far';
}

/** Words for the time of year slider: is the line where the orbits cross pointing at the Sun? */
export function seasonWord(nodeDeg: number, tiltOn: boolean): string {
  if (!tiltOn) return 'any time works';
  return Math.abs(Math.sin(nodeDeg * D2R)) < Math.sin(16 * D2R) ? 'eclipse season' : 'between eclipse seasons';
}

/** Apparent angular radii of Sun and Moon and their separation, seen from point p (same maths as sunHiddenAt). */
export function angularAt(p: V3, m: V3): { sunR: number; moonR: number; sep: number } {
  const ps = sub3(SUN, p), pm = sub3(m, p);
  const sunR = Math.asin(clamp(ECL.sunR / len3(ps), 0, 1));
  const moonR = Math.asin(clamp(ECL.moonR / len3(pm), 0, 1));
  const sep = Math.acos(clamp(dot3(norm3(ps), norm3(pm)), -1, 1));
  return { sunR, moonR, sep };
}

/** A place on the Earth's surface from latitude / longitude in degrees. Longitude 0 faces the Sun (-x). */
export function placeFromLatLon(lat: number, lon: number): V3 {
  const la = lat * D2R, lo = lon * D2R;
  return [-Math.cos(la) * Math.cos(lo), Math.sin(la), Math.cos(la) * Math.sin(lo)];
}
export function latLonOf(p: V3): [number, number] {
  const n = norm3(p);
  return [Math.asin(clamp(n[1], -1, 1)) / D2R, Math.atan2(n[2], -n[0]) / D2R];
}

export type GroundView = {
  /** Height of the Sun's centre above the horizon (radians); negative = below. */
  sunAlt: number; moonAlt: number;
  sunR: number; moonR: number; sep: number;
  /** Moon centre offset from the Sun centre in the sky (radians); x to the right, y up. */
  dx: number; dy: number;
  /** Fraction of the Sun hidden by the Moon here (sunHiddenAt). */
  hidden: number;
};

/** What an observer standing at `place` (unit vector on the Earth) sees when looking at the Sun. */
export function groundView(place: V3, m: V3): GroundView {
  const up0 = norm3(place);
  const p = scale3(up0, ECL.earthR);
  const f = norm3(sub3(SUN, p)), md = norm3(sub3(m, p));
  const sunAlt = Math.asin(clamp(dot3(up0, f), -1, 1));
  const moonAlt = Math.asin(clamp(dot3(up0, md), -1, 1));
  // screen "up" = the zenith projected across the Sun direction; fall back to north if the Sun is overhead
  let up = sub3(up0, scale3(f, dot3(up0, f)));
  if (len3(up) < 1e-6) up = sub3([0, 1, 0], scale3(f, f[1]));
  up = norm3(up);
  const right = norm3(cross3(f, up));
  const { sunR, moonR, sep } = angularAt(p, m);
  const tx = dot3(md, right), ty = dot3(md, up), tl = Math.hypot(tx, ty);
  const dx = tl > 1e-12 ? (tx / tl) * sep : 0, dy = tl > 1e-12 ? (ty / tl) * sep : 0;
  return { sunAlt, moonAlt, sunR, moonR, sep, dx, dy, hidden: sunHiddenAt(p, SUN, ECL.sunR, m, ECL.moonR) };
}

export type EclipseState = { phase: number; node: number; tilt: boolean; dist: number; place: V3 };

export type Analysis = {
  moon: V3;
  best: { hidden: number; point: V3 };
  /** Moon smaller than the Sun and fully inside it at the best point: a ring. */
  ring: boolean;
  lunar: number;
  ground: GroundView;
  /** Sun hidden at the student's place, counted only when the Sun is up there. */
  placeHidden: number;
  kind: 'total-solar' | 'ring' | 'partial-solar' | 'total-lunar' | 'partial-lunar' | 'miss-solar' | 'miss-lunar' | 'none';
  status: string;
  detail: string;
  goals: Record<'eclipse-total' | 'eclipse-partial' | 'eclipse-ring' | 'eclipse-fullmoon' | 'eclipse-lunar', boolean>;
};

export function analyse(s: EclipseState): Analysis {
  const moon = moonPos(s.phase, s.node, s.tilt, s.dist);
  const best = bestSolarEclipse(moon);
  const lunar = lunarEclipse(moon);
  const ground = groundView(s.place, moon);
  const placeHidden = ground.sunAlt > -ground.sunR ? ground.hidden : 0;
  // Ring: decided on the shadow axis (the line Sun -> Moon). It must meet the Earth, and from that
  // point the Moon must look smaller than the Sun. Using the axis keeps the label stable as the Moon moves.
  let ring = false;
  if (best.hidden > 0 && best.hidden < 0.999) {
    const ax = sub3(moon, SUN), al = Math.hypot(ax[0], ax[1], ax[2]), d: V3 = [ax[0] / al, ax[1] / al, ax[2] / al];
    const b = moon[0] * d[0] + moon[1] * d[1] + moon[2] * d[2], c = moon[0] ** 2 + moon[1] ** 2 + moon[2] ** 2 - 1, disc = b * b - c;
    if (disc >= 0) {
      const t = -b - Math.sqrt(disc);
      if (t > 0) { const a = angularAt([moon[0] + d[0] * t, moon[1] + d[1] * t, moon[2] + d[2] * t], moon); ring = a.moonR < a.sunR; }
    }
  }
  // Lunar eclipse: look at the whole Moon, not only its centre. Sample points around its edge.
  let limbMin = 1, limbMax = 0;
  {
    const ml = Math.hypot(moon[0], moon[1], moon[2]), f: V3 = [moon[0] / ml, moon[1] / ml, moon[2] / ml];
    let e1: V3 = [f[2], 0, -f[0]]; const l1 = Math.hypot(e1[0], e1[1], e1[2]) || 1; e1 = [e1[0] / l1, e1[1] / l1, e1[2] / l1];
    const e2: V3 = [f[1] * e1[2] - f[2] * e1[1], f[2] * e1[0] - f[0] * e1[2], f[0] * e1[1] - f[1] * e1[0]];
    for (let k = 0; k < 24; k++) {
      const a = (k * Math.PI) / 12, ca = ECL.moonR * Math.cos(a), sa = ECL.moonR * Math.sin(a);
      const h = sunHiddenAt([moon[0] + e1[0] * ca + e2[0] * sa, moon[1] + e1[1] * ca + e2[1] * sa, moon[2] + e1[2] * ca + e2[2] * sa], SUN, ECL.sunR, [0, 0, 0], ECL.earthR);
      limbMin = Math.min(limbMin, h); limbMax = Math.max(limbMax, h);
    }
  }
  const totalLunar = lunar >= 0.999 && limbMin >= 0.999, someInFull = limbMax >= 0.999 || lunar >= 0.999;
  const ph = wrap360(s.phase);
  const nearNew = Math.cos(ph * D2R) > Math.cos(35 * D2R), nearFull = Math.cos(ph * D2R) < -Math.cos(35 * D2R);
  const side = moon[1] > 0 ? 'above' : 'below';
  let kind: Analysis['kind'], status: string, detail: string;
  if (best.hidden >= 0.999) {
    kind = 'total-solar'; status = 'Total solar eclipse somewhere on Earth';
    detail = 'The Sun, the Moon and the Earth are in a line. The Moon\'s full shadow touches the Earth.';
  } else if (ring) {
    kind = 'ring'; status = 'Ring-shaped (annular) solar eclipse';
    detail = 'The Moon is a bit too far away, so it looks smaller than the Sun. A ring of Sun stays visible.';
  } else if (best.hidden > 0) {
    kind = 'partial-solar'; status = 'Partial solar eclipse somewhere on Earth';
    detail = 'Only the Moon\'s partial shadow touches the Earth. The Moon hides part of the Sun.';
  } else if (totalLunar) {
    kind = 'total-lunar'; status = 'Total lunar eclipse';
    detail = 'The Moon is inside the Earth\'s full shadow. Light bent by our air makes it look red.';
  } else if (someInFull) {
    kind = 'partial-lunar'; status = 'Partial lunar eclipse';
    detail = 'Part of the Moon is inside the Earth\'s full shadow.';
  } else if (lunar > 0.005 || limbMax > 0.05) {
    kind = 'miss-lunar'; status = 'No clear eclipse: the Moon is only in the Earth\'s partial shadow';
    detail = 'The Moon looks only a little darker.';
  } else if (nearNew) {
    kind = 'miss-solar'; status = 'No eclipse: the Moon\'s shadow misses the Earth';
    detail = s.tilt ? `The orbit is tilted, so the Moon passes ${side} the line from the Sun to the Earth.` : 'The Moon is not exactly between the Sun and the Earth.';
  } else if (nearFull) {
    kind = 'miss-lunar'; status = 'No eclipse: the Moon misses the Earth\'s shadow';
    detail = s.tilt ? `The orbit is tilted, so the Moon passes ${side} the Earth's shadow.` : 'The Moon is not exactly behind the Earth.';
  } else {
    kind = 'none'; status = 'No eclipse';
    detail = 'The Sun, the Earth and the Moon are not in a line.';
  }
  const goals = {
    'eclipse-total': best.hidden >= 0.999,
    // partial: part of the Sun hidden at your place, and not a ring seen from there
    'eclipse-partial': ground.sunAlt > 0 && placeHidden > 0.1 && placeHidden < 0.9 && !(ground.moonR < ground.sunR && ground.sep + ground.moonR <= ground.sunR),
    'eclipse-ring': ring && best.hidden > 0.55,
    'eclipse-fullmoon': Math.abs(ph - 180) <= 5 && lunar === 0 && limbMax < 0.05,
    'eclipse-lunar': totalLunar,
  };
  return { moon, best, ring, lunar, ground, placeHidden, kind, status, detail, goals };
}

/** Shadow cone sizes behind a ball (centre c, radius r) lit by the model Sun. */
export function shadowCones(c: V3, r: number) {
  const axis = norm3(sub3(c, SUN));
  const D = len3(sub3(c, SUN));
  const umbraLen = (r * D) / (ECL.sunR - r);           // full shadow ends at a point
  const penumbraSlope = (ECL.sunR + r) / D;             // partial shadow widens with distance
  return { axis, umbraLen, penumbraRadiusAt: (x: number) => r + x * penumbraSlope, umbraRadiusAt: (x: number) => Math.abs(r * (1 - x / umbraLen)) };
}

export { moonLitFraction };

// ---------- The Moon's dark "seas" (maria) as seen from Earth, shared by the 3D shader and the 2D view ----------
// [latitude, longitude (east = right as seen from Earth), radius] in degrees. Rough shapes of the real near side.
export const MARIA: [number, number, number][] = [
  [33, -16, 17], [12, -56, 19], [32, -48, 13], [-6, -44, 12], [28, 17, 10], [8, 30, 11], [2, 22, 7],
  [17, 59, 8], [-7, 51, 9], [-15, 35, 5.5], [-21, -17, 10], [-24, -39, 6], [56, -18, 6], [57, 6, 6],
  [55, 30, 5], [13, 4, 4.5], [-10, -23, 5.5], [7, -31, 7], [-2, -10, 6], [40, -40, 6],
];
/** Bright young craters (Tycho, Copernicus, Kepler, Aristarchus). */
export const BRIGHT: [number, number, number][] = [[-43, -11, 1.8], [10, -20, 1.6], [8, -38, 1.1], [24, -47, 1.0]];
/** Unit vector in the Moon's own frame: z towards the Earth, y north, x right (east) as seen from Earth. */
export const selenoDir = (lat: number, lon: number): V3 => [Math.cos(lat * D2R) * Math.sin(lon * D2R), Math.sin(lat * D2R), Math.cos(lat * D2R) * Math.cos(lon * D2R)];

// Small value noise used for the 2D Moon picture.
function hash3(x: number, y: number, z: number) {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
export function vnoise(x: number, y: number, z: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  const c = (dx: number, dy: number, dz: number) => hash3(xi + dx, yi + dy, zi + dz);
  return l(l(l(c(0, 0, 0), c(1, 0, 0), u), l(c(0, 1, 0), c(1, 1, 0), u), v), l(l(c(0, 0, 1), c(1, 0, 1), u), l(c(0, 1, 1), c(1, 1, 1), u), v), w) * 2 - 1;
}
const MARIA_DIRS = MARIA.map(([la, lo, r]) => ({ d: selenoDir(la, lo), r: r * D2R }));
const BRIGHT_DIRS = BRIGHT.map(([la, lo, r]) => ({ d: selenoDir(la, lo), r: r * D2R }));
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** Brightness of the Moon's surface (0..1) in direction d of its own frame. */
export function moonAlbedo(d: V3): number {
  const n1 = vnoise(d[0] * 3 + 7, d[1] * 3, d[2] * 3), n2 = vnoise(d[0] * 13, d[1] * 13 + 3, d[2] * 13);
  const dw = norm3([d[0] + 0.09 * vnoise(d[0] * 4 + 1, d[1] * 4, d[2] * 4), d[1] + 0.09 * vnoise(d[0] * 4 + 11, d[1] * 4, d[2] * 4), d[2] + 0.09 * vnoise(d[0] * 4 + 21, d[1] * 4, d[2] * 4)]);
  let mare = 0;
  for (const m of MARIA_DIRS) {
    const ang = Math.acos(clamp(dot3(dw, m.d), -1, 1));
    mare = Math.max(mare, smooth(m.r * 1.35, m.r * 0.55, ang));
  }
  mare *= 0.85 + 0.15 * vnoise(d[0] * 9, d[1] * 9 + 5, d[2] * 9);
  let bright = 0;
  for (const b of BRIGHT_DIRS) bright = Math.max(bright, smooth(b.r * 2.5, b.r * 0.4, Math.acos(clamp(dot3(d, b.d), -1, 1))));
  const a = 0.66 - 0.32 * mare + 0.06 * n2 + 0.04 * n1;
  return clamp(a + 0.3 * bright, 0, 1);
}
