import { play } from './sound';
import { addItem, type ItemKind } from './items';
import { toast } from './toast';

/** The first bug arrives this long after load (ms, random in range). */
export const FIRST_MS: [number, number] = [10_000, 20_000];
/** Each next bug arrives this long after the previous one leaves. */
export const NEXT_MS: [number, number] = [25_000, 45_000];
/** How long the squash shows before the bug is removed. */
export const SQUASH_MS = 450;

export type BugKind = 'green' | 'blue' | 'gold';
/** Colour, how often it shows up, and the item a squashed one drops. */
export const BUG_KINDS: Record<BugKind, { color: string; weight: number; drop: ItemKind }> = {
  green: { color: '#38b764', weight: 0.45, drop: 'fifty' },
  blue: { color: '#41a6f6', weight: 0.4, drop: 'swap' },
  gold: { color: '#ffcd75', weight: 0.15, drop: 'heal' },
};
const KIND_ORDER: BugKind[] = ['green', 'blue', 'gold'];
const DROP_LABEL: Record<ItemKind, string> = { fifty: '50/50', swap: 'SWAP', heal: 'HEAL' };
/** The whole flight, in ms. */
const FLIGHT_MS: Record<BugKind, number> = { green: 14_000, blue: 16_000, gold: 9_000 };
/** Each segment of the path is played in this many pixel steps. */
const STEPS_PER_SEGMENT = 8;

/** Picks a kind by cumulative weight (0 -> green, 0.5 -> blue, 0.9 -> gold). */
export function pickKind(rand: () => number): BugKind {
  const r = rand();
  let sum = 0;
  for (const k of KIND_ORDER) {
    sum += BUG_KINDS[k].weight;
    if (r < sum) return k;
  }
  return 'gold';
}

type Pt = { x: number; y: number };

/**
 * Waypoints for the top-left corner of the bug. Every one but a trailing exit point stays inside
 * [16, w-48] x [16, h-48]; an exit point is off-screen on purpose.
 */
export function pathFor(kind: BugKind, w: number, h: number, rand: () => number): Pt[] {
  const xMin = 16;
  const yMin = 16;
  const xMax = Math.max(xMin, w - 48);
  const yMax = Math.max(yMin, h - 48);
  const spanX = xMax - xMin;
  const spanY = yMax - yMin;
  const side = () => (rand() < 0.5 ? -48 : w + 48);

  if (kind === 'green') {
    // Diagonal zig-zag: marches across while bouncing between a high and a low band.
    const ltr = rand() < 0.5;
    const pts = Array.from({ length: 6 }, (_, i) => {
      const t = ltr ? i / 5 : 1 - i / 5;
      const band = i % 2 === 0 ? 0.2 * rand() : 0.8 + 0.2 * rand();
      return { x: xMin + spanX * t, y: yMin + spanY * band };
    });
    // Then off the side it was marching toward, so it leaves instead of vanishing mid-screen.
    return [...pts, { x: ltr ? w + 48 : -48, y: pts[5].y }];
  }
  if (kind === 'blue') {
    // One full lap of a circle, then off the side nearest where it started.
    const r = Math.min(w, h) * 0.3;
    const mid = (lo: number, hi: number) => (hi < lo ? (lo + hi) / 2 : lo + rand() * (hi - lo));
    const cx = mid(xMin + r, xMax - r);
    const cy = mid(yMin + r, yMax - r);
    const pts = Array.from({ length: 16 }, (_, i) => {
      const a = (i / 16) * Math.PI * 2;
      return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r };
    });
    // Rounding keeps the pixels crisp; the clamp keeps a rounding error from leaving the box.
    const snap = ({ x, y }: Pt): Pt => ({
      x: Math.min(xMax, Math.max(xMin, Math.round(x))),
      y: Math.min(yMax, Math.max(yMin, Math.round(y))),
    });
    const loop = [...pts.map(snap), snap(pts[0])];
    return [...loop, { x: loop[0].x < w / 2 ? -48 : w + 48, y: loop[0].y }];
  }
  const pts = Array.from({ length: 6 }, () => ({ x: xMin + rand() * spanX, y: yMin + rand() * spanY }));
  return [...pts, { x: side(), y: pts[5].y }];
}

// An 8x7 pixel bug: body, and two alternating leg frames. Rotated in CSS so the antennae lead.
const SPRITE =
  '<span class="bug-face"><span class="bug-squish"><svg viewBox="0 0 8 7" width="32" height="28" shape-rendering="crispEdges" fill="currentColor" aria-hidden="true">' +
  '<path d="M2 0h1v1H2zM5 0h1v1H5zM3 1h2v1H3zM1 2h6v1H1zM0 3h3v1H0zM5 3h3v1H5zM1 4h6v1H1zM2 5h4v1H2z"/>' +
  '<path class="bug-legs-a" d="M0 5h1v1H0zM7 5h1v1H7z"/>' +
  '<path class="bug-legs-b" d="M1 6h1v1H1zM6 6h1v1H6z"/>' +
  '</svg></span></span>';
// Two pixel stars that blink on the gold bug, one on while the other is off.
const SPARKS =
  '<svg class="bug-spark bug-spark-a" viewBox="0 0 5 5" width="10" height="10" shape-rendering="crispEdges" fill="currentColor" aria-hidden="true"><path d="M2 0h1v5H2zM0 2h5v1H0z"/></svg>' +
  '<svg class="bug-spark bug-spark-b" viewBox="0 0 5 5" width="10" height="10" shape-rendering="crispEdges" fill="currentColor" aria-hidden="true"><path d="M2 0h1v5H2zM0 2h5v1H0z"/></svg>';
// Where the eight gold squash bits fly (px).
const BITS: [number, number][] = [
  [-20, -14], [0, -16], [20, -14], [28, 0], [20, 14], [0, 16], [-20, 14], [-28, 0],
];

export function startBug(
  host: HTMLElement,
  win: Window & typeof globalThis = window,
  rand: () => number = Math.random,
  opts: { first?: [number, number]; kind?: BugKind } = {},
): () => void {
  if (win.matchMedia('(prefers-reduced-motion: reduce)').matches) return () => {};
  const doc = win.document;
  let timer: number | undefined;
  let squashTimer: number | undefined;
  let bug: HTMLButtonElement | null = null;
  let flight: Animation | null = null;
  let facing: Animation | null = null;

  const schedule = ([lo, hi]: [number, number]) => {
    win.clearTimeout(timer);
    timer = win.setTimeout(spawn, lo + rand() * (hi - lo));
  };
  const leave = () => {
    flight?.cancel();
    facing?.cancel();
    flight = facing = null;
    bug?.remove();
    bug = null;
    if (!doc.hidden) schedule(NEXT_MS); // onVisibility books one when the tab comes back
  };
  const squash = (b: HTMLButtonElement, kind: BugKind) => {
    if (b.classList.contains('is-squashed')) return;
    b.classList.add('is-squashed');
    flight?.pause?.();
    facing?.pause?.();
    play('squash');
    for (const [dx, dy] of BITS) {
      const bit = doc.createElement('span');
      bit.className = 'bug-bit';
      bit.style.setProperty('--dx', `${dx}px`);
      bit.style.setProperty('--dy', `${dy}px`);
      b.append(bit);
    }
    const drop = BUG_KINDS[kind].drop;
    const r = b.getBoundingClientRect();
    const label = DROP_LABEL[drop];
    toast(addItem(drop) === 'added' ? `+1 ${label}` : `${label} FULL`, { x: r.left + r.width / 2, y: r.top });
    squashTimer = win.setTimeout(leave, SQUASH_MS);
  };
  function spawn() {
    if (bug) return;
    const kind = opts.kind ?? pickKind(rand);
    const pts = pathFor(kind, win.innerWidth, win.innerHeight, rand);
    const b = doc.createElement('button');
    b.type = 'button';
    b.tabIndex = -1;
    b.className = `wander-bug bug-${kind}`;
    b.style.color = BUG_KINDS[kind].color;
    b.style.transform = `translate(${pts[0].x}px, ${pts[0].y}px)`; // no flash at the corner before the flight starts
    b.innerHTML = kind === 'gold' ? SPRITE + SPARKS : SPRITE;
    b.addEventListener('pointerdown', (e) => e.preventDefault()); // don't move focus to a decorative, soon-removed button
    b.addEventListener('click', () => squash(b, kind));
    host.append(b);
    bug = b;
    const anim = b.animate(
      pts.map((p) => ({ transform: `translate(${p.x}px, ${p.y}px)` })),
      { duration: FLIGHT_MS[kind], easing: `steps(${(pts.length - 1) * STEPS_PER_SEGMENT})`, fill: 'forwards' },
    );
    flight = anim;
    // Face where it flies, per path segment. The button's own transform is the flight, so the flip lives on an
    // inner wrapper; each keyframe holds (steps(1)) until the next, so the flip lands as a segment starts.
    const face = b.querySelector<HTMLElement>('.bug-face');
    if (face) {
      const flips = pts.map((p, i) => {
        const dx = i < pts.length - 1 ? pts[i + 1].x - p.x : p.x - pts[i - 1].x;
        return dx < 0 ? -1 : 1;
      });
      facing = face.animate(
        flips.map((f) => ({ transform: `scaleX(${f})`, easing: 'steps(1, end)' })),
        { duration: FLIGHT_MS[kind], fill: 'forwards' },
      );
    }
    anim.finished.then(
      () => {
        if (bug === b && !b.classList.contains('is-squashed')) leave();
      },
      () => {}, // cancelled: the bug was removed
    );
  }
  const onVisibility = () => {
    if (doc.hidden) win.clearTimeout(timer);
    else if (!bug) schedule(NEXT_MS);
  };

  doc.addEventListener('visibilitychange', onVisibility);
  schedule(opts.first ?? FIRST_MS);

  return () => {
    win.clearTimeout(timer);
    win.clearTimeout(squashTimer); // a squash in progress must not book a new bug after stop()
    doc.removeEventListener('visibilitychange', onVisibility);
    flight?.cancel();
    facing?.cancel();
    flight = facing = null;
    bug?.remove();
    bug = null;
  };
}
