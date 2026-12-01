import { EVENT, type Progress } from './progress';
import { LEGACY_IDS } from './legacy';
import type { Best, Stars } from './score';

export const BEST_KEY = 'bq-best-v1';

// Used when localStorage is blocked.
let memory: Best | null = null;
// True after a failed setItem: the in-memory copy is newer than storage.
let writeFailed = false;

function isBest(v: unknown): v is Best {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return false;
  return Object.values(v).every((s) => s === 0 || s === 1 || s === 2 || s === 3);
}

function read(): Best | null {
  if (writeFailed) return memory;
  try {
    const raw = window.localStorage.getItem(BEST_KEY);
    if (raw !== null) {
      const parsed: unknown = JSON.parse(raw);
      if (isBest(parsed)) return parsed;
    }
  } catch {
    // Blocked or corrupt storage: fall back to the in-memory copy.
  }
  return memory;
}

function write(next: Best): void {
  memory = next;
  try {
    window.localStorage.setItem(BEST_KEY, JSON.stringify(next));
    writeFailed = false;
  } catch {
    writeFailed = true;
  }
}

/** Saves from before question banks: a level whose original questions were all solved counts as 3 stars. */
export function migrate(progress: Progress, legacy: Readonly<Record<string, readonly string[]>> = LEGACY_IDS): Best {
  const best: Best = {};
  for (const [id, ids] of Object.entries(legacy)) {
    const solved = progress[id] ?? [];
    if (ids.length > 0 && ids.every((q) => solved.includes(q))) best[id] = 3;
  }
  return best;
}

/** Best stars per level. The first call on a device migrates old saves once and stores the result. */
export function getBest(progress: Progress): Best {
  const saved = read();
  if (saved) return saved;
  const migrated = migrate(progress);
  write(migrated);
  return migrated;
}

/** Keep the better of the stored best and this run's stars; tell the islands when it improves. */
export function recordRun(room: string, stars: Stars, progress: Progress): void {
  const best = getBest(progress);
  if (stars <= (best[room] ?? 0)) return;
  write({ ...best, [room]: stars });
  window.dispatchEvent(new CustomEvent(EVENT, { detail: { room } }));
}

export const CLEARED_KEY = 'bq-cleared-v1';
// Levels beaten with 0 stars (best only records stars). Same blocked-storage fallback as best.
let clearedMemory: string[] | null = null;
let clearedWriteFailed = false;

/** Level ids whose boss has been beaten at any star count, including 0. */
export function getCleared(): string[] {
  if (clearedWriteFailed && clearedMemory) return clearedMemory;
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(CLEARED_KEY);
  } catch {
    return clearedMemory ?? [];
  }
  try {
    const parsed: unknown = raw === null ? [] : JSON.parse(raw);
    return Array.isArray(parsed) && parsed.every((x) => typeof x === 'string') ? parsed : [];
  } catch {
    return [];
  }
}

export function markCleared(room: string): void {
  const cleared = getCleared();
  if (cleared.includes(room)) return;
  const next = [...cleared, room];
  clearedMemory = next;
  try {
    window.localStorage.setItem(CLEARED_KEY, JSON.stringify(next));
    clearedWriteFailed = false;
  } catch {
    clearedWriteFailed = true;
  }
  window.dispatchEvent(new CustomEvent(EVENT, { detail: { room } }));
}
