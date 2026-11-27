# Bug Hunting Course — Design Spec

Date: 2026-11-27
Status: approved design, awaiting spec review

## Goal

An interactive, TryHackMe-quality course website that teaches total beginners the web
vulnerability classes covered in *Real-World Bug Hunting: A Field Guide to Web Hacking*
(Peter Yaworski, No Starch Press, 2019). Each bug class becomes a "room" that a beginner
can understand without prior security knowledge.

The site may go live and be open-sourced on GitHub later. No GitHub or hosting work is
part of this spec.

## Audience

Total beginners to web security. Every explanation assumes no prior knowledge: plain
language, an everyday analogy, and a visual walkthrough before any technical detail.

## Non-goals (v1)

- User accounts, login, server-side progress, leaderboards.
- Hands-on labs or simulated vulnerable apps (may be added later per room).
- Hiding quiz answers from people who read page source.
- Search, comments, i18n.

## Phases

The work is split into two phases, each with its own implementation plan.

- **Phase 1 — Platform + pilot rooms.** Astro project, all shared components, the home
  page, the room page, and two pilot rooms built to final quality:
  **Open Redirect** (ch. 2) and **Cross-Site Scripting** (ch. 7).
- **Phase 2 — Remaining content.** Room 0 "Bug Bounty Basics" (ch. 1), rooms for
  ch. 3–6 and 8–18, and a final room "Finding Bugs & Writing Reports" (ch. 19–20).
  Every Phase 2 room follows the pilot room template.

## Architecture

- **Location:** `<project root>\`
- **Stack:** Astro (static output) + `@astrojs/mdx` + `@astrojs/react`. React is used only
  for interactive islands, hydrated with `client:visible`.
- **Styling:** plain CSS with custom properties (design tokens) in one global stylesheet
  plus Astro scoped styles. Dark theme by default, light theme toggle. No CSS framework.
- **Content:** one Astro content collection, `rooms`, defined in `src/content.config.ts`
  with a `glob()` loader over `src/content/rooms/*.mdx` and a Zod schema.
- **Routes:**
  - `/` — hero, then room cards grouped by track, each card showing difficulty,
    estimated minutes and the reader's progress.
  - `/rooms/[slug]` — one room, rendered as numbered collapsible tasks with a room
    progress bar.

### Room schema (frontmatter)

| Field | Type | Notes |
|---|---|---|
| `title` | string | e.g. "Cross-Site Scripting" |
| `order` | number | position on the home page; 0 = Basics |
| `chapter` | string | book chapter(s), e.g. "7" or "19–20" |
| `track` | enum | `basics`, `client-side`, `injection`, `server-side`, `logic`, `method` |
| `difficulty` | enum | `easy`, `medium`, `hard` |
| `minutes` | number | estimated reading/play time |
| `summary` | string | one sentence for the card and meta description |
| `sources` | array of `{ title, url }` | public reports the room retells |
| `questions` | number | count of `<Question>` boxes in the room; drives the progress bar |

The slug comes from the file name (`07-xss.mdx` → `xss` after stripping the numeric prefix).

### Room content template

Each room's MDX body uses `<Task>` sections in this order:

1. **The idea** — everyday analogy + what the bug is, in plain language.
2. **Watch the attack** — an `<AttackFlow>` stepper.
3. **Real cases** — 1–2 real reports from the book, retold briefly in original words,
   linking to the public report.
4. **Spot it / stop it** — where hunters look, and how developers fix it.
5. **Check yourself** — `<Question>` boxes built from the chapter's takeaways.

## Components

### `AttackFlow` (React island)

- **Props:** `actors: { id, label, kind }[]` (kind: attacker, victim, browser, server,
  internal) and `steps: { from, to, label, caption, detail? }[]`.
- **Behavior:** renders actors as columns in an SVG sequence diagram. Back/Next buttons
  and Left/Right arrow keys move one step. Steps up to the current one are drawn;
  the current arrow is highlighted; its `caption` shows below the diagram; `detail`
  (an HTTP request or payload) shows in a monospace block. A step counter
  ("3 / 6") and a Restart button.
- **Accessibility:** buttons are real `<button>`s; caption region is `aria-live="polite"`;
  arrow animation is disabled under `prefers-reduced-motion`.
- Step navigation logic lives in a pure function (`clampStep`) so it can be unit tested.

### `Question` (React island)

- **Props:** `id` (unique within the room), `room` (slug), `prompt`, `answer`
  (string or string[] of accepted answers), `hint?`.
- **Behavior:** text input + Submit. Comparison uses `normalizeAnswer` (trim, lowercase,
  collapse whitespace, strip surrounding quotes). Correct → green state, saved to
  progress, input locked. Wrong → shake + "Not quite". Hint button reveals the hint;
  "Reveal answer" shows it and marks the question as revealed (not counted as solved).
- On mount, restores the solved state from progress.

### `progress.ts`

- Stores `{ [roomSlug]: string[] }` (solved question ids) under one localStorage key.
- `getSolved(room)`, `markSolved(room, id)`, `subscribe(fn)`.
- Every storage read/write is in `try/catch`; when storage is unavailable, state is kept
  in memory for the session and the site works normally.
- Broadcasts a `progress-change` event on `window` so the room progress bar and home
  page cards update without a reload.

### Astro components

- `BaseLayout.astro` — HTML shell, meta/OG tags, theme toggle, header, footer with book
  credit.
- `RoomLayout.astro` — room header (title, chapter, difficulty, minutes), progress bar,
  sources list, book credit, prev/next room links.
- `Task.astro` — numbered collapsible section (`<details>` based).
- `RoomCard.astro` — home page card.
- `ProgressBar` (small React island) — reads `progress.ts`; receives the room's total
  from the frontmatter `questions` field.

## Content and copyright rules

- All room text is original, plain-language writing. No passages, figures, or code
  listings are copied from the book.
- Every room credits the book and chapter, links to the publisher's page for the book,
  and links each retold case to its original public report.
- Planned licensing for open-sourcing: code MIT, written content CC BY-SA 4.0
  (`LICENSE` and `LICENSE-CONTENT`).

## Error handling

- Invalid or missing frontmatter fails the build via the Zod schema.
- `AttackFlow` with zero steps renders the actors and a "No steps" note rather than
  crashing; a step referencing an unknown actor id fails at build time via a check in
  the component's prop validation (thrown during SSR).
- `Question` ids and counts: a Vitest content test reads every room `.mdx` file and fails
  if any `<Question id="...">` is duplicated within a room, or if the number of
  `<Question>` tags differs from the frontmatter `questions` value.
- localStorage failures are handled as described in `progress.ts`.

## Testing

- `astro check` — types and content schema.
- Vitest unit tests: `progress.ts` (normal, blocked storage, subscribe),
  `normalizeAnswer`, `clampStep`, and the room content test (unique question ids,
  `questions` count matches).
- Playwright smoke test: open the XSS room, step through the attack flow, answer a
  question correctly, reload, and confirm it is still solved and the progress bar moved.
- `astro build` must succeed with no warnings from the content layer.

## Success criteria

- A beginner can open the XSS room and, using only the page, explain what XSS is and
  answer every question.
- Both pilot rooms work on a 375px-wide phone screen with no horizontal scrolling.
- Lighthouse accessibility score ≥ 95 on the home page and a room page.
- Adding a Phase 2 room requires only a new `.mdx` file — no component changes.
