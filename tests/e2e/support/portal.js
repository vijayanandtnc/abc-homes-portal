export const APP_URL = process.env.APP_URL || 'http://127.0.0.1:4173/index.html';
export const BROKER_PIN = process.env.BROKER_PIN || '1234';

export const STORAGE_KEYS = {
  portal: process.env.PORTAL_STORAGE_KEY || 'abc_homes_portal_v4',
  config: process.env.CONFIG_STORAGE_KEY || 'abc_homes_cfg_v4',
};

// Canonical data-testid selectors (no #id or text fallbacks to prevent copy/CSS churn)
export const SEL = {
  brokerPinInput: '[data-testid="broker-pin-input"]',
  unlockBrokerBtn: '[data-testid="unlock-broker-btn"]',
  connectSheetBtn: '[data-testid="connect-sheet-btn"]',
  cfgPinInput: '[data-testid="cfg-pin-input"]',
  saveConnectBtn: '[data-testid="save-connect-btn"]',
  pullSnapshotBtn: '[data-testid="pull-snapshot-btn"]',
  kpiListings: '[data-testid="kpi-listings"]',
  kpiPending: '[data-testid="kpi-pending"]',
  listingCard: '[data-testid="listing-card"]',
  compareToggle: '[data-testid="compare-toggle"]',
  compareCount: '[data-testid="compare-count"]',
  compareBar: '[data-testid="compare-bar"]',
  compareClearBtn: '[data-testid="compare-clear-btn"]',
  compareSideBySideBtn: '[data-testid="compare-side-by-side"]',
  pitchDeckBtn: '[data-testid="pitch-deck-btn"]',
  compareModal: '[data-testid="compare-modal"]',
  pitchModal: '[data-testid="pitch-modal"]',
  pitchBody: '[data-testid="pitch-body"]',
  modalCloseBtn: '[data-testid="modal-close-btn"]',
  lightboxModal: '[data-testid="lightbox-modal"]',
  brochureCanvas: '[data-testid="brochure-canvas"]',
  brQuoteInput: '[data-testid="br-quote"]',
  downloadHtmlBtn: '[data-testid="download-html"]',
  prefChequePct: '[data-testid="pref-cheque-pct"]',
  prefCashPct: '[data-testid="pref-cash-pct"]',
  prefName: '[data-testid="pref-name"]',
  saveProfileBtn: '[data-testid="save-profile-btn"]',
  openValuationBtn: '[data-testid="open-valuation-btn"]',
  valuationModal: '[data-testid="valuation-modal"]',
  valAge: '[data-testid="val-age"]',
  valAreaType: '[data-testid="val-area-type"]',
  valAgeRule: '[data-testid="val-age-rule"]',
  openCostSheetBtn: '[data-testid="open-cost-sheet-btn"]',
  costSheetModal: '[data-testid="cost-sheet-modal"]',
  csType: '[data-testid="cs-type"]',
  csLtv: '[data-testid="cs-ltv"]',
  csEmi: '[data-testid="cs-emi"]',
  deleteMandateBtn: '[data-testid="delete-mandate-btn"]',
  brokerTermsMarker: '[data-testid="broker-terms-marker"]',
};

export async function installNetworkGuards(page, { failEndpointToken = null } = {}) {
  await page.route('**/*', (route) => {
    const url = route.request().url();
    if (url.startsWith('http://127.0.0.1') || url.startsWith('http://localhost') || url.startsWith('file:')) {
      return route.continue();
    }
    if (failEndpointToken && url.includes(failEndpointToken)) {
      return route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ ok: false, error: 'Simulated backend failure' }),
      });
    }
    if (url.includes('script.google.com')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true, mocked: true }),
      });
    }
    return route.abort();
  });
}

export async function unlockBroker(page, pin = BROKER_PIN) {
  await page.goto(`${APP_URL}#/broker`);
  await page.fill(SEL.brokerPinInput, pin);
  await page.click(SEL.unlockBrokerBtn);
}

export async function closeModal(page, modalSelector) {
  const modal = page.locator(modalSelector).first();
  await modal.locator(SEL.modalCloseBtn).first().click();
}

export async function toggleCompareCards(page, maxClicks = 4) {
  const cards = page.locator(SEL.listingCard);
  const cardCount = await cards.count();
  const clicked = new Set();

  for (let i = 0; i < cardCount && clicked.size < maxClicks; i++) {
    const btn = cards.nth(i).locator(SEL.compareToggle).first();
    if (await btn.count()) {
      await btn.click();
      clicked.add(i);
    }
  }
  return clicked.size;
}