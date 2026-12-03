# Bug Quest: catchy music and a smoother boss fight (design)

Approved by the user on 2026-12-03. This builds on `2026-12-01-bug-quest-boss-battles-design.md`. Where this spec says something different, this spec wins.

## 1. Goals

1. **Music.** Replace the five thin 16-note loops with 13 original, catchy chiptune songs, composed in code:
   - a title theme for the map;
   - one theme for each of the 6 worlds;
   - one boss theme for each world, which is a faster, darker remix of that world's melody.
2. **Boss fight.** Make it look and feel like a real turn-based pixel RPG battle (layout "A", the classic handheld screen):
   - the HP boxes and the boss's dialog sit inside the game screen;
   - motion glides instead of stepping;
   - there is a battle intro, a typewriter dialog, hit effects, screen shake, and defeat finales.

## 2. Non-goals

- No audio files and no downloads. Music stays synthesized with Web Audio. The site gains about 0 KB of assets.
- The rules don't change: 5 questions, stars by hits taken, items, and one item per question. `src/lib/battle.ts` is not touched.
- No new sprites. The hero and boss SVGs are the ones approved on 2026-12-01.

## 3. Music engine (`src/lib/music.ts`)

The public API stays as it is: `isMusicOn`, `setMusicOn`, `startMusic`, `stopMusic`, `setMusicPaused`, `musicRunning`, `MUSIC_KEY`. Music stays **off by default**, and the toggle is unchanged.

### 3.1 Channels (NES-style)

| Channel | Sound | Use |
|---|---|---|
| `lead` | A pulse wave with a per-song duty of 12.5%, 25% or 50% (built with `PeriodicWave`), or a triangle. It has a light vibrato of ±12 cents at 5.5 Hz on notes longer than an eighth. | Melody |
| `harmony` | A pulse wave at 25% duty, quieter. A chord symbol plays as an arpeggio, cycling its chord tones on every 32nd note. | Chords, counter-melody |
| `bass` | Triangle | Bass line |
| `drums` | One shared white-noise buffer, made once. Kick: a sine pitch drop from 150 to 50 Hz. Snare: band-passed noise. Hats: high-passed noise, short for closed and long for open. | Beat |

- **Echo.** The lead also feeds a `DelayNode`: the delay is 3/16 of a beat, the feedback 0.25, and the wet level 0.2.
- **Volume.** The master level stays at `MASTER = 0.08`. The channel levels are set so the lead sits on top.

### 3.2 Song format (`src/lib/songs.ts`)

```ts
export type SongId = 'title' | TrackId | `boss-${TrackId}`; // 13 ids
export type Voice = 'pulse12' | 'pulse25' | 'pulse50' | 'triangle';
export interface Pattern {
  /** One token per 16th-note step, space-separated: a note like "C5" or "F#4", "-" to hold, "." for a rest. */
  lead: string;
  /** Chord tokens like "Am", "C", "G7", "Fmaj7", "Dm", "E", plus "-" and "." (arpeggiated); or plain notes. */
  harmony?: string;
  bass: string;
  /** "k" kick, "s" snare, "h" closed hat, "o" open hat, "." nothing. Several hits at once are joined, e.g. "kh". */
  drums: string;
}
export interface Song {
  id: SongId;
  title: string;
  bpm: number;      // 80–170
  swing?: number;   // 0–0.3: off-beat 16ths are delayed by swing × one 16th
  lead: Voice;
  intro?: Pattern[]; // played once
  loop: Pattern[];   // played in order, then repeated forever
}
export const SONGS: Record<SongId, Song>;
```

- **Pattern length.** Every pattern is a whole number of bars, at 16 steps per bar, and all four lanes in a pattern have the same number of steps.
- **Song length.** A song is at least 16 bars long across `intro` and `loop`. The loop has distinct sections, at least a verse (A) and a chorus (B), so it doesn't sound like one bar repeated.
- **Moods:**

  | Song | Mood | Tempo |
  |---|---|---|
  | `title` | Heroic adventure march, major key | ~120 |
  | `basics` (teal, ice) | Bright and curious, chime-like 12.5% lead | ~112 |
  | `client-side` (gold, cookies) | Bouncy and playful, with swing | ~124 |
  | `injection` (red) | Driving minor-key rock | ~138 |
  | `server-side` (slate, machines) | Mechanical arpeggios and an industrial beat | ~126 |
  | `logic` (sand, castle) | Castle march in a modal (Dorian) feel | ~116 |
  | `method` (green, recon) | Stealthy spy groove | ~104 |
  | `boss-<world>` | That world's hook, recognisable, in minor or darker, faster (+20 to +35 bpm), with denser drums | 140–170 |

- **Catchy means:**
  - a 2-bar hook that comes back;
  - call and response between the lead and the harmony;
  - a chorus that rises above the verse;
  - drums on every bar.

### 3.3 Which song plays

- **The page names its song** with `body[data-song="<SongId>"]`. This replaces `data-music="boss"`. The engine reads the attribute on every scheduler tick.
  - On the map (`index.astro`) the song is `title`. While a world view is open (`.world:target`, including after the zoom-in and on a direct `/#world-x` load), it is that world's id. Back on the map it is `title` again.
  - A lesson room (`RoomLayout`) plays its track's id.
  - A boss page (`QuizLayout`) plays `boss-<track>`.
- **Switching songs.** When the attribute changes:
  - the notes already scheduled for the old song are faded out over 80 ms and stopped;
  - the new song starts from its intro within 0.35 s.
- **Resuming across pages.**
  - On `pagehide`, the engine saves `{ song, step }` to `sessionStorage['bq-music-pos']`.
  - When music starts and the saved song is the page's song, it resumes at that step. Moving between two lessons of one world therefore doesn't restart the song.
  - Any other saved song starts the new song from its intro.
  - Storage failures are ignored.
- **Removed:** the playlist rotation (`TRACKS`, `BOSS_TRACK`, `LOOPS_PER_TRACK`, `TRACK_KEY`, `nextTrack`).
- **Kept:** the safety rules. The engine never throws, cuts its live notes when stopped, plays no catch-up notes after a stall, pauses when the tab is hidden, and builds no `AudioContext` while music is off.

### 3.4 Listening page (dev only)

- `src/pages/[...dev].astro` returns `[{ params: { dev: 'jukebox' } }]` only when `import.meta.env.DEV`, and `[]` otherwise, so production and e2e builds never contain it.
- `/jukebox` lists the 13 songs with Play and Stop buttons. It shows the title, bpm and loop length, and uses the real engine.
- **Gate.** After the songs are composed, the user listens there. Their feedback is applied before the songs are wired into the site.

## 4. Boss fight screen (layout A)

### 4.1 Structure

```
.battle[data-world]
  .screen                      ← one framed "game screen"; the shake target
    .arena (aria-hidden)       ← sky, ground, platforms, fighters, cards, effects
      .boss-card               ← top-left: NAME, "HP" label, .boss-hp[data-hp] bar
      .fighter--boss           ← top-right, on a flat platform
      .fighter--hero           ← bottom-left, on a flat platform
      .hero-card               ← bottom-right: HUNTER, .hero-hp[data-hp] bar (3 parts), "+N XP", "Q n/5"
      .slash-fx, .boss-ribbon, .dmg (floating −1), .shards, .intro, .dim
    p.boss-says                ← the dialog strip: the bottom part of the screen, inside the same frame
  .dialog-box[data-question]   ← under the screen: .options (2×2; 1 column ≤600px), .skipped, .explain, NEXT, .items
  live region, RunDialog
```

- **Cards.** The two cards are light panels with a thick dark border and a hard 3 px offset shadow, in the pixel font.
- **HP bars.** They animate `width` over 500 ms ease-out. Colour by fraction: above 50% green `#5fb83a`, above 34% yellow `#e6b422`, otherwise red `#d8452f`.
  - Boss: 5/5 to 3/5 is green, 2/5 is yellow, 1/5 is red.
  - Hero: 3/3 and 2/3 are green, 1/3 is red.
- **Dialog strip (`.boss-says`).** It reserves a `min-height` of 4 lines on desktop and 5 lines at 600 px and below, which covers about 90-95% of prompts (fewer at 320 px). A rarer, longer prompt grows the strip, so the answers stay above the fold on phones instead of every question paying for the longest one. It reads `BOSS NAME: <prompt>`, with the taunt inline before the prompt on the first question.
  - On the first question, before the player acts, the taunt comes first.
  - After a win it reads `<BOSS> fell!`.
  - After a loss it reads `You were defeated…`.
- **Phones (≤600 px).** The arena is 4:3 and both cards shrink (smaller font). The cards must not cover the sprites' faces.
- **Removed:** `.battle-hud`, the separate hearts row, and the `.heart` markup. The hero's HP bar replaces the hearts. The screen-reader summary sentence stays.

### 4.2 Typewriter dialog

- The prompt types at **45 characters per second**.
- The whole text is always in the DOM. The not-yet-typed part is wrapped in a span with `color: transparent`, so:
  - the strip's height is final from the first frame;
  - `innerText` and screen readers always get the full question.
- A soft `blip` sound (new in `sound.ts`, respecting the sound mute) plays every 3rd character.
- Picking an answer, using an item, any key in the battle, or a click on the screen shows the full text at once.
- **The answers are live from the first frame.** Typing never blocks them.

### 4.3 Motion: glide, not steps

- All battle keyframes use easing, not `steps()`. Sprites stay `image-rendering: pixelated`.
- **Idle.**
  - The boss bobs 6 px over 2.4 s, ease-in-out.
  - The hero breathes with `scaleY(1.02)` from the feet, over 2 s.
  - These stay the only `infinite` animations in the battle.
- **Hero attack (450 ms).**
  - Wind up back by about 6% in the first 25%.
  - Dash to the boss with ease-in by 55%.
  - Hold there until 70%: this is the hit-stop.
  - Return with ease-out.
- **Boss attack:** the same shape, mirrored.
- **Hurt (400 ms).** Two white flashes (`filter: brightness(…)`; no blur) and an 8 px knockback away from the attacker.
- **Floating −1.** It rises 24 px and fades over 600 ms above whoever was hit.
- **Screen shake.** The `.screen` shakes 6 px over 300 ms when the boss strikes, and 3 px over 200 ms when the hero slashes.
- **Timing budget.** It is unchanged: a right answer reaches the next question in 900 ms (`RIBBON_MS`). The existing timer constants keep their values unless the plan says otherwise.

### 4.4 Battle intro (about 1.2 s)

- **Sequence:**
  1. Two dark halves of `.intro` slide apart (0–400 ms).
  2. The boss slides in from the right and the hero from the left (300–900 ms, ease-out).
  3. The cards slide in (700–1100 ms).
  4. The strip types `<BOSS> appears!`, then the taunt and the question.
- **Skipping.** Any pick, item, key press or click on the screen jumps to the end state at once.
- The intro plays on load and on Retake.
- It never blocks the answers.

### 4.5 Defeat finales

- **Win (`BOSS_DEFEAT_MS` = 900 ms).**
  - The boss flashes white 3 times in the first 450 ms, then disappears.
  - 16 square pixel shards (angle i × 22.5°) burst from the boss's body and fall as they fade, over 440 ms from 450 ms in (so they finish inside 900 ms).
    - *Amendment (task 6 fix wave 1, from the original "8 px, world's three tones, 60–110 px"):* shards scale with the boss's measured width `bw`: side `max(8, bw/10)` px (about 27 px at 1280, 12 px at 375), reach 0.45–0.85 × `bw` picked once per fight, starting at 35% of the path so they begin spread over the white silhouette.
    - Each starts white and tints to white / `--horizon` / `--ground` (`--sky` is dropped: it is the arena's own colour), with a 2 px `var(--shadow)` outline. Motion: burst on `translate` (ease-out), a small upward kick then gravity on `transform` (ease-in), scale down to 0.4, then fade.
  - The fanfare and RunDialog follow, as today.
- **Loss (`HERO_DEFEAT_MS` = 500 ms).**
  - The hero kneels, with ease-in: it drops about 12% and squashes to `scaleY(0.8)`, tilting −8°.
  - `.dim` fades the arena to 50% black.
  - The sad tune and RunDialog follow, as today.

### 4.6 Reduced motion

There is no intro, no typing (the full text shows at once), no shake, no flash, no floating numbers, no shards and no idle. The existing reduced-motion behaviour stays exactly as it is:
- the right mark shows for 400 ms;
- the defeated look is an opacity change;
- Swap still shows the skipped answer for 1.5 s.

### 4.7 Unchanged guarantees

- Keys 1–4 and A–D.
- The focus rules.
- The live-region announcements.
- The item rules and messages.
- RunDialog.
- axe: 0 violations.
- No horizontal overflow at 320 px.
- The pixel look: no blur, gradients, `backdrop-filter`, or `border-radius` above 0.
- The text contrast stays at 4.5:1 or better in both themes.

## 5. Testing

- **Unit (`tests/unit/music.test.ts`, new `songs.test.ts`).** Song validation:
  - all 13 ids are present;
  - every lane has equal step counts, in whole bars;
  - every token is valid;
  - bpm is in range;
  - each boss is faster than its world;
  - there are at least 16 bars per song.
- **Unit: engine behaviour:**
  - song selection from `data-song`;
  - the switch fades and cuts the old notes;
  - resume from `bq-music-pos`;
  - no AudioContext while off;
  - the stall rule.
- **e2e:**
  - every page type sets the right `data-song`, and the map switches it on world open and close;
  - the new screen structure: the cards are inside `.arena`, and `.boss-says` is inside `.screen`;
  - the HP bars' `data-hp` and colours;
  - the typewriter keeps the full text in `innerText`, and a key finishes it;
  - the intro never blocks a first-frame click;
  - shake, floating −1 and shards appear and then clean up;
  - reduced motion shows none of them;
  - the existing battle tests keep their intent, with their selectors updated.
- **Look.**
  - Frame strips of the intro, a slash, a strike, a win and a loss at 1280×800 and 375×812, checked by eye.
  - Lighthouse mobile performance is not below the current baseline (about 80).

## 6. As built (2026-12-03)

What shipped, where it differs from or adds to the sections above. None of this changes the behaviour the sections describe.

- **§3.3 Which song plays.** The resume step saved on `pagehide` is the scheduling frontier, about 0.3 s ahead of what was heard (imperceptible after a page load's silence). A direct `/#world-x` load names its song in an inline parse-time script, before the music starts. After a bfcache restore the page re-reads the music and sound choices (`pageshow` with `persisted`), and `setMusicPaused(false)` never wakes music that is now off.
- **§3.4 Listening page.** The jukebox has one Stop button, and Stop does not turn `bq-music` off. The page is dev-only and absent from the build, though an orphan 388 B script chunk is emitted that nothing references.
- **§4.1 Structure.** The strip reserves `7.6em` (desktop) and `9.4em` (600 px and below), which is about p90-95 of prompts (about p90 at 320 px). Q1 at 320 px is one line taller. The sr-only summary ends with `, N XP this run`. At 320 px the boss name wraps to two lines.
- **§4.2 Typewriter.** A blip never creates or wakes the audio context, so the opening line types silently until the player's first act. Blips are also silent in a hidden tab.
- **§4.3 Motion.** Hits land at contact. `CONTACT = 0.55`, so the slash, the hurt flash, the shake and the -1 fire at 248 ms, during the 55-70% hold, and the hurt ends at 648 ms. The next question is still at 900 ms. The hurt flashes are hard white silhouettes (`brightness(0) invert(1)`, two pops of about 48 ms). `.boss-ribbon` is at z-index 1, so the hero draws in front of it. The slash and strike sounds and the HP bars still change at the click. A hit also checks `prefers-reduced-motion` live, so switching it on mid-fight leaves no effects behind.
- **§4.4 Intro.** The opening line keeps its `<BOSS> appears!` lead-in until the first pick or item, also after a key or screen skip, so the strip never jumps when the intro ends. The hero's slide-in from -120% leaves about a 3% sliver at the left edge until about 380 ms.
- **§4.5 Finales.** Shards were amended inline (see §4.5). Loss: the final blow's hurt plays in full. The kneel starts at 648 ms, and the sad tune and the run dialog come at 1148 ms after the click (950 before). The kneel and `.dim` reach their end state at 70% and hold. The fallen hero (z 2, later in the DOM) is lifted above the dim, and the cards stay on top. Win: the shards (z 4) can pass over the HUNTER card at 375 px.
- **§2 Non-goals ("about 0 KB").** No assets were added, but the song data makes the music chunk 23.6 KB (7.75 KB gzipped) on every page, because the layout imports it statically while music is off by default. The quiz page's HTML is unchanged at about 44 KB.
- **Tests.** axe-core 4.10.3 is a devDependency and is injected from `node_modules`, so the accessibility tests run offline. axe also runs at LEVEL CLEAR.
