# Bug Quest: Boss Rooms, Living Background and Sound — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** split every level into a chapter room and a separate quiz (boss) room; add a drifting pixel sky, a squashable wandering bug, smooth modern motion and glowing gold stars; and add synthesised 8-bit sound effects with a mute button.

**Architecture:**
- **Quiz content:** the questions move from each room's MDX into a new `quizzes` content collection, rendered by a new `/rooms/<slug>/quiz/` page with its own `QuizLayout`.
- **Motion and sound:** these live in three small framework-free modules:
  - `src/lib/sky.ts` draws on a canvas;
  - `src/lib/bug.ts` drives the DOM bug with CSS animations;
  - `src/lib/sound.ts` makes Web Audio tones.
  - Each is mounted from a tiny `.astro` component or BaseLayout's script.
- **The remaining smooth touches:** CSS plus small changes to the existing React islands.

**Tech Stack:** Astro 7.4, @astrojs/mdx 8, @astrojs/react 7, React 19, TypeScript 6, Vitest 5 (jsdom), Playwright 1.65. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-11-29-bug-quest-boss-rooms-motion-sound-design.md`

## Execution notes (from the user)

- **Models:** sonnet and haiku implement; Opus 5.5 does every review (each task and the final whole-plan review). Implementers never use opus.

  | Task | Model | Why |
  |---|---|---|
  | 1 | sonnet | content move, routes, two layouts, many test edits |
  | 2 | sonnet | CSS motion across several components, XP roll |
  | 3 | sonnet | canvas module and theme plumbing |
  | 4 | sonnet | Web Audio module, header layout at 320px |
  | 5 | sonnet | DOM bug with timers and Playwright clock |
  | 6 | haiku | verification only |

- **Rules for every task:**
  - Local commits only. Never push.
  - Use the configured git identity. Never pass `--author`.
  - No `Co-Authored-By` trailer and no AI attribution lines.
  - Never kill a process you didn't start.
- **Port check:** before Playwright, run `powershell -NoProfile -Command "Get-NetTCPConnection -LocalPort 4321 -State Listen -ErrorAction SilentlyContinue"`. It must print nothing; if it prints anything, report it and stop.
- **Editing:**
  - Use the Edit or Write tools for files, not `sed`, to avoid encoding damage. Content files use CRLF line endings; keep them.
  - Afterwards, `grep -rn "â€\|Ã" src tests` must print nothing.

## Global Constraints

- **Saved progress:** keep the storage key `bhr-progress-v1`, its format `Record<string, string[]>`, and every question id exactly as they are. Progress saved before this change must keep counting.
- **Unchanged pages and behaviour:** chapter room URLs stay `/rooms/<slug>/`, quiz rooms are `/rooms/<slug>/quiz/`, and map tiles and CONTINUE keep pointing to the chapter room.
- **Reduced motion:**
  - The existing kill switch in `global.css` (`animation/transition: none !important`) stays.
  - Every JS effect also checks `matchMedia('(prefers-reduced-motion: reduce)')` itself: the sky draws one still frame, and the bug never starts.
- **Animation rules:**
  - No CSS animation may use `infinite`.
  - No `blur()`, no gradients, no `backdrop-filter`, no `border-radius` above 0.
  - The only glow allowed is the star `text-shadow` from Task 2.
- **Fonts:** Press Start 2P only for headings, labels and buttons, at 0.625rem or larger; IBM Plex for body text.
- **Header:** the top bar must not overlap the wordmark at 320px or 375px. At 375px the wordmark, XP and both switches sit on one row.
- **Accessibility:** Lighthouse accessibility 100 (day) and axe-core 0 violations in both themes, on `/`, `/rooms/xss/` and `/rooms/xss/quiz/`.
- **Sound storage:** key `bq-sound`, values `'on'` and `'off'`; missing means on. Every storage access is wrapped in try/catch.
- **Running test counts:** `npm test` all pass; e2e counts are listed per task (35 now, then 58, 61, 63, 64, 67).

## File structure

| File | Task | Responsibility |
|---|---|---|
| `src/content/quizzes/*.mdx` (19, new) | 1 | the boss questions for each level |
| `src/content.config.ts` | 1 | adds the `quizzes` collection |
| `src/lib/rooms.ts` | 1 | adds `getQuiz(id)` |
| `src/pages/rooms/[slug]/index.astro` (moved) | 1 | chapter room page |
| `src/pages/rooms/[slug]/quiz.astro` (new) | 1 | quiz room page |
| `src/layouts/RoomLayout.astro` | 1, 5 | chapter layout: boss call to action instead of progress and level clear; passes `bug` |
| `src/layouts/QuizLayout.astro` (new) | 1 | quiz layout: strip, progress, questions, level clear |
| `src/components/Task.astro` | 1 | drops the BOSS badge |
| `src/styles/global.css` | 1–3 | shared strip and head styles, star tokens, view transitions, button glide, `html` background |
| `src/components/LevelTile.astro`, `src/pages/index.astro` | 2, 5 | rise-in and lift; home passes `bug` |
| `src/components/Stars.tsx`/`.css`, `ProgressBar.tsx`/`.css`, `LevelClear.tsx`/`.css` | 2, 4 | pops, glow, clear sound |
| `src/lib/roll.ts` (new), `src/components/Hud.tsx` | 2 | XP roll-up |
| `src/lib/sky.ts`, `src/components/Sky.astro` (new) | 3 | drifting sky |
| `src/lib/sound.ts` (new), `src/layouts/BaseLayout.astro`, `src/components/Question.tsx` | 4 | sound effects and mute |
| `src/lib/bug.ts`, `src/components/Bug.astro` (new) | 5 | wandering bug |
| `tests/unit/*.test.ts`, `tests/e2e/site.spec.ts` | all | tests |

---

### Task 1: Boss rooms (split the quiz from the chapter)

**Files:**
- Create:
  - `src/content/quizzes/<same 19 file names>.mdx`;
  - `src/pages/rooms/[slug]/quiz.astro`;
  - `src/layouts/QuizLayout.astro`.
- Move: `src/pages/rooms/[slug].astro` → `src/pages/rooms/[slug]/index.astro`.
- Modify:
  - the 19 files in `src/content/rooms/*.mdx` (part 5 removed);
  - `src/content.config.ts`;
  - `src/lib/rooms.ts`;
  - `src/layouts/RoomLayout.astro`;
  - `src/components/Task.astro`;
  - `src/styles/global.css`.
- Test: `tests/unit/rooms-content.test.ts` and `tests/e2e/site.spec.ts`.

**Interfaces:**
- Produces:
  - `getQuiz(id: string): Promise<CollectionEntry<'quizzes'> | undefined>` in `src/lib/rooms.ts`.
  - `QuizLayout` props `{ room: CollectionEntry<'rooms'>; next?: CollectionEntry<'rooms'> }`.
  - The quiz URL is `${level.href}quiz/`.
  - Class names that later tasks and tests use: `a.boss-cta`, `.boss-note`, `.boss-call`, `a.quiz-back`, `.quiz-arena`.
  - `RoomLayout` still passes nothing new to `BaseLayout`; Task 5 adds `bug`.

- [ ] **Step 1: Rewrite the content test (failing first)**

Replace `tests/unit/rooms-content.test.ts` with:

```ts
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const dir = join(process.cwd(), 'src/content/rooms');
const quizDir = join(process.cwd(), 'src/content/quizzes');
const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.mdx')) : [];

describe('room content', () => {
  it('has at least one room', () => {
    expect(files.length).toBeGreaterThan(0);
  });

  describe.each(files)('%s', (file) => {
    const src = readFileSync(join(dir, file), 'utf8');
    const quizPath = join(quizDir, file);
    const quiz = existsSync(quizPath) ? readFileSync(quizPath, 'utf8') : '';
    const slug = file.replace(/\.mdx$/, '').replace(/^\d+-/, '');
    const tags = quiz.match(/<Question\b/g) ?? [];
    const ids = [...quiz.matchAll(/<Question\b[^>]*?\bid="([^"]+)"/gs)].map((m) => m[1]);
    const rooms = [...quiz.matchAll(/<Question\b[^>]*?\broom="([^"]+)"/gs)].map((m) => m[1]);
    const declared = Number(/^questions:\s*(\d+)\s*$/m.exec(src)?.[1]);

    it('has a quiz file with the same name', () => expect(existsSync(quizPath)).toBe(true));
    it('keeps every question out of the chapter room', () => expect(src).not.toMatch(/<Question\b/));
    it('has no <Task> wrapper in the quiz file', () => expect(quiz).not.toMatch(/<Task\b/));
    it('gives every <Question> an id', () => expect(ids.length).toBe(tags.length));
    it('uses unique question ids', () => expect(new Set(ids).size).toBe(ids.length));
    it('declares the right question count in frontmatter', () => {
      expect(tags.length).toBeGreaterThan(0);
      expect(declared).toBe(tags.length);
    });
    it('hydrates every <Question> with client:visible', () => {
      // id/room/client:visible come first on Question, so the directive appears before any '>' in a prop value.
      const hydrated = quiz.match(/<Question\b[^>]*?\bclient:visible\b/gs) ?? [];
      expect(hydrated.length).toBe(tags.length);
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
      const task1 = src.split(/<Task\b/)[1] ?? '';
      expect(task1).toContain('**Words to know**');
    });
    it('links to other rooms only through <RoomLink>', () => {
      expect(src + quiz).not.toMatch(/\]\(\/rooms\/|href="\/rooms\//);
    });
    it('has a "Test safely" bullet in Spot it / stop it', () => {
      const task4 = src.split(/<Task\b/)[4] ?? '';
      expect(task4).toContain('Test safely');
    });
    it('sets room to the file slug on every <Question>', () => {
      expect(rooms.length).toBe(tags.length);
      expect(rooms.every((r) => r === slug)).toBe(true);
    });
  });

  it('has no quiz file without a room', () => {
    const quizzes = existsSync(quizDir) ? readdirSync(quizDir).filter((f) => f.endsWith('.mdx')) : [];
    expect(quizzes.sort()).toEqual([...files].sort());
  });

  it('uses unique order values and slugs across rooms', () => {
    const orders = files.map((f) => /^order:\s*(\d+)\s*$/m.exec(readFileSync(join(dir, f), 'utf8'))?.[1]);
    expect(orders.every((o) => o !== undefined)).toBe(true);
    expect(new Set(orders).size).toBe(files.length);
    const slugs = files.map((f) => f.replace(/\.mdx$/, '').replace(/^\d+-/, ''));
    expect(new Set(slugs).size).toBe(files.length);
  });
});
```

- [ ] **Step 2: Run it and confirm it fails**

Run: `npx vitest run tests/unit/rooms-content.test.ts`
Expected: FAIL. The failures include "has a quiz file with the same name" and "keeps every question out of the chapter room".

- [ ] **Step 3: Move part 5 of every room into a quiz file**

Write this one-off script to the **scratchpad** (not the repo), for example `<scratchpad>/split-quizzes.mjs`. Run it from the project root with `node <scratchpad>/split-quizzes.mjs`, and never commit it.

```js
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';

const src = 'src/content/rooms/';
const out = 'src/content/quizzes/';
mkdirSync(out, { recursive: true });
for (const f of readdirSync(src).filter((f) => f.endsWith('.mdx'))) {
  const text = readFileSync(src + f, 'utf8');
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const at = text.indexOf('<Task n={5}');
  if (at < 0) throw new Error(`${f}: no part 5`);
  const inner = text
    .slice(at)
    .replace(/^<Task n=\{5\}[^>]*>/, '')
    .replace(/<\/Task>\s*$/, '')
    .trim();
  if (/<Task\b/.test(inner)) throw new Error(`${f}: part 5 is not the last part`);
  const room = text
    .slice(0, at)
    .trimEnd()
    .replace(/^import Question from '\.\.\/\.\.\/components\/Question\.tsx';\r?\n/m, '');
  writeFileSync(src + f, room + eol);
  writeFileSync(out + f, `import Question from '../../components/Question.tsx';${eol}${eol}${inner}${eol}`);
}
console.log('split done');
```

Check: `git diff --stat src/content/rooms` shows 19 files changed. `grep -c "<Question" src/content/quizzes/*.mdx` shows 4 or 5 per file: 5 for ssrf, rce, oauth and reports, and 4 for the rest. `grep -l "<Question" src/content/rooms` prints nothing.

- [ ] **Step 4: Add the `quizzes` collection**

In `src/content.config.ts`, add after the `rooms` collection:

```ts
const quizzes = defineCollection({
  loader: glob({
    base: './src/content/quizzes',
    pattern: '*.mdx',
    // Same ids as rooms: "07-xss.mdx" -> "xss"
    generateId: ({ entry }) => entry.replace(/\.mdx$/, '').replace(/^\d+-/, ''),
  }),
  schema: z.object({}),
});
```

Then change the export to `export const collections = { rooms, quizzes };`.

- [ ] **Step 5: Add `getQuiz` to `src/lib/rooms.ts`**

Change the import line to `import { getCollection, getEntry, type CollectionEntry } from 'astro:content';` and append:

```ts
export async function getQuiz(id: string): Promise<CollectionEntry<'quizzes'> | undefined> {
  return getEntry('quizzes', id);
}
```

- [ ] **Step 6: Move the chapter page and add the quiz page**

Run `git mv "src/pages/rooms/[slug].astro" "src/pages/rooms/[slug]/index.astro"`, then fix its imports to go one level further up:

```astro
---
import { render } from 'astro:content';
import RoomLayout from '../../../layouts/RoomLayout.astro';
import { getRooms } from '../../../lib/rooms';

export async function getStaticPaths() {
  const rooms = await getRooms();
  return rooms.map((room, i) => ({
    params: { slug: room.id },
    props: { room, prev: rooms[i - 1], next: rooms[i + 1] },
  }));
}

const { room, prev, next } = Astro.props;
const { Content } = await render(room);
---
<RoomLayout room={room} prev={prev} next={next}>
  <Content />
</RoomLayout>
```

Create `src/pages/rooms/[slug]/quiz.astro`:

```astro
---
import { render } from 'astro:content';
import QuizLayout from '../../../layouts/QuizLayout.astro';
import { getQuiz, getRooms } from '../../../lib/rooms';

export async function getStaticPaths() {
  const rooms = await getRooms();
  return rooms
    .map((room, i) => ({ room, next: rooms[i + 1] }))
    .filter(({ room }) => room.data.questions > 0)
    .map(({ room, next }) => ({ params: { slug: room.id }, props: { room, next } }));
}

const { room, next } = Astro.props;
const quiz = await getQuiz(room.id);
if (!quiz) throw new Error(`No quiz file for room "${room.id}" (expected src/content/quizzes/*-${room.id}.mdx)`);
const { Content } = await render(quiz);
---
<QuizLayout room={room} next={next}>
  <Content />
</QuizLayout>
```

- [ ] **Step 7: Move the shared strip and head styles into `global.css`**

Append to `src/styles/global.css`, before the `@media (prefers-reduced-motion: reduce)` block:

```css
/* Level strip and page head: shared by the chapter room and the quiz room. */
.level-strip { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem 1rem; font-size: 0.7rem; line-height: 1.8; color: var(--muted); }
.room-head { margin: 1rem 0 1.5rem; }
.room-head h1 { margin: 0.6rem 0; }
.room-summary { color: var(--muted); margin: 0; }
.room-meta { font-size: 0.7rem; line-height: 1.8; color: var(--world); margin: 0.9rem 0 0; }
```

- [ ] **Step 8: Replace `src/layouts/RoomLayout.astro`**

```astro
---
import type { CollectionEntry } from 'astro:content';
import BaseLayout from './BaseLayout.astro';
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
const refs = levels.map(({ id, total }) => ({ id, total }));
const level = levels.find((l) => l.id === room.id)!;
const prevLevel = prev ? levels.find((l) => l.id === prev.id) : undefined;
const nextLevel = next ? levels.find((l) => l.id === next.id) : undefined;
const chapterLabel = d.chapter.includes('–') ? `BOOK CHAPTERS ${d.chapter}` : `BOOK CHAPTER ${d.chapter}`;
---
<BaseLayout title={d.title} description={d.summary}>
  <nav class="level-strip pixel" aria-label="Breadcrumb">
    <a href={url('/')}>◀ MAP</a>
    <span aria-hidden="true">·</span>
    <span>LEVEL {level.n}</span>
    <span aria-hidden="true">·</span>
    <span>WORLD {track.world}: {track.label.toUpperCase()}</span>
    <span aria-hidden="true">·</span>
    <Stars client:load levels={refs} id={level.id} />
  </nav>

  <header class="room-head">
    <h1>{d.title}</h1>
    <p class="room-summary">{d.summary}</p>
    <p class="room-meta pixel">{d.difficulty.toUpperCase()} · {d.minutes} MIN · {chapterLabel}</p>
  </header>

  <slot />

  {
    d.questions > 0 && (
      <section class="boss-call on-console" aria-label="Boss">
        <a class="btn boss-cta" href={`${level.href}quiz/`}>▶ FIGHT THE BOSS</a>
        <p class="boss-note">{d.questions} questions · +100 XP each</p>
      </section>
    )
  }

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
  .boss-call { margin: 2rem 0 0; padding: 1.25rem; text-align: center; background: var(--console); border: 3px solid var(--console-deep); box-shadow: 6px 6px 0 var(--shadow); }
  .boss-cta { font-size: 0.8rem; }
  .boss-note { margin: 0.75rem 0 0; color: var(--console-muted); font-size: 0.95rem; }
  .room-ethics { margin-top: 2rem; padding: 0.8rem 1rem; background: var(--surface); border: 3px solid var(--shadow); border-left: 8px solid var(--star); }
  .room-sources { margin-top: 2.5rem; color: var(--muted); font-size: 0.95rem; }
  .room-sources h2 { color: var(--ink); font-size: 0.85rem; }
  .room-nav { display: flex; justify-content: space-between; gap: 1rem; flex-wrap: wrap; margin-top: 2rem; padding-top: 1.25rem; border-top: 4px solid var(--shadow); }
  .room-nav .btn { display: flex; flex-direction: column; gap: 0.4rem; max-width: 100%; }
  .room-nav .next { text-align: right; margin-left: auto; }
  .room-nav-title { font-family: var(--font-sans); font-size: 0.85rem; line-height: 1.3; }
</style>
```

- [ ] **Step 9: Create `src/layouts/QuizLayout.astro`**

```astro
---
import type { CollectionEntry } from 'astro:content';
import BaseLayout from './BaseLayout.astro';
import ProgressBar from '../components/ProgressBar.tsx';
import Stars from '../components/Stars.tsx';
import LevelClear from '../components/LevelClear.tsx';
import { url } from '../lib/site';
import { getLevels } from '../lib/rooms';

interface Props {
  room: CollectionEntry<'rooms'>;
  next?: CollectionEntry<'rooms'>;
}
const { room, next } = Astro.props;
const d = room.data;
const levels = await getLevels();
const refs = levels.map(({ id, total }) => ({ id, total }));
const level = levels.find((l) => l.id === room.id)!;
const nextLevel = next ? levels.find((l) => l.id === next.id) : undefined;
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
    <p class="room-meta pixel">{d.questions} QUESTIONS · +100 XP EACH</p>
    <ProgressBar client:load room={room.id} total={d.questions} />
  </header>

  <section class="quiz-arena" aria-label="Boss questions">
    <slot />
  </section>

  <LevelClear
    client:load
    room={room.id}
    total={d.questions}
    nextHref={nextLevel ? nextLevel.href : url('/')}
    nextLabel={nextLevel ? `▶ NEXT: LEVEL ${nextLevel.n}` : '▶ BACK TO MAP'}
    sparkleSrc={url('/fx/level-clear-sparkle.png')}
  />

  <p class="quiz-foot"><a class="quiz-back pixel" href={level.href}>◀ BACK TO CHAPTER</a></p>
</BaseLayout>

<style>
  .boss-tag { color: var(--star); }
  .quiz-foot { margin-top: 2rem; padding-top: 1.25rem; border-top: 4px solid var(--shadow); }
  .quiz-back { font-size: 0.7rem; }
</style>
```

- [ ] **Step 10: Drop the BOSS badge from `src/components/Task.astro`**

- Delete the line `const boss = n === 5;`.
- Delete the line `{boss && <span class="task-boss">BOSS</span>}`.
- Delete the `.task-boss { … }` style rule.

- [ ] **Step 11: Run the unit tests and the type check**

Run: `npx vitest run` and then `npm run check`.
Expected: all unit tests pass, and check reports 0 errors, 0 warnings, 0 hints.

- [ ] **Step 12: Update the e2e tests**

In `tests/e2e/site.spec.ts`:

(a) Replace lines 6–15 (the `roomsDir` through `questionIds` block) with:

```ts
const roomsDir = fileURLToPath(new URL('../../src/content/rooms/', import.meta.url));
const quizDir = fileURLToPath(new URL('../../src/content/quizzes/', import.meta.url));
const roomFiles = readdirSync(roomsDir).filter((f) => f.endsWith('.mdx'));
const slugOf = (f: string) => f.replace(/\.mdx$/, '').replace(/^\d+-/, '');
const roomPaths = roomFiles.map((f) => `/rooms/${slugOf(f)}/`);
const quizPaths = roomFiles.map((f) => `/rooms/${slugOf(f)}/quiz/`);
const roomTitles = roomFiles.map((f) =>
  /^title:\s*(.+)$/m.exec(readFileSync(roomsDir + f, 'utf8'))![1].trim().replace(/^(['"])(.*)\1$/, '$2'),
);

const roomTracks = roomFiles.map((f) => /^track:\s*(\S+)/m.exec(readFileSync(roomsDir + f, 'utf8'))![1]);
const questionIds = (file: string) =>
  [...readFileSync(quizDir + file, 'utf8').matchAll(/<Question\b[^>]*?\bid="([^"]+)"/gs)].map((m) => m[1]);
```

In the PLAY AGAIN test, change `f.replace(/\.mdx$/, '').replace(/^\d+-/, '')` to `slugOf(f)`.

(b) Replace the whole `test('XSS room: step through the attack, answer, and keep progress after reload', …)` with these two tests:

```ts
test('XSS chapter room: step through the attack, then head to the boss', async ({ page }) => {
  await page.goto('/rooms/xss/');
  await hydrated(page, '.flow');
  const flow = page.locator('.flow').first();
  await expect(flow.getByText('0 / 6')).toBeVisible();
  const next = flow.getByRole('button', { name: 'Next →' });
  for (let i = 0; i < 6; i++) await next.click();
  await expect(flow.getByText('6 / 6')).toBeVisible();
  await expect(next).toBeDisabled();
  await expect(flow.getByText('Step 6:')).toBeVisible();

  await expect(page.locator('form.question')).toHaveCount(0);
  const boss = page.locator('a.boss-cta');
  await expect(boss).toHaveText('▶ FIGHT THE BOSS');
  await expect(boss).toHaveAttribute('href', '/rooms/xss/quiz/');
  await expect(page.locator('.boss-note')).toHaveText('4 questions · +100 XP each');
});

test('XSS quiz room: answer, and keep progress after reload', async ({ page }) => {
  await page.goto('/rooms/xss/quiz/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Boss: Cross-Site Scripting (XSS)');
  await expect(page.getByTestId('room-progress')).toHaveText('0 of 4 questions solved');

  const form = 'form[data-question="stored-name"]';
  await hydrated(page, form);
  await page.locator(form).getByRole('textbox').fill('Stored');
  await page.locator(form).getByRole('button', { name: 'Enter' }).click();
  await expect(page.locator(form).getByText('Correct ✓')).toBeVisible();
  await expect(page.locator(form).getByText('Correct ✓')).toBeFocused();
  await expect(page.getByTestId('room-progress')).toHaveText('1 of 4 questions solved');

  await page.reload();
  await hydrated(page, form);
  await expect(page.locator(form).getByText('Correct ✓')).toBeVisible();
  await expect(page.locator(form).getByText('Correct ✓')).not.toBeFocused();
  await expect(page.getByTestId('room-progress')).toHaveText('1 of 4 questions solved');
});
```

(c) In these tests, change the URL from the chapter room to the quiz room:
- `'a wrong answer is rejected and not saved'`: `/rooms/open-redirect/` → `/rooms/open-redirect/quiz/`;
- `'Reveal answer leaves the question unsolved'`: the same change;
- `'the top bar counts XP and cleared levels'`: the same change;
- `'clearing a level shows LEVEL CLEAR, three stars and the next level'`: `/rooms/xss/` → `/rooms/xss/quiz/`;
- the reduced-motion `'level clear appears without any animation'`: `/rooms/xss/` → `/rooms/xss/quiz/`.

(d) Replace `test('a level page shows its level, world, book chapters and boss', …)` with:

```ts
test('a level page shows its level, world, book chapters and boss', async ({ page }) => {
  await page.goto('/rooms/reports/');
  const strip = page.getByRole('navigation', { name: 'Breadcrumb' });
  await expect(strip).toContainText('LEVEL 19');
  await expect(strip).toContainText("WORLD 6: THE HUNTER'S METHOD");
  await expect(page.locator('.room-meta')).toContainText('BOOK CHAPTERS 19–20');
  await expect(page.locator('a.boss-cta')).toHaveAttribute('href', '/rooms/reports/quiz/');
  await expect(page.getByRole('link', { name: /LEVEL 18/ })).toHaveAttribute('href', '/rooms/app-logic/');

  await page.goto('/rooms/reports/quiz/');
  const quizStrip = page.getByRole('navigation', { name: 'Breadcrumb' });
  await expect(quizStrip).toContainText('LEVEL 19');
  await expect(quizStrip).toContainText('BOSS');
  await expect(quizStrip.getByRole('link', { name: '◀ BACK TO CHAPTER' })).toHaveAttribute('href', '/rooms/reports/');
  await page.evaluate(
    ([key, ids]) => localStorage.setItem(key, JSON.stringify({ reports: ids })),
    [STORAGE_KEY, questionIds(roomFiles.find((f) => f.endsWith('-reports.mdx'))!)] as const,
  );
  await page.reload();
  await expect(page.getByTestId('level-clear').getByRole('link', { name: '▶ BACK TO MAP' })).toHaveAttribute('href', '/');
});
```

(e) Add these three tests right after it:

```ts
test('every chapter room sends you to its boss and holds no questions', async ({ page }) => {
  for (let i = 0; i < roomFiles.length; i++) {
    await page.goto(roomPaths[i]);
    await expect(page.locator('form.question')).toHaveCount(0);
    await expect(page.getByRole('progressbar')).toHaveCount(0);
    await expect(page.getByTestId('level-clear')).toHaveCount(0);
    await expect(page.locator('a.boss-cta')).toHaveAttribute('href', quizPaths[i]);
  }
});

test('every quiz room holds its questions, its progress and a way back', async ({ page }) => {
  for (let i = 0; i < roomFiles.length; i++) {
    await page.goto(quizPaths[i]);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Boss: ${roomTitles[i]}`);
    await expect(page.locator('form.question')).toHaveCount(questionIds(roomFiles[i]).length);
    await expect(page.getByRole('progressbar')).toHaveCount(1);
    await expect(page.locator('a.quiz-back')).toHaveAttribute('href', roomPaths[i]);
  }
});

test('progress saved before the split still clears the boss and the map tile', async ({ page }) => {
  // The open-redirect ids as they were before the quiz moved to its own file.
  const before = ['location-header', 'redirect-status', 'dot-trick', 'interstitial'];
  await page.goto('/');
  await page.evaluate(
    ([key, ids]) => localStorage.setItem(key, JSON.stringify({ 'open-redirect': ids })),
    [STORAGE_KEY, before] as const,
  );
  await page.goto('/rooms/open-redirect/quiz/');
  await expect(page.getByTestId('room-progress')).toHaveText('4 of 4 questions solved');
  await expect(page.getByTestId('level-clear')).toBeVisible();
  await page.goto('/');
  const tile = page.locator('a.level-tile[href="/rooms/open-redirect/"]');
  await tile.scrollIntoViewIfNeeded();
  await expect(tile.locator('[data-stars="3"]')).toHaveCount(1);
});
```

(f) In `test.describe('phone width', …)`, change `for (const path of ['/', ...roomPaths])` to `for (const path of ['/', ...roomPaths, ...quizPaths])`.

- [ ] **Step 13: Run the full e2e suite**

Run the port check, then `npx playwright test`.
Expected: **58 passed**. That's 35 − 1 (old XSS test) + 2 (split XSS tests) + 3 (new tests) + 19 (quiz phone-width tests).

- [ ] **Step 14: Commit**

```bash
git add -A src tests
git commit -m "feat: give every level its own boss room for the quiz"
```

---

### Task 2: Smooth motion and glowing gold stars

**Files:**
- Create: `src/lib/roll.ts` and `tests/unit/roll.test.ts`.
- Modify:
  - `src/styles/global.css`;
  - `src/components/Stars.tsx` and `Stars.css`;
  - `src/components/ProgressBar.tsx` and `ProgressBar.css`;
  - `src/components/LevelClear.tsx` and `LevelClear.css`;
  - `src/components/LevelTile.astro`;
  - `src/pages/index.astro`;
  - `src/components/Hud.tsx`;
  - `src/layouts/BaseLayout.astro`.
- Test: `tests/unit/roll.test.ts` and `tests/e2e/site.spec.ts`.

**Interfaces:**
- Consumes: the Task 1 layouts (no API).
- Produces:
  - `ROLL_MS = 600` and `rollAt(from: number, to: number, t: number): number` in `src/lib/roll.ts`;
  - the CSS utility class `.star-glow`;
  - the tokens `--star-fill`, `--star-edge` and `--star-glow`;
  - the `view-transition-name`s `site-header` and `sky`. `sky` is used by Task 3; the `::view-transition-*(sky)` rules are added here.
  - `LevelTile` gains a required prop `index: number`.

- [ ] **Step 1: Write the failing roll test**

`tests/unit/roll.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { ROLL_MS, rollAt } from '../../src/lib/roll';

describe('rollAt', () => {
  it('starts at from and ends at to', () => {
    expect(rollAt(0, 400, 0)).toBe(0);
    expect(rollAt(0, 400, 1)).toBe(400);
  });
  it('eases out (cubic)', () => {
    expect(rollAt(0, 400, 0.5)).toBe(350);
  });
  it('clamps t outside 0..1', () => {
    expect(rollAt(100, 500, -1)).toBe(100);
    expect(rollAt(100, 500, 2)).toBe(500);
  });
  it('counts down as well as up', () => {
    expect(rollAt(400, 0, 1)).toBe(0);
    expect(rollAt(400, 0, 0.5)).toBe(50);
  });
  it('takes 600 ms', () => {
    expect(ROLL_MS).toBe(600);
  });
});
```

Run: `npx vitest run tests/unit/roll.test.ts`. Expected: FAIL, because the module can't be found.

- [ ] **Step 2: Implement `src/lib/roll.ts`**

```ts
/** How long the HUD's XP number takes to count to a new value. */
export const ROLL_MS = 600;

/** The number to show at progress t (0..1) of a roll from `from` to `to`, with cubic ease-out. */
export function rollAt(from: number, to: number, t: number): number {
  const k = Math.min(1, Math.max(0, t));
  const eased = 1 - (1 - k) ** 3;
  return Math.round(from + (to - from) * eased);
}
```

Run: `npx vitest run tests/unit/roll.test.ts`. Expected: PASS (5 tests).

- [ ] **Step 3: Write the failing e2e tests**

Add to `tests/e2e/site.spec.ts`, after `'the top bar counts XP and cleared levels'`:

```ts
test('map tiles rise in and lift on hover', async ({ page }) => {
  await page.goto('/');
  const tile = page.locator('a.level-tile').first();
  expect(await tile.evaluate((el) => getComputedStyle(el).animationName)).toBe('rise');
  await tile.hover();
  await expect
    .poll(() => tile.evaluate((el) => getComputedStyle(el).transform))
    .toBe('matrix(1, 0, 0, 1, -3, -3)');
});

test('day stars are glowing gold with a dark edge', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  await page.evaluate(
    ([key, ids]) => localStorage.setItem(key, JSON.stringify({ basics: ids })),
    [STORAGE_KEY, questionIds(roomFiles.find((f) => f.endsWith('-basics.mdx'))!)] as const,
  );
  await page.reload();
  const star = page.locator('a.level-tile[href="/rooms/basics/"] .star-on').first();
  await star.scrollIntoViewIfNeeded();
  await expect(star).toHaveCSS('color', 'rgb(255, 201, 60)');
  expect(await star.evaluate((el) => getComputedStyle(el).textShadow)).toContain('rgb(122, 90, 0)');
});
```

Inside `test.describe('reduced motion', …)`, add:

```ts
  test('map tiles appear without rising', async ({ page }) => {
    await page.goto('/');
    expect(await page.locator('a.level-tile').first().evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
  });
```

Run the port check, then `npx playwright test -g "rise|glowing|without rising"`. Expected: the first two FAIL; "without rising" may already pass.

- [ ] **Step 4: Add the star tokens, the glow utility, view transitions and button glide to `global.css`**

**Night tokens.** In `:root`, after `--star: #ffcf4a;`, add:

```css
  /* Star glyphs: a fill, an outline (day only) and a soft glow. --star stays for gold text. */
  --star-fill: #ffcf4a;
  --star-edge: transparent;
  --star-glow: rgba(255, 207, 74, 0.45);
```

**Day tokens.** In BOTH day blocks (`:root[data-theme='light']` and the `prefers-color-scheme: light` block), after the `--star: #7a5a00;` line, add:

```css
  --star-fill: #ffc93c;
  --star-edge: #7a5a00;
  --star-glow: rgba(255, 201, 60, 0.6);
```

Then indent the lines to match the block.

**Button glide.** In the second `.btn { … }` rule (the one with `display: inline-block`), add the line:

```css
  transition: transform 90ms ease-out, box-shadow 90ms ease-out;
```

**Glow utility and page transitions.** Add before the `@media (prefers-reduced-motion: reduce)` block:

```css
/* Glowing gold star glyphs. The day outline keeps them at least 3:1 on cream. */
.star-glow {
  color: var(--star-fill);
  text-shadow:
    1px 0 0 var(--star-edge),
    -1px 0 0 var(--star-edge),
    0 1px 0 var(--star-edge),
    0 -1px 0 var(--star-edge),
    0 0 6px var(--star-glow);
}

/* Page changes: the browser's own cross-document view transitions (no library). */
@view-transition { navigation: auto; }
::view-transition-old(root) { animation: vt-out 180ms cubic-bezier(0.2, 0.8, 0.2, 1) both; }
::view-transition-new(root) { animation: vt-in 220ms cubic-bezier(0.2, 0.8, 0.2, 1) both; }
/* The top bar and the sky hold still while the page content moves. */
::view-transition-group(site-header),
::view-transition-old(site-header),
::view-transition-new(site-header),
::view-transition-group(sky),
::view-transition-old(sky),
::view-transition-new(sky) { animation: none; }
@keyframes vt-out { to { opacity: 0; transform: translateY(-8px); } }
@keyframes vt-in { from { opacity: 0; transform: translateY(8px); } }
```

**Reduced motion.** Inside the existing `@media (prefers-reduced-motion: reduce) { … }` block, add as its last rule:

```css
  ::view-transition-group(*), ::view-transition-old(*), ::view-transition-new(*) { animation: none !important; }
```

**Top bar name.** In `src/layouts/BaseLayout.astro`'s `<style>`, add `view-transition-name: site-header;` to the `.site-header` rule.

- [ ] **Step 5: Stars — glow and pop**

Replace `src/components/Stars.tsx` with:

```tsx
import { useEffect, useRef, useState } from 'react';
import { getProgress, subscribe } from '../lib/progress';
import { continueLevel, levelStars, starTotals, type LevelRef, type Stars as StarCount } from '../lib/score';
import './Stars.css';

interface Props {
  /** With `id`: all levels (needed to know which one is "continue"). Without: the levels to total up. */
  levels: LevelRef[];
  /** Show this one level's 0–3 stars. Leave out to show the star total for `levels`. */
  id?: string;
}

export default function Stars({ levels, id }: Props) {
  const [stars, setStars] = useState<StarCount>(0);
  const [isNext, setIsNext] = useState(false);
  const [total, setTotal] = useState(() => starTotals({}, levels));
  // Stars at index >= popFrom (and < stars) were earned while this page was open, so they pop.
  const [popFrom, setPopFrom] = useState<number | null>(null);
  const seen = useRef<number | null>(null);

  useEffect(() => {
    const update = () => {
      const p = getProgress();
      if (id) {
        const level = levels.find((l) => l.id === id);
        const now = level ? levelStars(p, level) : 0;
        if (seen.current !== null && now > seen.current) setPopFrom(seen.current);
        seen.current = now;
        setStars(now);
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
        <span className="star-on star-glow" aria-hidden="true">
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
          <span
            key={i}
            className={
              i < stars ? `star-on star-glow${popFrom !== null && i >= popFrom ? ' is-new' : ''}` : 'star-off'
            }
          >
            {i < stars ? '★' : '☆'}
          </span>
        ))}
      </span>
      <span className="sr-only">{stars} of 3 stars</span>
    </span>
  );
}
```

Replace `src/components/Stars.css` with:

```css
.stars-glyphs { font-family: var(--font-sans); font-size: 1.1rem; letter-spacing: 2px; line-height: 1; }
.stars-glyphs > span { display: inline-block; }
.star-off { color: var(--muted); }
.star-on.is-new { animation: star-pop 320ms cubic-bezier(0.34, 1.56, 0.64, 1) both; }
@keyframes star-pop {
  0% { transform: scale(0); }
  60% { transform: scale(1.3); }
  100% { transform: scale(1); }
}
.stars-total { font-family: var(--font-pixel); font-size: 0.7rem; white-space: nowrap; }
```

- [ ] **Step 6: Progress blocks pop**

In `src/components/ProgressBar.tsx`:
- change the import to `import { useEffect, useRef, useState } from 'react';`;
- replace the state and effect with:

```tsx
  const [done, setDone] = useState(0);
  // Blocks at index >= popFrom (and < done) filled while this page was open, so they pop.
  const [popFrom, setPopFrom] = useState<number | null>(null);
  const seen = useRef<number | null>(null);

  useEffect(() => {
    const update = () => {
      const now = Math.min(getSolved(room).length, total);
      if (seen.current !== null && now > seen.current) setPopFrom(seen.current);
      seen.current = now;
      setDone(now);
    };
    update();
    return subscribe(update);
  }, [room, total]);
```

- change the block `className` to:

```tsx
          <span
            key={i}
            className={`progress-block${i < done ? ' is-done' : ''}${
              popFrom !== null && i >= popFrom && i < done ? ' is-new' : ''
            }`}
          />
```

Append to `src/components/ProgressBar.css`:

```css
.progress-block.is-new { animation: block-pop 260ms cubic-bezier(0.34, 1.56, 0.64, 1) both; }
@keyframes block-pop {
  0% { transform: scale(0.6); }
  60% { transform: scale(1.15); }
  100% { transform: scale(1); }
}
```

- [ ] **Step 7: Level-clear stars glow**

In `src/components/LevelClear.tsx`, change `className="level-clear-star"` to `className="level-clear-star star-glow"`. The console box is dark in both themes, and `--star-fill` reads well on it.

- [ ] **Step 8: Map tiles rise in and lift**

**`LevelTile.astro`:**
- Add `index: number;` to `Props` and destructure it: `const { level, levels, index } = Astro.props;`.
- On the `<a class="level-tile" …>`, add `style={`--i: ${index}`}`.
- Change the `.level-tile` rule to add:

```css
    transition:
      transform 180ms cubic-bezier(0.34, 1.56, 0.64, 1),
      box-shadow 180ms cubic-bezier(0.34, 1.56, 0.64, 1);
    /* backwards (not both): after the rise ends, hover and focus can move the tile again. */
    animation: rise 420ms cubic-bezier(0.34, 1.56, 0.64, 1) backwards;
    animation-delay: calc(var(--i, 0) * 30ms);
```

- Replace `.level-tile:hover { border-color: var(--star); }` with:

```css
  .level-tile:hover { border-color: var(--star); }
  .level-tile:hover,
  .level-tile:focus-visible { transform: translate(-3px, -3px); box-shadow: 8px 8px 0 var(--shadow); }
  @keyframes rise {
    from { opacity: 0; transform: translateY(12px); }
  }
```

**`src/pages/index.astro`:** change `<LevelTile level={level} levels={refs} />` to `<LevelTile level={level} levels={refs} index={levels.indexOf(level)} />`.

- [ ] **Step 9: XP roll-up in the HUD**

Replace `src/components/Hud.tsx` with:

```tsx
import { useEffect, useRef, useState } from 'react';
import { getProgress, subscribe } from '../lib/progress';
import { clearedCount, xpFor, type LevelRef } from '../lib/score';
import { ROLL_MS, rollAt } from '../lib/roll';
import './Hud.css';

interface Props {
  levels: LevelRef[];
}

export default function Hud({ levels }: Props) {
  const [xp, setXp] = useState(0);
  const [shown, setShown] = useState(0);
  const [cleared, setCleared] = useState(0);
  const shownRef = useRef(0);
  const frame = useRef(0);

  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let mounted = false;
    const show = (v: number) => {
      shownRef.current = v;
      setShown(v);
    };
    const update = () => {
      const p = getProgress();
      const next = xpFor(p, levels);
      setXp(next);
      setCleared(clearedCount(p, levels));
      cancelAnimationFrame(frame.current);
      // First value after hydration, or reduced motion: jump straight there.
      if (!mounted || reduce) {
        show(next);
        return;
      }
      const from = shownRef.current;
      const start = performance.now();
      const tick = (now: number) => {
        const t = (now - start) / ROLL_MS;
        show(rollAt(from, next, t));
        if (t < 1) frame.current = requestAnimationFrame(tick);
      };
      frame.current = requestAnimationFrame(tick);
    };
    update();
    mounted = true;
    const unsubscribe = subscribe(update);
    return () => {
      unsubscribe();
      cancelAnimationFrame(frame.current);
    };
  }, [levels]);

  return (
    <p className="hud" data-testid="hud">
      <span className="hud-item">
        {/* The rolling digits are visual only; screen readers get the final value once. */}
        <span aria-hidden="true">
          XP <span className="hud-value">{String(shown).padStart(5, '0')}</span>
        </span>
        <span className="sr-only">{xp} XP</span>
      </span>
      <span className="hud-item">
        <span className="hud-value">
          <span className="hud-cleared">{cleared}</span>/{levels.length}
        </span>
        <span className="hud-word"> cleared</span>
      </span>
    </p>
  );
}
```

Existing e2e assertions such as `toContainText('XP 00100')` still match, because the visible digits come first in `textContent`.

- [ ] **Step 10: Run everything**

Run `npx vitest run`, then `npm run check`, then the port check, then `npx playwright test`.
Expected:
- unit: all pass;
- check: 0/0/0;
- e2e: **61 passed** (58 + 3).

- [ ] **Step 11: Commit**

```bash
git add -A src tests
git commit -m "feat: smooth page, tile, star and XP motion; glowing gold stars"
```

---

### Task 3: Drifting sky

**Files:**
- Create: `src/lib/sky.ts`, `src/components/Sky.astro` and `tests/unit/sky.test.ts`.
- Modify: `src/layouts/BaseLayout.astro`, `src/styles/global.css` and `tests/e2e/site.spec.ts`.

**Interfaces:**
- Consumes: the view-transition rules for `sky` from Task 2.
- Produces:
  - exported from `src/lib/sky.ts`: `Pt`, `Layer`, `NIGHT`, `DAY`, `SCALE = 3`, `FRAME_MS = 33`, `mulberry32(seed)`, `makeField(seed, w, h, density): Pt[]`, `offsetAt(timeMs, speed, w): number` and `startSky(canvas, win?): () => void`;
  - the canvas `canvas.sky`, which gets the attribute `data-still` under reduced motion.

- [ ] **Step 1: Write the failing unit tests**

`tests/unit/sky.test.ts`:

```ts
import { describe, expect, it, vi } from 'vitest';
import { makeField, offsetAt, startSky } from '../../src/lib/sky';

function fakeWin(reduce: boolean) {
  const requestAnimationFrame = vi.fn(() => 1);
  const win = {
    matchMedia: (q: string) => ({
      matches: reduce && q.includes('reduce'),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }),
    requestAnimationFrame,
    cancelAnimationFrame: vi.fn(),
    innerWidth: 300,
    innerHeight: 150,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    document,
    MutationObserver,
  } as unknown as Window & typeof globalThis;
  return { win, requestAnimationFrame };
}

function fakeCanvas() {
  const ctx = { clearRect: vi.fn(), fillRect: vi.fn(), fillStyle: '' };
  const canvas = { getContext: () => ctx, dataset: {} as DOMStringMap, width: 0, height: 0 } as unknown as HTMLCanvasElement;
  return { canvas, ctx };
}

describe('makeField', () => {
  it('is the same for the same seed', () => {
    expect(makeField(7, 100, 50, 100)).toEqual(makeField(7, 100, 50, 100));
  });
  it('differs for another seed', () => {
    expect(makeField(7, 100, 50, 100)).not.toEqual(makeField(8, 100, 50, 100));
  });
  it('places one point per `density` pixels, inside the box', () => {
    const pts = makeField(1, 100, 50, 100);
    expect(pts).toHaveLength(50);
    expect(pts.every((p) => p.x >= 0 && p.x < 100 && p.y >= 0 && p.y < 50)).toBe(true);
  });
  it('always places at least one point', () => {
    expect(makeField(1, 2, 2, 1000)).toHaveLength(1);
  });
});

describe('offsetAt', () => {
  it('moves speed pixels per second', () => {
    expect(offsetAt(1500, 2, 100)).toBe(3);
  });
  it('wraps inside [0, w)', () => {
    const o = offsetAt(123_456_789, 6, 50);
    expect(o).toBeGreaterThanOrEqual(0);
    expect(o).toBeLessThan(50);
  });
  it('is 0 for an empty width', () => {
    expect(offsetAt(5000, 3, 0)).toBe(0);
  });
});

describe('startSky', () => {
  it('draws one still frame and never animates with reduced motion', () => {
    const { win, requestAnimationFrame } = fakeWin(true);
    const { canvas, ctx } = fakeCanvas();
    startSky(canvas, win);
    expect(ctx.fillRect).toHaveBeenCalled();
    expect(requestAnimationFrame).not.toHaveBeenCalled();
    expect('still' in canvas.dataset).toBe(true);
    expect(canvas.width).toBe(100);
    expect(canvas.height).toBe(50);
  });
  it('starts the animation loop otherwise, and stop() ends it', () => {
    const { win, requestAnimationFrame } = fakeWin(false);
    const { canvas } = fakeCanvas();
    const stop = startSky(canvas, win);
    expect(requestAnimationFrame).toHaveBeenCalledTimes(1);
    expect('still' in canvas.dataset).toBe(false);
    stop();
    expect(win.cancelAnimationFrame).toHaveBeenCalled();
  });
  it('does nothing without a 2D context', () => {
    const { win } = fakeWin(false);
    const canvas = { getContext: () => null, dataset: {} } as unknown as HTMLCanvasElement;
    expect(() => startSky(canvas, win)()).not.toThrow();
  });
});
```

Run: `npx vitest run tests/unit/sky.test.ts`. Expected: FAIL, because the module can't be found.

- [ ] **Step 2: Implement `src/lib/sky.ts`**

```ts
export interface Pt {
  x: number;
  y: number;
}
export interface Layer {
  seed: number;
  /** Canvas pixels per point: higher means fewer points. */
  density: number;
  /** Canvas pixels per second, drifting left. */
  speed: number;
  color: string;
}

/** One canvas pixel is a SCALE x SCALE block on screen. */
export const SCALE = 3;
/** About 30 fps. */
export const FRAME_MS = 33;

export const NIGHT: Layer[] = [
  { seed: 11, density: 600, speed: 2, color: '#3b3557' },
  { seed: 23, density: 2400, speed: 6, color: '#b9b2d4' },
];
export const DAY: Layer[] = [
  { seed: 37, density: 25000, speed: 3, color: '#e9e1cc' },
  { seed: 53, density: 25000, speed: 7, color: '#fffaf0' },
];
/** A cloud: [x offset, width] for each 2px-tall row. */
const CLOUD: [number, number][] = [
  [4, 8],
  [0, 16],
  [2, 12],
];
const CLOUD_W = 16;
const SHOOT_MS = 800;
const nextShoot = (now: number) => now + 20_000 + Math.random() * 20_000;

/** Small deterministic PRNG, so the same seed gives the same sky on every page. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeField(seed: number, w: number, h: number, density: number): Pt[] {
  const rand = mulberry32(seed);
  const n = Math.max(1, Math.round((w * h) / density));
  return Array.from({ length: n }, () => ({ x: Math.floor(rand() * w), y: Math.floor(rand() * h) }));
}

/** How far a layer has drifted at a wall-clock time, wrapped to [0, w). Based on Date.now(), so it carries across pages. */
export function offsetAt(timeMs: number, speed: number, w: number): number {
  if (w <= 0) return 0;
  const o = ((timeMs / 1000) * speed) % w;
  return o < 0 ? o + w : o;
}

export function startSky(canvas: HTMLCanvasElement, win: Window & typeof globalThis = window): () => void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};
  const doc = win.document;
  const still = win.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const light = win.matchMedia('(prefers-color-scheme: light)');
  const isDay = () => {
    const t = doc.documentElement.dataset.theme;
    return t ? t === 'light' : light.matches;
  };

  let w = 0;
  let h = 0;
  let day = false;
  let fields: Pt[][] = [];
  let raf = 0;
  let last = 0;
  let running = false;
  let shootAt = nextShoot(Date.now());
  let shoot: { x: number; y: number; t0: number } | null = null;

  const setup = () => {
    w = Math.ceil(win.innerWidth / SCALE);
    h = Math.ceil(win.innerHeight / SCALE);
    canvas.width = w;
    canvas.height = h;
    day = isDay();
    fields = (day ? DAY : NIGHT).map((l) => makeField(l.seed, w, h, l.density));
  };

  const draw = (now: number) => {
    ctx.clearRect(0, 0, w, h);
    const layers = day ? DAY : NIGHT;
    const pad = day ? CLOUD_W : 0;
    const span = w + pad;
    layers.forEach((layer, i) => {
      ctx.fillStyle = layer.color;
      const off = offsetAt(now, layer.speed, span);
      for (const p of fields[i]) {
        // Wrap over w + pad so a cloud slides fully off the left edge before it reappears on the right.
        const x = Math.floor((((p.x - off) % span) + span) % span) - pad;
        if (day) CLOUD.forEach(([dx, cw], r) => ctx.fillRect(x + dx, p.y + r * 2, cw, 2));
        else ctx.fillRect(x, p.y, 1, 1);
      }
    });
    if (still || day) return;
    if (!shoot && now >= shootAt) {
      shoot = { x: Math.floor(w * (0.4 + Math.random() * 0.6)), y: Math.floor(h * Math.random() * 0.4), t0: now };
    }
    if (shoot) {
      const k = (now - shoot.t0) / SHOOT_MS;
      if (k >= 1) {
        shoot = null;
        shootAt = nextShoot(now);
      } else {
        const hx = shoot.x - k * 40;
        const hy = shoot.y + k * 20;
        for (let j = 5; j >= 0; j--) {
          ctx.fillStyle = j === 0 ? '#ffcf4a' : '#3b3557';
          ctx.fillRect(Math.floor(hx + j * 2), Math.floor(hy - j), 1, 1);
        }
      }
    }
  };

  const frame = (ts: number) => {
    raf = win.requestAnimationFrame(frame);
    if (ts - last < FRAME_MS) return;
    last = ts;
    draw(Date.now());
  };
  const start = () => {
    if (still || running) return;
    running = true;
    last = 0;
    raf = win.requestAnimationFrame(frame);
  };
  const stop = () => {
    running = false;
    win.cancelAnimationFrame(raf);
  };
  const redraw = () => {
    setup();
    draw(Date.now());
  };
  const onVisibility = () => (doc.hidden ? stop() : start());

  redraw();
  if (still) canvas.dataset.still = '';
  start();
  doc.addEventListener('visibilitychange', onVisibility);
  win.addEventListener('resize', redraw);
  light.addEventListener('change', redraw);
  const observer = typeof win.MutationObserver === 'function' ? new win.MutationObserver(redraw) : null;
  observer?.observe(doc.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  return () => {
    stop();
    doc.removeEventListener('visibilitychange', onVisibility);
    win.removeEventListener('resize', redraw);
    light.removeEventListener('change', redraw);
    observer?.disconnect();
  };
}
```

Run: `npx vitest run tests/unit/sky.test.ts`. Expected: PASS (10 tests).

- [ ] **Step 3: Create `src/components/Sky.astro`**

```astro
<canvas class="sky" aria-hidden="true"></canvas>

<script>
  import { startSky } from '../lib/sky';
  const canvas = document.querySelector<HTMLCanvasElement>('canvas.sky');
  if (canvas) startSky(canvas);
</script>

<style>
  .sky {
    position: fixed;
    inset: 0;
    z-index: -1;
    width: 100vw;
    height: 100vh;
    pointer-events: none;
    image-rendering: pixelated;
    view-transition-name: sky;
  }
</style>
```

- [ ] **Step 4: Mount it and let it show through**

**`BaseLayout.astro`:** add `import Sky from '../components/Sky.astro';` with the other imports, and put `<Sky />` as the first child of `<body>`, before the skip link.

**`global.css`:**
- change `html { -webkit-text-size-adjust: 100%; }` to `html { -webkit-text-size-adjust: 100%; background: var(--bg); }`;
- in the `body` rule, change `background: var(--bg);` to `background: transparent;`.

- [ ] **Step 5: Update the theme tests and add the sky tests**

The page colour now lives on `html`. In both theme tests (`'theme switch flips a night device…'` and `'a day device starts in day…'`), change every `page.locator('body')).toHaveCSS('background-color'` to `page.locator('html')).toHaveCSS('background-color'`. The colour values stay the same.

Add after the two theme tests:

```ts
test('the sky drifts behind every page', async ({ page }) => {
  await page.goto('/rooms/xss/');
  const sky = page.locator('canvas.sky');
  await expect(sky).toHaveCount(1);
  await expect(sky).not.toHaveAttribute('data-still');
  await expect(sky).toHaveCSS('position', 'fixed');
  await expect(sky).toHaveCSS('pointer-events', 'none');
});
```

Inside `test.describe('reduced motion', …)`, add:

```ts
  test('the sky is a still picture', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('canvas.sky')).toHaveAttribute('data-still', '');
  });
```

- [ ] **Step 6: Run everything**

Run `npx vitest run`, then `npm run check`, then the port check, then `npx playwright test`.
Expected: unit all pass, check 0/0/0, e2e **63 passed**.

Then look at the result yourself: run `npm run build && npm run preview`, open `/` in night and day, and describe in the report what you saw. Stop the preview server you started.

- [ ] **Step 7: Commit**

```bash
git add -A src tests
git commit -m "feat: drifting pixel sky behind every page"
```

---

### Task 4: Sound effects and the mute button

**Files:**
- Create: `src/lib/sound.ts` and `tests/unit/sound.test.ts`.
- Modify:
  - `src/layouts/BaseLayout.astro`;
  - `src/components/Question.tsx`;
  - `src/components/LevelClear.tsx`;
  - `tests/e2e/site.spec.ts`.

**Interfaces:**
- Produces, in `src/lib/sound.ts`:
  - `type SoundName = 'click' | 'correct' | 'wrong' | 'squash' | 'clear'`;
  - `SOUND_KEY = 'bq-sound'`;
  - `play(name: SoundName): void`;
  - `isMuted(): boolean`;
  - `setMuted(muted: boolean): void`;
  - `subscribeMuted(fn: (muted: boolean) => void): () => void`.
  - Task 5 calls `play('squash')`.
- Produces the header button `.sound-toggle[aria-pressed]`.

- [ ] **Step 1: Write the failing unit tests**

`tests/unit/sound.test.ts`:

```ts
import { afterEach, describe, expect, it, vi } from 'vitest';

// A minimal stand-in for the Web Audio API: every node connects and returns what it was connected to.
class FakeCtx {
  static made = 0;
  state = 'running';
  currentTime = 0;
  sampleRate = 8000;
  destination = {};
  constructor() {
    FakeCtx.made++;
  }
  private param() {
    return { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} };
  }
  createGain() {
    return { gain: this.param(), connect: (n: unknown) => n };
  }
  createOscillator() {
    return { type: '', frequency: this.param(), connect: (n: unknown) => n, start() {}, stop() {} };
  }
  createBuffer(_channels: number, length: number) {
    return { getChannelData: () => new Float32Array(length) };
  }
  createBufferSource() {
    return { buffer: null, connect: (n: unknown) => n, start() {}, stop() {} };
  }
  createBiquadFilter() {
    return { type: '', frequency: this.param(), connect: (n: unknown) => n };
  }
  resume() {
    return Promise.resolve();
  }
}

// Fresh module state (lazy AudioContext, memory fallback) for every test.
async function load() {
  vi.resetModules();
  return import('../../src/lib/sound');
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  FakeCtx.made = 0;
});

describe('sound', () => {
  it('starts unmuted', async () => {
    const { isMuted } = await load();
    expect(isMuted()).toBe(false);
  });

  it('remembers mute in localStorage', async () => {
    const { isMuted, setMuted, SOUND_KEY } = await load();
    setMuted(true);
    expect(localStorage.getItem(SOUND_KEY)).toBe('off');
    expect(isMuted()).toBe(true);
    setMuted(false);
    expect(localStorage.getItem(SOUND_KEY)).toBe('on');
    expect(isMuted()).toBe(false);
  });

  it('never builds an AudioContext while muted', async () => {
    vi.stubGlobal('AudioContext', FakeCtx);
    const { play, setMuted } = await load();
    setMuted(true);
    play('click');
    play('clear');
    expect(FakeCtx.made).toBe(0);
  });

  it('builds one AudioContext and plays all five sounds', async () => {
    vi.stubGlobal('AudioContext', FakeCtx);
    const { play } = await load();
    for (const name of ['click', 'correct', 'wrong', 'squash', 'clear'] as const) {
      expect(() => play(name)).not.toThrow();
    }
    expect(FakeCtx.made).toBe(1);
  });

  it('stays silent and never throws without Web Audio', async () => {
    vi.stubGlobal('AudioContext', undefined);
    const { play } = await load();
    expect(() => play('clear')).not.toThrow();
  });

  it('keeps working when storage is blocked', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const { isMuted, setMuted } = await load();
    expect(isMuted()).toBe(false);
    setMuted(true);
    expect(isMuted()).toBe(true);
  });

  it('tells subscribers, until they unsubscribe', async () => {
    const { setMuted, subscribeMuted } = await load();
    const fn = vi.fn();
    const off = subscribeMuted(fn);
    setMuted(true);
    expect(fn).toHaveBeenCalledWith(true);
    off();
    setMuted(false);
    expect(fn).toHaveBeenCalledTimes(1);
  });
});
```

Run: `npx vitest run tests/unit/sound.test.ts`. Expected: FAIL, because the module can't be found.

- [ ] **Step 2: Implement `src/lib/sound.ts`**

```ts
export type SoundName = 'click' | 'correct' | 'wrong' | 'squash' | 'clear';
export const SOUND_KEY = 'bq-sound';

const MASTER_VOLUME = 0.3;
const listeners = new Set<(muted: boolean) => void>();
// Used when localStorage is blocked.
let memoryMuted: boolean | null = null;

export function isMuted(): boolean {
  try {
    const v = localStorage.getItem(SOUND_KEY);
    if (v === 'off') return true;
    if (v === 'on') return false;
  } catch {
    // Blocked storage: fall through to the in-memory choice.
  }
  return memoryMuted ?? false;
}

export function setMuted(muted: boolean): void {
  memoryMuted = muted;
  try {
    localStorage.setItem(SOUND_KEY, muted ? 'off' : 'on');
  } catch {
    // Blocked storage: the in-memory choice keeps this session right.
  }
  listeners.forEach((fn) => fn(muted));
}

export function subscribeMuted(fn: (muted: boolean) => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

interface Audio {
  ctx: AudioContext;
  master: GainNode;
}
let audio: Audio | null = null;
let unavailable = false;

// Built lazily on the first play: browsers only allow sound after a user gesture.
function getAudio(): Audio | null {
  if (unavailable) return null;
  if (!audio) {
    const g = globalThis as typeof globalThis & { webkitAudioContext?: typeof AudioContext };
    const AC = g.AudioContext ?? g.webkitAudioContext;
    if (!AC) {
      unavailable = true;
      return null;
    }
    try {
      const ctx = new AC();
      const master = ctx.createGain();
      master.gain.value = MASTER_VOLUME;
      master.connect(ctx.destination);
      audio = { ctx, master };
    } catch {
      unavailable = true;
      return null;
    }
  }
  if (audio.ctx.state === 'suspended') void audio.ctx.resume().catch(() => {});
  return audio;
}

/** A gain node with a 5 ms attack and an exponential release, wired to the master. */
function envelope(a: Audio, start: number, dur: number): GainNode {
  const g = a.ctx.createGain();
  const t = a.ctx.currentTime + start;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(1, t + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  g.connect(a.master);
  return g;
}

function tone(a: Audio, type: OscillatorType, f0: number, f1: number, start: number, dur: number): void {
  const o = a.ctx.createOscillator();
  const t = a.ctx.currentTime + start;
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  o.connect(envelope(a, start, dur));
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(a: Audio, start: number, dur: number): void {
  const length = Math.ceil(a.ctx.sampleRate * dur);
  const buffer = a.ctx.createBuffer(1, length, a.ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  const src = a.ctx.createBufferSource();
  src.buffer = buffer;
  const filter = a.ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 1200;
  src.connect(filter).connect(envelope(a, start, dur));
  const t = a.ctx.currentTime + start;
  src.start(t);
  src.stop(t + dur + 0.02);
}

export function play(name: SoundName): void {
  if (isMuted()) return;
  try {
    const a = getAudio();
    if (!a) return;
    switch (name) {
      case 'click':
        tone(a, 'square', 880, 880, 0, 0.04);
        break;
      case 'correct':
        tone(a, 'square', 660, 660, 0, 0.07);
        tone(a, 'square', 990, 990, 0.07, 0.11);
        break;
      case 'wrong':
        tone(a, 'triangle', 220, 140, 0, 0.16);
        break;
      case 'squash':
        noise(a, 0, 0.06);
        tone(a, 'square', 180, 90, 0, 0.09);
        break;
      case 'clear':
        // Starts 0.2 s late so it follows the "correct" blip of the final answer instead of covering it.
        [523, 659, 784].forEach((f, i) => tone(a, 'square', f, f, 0.2 + i * 0.09, 0.09));
        tone(a, 'square', 1047, 1047, 0.2 + 3 * 0.09, 0.26);
        break;
    }
  } catch {
    // Sound is a bonus: never let it break the page.
  }
}
```

Run: `npx vitest run tests/unit/sound.test.ts`. Expected: PASS (7 tests).

- [ ] **Step 3: Play `correct`, `wrong` and `clear`**

**`src/components/Question.tsx`:**
- add `import { play } from '../lib/sound';`;
- in `submit`, call `play('correct');` right after `markSolved(room, id);`, and `play('wrong');` right after `setStatus('wrong');`.

**`src/components/LevelClear.tsx`:**
- add `import { play } from '../lib/sound';`;
- change `if (was.current === false && now) setFresh(true);` to:

```tsx
      if (was.current === false && now) {
        setFresh(true);
        play('clear');
      }
```

- [ ] **Step 4: Add the mute button and click sounds to `BaseLayout.astro`**

**The button.** Replace the line `<button class="theme-toggle" …>◐</button>` with:

```astro
        <button class="sound-toggle" type="button" aria-pressed="true" aria-label="Sound">
          <svg viewBox="0 0 16 16" width="16" height="16" shape-rendering="crispEdges" fill="currentColor" aria-hidden="true">
            <path d="M2 6h3v4H2zM5 5h1v6H5zM6 4h1v8H6zM7 3h1v10H7z" />
            <path class="snd-on" d="M10 6h1v4h-1zM12 4h1v8h-1z" />
            <path class="snd-off" d="M10 6h1v1h-1zM11 7h1v1h-1zM12 8h1v1h-1zM13 9h1v1h-1zM14 10h1v1h-1zM14 6h1v1h-1zM13 7h1v1h-1zM11 9h1v1h-1zM10 10h1v1h-1z" />
          </svg>
        </button>
        <script is:inline>
          try {
            if (localStorage.getItem('bq-sound') === 'off')
              document.querySelector('.sound-toggle').setAttribute('aria-pressed', 'false');
          } catch {}
        </script>
        <button class="theme-toggle" type="button" aria-label="Switch between day and night theme">◐</button>
```

The inline script runs before paint, so the icon is right on load. The `.sound-toggle` element already exists above it.

**The script.** In the bottom `<script>` (the theme-toggle script), add at the top:

```ts
      import { isMuted, play, setMuted } from '../lib/sound';
```

Then add at the end of the script:

```ts
      const sound = document.querySelector('.sound-toggle');
      const syncSound = () => sound?.setAttribute('aria-pressed', String(!isMuted()));
      syncSound();
      sound?.addEventListener('click', () => {
        setMuted(!isMuted());
        syncSound();
      });
      // One listener for every click blip. It runs after the button's own listener, so turning sound on gives a blip.
      const CLICKY = '.btn, .theme-toggle, .sound-toggle, .task > summary, .flow-controls button, .link-button';
      document.addEventListener('click', (e) => {
        const target = e.target instanceof Element ? e.target : null;
        if (!target) return;
        if (target.closest('.question button[type="submit"]')) return; // answers get correct or wrong instead
        if (target.closest(CLICKY)) play('click');
      });
```

Hint and Reveal are `.link-button`s, so they get the ordinary click blip. Only Enter gets correct or wrong.

**The styles.** In BaseLayout's `<style>`:
- change `.header-row`'s `gap: 0.75rem;` to `gap: 0.5rem;`;
- replace the `.theme-toggle { … }` rule with the rules below.

```css
  /* Both header switches: the same 2rem square so the row still fits a 320px phone. */
  .theme-toggle,
  .sound-toggle {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 2rem;
    height: 2rem;
    padding: 0;
    font-size: 1rem;
    line-height: 1;
    box-shadow: 0 4px 0 var(--console-line);
  }
  .sound-toggle svg { display: block; width: 16px; height: 16px; }
  .sound-toggle[aria-pressed='false'] .snd-on,
  .sound-toggle[aria-pressed='true'] .snd-off { display: none; }
  @media (max-width: 359px) {
    .brand { font-size: 0.75rem; }
  }
```

**Why this fits.** Press Start 2P glyphs are 1em wide.
- **At 320px:** 288px of row (after the 16px gutters), minus the brand (9 × 12px = 108), the two switches (64) and three gaps (24), leaves 92px for the HUD. That's enough for `XP 00000` (83px) above `0/19` (42px).
- **At 375px:** with the brand at 13.6px, 133px is left, enough for `0/19 cleared` (125px).
- **Fallback:** if the e2e header tests below fail anyway, report the measured boxes rather than guessing new sizes.

- [ ] **Step 5: e2e — the mute test and stricter header tests**

Replace the body of `'keeps the wordmark, XP and theme switch on one row'` (375px) with:

```ts
    await page.goto('/');
    const brand = await page.locator('.brand').boundingBox();
    const xp = await page.getByTestId('hud').getByText('XP', { exact: false }).first().boundingBox();
    const sound = await page.locator('.sound-toggle').boundingBox();
    const toggle = await page.locator('.theme-toggle').boundingBox();
    expect(brand && xp && sound && toggle).toBeTruthy();
    // Same row: each box overlaps the wordmark's vertical span.
    const sameRow = (a: { y: number; height: number }, b: { y: number; height: number }) =>
      a.y < b.y + b.height && b.y < a.y + a.height;
    expect(sameRow(brand!, xp!)).toBe(true);
    expect(sameRow(brand!, sound!)).toBe(true);
    expect(sameRow(brand!, toggle!)).toBe(true);
    await expectNoOverlap(page);
```

Replace the whole `test.describe('top bar on a 320px phone', …)` with:

```ts
test.describe('top bar on a 320px phone', () => {
  test.use({ viewport: { width: 320, height: 640 } });
  test('the wordmark, HUD and both switches never overlap', async ({ page }) => {
    await page.goto('/');
    await expectNoOverlap(page);
  });
});
```

Add this helper right after the `hydrated` helper near the top of the file:

```ts
/** No two of: wordmark, each HUD item, sound switch, theme switch may overlap. */
async function expectNoOverlap(page: Page) {
  const boxes = [
    await page.locator('.brand').boundingBox(),
    ...(await Promise.all((await page.locator('.hud-item').all()).map((l) => l.boundingBox()))),
    await page.locator('.sound-toggle').boundingBox(),
    await page.locator('.theme-toggle').boundingBox(),
  ];
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i]!;
      const b = boxes[j]!;
      const overlaps = a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
      expect(overlaps, `header boxes ${i} and ${j} overlap`).toBe(false);
    }
  }
}
```

Add after the theme tests:

```ts
test('the sound switch mutes, and remembers it after a reload', async ({ page }) => {
  await page.goto('/');
  const sound = page.locator('.sound-toggle');
  await expect(sound).toHaveAttribute('aria-pressed', 'true');
  await expect(sound).toHaveAccessibleName('Sound');
  await sound.click();
  await expect(sound).toHaveAttribute('aria-pressed', 'false');
  expect(await page.evaluate(() => localStorage.getItem('bq-sound'))).toBe('off');
  await page.reload();
  await expect(sound).toHaveAttribute('aria-pressed', 'false');
  await sound.click();
  await expect(sound).toHaveAttribute('aria-pressed', 'true');
});
```

- [ ] **Step 6: Run everything**

Run `npx vitest run`, then `npm run check`, then the port check, then `npx playwright test`.
Expected: unit all pass, check 0/0/0, e2e **64 passed**.

- [ ] **Step 7: Commit**

```bash
git add -A src tests
git commit -m "feat: 8-bit sound effects with a mute switch"
```

---

### Task 5: Wandering bug

**Files:**
- Create: `src/lib/bug.ts`, `src/components/Bug.astro` and `tests/unit/bug.test.ts`.
- Modify:
  - `src/layouts/BaseLayout.astro`;
  - `src/layouts/RoomLayout.astro`;
  - `src/pages/index.astro`;
  - `tests/e2e/site.spec.ts`.

**Interfaces:**
- Consumes:
  - `play('squash')` from `src/lib/sound.ts` (Task 4);
  - the `--star-fill` token (Task 2).
- Produces:
  - from `src/lib/bug.ts`: `FIRST_MS: [number, number] = [10_000, 20_000]`, `NEXT_MS: [number, number] = [25_000, 45_000]`, `SQUASH_MS = 450` and `startBug(host: HTMLElement, win?: Window & typeof globalThis, rand?: () => number): () => void`;
  - the `BaseLayout` prop `bug?: boolean`, default `false`.

- [ ] **Step 1: Write the failing unit tests**

`tests/unit/bug.test.ts`:

```ts
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SQUASH_MS, startBug } from '../../src/lib/bug';

const media = (reduce: boolean) =>
  vi.fn((q: string) => ({ matches: reduce && q.includes('reduce'), addEventListener() {}, removeEventListener() {} }));

let host: HTMLElement;
beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML = '<div class="bug-host"></div>';
  host = document.querySelector('.bug-host')!;
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('startBug', () => {
  it('does nothing with reduced motion', () => {
    vi.stubGlobal('matchMedia', media(true));
    startBug(host);
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(120_000);
    expect(host.children).toHaveLength(0);
  });

  it('sends the first bug 10–20 s after load', () => {
    vi.stubGlobal('matchMedia', media(false));
    const stop = startBug(host, window, () => 0.5); // 0.5 -> 15 s
    vi.advanceTimersByTime(14_999);
    expect(host.querySelectorAll('.wander-bug')).toHaveLength(0);
    vi.advanceTimersByTime(1);
    const bug = host.querySelector<HTMLButtonElement>('.wander-bug')!;
    expect(bug).not.toBeNull();
    expect(bug.tabIndex).toBe(-1);
    expect(bug.type).toBe('button');
    stop();
  });

  it('never shows more than one bug', () => {
    vi.stubGlobal('matchMedia', media(false));
    const stop = startBug(host, window, () => 0.5);
    vi.advanceTimersByTime(200_000);
    expect(host.querySelectorAll('.wander-bug')).toHaveLength(1);
    stop();
  });

  it('squashes on click, bursts, then leaves and books the next bug', () => {
    vi.stubGlobal('matchMedia', media(false));
    const stop = startBug(host, window, () => 0.5);
    vi.advanceTimersByTime(15_000);
    const bug = host.querySelector<HTMLButtonElement>('.wander-bug')!;
    bug.click();
    expect(bug.classList.contains('is-squashed')).toBe(true);
    expect(bug.querySelectorAll('.bug-bit')).toHaveLength(8);
    bug.click(); // a second click does nothing more
    expect(bug.querySelectorAll('.bug-bit')).toHaveLength(8);
    vi.advanceTimersByTime(SQUASH_MS);
    expect(host.querySelectorAll('.wander-bug')).toHaveLength(0);
    expect(vi.getTimerCount()).toBe(1);
    stop();
  });

  it('cleans up when stopped', () => {
    vi.stubGlobal('matchMedia', media(false));
    const stop = startBug(host, window, () => 0.5);
    vi.advanceTimersByTime(15_000);
    stop();
    expect(host.children).toHaveLength(0);
    expect(vi.getTimerCount()).toBe(0);
  });
});
```

Run: `npx vitest run tests/unit/bug.test.ts`. Expected: FAIL, because the module can't be found.

- [ ] **Step 2: Implement `src/lib/bug.ts`**

```ts
import { play } from './sound';

/** The first bug arrives this long after load (ms, random in range). */
export const FIRST_MS: [number, number] = [10_000, 20_000];
/** Each next bug arrives this long after the previous one leaves. */
export const NEXT_MS: [number, number] = [25_000, 45_000];
/** How long the squash shows before the bug is removed. */
export const SQUASH_MS = 450;

// An 8x7 pixel bug: body, and two alternating leg frames. Rotated in CSS so the antennae lead.
const SPRITE =
  '<span class="bug-squish"><svg viewBox="0 0 8 7" width="32" height="28" shape-rendering="crispEdges" fill="currentColor" aria-hidden="true">' +
  '<path d="M2 0h1v1H2zM5 0h1v1H5zM3 1h2v1H3zM1 2h6v1H1zM0 3h3v1H0zM5 3h3v1H5zM1 4h6v1H1zM2 5h4v1H2z"/>' +
  '<path class="bug-legs-a" d="M0 5h1v1H0zM7 5h1v1H7z"/>' +
  '<path class="bug-legs-b" d="M1 6h1v1H1zM6 6h1v1H6z"/>' +
  '</svg></span>';
// Where the eight gold squash bits fly (px).
const BITS: [number, number][] = [
  [-24, -24], [0, -32], [24, -24], [32, 0], [24, 24], [0, 32], [-24, 24], [-32, 0],
];

export function startBug(
  host: HTMLElement,
  win: Window & typeof globalThis = window,
  rand: () => number = Math.random,
): () => void {
  if (win.matchMedia('(prefers-reduced-motion: reduce)').matches) return () => {};
  const doc = win.document;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let squashTimer: ReturnType<typeof setTimeout> | undefined;
  let bug: HTMLButtonElement | null = null;

  const schedule = ([lo, hi]: [number, number]) => {
    win.clearTimeout(timer);
    timer = win.setTimeout(spawn, lo + rand() * (hi - lo));
  };
  const leave = () => {
    bug?.remove();
    bug = null;
    schedule(NEXT_MS);
  };
  const squash = (b: HTMLButtonElement) => {
    if (b.classList.contains('is-squashed')) return;
    b.classList.add('is-squashed');
    play('squash');
    for (const [dx, dy] of BITS) {
      const bit = doc.createElement('span');
      bit.className = 'bug-bit';
      bit.style.setProperty('--dx', `${dx}px`);
      bit.style.setProperty('--dy', `${dy}px`);
      b.append(bit);
    }
    squashTimer = win.setTimeout(leave, SQUASH_MS);
  };
  function spawn() {
    if (bug) return;
    const b = doc.createElement('button');
    b.type = 'button';
    b.tabIndex = -1;
    b.className = rand() < 0.5 ? 'wander-bug is-left' : 'wander-bug';
    b.innerHTML = SPRITE;
    b.addEventListener('click', () => squash(b));
    b.addEventListener('animationend', (e) => {
      // Only the crawl ending counts, not the legs or the squash bits.
      if (e.target === b && e.animationName.startsWith('bug-crawl') && !b.classList.contains('is-squashed')) leave();
    });
    host.append(b);
    bug = b;
  }
  const onVisibility = () => {
    if (doc.hidden) win.clearTimeout(timer);
    else if (!bug) schedule(NEXT_MS);
  };

  doc.addEventListener('visibilitychange', onVisibility);
  schedule(FIRST_MS);

  return () => {
    win.clearTimeout(timer);
    win.clearTimeout(squashTimer); // a squash in progress must not book a new bug after stop()
    doc.removeEventListener('visibilitychange', onVisibility);
    bug?.remove();
    bug = null;
  };
}
```

Run: `npx vitest run tests/unit/bug.test.ts`. Expected: PASS (5 tests).

- [ ] **Step 3: Create `src/components/Bug.astro`**

```astro
<div class="bug-host" aria-hidden="true"></div>

<script>
  import { startBug } from '../lib/bug';
  const host = document.querySelector<HTMLElement>('.bug-host');
  if (host) startBug(host);
</script>

<style is:global>
  /* A clipped strip along the bottom of the screen, so the crawling bug can never cause page scroll. */
  .bug-host { position: fixed; left: 0; right: 0; bottom: 0; height: 48px; overflow: hidden; pointer-events: none; z-index: 5; }
  .wander-bug {
    position: absolute;
    left: 0;
    bottom: 12px;
    margin: 0;
    padding: 0;
    background: none;
    border: 0;
    box-shadow: none;
    color: var(--action);
    cursor: pointer;
    pointer-events: auto;
    animation: bug-crawl 16s linear 1 forwards;
  }
  .wander-bug.is-left { animation-name: bug-crawl-left; }
  .wander-bug.is-squashed { animation-play-state: paused; cursor: default; }
  .wander-bug svg { display: block; transform: rotate(90deg); }
  .bug-squish { display: block; transform-origin: 50% 100%; transition: transform 120ms ease-out; }
  .is-squashed .bug-squish { transform: scaleY(0.3); }
  /* Two leg frames, 150 ms each, for the 16 s crawl: 16 / 0.3 = 53 cycles. */
  .bug-legs-a { animation: bug-legs-a 0.3s steps(1) 53; }
  .bug-legs-b { opacity: 0; animation: bug-legs-b 0.3s steps(1) 53; }
  .bug-bit { position: absolute; left: 14px; top: 12px; width: 4px; height: 4px; background: var(--star-fill); animation: bug-bit 400ms ease-out forwards; }
  @keyframes bug-crawl { from { transform: translateX(-40px); } to { transform: translateX(calc(100vw + 40px)); } }
  @keyframes bug-crawl-left { from { transform: translateX(calc(100vw + 40px)) scaleX(-1); } to { transform: translateX(-40px) scaleX(-1); } }
  @keyframes bug-legs-a { 0% { opacity: 1; } 50% { opacity: 0; } }
  @keyframes bug-legs-b { 0% { opacity: 0; } 50% { opacity: 1; } }
  @keyframes bug-bit { to { transform: translate(var(--dx), var(--dy)); opacity: 0; } }
</style>
```

- [ ] **Step 4: Show it on the map and chapter rooms only**

**`BaseLayout.astro`:**
- add `import Bug from '../components/Bug.astro';`;
- add `bug?: boolean;` to `Props` and destructure it as `const { title, description, bug = false } = Astro.props;`;
- add `{bug && <Bug />}` right after `</footer>`.

**Pages:**
- `src/pages/index.astro`: add `bug` to the `<BaseLayout …>` tag;
- `src/layouts/RoomLayout.astro`: add `bug` to its `<BaseLayout title={d.title} description={d.summary}>` tag.
- `QuizLayout` stays as it is.

- [ ] **Step 5: e2e tests**

Add at the end of `tests/e2e/site.spec.ts`:

```ts
test.describe('wandering bug', () => {
  test('crawls along the map and squashes on click', async ({ page }) => {
    await page.clock.install();
    await page.goto('/');
    await expect(page.locator('.wander-bug')).toHaveCount(0);
    await page.clock.fastForward(20_000);
    const bug = page.locator('.wander-bug');
    await expect(bug).toHaveCount(1);
    await expect(page.locator('.bug-host')).toHaveAttribute('aria-hidden', 'true');
    // The bug is moving, so dispatch the click instead of waiting for it to hold still.
    await bug.dispatchEvent('click');
    await expect(bug).toHaveClass(/is-squashed/);
    await expect(bug.locator('.bug-bit')).toHaveCount(8);
    await page.clock.runFor(500);
    await expect(bug).toHaveCount(0);
  });

  test('never visits a quiz room', async ({ page }) => {
    await page.clock.install();
    await page.goto('/rooms/xss/quiz/');
    await page.clock.fastForward(60_000);
    await expect(page.locator('.bug-host')).toHaveCount(0);
    await expect(page.locator('.wander-bug')).toHaveCount(0);
  });
});
```

Inside `test.describe('reduced motion', …)`, add:

```ts
  test('no bug ever crawls', async ({ page }) => {
    await page.clock.install();
    await page.goto('/');
    await page.clock.fastForward(60_000);
    await expect(page.locator('.wander-bug')).toHaveCount(0);
  });
```

- [ ] **Step 6: Run everything**

Run `npx vitest run`, then `npm run check`, then the port check, then `npx playwright test`.
Expected: unit all pass, check 0/0/0, e2e **67 passed**.

Then run `npm run build && npm run preview`. Wait on `/` about 20 seconds, watch a bug crawl and click it. In the report, say what you saw and heard (or that the machine has no audio), then stop the preview server.

- [ ] **Step 7: Commit**

```bash
git add -A src tests
git commit -m "feat: a squashable pixel bug wanders along the map and chapter rooms"
```

---

### Task 6: Verification (both themes, accessibility, rules)

**Files:** none changed unless a check fails. If one fails, fix the cause and commit `fix: …`.

- [ ] **Step 1: Full suites**

Run `npm run check`, `npx vitest run`, then the port check and `npx playwright test`.
Expected: 0/0/0, all unit tests pass, **67** e2e passed.

- [ ] **Step 2: Rule greps (each must print nothing)**

```bash
grep -rnE "gradient|blur\(|backdrop-filter|infinite|border-radius: *[1-9]" src
grep -rn "â€\|Ã" src tests docs/superpowers/specs README.md
grep -rn "<Question" src/content/rooms
```

- [ ] **Step 3: Lighthouse accessibility (day)**

Build and serve with `npm run build`, then `npm run preview` in the background. Then run:

```bash
npx --yes lighthouse@13.6.0 http://localhost:4321/ --only-categories=accessibility --chrome-flags="--headless=new" --output=json --output-path=./lh-home-day.json --quiet
npx --yes lighthouse@13.6.0 http://localhost:4321/rooms/xss/ --only-categories=accessibility --chrome-flags="--headless=new" --output=json --output-path=./lh-xss-day.json --quiet
npx --yes lighthouse@13.6.0 http://localhost:4321/rooms/xss/quiz/ --only-categories=accessibility --chrome-flags="--headless=new" --output=json --output-path=./lh-quiz-day.json --quiet
node -e "for (const f of ['lh-home-day','lh-xss-day','lh-quiz-day']) console.log(f, require('./'+f+'.json').categories.accessibility.score*100)"
```

Expected: 100 for each. The `lh-*.json` files are git-ignored.

- [ ] **Step 4: axe-core in both themes**

Lighthouse's dark-mode flags don't switch `prefers-color-scheme`, so axe runs through Playwright instead.

Install axe outside the project:

```bash
mkdir -p "$SCRATCH/axe" && cd "$SCRATCH/axe" && npm init -y >/dev/null && npm i axe-core@4.10.3 >/dev/null
```

`$SCRATCH` is the scratchpad path the controller gives you.

Write `$SCRATCH/axe/run.mjs`. Import `chromium` from the project's own `@playwright/test`: `import { chromium } from '<project>/node_modules/@playwright/test/index.mjs'`. If that path doesn't resolve, use `createRequire` pointed at the project. The script:
- visits `/`, `/rooms/xss/` and `/rooms/xss/quiz/` with `colorScheme` `'dark'` and then `'light'`;
- injects `node_modules/axe-core/axe.min.js` with `page.addScriptTag({ path })`;
- runs `await page.evaluate(() => axe.run())`;
- prints `page theme violations.length` and the ids of any violations.

Run it with `node $SCRATCH/axe/run.mjs`. Expected: 0 violations in all six runs.

Stop the preview server you started.

- [ ] **Step 5: Report**

Write the four results to the report file:
- check, unit and e2e counts;
- the greps;
- the three Lighthouse scores;
- the six axe results.

If you had to fix anything, commit it: `git add -A src tests && git commit -m "fix: …"`.
