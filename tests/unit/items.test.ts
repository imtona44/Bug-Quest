import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ITEMS_KEY, LESSON_KEY, addItem, claimLessonBonus, clampItems, getItems, pickBonus, spendItem, subscribeItems } from '../../src/lib/items';

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe('items', () => {
  it('clamps junk to 0..3 and treats broken data as empty', () => {
    expect(clampItems({ fifty: 9, swap: -2, heal: 'x' })).toEqual({ fifty: 3, swap: 0, heal: 0 });
    expect(clampItems(null)).toEqual({ fifty: 0, swap: 0, heal: 0 });
    localStorage.setItem(ITEMS_KEY, '{bad');
    expect(getItems()).toEqual({ fifty: 0, swap: 0, heal: 0 });
  });
  it('adds up to the cap, then reports full', () => {
    expect(addItem('heal')).toBe('added');
    addItem('heal');
    addItem('heal');
    expect(addItem('heal')).toBe('full');
    expect(getItems().heal).toBe(3);
  });
  it('spends only what you have', () => {
    expect(spendItem('swap')).toBe(false);
    addItem('swap');
    expect(spendItem('swap')).toBe(true);
    expect(getItems().swap).toBe(0);
  });
  it('notifies subscribers', () => {
    const fn = vi.fn();
    const off = subscribeItems(fn);
    addItem('fifty');
    expect(fn).toHaveBeenCalled();
    off();
  });
  it('picks a bonus kind that is not full, or null', () => {
    expect(pickBonus({ fifty: 3, swap: 3, heal: 1 }, () => 0)).toBe('heal');
    expect(pickBonus({ fifty: 3, swap: 3, heal: 3 })).toBeNull();
  });
  it('keeps working in memory when storage is blocked or a write fails', async () => {
    vi.resetModules();
    const m = await import('../../src/lib/items');
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full');
    });
    expect(m.addItem('swap')).toBe('added');
    expect(m.getItems().swap).toBe(1); // newer than storage, so memory wins
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(m.addItem('swap')).toBe('added');
    expect(m.getItems().swap).toBe(2);
    expect(m.spendItem('swap')).toBe(true);
    expect(m.getItems().swap).toBe(1);
  });
  it('grants the lesson bonus once per room', () => {
    const first = claimLessonBonus('xss', () => 0);
    expect(first).toEqual({ kind: 'fifty' });
    expect(getItems().fifty).toBe(1);
    expect(claimLessonBonus('xss', () => 0)).toBeNull();
    expect(JSON.parse(localStorage.getItem(LESSON_KEY)!)).toEqual(['xss']);
  });
});
