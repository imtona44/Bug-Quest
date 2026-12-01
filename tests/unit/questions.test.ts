import { describe, expect, it } from 'vitest';
import { toLegacy, toQuestion, type LegacyQuestion } from '../../src/lib/questions';

const legacy: LegacyQuestion[] = ['a', 'b', 'c', 'd', 'e'].map((x) => ({ id: x, prompt: `P ${x}`, answer: [x.toUpperCase(), `${x}2`], hint: 'h' }));

describe('toQuestion', () => {
  it('passes a new-shape question through unchanged', () => {
    const q = { id: 'n', prompt: 'p', options: ['1', '2', '3', '4'] as [string, string, string, string], correct: 2 as const, explain: 'e' };
    expect(toQuestion(q, [q])).toBe(q);
  });
  it('turns a legacy question into 4 options with the right answer first and others from the same bank', () => {
    const q = toQuestion(legacy[1], legacy);
    expect(q.options[q.correct]).toBe('B');
    expect(new Set(q.options).size).toBe(4);
    expect(q.options.filter((o) => ['A', 'C', 'D', 'E'].includes(o))).toHaveLength(3);
    expect(q.explain).toBe('The answer is B.');
  });
  it('toLegacy round-trips the right answer for the old UI', () => {
    const q = toQuestion(legacy[0], legacy);
    expect(toLegacy(q)).toEqual({ id: 'a', prompt: 'P a', answer: ['A'], hint: 'The answer is A.' });
  });
});
