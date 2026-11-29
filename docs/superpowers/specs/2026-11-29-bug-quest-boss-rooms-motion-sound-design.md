# Bug Quest: boss rooms, living background and sound — design

Date: 2026-11-29. Builds on `2026-11-28-bug-quest-redesign-design.md`; everything there still holds unless this spec changes it.

## Why

The user found the finished site "dead". They asked for three things:
- the quiz in its own room, separate from the chapter;
- motion and liveness in the background;
- sound.

Choices made in brainstorming:
- **Quiz:** a separate page for each level, always open.
- **Motion:** sample 1 (drifting sky) and sample 2 (wandering bug), plus "a little punch of modern smooth animations".
- **Day stars:** glowing gold instead of dark gold.
- **Sound:** option A, sound effects only with a mute button. No music.

## 1. Chapter room and quiz room

### Routes
- **Chapter room:** `/rooms/<slug>/`. Move `src/pages/rooms/[slug].astro` to `src/pages/rooms/[slug]/index.astro`; the URL doesn't change.
- **Quiz room:** `/rooms/<slug>/quiz/`, from `src/pages/rooms/[slug]/quiz.astro`. Build one for every room whose `questions > 0`, which today is all 19.

### Content
- **New collection:** `quizzes`, from `src/content/quizzes/*.mdx`. It uses the same `generateId` as `rooms` (`"07-xss.mdx"` → `"xss"`) and the schema `z.object({})`, so there's no frontmatter.
- **The move:** each room's `<Task n={5} title="Check yourself">` block moves to `src/content/quizzes/<same file name>.mdx`.
  - The quiz file holds `import Question from '../../components/Question.tsx';` followed by the `<Question … />` tags exactly as they are. The `Task` wrapper is not carried over.
  - Ids, `room` values, prompts, answers and hints don't change, so saved progress (`bhr-progress-v1`) keeps counting.
- **What's left in the room file:** parts 1–4. The room file's `questions:` frontmatter stays as the level's total.
- **Content test:** `tests/unit/rooms-content.test.ts` changes so that:
  - rooms are numbered 1–4 with the four titles;
  - every room has a quiz file with the same name;
  - the quiz file's `<Question>` count equals the room's `questions:`;
  - ids are unique within a quiz;
  - every `room=` equals the slug;
  - every `<Question>` has `client:visible`;
  - no room file contains `<Question`.
- **`Task.astro`:** drop the `boss` badge, since part 5 no longer exists.

### Chapter room layout (`RoomLayout.astro`)
- **Keeps:** the level strip `◀ MAP · LEVEL N · WORLD W: NAME · ★`, the h1, the summary, the meta line, the slot (parts 1–4), the ethics note, sources, and the previous/next level links.
- **Removes:** `ProgressBar` and `LevelClear`.
- **Adds, after the slot:** a boss call to action, `<a class="btn boss-cta" href="/rooms/<slug>/quiz/">▶ FIGHT THE BOSS</a>`, with the line `<N> questions · +100 XP each` under it (Plex, muted).

### Quiz room layout (new `src/layouts/QuizLayout.astro`)
- **Level strip:** `◀ BACK TO CHAPTER · LEVEL N · BOSS · ★` (Stars island, `aria-label="Breadcrumb"`, same styles as the chapter strip).
- **Heading:** h1 `Boss: <title>`. Under it, the meta line `<N> QUESTIONS · +100 XP EACH` (pixel).
- **Then, in order:** `ProgressBar` (moved here unchanged), the quiz `<Content />` (the questions, in the existing console boxes), and `LevelClear`.
  - `LevelClear` takes the same props as today: next is the next level's chapter room `▶ NEXT: LEVEL N+1`, and Level 19 gets `▶ BACK TO MAP` → `/`.
- **Bottom:** one quiet link, `◀ BACK TO CHAPTER`.
- **Page title:** `Boss: <title> · Bug Quest`.

### Unchanged
Map tiles, CONTINUE, the HUD and Stars all still point to the chapter room, and the scoring rules stay the same.

## 2. Motion

All motion follows the existing reduced-motion kill switch. Each JS effect checks `matchMedia('(prefers-reduced-motion: reduce)')` itself, because CSS can't stop a canvas. Nothing in this section blinks, and no CSS animation uses `infinite`.

### 2a. Drifting sky — every page
- **Placement:**
  - `src/components/Sky.astro` renders `<canvas class="sky" aria-hidden="true">` as the first child of `<body>`.
  - Its `<script>` imports `startSky` from `src/lib/sky.ts`.
  - CSS: `position: fixed; inset: 0; z-index: -1; pointer-events: none; width: 100vw; height: 100vh; image-rendering: pixelated;`.
  - `html` gets `background: var(--bg)` and `body` becomes `background: transparent`, so the canvas shows.
- **Resolution:** the canvas backing store is a third of CSS size, `Math.ceil(innerWidth / 3) × Math.ceil(innerHeight / 3)`, so one canvas pixel is a 3×3 screen pixel. It resizes on `resize`.
- **Night (effective theme dark):**
  - **Far layer:** 1×1 canvas-pixel stars in `#3b3557`, density about 1 per 600 canvas px², drifting left at 2 canvas px/s.
  - **Near layer:** 1×1 stars in `#b9b2d4`, about 1 per 2,400 canvas px², at 6 px/s.
  - **Shooting star:** one every 20–40 s (random), a 6-pixel `#ffcf4a` head-to-`#3b3557` tail streak moving down-left for about 0.8 s.
- **Day (effective theme light):**
  - **Far clouds:** `#e9e1cc` at 3 px/s.
  - **Near clouds:** `#fffaf0` at 7 px/s.
  - **Shape:** a stepped pixel blob 3 rows tall. About 1 cloud per 25,000 canvas px² per layer.
- **Continuity across pages:**
  - Star and cloud positions come from a fixed seed, plus an x-offset of `(Date.now() / 1000) × speed` modulo the width. The sky therefore carries on smoothly when you change page instead of jumping.
  - `.sky` gets `view-transition-name: sky` with no animation (see 2c).
- **Loop:**
  - `requestAnimationFrame`, drawing at most every 33 ms (about 30 fps).
  - Stops on `visibilitychange` to hidden and starts again when visible.
  - Redraws immediately when the theme changes: a `MutationObserver` on `<html data-theme>` plus the `prefers-color-scheme` change event.
- **Reduced motion:** draw one still frame and never call `requestAnimationFrame`. No shooting star. Set `data-still` on the canvas so tests can check this mode.
- **Testable pieces** (exported from `sky.ts`):
  - `makeField(seed, w, h, density)`, which returns points and is deterministic;
  - `offsetAt(timeMs, speed, w)`;
  - `startSky(canvas, win = window)`, which returns `stop()`.

### 2b. Wandering bug — home page and chapter rooms only
- **Placement:**
  - `src/components/Bug.astro` with a script that imports `startBug` from `src/lib/bug.ts`.
  - BaseLayout takes a prop `bug?: boolean`, default `false`. `index.astro` and the chapter room pass `bug`; the quiz room doesn't.
- **Element:**
  - `<button class="wander-bug" type="button" tabindex="-1">` (the `aria-hidden` sits on its host strip), made of an inline 8×7 pixel bug (SVG `shape-rendering="crispEdges"`, body `var(--action)`) at 4× (32×28 px).
  - The bug lives in a fixed, clipped, 48 px-tall `.bug-host` strip along the bottom (`aria-hidden="true"`, `pointer-events: none`, `overflow: hidden`, so it can never cause page scroll). The `button` (`tabindex="-1"`, `pointer-events: auto`) is positioned inside it.
  - The squash bits fly ±28 px horizontally and ±16 px vertically so all eight stay inside the strip. `pointerdown` is prevented so clicking doesn't move focus.
- **Schedule:**
  - The first bug appears 10–20 s after load, then a new one every 25–45 s after the previous one leaves. Never more than one at a time.
  - Timing uses `setTimeout`, so tests can drive it with Playwright's `page.clock`.
- **Crawl:**
  - CSS `translateX` from `-40px` to `calc(100vw + 40px)` over 16 s, `linear`, one iteration. Direction is random: half the bugs go right to left, flipped with `scaleX(-1)`.
  - The legs alternate between two frames every 150 ms (`steps(2)` with an iteration count equal to 16 s ÷ 0.3 s, rounded: 53).
  - The element is removed on `animationend`.
- **Squash, on click or tap:**
  - The bug stops (`animation-play-state: paused`) and flattens (`scaleY(0.3)` over 120 ms).
  - Eight 4×4 gold squares (`var(--star-fill)`) burst out over 400 ms.
  - The `squash` sound plays and the element is removed after 450 ms.
  - No points and no progress change.
- **Reduced motion:** `startBug` does nothing at all.
- **Tab hidden:** pending timers are cleared on `visibilitychange` to hidden and restarted when visible.

### 2c. Smooth modern touches
- **Page transitions:**
  - Add `@view-transition { navigation: auto; }` to `global.css`. This is the browser's own cross-document view transitions, with no library; unsupported browsers navigate normally.
  - The moving content is the named groups `page` (`#main`) and `page-foot` (`.site-footer`), not `root`. Their old image fades out and moves up 8 px over 180 ms; their new image fades in from 8 px below over 220 ms. Both use `cubic-bezier(0.2, 0.8, 0.2, 1)`.
  - This is because named groups paint above `root`, so animating `root` left the sky drawn over the content.
  - `.site-header` gets `view-transition-name: site-header` and `.sky` gets `view-transition-name: sky`. `root`, `site-header` and `sky` don't animate (`animation: none`), so the background, bar and sky stay still while the page content moves.
  - `site-header` gets `z-index: 1` so the bar stays on top of the page groups, which come later in paint order.
  - Inside `@media (prefers-reduced-motion: reduce)`, all of these get `animation: none`.
- **Map tiles rise in:**
  - On the home page, each `.level-tile` plays `rise` once: opacity 0 → 1 and `translateY(12px)` → 0 over 420 ms, `cubic-bezier(0.34, 1.56, 0.64, 1)`, fill mode `backwards`. It's `backwards` rather than `both` so the hover and focus lift can move the tile after the rise ends.
  - It's staggered by `animation-delay: calc(var(--i) * 30ms)`, where `--i` is the tile's index across the whole map.
- **Tile hover and focus lift:** `transform: translate(-3px, -3px)`, with the hard shadow growing from 5px to 8px, over 180 ms using the same spring curve. This is in addition to the existing focus ring.
- **XP roll-up:**
  - When the HUD's XP changes after mount, the shown number counts from the old value to the new one over 600 ms, ease-out, via `requestAnimationFrame`. It keeps the `XP 00000` padding.
  - The first render after hydration jumps straight to the value with no roll.
  - With reduced motion, it jumps.
  - Screen readers get only the final value: the rolling digits are `aria-hidden`, and a `sr-only` span holds `<final> XP` (for example "100 XP").
- **Progress blocks:** a block that changes to filled plays `pop` once, scale 0.6 → 1.15 → 1 over 260 ms.
- **Stars:** a star that becomes filled while you watch plays `pop`, scale 0 → 1.3 → 1 over 320 ms, spring curve. The level-clear star pop already exists and stays.
- **Buttons:** `.btn` gets `transition: transform 90ms ease-out, box-shadow 90ms ease-out`, so the existing `:active` press glides instead of snapping.

### 2d. Glowing gold stars
- **New tokens:**
  - `--star-fill`: night `#ffcf4a`, day `#ffc93c`.
  - `--star-edge`: night `transparent`, day `#7a5a00`.
  - `--star-glow`: night `rgba(255, 207, 74, 0.45)`, day `rgba(255, 201, 60, 0.6)`.
- **Filled star glyphs** (in `Stars`, `LevelTile` and `LevelClear`):
  - `color: var(--star-fill)`;
  - `text-shadow`: four 1 px offsets in `var(--star-edge)` (±1px x, ±1px y) for the outline, then `0 0 6px var(--star-glow)` for the glow.
  - The outline keeps day stars at least 3:1 against the cream (WCAG 1.4.11).
- **Unchanged:** `--star` stays as it is for gold *text* such as labels. Empty stars stay as they are.
- **Exception:** this text-shadow glow is the one deliberate exception to the "no glow" look, by user request. No `blur()` filter and no `box-shadow` glow anywhere.

## 3. Sound effects

### Module: `src/lib/sound.ts`
- **Exports:**
  - `play(name: 'click' | 'correct' | 'wrong' | 'squash' | 'clear'): void`;
  - `isMuted(): boolean`;
  - `setMuted(muted: boolean): void`;
  - `subscribeMuted(fn: (muted: boolean) => void): () => void`.
- **Storage:** localStorage key `bq-sound`, values `'on'` and `'off'`; missing means on. Every storage access is wrapped in try/catch.
- **Audio setup:**
  - Make one `AudioContext`, lazily, on the first `play`, then `resume()` it.
  - If `AudioContext` is missing or throws, `play` does nothing and never throws.
  - A master `GainNode` sits at 0.3.
- **The sounds** (synthesised square or triangle oscillators, each with a 5 ms attack and an exponential release):
  - `click`: square, 880 Hz, 40 ms.
  - `correct`: square, 660 Hz for 70 ms, then 990 Hz for 110 ms.
  - `wrong`: triangle, 220 Hz falling to 140 Hz over 160 ms.
  - `squash`: a 60 ms white-noise burst (from an `AudioBuffer`) through a 1,200 Hz lowpass, plus square 180 → 90 Hz over 90 ms.
  - `clear`: square arpeggio 523, 659, 784 and 1,047 Hz, 90 ms each, with the last held for 260 ms. It starts 0.2 s late so it follows the final answer's `correct` blip.
- **When muted:** `play` returns before touching audio.

### Where sounds play
- **`click`:** one delegated `click` listener in BaseLayout's script (`document.addEventListener('click', …)`), for clicks whose target is inside any of these:
  - `.btn`;
  - `.theme-toggle`;
  - `.sound-toggle` (after the state flips, so turning sound on gives a blip);
  - `.task > summary`;
  - `.flow-controls button`;
  - `.link-button`.
  - It skips `button[type="submit"]` inside `.question`, because those get correct or wrong instead.
- **`correct` and `wrong`:** `Question.tsx`, on submit. Hint and Reveal are `.link-button`s, so they get only the ordinary `click`.
- **`squash`:** `bug.ts`.
- **`clear`:** `LevelClear.tsx`, when `fresh` becomes true (the same moment the star pop and sparkle start).

### Mute button
- In the header, right before the theme toggle:
  - `<button class="sound-toggle" type="button" aria-pressed="true|false" aria-label="Sound">`.
  - `aria-pressed="true"` means sound is on.
  - It renders a pixel speaker: an inline SVG, 16×16 grid, `crispEdges`, `currentColor`. With sound on it has two wave bars; when muted it has an ✕.
- **Same box as the theme toggle:** both switches are a 2rem square. The header gap becomes 0.5rem, and below 360 px the wordmark drops to 0.75rem, so the row still fits at 320 px. The 320 px and 375 px header tests check that no two of the wordmark, the HUD items and the two switches overlap.
- **Startup:** the initial state comes from `isMuted()` in an inline script, so the icon is right before paint.

## 4. Testing

### Unit (Vitest, jsdom)
- **`sound.test.ts`:**
  - starts unmuted;
  - `setMuted(true)` stores `'off'` and `isMuted()` returns true;
  - a muted `play` never builds an `AudioContext`;
  - `play` with no `AudioContext` global doesn't throw;
  - storage that throws is tolerated;
  - subscribers get called.
- **`sky.test.ts`:**
  - `makeField` is deterministic for a seed and respects density;
  - `offsetAt` wraps within `[0, w)`;
  - under reduced motion `startSky` draws once and never calls `requestAnimationFrame`.
- **`bug.test.ts`:** under reduced motion `startBug` schedules nothing; otherwise it schedules one bug within 10–20 s, using fake timers.
- **`rooms-content.test.ts`:** as in section 1.

### End-to-end (Playwright)
- **All rooms:**
  - every chapter room (19) has no `.question` and has `a.boss-cta` linking to `/rooms/<slug>/quiz/`;
  - every quiz room (19) has the right number of `.question` forms, a `role=progressbar`, and is phone-safe (no horizontal scroll at 375 px).
- **Progress still counts:** seed the old-format progress for a room, then the quiz room shows LEVEL CLEAR and the map tile shows 3 stars.
- **Existing tests:** the level-clear, wrong-answer, Reveal and Level 19 BACK TO MAP tests move to the quiz room URL.
- **Mute:** clicking `.sound-toggle` flips `aria-pressed` and survives a reload.
- **Bug:** with `page.clock`, fast-forward 20 s on the home page, and `.wander-bug` appears. Clicking it removes it within 1 s. The quiz room never shows a bug.
- **Reduced motion:** no `.wander-bug` after fast-forwarding 60 s, and the sky canvas exists but `startSky` reports still mode (`data-still` on the canvas).
- **Header at 320 px:** the no-overlap test covers `.hud-item`, `.sound-toggle` and `.theme-toggle`.
- **Checks to keep:** `npm run check` 0/0/0, all unit tests, all e2e. Lighthouse accessibility 100 in day; axe 0 violations in both themes on home, a chapter room and a quiz room.

## Out of scope
- Music.
- Gating the quiz behind reading.
- Points for squashing bugs.
- Landscape strips and the other living-UI ideas not picked (bobbing tile, idle pulse).
