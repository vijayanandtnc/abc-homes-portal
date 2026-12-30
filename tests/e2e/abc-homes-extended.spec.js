import { test, expect } from '@playwright/test';
import {
  APP_URL,
  BROKER_PIN,
  SEL,
  installNetworkGuards,
  unlockBroker,
} from './support/portal.js';

test.describe('ABC Homes Extended Unique UX Flows', () => {
  test.beforeEach(async ({ page }) => {
    await installNetworkGuards(page);
  });

  test('delete mandate removes card and decrements KPI', async ({ page }) => {
    await unlockBroker(page, BROKER_PIN);
    const cards = page.locator(SEL.listingCard);
    const initialCards = await cards.count();
    expect(initialCards).toBeGreaterThan(0);

    const beforeKpi = Number(await page.locator(SEL.kpiListings).first().textContent());
    const deleteBtn = cards.first().locator(SEL.deleteMandateBtn).first();
    await expect(deleteBtn).toBeVisible();
    await deleteBtn.click();

    await expect(cards).toHaveCount(initialCards - 1);
    await expect(page.locator(SEL.kpiListings).first()).toHaveText(String(Math.max(0, beforeKpi - 1)));
  });

  test('lightbox keyboard navigation closes on Escape', async ({ page }) => {
    await page.goto(`${APP_URL}#/client/c1`);
    const lightbox = page.locator(SEL.lightboxModal).first();
    await expect(lightbox).toBeAttached();

    await page.evaluate(() => {
      document.querySelector('[data-testid="lightbox-modal"]')?.classList.add('open');
    });
    await expect(lightbox).toHaveClass(/open/);

    await page.keyboard.press('Escape');
    await expect(lightbox).not.toHaveClass(/open/);
  });

  test('brochure live preview and HTML download trigger', async ({ page }) => {
    await page.goto(`${APP_URL}#/client/c1`);
    const quoteInput = page.locator(SEL.brQuoteInput).first();
    await expect(quoteInput).toBeVisible();
    await quoteInput.fill('Prime sea-facing mandate');
    await expect(page.locator(SEL.brochureCanvas).first()).toContainText('Prime sea-facing mandate');

    const downloadBtn = page.locator(SEL.downloadHtmlBtn).first();
    await expect(downloadBtn).toBeVisible();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      downloadBtn.click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/\.html$/i);
  });

  test('buyer profile funding split syncs and loads via hash route', async ({ page }) => {
    await page.goto(`${APP_URL}#/client/c1`);
    const nameInput = page.locator(SEL.prefName).first();
    await expect(nameInput).toBeVisible();

    await nameInput.fill('Aarav Mehta');
    await page.fill(SEL.prefChequePct, '70');
    await page.fill(SEL.prefCashPct, '30');
    await page.click(SEL.saveProfileBtn);

    await page.reload();
    await expect(page.locator(SEL.prefName).first()).toHaveValue('Aarav Mehta');
    await expect(page.locator(SEL.prefChequePct).first()).toHaveValue('70');
    await expect(page.locator(SEL.prefCashPct).first()).toHaveValue('30');
  });
});
