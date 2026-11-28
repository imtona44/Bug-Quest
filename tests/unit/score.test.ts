import { describe, expect, it } from 'vitest';
import {
  buildLevels,
  clearedCount,
  continueLevel,
  isCleared,
  levelStars,
  solvedIn,
  starTotals,
  starsFor,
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
const levels = [lv('basics', 1, 4, 'basics'), lv('xss', 2, 4), lv('sqli', 3, 3)];

describe('starsFor', () => {
  it('gives 0 stars with nothing solved or no questions', () => {
    expect(starsFor(0, 4)).toBe(0);
    expect(starsFor(2, 0)).toBe(0);
  });
  it('gives 1 star below half, 2 at half or more, 3 when all are solved', () => {
    expect(starsFor(1, 4)).toBe(1);
    expect(starsFor(2, 4)).toBe(2);
    expect(starsFor(3, 4)).toBe(2);
    expect(starsFor(4, 4)).toBe(3);
  });
  it('handles odd totals', () => {
    expect(starsFor(1, 3)).toBe(1);
    expect(starsFor(2, 3)).toBe(2);
    expect(starsFor(3, 3)).toBe(3);
    expect(starsFor(2, 5)).toBe(1);
    expect(starsFor(3, 5)).toBe(2);
    expect(starsFor(1, 1)).toBe(3);
  });
  it('caps solved at the total', () => {
    expect(starsFor(9, 4)).toBe(3);
  });
});

describe('progress helpers', () => {
  const p = { basics: ['a', 'b', 'c', 'd'], xss: ['a', 'b'], old: ['x'], sqli: ['a', 'b', 'c', 'd', 'e'] };
  it('counts solved answers, capped at the level total', () => {
    expect(solvedIn(p, levels[0])).toBe(4);
    expect(solvedIn(p, levels[2])).toBe(3);
    expect(solvedIn({}, levels[1])).toBe(0);
  });
  it('scores 100 XP per counted answer', () => {
    expect(xpFor(p, levels)).toBe(900);
    expect(xpFor({}, levels)).toBe(0);
  });
  it('counts cleared levels and stars', () => {
    expect(clearedCount(p, levels)).toBe(2);
    expect(levelStars(p, levels[1])).toBe(2);
    expect(isCleared(p, levels[1])).toBe(false);
    expect(isCleared(p, levels[0])).toBe(true);
    expect(starTotals(p, levels)).toEqual({ got: 8, max: 9 });
    expect(starTotals({}, levels)).toEqual({ got: 0, max: 9 });
  });
});

describe('continueLevel', () => {
  it('starts at level 1 with no progress', () => {
    expect(continueLevel(levels, {})?.id).toBe('basics');
  });
  it('points at the first level that is not fully cleared', () => {
    expect(continueLevel(levels, { basics: ['a', 'b', 'c', 'd'] })?.id).toBe('xss');
  });
  it('returns null when every level is cleared', () => {
    const all = { basics: ['a', 'b', 'c', 'd'], xss: ['a', 'b', 'c', 'd'], sqli: ['a', 'b', 'c'] };
    expect(continueLevel(levels, all)).toBeNull();
  });
  it('skips levels without questions', () => {
    expect(continueLevel([lv('intro', 1, 0), ...levels.slice(1)], {})?.id).toBe('xss');
  });
});

describe('buildLevels', () => {
  it('numbers levels by order and builds links through toHref', () => {
    const rooms = [
      { id: 'xss', data: { title: 'XSS', order: 7, track: 'injection', questions: 4, difficulty: 'medium', minutes: 25 } },
      { id: 'basics', data: { title: 'Basics', order: 0, track: 'basics', questions: 4, difficulty: 'easy', minutes: 20 } },
    ];
    expect(buildLevels(rooms, (p) => `/base${p}`)).toEqual([
      { id: 'basics', n: 1, title: 'Basics', total: 4, href: '/base/rooms/basics/', track: 'basics', difficulty: 'easy', minutes: 20 },
      { id: 'xss', n: 2, title: 'XSS', total: 4, href: '/base/rooms/xss/', track: 'injection', difficulty: 'medium', minutes: 25 },
    ]);
  });
});
