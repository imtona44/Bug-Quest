<div align="center">

<img src="docs/readme/hero.png" alt="The Bug Quest title screen: six pixel-art planets, one for each world" width="720">

# Bug Quest

**Learn web bug bounty hunting as an 8-bit adventure.**

[![Astro](https://img.shields.io/badge/Astro-7-BC52EE?logo=astro&logoColor=white)](https://astro.build)
[![React](https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Code: MIT](https://img.shields.io/badge/code-MIT-green.svg)](LICENSE)
[![Content: CC BY-SA 4.0](https://img.shields.io/badge/content-CC%20BY--SA%204.0-lightgrey.svg)](LICENSE-CONTENT)
[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-support-FFDD00?logo=buymeacoffee&logoColor=black)](https://www.buymeacoffee.com/imtona)

**[▶ Play it live](https://imtona44.github.io/Bug-Quest/)**

</div>

## What it is

Bug Quest is a free, interactive course that explains how real websites get hacked, in plain English. It follows
*Real-World Bug Hunting: A Field Guide to Web Hacking* by Peter Yaworski (No Starch Press, 2019), in its own words and
with links to the public reports behind each bug. There are 6 worlds and 19 levels. Each level is a short lesson
followed by a turn-based boss fight, with 10 scenario questions per boss (190 in all) and 5 drawn for each fight.

## Screenshots

<table>
  <tr>
    <td align="center" width="50%"><img src="docs/readme/world.png" alt="The Injection world, with its four level cards on a red planet"><br><sub>Zoom into a world to see its levels.</sub></td>
    <td align="center" width="50%"><img src="docs/readme/lesson.png" alt="The top of the Cross-Site Scripting lesson"><br><sub>Each level starts with a short, plain-English lesson.</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/readme/battle.png" alt="A boss fight against the Venom Cobra with four answer buttons"><br><sub>Then a boss fight: 5 questions, 3 hearts.</sub></td>
    <td align="center"><img src="docs/readme/battle-hit.png" alt="The boss flashes white as the hunter's slash lands and a -1 appears"><br><sub>A right answer lands a hit.</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/readme/victory.png" alt="The defeated boss bursts into square shards"><br><sub>Win, and the boss shatters.</sub></td>
    <td align="center"><img src="docs/readme/dark.png" alt="The title screen in the night theme, with stars"><br><sub>A night theme, if you prefer it.</sub></td>
  </tr>
</table>

<p align="center">
  <img src="docs/readme/battle.gif" alt="A short animation of a slash hitting the boss" width="560"><br>
  <sub>A slash in motion.</sub>
</p>

<p align="center">
  <img src="docs/readme/phone.png" alt="The boss fight on a 375 pixel wide phone screen" width="300"><br>
  <sub>It fits a phone, too.</sub>
</p>

## Features

- **A world map you can zoom.** Six pixel-art planets, one per topic. Pick one to zoom in and see its levels.
- **Lessons.** Every level is a short room: the idea, the attack step by step, real cases, and how to spot and stop it.
- **Boss fights.** 5 questions and 3 hearts. Your stars depend on how many hits you took.
- **Items.** 50/50, Swap and Heal. A wandering bug crosses the page now and then; squash it and it drops one.
- **Music.** 13 original chiptune songs made in code, with no audio files. Music is off until you switch it on.
- **Day and night themes.**
- **Accessible.** Play with the keyboard (1–4 or A–D), with screen-reader announcements, reduced-motion support and axe-checked pages.
- **Progress saved in your browser.** No account, no server.
- **Fast.** Lighthouse mobile performance in the 90s, measured.

## How to play

1. Press **Start** to jump into Level 1, or pick a planet on the map and then a level. Every level is open, so start anywhere.
2. Read the lesson, then press **Fight the boss** at the end of it.
3. Answer with a click, or the keys 1–4 or A–D. A right answer hits the boss. A wrong one costs you a heart.
4. Beat the boss to clear the level and earn up to three stars.

The three items:

| Item | What it does |
| --- | --- |
| **50/50** | Removes two wrong options from the current question. |
| **Swap** | Skips the question (its answer flashes for a moment) and asks a new one. |
| **Heal** | Restores one heart, up to 3. It does not undo the hit, so the stars still count it. |

You can hold at most 3 of each and use one item per question. Green bugs drop 50/50, blue bugs drop Swap, and the rare
gold bug drops Heal. You also get one random item the first time you reach the boss call at the end of each lesson.

## Run it locally

You need Node 22.23.4 or newer (`.nvmrc` pins 22.23.5).

```sh
npm ci
npm run dev          # http://localhost:4321
```

Other commands:

```sh
npm run build        # production build into dist/
npm run check        # types and content schema (astro check)
npx vitest run       # unit tests
npx playwright test  # end-to-end tests (run `npx playwright install chromium` once first)
```

The Playwright tests build and serve the site themselves. Stop `npm run dev` first, since both use port 4321. A `/jukebox` page for listening to the songs exists in
development only; it is not part of the production build.

## Project structure

```text
src/
  content/
    rooms/       the 19 lessons, one MDX file each
    quizzes/     the 19 boss question banks (10 questions each), as JSON
  components/    boss fight, world view, level tiles, items, the wandering bug
  layouts/       the page shell: header, theme toggle, footer
  lib/           battle rules, scoring, saved progress, music and sound, sprites
  pages/         the map, the rooms and the boss pages
public/          favicon and the level-clear sparkle
tests/
  unit/          Vitest tests (including the content checks)
  e2e/           Playwright tests, including accessibility
docs/            design specs and notes, plus the README images
```

## Contributing

Issues and pull requests are welcome, whether that is a typo, a clearer sentence or a new question. Please keep the
tests green (`npm run check`, `npx vitest run` and `npx playwright test`). If you add or change a lesson, write it in
your own words, never copy text from the book, and link every real case to its public report. The content test checks a
lesson's structure and its question bank (10 questions, 4 unique options each, ids unique across the site).

<details>
<summary><b>Add a room (a lesson and its boss)</b></summary>

1. Copy `src/content/rooms/07-xss.mdx` to `src/content/rooms/NN-your-slug.mdx`
   (`NN` = book chapter; the URL becomes `/rooms/your-slug/`). For a room that spans
   several chapters, use a single number prefix (e.g. `19-reports.mdx`) and put `"19–20"` in `chapter`.
2. Update every frontmatter field: `title`, `order` (unique), `chapter`, `track`, `difficulty`,
   `minutes`, `summary`, `sources`.
3. Keep the four tasks: The idea · Watch the attack · Real cases · Spot it / stop it.
4. Add the boss's question bank as `src/content/quizzes/NN-your-slug.json` (same name as the room):
   `{ "questions": [ { "id", "prompt", "options": [4 strings], "correct": 0-3, "explain" } ] }` with
   exactly 10 questions. `correct` is the index of the right option; `explain` is 200 characters or fewer.
   Ids are kebab-case and unique across the whole site. Each boss fight draws 5 of them.
5. Run `npx vitest run`. The content test checks the bank size, ids, 4 unique options, `correct` in 0..3,
   the `explain` length, no "all/none of the above" options, no `correct` position used more than 4 times
   per bank, task order and hydration.

Writing rules:

- Write for total beginners: an everyday analogy first, jargon explained on first use.
- Write everything in your own words. Never copy text, figures or code listings from the book.
- Link every real case to its public report in `sources`.
- In MDX prose, put `<`, `>` and `{` inside inline code.
- Task 1 must include a **Words to know** block. Inside a task, use `###` for sub-headings.
- Questions are medium-to-hard and scenario-first: show a situation, then ask what to do or what is happening.
  Each has one defensible answer and plausible distractors, and every question must be answerable from its own
  level's lesson. The right option must not stand out by echoing the prompt, by being longer, or by its style.
- Never reuse an id for a different question anywhere on the site. Renaming a bank id resets the solved state for
  that question. Never edit `LEGACY_IDS` in `src/lib/legacy.ts`.
- Keep AttackFlow labels at 24 characters or fewer, and put `client:visible` as the first prop on `<AttackFlow>`.
- Link to another room only with `<RoomLink slug="xss">Cross-Site Scripting</RoomLink>` (import it from
  `../../components/RoomLink.astro`). It fails the build if the room doesn't exist. Never write a raw `/rooms/…` link.
- Every **Spot it / stop it** task includes a **Test safely** bullet specific to that bug.

</details>

<details>
<summary><b>Deploying under a sub-path</b></summary>

The site is published to GitHub Pages at `https://imtona44.github.io/Bug-Quest/` by
`.github/workflows/deploy.yml` on every push to `main`. The workflow builds with two environment variables that
`astro.config.mjs` reads as `site` and `base`:

```sh
BQ_SITE=https://imtona44.github.io BQ_BASE=/Bug-Quest npm run build
```

Without them the site is served from `/`, which is what `npm run dev`, `npm run preview` and the e2e tests use. All
internal links and assets go through `url()` from `src/lib/site.ts`, so they follow `base`.

Every page also carries Open Graph / Twitter link-preview tags. The preview picture is `public/og.png` (1200×630); with
`BQ_SITE` set, the tags and `sitemap.xml` use absolute URLs, and `robots.txt` names the sitemap. For the GitHub repo
card, upload `docs/readme/social-preview.png` (1280×640) under Settings, Social preview.

To check a build for references that skip the base, run `node scripts/check-base-paths.mjs <built dir> /Bug-Quest`.
In Git Bash on Windows, prefix both commands with `MSYS_NO_PATHCONV=1`, or Git Bash rewrites `/Bug-Quest` into a file path:

```sh
MSYS_NO_PATHCONV=1 BQ_SITE=https://imtona44.github.io BQ_BASE=/Bug-Quest npm run build
MSYS_NO_PATHCONV=1 node scripts/check-base-paths.mjs <built dir> /Bug-Quest
```

</details>

## Credits and disclaimer

Levels follow the chapters of [*Real-World Bug Hunting: A Field Guide to Web Hacking*](https://nostarch.com/bughunting/)
by Peter Yaworski (No Starch Press, 2019). This is an independent study guide, not affiliated with the author or
publisher. Read the book for the full story.

The third-party reports that the lessons link to belong to their authors.

- Level-clear sparkle: the `pickups/collect-burst` effect from [pixelfx](https://github.com/patch-gg/pixelfx) (MIT), rendered once and recolored to the site's gold palette.
- Fonts: Press Start 2P and IBM Plex Sans/Mono (SIL Open Font License), self-hosted through Fontsource.

## License

- Code: MIT, see [`LICENSE`](LICENSE).
- Original course text: CC BY-SA 4.0, see [`LICENSE-CONTENT`](LICENSE-CONTENT).

## Support

<div align="center">

Thanks for playing. If Bug Quest helped you learn something, a coffee helps me write more levels.

<a href="https://www.buymeacoffee.com/imtona"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" height="50"></a>

</div>
