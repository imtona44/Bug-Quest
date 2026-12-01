import type { Progress } from './progress';

/** One level, as the islands see it. Built on the server from the rooms collection. */
export interface Level {
  id: string; // room slug, e.g. "xss"
  n: number; // level number = book chapter (1..19)
  title: string;
  total: number; // questions in the level's bank
  href: string; // already passed through url()
  track: string; // track id = world
  difficulty: string;
  minutes: number;
}

export type Stars = 0 | 1 | 2 | 3;
/** Best stars ever earned per level id (stored in bq-best-v1). */
export type Best = Record<string, Stars>;
export const XP_PER_ANSWER = 100;

/** Correct answers saved for a level, capped at its bank size. */
export function solvedIn(progress: Progress, level: Pick<Level, 'id' | 'total'>): number {
  return Math.min(progress[level.id]?.length ?? 0, level.total);
}

/** Stars = the best boss-fight run ever (see best.ts). */
export function levelStars(best: Best, level: Pick<Level, 'id'>): Stars {
  return best[level.id] ?? 0;
}

/** A level is cleared once its boss has been beaten, at any star count (0-star wins live in `cleared`). */
export function isCleared(best: Best, level: Pick<Level, 'id'>, cleared: readonly string[] = []): boolean {
  return levelStars(best, level) > 0 || cleared.includes(level.id);
}

export function xpFor(progress: Progress, levels: LevelRef[]): number {
  return levels.reduce((sum, l) => sum + solvedIn(progress, l) * XP_PER_ANSWER, 0);
}

export function clearedCount(best: Best, levels: LevelRef[], cleared: readonly string[] = []): number {
  return levels.filter((l) => l.total > 0 && isCleared(best, l, cleared)).length;
}

export type LevelRef = Pick<Level, 'id' | 'total'>;

export function starTotals(best: Best, levels: LevelRef[]): { got: number; max: number } {
  const scored = levels.filter((l) => l.total > 0);
  return {
    got: scored.reduce((sum, l) => sum + levelStars(best, l), 0),
    max: scored.length * 3,
  };
}

/** The first level with questions that isn't cleared yet, or null when all are. */
export function continueLevel<T extends LevelRef>(levels: T[], best: Best, cleared: readonly string[] = []): T | null {
  return levels.find((l) => l.total > 0 && !isCleared(best, l, cleared)) ?? null;
}

export interface RoomLike {
  id: string;
  data: { title: string; order: number; track: string; difficulty: string; minutes: number };
}

/** Sort rooms by `order` and number them 1..n; level N is book chapter N. `totalOf` gives each bank's size. */
export function buildLevels(
  rooms: RoomLike[],
  totalOf: (id: string) => number,
  toHref: (path: string) => string,
): Level[] {
  return [...rooms]
    .sort((a, b) => a.data.order - b.data.order)
    .map((r, i) => ({
      id: r.id,
      n: i + 1,
      title: r.data.title,
      total: totalOf(r.id),
      href: toHref(`/rooms/${r.id}/`),
      track: r.data.track,
      difficulty: r.data.difficulty,
      minutes: r.data.minutes,
    }));
}
