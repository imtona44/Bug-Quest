import { readdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

const roomPaths = readdirSync('src/content/rooms')
  .filter((f) => f.endsWith('.mdx'))
  .map((f) => `/rooms/${f.replace(/\.mdx$/, '').replace(/^\d+-/, '')}/`);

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
  await expect(page.getByTestId('room-progress')).toHaveText('0 of 4 questions solved');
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

  await page.reload();
  await hydrated(page, form);
  await expect(page.locator(form).getByText('Correct ✓')).toHaveCount(0);
  await expect(page.getByTestId('room-progress')).toHaveText('0 of 4 questions solved');
  expect(await page.evaluate(() => localStorage.getItem('bhr-progress-v1'))).toBeNull();
});

test('Reveal answer leaves the question unsolved', async ({ page }) => {
  await page.goto('/rooms/open-redirect/');
  const form = 'form[data-question="location-header"]';
  await hydrated(page, form);
  await page.locator(form).getByRole('button', { name: 'Reveal answer' }).click();
  await expect(page.locator(form).getByText('Answer:')).toBeVisible();
  await expect(page.locator(form).getByText('Location', { exact: true })).toBeVisible();
  await expect(page.getByTestId('room-progress')).toHaveText('0 of 4 questions solved');
});

test('theme choice survives a reload', async ({ page }) => {
  await page.goto('/');
  await page.locator('.theme-toggle').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test.describe('phone width', () => {
  test.use({ viewport: { width: 375, height: 812 } });
  for (const path of ['/', ...roomPaths]) {
    test(`no horizontal page scroll on ${path}`, async ({ page }) => {
      await page.goto(path);
      await expect(page.locator('h1').first()).toBeVisible();
      const islands = page.locator('astro-island');
      for (let i = 0; i < (await islands.count()); i++) await islands.nth(i).scrollIntoViewIfNeeded();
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
