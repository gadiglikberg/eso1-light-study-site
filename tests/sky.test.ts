import { describe, it, expect } from 'vitest';
import { skyPixel, sunDisc, toneMap, skyLinear, starVisibility, luma, colourName } from '../src/sims/sky-view';

describe('sky explorer display colours (tone mapped physics)', () => {
  it('Earth: blue sky at noon, red near a setting Sun, red Sun at sunset', () => {
    const noon = skyPixel('earth', 50, 180, 60);
    expect(noon[2]).toBeGreaterThan(noon[0] * 1.3);
    const set = skyPixel('earth', 2, 3, 1);
    expect(set[0]).toBeGreaterThan(set[2]);
    const s = sunDisc('earth', 1).rgb; expect(s[0]).toBeGreaterThan(s[2] * 3);
    expect(colourName(noon)).toMatch(/blue/);
  });
  it('Mars: tan day sky, bluish glow near a low Sun', () => {
    const day = skyPixel('mars', 40, 120, 60);
    expect(day[0]).toBeGreaterThan(day[2]);
    const glow = skyPixel('mars', 4, 2, 3);
    expect(glow[2]).toBeGreaterThan(glow[0]);
  });
  it('Moon: black sky with the Sun up, stars visible; no stars in a bright Earth sky', () => {
    expect(skyPixel('moon', 40, 30, 50)).toEqual([0, 0, 0]);
    expect(starVisibility(luma(skyLinear('moon', 40, 30, 50)))).toBe(1);
    expect(starVisibility(luma(skyLinear('earth', 60, 90, 30)))).toBe(0);
  });
  it('tone mapping keeps the hue of the physics colour', () => {
    const c: [number, number, number] = [0.1, 0.2, 0.4], t = toneMap(c, 1.5).map(x => Math.pow(x, 2.2));
    expect(t[1] / t[0]).toBeCloseTo(2, 5); expect(t[2] / t[0]).toBeCloseTo(4, 5);
  });
});
