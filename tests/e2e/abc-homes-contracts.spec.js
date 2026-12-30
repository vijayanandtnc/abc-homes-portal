import { test, expect } from '@playwright/test';
import {
  APP_URL,
  BROKER_PIN,
  STORAGE_KEYS,
  SEL,
  installNetworkGuards,
  unlockBroker,
  closeModal,
  toggleCompareCards,
} from './support/portal.js';

test.describe('ABC Homes Canonical Contract & Resilience Suite', () => {
  test.beforeEach(async ({ page }) => {
    await installNetworkGuards(page);
  });

  test('auth boundary: rejects wrong PIN and persists custom PIN', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));

    await page.goto(`${APP_URL}#/broker`);
    await page.fill(SEL.brokerPinInput, '9999');
    await page.click(SEL.unlockBrokerBtn);
    await expect(page.locator(SEL.brokerPinInput).first()).toBeVisible();

    await unlockBroker(page, BROKER_PIN);
    await page.click(SEL.connectSheetBtn);
    await page.fill(SEL.cfgPinInput, '4321');
    await page.click(SEL.saveConnectBtn);

    await page.reload();
    await page.fill(SEL.brokerPinInput, BROKER_PIN);
    await page.click(SEL.unlockBrokerBtn);
    await expect(page.locator(SEL.brokerPinInput).first()).toBeVisible();

    await unlockBroker(page, '4321');
    await expect(page.locator(SEL.kpiListings).first()).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('compare & pitch contract: respects cap and omits broker-only markers', async ({ page }) => {
    await page.goto(`${APP_URL}#/client/c1`);
    const attempted = await toggleCompareCards(page, 4);
    expect(attempted).toBeGreaterThan(0);

    const expectedCount = Math.min(attempted, 3);
    await expect(page.locator(SEL.compareCount).first()).toHaveText(`${expectedCount} selected`);

    await page.click(SEL.compareSideBySideBtn);
    await expect(page.locator(`${SEL.compareModal}.open`).first()).toBeVisible();
    await closeModal(page, SEL.compareModal);

    await page.click(SEL.pitchDeckBtn);
    await expect(page.locator(`${SEL.pitchModal}.open`).first()).toBeVisible();
    await expect(page.locator(SEL.pitchBody).locator(SEL.brokerTermsMarker)).toHaveCount(0);
    await closeModal(page, SEL.pitchModal);

    await page.click(SEL.compareClearBtn);
    await expect(page.locator(SEL.compareBar).first()).not.toHaveClass(/show/);
    await expect(page.locator(SEL.compareCount).first()).toHaveText(/0\b/);
  });

  test('calculators invariant: finite outputs for UC GST and zero-loan EMI', async ({ page }) => {
    await page.goto(`${APP_URL}#/client/c1`);
    await page.click(SEL.openValuationBtn);
    await page.fill(SEL.valAge, '30');
    await page.selectOption(SEL.valAreaType, 'builtup');
    await expect(page.locator(SEL.valAgeRule).first()).toContainText('25+');
    await closeModal(page, SEL.valuationModal);

    await page.click(SEL.openCostSheetBtn);
    await page.selectOption(SEL.csType, 'uc');
    await page.fill(SEL.csLtv, '0');
    await expect(page.locator(SEL.csEmi).first()).toHaveText('₹0/mo');
    await closeModal(page, SEL.costSheetModal);
  });

  test('storage & sync resilience: recovers from corrupt localStorage and 500 snapshot', async ({ page }) => {
    const failToken = 'FAIL_TEST';
    await page.addInitScript(
      ({ keys, token }) => {
        localStorage.setItem(keys.portal, '{broken-json');
        localStorage.setItem(
          keys.config,
          JSON.stringify({
            scriptUrl: `https://script.google.com/macros/s/${token}/exec`,
            pin: '1234',
          })
        );
      },
      { keys: STORAGE_KEYS, token: failToken }
    );

    await installNetworkGuards(page, { failEndpointToken: failToken });

    await page.goto(`${APP_URL}#/client/c1`);
    const before = Number(await page.locator(SEL.kpiListings).first().textContent());
    expect(before).toBeGreaterThan(0);

    await page.click(SEL.connectSheetBtn);
    await page.click(SEL.pullSnapshotBtn);
    await expect(page.locator(SEL.kpiListings).first()).toHaveText(String(before));
  });

  test('viewport invariant: no horizontal overflow at 390x844', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${APP_URL}#/client/c1`);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(overflow).toBe(false);
  });
});