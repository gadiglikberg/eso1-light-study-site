import { describe, it, expect } from 'vitest';
import * as P from '../src/physics';

describe('reflection', () => {
  it('angle of reflection equals angle of incidence', () => {
    const n = P.v(0, 1);
    for (let a = 5; a < 90; a += 5) {
      const d = P.v(Math.sin((a * Math.PI) / 180), -Math.cos((a * Math.PI) / 180));
      const r = P.reflect(d, n);
      expect(P.angleFromNormal(r, n)).toBeCloseTo(a, 6);
      expect(P.angleFromNormal(d, n)).toBeCloseTo(a, 6);
      expect(r.y).toBeGreaterThan(0);
    }
  });
  it('a beam bounces off a mirror and stops at a wall', () => {
    const segs: P.Segment[] = [
      { a: P.v(0, 100), b: P.v(200, 100), kind: 'mirror' },
      { a: P.v(200, -100), b: P.v(200, 200), kind: 'wall' },
    ];
    const pts = P.traceRay(P.v(0, 0), P.v(1, 1), segs);
    expect(pts.length).toBe(3);
    expect(pts[1].x).toBeCloseTo(100); expect(pts[1].y).toBeCloseTo(100);
    expect(pts[2].x).toBeCloseTo(200); expect(pts[2].y).toBeCloseTo(0);
  });
});

describe('shadows', () => {
  const f = (half: number, y: number) => P.litFraction(0, 0, half, 100, 0, 10, 200, y);
  it('a point lamp gives a sharp shadow: only fully lit or fully dark', () => {
    for (let y = -100; y <= 100; y += 1) expect([0, 1]).toContain(f(0, y));
    expect(f(0, 0)).toBe(0); expect(f(0, 19)).toBe(0); expect(f(0, 21)).toBe(1);
  });
  it('a wide lamp gives a dark core with a blurred edge', () => {
    expect(f(8, 0)).toBe(0);
    const edge = f(8, 20);
    expect(edge).toBeGreaterThan(0.05); expect(edge).toBeLessThan(0.95);
    expect(f(8, 60)).toBe(1);
  });
});

describe('eclipses', () => {
  it('disc coverage limits', () => {
    expect(P.discCoverage(1, 1, 0)).toBe(1);
    expect(P.discCoverage(1, 1, 2)).toBe(0);
    expect(P.discCoverage(1, 0.5, 0)).toBeCloseTo(0.25);
    expect(P.discCoverage(1, 1, 1)).toBeCloseTo(0.391, 2);
  });
  it('without orbit tilt every new Moon gives a solar eclipse and every full Moon a lunar one', () => {
    for (let node = 0; node < 360; node += 30) {
      expect(P.bestSolarEclipse(P.moonPos(0, node, false)).hidden).toBeGreaterThan(0.9);
      expect(P.lunarEclipse(P.moonPos(180, node, false))).toBeGreaterThan(0.99);
    }
  });
  it('with tilt, eclipses happen only when the Moon crosses the plane of Earth\'s orbit', () => {
    expect(P.bestSolarEclipse(P.moonPos(0, 0, true)).hidden).toBeGreaterThan(0.9);
    expect(P.bestSolarEclipse(P.moonPos(0, 90, true)).hidden).toBe(0);
    expect(P.lunarEclipse(P.moonPos(180, 180, true))).toBeGreaterThan(0.99);
    expect(P.lunarEclipse(P.moonPos(180, 90, true))).toBe(0);
  });
  it('a nearer Moon gives a total eclipse, a farther Moon a ring', () => {
    expect(P.bestSolarEclipse(P.moonPos(0, 0, true, 5.8)).hidden).toBeGreaterThan(0.999);
    const far = P.bestSolarEclipse(P.moonPos(0, 0, true, 7.2)).hidden;
    expect(far).toBeGreaterThan(0.5); expect(far).toBeLessThan(0.99);
  });
  it('no eclipse at quarter Moon; phases follow the angle', () => {
    expect(P.bestSolarEclipse(P.moonPos(90, 0, false)).hidden).toBe(0);
    expect(P.moonLitFraction(0)).toBeCloseTo(0); expect(P.moonLitFraction(90)).toBeCloseTo(0.5); expect(P.moonLitFraction(180)).toBeCloseTo(1);
  });
});

describe('scattering and skies', () => {
  const dir = (elevDeg: number, azDeg = 0): P.V3 => {
    const e = (elevDeg * Math.PI) / 180, a = (azDeg * Math.PI) / 180;
    return [Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a)];
  };
  it('more particles let less light straight through', () => {
    expect(P.transmitted(0, 1)).toBe(1);
    expect(P.transmitted(2, 1)).toBeLessThan(P.transmitted(1, 1));
  });
  it('Earth sky is blue at noon', () => {
    const c = P.skyColor(P.SKIES.earth, dir(40, 180), dir(70));
    expect(c[2]).toBeGreaterThan(c[0] * 1.5); expect(c[2]).toBeGreaterThan(c[1]);
  });
  it('Earth sunset is red near the Sun, and the Sun itself reddens', () => {
    const c = P.skyColor(P.SKIES.earth, dir(2, 4), dir(1));
    expect(c[0]).toBeGreaterThan(c[2]);
    const s = P.sunColor(P.SKIES.earth, dir(1));
    expect(s[0]).toBeGreaterThan(s[2] * 3);
    const noon = P.sunColor(P.SKIES.earth, dir(80));
    expect(noon[2]).toBeGreaterThan(0.6);
  });
  it('the Moon has no air, so its sky is black', () => {
    expect(P.skyColor(P.SKIES.moon, dir(40), dir(60))).toEqual([0, 0, 0]);
  });
  it('Mars daytime sky is tan (more red than blue); its sunset glow near the Sun is bluer than its day sky', () => {
    const day = P.skyColor(P.SKIES.mars, dir(40, 180), dir(60));
    expect(day[0]).toBeGreaterThan(day[2]);
    const set = P.skyColor(P.SKIES.mars, dir(4, 3), dir(2));
    expect(set[2] / set[0]).toBeGreaterThan(day[2] / day[0]);
  });
});
