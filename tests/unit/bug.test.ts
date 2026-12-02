import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BUG_KINDS, SQUASH_MS, pathFor, pickKind, startBug } from '../../src/lib/bug';
import { ITEMS_KEY } from '../../src/lib/items';
import { TOAST_MS } from '../../src/lib/toast';

const media = (reduce: boolean) =>
  vi.fn((q: string) => ({ matches: reduce && q.includes('reduce'), addEventListener() {}, removeEventListener() {} }));

// jsdom has no Element.animate: record every call and hand back a finished-promise we control.
type Call = { keyframes: Keyframe[]; options: KeyframeAnimationOptions; finish: () => void };
let calls: Call[] = [];
const stubAnimate = () => {
  calls = [];
  (HTMLElement.prototype as unknown as { animate: unknown }).animate = function (
    keyframes: Keyframe[],
    options: KeyframeAnimationOptions,
  ) {
    let finish!: () => void;
    const finished = new Promise<void>((r) => (finish = r));
    calls.push({ keyframes, options, finish });
    return { finished, cancel() {}, pause() {} };
  };
};

let host: HTMLElement;
beforeEach(() => {
  vi.useFakeTimers();
  stubAnimate();
  localStorage.clear();
  document.body.innerHTML = '<div class="bug-host"></div>';
  host = document.querySelector('.bug-host')!;
});
afterEach(() => {
  delete (HTMLElement.prototype as unknown as { animate?: unknown }).animate;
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
    vi.advanceTimersByTime(TOAST_MS); // the drop toast's own timers are done; only the bug's remain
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
    vi.advanceTimersByTime(TOAST_MS); // the drop toast's own timers are done; only the bug's remain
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

describe('kinds and paths', () => {
  it('picks kinds by weight', () => {
    expect(pickKind(() => 0)).toBe('green');
    expect(pickKind(() => 0.5)).toBe('blue');
    expect(pickKind(() => 0.9)).toBe('gold');
    expect(Object.values(BUG_KINDS).reduce((s, k) => s + k.weight, 0)).toBeCloseTo(1);
  });

  it('keeps every waypoint except the exit inside the viewport', () => {
    for (const kind of ['green', 'blue', 'gold'] as const) {
      for (const [w, h] of [[1280, 800], [375, 812], [320, 640]]) {
        for (const r of [0, 0.37, 0.999]) {
          const pts = pathFor(kind, w, h, () => r);
          for (const p of pts.slice(0, -1)) {
            expect(p.x).toBeGreaterThanOrEqual(16);
            expect(p.x).toBeLessThanOrEqual(w - 48);
            expect(p.y).toBeGreaterThanOrEqual(16);
            expect(p.y).toBeLessThanOrEqual(h - 48);
          }
        }
      }
    }
  });

  it('has the documented shapes: green 6 points, blue a loop then out, gold 6 then out', () => {
    expect(pathFor('green', 1280, 800, () => 0.37)).toHaveLength(7); // 6 on the zig-zag, then off the side it heads toward
    expect(pathFor('blue', 1280, 800, () => 0.37)).toHaveLength(18); // 16 on the circle, back to the start, exit
    const gold = pathFor('gold', 1280, 800, () => 0.37);
    expect(gold).toHaveLength(7);
    const exit = gold[gold.length - 1];
    expect(exit.x < 0 || exit.x > 1280 || exit.y < 0 || exit.y > 800).toBe(true);
  });
});

describe('bug flight and drops', () => {
  const spawnKind = (kind: 'green' | 'blue' | 'gold') => {
    vi.stubGlobal('matchMedia', media(false));
    const stop = startBug(host, window, () => 0.5, { first: [100, 100], kind });
    vi.advanceTimersByTime(100);
    return { stop, bug: host.querySelector<HTMLButtonElement>('.wander-bug')! };
  };

  it('honours a first-spawn window and a forced kind', () => {
    const { stop, bug } = spawnKind('gold');
    expect(bug).not.toBeNull();
    expect(bug.style.color).not.toBe('');
    expect(bug.classList.contains('bug-gold')).toBe(true);
    stop();
  });

  it('plays the path with steps(segments * 8) and the documented duration', () => {
    for (const [kind, ms] of [['green', 14_000], ['blue', 16_000], ['gold', 9_000]] as const) {
      const { stop } = spawnKind(kind);
      const c = calls[calls.length - 2]; // the flight; the facing flip is played right after it
      expect(c.options.duration).toBe(ms);
      expect(c.options.easing).toBe(`steps(${(c.keyframes.length - 1) * 8})`);
      stop();
    }
  });

  it('leaves after the animation finishes, and books the next bug', async () => {
    const { stop } = spawnKind('green');
    expect(host.querySelectorAll('.wander-bug')).toHaveLength(1);
    calls[0].finish();
    await Promise.resolve();
    await Promise.resolve();
    expect(host.querySelectorAll('.wander-bug')).toHaveLength(0);
    expect(vi.getTimerCount()).toBe(1);
    stop();
  });

  it('green leaves off-screen on the side it is heading toward', () => {
    for (const r of [0.2, 0.7]) {
      const p = pathFor('green', 1280, 800, () => r);
      expect(p).toHaveLength(7);
      const last = p[5];
      const exit = p[6];
      expect(exit.y).toBe(last.y);
      expect(exit.x).toBe(last.x > 640 ? 1280 + 48 : -48);
    }
  });

  it('each keyframe faces the direction of its own segment, including after a turn', () => {
    vi.stubGlobal('matchMedia', media(false));
    let seed = 7;
    const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    const stop = startBug(host, window, rand, { first: [100, 100], kind: 'gold' });
    vi.advanceTimersByTime(100);
    const face = calls[calls.length - 1];
    const flight = calls[calls.length - 2];
    const xs = flight.keyframes.map((k) => Number(/translate\((-?[\d.]+)px/.exec(k.transform as string)![1]));
    const want = xs.map((x, i) => ((i < xs.length - 1 ? xs[i + 1] - x : x - xs[i - 1]) < 0 ? 'scaleX(-1)' : 'scaleX(1)'));
    expect(face.keyframes.map((k) => k.transform)).toEqual(want);
    expect(new Set(want).size, 'the path turns at least once').toBe(2);
    stop();
  });

  it('faces where it flies: flipped when a segment goes left, per segment', () => {
    vi.stubGlobal('matchMedia', media(false));
    for (const [r, want] of [[0.5, 'scaleX(-1)'], [0, 'scaleX(1)']] as const) {
      const stop = startBug(host, window, () => r, { first: [100, 100], kind: 'green' });
      vi.advanceTimersByTime(100);
      const face = calls[calls.length - 1];
      const flight = calls[calls.length - 2];
      expect(face.options.duration).toBe(flight.options.duration);
      expect(face.keyframes).toHaveLength(flight.keyframes.length);
      expect(face.keyframes.every((k) => k.transform === want)).toBe(true);
      stop();
    }
  });

  it('only the gold bug sparkles', () => {
    for (const kind of ['green', 'blue'] as const) {
      const { stop, bug } = spawnKind(kind);
      expect(bug.querySelectorAll('.bug-spark')).toHaveLength(0);
      stop();
    }
    const { stop, bug } = spawnKind('gold');
    expect(bug.querySelectorAll('.bug-spark')).toHaveLength(2);
    stop();
  });

  it('a squash drops the item and says so', () => {
    const { stop, bug } = spawnKind('gold');
    bug.click();
    expect(JSON.parse(localStorage.getItem(ITEMS_KEY)!).heal).toBe(1);
    expect(document.querySelector('.toast')?.textContent).toBe('+1 HEAL');
    stop();
  });

  it('each kind drops its own item with its own label', () => {
    for (const [kind, label, key] of [['green', '50/50', 'fifty'], ['blue', 'SWAP', 'swap']] as const) {
      const { stop, bug } = spawnKind(kind);
      bug.click();
      expect(document.querySelector('.toast')?.textContent).toBe(`+1 ${label}`);
      expect(JSON.parse(localStorage.getItem(ITEMS_KEY)!)[key]).toBe(1);
      stop();
    }
  });

  it('a full stack says FULL and keeps the cap', () => {
    localStorage.setItem(ITEMS_KEY, JSON.stringify({ fifty: 0, swap: 0, heal: 3 }));
    const { stop, bug } = spawnKind('gold');
    bug.click();
    expect(document.querySelector('.toast')?.textContent).toBe('HEAL FULL');
    expect(JSON.parse(localStorage.getItem(ITEMS_KEY)!).heal).toBe(3);
    stop();
  });

  it('a second click on a squashed bug drops nothing more', () => {
    const { stop, bug } = spawnKind('blue');
    bug.click();
    bug.click();
    expect(JSON.parse(localStorage.getItem(ITEMS_KEY)!).swap).toBe(1);
    stop();
  });
});
