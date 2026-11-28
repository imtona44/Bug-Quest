# Bug Quest Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reskin the course site "Bug Hunting Rooms" into **Bug Quest**: a retro 8-bit game where each chapter is a level, each topic group is a world, and stars, XP and a one-time level-clear moment come from the progress the site already saves.

**Architecture:** The plan works inside the existing Astro 7 + MDX + React-islands site.
- **Visual system:** night and day color tokens, pixel borders and buttons, and fonts all live in `src/styles/global.css`.
- **Pure scoring:** `src/lib/score.ts` holds pure scoring functions with no DOM access.
- **New islands:** `Hud`, `Stars`, `ContinueButton` and `LevelClear` read `src/lib/progress.ts`.
- **Restyled parts:** the existing components get new CSS, and the home and level pages get new markup.
- **Unchanged:** content files, `/rooms/...` URLs and the progress storage format.

**Tech Stack:** Astro 7.4, @astrojs/mdx 8, @astrojs/react 7, React 19, TypeScript 6, Vitest 5 (jsdom), Playwright 1.65, @fontsource 5.3.0. pixelfx is used once, offline, to make the sparkle sprite sheet.

**Spec:** `docs/superpowers/specs/2026-11-28-bug-quest-redesign-design.md`

## Execution notes (from the user)

- **Models:** sonnet and haiku implement, with the model matched to each task as in the table below. Opus (Opus 5.5) does all the reviewing, both per task and the final whole-plan review after Task 7. It acts as the senior checking the juniors' work. Implementers never use opus.

  | Task | Model | Why |
  |---|---|---|
  | 1 | sonnet | many CSS tokens |
  | 2 | haiku | pure TS with TDD |
  | 3 | haiku | small island |
  | 4 | sonnet | home markup and CSS |
  | 5 | sonnet | many components |
  | 6 | sonnet | island, sprite and CSS timing |
  | 7 | haiku | verification only |

- **Rules for every task:**
  - Local commits only. Never push.
  - Use the configured git identity. Never pass `--author`.
  - No `Co-Authored-By` trailer and no AI attribution lines.
  - Never kill a process you didn't start. If port 4321 is busy, report it.
- **Port check:** before Playwright, run `powershell -NoProfile -Command "Get-NetTCPConnection -LocalPort 4321 -State Listen -ErrorAction SilentlyContinue"`. It must print nothing.
- **Editing:** use the Edit or Write tools for files, not `sed`, to avoid encoding damage. Afterwards, `grep -rn "â€\|Ã" src tests` must print nothing.

## Global Constraints

- The site name is exactly `Bug Quest`. The wordmark is `BUG QUEST`, with `QUEST` in the star color. The tagline is `LEARN HOW REAL WEBSITES GET HACKED`.
- These stay exactly as they are:
  - `/rooms/<slug>/` URLs;
  - the `bhr-progress-v1` storage key and format;
  - the `bhr-theme` storage key;
  - the content collection schema;
  - all files in `src/content/rooms/`.
- Level N is the room's 1-based position in `order` sort, which equals book chapter N. Level 19 is `reports`, which covers chapters 19–20.
- Worlds come from tracks:

  | World | Track | Name |
  |---|---|---|
  | 1 | basics | Start Here |
  | 2 | client-side | Client-Side Tricks |
  | 3 | injection | Injection |
  | 4 | server-side | Server-Side |
  | 5 | logic | Logic & Access |
  | 6 | method | The Hunter's Method |

- Stars are 0 for none solved, 1 for at least 1 solved, 2 for at least half, and 3 for all. A "cleared" level has 3 stars. XP is 100 per correct answer, capped per level at its question count. Reveal gives nothing.
- Themes:
  - Night is the default.
  - Day applies when `data-theme="light"` is set, or when no `data-theme` is set and the device prefers light.
  - The toggle flips the *effective* theme and stores it in `bhr-theme`.
- Fonts:
  - Press Start 2P is used for the wordmark, numbers, h1, h2, labels and buttons. It is never smaller than 10px (0.625rem) and never used for paragraphs.
  - IBM Plex Sans 400/600 is used for body text, questions, captions, tile titles and `h3` inside lessons. This is a readability call for long titles and case headings, so pixel type stays at h1/h2 and labels.
  - IBM Plex Mono 400 is used for code.
  - All are self-hosted through `@fontsource/*@5.3.0`.
- Shapes:
  - Square corners.
  - 3px borders.
  - Hard offset shadows with no blur.
  - Buttons have a 4px under-edge and move down 4px on `:active`.
  - A visible 3px focus outline.
- Never used:
  - glass or `backdrop-filter`;
  - blur;
  - gradients;
  - glow;
  - emoji labels;
  - `infinite` animations;
  - blinking or looping motion.
- Only two things move: a button pressing down, and the one-time level-clear sequence (stars pop in and a sparkle plays once). The attack-diagram arrow-draw animation and the wrong-answer shake are removed. Under `prefers-reduced-motion: reduce`, nothing moves and the sparkle is hidden.
- Contrast: every text and background pair is at least 4.5:1. The day stars use `#7a5a00`, a text color at 4.7:1 or better on every day surface, instead of the spec's outlined `#d9a400`, which fails as text. After the Task 1 review, these were darkened so every pair passes on every surface:
  - `--link` (day), `--card-link` and `--bad` became `#a33421`;
  - day `--world` became `#1b625c`.

  `--good` and `--bad` are used only on cream cards or as fills behind white text, never as text on night surfaces. Lighthouse accessibility is at least 95 on `/` and `/rooms/xss/` in both themes.
- No new runtime dependencies apart from the three @fontsource packages. No pixelfx code ships with the site; only its rendered PNG does.

---

## File structure

| File | Status | Responsibility |
|---|---|---|
| `src/styles/global.css` | rewrite | tokens (night/day), base type, buttons, focus, contexts, reduced-motion |
| `src/layouts/BaseLayout.astro` | modify | fonts, top bar (wordmark, `Hud`, toggle), footer, theme toggle logic |
| `src/lib/site.ts` | modify | `SITE_NAME = 'Bug Quest'` |
| `public/favicon.svg` | replace | 16×16 pixel bug |
| `src/lib/tracks.ts` | modify | add `world` number, world names |
| `src/lib/progress.ts` | modify | add `getProgress()` |
| `src/lib/score.ts` | create | `Level` type, star/XP/continue maths, `buildLevels` |
| `src/lib/rooms.ts` | modify | add `getLevels()` |
| `src/components/Hud.tsx` + `Hud.css` | create | XP and cleared count in the top bar |
| `src/components/Stars.tsx` + `Stars.css` | create | one level's 0–3 stars (and continue marker), or a world's star total |
| `src/components/ContinueButton.tsx` | create | START / CONTINUE: LEVEL N / PLAY AGAIN |
| `src/components/LevelTile.astro` | create | one level tile on the home grid |
| `src/components/RoomCard.astro` | delete | replaced by LevelTile |
| `src/pages/index.astro` | rewrite | title screen + world grid |
| `src/layouts/RoomLayout.astro` | rewrite | level strip, header, ethics, sources, prev/next, LevelClear |
| `src/components/ProgressBar.tsx` + `.css` | rewrite | pixel blocks, no compact mode |
| `src/components/Task.astro` | rewrite | pixel number badge, BOSS badge on part 5, card panels |
| `src/components/Question.tsx` + `.css` | modify/rewrite | console box, `Enter` button, XP feedback |
| `src/components/AttackFlow.css` | rewrite | console colors, square actors, no draw animation |
| `src/components/LevelClear.tsx` + `.css` | create | level-clear panel and the one-time animation |
| `public/fx/level-clear-sparkle.png` | create | pixelfx `pickups/collect-burst` sprite sheet (gold) |
| `README.md` | modify | name, credits |
| `tests/unit/score.test.ts` | create | scoring unit tests |
| `tests/unit/progress.test.ts` | modify | `getProgress` test |
| `tests/e2e/site.spec.ts` | modify | theme, HUD, home, continue, level page, level clear, reduced motion |

Running totals expected after each task:

| After task | Unit tests | e2e tests |
|---|---|---|
| 1 | 214 | 27 |
| 2 | 227 | 27 |
| 3 | 227 | 28 |
| 4 | 227 | 29 |
| 5 | 227 | 30 |
| 6 | 227 | 32 |

---

### Task 1: Visual foundation (fonts, tokens, theme, name, favicon)

**Files:**
- Modify: `package.json`, `package-lock.json` (via npm)
- Rewrite: `src/styles/global.css`
- Modify: `src/layouts/BaseLayout.astro`, `src/lib/site.ts`, `README.md:1-6`
- Replace: `public/favicon.svg`
- Test: `tests/e2e/site.spec.ts` (theme test)

**Interfaces:**
- Produces:
  - **CSS custom properties used by every later task:** `--bg --surface --tile-cleared --shadow --ink --muted --world --star --link --focus --code-bg --card --card-ink --card-muted --card-code --card-link --console --console-deep --console-ink --console-muted --console-gold --console-teal --console-bad --console-line --action --action-ink --action-shadow --good --bad --bar --bar-ink --bar-gold --font-pixel --font-sans --font-mono`.
  - **Classes:** `.pixel`, `.btn`, `.btn-quiet`, `.link-button`, `.sr-only`, `.on-card`, `.on-console`.
  - **Legacy aliases, removed in Task 5:** `--panel --panel-2 --line --text --accent --accent-ink --danger --info --warn --radius`.

- [ ] **Step 1: Replace the theme e2e test (it should fail)**

In `tests/e2e/site.spec.ts`, replace the whole `test('theme choice survives a reload', …)` block with:

```ts
test('theme switch flips a night device to day and survives a reload', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(29, 26, 47)');
  await page.locator('.theme-toggle').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(244, 239, 225)');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('a day device starts in day and the first switch goes to night', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(244, 239, 225)');
  await page.locator('.theme-toggle').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(29, 26, 47)');
});
```

- [ ] **Step 2: Run it and confirm it fails**

Check the port first (see Execution notes).

Run: `npx playwright test -g "theme switch|day device"`
Expected: FAIL. The body background is `rgb(11, 18, 32)`, not `rgb(29, 26, 47)`.

- [ ] **Step 3: Install the fonts**

Run: `npm install @fontsource/press-start-2p@5.3.0 @fontsource/ibm-plex-sans@5.3.0 @fontsource/ibm-plex-mono@5.3.0`
Expected: all three appear under `dependencies` in `package.json`.

- [ ] **Step 4: Rewrite `src/styles/global.css`**

```css
/* Bug Quest: night is the default theme. */
:root {
  --bg: #1d1a2f;
  --surface: #2a2542;
  --tile-cleared: #3a3320;
  --shadow: #0e0c1a;
  --ink: #f4efe1;
  --muted: #b9b2d4;
  --world: #7fd1c7;
  --star: #ffcf4a;
  --link: #7fd1c7;
  --focus: #ffcf4a;
  --code-bg: #2a2542;

  /* Cream lesson cards (same in both themes except --card). */
  --card: #f4efe1;
  --card-ink: #1d1a2f;
  --card-muted: #4f4868;
  --card-code: #e9e1cc;
  --card-link: #b83c27;

  /* Dark "console" boxes: questions, attack diagrams, level clear. Same in both themes. */
  --console: #1d1a2f;
  --console-deep: #0e0c1a;
  --console-ink: #f4efe1;
  --console-muted: #b9b2d4;
  --console-gold: #ffcf4a;
  --console-teal: #7fd1c7;
  --console-bad: #ff8a73;
  --console-line: #3b3557;

  --action: #c4412b;
  --action-ink: #ffffff;
  --action-shadow: #7d2617;
  --good: #1f7a4a;
  --bad: #b83c27;

  /* Top bar: dark in both themes, like a game HUD. */
  --bar: #0e0c1a;
  --bar-ink: #f4efe1;
  --bar-gold: #ffcf4a;

  --font-pixel: 'Press Start 2P', ui-monospace, monospace;
  --font-sans: 'IBM Plex Sans', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
  --font-mono: 'IBM Plex Mono', ui-monospace, Consolas, monospace;

  /* Legacy aliases for components not restyled yet. Removed in Task 5. */
  --panel: var(--surface);
  --panel-2: var(--surface);
  --line: var(--shadow);
  --text: var(--ink);
  --accent: var(--star);
  --accent-ink: var(--bg);
  --danger: var(--console-bad);
  --info: var(--world);
  --warn: var(--star);
  --radius: 0;

  color-scheme: dark;
}

/* Day: chosen explicitly... */
:root[data-theme='light'] {
  --bg: #f4efe1;
  --surface: #e9e1cc;
  --tile-cleared: #f3dc9a;
  --shadow: #1d1a2f;
  --ink: #1d1a2f;
  --muted: #4f4868;
  --world: #1f6f68;
  --star: #7a5a00;
  --link: #b83c27;
  --focus: #1d1a2f;
  --code-bg: #e9e1cc;
  --card: #fffaf0;
  --card-code: #f4efe1;
  color-scheme: light;
}
/* ...or followed from the device when nothing was chosen. */
@media (prefers-color-scheme: light) {
  :root:not([data-theme='dark']) {
    --bg: #f4efe1;
    --surface: #e9e1cc;
    --tile-cleared: #f3dc9a;
    --shadow: #1d1a2f;
    --ink: #1d1a2f;
    --muted: #4f4868;
    --world: #1f6f68;
    --star: #7a5a00;
    --link: #b83c27;
    --focus: #1d1a2f;
    --code-bg: #e9e1cc;
    --card: #fffaf0;
    --card-code: #f4efe1;
    color-scheme: light;
  }
}

*, *::before, *::after { box-sizing: border-box; }
html { -webkit-text-size-adjust: 100%; }
body {
  margin: 0;
  background: var(--bg);
  color: var(--ink);
  font: 17px/1.65 var(--font-sans);
}
.wrap { max-width: 960px; margin: 0 auto; padding: 0 16px; }
main.wrap { padding-top: 1.5rem; padding-bottom: 3rem; }

h1, h2 { font-family: var(--font-pixel); font-weight: 400; line-height: 1.5; overflow-wrap: anywhere; }
h1 { font-size: clamp(1.05rem, 4.5vw, 1.6rem); }
h2 { font-size: clamp(0.8rem, 3vw, 1rem); }
h3 { line-height: 1.3; }
.pixel { font-family: var(--font-pixel); font-weight: 400; }

a { color: var(--link); text-underline-offset: 3px; }
a:hover { text-decoration-thickness: 2px; }
:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }

code, pre { font-family: var(--font-mono); }
:not(pre) > code {
  background: var(--code-bg);
  padding: 0.05em 0.35em;
  font-size: 0.9em;
  overflow-wrap: anywhere;
}
pre {
  background: var(--console);
  color: var(--console-ink);
  border: 3px solid var(--shadow);
  padding: 0.8rem;
  overflow-x: auto;
  font-size: 0.88rem;
}
table { border-collapse: collapse; width: 100%; display: block; overflow-x: auto; }
th, td { border: 2px solid currentColor; padding: 0.45rem 0.6rem; text-align: left; vertical-align: top; }
th { background: var(--code-bg); }

button {
  font: inherit;
  font-size: 0.95rem;
  cursor: pointer;
  border-radius: 0;
  border: 3px solid var(--shadow);
  background: var(--surface);
  color: var(--ink);
  padding: 0.45rem 0.85rem;
  box-shadow: 0 4px 0 var(--shadow);
}
button.primary,
form button[type='submit'],
.btn {
  background: var(--action);
  color: var(--action-ink);
  border: 3px solid var(--shadow);
  box-shadow: 0 4px 0 var(--action-shadow);
}
.btn {
  display: inline-block;
  font-family: var(--font-pixel);
  font-size: 0.7rem;
  line-height: 1.6;
  text-decoration: none;
  padding: 0.7rem 0.9rem;
}
.btn-quiet { background: var(--surface); color: var(--ink); box-shadow: 0 4px 0 var(--shadow); }
button:active:not(:disabled):not([aria-disabled='true']),
.btn:active { transform: translateY(4px); box-shadow: none; }
button:disabled, button[aria-disabled='true'] { opacity: 0.5; cursor: not-allowed; }
.link-button {
  background: none;
  border: none;
  box-shadow: none;
  padding: 0;
  color: var(--link);
  text-decoration: underline;
  text-underline-offset: 3px;
}
.link-button:active:not(:disabled):not([aria-disabled='true']) { transform: none; }

/* Contexts: lesson cards and dark console boxes carry their own link, focus and code colors. */
.on-card { --link: var(--card-link); --focus: #1d1a2f; --code-bg: var(--card-code); color: var(--card-ink); }
.on-console { --link: var(--console-teal); --focus: var(--console-gold); --code-bg: var(--console-deep); color: var(--console-ink); }

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
  border: 0;
}
.skip { position: absolute; left: -999px; }
.skip:focus { left: 16px; top: 8px; background: var(--card); color: var(--card-ink); padding: 0.4rem 0.8rem; z-index: 10; }

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation: none !important; transition: none !important; }
  button:active, .btn:active { transform: none !important; }
}
```

- [ ] **Step 5: Update `src/lib/site.ts`**

Change line 1 to:

```ts
export const SITE_NAME = 'Bug Quest';
```

- [ ] **Step 6: Update `src/layouts/BaseLayout.astro`**

1. Add the font imports at the top of the frontmatter, right after `import '../styles/global.css';`:

   ```astro
   import '@fontsource/press-start-2p';
   import '@fontsource/ibm-plex-sans/400.css';
   import '@fontsource/ibm-plex-sans/600.css';
   import '@fontsource/ibm-plex-mono/400.css';
   ```

2. Replace the header `<a class="brand" …>{SITE_NAME}</a>` with:

   ```astro
   <a class="brand" href={url('/')}>BUG <span>QUEST</span></a>
   ```

3. Replace the theme button with:

   ```astro
   <button class="theme-toggle" type="button" aria-label="Switch between day and night theme">◐</button>
   ```

4. Replace the footer paragraph's first words, `Rooms follow the chapters of`, with `Levels follow the chapters of`.

5. Replace the whole bottom `<script>` (the toggle) with:

   ```astro
   <script>
     document.querySelector('.theme-toggle')?.addEventListener('click', () => {
       const root = document.documentElement;
       const current =
         root.dataset.theme ?? (window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
       const next = current === 'light' ? 'dark' : 'light';
       root.dataset.theme = next;
       try {
         localStorage.setItem('bhr-theme', next);
       } catch {}
     });
   </script>
   ```

6. Replace the whole `<style>` block with:

   ```astro
   <style>
     .site-header { background: var(--bar); color: var(--bar-ink); border-bottom: 4px solid var(--shadow); --focus: var(--bar-gold); --link: var(--bar-gold); }
     .header-row { display: flex; align-items: center; gap: 0.75rem; flex-wrap: wrap; min-height: 56px; padding-top: 6px; padding-bottom: 6px; }
     .brand { font-family: var(--font-pixel); font-size: 0.85rem; color: var(--bar-ink); text-decoration: none; margin-right: auto; white-space: nowrap; }
     .brand span { color: var(--bar-gold); }
     .theme-toggle { padding: 0.2rem 0.55rem; font-size: 1rem; }
     .site-footer { border-top: 4px solid var(--shadow); color: var(--muted); font-size: 0.9rem; padding: 1.5rem 0; }
   </style>
   ```

- [ ] **Step 7: Replace `public/favicon.svg`**

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges">
  <rect width="16" height="16" fill="#1d1a2f"/>
  <g fill="#ffcf4a">
    <rect x="5" y="1" width="1" height="1"/><rect x="10" y="1" width="1" height="1"/>
    <rect x="6" y="2" width="1" height="1"/><rect x="9" y="2" width="1" height="1"/>
    <rect x="6" y="3" width="4" height="2"/>
    <rect x="5" y="5" width="6" height="8"/>
    <rect x="6" y="13" width="4" height="1"/>
    <rect x="3" y="6" width="2" height="1"/><rect x="11" y="6" width="2" height="1"/>
    <rect x="3" y="9" width="2" height="1"/><rect x="11" y="9" width="2" height="1"/>
    <rect x="3" y="12" width="2" height="1"/><rect x="11" y="12" width="2" height="1"/>
  </g>
  <rect x="7" y="6" width="2" height="7" fill="#a86f00"/>
  <rect x="6" y="3" width="1" height="1" fill="#c4412b"/><rect x="9" y="3" width="1" height="1" fill="#c4412b"/>
</svg>
```

- [ ] **Step 8: Rename the project in `README.md`**

1. Replace the heading `# Bug Hunting Rooms` with `# Bug Quest`.
2. Replace the first sentence, `Beginner-friendly, interactive rooms that explain web security bugs in plain English.`, with:

   `A retro, game-style course: 19 levels that explain web security bugs in plain English.`

3. Replace `Each room follows a chapter of` with `Each level follows a chapter of`.

- [ ] **Step 9: Run the checks**

Run: `npm run check`
Expected: `0 errors`, `0 warnings`, `0 hints`.

Run: `npm test`
Expected: `214 passed`.

Run: `npx playwright test` (check the port first)
Expected: `27 passed`.

- [ ] **Step 10: Commit**

```bash
git add package.json package-lock.json src/styles/global.css src/layouts/BaseLayout.astro src/lib/site.ts public/favicon.svg README.md tests/e2e/site.spec.ts
git commit -m "feat: Bug Quest visual foundation with night and day themes"
```

---

### Task 2: Scoring library (levels, stars, XP, continue)

**Files:**
- Create: `src/lib/score.ts`, `tests/unit/score.test.ts`
- Modify: `src/lib/progress.ts`, `src/lib/tracks.ts`, `src/lib/rooms.ts`, `tests/unit/progress.test.ts`

**Interfaces:**
- **Produces in `src/lib/progress.ts`:**
  - `getProgress(): Progress`, where `Progress = Record<string, string[]>`.
- **Produces in `src/lib/score.ts`:**

  ```ts
  export interface Level { id: string; n: number; title: string; total: number; href: string; track: string; difficulty: string; minutes: number }
  export type Stars = 0 | 1 | 2 | 3;
  export const XP_PER_ANSWER = 100;
  export function starsFor(solved: number, total: number): Stars;
  export function solvedIn(progress: Progress, level: Pick<Level, 'id' | 'total'>): number;
  export function levelStars(progress: Progress, level: Pick<Level, 'id' | 'total'>): Stars;
  export function isCleared(progress: Progress, level: Pick<Level, 'id' | 'total'>): boolean;
  export function xpFor(progress: Progress, levels: Level[]): number;
  export function clearedCount(progress: Progress, levels: Level[]): number;
  export function starTotals(progress: Progress, levels: Level[]): { got: number; max: number };
  export function continueLevel(levels: Level[], progress: Progress): Level | null;
  export interface RoomLike { id: string; data: { title: string; order: number; track: string; questions: number; difficulty: string; minutes: number } }
  export function buildLevels(rooms: RoomLike[], toHref: (path: string) => string): Level[];
  ```

- **Produces in `src/lib/rooms.ts`:**
  - `getLevels(): Promise<Level[]>`
- **Produces in `src/lib/tracks.ts`:**
  - each track gets `world: number`, and its `label` is the world name.

- [ ] **Step 1: Write the failing tests**

Create `tests/unit/score.test.ts`:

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
  starsFor,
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
const levels = [lv('basics', 1, 4, 'basics'), lv('xss', 2, 4), lv('sqli', 3, 3)];

describe('starsFor', () => {
  it('gives 0 stars with nothing solved or no questions', () => {
    expect(starsFor(0, 4)).toBe(0);
    expect(starsFor(2, 0)).toBe(0);
  });
  it('gives 1 star below half, 2 at half or more, 3 when all are solved', () => {
    expect(starsFor(1, 4)).toBe(1);
    expect(starsFor(2, 4)).toBe(2);
    expect(starsFor(3, 4)).toBe(2);
    expect(starsFor(4, 4)).toBe(3);
  });
  it('handles odd totals', () => {
    expect(starsFor(1, 3)).toBe(1);
    expect(starsFor(2, 3)).toBe(2);
    expect(starsFor(3, 3)).toBe(3);
    expect(starsFor(2, 5)).toBe(1);
    expect(starsFor(3, 5)).toBe(2);
    expect(starsFor(1, 1)).toBe(3);
  });
  it('caps solved at the total', () => {
    expect(starsFor(9, 4)).toBe(3);
  });
});

describe('progress helpers', () => {
  const p = { basics: ['a', 'b', 'c', 'd'], xss: ['a', 'b'], old: ['x'], sqli: ['a', 'b', 'c', 'd', 'e'] };
  it('counts solved answers, capped at the level total', () => {
    expect(solvedIn(p, levels[0])).toBe(4);
    expect(solvedIn(p, levels[2])).toBe(3);
    expect(solvedIn({}, levels[1])).toBe(0);
  });
  it('scores 100 XP per counted answer', () => {
    expect(xpFor(p, levels)).toBe(900);
    expect(xpFor({}, levels)).toBe(0);
  });
  it('counts cleared levels and stars', () => {
    expect(clearedCount(p, levels)).toBe(2);
    expect(levelStars(p, levels[1])).toBe(2);
    expect(isCleared(p, levels[1])).toBe(false);
    expect(isCleared(p, levels[0])).toBe(true);
    expect(starTotals(p, levels)).toEqual({ got: 8, max: 9 });
    expect(starTotals({}, levels)).toEqual({ got: 0, max: 9 });
  });
});

describe('continueLevel', () => {
  it('starts at level 1 with no progress', () => {
    expect(continueLevel(levels, {})?.id).toBe('basics');
  });
  it('points at the first level that is not fully cleared', () => {
    expect(continueLevel(levels, { basics: ['a', 'b', 'c', 'd'] })?.id).toBe('xss');
  });
  it('returns null when every level is cleared', () => {
    const all = { basics: ['a', 'b', 'c', 'd'], xss: ['a', 'b', 'c', 'd'], sqli: ['a', 'b', 'c'] };
    expect(continueLevel(levels, all)).toBeNull();
  });
  it('skips levels without questions', () => {
    expect(continueLevel([lv('intro', 1, 0), ...levels.slice(1)], {})?.id).toBe('xss');
  });
});

describe('buildLevels', () => {
  it('numbers levels by order and builds links through toHref', () => {
    const rooms = [
      { id: 'xss', data: { title: 'XSS', order: 7, track: 'injection', questions: 4, difficulty: 'medium', minutes: 25 } },
      { id: 'basics', data: { title: 'Basics', order: 0, track: 'basics', questions: 4, difficulty: 'easy', minutes: 20 } },
    ];
    expect(buildLevels(rooms, (p) => `/base${p}`)).toEqual([
      { id: 'basics', n: 1, title: 'Basics', total: 4, href: '/base/rooms/basics/', track: 'basics', difficulty: 'easy', minutes: 20 },
      { id: 'xss', n: 2, title: 'XSS', total: 4, href: '/base/rooms/xss/', track: 'injection', difficulty: 'medium', minutes: 25 },
    ]);
  });
});
```

In `tests/unit/progress.test.ts`, add this test inside `describe('progress', …)`, after the `'saves solved ids per room, without duplicates'` test:

```ts
  it('returns all saved progress at once', async () => {
    const p = await load();
    p.markSolved('xss', 'q1');
    p.markSolved('sqli', 'q2');
    expect(p.getProgress()).toEqual({ xss: ['q1'], sqli: ['q2'] });
  });
```

- [ ] **Step 2: Run them and confirm they fail**

Run: `npx vitest run tests/unit/score.test.ts tests/unit/progress.test.ts`
Expected: FAIL. `score.ts` can't be resolved, and `getProgress is not a function`.

- [ ] **Step 3: Add `getProgress` to `src/lib/progress.ts`**

Insert this after the `write` function and before `export function getSolved`:

```ts
export function getProgress(): Progress {
  return read();
}
```

- [ ] **Step 4: Create `src/lib/score.ts`**

```ts
import type { Progress } from './progress';

/** One level, as the islands see it. Built on the server from the rooms collection. */
export interface Level {
  id: string; // room slug, e.g. "xss"
  n: number; // level number = book chapter (1..19)
  title: string;
  total: number; // number of questions
  href: string; // already passed through url()
  track: string; // track id = world
  difficulty: string;
  minutes: number;
}

export type Stars = 0 | 1 | 2 | 3;
export const XP_PER_ANSWER = 100;

/** 1 star for any correct answer, 2 for at least half, 3 for all. */
export function starsFor(solved: number, total: number): Stars {
  if (total <= 0 || solved <= 0) return 0;
  const s = Math.min(solved, total);
  if (s === total) return 3;
  if (s * 2 >= total) return 2;
  return 1;
}

/** Correct answers saved for a level, capped at its question count (old ids never push it over). */
export function solvedIn(progress: Progress, level: Pick<Level, 'id' | 'total'>): number {
  return Math.min(progress[level.id]?.length ?? 0, level.total);
}

export function levelStars(progress: Progress, level: Pick<Level, 'id' | 'total'>): Stars {
  return starsFor(solvedIn(progress, level), level.total);
}

export function isCleared(progress: Progress, level: Pick<Level, 'id' | 'total'>): boolean {
  return level.total > 0 && solvedIn(progress, level) === level.total;
}

export function xpFor(progress: Progress, levels: Level[]): number {
  return levels.reduce((sum, l) => sum + solvedIn(progress, l) * XP_PER_ANSWER, 0);
}

export function clearedCount(progress: Progress, levels: Level[]): number {
  return levels.filter((l) => isCleared(progress, l)).length;
}

export function starTotals(progress: Progress, levels: Level[]): { got: number; max: number } {
  const scored = levels.filter((l) => l.total > 0);
  return {
    got: scored.reduce((sum, l) => sum + levelStars(progress, l), 0),
    max: scored.length * 3,
  };
}

/** The first level with questions that isn't fully cleared, or null when all are. */
export function continueLevel(levels: Level[], progress: Progress): Level | null {
  return levels.find((l) => l.total > 0 && !isCleared(progress, l)) ?? null;
}

export interface RoomLike {
  id: string;
  data: { title: string; order: number; track: string; questions: number; difficulty: string; minutes: number };
}

/** Sort rooms by `order` and number them 1..n; level N is book chapter N. */
export function buildLevels(rooms: RoomLike[], toHref: (path: string) => string): Level[] {
  return [...rooms]
    .sort((a, b) => a.data.order - b.data.order)
    .map((r, i) => ({
      id: r.id,
      n: i + 1,
      title: r.data.title,
      total: r.data.questions,
      href: toHref(`/rooms/${r.id}/`),
      track: r.data.track,
      difficulty: r.data.difficulty,
      minutes: r.data.minutes,
    }));
}
```

- [ ] **Step 5: Add `getLevels` to `src/lib/rooms.ts`**

Replace the file with:

```ts
import { getCollection, type CollectionEntry } from 'astro:content';
import { buildLevels, type Level } from './score';
import { url } from './site';

export async function getRooms(): Promise<CollectionEntry<'rooms'>[]> {
  const rooms = await getCollection('rooms');
  return rooms.sort((a, b) => a.data.order - b.data.order);
}

export async function getLevels(): Promise<Level[]> {
  return buildLevels(await getRooms(), url);
}
```

- [ ] **Step 6: Add worlds to `src/lib/tracks.ts`**

Replace the `TRACKS` array (keep the two exports below it unchanged):

```ts
export const TRACKS = [
  { id: 'basics', world: 1, label: 'Start Here', blurb: 'How the web works, in plain words.' },
  { id: 'client-side', world: 2, label: 'Client-Side Tricks', blurb: "Bugs that fool the victim's browser." },
  { id: 'injection', world: 3, label: 'Injection', blurb: 'Bugs where your text turns into code.' },
  { id: 'server-side', world: 4, label: 'Server-Side', blurb: 'Bugs that make the server do the attacker’s errands.' },
  { id: 'logic', world: 5, label: 'Logic & Access', blurb: 'Bugs in the rules, not the code.' },
  { id: 'method', world: 6, label: "The Hunter's Method", blurb: 'Finding bugs and reporting them well.' },
] as const;
```

- [ ] **Step 7: Run the tests and confirm they pass**

Run: `npm test`
Expected: `227 passed`. That is the previous 214, plus 12 in `score.test.ts`, plus 1 in `progress.test.ts`.

Run: `npm run check`
Expected: `0 errors`, `0 warnings`, `0 hints`.

- [ ] **Step 8: Commit**

```bash
git add src/lib/score.ts src/lib/progress.ts src/lib/rooms.ts src/lib/tracks.ts tests/unit/score.test.ts tests/unit/progress.test.ts
git commit -m "feat: level, star and XP scoring from saved progress"
```

---

### Task 3: Top bar HUD (XP and cleared levels)

**Files:**
- Create: `src/components/Hud.tsx`, `src/components/Hud.css`
- Modify: `src/layouts/BaseLayout.astro`
- Test: `tests/e2e/site.spec.ts`

**Interfaces:**
- **Consumes:**
  - `getProgress`, `subscribe` from `src/lib/progress.ts`;
  - `xpFor`, `clearedCount`, `Level` from `src/lib/score.ts`;
  - `getLevels` from `src/lib/rooms.ts`.
- **Produces:**
  - `<Hud levels={Level[]} />`, rendering `<p class="hud" data-testid="hud">`. The text contains `XP 00000` (5-digit zero padded) and `N/19 cleared`.

- [ ] **Step 1: Write the failing e2e test**

Add this to `tests/e2e/site.spec.ts`, after the `'Reveal answer leaves the question unsolved'` test:

```ts
test('the top bar counts XP and cleared levels', async ({ page }) => {
  await page.goto('/rooms/open-redirect/');
  const hud = page.getByTestId('hud');
  await expect(hud).toContainText('XP 00000');
  await expect(hud).toContainText('0/19 cleared');
  const form = 'form[data-question="location-header"]';
  await hydrated(page, form);
  await page.locator(form).getByRole('textbox').fill('Location');
  await page.locator(form).getByRole('button', { name: 'Submit' }).click();
  await expect(hud).toContainText('XP 00100');
});
```

- [ ] **Step 2: Run it and confirm it fails**

Run: `npx playwright test -g "top bar counts"`
Expected: FAIL. `getByTestId('hud')` is not found.

- [ ] **Step 3: Create `src/components/Hud.tsx`**

```tsx
import { useEffect, useState } from 'react';
import { getProgress, subscribe } from '../lib/progress';
import { clearedCount, xpFor, type Level } from '../lib/score';
import './Hud.css';

interface Props {
  levels: Level[];
}

export default function Hud({ levels }: Props) {
  const [xp, setXp] = useState(0);
  const [cleared, setCleared] = useState(0);

  useEffect(() => {
    const update = () => {
      const p = getProgress();
      setXp(xpFor(p, levels));
      setCleared(clearedCount(p, levels));
    };
    update();
    return subscribe(update);
  }, [levels]);

  return (
    <p className="hud" data-testid="hud">
      <span className="hud-item">
        XP <span className="hud-value">{String(xp).padStart(5, '0')}</span>
      </span>
      <span className="hud-item">
        <span className="hud-value">
          {cleared}/{levels.length}
        </span>{' '}
        cleared
      </span>
    </p>
  );
}
```

- [ ] **Step 4: Create `src/components/Hud.css`**

```css
.hud {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 0.4rem 0.9rem;
  margin: 0;
  font-family: var(--font-pixel);
  font-size: 0.65rem;
  line-height: 1.6;
  color: var(--bar-ink);
}
.hud-item { white-space: nowrap; }
.hud-value { color: var(--bar-gold); font-variant-numeric: tabular-nums; }
```

- [ ] **Step 5: Put the HUD in the top bar (`src/layouts/BaseLayout.astro`)**

1. Add to the frontmatter imports:

   ```astro
   import Hud from '../components/Hud.tsx';
   import { getLevels } from '../lib/rooms';
   ```

2. After `const fullTitle = …`, add:

   ```astro
   const levels = await getLevels();
   ```

3. In the header row, insert between the brand link and the theme button:

   ```astro
   <Hud client:load levels={levels} />
   ```

- [ ] **Step 6: Run the tests**

Run: `npx playwright test` (check the port first)
Expected: `28 passed`.

Run: `npm run check`
Expected: `0 errors`, `0 warnings`, `0 hints`.

- [ ] **Step 7: Commit**

```bash
git add src/components/Hud.tsx src/components/Hud.css src/layouts/BaseLayout.astro tests/e2e/site.spec.ts
git commit -m "feat: XP and cleared-level HUD in the top bar"
```

---

### Task 4: Home page (title screen, continue button, world grid)

**Files:**
- Create: `src/components/Stars.tsx`, `src/components/Stars.css`, `src/components/ContinueButton.tsx`, `src/components/LevelTile.astro`
- Rewrite: `src/pages/index.astro`
- Delete: `src/components/RoomCard.astro`
- Test: `tests/e2e/site.spec.ts`

**Interfaces:**
- **Consumes:**
  - `Level`, `levelStars`, `starTotals`, `continueLevel`, `solvedIn` from `score.ts`;
  - `getProgress`, `subscribe`;
  - `TRACKS` with `world`;
  - `getLevels`.
- **Produces:**
  - `<Stars levels={Level[]} id?={string} />`:
    - **with `id`:** renders `<span class="stars" data-stars="0..3" data-next?>`. `data-next` is present when this level is the continue level.
    - **without `id`:** renders `<span class="stars stars-total">★ got/max</span>`.
  - `<ContinueButton levels={Level[]} />`: renders `<a class="btn continue-btn" data-testid="continue">`.
  - `<LevelTile level={Level} levels={Level[]} />`: renders `<a class="level-tile" href>` containing an `h3` with the exact room title.
  - World sections: `<section class="world" aria-labelledby="world-<trackId>">` with an `h2` whose accessible name starts with `World N `.

- [ ] **Step 1: Write the failing e2e tests**

1. At the top of `tests/e2e/site.spec.ts`, after the `roomTitles` constant, add:

   ```ts
   const roomTracks = roomFiles.map((f) => /^track:\s*(\S+)/m.exec(readFileSync(roomsDir + f, 'utf8'))![1]);
   const questionIds = (file: string) =>
     [...readFileSync(roomsDir + file, 'utf8').matchAll(/<Question\b[^>]*?\bid="([^"]+)"/gs)].map((m) => m[1]);
   ```

2. Replace the whole `test('home lists every room', …)` block with:

   ```ts
   test('home shows every level inside its world', async ({ page }) => {
     await page.goto('/');
     await expect(page.locator('a.level-tile')).toHaveCount(roomFiles.length);
     for (let i = 0; i < roomTitles.length; i++) {
       const world = page.locator(`section.world[aria-labelledby="world-${roomTracks[i]}"]`);
       const tile = world
         .locator('a.level-tile')
         .filter({ has: page.getByRole('heading', { name: roomTitles[i], exact: true }) });
       await expect(tile).toHaveCount(1);
       await expect(tile).toHaveAttribute('href', roomPaths[i]);
     }
     for (const n of [1, 2, 3, 4, 5, 6]) {
       await expect(page.getByRole('heading', { level: 2, name: new RegExp(`^World ${n} `) })).toHaveCount(1);
     }
   });

   test('the continue button starts at level 1 and moves on once it is cleared', async ({ page }) => {
     await page.goto('/');
     const cont = page.getByTestId('continue');
     await expect(cont).toHaveText('▶ START');
     await expect(cont).toHaveAttribute('href', '/rooms/basics/');

     const basics = roomFiles.find((f) => f.endsWith('-basics.mdx'))!;
     await page.evaluate(
       ([key, ids]) => localStorage.setItem(key, JSON.stringify({ basics: ids })),
       [STORAGE_KEY, questionIds(basics)] as const,
     );
     await page.reload();
     await expect(cont).toHaveText('▶ CONTINUE: LEVEL 2');
     await expect(cont).toHaveAttribute('href', '/rooms/open-redirect/');
     const tile = page.locator('a.level-tile[href="/rooms/basics/"]');
     await tile.scrollIntoViewIfNeeded();
     await expect(tile.locator('[data-stars="3"]')).toHaveCount(1);
   });
   ```

- [ ] **Step 2: Run them and confirm they fail**

Run: `npx playwright test -g "home shows every level|continue button"`
Expected: FAIL. There is no `a.level-tile` and no `continue` test id.

- [ ] **Step 3: Create `src/components/Stars.tsx`**

```tsx
import { useEffect, useState } from 'react';
import { getProgress, subscribe } from '../lib/progress';
import { continueLevel, levelStars, starTotals, type Level, type Stars as StarCount } from '../lib/score';
import './Stars.css';

interface Props {
  /** With `id`: all levels (needed to know which one is "continue"). Without: the levels to total up. */
  levels: Level[];
  /** Show this one level's 0–3 stars. Leave out to show the star total for `levels`. */
  id?: string;
}

export default function Stars({ levels, id }: Props) {
  const [stars, setStars] = useState<StarCount>(0);
  const [isNext, setIsNext] = useState(false);
  const [total, setTotal] = useState(() => starTotals({}, levels));

  useEffect(() => {
    const update = () => {
      const p = getProgress();
      if (id) {
        const level = levels.find((l) => l.id === id);
        setStars(level ? levelStars(p, level) : 0);
        setIsNext(continueLevel(levels, p)?.id === id);
      } else {
        setTotal(starTotals(p, levels));
      }
    };
    update();
    return subscribe(update);
  }, [levels, id]);

  if (!id) {
    return (
      <span className="stars stars-total">
        <span className="star-on" aria-hidden="true">
          ★
        </span>{' '}
        {total.got}/{total.max}
        <span className="sr-only"> stars</span>
      </span>
    );
  }

  return (
    <span className="stars" data-stars={stars} data-next={isNext ? '' : undefined}>
      <span className="stars-glyphs" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <span key={i} className={i < stars ? 'star-on' : 'star-off'}>
            {i < stars ? '★' : '☆'}
          </span>
        ))}
      </span>
      <span className="sr-only">{stars} of 3 stars</span>
    </span>
  );
}
```

- [ ] **Step 4: Create `src/components/Stars.css`**

```css
.stars-glyphs { font-family: var(--font-sans); font-size: 1.1rem; letter-spacing: 2px; line-height: 1; }
.star-on { color: var(--star); }
.star-off { color: var(--muted); }
.stars-total { font-family: var(--font-pixel); font-size: 0.7rem; white-space: nowrap; }
```

- [ ] **Step 5: Create `src/components/ContinueButton.tsx`**

```tsx
import { useEffect, useState } from 'react';
import { getProgress, subscribe } from '../lib/progress';
import { continueLevel, solvedIn, type Level } from '../lib/score';

interface Props {
  levels: Level[];
}

export default function ContinueButton({ levels }: Props) {
  const first = levels[0];
  const [target, setTarget] = useState({ label: '▶ START', href: first.href });

  useEffect(() => {
    const update = () => {
      const p = getProgress();
      const started = levels.some((l) => solvedIn(p, l) > 0);
      const next = continueLevel(levels, p);
      if (!started) setTarget({ label: '▶ START', href: first.href });
      else if (next) setTarget({ label: `▶ CONTINUE: LEVEL ${next.n}`, href: next.href });
      else setTarget({ label: '▶ PLAY AGAIN', href: first.href });
    };
    update();
    return subscribe(update);
  }, [levels, first]);

  return (
    <a className="btn continue-btn" href={target.href} data-testid="continue">
      {target.label}
    </a>
  );
}
```

- [ ] **Step 6: Create `src/components/LevelTile.astro`**

```astro
---
import Stars from './Stars.tsx';
import type { Level } from '../lib/score';

interface Props {
  level: Level;
  levels: Level[];
}
const { level, levels } = Astro.props;
---
<a class="level-tile" href={level.href}>
  <span class="level-badge pixel" aria-hidden="true">{level.n}</span>
  <span class="sr-only">Level {level.n}:</span>
  <h3>{level.title}</h3>
  <span class="level-meta">{level.difficulty} · {level.minutes} min</span>
  <Stars client:visible levels={levels} id={level.id} />
</a>

<style>
  .level-tile {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    height: 100%;
    padding: 0.9rem;
    background: var(--surface);
    color: var(--ink);
    text-decoration: none;
    border: 3px solid var(--shadow);
    box-shadow: 5px 5px 0 var(--shadow);
  }
  .level-tile:hover { border-color: var(--star); }
  .level-tile:has([data-stars='3']) { background: var(--tile-cleared); }
  .level-tile:has([data-next]) { outline: 3px solid var(--action); outline-offset: 3px; }
  .level-badge {
    align-self: flex-start;
    font-size: 0.75rem;
    padding: 0.45rem 0.55rem;
    background: var(--bg);
    color: var(--ink);
    border: 3px solid var(--shadow);
  }
  .level-tile:has([data-stars='3']) .level-badge { background: var(--star); color: var(--bg); }
  .level-tile:has([data-next]) .level-badge { background: var(--action); color: var(--action-ink); }
  h3 { margin: 0; font-family: var(--font-sans); font-size: 1.05rem; font-weight: 600; }
  .level-meta { margin-top: auto; font-size: 0.85rem; color: var(--muted); text-transform: capitalize; }
</style>
```

- [ ] **Step 7: Rewrite `src/pages/index.astro`**

```astro
---
import BaseLayout from '../layouts/BaseLayout.astro';
import LevelTile from '../components/LevelTile.astro';
import Stars from '../components/Stars.tsx';
import ContinueButton from '../components/ContinueButton.tsx';
import { getLevels } from '../lib/rooms';
import { TRACKS } from '../lib/tracks';
import { BOOK, SITE_NAME } from '../lib/site';

const levels = await getLevels();
const worlds = TRACKS.map((t) => ({ ...t, levels: levels.filter((l) => l.track === t.id) })).filter(
  (w) => w.levels.length > 0,
);
---
<BaseLayout title={SITE_NAME} description="Learn how real websites get hacked, one game level at a time.">
  <section class="title-screen">
    <h1 class="wordmark">BUG <span>QUEST</span></h1>
    <p class="tagline pixel">LEARN HOW REAL WEBSITES GET HACKED</p>
    <p class="lede">
      Every level is one kind of web bug, following a chapter of the book. Read the idea, watch the attack step by
      step, then beat the boss questions.
    </p>
    <p class="lede">Your stars and XP are saved in this browser, and every level is open, so start anywhere.</p>
    <ContinueButton client:load levels={levels} />
    <p class="note">
      Only test websites that invite you to, such as bug bounty programs. Levels follow the chapters of
      <a href={BOOK.url}><cite>{BOOK.title}</cite></a>.
    </p>
  </section>

  {
    worlds.map((w) => (
      <section class="world" aria-labelledby={`world-${w.id}`}>
        <div class="world-head">
          <h2 id={`world-${w.id}`}>
            <span class="world-n">World {w.world}</span> {w.label}
          </h2>
          <Stars client:visible levels={w.levels} />
        </div>
        <p class="world-blurb">{w.blurb}</p>
        <ul class="level-grid">
          {w.levels.map((level) => (
            <li>
              <LevelTile level={level} levels={levels} />
            </li>
          ))}
        </ul>
      </section>
    ))
  }
</BaseLayout>

<style>
  .title-screen { padding: 1rem 0 0.5rem; }
  .wordmark { font-size: clamp(1.8rem, 9vw, 3.2rem); margin: 0.5rem 0; text-shadow: 4px 4px 0 var(--shadow); }
  .wordmark span { color: var(--star); }
  .tagline { font-size: 0.75rem; line-height: 1.8; color: var(--world); margin: 0 0 1rem; }
  .lede { max-width: 60ch; margin: 0 0 0.6rem; }
  .title-screen :global(.continue-btn) { margin: 1rem 0; }
  .note { font-size: 0.9rem; color: var(--muted); }
  .world { margin-top: 2.5rem; }
  .world-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 0.5rem 1rem; flex-wrap: wrap; }
  .world-head h2 { margin: 0; }
  .world-n { display: block; font-size: 0.7rem; color: var(--world); margin-bottom: 0.4rem; }
  .world-blurb { margin: 0.4rem 0 1rem; color: var(--muted); }
  .level-grid {
    list-style: none;
    padding: 0;
    margin: 0;
    display: grid;
    gap: 1.1rem;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 220px), 1fr));
  }
</style>
```

- [ ] **Step 8: Delete the old card**

Run: `git rm src/components/RoomCard.astro`
Then run: `grep -rn "RoomCard" src tests`
Expected: no output.

- [ ] **Step 9: Run the checks**

Run: `npm run check`
Expected: `0 errors`, `0 warnings`, `0 hints`.

Run: `npm test`
Expected: `227 passed`.

Run: `npx playwright test` (check the port first)
Expected: `29 passed`.

- [ ] **Step 10: Commit**

```bash
git add src/components/Stars.tsx src/components/Stars.css src/components/ContinueButton.tsx src/components/LevelTile.astro src/pages/index.astro tests/e2e/site.spec.ts
git commit -m "feat: Bug Quest title screen and world-select level grid"
```

---

### Task 5: Level page restyle (strip, panels, boss, questions, diagram, prev/next)

**Files:**
- Rewrite: `src/layouts/RoomLayout.astro`, `src/components/Task.astro`, `src/components/ProgressBar.tsx`, `src/components/ProgressBar.css`, `src/components/Question.css`, `src/components/AttackFlow.css`
- Modify: `src/components/Question.tsx`, `src/styles/global.css` (remove the legacy aliases)
- Test: `tests/e2e/site.spec.ts`

**Interfaces:**
- **Consumes:**
  - `Stars` from Task 4;
  - `getLevels`, `TRACKS` with `world`;
  - the tokens and classes from Task 1.
- **Produces:**
  - `RoomLayout` renders `<nav class="level-strip" aria-label="Breadcrumb">` containing `LEVEL N` and `WORLD W: NAME`, and `<p class="room-meta">`.
  - The question submit button's accessible name is `Enter`.
  - The solved feedback text is `Correct ✓ +100 XP`, and the wrong feedback text is `✗ Not quite — try again.`
  - Task 6 inserts `LevelClear` right after `<slot />` in `RoomLayout`, and relies on `nextLevel`, the `Level | undefined` computed here.

- [ ] **Step 1: Write the failing e2e test and rename the button in the existing tests**

1. In `tests/e2e/site.spec.ts`, replace every `{ name: 'Submit' }` with `{ name: 'Enter' }`. There are 3 places: the XSS test, the wrong-answer test, and the top-bar test.

   Run: `grep -n "name: 'Submit'" tests/e2e/site.spec.ts`
   Expected: no output.

2. Add this test after `'the top bar counts XP and cleared levels'`:

   ```ts
   test('a level page shows its level, world, book chapters and boss', async ({ page }) => {
     await page.goto('/rooms/reports/');
     const strip = page.getByRole('navigation', { name: 'Breadcrumb' });
     await expect(strip).toContainText('LEVEL 19');
     await expect(strip).toContainText("WORLD 6: THE HUNTER'S METHOD");
     await expect(page.locator('.room-meta')).toContainText('BOOK CHAPTERS 19–20');
     await expect(page.locator('.task-boss')).toHaveText('BOSS');
     await expect(page.getByRole('link', { name: /LEVEL 18/ })).toHaveAttribute('href', '/rooms/app-logic/');
   });
   ```

- [ ] **Step 2: Run them and confirm they fail**

Run: `npx playwright test -g "level page shows|XSS room|wrong answer|top bar"`
Expected: FAIL. There is no `Enter` button and no `Breadcrumb` strip with `LEVEL 19`.

- [ ] **Step 3: Rewrite `src/layouts/RoomLayout.astro`**

```astro
---
import type { CollectionEntry } from 'astro:content';
import BaseLayout from './BaseLayout.astro';
import ProgressBar from '../components/ProgressBar.tsx';
import Stars from '../components/Stars.tsx';
import { BOOK, url } from '../lib/site';
import { TRACKS } from '../lib/tracks';
import { getLevels } from '../lib/rooms';

interface Props {
  room: CollectionEntry<'rooms'>;
  prev?: CollectionEntry<'rooms'>;
  next?: CollectionEntry<'rooms'>;
}
const { room, prev, next } = Astro.props;
const d = room.data;
const track = TRACKS.find((t) => t.id === d.track)!;
const levels = await getLevels();
const level = levels.find((l) => l.id === room.id)!;
const prevLevel = prev ? levels.find((l) => l.id === prev.id) : undefined;
const nextLevel = next ? levels.find((l) => l.id === next.id) : undefined;
const chapterLabel = d.chapter.includes('–') ? `BOOK CHAPTERS ${d.chapter}` : `BOOK CHAPTER ${d.chapter}`;
---
<BaseLayout title={d.title} description={d.summary}>
  <nav class="level-strip pixel" aria-label="Breadcrumb">
    <a href={url('/')}>◀ MAP</a>
    <span>LEVEL {level.n}</span>
    <span>WORLD {track.world}: {track.label.toUpperCase()}</span>
    <Stars client:load levels={levels} id={level.id} />
  </nav>

  <header class="room-head">
    <h1>{d.title}</h1>
    <p class="room-summary">{d.summary}</p>
    <p class="room-meta pixel">{d.difficulty.toUpperCase()} · {d.minutes} MIN · {chapterLabel}</p>
    {d.questions > 0 && <ProgressBar client:load room={room.id} total={d.questions} />}
  </header>

  <slot />

  <p class="room-ethics">Only test websites that invite you to, such as bug bounty programs, and keep proofs harmless.</p>

  <section class="room-sources">
    <h2>Sources</h2>
    <ul>
      {d.sources.map((s) => <li><a href={s.url} rel="noopener">{s.title}</a></li>)}
    </ul>
    <p>
      This level retells material from chapter {d.chapter} of <a href={BOOK.url}><cite>{BOOK.title}</cite></a> in
      its own words. Read the book for the full write-ups.
    </p>
  </section>

  <nav class="room-nav" aria-label="Other levels">
    {
      prevLevel ? (
        <a class="btn btn-quiet" href={prevLevel.href}>
          <span>◀ LEVEL {prevLevel.n}</span>
          <span class="room-nav-title">{prevLevel.title}</span>
        </a>
      ) : (
        <span />
      )
    }
    {
      nextLevel ? (
        <a class="btn next" href={nextLevel.href}>
          <span>LEVEL {nextLevel.n} ▶</span>
          <span class="room-nav-title">{nextLevel.title}</span>
        </a>
      ) : (
        <span />
      )
    }
  </nav>
</BaseLayout>

<style>
  .level-strip { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem 1rem; font-size: 0.7rem; line-height: 1.8; color: var(--muted); }
  .room-head { margin: 1rem 0 1.5rem; }
  .room-head h1 { margin: 0.6rem 0; }
  .room-summary { color: var(--muted); margin: 0; }
  .room-meta { font-size: 0.7rem; line-height: 1.8; color: var(--world); margin: 0.9rem 0 0; }
  .room-ethics { margin-top: 2rem; padding: 0.8rem 1rem; background: var(--surface); border: 3px solid var(--shadow); border-left: 8px solid var(--star); }
  .room-sources { margin-top: 2.5rem; color: var(--muted); font-size: 0.95rem; }
  .room-sources h2 { color: var(--ink); font-size: 0.85rem; }
  .room-nav { display: flex; justify-content: space-between; gap: 1rem; flex-wrap: wrap; margin-top: 2rem; padding-top: 1.25rem; border-top: 4px solid var(--shadow); }
  .room-nav .btn { display: flex; flex-direction: column; gap: 0.4rem; max-width: 100%; }
  .room-nav .next { text-align: right; margin-left: auto; }
  .room-nav-title { font-family: var(--font-sans); font-size: 0.85rem; line-height: 1.3; }
</style>
```

- [ ] **Step 4: Rewrite `src/components/Task.astro`**

```astro
---
interface Props {
  n: number;
  title: string;
  open?: boolean;
}
const { n, title, open = true } = Astro.props;
const boss = n === 5;
---
<details class="task" open={open}>
  <summary>
    <h2 class="task-heading">
      <span class="task-n"><span class="sr-only">Part </span>{n}</span>
      {boss && <span class="task-boss">BOSS</span>}
      <span>{title}</span>
    </h2>
  </summary>
  <div class="task-body on-card"><slot /></div>
</details>

<style>
  .task { margin: 1.1rem 0; background: var(--surface); color: var(--ink); border: 3px solid var(--shadow); box-shadow: 5px 5px 0 var(--shadow); }
  .task[open] { background: var(--card); color: var(--card-ink); --focus: #1d1a2f; }
  summary { cursor: pointer; list-style: none; display: flex; gap: 0.75rem; align-items: center; padding: 0.85rem 1rem; }
  summary::-webkit-details-marker { display: none; }
  summary::after { content: '▶'; margin-left: auto; font-size: 0.8rem; }
  .task[open] summary::after { content: '▼'; }
  .task-heading { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; margin: 0; font-size: clamp(0.7rem, 2.6vw, 0.85rem); line-height: 1.6; }
  .task-n { font-size: 0.75rem; padding: 0.35rem 0.5rem; background: var(--action); color: var(--action-ink); border: 3px solid var(--shadow); }
  .task-boss { font-size: 0.65rem; padding: 0.35rem 0.5rem; background: #1d1a2f; color: #ffcf4a; }
  .task-body { padding: 0.2rem 1.1rem 1.1rem; border-top: 3px solid var(--shadow); }
  .task-body :global(h3) { font-family: var(--font-sans); font-weight: 600; font-size: 1.1rem; margin: 1.4rem 0 0.4rem; }
</style>
```

- [ ] **Step 5: Rewrite `src/components/ProgressBar.tsx` (the compact mode is gone)**

```tsx
import { useEffect, useState } from 'react';
import { getSolved, subscribe } from '../lib/progress';
import './ProgressBar.css';

interface Props {
  room: string;
  total: number;
}

export default function ProgressBar({ room, total }: Props) {
  const [done, setDone] = useState(0);

  useEffect(() => {
    const update = () => setDone(Math.min(getSolved(room).length, total));
    update();
    return subscribe(update);
  }, [room, total]);

  return (
    <div className="progress">
      <div
        className="progress-blocks"
        role="progressbar"
        aria-label="Level progress"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={done}
      >
        {Array.from({ length: total }, (_, i) => (
          <span key={i} className={`progress-block${i < done ? ' is-done' : ''}`} />
        ))}
      </div>
      <span className="progress-text" data-testid="room-progress">
        {done} of {total} questions solved
      </span>
      <span className="progress-xp pixel">+100 XP each</span>
    </div>
  );
}
```

- [ ] **Step 6: Rewrite `src/components/ProgressBar.css`**

```css
.progress { display: flex; align-items: center; gap: 0.6rem 0.9rem; flex-wrap: wrap; margin-top: 1rem; }
.progress-blocks { display: flex; gap: 4px; }
.progress-block { width: 22px; height: 14px; background: var(--surface); border: 3px solid var(--shadow); }
.progress-block.is-done { background: var(--star); }
.progress-text { font-size: 0.9rem; color: var(--muted); }
.progress-xp { font-size: 0.65rem; color: var(--star); }
```

- [ ] **Step 7: Update `src/components/Question.tsx`**

Make exactly these edits:

1. Change `<form className={`question is-${status}`}` to `<form className={`question on-console is-${status}`}`.
2. Change the submit button's text `Submit` to `Enter`.
3. Change the solved feedback text `Correct ✓` to `Correct ✓ +100 XP`.
4. Change the wrong feedback text `Not quite — try again.` to `✗ Not quite — try again.`

- [ ] **Step 8: Rewrite `src/components/Question.css`**

```css
.question {
  background: var(--console);
  border: 3px solid var(--console-deep);
  border-left-width: 8px;
  box-shadow: 5px 5px 0 var(--shadow);
  padding: 1rem;
  margin: 1.1rem 0;
}
.question.is-solved { border-left-color: var(--console-gold); }
.question.is-wrong { border-left-color: var(--console-bad); }
.question.is-revealed { border-left-color: var(--console-muted); }
.question-prompt { display: block; font-weight: 600; margin-bottom: 0.6rem; }
.question-row { display: flex; gap: 0.6rem; flex-wrap: wrap; }
.question-row input {
  flex: 1 1 12rem;
  min-width: 0;
  font: inherit;
  font-family: var(--font-mono);
  padding: 0.55rem 0.7rem;
  border-radius: 0;
  border: 3px solid var(--console-deep);
  background: #f4efe1;
  color: #1d1a2f;
}
.question-row input:disabled { background: #d9d2c0; color: #1d1a2f; }
.question-row button[type='submit'] { font-family: var(--font-pixel); font-size: 0.7rem; }
.question-feedback { margin: 0.6rem 0 0; font-weight: 600; }
.question-feedback.ok { color: var(--console-gold); }
.question-feedback.bad { color: var(--console-bad); }
.question-tools { display: flex; gap: 1rem; margin-top: 0.5rem; }
.question-hint { margin: 0.5rem 0 0; color: var(--console-muted); }
.question-tools .link-button[aria-disabled='true'] { opacity: 0.5; cursor: default; }
```

- [ ] **Step 9: Rewrite `src/components/AttackFlow.css`**

The arrow-draw animation is removed. Actors become square via the CSS `rx` property.

```css
.flow {
  background: var(--console);
  color: var(--console-ink);
  --link: var(--console-teal);
  --focus: var(--console-gold);
  border: 3px solid var(--console-deep);
  box-shadow: 5px 5px 0 var(--shadow);
  padding: 1rem;
  margin: 1.1rem 0;
}
.flow:focus-visible { outline: 3px solid var(--action); outline-offset: 3px; }
.flow-scroll { overflow-x: auto; }
.flow svg { display: block; width: 100%; height: auto; }

.flow-actor { fill: var(--console-deep); stroke: var(--console-line); stroke-width: 3; rx: 0; }
.flow-actor.kind-attacker { stroke: var(--console-bad); }
.flow-actor.kind-victim,
.flow-actor.kind-browser { stroke: var(--console-teal); }
.flow-actor.kind-server { stroke: var(--console-gold); }
.flow-actor.kind-internal { stroke: var(--console-muted); }
.flow-actor-label {
  fill: var(--console-ink);
  font: 600 14px var(--font-sans);
  text-anchor: middle;
  dominant-baseline: middle;
}
.flow-lifeline { stroke: var(--console-line); stroke-width: 2; stroke-dasharray: 4 6; }

.flow-arrow { stroke: var(--console-muted); stroke-width: 2; fill: none; }
.flow-marker { fill: var(--console-muted); }
.flow-marker.is-current { fill: var(--console-gold); }
.flow-arrow-label { fill: var(--console-muted); font: 13px var(--font-sans); }
.flow-step.is-current .flow-arrow { stroke: var(--console-gold); stroke-width: 3; }
.flow-step.is-current .flow-arrow-label { fill: var(--console-ink); font-weight: 600; }

.flow-caption { min-height: 3em; margin: 0.75rem 0 0; }
.flow-detail {
  margin: 0.5rem 0 0;
  padding: 0.75rem;
  background: var(--console-deep);
  color: var(--console-ink);
  border: 2px solid var(--console-line);
  font-size: 0.85rem;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.flow-controls { display: flex; align-items: center; gap: 0.6rem; flex-wrap: wrap; margin-top: 0.9rem; }
.flow-controls button[aria-disabled='true'] { opacity: 0.45; cursor: not-allowed; }
.flow-count { font-family: var(--font-pixel); font-size: 0.7rem; color: var(--console-muted); min-width: 4.5em; text-align: center; }
```

- [ ] **Step 10: Remove the legacy aliases**

In `src/styles/global.css`, delete these lines:

- the comment `/* Legacy aliases for components not restyled yet. Removed in Task 5. */`;
- the ten lines from `--panel: var(--surface);` to `--radius: 0;`;
- the temporary `--danger: #b42318;` line in BOTH day blocks, added by the Task 1 review fix.

Then run:
`grep -rnE "var\(--(panel|panel-2|line|text|accent|accent-ink|danger|info|warn|radius)\)" src`
Expected: no output.

Run: `grep -rnE "gradient|blur\(|backdrop-filter|infinite|border-radius: *[1-9]" src`
Expected: no output.

- [ ] **Step 11: Run the checks**

Run: `npm run check`
Expected: `0 errors`, `0 warnings`, `0 hints`.

Run: `npm test`
Expected: `227 passed`.

Run: `npx playwright test` (check the port first)
Expected: `30 passed`.

- [ ] **Step 12: Commit**

```bash
git add src/layouts/RoomLayout.astro src/components/Task.astro src/components/ProgressBar.tsx src/components/ProgressBar.css src/components/Question.tsx src/components/Question.css src/components/AttackFlow.css src/styles/global.css tests/e2e/site.spec.ts
git commit -m "feat: 8-bit level page with boss panel, console questions and pixel progress"
```

---

### Task 6: Level clear (panel, star pop, one-time sparkle)

**Files:**
- Create: `public/fx/level-clear-sparkle.png` (generated), `src/components/LevelClear.tsx`, `src/components/LevelClear.css`
- Modify: `src/layouts/RoomLayout.astro`, `README.md`
- Test: `tests/e2e/site.spec.ts`

**Interfaces:**
- **Consumes:**
  - `getSolved` and `subscribe`;
  - `XP_PER_ANSWER`;
  - `nextLevel` and `url` in `RoomLayout`.
- **Produces:**
  - `<LevelClear room total nextHref nextLabel sparkleSrc />`. When cleared, it renders `<section class="level-clear" data-testid="level-clear">`, with the class `is-fresh` only when the clear happened in this page view.

- [ ] **Step 1: Write the failing e2e tests**

Add these to `tests/e2e/site.spec.ts`, after the `'a level page shows …'` test:

```ts
const XSS_ANSWERS: Record<string, string> = {
  'entity-lt': '&lt;',
  'stored-name': 'stored',
  'js-breakout': "'",
  httponly: 'HttpOnly',
};

async function clearXss(page: Page) {
  for (const [id, answer] of Object.entries(XSS_ANSWERS)) {
    const form = `form[data-question="${id}"]`;
    await hydrated(page, form);
    await page.locator(form).getByRole('textbox').fill(answer);
    await page.locator(form).getByRole('button', { name: 'Enter' }).click();
    await expect(page.locator(form).getByText('Correct ✓')).toBeVisible();
  }
}

test('clearing a level shows LEVEL CLEAR, three stars and the next level', async ({ page }) => {
  await page.goto('/rooms/xss/');
  await expect(page.getByTestId('level-clear')).toHaveCount(0);
  await clearXss(page);
  const panel = page.getByTestId('level-clear');
  await expect(panel).toBeVisible();
  await expect(panel).toHaveClass(/is-fresh/);
  await expect(panel.getByText('+400 XP')).toBeVisible();
  await expect(panel.getByRole('link', { name: '▶ NEXT: LEVEL 8' })).toHaveAttribute('href', '/rooms/template-injection/');
  await expect(page.getByTestId('hud')).toContainText('XP 00400');
  await expect(page.locator('.level-strip [data-stars="3"]')).toHaveCount(1);

  await page.reload();
  await expect(page.getByTestId('level-clear')).toBeVisible();
  await expect(page.getByTestId('level-clear')).not.toHaveClass(/is-fresh/);
});

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });
  test('level clear appears without any animation', async ({ page }) => {
    await page.goto('/rooms/xss/');
    await clearXss(page);
    const panel = page.getByTestId('level-clear');
    await expect(panel).toBeVisible();
    await expect(panel.locator('.level-clear-sparkle')).toBeHidden();
    const name = await panel.locator('.level-clear-star').first().evaluate((el) => getComputedStyle(el).animationName);
    expect(name).toBe('none');
  });
});
```

- [ ] **Step 2: Run them and confirm they fail**

Run: `npx playwright test -g "clearing a level|reduced motion"`
Expected: FAIL. The `level-clear` test id is never found.

- [ ] **Step 3: Generate the sparkle sprite sheet with pixelfx (offline, once)**

Work in your scratch or temp folder, never inside the repo.

```bash
git clone https://github.com/patch-gg/pixelfx "<scratch>/pixelfx"
cd "<scratch>/pixelfx"
git checkout 5294518ce7c72e48b6100a744596e0acf57f2826
node tools/render.mjs pickups/collect-burst --sheet --opts '{"palette":["#5a3a00","#a86f00","#ffcf4a","#ffe9a8","#fffaf0"]}'
node -e "const j=require('./records/pickups/collect-burst/collect-burst.json');console.log(j.meta.pixelfx.frames, j.meta.pixelfx.columns, j.meta.size.w, j.meta.size.h)"
```

Expected: the output prints `42 7 784 648`, which is 42 frames of 112×108 in a 7-column by 6-row grid. If any number differs, stop and report it, because the CSS below depends on these numbers.

Then copy the sheet into the repo:

```bash
mkdir -p "<project root>/public/fx"
cp "<scratch>/pixelfx/records/pickups/collect-burst/collect-burst.png" "<project root>/public/fx/level-clear-sparkle.png"
```

Open `records/pickups/collect-burst/contact.png` with the image reader. It should show a gold flash, then rings and twinkles fading to empty.

- [ ] **Step 4: Create `src/components/LevelClear.tsx`**

```tsx
import { useEffect, useRef, useState } from 'react';
import { getSolved, subscribe } from '../lib/progress';
import { XP_PER_ANSWER } from '../lib/score';
import './LevelClear.css';

interface Props {
  room: string;
  total: number;
  /** The next level, or the map after the last level. */
  nextHref: string;
  nextLabel: string;
  /** url('/fx/level-clear-sparkle.png'), so it follows the site's base path. */
  sparkleSrc: string;
}

export default function LevelClear({ room, total, nextHref, nextLabel, sparkleSrc }: Props) {
  const [cleared, setCleared] = useState(false);
  const [fresh, setFresh] = useState(false);
  const was = useRef<boolean | null>(null);

  useEffect(() => {
    const update = () => {
      const now = total > 0 && Math.min(getSolved(room).length, total) === total;
      // Animate only when the level becomes clear while this page is open.
      if (was.current === false && now) setFresh(true);
      was.current = now;
      setCleared(now);
    };
    update();
    return subscribe(update);
  }, [room, total]);

  const xp = total * XP_PER_ANSWER;

  return (
    <div className="level-clear-wrap">
      <p className="sr-only" aria-live="polite">
        {fresh ? `Level clear! You earned ${xp} XP.` : ''}
      </p>
      {cleared && (
        <section
          className={`level-clear on-console${fresh ? ' is-fresh' : ''}`}
          aria-labelledby="level-clear-title"
          data-testid="level-clear"
        >
          <h2 id="level-clear-title">LEVEL CLEAR!</h2>
          <div className="level-clear-stars">
            {fresh && (
              <span className="level-clear-sparkle" aria-hidden="true" style={{ backgroundImage: `url(${sparkleSrc})` }} />
            )}
            <span className="level-clear-glyphs" aria-hidden="true">
              {[0, 1, 2].map((i) => (
                <span key={i} className="level-clear-star" style={{ animationDelay: `${i * 150}ms` }}>
                  ★
                </span>
              ))}
            </span>
            <span className="sr-only">3 of 3 stars</span>
          </div>
          <p className="level-clear-xp">+{xp} XP</p>
          <a className="btn" href={nextHref}>
            {nextLabel}
          </a>
        </section>
      )}
    </div>
  );
}
```

- [ ] **Step 5: Create `src/components/LevelClear.css`**

The sprite sheet is 7 columns × 6 rows of 112×108 frames, shown at 2× (224×216). The x animation steps through the 7 columns 6 times. The y animation steps once through the 6 rows over the same 1.4s and then holds past the last row. Because `no-repeat` is set, the sparkle ends empty.

```css
.level-clear-wrap { min-height: 1px; }
.level-clear {
  position: relative;
  overflow: hidden;
  margin: 1.5rem 0;
  padding: 1.25rem;
  text-align: center;
  background: var(--console);
  border: 3px solid var(--console-deep);
  box-shadow: 6px 6px 0 var(--shadow);
}
.level-clear h2 { margin: 0 0 0.75rem; color: var(--console-gold); font-size: clamp(0.9rem, 4vw, 1.3rem); }
.level-clear-stars { position: relative; display: inline-block; padding: 0.5rem 1rem; }
.level-clear-glyphs { position: relative; font-family: var(--font-sans); font-size: 2.2rem; letter-spacing: 0.4rem; color: var(--console-gold); }
.level-clear-star { display: inline-block; }
.level-clear-xp { font-family: var(--font-pixel); font-size: 0.75rem; color: var(--console-teal); margin: 0.5rem 0 1rem; }

.level-clear.is-fresh .level-clear-star { animation: level-clear-star 0.3s steps(3, end) both; }
@keyframes level-clear-star {
  from { opacity: 0; transform: scale(0.4); }
  to { opacity: 1; transform: scale(1); }
}

.level-clear-sparkle {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 224px;
  height: 216px;
  margin: -120px 0 0 -112px;
  background-repeat: no-repeat;
  background-size: 1568px 1296px;
  background-position: 0 0;
  image-rendering: pixelated;
  pointer-events: none;
  animation:
    level-clear-sparkle-x 0.2333s steps(7) 6,
    level-clear-sparkle-y 1.4s steps(6) 1 forwards;
}
@keyframes level-clear-sparkle-x {
  from { background-position-x: 0; }
  to { background-position-x: -1568px; }
}
@keyframes level-clear-sparkle-y {
  from { background-position-y: 0; }
  to { background-position-y: -1296px; }
}

@media (prefers-reduced-motion: reduce) {
  .level-clear-sparkle { display: none; }
}
```

- [ ] **Step 6: Add LevelClear to `src/layouts/RoomLayout.astro`**

1. Add to the imports:

   ```astro
   import LevelClear from '../components/LevelClear.tsx';
   ```

2. Insert this directly after `<slot />`:

   ```astro
   {
     d.questions > 0 && (
       <LevelClear
         client:load
         room={room.id}
         total={d.questions}
         nextHref={nextLevel ? nextLevel.href : url('/')}
         nextLabel={nextLevel ? `▶ NEXT: LEVEL ${nextLevel.n}` : '▶ BACK TO MAP'}
         sparkleSrc={url('/fx/level-clear-sparkle.png')}
       />
     )
   }
   ```

- [ ] **Step 7: Credit the sparkle and fonts in `README.md`**

Insert this section before `## Licence`:

```markdown
## Credits

- Level-clear sparkle: the `pickups/collect-burst` effect from [pixelfx](https://github.com/patch-gg/pixelfx) (MIT), rendered once and recolored to the site's gold palette (`public/fx/level-clear-sparkle.png`).
- Fonts: Press Start 2P and IBM Plex Sans/Mono (SIL Open Font License), self-hosted through Fontsource.
```

- [ ] **Step 8: Run the checks**

Run: `npm run check`
Expected: `0 errors`, `0 warnings`, `0 hints`.

Run: `npm test`
Expected: `227 passed`.

Run: `npx playwright test` (check the port first)
Expected: `32 passed`.

- [ ] **Step 9: Commit**

```bash
git add public/fx/level-clear-sparkle.png src/components/LevelClear.tsx src/components/LevelClear.css src/layouts/RoomLayout.astro README.md tests/e2e/site.spec.ts
git commit -m "feat: one-time level clear with star pop and pixel sparkle"
```

---

### Task 7: Verification (both themes, accessibility, phone, rules)

**Files:**
- None, unless a check fails. A fix gets its own `fix: …` commit.

- [ ] **Step 1: Run the full suites**

Run: `npm run check`
Expected: `0 errors`, `0 warnings`, `0 hints`.

Run: `npm test`
Expected: `227 passed`.

Run: `npx playwright test` (check the port first)
Expected: `32 passed`. This includes the 20 phone-width checks.

- [ ] **Step 2: Run the rule greps**

Each of these must print nothing:

```bash
grep -rnE "gradient|blur\(|backdrop-filter|infinite|border-radius: *[1-9]" src
grep -rnE "var\(--(panel|panel-2|line|text|accent|accent-ink|danger|info|warn|radius)\)" src
grep -rn "RoomCard\|Bug Hunting Rooms" src README.md
grep -rn "â€\|Ã" src tests README.md
```

Run: `git status --short`
Expected: clean.

- [ ] **Step 3: Confirm the dark-mode Chrome flag works**

1. Start `npm run preview` in the background. Note the PIDs listening on 4321 with `Get-NetTCPConnection -LocalPort 4321 -State Listen`.
2. Run:

   ```bash
   node -e "const { chromium } = require('@playwright/test'); (async () => { const b = await chromium.launch({ args: ['--force-dark-mode'] }); const p = await b.newPage(); await p.goto('http://localhost:4321/'); console.log(await p.evaluate(() => matchMedia('(prefers-color-scheme: dark)').matches), await p.evaluate(() => getComputedStyle(document.body).backgroundColor)); await b.close(); })()"
   ```

   Expected: `true rgb(29, 26, 47)`.

   If it prints `false`, report it. In that case the Night Lighthouse run below can't be trusted: use the Day results and say in the report that Night contrast was checked only by the token table.

- [ ] **Step 4: Run Lighthouse accessibility in both themes**

Use the preview from Step 3. If Chrome isn't found, set `CHROME_PATH` to Playwright's Chromium under `%LOCALAPPDATA%\ms-playwright`.

```bash
npx --yes lighthouse@13.6.0 http://localhost:4321/ --only-categories=accessibility --chrome-flags="--headless=new" --output=json --output-path=./lh-home-day.json --quiet
npx --yes lighthouse@13.6.0 http://localhost:4321/ --only-categories=accessibility --chrome-flags="--headless=new --force-dark-mode" --output=json --output-path=./lh-home-night.json --quiet
npx --yes lighthouse@13.6.0 http://localhost:4321/rooms/xss/ --only-categories=accessibility --chrome-flags="--headless=new" --output=json --output-path=./lh-xss-day.json --quiet
npx --yes lighthouse@13.6.0 http://localhost:4321/rooms/xss/ --only-categories=accessibility --chrome-flags="--headless=new --force-dark-mode" --output=json --output-path=./lh-xss-night.json --quiet
node -e "for (const f of ['home-day','home-night','xss-day','xss-night']) { const r = require('./lh-' + f + '.json'); console.log(f, r.categories.accessibility.score * 100, Object.values(r.audits).filter(a => a.score === 0).map(a => a.id).join(' ')); }"
```

Expected: all four scores are at least 95, and no failing audit is listed.

If a score is lower:
1. Fix the cause, which is usually a contrast pair. Use only the token values from the Global Constraints, or darken or lighten within the same hue.
2. Commit it as `fix: …`.
3. Re-run Lighthouse.

Afterwards, delete `lh-*.json` and stop exactly the preview PIDs you started. Then confirm port 4321 is free.

- [ ] **Step 5: Look at the pages**

With the preview still running, before you stop it:

1. Take Playwright screenshots of these four views:
   - `/` at 1280×800, Night;
   - `/` at 375×812, Day;
   - `/rooms/xss/` at 375×812, Night, after clearing all 4 questions;
   - `/rooms/reports/` at 1280×800, Day.
2. Save them to your scratch folder, not the repo.
3. Open each one with the image reader and confirm:
   - pixel type appears only on the wordmark, headings, labels, numbers and buttons;
   - there are no rounded corners, blur or glow;
   - nothing overlaps;
   - the level tiles are one per row at 375px;
   - the stars and HUD are readable in Day.
4. Report what you saw. Fix only clear defects, as `fix: …` commits.

- [ ] **Step 6: Report**

The report lists:
- suite counts;
- grep results;
- the dark-flag result;
- the four Lighthouse scores;
- screenshot notes;
- PIDs started and stopped;
- the final `git status --short`.
