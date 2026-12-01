import { afterEach, describe, expect, it, vi } from 'vitest';
import { LEGACY_IDS } from '../../src/lib/legacy';

async function load() {
  vi.resetModules();
  return import('../../src/lib/best');
}

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('LEGACY_IDS', () => {
  it('lists the 19 levels with their original question ids', () => {
    expect(Object.keys(LEGACY_IDS)).toHaveLength(19);
    expect(Object.values(LEGACY_IDS).every((ids) => ids.length === 4 || ids.length === 5)).toBe(true);
  });
});

describe('migrate', () => {
  it('gives 3 stars to levels whose original questions were all solved', async () => {
    const { migrate } = await load();
    expect(
      migrate({ basics: ['a', 'b', 'c', 'd'], xss: ['a'] }, { basics: ['a', 'b', 'c', 'd'], xss: ['a', 'b', 'c', 'd'] }),
    ).toEqual({ basics: 3 });
  });
  it('does not migrate on four other ids (bank questions) alone', async () => {
    const { migrate } = await load();
    expect(migrate({ xss: ['n1', 'n2', 'n3', 'n4'] }, { xss: ['a', 'b', 'c', 'd'] })).toEqual({});
  });
  it('skips levels without original questions', async () => {
    const { migrate } = await load();
    expect(migrate({ x: [] }, { x: [] })).toEqual({});
  });
});

describe('getBest', () => {
  it('migrates old saves once, then keeps what it stored', async () => {
    const { getBest, BEST_KEY } = await load();
    const four = [...LEGACY_IDS.basics];
    expect(getBest({ basics: four })).toEqual({ basics: 3 });
    expect(JSON.parse(localStorage.getItem(BEST_KEY)!)).toEqual({ basics: 3 });
    // Later correct answers never re-run the migration.
    expect(getBest({ basics: four, xss: [...LEGACY_IDS.xss] })).toEqual({ basics: 3 });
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
describe('cleared levels', () => {
  it('records a level once and survives broken storage', async () => {
    const { CLEARED_KEY, getCleared, markCleared } = await load();
    markCleared('xss');
    markCleared('xss');
    expect(getCleared()).toEqual(['xss']);
    localStorage.setItem(CLEARED_KEY, 'nope');
    expect(getCleared()).toEqual([]);
  });
  it('falls back to memory when storage is blocked or a write fails', async () => {
    const { getCleared, markCleared } = await load();
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full');
    });
    markCleared('xss');
    expect(getCleared()).toEqual(['xss']);
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    markCleared('sqli');
    expect(getCleared()).toEqual(['xss', 'sqli']);
  });
});
