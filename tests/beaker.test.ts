import { describe, it, expect } from 'vitest';
import { simulate, talcToMu, seeded, freePath, unscatteredShare, hgTurn, tracePhoton, GEOM } from '../src/sims/beaker-mc';

describe('atmosphere in a beaker (Monte Carlo)', () => {
  it('with no talc, about 100% of the light reaches the ceiling', () => {
    const r = simulate(0, 2000, seeded(1));
    expect(r.top).toBeGreaterThan(0.99);
  });
  it('more talc lets less light through to the ceiling', () => {
    let prev = 1.01;
    for (const a of [0, 15, 30, 50, 75, 100]) {
      const r = simulate(talcToMu(a), 4000, seeded(7 + a));
      expect(r.top).toBeLessThan(prev);
      prev = r.top;
    }
  });
  it('presets match the class experiment: a little lets part through, a lot lets almost none through', () => {
    const little = simulate(talcToMu(25), 6000, seeded(3)).top;
    expect(little).toBeGreaterThan(0.4); expect(little).toBeLessThan(0.75);
    expect(simulate(talcToMu(100), 6000, seeded(4)).top).toBeLessThan(0.04);
  });
  it('no light is lost: top + sides + bottom = 100%', () => {
    const r = simulate(talcToMu(60), 3000, seeded(5));
    expect(r.top + r.side + r.bottom).toBeCloseTo(1, 9);
  });
  it('free paths follow the Beer-Lambert law used in physics.ts', () => {
    const mu = 2.5, s = 0.4, rnd = seeded(11); let survive = 0; const N = 40000;
    for (let i = 0; i < N; i++) if (freePath(mu, rnd()) > s) survive++;
    expect(survive / N).toBeCloseTo(unscatteredShare(mu, s), 2);
  });
  it('un-scattered share of the beam at the surface matches transmitted(density, path)', () => {
    const mu = 1.2, rnd = seeded(12); let straight = 0; const N = 20000;
    for (let i = 0; i < N; i++) { const p = tracePhoton(mu, rnd, GEOM, false); if (p.scatters === 0 && p.exit === 'top') straight++; }
    // the torch beam is almost vertical, so its path is about the water height
    expect(straight / N).toBeCloseTo(unscatteredShare(mu, GEOM.h), 1);
  });
  it('talc scatters forwards on average (mean cosine about g)', () => {
    const rnd = seeded(13); let s = 0; const N = 40000;
    for (let i = 0; i < N; i++) s += Math.cos(hgTurn(0.6, rnd()));
    expect(s / N).toBeCloseTo(0.6, 1);
  });
});
