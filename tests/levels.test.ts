import { describe, it, expect } from 'vitest';
import { LEVELS, isHit } from '../src/sims/mirror-levels';

/** Brute force: try every angle combination (1 degree steps for one or two mirrors, 2 degrees for three). */
function solutions(levelIndex: number): number[][] {
  const lv = LEVELS[levelIndex];
  const n = lv.mirrors.length, step = n > 2 ? 2 : 1;
  const found: number[][] = [];
  const angles: number[] = new Array(n).fill(0);
  const rec = (i: number) => {
    if (i === n) { if (isHit(lv, angles)) found.push(angles.slice()); return; }
    for (let a = 0; a < 180; a += step) { angles[i] = a; rec(i + 1); }
  };
  rec(0);
  return found;
}

describe('mirror puzzle levels', () => {
  it('has five levels with one to three mirrors', () => {
    expect(LEVELS.length).toBe(5);
    for (const lv of LEVELS) { expect(lv.mirrors.length).toBeGreaterThanOrEqual(1); expect(lv.mirrors.length).toBeLessThanOrEqual(3); }
  });
  LEVELS.forEach((lv, i) => {
    it(`level ${i + 1} can be solved and does not start solved`, () => {
      expect(solutions(i).length).toBeGreaterThan(0);
      expect(isHit(lv, lv.mirrors.map(m => m.angle))).toBe(false);
    });
  });
});
