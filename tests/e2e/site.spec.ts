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
