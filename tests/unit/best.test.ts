import { afterEach, describe, expect, it, vi } from 'vitest';
import { LEGACY_QUESTIONS } from '../../src/lib/legacy';

async function load() {
  vi.resetModules();
  return import('../../src/lib/best');
}

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('LEGACY_QUESTIONS', () => {
  it('lists the 19 levels with their original question counts', () => {
    expect(Object.keys(LEGACY_QUESTIONS)).toHaveLength(19);
    expect(Object.values(LEGACY_QUESTIONS).every((n) => n === 4 || n === 5)).toBe(true);
  });
});

describe('migrate', () => {
  it('gives 3 stars to levels whose original questions were all solved', async () => {
    const { migrate } = await load();
    expect(migrate({ basics: ['a', 'b', 'c', 'd'], xss: ['a'] }, { basics: 4, xss: 4 })).toEqual({ basics: 3 });
  });
  it('skips levels without original questions', async () => {
    const { migrate } = await load();
    expect(migrate({ x: [] }, { x: 0 })).toEqual({});
  });
});

describe('getBest', () => {
  it('migrates old saves once, then keeps what it stored', async () => {
    const { getBest, BEST_KEY } = await load();
    const four = ['1', '2', '3', '4'];
    expect(getBest({ basics: four })).toEqual({ basics: 3 });
    expect(JSON.parse(localStorage.getItem(BEST_KEY)!)).toEqual({ basics: 3 });
    // Later correct answers never re-run the migration.
    expect(getBest({ basics: four, xss: four })).toEqual({ basics: 3 });
  });
  it('stores an empty best for a new player', async () => {
    const { getBest, BEST_KEY } = await load();
    expect(getBest({})).toEqual({});
    expect(localStorage.getItem(BEST_KEY)).toBe('{}');
  });
  it('replaces corrupt storage', async () => {
    const { getBest, BEST_KEY } = await load();
    localStorage.setItem(BEST_KEY, '{"xss":9}');
    expect(getBest({})).toEqual({});
  });
});

describe('recordRun', () => {
  it('keeps the better result and tells listeners only when it improves', async () => {
    const { getBest, recordRun } = await load();
    const fn = vi.fn();
    window.addEventListener('progress-change', fn);
    recordRun('xss', 2, {});
    expect(getBest({})).toEqual({ xss: 2 });
    recordRun('xss', 1, {});
    expect(getBest({})).toEqual({ xss: 2 });
    recordRun('xss', 3, {});
    expect(getBest({})).toEqual({ xss: 3 });
    expect(fn).toHaveBeenCalledTimes(2);
    window.removeEventListener('progress-change', fn);
  });
  it('keeps working when storage is blocked', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const { getBest, recordRun } = await load();
    recordRun('xss', 2, {});
    expect(getBest({})).toEqual({ xss: 2 });
  });
});
