import { test, expect } from '@playwright/test';
import {
  APP_URL,
  BROKER_PIN,
  SEL,
  installNetworkGuards,
  unlockBroker,
  closeModal,
} from './support/portal.js';

test.describe('ABC Homes Core Smoke & Journey Suite', () => {
  test.beforeEach(async ({ page }) => {
    await installNetworkGuards(page);
  });

  test('broker unlock and KPI visibility', async ({ page }) => {
    await unlockBroker(page, BROKER_PIN);
    await expect(page.locator(SEL.kpiListings).first()).toBeVisible();
    await expect(page.locator(SEL.kpiPending).first()).toBeVisible();
  });

  test('client valuation and cost sheet smoke flow', async ({ page }) => {
    await page.goto(`${APP_URL}#/client/c1`);
    await page.click(SEL.openValuationBtn);
    await expect(page.locator(`${SEL.valuationModal}.open`).first()).toBeVisible();
    await closeModal(page, SEL.valuationModal);

    await page.click(SEL.openCostSheetBtn);
    await expect(page.locator(`${SEL.costSheetModal}.open`).first()).toBeVisible();
    await closeModal(page, SEL.costSheetModal);
  });
});