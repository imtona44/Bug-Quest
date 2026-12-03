import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { STORAGE_KEY } from '../../src/lib/progress';

// axe-core is injected from node_modules, so the accessibility tests need no network.
const axePath = createRequire(import.meta.url).resolve('axe-core/axe.min.js');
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
/** The map hash of the world that holds a level (its tile is only visible inside that world's view). */
const worldHash = (slug: string) => `/#world-${roomTracks[roomFiles.findIndex((f) => slugOf(f) === slug)]}`;
type BankQ = { id: string; prompt: string; options: string[]; correct: number };
const BEST_KEY = 'bq-best-v1';
const bankOf = (file: string): BankQ[] =>
  JSON.parse(readFileSync(quizDir + file.replace(/\.mdx$/, '.json'), 'utf8')).questions;
const fileOf = (slug: string) => roomFiles.find((f) => slugOf(f) === slug)!;
const questionIds = (file: string) => bankOf(file).map((q) => q.id);
const runSizeOf = (slug: string) => Math.min(5, bankOf(fileOf(slug)).length);
const rightText = (q: BankQ) => q.options[q.correct];
const bankQuestion = (slug: string, id: string) => bankOf(fileOf(slug)).find((q) => q.id === id)!;
/** The end-of-run pop-up. */
const endScreen = (page: Page) => page.getByTestId('run-dialog');

/** Start from a known save: `best` is always written, so the one-time migration never runs. */
async function seed(page: Page, data: { progress?: Record<string, string[]>; best?: Record<string, number> }) {
  await page.goto('/');
  await page.evaluate(
    ([pk, bk, d]) => {
      localStorage.clear();
      if (d.progress) localStorage.setItem(pk, JSON.stringify(d.progress));
      localStorage.setItem(bk, JSON.stringify(d.best ?? {}));
    },
    [STORAGE_KEY, BEST_KEY, data] as const,
  );
}

/** The id of the question on screen (waits for the boss to hydrate). */
async function currentQuestion(page: Page): Promise<string> {
  const box = page.locator('[data-testid="boss"] .dialog-box[data-question]');
  await expect(box).toHaveCount(1);
  return (await box.getAttribute('data-question'))!;
}

/** The prompt text on screen, or null once the fight has ended (the strip shows its end line, or the question box is gone). */
async function promptOrNull(page: Page): Promise<string | null> {
  // One read in the page, so the box going away between a count and a read can't stall it.
  const text = await page.evaluate(() => document.querySelector<HTMLElement>('.boss-says .prompt')?.innerText ?? null);
  return text === null ? null : text.trim();
}
async function currentPrompt(page: Page) {
  return (await page.locator('.boss-says .prompt').innerText()).trim();
}

/** Click the right (or a wrong) option of the question on screen. */
async function pick(page: Page, slug: string, right: boolean) {
  const bank = bankOf(fileOf(slug));
  const prompt = await currentPrompt(page);
  const q = bank.find((x) => x.prompt.trim() === prompt)!;
  expect(q, `no bank question with the prompt "${prompt}"`).toBeDefined();
  const want = rightText(q);
  const buttons = page.locator('.option:not(.is-removed)');
  const texts = await buttons.allInnerTexts();
  const i = texts.findIndex((t) => (t.replace(/^[A-D]\s*/, '').trim() === want) === right);
  expect(i, `no ${right ? 'right' : 'wrong'} option among ${JSON.stringify(texts)}`).toBeGreaterThanOrEqual(0);
  await buttons.nth(i).click();
}

/**
 * Click the right option and, in the same page task, count the `.option.is-right` marks.
 * The mark lives only RIGHT_MARK_MS (400 ms) under reduced motion, so a Playwright poll can miss it on a slow runner.
 */
async function pickRightAndCountMark(page: Page, slug: string): Promise<number> {
  const bank = bankOf(fileOf(slug));
  const prompt = await currentPrompt(page);
  const q = bank.find((x) => x.prompt.trim() === prompt)!;
  expect(q, `no bank question with the prompt "${prompt}"`).toBeDefined();
  const want = rightText(q);
  const texts = await page.locator('.option:not(.is-removed)').allInnerTexts();
  const i = texts.findIndex((t) => t.replace(/^[A-D]\s*/, '').trim() === want);
  expect(i, `no right option among ${JSON.stringify(texts)}`).toBeGreaterThanOrEqual(0);
  return page.evaluate(async (index) => {
    const buttons = document.querySelectorAll<HTMLElement>('.option:not(.is-removed)');
    buttons[index].click();
    const count = () => document.querySelectorAll('.option.is-right').length;
    await Promise.resolve();
    if (count() > 0) return count();
    // React may not have committed yet: wait one frame (far under the 400 ms the mark stays).
    await new Promise<void>((r) => requestAnimationFrame(() => r()));
    return count();
  }, i);
}

/** Answer wrong once (one try per question), see why, and press NEXT unless that was the last heart. */
async function missQuestion(page: Page, slug: string) {
  const prompt = await currentPrompt(page);
  await pick(page, slug, false);
  await expect(page.getByTestId('explain')).toBeVisible();
  // The last heart ends the fight: no NEXT button, the hero falls, then the dialog opens.
  if ((await page.getByRole('button', { name: '▶ NEXT' }).count()) === 0) return;
  await page.getByRole('button', { name: '▶ NEXT' }).click();
  await expect.poll(async () => (await endScreen(page).count()) > 0 || (await promptOrNull(page)) !== prompt).toBe(true);
}

/** Miss the first `misses` questions (each ends with NEXT), then answer every question right until the fight ends. */
async function playRun(page: Page, slug: string, misses = 0) {
  await expect(page.locator('.option')).toHaveCount(4);
  for (let i = 0; i < misses; i++) await missQuestion(page, slug);
  for (;;) {
    if ((await endScreen(page).count()) > 0) return;
    const prompt = await promptOrNull(page);
    if (prompt === null) {
      await expect(endScreen(page)).toBeVisible();
      return;
    }
    await pick(page, slug, true);
    // Waits out the 900 ms slash before the next question (or the boss's defeat and the dialog).
    await expect.poll(async () => (await endScreen(page).count()) > 0 || (await promptOrNull(page)) !== prompt).toBe(true);
  }
}

async function hydrated(page: Page, inner: string) {
  const island = page.locator(`astro-island:has(${inner})`).first();
  await island.locator('> *').first().scrollIntoViewIfNeeded();
  await expect(island).not.toHaveAttribute('ssr');
}

/** No two of: wordmark, each HUD item, sound switch, theme switch may overlap. */
async function expectNoOverlap(page: Page) {
  const boxes = [
    await page.locator('.brand').boundingBox(),
    ...(await Promise.all((await page.locator('.hud-item').all()).map((l) => l.boundingBox()))),
    await page.locator('.music-toggle').boundingBox(),
    await page.locator('.sound-toggle').boundingBox(),
    await page.locator('.theme-toggle').boundingBox(),
    await page.locator('.items-chip').boundingBox(),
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

test('home shows every level inside its world', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.planet-link')).toHaveCount(6);
  for (const n of [1, 2, 3, 4, 5, 6]) {
    await expect(page.getByRole('link', { name: new RegExp(`^World ${n}: `) })).toHaveCount(1);
  }
  await expect(page.locator('a.level-tile')).toHaveCount(roomFiles.length);
  for (let i = 0; i < roomTitles.length; i++) {
    await page.goto(`/#world-${roomTracks[i]}`);
    const world = page.locator(`section.world#world-${roomTracks[i]}`);
    await expect(world).toBeVisible();
    await expect(world.getByRole('heading', { level: 2, name: /^World \d+ / })).toHaveCount(1);
    const tile = world
      .locator('a.level-tile')
      .filter({ has: page.getByRole('heading', { name: roomTitles[i], exact: true }) });
    await expect(tile).toHaveCount(1);
    await expect(tile).toHaveAttribute('href', roomPaths[i]);
  }
  await expect(page.locator('.site-footer')).toContainText('Peter Yaworski (No Starch Press, 2019)');
});

test('the map is six planets; a planet zooms into its world and back', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.planet-link')).toHaveCount(6);
  await page.getByRole('link', { name: /^World 3: Injection/ }).click();
  await expect(page).toHaveURL(/#world-injection$/);
  const world = page.locator('section.world#world-injection');
  await expect(world).toBeVisible();
  await expect(world.getByRole('heading', { level: 2 })).toBeFocused();
  expect(await world.evaluate((el) => getComputedStyle(el).animationName)).toBe('world-zoom');
  await expect(page.locator('.planets')).toBeHidden();
  await world.getByRole('link', { name: '◀ ALL WORLDS' }).click();
  await expect(page.locator('.planets')).toBeVisible();
  await expect(world).toBeHidden();
  await expect(page.getByRole('link', { name: /^World 3:/ })).toBeFocused();
  await page.goBack();
  await expect(world).toBeVisible();
});

test('opening a world hides the title screen, and the map brings it back', async ({ page }) => {
  await page.goto('/');
  const lede = page.locator('.title-screen .lede');
  const cont = page.getByTestId('continue');
  await expect(lede.first()).toBeVisible();
  await expect(cont).toBeVisible();
  await page.getByRole('link', { name: /^World 3: Injection/ }).click();
  const world = page.locator('section.world#world-injection');
  await expect(world).toBeVisible();
  await expect(lede.first()).toBeHidden();
  await expect(lede.nth(1)).toBeHidden();
  await expect(cont).toBeHidden();
  await expect(page.locator('.title-screen .tagline')).toBeHidden();
  await expect(page.locator('.title-screen h1')).toBeAttached();
  await expect(page.locator('.title-screen h1')).toHaveText('BUG QUEST');
  await world.getByRole('link', { name: '◀ ALL WORLDS' }).click();
  await expect(lede.first()).toBeVisible();
  await expect(cont).toBeVisible();
  // A direct load of a world hides it too.
  await page.goto('about:blank');
  await page.goto('/#world-method');
  await expect(page.locator('section.world#world-method')).toBeVisible();
  await expect(lede.first()).toBeHidden();
});

test.describe('opening a world lands at the top with its heading in view', () => {
  const atTop = async (page: import('@playwright/test').Page, id: string) => {
    await expect(page.locator(`#${id}`)).toBeVisible();
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
    await expect
      .poll(async () => (await page.locator(`#${id} h2`).boundingBox())?.y ?? -1)
      .toBeGreaterThanOrEqual(0);
  };
  const sizes = [{ width: 1280, height: 800 }, { width: 375, height: 812 }];
  for (const size of sizes) {
    test(`at ${size.width}px: planet click, real load and neighbour slide`, async ({ page }) => {
      await page.setViewportSize(size);
      await page.goto('/');
      await page.getByRole('link', { name: /^World 3: Injection/ }).click();
      await atTop(page, 'world-injection');
      // about:blank first, so each goto below is a real document load and not a same-page hash change.
      for (const id of ['world-method', 'world-injection']) {
        await page.goto('about:blank');
        await page.goto(`/#${id}`);
        await atTop(page, id);
        await expect(page.locator(`#${id} h2`)).toBeFocused();
      }
      await page.evaluate(() => scrollTo(0, 300));
      await page.locator('#world-injection a.world-next').click();
      await expect(page).toHaveURL(/#world-(?!injection)/);
      await atTop(page, new URL(page.url()).hash.slice(1));
    });
  }
  for (const size of sizes) {
    test(`at ${size.width}px: a planet click never scrolls, not even for a frame`, async ({ page }) => {
      await page.setViewportSize(size);
      await page.goto('/');
      await page.evaluate(() => {
        const w = window as unknown as { __samples: number[]; __baseline: number };
        w.__samples = [];
        // The scroll position the click lands on, read in the page the moment the press arrives.
        addEventListener('mousedown', () => (w.__baseline = scrollY), { capture: true, once: true });
        // The browser's own fragment scroll happens before hashchange handlers run, so popstate sees it first.
        // Then 6 animation frames: 1 popstate sample + 6 frame samples = 7.
        addEventListener(
          'popstate',
          () => {
            w.__samples.push(scrollY);
            const tick = () => {
              w.__samples.push(scrollY);
              if (w.__samples.length < 7) requestAnimationFrame(tick);
            };
            requestAnimationFrame(tick);
          },
          { once: true },
        );
      });
      await page.getByRole('link', { name: /^World 3: Injection/ }).click();
      await expect
        .poll(() => page.evaluate(() => (window as unknown as { __samples: number[] }).__samples.length))
        .toBe(7);
      const samples = await page.evaluate(() => (window as unknown as { __samples: number[] }).__samples);
      const baseline = await page.evaluate(() => (window as unknown as { __baseline: number }).__baseline);
      // Playwright may scroll the planet into view first (at 375px the row sits below the fold), so the page can
      // legitimately be scrolled when the click lands. What the click itself must do: the browser's fragment scroll
      // leaves that position untouched (the first sample, taken at popstate), and from then on the world sits at 0.
      expect(samples[0], `scrollY at popstate, baseline ${baseline}, samples ${samples}`).toBe(baseline);
      expect(samples.slice(1), `samples ${samples}`).toEqual([0, 0, 0, 0, 0, 0]);
    });
  }
});

test('a slow load never steals focus the user already moved', async ({ page }) => {
  let release!: () => void;
  const held = new Promise<void>((r) => (release = r));
  let heldCount = 0;
  await page.route('**/*.woff2', async (route) => {
    heldCount++;
    await held;
    await route.continue();
  });
  await page.goto('about:blank');
  await page.goto('/#world-injection', { waitUntil: 'domcontentloaded' });
  const tile = page.locator('#world-injection .level-path a').first();
  await expect(tile).toBeVisible();
  // Wait for the browser's own fragment focus on the world (it comes with the first frame) before the user moves focus.
  await expect(page.locator('section.world#world-injection')).toBeFocused();
  await tile.focus();
  await expect(tile).toBeFocused();
  expect(heldCount).toBeGreaterThan(0);
  const loaded = page.waitForEvent('load');
  release();
  await loaded;
  await page.waitForTimeout(200);
  await expect(tile).toBeFocused();
});

test('the six planets sit on one row on desktop', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  const boxes = await page.locator('.planet-link').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().y));
  expect(boxes).toHaveLength(6);
  for (const y of boxes) expect(Math.abs(y - boxes[0]!)).toBeLessThanOrEqual(2);
});

test('hovering a planet grows it smoothly', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  const link = page.getByRole('link', { name: /^World 2: / });
  await link.hover();
  const img = link.locator('.planet-img');
  await expect
    .poll(async () => {
      const t = await img.evaluate((el) => getComputedStyle(el).transform);
      const m = /^matrix\(([^,]+),/.exec(t);
      return m ? Number(m[1]) : 1;
    })
    .toBeGreaterThan(1.1);
  expect(await img.evaluate((el) => getComputedStyle(el).transitionDuration)).toContain('0.26s');
});

test('a world links to its neighbours', async ({ page }) => {
  await page.goto('/#world-injection');
  const world = page.locator('section.world#world-injection');
  await expect(world.locator('a.world-prev')).toHaveAttribute('href', '#world-client-side');
  await expect(world.locator('a.world-next')).toHaveAttribute('href', '#world-server-side');
  await world.locator('a.world-next').click();
  const next = page.locator('section.world#world-server-side');
  await expect(next).toBeVisible();
  await expect(next.getByRole('heading', { level: 2 })).toBeFocused();
  await page.goto('/#world-basics');
  await expect(page.locator('section.world#world-basics')).toBeVisible();
  await expect(page.locator('#world-basics a.world-prev')).toHaveCount(0);
  await page.goto('/#world-method');
  await expect(page.locator('section.world#world-method')).toBeVisible();
  await expect(page.locator('#world-method a.world-next')).toHaveCount(0);
});

test('neighbour buttons slide between worlds instead of zooming', async ({ page }) => {
  await page.goto('/#world-injection');
  const world = page.locator('section.world#world-injection');
  const next = page.locator('section.world#world-server-side');
  await expect(world).toBeVisible();
  await world.locator('a.world-next').click();
  // Straight after the click: the hash has moved, the old world is still on screen leaving, the new one is entering.
  const snap = await page.evaluate(() => {
    const old = document.getElementById('world-injection')!;
    const nw = document.getElementById('world-server-side')!;
    return {
      hash: location.hash,
      oldLeaving: old.classList.contains('is-leaving') && old.classList.contains('to-left'),
      oldShown: getComputedStyle(old).display !== 'none',
      newShown: getComputedStyle(nw).display !== 'none',
      enter: nw.getAttribute('data-enter'),
    };
  });
  expect(snap).toEqual({ hash: '#world-server-side', oldLeaving: true, oldShown: true, newShown: true, enter: 'from-right' });
  await expect(world).not.toHaveClass(/is-leaving/);
  await expect(world).toBeHidden();
  await expect(next.getByRole('heading', { level: 2 })).toBeFocused();
  await next.locator('a.world-prev').click();
  const back = await page.evaluate(() => {
    const old = document.getElementById('world-server-side')!;
    const nw = document.getElementById('world-injection')!;
    return {
      hash: location.hash,
      oldLeaving: old.classList.contains('is-leaving') && old.classList.contains('to-right'),
      oldShown: getComputedStyle(old).display !== 'none',
      newShown: getComputedStyle(nw).display !== 'none',
      enter: nw.getAttribute('data-enter'),
    };
  });
  expect(back).toEqual({ hash: '#world-injection', oldLeaving: true, oldShown: true, newShown: true, enter: 'from-left' });
  await expect(next).toBeHidden();
  // The world we left drops its slide direction, so Back zooms in as usual.
  await expect(next).not.toHaveAttribute('data-enter', /./);
});

test('a fast second click during the slide still lands on the right world', async ({ page }) => {
  await page.goto('/#world-injection');
  await expect(page.locator('section.world#world-injection')).toBeVisible();
  // Both clicks in one task, so the second really lands mid-leave.
  const snap = await page.evaluate(() => {
    (document.querySelector('#world-injection a.world-next') as HTMLElement).click();
    (document.querySelector('#world-server-side a.world-next') as HTMLElement).click();
    const first = document.getElementById('world-injection')!;
    const second = document.getElementById('world-server-side')!;
    return {
      firstLeaving: first.classList.contains('is-leaving'),
      firstInert: first.inert,
      secondLeaving: second.classList.contains('is-leaving') && second.classList.contains('to-left'),
    };
  });
  expect(snap).toEqual({ firstLeaving: false, firstInert: false, secondLeaving: true });
  await expect(page).toHaveURL(/#world-logic$/);
  const logic = page.locator('section.world#world-logic');
  await expect(logic).toBeVisible();
  await expect(logic.getByRole('heading', { level: 2 })).toBeFocused();
  await expect(page.locator('.is-leaving')).toHaveCount(0);
});

test('returning to a world that is still leaving keeps focus and layout', async ({ page }) => {
  await page.goto('/#world-injection');
  const world = page.locator('section.world#world-injection');
  await expect(world).toBeVisible();
  const height = await page.evaluate(async () => {
    (document.querySelector('#world-injection a.world-back') as HTMLElement).click();
    (document.querySelector('.planet-link[data-world="injection"]') as HTMLElement).click();
    // Let hashchange run, still well inside the 360 ms leave.
    await new Promise((r) => setTimeout(r, 50));
    return document.querySelector('.galaxy')!.getBoundingClientRect().height;
  });
  expect(height).toBeGreaterThan(100);
  await expect(page).toHaveURL(/#world-injection$/);
  await expect(world).toBeVisible();
  await expect(world.getByRole('heading', { level: 2 })).toBeFocused();
  await expect(page.locator('.is-leaving')).toHaveCount(0);
});

test('ALL WORLDS zooms the world out over the returning map', async ({ page }) => {
  await page.goto('/#world-injection');
  const world = page.locator('section.world#world-injection');
  await expect(world).toBeVisible();
  await world.getByRole('link', { name: '◀ ALL WORLDS' }).click();
  const snap = await page.evaluate(async () => {
    const old = document.getElementById('world-injection')!;
    const planets = document.querySelector('.planets')!;
    const title = document.querySelector('.title-screen')!;
    await new Promise((r) => setTimeout(r, 100));
    const op = (el: Element) => {
      const cs = getComputedStyle(el);
      const o = Number(cs.opacity);
      return cs.display !== 'none' && o > 0 && o < 1;
    };
    return {
      hash: location.hash,
      planetsFading: op(planets),
      titleFading: op(title),
      leaving: old.classList.contains('is-leaving') && old.classList.contains('to-zoom'),
      anim: getComputedStyle(old).animationName,
    };
  });
  // The map is already on its way in (fading) while the world is still zooming out.
  expect(snap).toEqual({ hash: '#map', planetsFading: true, titleFading: true, leaving: true, anim: 'world-zoom-out' });
  await expect(page.locator('.is-leaving')).toHaveCount(0);
  await expect(page.locator('.planets')).toBeVisible();
});

test('the leaving world is sharp while it holds, then blurs as it dissolves', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/#world-injection');
  const world = page.locator('section.world#world-injection');
  await expect(world).toBeVisible();
  await world.getByRole('link', { name: '◀ ALL WORLDS' }).click();
  // One synchronous evaluate: the fallback timer cannot remove `to-zoom` between the two readings.
  const { early, late, gone } = await page.evaluate(() => {
    const old = document.getElementById('world-injection')!;
    const a = old.getAnimations().find((x) => (x as CSSAnimation).animationName === 'world-zoom-out')!;
    a.pause();
    a.currentTime = 30;
    const early = getComputedStyle(old).filter;
    a.currentTime = 200;
    const late = getComputedStyle(old).filter;
    a.currentTime = 300;
    const gone = getComputedStyle(old).opacity;
    a.play();
    return { early, late, gone };
  });
  expect(early).toBe('blur(0px)');
  // The radius is local (pre-scale): well into the 24px ramp by 200 ms.
  const px = Number(/blur\(([\d.]+)px\)/.exec(late)?.[1]);
  expect(px, late).toBeGreaterThan(6);
  expect(gone).toBe('0'); // the world is invisible by 300 ms
});

test('ALL WORLDS zoom-out lasts 600 ms', async ({ page }) => {
  await page.goto('/#world-injection');
  const world = page.locator('section.world#world-injection');
  await expect(world).toBeVisible();
  await world.getByRole('link', { name: '◀ ALL WORLDS' }).click();
  expect(await world.evaluate((e) => getComputedStyle(e).animationDuration)).toBe('0.6s');
});

for (const [w, h, id, scroll] of [
  [1280, 800, 'world-injection', 0],
  [375, 812, 'world-injection', 0],
  [375, 812, 'world-method', 0],
  [375, 812, 'world-method', 300],
] as const) {
  test(`the zoom-out shrinks toward the centre of the view (${id} at ${w}px, scrolled ${scroll})`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(`/#${id}`);
    await expect(page.locator(`section.world#${id}`)).toBeVisible();
    const r = await page.evaluate(
      async ([id, scroll]) => {
        const old = document.getElementById(id)!;
        await Promise.all(old.getAnimations().map((a) => a.finished)); // the zoom-in is over
        scrollTo({ top: scroll, behavior: 'instant' });
        const b = old.getBoundingClientRect();
        // Where the world should shrink towards, in viewport coordinates.
        const ox = b.left + b.width / 2;
        const oy = b.top + Math.min(Math.max(innerHeight / 2 - b.top, 0), b.height);
        (old.querySelector('a.world-back') as HTMLElement).click();
        await new Promise((r) => setTimeout(r, 300));
        const n = old.getBoundingClientRect();
        const s = n.width / b.width;
        return {
          pos: getComputedStyle(old).position,
          b: JSON.stringify(b),
          n: JSON.stringify(n),
          scrollY,
          s,
          cx: n.left + n.width / 2,
          cy: n.top + n.height / 2,
          // The origin is the fixed point of the scale, so the box centre sits at origin + (centre - origin) * s.
          ex: ox + (b.left + b.width / 2 - ox) * s,
          ey: oy + (b.top + b.height / 2 - oy) * s,
        };
      },
      [id, scroll] as const,
    );
    expect(r.pos).toBe('fixed');
    expect(r.s).toBeLessThan(0.95);
    expect(r.s).toBeGreaterThan(0.25);
    expect(Math.abs(r.cx - r.ex), JSON.stringify(r)).toBeLessThanOrEqual(3);
    expect(Math.abs(r.cy - r.ey), JSON.stringify(r)).toBeLessThanOrEqual(3);
    expect(r.scrollY).toBe(0); // the map is seen from the top
  });
}

test('home and world overlap with no blank gap during the zoom-out', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/#world-injection');
  await expect(page.locator('section.world#world-injection')).toBeVisible();
  const frames = await page.evaluate(
    () =>
      new Promise<{ t: number; world: number; planets: number }[]>((resolve) => {
        const old = document.getElementById('world-injection')!;
        const planets = document.querySelector('.planets')!;
        const shown = (el: Element) => {
          const cs = getComputedStyle(el);
          return cs.display === 'none' ? 0 : Number(cs.opacity);
        };
        const out: { t: number; world: number; planets: number }[] = [];
        const t0 = performance.now();
        (old.querySelector('a.world-back') as HTMLElement).click();
        const tick = () => {
          const t = performance.now() - t0;
          out.push({ t, world: old.classList.contains('is-leaving') ? shown(old) : 0, planets: shown(planets) });
          if (t < 700) requestAnimationFrame(tick);
          else resolve(out);
        };
        requestAnimationFrame(tick);
      }),
  );
  expect(frames.length).toBeGreaterThan(20);
  const gaps = frames.filter((f) => f.world <= 0.05 && f.planets <= 0.05);
  expect(gaps).toEqual([]);
  for (const f of frames.filter((f) => f.t >= 650)) expect(f.planets).toBe(1);
});

for (const [w, h, id] of [
  [1280, 800, 'world-injection'],
  [375, 812, 'world-basics'],
  [375, 812, 'world-method'],
] as const) {
  test(`the footer stays put while ${id} zooms out at ${w}px`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(`/#${id}`);
    await expect(page.locator(`section.world#${id}`)).toBeVisible();
    // Footer top in page coordinates (viewport top + scroll), before the click and ~100 / ~350 / ~580 ms into the zoom.
    const { before, samples, settling } = await page.evaluate(async (id) => {
      const f = document.querySelector('footer')!;
      const main = document.querySelector('main') as HTMLElement;
      const top = () => f.getBoundingClientRect().top + scrollY;
      const before = top();
      const t0 = performance.now();
      (document.querySelector(`#${id} a.world-back`) as HTMLElement).click();
      const at = <T,>(ms: number, fn: () => T) =>
        new Promise<T>((r) => setTimeout(() => r(fn()), Math.max(0, ms - (performance.now() - t0))));
      const a = await at(100, top);
      const b = await at(350, top);
      const c = await at(580, top);
      // The settle starts some time after the click: wait for it instead of sampling one instant.
      const t1 = performance.now();
      while (!main.classList.contains('is-settling') && performance.now() - t1 < 3000) await new Promise((r) => setTimeout(r, 5));
      const settling = { cls: main.classList.contains('is-settling'), mh: main.style.minHeight };
      return { before, samples: [a, b, c], settling };
    }, id);
    // Between ~100 and ~580 ms the footer never moves. At the click itself it may move once, and only down, when the
    // home page is taller than the world (the title screen and planets on a phone); on desktop it stays exactly put.
    for (const y of samples) expect(Math.abs(y - samples[0])).toBeLessThanOrEqual(2);
    expect(samples[0]).toBeGreaterThanOrEqual(before - 2);
    if (w >= 900) expect(Math.abs(samples[0] - before)).toBeLessThanOrEqual(2);
    // Right after the zoom the page settles to the map's height...
    expect(settling.cls).toBe(true);
    expect(settling.mh).not.toBe('');
    await expect(page.locator('.planets')).toBeVisible();
    // ...and then the hold is gone.
    await expect.poll(() => page.evaluate(() => (document.querySelector('main') as HTMLElement).style.minHeight)).toBe('');
    await expect(page.locator('main')).not.toHaveClass(/is-settling/);
    // The single phone move at the click goes straight to the footer's final spot.
    const settled = await page.evaluate(() => document.querySelector('footer')!.getBoundingClientRect().top + scrollY);
    if (w < 900) expect(Math.abs(samples[0] - settled)).toBeLessThanOrEqual(2);
  });
}

test('a new slide keeps its height hold when a settle is still running', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/#world-injection');
  await expect(page.locator('section.world#world-injection')).toBeVisible();
  const { during, after } = await page.evaluate(async () => {
    const main = document.querySelector('main') as HTMLElement;
    const next = () => document.querySelector('.world:target a.world-next') as HTMLElement;
    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
    next().click();
    // Wait until the first leave has finished and its settle is running, however long that takes.
    while (!main.classList.contains('is-settling')) await sleep(5);
    next().click();
    await sleep(150);
    const during = main.style.minHeight; // second slide still leaving
    // Past the first settle's 400 ms timer: a stale timer would have wiped the new hold by now.
    await sleep(300);
    return { during, after: main.style.minHeight };
  });
  expect(during).not.toBe('');
  expect(after).not.toBe('');
});

test('returning to a world mid-zoom-out leaves no height hold behind', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/#world-injection');
  await expect(page.locator('section.world#world-injection')).toBeVisible();
  const read = () =>
    page.evaluate(() => {
      const m = document.querySelector('main') as HTMLElement;
      return { mh: m.style.minHeight, settling: m.classList.contains('is-settling') };
    });
  await page.evaluate(async () => {
    (document.querySelector('#world-injection a.world-back') as HTMLElement).click();
    await new Promise((r) => setTimeout(r, 150));
    location.hash = '#world-injection';
  });
  expect(await read()).toEqual({ mh: '', settling: false });
  await page.waitForTimeout(1000);
  expect(await read()).toEqual({ mh: '', settling: false });
  await expect(page.locator('section.world#world-injection')).toBeVisible();
});

test('the map appears after the zoom-out instead of jumping, with focus on the planet', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/#world-injection');
  await expect(page.locator('section.world#world-injection')).toBeVisible();
  await page.evaluate(() => (document.querySelector('#world-injection a.world-back') as HTMLElement).click());
  await page.waitForTimeout(200);
  // The map is already showing (fading in) while the world zooms out.
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('.planets')!).display)).not.toBe('none');
  await expect.poll(() => page.locator('.is-leaving').count()).toBe(0);
  // The first reading comes only once the map has stopped moving by design: main's height settle is over
  // and the planets' own scale-in (on .planets or on the title screen that holds them) has finished.
  await expect(page.locator('main.is-settling')).toHaveCount(0);
  await page.evaluate(async () => {
    const planets = document.querySelector('.planets')!;
    await Promise.all(
      document
        .getAnimations()
        .filter((a) => {
          const t = (a.effect as KeyframeEffect | null)?.target;
          return t && t.contains(planets) && a.effect!.getComputedTiming().iterations !== Infinity;
        })
        .map((a) => a.finished),
    );
  });
  const top = () => page.evaluate(() => document.querySelector('.planets')!.getBoundingClientRect().top);
  const first = await top();
  await page.waitForTimeout(300);
  expect(Math.abs((await top()) - first)).toBeLessThanOrEqual(2);
  await expect(page.locator('.planets')).toBeVisible();
  await expect(page.getByRole('link', { name: /^World 3: Injection/ })).toBeFocused();
});

test('a zoom-out does not pull focus back from where the user moved it mid-leave', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/#world-injection');
  await expect(page.locator('section.world#world-injection')).toBeVisible();
  await page.evaluate(() => (document.querySelector('#world-injection a.world-back') as HTMLElement).click());
  await page.waitForTimeout(200);
  await expect(page.locator('.is-leaving')).toHaveCount(1); // still zooming out
  await page.locator('a.brand').focus();
  await expect.poll(() => page.locator('.is-leaving').count()).toBe(0);
  await expect(page.locator('a.brand')).toBeFocused();
  await page.waitForTimeout(200); // and it stays there once the settle ends
  await expect(page.locator('a.brand')).toBeFocused();
});

test('the continue button starts at level 1 and moves on once it is cleared', async ({ page }) => {
  await page.goto('/');
  const cont = page.getByTestId('continue');
  await expect(cont).toHaveText('▶ START');
  await expect(cont).toHaveAttribute('href', '/rooms/basics/');

  const basics = roomFiles.find((f) => f.endsWith('-basics.mdx'))!;
  await seed(page, { progress: { basics: questionIds(basics) }, best: { basics: 3 } });
  await page.reload();
  await expect(cont).toHaveText('▶ CONTINUE: LEVEL 2');
  await expect(cont).toHaveAttribute('href', '/rooms/open-redirect/');
  await page.goto('/#world-basics');
  const tile = page.locator('a.level-tile[href="/rooms/basics/"]');
  await tile.scrollIntoViewIfNeeded();
  await expect(tile.locator('[data-stars="3"]')).toHaveCount(1);

  await page.goto(worldHash('open-redirect'));
  const next = page.locator('a.level-tile[href="/rooms/open-redirect/"]');
  await next.scrollIntoViewIfNeeded();
  await expect(next.locator('[data-next]')).toHaveCount(1);
  await next.focus();
  await expect(next).toHaveCSS('outline-offset', '2px');
});

test('the continue button says PLAY AGAIN when every level is cleared', async ({ page }) => {
  const all = Object.fromEntries(
    roomFiles.map((f) => [slugOf(f), questionIds(f)]),
  );
  await seed(page, { progress: all, best: Object.fromEntries(roomFiles.map((f) => [slugOf(f), 3])) });
  await page.reload();
  const cont = page.getByTestId('continue');
  await expect(cont).toHaveText('▶ PLAY AGAIN');
  await expect(cont).toHaveAttribute('href', '/rooms/basics/');
  await expect(page.getByTestId('hud')).toContainText('19/19 cleared');
  await page.goto('/#world-basics');
  const tile = page.locator('a.level-tile[href="/rooms/basics/"]');
  await tile.scrollIntoViewIfNeeded();
  await expect(tile.locator('[data-stars="3"]')).toHaveCount(1);
});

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
  await expect(page.locator('.boss-note')).toHaveText(`${runSizeOf('xss')} questions · 3 hearts · +100 XP each`);
});

test('every page names its song', async ({ page }) => {
  const song = page.locator('body');
  await page.goto('/');
  await expect(song).toHaveAttribute('data-song', 'title');
  await page.goto('/#world-injection');
  await expect(song).toHaveAttribute('data-song', 'injection');
  await page.getByRole('link', { name: '◀ ALL WORLDS' }).click();
  await expect(song).toHaveAttribute('data-song', 'title');
  await page.getByRole('link', { name: /^World 3: Injection/ }).click();
  await expect(song).toHaveAttribute('data-song', 'injection');
  await page.goBack();
  await expect(song).toHaveAttribute('data-song', 'title');
  await page.goForward();
  await expect(song).toHaveAttribute('data-song', 'injection');
  await page.locator('#world-injection a.world-next').click();
  await expect(song).toHaveAttribute('data-song', 'server-side');
  await page.goto('/#world-nope');
  await expect(song).toHaveAttribute('data-song', 'title');
  await page.goto('/#world-injection');
  await page.goBack();
  await expect(song).toHaveAttribute('data-song', 'title');
  await page.goto('/rooms/xss/');
  await expect(song).toHaveAttribute('data-song', 'injection');
  await page.goto('/rooms/xss/quiz/');
  await expect(song).toHaveAttribute('data-song', 'boss-injection');
  await expect(page.locator('body[data-music]')).toHaveCount(0);
});

test('a page restored from the back/forward cache re-reads the music and sound choices', async ({ page }) => {
  await page.goto('/');
  const music = page.locator('.music-toggle');
  const sound = page.locator('.sound-toggle');
  const restore = () => page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
  await page.evaluate(() => localStorage.setItem('bq-music', 'on'));
  await restore();
  await expect(music).toHaveAttribute('aria-pressed', 'true');
  await page.evaluate(() => localStorage.setItem('bq-music', 'off'));
  await restore();
  await expect(music).toHaveAttribute('aria-pressed', 'false');
  await page.evaluate(() => localStorage.setItem('bq-sound', 'off'));
  await restore();
  await expect(sound).toHaveAttribute('aria-pressed', 'false');
});

test('a world opened by its link names its song before the music starts', async ({ page }) => {
  await page.addInitScript(() => {
    document.addEventListener('readystatechange', () => {
      if (document.readyState === 'interactive') (window as any).__songAtParse = document.body.dataset.song;
    });
  });
  await page.goto('/#world-injection');
  expect(await page.evaluate(() => (window as any).__songAtParse)).toBe('injection');
});

test('a clean boss fight clears the level with three stars', async ({ page }) => {
  await seed(page, {});
  await page.goto('/rooms/xss/quiz/');
  const n = runSizeOf('xss');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Boss: Cross-Site Scripting (XSS)');
  await expect(page.getByTestId('boss')).toContainText(`Q 1/${n}`);
  await expect(page.locator('.option').first()).not.toBeFocused(); // no focus steal on load
  await expect(page.getByTestId('boss')).toContainText('3 hearts left');
  const first = await currentQuestion(page);
  await pick(page, 'xss', true);
  await expect(page.getByTestId('boss').locator('[aria-live="polite"]')).toHaveText(
    new RegExp(`^Correct\\. You slashed the .+\\. ${n - 1} HP left\\.$`),
  );
  // Wait out the slash so playRun starts on question 2, not on the answered one.
  await expect(page.locator('.dialog-box')).not.toHaveAttribute('data-question', first);
  await playRun(page, 'xss');
  const end = endScreen(page);
  await expect(end).toContainText('LEVEL CLEAR!');
  await expect(end).toContainText('3 of 3 stars');
  await expect(end).toContainText(`+${n * 100} XP this run`);
  await expect(end.getByRole('link', { name: '▶ NEXT: LEVEL 8' })).toHaveAttribute('href', '/rooms/template-injection/');
  await expect(page.getByTestId('hud')).toContainText(`XP ${String(n * 100).padStart(5, '0')}`);
  await expect(page.locator('.level-strip [data-stars="3"]')).toHaveCount(1);
  await page.goto(worldHash('xss'));
  const tile = page.locator('a.level-tile[href="/rooms/xss/"]');
  await tile.scrollIntoViewIfNeeded();
  await expect(tile.locator('[data-stars="3"]')).toHaveCount(1);
});

test('wrong answers cost hearts and lower the stars', async ({ page }) => {
  await seed(page, {});
  await page.goto('/rooms/open-redirect/quiz/');
  await currentQuestion(page);
  await pick(page, 'open-redirect', false);
  const boss = page.getByTestId('boss');
  await expect(boss).toContainText('2 hearts left');
  await expect(page.getByTestId('explain')).toBeVisible();
  await expect(boss.locator('.option.is-right')).toHaveCount(1);
  await expect(boss.getByRole('button', { name: '▶ NEXT' })).toBeFocused();
  await boss.getByRole('button', { name: '▶ NEXT' }).click();
  await missQuestion(page, 'open-redirect');
  await playRun(page, 'open-redirect');
  await expect(endScreen(page)).toContainText('1 of 3 stars');
  expect(await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!), BEST_KEY)).toEqual({ 'open-redirect': 1 });
});

test('a lost heart jolts the hero bar once, then the bar rests one part lower', async ({ page }) => {
  await seed(page, {});
  await page.goto('/rooms/xss/quiz/');
  await currentQuestion(page);
  await pick(page, 'xss', false);
  await expect(page.locator('.hero-hp.is-losing')).toHaveCount(1);
  await expect(page.locator('.hero-hp.is-losing')).toHaveCount(0);
  await expect(page.locator('.hero-hp')).toHaveAttribute('data-hp', '2');
});

test.describe('the battle screen layout', () => {
  test('cards live inside the arena and the dialog strip inside the screen', async ({ page }) => {
    await page.goto('/rooms/xss/quiz/');
    await currentQuestion(page);
    await expect(page.locator('.arena .boss-card')).toHaveCount(1);
    await expect(page.locator('.arena .hero-card')).toHaveCount(1);
    await expect(page.locator('.screen .boss-says')).toHaveCount(1);
    await expect(page.locator('.dialog-box .boss-says')).toHaveCount(0);
    await expect(page.locator('.battle-hud, .boss-hearts, .heart')).toHaveCount(0);
    await expect(page.locator('.hero-card')).toContainText('HUNTER');
    await expect(page.locator('.hero-card')).toContainText('Q 1/5');
  });
  test('the boss bar drops after a right answer and turns low at 1', async ({ page }) => {
    await seed(page, {});
    await page.goto('/rooms/xss/quiz/');
    await currentQuestion(page);
    const n = runSizeOf('xss');
    await expect(page.locator('.boss-hp')).toHaveAttribute('data-tone', 'good');
    for (let i = 1; i < n; i++) {
      const prompt = await currentPrompt(page);
      await pick(page, 'xss', true);
      await expect.poll(() => currentPrompt(page)).not.toBe(prompt);
      await expect(page.locator('.boss-hp')).toHaveAttribute('data-hp', String(n - i));
      if (n - i === 2) await expect(page.locator('.boss-hp')).toHaveAttribute('data-tone', 'warn');
    }
    await expect(page.locator('.boss-hp')).toHaveAttribute('data-tone', 'low');
    expect(await page.locator('.boss-hp .hp-fill').evaluate((el) => (el as HTMLElement).style.width)).toBe(`${(1 / n) * 100}%`);
  });
  test('the hero bar drops after a wrong answer', async ({ page }) => {
    await page.goto('/rooms/xss/quiz/');
    await currentQuestion(page);
    await expect(page.locator('.hero-hp')).toHaveAttribute('data-hp', '3');
    await pick(page, 'xss', false);
    await expect(page.locator('.hero-hp')).toHaveAttribute('data-hp', '2');
  });
  test('the strip holds the full prompt in the first frame and types the rest', async ({ page }) => {
    await page.goto('/rooms/xss/quiz/');
    const id = await currentQuestion(page);
    const len = bankQuestion('xss', id).prompt.trim().length;
    expect(await currentPrompt(page)).toBe(bankQuestion('xss', id).prompt.trim());
    await page.waitForTimeout(200);
    const mid = await page.evaluate(() => (document.querySelector('.boss-says .untyped')?.textContent ?? '').length);
    expect(mid).toBeGreaterThan(0); // still typing 200 ms in
    await page.locator('.option').first().focus();
    await page.keyboard.press('x'); // any key inside the battle
    await expect(page.locator('.boss-says .untyped')).toHaveCount(0);
    expect((await currentPrompt(page)).length).toBe(len);
  });
  test('a pointer press on the screen shows the whole text', async ({ page }) => {
    await page.goto('/rooms/xss/quiz/');
    await currentQuestion(page);
    await page.locator('.screen').dispatchEvent('pointerdown');
    await expect(page.locator('.boss-says .untyped')).toHaveCount(0);
  });
  for (const [w, h] of [
    [1280, 800],
    [375, 812],
  ] as const) {
    test(`the strip keeps its height between questions at ${w} px`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await page.goto('/rooms/xss/quiz/');
      await currentQuestion(page);
      const height = async () => (await page.locator('.boss-says').boundingBox())!.height;
      const em = await page.locator('.boss-says').evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
      const reserved = (w > 600 ? 7.6 : 9.4) * em;
      const first = await height();
      expect(first).toBeGreaterThanOrEqual(reserved - 1);
      // The reserve is a few lines, not the longest prompt: it must not be much taller than that.
      if (w > 600) expect(first).toBeLessThanOrEqual(reserved + 4);
      // Every xss prompt (94 to 150 characters) fits the reserved lines, so with no taunt the height never moves.
      // On question 1 the inline taunt adds up to 32 characters: at 1280 that still fits, on a phone it may take a line.
      const heights: number[] = w > 600 ? [first] : [];
      for (let i = 0; i < 3; i++) {
        const prompt = await currentPrompt(page);
        await pick(page, 'xss', true);
        await expect.poll(() => currentPrompt(page)).not.toBe(prompt);
        heights.push(await height());
      }
      expect(new Set(heights.map((x) => Math.round(x))).size).toBe(1);
      expect(heights[heights.length - 1]).toBeLessThanOrEqual(reserved + 4);
    });
  }
  test('the page does not shift while the opening line types (CLS stays under 0.02)', async ({ page }) => {
    await page.setViewportSize({ width: 412, height: 823 });
    await page.addInitScript(() => {
      const w = window as unknown as { __cls: number };
      w.__cls = 0;
      new PerformanceObserver((list) => {
        // @ts-expect-error LayoutShift is not in the DOM typings
        for (const e of list.getEntries()) if (!e.hadRecentInput) w.__cls += e.value;
      }).observe({ type: 'layout-shift', buffered: true });
    });
    await page.goto('/rooms/xss/quiz/');
    await currentQuestion(page);
    await page.waitForTimeout(3500); // the opening line wraps onto new lines while it types
    expect(await page.evaluate(() => (window as unknown as { __cls: number }).__cls)).toBeLessThan(0.02);
  });
  test('on a phone the first answer is above the fold on load', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/rooms/xss/quiz/');
    await currentQuestion(page);
    const box = (await page.locator('.option[data-slot="0"]').boundingBox())!;
    // The answer's top, not its bottom: option text wraps to 1-3 lines depending on the question.
    expect(box.y + 30).toBeLessThan(812); // at least one line of option A is visible
  });
  test('the taunt reads inline: NAME: taunt prompt', async ({ page }) => {
    await page.goto('/rooms/xss/quiz/');
    await currentQuestion(page);
    expect(await page.locator('.taunt').evaluate((el) => getComputedStyle(el).display)).toBe('inline');
    // With motion on the opening line started in the intro, so until the first act it always keeps its lead-in.
    await expect(page.locator('.boss-says')).toContainText(/^VENOM COBRA appears! VENOM COBRA rears up to strike! \S/);
  });
  test('a Swap restarts the typing on the new question', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('bq-items-v1', JSON.stringify({ fifty: 0, swap: 1, heal: 0 })));
    await page.goto('/rooms/xss/quiz/');
    await currentQuestion(page);
    await page.locator('[data-item="swap"]').click();
    await expect(page.locator('.boss-says .untyped')).not.toHaveCount(0);
  });
  test('Heal flashes the hero bar once and refills it', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('bq-items-v1', JSON.stringify({ fifty: 0, swap: 0, heal: 1 })));
    await page.goto('/rooms/xss/quiz/');
    await currentQuestion(page);
    await pick(page, 'xss', false);
    await expect(page.locator('.hero-hp')).toHaveAttribute('data-hp', '2');
    await page.getByRole('button', { name: '▶ NEXT' }).click();
    await page.locator('[data-item="heal"]').click();
    await expect(page.locator('.hero-hp')).toHaveAttribute('data-hp', '3');
    await expect(page.locator('.hero-hp.is-healing')).toHaveCount(1);
    await expect(page.locator('.hero-hp.is-healing')).toHaveCount(0);
  });
  test('screen readers hear the run XP in the summary, not only in the hidden card', async ({ page }) => {
    await page.goto('/rooms/xss/quiz/');
    await currentQuestion(page);
    const summary = page.locator('.battle > p.sr-only:not([aria-live])');
    await expect(summary).toContainText('0 XP this run');
    await pick(page, 'xss', true);
    await expect(summary).toContainText('100 XP this run');
  });
  // Runs axe on the page (injected beforehand) and returns the violations as "id: selectors" lines.
  const axeRun = (page: Page, exclude: string[][]) =>
    page.evaluate(async (ex) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const r = await (window as any).axe.run(document, ex.length ? { exclude: ex } : {});
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return r.violations.map((v: any) => `${v.id}: ${v.nodes.map((n: any) => n.target.join(' ')).join(' | ')}`);
    }, exclude);
  // Let the finite animations (the dialog's pop-in, the ribbon) finish first: axe reads colours, and a frame caught mid-animation is not real.
  const settleAnimations = (page: Page) =>
    page.evaluate(() =>
      Promise.all(
        document
          .getAnimations()
          .filter((an) => an.effect?.getComputedTiming().iterations !== Infinity)
          .map((an) => an.finished.catch(() => undefined)),
      ),
    );
  test('axe finds no violations while typing, after typing, and with the end dialog open', async ({ page }) => {
    await page.goto('/rooms/sqli/quiz/');
    // Injected from node_modules (no network). The opening line types for several seconds, so typing is still running when axe starts.
    await page.addScriptTag({ path: axePath });
    await currentQuestion(page);
    // Mid-typing: the not-yet-typed text is transparent on purpose, so it is left out of the contrast check only.
    expect(await page.locator('.boss-says .untyped').count()).toBeGreaterThan(0);
    expect(await axeRun(page, [['.untyped']])).toEqual([]);
    await page.locator('.option').first().focus();
    await page.keyboard.press('x');
    await expect(page.locator('.boss-says .untyped')).toHaveCount(0);
    expect(await axeRun(page, [])).toEqual([]);
    for (let i = 0; i < 3; i++) await missQuestion(page, 'sqli');
    await expect(endScreen(page)).toContainText('GAME OVER');
    await settleAnimations(page);
    expect(await axeRun(page, [])).toEqual([]);
  });
  test('axe finds no violations at LEVEL CLEAR', async ({ page }) => {
    await page.goto('/rooms/sqli/quiz/');
    await page.addScriptTag({ path: axePath });
    await playRun(page, 'sqli');
    await expect(endScreen(page)).toContainText('LEVEL CLEAR');
    await settleAnimations(page);
    expect(await axeRun(page, [])).toEqual([]);
  });
  test('a click on option A works in the first frame', async ({ page }) => {
    await page.goto('/rooms/xss/quiz/');
    const opt = page.locator('.option[data-slot="0"]');
    await expect(opt).toBeVisible();
    await opt.click();
    await expect(page.locator('.option.is-right, .option.is-wrong')).not.toHaveCount(0);
  });
  test('a key press that picks also finishes the typing', async ({ page }) => {
    await page.goto('/rooms/xss/quiz/');
    await expect(page.locator('.option')).toHaveCount(4);
    await page.locator('.option').first().focus();
    await page.keyboard.press('c');
    await expect(page.locator('.option[data-slot="2"].is-right, .option[data-slot="2"].is-wrong')).toHaveCount(1);
    await expect(page.locator('.boss-says .untyped')).toHaveCount(0);
  });
  test('the end states read in the strip', async ({ page }) => {
    await seed(page, {});
    await page.goto('/rooms/xss/quiz/');
    await currentQuestion(page);
    await playRun(page, 'xss');
    await expect(endScreen(page)).toContainText('LEVEL CLEAR!');
    await expect(page.locator('.screen .boss-says')).toContainText(/fell!$/);
    await page.goto('/rooms/sqli/quiz/');
    await currentQuestion(page);
    for (let i = 0; i < 3; i++) await missQuestion(page, 'sqli');
    await expect(page.locator('.screen .boss-says')).toContainText('You were defeated…');
  });
});

test('three misses end the run, and a retake starts a fresh one', async ({ page }) => {
  await seed(page, {});
  await page.goto('/rooms/sqli/quiz/');
  await currentQuestion(page);
  for (let i = 0; i < 3; i++) await missQuestion(page, 'sqli');
  const end = endScreen(page);
  await expect(end).toContainText('GAME OVER');
  // The options, the right answer and its explanation stay on the page behind the dialog; the strip now reads "You were defeated…".
  const box = page.locator('[data-testid="boss"] .dialog-box[data-question]');
  await expect(box).toHaveCount(1);
  await expect(page.getByTestId('explain')).toBeVisible();
  await expect(page.locator('.fighter--hero.is-defeated')).toHaveCount(1);
  expect(await page.getByRole('button', { name: '▶ NEXT' }).count()).toBe(0);
  // The pop-up covers that line, so it repeats the answer.
  const lostId = (await box.getAttribute('data-question'))!;
  await expect(end.getByText('The answer was:')).toBeVisible();
  await expect(end.locator('.run-answer code')).toHaveText(rightText(bankQuestion('sqli', lostId)));
  await expect(end).toContainText(`You answered 0 of ${runSizeOf('sqli')}`);
  await expect(end.getByRole('link', { name: '◀ BACK TO CHAPTER' })).toHaveAttribute('href', '/rooms/sqli/');
  await end.getByRole('button', { name: '↻ RETAKE' }).click();
  await expect(end).toHaveCount(0);
  await expect(page.getByTestId('boss')).toContainText('3 hearts left');
  await expect(page.getByTestId('boss')).toContainText(`Q 1/${runSizeOf('sqli')}`);
  await expect(page.locator('.option').first()).toBeFocused();
});

test('the result pops up as a dialog that takes focus, and Esc leaves the results on the page', async ({ page }) => {
  await seed(page, {});
  await page.goto('/rooms/xss/quiz/');
  await playRun(page, 'xss');
  const dialog = page.getByTestId('run-dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveJSProperty('open', true);
  expect(await dialog.evaluate((d) => d.matches(':modal'))).toBe(true);
  await expect(page.getByRole('dialog', { name: 'LEVEL CLEAR!' })).toBeVisible();
  await expect(dialog.getByRole('link', { name: '▶ NEXT: LEVEL 8' })).toBeFocused();
  // The gold sparkle plays once (1.4 s) and then removes itself.
  await expect(dialog.locator('.run-sparkle')).toHaveCount(1);
  await expect(dialog.locator('.run-sparkle')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  const strip = page.getByTestId('run-results');
  await expect(strip).toContainText('LEVEL CLEAR!');
  await expect(strip.getByRole('link', { name: '▶ NEXT: LEVEL 8' })).toBeFocused();
  await strip.getByRole('button', { name: '↻ RETAKE' }).click();
  await expect(page.getByTestId('boss')).toContainText('3 hearts left');
});

test('game over pops up with RETAKE focused', async ({ page }) => {
  await seed(page, {});
  await page.goto('/rooms/sqli/quiz/');
  await currentQuestion(page);
  for (let i = 0; i < 3; i++) await missQuestion(page, 'sqli');
  await expect(page.getByRole('dialog', { name: 'GAME OVER' })).toBeVisible();
  await expect(page.getByTestId('run-dialog').getByRole('button', { name: '↻ RETAKE' })).toBeFocused();
});

test('a missed question cannot be answered again from DevTools', async ({ page }) => {
  await seed(page, {});
  await page.goto('/rooms/xss/quiz/');
  const id = await currentQuestion(page);
  const boss = page.getByTestId('boss');
  await pick(page, 'xss', false);
  await expect(page.getByTestId('explain')).toBeVisible();
  await expect(boss).toContainText('2 hearts left');
  await expect(boss.getByRole('button', { name: '▶ NEXT' })).toBeFocused();
  // Tamper: click the right option anyway, and another wrong one, as someone could from F12.
  await page.evaluate(() => document.querySelectorAll('[data-testid="boss"] .option').forEach((el) => el.removeAttribute('aria-disabled')));
  await pick(page, 'xss', true);
  await pick(page, 'xss', false);
  await expect(boss).toContainText('2 hearts left');
  await expect(boss.locator('.hero-card')).toContainText('+0 XP');
  await expect(boss.locator('p.sr-only:not([aria-live])')).toContainText('0 XP this run');
  await expect(boss.locator('.boss-hp')).toHaveAttribute('data-hp', String(runSizeOf('xss')));
  await expect(page.getByTestId('hud')).toContainText('XP 00000');
  expect(await page.evaluate((k) => localStorage.getItem(k), STORAGE_KEY)).toBeNull();
  await boss.getByRole('button', { name: '▶ NEXT' }).click();
  await expect(page.locator('.dialog-box')).not.toHaveAttribute('data-question', id);
  await expect(page.locator('.option').first()).toBeFocused();
});

test('the top bar counts XP and cleared levels', async ({ page }) => {
  await seed(page, {});
  await page.goto('/rooms/open-redirect/quiz/');
  const hud = page.getByTestId('hud');
  await expect(hud).toContainText('XP 00000');
  await expect(hud).toContainText('0/19 cleared');
  await currentQuestion(page);
  await pick(page, 'open-redirect', true);
  await expect(page.locator('.boss-ribbon')).toHaveText('CORRECT! +100 XP');
  await expect(hud).toContainText('XP 00100');
  const xpItem = hud.locator('.hud-item').first();
  await expect(xpItem.locator('.sr-only')).toHaveText('100 XP');
  await expect(xpItem.locator('[aria-hidden="true"]')).toHaveText('XP 00100');
});

test('map tiles rise in and lift on hover', async ({ page }) => {
  await page.goto('/#world-basics');
  const tile = page.locator('section.world#world-basics a.level-tile').first();
  expect(await tile.evaluate((el) => getComputedStyle(el).animationName)).toBe('rise');
  await tile.hover();
  await expect
    .poll(() => tile.evaluate((el) => getComputedStyle(el).transform))
    .toBe('matrix(1, 0, 0, 1, -3, -3)');
});

test('day stars are glowing gold with a dark edge', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await seed(page, { best: { basics: 3 } });
  await page.goto('/#world-basics');
  await page.reload();
  // The tile's stars hydrate when visible (client:visible), so bring the tile into view first.
  await page.locator('a.level-tile[href="/rooms/basics/"]').scrollIntoViewIfNeeded();
  const star = page.locator('a.level-tile[href="/rooms/basics/"] .star-on').first();
  await expect(star).toHaveCSS('color', 'rgb(255, 201, 60)');
  expect(await star.evaluate((el) => getComputedStyle(el).textShadow)).toContain('rgb(122, 90, 0)');
});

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
  await seed(page, {});
  await page.goto('/rooms/reports/quiz/');
  await playRun(page, 'reports');
  const end = endScreen(page);
  await expect(end.getByRole('link', { name: '▶ BACK TO MAP' })).toHaveAttribute('href', '/');
  await expect(end.getByRole('link', { name: '◀ MAP' })).toHaveCount(0);
});

test('every chapter room sends you to its boss and holds no questions', async ({ page }) => {
  for (let i = 0; i < roomFiles.length; i++) {
    await page.goto(roomPaths[i]);
    await expect(page.locator('form.question')).toHaveCount(0);
    await expect(page.getByTestId('boss')).toHaveCount(0);
    await expect(page.locator('a.boss-cta')).toHaveAttribute('href', quizPaths[i]);
  }
});

test('every quiz room starts a boss fight and has a way back', async ({ page }) => {
  for (let i = 0; i < roomFiles.length; i++) {
    await page.goto(quizPaths[i]);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Boss: ${roomTitles[i]}`);
    await expect(page.getByTestId('boss')).toContainText(`Q 1/${runSizeOf(slugOf(roomFiles[i]))}`);
    await expect(page.locator('a.quiz-back')).toHaveAttribute('href', roomPaths[i]);
  }
});

test('saves from before question banks still show three stars', async ({ page }) => {
  // The open-redirect ids as they were before banks; written before the site's first load, so migration runs.
  const before = ['location-header', 'redirect-status', 'dot-trick', 'interstitial'];
  await page.addInitScript(
    ([pk, ids]) => {
      if (sessionStorage.getItem('seeded')) return;
      sessionStorage.setItem('seeded', '1');
      localStorage.clear();
      localStorage.setItem(pk, JSON.stringify({ 'open-redirect': ids }));
    },
    [STORAGE_KEY, before] as const,
  );
  await page.goto(worldHash('open-redirect'));
  const tile = page.locator('a.level-tile[href="/rooms/open-redirect/"]');
  await tile.scrollIntoViewIfNeeded();
  await expect(tile.locator('[data-stars="3"]')).toHaveCount(1);
  await expect(page.getByTestId('hud')).toContainText('1/19 cleared');
  await expect(page.getByTestId('hud')).toContainText('XP 00400');
});

test('the footer stays at the bottom of a short page', async ({ page }) => {
  // Tall enough that the page is genuinely shorter than the window, so the footer has room to sink.
  await page.setViewportSize({ width: 1280, height: 2200 });
  await page.goto('/rooms/basics/quiz/');
  await expect(page.locator('.option')).toHaveCount(4);
  expect(await page.evaluate(() => document.body.scrollHeight <= innerHeight)).toBe(true);
  const box = (await page.locator('.site-footer').boundingBox())!;
  expect(Math.round(box.y + box.height)).toBe(2200);
});

/** Records whether the page arrived covered by a pixel wipe (read before the uncover finishes). */
async function watchWipe(page: Page) {
  await page.addInitScript(() => {
    addEventListener('DOMContentLoaded', () => {
      (window as unknown as { __wipe: string | null }).__wipe = document.documentElement.dataset.wipe ?? null;
    });
  });
}
const arrivedWith = (page: Page) => page.evaluate(() => (window as unknown as { __wipe: string | null }).__wipe);

test.describe('pixel transition', () => {
  test('a map tile covers the screen in pixels, then the chapter uncovers', async ({ page }) => {
    await watchWipe(page);
    await page.goto(worldHash('xss'));
    await page.locator('a.level-tile[href="/rooms/xss/"]').click();
    await page.waitForURL('**/rooms/xss/');
    expect(['dissolve', 'stairs', 'diamond']).toContain(await arrivedWith(page));
    await expect.poll(() => page.evaluate(() => document.documentElement.dataset.wipe ?? null), { timeout: 1500 }).toBeNull();
    expect(await page.evaluate(() => sessionStorage.getItem('bq-wipe'))).toBeNull();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Cross-Site Scripting (XSS)');
  });

  test('a double-click still covers the screen', async ({ page }) => {
    await watchWipe(page);
    await page.goto(worldHash('xss'));
    const second = await page.locator('a.level-tile[href="/rooms/xss/"]').evaluate((a) => {
      a.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }));
      const e = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 });
      a.dispatchEvent(e);
      return e.defaultPrevented;
    });
    expect(second).toBe(true);
    await page.waitForURL('**/rooms/xss/');
    expect(['dissolve', 'stairs', 'diamond']).toContain(await arrivedWith(page));
  });

  test('the BUG QUEST wordmark wipes back to the map', async ({ page }) => {
    await watchWipe(page);
    await page.goto('/rooms/xss/');
    await page.locator('.brand').click();
    await page.waitForURL((u) => u.pathname === '/');
    expect(['dissolve', 'stairs', 'diamond']).toContain(await arrivedWith(page));
  });

  test('the skip link keeps an open world open', async ({ page }) => {
    await page.goto('/#world-injection');
    const world = page.locator('section.world#world-injection');
    await expect(world).toBeVisible();
    // Opening a world moves focus to its heading, so Tab would not land on the skip link; focus it as a keyboard user shift-tabbing to it would.
    await page.locator('a.skip').focus();
    await page.keyboard.press('Enter');
    await expect(world).toBeVisible();
    expect(new URL(page.url()).hash).toBe('#world-injection');
    await expect(page.locator('#main')).toBeFocused();
  });

  test('same-page map links do not start a wipe', async ({ page }) => {
    await page.goto('/');
    for (const sel of ['.brand', '.planet-link']) {
      const prevented = await page.locator(sel).first().evaluate((a) => {
        // Registered after the wipe's own listener: note whether the wipe prevented it, then stop the real navigation so the check can't race it.
        let wipeStopped = false;
        document.addEventListener(
          'click',
          (ev) => {
            wipeStopped = ev.defaultPrevented;
            ev.preventDefault();
          },
          { once: true },
        );
        a.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }));
        return wipeStopped;
      });
      expect(prevented, sel).toBe(false);
    }
  });

  test('a quiz link has no pixel transition', async ({ page }) => {
    await watchWipe(page);
    await page.goto('/rooms/xss/');
    await page.locator('a.boss-cta').click();
    await page.waitForURL('**/rooms/xss/quiz/');
    expect(await arrivedWith(page)).toBeNull();
  });

  test('clearing a boss and pressing NEXT covers the screen, dialog included', async ({ page }) => {
    await watchWipe(page);
    await seed(page, {});
    await page.goto('/rooms/xss/quiz/');
    await playRun(page, 'xss');
    const dialog = page.getByTestId('run-dialog');
    await dialog.getByRole('link', { name: '▶ NEXT: LEVEL 8' }).click();
    await expect(page.locator('dialog[open]')).toHaveCount(0, { timeout: 300 });
    await page.waitForURL('**/rooms/template-injection/');
    expect(['dissolve', 'stairs', 'diamond']).toContain(await arrivedWith(page));
  });
});

test('pressing RETAKE spins its arrow before the new run', async ({ page }) => {
  await page.clock.install();
  await seed(page, {});
  await page.goto('/rooms/sqli/quiz/');
  await currentQuestion(page);
  for (let i = 0; i < 3; i++) await missQuestion(page, 'sqli');
  const dialog = page.getByTestId('run-dialog');
  const retake = dialog.getByRole('button', { name: '↻ RETAKE' });
  // Let the hover spin finish first: the press spin must still play afterwards.
  await retake.hover();
  await page.waitForTimeout(600);
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 60_000);
  await retake.click();
  const arrow = page.locator('.run-retake.is-spinning .retake-arrow');
  await expect(arrow).toHaveCount(1);
  expect(await arrow.evaluate((el) => el.getAnimations().length)).toBeGreaterThan(0);
  // A second press during the spin must not start a second run.
  await page.clock.runFor(100);
  await retake.click({ force: true });
  await page.clock.runFor(160); // the first press's retake fires at 250 ms
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId('boss')).toContainText('3 hearts left');
  await pick(page, 'sqli', false);
  await expect(page.getByTestId('boss')).toContainText('2 hearts left');
  await page.clock.runFor(300); // an unguarded second press would fire its retake here, at 350 ms
  await expect(page.getByTestId('boss')).toContainText('2 hearts left');
  await expect(page.getByTestId('explain')).toBeVisible();
});

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });
  test('no pixel transition', async ({ page }) => {
    await watchWipe(page);
    await page.goto(worldHash('xss'));
    // The click handler itself must stand down under reduced motion (the head script also gates on it).
    const prevented = await page.locator('a.level-tile[href="/rooms/xss/"]').evaluate((a) => {
      const e = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 });
      a.dispatchEvent(e);
      return e.defaultPrevented;
    });
    expect(prevented).toBe(false);
    await page.waitForURL('**/rooms/xss/');
    await page.goto(worldHash('xss'));
    await page.locator('a.level-tile[href="/rooms/xss/"]').click();
    await page.waitForURL('**/rooms/xss/');
    expect(await arrivedWith(page)).toBeNull();
  });
  test('map tiles appear without rising', async ({ page }) => {
    await page.goto('/#world-basics');
    expect(await page.locator('section.world#world-basics a.level-tile').first().evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
  });
  test('a world appears without zooming', async ({ page }) => {
    await page.goto('/#world-injection');
    const world = page.locator('section.world#world-injection');
    await expect(world).toBeVisible();
    expect(await world.evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
  });
  test('ALL WORLDS goes straight to the map, with no zoom-out', async ({ page }) => {
    await page.goto('/#world-injection');
    const world = page.locator('section.world#world-injection');
    await expect(world).toBeVisible();
    await world.getByRole('link', { name: '◀ ALL WORLDS' }).click();
    expect(await page.locator('.is-leaving').count()).toBe(0);
    await expect(page.locator('.planets')).toBeVisible();
    await expect(page).toHaveURL(/#map$/);
  });
  test('the sky is a still picture', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('canvas.sky')).toHaveAttribute('data-still', '');
  });
  test('a run goes straight from answer to answer, with no ribbon', async ({ page }) => {
    await seed(page, {});
    await page.goto('/rooms/xss/quiz/');
    const first = await currentQuestion(page);
    // Reduced motion skips the 900 ms slash and ribbon: the right answer is marked for a moment (400 ms), then the next question shows and no ribbon ever does.
    expect(await pickRightAndCountMark(page, 'xss')).toBe(1);
    await expect(page.locator('.dialog-box')).not.toHaveAttribute('data-question', first, { timeout: 600 });
    // A one-shot check (no retry): right after the advance, no ribbon exists.
    expect(await page.locator('.boss-ribbon').count()).toBe(0);
    await pick(page, 'xss', false);
    await expect(page.getByTestId('explain')).toBeVisible();
    expect(await page.locator('.hero-hp.is-losing').count()).toBe(0);
    await page.getByTestId('boss').getByRole('button', { name: '▶ NEXT' }).click();
    expect(await page.locator('.hero-hp.is-losing').count()).toBe(0);
    await playRun(page, 'xss');
    await expect(page.locator('.boss-ribbon')).toHaveCount(0);
    await expect(endScreen(page)).toContainText('LEVEL CLEAR!');
    const box = page.locator('.run-box');
    expect(await box.evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
    await expect(page.locator('.run-sparkle')).toHaveCount(0);
    // With the clock stopped, a delayed retake could never happen: it must run at once.
    await page.clock.install();
    await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 60_000);
    await page.getByTestId('run-dialog').getByRole('button', { name: '↻ RETAKE' }).click();
    await expect(page.getByTestId('boss')).toContainText('3 hearts left');
    expect(await page.locator('.is-spinning').count()).toBe(0);
  });
  test('no bug ever crawls', async ({ page }) => {
    await page.clock.install();
    await page.goto('/');
    await page.clock.fastForward(60_000);
    await expect(page.locator('.wander-bug')).toHaveCount(0);
  });
});

test.describe('top bar on a phone', () => {
  test.use({ viewport: { width: 375, height: 812 } });
  test('keeps the wordmark, XP and all three switches on one row, with no overlap', async ({ page }) => {
    await page.goto('/');
    const brand = await page.locator('.brand').boundingBox();
    const xp = await page.getByTestId('hud').getByText('XP', { exact: false }).first().boundingBox();
    const music = await page.locator('.music-toggle').boundingBox();
    const sound = await page.locator('.sound-toggle').boundingBox();
    const toggle = await page.locator('.theme-toggle').boundingBox();
    expect(brand && xp && music && sound && toggle).toBeTruthy();
    // Same row: each box overlaps the wordmark's vertical span.
    const sameRow = (a: { y: number; height: number }, b: { y: number; height: number }) =>
      a.y < b.y + b.height && b.y < a.y + a.height;
    expect(sameRow(brand!, xp!)).toBe(true);
    expect(sameRow(brand!, music!)).toBe(true);
    expect(sameRow(brand!, sound!)).toBe(true);
    expect(sameRow(brand!, toggle!)).toBe(true);
    // The chip has its own line below on a phone, inside the header and not overlapping anything.
    const chip = (await page.locator('.items-chip').boundingBox())!;
    const header = (await page.locator('.site-header').boundingBox())!;
    expect(chip.y).toBeGreaterThanOrEqual(toggle!.y + toggle!.height);
    expect(chip.y + chip.height).toBeLessThanOrEqual(header.y + header.height);
    expect(chip.x + chip.width).toBeLessThanOrEqual(375);
    await expectNoOverlap(page);
  });
});

test.describe('top bar on a 320px phone', () => {
  test.use({ viewport: { width: 320, height: 640 } });
  test('the wordmark, HUD and the three switches never overlap', async ({ page }) => {
    await page.goto('/');
    await expectNoOverlap(page);
  });
});

test('theme switch flips a night device to day and survives a reload', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  await expect(page.locator('html')).toHaveCSS('background-color', 'rgb(29, 26, 47)');
  await expect(page.locator('.theme-toggle')).toHaveAttribute('aria-label', 'Switch to day theme');
  await page.locator('.theme-toggle').click();
  await expect(page.locator('.theme-toggle')).toHaveAttribute('aria-label', 'Switch to night theme');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('html')).toHaveCSS('background-color', 'rgb(244, 239, 225)');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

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

test('music is off until switched on, and remembers the choice', async ({ page }) => {
  await page.goto('/');
  const music = page.locator('.music-toggle');
  await expect(music).toHaveAttribute('aria-pressed', 'false');
  await expect(music).toHaveAccessibleName('Music');
  await music.click();
  await expect(music).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => localStorage.getItem('bq-music'))).toBe('on');
  await page.reload();
  await expect(music).toHaveAttribute('aria-pressed', 'true');
  await music.click();
  await expect(music).toHaveAttribute('aria-pressed', 'false');
});

test('a day device starts in day and the first switch goes to night', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  await expect(page.locator('html')).toHaveCSS('background-color', 'rgb(244, 239, 225)');
  await page.locator('.theme-toggle').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('html')).toHaveCSS('background-color', 'rgb(29, 26, 47)');
});

test('the sky drifts behind every page', async ({ page }) => {
  await page.goto('/rooms/xss/');
  const sky = page.locator('canvas.sky');
  await expect(sky).toHaveCount(1);
  await expect(sky).not.toHaveAttribute('data-still');
  await expect(sky).toHaveCSS('position', 'fixed');
  await expect(sky).toHaveCSS('pointer-events', 'none');
  await expect.poll(() => sky.evaluate((c) => (c as HTMLCanvasElement).width === Math.ceil(innerWidth / 3))).toBe(true);
});

test.describe('phone width', () => {
  test.use({ viewport: { width: 375, height: 812 } });
  for (const path of ['/', '/#world-method', ...roomPaths, ...quizPaths]) {
    test(`no horizontal page scroll on ${path}`, async ({ page }) => {
      await page.goto(path);
      await expect(page.locator('h1').first()).toBeVisible();
      const islands = page.locator('astro-island');
      // Islands inside a world that is not open are display:none and never hydrate, so only check the ones with a box.
      const shown = await islands.evaluateAll((els) => els.map((el) => (el.firstElementChild?.getClientRects().length ?? 0) > 0));
      for (let i = 0; i < shown.length; i++) {
        if (!shown[i]) continue;
        // astro-island is display:contents (zero-size box), so scroll its rendered child into view instead
        await islands.nth(i).locator('> *').first().scrollIntoViewIfNeeded();
        await expect(islands.nth(i)).not.toHaveAttribute('ssr');
      }
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await expect
        .poll(() =>
          page.evaluate(
            () => [...document.querySelectorAll('astro-island[ssr]')].filter((el) => (el.firstElementChild?.getClientRects().length ?? 0) > 0).length,
          ),
        )
        .toBe(0);
      const flows = page.locator('.flow');
      for (let i = 0; i < (await flows.count()); i++) {
        const next = flows.nth(i).getByRole('button', { name: 'Next →' });
        while ((await next.getAttribute('aria-disabled')) !== 'true') await next.click();
      }
      const overflow = await page.evaluate(() => ({
        root: document.documentElement.scrollWidth - window.innerWidth,
        body: document.body.scrollWidth - window.innerWidth,
      }));
      expect(overflow.root).toBeLessThanOrEqual(0);
      expect(overflow.body).toBeLessThanOrEqual(0);
    });
  }
});

test.describe('long tokens on a phone', () => {
  test.use({ viewport: { width: 375, height: 812 } });
  /** The longest run of non-space characters in any prompt, option or explanation of any bank. */
  const longest = roomFiles
    .flatMap((f) => bankOf(f) as (BankQ & { explain: string })[])
    .flatMap((q) => [q.prompt, q.explain, ...q.options])
    .flatMap((t) => t.split(/\s+/))
    .reduce((a, b) => (b.length > a.length ? b : a), '');
  test('the longest unbreakable token in any bank wraps inside the battle', async ({ page }) => {
    await page.goto('/rooms/oauth/quiz/');
    await expect(page.locator('.option')).toHaveCount(4);
    await pick(page, 'oauth', false);
    await expect(page.getByTestId('explain')).toBeVisible();
    await page.evaluate((token) => {
      // The swap line and the end-of-run answer only exist in other states, so build them next to the explanation.
      const explain = document.querySelector('.explain')!;
      const skipped = document.createElement('p');
      skipped.className = 'skipped';
      const runAnswer = document.createElement('p');
      runAnswer.className = 'run-answer';
      explain.after(skipped, runAnswer);
      // Bare text, so the rule on .run-answer itself is what is tested (a <code> child already wraps on its own).
      runAnswer.textContent = token;
      for (const sel of ['.option', '.prompt', '.explain', '.skipped']) {
        for (const el of document.querySelectorAll<HTMLElement>(sel)) {
          const key = el.querySelector('.key');
          el.textContent = token;
          if (key) el.prepend(key);
        }
      }
    }, longest);
    const overflow = await page.evaluate(() => ({
      root: document.documentElement.scrollWidth - window.innerWidth,
      body: document.body.scrollWidth - window.innerWidth,
    }));
    expect(longest.length).toBeGreaterThan(40);
    expect(overflow.root).toBeLessThanOrEqual(0);
    expect(overflow.body).toBeLessThanOrEqual(0);
  });
});

test.describe('planet row on a phone', () => {
  test.use({ viewport: { width: 375, height: 812 } });
  test('the planets scroll sideways inside their own row', async ({ page }) => {
    await page.goto('/');
    const o = await page.locator('.planets').evaluate((el) => ({ sw: el.scrollWidth, cw: el.clientWidth }));
    expect(o.sw).toBeGreaterThan(o.cw);
  });
});

test.describe('attack diagram on a phone', () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test('keeps the current step in view and wraps long requests', async ({ page }) => {
    await page.goto('/rooms/xss/');
    await hydrated(page, '.flow');
    const flow = page.locator('.flow').first();
    const box = flow.locator('.flow-scroll');
    const next = flow.getByRole('button', { name: 'Next →' });

    await next.click();
    const detail = flow.locator('.flow-detail');
    expect(await detail.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);

    for (let i = 0; i < 4; i++) await next.click(); // step 5: victim's browser → evil.example (right edge)
    await expect(flow.getByText('5 / 6')).toBeVisible();
    await expect
      .poll(async () => {
        const b = await box.boundingBox();
        const a = await flow.locator('.flow-step.is-current .flow-arrow').boundingBox();
        if (!b || !a) return false;
        const mid = a.x + a.width / 2;
        return mid >= b.x && mid <= b.x + b.width;
      })
      .toBe(true);
  });
});

test.describe('wandering bug', () => {
  test('flies along the map and squashes on click', async ({ page }) => {
    await page.clock.install();
    await page.goto('/');
    await expect(page.locator('.wander-bug')).toHaveCount(0);
    await page.clock.fastForward(20_000);
    const bug = page.locator('.wander-bug');
    await expect(bug).toHaveCount(1);
    await expect(page.locator('.bug-host')).toHaveAttribute('aria-hidden', 'true');
    // Click and inspect in one synchronous round-trip, so the 450 ms squash timer can't remove it first.
    const state = await bug.evaluate((b) => {
      // Pause the flight mid-screen and check the bug is really what a click at its position would hit.
      const flight = b.getAnimations().find((a) => !('animationName' in a))!;
      flight.pause();
      flight.currentTime = 4000;
      const r = b.getBoundingClientRect();
      const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('.wander-bug') === b;
      b.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      return { hit, squashed: b.classList.contains('is-squashed'), bits: b.querySelectorAll('.bug-bit').length };
    });
    expect(state).toEqual({ hit: true, squashed: true, bits: 8 });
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

test.describe('boss battle', () => {
  test('a right answer slashes the boss', async ({ page }) => {
    await page.goto('/rooms/xss/quiz/');
    await expect(page.locator('.option')).toHaveCount(4);
    await pick(page, 'xss', true);
    await expect(page.locator('.fighter--hero.is-attacking')).toHaveCount(1);
    await expect(page.locator('.boss-hp')).toHaveAttribute('data-hp', String(runSizeOf('xss') - 1));
  });
  test('a wrong answer: the boss strikes, the right option and why are shown, then NEXT', async ({ page }) => {
    await page.goto('/rooms/xss/quiz/');
    await expect(page.locator('.option')).toHaveCount(4);
    await pick(page, 'xss', false);
    await expect(page.locator('.fighter--boss.is-attacking')).toHaveCount(1);
    await expect(page.locator('.option.is-right')).toHaveCount(1);
    await expect(page.locator('.option.is-wrong')).toHaveCount(1);
    await expect(page.getByTestId('explain')).toBeVisible();
    await expect(page.getByRole('button', { name: '▶ NEXT' })).toBeFocused();
  });
  test('50/50 strikes out two wrong options; a second item that question is refused', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('bq-items-v1', JSON.stringify({ fifty: 1, swap: 0, heal: 1 })));
    await page.goto('/rooms/xss/quiz/');
    await page.locator('[data-item="fifty"]').click();
    await expect(page.locator('.option.is-removed')).toHaveCount(2);
    await expect(page.locator('.option.is-removed').first()).toHaveAttribute('aria-disabled', 'true');
    await page.locator('[data-item="heal"]').click();
    await expect(page.getByTestId('boss').locator('[aria-live="polite"]')).toContainText(/one item per question|hearts are full/i);
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('bq-items-v1')!).fifty)).toBe(0);
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('bq-items-v1')!).heal)).toBe(1);
  });
  test('the same refusal twice in a row is announced twice', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('bq-items-v1', JSON.stringify({ fifty: 2, swap: 0, heal: 0 })));
    await page.goto('/rooms/xss/quiz/');
    await expect(page.locator('.option')).toHaveCount(4);
    await page.locator('[data-item="fifty"]').click();
    await expect(page.getByTestId('boss').locator('[aria-live="polite"]')).toContainText('Used 50/50');
    await page.evaluate(() => {
      const w = window as unknown as { __said: string[] };
      w.__said = [];
      const live = document.querySelector('[data-testid="boss"] [aria-live="polite"]')!;
      new MutationObserver(() => live.textContent && w.__said.push(live.textContent)).observe(live, { childList: true, characterData: true, subtree: true });
    });
    await page.locator('[data-item="fifty"]').click();
    await expect.poll(() => page.evaluate(() => (window as unknown as { __said: string[] }).__said.length)).toBe(1);
    await page.locator('[data-item="fifty"]').click();
    await expect.poll(() => page.evaluate(() => (window as unknown as { __said: string[] }).__said.length)).toBe(2);
    expect(await page.evaluate(() => (window as unknown as { __said: string[] }).__said)).toEqual(['One item per question', 'One item per question']);
  });
  test('the CORRECT ribbon sits over the arena, not the answers', async ({ page }) => {
    await page.goto('/rooms/xss/quiz/');
    await expect(page.locator('.option')).toHaveCount(4);
    await pick(page, 'xss', true);
    const ribbon = page.locator('.arena .boss-ribbon');
    await expect(ribbon).toHaveCount(1);
    const r = (await ribbon.boundingBox())!;
    const a = (await page.locator('.arena').boundingBox())!;
    const o = (await page.locator('.options').boundingBox())!;
    expect(r.y).toBeGreaterThanOrEqual(a.y);
    expect(r.y + r.height).toBeLessThanOrEqual(a.y + a.height);
    expect(r.y + r.height).toBeLessThanOrEqual(o.y);
  });
  test('an empty item announces itself and is never spent', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('bq-items-v1', JSON.stringify({ fifty: 0, swap: 0, heal: 0 })));
    await page.goto('/rooms/xss/quiz/');
    await page.locator('[data-item="heal"]').click();
    await expect(page.getByTestId('boss').locator('[aria-live="polite"]')).toContainText('No Heal left');
    await expect(page.locator('.option.is-removed')).toHaveCount(0);
  });
  test('Heal after a hit refills a heart, and a win after 3 hits gives 0 stars but clears the level', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('bq-items-v1', JSON.stringify({ fifty: 0, swap: 0, heal: 3 })));
    await page.goto('/rooms/xss/quiz/');
    await expect(page.locator('.option')).toHaveCount(4);
    for (let i = 0; i < 3; i++) {
      await pick(page, 'xss', false);
      await page.getByRole('button', { name: '▶ NEXT' }).click();
      await page.locator('[data-item="heal"]').click();
      await expect(page.getByTestId('boss')).toContainText('3 hearts left');
    }
    // Answer the last two right. Hits = 3, still alive thanks to the Heals.
    await playRun(page, 'xss');
    await expect(page.getByRole('dialog')).toContainText('LEVEL CLEAR');
    await expect(page.getByRole('dialog')).toContainText('0 of 3 stars');
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('bq-cleared-v1')!))).toContain('xss');
    // The map counts it as cleared too.
    await page.goto('/');
    await expect(page.getByTestId('hud')).toContainText('1/19 cleared');
  });
  test('Swap shows the skipped answer, then a new question', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('bq-items-v1', JSON.stringify({ fifty: 0, swap: 1, heal: 0 })));
    await page.goto('/rooms/xss/quiz/');
    const before = await currentPrompt(page);
    const skipped = rightText(bankOf(fileOf('xss')).find((x) => x.prompt.trim() === before)!);
    await page.locator('[data-item="swap"]').click();
    await expect(page.locator('.dialog-box')).toContainText('Skipped');
    await expect(page.locator('.skipped')).toContainText(skipped);
    // While the skipped answer shows, the options are locked and say so.
    await expect(page.locator('.option').first()).toHaveAttribute('aria-disabled', 'true');
    await page.locator('.option').first().click({ force: true });
    await expect(page.getByTestId('boss').locator('[aria-live="polite"]')).toContainText('Wait for the new question');
    expect(await page.locator('.option.is-right, .option.is-wrong').count()).toBe(0);
    await expect.poll(() => currentPrompt(page)).not.toBe(before);
    await expect(page.locator('.dialog-box')).not.toContainText('Skipped');
    await expect(page.locator('.option').first()).toBeFocused();
  });
  test('keys 1-4 answer from the keyboard', async ({ page }) => {
    await page.goto('/rooms/xss/quiz/');
    await page.locator('.option').first().focus();
    await page.keyboard.press('2');
    await expect(page.locator('.option.is-right, .option.is-wrong')).not.toHaveCount(0);
    // The marked option is the one in slot 1 (data-slot is 0-based).
    expect(await page.locator('.option[data-slot="1"].is-right, .option[data-slot="1"].is-wrong').count()).toBe(1);
  });
  test('letter keys answer too: c is the third slot', async ({ page }) => {
    await page.goto('/rooms/xss/quiz/');
    await expect(page.locator('.option')).toHaveCount(4);
    await page.locator('.option').first().focus();
    await page.keyboard.press('c');
    await expect(page.locator('.option.is-right, .option.is-wrong')).not.toHaveCount(0);
    expect(await page.locator('.option[data-slot="2"].is-right, .option[data-slot="2"].is-wrong').count()).toBe(1);
  });
  test('keys pressed outside the dialog box do nothing', async ({ page }) => {
    await page.goto('/rooms/xss/quiz/');
    await expect(page.locator('.option')).toHaveCount(4);
    await page.getByRole('heading', { level: 1 }).click();
    await page.keyboard.press('2');
    await page.keyboard.press('c');
    await page.waitForTimeout(200);
    expect(await page.locator('.option.is-right, .option.is-wrong').count()).toBe(0);
    await expect(page.locator('.boss-hp')).toHaveAttribute('data-hp', String(runSizeOf('xss')));
  });
});
test.describe('boss battle, glide and hit effects', () => {
  /** Watch class changes from before the click: when each class first appears (ms since the click), and what else was true then. */
  const watch = (page: Page) =>
    page.evaluate(() => {
      const w = window as unknown as { __t0: number; __log: Record<string, number>; __ctx: Record<string, boolean> };
      w.__log = {};
      w.__ctx = {};
      const q = (sel: string) => document.querySelector(sel)!;
      const now = () => performance.now() - w.__t0;
      const scan = () => {
        const boss = q('.fighter--boss');
        const hero = q('.fighter--hero');
        const screen = q('.screen');
        if (boss.classList.contains('is-attacking') && !('bossAtk' in w.__log)) w.__log.bossAtk = now();
        if (boss.classList.contains('is-hurt') && !('bossHurt' in w.__log)) {
          w.__log.bossHurt = now();
          w.__ctx.heroAttackingAtBossHurt = hero.classList.contains('is-attacking');
        }
        if (hero.classList.contains('is-hurt') && !('heroHurt' in w.__log)) {
          w.__log.heroHurt = now();
          w.__ctx.bossAttackingAtHeroHurt = boss.classList.contains('is-attacking');
        }
        for (const [key, cls] of [['shakeHard', 'is-shaking-hard'], ['shakeLight', 'is-shaking']] as const) {
          const on = screen.classList.contains(cls);
          if (on && !(key in w.__log)) w.__log[key] = now();
          if (!on && key in w.__log && !(key + 'Gone' in w.__log)) w.__log[key + 'Gone'] = now();
        }
      };
      new MutationObserver(scan).observe(q('.battle'), { attributes: true, subtree: true, attributeFilter: ['class'] });
    });
  /** Click the right (or a wrong) option, stamping t0 in the same task. */
  async function pickStamped(page: Page, right: boolean) {
    const prompt = await currentPrompt(page);
    const q = bankOf(fileOf('xss')).find((x) => x.prompt.trim() === prompt)!;
    const texts = await page.locator('.option:not(.is-removed)').allInnerTexts();
    const i = texts.findIndex((t) => (t.replace(/^[A-D]\s*/, '').trim() === rightText(q)) === right);
    await page.locator('.option:not(.is-removed)').nth(i).evaluate((el) => {
      (window as unknown as { __t0: number }).__t0 = performance.now();
      (el as HTMLElement).click();
    });
  }
  const logOf = (page: Page) =>
    page.evaluate(() => {
      const w = window as unknown as { __log: Record<string, number>; __ctx: Record<string, boolean> };
      return { __log: w.__log, __ctx: w.__ctx };
    });

  test('no battle animation uses steps(), also during a hurt and a shake', async ({ page }) => {
    await page.goto('/rooms/xss/quiz/');
    await expect(page.locator('.option')).toHaveCount(4);
    // The shake lasts only 200 ms, so record its timing function at the moment the class lands instead of polling for it.
    await page.evaluate(() => {
      const s = document.querySelector('.screen')!;
      new MutationObserver(() => {
        const w = window as unknown as { __shakeTF?: string };
        if (s.classList.contains('is-shaking') && w.__shakeTF === undefined) w.__shakeTF = getComputedStyle(s).animationTimingFunction;
      }).observe(s, { attributes: true, attributeFilter: ['class'] });
    });
    await pick(page, 'xss', true);
    await expect(page.locator('.fighter--hero.is-attacking')).toHaveCount(1);
    const steps = () =>
      page.evaluate(() =>
        [...document.querySelectorAll('.battle *')]
          .map((el) => getComputedStyle(el).animationTimingFunction)
          .filter((f) => f.includes('steps')),
      );
    expect(await steps()).toEqual([]);
    // Mid-hit: the hurt fighter, the floating number and the shaking screen all exist now.
    await expect(page.locator('.fighter--boss.is-hurt')).toHaveCount(1);
    const live = await page.evaluate(() =>
      ['.fighter--boss.is-hurt', '.arena .dmg'].map((sel) => {
        const el = document.querySelector(sel);
        return el ? getComputedStyle(el).animationTimingFunction : null;
      }),
    );
    for (const f of live) expect(f, JSON.stringify(live)).not.toBeNull();
    expect(live.join()).not.toContain('steps');
    await expect.poll(() => page.evaluate(() => (window as unknown as { __shakeTF?: string }).__shakeTF ?? null)).not.toBeNull();
    expect(await page.evaluate(() => (window as unknown as { __shakeTF?: string }).__shakeTF)).not.toContain('steps');
  });
  test('a right answer shows a floating -1 over the boss, gone within a second', async ({ page }) => {
    await page.goto('/rooms/xss/quiz/');
    await expect(page.locator('.option')).toHaveCount(4);
    await pick(page, 'xss', true);
    const dmg = page.locator('.arena .dmg');
    await expect(dmg).toHaveCount(1);
    await expect(dmg).toHaveText('\u22121');
    const d = (await dmg.boundingBox())!;
    const boss = (await page.locator('.fighter--boss').boundingBox())!;
    expect(d.x + d.width / 2).toBeGreaterThan(boss.x);
    expect(d.x + d.width / 2).toBeLessThan(boss.x + boss.width);
    await expect(dmg).toHaveCount(0, { timeout: 1000 });
  });
  test('a right answer hits on contact: the boss is hurt while the hero is still lunging', async ({ page }) => {
    await page.goto('/rooms/xss/quiz/');
    await expect(page.locator('.option')).toHaveCount(4);
    await watch(page);
    await pickStamped(page, true);
    await expect(page.locator('.fighter--boss.is-hurt')).toHaveCount(1);
    const { __log, __ctx } = await logOf(page);
    expect(__ctx.heroAttackingAtBossHurt).toBe(true);
    expect(__log.bossHurt).toBeLessThan(400);
    expect(Math.abs(__log.shakeLight - __log.bossHurt)).toBeLessThan(50);
  });
  test('a wrong answer hits on contact: the hero is hurt only after the boss has lunged, with a hard shake that ends', async ({ page }) => {
    await page.goto('/rooms/xss/quiz/');
    await expect(page.locator('.option')).toHaveCount(4);
    await watch(page);
    await pickStamped(page, false);
    await expect(page.locator('.arena .dmg')).toHaveCount(1);
    await expect.poll(async () => 'shakeHardGone' in (await logOf(page)).__log, { timeout: 2000 }).toBe(true);
    const { __log, __ctx } = await logOf(page);
    // The hurt starts at contact: about 248 ms after the boss's lunge began (a render later than the click itself).
    expect(__log.heroHurt - __log.bossAtk).toBeGreaterThanOrEqual(225);
    expect(__log.heroHurt - __log.bossAtk).toBeLessThan(320);
    expect(__ctx.bossAttackingAtHeroHurt).toBe(true);
    expect(Math.abs(__log.shakeHard - __log.heroHurt)).toBeLessThan(50);
    // The class is gone within 600 ms of being added (the animation lasts 300 ms).
    expect(__log.shakeHardGone - __log.shakeHard).toBeLessThan(600);
    await expect(page.locator('.arena .dmg')).toHaveCount(0, { timeout: 1000 });
  });
  test('the hero draws over the CORRECT ribbon', async ({ page }) => {
    await page.goto('/rooms/xss/quiz/');
    await expect(page.locator('.option')).toHaveCount(4);
    await pick(page, 'xss', true);
    await expect(page.locator('.arena .boss-ribbon')).toHaveCount(1);
    const z = await page.evaluate(() => {
      const zi = (s: string) => getComputedStyle(document.querySelector(s)!).zIndex;
      return { ribbon: Number(zi('.boss-ribbon')), hero: Number(zi('.fighter--hero')) };
    });
    expect(z.ribbon).toBeLessThanOrEqual(z.hero);
    // With equal z-indexes the later element in the page is the one in front, so the hero must come after the ribbon.
    expect(
      await page.evaluate(
        () => !!(document.querySelector('.boss-ribbon')!.compareDocumentPosition(document.querySelector('.fighter--hero')!) & Node.DOCUMENT_POSITION_FOLLOWING),
      ),
    ).toBe(true);
  });
  test('switching reduced motion on mid-fight leaves no hit effects behind', async ({ page }) => {
    await page.goto('/rooms/xss/quiz/');
    await expect(page.locator('.option')).toHaveCount(4);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await pick(page, 'xss', false);
    await expect(page.getByTestId('explain')).toBeVisible();
    await page.waitForTimeout(700);
    await expect(page.locator('.arena .dmg')).toHaveCount(0);
    await expect(page.locator('.screen.is-shaking-hard, .screen.is-shaking')).toHaveCount(0);
  });
});
test.describe('boss battle, intro and finales', () => {
  type IntroLog = { pop?: boolean; seen?: number; gone?: number; bossLeft?: number; arenaRight?: number; heroRight?: number; arenaLeft?: number };
  /** Stamp when `.screen.is-intro` first appears and when it goes, and where the fighters stood at the first frame. */
  const introLog = (page: Page) =>
    page.addInitScript(() => {
      const w = window as unknown as { __intro: IntroLog };
      w.__intro = {};
      const scan = () => {
        const s = document.querySelector('.screen');
        if (!s) return;
        if (w.__intro.pop === undefined && document.querySelector('.fighter--boss')) w.__intro.pop = !!document.querySelector('.screen.is-intro');
        const on = s.classList.contains('is-intro');
        if (on && w.__intro.seen === undefined) {
          w.__intro.seen = performance.now();
          w.__intro.bossLeft = document.querySelector('.fighter--boss')!.getBoundingClientRect().left;
          w.__intro.heroRight = document.querySelector('.fighter--hero')!.getBoundingClientRect().right;
          w.__intro.arenaRight = document.querySelector('.arena')!.getBoundingClientRect().right;
          w.__intro.arenaLeft = document.querySelector('.arena')!.getBoundingClientRect().left;
        }
        if (!on && w.__intro.seen !== undefined && w.__intro.gone === undefined) w.__intro.gone = performance.now();
      };
      new MutationObserver(scan).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    });
  const introOf = (page: Page) => page.evaluate(() => (window as unknown as { __intro: IntroLog }).__intro);
  const anim = (page: Page, sel: string) => page.locator(sel).evaluate((el) => getComputedStyle(el).animationName);

  test('the intro is on at load, the fighters start off screen, and it is gone by 1400 ms', async ({ page }) => {
    await introLog(page);
    await page.goto('/rooms/xss/quiz/');
    await expect(page.locator('.screen.is-intro')).toHaveCount(1);
    await expect(page.locator('.screen.is-intro')).toHaveCount(0, { timeout: 1400 });
    const log = await introOf(page);
    expect(log.pop, 'the fighters never exist without .is-intro').toBe(true);
    expect(log.gone! - log.seen!).toBeGreaterThanOrEqual(1100);
    expect(log.gone! - log.seen!).toBeLessThanOrEqual(1400);
    // The boss starts just right of the arena and the hero almost entirely left of it.
    expect(log.bossLeft!).toBeGreaterThanOrEqual(log.arenaRight! - 1);
    // (-120% of its own width leaves the hero's right edge a few percent inside the arena, under the dark halves.)
    expect(log.heroRight! - log.arenaLeft!).toBeLessThan((log.arenaRight! - log.arenaLeft!) * 0.1);
  });
  test('the idle bob and breathe wait for the intro to end', async ({ page }) => {
    await page.goto('/rooms/xss/quiz/');
    await expect(page.locator('.screen.is-intro')).toHaveCount(1);
    expect(await anim(page, '.fighter--boss')).not.toBe('idle-bob');
    expect(await anim(page, '.fighter--hero')).not.toBe('idle-breathe');
    expect(await page.locator('.intro').count()).toBe(1);
    await expect(page.locator('.screen.is-intro')).toHaveCount(0, { timeout: 1600 });
    expect(await anim(page, '.fighter--boss')).toBe('idle-bob');
    expect(await anim(page, '.fighter--hero')).toBe('idle-breathe');
    await expect(page.locator('.intro')).toHaveCount(0);
  });
  test('the strip types NAME appears! first, then the taunt and the question, and .prompt is always the whole prompt', async ({ page }) => {
    await page.goto('/rooms/xss/quiz/');
    const id = await currentQuestion(page);
    await expect(page.locator('.screen.is-intro')).toHaveCount(1);
    expect(await currentPrompt(page)).toBe(bankQuestion('xss', id).prompt.trim());
    await expect(page.locator('.boss-says')).toContainText(/^VENOM COBRA appears! VENOM COBRA rears up to strike! \S/);
    expect(await page.locator('.boss-says .prompt .appears, .boss-says .prompt .taunt').count()).toBe(0);
    expect(await page.locator('.boss-says .appears').innerText()).toBe('VENOM COBRA appears!');
    await page.waitForTimeout(150);
    expect(await page.locator('.boss-says .untyped').count()).toBeGreaterThan(0);
    // After the intro the strip reads NAME: taunt prompt again, and the prompt is still whole.
    await expect(page.locator('.screen.is-intro')).toHaveCount(0, { timeout: 1600 });
    // Design change (fix wave 1): the lead-in stays for the whole opening line, so the strip never jumps at 1200 ms.
    await expect(page.locator('.boss-says')).toContainText(/^VENOM COBRA appears! VENOM COBRA rears up to strike! \S/);
    expect(await currentPrompt(page)).toBe(bankQuestion('xss', id).prompt.trim());
    // The typing carried on across the change: it is not restarted, and it still finishes.
    await expect(page.locator('.boss-says .untyped')).toHaveCount(0, { timeout: 8000 });
    expect(await currentPrompt(page)).toBe(bankQuestion('xss', id).prompt.trim());
  });
  test('the strip keeps its prefix when the intro times out in the middle of typing', async ({ page }) => {
    await page.goto('/rooms/xss/quiz/');
    await expect(page.locator('.screen.is-intro')).toHaveCount(1);
    const seen = await page.evaluate(
      () =>
        new Promise<{ frames: number; bad: string[]; introEnded: boolean; untypedAtEnd: number }>((resolve) => {
          const bad: string[] = [];
          let frames = 0;
          let introEnded = false;
          const t0 = performance.now();
          const tick = () => {
            const says = document.querySelector<HTMLElement>('.boss-says')!;
            frames++;
            if (!document.querySelector('.screen.is-intro')) introEnded = true;
            if (!says.innerText.startsWith('VENOM COBRA appears! VENOM COBRA rears up')) bad.push(says.innerText.slice(0, 40));
            if (performance.now() - t0 < 1600) requestAnimationFrame(tick);
            else resolve({ frames, bad, introEnded, untypedAtEnd: says.querySelectorAll('.untyped').length });
          };
          tick();
        }),
    );
    expect(seen.introEnded).toBe(true);
    expect(seen.untypedAtEnd).toBeGreaterThan(0); // still typing when the intro ended
    expect(seen.bad).toEqual([]);
  });
  test('any key skips the intro at once and finishes the typing', async ({ page }) => {
    await introLog(page);
    await page.goto('/rooms/xss/quiz/');
    await expect(page.locator('.screen.is-intro')).toHaveCount(1);
    await page.locator('.option').first().focus();
    await page.keyboard.press('x');
    await expect(page.locator('.screen.is-intro')).toHaveCount(0, { timeout: 300 });
    await expect(page.locator('.boss-says .untyped')).toHaveCount(0);
    // A skip keeps the lead-in until the first act, so the strip does not jump.
    await expect(page.locator('.boss-says')).toContainText(/^VENOM COBRA appears! VENOM COBRA rears up/);
    const log = await introOf(page);
    expect(log.gone! - log.seen!).toBeLessThan(900);
  });
  test('a press on the screen skips the intro', async ({ page }) => {
    await page.goto('/rooms/xss/quiz/');
    await expect(page.locator('.screen.is-intro')).toHaveCount(1);
    await page.locator('.screen').dispatchEvent('pointerdown');
    await expect(page.locator('.screen.is-intro')).toHaveCount(0, { timeout: 300 });
  });
  test('an item skips the intro', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('bq-items-v1', JSON.stringify({ fifty: 1, swap: 0, heal: 0 })));
    await page.goto('/rooms/xss/quiz/');
    await expect(page.locator('.screen.is-intro')).toHaveCount(1);
    await page.locator('[data-item="fifty"]').click();
    await expect(page.locator('.screen.is-intro')).toHaveCount(0, { timeout: 300 });
  });
  test('a click on option A in the first frame answers and ends the intro', async ({ page }) => {
    await introLog(page);
    await page.goto('/rooms/xss/quiz/');
    const opt = page.locator('.option[data-slot="0"]');
    await expect(opt).toBeVisible();
    await expect(page.locator('.screen.is-intro')).toHaveCount(1);
    await opt.click();
    await expect(page.locator('.option.is-right, .option.is-wrong')).not.toHaveCount(0);
    await expect(page.locator('.screen.is-intro')).toHaveCount(0);
    const log = await introOf(page);
    expect(log.gone! - log.seen!).toBeLessThan(900);
  });

  test('a win breaks the boss into 16 shards in the world tones, then the dialog opens', async ({ page }) => {
    await seed(page, {});
    await page.goto('/rooms/xss/quiz/');
    await currentQuestion(page);
    await playRun(page, 'xss');
    await expect(page.locator('.arena .shards i')).toHaveCount(16);
    const shards = await page.locator('.arena .shards i').evaluateAll((els) => {
      const arena = getComputedStyle(document.querySelector('.arena')!);
      return {
        // Design change (fix wave 1): white, --horizon, --ground (no --sky), sized and flung by the boss's width.
        tones: ['#fff', arena.getPropertyValue('--horizon').trim().toLowerCase(), arena.getPropertyValue('--ground').trim().toLowerCase()],
        bossW: (document.querySelector('.fighter--boss') as HTMLElement).offsetWidth,
        items: els.map((el) => ({
          c: getComputedStyle(el).getPropertyValue('--c').trim().toLowerCase(),
          s: parseFloat(getComputedStyle(el.parentElement!).getPropertyValue('--s')),
          outline: getComputedStyle(el).outlineWidth + ' ' + getComputedStyle(el).outlineColor,
          dx: parseFloat((el as HTMLElement).style.getPropertyValue('--dx')),
          dy: parseFloat((el as HTMLElement).style.getPropertyValue('--dy')),
        })),
      };
    });
    shards.items.forEach((s, i) => {
      expect(s.c, `shard ${i}`).toBe(shards.tones[i % 3]);
      expect(s.s).toBeGreaterThanOrEqual(8);
      expect(Math.abs(s.s - shards.bossW / 10)).toBeLessThanOrEqual(1);
      expect(s.outline.startsWith('2px')).toBe(true);
      const d = Math.hypot(s.dx, s.dy) / shards.bossW;
      expect(d).toBeGreaterThanOrEqual(0.449);
      expect(d).toBeLessThanOrEqual(0.851);
      const a = (Math.atan2(s.dy, s.dx) * 180) / Math.PI;
      expect((((a - i * 22.5) % 360) + 540) % 360 - 180).toBeCloseTo(0, 0);
    });
    await expect(page.locator('.fighter--boss.is-defeated')).toHaveCount(1);
    await expect(endScreen(page)).toBeVisible();
    // Retake clears the shards and replays the intro.
    await endScreen(page).getByRole('button', { name: '↻ RETAKE' }).click();
    await expect(page.locator('.shards')).toHaveCount(0);
    await expect(page.locator('.fighter--boss.is-defeated')).toHaveCount(0);
    await expect(page.locator('.screen.is-intro')).toHaveCount(1);
  });
  test('the boss flashes white 3 times before it vanishes, and the shards come after the flash', async ({ page }) => {
    await seed(page, {});
    await page.goto('/rooms/xss/quiz/');
    await currentQuestion(page);
    await page.evaluate(() => {
      const w = window as unknown as { __win: { t0?: number; flashes: number; goneAt?: number; shardsAt?: number; last: string } };
      w.__win = { flashes: 0, last: 'none' };
      const tick = () => {
        const boss = document.querySelector('.fighter--boss.is-defeated');
        if (boss) {
          w.__win.t0 ??= performance.now();
          const f = getComputedStyle(boss).filter;
          if (f !== 'none' && w.__win.last === 'none') w.__win.flashes++;
          w.__win.last = f;
          if (Number(getComputedStyle(boss).opacity) === 0) w.__win.goneAt ??= performance.now() - w.__win.t0;
          if (document.querySelector('.shards i')) w.__win.shardsAt ??= performance.now() - w.__win.t0;
        }
        requestAnimationFrame(tick);
      };
      tick();
    });
    await playRun(page, 'xss');
    await expect(endScreen(page)).toBeVisible();
    const win = await page.evaluate(() => (window as unknown as { __win: { flashes: number; goneAt?: number; shardsAt?: number } }).__win);
    expect(win.flashes).toBe(3);
    expect(win.goneAt!).toBeGreaterThanOrEqual(400);
    expect(win.goneAt!).toBeLessThan(600);
    expect(win.shardsAt!).toBeGreaterThanOrEqual(400);
    expect(win.shardsAt!).toBeLessThan(600);
  });
  test('a loss kneels the hero and dims the arena before the dialog opens', async ({ page }) => {
    await seed(page, {});
    await page.goto('/rooms/sqli/quiz/');
    await currentQuestion(page);
    await missQuestion(page, 'sqli');
    await missQuestion(page, 'sqli');
    await page.evaluate(() => {
      const w = window as unknown as { __dim: { dialogAtDim?: boolean; t0?: number; reach?: number } };
      w.__dim = {};
      const tick = () => {
        if (document.querySelector('.fighter--hero.is-defeated')) w.__dim.t0 ??= performance.now();
        const dim = document.querySelector('.arena .dim');
        if (dim && Number(getComputedStyle(dim).opacity) >= 0.499) w.__dim.reach ??= performance.now() - w.__dim.t0!;
        if (dim && Number(getComputedStyle(dim).opacity) > 0) w.__dim.dialogAtDim ??= !!document.querySelector('[data-testid="run-dialog"]');
        requestAnimationFrame(tick);
      };
      tick();
    });
    await missQuestion(page, 'sqli');
    await expect(endScreen(page)).toContainText('GAME OVER');
    const dimLog = await page.evaluate(() => (window as unknown as { __dim: { dialogAtDim?: boolean; reach?: number } }).__dim);
    expect(dimLog.dialogAtDim).toBe(false);
    // The pose and the dim are reached at 70% of the 500 ms and held (about 150 ms), so the finished kneel is seen.
    expect(dimLog.reach!).toBeGreaterThanOrEqual(300);
    expect(dimLog.reach!).toBeLessThanOrEqual(430);
    // The fallen hero paints above the dim (same z-index, later in the DOM) and below the cards.
    const layers = await page.evaluate(() => {
      const hero = document.querySelector('.fighter--hero')!;
      const dim = document.querySelector('.arena .dim')!;
      const card = document.querySelector('.arena .hero-card')!;
      return {
        hero: Number(getComputedStyle(hero).zIndex),
        dim: Number(getComputedStyle(dim).zIndex),
        card: Number(getComputedStyle(card).zIndex),
        heroAfterDim: !!(dim.compareDocumentPosition(hero) & Node.DOCUMENT_POSITION_FOLLOWING),
      };
    });
    expect(layers.hero).toBeGreaterThanOrEqual(layers.dim);
    expect(layers.heroAfterDim).toBe(true);
    expect(layers.hero).toBeLessThan(layers.card);
    const end = await page.evaluate(() => {
      const dim = getComputedStyle(document.querySelector('.arena .dim')!);
      return { opacity: Number(dim.opacity), bg: dim.backgroundColor, hero: getComputedStyle(document.querySelector('.fighter--hero')!).transform };
    });
    expect(end.opacity).toBeCloseTo(0.5, 1);
    expect(end.bg).toBe('rgb(0, 0, 0)');
    // The hero ends tilted (a rotation in the matrix), squashed and dropped.
    const m = /matrix\(([^)]+)\)/.exec(end.hero)!;
    const [a, b, , d] = m[1].split(',').map(Number);
    expect(b).toBeLessThan(0);
    expect(a).toBeLessThan(1);
    expect(d).toBeLessThan(0.85);
    // Retake removes the dim and the kneel, and replays the intro.
    await endScreen(page).getByRole('button', { name: '↻ RETAKE' }).click();
    await expect(page.locator('.dim')).toHaveCount(0);
    await expect(page.locator('.fighter--hero.is-defeated')).toHaveCount(0);
    await expect(page.locator('.screen.is-intro')).toHaveCount(1);
  });
});
test.describe('boss battle, reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });
  test('no intro at load, and no shards or dim at the end of a fight', async ({ page }) => {
    await seed(page, {});
    await page.goto('/rooms/xss/quiz/');
    await expect(page.locator('.option')).toHaveCount(4);
    await expect(page.locator('.screen')).toHaveCount(1);
    await page.waitForTimeout(150);
    await expect(page.locator('.screen.is-intro, .intro')).toHaveCount(0);
    await expect(page.locator('.boss-says')).toContainText(/^VENOM COBRA: VENOM COBRA rears up to strike! \S/);
    await playRun(page, 'xss');
    await expect(page.locator('.shards, .dim')).toHaveCount(0);
    await expect(page.locator('.fighter--boss')).toHaveClass(/is-defeated/);
    expect(await page.locator('.fighter--boss').evaluate((el) => getComputedStyle(el).opacity)).toBe('0.35');
    await page.goto('/rooms/sqli/quiz/');
    await expect(page.locator('.option')).toHaveCount(4);
    for (let i = 0; i < 3; i++) await missQuestion(page, 'sqli');
    await expect(endScreen(page)).toContainText('GAME OVER');
    await expect(page.locator('.shards, .dim')).toHaveCount(0);
    expect(await page.locator('.fighter--hero').evaluate((el) => getComputedStyle(el).opacity)).toBe('0.35');
    await endScreen(page).getByRole('button', { name: '↻ RETAKE' }).click();
    await page.waitForTimeout(150);
    await expect(page.locator('.screen.is-intro')).toHaveCount(0);
  });
  test('no floating number and no shake ever appear', async ({ page }) => {
    await page.goto('/rooms/xss/quiz/');
    await expect(page.locator('.option')).toHaveCount(4);
    await page.evaluate(() => {
      const w = window as unknown as { __seen: number };
      w.__seen = 0;
      const tick = () => {
        if (document.querySelector('.dmg, .is-shaking, .is-shaking-hard')) w.__seen++;
        requestAnimationFrame(tick);
      };
      tick();
    });
    await pick(page, 'xss', true);
    await page.waitForTimeout(1000);
    await pick(page, 'xss', false);
    await page.waitForTimeout(1000);
    expect(await page.evaluate(() => (window as unknown as { __seen: number }).__seen)).toBe(0);
  });
  test('Swap still shows the skipped answer, then the new question', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('bq-items-v1', JSON.stringify({ fifty: 0, swap: 1, heal: 0 })));
    await page.goto('/rooms/xss/quiz/');
    const before = await currentPrompt(page);
    const skipped = rightText(bankOf(fileOf('xss')).find((x) => x.prompt.trim() === before)!);
    await page.locator('[data-item="swap"]').click();
    await expect(page.locator('.skipped')).toContainText(skipped);
    await expect.poll(() => currentPrompt(page)).not.toBe(before);
    await expect(page.locator('.skipped')).toHaveCount(0);
  });
  test('a right answer is marked before the next question, and a win shows the boss down', async ({ page }) => {
    await page.goto('/rooms/xss/quiz/');
    await expect(page.locator('.option')).toHaveCount(4);
    expect(await pickRightAndCountMark(page, 'xss')).toBe(1);
    await expect(page.locator('.hero-card')).toContainText('Q 2/5');
    await playRun(page, 'xss');
    await expect(page.getByRole('dialog')).toContainText('LEVEL CLEAR');
    await expect(page.locator('.fighter--boss')).toHaveClass(/is-defeated/);
  });
  test('the boss line never types: nothing is left untyped at load', async ({ page }) => {
    await page.goto('/rooms/xss/quiz/');
    await expect(page.locator('.option')).toHaveCount(4);
    await expect(page.locator('.boss-says .prompt')).not.toHaveText('');
    await expect(page.locator('.boss-says .untyped')).toHaveCount(0);
  });
  test('answers apply at once with no attack animation', async ({ page }) => {
    await page.goto('/rooms/xss/quiz/');
    await expect(page.locator('.option')).toHaveCount(4);
    await pick(page, 'xss', true);
    expect(await page.locator('.is-attacking').count()).toBe(0);
    await expect(page.locator('.hero-card')).toContainText('Q 2/5');
  });
});

test.describe('bug drops, the item chip and the lesson bonus', () => {
  test('squashing a gold bug grants a Heal with a toast', async ({ page }) => {
    await page.goto('/?bug=gold');
    const bug = page.locator('.wander-bug');
    await expect(bug).toBeVisible({ timeout: 5000 });
    await bug.click({ force: true });
    await expect(page.locator('.toast')).toContainText('+1 HEAL');
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('bq-items-v1')!).heal)).toBe(1);
    await expect(page.locator('.items-chip')).toHaveAttribute('aria-label', 'Items: 0 50/50, 0 Swap, 1 Heal');
  });
  test('a full Heal stack says HEAL FULL', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('bq-items-v1', JSON.stringify({ fifty: 0, swap: 0, heal: 3 })));
    await page.goto('/?bug=gold');
    await page.locator('.wander-bug').click({ force: true, timeout: 5000 });
    await expect(page.locator('.toast')).toContainText('HEAL FULL');
  });
  test('reaching the boss call grants the lesson bonus once', async ({ page }) => {
    const state = () =>
      page.evaluate(() => {
        const items = JSON.parse(localStorage.getItem('bq-items-v1') ?? '{}') as Record<string, number>;
        return {
          bonus: JSON.parse(localStorage.getItem('bq-lesson-bonus-v1') ?? '[]') as string[],
          items: Object.values(items).reduce((a, b) => a + b, 0),
        };
      });
    await page.goto('/rooms/xss/');
    await page.locator('.boss-call').scrollIntoViewIfNeeded();
    await expect(page.locator('.toast')).toContainText('Lesson complete');
    expect(await state()).toEqual({ bonus: ['xss'], items: 1 });
    await page.reload();
    await page.locator('.boss-call').scrollIntoViewIfNeeded();
    await page.waitForTimeout(500);
    expect(await page.locator('.toast').count()).toBe(0);
    expect(await state()).toEqual({ bonus: ['xss'], items: 1 });
  });
  test('no bugs on boss pages', async ({ page }) => {
    await page.goto('/rooms/xss/quiz/?bug=gold');
    // QuizLayout never renders the bug layer at all.
    await expect(page.getByTestId('boss')).toBeVisible();
    expect(await page.locator('.bug-host').count()).toBe(0);
    expect(await page.locator('.wander-bug').count()).toBe(0);
  });
  test('each colour drops its own item', async ({ page }) => {
    for (const [kind, label, key] of [['green', '+1 50/50', 'fifty'], ['blue', '+1 SWAP', 'swap']] as const) {
      await page.goto(`/?bug=${kind}`);
      await page.locator('.wander-bug').click({ force: true, timeout: 5000 });
      await expect(page.locator('.toast')).toContainText(label);
      expect(await page.evaluate((k) => JSON.parse(localStorage.getItem('bq-items-v1')!)[k], key)).toBe(1);
    }
  });
  test('the chip starts empty, is on every page with the header, and follows a drop live', async ({ page }) => {
    for (const path of ['/', '/rooms/xss/', '/rooms/xss/quiz/']) {
      await page.goto(path);
      await expect(page.locator('.items-chip')).toHaveAttribute('aria-label', 'Items: 0 50/50, 0 Swap, 0 Heal');
    }
    await page.evaluate(() => {
      localStorage.setItem('bq-items-v1', JSON.stringify({ fifty: 2, swap: 0, heal: 1 }));
      window.dispatchEvent(new CustomEvent('items-change'));
    });
    await expect(page.locator('.items-chip')).toHaveAttribute('aria-label', 'Items: 2 50/50, 0 Swap, 1 Heal');
    await expect(page.locator('.items-chip')).toContainText('2');
  });
  test('a toast is announced through a polite live region', async ({ page }) => {
    await page.goto('/?bug=gold');
    await page.locator('.wander-bug').click({ force: true, timeout: 5000 });
    await expect(page.locator('[role="status"][aria-live="polite"]')).toHaveText('+1 HEAL');
    // The visible label is hidden from assistive tech, so it is not read twice.
    await expect(page.locator('.toast')).toHaveAttribute('aria-hidden', 'true');
  });
});

test.describe('bug layer on a phone', () => {
  test.use({ viewport: { width: 375, height: 812 } });
  test('a flying bug never makes the page scroll sideways', async ({ page }) => {
    await page.goto('/?bug=blue');
    await expect(page.locator('.wander-bug')).toBeVisible({ timeout: 5000 });
    const host = await page.locator('.bug-host').evaluate((el) => {
      const s = getComputedStyle(el);
      return { position: s.position, overflow: s.overflow, pointer: s.pointerEvents };
    });
    expect(host).toEqual({ position: 'fixed', overflow: 'hidden', pointer: 'none' });
    for (let i = 0; i < 6; i++) {
      await page.waitForTimeout(400);
      const o = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(o).toBeLessThanOrEqual(0);
    }
  });
});
