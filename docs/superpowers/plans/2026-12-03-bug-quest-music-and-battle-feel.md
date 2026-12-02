# Bug Quest: catchy music and a smoother boss fight — implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: use superpowers:subagent-driven-development. Steps use checkbox (`- [ ]`) syntax.

**Goal:** 13 original chiptune songs on an NES-style Web Audio engine, chosen per page; and a boss fight that looks like a real turn-based pixel RPG, with layout A, glide motion, an intro, a typewriter dialog and finales.

**Architecture:**
- **Songs.** They are data (`src/lib/songs.ts`, a token notation that is parsed once and validated by unit tests). `src/lib/music.ts` schedules them with a look-ahead timer over four channels.
- **Pages.** Each page names its song with `body[data-song]`.
- **Battle.** The screen is restructured in `BossFight.tsx` / `.css`. All new motion is CSS keyframes toggled by the existing `fx` state and timers. `battle.ts` is untouched.

**Tech stack:** Astro 7, React 19, TypeScript, Vitest (jsdom), and Playwright. The e2e web server builds with `BQ_OUT_DIR=dist-e2e` and `PUBLIC_E2E=1`.

**Spec:** `docs/superpowers/specs/2026-12-03-bug-quest-music-and-battle-feel-design.md`. Read the sections each task names.

## Global constraints

- **Music.**
  - Music is synthesized only: no audio files and no network fetches.
  - `MASTER = 0.08`.
  - Music is off by default (`localStorage['bq-music']`).
  - The engine never throws, and builds no `AudioContext` while music is off.
- **Song data.**
  - Song ids: `'title'`, the 6 `TrackId`s (`basics`, `client-side`, `injection`, `server-side`, `logic`, `method`), and `boss-<TrackId>`.
  - bpm is 80–170, with 16 steps per bar, and each song is at least 16 bars long across intro and loop.
  - Each boss song's bpm is higher than its world song's bpm, by 20 to 35.
  - `body[data-song]` replaces `body[data-music]`, and the attribute `data-music` must no longer appear anywhere in `src`.
  - The resume key is `sessionStorage['bq-music-pos']`, holding JSON `{"song": SongId, "step": number}`.
- **Pixel look.**
  - No blur, gradients, `backdrop-filter`, or `border-radius` above 0.
  - `infinite` is allowed only for the battle idle animations and the gold bug's sparkle.
  - `grep -rn "â€\|Ã" src tests` prints nothing.
- **Battle timing.**
  - `HERO_ATTACK_MS` 450, `HURT_MS` 400, `RIBBON_MS` 900, `STRIKE_MS` 450, `HERO_DEFEAT_MS` 500, `BOSS_DEFEAT_MS` 900, `SWAP_MS` 1500 and `RIGHT_MARK_MS` 400 all keep their values.
  - Typing runs at 45 characters per second.
  - The intro takes about 1200 ms and can be skipped by any pick, item, key or click on the screen. It never blocks the answers.
- **HP bar colours.** Above 0.5 is `#5fb83a`, above 0.34 is `#e6b422`, otherwise `#d8452f`.
- **Reduced motion.** No intro, typing, shake, flash, floating −1, shards or idle. The existing reduced-motion behaviour stays exactly as it is.
- **Accessibility.**
  - axe shows 0 violations.
  - No horizontal overflow at 320 px.
  - Contrast is 4.5:1 or better in both themes.
  - Keys 1–4 / A–D, the focus rules and the live-region wording are unchanged.
- **Process.**
  - Test first. Never weaken a test beyond the intended design change, and name every assertion you changed and why.
  - Port check before Playwright (PowerShell): `Get-NetTCPConnection -LocalPort 4321 -State Listen -ErrorAction SilentlyContinue` must print nothing. Never kill a process you didn't start.
  - `npm run check` must be 0/0/0, `npx vitest run` green, and `npx playwright test` fully green **twice**.
  - Git uses the configured identity: never `--author`, no Co-Authored-By, no AI attribution, and never push.

---

### Task 1: Music engine v2 and the song format, with the title theme

**Spec:** §3.1, §3.2, §3.3 (engine side only: selection, switch and resume), §3.4 is not part of this task.

**Files:**
- Create `src/lib/songs.ts`.
- Rewrite `src/lib/music.ts`.
- Create `tests/unit/songs.test.ts`.
- Update `tests/unit/music.test.ts`.

**Interfaces it produces:**
```ts
// songs.ts
export type SongId = 'title' | TrackId | `boss-${TrackId}`;
export const SONG_IDS: SongId[];                // all 13, in the order: title, 6 worlds, 6 bosses
export type Voice = 'pulse12' | 'pulse25' | 'pulse50' | 'triangle';
export interface Pattern { lead: string; harmony?: string; bass: string; drums: string }
export interface Song { id: SongId; title: string; bpm: number; swing?: number; lead: Voice; intro?: Pattern[]; loop: Pattern[] }
export interface Step { lead: number | 'hold' | null; harmony: number[] | 'hold' | null; bass: number | 'hold' | null; drums: ('k'|'s'|'h'|'o')[] }
export function noteHz(token: string): number;           // "A4" → 440, "C#5", "Bb3"; equal temperament
export function chordHz(token: string): number[];        // "Am" → [A4, C5, E5] Hz; supports maj, m, 7, m7, maj7, dim, sus4; octave 4 root
export function parseSong(song: Song): { intro: Step[]; loop: Step[] }; // throws on a bad token or unequal lanes
export function songProblems(song: Song): string[];       // [] when valid: lane lengths, whole bars, tokens, bpm 80–170, ≥16 bars
export const SONGS: Partial<Record<SongId, Song>>;        // Task 1: { title } only. Task 2 fills all 13 and narrows the type to Record<SongId, Song>.
export function songFor(id: string | undefined): Song;    // unknown or missing → SONGS.title
// music.ts keeps: MUSIC_KEY, isMusicOn, setMusicOn, startMusic, stopMusic, setMusicPaused, musicRunning
// music.ts adds: export const POS_KEY = 'bq-music-pos';
```

**Engine requirements:**
- **Look-ahead scheduler.** Keep the existing shape: a 60 ms `setInterval` that schedules notes up to 0.3 s ahead. After a stall, don't play catch-up.
- **Steps.** One step is a 16th note, `60 / bpm / 4` seconds long. With `swing`, odd steps start `swing × stepLen` later.
- **Lead.**
  - It uses `PeriodicWave` pulse waves (12.5/25/50% duty, built once per duty from Fourier coefficients `b_n = 2/(nπ)·sin(nπd)`, n = 1..32), or a triangle.
  - A note lasts until the next non-hold token, multiplied by 0.92.
  - Notes longer than 2 steps get vibrato: an LFO at 5.5 Hz with a depth of ±12 cents, applied to `detune`.
  - The lead feeds a `DelayNode` echo: the delay is 3/16 of a beat (`0.75 × 60 / bpm / 4`), the feedback gain 0.25, and the wet gain 0.2.
- **Harmony.**
  - A chord token plays as an arpeggio at 25% duty: chord tones cycle every half step until the next token.
  - A plain note token plays as a held note.
  - Its volume is about 60% of the lead's.
- **Bass:** a triangle wave, held for its duration.
- **Drums.**
  - One white-noise `AudioBuffer` of 1 s, made once per context.
  - `k`: a sine wave sweeping 150 → 50 Hz over 0.12 s.
  - `s`: noise through a bandpass at 1800 Hz, Q 0.8, lasting 0.12 s.
  - `h`: noise through a highpass at 7000 Hz, lasting 0.04 s.
  - `o`: the same as `h`, lasting 0.25 s.
- **Order and looping.** Intro steps play once, then loop steps repeat forever.
- **Song selection.**
  - Each tick reads `document.body.dataset.song` through `songFor()`.
  - On a change, every live source is faded out over 80 ms (`setTargetAtTime` on a per-song bus gain, then `stop()`), and the new song starts at step 0 of its intro, at the next scheduler tick.
- **Resume.**
  - On `pagehide`, save `{ song, step }` to `POS_KEY`, where `step` is the current position in the combined intro and loop timeline.
  - In `startMusic`, if the saved song equals the page song, start from the saved step; a step past the intro maps into the loop by modulo.
  - All storage access is wrapped in try/catch.
- **Live sources.** Keep track of every scheduled source in a `live` set so that `stopMusic` can cut them, as today.
- **Remove:** `TRACKS`, `BOSS_TRACK`, `LOOPS_PER_TRACK`, `TRACK_KEY`, `nextTrack`, the `bossPage` helper, and every test about them.

**The title theme (compose it here):**
- A heroic adventure march in a major key, at about 120 bpm, with a `pulse25` lead.
- An intro of 2 bars, then a loop of A (8 bars) and B (8 bars).
- A has a 2-bar hook that repeats with a changed ending. B is the chorus and rises above A.
- The harmony arpeggiates the chords (for example I–V–vi–IV in A, and IV–V–iii–vi–ii–V–I in B).
- The drums play a kick and snare backbeat with 8th-note hats, with a fill in the last bar of B.
- It must pass `songProblems()`.

- [ ] **Step 1: Write failing tests in `songs.test.ts`:**
  - `noteHz('A4') === 440`;
  - `noteHz('C5')` is about 523.25 (±0.01);
  - `noteHz('Bb3') === noteHz('A#3')`;
  - `chordHz('Am')` equals the frequencies of A4, C5 and E5;
  - `chordHz('G7')` has 4 tones;
  - `parseSong` throws on `"H4"` and on lanes of unequal length;
  - `songProblems` reports bpm 60, 15 steps, and 8 bars in total;
  - `songFor('nope') === SONGS.title`;
  - `songProblems(SONGS.title!)` deep-equals `[]`.
- [ ] **Step 2: Write failing engine tests in `music.test.ts`,** extending the `FakeCtx` with `createPeriodicWave`, `createBuffer`, `createBufferSource`, `createBiquadFilter` and `createDelay`, plus `detune` on oscillators:
  - with no `data-song`, notes are scheduled for the title song;
  - changing `data-song` mid-play fades the bus (`setTargetAtTime` is called) and the next notes come from the new song (assert the frequencies match the new song's first lead note);
  - `pagehide` writes `bq-music-pos`;
  - a matching saved position resumes there: the first scheduled lead frequency equals that step's note;
  - a non-matching one starts from the intro;
  - keep every existing safety test: no context while off, stop cuts live notes, the stall rule, pause while hidden, and blocked storage.
- [ ] **Step 3: Run them and see them fail.** Command: `npx vitest run tests/unit/songs.test.ts tests/unit/music.test.ts`.
- [ ] **Step 4: Implement** `songs.ts`, the title song and the `music.ts` engine.
- [ ] **Step 5:** Run `npx vitest run`, then `npm run check` (0/0/0).
- [ ] **Step 6: Commit** as `feat: an NES-style music engine with a song format and the title theme`.

### Task 2: Compose the 12 world and boss songs, plus the dev jukebox

**Spec:** §3.2 (the moods table and "Catchy means"), and §3.4.

**Files:**
- Modify `src/lib/songs.ts`: `SONGS` becomes `Record<SongId, Song>`, with all 13 songs.
- Create `src/pages/[...dev].astro`.
- Extend `tests/unit/songs.test.ts`.

**Song requirements:**
- Each world song follows its spec mood and tempo, and has an intro of 1–2 bars plus a loop of at least A (8 bars) and B (8 bars).
- A 2-bar hook comes back in A, and B rises above it.
- There is call and response between the lead and the harmony.
- The drums play on every bar.
- **Lead voices:**

  | Song | Voice |
  |---|---|
  | `basics` | `pulse12` |
  | `client-side` | `pulse50`, swing 0.2 |
  | `injection` | `pulse25` |
  | `server-side` | `pulse12`, with harmony arpeggios on every step |
  | `logic` | `pulse50` |
  | `method` | `triangle` |

- **Each `boss-<world>`:**
  - Its A section quotes its world's hook in the first 2 bars: the same rhythm, with the notes moved to a minor key or a darker mode.
  - It is 20–35 bpm faster than its world song.
  - The kick plays at least on every beat.
  - It has at least 16 bars, with a B section that climbs.
- No melody may copy an existing commercial game or song. Everything is original.
- Write a one-line comment above each song naming its key, form and hook.

**Jukebox (`src/pages/[...dev].astro`):**
```astro
---
export function getStaticPaths() {
  return import.meta.env.DEV ? [{ params: { dev: 'jukebox' } }] : [];
}
import BaseLayout from '../layouts/BaseLayout.astro';
import { SONGS, SONG_IDS } from '../lib/songs';
---
```
- It renders a list: for each id, the title, bpm and total bars, with a **Play** button that sets `document.body.dataset.song = id`, calls `setMusicOn(true)` and `startMusic()`, and a **Stop** button.
- `<meta name="robots" content="noindex">` is set in the page.

- [ ] **Step 1: Write the failing test.** For every id in `SONG_IDS`, `songProblems(SONGS[id])` equals `[]`. Also assert:
  - `SONGS['boss-'+w].bpm - SONGS[w].bpm` is between 20 and 35 for every world;
  - every song's total bar count is at least 16;
  - every boss's first 32 lead steps have the same rhythm (the onset positions of note tokens) as its world's first 32 loop lead steps.
- [ ] **Step 2: Compose** the 12 songs until the tests pass. Listen to them in `npm run dev` at `/jukebox`, if you can, to sanity-check that the tempo and form are not broken.
- [ ] **Step 3: Check the jukebox is not in production.** Run `npm run build`, then confirm that no `jukebox` folder or file exists in `dist`.
- [ ] **Step 4:** `npx vitest run` and `npm run check`.
- [ ] **Step 5: Commit** as `feat: twelve original world and boss songs and a dev jukebox`.

**Gate:** after the review, the controller asks the user to listen at `/jukebox` and applies their feedback (as a fix through the same pipeline) before Task 3.

### Task 3: Each page plays its song

**Spec:** §3.3.

**Files:**
- `src/layouts/BaseLayout.astro`: the prop `music?: 'boss'` becomes `song?: SongId`; it renders `<body data-song={song ?? 'title'}>`.
- `src/layouts/RoomLayout.astro`: `song={d.track}`.
- `src/layouts/QuizLayout.astro`: ``song={`boss-${d.track}`}``. Check how QuizLayout gets the track; the room entry has `data.track`.
- `src/pages/index.astro`: a function `syncSong()` sets `document.body.dataset.song` to the world's track id when `location.hash` matches `#world-<trackId>` and that element exists, and to `'title'` otherwise. Call it on load and on every `hashchange`.
- `tests/e2e/site.spec.ts`: replace the test "only boss pages ask for the boss music".

- [ ] **Step 1: Failing e2e tests.**
  - `/` has `body[data-song="title"]`.
  - `/#world-injection` has `data-song="injection"`.
  - Clicking ALL WORLDS (the map back control) gives `title` again.
  - Opening a world by clicking a planet gives that world's id.
  - A lesson room of `xss` has its track's id.
  - Its boss page has `boss-<track>`.
  - `grep -rn "data-music" src` prints nothing (assert it in the test with `fs`, or as a vitest check).
- [ ] **Step 2: Implement.** Run check, vitest, and Playwright twice.
- [ ] **Step 3: Commit** as `feat: every page plays its own song`.

### Task 4: The battle screen in layout A, with the typewriter dialog

**Spec:** §4.1, §4.2, §4.6 (for typing), §4.7.

**Files:** `src/components/BossFight.tsx`, `src/components/BossFight.css`, `src/lib/sound.ts` (add `'blip'`), `tests/unit/sound.test.ts`, `tests/e2e/site.spec.ts`.

**Structure (exact class names; tests rely on them):**
- **`.screen`** wraps `.arena` and `p.boss-says`, with a 4 px dark frame. `.arena` keeps 16:9 (4:3 at ≤600 px). `.boss-says` sits under the arena inside the frame: a light panel with dark text, the pixel font for the name, and the sans font for the prompt.
- **`.boss-card`** is inside `.arena`, at the top left, about 36% wide. It contains `.card-name` (BOSS NAME), the `HP` label and `.boss-hp[data-hp]`, which now holds one `<i class="hp-fill">` whose `width` is `hp/total × 100%`, with `transition: width 500ms ease-out`, and a `data-tone` of `good`, `warn` or `low` by the colour rule.
- **`.hero-card`** is inside `.arena`, at the bottom right, above the hero's platform row, about 38% wide. It contains `HUNTER`, `.hero-hp[data-hp]` (the same bar, out of 3 HEARTS, with 3 notches drawn as 2 dark 2 px dividers), `+{xp} XP`, and `Q {n}/{total}`.
- **Platforms:** two flat darker rectangles under the fighters (`.platform--boss`, `.platform--hero`).
- **`.dialog-box[data-question]`** is under `.screen` and keeps `.options`, `.skipped`, `.explain`, `.next-btn` and `.items`, plus `onKeyDown`.
- **Remove:**
  - the `.battle-hud`, `.boss-hearts` and `.heart` markup and CSS, with the losing and healing state;
  - instead, the hero bar flashes green on heal (`.hero-hp.is-healing`, the same 450 ms) and jolts on loss (`.hero-hp.is-losing`, 520 ms).
- **Keep** the sr-only summary sentence and the live region.

**Typewriter:**
- `typed` state counts the characters shown of the strip text (`taunt + ' ' + prompt` on the first question before acting, otherwise the prompt).
- It advances by 1 every `1000/45` ms through the `later()` timers, and plays `play('blip')` every 3rd character.
- **Render:** `<span className="prompt">{shown}<span className="untyped">{rest}</span></span>`, with `.untyped { color: transparent; }`. The `.prompt` innerText must equal the full prompt.
- **Finish instantly** (`typed = length`):
  - on any `pick`, `tryItem`, or keydown inside `.battle`;
  - on a pointerdown on `.screen`;
  - under reduced motion (it never types).
- The `blip` sound is a 30 ms square wave at 880 Hz, quiet (0.15 of the master), and respects mute like the other sounds.
- **Strip text on the end states:** on clear, `{BOSS} fell!`; on over, `You were defeated…`.
- **min-height:** the strip's `min-height` is in `em`, enough for 5 lines on desktop and 7 at ≤600 px. Verify that the longest prompt (239 characters) fits at 320, 375 and 1280 px without growing the strip.

- [ ] **Step 1: Failing e2e tests:**
  - `.arena .boss-card` and `.arena .hero-card` exist, and `.screen .boss-says` exists;
  - `.boss-hp[data-hp]` drops after a right answer, and `[data-tone]` reaches `low` at 1;
  - `.hero-hp[data-hp]` drops after a wrong answer;
  - `.boss-says .prompt` innerText equals the full prompt in the first frame after load;
  - after 200 ms with no input, `.untyped` text is not empty (the typing is in progress), and after a key press it is empty;
  - the strip's height doesn't change when the question changes;
  - under reduced motion, `.untyped` is empty at load;
  - a first-frame click on option A works.
- [ ] **Step 2: Update the existing battle tests.** The `.battle-hud` text checks move to `.hero-card`, and the heart checks move to `.hero-hp`. Keep every test's intent, and list each change in the report.
- [ ] **Step 3: Implement.** Run check, vitest, Playwright twice, and axe.
- [ ] **Step 4: Look at it.** Take screenshots at 1280×800, 375×812 and 320×700, in light and dark, to the scratchpad. Report honestly whether the cards cover the sprites.
- [ ] **Step 5: Commit** as `feat: a handheld-style battle screen with a typed boss dialog`.

### Task 5: Glide motion and hit effects

**Spec:** §4.3 and §4.6.

**Files:** `BossFight.tsx`, `BossFight.css`, `tests/e2e/site.spec.ts`.

- **Remove `steps()`** from every battle keyframe use, except the gold bug, which is elsewhere.
- **Idle animations:**
  ```css
  .fighter--boss { animation: idle-bob 2.4s ease-in-out infinite; }
  .fighter--hero { animation: idle-breathe 2s ease-in-out infinite; transform-origin: 50% 100%; }
  @keyframes idle-bob { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-6px); } }
  @keyframes idle-breathe { 0%,100% { transform: scaleY(1); } 50% { transform: scaleY(1.02); } }
  ```
- **Hero attack (450 ms):**
  ```css
  @keyframes hero-attack {
    0% { transform: translate(0,0); }
    25% { transform: translate(-6%, 3%); animation-timing-function: cubic-bezier(0.5,0,1,0.5); }
    55%, 70% { transform: translate(150%, -60%); animation-timing-function: cubic-bezier(0,0.5,0.5,1); }
    100% { transform: translate(0,0); }
  }
  ```
  The boss attack mirrors it: `translate(6%, -3%)`, then `translate(-150%, 60%)`.
- **Hurt (400 ms, ease-out):** at 0%, 25% and 50%, `filter: brightness(3)` alternates with `filter: none`, while `translateX` goes 0 → 8 px (the boss moves right, the hero left) and back by 100%.
- **Floating −1 (`.dmg`):** a pixel-font `−1` in `.arena` over the hit fighter. It is added when hurt starts and removed on `animationend`, and it rises 24 px and fades over 600 ms. It is keyed so that two in a row both show.
- **Shake (`.screen.is-shaking-hard`, 300 ms, 6 px; `.is-shaking`, 200 ms, 3 px):** translate keyframes of ±6/±3 px over 5 beats, ending at 0. The hard shake starts with the boss's hit (200 ms after the strike starts), and the light one at the slash.
- The slash `.slash-fx` uses ease-out instead of `steps(4)`.
- **Reduced motion:** none of these. Add `.dmg`, `.screen` shakes and the hurt filter to the kill switch.

- [ ] **Step 1: Failing e2e tests:**
  - no computed `animation-timing-function` in `.battle *` contains `steps` (read with `getComputedStyle` during an attack);
  - after a right answer, a `.dmg` appears over the boss and is gone within 1 s;
  - after a wrong answer, `.screen` gets `is-shaking-hard`, and the class is gone within 600 ms;
  - under reduced motion, no `.dmg` and no shake class ever appear (sample every frame for 1 s).
- [ ] **Step 2: Implement.** Run check, vitest, and Playwright twice.
- [ ] **Step 3: Frame strips** of a slash and a strike (0, 100, 200, 300, 450, 600 ms) at 1280×800 and 375×812, to the scratchpad, described honestly.
- [ ] **Step 4: Commit** as `feat: the fight glides, with hit-stop, flashes, damage numbers and screen shake`.

### Task 6: Battle intro and defeat finales

**Spec:** §4.4, §4.5 and §4.6.

**Files:** `BossFight.tsx`, `BossFight.css`, `tests/e2e/site.spec.ts`.

- **Intro:**
  - The `intro` state is true on mount and on retake, unless reduced motion is on.
  - The `.screen.is-intro` class drives these keyframes:
    - `.intro` has two dark halves that slide apart over 0–400 ms;
    - the boss comes in from `translateX(120%)` and the hero from `translateX(-120%)`, from 300 to 900 ms with ease-out (`animation-delay` 300 ms, duration 600 ms, `backwards` fill);
    - the cards come in from their sides, from 700 to 1100 ms.
  - The strip types `{BOSS} appears!` first, and the taunt and question follow, in one typed string: `{BOSS} appears! {taunt} {prompt}`.
  - The intro ends at 1200 ms through `later()`, or at once on any pick, item, key or pointerdown on `.screen`. Ending it removes `is-intro`, so every element snaps to its final place.
  - The idle animations start after the intro.
- **Win finale:**
  - When `bossDead` is set, the boss gets `.is-defeated`, which flashes white 3 times (brightness, over 0–450 ms) and then goes to `opacity: 0` (`forwards`).
  - From 450 ms, `.shards` renders 16 `<i>` squares (8 px) at the boss's centre, in the world's three tones (CSS variables `--sky`, `--ground` and `--horizon`, already defined per world).
  - Each shard has inline custom properties `--dx` and `--dy`: angle `i × 22.5°`, a distance of 60–110 px picked once per fight. The shards fly out over 450 ms with ease-out, then fall and fade.
  - `.shards` is removed on retake.
- **Loss finale:**
  - The hero's `.is-defeated` becomes: over 500 ms, ease-in, it goes to `translateY(12%) scaleY(0.8) rotate(-8deg)` (`forwards`).
  - `.dim` fades the arena to `rgba(0,0,0,0.5)` over the same 500 ms.
- **Reduced motion:** no intro and no shards. The existing reduced-opacity defeated look stays.

- [ ] **Step 1: Failing e2e tests:**
  - at load, `.screen.is-intro` exists, and it is gone by 1400 ms;
  - a key press at 100 ms removes it at once;
  - clicking option A at 50 ms both answers the question and ends the intro;
  - a won fight shows 16 `.shards i` and then the RunDialog;
  - a lost fight shows `.dim` with a computed opacity above 0 before the dialog;
  - under reduced motion there is no `is-intro` at load and no shards on a win;
  - Retake replays the intro.
- [ ] **Step 2: Implement.** Run check, vitest, Playwright twice, and axe.
- [ ] **Step 3: Frame strips** of the intro (0, 200, 400, 700, 1000, 1200 ms), a win and a loss, at 1280×800 and 375×812, described honestly.
- [ ] **Step 4: Commit** as `feat: a battle intro and win and loss finales`.

### Final

- An Opus whole-branch review of the start commit to HEAD, with triage of the Minor items in the ledger, then ONE fix wave and an Opus re-review.
- Lighthouse mobile performance, as a median of 5, compared with the baseline of about 80.
- Update the "As built" notes in the spec.
