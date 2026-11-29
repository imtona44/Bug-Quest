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
