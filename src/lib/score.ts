import type { Progress } from './progress';

/** One level, as the islands see it. Built on the server from the rooms collection. */
export interface Level {
  id: string; // room slug, e.g. "xss"
  n: number; // level number = book chapter (1..19)
  title: string;
  total: number; // number of questions
  href: string; // already passed through url()
  track: string; // track id = world
  difficulty: string;
  minutes: number;
}

export type Stars = 0 | 1 | 2 | 3;
/** Best stars ever earned per level id (stored in bq-best-v1). */
export type Best = Record<string, Stars>;
export const XP_PER_ANSWER = 100;

/** 1 star for any correct answer, 2 for at least half, 3 for all. */
export function starsFor(solved: number, total: number): Stars {
  if (total <= 0 || solved <= 0) return 0;
  const s = Math.min(solved, total);
  if (s === total) return 3;
  if (s * 2 >= total) return 2;
  return 1;
}

/** Correct answers saved for a level, capped at its question count (old ids never push it over). */
export function solvedIn(progress: Progress, level: Pick<Level, 'id' | 'total'>): number {
  return Math.min(progress[level.id]?.length ?? 0, level.total);
}

export function levelStars(progress: Progress, level: Pick<Level, 'id' | 'total'>): Stars {
  return starsFor(solvedIn(progress, level), level.total);
}

export function isCleared(progress: Progress, level: Pick<Level, 'id' | 'total'>): boolean {
  return level.total > 0 && solvedIn(progress, level) === level.total;
}

export function xpFor(progress: Progress, levels: LevelRef[]): number {
  return levels.reduce((sum, l) => sum + solvedIn(progress, l) * XP_PER_ANSWER, 0);
}

export function clearedCount(progress: Progress, levels: LevelRef[]): number {
  return levels.filter((l) => isCleared(progress, l)).length;
}

export type LevelRef = Pick<Level, 'id' | 'total'>;

export function starTotals(progress: Progress, levels: LevelRef[]): { got: number; max: number } {
  const scored = levels.filter((l) => l.total > 0);
  return {
    got: scored.reduce((sum, l) => sum + levelStars(progress, l), 0),
    max: scored.length * 3,
  };
}

/** The first level with questions that isn't fully cleared, or null when all are. */
export function continueLevel<T extends LevelRef>(levels: T[], progress: Progress): T | null {
  return levels.find((l) => l.total > 0 && !isCleared(progress, l)) ?? null;
}

export interface RoomLike {
  id: string;
  data: { title: string; order: number; track: string; questions: number; difficulty: string; minutes: number };
}

/** Sort rooms by `order` and number them 1..n; level N is book chapter N. */
export function buildLevels(rooms: RoomLike[], toHref: (path: string) => string): Level[] {
  return [...rooms]
    .sort((a, b) => a.data.order - b.data.order)
    .map((r, i) => ({
      id: r.id,
      n: i + 1,
      title: r.data.title,
      total: r.data.questions,
      href: toHref(`/rooms/${r.id}/`),
      track: r.data.track,
      difficulty: r.data.difficulty,
      minutes: r.data.minutes,
    }));
}
