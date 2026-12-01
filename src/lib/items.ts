export type ItemKind = 'fifty' | 'swap' | 'heal';
export const ITEM_KINDS: readonly ItemKind[] = ['fifty', 'swap', 'heal'];
export const ITEM_CAP = 3;
export const ITEMS_KEY = 'bq-items-v1';
export const ITEMS_EVENT = 'items-change';
export const LESSON_KEY = 'bq-lesson-bonus-v1';

export type Items = Record<ItemKind, number>;

const EMPTY = (): Items => ({ fifty: 0, swap: 0, heal: 0 });

/** Whatever was stored becomes a whole number of each item, 0..ITEM_CAP. */
export function clampItems(v: unknown): Items {
  const src = typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
  const out = EMPTY();
  for (const k of ITEM_KINDS) {
    const n = src[k];
    out[k] = typeof n === 'number' && Number.isFinite(n) ? Math.max(0, Math.min(ITEM_CAP, Math.floor(n))) : 0;
  }
  return out;
}

// Used when localStorage is blocked.
let memory: Items | null = null;
let lessonMemory: string[] | null = null;
// True after a failed setItem: the in-memory copy is newer than storage.
let writeFailed = false;
let lessonWriteFailed = false;

export function getItems(): Items {
  if (writeFailed && memory) return memory;
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(ITEMS_KEY);
  } catch {
    // Blocked storage: fall back to the in-memory copy.
    return memory ?? EMPTY();
  }
  try {
    return raw === null ? EMPTY() : clampItems(JSON.parse(raw));
  } catch {
    return EMPTY(); // corrupt data
  }
}

function writeItems(next: Items): void {
  memory = next;
  try {
    window.localStorage.setItem(ITEMS_KEY, JSON.stringify(next));
    writeFailed = false;
  } catch {
    writeFailed = true;
  }
  window.dispatchEvent(new CustomEvent(ITEMS_EVENT));
}

export function addItem(kind: ItemKind): 'added' | 'full' {
  const items = getItems();
  if (items[kind] >= ITEM_CAP) return 'full';
  writeItems({ ...items, [kind]: items[kind] + 1 });
  return 'added';
}

export function spendItem(kind: ItemKind): boolean {
  const items = getItems();
  if (items[kind] <= 0) return false;
  writeItems({ ...items, [kind]: items[kind] - 1 });
  return true;
}

export function subscribeItems(fn: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key === ITEMS_KEY) fn();
  };
  window.addEventListener(ITEMS_EVENT, fn);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(ITEMS_EVENT, fn);
    window.removeEventListener('storage', onStorage);
  };
}

/** A random kind that isn't full yet, or null when all three are at the cap. */
export function pickBonus(items: Items, rand: () => number = Math.random): ItemKind | null {
  const open = ITEM_KINDS.filter((k) => items[k] < ITEM_CAP);
  return open.length === 0 ? null : open[Math.floor(rand() * open.length)];
}

function readLessons(): string[] {
  if (lessonWriteFailed && lessonMemory) return lessonMemory;
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(LESSON_KEY);
  } catch {
    // Blocked storage: fall back to the in-memory copy.
    return lessonMemory ?? [];
  }
  try {
    const parsed: unknown = raw === null ? [] : JSON.parse(raw);
    return Array.isArray(parsed) && parsed.every((x) => typeof x === 'string') ? parsed : [];
  } catch {
    return []; // corrupt data
  }
}

/** The once-per-room reading bonus. Returns null when this room already paid out. */
export function claimLessonBonus(room: string, rand: () => number = Math.random): { kind: ItemKind | null } | null {
  const done = readLessons();
  if (done.includes(room)) return null;
  const next = [...done, room];
  lessonMemory = next;
  try {
    window.localStorage.setItem(LESSON_KEY, JSON.stringify(next));
    lessonWriteFailed = false;
  } catch {
    lessonWriteFailed = true;
  }
  const kind = pickBonus(getItems(), rand);
  if (kind) addItem(kind);
  return { kind };
}
