import { test, expect } from '@playwright/test';
import {
  APP_URL,
  SEL,
  installNetworkGuards,
  closeModal,
} from './support/portal.js';

test.describe('ABC Homes Extended Unique UX Flows', () => {
  test.beforeEach(async ({ page }) => {
    await installNetworkGuards(page);
  });

  test('brochure live preview and HTML download trigger', async ({ page }) => {
    await page.goto(`${APP_URL}#/client/c1`);

    const firstCard = page.locator(SEL.listingCard).first();
    await expect(firstCard).toBeVisible();
    await firstCard.getByRole('button', { name: /brochure/i }).click();

    const quoteInput = page.locator(SEL.brQuoteInput).first();
    await expect(quoteInput).toBeVisible();
    await quoteInput.fill('Prime sea-facing mandate');

    const brochureCanvas = page.locator(SEL.brochureCanvas).first();
    await expect(brochureCanvas).toContainText('Prime sea-facing mandate');

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.locator(SEL.downloadHtmlBtn).first().click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/\.html$/i);

    await closeModal(page, '#brochureModal');
  });
});
