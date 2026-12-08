// Pure Monte Carlo model for "atmosphere in a beaker" (2D side view, model units).
// Each photon starts in the torch beam at the bottom of the water going up. It flies a random free path,
// then a talc grain scatters it into a new direction. No absorption: light only changes direction.
import { transmitted } from '../physics';

export type BeakerGeom = {
  /** Inner width of the beaker (x from -w/2 to w/2). */ w: number;
  /** Height of the water (y from 0 at the bottom to h at the surface). */ h: number;
  /** Half width of the torch beam where it enters the water. */ beamHalf: number;
  /** Half angle of the torch beam spread, radians. */ spread: number;
  /** Forward bias of scattering by talc grains (2D Henyey-Greenstein g). */ g: number;
};
export const GEOM: BeakerGeom = { w: 1, h: 1.25, beamHalf: 0.11, spread: 0.035, g: 0.6 };

export type Exit = 'top' | 'side' | 'bottom';
export type Photon = {
  exit: Exit;
  /** Polyline of the path as x0,y0,x1,y1,... (only when recorded). */
  path: number[];
  /** Exit point and direction. */
  x: number; y: number; dx: number; dy: number;
  scatters: number;
};

/** Random free path for scattering coefficient mu (per model unit). Its survival curve is exactly
 *  `transmitted(mu, s)` (Beer-Lambert): P(path > s) = exp(-mu s). */
export function freePath(mu: number, u: number): number {
  return mu > 0 ? -Math.log(1 - u) / mu : Infinity;
}
/** Probability that a photon goes at least `s` without scattering (same law, from physics.ts). */
export const unscatteredShare = (mu: number, s: number) => transmitted(mu, s);

/** Turn angle for one scattering event: 2D Henyey-Greenstein (wrapped Cauchy), mean cos = g. */
export function hgTurn(g: number, u: number): number {
  if (Math.abs(g) < 1e-6) return 2 * Math.PI * (u - 0.5);
  return 2 * Math.atan(((1 - g) / (1 + g)) * Math.tan(Math.PI * (u - 0.5)));
}

/** Map the "Amount of talc" slider (0..100) to the scattering coefficient. */
export const talcToMu = (amount: number) => (amount <= 0 ? 0 : 0.54 * (Math.exp(0.0419 * amount) - 1));

export function tracePhoton(mu: number, rnd: () => number, geom: BeakerGeom = GEOM, record = true, maxScatter = 4000): Photon {
  const half = geom.w / 2;
  let x = (rnd() * 2 - 1) * geom.beamHalf, y = 0;
  const a0 = (rnd() * 2 - 1) * geom.spread;
  let dx = Math.sin(a0), dy = Math.cos(a0);
  const path: number[] = record ? [x, y] : [];
  let n = 0;
  for (;;) {
    const s = freePath(mu, rnd());
    // distance to the walls along the current direction
    const tTop = dy > 0 ? (geom.h - y) / dy : Infinity;
    const tBot = dy < 0 ? -y / dy : Infinity;
    const tSide = dx > 0 ? (half - x) / dx : dx < 0 ? (-half - x) / dx : Infinity;
    const tWall = Math.min(tTop, tBot, tSide);
    if (s >= tWall || n >= maxScatter) {
      const t = Math.min(tWall, 1e3);
      x += dx * t; y += dy * t;
      if (record) path.push(x, y);
      const exit: Exit = tWall === tTop ? 'top' : tWall === tBot ? 'bottom' : 'side';
      return { exit: n >= maxScatter ? 'side' : exit, path, x, y, dx, dy, scatters: n };
    }
    x += dx * s; y += dy * s; n++;
    if (record) path.push(x, y);
    const turn = hgTurn(geom.g, rnd());
    const c = Math.cos(turn), sn = Math.sin(turn);
    const ndx = dx * c - dy * sn, ndy = dx * sn + dy * c;
    dx = ndx; dy = ndy;
  }
}

/** Shares of light leaving through the top (towards the ceiling), the sides and the bottom. */
export function simulate(mu: number, n: number, rnd: () => number = Math.random, geom: BeakerGeom = GEOM) {
  let top = 0, side = 0, bottom = 0;
  for (let i = 0; i < n; i++) {
    const p = tracePhoton(mu, rnd, geom, false);
    if (p.exit === 'top') top++; else if (p.exit === 'side') side++; else bottom++;
  }
  return { top: top / n, side: side / n, bottom: bottom / n };
}

/** Small seeded random generator (mulberry32) for repeatable tests. */
export function seeded(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
