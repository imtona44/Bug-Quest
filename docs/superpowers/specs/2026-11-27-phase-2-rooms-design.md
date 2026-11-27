# Bug Hunting Rooms — Phase 2 Design Spec

Date: 2026-11-27
Status: approved design, awaiting spec review
Builds on: `2026-11-27-bug-hunting-course-design.md` (Phase 1, shipped at commit 597efca)

## Goal

Complete the course: one room for every remaining chapter of *Real-World Bug Hunting*
(17 rooms), plus the small platform work those rooms need. Audience, tone, stack and
non-goals are unchanged from the Phase 1 spec.

## Delivery model

- One spec (this file) for all of Phase 2.
- **One implementation plan per batch**, written just before that batch runs. Each plan
  contains the full MDX text of its rooms, written from the book in original words, so
  implementers transcribe and test rather than author security content.
- Batches run with the subagent-driven workflow (implementer + task review per task,
  whole-batch review at the end), committing locally to `main` as in Phase 1.
- **Pause after Batch 1**: the user reads the Batch 1 rooms on the site; feedback on tone
  and depth is applied to the Batch 2–4 plans. Batches 2–4 then run back to back.

## Batches

| Batch | Platform work | Rooms (order · title · chapter · track · difficulty) |
|---|---|---|
| 1 | Carry-over fixes, `RoomLink`, AttackFlow phone auto-scroll | 0 · Bug Bounty Basics · 1 · basics · easy<br>4 · Cross-Site Request Forgery (CSRF) · 4 · client-side · easy<br>9 · SQL Injection · 9 · injection · medium<br>16 · Insecure Direct Object References (IDOR) · 16 · logic · easy |
| 2 | — | 3 · HTTP Parameter Pollution · 3 · client-side · medium<br>5 · HTML Injection & Content Spoofing · 5 · client-side · easy<br>6 · CRLF Injection · 6 · injection · medium<br>8 · Template Injection · 8 · injection · medium |
| 3 | — | 10 · Server-Side Request Forgery (SSRF) · 10 · server-side · medium<br>11 · XML External Entity (XXE) · 11 · server-side · medium<br>12 · Remote Code Execution · 12 · server-side · hard<br>13 · Memory Vulnerabilities · 13 · server-side · hard<br>14 · Subdomain Takeover · 14 · server-side · easy |
| 4 | — | 15 · Race Conditions · 15 · logic · medium<br>17 · OAuth Vulnerabilities · 17 · logic · hard<br>18 · Application Logic & Configuration · 18 · logic · medium<br>19 · Finding Bugs & Writing Reports · 19–20 · method · easy |

File names: `NN-slug.mdx` with a single number prefix equal to `order`
(e.g. `00-basics.mdx`, `19-reports.mdx`; the chapter field carries "19–20").
Difficulty values are a starting point; the batch plan may adjust one with a stated reason.

## Platform work (Batch 1 only)

### RoomLink

- `src/components/RoomLink.astro`, props `slug: string`, slot = link text.
- Resolves the room with `getEntry('rooms', slug)`; throws during build if the room does
  not exist (`RoomLink: unknown room "x"`), so a typo or unpublished room fails the build.
- Renders `<a href={url(`/rooms/${slug}/`)}>`.
- Rule (README): rooms link to other rooms only through `<RoomLink>`; a room that is not
  published yet is mentioned as plain text ("a later room").

### AttackFlow phone auto-scroll

- On Next/Back, scroll the `.flow-scroll` container horizontally so the current arrow's
  midpoint is centred, using `scrollTo({ left, behavior })` with `behavior: 'auto'` under
  `prefers-reduced-motion`, else `'smooth'`. Only the inner container scrolls — never the page.
- `.flow-detail` switches to `white-space: pre-wrap; overflow-wrap: anywhere;` so long
  requests wrap instead of scrolling sideways.

### Carry-over fixes from the Phase 1 final review

1. `07-xss.mdx`: hedge the `">` sentence — "a common opener: if the value lands inside an
   HTML attribute, `"` closes it and `>` closes the tag…".
2. e2e Reveal test: also assert `localStorage['bhr-progress-v1']` is null.
3. e2e focus tests: after a correct answer the "Correct ✓" paragraph is focused; after a
   reload that restores a solved question, it is not focused.
4. Content test: count-based `client:visible` check (number of `<Question`/`<AttackFlow`
   tags carrying `client:visible` equals the number of such tags); `<Task n>` values run 1–5.
   README: `client:visible` is the first prop on `<AttackFlow>`.
5. `02-open-redirect.mdx`: merge the two allow-list bullets; mention `/\evil.example`.
6. e2e: resolve the rooms folder relative to the spec file, not the working directory.

## Room rules (all batches)

Unchanged Phase 1 template and README rules, plus:

- Five tasks in order: The idea · Watch the attack · Real cases · Spot it / stop it ·
  Check yourself. Task 1 includes **Words to know**.
- **Bug Bounty Basics** (room 0): "Watch the attack" shows the request/response round trip
  (browser → DNS → server → browser) with AttackFlow; "Real cases" is replaced in substance
  by "how a bug bounty program works" but keeps the task title for template consistency;
  questions cover HTTP methods, status codes and statelessness.
- **Finding Bugs & Writing Reports** (room 19): "Watch the attack" shows the hunter's
  workflow with AttackFlow (hunter → recon → target → report → triage → bounty);
  "Real cases" retells the book's own hunting/reporting examples; questions cover what a
  good report contains.
- **Memory Vulnerabilities** (room 13): difficulty `hard`; lead with an everyday analogy
  (writing past the end of a form box), keep code to tiny illustrative snippets.
- 1–2 real cases per room, retold in original words, each linked to its public report or
  write-up in `sources`. No book passages, figures or code listings.
- 3–5 questions per room, each answerable from the page alone, with generous accepted answers.
- AttackFlow labels ≤ 24 characters (enforced); at most 5 actors.
- Cross-room references use `<RoomLink>` when the target exists, plain text otherwise.

## Testing and acceptance (per batch)

- `npm run check` 0 errors; all unit tests and e2e pass (e2e covers every room automatically).
- Lighthouse accessibility ≥ 95 on every new room page.
- A factual-accuracy review of each new room's security claims, cases and accepted answers.
- Whole-batch review before the batch is marked complete.

## Success criteria (Phase 2)

- 19 rooms total, every chapter of the book covered, home page grouping by all six tracks.
- Every room passes the content test, e2e phone-width test and Lighthouse ≥ 95.
- A beginner can answer every question in every room from that room's page alone.
