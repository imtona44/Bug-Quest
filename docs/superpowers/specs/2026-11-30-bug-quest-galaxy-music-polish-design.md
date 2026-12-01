# Bug Quest: galaxy map, music, one-try answers and motion polish — design

Date: 2026-11-30. Builds on `2026-11-29-bug-quest-boss-fights-design.md`; everything there still holds unless this spec changes it.

## What the user asked for, and the decisions
1. **"Revealing answer when they are wrong."** Decided: one try per question. A wrong answer costs a heart, shows the right answer and moves on (via ▶ NEXT), exactly like Reveal.
2. **Background music that fits the theme.** Decided:
   - A rotating playlist of 5 chiptune tracks: the three samples (Starmap, Adventure, Deep space) plus two new ones.
   - A ♪ button in the top bar, **off** by default, remembered.
   - This replaces the earlier "sound effects only" choice.
3. **Animate the pressing, the pop-up and the icons.** Decided:
   - buttons squash when pressed;
   - a lost heart jolts and fades;
   - the pop-up's stars spin in;
   - the pop-up bounces up from below;
   - the ↻ in RETAKE spins.
4. **The footer must not ride up on short pages.** Decided: a sticky footer, so the page fills at least the screen height.
5. **Clicking "BUG QUEST" plays the pixel transition.** Decided: the transition also runs for plain clicks on links to the map (`/`).
6. **On GAME OVER, keep the question visible behind the pop-up with its answer revealed.** Decided: the question you lost on stays in place, dimmed by the dialog backdrop, with "Answer: …" shown.
7. **Worlds as planets, not cards.** Decided: a merge of the sampled options C and B.
   - **Overview:** six big labelled pixel planets ("WORLD 1" … "WORLD 6").
   - **Zoom:** clicking one zooms into that planet's surface view, where the world's levels are numbered stops along a dotted path over the planet's horizon.

## 1. One try per question (`src/lib/run.ts`, `BossFight.tsx`)
- **`answer()`:** a wrong answer now returns `{ ...s, hearts: s.hearts - 1, phase: hearts === 0 ? 'over' : 'revealed' }`.
  - The question is missed (`right` unchanged).
  - The tamper rule is unchanged: anything outside `asking` is ignored.
- **UI after a wrong answer:**
  - the feedback reads "✗ Not quite." plus "Answer: `<answer[0]>`";
  - ▶ NEXT appears and gets focus;
  - the live region says "Wrong. The answer is `<answer[0]>`. N hearts left." (or "Game over. The answer was `<answer[0]>`.");
  - the `wrongTries` state and the "try again" text go away.
- **Stars are unchanged:** a clear gives stars equal to the hearts left.

## 2. GAME OVER keeps the question (`BossFight.tsx`)
- When `phase === 'over'`, the question form keeps rendering in a disabled state:
  - class `is-over`;
  - the input shows what was typed;
  - "Answer: `<answer[0]>`" is shown;
  - no tools, no ▶ NEXT.
- The GAME OVER dialog opens over it, and the dialog backdrop dims it. After Esc, the results strip sits below the form.

## 3. Motion polish
All motion is off under reduced motion: the existing kill switch plus each JS check.
- **Buttons:**
  - `.btn`, `form button[type='submit']` and the header switches get `:active` = `transform: translateY(4px) scale(1.04, 0.92)`, with no shadow;
  - the existing 90 ms transition gives the squash;
  - `.link-button` stays flat.
- **Lost heart:**
  - In the boss status line, each heart renders as its own `<span>`.
  - The heart lost by the latest wrong answer or Reveal gets class `is-losing`, which plays `heart-lose`: 520 ms, scale 1.4 with a −12° rotate, a ±4 px shake, ending in the lost colour.
  - After that it's a plain `♡`.
- **Pop-up bounce:** `.run-box` replaces `run-pop` with `run-bounce`:
  - from `translateY(40px) scale(0.5) rotate(-6deg)`, opacity 0;
  - to `translateY(-6px) scale(1.06) rotate(2deg)` at 60%;
  - to `translateY(2px) scale(0.98)` at 80%;
  - to rest at 100%;
  - 700 ms, `cubic-bezier(0.34, 1.56, 0.64, 1)`.
- **Star spin-in:** the pop-up's earned stars replace `run-star` with `run-star-spin`: `scale(0) rotate(-180deg)` → `scale(1.3) rotate(15deg)` at 70% → rest, over 700 ms. The 360 / 480 / 600 ms stagger is kept.
- **RETAKE arrow:**
  - The ↻ is wrapped in `<span class="retake-arrow" aria-hidden="true">`. The accessible name stays "↻ RETAKE", so the text is unchanged.
  - On hover or focus-visible the arrow turns once (`spin-once`, 500 ms, `rotate(-360deg)`).
  - On click it turns once, and the retake runs 250 ms later, or at once under reduced motion.

## 4. Sticky footer (`global.css`, `BaseLayout.astro`)
- `body { min-height: 100vh; min-height: 100dvh; display: flex; flex-direction: column; }`
- `main.wrap { flex: 1 0 auto; width: 100%; }`
- The fixed sky, wipe and bug strip are unaffected.

## 5. Pixel transition to the map (`src/lib/wipe.ts`)
- `isChapterPath` stays.
- Add `isWipePath(path) = isChapterPath(path) || path === '/'`, and use it in the click handler. That covers the brand, "◀ MAP" and "▶ BACK TO MAP".
- The same-page guard still skips `/` → `/#world-…` on the map itself.

## 6. Music (`src/lib/music.ts`, a ♪ button in the header)
- **Storage:** key `bq-music`, values `'on'` / `'off'`. Missing means **off**. try/catch with a memory fallback, the same pattern as `sound.ts`.
- **Button:** `<button class="music-toggle" type="button" aria-pressed="false" aria-label="Music">` with a pixel ♪ SVG (`crispEdges`, `currentColor`; a strike-through when off).
  - It sits before the sound switch.
  - The initial state comes from an inline script before paint, like the sound switch.
  - It's part of the click-sound delegation.
- **Engine:**
  - Web Audio, its own `AudioContext` created lazily, master gain 0.08 (quieter than effects).
  - Every track is 16 lead steps (eighth notes) plus 8 bass steps, with an optional pad. Each track plays 8 loops, then the playlist moves to the next track.
  - The current track index is kept in sessionStorage `bq-music-track`, so the next page continues with the same track from its start.
  - **The five tracks:**
    - 0 Starmap: 84 bpm, triangle;
    - 1 Adventure: 132 bpm, square;
    - 2 Deep space: 60 bpm, sine plus pad;
    - 3 Moon base: new, 96 bpm, triangle, a minor pentatonic walk;
    - 4 Bug hunt: new, 112 bpm, square, a syncopated minor groove.
  - All tracks are original note lists defined in `music.ts`.
- **Browser autoplay rules:** after a page loads with music on, it starts at the first `pointerdown` or `keydown` on that page (or at once if the browser already allows audio).
- **Pausing:** the context is suspended while the tab is hidden and resumed when visible.
- **Muting:** music ignores the Sound switch, because the two switches are independent. Reduced motion doesn't affect it.
- **Header fit with three switches:**
  - below 420px the "cleared" word is visually hidden (screen readers still read it);
  - below 360px the HUD moves to its own full-width row under the wordmark, aligned right.
  - The 375px one-row test still holds for the wordmark, the XP and the three switches. The 320px test asserts no overlap only.

## 7. Galaxy map (`src/pages/index.astro`, `src/components/PixelPlanet.astro`, `src/components/WorldView.astro`)
- **Overview** (`<div id="map" class="galaxy">`, `<h2>` "THE MAP" visually hidden):
  - `<ul class="planets">` holds 6 items, 3 columns on desktop and 2 on phones.
  - Each item is `<a class="planet-link" href="#world-<id>">` containing:
    - a `PixelPlanet` (an SVG about 120 px wide on desktop);
    - `WORLD N` (pixel font);
    - the world's label (Plex);
    - the world's star total (`Stars` island).
  - Accessible name: "World N: <label>". The star total adds "x/y stars".
  - Hover and focus lift the planet (translateY(-4px) plus the drop shadow growing).
- **World view** (`<section class="world" id="world-<id>" aria-labelledby="world-<id>-title" tabindex="-1">`):
  - Hidden unless it's the URL target: CSS `.world { display: none } .world:target { display: block }`, plus `.galaxy:has(.world:target) .planets { display: none }`.
  - It contains:
    - a "◀ ALL WORLDS" link to `#map`;
    - the h2 `World N: <label>`;
    - the blurb;
    - the surface: a large `PixelPlanet` horizon, the top arc of a big planet as an SVG across the panel;
    - `<ol class="level-path">` with one stop per level.
  - **Each stop** is `<a class="level-tile" href=level.href>` (keeping the class name) containing:
    - the number badge;
    - the sr-only "Level N:";
    - an `<h3>` with the title;
    - the meta line;
    - a `Stars` island.
  - **Stop styles:** gold for ★★★ and the red outline for the next level, via the existing `:has([data-stars='3'])` and `:has([data-next])` rules.
  - **Stop layout:**
    - Desktop: stops sit absolutely along an arc (`--x`, `--y` set inline from their index) and are joined by a dotted path (an SVG polyline behind them).
    - Phones (<640px): stops flow in a vertical zig-zag, alternately left and right, with the dotted path as a dashed left border.
- **Zoom:** `.world:target` plays `world-zoom`: `scale(0.25)` and opacity 0 → 1, 500 ms, `cubic-bezier(0.2, 0.8, 0.2, 1)`, with `transform-origin` at that planet's position in the overview (`--ox` / `--oy` set inline). There's no animation under reduced motion.
- **Navigation:** this is pure hash navigation, so Back/Forward and deep links (`/#world-injection`) work, and it works without JS.
- **Focus:** a tiny module script, on `hashchange` and on load with a hash, focuses the target `.world`'s h2 (tabindex -1) or, for `#map`, the planet link of the world just left.
- **Pixel planets** (`PixelPlanet.astro`, server-rendered SVG, no JS):
  - Inputs: `seed`, `palette` (3 colours), `radius`, an optional `ring`, and `crop` (`'full' | 'top'`).
  - It draws a lit sphere with bands and craters from a seeded PRNG.
  - Rows are emitted as horizontal run rects (one `<rect>` per same-colour run), with `shape-rendering="crispEdges"` and `aria-hidden="true"`.
  - Each world has a fixed palette:
    - 1 teal;
    - 2 gold;
    - 3 red;
    - 4 lavender with a ring;
    - 5 sand;
    - 6 green.
- **CONTINUE** still links to the chapter room. The title screen is unchanged above the map.

## 8. Testing
- **Unit tests:**
  - `run.test.ts`: a wrong answer gives `revealed` and costs a heart; the third miss gives `over`.
  - `music.test.ts`: default off; storage; the rotation index; a scheduler that starts notes on a fake context and builds nothing while off; and no throw without Web Audio.
  - `wipe.test.ts`: `isWipePath`.
  - `planet.test.ts`: the run-length rect builder covers every pixel of the disc exactly once and is deterministic for a seed.
- **e2e:**
  - Rewrite the hearts tests for one-try: a wrong answer shows "Answer:" and NEXT and costs a heart, and `playRun(misses)` clicks NEXT after each miss.
  - GAME OVER keeps the form with "Answer:" behind the dialog.
  - A RETAKE arrow element exists.
  - Footer: on `/rooms/basics/quiz/` at 1280×900 the footer's bottom equals the viewport bottom when the content is short.
  - The brand click from a chapter arrives with a wipe.
  - Music: the toggle flips `aria-pressed` and persists, and it's off by default.
  - Galaxy: the overview shows 6 planet links; clicking World 3 shows its section, with every level link; "◀ ALL WORLDS" returns; `/#world-method` deep-links; reduced motion means no zoom animation.
  - The existing home, continue, PLAY AGAIN and star tests navigate into the right world first (for example `goto('/#world-basics')`).
- **The quality bar holds:** check 0/0/0; Lighthouse accessibility 100 (day) on `/`, `/#world-injection`, `/rooms/xss/` and `/rooms/xss/quiz/`; axe 0 violations in both themes, including the GAME OVER dialog and a world view.

## 9. As built (notes, 2026-12-01)
- **Lost answer in the pop-up:** RunSummary takes `lostAnswer` and shows "The answer was: <answer>" at GAME OVER, because the dialog covers the form's answer line on common viewports. A form that ended in a miss also gets `is-missed` (red border), alongside `is-revealed` / `is-over`.
- **RETAKE:** a second press during the 250 ms spin is ignored, and the timer is cleared on unmount, so Esc or a wipe during the spin cancels the retake. Press and hover use two identical keyframes (`spin-press`, `spin-once`), so the press spin restarts after a hover spin.
- **Map breakpoints:**
  - The stops switch to the zig-zag at ≤900px, not <640px, because five-level worlds are too cramped in a row below 900px.
  - The overview is 2 columns at ≤640px and 3 above.
- **Stops:**
  - x runs 14–86% and y 10–46% along a sine arc, and each card hangs under a square marker.
  - The horizon is 160% wide, offset −30%, and clipped by `.surface` (`overflow-x: clip`).
- **Stars in level stops are `client:idle`:** closed worlds are `display: none`, so `client:visible` would never hydrate them before the world opens.
- **Skip link on `/`:** it is intercepted and focuses `<main>` directly, because a `#main` hash would drop `:target` and close an open world. `#main:focus` has no outline there.
- **Focus:**
  - The script gives the world's h2 `tabindex=-1` when it focuses it.
  - Back to the bare `/` (or `#map`) refocuses the last planet, remembered in sessionStorage `bq-last-world`.
- **Zoom origin:** `--ox` / `--oy` assume the 3-column grid (16/50/84%, 25/75%), so the origin is approximate, and loosest on 2-column phones.
- **Planets:**
  - `ring` became `feature` (`WORLD_FEATURES` in `tracks.ts`: polar, gas, dense, ring, dunes, continents), plus `cropRows` for horizons.
  - Each seed gets its own light angle and a `#120f1f` night side, and World 6 has a moon.
  - Planets are `min(100%, 160px)` wide, with a hard 2px drop-shadow outline (no blur) and a pad of 10.
  - The visible "WORLD N" is aria-hidden; the link's name comes from an sr-only "World N: ".
- **Music start:** it tries at load (unless the tab is hidden), then on every `pointerdown`, `pointerup` (touch activation lands on pointerup) and `keydown` until the context is running.
- **Music stop:** it fades the master gain and cuts every scheduled oscillator, so a quick off→on doesn't replay queued notes.
- **Music across tabs:** turning it off in another tab stops this tab; turning it on elsewhere only syncs the switch.
- **Header:** below 420px only the word "cleared" is hidden. Below 360px the HUD takes its own row (`order: 3; flex-basis: 100%`).
