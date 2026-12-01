export type WipePattern = 'dissolve' | 'stairs' | 'diamond';
export const PATTERNS: readonly WipePattern[] = ['dissolve', 'stairs', 'diamond'];
/** sessionStorage key that hands the chosen pattern to the next page. */
export const WIPE_KEY = 'bq-wipe';
/** Block size in CSS pixels. */
export const BLOCK = 24;
export const WIPE_MS = 350;
/** Chunky steps per half (cover or uncover). */
export const FRAMES = 12;
export const WIPE_COLOR = '#0e0c1a';

export function isPattern(v: unknown): v is WipePattern {
  return typeof v === 'string' && (PATTERNS as readonly string[]).includes(v);
}

/** Is block (col, row) covered at progress f (0 = clear, 1 = fully covered)? `rank` is this block's dissolve rank. */
export function covered(
  pattern: WipePattern,
  col: number,
  row: number,
  cols: number,
  rows: number,
  f: number,
  rank: number,
): boolean {
  if (f <= 0) return false;
  if (f >= 1) return true;
  switch (pattern) {
    case 'dissolve':
      return rank < f;
    case 'stairs':
      return (col + row) / Math.max(1, cols + rows - 2) < f * 1.05;
    case 'diamond': {
      const dx = Math.abs(col - (cols - 1) / 2) / (cols / 2);
      const dy = Math.abs(row - (rows - 1) / 2) / (rows / 2);
      return (dx + dy) / 2 > 1 - f * 1.02;
    }
  }
}

/** A random, distinct rank in [0, 1) for each of n blocks. */
export function makeRanks(n: number, rand: () => number = Math.random): number[] {
  const order = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const ranks = new Array<number>(n);
  order.forEach((block, i) => (ranks[block] = i / n));
  return ranks;
}

/** A chapter room URL path: /rooms/<slug>/ (not the quiz). */
export function isChapterPath(pathname: string): boolean {
  return /^\/rooms\/[^/]+\/$/.test(pathname);
}

/** Paths that open with a pixel wipe: chapter rooms and the map. */
export function isWipePath(pathname: string): boolean {
  return isChapterPath(pathname) || pathname === '/';
}

type WinLike = Window & typeof globalThis;
interface SwapEvent extends Event {
  viewTransition?: { skipTransition(): void } | null;
}

/** Draw one frame: each canvas pixel is one block (the canvas is scaled up with pixelated rendering). */
function paint(ctx: CanvasRenderingContext2D, pattern: WipePattern, f: number, cols: number, rows: number, ranks: number[]) {
  ctx.clearRect(0, 0, cols, rows);
  ctx.fillStyle = WIPE_COLOR;
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) if (covered(pattern, c, r, cols, rows, f, ranks[r * cols + c])) ctx.fillRect(c, r, 1, 1);
}

let generation = 0;

/** Animate from `from` to `to` (0 = clear, 1 = covered) in FRAMES chunky steps over WIPE_MS. The first frame is drawn at once. */
function animate(canvas: HTMLCanvasElement, pattern: WipePattern, from: number, to: number, win: WinLike, done: () => void) {
  const cols = Math.ceil(win.innerWidth / BLOCK);
  const rows = Math.ceil(win.innerHeight / BLOCK);
  canvas.width = cols;
  canvas.height = rows;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    done();
    return;
  }
  const ranks = makeRanks(cols * rows);
  paint(ctx, pattern, from, cols, rows, ranks);
  const start = win.performance.now();
  let lastStep = 0;
  const id = ++generation;
  const tick = (now: number) => {
    if (id !== generation) return; // a newer animation took over the canvas
    const t = Math.min(1, (now - start) / WIPE_MS);
    const step = Math.round(t * FRAMES);
    if (step !== lastStep) {
      lastStep = step;
      paint(ctx, pattern, from + ((to - from) * step) / FRAMES, cols, rows, ranks);
    }
    if (t < 1) win.requestAnimationFrame(tick);
    else done();
  };
  win.requestAnimationFrame(tick);
}

function clear(canvas: HTMLCanvasElement) {
  canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
}

/**
 * Uncover a page that arrived covered (html[data-wipe], set by the head script), and cover the screen
 * before following a plain click on a chapter-room or map link (see `isWipePath`).
 */
export function startWipe(canvas: HTMLCanvasElement, win: WinLike = window): void {
  const doc = win.document;
  const root = doc.documentElement;
  let leaving = false;
  let failsafe: number | undefined;
  const reset = () => {
    win.clearTimeout(failsafe);
    leaving = false;
    clear(canvas);
    canvas.classList.remove('is-drawing');
  };

  const arrived = root.dataset.wipe;
  if (isPattern(arrived)) {
    // Draw the full cover first, then let the CSS cover go: no flash between the two.
    animate(canvas, arrived, 1, 0, win, () => {
      clear(canvas);
      canvas.classList.remove('is-drawing');
      delete root.dataset.wipe;
    });
    canvas.classList.add('is-drawing');
  } else if (arrived !== undefined) {
    delete root.dataset.wipe;
  }

  doc.addEventListener('click', (e) => {
    if (leaving) {
      // A second click during the cover (e.g. a double-click) must not start its own, uncovered navigation.
      if (e.target instanceof Element && e.target.closest('a')) e.preventDefault();
      return;
    }
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (win.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const a = e.target instanceof Element ? e.target.closest('a') : null;
    if (!a || !a.href || (a.target && a.target !== '_self') || a.hasAttribute('download')) return;
    const dest = new URL(a.href, win.location.href);
    const base = import.meta.env.BASE_URL.replace(/\/$/, '');
    const path = base && dest.pathname.startsWith(base) ? dest.pathname.slice(base.length) || '/' : dest.pathname;
    if (dest.origin !== win.location.origin || !isWipePath(path)) return;
    // Same page (for example a #hash link): no new page would arrive to uncover.
    if (dest.pathname === win.location.pathname) return;
    e.preventDefault();
    doc.querySelectorAll<HTMLDialogElement>('dialog[open]').forEach((d) => d.close()); // a modal sits in the top layer, above the cover
    leaving = true;
    const pattern = PATTERNS[Math.floor(Math.random() * PATTERNS.length)];
    try {
      win.sessionStorage.setItem(WIPE_KEY, pattern);
    } catch {
      // No session storage: the next page just arrives uncovered.
    }
    canvas.classList.add('is-drawing');
    // A cover can cut short this page's own arrival uncover: it is no longer arriving.
    delete root.dataset.wipe;
    animate(canvas, pattern, 0, 1, win, () => {
      win.location.assign(dest.href);
      // If the navigation is stopped or never commits, don't leave this page black (and don't let a later page uncover by surprise).
      failsafe = win.setTimeout(() => {
        reset();
        try {
          win.sessionStorage.removeItem(WIPE_KEY);
        } catch {}
      }, 4000);
    });
  });

  // The cover replaces the page-slide view transition for this navigation.
  win.addEventListener('pageswap', (e) => {
    if (leaving) (e as SwapEvent).viewTransition?.skipTransition();
  });
  // Back/forward cache: a page restored after leaving must not stay covered.
  win.addEventListener('pageshow', (e) => {
    if ((e as PageTransitionEvent).persisted) {
      reset();
    }
  });
}
