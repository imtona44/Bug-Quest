export const STORAGE_KEY = 'bhr-progress-v1';
export const EVENT = 'progress-change';

export type Progress = Record<string, string[]>;

// Used when localStorage is blocked (private mode, disabled site data).
let memory: Progress = {};
// True after a failed setItem: the in-memory copy is newer than storage.
let writeFailed = false;

function isProgress(v: unknown): v is Progress {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return false;
  return Object.values(v).every(
    (ids) => Array.isArray(ids) && ids.every((id) => typeof id === 'string'),
  );
}

function read(): Progress {
  if (writeFailed) return memory;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (isProgress(parsed)) return parsed;
    }
  } catch {
    // Blocked or corrupt storage: fall back to the in-memory copy.
  }
  return memory;
}

function write(next: Progress): void {
  memory = next;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    writeFailed = false;
  } catch {
    // Blocked storage: the in-memory copy keeps this session working.
    writeFailed = true;
  }
}

export function getProgress(): Progress {
  return read();
}

export function getSolved(room: string): string[] {
  return read()[room] ?? [];
}

export function markSolved(room: string, id: string): void {
  const all = read();
  const solved = all[room] ?? [];
  if (solved.includes(id)) return;
  write({ ...all, [room]: [...solved, id] });
  window.dispatchEvent(new CustomEvent(EVENT, { detail: { room } }));
}

export function subscribe(fn: () => void): () => void {
  window.addEventListener(EVENT, fn);
  window.addEventListener('storage', fn);
  return () => {
    window.removeEventListener(EVENT, fn);
    window.removeEventListener('storage', fn);
  };
}
