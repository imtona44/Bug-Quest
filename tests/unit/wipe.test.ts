import { describe, expect, it } from 'vitest';
import { PATTERNS, covered, isChapterPath, isPattern, isWipePath, makeRanks } from '../../src/lib/wipe';

const COLS = 20;
const ROWS = 12;
const ranks = makeRanks(COLS * ROWS, () => 0.5);
const count = (p: (typeof PATTERNS)[number], f: number) => {
  let n = 0;
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (covered(p, c, r, COLS, ROWS, f, ranks[r * COLS + c])) n++;
  return n;
};

describe('covered', () => {
  for (const p of PATTERNS) {
    it(`${p}: nothing at 0, everything at 1, and never uncovers as f grows`, () => {
      expect(count(p, 0)).toBe(0);
      expect(count(p, 1)).toBe(COLS * ROWS);
      expect(count(p, 0.999)).toBe(COLS * ROWS);
      for (let k = 0; k < 12; k++) {
        const f0 = k / 12;
        const f1 = (k + 1) / 12;
        for (let r = 0; r < ROWS; r++)
          for (let c = 0; c < COLS; c++)
            if (covered(p, c, r, COLS, ROWS, f0, ranks[r * COLS + c]))
              expect(covered(p, c, r, COLS, ROWS, f1, ranks[r * COLS + c])).toBe(true);
      }
    });
  }
});

describe('makeRanks', () => {
  it('gives every block a different rank in [0, 1)', () => {
    const rs = makeRanks(100);
    expect(new Set(rs).size).toBe(100);
    expect(rs.every((r) => r >= 0 && r < 1)).toBe(true);
  });
});

describe('isChapterPath / isPattern', () => {
  it('matches chapter rooms only', () => {
    expect(isChapterPath('/rooms/xss/')).toBe(true);
    expect(isChapterPath('/rooms/xss/quiz/')).toBe(false);
    expect(isChapterPath('/')).toBe(false);
    expect(isChapterPath('/rooms/xss')).toBe(false);
  });
  it('also wipes to the map', () => {
    expect(isWipePath('/')).toBe(true);
    expect(isWipePath('/rooms/xss/')).toBe(true);
    expect(isWipePath('/rooms/xss/quiz/')).toBe(false);
  });
  it('knows the three patterns', () => {
    expect(PATTERNS).toEqual(['dissolve', 'stairs', 'diamond']);
    expect(isPattern('stairs')).toBe(true);
    expect(isPattern('fade')).toBe(false);
  });
});
