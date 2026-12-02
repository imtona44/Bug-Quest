import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TOAST_MS, toast } from '../../src/lib/toast';

beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML = '';
});
afterEach(() => vi.useRealTimers());

describe('toast', () => {
  it('shows one pixel label that goes after 1.2 s', () => {
    expect(TOAST_MS).toBe(1200);
    toast('+1 SWAP', { x: 100, y: 100 });
    expect(document.querySelectorAll('.toast')).toHaveLength(1);
    expect(document.querySelector('.toast')?.getAttribute('aria-hidden')).toBe('true');
    vi.advanceTimersByTime(1199);
    expect(document.querySelectorAll('.toast')).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(document.querySelectorAll('.toast')).toHaveLength(0);
  });

  it('a second toast replaces the first instead of stacking', () => {
    toast('one');
    toast('two');
    expect(document.querySelectorAll('.toast')).toHaveLength(1);
    expect(document.querySelector('.toast')?.textContent).toBe('two');
    vi.advanceTimersByTime(1000);
    toast('three'); // the older timer must not remove the newer toast early
    vi.advanceTimersByTime(300);
    expect(document.querySelector('.toast')?.textContent).toBe('three');
  });

  it('announces through one polite status region', () => {
    toast('+1 HEAL');
    const live = document.querySelector('[role="status"]')!;
    expect(live.getAttribute('aria-live')).toBe('polite');
    vi.advanceTimersByTime(100);
    expect(live.textContent).toBe('+1 HEAL');
    expect(document.querySelectorAll('[role="status"]')).toHaveLength(1);
  });

  it('announces repeated text again by clearing the region first', () => {
    toast('+1 HEAL');
    vi.advanceTimersByTime(100);
    const live = document.querySelector('[role="status"]')!;
    toast('+1 HEAL');
    expect(live.textContent).toBe(''); // emptied now, refilled a moment later: a real change for screen readers
    vi.advanceTimersByTime(100);
    expect(live.textContent).toBe('+1 HEAL');
  });
});
