# Bug Quest: Boss Fights, Retakes, Pop-ups and Pixel Transitions — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn each level's quiz into a retakeable boss fight with 3 hearts and 5 questions drawn from a 10-question bank. A tampered or revealed question must never score. Show results in a centred retro pop-up with a red ribbon, and cover chapter loads with a random pixel transition.

**Architecture:**
- **Pure modules:**
  - `src/lib/run.ts`: the run state machine and the question draw;
  - `src/lib/best.ts`: best stars per level, plus a one-time migration of old saves;
  - `src/lib/legacy.ts`: a frozen table of the old per-level question counts;
  - `src/lib/wipe.ts`: the pixel-wipe patterns.
- **React islands:**
  - `BossFight` plays the run;
  - `RunSummary` shows the result;
  - `RunDialog` puts that result in a native `<dialog>`.
- **Question banks** move from MDX to JSON content files.
- **The pixel wipe** is a canvas overlay. It's driven by a document click listener and finished on the next page by a head script plus a module script.

**Tech Stack:** Astro 7.4 (content collections, `glob` loader with JSON), React 19, TypeScript 6, Vitest 5 (jsdom), Playwright 1.65. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-11-29-bug-quest-boss-fights-design.md`

## Execution notes (from the user)

- **Models:** sonnet and haiku implement; Opus 5.5 does every review (each task and the final whole-plan review). Implementers never use opus.

  | Task | Model | Why |
  |---|---|---|
  | 1 | haiku | pure TS with complete code and tests |
  | 2 | sonnet | data move, the boss fight island, scoring switch, e2e rewrite |
  | 3 | sonnet | dialog, animation and focus |
  | 4 | sonnet | navigation interception and cross-page handoff |
  | 5 | sonnet | writing questions for levels 1–10 |
  | 6 | sonnet | writing questions for levels 11–19 |
  | 7 | haiku | verification only |

- **Rules for every task:**
  - Local commits only. Never push.
  - Use the configured git identity. Never pass `--author`.
  - No `Co-Authored-By` trailer and no AI attribution lines.
  - Never kill a process you didn't start.
- **Port check:** before Playwright, run `powershell -NoProfile -Command "Get-NetTCPConnection -LocalPort 4321 -State Listen -ErrorAction SilentlyContinue"`. It must print nothing; if it prints anything, report it and stop. Playwright builds and serves the site itself.
- **Editing:**
  - Use the Edit or Write tools for files, not `sed`.
  - Room MDX files use CRLF line endings; keep them.
  - Afterwards, `grep -rn "â€\|Ã" src tests` must print nothing.
- **Scratchpad:** one-off scripts go in the scratchpad the controller gives you, never in the repo.

## Global Constraints

- **Progress:** `bhr-progress-v1` keeps its format (`Record<string, string[]>`, ids of questions ever answered right), and every existing question id keeps its exact id, prompt, answers and hint.
- **Best stars:** new key `bq-best-v1` = `Record<string, 0|1|2|3>`. Every storage access is in try/catch, with an in-memory fallback and a `writeFailed` flag like `progress.ts`.
- **Runs:** `RUN_SIZE = 5`, or the whole bank if it's smaller. `HEARTS = 3`. A retake has at least `NEW_PER_RETAKE = 3` questions not in the previous run, when the bank allows.
- **Answering:**
  - A wrong answer costs a heart and you retry the same question.
  - A Reveal costs a heart and the question is missed.
  - 0 hearts is game over.
  - Clearing earns stars equal to the hearts left.
  - The stored best is the max ever.
  - XP is +100 for the first-ever correct answer to each question id.
- **Tamper rule:** `answer()`, `reveal()` and `next()` change nothing unless the run is in the phase that allows them. The UI never trusts `disabled` attributes.
- **Old saves:** a level whose original questions were all solved before banks counts as ★★★, migrated exactly once (when `bq-best-v1` has never been written).
- **Reduced motion:**
  - no correct-ribbon flash (go straight to the next question);
  - no pop-up spring, ribbon slide, sparkle or star pop;
  - no pixel wipe.
  - The existing CSS kill switch stays.
- **Styling:**
  - No CSS animation uses `infinite`.
  - No `blur()`, gradients, `backdrop-filter`, or `border-radius` above 0. The star `text-shadow` glow is the only glow.
  - Press Start 2P only for headings, labels and buttons at 0.625rem or larger.
- **Accessibility:** Lighthouse accessibility 100 (day) and axe-core 0 violations in both themes on `/`, `/rooms/xss/` and `/rooms/xss/quiz/`, including with a result dialog open.

## File structure

| File | Task | Responsibility |
|---|---|---|
| `src/lib/legacy.ts` | 1 | frozen old question counts (migration only) |
| `src/lib/run.ts` | 1 | run state machine, draw, stars for a run |
| `src/lib/best.ts` | 1 | best stars storage, migration, `recordRun` |
| `src/lib/wipe.ts` | 1, 4 | wipe patterns (pure, Task 1) and the DOM driver (Task 4) |
| `src/lib/sound.ts` | 1 | adds the `gameover` sound |
| `src/lib/score.ts` | 1, 2 | `Best` type (1); stars, cleared and continue from best; level totals from banks (2) |
| `src/content/quizzes/*.json` | 2, 5, 6 | question banks (converted in 2; grown to 10 in 5 and 6) |
| `src/content.config.ts`, `src/lib/rooms.ts` | 2 | JSON bank collection, `getBanks`, totals |
| `src/components/BossFight.tsx`/`.css`, `RunSummary.tsx` | 2 | the boss fight and the result block |
| `src/components/RunDialog.tsx`/`.css` | 3 | result pop-up with ribbon and sparkle |
| `src/components/PixelWipe.astro` | 4 | wipe canvas, head handoff and mount |
| layouts, pages, `Hud`/`Stars`/`ContinueButton` | 2–4 | wiring |
| `tests/unit/*`, `tests/e2e/site.spec.ts` | all | tests |

Removed in Task 2: `src/components/Question.tsx`/`.css`, `ProgressBar.tsx`/`.css`, `LevelClear.tsx`/`.css`, and `src/content/quizzes/*.mdx`.

---

### Task 1: Engine (run, best, legacy, wipe patterns, game-over sound)

**Files:**
- Create:
  - `src/lib/legacy.ts`, `src/lib/run.ts`, `src/lib/best.ts` and `src/lib/wipe.ts`;
  - `tests/unit/run.test.ts`, `tests/unit/best.test.ts` and `tests/unit/wipe.test.ts`.
- Modify:
  - `src/lib/score.ts` (add one type export only);
  - `src/lib/sound.ts`;
  - `tests/unit/sound.test.ts`.

**Interfaces:**
- **Produces, for later tasks:**
  - `score.ts`: `export type Best = Record<string, Stars>;`.
  - `legacy.ts`: `LEGACY_QUESTIONS`.
  - `run.ts`: `RUN_SIZE`, `HEARTS`, `NEW_PER_RETAKE`, `BankQuestion`, `Phase`, `RunState`, `shuffle`, `drawRun`, `startRun`, `answer`, `reveal`, `next`, `runStars`.
  - `best.ts`: `BEST_KEY`, `migrate`, `getBest(progress)`, `recordRun(room, stars, progress)`.
  - `wipe.ts`: `WipePattern`, `PATTERNS`, `WIPE_KEY`, `BLOCK`, `WIPE_MS`, `FRAMES`, `WIPE_COLOR`, `isPattern`, `covered`, `makeRanks`, `isChapterPath`.
  - `sound.ts`: the `SoundName` union gains `'gameover'`.
- **Nothing is wired into the UI yet.** Existing code and tests must keep passing.

- [ ] **Step 1: Write the failing tests**

`tests/unit/run.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import {
  HEARTS,
  RUN_SIZE,
  answer,
  drawRun,
  next,
  reveal,
  runStars,
  startRun,
  type BankQuestion,
  type RunState,
} from '../../src/lib/run';

const bank: BankQuestion[] = Array.from({ length: 10 }, (_, i) => ({
  id: `q${i}`,
  prompt: `Prompt ${i}`,
  answer: [`a${i}`, `alt${i}`],
  hint: 'h',
}));
const right = (s: RunState) => (s.questions[s.index].answer as string[])[0];

describe('drawRun', () => {
  it('draws RUN_SIZE different questions from the bank', () => {
    const run = drawRun(bank);
    expect(run).toHaveLength(RUN_SIZE);
    expect(new Set(run.map((q) => q.id)).size).toBe(RUN_SIZE);
    expect(run.every((q) => bank.includes(q))).toBe(true);
  });
  it('draws the whole bank when it is smaller than a run', () => {
    expect(drawRun(bank.slice(0, 3))).toHaveLength(3);
  });
  it('puts at least 3 new questions in every retake', () => {
    for (let i = 0; i < 200; i++) {
      const last = drawRun(bank).map((q) => q.id);
      const fresh = drawRun(bank, last).filter((q) => !last.includes(q.id));
      expect(fresh.length).toBeGreaterThanOrEqual(3);
    }
  });
  it('still draws a full run when every question was in the last run', () => {
    const small = bank.slice(0, 4);
    expect(drawRun(small, small.map((q) => q.id))).toHaveLength(4);
  });
});

describe('a run', () => {
  it('starts on the first question with full hearts', () => {
    const s = startRun(bank);
    expect(s).toMatchObject({ index: 0, hearts: HEARTS, phase: 'asking', right: 0, xp: 0 });
  });

  it('scores a right answer, with XP only the first time', () => {
    const s = startRun(bank);
    const first = answer(s, right(s), false);
    expect(first.outcome).toBe('right');
    expect(first.state).toMatchObject({ phase: 'correct', right: 1, xp: 100, hearts: 3 });
    expect(answer(s, right(s), true).state.xp).toBe(0);
  });

  it('accepts any listed spelling, ignoring case and spaces', () => {
    const s = startRun(bank);
    const alt = (s.questions[0].answer as string[])[1];
    expect(answer(s, `  ${alt.toUpperCase()} `, false).outcome).toBe('right');
  });

  it('takes a heart for a wrong answer and keeps the same question', () => {
    const s = startRun(bank);
    const { state, outcome } = answer(s, 'nope', false);
    expect(outcome).toBe('wrong');
    expect(state).toMatchObject({ phase: 'asking', index: 0, hearts: 2 });
  });

  it('ends the run on the third miss', () => {
    let s = startRun(bank);
    s = answer(s, 'x', false).state;
    s = answer(s, 'x', false).state;
    s = answer(s, 'x', false).state;
    expect(s).toMatchObject({ phase: 'over', hearts: 0 });
    expect(runStars(s)).toBe(0);
  });

  it('takes a heart for a reveal and marks the question missed', () => {
    const s = reveal(startRun(bank));
    expect(s).toMatchObject({ phase: 'revealed', hearts: 2, right: 0 });
  });

  it('ends the run when a reveal spends the last heart', () => {
    let s = startRun(bank);
    s = answer(s, 'x', false).state;
    s = answer(s, 'x', false).state;
    expect(reveal(s).phase).toBe('over');
  });

  it('moves on after a right answer or a reveal, and clears after the last question', () => {
    let s = startRun(bank);
    s = next(answer(s, right(s), false).state);
    expect(s).toMatchObject({ phase: 'asking', index: 1 });
    s = next(reveal(s));
    expect(s).toMatchObject({ phase: 'asking', index: 2, hearts: 2 });
    while (s.phase === 'asking') s = next(answer(s, right(s), false).state);
    expect(s.phase).toBe('clear');
    expect(runStars(s)).toBe(2);
    expect(s.right).toBe(RUN_SIZE - 1);
  });

  it('gives 3 stars for a clear with no hearts lost', () => {
    let s = startRun(bank);
    while (s.phase === 'asking') s = next(answer(s, right(s), false).state);
    expect(runStars(s)).toBe(3);
  });

  it('ignores answers, reveals and skips outside their phase (tamper-proof)', () => {
    const revealed = reveal(startRun(bank));
    const tampered = answer(revealed, (revealed.questions[0].answer as string[])[0], false);
    expect(tampered.outcome).toBe('ignored');
    expect(tampered.state).toBe(revealed);
    expect(reveal(revealed)).toBe(revealed);

    const asking = startRun(bank);
    expect(next(asking)).toBe(asking);

    let over = startRun(bank);
    for (let i = 0; i < 3; i++) over = answer(over, 'x', false).state;
    expect(answer(over, right(over), false).outcome).toBe('ignored');
    expect(reveal(over)).toBe(over);
    expect(next(over)).toBe(over);
  });
});
```

`tests/unit/best.test.ts`:

```ts
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LEGACY_QUESTIONS } from '../../src/lib/legacy';

async function load() {
  vi.resetModules();
  return import('../../src/lib/best');
}

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('LEGACY_QUESTIONS', () => {
  it('lists the 19 levels with their original question counts', () => {
    expect(Object.keys(LEGACY_QUESTIONS)).toHaveLength(19);
    expect(Object.values(LEGACY_QUESTIONS).every((n) => n === 4 || n === 5)).toBe(true);
  });
});

describe('migrate', () => {
  it('gives 3 stars to levels whose original questions were all solved', async () => {
    const { migrate } = await load();
    expect(migrate({ basics: ['a', 'b', 'c', 'd'], xss: ['a'] }, { basics: 4, xss: 4 })).toEqual({ basics: 3 });
  });
  it('skips levels without original questions', async () => {
    const { migrate } = await load();
    expect(migrate({ x: [] }, { x: 0 })).toEqual({});
  });
});

describe('getBest', () => {
  it('migrates old saves once, then keeps what it stored', async () => {
    const { getBest, BEST_KEY } = await load();
    const four = ['1', '2', '3', '4'];
    expect(getBest({ basics: four })).toEqual({ basics: 3 });
    expect(JSON.parse(localStorage.getItem(BEST_KEY)!)).toEqual({ basics: 3 });
    // Later correct answers never re-run the migration.
    expect(getBest({ basics: four, xss: four })).toEqual({ basics: 3 });
  });
  it('stores an empty best for a new player', async () => {
    const { getBest, BEST_KEY } = await load();
    expect(getBest({})).toEqual({});
    expect(localStorage.getItem(BEST_KEY)).toBe('{}');
  });
  it('replaces corrupt storage', async () => {
    const { getBest, BEST_KEY } = await load();
    localStorage.setItem(BEST_KEY, '{"xss":9}');
    expect(getBest({})).toEqual({});
  });
});

describe('recordRun', () => {
  it('keeps the better result and tells listeners only when it improves', async () => {
    const { getBest, recordRun } = await load();
    const fn = vi.fn();
    window.addEventListener('progress-change', fn);
    recordRun('xss', 2, {});
    expect(getBest({})).toEqual({ xss: 2 });
    recordRun('xss', 1, {});
    expect(getBest({})).toEqual({ xss: 2 });
    recordRun('xss', 3, {});
    expect(getBest({})).toEqual({ xss: 3 });
    expect(fn).toHaveBeenCalledTimes(2);
    window.removeEventListener('progress-change', fn);
  });
  it('keeps working when storage is blocked', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const { getBest, recordRun } = await load();
    recordRun('xss', 2, {});
    expect(getBest({})).toEqual({ xss: 2 });
  });
});
```

`tests/unit/wipe.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { PATTERNS, covered, isChapterPath, isPattern, makeRanks } from '../../src/lib/wipe';

const COLS = 20;
const ROWS = 12;
const ranks = makeRanks(COLS * ROWS, () => 0.5);
const count = (p: (typeof PATTERNS)[number], f: number) => {
  let n = 0;
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (covered(p, c, r, COLS, ROWS, f, ranks[r * COLS + c])) n++;
  return n;
};

describe('covered', () => {
  for (const p of PATTERNS) {
    it(`${p}: nothing at 0, everything at 1, and never uncovers as f grows`, () => {
      expect(count(p, 0)).toBe(0);
      expect(count(p, 1)).toBe(COLS * ROWS);
      for (let k = 0; k < 12; k++) {
        const f0 = k / 12;
        const f1 = (k + 1) / 12;
        for (let r = 0; r < ROWS; r++)
          for (let c = 0; c < COLS; c++)
            if (covered(p, c, r, COLS, ROWS, f0, ranks[r * COLS + c]))
              expect(covered(p, c, r, COLS, ROWS, f1, ranks[r * COLS + c])).toBe(true);
      }
    });
  }
});

describe('makeRanks', () => {
  it('gives every block a different rank in [0, 1)', () => {
    const rs = makeRanks(100);
    expect(new Set(rs).size).toBe(100);
    expect(rs.every((r) => r >= 0 && r < 1)).toBe(true);
  });
});

describe('isChapterPath / isPattern', () => {
  it('matches chapter rooms only', () => {
    expect(isChapterPath('/rooms/xss/')).toBe(true);
    expect(isChapterPath('/rooms/xss/quiz/')).toBe(false);
    expect(isChapterPath('/')).toBe(false);
    expect(isChapterPath('/rooms/xss')).toBe(false);
  });
  it('knows the three patterns', () => {
    expect(PATTERNS).toEqual(['dissolve', 'stairs', 'diamond']);
    expect(isPattern('stairs')).toBe(true);
    expect(isPattern('fade')).toBe(false);
  });
});
```

In `tests/unit/sound.test.ts`, inside "builds one AudioContext and plays all five sounds":
- add `gameover: 4` to the `expected` map;
- rename the test to `'builds one AudioContext and plays all six sounds'`.

Run: `npx vitest run tests/unit/run.test.ts tests/unit/best.test.ts tests/unit/wipe.test.ts tests/unit/sound.test.ts`.
Expected: FAIL. The modules can't be found, and the sound test fails on `gameover`.

- [ ] **Step 2: Implement**

`src/lib/score.ts`: add right after the `export type Stars = 0 | 1 | 2 | 3;` line:

```ts
/** Best stars ever earned per level id (stored in bq-best-v1). */
export type Best = Record<string, Stars>;
```

`src/lib/legacy.ts`:

```ts
/**
 * How many questions each level had before question banks (2026-11-29).
 * Frozen history: used once to turn old, fully solved saves into 3 stars. Never edit.
 */
export const LEGACY_QUESTIONS: Readonly<Record<string, number>> = {
  basics: 4,
  'open-redirect': 4,
  hpp: 4,
  csrf: 4,
  'html-injection': 4,
  crlf: 4,
  xss: 4,
  'template-injection': 4,
  sqli: 4,
  ssrf: 5,
  xxe: 4,
  rce: 5,
  memory: 4,
  'subdomain-takeover': 4,
  'race-conditions': 4,
  idor: 4,
  oauth: 5,
  'app-logic': 4,
  reports: 5,
};
```

`src/lib/run.ts`:

```ts
import { isCorrect } from './answers';
import { XP_PER_ANSWER, type Stars } from './score';

export const RUN_SIZE = 5;
export const HEARTS = 3;
/** A retake has at least this many questions that weren't in the last run (when the bank allows). */
export const NEW_PER_RETAKE = 3;

export interface BankQuestion {
  id: string;
  prompt: string;
  answer: string | string[];
  hint: string;
}

/** asking: waiting for an answer · correct / revealed: between questions · clear / over: the run has ended. */
export type Phase = 'asking' | 'correct' | 'revealed' | 'clear' | 'over';

export interface RunState {
  questions: BankQuestion[];
  index: number;
  hearts: number;
  phase: Phase;
  /** Questions answered right this run. */
  right: number;
  /** XP earned this run (first-ever correct answers only). */
  xp: number;
}

export function shuffle<T>(items: readonly T[], rand: () => number = Math.random): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Pick a run's questions: up to NEW_PER_RETAKE not seen last run, the rest from anything left, in random order. */
export function drawRun(
  bank: readonly BankQuestion[],
  lastIds: readonly string[] = [],
  rand: () => number = Math.random,
): BankQuestion[] {
  const size = Math.min(RUN_SIZE, bank.length);
  const fresh = shuffle(
    bank.filter((q) => !lastIds.includes(q.id)),
    rand,
  ).slice(0, Math.min(NEW_PER_RETAKE, size));
  const rest = shuffle(
    bank.filter((q) => !fresh.includes(q)),
    rand,
  ).slice(0, size - fresh.length);
  return shuffle([...fresh, ...rest], rand);
}

export function startRun(
  bank: readonly BankQuestion[],
  lastIds: readonly string[] = [],
  rand: () => number = Math.random,
): RunState {
  return { questions: drawRun(bank, lastIds, rand), index: 0, hearts: HEARTS, phase: 'asking', right: 0, xp: 0 };
}

/** Check an answer to the current question. Anything outside the 'asking' phase is ignored (tamper-proof). */
export function answer(
  s: RunState,
  input: string,
  alreadySolved: boolean,
): { state: RunState; outcome: 'right' | 'wrong' | 'ignored' } {
  if (s.phase !== 'asking' || s.hearts <= 0) return { state: s, outcome: 'ignored' };
  const q = s.questions[s.index];
  if (isCorrect(input, q.answer)) {
    return {
      state: { ...s, phase: 'correct', right: s.right + 1, xp: s.xp + (alreadySolved ? 0 : XP_PER_ANSWER) },
      outcome: 'right',
    };
  }
  const hearts = s.hearts - 1;
  return { state: { ...s, hearts, phase: hearts === 0 ? 'over' : 'asking' }, outcome: 'wrong' };
}

/** Give up on the current question: costs a heart, and the question is missed. */
export function reveal(s: RunState): RunState {
  if (s.phase !== 'asking' || s.hearts <= 0) return s;
  const hearts = s.hearts - 1;
  return { ...s, hearts, phase: hearts === 0 ? 'over' : 'revealed' };
}

/** Move past a finished question; after the last one the run is clear. */
export function next(s: RunState): RunState {
  if (s.phase !== 'correct' && s.phase !== 'revealed') return s;
  const index = s.index + 1;
  return index >= s.questions.length ? { ...s, index, phase: 'clear' } : { ...s, index, phase: 'asking' };
}

/** Stars for a finished run: hearts left on a clear, 0 otherwise. */
export function runStars(s: RunState): Stars {
  return s.phase === 'clear' ? (Math.max(0, Math.min(3, s.hearts)) as Stars) : 0;
}
```

`src/lib/best.ts`:

```ts
import { EVENT, type Progress } from './progress';
import { LEGACY_QUESTIONS } from './legacy';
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
export function migrate(progress: Progress, legacy: Readonly<Record<string, number>> = LEGACY_QUESTIONS): Best {
  const best: Best = {};
  for (const [id, count] of Object.entries(legacy)) {
    if (count > 0 && (progress[id]?.length ?? 0) >= count) best[id] = 3;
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
```

`src/lib/wipe.ts` (pure part; Task 4 appends the DOM driver):

```ts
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
```

`src/lib/sound.ts`:
- change the type to `export type SoundName = 'click' | 'correct' | 'wrong' | 'squash' | 'clear' | 'gameover';`;
- add this case to the `switch`, after `'clear'`:

```ts
      case 'gameover':
        // A falling four-note phrase, slightly delayed so it follows the last "wrong" buzz.
        [392, 330, 262].forEach((f, i) => tone(a, 'square', f, f, 0.1 + i * 0.12, 0.12));
        tone(a, 'square', 196, 196, 0.1 + 3 * 0.12, 0.3);
        break;
```

- [ ] **Step 3: Run the tests**

Run: `npx vitest run`, then `npm run check`.
Expected: everything passes (the old suites are untouched) and check is 0/0/0.

- [ ] **Step 4: Commit**

```bash
git add src/lib tests/unit
git commit -m "feat: run engine, best-star storage, pixel-wipe patterns and a game-over sound"
```

---

### Task 2: The boss fight (banks as JSON, scoring from best runs, the BossFight island)

**Files:**
- Create:
  - `src/content/quizzes/*.json` (19 files);
  - `src/components/BossFight.tsx`, `BossFight.css` and `RunSummary.tsx`;
  - `tests/unit/legacy-ids.json`.
- Delete:
  - `src/content/quizzes/*.mdx`;
  - `src/components/Question.tsx`, `Question.css`, `ProgressBar.tsx`, `ProgressBar.css`, `LevelClear.tsx` and `LevelClear.css`.
- Modify:
  - `src/content.config.ts`;
  - the 19 files in `src/content/rooms/*.mdx` (drop the `questions:` frontmatter line);
  - `src/lib/score.ts` and `src/lib/rooms.ts`;
  - `src/components/Hud.tsx`, `Stars.tsx` and `ContinueButton.tsx`;
  - `src/layouts/RoomLayout.astro` and `QuizLayout.astro`;
  - `src/pages/rooms/[slug]/quiz.astro`;
  - `tests/unit/score.test.ts`, `tests/unit/rooms-content.test.ts` and `tests/e2e/site.spec.ts`.

**Interfaces:**
- **Consumes from Task 1:** `run.ts`, `best.ts`, `Best`, `play('gameover')`.
- **Produces:**
  - `getBanks(): Promise<Record<string, BankQuestion[]>>` in `rooms.ts`;
  - `Level.total` = the bank size;
  - `buildLevels(rooms, totalOf: (id: string) => number, toHref)`;
  - score functions taking `best`: `levelStars(best, level)`, `isCleared(best, level)`, `clearedCount(best, levels)`, `starTotals(best, levels)` and `continueLevel(levels, best)`.
  - **BossFight props:** `{ room; bank; next: { href; label }; chapterHref; mapHref }`.
  - **RunSummary props:** `RunSummaryProps = { kind: 'clear' | 'over'; stars: Stars; best: Stars; xp; right; total; next; chapterHref; mapHref; onRetake; headingId? }`.
  - **Test ids:** `boss`, `run-results`.
  - **Classes:** `.boss-status`, `.boss-ribbon`, `.run-summary`, `.run-title`, `.run-stars`, `.run-xp`, `.run-primary`, `.run-retake`, `.question`, `.question-prompt`, `.question-row`, `.question-feedback`, `.question-hint`, `.question-tools`, `.boss-next`.

- [ ] **Step 1: Convert the quiz MDX files to JSON banks**

Write this script to the scratchpad as `convert-banks.mjs` and run it from the project root. Never commit it.

```js
import { readdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';

const dir = 'src/content/quizzes/';
const legacyIds = {};

// Read one JSX attribute value starting at text[i] (a quote or a brace). Returns [value, nextIndex].
function readValue(text, i) {
  if (text[i] === '"') {
    const end = text.indexOf('"', i + 1);
    return [text.slice(i + 1, end), end + 1];
  }
  if (text[i] !== '{') throw new Error(`unexpected ${text[i]} at ${i}`);
  let depth = 0;
  let quote = null;
  for (let j = i; j < text.length; j++) {
    const c = text[j];
    if (quote) {
      if (c === '\\') j++;
      else if (c === quote) quote = null;
    } else if (c === '"' || c === "'" || c === '`') quote = c;
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) {
      // Our own trusted content files: evaluate the JS literal (string or array of strings).
      return [Function(`return (${text.slice(i + 1, j)});`)(), j + 1];
    }
  }
  throw new Error('unbalanced braces');
}

for (const file of readdirSync(dir).filter((f) => f.endsWith('.mdx'))) {
  const text = readFileSync(dir + file, 'utf8');
  const questions = [];
  for (const m of text.matchAll(/<Question\b/g)) {
    let i = m.index + '<Question'.length;
    const q = {};
    for (;;) {
      while (/\s/.test(text[i])) i++;
      if (text.startsWith('/>', i)) break;
      const name = /^[\w:]+/.exec(text.slice(i))[0];
      i += name.length;
      if (text[i] !== '=') continue; // boolean attribute such as client:visible
      const [value, after] = readValue(text, i + 1);
      i = after;
      if (['id', 'prompt', 'answer', 'hint'].includes(name)) q[name] = value;
    }
    questions.push({ id: q.id, prompt: q.prompt, answer: q.answer, hint: q.hint });
  }
  const slug = file.replace(/\.mdx$/, '').replace(/^\d+-/, '');
  legacyIds[slug] = questions.map((q) => q.id);
  writeFileSync(dir + file.replace(/\.mdx$/, '.json'), JSON.stringify({ questions }, null, 2) + '\n');
  unlinkSync(dir + file);
}
writeFileSync('tests/unit/legacy-ids.json', JSON.stringify(legacyIds, null, 2) + '\n');
console.log(Object.fromEntries(Object.entries(legacyIds).map(([k, v]) => [k, v.length])));
```

**Check:**
- The printed counts must match `LEGACY_QUESTIONS`: 5 for ssrf, rce, oauth and reports, and 4 for the rest.
- Open `src/content/quizzes/07-xss.json` and compare it with `git show HEAD:src/content/quizzes/07-xss.mdx`. Every id, prompt, answer and hint must be identical; `&lt;` must still be the literal string `&lt;`.
- Every question must have all four fields; the schema in Step 2 enforces this.

Then remove the `questions: N` line from the frontmatter of all 19 `src/content/rooms/*.mdx`. Use a second scratchpad script that deletes the line matching `^questions: \d+\r?\n`, keeping CRLF.

- [ ] **Step 2: Collection, levels and scoring**

**`src/content.config.ts`:**
- delete `questions: z.number().int().min(0),` from the rooms schema;
- replace the `quizzes` collection with:

```ts
const answer = z.union([z.string().min(1), z.array(z.string().min(1)).min(1)]);

const quizzes = defineCollection({
  loader: glob({
    base: './src/content/quizzes',
    pattern: '*.json',
    // Same ids as rooms: "07-xss.json" -> "xss"
    generateId: ({ entry }) => entry.replace(/\.json$/, '').replace(/^\d+-/, ''),
  }),
  schema: z.object({
    questions: z
      .array(
        z.object({
          id: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
          prompt: z.string().min(1),
          answer,
          hint: z.string().min(1),
        }),
      )
      .min(4),
  }),
});
```

**`src/lib/rooms.ts`:** replace `getQuiz` and `getLevels` with:

```ts
/** Each level's question bank, by room id. */
export async function getBanks(): Promise<Record<string, BankQuestion[]>> {
  return Object.fromEntries((await getCollection('quizzes')).map((q) => [q.id, q.data.questions]));
}

export async function getLevels(): Promise<Level[]> {
  const banks = await getBanks();
  return buildLevels(await getRooms(), (id) => banks[id]?.length ?? 0, url);
}
```

Then:
- add `import type { BankQuestion } from './run';`;
- drop `getEntry` from the `astro:content` import if nothing else uses it;
- `grep -rn getQuiz src`: replace every use.

**`src/lib/score.ts`:** replace everything from `/** 1 star for any correct answer…` through the end of `buildLevels` with the code below. Keep `Level`, `Stars`, `Best`, `XP_PER_ANSWER` and `LevelRef` as they are, but change `Level.total`'s comment to `// questions in the level's bank`.

```ts
/** Correct answers saved for a level, capped at its bank size. */
export function solvedIn(progress: Progress, level: Pick<Level, 'id' | 'total'>): number {
  return Math.min(progress[level.id]?.length ?? 0, level.total);
}

/** Stars = the best boss-fight run ever (see best.ts). */
export function levelStars(best: Best, level: Pick<Level, 'id'>): Stars {
  return best[level.id] ?? 0;
}

/** A level is cleared once its boss has been beaten, at any star count. */
export function isCleared(best: Best, level: Pick<Level, 'id'>): boolean {
  return levelStars(best, level) > 0;
}

export function xpFor(progress: Progress, levels: LevelRef[]): number {
  return levels.reduce((sum, l) => sum + solvedIn(progress, l) * XP_PER_ANSWER, 0);
}

export function clearedCount(best: Best, levels: LevelRef[]): number {
  return levels.filter((l) => l.total > 0 && isCleared(best, l)).length;
}

export function starTotals(best: Best, levels: LevelRef[]): { got: number; max: number } {
  const scored = levels.filter((l) => l.total > 0);
  return {
    got: scored.reduce((sum, l) => sum + levelStars(best, l), 0),
    max: scored.length * 3,
  };
}

/** The first level with questions that isn't cleared yet, or null when all are. */
export function continueLevel<T extends LevelRef>(levels: T[], best: Best): T | null {
  return levels.find((l) => l.total > 0 && !isCleared(best, l)) ?? null;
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
```

Then `grep -rn "starsFor" src tests`: remove any leftover use.

**`tests/unit/score.test.ts`:** replace the whole file with:

```ts
import { describe, expect, it } from 'vitest';
import {
  buildLevels,
  clearedCount,
  continueLevel,
  isCleared,
  levelStars,
  solvedIn,
  starTotals,
  xpFor,
  type Level,
} from '../../src/lib/score';

const lv = (id: string, n: number, total: number, track = 'injection'): Level => ({
  id,
  n,
  title: id,
  total,
  href: `/rooms/${id}/`,
  track,
  difficulty: 'easy',
  minutes: 10,
});
const levels = [lv('basics', 1, 10, 'basics'), lv('xss', 2, 10), lv('sqli', 3, 10)];

describe('stars and clearing come from the best run', () => {
  it('reads stars from best, 0 when unplayed', () => {
    expect(levelStars({ xss: 2 }, levels[1])).toBe(2);
    expect(levelStars({}, levels[1])).toBe(0);
  });
  it('counts a level as cleared at any star count', () => {
    expect(isCleared({ xss: 1 }, levels[1])).toBe(true);
    expect(isCleared({ xss: 0 }, levels[1])).toBe(false);
    expect(clearedCount({ basics: 3, xss: 1 }, levels)).toBe(2);
  });
  it('totals stars over levels with questions', () => {
    expect(starTotals({ basics: 3, xss: 1 }, [...levels, lv('empty', 4, 0)])).toEqual({ got: 4, max: 9 });
  });
});

describe('XP comes from questions ever answered right', () => {
  it('counts solved ids, capped at the bank size', () => {
    expect(solvedIn({ xss: ['a', 'b'] }, levels[1])).toBe(2);
    expect(solvedIn({ xss: Array.from({ length: 12 }, (_, i) => `q${i}`) }, levels[1])).toBe(10);
  });
  it('scores 100 XP per counted answer', () => {
    expect(xpFor({ basics: ['a'], xss: ['a', 'b'] }, levels)).toBe(300);
  });
});

describe('continueLevel', () => {
  it('starts at level 1 with nothing cleared', () => {
    expect(continueLevel(levels, {})?.id).toBe('basics');
  });
  it('points at the first level not cleared yet', () => {
    expect(continueLevel(levels, { basics: 1 })?.id).toBe('xss');
  });
  it('returns null when every level is cleared', () => {
    expect(continueLevel(levels, { basics: 3, xss: 2, sqli: 1 })).toBeNull();
  });
  it('skips levels without questions', () => {
    expect(continueLevel([lv('empty', 1, 0), ...levels], {})?.id).toBe('basics');
  });
});

describe('buildLevels', () => {
  it('numbers levels by order, sizes them from the banks, and links through toHref', () => {
    const rooms = [
      { id: 'xss', data: { title: 'XSS', order: 7, track: 'client-side', difficulty: 'medium', minutes: 20 } },
      { id: 'basics', data: { title: 'Basics', order: 0, track: 'basics', difficulty: 'easy', minutes: 10 } },
    ];
    const built = buildLevels(rooms, (id) => (id === 'xss' ? 10 : 4), (p) => `/base${p}`);
    expect(built.map((l) => [l.id, l.n, l.total, l.href])).toEqual([
      ['basics', 1, 4, '/base/rooms/basics/'],
      ['xss', 2, 10, '/base/rooms/xss/'],
    ]);
  });
});
```

**Islands that read stars:**
- `Hud.tsx`: import `getBest` from `../lib/best`, and change `setCleared(clearedCount(p, levels));` to `setCleared(clearedCount(getBest(p), levels));`.
- `Stars.tsx`: import `getBest`. Inside `update`:
  - start with `const p = getProgress(); const best = getBest(p);`;
  - in level mode use `const now = levelStars(best, { id });` (drop the `levels.find` lookup) and `continueLevel(levels, best)?.id === id`;
  - in total mode use `starTotals(best, levels)`.
- `ContinueButton.tsx`: import `getBest` and `levelStars`. Then:

  ```ts
      const p = getProgress();
      const best = getBest(p);
      const started = levels.some((l) => solvedIn(p, l) > 0 || levelStars(best, l) > 0);
      const next = continueLevel(levels, best);
  ```

- [ ] **Step 3: The boss fight island**

Create `src/components/RunSummary.tsx`:

```tsx
import type { Stars } from '../lib/score';

export interface RunSummaryProps {
  kind: 'clear' | 'over';
  /** Stars this run earned (clear only). */
  stars: Stars;
  /** Best stars ever for this level. */
  best: Stars;
  xp: number;
  right: number;
  total: number;
  next: { href: string; label: string };
  chapterHref: string;
  mapHref: string;
  onRetake: () => void;
  /** Lets a dialog point aria-labelledby at the heading. */
  headingId?: string;
}

function StarRow({ count }: { count: number }) {
  return (
    <span aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <span key={i} className={i < count ? 'star-on star-glow' : 'star-off'}>
          {i < count ? '★' : '☆'}
        </span>
      ))}
    </span>
  );
}

export default function RunSummary(p: RunSummaryProps) {
  const clear = p.kind === 'clear';
  // The last level's "next" is the map already, so don't show a second MAP button.
  const showMap = clear && p.next.href !== p.mapHref;
  return (
    <div className={`run-summary is-${p.kind}`}>
      <h2 id={p.headingId} className="run-title">
        {clear ? 'LEVEL CLEAR!' : 'GAME OVER'}
      </h2>
      {clear ? (
        <p className="run-stars">
          <StarRow count={p.stars} />
          <span className="sr-only">{p.stars} of 3 stars</span>
        </p>
      ) : (
        <p className="run-line">
          You answered {p.right} of {p.total} · best <StarRow count={p.best} />
          <span className="sr-only">{p.best} of 3 stars</span>
        </p>
      )}
      {clear && <p className="run-xp pixel">+{p.xp} XP this run</p>}
      <div className="run-actions">
        {clear && (
          <a className="btn run-primary" href={p.next.href}>
            {p.next.label}
          </a>
        )}
        <button
          type="button"
          className={`btn run-retake${clear ? ' btn-quiet' : ' run-primary'}`}
          onClick={p.onRetake}
        >
          ↻ RETAKE
        </button>
        {showMap && (
          <a className="btn btn-quiet" href={p.mapHref}>
            ◀ MAP
          </a>
        )}
        {!clear && (
          <a className="btn btn-quiet" href={p.chapterHref}>
            ◀ BACK TO CHAPTER
          </a>
        )}
      </div>
    </div>
  );
}
```

Create `src/components/BossFight.tsx`:

```tsx
import { useEffect, useId, useRef, useState, type SyntheticEvent } from 'react';
import { getProgress, getSolved, markSolved } from '../lib/progress';
import { getBest, recordRun } from '../lib/best';
import { HEARTS, answer, next, reveal, runStars, startRun, type BankQuestion, type RunState } from '../lib/run';
import type { Stars } from '../lib/score';
import { play } from '../lib/sound';
import RunSummary from './RunSummary';
import './BossFight.css';

interface Props {
  room: string;
  bank: BankQuestion[];
  /** The next level's chapter room, or the map after the last level. */
  next: { href: string; label: string };
  chapterHref: string;
  mapHref: string;
}

/** How long the "CORRECT!" ribbon shows before the next question. */
const RIBBON_MS = 900;
const hearts = (n: number) => `${n} ${n === 1 ? 'heart' : 'hearts'}`;

export default function BossFight({ room, bank, next: nextLevel, chapterHref, mapHref }: Props) {
  const inputId = useId();
  // Drawn on the client only (random), so the server renders a loading line.
  const [run, setRun] = useState<RunState | null>(null);
  const [value, setValue] = useState('');
  const [showHint, setShowHint] = useState(false);
  const [wrongTries, setWrongTries] = useState(0);
  const [say, setSay] = useState('');
  const [ribbon, setRibbon] = useState<string | null>(null);
  const [best, setBest] = useState<Stars>(0);
  const lastIds = useRef<string[]>([]);
  const timer = useRef<number | undefined>(undefined);
  const inputRef = useRef<HTMLInputElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const reduce = useRef(false);
  // Only move focus after the player has acted (never on page load).
  const interacted = useRef(false);

  useEffect(() => {
    reduce.current = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setRun(startRun(bank));
    return () => window.clearTimeout(timer.current);
  }, [bank]);

  // A new question: clear the box, hint and wrong count; focus the input once the player is playing.
  useEffect(() => {
    if (!run || run.phase !== 'asking') return;
    setValue('');
    setShowHint(false);
    setWrongTries(0);
    if (interacted.current) inputRef.current?.focus();
    // Only when the question itself changes, not after a wrong answer.
  }, [run?.questions, run?.index]); // eslint-disable-line react-hooks/exhaustive-deps

  // End of a run: save the result and play its sound.
  useEffect(() => {
    if (!run) return;
    if (run.phase === 'clear') {
      recordRun(room, runStars(run), getProgress());
      play('clear');
    }
    if (run.phase === 'over') play('gameover');
    if (run.phase === 'clear' || run.phase === 'over') setBest(getBest(getProgress())[room] ?? 0);
    if (run.phase === 'revealed') nextRef.current?.focus();
  }, [run?.phase]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!run) {
    return (
      <div className="boss on-console" data-testid="boss">
        <p className="boss-loading pixel">LOADING THE BOSS…</p>
      </div>
    );
  }

  const total = run.questions.length;
  const ended = run.phase === 'clear' || run.phase === 'over';
  const q = run.questions[Math.min(run.index, total - 1)];
  const shownAnswer = Array.isArray(q.answer) ? q.answer[0] : q.answer;

  function submit(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    interacted.current = true;
    if (!run) return;
    const current = run.questions[run.index];
    const already = getSolved(room).includes(current.id);
    // The run decides, not the DOM: a re-enabled input after a reveal is ignored here.
    const { state, outcome } = answer(run, value, already);
    if (outcome === 'ignored') return;
    if (outcome === 'wrong') {
      setRun(state);
      setWrongTries((n) => n + 1);
      play('wrong');
      setSay(state.phase === 'over' ? 'Game over.' : `Wrong. ${hearts(state.hearts)} left.`);
      return;
    }
    markSolved(room, current.id);
    play('correct');
    setSay('Correct.');
    if (reduce.current) {
      setRun(next(state));
      return;
    }
    setRun(state);
    setRibbon(already ? 'CORRECT!' : 'CORRECT! +100 XP');
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      setRibbon(null);
      setRun((s) => (s ? next(s) : s));
    }, RIBBON_MS);
  }

  function giveUp() {
    interacted.current = true;
    if (!run) return;
    const state = reveal(run);
    if (state === run) return;
    setRun(state);
    setSay(state.phase === 'over' ? 'Game over.' : `Answer revealed. ${hearts(state.hearts)} left.`);
  }

  function retake() {
    interacted.current = true;
    if (!run) return;
    lastIds.current = run.questions.map((x) => x.id);
    window.clearTimeout(timer.current);
    setRibbon(null);
    setSay('');
    setRun(startRun(bank, lastIds.current));
  }

  const formClass = run.phase === 'asking' && wrongTries > 0 ? 'is-wrong' : `is-${run.phase}`;

  return (
    <div className="boss on-console" data-testid="boss">
      <p className="boss-status pixel">
        <span className="boss-hearts" aria-hidden="true">
          {'♥'.repeat(run.hearts)}
          <span className="boss-heart-lost">{'♡'.repeat(HEARTS - run.hearts)}</span>
        </span>
        <span className="sr-only">{hearts(run.hearts)} left, </span>
        <span>
          Q {Math.min(run.index + 1, total)}/{total}
        </span>
        <span>+{run.xp} XP this run</span>
      </p>
      <p className="sr-only" aria-live="polite">
        {say}
      </p>

      {!ended && (
        <form className={`question ${formClass}`} onSubmit={submit} data-question={q.id}>
          <label htmlFor={inputId} className="question-prompt">
            {q.prompt}
          </label>
          <div className="question-row">
            <input
              ref={inputRef}
              id={inputId}
              type="text"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              disabled={run.phase !== 'asking'}
              autoComplete="off"
              spellCheck={false}
              placeholder="Your answer"
            />
            <button type="submit" disabled={run.phase !== 'asking' || value.trim() === ''}>
              Enter
            </button>
          </div>
          <div>
            {run.phase === 'asking' && wrongTries > 0 && (
              <p key={wrongTries} className="question-feedback bad">
                ✗ Not quite — try again.
              </p>
            )}
            {run.phase === 'revealed' && (
              <p className="question-feedback">
                Answer: <code>{shownAnswer}</code>
              </p>
            )}
            {showHint && run.phase === 'asking' && <p className="question-hint">Hint: {q.hint}</p>}
          </div>
          {run.phase === 'asking' && (
            <div className="question-tools">
              <button
                type="button"
                className="link-button"
                aria-disabled={showHint}
                onClick={() => !showHint && setShowHint(true)}
              >
                Hint
              </button>
              <button type="button" className="link-button" onClick={giveUp}>
                Reveal answer (costs ♥)
              </button>
            </div>
          )}
          {run.phase === 'revealed' && (
            <button ref={nextRef} type="button" className="btn boss-next" onClick={() => setRun(next(run))}>
              ▶ NEXT
            </button>
          )}
        </form>
      )}

      {ended && (
        <div data-testid="run-results">
          <RunSummary
            kind={run.phase === 'clear' ? 'clear' : 'over'}
            stars={runStars(run)}
            best={best}
            xp={run.xp}
            right={run.right}
            total={total}
            next={nextLevel}
            chapterHref={chapterHref}
            mapHref={mapHref}
            onRetake={retake}
          />
        </div>
      )}

      {ribbon && (
        <div className="boss-ribbon pixel" aria-hidden="true">
          {ribbon}
        </div>
      )}
    </div>
  );
}
```

Create `src/components/BossFight.css`. Start with the full current contents of `src/components/Question.css` (copy it as is), then append:

```css
.boss { margin: 1.25rem 0; }
.boss-loading { font-size: 0.7rem; color: var(--console-muted); padding: 1rem; background: var(--console); border: 3px solid var(--console-deep); }
.boss-status {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem 1.25rem;
  align-items: center;
  margin: 0 0 0.5rem;
  font-size: 0.7rem;
  line-height: 1.8;
  color: var(--muted);
}
.boss-hearts { color: var(--action); font-family: var(--font-sans); font-size: 1.1rem; letter-spacing: 2px; }
.boss-heart-lost { color: var(--muted); }
.boss-next { margin-top: 0.75rem; }

/* The red "CORRECT!" ribbon: centred on screen, flashes, then floats away. */
.boss-ribbon {
  position: fixed;
  left: 50%;
  top: 45%;
  z-index: 20;
  padding: 0.8rem 1.6rem;
  font-size: clamp(0.7rem, 3vw, 0.9rem);
  white-space: nowrap;
  color: var(--action-ink);
  background: var(--action);
  box-shadow: 0 5px 0 var(--action-shadow);
  pointer-events: none;
  animation: boss-ribbon 900ms cubic-bezier(0.34, 1.56, 0.64, 1) both;
}
.boss-ribbon::before,
.boss-ribbon::after {
  content: '';
  position: absolute;
  top: 10px;
  border: 16px solid var(--action-shadow);
  z-index: -1;
}
.boss-ribbon::before { left: -18px; border-left-color: transparent; }
.boss-ribbon::after { right: -18px; border-right-color: transparent; }
@keyframes boss-ribbon {
  0% { opacity: 0; transform: translate(-50%, -50%) scale(0.4); }
  20% { opacity: 1; transform: translate(-50%, -50%) scale(1.1); }
  30% { transform: translate(-50%, -50%) scale(1); }
  75% { opacity: 1; transform: translate(-50%, -50%) scale(1); }
  100% { opacity: 0; transform: translate(-50%, -110%) scale(1); }
}

/* The result block (inline here; inside a dialog from Task 3). */
.run-summary { text-align: center; padding: 1.25rem; background: var(--console); border: 3px solid var(--console-deep); box-shadow: 6px 6px 0 var(--shadow); }
.run-title { margin: 0 0 0.75rem; color: var(--console-gold); font-size: clamp(0.85rem, 4vw, 1.2rem); }
.run-summary.is-over .run-title { color: var(--console-bad); }
.run-stars { margin: 0.25rem 0; font-family: var(--font-sans); font-size: 2.2rem; letter-spacing: 0.4rem; }
.run-stars > span > span, .run-line > span > span { display: inline-block; }
.run-line { margin: 0.5rem 0; }
.run-line .star-on, .run-line .star-off { font-size: 1.1rem; }
.run-xp { font-size: 0.75rem; color: var(--console-teal); margin: 0.5rem 0 1rem; }
.run-actions { display: flex; flex-wrap: wrap; gap: 0.75rem; justify-content: center; margin-top: 0.75rem; }
```

The `.star-off` colour on the console comes from Stars.css (`--muted`). If Lighthouse or axe later flag its contrast on `--console`, add `.run-summary .star-off { color: var(--console-muted); }` here.

Delete:
- `src/components/Question.tsx` and `Question.css`;
- `src/components/ProgressBar.tsx` and `ProgressBar.css`;
- `src/components/LevelClear.tsx` and `LevelClear.css`.

Then `grep -rn "Question\.tsx\|ProgressBar\|LevelClear" src` must print nothing.

- [ ] **Step 4: Pages and layouts**

**`src/pages/rooms/[slug]/quiz.astro`:** replace with:

```astro
---
import QuizLayout from '../../../layouts/QuizLayout.astro';
import { getBanks, getRooms } from '../../../lib/rooms';

export async function getStaticPaths() {
  const [rooms, banks] = await Promise.all([getRooms(), getBanks()]);
  return rooms
    .map((room, i) => ({ room, next: rooms[i + 1], bank: banks[room.id] ?? [] }))
    .filter(({ bank }) => bank.length > 0)
    .map(({ room, next, bank }) => ({ params: { slug: room.id }, props: { room, next, bank } }));
}

const { room, next, bank } = Astro.props;
---
<QuizLayout room={room} next={next} bank={bank} />
```

**`src/layouts/QuizLayout.astro`:** replace with:

```astro
---
import type { CollectionEntry } from 'astro:content';
import BaseLayout from './BaseLayout.astro';
import Stars from '../components/Stars.tsx';
import BossFight from '../components/BossFight.tsx';
import { url } from '../lib/site';
import { getLevels } from '../lib/rooms';
import { HEARTS, RUN_SIZE, type BankQuestion } from '../lib/run';

interface Props {
  room: CollectionEntry<'rooms'>;
  next?: CollectionEntry<'rooms'>;
  bank: BankQuestion[];
}
const { room, next, bank } = Astro.props;
const d = room.data;
const levels = await getLevels();
const refs = levels.map(({ id, total }) => ({ id, total }));
const level = levels.find((l) => l.id === room.id)!;
const nextLevel = next ? levels.find((l) => l.id === next.id) : undefined;
const runSize = Math.min(RUN_SIZE, bank.length);
---
<BaseLayout title={`Boss: ${d.title}`} description={`Boss questions for ${d.title}. ${d.summary}`}>
  <nav class="level-strip pixel" aria-label="Breadcrumb">
    <a href={level.href}>◀ BACK TO CHAPTER</a>
    <span aria-hidden="true">·</span>
    <span>LEVEL {level.n}</span>
    <span aria-hidden="true">·</span>
    <span class="boss-tag">BOSS</span>
    <span aria-hidden="true">·</span>
    <Stars client:load levels={refs} id={level.id} />
  </nav>

  <header class="room-head">
    <h1>Boss: {d.title}</h1>
    <p class="room-meta pixel">{runSize} QUESTIONS · {HEARTS} HEARTS · +100 XP EACH</p>
  </header>

  <BossFight
    client:load
    room={room.id}
    bank={bank}
    next={{
      href: nextLevel ? nextLevel.href : url('/'),
      label: nextLevel ? `▶ NEXT: LEVEL ${nextLevel.n}` : '▶ BACK TO MAP',
    }}
    chapterHref={level.href}
    mapHref={url('/')}
  />

  <p class="quiz-foot"><a class="quiz-back pixel" href={level.href}>◀ BACK TO CHAPTER</a></p>
</BaseLayout>

<style>
  .boss-tag { color: var(--star); }
  .quiz-foot { margin-top: 2rem; padding-top: 1.25rem; border-top: 4px solid var(--shadow); }
  .quiz-back { font-size: 0.7rem; }
</style>
```

**`src/layouts/RoomLayout.astro`:**
- import `{ HEARTS, RUN_SIZE } from '../lib/run'`;
- change `d.questions > 0 && (` to `level.total > 0 && (`;
- change the boss note to `<p class="boss-note">{Math.min(RUN_SIZE, level.total)} questions · {HEARTS} hearts · +100 XP each</p>`.

**Checks:** `npm run check` must be 0/0/0, and `grep -rn "\.questions\b\|data\.questions" src` must only show the bank `questions` array uses.

- [ ] **Step 5: Content test**

Replace `tests/unit/rooms-content.test.ts` with:

```ts
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { isCorrect } from '../../src/lib/answers';
import { LEGACY_QUESTIONS } from '../../src/lib/legacy';
import legacyIds from './legacy-ids.json';

interface BankQ {
  id: string;
  prompt: string;
  answer: string | string[];
  hint: string;
}

const dir = join(process.cwd(), 'src/content/rooms');
const quizDir = join(process.cwd(), 'src/content/quizzes');
const files = readdirSync(dir).filter((f) => f.endsWith('.mdx'));
const slugOf = (f: string) => f.replace(/\.mdx$/, '').replace(/^\d+-/, '');
const bankOf = (f: string): BankQ[] => {
  const p = join(quizDir, f.replace(/\.mdx$/, '.json'));
  return existsSync(p) ? (JSON.parse(readFileSync(p, 'utf8')).questions as BankQ[]) : [];
};
/** Bank size every level must have (Task 6 raises this to exactly 10). */
const MIN_BANK = 4;

describe('room content', () => {
  it('has at least one room', () => expect(files.length).toBeGreaterThan(0));

  describe.each(files)('%s', (file) => {
    const src = readFileSync(join(dir, file), 'utf8');
    const slug = slugOf(file);
    const bank = bankOf(file);

    it('has a question bank', () => expect(bank.length).toBeGreaterThanOrEqual(MIN_BANK));
    it('keeps every question out of the chapter room', () => expect(src).not.toMatch(/<Question\b/));
    it('has no questions count left in frontmatter', () => expect(src).not.toMatch(/^questions:/m));
    it('gives every question an id, prompt, hint and accepted answers', () => {
      for (const q of bank) {
        expect(q.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
        expect(q.prompt.trim()).not.toBe('');
        expect(q.hint.trim()).not.toBe('');
        const answers = Array.isArray(q.answer) ? q.answer : [q.answer];
        expect(answers.length).toBeGreaterThan(0);
        // Every accepted spelling must really be accepted by the checker.
        for (const a of answers) expect(isCorrect(a, q.answer)).toBe(true);
      }
    });
    it('uses unique ids in the bank', () => expect(new Set(bank.map((q) => q.id)).size).toBe(bank.length));
    it('keeps every original question id', () => {
      const ids = bank.map((q) => q.id);
      for (const id of (legacyIds as Record<string, string[]>)[slug]) expect(ids).toContain(id);
    });
    it('matches the frozen legacy count', () => {
      expect((legacyIds as Record<string, string[]>)[slug]).toHaveLength(LEGACY_QUESTIONS[slug]);
    });
    it('hydrates every <AttackFlow> with client:visible', () => {
      const islands = src.match(/<AttackFlow\b/g) ?? [];
      const hydrated = src.match(/<AttackFlow\b[^>]*?\bclient:visible\b/gs) ?? [];
      expect(islands.length).toBeGreaterThan(0);
      expect(hydrated.length).toBe(islands.length);
    });
    it('numbers the tasks 1 to 4', () => {
      const numbers = [...src.matchAll(/<Task\b[^>]*?\bn=\{(\d+)\}/gs)].map((m) => Number(m[1]));
      expect(numbers).toEqual([1, 2, 3, 4]);
    });
    it('keeps the four tasks in order', () => {
      const titles = [...src.matchAll(/<Task\b[^>]*?\btitle="([^"]+)"/gs)].map((m) => m[1]);
      expect(titles).toEqual(['The idea', 'Watch the attack', 'Real cases', 'Spot it / stop it']);
    });
    it('has a "Words to know" block in Task 1', () => {
      expect(src.split(/<Task\b/)[1] ?? '').toContain('**Words to know**');
    });
    it('links to other rooms only through <RoomLink>', () => {
      expect(src).not.toMatch(/\]\(\/rooms\/|href="\/rooms\//);
    });
    it('has a "Test safely" bullet in Spot it / stop it', () => {
      expect(src.split(/<Task\b/)[4] ?? '').toContain('Test safely');
    });
  });

  it('has exactly one bank per room', () => {
    const banks = readdirSync(quizDir).filter((f) => f.endsWith('.json'));
    expect(banks.sort()).toEqual(files.map((f) => f.replace(/\.mdx$/, '.json')).sort());
    expect(readdirSync(quizDir).filter((f) => f.endsWith('.mdx'))).toEqual([]);
  });
  it('uses question ids unique across the whole site', () => {
    const all = files.flatMap((f) => bankOf(f).map((q) => q.id));
    expect(new Set(all).size).toBe(all.length);
  });
  it('lists every room in the legacy table', () => {
    expect(Object.keys(LEGACY_QUESTIONS).sort()).toEqual(files.map(slugOf).sort());
  });
  it('uses unique order values and slugs across rooms', () => {
    const orders = files.map((f) => /^order:\s*(\d+)\s*$/m.exec(readFileSync(join(dir, f), 'utf8'))?.[1]);
    expect(orders.every((o) => o !== undefined)).toBe(true);
    expect(new Set(orders).size).toBe(files.length);
  });
});
```

If importing JSON in the test fails type-checking, add `"resolveJsonModule": true` to `tsconfig.json`'s `compilerOptions` (check first; Astro's base config usually has it).

- [ ] **Step 6: e2e rewrite for the boss fight**

In `tests/e2e/site.spec.ts`:

**(a) Helpers.** Replace the `questionIds` helper with these, placed after `roomTracks`:

```ts
interface BankQ {
  id: string;
  prompt: string;
  answer: string | string[];
  hint: string;
}
const BEST_KEY = 'bq-best-v1';
const bankOf = (file: string): BankQ[] =>
  JSON.parse(readFileSync(quizDir + file.replace(/\.mdx$/, '.json'), 'utf8')).questions;
const fileOf = (slug: string) => roomFiles.find((f) => slugOf(f) === slug)!;
const questionIds = (file: string) => bankOf(file).map((q) => q.id);
const runSizeOf = (slug: string) => Math.min(5, bankOf(fileOf(slug)).length);
const rightAnswer = (slug: string, id: string) => {
  const a = bankOf(fileOf(slug)).find((q) => q.id === id)!.answer;
  return Array.isArray(a) ? a[0] : a;
};
/** The end-of-run screen (Task 3 turns this into the pop-up dialog). */
const endScreen = (page: Page) => page.getByTestId('run-results');

/** Start from a known save: `best` is always written, so the one-time migration never runs. */
async function seed(page: Page, data: { progress?: Record<string, string[]>; best?: Record<string, number> }) {
  await page.goto('/');
  await page.evaluate(
    ([pk, bk, d]) => {
      localStorage.clear();
      if (d.progress) localStorage.setItem(pk, JSON.stringify(d.progress));
      localStorage.setItem(bk, JSON.stringify(d.best ?? {}));
    },
    [STORAGE_KEY, BEST_KEY, data] as const,
  );
}

/** The id of the question on screen (waits for the boss to hydrate). */
async function currentQuestion(page: Page): Promise<string> {
  const form = page.locator('[data-testid="boss"] form[data-question]');
  await expect(form).toHaveCount(1);
  return (await form.getAttribute('data-question'))!;
}

async function submitAnswer(page: Page, text: string) {
  const boss = page.getByTestId('boss');
  await boss.getByRole('textbox').fill(text);
  await boss.getByRole('button', { name: 'Enter' }).click();
}

/** Miss `misses` times on the first question, then answer every question right until the run ends. */
async function playRun(page: Page, slug: string, misses = 0) {
  await currentQuestion(page);
  for (let i = 0; i < misses; i++) await submitAnswer(page, 'definitely-not-it');
  while ((await page.locator('[data-testid="boss"] form[data-question]').count()) > 0) {
    const id = await currentQuestion(page);
    await submitAnswer(page, rightAnswer(slug, id));
    await page.waitForFunction((prev) => {
      const f = document.querySelector('[data-testid="boss"] form[data-question]');
      return !f || f.getAttribute('data-question') !== prev;
    }, id);
  }
}
```

**(b) Seeding.**
- The continue test: replace its `page.evaluate(... localStorage.setItem(key, JSON.stringify({ basics: ids })) ...)` with `await seed(page, { progress: { basics: questionIds(basics) }, best: { basics: 3 } });`, then keep `await page.reload();` and the rest.
- PLAY AGAIN: seed with `best` set to 3 for every slug (and the same `progress` it already builds), then reload.
- Day stars test: seed `{ best: { basics: 3 } }` instead of the progress write.

**(c) Replacements.** Replace these old tests with the new ones below:
- `'XSS quiz room: answer, and keep progress after reload'`;
- `'a wrong answer is rejected and not saved'`;
- `'Reveal answer leaves the question unsolved'`;
- `'the top bar counts XP and cleared levels'`;
- `'progress saved before the split still clears the boss and the map tile'`;
- `'clearing a level shows LEVEL CLEAR, three stars and the next level'`.

```ts
test('a clean boss fight clears the level with three stars', async ({ page }) => {
  await seed(page, {});
  await page.goto('/rooms/xss/quiz/');
  const n = runSizeOf('xss');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Boss: Cross-Site Scripting (XSS)');
  await expect(page.getByTestId('boss')).toContainText(`Q 1/${n}`);
  await expect(page.getByTestId('boss')).toContainText('3 hearts left');
  await playRun(page, 'xss');
  const end = endScreen(page);
  await expect(end).toContainText('LEVEL CLEAR!');
  await expect(end).toContainText('3 of 3 stars');
  await expect(end).toContainText(`+${n * 100} XP this run`);
  await expect(end.getByRole('link', { name: '▶ NEXT: LEVEL 8' })).toHaveAttribute('href', '/rooms/template-injection/');
  await expect(page.getByTestId('hud')).toContainText(`XP ${String(n * 100).padStart(5, '0')}`);
  await expect(page.locator('.level-strip [data-stars="3"]')).toHaveCount(1);
  await page.goto('/');
  const tile = page.locator('a.level-tile[href="/rooms/xss/"]');
  await tile.scrollIntoViewIfNeeded();
  await expect(tile.locator('[data-stars="3"]')).toHaveCount(1);
});

test('wrong answers cost hearts and lower the stars', async ({ page }) => {
  await seed(page, {});
  await page.goto('/rooms/open-redirect/quiz/');
  await currentQuestion(page);
  await submitAnswer(page, 'definitely-not-it');
  await expect(page.getByTestId('boss')).toContainText('2 hearts left');
  await expect(page.getByTestId('boss').getByText('Not quite — try again.')).toBeVisible();
  await submitAnswer(page, 'definitely-not-it');
  await playRun(page, 'open-redirect');
  await expect(endScreen(page)).toContainText('1 of 3 stars');
  expect(await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!), BEST_KEY)).toEqual({ 'open-redirect': 1 });
});

test('three misses end the run, and a retake starts a fresh one', async ({ page }) => {
  await seed(page, {});
  await page.goto('/rooms/sqli/quiz/');
  await currentQuestion(page);
  for (let i = 0; i < 3; i++) await submitAnswer(page, 'definitely-not-it');
  const end = endScreen(page);
  await expect(end).toContainText('GAME OVER');
  await expect(end).toContainText(`You answered 0 of ${runSizeOf('sqli')}`);
  await expect(end.getByRole('link', { name: '◀ BACK TO CHAPTER' })).toHaveAttribute('href', '/rooms/sqli/');
  await end.getByRole('button', { name: '↻ RETAKE' }).click();
  await expect(end).toHaveCount(0);
  await expect(page.getByTestId('boss')).toContainText('3 hearts left');
  await expect(page.getByTestId('boss')).toContainText(`Q 1/${runSizeOf('sqli')}`);
  await expect(page.getByTestId('boss').getByRole('textbox')).toBeFocused();
});

test('Reveal costs a heart and cannot be undone from DevTools', async ({ page }) => {
  await seed(page, {});
  await page.goto('/rooms/xss/quiz/');
  const id = await currentQuestion(page);
  const boss = page.getByTestId('boss');
  await boss.getByRole('button', { name: /Reveal answer/ }).click();
  await expect(boss.getByText('Answer:')).toBeVisible();
  await expect(boss).toContainText('2 hearts left');
  await expect(boss.getByRole('button', { name: '▶ NEXT' })).toBeFocused();
  // Tamper: turn the box and button back on, as someone could in F12, then submit the right answer.
  await page.evaluate(() => {
    document.querySelectorAll('[data-testid="boss"] input, [data-testid="boss"] button[type="submit"]').forEach((el) => el.removeAttribute('disabled'));
  });
  await boss.getByRole('textbox').fill(rightAnswer('xss', id));
  await boss.getByRole('button', { name: 'Enter' }).click();
  await expect(boss.getByText('Answer:')).toBeVisible();
  await expect(boss).toContainText('+0 XP this run');
  await expect(page.getByTestId('hud')).toContainText('XP 00000');
  expect(await page.evaluate((k) => localStorage.getItem(k), STORAGE_KEY)).toBeNull();
});

test('the top bar counts XP and cleared levels', async ({ page }) => {
  await seed(page, {});
  await page.goto('/rooms/open-redirect/quiz/');
  const hud = page.getByTestId('hud');
  await expect(hud).toContainText('XP 00000');
  await expect(hud).toContainText('0/19 cleared');
  const id = await currentQuestion(page);
  await submitAnswer(page, rightAnswer('open-redirect', id));
  await expect(hud).toContainText('XP 00100');
  const xpItem = hud.locator('.hud-item').first();
  await expect(xpItem.locator('.sr-only')).toHaveText('100 XP');
  await expect(xpItem.locator('[aria-hidden="true"]')).toHaveText('XP 00100');
});

test('saves from before question banks still show three stars', async ({ page }) => {
  // The open-redirect ids as they were before banks; written before the site's first load, so migration runs.
  const before = ['location-header', 'redirect-status', 'dot-trick', 'interstitial'];
  await page.addInitScript(
    ([pk, ids]) => {
      if (sessionStorage.getItem('seeded')) return;
      sessionStorage.setItem('seeded', '1');
      localStorage.clear();
      localStorage.setItem(pk, JSON.stringify({ 'open-redirect': ids }));
    },
    [STORAGE_KEY, before] as const,
  );
  await page.goto('/');
  const tile = page.locator('a.level-tile[href="/rooms/open-redirect/"]');
  await tile.scrollIntoViewIfNeeded();
  await expect(tile.locator('[data-stars="3"]')).toHaveCount(1);
  await expect(page.getByTestId('hud')).toContainText('1/19 cleared');
  await expect(page.getByTestId('hud')).toContainText('XP 00400');
});
```

**(d) The level page test.** In `'a level page shows its level, world, book chapters and boss'`, replace everything from `await page.evaluate(` to the end with:

```ts
  await seed(page, {});
  await page.goto('/rooms/reports/quiz/');
  await playRun(page, 'reports');
  const end = endScreen(page);
  await expect(end.getByRole('link', { name: '▶ BACK TO MAP' })).toHaveAttribute('href', '/');
  await expect(end.getByRole('link', { name: '◀ MAP' })).toHaveCount(0);
```

**(e) The chapter-room test.** In `'XSS chapter room: …'`, change the boss-note expectation to:

`await expect(page.locator('.boss-note')).toHaveText(`${runSizeOf('xss')} questions · 3 hearts · +100 XP each`);`

**(f) Every quiz room.** In `'every quiz room holds its questions, its progress and a way back'`, rename it to `'every quiz room starts a boss fight and has a way back'`. Replace the `form.question` count and `progressbar` lines with:

```ts
    await expect(page.getByTestId('boss')).toContainText(`Q 1/${runSizeOf(slugOf(roomFiles[i]))}`);
```

**(g) The chapter-room loop.** In `'every chapter room sends you to its boss and holds no questions'`, keep the `form.question` count of 0. Replace the `progressbar` and `level-clear` lines with `await expect(page.getByTestId('boss')).toHaveCount(0);`.

**(h) Reduced motion.** In the reduced-motion describe, replace `'level clear appears without any animation'` with:

```ts
  test('a run goes straight from answer to answer, with no ribbon', async ({ page }) => {
    await seed(page, {});
    await page.goto('/rooms/xss/quiz/');
    await playRun(page, 'xss');
    await expect(page.locator('.boss-ribbon')).toHaveCount(0);
    await expect(endScreen(page)).toContainText('LEVEL CLEAR!');
  });
```

`grep -n "level-clear\|room-progress\|form.question\|questionIds" tests/e2e/site.spec.ts`: anything left must still make sense. `questionIds` is still used by the continue and PLAY AGAIN tests.

- [ ] **Step 7: Run everything**

Run `npx vitest run`, then `npm run check`, then the port check, then `npx playwright test`.
Expected: unit all pass, check 0/0/0, e2e **67 passed**. That's 67 − 6 replaced + 6 new + 0 changed counts in the other tests; report the real number and explain any difference.

- [ ] **Step 8: Commit**

```bash
git add -A src tests
git commit -m "feat: retakeable boss fights with hearts, drawn from question banks"
```

---

### Task 3: End-of-run pop-up (dialog, ribbon, sparkle)

**Files:**
- Create: `src/components/RunDialog.tsx` and `RunDialog.css`.
- Modify:
  - `src/components/BossFight.tsx` (render RunDialog; new prop `sparkleSrc`);
  - `src/layouts/QuizLayout.astro` (pass `sparkleSrc={url('/fx/level-clear-sparkle.png')}`);
  - `tests/e2e/site.spec.ts`.

**Interfaces:**
- **Consumes from Task 2:** `RunSummary` and `RunSummaryProps`, the `.run-*` classes, the `.run-primary` button.
- **Produces:** test id `run-dialog` (the `<dialog>`); after Esc, the inline `run-results` strip.

- [ ] **Step 1: e2e first**

In `tests/e2e/site.spec.ts`:
- change `endScreen` to `const endScreen = (page: Page) => page.getByTestId('run-dialog');`;
- in `'three misses end the run…'`, the `await expect(end).toHaveCount(0)` after RETAKE stays (the dialog is gone).

Add:

```ts
test('the result pops up as a dialog that takes focus, and Esc leaves the results on the page', async ({ page }) => {
  await seed(page, {});
  await page.goto('/rooms/xss/quiz/');
  await playRun(page, 'xss');
  const dialog = page.getByTestId('run-dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveJSProperty('open', true);
  expect(await dialog.evaluate((d) => d.matches(':modal'))).toBe(true);
  await expect(page.getByRole('dialog', { name: 'LEVEL CLEAR!' })).toBeVisible();
  await expect(dialog.getByRole('link', { name: '▶ NEXT: LEVEL 8' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  const strip = page.getByTestId('run-results');
  await expect(strip).toContainText('LEVEL CLEAR!');
  await strip.getByRole('button', { name: '↻ RETAKE' }).click();
  await expect(page.getByTestId('boss')).toContainText('3 hearts left');
});

test('game over pops up with RETAKE focused', async ({ page }) => {
  await seed(page, {});
  await page.goto('/rooms/sqli/quiz/');
  await currentQuestion(page);
  for (let i = 0; i < 3; i++) await submitAnswer(page, 'definitely-not-it');
  await expect(page.getByRole('dialog', { name: 'GAME OVER' })).toBeVisible();
  await expect(page.getByTestId('run-dialog').getByRole('button', { name: '↻ RETAKE' })).toBeFocused();
});
```

In the reduced-motion describe, extend `'a run goes straight from answer to answer, with no ribbon'` with:

```ts
    const box = page.locator('.run-box');
    expect(await box.evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
    await expect(page.locator('.run-sparkle')).toHaveCount(0);
```

Run the port check, then `npx playwright test -g "dialog|game over pops|no ribbon"`. Expected: FAIL.

- [ ] **Step 2: Implement**

`src/components/RunDialog.tsx`:

```tsx
import { useEffect, useId, useRef, useState } from 'react';
import RunSummary, { type RunSummaryProps } from './RunSummary';
import './RunDialog.css';

interface Props extends Omit<RunSummaryProps, 'headingId'> {
  /** url('/fx/level-clear-sparkle.png'), so it follows the site's base path. */
  sparkleSrc: string;
}

/** The end-of-run result as a centred modal pop-up. After Esc, the same result stays on the page as a strip. */
export default function RunDialog({ sparkleSrc, ...summary }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const headingId = useId();
  const [open, setOpen] = useState(true);
  const [reduce] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (!d.open) d.showModal();
    d.querySelector<HTMLElement>('.run-primary')?.focus();
    const onClose = () => setOpen(false);
    d.addEventListener('close', onClose);
    return () => d.removeEventListener('close', onClose);
  }, []);

  const retake = () => {
    ref.current?.close();
    summary.onRetake();
  };

  if (!open) {
    return (
      <div data-testid="run-results">
        <RunSummary {...summary} />
      </div>
    );
  }

  return (
    <dialog ref={ref} className="run-dialog" aria-labelledby={headingId} data-testid="run-dialog">
      <div className={`run-box is-${summary.kind}`}>
        {summary.kind === 'clear' && !reduce && (
          <span className="run-sparkle" aria-hidden="true" style={{ backgroundImage: `url(${sparkleSrc})` }} />
        )}
        <RunSummary {...summary} headingId={headingId} onRetake={retake} />
      </div>
    </dialog>
  );
}
```

`RunDialog` only mounts on the client, after a run ends, so reading `window` in the `useState` initialiser is safe.

`src/components/RunDialog.css`:

```css
.run-dialog { padding: 18px 22px 0; border: 0; background: transparent; overflow: visible; width: min(92vw, 26rem); color: var(--console-ink); }
.run-dialog::backdrop { background: rgba(14, 12, 26, 0.7); animation: run-fade 200ms ease-out both; }
.run-box { position: relative; animation: run-pop 380ms cubic-bezier(0.34, 1.56, 0.64, 1) both; }
.run-dialog .run-summary { padding-top: 2.4rem; border-width: 4px; }

/* The red ribbon across the top, with notched tails (border triangles, no radius). */
.run-dialog .run-title {
  position: absolute;
  left: -18px;
  right: -18px;
  top: -18px;
  z-index: 1;
  margin: 0;
  height: 36px;
  line-height: 36px;
  color: var(--action-ink);
  background: var(--action);
  box-shadow: 0 5px 0 var(--action-shadow);
  animation: run-ribbon 240ms ease-out 120ms both;
}
.run-dialog .run-title::before,
.run-dialog .run-title::after { content: ''; position: absolute; top: 10px; border: 18px solid var(--action-shadow); z-index: -1; }
.run-dialog .run-title::before { left: -20px; border-left-color: transparent; }
.run-dialog .run-title::after { right: -20px; border-right-color: transparent; }
.run-dialog .is-over .run-title { color: var(--action-ink); background: var(--bad); box-shadow: 0 5px 0 #5a1a10; }
.run-dialog .is-over .run-title::before,
.run-dialog .is-over .run-title::after { border-color: #5a1a10; }
.run-dialog .is-over .run-title::before { border-left-color: transparent; }
.run-dialog .is-over .run-title::after { border-right-color: transparent; }

/* Stars pop in one by one after the box lands. */
.run-dialog .run-stars .star-on { animation: run-star 320ms cubic-bezier(0.34, 1.56, 0.64, 1) both; }
.run-dialog .run-stars .star-on:nth-child(1) { animation-delay: 360ms; }
.run-dialog .run-stars .star-on:nth-child(2) { animation-delay: 480ms; }
.run-dialog .run-stars .star-on:nth-child(3) { animation-delay: 600ms; }

/* The gold sparkle sprite from the old level-clear panel, centred behind the stars. */
.run-sparkle {
  position: absolute;
  left: 50%;
  top: 4.5rem;
  width: 224px;
  height: 216px;
  margin: -108px 0 0 -112px;
  background-repeat: no-repeat;
  background-size: 1568px 1296px;
  background-position: 0 0;
  image-rendering: pixelated;
  pointer-events: none;
  z-index: 2;
  /* One 1.4s run: x steps through the 7 columns once per row (6 rows); y steps through the rows once and holds past the last row (blank frame). */
  animation:
    run-sparkle-x 0.2333s steps(7) 6,
    run-sparkle-y 1.4s steps(6) 1 forwards;
}

@keyframes run-fade { from { opacity: 0; } }
@keyframes run-pop {
  0% { opacity: 0; transform: scale(0.6); }
  70% { opacity: 1; transform: scale(1.05); }
  100% { opacity: 1; transform: scale(1); }
}
@keyframes run-ribbon { from { opacity: 0; transform: translateY(-12px); } }
@keyframes run-star {
  0% { transform: scale(0); }
  60% { transform: scale(1.3); }
  100% { transform: scale(1); }
}
@keyframes run-sparkle-x { from { background-position-x: 0; } to { background-position-x: -1568px; } }
@keyframes run-sparkle-y { from { background-position-y: 0; } to { background-position-y: -1296px; } }

/* The global kill switch covers elements and ::before/::after, but not ::backdrop. */
@media (prefers-reduced-motion: reduce) {
  .run-dialog::backdrop { animation: none; }
}
```

**`BossFight.tsx`:**
- add `sparkleSrc: string;` to `Props` and destructure it;
- replace the `{ended && (<div data-testid="run-results"> … </div>)}` block with:

```tsx
      {ended && (
        <RunDialog
          key={run.questions.map((x) => x.id).join()}
          sparkleSrc={sparkleSrc}
          kind={run.phase === 'clear' ? 'clear' : 'over'}
          stars={runStars(run)}
          best={best}
          xp={run.xp}
          right={run.right}
          total={total}
          next={nextLevel}
          chapterHref={chapterHref}
          mapHref={mapHref}
          onRetake={retake}
        />
      )}
```

- import `RunDialog` and drop the now-unused `RunSummary` import.

The `key` gives every run a fresh dialog, so a second run opens a new pop-up.

**`QuizLayout.astro`:** add `sparkleSrc={url('/fx/level-clear-sparkle.png')}` to `<BossFight …>`.

- [ ] **Step 3: Run everything**

Run `npx vitest run`, then `npm run check`, then the port check, then `npx playwright test`.
Expected: e2e **69 passed** (67 + 2).

Also take a scratchpad Playwright screenshot of the LEVEL CLEAR dialog and of GAME OVER, at 1280×800 and 375×812, about 1 s after they open. Read them and describe them in the report: ribbon tails, centring, the phone fit, nothing cut off.

- [ ] **Step 4: Commit**

```bash
git add -A src tests
git commit -m "feat: level clear and game over pop up as a retro dialog with a red ribbon"
```

---

### Task 4: Pixel transition into a chapter

**Files:**
- Modify:
  - `src/lib/wipe.ts` (append the DOM driver);
  - `src/layouts/BaseLayout.astro` (head handoff script, mount the component);
  - `tests/e2e/site.spec.ts`.
- Create: `src/components/PixelWipe.astro`.

**Interfaces:**
- **Consumes from Task 1:** the pure `wipe.ts` exports.
- **Produces:**
  - `startWipe(canvas: HTMLCanvasElement, win?: Window & typeof globalThis): void`;
  - the `canvas.pixel-wipe` element;
  - `html[data-wipe]` while a page is uncovering.

- [ ] **Step 1: e2e first**

Add to `tests/e2e/site.spec.ts`:

```ts
/** Records whether the page arrived covered by a pixel wipe (read before the uncover finishes). */
async function watchWipe(page: Page) {
  await page.addInitScript(() => {
    addEventListener('DOMContentLoaded', () => {
      (window as unknown as { __wipe: string | null }).__wipe = document.documentElement.dataset.wipe ?? null;
    });
  });
}
const arrivedWith = (page: Page) => page.evaluate(() => (window as unknown as { __wipe: string | null }).__wipe);

test.describe('pixel transition', () => {
  test('a map tile covers the screen in pixels, then the chapter uncovers', async ({ page }) => {
    await watchWipe(page);
    await page.goto('/');
    await page.locator('a.level-tile[href="/rooms/xss/"]').click();
    await page.waitForURL('**/rooms/xss/');
    expect(['dissolve', 'stairs', 'diamond']).toContain(await arrivedWith(page));
    await expect.poll(() => page.evaluate(() => document.documentElement.dataset.wipe ?? null), { timeout: 1500 }).toBeNull();
    expect(await page.evaluate(() => sessionStorage.getItem('bq-wipe'))).toBeNull();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Cross-Site Scripting (XSS)');
  });

  test('the boss link keeps the plain slide', async ({ page }) => {
    await watchWipe(page);
    await page.goto('/rooms/xss/');
    await page.locator('a.boss-cta').click();
    await page.waitForURL('**/rooms/xss/quiz/');
    expect(await arrivedWith(page)).toBeNull();
  });
});
```

In the reduced-motion describe, add:

```ts
  test('no pixel transition', async ({ page }) => {
    await watchWipe(page);
    await page.goto('/');
    await page.locator('a.level-tile[href="/rooms/xss/"]').click();
    await page.waitForURL('**/rooms/xss/');
    expect(await arrivedWith(page)).toBeNull();
  });
```

Run the port check, then `npx playwright test -g "pixel"`. Expected: the first test FAILS; the other two may already pass.

- [ ] **Step 2: Append the DOM driver to `src/lib/wipe.ts`**

```ts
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
  const tick = (now: number) => {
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
 * before following a plain click on a chapter-room link.
 */
export function startWipe(canvas: HTMLCanvasElement, win: WinLike = window): void {
  const doc = win.document;
  const root = doc.documentElement;
  let leaving = false;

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
    if (leaving || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (win.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const a = e.target instanceof Element ? e.target.closest('a') : null;
    if (!a || !a.href || (a.target && a.target !== '_self') || a.hasAttribute('download')) return;
    const dest = new URL(a.href, win.location.href);
    if (dest.origin !== win.location.origin || !isChapterPath(dest.pathname)) return;
    // Same page (for example a #hash link): no new page would arrive to uncover.
    if (dest.pathname === win.location.pathname) return;
    e.preventDefault();
    leaving = true;
    const pattern = PATTERNS[Math.floor(Math.random() * PATTERNS.length)];
    try {
      win.sessionStorage.setItem(WIPE_KEY, pattern);
    } catch {
      // No session storage: the next page just arrives uncovered.
    }
    canvas.classList.add('is-drawing');
    animate(canvas, pattern, 0, 1, win, () => win.location.assign(dest.href));
  });

  // The cover replaces the page-slide view transition for this navigation.
  win.addEventListener('pageswap', (e) => {
    if (leaving) (e as SwapEvent).viewTransition?.skipTransition();
  });
  // Back/forward cache: a page restored after leaving must not stay covered.
  win.addEventListener('pageshow', (e) => {
    if ((e as PageTransitionEvent).persisted) {
      leaving = false;
      clear(canvas);
      canvas.classList.remove('is-drawing');
    }
  });
}
```

- [ ] **Step 3: `src/components/PixelWipe.astro`**

```astro
<canvas class="pixel-wipe" aria-hidden="true"></canvas>

<script>
  import { startWipe } from '../lib/wipe';
  const canvas = document.querySelector<HTMLCanvasElement>('canvas.pixel-wipe');
  if (canvas) startWipe(canvas);
</script>

<style is:global>
  .pixel-wipe {
    position: fixed;
    inset: 0;
    z-index: 30;
    width: 100vw;
    height: 100vh;
    pointer-events: none;
    image-rendering: pixelated;
  }
  /* A page arriving mid-wipe is fully covered from its first paint, until the canvas takes over. */
  html[data-wipe] .pixel-wipe {
    background: #0e0c1a;
    /* Failsafe: if the script never runs, never leave the screen black. */
    animation: wipe-failsafe 0s linear 1.5s forwards;
  }
  html[data-wipe] .pixel-wipe.is-drawing { background: transparent; }
  @keyframes wipe-failsafe { to { visibility: hidden; } }
</style>
```

- [ ] **Step 4: Wire it into `src/layouts/BaseLayout.astro`**

**Import:** add `import PixelWipe from '../components/PixelWipe.astro';`.

**Body:** put `<PixelWipe />` right after `<Sky />`.

**Head:** add this script right after the existing theme `<script is:inline>`:

```astro
    <script is:inline>
      // Pixel wipe hand-off: the previous page covered the screen and left the pattern here.
      try {
        var p = sessionStorage.getItem('bq-wipe');
        if (p) {
          sessionStorage.removeItem('bq-wipe');
          if (
            !matchMedia('(prefers-reduced-motion: reduce)').matches &&
            (p === 'dissolve' || p === 'stairs' || p === 'diamond')
          ) {
            document.documentElement.dataset.wipe = p;
            // The wipe replaces the page-slide view transition on arrival.
            addEventListener('pagereveal', function (e) {
              if (e.viewTransition) e.viewTransition.skipTransition();
            });
          }
        }
      } catch (e) {}
    </script>
```

- [ ] **Step 5: Run everything**

Run `npx vitest run`, then `npm run check`, then the port check, then `npx playwright test`.
Expected: e2e **72 passed** (69 + 3).

Then check it by eye. In a scratchpad Playwright script, click a map tile and take two screenshots: about 150 ms after the click (mid-cover) and about 150 ms after the chapter URL loads (mid-uncover). Read them and describe what you see. The wipe runs on `requestAnimationFrame`, so CDP animation slow-down doesn't affect it; quick screenshots are the way to catch it.

- [ ] **Step 6: Commit**

```bash
git add -A src tests
git commit -m "feat: random pixel transition when a chapter opens"
```

---

### Task 5: New questions, levels 1–10

**Files:** modify the `src/content/quizzes/*.json` files for orders 0–9: basics, open-redirect, hpp, csrf, html-injection, crlf, xss, template-injection, sqli and ssrf.

- [ ] **Step 1: Write the new questions**

For each of those 10 banks, add new questions until the bank has **exactly 10**. Read the level's lesson first, `src/content/rooms/<same name>.mdx`, all four parts. The rules:
- **Source:** every question must be answerable from that lesson's text alone. No outside facts, nothing the lesson doesn't say.
- **Coverage:** spread the new questions over the lesson: Words to know, the attack walkthrough, the real cases, and the defences / Test safely.
- **No repeats:** don't ask the same fact as an existing question in the bank.
- **Short typed answers:** one word, a short phrase, a number, a header or parameter name, or a character. No yes/no, and no "which of these" letter choices.
- **`answer`:** an array of every reasonable accepted spelling. Spaces versus hyphens, singular versus plural, a common abbreviation, with and without a trailing word such as "header" or "attack" when natural. The checker lowercases, trims, collapses spaces and strips one pair of surrounding quotes, so case variants aren't needed. Don't accept anything that's also a wrong idea.
- **`hint`:** nudges toward the idea without giving the answer away.
- **`prompt`:** plain words in the site's tone, at most about 160 characters, no HTML. Use `___` for a fill-in blank as existing prompts do.
- **`id`:** kebab-case, descriptive, unique across ALL banks. Check with the content test and a quick scratchpad grep.
- **Fields:** keep the JSON shape `{ "questions": [ { "id", "prompt", "answer", "hint" } ] }`, with the existing questions first and unchanged.

- [ ] **Step 2: Check**

Run `npx vitest run tests/unit/rooms-content.test.ts` and `npm run check` (the schema validates every bank).

Then a scratchpad node one-liner must print 10 for each of the ten banks:

```bash
node -e "for (const f of require('fs').readdirSync('src/content/quizzes')) console.log(f, require('./src/content/quizzes/' + f).questions.length)"
```

Then the port check and `npx playwright test`. Expected: e2e **72 passed**; run sizes become 5 everywhere for these levels.

In the report, list every new question per level as `id: prompt → answers`, plus the lesson sentence it comes from (a short quote of 15 words or fewer, or a paraphrase).

- [ ] **Step 3: Commit**

```bash
git add src/content/quizzes
git commit -m "content: grow the question banks for levels 1-10 to ten questions each"
```

---

### Task 6: New questions, levels 11–19, and the exact bank size

**Files:**
- Modify: the remaining 9 banks (xxe, rce, memory, subdomain-takeover, race-conditions, idor, oauth, app-logic, reports).
- Modify: `src/content.config.ts` and `tests/unit/rooms-content.test.ts`.

- [ ] **Step 1: Write the new questions**

Apply exactly the same rules as Task 5, Step 1, until each of these 9 banks has **exactly 10**.

- [ ] **Step 2: Lock the bank size**

- In `src/content.config.ts`, change `.min(4)` on the questions array to `.length(10)`.
- In `tests/unit/rooms-content.test.ts`:
  - change `const MIN_BANK = 4;` and its comment to `/** Every level's bank has exactly this many questions. */ const BANK_SIZE = 10;`;
  - change the test `'has a question bank'` to `it('has a bank of exactly 10 questions', () => expect(bank).toHaveLength(BANK_SIZE));`.

- [ ] **Step 3: Check**

Run `npx vitest run`, then `npm run check`, then the node one-liner from Task 5 (19 lines, all 10). Then the port check and `npx playwright test`. Expected: e2e **72 passed**.

The report lists the new questions as in Task 5.

- [ ] **Step 4: Commit**

```bash
git add src/content.config.ts src/content/quizzes tests/unit/rooms-content.test.ts
git commit -m "content: grow the question banks for levels 11-19 and lock every bank at ten"
```

---

### Task 7: Verification

**Files:** none changed unless a check fails. If one does, report it; don't fix it.

- [ ] **Step 1: Full suites**

`npm run check` (0/0/0), `npx vitest run` (all pass), then the port check and `npx playwright test` (**72**).

- [ ] **Step 2: Rule greps (each must print nothing)**

```bash
grep -rnE "gradient|blur\(|backdrop-filter|infinite|border-radius: *[1-9]" src
grep -rn "â€\|Ã" src tests docs/superpowers/specs README.md
grep -rn "Question\.tsx\|ProgressBar\|LevelClear" src
```

- [ ] **Step 3: Lighthouse accessibility (day)**

Run `npm run build`, then `npm run preview` in the background. Then:

```bash
npx --yes lighthouse@13.6.0 http://localhost:4321/ --only-categories=accessibility --chrome-flags="--headless=new" --output=json --output-path=./lh-home-day.json --quiet
npx --yes lighthouse@13.6.0 http://localhost:4321/rooms/xss/ --only-categories=accessibility --chrome-flags="--headless=new" --output=json --output-path=./lh-xss-day.json --quiet
npx --yes lighthouse@13.6.0 http://localhost:4321/rooms/xss/quiz/ --only-categories=accessibility --chrome-flags="--headless=new" --output=json --output-path=./lh-quiz-day.json --quiet
node -e "for (const f of ['lh-home-day','lh-xss-day','lh-quiz-day']) console.log(f, require('./'+f+'.json').categories.accessibility.score*100)"
```

If Lighthouse finds no Chrome, set `CHROME_PATH` to Playwright's Chromium, as before. Expected: 100 each.

- [ ] **Step 4: axe-core in both themes, including open dialogs**

Use the scratchpad axe setup (axe-core 4.10.3 and the project's Playwright Chromium). For each colour scheme, dark and light, run axe on:
- `/`, `/rooms/xss/` and `/rooms/xss/quiz/` with the boss fight hydrated;
- the quiz page with the LEVEL CLEAR dialog open: play a clean run by reading answers from `src/content/quizzes/07-xss.json` via each form's `data-question`;
- the quiz page with the GAME OVER dialog open: three wrong answers on `/rooms/sqli/quiz/`.

Before each axe run, wait for `document.getAnimations().every((a) => a.playState !== 'running')`.
Expected: 0 violations in all 10 runs.

Stop the preview server you started.

- [ ] **Step 5: Report**

Write all results to the report file: counts, greps, the three Lighthouse scores, and the ten axe results.
