import { describe, expect, it, vi } from 'vitest';
import { makeField, offsetAt, startSky } from '../../src/lib/sky';

function fakeWin(reduce: boolean) {
  const requestAnimationFrame = vi.fn(() => 1);
  const win = {
    matchMedia: (q: string) => ({
      matches: reduce && q.includes('reduce'),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }),
    requestAnimationFrame,
    cancelAnimationFrame: vi.fn(),
    innerWidth: 300,
    innerHeight: 150,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    document,
    MutationObserver,
  } as unknown as Window & typeof globalThis;
  return { win, requestAnimationFrame };
}

function fakeCanvas() {
  const ctx = { clearRect: vi.fn(), fillRect: vi.fn(), fillStyle: '' };
  const canvas = { getContext: () => ctx, dataset: {} as DOMStringMap, width: 0, height: 0 } as unknown as HTMLCanvasElement;
  return { canvas, ctx };
}

describe('makeField', () => {
  it('is the same for the same seed', () => {
    expect(makeField(7, 100, 50, 100)).toEqual(makeField(7, 100, 50, 100));
  });
  it('differs for another seed', () => {
    expect(makeField(7, 100, 50, 100)).not.toEqual(makeField(8, 100, 50, 100));
  });
  it('places one point per `density` pixels, inside the box', () => {
    const pts = makeField(1, 100, 50, 100);
    expect(pts).toHaveLength(50);
    expect(pts.every((p) => p.x >= 0 && p.x < 100 && p.y >= 0 && p.y < 50)).toBe(true);
  });
  it('always places at least one point', () => {
    expect(makeField(1, 2, 2, 1000)).toHaveLength(1);
  });
});

describe('offsetAt', () => {
  it('moves speed pixels per second', () => {
    expect(offsetAt(1500, 2, 100)).toBe(3);
  });
  it('wraps inside [0, w)', () => {
    const o = offsetAt(123_456_789, 6, 50);
    expect(o).toBeGreaterThanOrEqual(0);
    expect(o).toBeLessThan(50);
  });
  it('is 0 for an empty width', () => {
    expect(offsetAt(5000, 3, 0)).toBe(0);
  });
});

describe('startSky', () => {
  it('draws one still frame and never animates with reduced motion', () => {
    const { win, requestAnimationFrame } = fakeWin(true);
    const { canvas, ctx } = fakeCanvas();
    const stop = startSky(canvas, win);
    expect(ctx.fillRect).toHaveBeenCalled();
    expect(requestAnimationFrame).not.toHaveBeenCalled();
    expect('still' in canvas.dataset).toBe(true);
    expect(canvas.width).toBe(100);
    expect(canvas.height).toBe(50);
    stop();
  });
  it('draws pixel clouds in the day theme', () => {
    document.documentElement.dataset.theme = 'light';
    try {
      const { win } = fakeWin(true);
      const { canvas, ctx } = fakeCanvas();
      const stop = startSky(canvas, win);
      expect(ctx.fillRect.mock.calls.some(([, , w, h]) => w === 16 && h === 2)).toBe(true);
      stop();
    } finally {
      delete document.documentElement.dataset.theme;
    }
  });
  it('starts the animation loop otherwise, and stop() ends it', () => {
    const { win, requestAnimationFrame } = fakeWin(false);
    const { canvas } = fakeCanvas();
    const stop = startSky(canvas, win);
    expect(requestAnimationFrame).toHaveBeenCalledTimes(1);
    expect('still' in canvas.dataset).toBe(false);
    stop();
    expect(win.cancelAnimationFrame).toHaveBeenCalled();
  });
  it('does nothing without a 2D context', () => {
    const { win } = fakeWin(false);
    const canvas = { getContext: () => null, dataset: {} } as unknown as HTMLCanvasElement;
    expect(() => startSky(canvas, win)()).not.toThrow();
  });
});
