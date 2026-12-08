import { describe, it, expect } from 'vitest';
import { CONTENT, GLOSSARY } from '../src/content';

const BAD = /light[- ]?years?|astronomical unit|\bAU\b|\d[\d,. ]*\s?(km|kilomet(re|er)s?)\b(?!\/s)/i;

function strings(x: unknown, out: string[] = []): string[] {
  if (typeof x === 'string') out.push(x);
  else if (Array.isArray(x)) x.forEach(v => strings(v, out));
  else if (x && typeof x === 'object') Object.values(x).forEach(v => strings(v, out));
  return out;
}

describe('module content', () => {
  const ids = ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7'];
  it('has seven modules', () => expect(Object.keys(CONTENT).sort()).toEqual(ids));
  for (const id of ids) {
    const c = CONTENT[id];
    it(`${id} is well formed`, () => {
      expect(c.tagline.length).toBeGreaterThan(0);
      expect(c.ideas.length).toBeGreaterThanOrEqual(3);
      expect(c.ideas.length).toBeLessThanOrEqual(6);
      expect(c.questions.length).toBe(9);
      expect(c.questions.filter(q => q.kind === 'written').length).toBeGreaterThanOrEqual(4);
      expect(c.questions.filter(q => q.kind === 'mc').length).toBeLessThanOrEqual(5);
      const qids = c.questions.map(q => q.id);
      expect(new Set(qids).size).toBe(qids.length);
      qids.forEach(q => expect(q.startsWith(id + '-')).toBe(true));
      for (const q of c.questions) {
        if (q.kind === 'mc') {
          expect(q.choices.length).toBeGreaterThanOrEqual(3);
          expect(q.choices.length).toBeLessThanOrEqual(4);
          expect(Number.isInteger(q.answer)).toBe(true);
          expect(q.answer).toBeGreaterThanOrEqual(0);
          expect(q.answer).toBeLessThan(q.choices.length);
          expect(q.explain.length).toBeGreaterThan(0);
        } else {
          expect(q.model.trim().length).toBeGreaterThan(0);
          expect(q.checklist.length).toBeGreaterThanOrEqual(2);
          expect(q.checklist.length).toBeLessThanOrEqual(3);
        }
      }
    });
  }
});

describe('glossary', () => {
  it('has 40 unique, complete terms', () => {
    expect(GLOSSARY.length).toBe(40);
    expect(new Set(GLOSSARY.map(t => t.term.toLowerCase())).size).toBe(40);
    for (const t of GLOSSARY) {
      expect(t.def.trim().length).toBeGreaterThan(0);
      expect(t.es.trim().length).toBeGreaterThan(0);
      expect(['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7']).toContain(t.module);
    }
  });
});

describe('hard content rules', () => {
  const all = strings([CONTENT, GLOSSARY]);
  it('has no forbidden distance units', () => { for (const s of all) expect(s).not.toMatch(BAD); });
  it('has no exclamation marks', () => { for (const s of all) expect(s).not.toContain('!'); });
});
