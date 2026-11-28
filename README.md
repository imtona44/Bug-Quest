# Bug Quest

A retro, game-style course: 19 levels that explain web security bugs in plain English.
Each level follows a chapter of *Real-World Bug Hunting: A Field Guide to Web Hacking*
by Peter Yaworski (No Starch Press, 2019) — an independent study guide, not affiliated
with the author or publisher. [Get the book](https://nostarch.com/bughunting/).

## Run it

Needs Node >= 22.23.4.

```sh
npm install
npm run dev        # http://localhost:4321
```

## Checks

```sh
npm run check      # types + content schema
npm test           # unit tests
npx playwright install chromium && npm run test:e2e   # builds and serves the site itself
```

## Add a room

1. Copy `src/content/rooms/07-xss.mdx` to `src/content/rooms/NN-your-slug.mdx`
   (`NN` = book chapter; the URL becomes `/rooms/your-slug/`). For a room that spans
   several chapters, use a single number prefix (e.g. `19-reports.mdx`) and put `"19–20"` in `chapter`.
2. Update every frontmatter field: `title`, `order` (unique), `chapter`, `track`, `difficulty`,
   `minutes`, `summary`, `sources`, `questions` (must equal the number of `<Question>` boxes).
3. Keep the five tasks: The idea · Watch the attack · Real cases · Spot it / stop it · Check yourself.
4. On every `<Question>`, put `id` and `room` first, then `client:visible`; `room` must equal your slug.
5. Run `npm test` — the content test checks ids, counts, slugs, task order and hydration.

### Writing rules

- Write for total beginners: an everyday analogy first, jargon explained on first use.
- Write everything in your own words. Never copy text, figures or code listings from the book.
- Link every real case to its public report in `sources`.
- In MDX prose, put `<`, `>` and `{` inside inline code.
- Task 1 must include a **Words to know** block.
- Inside a Task, use `###` for sub-headings.
- Never rename a published question `id`: saved progress is keyed by it.
- Keep AttackFlow labels at 24 characters or fewer.
- Put `client:visible` as the first prop on `<AttackFlow>`.
- Link to another room only with `<RoomLink slug="xss">Cross-Site Scripting</RoomLink>` (import it from `../../components/RoomLink.astro`). It fails the build if the room doesn't exist, so mention rooms that aren't published yet as plain text ("a later room").
- Every **Spot it / stop it** task includes a **Test safely** bullet specific to that bug, normally the last bullet in "Where hunters look".
- Never write a raw link to a room (`](/rooms/…)` or `href="/rooms/…"`); always use `<RoomLink>`.

## Deploying under a sub-path

For GitHub Pages project sites, set `site` and `base` in `astro.config.mjs`.
All internal links use `url()` from `src/lib/site.ts`, so they follow `base`.

## Credits

- Level-clear sparkle: the `pickups/collect-burst` effect from [pixelfx](https://github.com/patch-gg/pixelfx) (MIT), rendered once and recolored to the site's gold palette (`public/fx/level-clear-sparkle.png`).
- Fonts: Press Start 2P and IBM Plex Sans/Mono (SIL Open Font License), self-hosted through Fontsource.

## Licence

Code: MIT (`LICENSE`). Course text: CC BY-SA 4.0 (`LICENSE-CONTENT`).
