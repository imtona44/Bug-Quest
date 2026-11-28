# Bug Quest redesign: design

Date: 2026-11-28. Status: approved in brainstorming. The written spec is waiting for the user's review.

## Goal

The site is currently called "Bug Hunting Rooms". This redesign makes it look and feel like a retro 8-bit game, under the new name **Bug Quest**:

- each book chapter becomes a level;
- each topic group becomes a world;
- a light game layer adds stars, XP and a level-clear moment.

All content, every URL and the saved progress stay as they are.

## Decisions (from the user)

| Topic | Decision |
|---|---|
| Game depth | The look plus a light game layer: a level-select map, stars and XP. All levels stay open, with no locking. |
| Style | **8-bit console** (mockup A): a dark night-sky base, cream panels, hard shadows and pixel type for headings only. |
| Home layout | **World-select grid:** each world is a heading followed by a grid of level tiles. |
| Stars | Based on correct answers. 1★ for at least 1 correct, 2★ for at least half, 3★ for all (cleared). Each correct answer is worth 100 XP. Revealing an answer earns nothing. |
| Level page | All five parts stay on one page as open-and-close panels. Part 5 gets a "BOSS" badge. |
| Themes | **Night** (the default dark look) and **Day** (a cream background). The switch stays and follows the device setting by default. |
| Level clear | A banner, stars that fill in once and a short pixel sparkle that plays once. Under reduce-motion it is static. |
| Name | **Bug Quest**, with the tagline "Learn how real websites get hacked". |

These are never used anywhere: glass, glow, blur shadows, gradients, purple, emoji labels, and any looping or blinking motion.

## Approach

The current Astro site is reskinned in place:

- design tokens are replaced;
- the existing components are restyled;
- a few small new components are added.

The following were rejected:

- NES.css, because it looks generic, is hard to adapt to Day, and has accessibility gaps;
- a canvas game map, because it costs much more, screen readers can't use it, and a grid doesn't need it.

## Visual system

### Tokens (`src/styles/global.css`)

**Night (default):**

| Token | Value | Use |
|---|---|---|
| `--bg` | `#1d1a2f` | page background |
| `--surface` | `#2a2542` | dark tiles, closed panels |
| `--shadow` | `#0e0c1a` | hard offset shadows, top-bar background |
| `--ink` | `#f4efe1` | text on dark |
| `--muted` | `#b9b2d4` | secondary text on dark (8.4:1) |
| `--card` | `#f4efe1` | cream panels (open task panels, level card) |
| `--card-ink` | `#1d1a2f` | text on cream |
| `--card-muted` | `#4f4868` | secondary text on cream (7.4:1) |
| `--action` | `#c4412b` | primary buttons, "you are here" (white text 5.1:1) |
| `--action-shadow` | `#7d2617` | the button's under-edge |
| `--gold` | `#ffcf4a` | stars, XP, cleared tiles, on dark (11.5:1) |
| `--world` | `#7fd1c7` | world labels, on dark (9.6:1) |
| `--good` | `#1f7a4a` | "✓" text on cream (4.6:1) |
| `--bad-on-dark` | `#ff8a73` | "✗" text on dark (7.4:1) |
| `--bad-on-card` | `#b83c27` | "✗" text on cream (4.9:1) |

**Day:** the base flips to cream and the panels to white-cream.

| Token | Value |
|---|---|
| `--bg` | `#f4efe1` |
| `--surface` | `#e9e1cc` |
| `--shadow` | `#1d1a2f` |
| `--ink` | `#1d1a2f` |
| `--muted` | `#4f4868` |
| `--card` | `#fffaf0` |
| `--card-ink` | `#1d1a2f` |
| `--card-muted` | `#4f4868` |
| `--world` | `#1f6f68` (5.2:1) |
| `--gold` | stars `#d9a400` with a 2px ink outline (graphic, not text) |
| gold text | `#7a5a00` (6.1:1 on `#fffaf0`) |

`--action`, `--good` and `--bad-on-card` are unchanged in Day.

**Rules:**

- Every text and background pair must reach at least 4.5:1, or at least 3:1 for graphics and large text.
- The plan rechecks every pair that is actually used.
- The existing theme mechanism stays: `data-theme`, the `bhr-theme` key and the follow-device default.

### Type

- **Press Start 2P** (pixel). It is used for:
  - the wordmark;
  - level and world numbers;
  - h1 to h3;
  - labels;
  - buttons;
  - the top bar.

  It is never smaller than 10px and never used for paragraphs.
- **IBM Plex Sans** is used for body text, questions and attack-flow captions. **IBM Plex Mono** is used for code.
- All three are self-hosted through `@fontsource/*` (SIL OFL), with no Google Fonts requests.

### Shapes and motion

**Shapes:**

- `border-radius: 0` everywhere;
- 3px borders;
- hard offset shadows, for example `5px 5px 0 var(--shadow)`, with no blur;
- buttons have a 4px under-edge (`box-shadow: 0 4px 0 var(--action-shadow)`) and move down 4px on `:active`;
- focus is a visible 3px outline with an offset.

**Motion:** only two things animate.

1. A button moving down when it is pressed.
2. The level-clear sequence. It plays once and does not repeat.

Both are disabled under `prefers-reduced-motion: reduce`.

## Levels and worlds

**Levels:**

- The level number is the room's position in `order` sort, starting from 1. This makes level N equal to book chapter N.
- Level 1 is Bug Bounty Basics (chapter 1).
- Level 19 is Finding Bugs & Writing Reports (chapters 19 and 20).

**Worlds:** they come from the existing tracks. `src/lib/tracks.ts` gains `world` (a number) and keeps its `id`, so the content schema is unchanged.

| World | Track id | Name | Levels |
|---|---|---|---|
| 1 | basics | Start Here | 1 |
| 2 | client-side | Client-Side Tricks | 2–5 |
| 3 | injection | Injection | 6–9 |
| 4 | server-side | Server-Side | 10–14 |
| 5 | logic | Logic & Access | 15–18 |
| 6 | method | The Hunter's Method | 19 |

## Pages

### Top bar (every page, `BaseLayout`)

The top bar contains:

- the **BUG QUEST** wordmark, which links home;
- the `Hud` island: total XP and levels cleared, for example `XP 01250 · 6/19`;
- the day/night switch.

**Before progress loads:** the server renders `XP 00000 · 0/19` at a fixed width, so nothing shifts.

**On a phone:** the wordmark, XP and switch stay, and the cleared count may wrap below.

### Home (`src/pages/index.astro`)

1. **Title block:**
   - the large wordmark;
   - the tagline "LEARN HOW REAL WEBSITES GET HACKED";
   - two plain sentences: read the idea, watch the attack, beat the boss;
   - the `ContinueButton` island.

   **Continue button:**

   | State | Label | Goes to |
   |---|---|---|
   | No progress (also the server render) | `▶ START` | Level 1 |
   | Some progress | `▶ CONTINUE: LEVEL N` | the first level with fewer than 3★ |
   | Everything cleared | `▶ PLAY AGAIN` | Level 1 |

2. **Safety note and book credit:** unchanged.
3. **Worlds**, in order. Each world has a heading made of:
   - the world number and name;
   - the blurb;
   - a `Stars` total such as `★ 7/12`.

   A grid of `LevelTile`s follows the heading. Each tile is a plain link to `/rooms/<id>/` and shows:
   - a pixel number badge;
   - the title (h3, the exact room title);
   - the difficulty;
   - the minutes;
   - a `Stars` island (0–3).

   Tile states:
   - cleared tiles are gold-tinted;
   - the "continue" level is outlined.

   Grid columns: auto-fill, minimum about 220px. That gives 1 column on a phone, 2 on a tablet and 3–4 on a desktop. A minimum of about 220px keeps long titles such as "Insecure Direct Object References (IDOR)" readable. There is no horizontal scroll.
4. **Footer:** unchanged.

### Level page (`RoomLayout` and `src/pages/rooms/[slug].astro`)

- **Strip:** `◀ MAP · LEVEL 7 · WORLD 3: INJECTION · ★★☆`.
- **Title:** in pixel type.
- **Meta line:** `MEDIUM · 25 MIN · BOOK CHAPTER 7`. For Level 19 it reads `BOOK CHAPTERS 19–20`.
- **`ProgressBar`:** restyled as pixel blocks, one per question, filled gold when that question is solved, labelled "+100 XP each". Its existing accessible text is kept.
- **`Task.astro`:**
  - a pixel number badge;
  - cream panels with 3px borders;
  - closed panels use `--surface`.

  The task with `n === 5` also shows a `BOSS` badge in front of its title, while the title text stays "Check yourself". The MDX files are not changed.
- **`AttackFlow`:** CSS-only restyle with square actor boxes, pixel Prev/Next buttons and the new colors. Behavior, validation and phone auto-scroll are unchanged.
- **`Question`:** a dark "command box" panel.
  - It has a cream input and a pressable `ENTER` button.
  - A correct answer shows `✓ +100 XP`. A wrong answer shows `✗ Try again`.
  - Reveal stays and earns no XP.
  - The aria-live text and focus behavior are unchanged.
- **`LevelClear` island**, placed after the Task 5 panel. It renders when solved equals the room's question count.
  - **Contents:**
    - a `LEVEL CLEAR!` heading;
    - 3 stars;
    - XP earned, which is questions × 100;
    - a pixel sparkle;
    - `▶ NEXT: LEVEL N+1` (on Level 19 this is `▶ BACK TO MAP`).
  - **Animation:** it runs only if the clear happened in this page view, meaning it moved from not-cleared to cleared after mount. Visiting a level that was already cleared shows the static, finished state.
  - **Screen readers:** a polite live region announces "Level clear".
  - **Reduce-motion:** static.
- **Bottom of the page:** the ethics note and sources stay. Previous/next become pixel buttons, `◀ LEVEL 6` and `LEVEL 8 ▶`.

### Sparkle asset

- It is made once with the pixelfx skill, for example a pickup or sparkle effect recolored to the gold/cream palette.
- It is exported as a small transparent PNG sprite sheet in `public/fx/`.
- It is played by CSS `steps()` as a single 1.4s run: the row axis runs once (`animation-iteration-count: 1`, `forwards`, ending on a blank frame) and the column axis repeats once per row inside that run, so the effect never loops.
- No pixelfx code ships with the site. The effect's license (MIT) is credited in the README.

### Other

- `SITE_NAME` becomes `'Bug Quest'`, and page titles follow it.
- `public/favicon.svg` is replaced with a simple pixel bug drawn on a 16×16 grid.
- Not changed:
  - the `/rooms/...` URLs;
  - the `bhr-progress-v1` format;
  - the content collection schema;
  - the room MDX.

## Code units

- **`src/lib/score.ts`:** pure functions with no DOM access. All of them treat missing progress as empty.
  - `starsFor(solved: number, total: number): 0|1|2|3`. It caps `solved` at `total`, and `total` 0 gives 0.
  - `xpFor(progress, rooms)`: 100 × solved per room, capped per room at its question count.
  - `worldStars(progress, rooms, trackId): { got, max }`.
  - `levelNumber(rooms, id)`.
  - `continueLevel(rooms, progress)`: returns the id of the first level with fewer than 3★, or `null` if all are cleared.
- **Islands:**
  - `Hud.tsx`;
  - `ContinueButton.tsx`;
  - `Stars.tsx`;
  - `LevelClear.tsx`.

  All of them:
  - read progress through `src/lib/progress.ts` (`getSolved`, `subscribe`);
  - render a stable server-side state (0 progress);
  - update after mount.

  Room metadata is passed as props from Astro, so islands never import the content collection.
- **`LevelTile.astro`:** replaces `RoomCard.astro`.

## Errors and edge cases

- Storage that is blocked or corrupt falls back to the existing in-memory store, so the session still works.
- Saved ids that don't belong to a room's current questions are capped by the count, so they never exceed the total.
- Hydration shows no layout shift, because counters have a fixed width.
- Reduce-motion means no transitions or animations anywhere, and stars appear full immediately.

## Testing

- **Unit (`score.ts`):**
  - star thresholds for totals 1, 3, 4 and 5 (odd and even);
  - `solved` greater than `total`;
  - empty or missing progress;
  - `continueLevel` when all levels are cleared, which returns `null`.
- **e2e:**
  - the home page lists all 19 levels under the right world headings, with exact titles and hrefs;
  - the continue button reads START with no progress, and moves after Level 1 is cleared;
  - answering all XSS questions shows LEVEL CLEAR, 3 stars, a next link to Level 8, and a raised HUD XP;
  - under emulated reduced motion, the level-clear elements have no running animation;
  - the theme toggle works in Day and Night;
  - at 375px there is no horizontal scroll on the home page or a level page;
  - the existing tests keep passing, with only the selectors tied to the old `RoomCard`/header markup updated.
- **Lighthouse accessibility:** at least 95 for `/` and `/rooms/xss/`, in Night and Day.
- **`npm run check`:** 0 errors, 0 warnings, 0 hints.

## Out of scope

- accounts;
- level locking;
- sound;
- extra case studies per room (deferred);
- a Tools & Resources room from the appendices (deferred);
- domain and trademark checks for "Bug Quest" (the user's job before going live).
