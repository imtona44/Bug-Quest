import { describe, expect, it } from 'vitest';
import { HEARTS, NEW_PER_RETAKE, RUN_SIZE, drawRun, shuffle } from '../../src/lib/run';

const bank = Array.from({ length: 10 }, (_, i) => ({ id: `q${i}`, prompt: `Prompt ${i}` }));

describe('run constants', () => {
  it('a fight is five questions with three hearts', () => {
    expect(RUN_SIZE).toBe(5);
    expect(HEARTS).toBe(3);
    expect(NEW_PER_RETAKE).toBe(3);
  });
});

describe('shuffle', () => {
  it('keeps every item and does not change the input', () => {
    const input = [1, 2, 3, 4, 5];
    const out = shuffle(input);
    expect([...out].sort()).toEqual(input);
    expect(input).toEqual([1, 2, 3, 4, 5]);
  });
});

describe('drawRun', () => {
  it('draws RUN_SIZE different questions from the bank', () => {
    const run = drawRun(bank);
    expect(run).toHaveLength(RUN_SIZE);
    expect(new Set(run.map((q) => q.id)).size).toBe(RUN_SIZE);
    expect(run.every((q) => bank.includes(q))).toBe(true);
  });
  it('draws the whole bank when it is smaller than a run', () => {
    expect(drawRun(bank.slice(0, 3))).toHaveLength(3);
  });
  it('puts at least 3 new questions in every retake', () => {
    for (let i = 0; i < 200; i++) {
      const last = drawRun(bank).map((q) => q.id);
      const fresh = drawRun(bank, last).filter((q) => !last.includes(q.id));
      expect(fresh.length).toBeGreaterThanOrEqual(3);
    }
  });
  it('still draws a full run when every question was in the last run', () => {
    const small = bank.slice(0, 4);
    expect(drawRun(small, small.map((q) => q.id))).toHaveLength(4);
  });
});
