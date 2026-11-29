# Bug Quest: Galaxy Map, Music, One-Try Answers and Motion Polish — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make wrong answers one-try and keep the lost question on screen at GAME OVER. Add squash / bounce / spin motion, a sticky footer, a pixel wipe to the map, a rotating chiptune soundtrack with a ♪ switch, and a planet "galaxy" map that zooms into each world.

**Architecture:**
- **Pure modules:** the run engine (`run.ts`), `music.ts` (a Web Audio sequencer plus storage) and `planet.ts` (a seeded pixel-planet run-length builder).
- **UI:** CSS-first motion. The galaxy map is server-rendered Astro, using hash (`:target`) navigation with a tiny focus script, so it works without JS and Back/Forward works.
- **Islands:** the existing ones (`BossFight`, `RunDialog`, `RunSummary`, `Stars`) get small changes.

**Tech Stack:** Astro 7.4, React 19, TypeScript 6, Vitest 5 (jsdom), Playwright 1.65. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-11-30-bug-quest-galaxy-music-polish-design.md`

## Execution notes (from the user)
- **Models:** sonnet and haiku implement; Opus 5.5 reviews every task and does the final review. Implementers never use opus.

  | Task | Model | Why |
  |---|---|---|
  | 1 | sonnet | run rule change, BossFight, e2e rewrites |
  | 2 | sonnet | motion across dialog / summary / buttons |
  | 3 | haiku | small CSS + one wipe rule, with given code |
  | 4 | sonnet | Web Audio sequencer, header fit |
  | 5 | sonnet | galaxy map, planets, many test edits |
  | 6 | haiku | verification only |

- **Rules for every task:**
  - Local commits only, never push.
  - Use the configured git identity, never `--author`.
  - No `Co-Authored-By` trailer and no AI attribution.
  - Never kill a process you didn't start.
- **Port check before Playwright:** `powershell -NoProfile -Command "Get-NetTCPConnection -LocalPort 4321 -State Listen -ErrorAction SilentlyContinue"` must print nothing. Playwright builds and serves the site itself.
- **Editing:**
  - Use the Edit/Write tools, not sed. Room MDX files are CRLF.
  - Afterwards `grep -rn "â€\|Ã" src tests` must print nothing.
- **Playwright:** in Playwright 1.65, `timeout: 0` means "no deadline". For a strict one-shot negative check use `expect(await locator.count()).toBe(0)`.

## Global Constraints
- **Saved data:** `bhr-progress-v1`, `bq-best-v1` and `bq-sound` formats are unchanged. New keys: `bq-music` (`'on'` | `'off'`, missing means off) and sessionStorage `bq-music-track` (an integer string).
- **Tamper rule:** `answer()`, `reveal()` and `next()` change nothing outside their allowed phase. The UI never trusts `disabled`.
- **Reduced motion:** no squash, heart jolt, bounce, star spin, arrow spin, world zoom, ribbon, wipe or sparkle. The CSS kill switch stays; JS paths check `matchMedia` themselves. Music is not affected by reduced motion.
- **CSS rules:**
  - No CSS animation uses `infinite`.
  - No `blur()`, gradients, `backdrop-filter` or `border-radius` above 0.
  - The star `text-shadow` glow is the only glow.
  - Press Start 2P only for headings, labels and buttons at ≥0.625rem.
- **Header:** at 375px the wordmark, XP and all three switches sit on one row, and no two header boxes overlap. At 320px no two header boxes overlap.
- **Quality bar:** Lighthouse accessibility 100 (day) and axe-core 0 violations in both themes on `/`, `/#world-injection`, `/rooms/xss/` and `/rooms/xss/quiz/`, including with the GAME OVER dialog open.

---

### Task 1: One-try answers, GAME OVER keeps the question, lost-heart jolt

**Files:**
- Modify: `src/lib/run.ts`, `src/components/BossFight.tsx`, `src/components/BossFight.css`, `tests/unit/run.test.ts`, `tests/e2e/site.spec.ts`.

- [ ] **Step 1: Write the failing run tests**

In `tests/unit/run.test.ts`, replace the tests `'takes a heart for a wrong answer and keeps the same question'` and `'ends the run on the third miss'` with:

```ts
  it('takes a heart for a wrong answer and reveals it (one try per question)', () => {
    const s = startRun(bank);
    const { state, outcome } = answer(s, 'nope', false);
    expect(outcome).toBe('wrong');
    expect(state).toMatchObject({ phase: 'revealed', index: 0, hearts: 2, right: 0 });
    expect(answer(state, (s.questions[0].answer as string[])[0], false).outcome).toBe('ignored');
  });

  it('ends the run on the third miss, one question each', () => {
    let s = startRun(bank);
    s = next(answer(s, 'x', false).state);
    s = next(answer(s, 'x', false).state);
    s = answer(s, 'x', false).state;
    expect(s).toMatchObject({ phase: 'over', hearts: 0, index: 2 });
    expect(runStars(s)).toBe(0);
  });
```

Also update every other test that relied on retrying after a wrong answer:
- **The tamper test:** build `over` with `next()` between misses, as above.
- **"ends the run when a reveal spends the last heart":** reach 1 heart with `next(answer(…'x'…).state)` twice, then `reveal`.

Run `npx vitest run tests/unit/run.test.ts`. Expected: the new tests FAIL.

- [ ] **Step 2: Change `answer()` in `src/lib/run.ts`**

Replace the wrong-answer branch with:

```ts
  // One try per question: a wrong answer costs a heart and shows the answer, like Reveal.
  const hearts = s.hearts - 1;
  return { state: { ...s, hearts, phase: hearts === 0 ? 'over' : 'revealed' }, outcome: 'wrong' };
```

Update the comment on `reveal()` to mention it matches a wrong answer.

Run the run tests. Expected: PASS.

- [ ] **Step 3: BossFight**

**Remove the retry state.** Delete the `wrongTries` state, its setters (including those in `resetBox` and the question effect), the "✗ Not quite — try again." block and the `is-wrong` form-class logic. The form class is simply `is-${run.phase}`.

**Track the last miss.** Add `const [missed, setMissed] = useState(false);`. It is true when the current question ended by a wrong answer rather than a Reveal. Reset it in `resetBox()`.

**The wrong-answer branch in `submit`:**

```ts
    if (outcome === 'wrong') {
      setRun(state);
      setMissed(true);
      play('wrong');
      setSay(
        state.phase === 'over'
          ? `Game over. The answer was ${shownAnswer}.`
          : `Wrong. The answer is ${shownAnswer}. ${hearts(state.hearts)} left.`,
      );
      return;
    }
```

Here `shownAnswer` is the current question's `answer[0]`: compute it from `run.questions[run.index]` inside `submit`, not from the render-time variable, if they differ.

**Feedback block.** Render the form while `run.phase !== 'clear'`; when the run is over the form stays visible:

```tsx
            {(run.phase === 'revealed' || run.phase === 'over') && (
              <p className={`question-feedback${missed ? ' bad' : ''}`}>
                {missed && <>✗ Not quite. </>}Answer: <code>{shownAnswer}</code>
              </p>
            )}
```

The tools (Hint, Reveal) still show only while `asking`. ▶ NEXT shows only while `revealed`. `giveUp()` sets `setMissed(false)`.

**GAME OVER keeps the question.** `ended` stays `clear || over` for the dialog. In the over phase the input stays disabled, showing what was typed.

**Hearts render one span each:**

```tsx
        <span className="boss-hearts" aria-hidden="true">
          {Array.from({ length: HEARTS }, (_, i) => (
            <span
              key={i}
              className={i < run.hearts ? 'heart' : `heart is-lost${i === run.hearts && losing ? ' is-losing' : ''}`}
            >
              {i < run.hearts ? '♥' : '♡'}
            </span>
          ))}
        </span>
```

**Animating the heart that was just lost.** Add `const [losing, setLosing] = useState(false);` and `const shownHearts = useRef(HEARTS);`, plus an effect on `[run?.hearts]`:

```ts
  useEffect(() => {
    if (!run) return;
    if (run.hearts < shownHearts.current && !reduce.current) setLosing(true);
    shownHearts.current = run.hearts;
  }, [run?.hearts]); // eslint-disable-line react-hooks/exhaustive-deps
```

Clear `losing` on `animationend` of the `.is-losing` span (`onAnimationEnd={() => setLosing(false)}` on that span), and reset `shownHearts.current = HEARTS` in `retake()`.

**`BossFight.css`:**
- replace `.boss-heart-lost` with `.heart.is-lost { color: var(--muted); }`;
- add `.heart { display: inline-block; }`;
- add:

```css
.heart.is-losing { animation: heart-lose 520ms ease-out both; }
@keyframes heart-lose {
  0% { transform: scale(1); color: var(--action); }
  20% { transform: scale(1.4) rotate(-12deg); color: var(--action); }
  40% { transform: translateX(-4px) rotate(8deg); }
  60% { transform: translateX(4px); }
  100% { transform: none; color: var(--muted); }
}
.question.is-over { border-left-color: var(--console-bad); }
```

- [ ] **Step 4: e2e**

**`playRun(page, slug, misses)`:** each miss is now `submitAnswer(page, 'definitely-not-it')` followed by clicking `▶ NEXT`. Implement it so that it ALSO handles a miss on any question, not only the first: loop over misses before the right-answer loop.

**Rewrite `'wrong answers cost hearts and lower the stars'`.** It must:
1. submit a wrong answer;
2. expect `2 hearts left`, a visible `Answer:` and `✗ Not quite`, and ▶ NEXT focused;
3. click NEXT, then miss once more and NEXT again;
4. `playRun` the rest;
5. expect 1 star and best `{ 'open-redirect': 1 }`.

**`'three misses end the run…'`:** each miss now needs NEXT between them. Use the helper. After GAME OVER, assert that the form (`[data-testid="boss"] form[data-question]`) is still present, with `Answer:` visible behind the dialog.

**Add:**

```ts
test('a lost heart jolts once, then rests as an empty heart', async ({ page }) => {
  await seed(page, {});
  await page.goto('/rooms/xss/quiz/');
  await currentQuestion(page);
  await submitAnswer(page, 'definitely-not-it');
  await expect(page.locator('.heart.is-losing')).toHaveCount(1);
  await expect(page.locator('.heart.is-losing')).toHaveCount(0);
  await expect(page.locator('.heart.is-lost')).toHaveCount(1);
});
```

In the reduced-motion describe, add one assertion to its boss test: after a wrong answer, `expect(await page.locator('.heart.is-losing').count()).toBe(0)`.

`grep -n "try again" tests/e2e/site.spec.ts` must print nothing.

- [ ] **Step 5: Run and commit**

Run `npx vitest run`, `npm run check`, the port check, then `npx playwright test`. Expected: all pass, with e2e **75** (74 plus the heart test). Report the real number.

```bash
git add -A src tests && git commit -m "feat: one try per question, the lost question stays at game over, hearts jolt when lost"
```

---

### Task 2: Squash, bounce, spin

**Files:**
- Modify: `src/styles/global.css`, `src/components/RunDialog.css`, `src/components/RunSummary.tsx`, `src/components/RunDialog.tsx`, `src/components/BossFight.tsx`, `src/components/BossFight.css`, `src/layouts/BaseLayout.astro` (header-switch press), `tests/e2e/site.spec.ts`.

- [ ] **Step 1: Button squash (`global.css`)**

Change the `:active` rule for `button:active:not(:disabled):not([aria-disabled='true']), .btn:active:not([aria-disabled='true'])` to:

```css
  transform: translateY(4px) scale(1.04, 0.92);
  box-shadow: none;
```

Add `transition: transform 90ms ease-out, box-shadow 90ms ease-out;` to the base `button` rule, so plain buttons glide too. Keep `.link-button:active { transform: none; }` as is. The header switches already inherit from `button`, so check they squash.

- [ ] **Step 2: Pop-up bounce and star spin (`RunDialog.css`)**

Replace the `run-pop` keyframes and their use with:

```css
.run-box { position: relative; animation: run-bounce 700ms cubic-bezier(0.34, 1.56, 0.64, 1) both; }
@keyframes run-bounce {
  0% { opacity: 0; transform: translateY(40px) scale(0.5) rotate(-6deg); }
  60% { opacity: 1; transform: translateY(-6px) scale(1.06) rotate(2deg); }
  80% { transform: translateY(2px) scale(0.98); }
  100% { opacity: 1; transform: none; }
}
```

Replace `run-star` with:

```css
.run-dialog .run-stars .star-on { animation: run-star-spin 700ms cubic-bezier(0.34, 1.56, 0.64, 1) both; }
@keyframes run-star-spin {
  0% { transform: scale(0) rotate(-180deg); }
  70% { transform: scale(1.3) rotate(15deg); }
  100% { transform: scale(1) rotate(0); }
}
```

Keep the existing nth-child delays.

- [ ] **Step 3: The RETAKE arrow (`RunSummary.tsx` + CSS)**

**The button content becomes:** `<span className="retake-arrow" aria-hidden="true">↻</span> RETAKE`. The accessible name must stay exactly "↻ RETAKE"; Playwright's name matching uses the text, and aria-hidden would drop the ↻. So instead put `aria-label="↻ RETAKE"` on the button and keep the span `aria-hidden`. Check `getByRole('button', { name: '↻ RETAKE' })` still matches.

**Clicking turns the arrow once before retaking:**

```tsx
  const [spinning, setSpinning] = useState(false);
  const retake = () => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return p.onRetake();
    setSpinning(true);
    window.setTimeout(p.onRetake, 250);
  };
```

Use `className={…}${spinning ? ' is-spinning' : ''}` on the button and `onClick={retake}`.

**CSS** (in `BossFight.css`, next to the `.run-*` rules):

```css
.retake-arrow { display: inline-block; }
.run-retake:hover .retake-arrow,
.run-retake:focus-visible .retake-arrow,
.run-retake.is-spinning .retake-arrow { animation: spin-once 500ms cubic-bezier(0.34, 1.56, 0.64, 1); }
@keyframes spin-once { to { transform: rotate(-360deg); } }
```

**`RunDialog`'s `retake`** (close, then `summary.onRetake()`) passes its own `onRetake` to `RunSummary`. That `onRetake` must close the dialog AFTER the spin: the summary's 250 ms delay already covers it, so keep RunDialog's retake as close-then-retake.

- [ ] **Step 4: e2e**

Add:

```ts
test('pressing RETAKE spins its arrow before the new run', async ({ page }) => {
  await seed(page, {});
  await page.goto('/rooms/sqli/quiz/');
  await playRun(page, 'sqli', 3);
  const retake = page.getByTestId('run-dialog').getByRole('button', { name: '↻ RETAKE' });
  await retake.click();
  await expect(page.locator('.run-retake.is-spinning .retake-arrow')).toHaveCount(1);
  await expect(page.getByTestId('boss')).toContainText('3 hearts left');
});
```

(`playRun` with 3 misses ends in GAME OVER, so check it stops there, and adapt if needed.)

In the reduced-motion describe, assert that `.run-box`'s `animationName` is `none` (already there) and that clicking RETAKE starts the new run with no `.is-spinning`, using the one-shot count.

Run the suites (expected e2e 76) and commit:

```bash
git add -A src tests && git commit -m "feat: buttons squash, the result pops up with a bounce, stars spin in, RETAKE's arrow turns"
```

---

### Task 3: Sticky footer and a pixel wipe to the map

**Files:**
- Modify: `src/styles/global.css`, `src/lib/wipe.ts`, `tests/unit/wipe.test.ts`, `tests/e2e/site.spec.ts`.

- [ ] **Step 1: Tests first**

In `tests/unit/wipe.test.ts`, add `isWipePath` to the import and:

```ts
  it('also wipes to the map', () => {
    expect(isWipePath('/')).toBe(true);
    expect(isWipePath('/rooms/xss/')).toBe(true);
    expect(isWipePath('/rooms/xss/quiz/')).toBe(false);
  });
```

In e2e, add:

```ts
test('the footer stays at the bottom of a short page', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1400 });
  await page.goto('/rooms/basics/quiz/');
  const box = (await page.locator('.site-footer').boundingBox())!;
  expect(Math.round(box.y + box.height)).toBe(1400);
});
```

In the `pixel transition` describe, add:

```ts
  test('the BUG QUEST wordmark wipes back to the map', async ({ page }) => {
    await watchWipe(page);
    await page.goto('/rooms/xss/');
    await page.locator('.brand').click();
    await page.waitForURL((u) => u.pathname === '/');
    expect(['dissolve', 'stairs', 'diamond']).toContain(await arrivedWith(page));
  });
```

Run them. Expected: FAIL.

- [ ] **Step 2: Implement**

**`global.css`:** in `body`, add `min-height: 100vh; min-height: 100dvh; display: flex; flex-direction: column;`. In `main.wrap`, add `flex: 1 0 auto; width: 100%;`.

**`wipe.ts`:** add

```ts
/** Paths that open with a pixel wipe: chapter rooms and the map. */
export function isWipePath(pathname: string): boolean {
  return isChapterPath(pathname) || pathname === '/';
}
```

Use it instead of `isChapterPath` in `startWipe`'s click handler. Check that `.wrap` centring (`margin: 0 auto`) still works with `width: 100%` plus `max-width` (it does).

Run the suites (expected e2e 78) and commit:

```bash
git add -A src tests && git commit -m "feat: the footer stays at the bottom, and the wordmark wipes back to the map"
```

---

### Task 4: Music

**Files:**
- Create: `src/lib/music.ts`, `tests/unit/music.test.ts`.
- Modify: `src/layouts/BaseLayout.astro`, `src/components/Hud.css`, `tests/e2e/site.spec.ts`.

- [ ] **Step 1: Unit tests first** (`tests/unit/music.test.ts`)

Reuse the `FakeCtx` from `sound.test.ts`: copy the class into this file, and give it `static starts`, an `onstatechange` no-op, and a `suspend()`. Use `vi.resetModules()` and a dynamic import per test. The tests:
- `isMusicOn()` is false by default; `setMusicOn(true)` stores `'on'`; blocked storage falls back to memory.
- `nextTrack(i)` cycles 0→1→2→3→4→0, and `TRACKS.length === 5`; every track has 16 lead steps and 8 bass steps with positive bpm.
- `startMusic()` while off builds no `AudioContext`. While on, with a FakeCtx global, calling `startMusic()` then advancing fake timers 500 ms starts at least one oscillator. `stopMusic()` stops scheduling: there are no more starts after advancing time again.
- With no `AudioContext` global, `startMusic()` doesn't throw.
- `subscribeMusic` is notified on change.

Run them. Expected: FAIL (the module is missing).

- [ ] **Step 2: `src/lib/music.ts`**

```ts
export const MUSIC_KEY = 'bq-music';
export const TRACK_KEY = 'bq-music-track';
/** Loops of each track before the playlist moves on. */
export const LOOPS_PER_TRACK = 8;
const MASTER = 0.08;

export interface Track {
  name: string;
  bpm: number;
  wave: OscillatorType;
  /** 16 eighth-note lead steps in Hz (0 = rest). */
  lead: number[];
  /** 8 quarter-note bass steps in Hz. */
  bass: number[];
  /** Soft held pad every 8 steps (Deep space). */
  pad?: boolean;
}

/** Original chiptune loops written for Bug Quest. */
export const TRACKS: Track[] = [
  { name: 'Starmap', bpm: 84, wave: 'triangle', lead: [523, 659, 784, 659, 587, 698, 880, 698, 523, 659, 784, 1047, 988, 784, 659, 587], bass: [131, 131, 175, 175, 147, 147, 196, 196] },
  { name: 'Adventure', bpm: 132, wave: 'square', lead: [659, 659, 784, 880, 784, 659, 587, 523, 587, 659, 587, 523, 494, 523, 587, 0], bass: [165, 165, 220, 220, 196, 196, 147, 147] },
  { name: 'Deep space', bpm: 60, wave: 'sine', lead: [440, 0, 523, 0, 494, 0, 392, 0, 440, 0, 587, 0, 523, 0, 494, 0], bass: [110, 110, 110, 110, 98, 98, 98, 98], pad: true },
  { name: 'Moon base', bpm: 96, wave: 'triangle', lead: [440, 523, 587, 659, 784, 659, 587, 523, 440, 392, 440, 523, 587, 523, 440, 0], bass: [110, 110, 147, 147, 131, 131, 98, 98] },
  { name: 'Bug hunt', bpm: 112, wave: 'square', lead: [330, 0, 392, 330, 0, 440, 392, 0, 330, 0, 494, 440, 392, 0, 330, 294], bass: [82, 82, 98, 98, 110, 110, 98, 98] },
];

const listeners = new Set<(on: boolean) => void>();
let memoryOn: boolean | null = null;
let writeFailed = false;

export function isMusicOn(): boolean {
  if (writeFailed && memoryOn !== null) return memoryOn;
  try {
    const v = localStorage.getItem(MUSIC_KEY);
    if (v === 'on') return true;
    if (v === 'off') return false;
  } catch {
    // Blocked storage: fall through to the in-memory choice.
  }
  return memoryOn ?? false;
}

export function setMusicOn(on: boolean): void {
  memoryOn = on;
  try {
    localStorage.setItem(MUSIC_KEY, on ? 'on' : 'off');
    writeFailed = false;
  } catch {
    writeFailed = true;
  }
  listeners.forEach((fn) => fn(on));
}

export function subscribeMusic(fn: (on: boolean) => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function nextTrack(i: number): number {
  return (i + 1) % TRACKS.length;
}

function readTrack(): number {
  try {
    const n = Number(sessionStorage.getItem(TRACK_KEY));
    return Number.isInteger(n) && n >= 0 && n < TRACKS.length ? n : 0;
  } catch {
    return 0;
  }
}
function writeTrack(i: number): void {
  try {
    sessionStorage.setItem(TRACK_KEY, String(i));
  } catch {
    // Not saved: the next page starts from track 0.
  }
}

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let timer: ReturnType<typeof setInterval> | undefined;
let unavailable = false;

function audio(): AudioContext | null {
  if (unavailable) return null;
  if (!ctx) {
    const g = globalThis as typeof globalThis & { webkitAudioContext?: typeof AudioContext };
    const AC = g.AudioContext ?? g.webkitAudioContext;
    if (!AC) {
      unavailable = true;
      return null;
    }
    try {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = MASTER;
      master.connect(ctx.destination);
    } catch {
      unavailable = true;
      return null;
    }
  }
  if (ctx.state !== 'running') void ctx.resume().catch(() => {});
  return ctx;
}

function note(a: AudioContext, f: number, t: number, dur: number, wave: OscillatorType, vol: number): void {
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = wave;
  o.frequency.setValueAtTime(f, t);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master!);
  o.start(t);
  o.stop(t + dur + 0.05);
}

/** Start (or keep) the soundtrack if music is on. Safe to call repeatedly; never throws. */
export function startMusic(): void {
  if (!isMusicOn() || timer !== undefined) return;
  try {
    const a = audio();
    if (!a) return;
    let track = readTrack();
    let step = 0;
    let at = a.currentTime + 0.1;
    timer = setInterval(() => {
      try {
        const t = TRACKS[track];
        const len = 60 / t.bpm / 2; // an eighth note
        while (at < a.currentTime + 0.3) {
          const k = step % 16;
          const lead = t.lead[k];
          if (lead) note(a, lead, at, len * 0.9, t.wave, 0.5);
          if (k % 2 === 0) note(a, t.bass[(k / 2) % 8], at, len * 1.8, 'triangle', 0.6);
          if (t.pad && k % 8 === 0) note(a, (t.lead[(k + 4) % 16] || 440) / 2, at, len * 7, 'sine', 0.25);
          at += len;
          step++;
          if (step >= 16 * LOOPS_PER_TRACK) {
            step = 0;
            track = nextTrack(track);
            writeTrack(track);
          }
        }
      } catch {
        // Music is a bonus: never break the page.
      }
    }, 60);
  } catch {
    // Same.
  }
}

export function stopMusic(): void {
  if (timer !== undefined) clearInterval(timer);
  timer = undefined;
}

/** Pause while the tab is hidden; carry on when it's back. */
export function setMusicPaused(paused: boolean): void {
  if (!ctx) return;
  void (paused ? ctx.suspend() : ctx.resume()).catch(() => {});
}
```

Run the unit tests. Expected: PASS.

- [ ] **Step 3: The ♪ switch and wiring (`BaseLayout.astro`)**

**The button.** Add it before the sound switch:

```astro
        <button class="music-toggle" type="button" aria-pressed="false" aria-label="Music">
          <svg viewBox="0 0 16 16" width="16" height="16" shape-rendering="crispEdges" fill="currentColor" aria-hidden="true">
            <path d="M6 3h7v2H8v7H7v1H4v-1H3v-2h1v-1h3V3z M12 5h1v6h-1v1H9v-1H8V9h1V8h3z" />
            <path class="mus-off" d="M2 2h1v1H2zM3 3h1v1H3zM4 4h1v1H4zM5 5h1v1H5zM6 6h1v1H6zM7 7h1v1H7zM8 8h1v1H8zM9 9h1v1H9zM10 10h1v1h-1zM11 11h1v1h-1zM12 12h1v1h-1zM13 13h1v1h-1z" />
          </svg>
        </button>
        <script is:inline>
          try {
            if (localStorage.getItem('bq-music') === 'on')
              document.querySelector('.music-toggle').setAttribute('aria-pressed', 'true');
          } catch {}
        </script>
```

**The styles:**
- `.music-toggle` shares the existing `.theme-toggle, .sound-toggle` rule (add it to that selector list) and the `svg` sizing;
- `.music-toggle[aria-pressed='true'] .mus-off { display: none; }`;
- add `.music-toggle` to the `CLICKY` selector.

**The module script.** Add:

```ts
      import { isMusicOn, setMusicOn, startMusic, stopMusic, setMusicPaused } from '../lib/music';
      const music = document.querySelector('.music-toggle');
      const syncMusic = () => music?.setAttribute('aria-pressed', String(isMusicOn()));
      syncMusic();
      music?.addEventListener('click', () => {
        setMusicOn(!isMusicOn());
        syncMusic();
        if (isMusicOn()) startMusic();
        else stopMusic();
      });
      // Browsers only allow sound after a gesture on the page: start on the first one if music is on.
      const kick = () => startMusic();
      addEventListener('pointerdown', kick, { once: true });
      addEventListener('keydown', kick, { once: true });
      document.addEventListener('visibilitychange', () => setMusicPaused(document.hidden));
      window.addEventListener('storage', (e) => {
        if (e.key === 'bq-music') syncMusic();
      });
```

- [ ] **Step 4: Header fit for three switches**

**`Hud.css`:** change the `.hud-word` media query from `max-width: 359px` to `max-width: 419px`. Then add:

```css
/* Below 360px the HUD gets its own row under the wordmark. */
@media (max-width: 359px) {
  .hud { order: 3; flex-basis: 100%; }
}
```

**`BaseLayout.astro`:** confirm the `.header-row` still wraps (`flex-wrap: wrap`).

**e2e header helpers:**
- add `.music-toggle` to `expectNoOverlap`'s boxes;
- in the 375px row test, add the music switch to the same-row checks.

Run the header tests at 375 and 320. If anything overlaps, report the measured boxes; don't guess sizes.

- [ ] **Step 5: e2e**

```ts
test('music is off until switched on, and remembers the choice', async ({ page }) => {
  await page.goto('/');
  const music = page.locator('.music-toggle');
  await expect(music).toHaveAttribute('aria-pressed', 'false');
  await expect(music).toHaveAccessibleName('Music');
  await music.click();
  await expect(music).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => localStorage.getItem('bq-music'))).toBe('on');
  await page.reload();
  await expect(music).toHaveAttribute('aria-pressed', 'true');
  await music.click();
  await expect(music).toHaveAttribute('aria-pressed', 'false');
});
```

Run the suites (expected e2e 79) and commit:

```bash
git add -A src tests && git commit -m "feat: a rotating chiptune soundtrack with a music switch"
```

---

### Task 5: The galaxy map

**Files:**
- Create: `src/lib/planet.ts`, `tests/unit/planet.test.ts`, `src/components/PixelPlanet.astro`, `src/components/WorldView.astro`.
- Modify: `src/pages/index.astro`, `src/components/LevelTile.astro` (it may become the stop markup), `tests/e2e/site.spec.ts`.

- [ ] **Step 1: The planet builder, test first**

`tests/unit/planet.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { planetRuns } from '../../src/lib/planet';

const PAL: [string, string, string] = ['#111111', '#222222', '#333333'];

describe('planetRuns', () => {
  it('covers every pixel of the disc exactly once', () => {
    const r = 12;
    const runs = planetRuns({ seed: 3, radius: r, palette: PAL });
    const seen = new Set<string>();
    for (const run of runs)
      for (let x = run.x; x < run.x + run.w; x++) {
        const k = `${x},${run.y}`;
        expect(seen.has(k)).toBe(false);
        seen.add(k);
      }
    let disc = 0;
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r) disc++;
    expect(seen.size).toBe(disc);
  });
  it('is the same for the same seed, and different for another', () => {
    const a = planetRuns({ seed: 1, radius: 10, palette: PAL });
    expect(planetRuns({ seed: 1, radius: 10, palette: PAL })).toEqual(a);
    expect(planetRuns({ seed: 2, radius: 10, palette: PAL })).not.toEqual(a);
  });
  it('keeps only the top rows when cropped to a horizon', () => {
    const runs = planetRuns({ seed: 1, radius: 20, palette: PAL, crop: 'top', cropRows: 8 });
    expect(Math.max(...runs.map((r) => r.y))).toBeLessThan(-20 + 8);
  });
});
```

`src/lib/planet.ts`:

```ts
import { mulberry32 } from './sky';

export interface Run {
  x: number;
  y: number;
  w: number;
  c: string;
}

/** A pixel planet as horizontal same-colour runs. Coordinates are centred on (0, 0). */
export function planetRuns(o: {
  seed: number;
  radius: number;
  palette: [string, string, string];
  crop?: 'full' | 'top';
  /** With crop 'top': how many rows from the top to keep. */
  cropRows?: number;
}): Run[] {
  const { seed, radius: r, palette } = o;
  const rand = mulberry32(seed);
  // A few craters, fixed for the seed.
  const craters = Array.from({ length: 3 + Math.floor(rand() * 3) }, () => ({
    x: Math.round((rand() * 2 - 1) * r * 0.6),
    y: Math.round((rand() * 2 - 1) * r * 0.6),
    s: 1 + Math.floor(rand() * Math.max(2, r / 6)),
  }));
  const bands = 3 + Math.floor(rand() * 3);
  const lastRow = o.crop === 'top' ? -r + (o.cropRows ?? r) - 1 : r;
  const runs: Run[] = [];
  for (let y = -r; y <= lastRow; y++) {
    let cur: Run | null = null;
    for (let x = -r; x <= r; x++) {
      if (x * x + y * y > r * r) continue;
      const lit = (x + y * 0.6) / r; // light from the top left
      let c = palette[0];
      if (lit > 0.25) c = palette[1];
      if (lit > 0.6) c = palette[2];
      if (Math.floor(((y + r) / (2 * r)) * bands * 2) % 2 === 1 && lit > -0.2 && lit < 0.6) c = palette[1];
      for (const k of craters) if ((x - k.x) ** 2 + (y - k.y) ** 2 <= k.s * k.s) c = palette[2];
      if (cur && cur.c === c && cur.x + cur.w === x) cur.w++;
      else {
        cur = { x, y, w: 1, c };
        runs.push(cur);
      }
    }
  }
  return runs;
}
```

`mulberry32` is already exported from `src/lib/sky.ts`. Run the tests and expect them to pass. If the "different seed" assertion fails because two seeds happen to match, increase the crater variety rather than weakening the test.

- [ ] **Step 2: `PixelPlanet.astro`**

**Props:** `{ seed: number; radius: number; palette: [string, string, string]; ring?: boolean; crop?: 'full' | 'top'; cropRows?: number; class?: string }`.

**Output:** `<svg viewBox="…" shape-rendering="crispEdges" aria-hidden="true" class={...}>` with one `<rect x y width height=1 fill>` per run.
- The viewBox is `-radius -radius 2r+1 2r+1`. With `crop: 'top'`, the height is `cropRows`.
- If `ring`, add a flat ellipse ring: a single-pixel-high path of rects at `y = round(x * 0.25)` for `|x| ≤ r + 6`, drawn only outside the disc or below the centre. The viewBox widens by 6 on each side.
- Size the SVG with CSS (width), keeping the aspect ratio.

**The six world palettes**, exported from `src/lib/tracks.ts` as `WORLD_PALETTES`, indexed by `world - 1`:
- teal `['#1b625c', '#3f8f87', '#7fd1c7']`;
- gold `['#7a5a00', '#c4912b', '#ffcf4a']`;
- red `['#5a1a10', '#8a2a1a', '#c4412b']`;
- lavender `['#3b3557', '#6f6894', '#b9b2d4']` with a ring;
- sand `['#8f8466', '#c9bfa3', '#f4efe1']`;
- green `['#2f5e1c', '#5a9e3a', '#9fe17a']`.

- [ ] **Step 3: The overview and world views (`index.astro`, `WorldView.astro`)**

Replace the `worlds.map(...)` sections with:

```astro
<div id="map" class="galaxy">
  <h2 class="sr-only">The map</h2>
  <ul class="planets">
    {worlds.map((w, i) => (
      <li>
        <a class="planet-link" href={`#world-${w.id}`} data-world={w.id}>
          <PixelPlanet seed={w.world * 7} radius={22} palette={WORLD_PALETTES[w.world - 1]} ring={w.world === 4} class="planet-img" />
          <span class="planet-n pixel">WORLD {w.world}</span>
          <span class="planet-label">{w.label}</span>
          <Stars client:visible levels={w.levels.map(({ id, total }) => ({ id, total }))} />
        </a>
      </li>
    ))}
  </ul>
  {worlds.map((w, i) => <WorldView world={w} index={i} refs={refs} />)}
</div>
```

**`WorldView.astro` renders:**
- `<section class="world" id={`world-${w.id}`} aria-labelledby={`world-${w.id}-title`} tabindex="-1" style={`--ox:${16 + (i % 3) * 34}%;--oy:${i < 3 ? 25 : 75}%`}>`;
- `<a class="world-back pixel" href="#map">◀ ALL WORLDS</a>`;
- `<h2 id={`world-${w.id}-title`}><span class="world-n">World {w.world}</span> {w.label}</h2>`;
- the blurb;
- `<div class="surface">` containing:
  - `<PixelPlanet … radius={140} crop="top" cropRows={60} class="horizon" />`;
  - a dotted polyline SVG through the stop positions (desktop);
  - `<ol class="level-path">`, with one `<li style={`--x:${x}%;--y:${y}%`}>` per level, each containing the existing `<LevelTile level={level} levels={refs} index={…} />`.

**Stop positions** for `k` levels and index `j`:
- `x = k === 1 ? 50 : 10 + (80 * j) / (k - 1)`;
- `y = 70 - 45 * Math.sin(Math.PI * (k === 1 ? 0.5 : j / (k - 1)))` (an arc that peaks in the middle).

**The heading id.** Keep the old test hook: the section's `aria-labelledby` was `world-<id>` (pointing at the heading). Now the heading id is `world-<id>-title` and the SECTION id is `world-<id>`. Update the tests to `section.world#world-<id>`.

**The CSS** (index or WorldView `<style is:global>` as needed for `:target`):

```css
.galaxy { position: relative; margin-top: 2.5rem; }
.planets { list-style: none; margin: 0; padding: 0; display: grid; gap: 1.25rem; grid-template-columns: repeat(3, minmax(0, 1fr)); }
@media (max-width: 640px) { .planets { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
.planet-link { display: flex; flex-direction: column; align-items: center; gap: 0.35rem; padding: 0.75rem; text-decoration: none; color: var(--ink); text-align: center; transition: transform 180ms cubic-bezier(0.34, 1.56, 0.64, 1); }
.planet-link:hover, .planet-link:focus-visible { transform: translateY(-4px); }
.planet-img { width: min(100%, 132px); height: auto; filter: none; }
.planet-n { font-size: 0.7rem; color: var(--world); }
.planet-label { font-weight: 600; }
.world { display: none; }
.world:target { display: block; animation: world-zoom 500ms cubic-bezier(0.2, 0.8, 0.2, 1) both; transform-origin: var(--ox) var(--oy); }
.galaxy:has(.world:target) .planets { display: none; }
@keyframes world-zoom { from { opacity: 0; transform: scale(0.25); } }
.surface { position: relative; margin-top: 1rem; min-height: 420px; }
.horizon { position: absolute; left: 0; right: 0; bottom: 0; width: 100%; height: auto; }
.level-path { list-style: none; margin: 0; padding: 0; position: relative; height: 420px; }
.level-path > li { position: absolute; left: var(--x); top: var(--y); transform: translate(-50%, -50%); width: min(30%, 220px); }
@media (max-width: 640px) {
  .surface { min-height: 0; }
  .horizon { position: static; }
  .level-path { height: auto; display: grid; gap: 1rem; padding-left: 1rem; border-left: 4px dashed var(--muted); }
  .level-path > li { position: static; transform: none; width: 85%; }
  .level-path > li:nth-child(even) { margin-left: auto; }
}
```

The `filter: none` on `.planet-img` is not a blur; it's harmless. Remove it if the rule grep complains. Polish the stop look as needed: `LevelTile`'s card style can stay, since stops sit over the planet, but keep `:has([data-stars='3'])` gold and `:has([data-next])` red.

**The focus script** (module script in `index.astro`):

```ts
const focusTarget = () => {
  const id = location.hash.slice(1);
  if (!id) return;
  if (id === 'map') {
    const left = document.querySelector<HTMLElement>(`.planet-link[data-world="${sessionStorage.getItem('bq-last-world') ?? ''}"]`);
    left?.focus();
    return;
  }
  const section = document.getElementById(id);
  if (section?.classList.contains('world')) {
    sessionStorage.setItem('bq-last-world', id.replace(/^world-/, ''));
    section.querySelector<HTMLElement>('h2')?.setAttribute('tabindex', '-1');
    section.querySelector<HTMLElement>('h2')?.focus();
  }
};
addEventListener('hashchange', focusTarget);
focusTarget();
```

Wrap the sessionStorage calls in try/catch.

- [ ] **Step 4: e2e**

**Update every home test** that looks at tiles:
- `'home shows every level inside its world'`: for each world, `goto('/#world-<id>')`, then check every level tile of that world is visible, with its href. Also check the overview shows 6 `.planet-link`s with names `World N: <label>`.
- **The continue and PLAY AGAIN tests:** the tile-star checks first go to `/#world-<track of that level>`.
- **The day-star glow test:** `goto('/#world-basics')`.
- **The migration test:** `goto('/#world-client-side')` for open-redirect.
- **The XSS clean-run test's map check:** `goto('/#world-client-side')` (xss is in client-side; look up the track from `roomTracks`).
- **The pixel-transition tests that click `a.level-tile[href="/rooms/xss/"]`:** first `goto('/#world-client-side')`.
- **'map tiles rise in and lift on hover':** keep it inside a world view.
- **The reduced-motion tile test:** the same.

**Add:**

```ts
test('the map is six planets; a planet zooms into its world and back', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.planet-link')).toHaveCount(6);
  await page.getByRole('link', { name: /^World 3: Injection/ }).click();
  await expect(page).toHaveURL(/#world-injection$/);
  const world = page.locator('section.world#world-injection');
  await expect(world).toBeVisible();
  await expect(world.getByRole('heading', { level: 2 })).toBeFocused();
  await expect(page.locator('.planets')).toBeHidden();
  await world.getByRole('link', { name: '◀ ALL WORLDS' }).click();
  await expect(page.locator('.planets')).toBeVisible();
  await expect(world).toBeHidden();
  await page.goBack();
  await expect(world).toBeVisible();
});
```

In the reduced-motion describe, add: `goto('/#world-injection')`, and `section.world#world-injection` has `animationName` `none`.

**The phone-width test for `/`:** it should also visit `/#world-method` (or add it to the path list) to check the zig-zag has no horizontal scroll.

- [ ] **Step 5: Look at it**

Take scratchpad screenshots: the overview at 1280 and 375 in both themes, and `/#world-client-side` at 1280 and 375. Read them, describe them in the report, and judge whether the planets look like planets and the stops read as a path.

- [ ] **Step 6: Run and commit**

Run the suites (expected e2e 80) and commit:

```bash
git add -A src tests && git commit -m "feat: the map is a galaxy of pixel planets that zoom into each world"
```

---

### Task 6: Verification

Same procedure as the previous plan's Task 7 (see `docs/superpowers/plans/2026-11-29-bug-quest-boss-fights.md`, Task 7), with these changes:
- **Lighthouse** also runs on `/#world-injection`. Lighthouse loads the URL with the hash, so the world view is open.
- **axe** runs on `/`, `/#world-injection`, `/rooms/xss/`, `/rooms/xss/quiz/` and the GAME OVER dialog, in both themes: 10 runs. Wait for animations to settle first.
- **The rule greps** also include `grep -rn "try again" src` (it must print nothing).
- **Expected counts:** check 0/0/0; unit all pass; e2e as reached in Task 5.
