import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { STORAGE_KEY } from '../../src/lib/progress';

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

test('home shows every level inside its world', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('a.level-tile')).toHaveCount(roomFiles.length);
  for (let i = 0; i < roomTitles.length; i++) {
    const world = page.locator(`section.world[aria-labelledby="world-${roomTracks[i]}"]`);
    const tile = world
      .locator('a.level-tile')
      .filter({ has: page.getByRole('heading', { name: roomTitles[i], exact: true }) });
    await expect(tile).toHaveCount(1);
    await expect(tile).toHaveAttribute('href', roomPaths[i]);
  }
  for (const n of [1, 2, 3, 4, 5, 6]) {
    await expect(page.getByRole('heading', { level: 2, name: new RegExp(`^World ${n} `) })).toHaveCount(1);
  }
  await expect(page.locator('.note')).toContainText('chapters of Real-World Bug Hunting');
  await expect(page.locator('.site-footer')).toContainText('Peter Yaworski (No Starch Press, 2019)');
});

test('the continue button starts at level 1 and moves on once it is cleared', async ({ page }) => {
  await page.goto('/');
  const cont = page.getByTestId('continue');
  await expect(cont).toHaveText('▶ START');
  await expect(cont).toHaveAttribute('href', '/rooms/basics/');

  const basics = roomFiles.find((f) => f.endsWith('-basics.mdx'))!;
  await page.evaluate(
    ([key, ids]) => localStorage.setItem(key, JSON.stringify({ basics: ids })),
    [STORAGE_KEY, questionIds(basics)] as const,
  );
  await page.reload();
  await expect(cont).toHaveText('▶ CONTINUE: LEVEL 2');
  await expect(cont).toHaveAttribute('href', '/rooms/open-redirect/');
  const tile = page.locator('a.level-tile[href="/rooms/basics/"]');
  await tile.scrollIntoViewIfNeeded();
  await expect(tile.locator('[data-stars="3"]')).toHaveCount(1);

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
  await page.goto('/');
  await page.evaluate(([key, value]) => localStorage.setItem(key, value), [STORAGE_KEY, JSON.stringify(all)] as const);
  await page.reload();
  const cont = page.getByTestId('continue');
  await expect(cont).toHaveText('▶ PLAY AGAIN');
  await expect(cont).toHaveAttribute('href', '/rooms/basics/');
  await expect(page.getByTestId('hud')).toContainText('19/19 cleared');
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
  await expect(page.locator('.progress-block.is-new')).toHaveCount(1);
  await expect(page.getByTestId('room-progress')).toHaveText('1 of 4 questions solved');

  await page.reload();
  await hydrated(page, form);
  await expect(page.locator(form).getByText('Correct ✓')).toBeVisible();
  await expect(page.locator(form).getByText('Correct ✓')).not.toBeFocused();
  await expect(page.getByTestId('room-progress')).toHaveText('1 of 4 questions solved');
  await expect(page.locator('.progress-block.is-new')).toHaveCount(0);
});

test('a wrong answer is rejected and not saved', async ({ page }) => {
  await page.goto('/rooms/open-redirect/quiz/');
  const form = 'form[data-question="location-header"]';
  await hydrated(page, form);
  await page.locator(form).getByRole('textbox').fill('Referer');
  await page.locator(form).getByRole('button', { name: 'Enter' }).click();
  await expect(page.locator(form).getByText('Not quite — try again.')).toBeVisible();
  await expect(page.getByTestId('room-progress')).toHaveText('0 of 4 questions solved');

  await page.reload();
  await hydrated(page, form);
  await expect(page.locator(form).getByText('Correct ✓')).toHaveCount(0);
  await expect(page.getByTestId('room-progress')).toHaveText('0 of 4 questions solved');
  expect(await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)).toBeNull();
});

test('Reveal answer leaves the question unsolved', async ({ page }) => {
  await page.goto('/rooms/open-redirect/quiz/');
  const form = 'form[data-question="location-header"]';
  await hydrated(page, form);
  await page.locator(form).getByRole('button', { name: 'Reveal answer' }).click();
  await expect(page.locator(form).getByText('Answer:')).toBeVisible();
  await expect(page.locator(form).getByText('Location', { exact: true })).toBeVisible();
  await expect(page.getByTestId('room-progress')).toHaveText('0 of 4 questions solved');
  expect(await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)).toBeNull();
});

test('the top bar counts XP and cleared levels', async ({ page }) => {
  await page.goto('/rooms/open-redirect/quiz/');
  const hud = page.getByTestId('hud');
  await expect(hud).toContainText('XP 00000');
  await expect(hud).toContainText('0/19 cleared');
  const form = 'form[data-question="location-header"]';
  await hydrated(page, form);
  await page.locator(form).getByRole('textbox').fill('Location');
  await page.locator(form).getByRole('button', { name: 'Enter' }).click();
  await expect(hud).toContainText('XP 00100');
  const xpItem = hud.locator('.hud-item').first();
  await expect(xpItem.locator('.sr-only')).toHaveText('100 XP');
  await expect(xpItem.locator('[aria-hidden="true"]')).toHaveText('XP 00100');
});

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
  await page.evaluate(
    ([key, ids]) => localStorage.setItem(key, JSON.stringify({ reports: ids })),
    [STORAGE_KEY, questionIds(roomFiles.find((f) => f.endsWith('-reports.mdx'))!)] as const,
  );
  await page.reload();
  await expect(page.getByTestId('level-clear').getByRole('link', { name: '▶ BACK TO MAP' })).toHaveAttribute('href', '/');
});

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

const XSS_ANSWERS: Record<string, string> = {
  'entity-lt': '&lt;',
  'stored-name': 'stored',
  'js-breakout': "'",
  httponly: 'HttpOnly',
};

async function clearXss(page: Page) {
  for (const [id, answer] of Object.entries(XSS_ANSWERS)) {
    const form = `form[data-question="${id}"]`;
    await hydrated(page, form);
    await page.locator(form).getByRole('textbox').fill(answer);
    await page.locator(form).getByRole('button', { name: 'Enter' }).click();
    await expect(page.locator(form).getByText('Correct ✓')).toBeVisible();
  }
}

test('clearing a level shows LEVEL CLEAR, three stars and the next level', async ({ page }) => {
  await page.goto('/rooms/xss/quiz/');
  await expect(page.getByTestId('level-clear')).toHaveCount(0);
  await clearXss(page);
  const panel = page.getByTestId('level-clear');
  await expect(panel).toBeVisible();
  await expect(panel).toHaveClass(/is-fresh/);
  await expect(page.locator('.level-clear-wrap [aria-live="polite"]')).toHaveText('Level clear! You earned 400 XP.');
  await expect(panel.getByText('+400 XP')).toBeVisible();
  await expect(panel.getByRole('link', { name: '▶ NEXT: LEVEL 8' })).toHaveAttribute('href', '/rooms/template-injection/');
  await expect(page.getByTestId('hud')).toContainText('XP 00400');
  await expect(page.locator('.level-strip [data-stars="3"]')).toHaveCount(1);

  await page.reload();
  await expect(page.getByTestId('level-clear')).toBeVisible();
  await expect(page.getByTestId('level-clear')).not.toHaveClass(/is-fresh/);
  await expect(page.locator('.level-clear-wrap [aria-live="polite"]')).toHaveText('');
});

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });
  test('map tiles appear without rising', async ({ page }) => {
    await page.goto('/');
    expect(await page.locator('a.level-tile').first().evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
  });
  test('the sky is a still picture', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('canvas.sky')).toHaveAttribute('data-still', '');
  });
  test('level clear appears without any animation', async ({ page }) => {
    await page.goto('/rooms/xss/quiz/');
    await clearXss(page);
    const panel = page.getByTestId('level-clear');
    await expect(panel).toBeVisible();
    await expect(panel.locator('.level-clear-sparkle')).toBeHidden();
    const name = await panel.locator('.level-clear-star').first().evaluate((el) => getComputedStyle(el).animationName);
    expect(name).toBe('none');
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
  test('keeps the wordmark, XP and both switches on one row, with no overlap', async ({ page }) => {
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
  });
});

test.describe('top bar on a 320px phone', () => {
  test.use({ viewport: { width: 320, height: 640 } });
  test('the wordmark, HUD and both switches never overlap', async ({ page }) => {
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
  for (const path of ['/', ...roomPaths, ...quizPaths]) {
    test(`no horizontal page scroll on ${path}`, async ({ page }) => {
      await page.goto(path);
      await expect(page.locator('h1').first()).toBeVisible();
      const islands = page.locator('astro-island');
      for (let i = 0; i < (await islands.count()); i++) {
        // astro-island is display:contents (zero-size box), so scroll its rendered child into view instead
        await islands.nth(i).locator('> *').first().scrollIntoViewIfNeeded();
        await expect(islands.nth(i)).not.toHaveAttribute('ssr');
      }
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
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
  test('crawls along the map and squashes on click', async ({ page }) => {
    await page.clock.install();
    await page.goto('/');
    await expect(page.locator('.wander-bug')).toHaveCount(0);
    await page.clock.fastForward(20_000);
    const bug = page.locator('.wander-bug');
    await expect(bug).toHaveCount(1);
    await expect(page.locator('.bug-host')).toHaveAttribute('aria-hidden', 'true');
    // Click and inspect in one synchronous round-trip, so the 450 ms squash timer can't remove it first.
    const state = await bug.evaluate((b) => {
      // Pause the crawl mid-screen and check the bug is really what a click at its position would hit.
      const crawl = b.getAnimations().find((a) => (a as CSSAnimation).animationName.startsWith('bug-crawl'))!;
      crawl.pause();
      crawl.currentTime = 8000;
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
