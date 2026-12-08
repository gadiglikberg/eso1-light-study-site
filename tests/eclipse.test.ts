import { describe, it, expect } from 'vitest';
import * as P from '../src/physics';
import { analyse, groundView, phaseName, distWord, seasonWord, placeFromLatLon, latLonOf, angularAt, shadowCones, moonAlbedo, selenoDir, wrap360 } from '../src/sims/eclipse/model';

const st = (phase: number, node: number, dist = 6.4, tilt = true, place: P.V3 = [-1, 0, 0]) => ({ phase, node, dist, tilt, place });

describe('eclipse studio: names and words', () => {
  it('names the eight phases', () => {
    expect(phaseName(0)).toBe('New Moon');
    expect(phaseName(359)).toBe('New Moon');
    expect(phaseName(45)).toBe('Waxing crescent');
    expect(phaseName(90)).toBe('First quarter');
    expect(phaseName(135)).toBe('Waxing gibbous');
    expect(phaseName(180)).toBe('Full Moon');
    expect(phaseName(225)).toBe('Waning gibbous');
    expect(phaseName(270)).toBe('Last quarter');
    expect(phaseName(315)).toBe('Waning crescent');
    expect(wrap360(-10)).toBe(350);
  });
  it('uses words, not numbers, for distance and time of year', () => {
    expect(distWord(5.6)).toBe('near'); expect(distWord(6.4)).toBe('middle'); expect(distWord(7.2)).toBe('far');
    expect(seasonWord(0, true)).toBe('eclipse season'); expect(seasonWord(180, true)).toBe('eclipse season');
    expect(seasonWord(90, true)).toBe('between eclipse seasons'); expect(seasonWord(90, false)).toBe('any time works');
  });
  it('converts places both ways; longitude 0 faces the Sun', () => {
    expect(placeFromLatLon(0, 0)).toEqual([-1, 0, 0].map(x => x + 0) as P.V3);
    const [la, lo] = latLonOf(placeFromLatLon(40, -30));
    expect(la).toBeCloseTo(40); expect(lo).toBeCloseTo(-30);
  });
});

describe('eclipse studio: the view from your place agrees with physics.ts', () => {
  it('hidden fraction equals discCoverage of the drawn sizes and separation', () => {
    for (const [phase, node, dist] of [[0, 0, 5.8], [2, 0, 6.4], [0, 10, 7.2], [358, 350, 6.0]]) {
      const m = P.moonPos(phase, node, true, dist);
      for (const place of [[-1, 0, 0], placeFromLatLon(10, 5), placeFromLatLon(-20, -10)] as P.V3[]) {
        const g = groundView(place, m);
        expect(g.hidden).toBeCloseTo(P.sunHiddenAt(place, P.SUN, P.ECL.sunR, m, P.ECL.moonR), 12);
        expect(P.discCoverage(g.sunR, g.moonR, Math.hypot(g.dx, g.dy))).toBeCloseTo(g.hidden, 9);
      }
    }
  });
  it('the Sun is overhead at the point facing it and below the horizon on the far side', () => {
    const m = P.moonPos(90, 0, true);
    expect(groundView([-1, 0, 0], m).sunAlt).toBeCloseTo(Math.PI / 2, 3);
    expect(groundView([1, 0, 0], m).sunAlt).toBeLessThan(0);
  });
  it('a Moon below the plane of the orbit appears below the Sun for an observer at the equator', () => {
    const m = P.moonPos(0, 90, true); // new Moon, passes below
    const g = groundView(placeFromLatLon(0, 0), m);
    expect(g.dy).toBeLessThan(0); expect(Math.abs(g.dx)).toBeLessThan(1e-6);
  });
  it('the Moon looks bigger than the Sun when near and smaller when far', () => {
    expect(angularAt([-1, 0, 0], P.moonPos(0, 0, true, 5.8)).moonR).toBeGreaterThan(angularAt([-1, 0, 0], P.moonPos(0, 0, true, 5.8)).sunR);
    expect(angularAt([-1, 0, 0], P.moonPos(0, 0, true, 7.2)).moonR).toBeLessThan(angularAt([-1, 0, 0], P.moonPos(0, 0, true, 7.2)).sunR);
  });
});

describe('eclipse studio: status and tasks', () => {
  it('total solar eclipse (phase 0, node 0, near Moon)', () => {
    const a = analyse(st(0, 0, 5.8));
    expect(a.kind).toBe('total-solar'); expect(a.goals['eclipse-total']).toBe(true);
    expect(a.goals['eclipse-ring']).toBe(false);
    expect(a.placeHidden).toBe(1);
  });
  it('ring-shaped eclipse with a far Moon', () => {
    const a = analyse(st(0, 0, 7.2));
    expect(a.kind).toBe('ring'); expect(a.goals['eclipse-ring']).toBe(true); expect(a.goals['eclipse-total']).toBe(false);
    expect(a.best.hidden).toBeGreaterThan(0.6); expect(a.best.hidden).toBeLessThan(0.99);
  });
  it('the shadow misses the Earth when the orbit crossing is not lined up with the Sun', () => {
    const a = analyse(st(0, 90));
    expect(a.kind).toBe('miss-solar'); expect(a.status).toBe("No eclipse: the Moon's shadow misses the Earth");
    expect(Object.values(a.goals).some(Boolean)).toBe(false);
  });
  it('total lunar eclipse at phase 180, node 180', () => {
    const a = analyse(st(180, 180));
    expect(a.kind).toBe('total-lunar'); expect(a.goals['eclipse-lunar']).toBe(true); expect(a.goals['eclipse-fullmoon']).toBe(false);
  });
  it('full Moon with no lunar eclipse', () => {
    const a = analyse(st(180, 90));
    expect(a.kind).toBe('miss-lunar'); expect(a.goals['eclipse-fullmoon']).toBe(true);
    expect(analyse(st(170, 90)).goals['eclipse-fullmoon']).toBe(false);
  });
  it('partial eclipse at your place when the place is in the partial shadow', () => {
    const m = P.moonPos(0, 0, true, 6.4);
    // walk away from the shadow centre until about half the Sun is hidden
    let found = false;
    for (let lat = 0; lat < 40 && !found; lat += 1) {
      const place = placeFromLatLon(lat, 0);
      const h = P.sunHiddenAt(place, P.SUN, P.ECL.sunR, m, P.ECL.moonR);
      if (h > 0.3 && h < 0.7) { expect(analyse(st(0, 0, 6.4, true, place)).goals['eclipse-partial']).toBe(true); found = true; }
    }
    expect(found).toBe(true);
    expect(analyse(st(0, 0, 6.4, true, [1, 0, 0])).goals['eclipse-partial']).toBe(false); // night side
    expect(analyse(st(0, 0, 7.2)).goals['eclipse-partial']).toBe(false); // a ring at your place is not a partial eclipse
  });
  it('no tilt: every new Moon makes a solar eclipse', () => {
    for (let node = 0; node < 360; node += 45) expect(analyse(st(0, node, 6.4, false)).best.hidden).toBeGreaterThan(0.9);
  });
});

describe('eclipse studio: helpers', () => {
  it('shadow cones: the Moon\'s full shadow is about as long as the Earth-Moon gap; the Earth\'s is much longer', () => {
    const m = P.moonPos(0, 0, true, 6.4);
    const c = shadowCones(m, P.ECL.moonR);
    expect(c.umbraLen).toBeGreaterThan(5); expect(c.umbraLen).toBeLessThan(6);
    expect(c.umbraRadiusAt(0)).toBeCloseTo(P.ECL.moonR); expect(c.penumbraRadiusAt(5)).toBeGreaterThan(P.ECL.moonR);
    expect(shadowCones([0, 0, 0], P.ECL.earthR).umbraLen).toBeGreaterThan(15);
  });
  it('the Moon map has dark seas and bright highlands', () => {
    const sea = moonAlbedo(selenoDir(33, -16)), highland = moonAlbedo(selenoDir(-60, 40));
    expect(sea).toBeLessThan(highland);
    expect(sea).toBeGreaterThan(0); expect(highland).toBeLessThanOrEqual(1);
  });
});
