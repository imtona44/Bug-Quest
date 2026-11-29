import { play } from './sound';

/** The first bug arrives this long after load (ms, random in range). */
export const FIRST_MS: [number, number] = [10_000, 20_000];
/** Each next bug arrives this long after the previous one leaves. */
export const NEXT_MS: [number, number] = [25_000, 45_000];
/** How long the squash shows before the bug is removed. */
export const SQUASH_MS = 450;

// An 8x7 pixel bug: body, and two alternating leg frames. Rotated in CSS so the antennae lead.
const SPRITE =
  '<span class="bug-squish"><svg viewBox="0 0 8 7" width="32" height="28" shape-rendering="crispEdges" fill="currentColor" aria-hidden="true">' +
  '<path d="M2 0h1v1H2zM5 0h1v1H5zM3 1h2v1H3zM1 2h6v1H1zM0 3h3v1H0zM5 3h3v1H5zM1 4h6v1H1zM2 5h4v1H2z"/>' +
  '<path class="bug-legs-a" d="M0 5h1v1H0zM7 5h1v1H7z"/>' +
  '<path class="bug-legs-b" d="M1 6h1v1H1zM6 6h1v1H6z"/>' +
  '</svg></span>';
// Where the eight gold squash bits fly (px).
const BITS: [number, number][] = [
  [-20, -14], [0, -16], [20, -14], [28, 0], [20, 14], [0, 16], [-20, 14], [-28, 0],
];

export function startBug(
  host: HTMLElement,
  win: Window & typeof globalThis = window,
  rand: () => number = Math.random,
): () => void {
  if (win.matchMedia('(prefers-reduced-motion: reduce)').matches) return () => {};
  const doc = win.document;
  let timer: number | undefined;
  let squashTimer: number | undefined;
  let bug: HTMLButtonElement | null = null;

  const schedule = ([lo, hi]: [number, number]) => {
    win.clearTimeout(timer);
    timer = win.setTimeout(spawn, lo + rand() * (hi - lo));
  };
  const leave = () => {
    bug?.remove();
    bug = null;
    if (!doc.hidden) schedule(NEXT_MS); // onVisibility books one when the tab comes back
  };
  const squash = (b: HTMLButtonElement) => {
    if (b.classList.contains('is-squashed')) return;
    b.classList.add('is-squashed');
    play('squash');
    for (const [dx, dy] of BITS) {
      const bit = doc.createElement('span');
      bit.className = 'bug-bit';
      bit.style.setProperty('--dx', `${dx}px`);
      bit.style.setProperty('--dy', `${dy}px`);
      b.append(bit);
    }
    squashTimer = win.setTimeout(leave, SQUASH_MS);
  };
  function spawn() {
    if (bug) return;
    const b = doc.createElement('button');
    b.type = 'button';
    b.tabIndex = -1;
    b.className = rand() < 0.5 ? 'wander-bug is-left' : 'wander-bug';
    b.innerHTML = SPRITE;
    b.addEventListener('pointerdown', (e) => e.preventDefault()); // don't move focus to a decorative, soon-removed button
    b.addEventListener('click', () => squash(b));
    b.addEventListener('animationend', (e) => {
      // Only the crawl ending counts, not the legs or the squash bits.
      if (e.target === b && e.animationName.startsWith('bug-crawl') && !b.classList.contains('is-squashed')) leave();
    });
    host.append(b);
    bug = b;
  }
  const onVisibility = () => {
    if (doc.hidden) win.clearTimeout(timer);
    else if (!bug) schedule(NEXT_MS);
  };

  doc.addEventListener('visibilitychange', onVisibility);
  schedule(FIRST_MS);

  return () => {
    win.clearTimeout(timer);
    win.clearTimeout(squashTimer); // a squash in progress must not book a new bug after stop()
    doc.removeEventListener('visibilitychange', onVisibility);
    bug?.remove();
    bug = null;
  };
}
