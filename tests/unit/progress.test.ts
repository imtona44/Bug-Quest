import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Fresh module per test so the in-memory fallback starts empty.
async function load() {
  vi.resetModules();
  return import('../../src/lib/progress');
}

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe('progress', () => {
  it('starts empty', async () => {
    const p = await load();
    expect(p.getSolved('xss')).toEqual([]);
  });

  it('saves solved ids per room, without duplicates', async () => {
    const p = await load();
    p.markSolved('xss', 'q1');
    p.markSolved('xss', 'q1');
    p.markSolved('open-redirect', 'q2');
    expect(p.getSolved('xss')).toEqual(['q1']);
    expect(JSON.parse(localStorage.getItem(p.STORAGE_KEY)!)).toEqual({
      xss: ['q1'],
      'open-redirect': ['q2'],
    });
  });

  it('returns all saved progress at once', async () => {
    const p = await load();
    p.markSolved('xss', 'q1');
    p.markSolved('sqli', 'q2');
    expect(p.getProgress()).toEqual({ xss: ['q1'], sqli: ['q2'] });
  });

  it('keeps working in memory when storage is blocked', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const p = await load();
    expect(() => p.markSolved('xss', 'q1')).not.toThrow();
    expect(p.getSolved('xss')).toEqual(['q1']);
  });

  it('ignores corrupt stored data', async () => {
    localStorage.setItem('bhr-progress-v1', '{not json');
    const p = await load();
    expect(p.getSolved('xss')).toEqual([]);
  });

  it('notifies subscribers until they unsubscribe', async () => {
    const p = await load();
    const fn = vi.fn();
    const off = p.subscribe(fn);
    p.markSolved('xss', 'q1');
    off();
    p.markSolved('xss', 'q2');
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('keeps new progress when only writes fail', async () => {
    localStorage.setItem('bhr-progress-v1', '{"xss":["q1"]}');
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    const p = await load();
    p.markSolved('xss', 'q2');
    expect(p.getSolved('xss')).toEqual(['q1', 'q2']);
  });

  it.each(['null', '[]', '5', '{"xss":"q1"}'])(
    'ignores stored data with the wrong shape: %s',
    async (raw) => {
      localStorage.setItem('bhr-progress-v1', raw);
      const p = await load();
      expect(p.getSolved('xss')).toEqual([]);
      expect(() => p.markSolved('xss', 'q1')).not.toThrow();
    },
  );
});
