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
