import { describe, expect, it } from 'vitest';
import {
  buildLevels,
  clearedCount,
  continueLevel,
  isCleared,
  levelStars,
  solvedIn,
  starTotals,
  xpFor,
  type Level,
} from '../../src/lib/score';

const lv = (id: string, n: number, total: number, track = 'injection'): Level => ({
  id,
  n,
  title: id,
  total,
  href: `/rooms/${id}/`,
  track,
  difficulty: 'easy',
  minutes: 10,
});
const levels = [lv('basics', 1, 10, 'basics'), lv('xss', 2, 10), lv('sqli', 3, 10)];

describe('stars and clearing come from the best run', () => {
  it('reads stars from best, 0 when unplayed', () => {
    expect(levelStars({ xss: 2 }, levels[1])).toBe(2);
    expect(levelStars({}, levels[1])).toBe(0);
  });
  it('counts a level as cleared at any star count', () => {
    expect(isCleared({ xss: 1 }, levels[1])).toBe(true);
    expect(isCleared({ xss: 0 }, levels[1])).toBe(false);
    expect(clearedCount({ basics: 3, xss: 1 }, levels)).toBe(2);
  });
  it('a 0-star win still counts as cleared', () => {
    expect(isCleared({ xss: 0 }, levels[1], ['xss'])).toBe(true);
    expect(clearedCount({ xss: 0 }, levels, ['xss'])).toBe(1);
    expect(continueLevel(levels, { basics: 1, xss: 0 }, ['xss'])?.id).not.toBe('xss');
  });
  it('totals stars over levels with questions', () => {
    expect(starTotals({ basics: 3, xss: 1 }, [...levels, lv('empty', 4, 0)])).toEqual({ got: 4, max: 9 });
  });
});

describe('XP comes from questions ever answered right', () => {
  it('counts solved ids, capped at the bank size', () => {
    expect(solvedIn({ xss: ['a', 'b'] }, levels[1])).toBe(2);
    expect(solvedIn({ xss: Array.from({ length: 12 }, (_, i) => `q${i}`) }, levels[1])).toBe(10);
  });
  it('scores 100 XP per counted answer', () => {
    expect(xpFor({ basics: ['a'], xss: ['a', 'b'] }, levels)).toBe(300);
  });
});

describe('continueLevel', () => {
  it('starts at level 1 with nothing cleared', () => {
    expect(continueLevel(levels, {})?.id).toBe('basics');
  });
  it('points at the first level not cleared yet', () => {
    expect(continueLevel(levels, { basics: 1 })?.id).toBe('xss');
  });
  it('returns null when every level is cleared', () => {
    expect(continueLevel(levels, { basics: 3, xss: 2, sqli: 1 })).toBeNull();
  });
  it('skips levels without questions', () => {
    expect(continueLevel([lv('empty', 1, 0), ...levels], {})?.id).toBe('basics');
  });
});

describe('buildLevels', () => {
  it('numbers levels by order, sizes them from the banks, and links through toHref', () => {
    const rooms = [
      { id: 'xss', data: { title: 'XSS', order: 7, track: 'client-side', difficulty: 'medium', minutes: 20 } },
      { id: 'basics', data: { title: 'Basics', order: 0, track: 'basics', difficulty: 'easy', minutes: 10 } },
    ];
    const built = buildLevels(rooms, (id) => (id === 'xss' ? 10 : 4), (p) => `/base${p}`);
    expect(built.map((l) => [l.id, l.n, l.total, l.href])).toEqual([
      ['basics', 1, 4, '/base/rooms/basics/'],
      ['xss', 2, 10, '/base/rooms/xss/'],
    ]);
  });
});
