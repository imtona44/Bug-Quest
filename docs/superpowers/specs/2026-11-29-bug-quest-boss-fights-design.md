# Bug Quest: boss fights, retakes, pop-ups and pixel transitions — design

Date: 2026-11-29. Builds on `2026-11-29-bug-quest-boss-rooms-motion-sound-design.md`; everything there still holds unless this spec changes it.

## Why

The user asked for four things:
1. **Close the Reveal loophole.** A revealed question was locked only by the input's `disabled` attribute. Removing it in F12 and pressing Enter counted as correct, and a reload forgot the reveal altogether.
2. **Make the quiz retakeable,** with different questions on every retry.
3. **Show the score as a centred retro pop-up** with a red ribbon.
4. **Play a pixelated transition** when a chapter loads, chosen at random from three patterns.

Choices made in brainstorming:
- **Lives:** 3 hearts per run.
- **Run size:** 5 questions per run, drawn from a bank of 10 per level.
- **Stars:** from the best run, by hearts left.
- **XP:** for the first-ever correct answer to each question.
- **Level clear:** the pop-up from sample A, animated smoothly.
- **Correct answers:** a "CORRECT! +100 XP" ribbon flash.
- **Chapter transitions:** dissolve, staircase wipe or diamond iris, picked at random.

## 1. Boss fight (quiz runs)

### Run rules
- **Starting a run:**
  - A run draws `RUN_SIZE = 5` questions, or every question if the bank has fewer.
  - It has `HEARTS = 3` hearts.
  - Questions are shown one at a time in random order.
- **Changing the questions:** on a retake, at least 3 of the 5 questions are ones that weren't in the previous run (when the bank allows it). The draw:
  1. shuffle the questions that weren't in the last run and take up to 3;
  2. fill the rest from the remaining questions, shuffled.
- **Right answer:**
  - It's saved with `markSolved(room, id)` in `bhr-progress-v1`, which already ignores duplicates, so XP only counts the first time.
  - The "CORRECT! +100 XP" ribbon flashes. If the question was already solved before, it reads "CORRECT!" with no XP.
  - After 900 ms the next question appears.
- **Wrong answer:** −1 heart, with "✗ Not quite — try again." You keep trying the same question.
- **Reveal:** −1 heart, then the answer is shown and a **▶ NEXT** button appears. The question counts as missed and earns no XP.
- **Game over:** hearts reach 0, whether from a wrong answer or a Reveal.
- **Clear:** all drawn questions are answered or revealed with at least 1 heart left. Run stars = hearts left (3, 2 or 1).
- **Best result:** the stored best for the level is `max(previous best, run stars)`, saved in the new localStorage key `bq-best-v1` as `Record<string, 0|1|2|3>`. Every storage access is wrapped in try/catch, with an in-memory fallback and a `writeFailed` flag as in `progress.ts`.
- **No saved run:** a run in progress lives only in memory. Reloading or leaving abandons it.

### The Reveal / tamper fix
- A pure state machine in `src/lib/run.ts` owns the run.
- `answer(state, input, alreadySolved)` and `reveal(state)` return the state unchanged (`answer` reports `outcome: 'ignored'`) unless `state.phase === 'asking'`, the current question is unanswered, and hearts > 0.
- The component's submit handler calls `answer()` with the current state. It never trusts the DOM, so a re-enabled input does nothing once a question is revealed, answered, or the run is over.
- Each question element carries `data-question="<id>"`.

### Scoring changes (`src/lib/score.ts`)
- `Level.total` becomes the bank size (used for XP).
- Room frontmatter `questions` is removed. The original question ids of each level live in a frozen table, `src/lib/legacy.ts` (`LEGACY_IDS`, 4–5 ids per level), used only for migration.
  - **Why a table:** the migration must see every level at once. The map's world-total stars only receive their own world's levels, so the counts can't travel as island props.
- `LevelRef` stays `Pick<Level, 'id' | 'total'>`.
- **Stars and clearing:**
  - `levelStars(best, level)` = `best[level.id] ?? 0`;
  - `isCleared` = stars ≥ 1. The map tile's gold "cleared" background (`:has([data-stars='3'])`) stays reserved for a perfect ★★★ level, while the HUD's cleared count and CONTINUE count any level with ≥ 1★;
  - `clearedCount`, `starTotals` and `continueLevel` use `best`.
- **XP:** `xpFor(progress, levels)` stays the same: `min(solved ids, total) × 100`.
- **Migration.** `getBest(progress)` in `src/lib/best.ts` migrates once, when `bq-best-v1` has never been written (or is invalid): every level whose `LEGACY_IDS` are all in `progress[id]` gets best = 3, then the key is written. Matching exact ids, not counts, means answers to new bank questions can never fake an old clear. Levels that were only partly solved start at 0★ but keep their XP.
- **Events:** `recordRun` dispatches the same `progress-change` event, so the HUD, Stars and CONTINUE all update.

### Question banks (content)
- `src/content/quizzes/NN-slug.json`, shaped `{ "questions": [ { "id", "prompt", "answer": string | string[], "hint" } ] }`.
- The collection uses the `glob` loader with `pattern: '*.json'` and the same id rule as now.
- The schema:
  - ids are unique per bank and across the site;
  - `prompt` and `hint` are non-empty;
  - `answer` is a non-empty string or a non-empty array of them.
- **Conversion:** The existing MDX quiz files become JSON with identical ids and accepted answers. Their prompts and hints were reworded only where they gave the answer away.
- **New questions:** 5 or 6 per level, so every bank has exactly 10. They're written only from that level's own lesson text in `src/content/rooms/*.mdx`.
  - Answers are short typed answers (a word, header, code or flag) with an accepted-spellings list and a hint.
  - Ids are new kebab-case strings, unique site-wide, and never reused.
- **Wording rules (all questions):** a hint nudges without giving the answer away. No prompt or hint gives away its own answer or another question's answer in the same bank. Deliberately allowed (37 flags in the leak check): generic topic words ('parameter', 'cookie', 'header'), either/or questions (hpp-php, hpp-tomcat, html-vs-xss), and 'name the bug' questions whose answer is the level title (xxe, rce, race-conditions).
  - Opus reviews each one: answerable from the lesson, one right idea, and reasonable spellings accepted.

### UI (`src/components/BossFight.tsx` + `.css`, replacing `Question`, `ProgressBar` and `LevelClear` on the quiz page)
- **Top line (pixel font):** `♥♥♥` (lost hearts shown as `♡` in `--console-muted`) · `Q 2/5` · `+200 XP this run`.
  - Screen readers get the text "3 hearts left, question 2 of 5".
  - An `aria-live="polite"` region announces "Correct", "Wrong, 2 hearts left", "Answer revealed" and "Game over".
- **Question card:** the existing console look (moved from `Question.css`). It has the prompt label, a text input, an **Enter** button, Hint, and **Reveal answer (costs ♥)**.
- **Correct ribbon:**
  - A centred, `position: fixed` red ribbon, the same shape as the pop-up ribbon, plays for 900 ms: scale 0 → 1.1 → 1 then fades up.
  - It's `aria-hidden`, because the live region speaks for it.
  - With reduced motion it's skipped and the next question appears straight away.
- **Focus:** each new question focuses its input. After Reveal, focus moves to ▶ NEXT.
- **Before hydration:** the server renders a placeholder "Loading the boss…" console. The quiz needs JS anyway.

## 2. End-of-run pop-ups (`src/components/RunDialog.tsx` + `.css`)
- **Element:** native `<dialog>`, opened with `showModal()`, with `aria-labelledby` pointing at the ribbon heading.
- **Opening animation:** the `::backdrop` fades to `rgba(14, 12, 26, 0.7)` over 200 ms. The box animates `scale(0.6)` → `1.05` → `1` over 380 ms with `cubic-bezier(0.34, 1.56, 0.64, 1)`, plus opacity 0 → 1. The ribbon slides from −12 px over 240 ms, 120 ms after the box.
- **The ribbon:** a red band (`--action`) with a dark-red (`--action-shadow`) drop and notched tails made with CSS border triangles, no `border-radius`. Its heading is an h2 in the pixel font.
- **LEVEL CLEAR:**
  - Ribbon "LEVEL CLEAR!".
  - Stars pop in one by one: 0 to 3 filled, the rest empty, using `.star-glow`.
  - The existing gold sparkle sprite plays once behind them.
  - It shows `+N XP this run` and plays `play('clear')`.
  - Buttons: **▶ NEXT: LEVEL N** (autofocus; links to the next chapter room), **↻ RETAKE**, **◀ MAP**. Level 19 shows **▶ BACK TO MAP** in place of NEXT, plus RETAKE.
- **GAME OVER:**
  - Ribbon "GAME OVER" on `--bad` (#a33421) with a `#5a1a10` drop.
  - The text reads `You answered X of 5 · best ★★☆`, with the best rendered by `.star-glow` and an sr-only "best 2 of 3 stars".
  - It plays the new `play('gameover')`: square 392 → 330 → 262 Hz at 120 ms each, then 196 Hz held for 300 ms, starting after 0.1 s.
  - Buttons: **↻ RETAKE** (autofocus) and **◀ BACK TO CHAPTER**.
- **RETAKE** closes the dialog and starts a new run in place (a new draw), focusing the first question.
- **Esc** closes the dialog. A results strip then stays where the boss fight was, showing the same text and buttons.
- **Reduced motion:** no spring, no ribbon slide, no sparkle, no star pop.

## 3. Pixel transition into a chapter (`src/lib/wipe.ts` + `src/components/PixelWipe.astro`)
- **Trigger:** a document-level `click` listener catches a primary-button click on an `<a>` that meets all of these:
  - no modifier keys;
  - not `target="_blank"`;
  - not `download`;
  - same origin;
  - `pathname` matches `^/rooms/[^/]+/$`, which means a chapter room, not a quiz;
  - the event isn't already `defaultPrevented`.
- **What the trigger does:**
  - It calls `preventDefault()`, picks a pattern at random from `['dissolve', 'stairs', 'diamond']`, and stores it in sessionStorage `bq-wipe`.
  - It plays the cover over 350 ms, then sets `location.href`.
  - With reduced motion it does nothing, and the link works normally.
- **Patterns:** a pure `covered(pattern, col, row, cols, rows, f, rank)` where `f` is in 0..1.
  - **dissolve:** a per-block random rank (seeded for each wipe) is less than `f`.
  - **stairs:** `(col + row) / (cols + rows − 2) < f × 1.05`.
  - **diamond:** the normalised Manhattan distance from the centre is greater than `1 − f × 1.02`, so it closes in on the centre.
  - At `f = 0` nothing is covered and at `f = 1` everything is. Blocks are 24 CSS px, the colour is `#0e0c1a`, and the animation steps in 12 frames.
- **Arrival:**
  - A classic inline script in `<head>` reads `bq-wipe`, removes it, and (if not reduced motion) sets `html[data-wipe="<pattern>"]`.
  - It registers a `pagereveal` listener that calls `event.viewTransition?.skipTransition()`, so the page-slide transition doesn't fight the wipe.
  - CSS paints `.pixel-wipe` (a fixed, full-screen `aria-hidden` canvas at z-index 30, `pointer-events: none`) solid `#0e0c1a` from first paint.
  - The module script draws the uncover over 350 ms with the same pattern (`f` from 1 to 0), then clears it and removes `data-wipe`.
- **Leaving:** a `pageswap` listener skips the outgoing view transition while a cover is in progress.
- **Failsafe:** `html[data-wipe] .pixel-wipe` gets a one-shot CSS animation that hides it after 1.5 s, so a script failure never leaves the screen black.
- **Unaffected:** typed URLs, reloads, quiz links and map links keep the existing slide transition.

## 4. Removals
- **Deleted:** `src/components/Question.tsx`, `Question.css` (its rules move to BossFight.css), `ProgressBar.tsx`/`.css`, and `LevelClear.tsx`/`.css` (the sparkle CSS moves to RunDialog.css).
- **Superseded:** the e2e tests that drove those components are replaced.

## 5. Testing
- **Unit tests:**
  - `run.test.ts`: the draw (5 distinct, all from the bank, at least 3 new against the last run, smaller banks), right, wrong, reveal, game over, clear stars, tamper calls ignored after reveal/clear/over.
  - `best.test.ts`: migration once, max-keeping, blocked storage, events.
  - `score.test.ts`: updated for `best`.
  - `wipe.test.ts`: `covered` is empty at 0, full at 1, and monotonic for each pattern.
  - `sound.test.ts`: gameover starts 4 notes.
  - Content tests: every room has a JSON bank of exactly 10 with valid fields; ids unique site-wide; every legacy id still present (checked against `LEGACY_IDS`); `LEGACY_IDS` holds 19 levels of 4 or 5 ids.
- **Browser tests** (answers are looked up from the bank JSON by `data-question`):
  - a clean run gives ★★★, the LEVEL CLEAR dialog, NEXT focused, and the map tile at 3★;
  - two wrong answers then clearing gives ★☆☆;
  - three misses give GAME OVER, and RETAKE starts a fresh run with full hearts (the ≥3-new rule is covered in `run.test.ts`);
  - Reveal, then removing `disabled` in the DOM and pressing Enter, changes nothing (no XP, no extra progress);
  - Esc leaves the results strip;
  - old fully solved saves show ★★★;
  - a map-tile click runs the cover and uncover (`data-wipe` appears on arrival and is gone within 1.5 s); there's none under reduced motion and none on a quiz link;
  - the phone-width and header tests stay.
- **Quality bar:** `npm run check` 0/0/0; Lighthouse accessibility 100 (day) and axe 0 violations in both themes on `/`, `/rooms/xss/` and `/rooms/xss/quiz/`, including with a dialog open.

## Out of scope
- Saving a run in progress.
- Timed questions.
- Leaderboards.
- Server-side anti-cheat. Everything lives in the browser by design.
