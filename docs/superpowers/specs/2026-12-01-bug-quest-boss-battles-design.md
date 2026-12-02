# Bug Quest: Boss Battles, Items and Harder Questions (design)

Date: 2026-12-01. Status: approved by the user in conversation and waiting for spec review.

## 1. Goal

Today the quiz room ("boss room") is a typed-answer quiz. This change turns it into a real 8-bit, turn-based boss fight:
- every world has its own animated boss, and the player has an animated hunter;
- each question is a 4-option multiple-choice "attack";
- items, dropped by the wandering bug, give the player some strategy.

It also polishes the world zoom-out on the map.

### Locked decisions (from the user)

- **Fight shape:** 5 questions per fight and 3 hearts. A wrong answer costs a heart, and the fight is lost at 0 hearts.
- **Stars by hits taken:**

  | Hits taken | Stars |
  |---|---|
  | 0 | 3 |
  | 1 | 2 |
  | 2 | 1 |
  | 3, survived thanks to a Heal | 0 (still a win) |

  A Heal restores a heart but does **not** undo the hit for stars.
- **Questions:** all 19 banks are rewritten as 4-option, **medium-to-hard**, scenario-based multiple choice, still 10 per level.
- **Items:** 50/50, Swap and Heal.
  - The inventory holds at most 3 of each.
  - The player can use at most one item per question.
  - Swap shows the skipped question's answer briefly before the new question appears.
- **Drops:** each wandering-bug colour drops one known item.
  - Green drops 50/50 and moves in a diagonal zig-zag.
  - Blue drops Swap and moves in circles.
  - Gold is rare, sparkles, drops Heal, and darts at random.
- **Lesson bonus:** finishing a chapter's lesson for the first time also grants one random item, so keyboard and screen-reader users can earn items too.
- **Art:** the approved art is the hero and six bosses in `2026-12-01-bug-quest-boss-battles-sprites/` (sheet: `approved-sheet.png`).
  - The hero is a field-coat bug hunter with a cyan code-blade.
  - The bosses are the Frost Golem, Crumb Wraith (v2), Venom Cobra (v2), Daemon Crab Mk II, Lock Knight and Recon Eye.
  - The bosses are recoloured to their world's planet palette, and the world colours stay as they are.
- **Map:** the zoom-out is slower, and the footer stays still while it plays.

### Decisions I made and the user approved

- After a wrong answer, the correct option lights up with a one-line *why* (the question's `explain` field).
- One boss-battle music track plays in fights when music is on.
- Screen readers hear turn announcements.
- Wandering bugs appear on chapter pages as well as the map. Chapter pages already use the `bug` prop; the map is unchanged.
- **Art approach A:** sprites are generated from code into SVG at build time, using the same engine as the samples. Animation is CSS.

## 2. Map polish (zoom-out)

All of this lives in `src/pages/index.astro` (the module script and `<style is:global>`).

- **Slower zoom-out:** `world-zoom-out` goes from 360 ms to **600 ms**. The exit's cleanup fallback timer goes from 500 ms to **750 ms**. The neighbour slides (`world-out-*` / `world-in-*`) stay at 360 ms.
- **The footer stays put.** The leaving world is an absolute overlay, so today `.galaxy` shrinks to the planet row the moment ALL WORLDS is clicked, and the footer jumps up while the zoom plays. The fix:
  1. On a leave click, before adding `is-leaving`, measure `.galaxy`'s current height and set `galaxy.style.minHeight` to it.
  2. When the leave finishes, measure the natural height: temporarily clear `minHeight` and read `scrollHeight`, then put the old value back.
  3. Transition `min-height` from the old height to the new one over 300 ms with `cubic-bezier(0.2,0.8,0.2,1)`, then clear the inline style.
  4. With reduced motion there is no leave animation, so no `min-height` is set.
  5. `finishLeave` (also called from `hashchange` when a world comes back mid-leave) must clear the `min-height` straight away when it interrupts.
- **Tests:**
  - During the ALL WORLDS zoom-out (sampled at about 100 ms and about 400 ms), the footer's `getBoundingClientRect().top` changes by no more than 2 px from its value before the click.
  - The computed `animationDuration` of the leaving world is `0.6s`.
  - The existing leave, focus and fast-click tests still pass.

## 3. The battle

### 3.1 Screen (`/rooms/<slug>/quiz/`)

The fight replaces today's `BossFight` UI. It is still one React island, and `RunDialog` is kept for LEVEL CLEAR / GAME OVER.

```
┌──────────────────────────────────────────────┐
│ FROST GOLEM  ▮▮▮▮▮ (boss HP, 5 segments)     │
│                              [boss 48×48 ×4] │
│ [hunter 32×32 ×4]                            │
│                     HUNTER ♥♥♥  · Q 2/5      │
├──────────────────────────────────────────────┤
│ FROST GOLEM: <question prompt>               │
│ [A option] [B option]                        │
│ [C option] [D option]                        │
│ [50/50 ×1] [SWAP ×0] [HEAL ×2]               │
└──────────────────────────────────────────────┘
```

- **The arena** is a fixed-ratio stage (16:9 on desktop, 4:3 under 600 px). Its background uses the world's palette: a dark ground in the world's darkest tone and a horizon strip in its mid tone.
  - The boss stands top-right on a ground shadow.
  - The hero stands bottom-left.
  - Both are SVGs scaled with `image-rendering: pixelated` and `shape-rendering="crispEdges"`, with no blur.
- **Under the arena** is a dialog box, styled as a pixel panel like the existing look:
  - the boss name and the prompt;
  - 4 option buttons in a 2×2 grid, which stack to 1 column under 600 px;
  - the item bar, showing each item's count.
- **The HUD** shows boss HP (5 segments, losing one per right answer), hearts, and "Q n/5". The existing `Hud` / RunSummary pieces are reused where they fit.
- **Removed:** the typed-answer box, Hint and Reveal. Items replace them.

### 3.2 Turn flow

1. **Asking.** The options are shown in a random order. Each run shuffles them with the run's RNG, and the order is fixed for that question.
2. **Answer**, by clicking an option or pressing 1–4 / A–D while the option grid has focus. Each option is a real `<button>`.
   - **Right:**
     1. The hero dashes to the boss (attack, about 450 ms), then a slash effect appears over the boss.
     2. The boss hurt-flashes and shakes, and one HP segment drains.
     3. The `slash` sound plays and the "CORRECT!" ribbon shows.
     4. After about 900 ms the next question appears.
   - **Wrong:**
     1. The boss lunges (attack, about 450 ms) and the hero hurt-flashes. A heart is lost and the existing heart jolt plays.
     2. The `strike` sound plays.
     3. The chosen option is marked wrong (red), and the correct one is marked right (green) with the `explain` line under the grid.
     4. A **▶ NEXT** button appears. This keeps today's one-try "answer is shown, then NEXT" behaviour.
3. **End of the fight:**
   - **Win** (all 5 answered with hearts left): the boss plays its defeat animation (shake, flash, then falls and dissolves in pixel steps, about 900 ms). Then the `win` jingle plays and LEVEL CLEAR opens.
   - **Loss** (0 hearts): the hero plays its defeat animation (falls), then the `lose` jingle plays and GAME OVER opens with "The answer was: …". This is the existing `lostAnswer` behaviour.
   - **Retake** keeps today's behaviour: a new draw with at least 3 questions that weren't in the last run.
4. **Stars** = `3 - hits`, floored at 0, on a win; 0 on a loss. `recordRun` keeps the best.

### 3.3 Win at 0 stars still counts as cleared

Today `isCleared` means stars > 0, which would make a 0-star win (3 hits survived with a Heal) count as not cleared. To fix that:
- A new storage key `bq-cleared-v1` holds a JSON array of level ids beaten at any star count, written on every win.
- `isCleared(best, level)` becomes `levelStars > 0 || cleared.includes(level.id)`.
- The `ContinueButton`, `clearedCount` and map stars use it.
- Pure helpers go in `best.ts` (`getCleared`, `markCleared`), with tests.

### 3.4 Run state (`src/lib/run.ts`, pure, tamper rule kept)

- **`BankQuestion` (new shape):** `{ id, prompt, options: [string, string, string, string], correct: 0|1|2|3, explain }`.
- **`RunState` adds:**
  - `hits` (wrong answers taken);
  - `order` (the shuffled option order for the current question);
  - `removed` (option indexes struck out by 50/50);
  - `itemUsed` (true once an item has been used on this question);
  - `pool` (unused bank questions, for Swap).

  It keeps `hearts`, `phase`, `index`, `right` and `xp`.
- **`answer(s, optionIndex, alreadySolved)`:**
  - It only acts in `asking`, and an index that 50/50 struck out is ignored.
  - Right: `phase 'correct'`, `right + 1`, and XP as today.
  - Wrong: `hearts - 1`, `hits + 1`, then `phase 'revealed'`, or `'over'` at 0 hearts.
- **`useFifty(s, rand)`:** works only in `asking` with `!itemUsed`. It removes 2 random wrong options and sets `itemUsed`.
- **`useSwap(s, rand)`:** works only in `asking` with `!itemUsed` and a non-empty `pool`.
  1. It replaces the current question with a random one from `pool`, gives the new question a fresh `order`, and empties `removed`.
  2. It sets `itemUsed`.
  3. It returns the skipped question, so the UI can flash its answer for 1.5 s before the new options become clickable. During the flash the phase is `'swapping'`, and `answer` ignores input then.
  4. `endSwap(s)` moves the phase back to `asking`.
- **`useHeal(s)`:** works only in `asking` with `!itemUsed` and hearts < 3. It sets `hearts + 1` and `itemUsed`. **`hits` is not changed.**
- **`next(s)`:** as today, and it resets `itemUsed`, `removed` and `order` for the new question.
- **`runStars(s)`:** `phase === 'clear' ? max(0, 3 - hits) : 0`.
- **The tamper rule stays:** all gating lives in these functions, not in `disabled` attributes. Unit tests cover every illegal call, each returning the state unchanged.

### 3.5 Accessibility

- **Live announcements.** A polite live region (the existing `say` pattern) announces each turn. For example:
  - "Correct. You slashed the Frost Golem. 3 HP left."
  - "Wrong. The Frost Golem hit you. 2 hearts left. The answer was …"
  - "Used 50/50: two wrong answers removed."
- **Labels.**
  - The arena is `aria-hidden` because it is decorative; the state lives in the HUD text.
  - Option buttons are labelled "A: <text>". Struck-out options are `aria-disabled="true"` and announced as removed.
  - Item buttons say their count ("Heal, 2 left"). When an item can't be used they stay enabled and announce why, for example "One item per question".
- **Focus.**
  - Focus moves to the first option on each new question, but only after the player has acted, as today. After a wrong answer it moves to NEXT.
  - Keyboard 1–4 / A–D works when focus is in the dialog box.
- **Reduced motion:**
  - attack, slash, hurt and defeat become instant state changes (a short flash or opacity swap, with no movement);
  - idle bobbing and blinking are off;
  - the global kill switch already covers the CSS.

### 3.6 Bosses (one per world)

| World | Boss | Glow / accent |
|---|---|---|
| basics (teal) | Frost Golem | cyan eyes, ice cracks |
| client-side (gold) | Crumb Wraith | cookie mask, red eyes |
| injection (red) | Venom Cobra | yellow eyes, green venom |
| server-side (slate) | Daemon Crab Mk II | red LED visor |
| logic (sand) | Lock Knight | amber visor, gold key-blade |
| method (green) | Recon Eye | red iris under a metal lid |

A boss's name and a short taunt line are shown before Q1: "FROST GOLEM blocks the way!" The taunt lives in `src/lib/bosses.ts`.

## 4. Sprites and animation

- **The engine** is `src/lib/sprites/engine.ts`, a TypeScript port of `engine.js` from the sprites folder.
  - **Shape helpers:** `E` (ellipse), `R` (rectangle), `U` (union), `D` (difference), `I` (intersection), `L` (thick line), `TR` (triangle) and `M` (mirror).
  - **Colour ramps** of four tones: outline, dark, mid, light.
  - **`make(W, parts, stamps)`** paints the pixels. Each part gets rim shading (light on its top-left edge, shadow on its bottom-right) and an automatic outline; then the stamps are drawn on top.
  - **`toSvg(grid, W, size)`** merges runs of same-coloured pixels into rects.
  - It is pure, deterministic and unit-tested:
    - the same input gives the same output;
    - the outline rule holds;
    - run-merging gives the same pixels.
- **The art data:**
  - `src/lib/sprites/hero.ts`;
  - `src/lib/sprites/bosses.ts`, holding the six designs ported verbatim from `designs.js` and `designs3.js`, with the v2 overrides applied (the final hero is `designs3.js`'s HERO).
  - Each sprite also exports a **blink** variant (eyes closed: the eye stamps drawn with the lid colour) for the idle blink.
- **Built at render time.** `QuizLayout.astro` builds the SVG strings on the server (no client cost) and passes them as props to the island: `heroSvg`, `bossSvg` and `bossBlinkSvg`.
- **Frames are CSS on wrappers** (`.fighter`, `.fighter--boss`):
  - **Idle:** the boss bobs (1.4 s, `steps(2)`) and the hero breathes (1.6 s, `steps(2)`). Blinking swaps to the blink SVG for 130 ms every 2.6–4 s; the blink SVG layer toggles with `opacity`. The idle animations are the one allowed `infinite` (see §9); the reduced-motion kill switch stops them.
  - **Attack:** a `translate` towards the opponent and back, about 450 ms, `steps(6)`.
  - **Hurt:** a 3-blink flash plus a 4 px shake, about 400 ms.
  - **Slash effect:** a white diagonal bar that scales in and fades, about 300 ms.
  - **Defeat:**
    - boss: shake, then a `steps(6)` clip-path wipe downwards with a slight drop, about 900 ms, and it stays gone;
    - hero: falls over (rotates 90° in `steps(3)`).
  - Every animation is `steps()`-based to stay pixel-crisp.
- **Polish pass (part of Task 3).** These improvements are allowed:
  - smoothing the cobra's coil and the crab's leg joints;
  - adding one or two highlight pixels per boss.

  They must stay recognisably the approved designs. Screenshots are taken for the reviewer.

## 5. Items and wandering bugs

### 5.1 Inventory (`src/lib/items.ts`, pure plus storage)

- **Storage:** `bq-items-v1` = `{ fifty: n, swap: n, heal: n }`. Each value is clamped to 0..3, and a broken value counts as all zeros.
- **API:**
  - `getItems()`;
  - `addItem(kind)`, which returns `'added' | 'full'`;
  - `spendItem(kind)`, which returns a boolean;
  - `subscribeItems(fn)`, which uses a custom event plus `storage` events, like `progress.ts`.
- **Spending:** the fight calls `spendItem` only when `useFifty` / `useSwap` / `useHeal` actually changed the state.
- **Header display:** a small inventory chip in the header shows "ITEMS 1·0·2" with pixel icons. It is not interactive, and it is announced as "Items: 1 50/50, 0 Swap, 2 Heal". The icons are tiny SVGs: a split "½" for 50/50, two arrows for Swap, a cross for Heal.

### 5.2 Bug variants (`src/lib/bug.ts`, `src/components/Bug.astro`)

| Variant | Colour | Weight | Movement | Drop |
|---|---|---|---|---|
| green | `#38b764` | 0.45 | diagonal zig-zag across the viewport | 50/50 |
| blue | `#41a6f6` | 0.40 | a wide circle, then exits | Swap |
| gold | `#ffcd75`, with a 2-frame sparkle | 0.15 | random darts (5–7 waypoints) | Heal |

- **Movement** is driven by the Web Animations API with `steps()` keyframes generated from the waypoints, all within the viewport. The current crawl-along-the-bottom path is replaced.
- **Spawn timing and the reduced-motion opt-out** stay as today.
- **Where bugs appear:**
  - the map and the chapter pages (both already pass `bug`);
  - never on quiz pages, as today.
- **Squashing** works as today, and then calls `addItem(kind)`. A small pixel toast near the squash spot reads "+1 HEAL" or "HEAL FULL", and the live region announces the same.
- **Test hook.** A `?bug=gold` query, read only in dev and test builds (`import.meta.env.DEV` or `MODE === 'test'`), forces the variant and a fast spawn. If that doesn't fit cleanly, `startBug` accepts an injected rand and timings, which the e2e drives through a `window.__bq` hook in test mode only.

### 5.3 Lesson bonus

- **On chapter pages:** the first time `.boss-call` (the "▶ FIGHT THE BOSS" section) scrolls into view, an `IntersectionObserver` grants one random item.
  - It runs once per room id, tracked in `bq-lesson-bonus-v1`.
  - A toast says "Lesson complete: +1 SWAP".
  - When that kind is full, it grants the next kind that isn't full. If everything is full, it says "Items full".
- **It does not depend on motion or the mouse:** keyboard and screen-reader users reach that section too.

## 6. Questions

- **Schema** (`src/content.config.ts`, `quizzes`):
  - `options` is exactly 4 non-empty strings;
  - `correct` is an integer from 0 to 3;
  - `explain` is 1–200 characters;
  - `answer` and `hint` are removed;
  - each bank still has `.length(10)` questions.
- **Writing rules** for all 190 questions:
  - Medium to hard. Prefer scenarios ("A page reflects your input inside `<script>var q="…"</script>`. Which input breaks out?") over recall.
  - Exactly one correct option, and it is unambiguous to an expert.
  - The 3 wrong options are plausible: common misconceptions, near-miss payloads, or the right idea in the wrong context.
  - No "all/none of the above". The options are similar in length and style, and no option is a giveaway.
  - Grounded in the chapter's room MDX and the book's chapter; the existing room `sources` may be used. No invented facts or CVEs.
  - `explain` says why the right answer is right, in one sentence and plain words.
  - Ids stay kebab-case and unique within the bank. The order of `correct` in the file doesn't matter, because the runtime shuffles.
- **XP:** progress stays keyed by question id. Old ids count toward the XP cap as today (`solvedIn` caps at bank size), so nobody loses XP.

## 7. Sound and music

- **`src/lib/sound.ts`** gains `slash` and `strike`. `clear` and `gameover` are reworked into the longer `win` / `lose` jingles (the old names are kept as aliases, or every call site is updated). All of them use Web Audio, synthesised like the existing ones:
  - `slash` is a short noise burst with a falling square sweep, about 180 ms;
  - `strike` is a low square thump plus noise, about 220 ms;
  - `win` is a rising arpeggio and a held chord, about 1.4 s;
  - `lose` is a falling minor line, about 1.2 s.
- **Mute** works as today.
- **`src/lib/music.ts`** gains a boss track (`BOSS_TRACK`): a faster, minor, driving loop.
  - Quiz pages set `data-music="boss"` on `<body>` (through `QuizLayout` to `BaseLayout`). When music is on, `startMusic()` plays the boss track there instead of the rotation, without changing the stored rotation index.
  - Other pages keep the rotation.
  - Music stays off by default.

## 8. Build order and tasks

**Phase A, the battle:**
1. Map zoom-out polish (§2).
2. `run.ts` rework plus `items.ts`, plus the `bq-cleared-v1` change in best and score. Pure, with unit tests.
3. The sprite engine, hero and bosses, with their tests and screenshots.
4. The battle UI: island, CSS animations, a11y and reduced motion. It also adds the `slash` / `strike` / `win` / `lose` sounds and the boss music, plus e2e tests.

**Phase B, the questions:**

5–10. Rewrite the banks, one world per task (the 19 banks grouped by world), with the schema switched in the first content task.

Banks must not mix schemas, so the schema change and all the bank rewrites land in **one commit series before Phase A ships**. In practice:
- Task 2 introduces the new `BankQuestion` type and a temporary converter for the old banks (the typed answer becomes the correct option, plus 3 placeholder distractors drawn from other questions' answers in the same bank). This lets the battle be built and tested.
- Phase B replaces all banks and deletes the converter.

**Phase C, items in the world:**

11. Bug variants, drops, toasts, the header inventory chip and the lesson bonus, with e2e tests.
12. Final whole-branch review: check, unit and e2e tests, Lighthouse, axe.

## 9. Constraints (global)

- **The pixel look:** no blur, gradients, `backdrop-filter`, or `border-radius` above 0.
  - `infinite` animations are allowed **only** for the battle idle (boss bob, hero breathe, the blink timer is JS) and the gold bug's sparkle. These are stopped under reduced motion.
  - No other `infinite`.
- **Reduced motion:** the global kill switch plus `matchMedia` checks in JS.
- **Code style:** pure logic in `src/lib` with Vitest tests; the tamper rule (gating lives in state functions); Edit/Write, not sed.
- **Encoding:** `grep -rn "â€\|Ã" src tests` prints nothing.
- **Performance and accessibility:** Lighthouse stays 100 on all four categories, and axe reports 0 violations on the map, a chapter page and a quiz page.
- **Git:** the configured identity, no co-author or AI attribution, never push.

## 10. Testing

- **Unit tests:**
  - `run.ts`: answer, the items, every illegal call, stars by hits, Heal not undoing hits, the Swap pool;
  - `items.ts`: clamping, broken storage, full;
  - `best.ts` cleared;
  - the sprite engine;
  - the bug variant weights and paths (seeded);
  - the lesson-bonus picker.
- **e2e tests:**
  - a right answer gives boss HP −1, the hero's attack class and the ribbon;
  - a wrong answer gives a heart −1, the boss's attack class, the correct option highlighted with its explain text, then NEXT;
  - 50/50 removes two wrong options, and a second item on the same question is refused with a message;
  - Heal adds a heart, and a win after 3 hits shows 0 stars and the level counts as cleared on the map;
  - Swap flashes the old answer, then shows a new question;
  - keyboard 1–4 and focus;
  - reduced motion;
  - the live announcements;
  - squashing a forced gold bug adds a Heal and shows the toast;
  - the lesson bonus is granted once;
  - the map zoom-out timing and a footer that stays put.

## 11. As built

Deviations from the spec above, found while building it.

- **Map zoom-out hold.** The footer-hold sits on `main`, not on `.galaxy`. Holding `.galaxy` did not stop the footer moving, because the title screen reappears above it. The title screen and planets stay hidden while a world is leaving, and focus goes back to the planet only if it was lost.
- **Sprite reference.** `designs3.js` (the approved sprite reference) has a one-character change: the Venom Cobra's drip row ` ........g` became `.........g`, which removes a stray pixel. The golden test still compares against it.
- **Win and lose sounds.** They play after the defeat animations finish, not at the moment of the last answer.
- **Retake draw.** `retakeIds` includes the questions Swap skipped, so they count as already seen.
- **Question ids.** The ids in the rewritten banks are new. `LEGACY_IDS` is kept (never edit it) only to migrate old saves. Ids are unique across the whole site, which is what the content test checks, and renaming one resets that question's solved state.
- **Blur exception.** The world zoom-out blurs as it dissolves (user request); it is the only `blur(` in src, scoped to the `world-zoom-out` keyframes.
- **Long tokens.** Battle text wraps long tokens with `overflow-wrap: anywhere`, which fixed a horizontal overflow on phones.
- **E2E bug hook.** The `?bug=<kind>` hook is compiled in only when the build-time `PUBLIC_E2E` is `1`, which the Playwright web server sets. A normal build leaves it out. This replaces the `DEV` / `MODE === 'test'` gate in §5.2.
- **Item chip.** The header chip shows icons and counts with no "ITEMS" word, and Heal is a heart icon, not a cross. Below 600px the chip sits on its own line under the header row. It is a plain Astro element, not a React island: an inline script fills the counts before first paint and a small module script keeps them live (`items-change` and `storage`).
- **Item buttons.** At count 0 the buttons are dimmed (`is-empty`) instead of using `aria-disabled`, so they still announce why they can't be used.
- **Bug facing.** Bugs flip to face their direction of travel per path segment, using an inner `.bug-face` wrapper animated with `scaleX(±1)`.
- **Boss HP at the end.** On a win the HUD shows boss HP 0 even when questions were missed. During the fight, HP is `total - right`.
- **Swap flash.** While the skipped answer flashes, the new prompt is already shown, and the "Skipped" line sits under the options.
- **Storage reads.** `items.ts` and the cleared list return their in-memory copy only when `getItem` throws or a write failed. Reading a missing key after `localStorage.clear()` gives empty, unlike `best.ts`.
- **Sounds.** The `clear` and `gameover` sounds were replaced by `win` and `lose`. The old `correct` and `wrong` sounds were removed, since nothing plays them any more.
- **Battle state.** It lives in `src/lib/battle.ts` (`Battle`, `startBattle`, `choose`, `advance`, `battleStars`, `useFifty`, `useSwap`, `useHeal`, `endSwap`), not in `run.ts` as `RunState` / `answer` / `next` / `runStars`. `Question` is in `src/lib/questions.ts`.
- **Taunts.** They live in `BOSS_INFO` in `src/lib/sprites/index.ts`, not in `src/lib/bosses.ts`.
- **Boss name.** The server-side boss is "Daemon Crab", not "Daemon Crab Mk II".
- **Arena.** The sky is dark, the ground mid-tone and the horizon strip light, not §3.1's dark ground with a mid-tone horizon.
- **Blink.** Only bosses have a blink variant; the hero has none. The blink layer holds only the eye pixels that change and stacks exactly on the base sprite.
- **Sprite markup.** Sprites are drawn as one `<path>` per colour, not one `<rect>` per run, to keep the quiz page small. The pixel grid from `make()` is unchanged.
- **Reduced motion.** There are no slashes, ribbons or shakes. A right answer stays marked (`is-right`) for 400 ms, then the next question shows; a win sets the boss to its defeated look (`is-defeated`, reduced opacity) before the dialog. Swap still shows the skipped answer for 1.5 s: it is information, not motion.
- **Keys.** Keys 1-4 and A-D work anywhere in the dialog box, including on the item buttons.
- **Bug path.** The green bug now ends with an off-screen exit point, like the blue and gold ones.
- **E2E build.** Playwright builds into `dist-e2e/` (via the `BQ_OUT_DIR` env read by `astro.config.mjs`), so the `?bug=` hook never reaches `dist/`.
- **Live region.** The toast live region is a static `.toast-live` element in `BaseLayout.astro`, so screen readers already know it when the first toast arrives.
