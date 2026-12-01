# Bug Quest Boss Battles Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn each boss room into an animated, turn-based 8-bit boss fight with multiple-choice "attacks". Add the items the wandering bugs drop, rewrite all 190 questions at medium-to-hard difficulty, and polish the map's zoom-out.

**Architecture:**
- **Fight logic:** a new pure state machine, `src/lib/battle.ts`. It sits next to the old `run.ts` until the UI switches over.
- **Items:** a small storage module, `src/lib/items.ts`, used by the fight and by the wandering bug.
- **Art:** sprites are generated at build time from a TypeScript port of the approved sprite engine (`src/lib/sprites/`) and handed to the React island as SVG strings. CSS `steps()` animations make them move.
- **Question banks:** they switch to a 4-option schema. Until every bank is rewritten, a normaliser converts the old shape.

**Tech Stack:** Astro 7, React 19 islands, TypeScript 6, Vitest 5 (jsdom), Playwright 1.65, Web Audio.

**Spec:** `docs/superpowers/specs/2026-12-01-bug-quest-boss-battles-design.md`. The approved art lives in `docs/superpowers/specs/2026-12-01-bug-quest-boss-battles-sprites/`, with the sheet at `approved-sheet.png`.

## Global Constraints

- The pixel look: no blur, gradients, `backdrop-filter`, or `border-radius` above 0.
- `infinite` animations are allowed only for the battle idle (boss bob, hero breathe) and the gold bug's sparkle, and these stop under reduced motion. No other `infinite`.
- Reduced motion uses the global CSS kill switch plus `matchMedia('(prefers-reduced-motion: reduce)')` checks in JS.
- Pure logic lives in `src/lib` and has Vitest tests. All gating lives in the state functions, never in `disabled` attributes (the tamper rule): an illegal call returns the state unchanged.
- 5 questions per fight and 3 hearts.
- Stars are `max(0, 3 - hits)` on a win and 0 on a loss. A Heal adds a heart but never lowers `hits`.
- Items: at most 3 of each kind (`ITEM_CAP = 3`), and at most one item per question.
- Storage keys:
  - `bq-items-v1` holds `{ fifty, swap, heal }`;
  - `bq-cleared-v1` holds a JSON array of level ids;
  - `bq-lesson-bonus-v1` holds a JSON array of room ids.
- Question shape: `{ id, prompt, options: [4 strings], correct: 0..3, explain: 1–200 chars }`, with exactly 10 per bank.
- Edit files with Edit/Write, not sed. `grep -rn "â€\|Ã" src tests` must print nothing.
- Port check before Playwright: in PowerShell, `Get-NetTCPConnection -LocalPort 4321 -State Listen -ErrorAction SilentlyContinue` must print nothing. Never kill a process you didn't start, and stop any server you start.
- Never weaken a test to make it pass. In Playwright 1.65, `timeout: 0` means NO deadline, so for strict negatives use a one-shot `expect(await loc.count()).toBe(0)`.
- Each task ends with `npm run check` reporting 0 errors, 0 warnings, 0 hints, plus `npx vitest run` and, where the task touches UI, `npx playwright test`. Report the real counts.
- Git: commit as the configured identity. Never use `--author`, never add a Co-Authored-By trailer or any AI attribution, and never push.
- Starting counts: unit 346 and e2e 99.

---

## File map

| File | Responsibility | Tasks |
|---|---|---|
| `src/pages/index.astro` | map zoom-out timing and the footer height hold | 1 |
| `src/lib/battle.ts` (new) | pure fight state machine | 2 |
| `src/lib/run.ts` | `drawRun` / `shuffle` made generic; the old typed-answer functions are deleted in Task 5 | 2, 5 |
| `src/lib/items.ts` (new) | inventory storage, the bonus picker, the lesson-bonus claim | 2 |
| `src/lib/best.ts`, `src/lib/score.ts` | `bq-cleared-v1`, and `isCleared` that knows about it | 2 |
| `src/lib/questions.ts` (new) | `Question` type plus the legacy normaliser (normaliser removed in Task 11) | 2, 11 |
| `src/content.config.ts`, `src/lib/rooms.ts` | schema union, then new-only; `getBanks` normalises | 2, 11 |
| `src/lib/sprites/engine.ts`, `hero.ts`, `bosses.ts`, `index.ts` (new) | sprite engine and art | 3 |
| `src/lib/sound.ts`, `src/lib/music.ts`, `src/layouts/BaseLayout.astro` | new sounds, boss track, `data-music` | 4 |
| `src/components/BossFight.tsx` / `.css`, `src/layouts/QuizLayout.astro` | battle UI | 5 |
| `src/components/ContinueButton.tsx`, `Hud.tsx`, `Stars.tsx` | pass `getCleared()` | 2 |
| `src/content/quizzes/*.json` | rewritten banks | 6–10 |
| `src/lib/bug.ts`, `src/components/Bug.astro`, `src/components/Items.tsx` (new), `src/layouts/RoomLayout.astro` | bug variants, drops, toast, inventory chip, lesson bonus | 12 |

---

### Task 1: Map zoom-out polish

**Files:**
- Modify: `src/pages/index.astro` (the `.world.is-leaving.to-zoom` rule near line 116; the click handler near lines 232–268)
- Test: `tests/e2e/site.spec.ts`

**Interfaces:** none. This task stands alone.

- [ ] **Step 1: Write the failing e2e tests.** Add them next to the existing "ALL WORLDS zooms…" test.

```ts
test('ALL WORLDS zoom-out lasts 600 ms', async ({ page }) => {
  await page.goto('/#world-injection');
  const world = page.locator('section.world#world-injection');
  await expect(world).toBeVisible();
  await world.getByRole('link', { name: '◀ ALL WORLDS' }).click();
  expect(await world.evaluate((e) => getComputedStyle(e).animationDuration)).toBe('0.6s');
});

test('the footer stays put while a world zooms out', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/#world-injection');
  await expect(page.locator('section.world#world-injection')).toBeVisible();
  // Footer top in page coordinates (viewport top + scroll), before the click and at 100 / 400 ms into the zoom.
  const { before, samples } = await page.evaluate(async () => {
    const f = document.querySelector('footer')!;
    const top = () => f.getBoundingClientRect().top + scrollY;
    const before = top();
    (document.querySelector('#world-injection a.world-back') as HTMLElement).click();
    const at = (ms: number) => new Promise<number>((r) => setTimeout(() => r(top()), ms));
    return { before, samples: [await at(100), await at(400)] };
  });
  for (const y of samples) expect(Math.abs(y - before)).toBeLessThanOrEqual(2);
  await expect(page.locator('.planets')).toBeVisible();
  // After the hold, the galaxy settles and the inline min-height is gone.
  await expect.poll(() => page.evaluate(() => (document.querySelector('.galaxy') as HTMLElement).style.minHeight)).toBe('');
});
```

Both measurements are in page coordinates, so a scroll caused by the hash change can't fake a pass or a fail.

- [ ] **Step 2: Run the tests and confirm they fail.**

Run: `npx playwright test -g "zoom-out lasts|footer stays put"`
Expected: FAIL. The duration is `0.36s`, and the footer moves up by hundreds of pixels.

- [ ] **Step 3: Implement the change.** In the `<style is:global>`, change the zoom-out rule:

```css
.world.is-leaving.to-zoom { animation: world-zoom-out 600ms cubic-bezier(0.2, 0.8, 0.2, 1) forwards; transform-origin: var(--ox) var(--oy); }
```

Also add:

```css
.galaxy.is-settling { transition: min-height 300ms cubic-bezier(0.2, 0.8, 0.2, 1); }
```

In the click handler:
- Hold the galaxy's height before `old.classList.add('is-leaving', …)`.
- Settle it in `finish`.
- Use a 750 ms fallback for the zoom and 500 ms for the slides.

```ts
    const galaxy = old.closest<HTMLElement>('.galaxy');
    // Hold the map's height while the world (an absolute overlay) animates out, so the footer doesn't jump.
    if (galaxy) {
      galaxy.classList.remove('is-settling');
      galaxy.style.minHeight = `${galaxy.offsetHeight}px`;
    }
    const settle = (now: boolean) => {
      if (!galaxy) return;
      if (now) {
        galaxy.classList.remove('is-settling');
        galaxy.style.minHeight = '';
        return;
      }
      const held = galaxy.style.minHeight;
      galaxy.style.minHeight = '';
      const natural = galaxy.offsetHeight;
      galaxy.style.minHeight = held;
      void galaxy.offsetHeight; // commit the held height before transitioning
      galaxy.classList.add('is-settling');
      galaxy.style.minHeight = `${natural}px`;
      const done = () => {
        galaxy.removeEventListener('transitionend', done);
        galaxy.classList.remove('is-settling');
        galaxy.style.minHeight = '';
      };
      galaxy.addEventListener('transitionend', done);
      window.setTimeout(done, 400);
    };
```

Change `finish` to accept an `interrupted` flag:
- `const finish = (interrupted = false) => { …existing body…; settle(interrupted); }`.
- `onEnd` and the timer call `finish()`.
- `finishLeave` must clear the hold straight away. Set it as `finishLeave = () => finish(true);` and keep the `if (finishLeave === …)` identity check working by storing that same wrapper.

The timer line becomes:

```ts
    timer = window.setTimeout(() => finish(), dir ? 500 : 750);
```

- [ ] **Step 4: Run the tests and confirm they pass,** together with every existing map test.

Run: `npx playwright test -g "world|planet|map|zoom|footer"`
Expected: all PASS. Then run the full `npx playwright test`; expected 101 passed.

- [ ] **Step 5: Run the checks and commit.**

```bash
npm run check
git add src/pages/index.astro tests/e2e/site.spec.ts
git commit -m "fix: slower world zoom-out, and the footer holds still while it plays"
```

---

### Task 2: Battle state machine, items, cleared levels, question shape

**Files:**
- Create: `src/lib/battle.ts`, `src/lib/items.ts`, `src/lib/questions.ts`
- Modify:
  - `src/lib/run.ts`: make `shuffle` and `drawRun` generic;
  - `src/lib/best.ts`: add `getCleared` / `markCleared`;
  - `src/lib/score.ts`: add a `cleared` parameter;
  - `src/content.config.ts`: schema union;
  - `src/lib/rooms.ts`: `getBanks` normalises;
  - `src/components/ContinueButton.tsx`, `Hud.tsx`, `Stars.tsx`;
  - `src/layouts/QuizLayout.astro` and `src/components/BossFight.tsx`: types only, so they keep compiling, by converting back with `toLegacy` (see Step 7).
- Test (create): `tests/unit/battle.test.ts`, `tests/unit/items.test.ts`, `tests/unit/questions.test.ts`
- Test (modify): `tests/unit/score.test.ts`, `tests/unit/best.test.ts`, `tests/unit/rooms-content.test.ts`

**Interfaces (produced for later tasks):**
```ts
// src/lib/questions.ts
export type OptionIndex = 0 | 1 | 2 | 3;
export interface Question { id: string; prompt: string; options: [string, string, string, string]; correct: OptionIndex; explain: string }
export interface LegacyQuestion { id: string; prompt: string; answer: string | string[]; hint: string }
export function toQuestion(raw: Question | LegacyQuestion, bank: readonly (Question | LegacyQuestion)[]): Question; // removed in Task 11
export function toLegacy(q: Question): LegacyQuestion; // removed in Task 5

// src/lib/battle.ts
export type Phase = 'asking' | 'swapping' | 'correct' | 'revealed' | 'clear' | 'over';
export interface Battle { questions: Question[]; index: number; hearts: number; hits: number; right: number; xp: number; phase: Phase;
  order: OptionIndex[]; removed: OptionIndex[]; itemUsed: boolean; pool: Question[]; skipped: Question | null }
export function startBattle(bank: readonly Question[], lastIds?: readonly string[], rand?: () => number): Battle;
export function choose(s: Battle, option: OptionIndex, alreadySolved: boolean): { state: Battle; outcome: 'right' | 'wrong' | 'ignored' };
export function useFifty(s: Battle, rand?: () => number): Battle;
export function useSwap(s: Battle, rand?: () => number): Battle; // phase -> 'swapping', skipped = old question
export function endSwap(s: Battle): Battle;                     // 'swapping' -> 'asking', skipped = null
export function useHeal(s: Battle): Battle;
export function advance(s: Battle, rand?: () => number): Battle;
export function battleStars(s: Battle): Stars;
export function current(s: Battle): Question;

// src/lib/items.ts
export type ItemKind = 'fifty' | 'swap' | 'heal';
export const ITEM_KINDS: readonly ItemKind[]; export const ITEM_CAP = 3;
export const ITEMS_KEY = 'bq-items-v1'; export const ITEMS_EVENT = 'items-change'; export const LESSON_KEY = 'bq-lesson-bonus-v1';
export type Items = Record<ItemKind, number>;
export function clampItems(v: unknown): Items;
export function getItems(): Items;
export function addItem(kind: ItemKind): 'added' | 'full';
export function spendItem(kind: ItemKind): boolean;
export function subscribeItems(fn: () => void): () => void;
export function pickBonus(items: Items, rand?: () => number): ItemKind | null;
export function claimLessonBonus(room: string, rand?: () => number): { kind: ItemKind | null } | null; // null = already claimed

// src/lib/best.ts
export const CLEARED_KEY = 'bq-cleared-v1';
export function getCleared(): string[];
export function markCleared(room: string): void; // dispatches the progress EVENT

// src/lib/score.ts (changed signatures, back-compatible defaults)
export function isCleared(best: Best, level: Pick<Level, 'id'>, cleared?: readonly string[]): boolean;
export function clearedCount(best: Best, levels: LevelRef[], cleared?: readonly string[]): number;
export function continueLevel<T extends LevelRef>(levels: T[], best: Best, cleared?: readonly string[]): T | null;
```

- [ ] **Step 1: Write the failing `tests/unit/battle.test.ts`.**

```ts
import { describe, expect, it } from 'vitest';
import { RUN_SIZE, HEARTS } from '../../src/lib/run';
import { advance, battleStars, choose, current, endSwap, startBattle, useFifty, useHeal, useSwap, type Battle } from '../../src/lib/battle';
import type { OptionIndex, Question } from '../../src/lib/questions';

const bank: Question[] = Array.from({ length: 10 }, (_, i) => ({
  id: `q${i}`, prompt: `P${i}`, options: [`r${i}`, `w${i}a`, `w${i}b`, `w${i}c`], correct: 0, explain: `because ${i}`,
}));
// A seeded generator so shuffles are repeatable.
const seeded = (seed = 1) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const wrongOf = (s: Battle): OptionIndex => ([0, 1, 2, 3] as OptionIndex[]).find((i) => i !== current(s).correct && !s.removed.includes(i))!;

describe('startBattle', () => {
  it('draws RUN_SIZE questions, full hearts, no hits, and keeps the rest as the swap pool', () => {
    const s = startBattle(bank, [], seeded());
    expect(s.questions).toHaveLength(RUN_SIZE);
    expect(s.hearts).toBe(HEARTS);
    expect(s.hits).toBe(0);
    expect(s.phase).toBe('asking');
    expect(s.pool).toHaveLength(10 - RUN_SIZE);
    expect(s.pool.some((q) => s.questions.includes(q))).toBe(false);
    expect([...s.order].sort()).toEqual([0, 1, 2, 3]);
  });
});

describe('choose', () => {
  it('a right answer moves to correct and counts it', () => {
    const s = startBattle(bank, [], seeded());
    const { state, outcome } = choose(s, current(s).correct, false);
    expect(outcome).toBe('right');
    expect(state.phase).toBe('correct');
    expect(state.right).toBe(1);
    expect(state.xp).toBe(100);
  });
  it('gives no XP for a question solved before', () => {
    const s = startBattle(bank, [], seeded());
    expect(choose(s, current(s).correct, true).state.xp).toBe(0);
  });
  it('a wrong answer costs a heart, adds a hit and reveals', () => {
    const s = startBattle(bank, [], seeded());
    const { state, outcome } = choose(s, wrongOf(s), false);
    expect(outcome).toBe('wrong');
    expect(state.hearts).toBe(HEARTS - 1);
    expect(state.hits).toBe(1);
    expect(state.phase).toBe('revealed');
  });
  it('the third wrong answer ends the fight', () => {
    let s = startBattle(bank, [], seeded());
    for (let i = 0; i < 3; i++) {
      s = choose(s, wrongOf(s), false).state;
      if (s.phase === 'revealed') s = advance(s, seeded(i + 2));
    }
    expect(s.phase).toBe('over');
    expect(battleStars(s)).toBe(0);
  });
  it('ignores answers outside asking and options removed by 50/50', () => {
    const s = startBattle(bank, [], seeded());
    const done = choose(s, current(s).correct, false).state;
    expect(choose(done, 0, false)).toEqual({ state: done, outcome: 'ignored' });
    const f = useFifty(s, seeded(3));
    expect(choose(f, f.removed[0], false)).toEqual({ state: f, outcome: 'ignored' });
  });
});

describe('items', () => {
  it('50/50 removes two wrong options once per question', () => {
    const s = startBattle(bank, [], seeded());
    const f = useFifty(s, seeded(5));
    expect(f.removed).toHaveLength(2);
    expect(f.removed).not.toContain(current(f).correct);
    expect(f.itemUsed).toBe(true);
    expect(useFifty(f, seeded(6))).toBe(f);
    expect(useHeal({ ...f, hearts: 1 })).toEqual({ ...f, hearts: 1 }); // one item per question
  });
  it('Heal adds a heart up to 3 and never undoes a hit', () => {
    let s = startBattle(bank, [], seeded());
    s = advance(choose(s, wrongOf(s), false).state, seeded(2));
    const h = useHeal(s);
    expect(h.hearts).toBe(HEARTS);
    expect(h.hits).toBe(1);
    expect(useHeal(startBattle(bank, [], seeded()))).toEqual(startBattle(bank, [], seeded())); // already full
  });
  it('Swap replaces the question from the pool and flashes the old one', () => {
    const s = startBattle(bank, [], seeded());
    const old = current(s);
    const w = useSwap(s, seeded(7));
    expect(w.phase).toBe('swapping');
    expect(w.skipped).toBe(old);
    expect(current(w)).not.toBe(old);
    expect(w.pool).not.toContain(current(w));
    expect(w.pool).toContain(old); // the skipped question goes back into the pool
    expect(choose(w, current(w).correct, false).outcome).toBe('ignored'); // no answers during the flash
    const back = endSwap(w);
    expect(back.phase).toBe('asking');
    expect(back.skipped).toBeNull();
    expect(back.itemUsed).toBe(true);
    expect(useSwap({ ...s, pool: [] }, seeded())).toEqual({ ...s, pool: [] });
  });
  it('advance resets the item lock, 50/50 removals and the option order', () => {
    let s = useFifty(startBattle(bank, [], seeded()), seeded(4));
    s = advance(choose(s, current(s).correct, false).state, seeded(9));
    expect(s.itemUsed).toBe(false);
    expect(s.removed).toEqual([]);
    expect(s.index).toBe(1);
  });
});

describe('battleStars', () => {
  const win = (hits: number): Battle => ({ ...startBattle(bank, [], seeded()), phase: 'clear', hits });
  it('is 3 minus hits on a win, floored at 0', () => {
    expect(battleStars(win(0))).toBe(3);
    expect(battleStars(win(1))).toBe(2);
    expect(battleStars(win(2))).toBe(1);
    expect(battleStars(win(3))).toBe(0);
  });
  it('a full win of five right answers', () => {
    let s = startBattle(bank, [], seeded());
    for (let i = 0; i < RUN_SIZE; i++) s = advance(choose(s, current(s).correct, false).state, seeded(i + 10));
    expect(s.phase).toBe('clear');
    expect(battleStars(s)).toBe(3);
  });
});
```

- [ ] **Step 2: Write the failing `tests/unit/items.test.ts`.**

```ts
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ITEMS_KEY, LESSON_KEY, addItem, claimLessonBonus, clampItems, getItems, pickBonus, spendItem, subscribeItems } from '../../src/lib/items';

beforeEach(() => localStorage.clear());

describe('items', () => {
  it('clamps junk to 0..3 and treats broken data as empty', () => {
    expect(clampItems({ fifty: 9, swap: -2, heal: 'x' })).toEqual({ fifty: 3, swap: 0, heal: 0 });
    expect(clampItems(null)).toEqual({ fifty: 0, swap: 0, heal: 0 });
    localStorage.setItem(ITEMS_KEY, '{bad');
    expect(getItems()).toEqual({ fifty: 0, swap: 0, heal: 0 });
  });
  it('adds up to the cap, then reports full', () => {
    expect(addItem('heal')).toBe('added');
    addItem('heal');
    addItem('heal');
    expect(addItem('heal')).toBe('full');
    expect(getItems().heal).toBe(3);
  });
  it('spends only what you have', () => {
    expect(spendItem('swap')).toBe(false);
    addItem('swap');
    expect(spendItem('swap')).toBe(true);
    expect(getItems().swap).toBe(0);
  });
  it('notifies subscribers', () => {
    const fn = vi.fn();
    const off = subscribeItems(fn);
    addItem('fifty');
    expect(fn).toHaveBeenCalled();
    off();
  });
  it('picks a bonus kind that is not full, or null', () => {
    expect(pickBonus({ fifty: 3, swap: 3, heal: 1 }, () => 0)).toBe('heal');
    expect(pickBonus({ fifty: 3, swap: 3, heal: 3 })).toBeNull();
  });
  it('grants the lesson bonus once per room', () => {
    const first = claimLessonBonus('xss', () => 0);
    expect(first).toEqual({ kind: 'fifty' });
    expect(getItems().fifty).toBe(1);
    expect(claimLessonBonus('xss', () => 0)).toBeNull();
    expect(JSON.parse(localStorage.getItem(LESSON_KEY)!)).toEqual(['xss']);
  });
});
```

- [ ] **Step 3: Write the failing `tests/unit/questions.test.ts`, then extend `best.test.ts` and `score.test.ts`.**

```ts
import { describe, expect, it } from 'vitest';
import { toLegacy, toQuestion, type LegacyQuestion } from '../../src/lib/questions';

const legacy: LegacyQuestion[] = ['a', 'b', 'c', 'd', 'e'].map((x) => ({ id: x, prompt: `P ${x}`, answer: [x.toUpperCase(), `${x}2`], hint: 'h' }));

describe('toQuestion', () => {
  it('passes a new-shape question through unchanged', () => {
    const q = { id: 'n', prompt: 'p', options: ['1', '2', '3', '4'] as [string, string, string, string], correct: 2 as const, explain: 'e' };
    expect(toQuestion(q, [q])).toBe(q);
  });
  it('turns a legacy question into 4 options with the right answer first and others from the same bank', () => {
    const q = toQuestion(legacy[1], legacy);
    expect(q.options[q.correct]).toBe('B');
    expect(new Set(q.options).size).toBe(4);
    expect(q.options.filter((o) => ['A', 'C', 'D', 'E'].includes(o))).toHaveLength(3);
    expect(q.explain).toBe('The answer is B.');
  });
  it('toLegacy round-trips the right answer for the old UI', () => {
    const q = toQuestion(legacy[0], legacy);
    expect(toLegacy(q)).toEqual({ id: 'a', prompt: 'P a', answer: ['A'], hint: 'The answer is A.' });
  });
});
```

In `tests/unit/best.test.ts`, add:

```ts
import { CLEARED_KEY, getCleared, markCleared } from '../../src/lib/best';
describe('cleared levels', () => {
  it('records a level once and survives broken storage', () => {
    localStorage.clear();
    markCleared('xss');
    markCleared('xss');
    expect(getCleared()).toEqual(['xss']);
    localStorage.setItem(CLEARED_KEY, 'nope');
    expect(getCleared()).toEqual([]);
  });
});
```

In `tests/unit/score.test.ts`, add:

```ts
it('a 0-star win still counts as cleared', () => {
  expect(isCleared({ xss: 0 }, levels[1], ['xss'])).toBe(true);
  expect(clearedCount({ xss: 0 }, levels, ['xss'])).toBe(1);
  expect(continueLevel(levels, { basics: 1, xss: 0 }, ['xss'])?.id).not.toBe('xss');
});
```

- [ ] **Step 4: Run the tests and confirm they fail.**

Run: `npx vitest run tests/unit/battle.test.ts tests/unit/items.test.ts tests/unit/questions.test.ts tests/unit/best.test.ts tests/unit/score.test.ts`
Expected: FAIL, because the modules and exports don't exist yet.

- [ ] **Step 5: Implement `src/lib/questions.ts`.**

```ts
export type OptionIndex = 0 | 1 | 2 | 3;
export interface Question { id: string; prompt: string; options: [string, string, string, string]; correct: OptionIndex; explain: string }
/** The pre-battle typed-answer shape. Only read while banks are being rewritten (removed in Task 11). */
export interface LegacyQuestion { id: string; prompt: string; answer: string | string[]; hint: string }

const first = (a: string | string[]) => (Array.isArray(a) ? a[0] : a);
const isNew = (q: Question | LegacyQuestion): q is Question => 'options' in q;

/** New-shape questions pass through. A legacy one becomes: its answer, then the next three other answers in the bank. */
export function toQuestion(raw: Question | LegacyQuestion, bank: readonly (Question | LegacyQuestion)[]): Question {
  if (isNew(raw)) return raw;
  const right = first(raw.answer);
  const others = bank
    .filter((q) => q !== raw)
    .map((q) => (isNew(q) ? q.options[q.correct] : first(q.answer)))
    .filter((o, i, all) => o !== right && all.indexOf(o) === i)
    .slice(0, 3);
  return { id: raw.id, prompt: raw.prompt, options: [right, others[0], others[1], others[2]], correct: 0, explain: `The answer is ${right}.` };
}

/** For the old typed-answer UI until Task 5 replaces it. */
export function toLegacy(q: Question): LegacyQuestion {
  return { id: q.id, prompt: q.prompt, answer: [q.options[q.correct]], hint: q.explain };
}
```

- [ ] **Step 6: Implement `src/lib/battle.ts`.** First make `run.ts`'s helpers generic. In `run.ts`, change `drawRun` to:

```ts
export function drawRun<T extends { id: string }>(bank: readonly T[], lastIds: readonly string[] = [], rand: () => number = Math.random): T[]
```

The body is unchanged. `shuffle` is already generic.

```ts
import { HEARTS, drawRun, shuffle } from './run';
import { XP_PER_ANSWER, type Stars } from './score';
import type { OptionIndex, Question } from './questions';

export type Phase = 'asking' | 'swapping' | 'correct' | 'revealed' | 'clear' | 'over';
export interface Battle {
  questions: Question[];
  index: number;
  hearts: number;
  /** Wrong answers taken this fight. A Heal never lowers it. */
  hits: number;
  right: number;
  xp: number;
  phase: Phase;
  /** Display order: order[slot] is the option index shown in that slot. */
  order: OptionIndex[];
  /** Option indexes struck out by 50/50 on this question. */
  removed: OptionIndex[];
  /** One item per question. */
  itemUsed: boolean;
  /** Bank questions not in this fight, for Swap. */
  pool: Question[];
  /** The question Swap just replaced, shown during 'swapping'. */
  skipped: Question | null;
}
const ALL: OptionIndex[] = [0, 1, 2, 3];
const fresh = (rand: () => number) => shuffle(ALL, rand);

export const current = (s: Battle): Question => s.questions[Math.min(s.index, s.questions.length - 1)];

export function startBattle(bank: readonly Question[], lastIds: readonly string[] = [], rand: () => number = Math.random): Battle {
  const questions = drawRun(bank, lastIds, rand);
  return {
    questions, index: 0, hearts: HEARTS, hits: 0, right: 0, xp: 0, phase: 'asking',
    order: fresh(rand), removed: [], itemUsed: false, pool: bank.filter((q) => !questions.includes(q)), skipped: null,
  };
}

export function choose(s: Battle, option: OptionIndex, alreadySolved: boolean): { state: Battle; outcome: 'right' | 'wrong' | 'ignored' } {
  if (s.phase !== 'asking' || s.hearts <= 0 || s.removed.includes(option) || !ALL.includes(option)) return { state: s, outcome: 'ignored' };
  if (option === current(s).correct) {
    return { state: { ...s, phase: 'correct', right: s.right + 1, xp: s.xp + (alreadySolved ? 0 : XP_PER_ANSWER) }, outcome: 'right' };
  }
  const hearts = s.hearts - 1;
  return { state: { ...s, hearts, hits: s.hits + 1, phase: hearts === 0 ? 'over' : 'revealed' }, outcome: 'wrong' };
}

const canItem = (s: Battle) => s.phase === 'asking' && !s.itemUsed;

export function useFifty(s: Battle, rand: () => number = Math.random): Battle {
  if (!canItem(s)) return s;
  const wrong = shuffle(ALL.filter((i) => i !== current(s).correct), rand).slice(0, 2);
  return { ...s, removed: wrong, itemUsed: true };
}

export function useSwap(s: Battle, rand: () => number = Math.random): Battle {
  if (!canItem(s) || s.pool.length === 0) return s;
  const pick = s.pool[Math.floor(rand() * s.pool.length)];
  const old = current(s);
  const questions = s.questions.map((q, i) => (i === s.index ? pick : q));
  return { ...s, questions, pool: [...s.pool.filter((q) => q !== pick), old], order: fresh(rand), removed: [], itemUsed: true, phase: 'swapping', skipped: old };
}

export function endSwap(s: Battle): Battle {
  return s.phase === 'swapping' ? { ...s, phase: 'asking', skipped: null } : s;
}

export function useHeal(s: Battle): Battle {
  if (!canItem(s) || s.hearts >= HEARTS) return s;
  return { ...s, hearts: s.hearts + 1, itemUsed: true };
}

export function advance(s: Battle, rand: () => number = Math.random): Battle {
  if (s.phase !== 'correct' && s.phase !== 'revealed') return s;
  const index = s.index + 1;
  const reset = { order: fresh(rand), removed: [] as OptionIndex[], itemUsed: false };
  return index >= s.questions.length ? { ...s, ...reset, index, phase: 'clear' } : { ...s, ...reset, index, phase: 'asking' };
}

export function battleStars(s: Battle): Stars {
  return s.phase === 'clear' ? (Math.max(0, 3 - s.hits) as Stars) : 0;
}
```

The functions are named `useFifty`, `useSwap` and `useHeal`, but they are not React hooks. If a lint rule flags them, rename them to `applyFifty`, `applySwap` and `applyHeal` everywhere (here, in the tests, and in Task 5) and note that in the report.

- [ ] **Step 7: Implement `items.ts`, the cleared helpers and the schema switch.**
  - **`src/lib/items.ts`:** follow `best.ts`'s storage pattern exactly (an in-memory fallback, plus `writeFailed`).
    - `clampItems` maps each kind to `Number.isFinite(n) ? Math.max(0, Math.min(ITEM_CAP, Math.floor(n))) : 0`.
    - `addItem`, `spendItem` and `claimLessonBonus` write, then `window.dispatchEvent(new CustomEvent(ITEMS_EVENT))`.
    - `subscribeItems` listens to `ITEMS_EVENT` and to `storage` events for `ITEMS_KEY`.
    - `pickBonus` picks uniformly from the kinds below `ITEM_CAP`, as `open[Math.floor(rand() * open.length)]`, in `ITEM_KINDS` order `['fifty','swap','heal']`.
    - `claimLessonBonus` reads `LESSON_KEY`. If the room is already there it returns `null`. Otherwise it adds the room, and if `pickBonus` returns a kind it calls `addItem(kind)`. It returns `{ kind }`.
  - **`src/lib/best.ts`:**
    - `getCleared()` reads `CLEARED_KEY` as a string array, or `[]` when it's broken.
    - `markCleared(room)` appends the room if it's missing, writes, and dispatches `EVENT`.
    - Use the same blocked-storage memory fallback.
  - **`src/lib/score.ts`:** add `cleared: readonly string[] = []` as the last parameter of `isCleared`, `clearedCount` and `continueLevel`. `isCleared` returns `levelStars(best, level) > 0 || cleared.includes(level.id)`.
  - **The components:** `ContinueButton`, `Hud` and `Stars` pass `getCleared()` wherever they call those three functions.
  - **`src/content.config.ts`:** `questions` becomes `z.array(z.union([newQ, legacyQ])).length(10)`, where:
    - `newQ = z.object({ id: idRegex, prompt: z.string().min(1), options: z.tuple([s, s, s, s]), correct: z.number().int().min(0).max(3), explain: z.string().min(1).max(200) })`, with `s = z.string().min(1)`;
    - `legacyQ` is the current object.
  - **`src/lib/rooms.ts`:** `getBanks()` returns `Record<string, Question[]>` by mapping each bank with `q => toQuestion(q, bank)`.
  - **Keeping the old UI compiling:** `QuizLayout.astro` passes `bank.map(toLegacy)` to `BossFight`, and `run.ts`'s `BankQuestion` stays the old typed shape. The current fight keeps working unchanged until Task 5.
  - **`tests/unit/rooms-content.test.ts`:** accept either shape. For a legacy question keep today's checks. For a new question, check `options.length === 4`, unique options, `correct` in 0..3, and `explain` with 1–200 characters.

- [ ] **Step 8: Run all the tests and confirm they pass.**

Run: `npx vitest run`
Expected: all PASS, with the count at 346 plus the new tests. Then run `npm run check` (expected 0/0/0) and `npx playwright test` (expected 101 passed, since nothing visible changed).

- [ ] **Step 9: Commit.**

```bash
git add src tests
git commit -m "feat: battle state machine, item inventory, 0-star clears, and the 4-option question shape"
```

---

### Task 3: Sprite engine and the approved art

**Files:**
- Create: `src/lib/sprites/engine.ts`, `src/lib/sprites/hero.ts`, `src/lib/sprites/bosses.ts`, `src/lib/sprites/index.ts`
- Test: `tests/unit/sprites.test.ts`
- Reference (read-only): everything in `docs/superpowers/specs/2026-12-01-bug-quest-boss-battles-sprites/`, that is `engine.js`, `designs.js`, `designs3.js` and `run2.js`. `run2.js` shows the load order: engine, then designs, then designs3, where designs3 overrides HERO, `BOSSES[1]` and `BOSSES[2]`.

**Interfaces:**
- Consumes: `TRACK_IDS` from `src/lib/tracks.ts`.
- Produces:
```ts
// engine.ts
export type Ramp = [string, string, string, string]; export type Shape = (x: number, y: number) => boolean;
export interface Part { f: Shape; r: Ramp; flat?: boolean; pat?: Shape }
export interface Stamp { x: number; y: number; rows: string[]; c?: Record<string, string>; eye?: boolean }
export const O: string; export const E, R, U, D, I, L, TR, M; // shape helpers, same signatures as engine.js
export function make(W: number, parts: Part[], stamps?: Stamp[], opts?: { blink?: boolean; lid?: string }): (string | null)[];
export function toSvg(col: (string | null)[], W: number, size: number, label?: string): string;
// index.ts
export interface BossInfo { track: TrackId; name: string; taunt: string }
export const BOSS_INFO: Record<TrackId, BossInfo>;
export function heroSvg(size: number): string;                                  // W = 32
export function bossSvg(track: TrackId, size: number, opts?: { blink?: boolean }): string; // W = 48
```

The boss names and taunts:

| Track | Name | Taunt |
|---|---|---|
| basics | `Frost Golem` | `FROST GOLEM blocks the way!` |
| client-side | `Crumb Wraith` | `CRUMB WRAITH wants your cookies!` |
| injection | `Venom Cobra` | `VENOM COBRA rears up to strike!` |
| server-side | `Daemon Crab` | `DAEMON CRAB powers up its claws!` |
| logic | `Lock Knight` | `LOCK KNIGHT bars the door!` |
| method | `Recon Eye` | `RECON EYE has spotted you!` |

The track ids are exactly the ones in `src/lib/tracks.ts`.

- [ ] **Step 1: Write the failing `tests/unit/sprites.test.ts`.** It includes a golden test against the approved JS.

```ts
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { join } from 'node:path';
import { make, toSvg } from '../../src/lib/sprites/engine';
import { HERO } from '../../src/lib/sprites/hero';
import { BOSS_DESIGNS } from '../../src/lib/sprites/bosses';
import { BOSS_INFO, bossSvg, heroSvg } from '../../src/lib/sprites';
import { TRACK_IDS } from '../../src/lib/tracks';

const dir = join(process.cwd(), 'docs/superpowers/specs/2026-12-01-bug-quest-boss-battles-sprites');
// Load the approved JS exactly as run2.js does and read back what it draws.
const approved = (() => {
  const src = ['engine.js', 'designs.js', 'designs3.js'].map((f) => readFileSync(join(dir, f), 'utf8')).join('\n');
  const ctx: Record<string, unknown> = { document: { getElementById: () => ({}) } };
  runInNewContext(`${src}\n;out = { hero: make(32, HERO.p, HERO.s), bosses: BOSSES.map(b => make(48, b.p, b.s)) };`, ctx);
  return ctx.out as { hero: (string | null)[]; bosses: (string | null)[][] };
})();

describe('sprites', () => {
  it('the hero matches the approved art pixel for pixel', () => {
    expect(make(32, HERO.parts, HERO.stamps)).toEqual(approved.hero);
  });
  it('each boss matches the approved art pixel for pixel, in world order', () => {
    TRACK_IDS.forEach((t, i) => {
      const d = BOSS_DESIGNS[t];
      expect(make(48, d.parts, d.stamps)).toEqual(approved.bosses[i]);
    });
  });
  it('the blink variant only changes eye pixels', () => {
    const d = BOSS_DESIGNS.basics;
    const open = make(48, d.parts, d.stamps);
    const shut = make(48, d.parts, d.stamps, { blink: true, lid: d.lid });
    const changed = open.filter((c, i) => c !== shut[i]).length;
    expect(changed).toBeGreaterThan(0);
    expect(changed).toBeLessThan(40);
  });
  it('toSvg is crisp, labelled when asked, and deterministic', () => {
    const svg = heroSvg(128);
    expect(svg).toContain('shape-rendering="crispEdges"');
    expect(svg).toBe(heroSvg(128));
    expect(toSvg([null, '#fff', '#fff', null], 2, 8)).toContain('width="2"'); // runs are merged
  });
  it('every world has a boss with a name and a taunt', () => {
    for (const t of TRACK_IDS) {
      expect(BOSS_INFO[t].name).toBeTruthy();
      expect(bossSvg(t, 192)).toContain('<svg');
    }
  });
});
```

`TRACK_IDS` order: if `src/lib/tracks.ts`'s `TRACK_IDS` isn't in world order (basics, client-side, injection, server-side, logic, method), index `approved.bosses` by the world number instead. The approved `BOSSES` array is in world order.

- [ ] **Step 2: Run the test and confirm it fails.**

Run: `npx vitest run tests/unit/sprites.test.ts`
Expected: FAIL, because the modules are missing.

- [ ] **Step 3: Port the engine to `engine.ts`.** Port `engine.js` line by line into typed TypeScript:
  - The helpers `E`, `R`, `U`, `D`, `I`, `L`, `TR` and `M` keep the same maths.
  - In `make`, rim shading uses the same `k2` rule and the outline rule is unchanged.
  - The stamp colour lookup is `s.c?.[ch] ?? {o: O, w: '#f4f4f4', x: O}[ch] ?? ch`.
  - Add `opts.blink`: for stamps with `eye: true`, paint every non-`.` and non-`x` character with `opts.lid ?? O`.
  - Rename `svg` to `toSvg(col, W, size, label?)`:
    - with a label it adds `role="img" aria-label="…"`;
    - without one it adds `aria-hidden="true"`;
    - it always sets `shape-rendering="crispEdges"`.

- [ ] **Step 4: Port the art.**
  - **`hero.ts`:** `export const HERO: { parts: Part[]; stamps: Stamp[] }`, copied from `designs3.js`'s `Object.assign(HERO, …)` with the merged `Z` ramps inlined as named constants.
  - **`bosses.ts`:** `export const BOSS_DESIGNS: Record<TrackId, { parts: Part[]; stamps: Stamp[]; lid: string }>`, built from `designs.js` `BOSSES[0, 3, 4, 5]` and `designs3.js` `BOSSES[1, 2]`. Expand `angryL`, `angryR` and `...map(...)` stamps into plain objects (or keep them as small helper functions). Mark the eye stamps with `eye: true`:
    - the `angryL` / `angryR` stamps;
    - the Crumb Wraith's two eye stamps;
    - the Lock Knight's visor stamp;
    - the Recon Eye's iris stamp.

    The `lid` colours:

    | Boss | `lid` |
    |---|---|
    | basics | `#1b625c` |
    | client-side | `#3d2c00` |
    | injection | `#3a0e08` |
    | server-side | `#1a1c2c` |
    | logic | `#1a1c2c` |
    | method | `#566c86` |
  - **`index.ts`:** export `BOSS_INFO`, `heroSvg(size) = toSvg(make(32, HERO.parts, HERO.stamps), 32, size)` and `bossSvg(track, size, opts)`.

- [ ] **Step 5: Run the tests and confirm they pass.**

Run: `npx vitest run tests/unit/sprites.test.ts`
Expected: PASS. If a golden pixel differs, the port is wrong: fix the port, never the test.

- [ ] **Step 6: Look at the art.** Write a throwaway Node script in the scratchpad (not in the repo) that imports `heroSvg` / `bossSvg` through `npx tsx`, writes an HTML page, and screenshots it with Playwright to `<scratchpad>/bb3/sprites.png`. Read the screenshot and compare it with `approved-sheet.png`. They must look the same.

- [ ] **Step 7: Check and commit.**

```bash
npm run check
git add src/lib/sprites tests/unit/sprites.test.ts
git commit -m "feat: sprite engine and the approved hero and six bosses, built at render time"
```

---

### Task 4: Battle sounds and boss music

**Files:**
- Modify: `src/lib/sound.ts`, `src/lib/music.ts`, `src/layouts/BaseLayout.astro`, `src/layouts/QuizLayout.astro`
- Test: `tests/unit/sound.test.ts`, `tests/unit/music.test.ts` (extend them using the AudioContext mocks already in those files)

**Interfaces:**
- Produces:
  - `SoundName` gains `'slash' | 'strike' | 'win' | 'lose'`. `'clear'` and `'gameover'` stay until Task 5 removes their last use.
  - `music.ts` exports `BOSS_TRACK: Track`, and `startMusic()` plays it while `document.body.dataset.music === 'boss'`.
  - `BaseLayout` gets the prop `music?: 'boss'`.

- [ ] **Step 1: Write the failing tests.** Follow how each file already mocks `AudioContext` and counts created oscillators and buffers.
  - **sound:** `play('slash')` creates one noise buffer source and at least one oscillator. `play('strike')` creates at least one oscillator and one buffer source. `play('win')` creates at least 5 oscillators. `play('lose')` creates at least 4. While muted, none of the four create anything.
  - **music:**
    - `BOSS_TRACK` has 16 lead steps, 8 bass steps and `bpm >= 140`.
    - With `document.body.dataset.music = 'boss'` and music on, after advancing the scheduler (fake timers, as the existing tests do), the first lead note frequency is `BOSS_TRACK.lead[0]`.
    - After a full `16 * LOOPS_PER_TRACK` steps, the stored `bq-music-track` index has **not** changed.

- [ ] **Step 2: Run the tests and confirm they fail.**

Run: `npx vitest run tests/unit/sound.test.ts tests/unit/music.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement the sounds.** In `sound.ts`'s `switch`:

```ts
      case 'slash':
        noise(a, 0, 0.08);
        tone(a, 'square', 1400, 300, 0, 0.18);
        break;
      case 'strike':
        tone(a, 'square', 110, 55, 0, 0.22);
        noise(a, 0, 0.12);
        break;
      case 'win':
        [523, 659, 784, 1047, 1319].forEach((f, i) => tone(a, 'square', f, f, 0.2 + i * 0.1, 0.1));
        tone(a, 'square', 1047, 1047, 0.75, 0.55);
        tone(a, 'triangle', 523, 523, 0.75, 0.6);
        break;
      case 'lose':
        [392, 349, 311, 262].forEach((f, i) => tone(a, 'square', f, f, 0.1 + i * 0.16, 0.16));
        tone(a, 'triangle', 131, 98, 0.75, 0.45);
        break;
```

Extend `SoundName` to match.

- [ ] **Step 4: Implement the boss music.** In `music.ts`, add:

```ts
/** Original driving minor loop for boss fights. Not part of the rotation. */
export const BOSS_TRACK: Track = { name: 'Boss', bpm: 150, wave: 'square', lead: [220, 0, 262, 220, 0, 330, 311, 0, 220, 0, 262, 294, 330, 0, 311, 262], bass: [55, 55, 55, 55, 65, 65, 58, 58] };
const bossPage = () => typeof document !== 'undefined' && document.body?.dataset.music === 'boss';
```

In `startMusic`'s scheduler:
- use `const t = bossPage() ? BOSS_TRACK : TRACKS[track];`;
- guard the rotation advance with `if (!bossPage() && step >= 16 * LOOPS_PER_TRACK) { … }`;
- on a boss page, wrap `step` with `if (step >= 16) step = 0;`.

In `BaseLayout.astro`:
- add `music?: 'boss'` to `Props`;
- render `<body data-music={music}>` (Astro omits the attribute when it is `undefined`).

In `QuizLayout.astro`, pass `music="boss"`.

- [ ] **Step 5: Run the tests and confirm they pass.** Run them with the check:

```bash
npx vitest run tests/unit/sound.test.ts tests/unit/music.test.ts && npm run check
```

Expected: PASS, and 0/0/0.

- [ ] **Step 6: Commit.**

```bash
git add src/lib/sound.ts src/lib/music.ts src/layouts tests/unit/sound.test.ts tests/unit/music.test.ts
git commit -m "feat: slash, strike, win and lose sounds, and a boss music track on boss pages"
```

---

### Task 5: The battle screen

**Files:**
- Rewrite: `src/components/BossFight.tsx`, `src/components/BossFight.css`
- Modify:
  - `src/layouts/QuizLayout.astro`;
  - `src/components/RunDialog.tsx` (stars text only, if needed);
  - `src/lib/run.ts`: delete `answer`, `reveal`, `next`, `runStars`, `startRun`, `RunState`, the old `Phase` and the typed `BankQuestion`; keep `RUN_SIZE`, `HEARTS`, `NEW_PER_RETAKE`, `shuffle` and `drawRun`;
  - `src/lib/questions.ts`: delete `toLegacy`;
  - `src/lib/answers.ts`: delete the file if nothing imports it any more, along with its test;
  - `src/lib/sound.ts`: drop `'clear'` and `'gameover'` if they are unused.
- Test: `tests/unit/run.test.ts` (drop the deleted functions' tests and keep `drawRun`'s), `tests/e2e/site.spec.ts` (rewrite the quiz helpers and tests)

**Interfaces:**
- Consumes:
  - Task 2: `startBattle`, `choose`, `useFifty`, `useSwap`, `endSwap`, `useHeal`, `advance`, `battleStars`, `current`, `getItems`, `spendItem`, `subscribeItems`, `markCleared`, `getCleared`, `Question`;
  - Task 3: `heroSvg`, `bossSvg`, `BOSS_INFO`;
  - Task 4: `play('slash'|'strike'|'win'|'lose')`.
- `QuizLayout.astro` computes the following on the server and passes them:
  - `heroSvg={heroSvg(128)}`;
  - `bossSvg={bossSvg(d.track, 192)}`;
  - `bossBlinkSvg={bossSvg(d.track, 192, { blink: true })}`;
  - `boss={BOSS_INFO[d.track]}`;
  - `world={d.track}`;
  - `bank={bank}`, which is already `Question[]` since Task 2.

**What to build.** The markup is a contract; the e2e tests rely on these hooks:

```
<div class="battle on-console" data-testid="boss" data-world={world}>
  <div class="arena" aria-hidden="true">
    <div class="fighter fighter--boss [is-attacking|is-hurt|is-defeated]">
      <div class="sprite" innerHTML=bossSvg/> <div class="sprite sprite--blink" innerHTML=bossBlinkSvg/>
    </div>
    <div class="slash-fx [is-on]"></div>
    <div class="fighter fighter--hero [is-attacking|is-hurt|is-defeated]"> <div class="sprite" innerHTML=heroSvg/> </div>
  </div>
  <div class="battle-hud pixel">
    <span class="boss-name">{BOSS NAME}</span>
    <span class="boss-hp" data-hp={5 - right} aria-hidden="true">5 segments, .is-empty for lost</span>
    <span class="boss-hearts" aria-hidden="true">♥♥♡ (keep the existing heart jolt classes)</span>
    <span>Q n/5</span> <span>+xp XP this run</span>
    sr-only text: "Boss HP 3 of 5, 2 hearts left, question 2 of 5"
  </div>
  <p class="sr-only" aria-live="polite">{say}</p>
  <div class="dialog-box">
    <p class="boss-says"><b>{BOSS NAME}:</b> {taunt on Q1 before any answer, else the prompt}. Q1 shows the taunt line and then the prompt in the same box.</p>
    <div class="options" role="group" aria-label="Answers">
      4 × <button type="button" class="option [is-right|is-wrong|is-removed]" data-slot={0..3} aria-disabled={removed}>
            <span class="key">A</span> {text}</button>
    </div>
    {revealed && <p class="explain" data-testid="explain">{explain}</p>}
    {revealed && <button class="btn next-btn">▶ NEXT</button>}
    <div class="items" role="group" aria-label="Items">
      <button class="item" data-item="fifty">50/50 ×n</button> <button data-item="swap">SWAP ×n</button> <button data-item="heal">HEAL ×n</button>
    </div>
  </div>
  <RunDialog …existing props… />  (LEVEL CLEAR / GAME OVER, best stars, RETAKE)
</div>
```

**Behaviour:**
- **Start:** `startBattle(bank)` runs on the client in an effect, so the server renders "LOADING THE BOSS…" as today. `lastIds` drives retakes exactly as today.
- **Choosing an option:**
  1. `choose(battle, order[slot], getSolved(room).includes(id))`.
  2. On `'right'`:
     - `markSolved`;
     - `play('slash')`;
     - add `is-attacking` to the hero for 450 ms, then `is-on` to `.slash-fx` and `is-hurt` to the boss for 400 ms;
     - show the ribbon `CORRECT!` or `CORRECT! +100 XP`;
     - after 900 ms total, call `advance`.
  3. On `'wrong'`:
     - `play('strike')`;
     - add `is-attacking` to the boss and `is-hurt` to the hero;
     - mark the chosen option `is-wrong` and the correct one `is-right`;
     - show `.explain` and `▶ NEXT`, and focus NEXT.
  4. Ignored outcomes do nothing.
- **Keyboard:** while focus is inside `.dialog-box`, the keys `1`–`4` and `a`–`d` press the slot with that number or letter. Only `keydown` with no modifiers counts.
- **Items:** an item button's count comes from `getItems()`, kept live with `subscribeItems`.
  - On click, apply the matching `use*`. Only if the returned state `!==` the old one, call `spendItem(kind)` and announce it.
  - Otherwise announce the reason:
    - "One item per question" if `itemUsed`;
    - "No Heal left" if the count is 0. When the count is 0, never call `use*`;
    - "Hearts are full" for Heal at 3 hearts;
    - "No questions left to swap" when the pool is empty;
    - "Not now" outside `asking`.
  - Buttons are never `disabled`; they announce instead.
- **50/50:** the removed options get `is-removed` and `aria-disabled="true"`.
- **Swap:** during `'swapping'`, the dialog box shows `Skipped: <old prompt> — answer: <old correct option>` for 1500 ms (0 under reduced motion). Then it calls `endSwap` and focuses the first non-removed option.
- **Heal:** a heart refills, with a small green flash on the hearts.
- **End of the fight:**
  - **`clear`:**
    1. The boss gets `is-defeated` for 900 ms.
    2. `play('win')`.
    3. `recordRun(room, battleStars(b), getProgress())` and `markCleared(room)`.
    4. Open LEVEL CLEAR with the stars.
  - **`over`:** the hero gets `is-defeated`, then `play('lose')`, then GAME OVER with "The answer was: …" (keep `lostAnswer`).
- **Reduced motion:** skip all timers except the explain and NEXT flow, so the right-answer path calls `advance` immediately, as today. The defeat goes straight to the dialog, and the Swap flash is 0 ms.
- **Idle:**
  - The boss and hero wrappers get CSS idle animations.
  - Blinking is a JS timer that toggles `.is-blinking` on `.fighter--boss` for 130 ms every 2600–4000 ms, picked at random. `.sprite--blink` is `opacity: 0` and becomes `1` under `.is-blinking`.
  - Under reduced motion there is no blink timer.
  - Clear every timer on unmount and on retake.
- **Focus:** the existing rules carry over. Focus moves only after the player has interacted: to the first non-removed option on a new question, and to NEXT after a wrong answer.
- **Announcements** go in the live region `say`:
  - `Correct. You slashed the ${name}. ${hp} HP left.`
  - `Wrong. The ${name} hit you. ${hearts} left. The answer was ${text}.`
  - `Used 50/50: two wrong answers removed.`
  - `Swapped. The skipped answer was ${text}.`
  - `Healed. ${hearts} left.`
  - `Game over. The answer was ${text}.`

**CSS (`BossFight.css`):**
- **The arena:**
  - `aspect-ratio: 16 / 9`, becoming `4 / 3` at `max-width: 600px`;
  - `position: relative; overflow: hidden; border: 4px solid var(--shadow)`;
  - the background is a solid world-tone ground plus a horizon strip, with no gradients. Use `[data-world=…]` selectors with the palette colours from `WORLD_PALETTES` (dark, mid);
  - the boss sits at `right: 6%; top: 6%; width: 34%`, and the hero at `left: 8%; bottom: 6%; width: 24%`;
  - `.sprite svg { width: 100%; height: auto; image-rendering: pixelated; }`.
- **Keyframes,** all with `steps()`:
  - `idle-bob`: translateY −4 px, 1.4 s `steps(2)` infinite, on `.fighter--boss`;
  - `idle-breathe`: −2 px, 1.6 s `steps(2)` infinite, on `.fighter--hero`;
  - `hero-attack`: translate 150 % / −60 % and back, 450 ms `steps(6)`;
  - `boss-attack`: translate −150 % / 60 % and back, 450 ms `steps(6)`;
  - `hurt`: 3 opacity blinks plus a ±4 px shake, 400 ms `steps(6)`;
  - `slash`: a white 6 px bar, rotated −30 deg, `scaleX` 0 → 1 then fading out, 300 ms `steps(4)`;
  - `boss-defeat`: shake, then `clip-path: inset(0 0 100% 0)` with translateY 10 %, 900 ms `steps(6)` forwards;
  - `hero-defeat`: rotate 90 deg with translateY 20 %, 500 ms `steps(3)` forwards.
- **Options:** a 2×2 grid that becomes 1 column at ≤600 px. `.option.is-right` gets a green border and background tone, `.is-wrong` red, and `.is-removed` `opacity: .35` with `text-decoration: line-through`.
- **No** blur, gradients, rounded corners, or `infinite` other than the two idle animations.
- **Reduced motion:** the global kill switch stops the animations. Also add `@media (prefers-reduced-motion: reduce) { .fighter { animation: none !important; } }`.

**Content cleanup:**
- The chapter page's `boss-note` and the quiz header's meta line still say "5 questions · 3 hearts · +100 XP each". Keep them.
- Remove any copy that mentions typing an answer, a hint, or Reveal.

- [ ] **Step 1: Rewrite the e2e helpers.** In `tests/e2e/site.spec.ts`:

```ts
type BankQ = { id: string; prompt: string; options?: string[]; correct?: number; answer?: string | string[] };
// Works for rewritten banks and, until Task 11, legacy banks converted by toQuestion (right answer = first answer).
const rightText = (q: BankQ) => (q.options ? q.options[q.correct!] : Array.isArray(q.answer) ? q.answer[0] : q.answer!);
async function currentPrompt(page: Page) {
  return (await page.locator('.boss-says').innerText()).split(':').slice(1).join(':').trim();
}
async function pick(page: Page, slug: string, right: boolean) {
  const bank = bankOf(slug);
  const prompt = await currentPrompt(page);
  const q = bank.find((x) => prompt.includes(x.prompt))!;
  const want = rightText(q);
  const buttons = page.locator('.option:not(.is-removed)');
  const texts = await buttons.allInnerTexts();
  const i = texts.findIndex((t) => (t.replace(/^[A-D]\s*/, '').trim() === want) === right);
  await buttons.nth(i).click();
}
```

Replace `submitAnswer`, `missQuestion` and `playRun` with `pick`-based versions:
- `playRun(page, slug, misses)` answers `misses` questions wrong first, pressing `▶ NEXT` after each, then the rest right.
- It waits for the next question by polling until the prompt changes, or until the LEVEL CLEAR dialog appears.
- With reduced motion off, it also waits for the 900 ms right-answer delay through `expect.poll`.

Every existing quiz test must keep its intent:
- clear and stars;
- a retake draws new questions;
- game over shows the answer;
- the tamper rule;
- the dialog and its ribbon;
- focus;
- XP;
- Continue after a clear.

- [ ] **Step 2: Write the new failing e2e tests.**

```ts
test.describe('boss battle', () => {
  test('a right answer slashes the boss', async ({ page }) => {
    await page.goto('/rooms/xss/quiz/');
    await expect(page.locator('.option')).toHaveCount(4);
    await pick(page, '07-xss.mdx', true);
    await expect(page.locator('.fighter--hero.is-attacking')).toHaveCount(1);
    await expect(page.locator('.boss-hp')).toHaveAttribute('data-hp', '4');
  });
  test('a wrong answer: the boss strikes, the right option and why are shown, then NEXT', async ({ page }) => {
    await page.goto('/rooms/xss/quiz/');
    await pick(page, '07-xss.mdx', false);
    await expect(page.locator('.fighter--boss.is-attacking')).toHaveCount(1);
    await expect(page.locator('.option.is-right')).toHaveCount(1);
    await expect(page.locator('.option.is-wrong')).toHaveCount(1);
    await expect(page.getByTestId('explain')).toBeVisible();
    await expect(page.getByRole('button', { name: '▶ NEXT' })).toBeFocused();
  });
  test('50/50 strikes out two wrong options; a second item that question is refused', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('bq-items-v1', JSON.stringify({ fifty: 1, swap: 0, heal: 1 })));
    await page.goto('/rooms/xss/quiz/');
    await page.locator('[data-item="fifty"]').click();
    await expect(page.locator('.option.is-removed')).toHaveCount(2);
    await page.locator('[data-item="heal"]').click();
    await expect(page.locator('[aria-live="polite"]').first()).toContainText(/one item per question|hearts are full/i);
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('bq-items-v1')!).fifty)).toBe(0);
  });
  test('Heal after a hit refills a heart, and a win after 3 hits gives 0 stars but clears the level', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('bq-items-v1', JSON.stringify({ fifty: 0, swap: 0, heal: 3 })));
    await page.goto('/rooms/xss/quiz/');
    for (let i = 0; i < 2; i++) {
      await pick(page, '07-xss.mdx', false);
      await page.getByRole('button', { name: '▶ NEXT' }).click();
      await page.locator('[data-item="heal"]').click();
    }
    await pick(page, '07-xss.mdx', false);
    await page.getByRole('button', { name: '▶ NEXT' }).click();
    await page.locator('[data-item="heal"]').click();
    // Answer the last two right. Hits = 3, still alive thanks to Heals.
    for (let i = 0; i < 2; i++) await pick(page, '07-xss.mdx', true);
    await expect(page.getByRole('dialog')).toContainText('LEVEL CLEAR');
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('bq-cleared-v1')!))).toContain('xss');
  });
  test('Swap shows the skipped answer, then a new question', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('bq-items-v1', JSON.stringify({ fifty: 0, swap: 1, heal: 0 })));
    await page.goto('/rooms/xss/quiz/');
    const before = await currentPrompt(page);
    await page.locator('[data-item="swap"]').click();
    await expect(page.locator('.dialog-box')).toContainText('Skipped');
    await expect.poll(() => currentPrompt(page)).not.toBe(before);
  });
  test('keys 1-4 answer from the keyboard', async ({ page }) => {
    await page.goto('/rooms/xss/quiz/');
    await page.locator('.option').first().focus();
    await page.keyboard.press('2');
    await expect(page.locator('.option.is-right, .fighter--hero.is-attacking')).not.toHaveCount(0);
  });
});
test.describe('boss battle, reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });
  test('answers apply at once with no attack animation', async ({ page }) => {
    await page.goto('/rooms/xss/quiz/');
    await pick(page, '07-xss.mdx', true);
    expect(await page.locator('.is-attacking').count()).toBe(0);
    await expect(page.locator('.battle-hud')).toContainText('Q 2/5');
  });
});
```

In the 3-hits test, the hearts go 3, then 2 → Heal → 3, then 2 → Heal → 3, then 2 → Heal → 3. That is hits 3 with every heal used. It needs a fight of at least 5 questions with the last 2 right, which `RUN_SIZE` 5 gives. Adjust the loop if the ordering of NEXT or Heal needs it, but keep `hits === 3` and a clear.

- [ ] **Step 3: Run the tests and confirm they fail.**

Run: `npx playwright test -g "boss battle"`
Expected: FAIL, because there is no `.option` yet.

- [ ] **Step 4: Implement** `BossFight.tsx`, `BossFight.css`, the `QuizLayout.astro` props, and the deletions listed under **Files**. Then run `npx vitest run` and `npm run check`.

- [ ] **Step 5: Run the full suite and confirm it passes.**

Run: `npx playwright test`
Expected: all pass, with the quiz tests rewritten and not dropped. Report the count.

- [ ] **Step 6: Look at the screen.** Take screenshots into `<scratchpad>/bb5/`:
  - `/rooms/xss/quiz/` at 1280×800, both idle and mid-slash (about 200 ms after a right answer);
  - the same page at 375×812;
  - mid-strike after a wrong answer;
  - the LEVEL CLEAR dialog;
  - `/rooms/basics/quiz/` (the Frost Golem) and `/rooms/reports/quiz/` (the Recon Eye).

  Read them and describe honestly. Fix anything ugly, such as overlaps, a boss covering the HUD, or tiny text.

- [ ] **Step 7: Commit.**

```bash
git add src tests
git commit -m "feat: the boss battle — animated hunter vs world boss, 4-option attacks, items, sounds"
```

---

### Tasks 6–10: Rewrite the question banks (one task per world)

The writing rules are the same for every one of these tasks. They are repeated in each task brief, so the implementer doesn't need the others.

**Files per task:**

| Task | World | Banks |
|---|---|---|
| 6 | basics + method | `00-basics.json`, `19-reports.json` |
| 7 | client-side | `02-open-redirect.json`, `03-hpp.json`, `04-csrf.json`, `05-html-injection.json` |
| 8 | injection | `06-crlf.json`, `07-xss.json`, `08-template-injection.json`, `09-sqli.json` |
| 9 | server-side | `10-ssrf.json`, `11-xxe.json`, `12-rce.json`, `13-memory.json`, `14-subdomain-takeover.json` |
| 10 | logic | `15-race-conditions.json`, `16-idor.json`, `17-oauth.json`, `18-app-logic.json` |

The quiz files sit in `src/content/quizzes/`. Each task also reads the matching rooms in `src/content/rooms/*.mdx`.

**Format:** exactly 10 per bank:

```json
{ "id": "xss-js-string-breakout", "prompt": "A search page puts your query inside <script>var q = \"…\";</script> with only < and > encoded. Which input runs your code?", "options": ["\";alert(1);//", "<script>alert(1)</script>", "javascript:alert(1)", "' onerror=alert(1)"], "correct": 0, "explain": "You're already inside a JavaScript string, so closing the quote and the statement is enough. Tags are encoded, and javascript: only works in a URL." }
```

**Writing rules:**
1. **Difficulty:** medium to hard. At least 7 of the 10 are scenario or "what happens / which works / which is the real bug" questions; at most 3 are definitions.
2. **One answer:** exactly one option is correct, and an expert would agree it's unambiguous. The other three are plausible: common misconceptions, near-miss payloads, the right idea in the wrong context, or a real defence that doesn't apply here.
3. **No giveaways:**
   - no "all of the above" or "none of the above";
   - the options are similar in length and style. The correct option must not be the longest in more than 4 of the 10 questions;
   - no option repeats the prompt's wording to hint at itself.
4. **Grounded:** every fact must come from the chapter's room MDX, the book's chapter, or the room's `sources`. No invented CVEs, companies or numbers.
5. **`explain`:** one or two plain sentences (200 characters or fewer) saying why the right answer is right. Mention why the most tempting wrong answer fails when space allows.
6. **Mixed positions:** spread `correct` across 0–3, with no position used more than 4 times in a bank (the runtime shuffles anyway, but the file should look honest).
7. **Ids:** kebab-case, unique in the bank, prefixed with the room slug. New ids are fine, since old XP is kept.
8. **Plain words:** short sentences, and code in prompts kept to one line.

**Steps (each task):**
- [ ] **Step 1:** Read each room's MDX in full, then write the bank following the rules above.
- [ ] **Step 2:** Self-check each question against the rules: count the correct positions and the "longest option" rate, and grep for "all of the above".
- [ ] **Step 3:** Run:

```bash
npx vitest run tests/unit/rooms-content.test.ts && npm run check
```

Expected: PASS, and 0/0/0. Then run `npx playwright test -g "boss battle"`; expected PASS, since the helpers read the new shape.

- [ ] **Step 4:** Commit:

```bash
git add src/content/quizzes
git commit -m "content: rewrite <world> boss questions as medium-hard multiple choice"
```

The reviewer for these tasks checks correctness and the rules question by question. Use Opus.

---

### Task 11: Drop the legacy question shape

**Files:** `src/content.config.ts`, `src/lib/questions.ts`, `src/lib/rooms.ts`, `tests/unit/questions.test.ts`, `tests/unit/rooms-content.test.ts`, `tests/e2e/site.spec.ts` (the `rightText` fallback)

- [ ] **Step 1:** In `rooms-content.test.ts`, make every question require the new shape. Add these quality checks:
  - 4 unique options;
  - `correct` in 0..3;
  - `explain` of 200 characters or fewer;
  - no option matching `/all of the above|none of the above/i`;
  - per bank, no `correct` position used more than 4 times.

  Run it. Expected: PASS only if Tasks 6–10 are all done. If any bank is still legacy, stop and report BLOCKED.
- [ ] **Step 2:** Remove `legacyQ` from the schema, delete `LegacyQuestion` and `toQuestion` and their tests, make `getBanks` return `q.data.questions` directly, and simplify `rightText` to `q.options[q.correct]`.
- [ ] **Step 3:** Run the checks:

```bash
npm run check && npx vitest run && npx playwright test
```

Expected: all pass.
- [ ] **Step 4:** Commit:

```bash
git commit -am "refactor: every bank is multiple choice now; drop the legacy question shape"
```

---

### Task 12: Bug variants, drops, the inventory chip and the lesson bonus

**Files:**
- Modify: `src/lib/bug.ts`, `src/components/Bug.astro`, `src/layouts/BaseLayout.astro` (header chip), `src/layouts/RoomLayout.astro` (lesson bonus)
- Create: `src/components/Items.tsx` (header chip island), `src/lib/toast.ts` (a tiny pixel toast plus an announcement)
- Test: `tests/unit/bug.test.ts` (extend), `tests/e2e/site.spec.ts`

**Interfaces:**
- Consumes: Task 2's `addItem`, `getItems`, `subscribeItems`, `claimLessonBonus`, `ITEM_KINDS` and `ItemKind`.
- Produces:
```ts
// bug.ts
export type BugKind = 'green' | 'blue' | 'gold';
export const BUG_KINDS: Record<BugKind, { color: string; weight: number; drop: ItemKind }>;
// { green: { color: '#38b764', weight: 0.45, drop: 'fifty' }, blue: { color: '#41a6f6', weight: 0.40, drop: 'swap' }, gold: { color: '#ffcd75', weight: 0.15, drop: 'heal' } }
export function pickKind(rand: () => number): BugKind;            // cumulative weights
export function pathFor(kind: BugKind, w: number, h: number, rand: () => number): { x: number; y: number }[]; // waypoints inside [16, w-48] × [16, h-48]
export function startBug(host: HTMLElement, win?: Window & typeof globalThis, rand?: () => number, opts?: { first?: [number, number]; kind?: BugKind }): () => void;
// toast.ts
export function toast(text: string, at?: { x: number; y: number }): void; // pixel label for 1.2 s, plus a polite announcement
```

**Behaviour:**
- **The host** becomes a full-viewport fixed layer: `inset: 0; pointer-events: none; overflow: hidden`. The bug `<button>` keeps `pointer-events: auto`. The bug is no longer clipped to a bottom strip.
- **Paths** are generated in JS from the viewport size and played with `el.animate(keyframes, { duration, easing: 'steps(N)' })`, where `N` is the number of segments times 8:
  - **green:** 6 points zig-zagging diagonally from one side to the other, 14 s;
  - **blue:** 16 points on a circle of radius `min(w, h) * 0.3` around a random centre, a full loop, then off-screen, 16 s;
  - **gold:** 6 random points, then off-screen, 9 s.
  - The `finished` promise of that animation (not `animationend`) triggers `leave()`.
- **The gold bug** gets a 2-frame sparkle: an `infinite` `steps(1)` opacity toggle on two pixel stars around it. This is allowed and stops under reduced motion. Because the whole bug is skipped under reduced motion, as today, it never shows then anyway.
- **Squashing** keeps the old squash. It then calls `addItem(BUG_KINDS[kind].drop)`:
  - on `'added'`: `toast('+1 HEAL', at)`;
  - on `'full'`: `toast('HEAL FULL', at)`.
  - The labels are `50/50`, `SWAP` and `HEAL`.
- **Test hook:** `Bug.astro` reads `new URLSearchParams(location.search).get('bug')` only when `import.meta.env.DEV || import.meta.env.MODE === 'test'`. If it's a valid `BugKind`, it calls `startBug(host, window, Math.random, { first: [300, 300], kind })`. Production builds ignore it. Check the Playwright config: if e2e runs against a production preview build, also accept the hook when `document.documentElement.dataset.e2e === '1'`, set by an `addInitScript` in the test, and confirm that a plain production visit never sets it.
- **The inventory chip:** `Items.tsx` is shown in the header next to the sound and music toggles, as `<p class="items-chip pixel" aria-label="Items: 1 50/50, 0 Swap, 2 Heal">`, with three tiny SVG icons and counts. It updates live through `subscribeItems`.
- **The lesson bonus:** in `RoomLayout.astro`, a module script runs an `IntersectionObserver` on `.boss-call` with `threshold: 0.6`. On the first intersection it calls `claimLessonBonus(room.id)`:
  - a non-null result with a kind gives `toast('Lesson complete: +1 SWAP')`;
  - a non-null result with `kind: null` gives `toast('Lesson complete. Items full')`;
  - a `null` result shows nothing.

  The script then disconnects the observer.

- [ ] **Step 1: Write the failing unit tests** in `tests/unit/bug.test.ts`:

```ts
import { BUG_KINDS, pathFor, pickKind } from '../../src/lib/bug';
it('picks kinds by weight', () => {
  expect(pickKind(() => 0)).toBe('green');
  expect(pickKind(() => 0.5)).toBe('blue');
  expect(pickKind(() => 0.9)).toBe('gold');
  expect(Object.values(BUG_KINDS).reduce((s, k) => s + k.weight, 0)).toBeCloseTo(1);
});
it('keeps every waypoint except the exit inside the viewport', () => {
  for (const kind of ['green', 'blue', 'gold'] as const) {
    const pts = pathFor(kind, 1280, 800, () => 0.37);
    for (const p of pts.slice(0, -1)) {
      expect(p.x).toBeGreaterThanOrEqual(16);
      expect(p.x).toBeLessThanOrEqual(1280 - 48);
      expect(p.y).toBeGreaterThanOrEqual(16);
      expect(p.y).toBeLessThanOrEqual(800 - 48);
    }
  }
});
```

Keep the existing startBug tests. If they are tied to the old crawl `animationend`, adapt them to use `animate()`. jsdom has no `Element.animate`, so stub it in the test to return `{ finished: Promise.resolve(), cancel() {} }`, and assert that `leave` happens after `finished` resolves.

- [ ] **Step 2: Write the failing e2e tests.**

```ts
test('squashing a gold bug grants a Heal with a toast', async ({ page }) => {
  await page.goto('/?bug=gold');
  const bug = page.locator('.wander-bug');
  await expect(bug).toBeVisible({ timeout: 5000 });
  await bug.click({ force: true });
  await expect(page.locator('.toast')).toContainText('+1 HEAL');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('bq-items-v1')!).heal)).toBe(1);
  await expect(page.locator('.items-chip')).toHaveAttribute('aria-label', 'Items: 0 50/50, 0 Swap, 1 Heal');
});
test('a full Heal stack says HEAL FULL', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('bq-items-v1', JSON.stringify({ fifty: 0, swap: 0, heal: 3 })));
  await page.goto('/?bug=gold');
  await page.locator('.wander-bug').click({ force: true, timeout: 5000 });
  await expect(page.locator('.toast')).toContainText('HEAL FULL');
});
test('reaching the boss call grants the lesson bonus once', async ({ page }) => {
  await page.goto('/rooms/xss/');
  await page.locator('.boss-call').scrollIntoViewIfNeeded();
  await expect(page.locator('.toast')).toContainText('Lesson complete');
  await page.reload();
  await page.locator('.boss-call').scrollIntoViewIfNeeded();
  await page.waitForTimeout(500);
  expect(await page.locator('.toast').count()).toBe(0);
});
test('no bugs on boss pages', async ({ page }) => {
  await page.goto('/rooms/xss/quiz/?bug=gold');
  await page.waitForTimeout(800);
  expect(await page.locator('.wander-bug').count()).toBe(0);
});
```

The chip's `aria-label` format is exactly `Items: ${fifty} 50/50, ${swap} Swap, ${heal} Heal`. The `waitForTimeout(500)` in the lesson-bonus test is a bounded wait for a negative; keep it short and paired with the one-shot `count()`.

- [ ] **Step 3: Run the tests and confirm they fail.**

```bash
npx vitest run tests/unit/bug.test.ts && npx playwright test -g "bug|lesson bonus"
```

Expected: FAIL.
- [ ] **Step 4: Implement** everything described under Behaviour.
- [ ] **Step 5: Run everything and confirm it passes.**

```bash
npm run check && npx vitest run && npx playwright test
```

Expected: all pass. Report the counts.
- [ ] **Step 6: Take screenshots** into `<scratchpad>/bb12/`: each bug kind mid-path on the map, a toast, and the header chip at 375 px and 1280 px. Describe them honestly.
- [ ] **Step 7: Commit.**

```bash
git add src tests
git commit -m "feat: coloured bugs drop items, a header inventory, and a one-time lesson bonus"
```

---

### Task 13: Final verification and docs

**Files:** `README.md` (the question format and items), the spec (add a §11 "As built"), `.superpowers/sdd/progress.md` (the ledger, git-ignored)

- [ ] **Step 1:** Run `npm run check`, `npx vitest run` and `npx playwright test`, and record the counts.
- [ ] **Step 2:** Run Lighthouse (`CHROME_PATH` set to Playwright's Chromium) on `/`, `/rooms/xss/`, `/rooms/xss/quiz/` and `/rooms/reports/quiz/`. All four categories must score 100. Fix any regression.
- [ ] **Step 3:** Run axe 4.10.3 on the map, a chapter page, and a quiz page both mid-fight and with the LEVEL CLEAR dialog open. Expected: 0 violations.
- [ ] **Step 4:** Update the README's "Question banks" section to describe the new format and rules, and add a short "Items" section. Add "As built" notes to the spec, covering any deviations made during tasks.
- [ ] **Step 5:** Commit:

```bash
git commit -am "docs: boss battles as built"
```
