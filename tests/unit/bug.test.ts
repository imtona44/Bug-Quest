import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SQUASH_MS, startBug } from '../../src/lib/bug';

const media = (reduce: boolean) =>
  vi.fn((q: string) => ({ matches: reduce && q.includes('reduce'), addEventListener() {}, removeEventListener() {} }));

let host: HTMLElement;
beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML = '<div class="bug-host"></div>';
  host = document.querySelector('.bug-host')!;
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  delete (document as { hidden?: boolean }).hidden;
});

const setHidden = (value: boolean) => {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => value });
  document.dispatchEvent(new Event('visibilitychange'));
};

describe('startBug', () => {
  it('does nothing with reduced motion', () => {
    vi.stubGlobal('matchMedia', media(true));
    startBug(host);
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(120_000);
    expect(host.children).toHaveLength(0);
  });

  it('sends the first bug 10–20 s after load', () => {
    vi.stubGlobal('matchMedia', media(false));
    const stop = startBug(host, window, () => 0.5); // 0.5 -> 15 s
    vi.advanceTimersByTime(14_999);
    expect(host.querySelectorAll('.wander-bug')).toHaveLength(0);
    vi.advanceTimersByTime(1);
    const bug = host.querySelector<HTMLButtonElement>('.wander-bug')!;
    expect(bug).not.toBeNull();
    expect(bug.tabIndex).toBe(-1);
    expect(bug.type).toBe('button');
    stop();
  });

  it('never shows more than one bug', () => {
    vi.stubGlobal('matchMedia', media(false));
    const stop = startBug(host, window, () => 0.5);
    vi.advanceTimersByTime(200_000);
    expect(host.querySelectorAll('.wander-bug')).toHaveLength(1);
    stop();
  });

  it('squashes on click, bursts, then leaves and books the next bug', () => {
    vi.stubGlobal('matchMedia', media(false));
    const stop = startBug(host, window, () => 0.5);
    vi.advanceTimersByTime(15_000);
    const bug = host.querySelector<HTMLButtonElement>('.wander-bug')!;
    bug.click();
    expect(bug.classList.contains('is-squashed')).toBe(true);
    expect(bug.querySelectorAll('.bug-bit')).toHaveLength(8);
    bug.click(); // a second click does nothing more
    expect(bug.querySelectorAll('.bug-bit')).toHaveLength(8);
    vi.advanceTimersByTime(SQUASH_MS);
    expect(host.querySelectorAll('.wander-bug')).toHaveLength(0);
    expect(vi.getTimerCount()).toBe(1);
    stop();
  });

  it('pauses while the tab is hidden and resumes when shown', () => {
    vi.stubGlobal('matchMedia', media(false));
    const stop = startBug(host, window, () => 0.5);
    setHidden(true);
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(60_000);
    expect(host.querySelectorAll('.wander-bug')).toHaveLength(0);
    setHidden(false);
    expect(vi.getTimerCount()).toBe(1);
    vi.advanceTimersByTime(45_000);
    expect(host.querySelectorAll('.wander-bug')).toHaveLength(1);
    stop();
  });

  it('does not book the next bug while hidden after a squash', () => {
    vi.stubGlobal('matchMedia', media(false));
    const stop = startBug(host, window, () => 0.5);
    vi.advanceTimersByTime(15_000);
    host.querySelector<HTMLButtonElement>('.wander-bug')!.click();
    setHidden(true);
    vi.advanceTimersByTime(SQUASH_MS);
    expect(host.querySelectorAll('.wander-bug')).toHaveLength(0);
    expect(vi.getTimerCount()).toBe(0);
    setHidden(false);
    expect(vi.getTimerCount()).toBe(1);
    stop();
  });

  it('cleans up when stopped', () => {
    vi.stubGlobal('matchMedia', media(false));
    const stop = startBug(host, window, () => 0.5);
    vi.advanceTimersByTime(15_000);
    stop();
    expect(host.children).toHaveLength(0);
    expect(vi.getTimerCount()).toBe(0);
  });
});
