/**
 * ABC Homes — Curated Mumbai Real Estate Portal (Buy & Rent)
 * Bound Google Apps Script Backend (Full Updated Code.gs)
 *
 * Includes:
 *  - Auto-creation of Locations, Listings, Submissions, Customers, Inquiries, AuditLog
 *  - Buy & Rent schema support (transactionType, monthlyRent, depositMonths, leaseTermMonths, furnishing)
 *  - Server-side overwrite guard on syncAll (requires confirmOverwrite: true)
 *  - Automatic tab backups before syncAll overwrites
 *
 * Actions supported:
 *  - GET  ?action=snapshot
 *  - POST { action: 'syncAll', confirmOverwrite: true, listings, submissions, locations, customers, inquiries }
 *  - POST { action: 'upsertListing', listing }
 *  - POST { action: 'deleteListing', id }
 *  - POST { action: 'submitSellerListing', submission }
 *  - POST { action: 'approveSubmission', submissionId, listing }
 *  - POST { action: 'rejectSubmission', submissionId }
 *  - POST { action: 'upsertLocality', locality, localities }
 *  - POST { action: 'upsertCustomer', customer }
 *  - POST { action: 'createInquiry', inquiry }
 */

const SHEETS = {
  LOCATIONS: 'Locations',
  LISTINGS: 'Listings',
  SUBMISSIONS: 'Submissions',
  CUSTOMERS: 'Customers',
  INQUIRIES: 'Inquiries',
  AUDIT: 'AuditLog'
};

const HEADERS = {
  [SHEETS.LOCATIONS]: ['id', 'name', 'zone', 'baseRate', 'metro', 'commute', 'json'],
  [SHEETS.LISTINGS]: [
    'id', 'transactionType', 'title', 'location', 'bhk', 'area', 'floor', 'age',
    'priceCr', 'monthlyRent', 'depositMonths', 'leaseTermMonths', 'furnishing',
    'facing', 'ocReady', 'brokeragePct', 'cobrokePct', 'reraId', 'mandateExpiry',
    'status', 'json'
  ],
  [SHEETS.SUBMISSIONS]: [
    'id', 'transactionType', 'title', 'location', 'bhk', 'area', 'floor', 'age',
    'priceCr', 'monthlyRent', 'depositMonths', 'leaseTermMonths', 'furnishing',
    'facing', 'ocReady', 'reraId', 'status', 'json'
  ],
  [SHEETS.CUSTOMERS]: [
    'id', 'name', 'intent', 'budgetCr', 'maxMonthlyRent', 'minBhk', 'minCarpet',
    'phone', 'email', 'nationality', 'loanPlanning', 'json'
  ],
  [SHEETS.INQUIRIES]: [
    'id', 'listingId', 'listingTitle', 'clientName', 'type', 'phone', 'note',
    'status', 'createdAt', 'json'
  ],
  [SHEETS.AUDIT]: ['at', 'actor', 'action', 'detail']
};

function getSs() {
  return SpreadsheetApp.getActiveSpreadsheet();
}

function ensureSheet(name) {
  const ss = getSs();
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.appendRow(HEADERS[name]);
    sh.setFrozenRows(1);
  } else if (sh.getLastRow() === 0) {
    sh.appendRow(HEADERS[name]);
    sh.setFrozenRows(1);
  }
  return sh;
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function rowFromObj(sheetName, obj) {
  return HEADERS[sheetName].map(col => {
    if (col === 'json') return JSON.stringify(obj);
    const val = obj[col];
    return val === undefined || val === null ? '' : val;
  });
}

function readAllJson(sheetName) {
  const sh = ensureSheet(sheetName);
  const lastRow = sh.getLastRow();
  if (lastRow < 2) return [];
  const headers = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  const jsonIdx = headers.indexOf('json');
  const rows = sh.getRange(2, 1, lastRow - 1, sh.getLastColumn()).getValues();
  return rows.map(r => {
    if (jsonIdx >= 0 && r[jsonIdx]) {
      try { return JSON.parse(r[jsonIdx]); } catch (e) {}
    }
    const obj = {};
    headers.forEach((h, i) => { obj[h] = r[i]; });
    return obj;
  });
}

function replaceAll(sheetName, items) {
  const sh = ensureSheet(sheetName);
  const lastRow = sh.getLastRow();
  if (lastRow > 1) sh.getRange(2, 1, lastRow - 1, sh.getMaxColumns()).clearContent();
  if (!items || !items.length) return;
  const rows = items.map(item => rowFromObj(sheetName, item));
  sh.getRange(2, 1, rows.length, HEADERS[sheetName].length).setValues(rows);
}

function backupBeforeOverwrite(sheetName) {
  const ss = getSs();
  const src = ss.getSheetByName(sheetName);
  if (!src || src.getLastRow() < 2) return;

  const stamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyyMMdd_HHmmss');
  const backupName = ('Backup_' + sheetName + '_' + stamp).slice(0, 99);
  const copy = src.copyTo(ss);
  copy.setName(backupName);
}

function upsertById(sheetName, obj) {
  const sh = ensureSheet(sheetName);
  const id = String(obj.id || '');
  const lastRow = sh.getLastRow();
  const rowVals = rowFromObj(sheetName, obj);
  if (lastRow >= 2 && id) {
    const ids = sh.getRange(2, 1, lastRow - 1, 1).getValues().flat().map(String);
    const idx = ids.indexOf(id);
    if (idx >= 0) {
      sh.getRange(idx + 2, 1, 1, rowVals.length).setValues([rowVals]);
      return;
    }
  }
  sh.appendRow(rowVals);
}

function deleteById(sheetName, id) {
  const sh = ensureSheet(sheetName);
  const lastRow = sh.getLastRow();
  if (lastRow < 2) return;
  const ids = sh.getRange(2, 1, lastRow - 1, 1).getValues().flat().map(String);
  const idx = ids.indexOf(String(id));
  if (idx >= 0) sh.deleteRow(idx + 2);
}

function appendAudit(actor, action, detail) {
  const sh = ensureSheet(SHEETS.AUDIT);
  sh.appendRow([new Date().toISOString(), actor || 'Portal', action || '', detail || '']);
}

function doGet(e) {
  const action = (e && e.parameter && e.parameter.action) || 'snapshot';
  if (action === 'snapshot') {
    const auditSh = ensureSheet(SHEETS.AUDIT);
    const auditLast = auditSh.getLastRow();
    const auditLog = auditLast >= 2
      ? auditSh.getRange(2, 1, auditLast - 1, 4).getValues().map(r => ({
          at: r[0], actor: r[1], action: r[2], detail: r[3]
        }))
      : [];
    return jsonResponse({
      ok: true,
      locations: readAllJson(SHEETS.LOCATIONS),
      listings: readAllJson(SHEETS.LISTINGS),
      submissions: readAllJson(SHEETS.SUBMISSIONS),
      customers: readAllJson(SHEETS.CUSTOMERS),
      inquiries: readAllJson(SHEETS.INQUIRIES),
      auditLog
    });
  }
  return jsonResponse({ ok: false, error: 'Unknown action: ' + action });
}

function doPost(e) {
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const action = body.action || '';

    if (action === 'syncAll') {
      if (!body.confirmOverwrite) {
        return jsonResponse({
          ok: false,
          error: 'confirmOverwrite required for syncAll'
        });
      }

      [
        SHEETS.LOCATIONS,
        SHEETS.LISTINGS,
        SHEETS.SUBMISSIONS,
        SHEETS.CUSTOMERS,
        SHEETS.INQUIRIES
      ].forEach(backupBeforeOverwrite);

      if (body.locations) replaceAll(SHEETS.LOCATIONS, body.locations);
      if (body.listings) replaceAll(SHEETS.LISTINGS, body.listings);
      if (body.submissions) replaceAll(SHEETS.SUBMISSIONS, body.submissions);
      if (body.customers) replaceAll(SHEETS.CUSTOMERS, body.customers);
      if (body.inquiries) replaceAll(SHEETS.INQUIRIES, body.inquiries);
      appendAudit('Portal', 'syncAll', 'Backed up tabs & synced full snapshot');
      return jsonResponse({ ok: true });
    }

    if (action === 'upsertListing' && body.listing) {
      upsertById(SHEETS.LISTINGS, body.listing);
      appendAudit('Broker', 'upsertListing', body.listing.title || body.listing.id);
      return jsonResponse({ ok: true });
    }

    if (action === 'deleteListing' && body.id) {
      deleteById(SHEETS.LISTINGS, body.id);
      appendAudit('Broker', 'deleteListing', body.id);
      return jsonResponse({ ok: true });
    }

    if (action === 'submitSellerListing' && body.submission) {
      upsertById(SHEETS.SUBMISSIONS, body.submission);
      appendAudit('Seller/Builder', 'submitSellerListing', body.submission.title || body.submission.id);
      return jsonResponse({ ok: true });
    }

    if (action === 'approveSubmission') {
      if (body.submissionId) {
        const subs = readAllJson(SHEETS.SUBMISSIONS);
        const sub = subs.find(s => s.id === body.submissionId);
        if (sub) {
          sub.status = 'approved';
          upsertById(SHEETS.SUBMISSIONS, sub);
        }
      }
      if (body.listing) upsertById(SHEETS.LISTINGS, body.listing);
      appendAudit('Broker', 'approveSubmission', body.listing?.title || body.submissionId);
      return jsonResponse({ ok: true });
    }

    if (action === 'rejectSubmission' && body.submissionId) {
      const subs = readAllJson(SHEETS.SUBMISSIONS);
      const sub = subs.find(s => s.id === body.submissionId);
      if (sub) {
        sub.status = 'rejected';
        upsertById(SHEETS.SUBMISSIONS, sub);
      }
      appendAudit('Broker', 'rejectSubmission', body.submissionId);
      return jsonResponse({ ok: true });
    }

    if (action === 'upsertLocality') {
      if (body.localities) replaceAll(SHEETS.LOCATIONS, body.localities);
      else if (body.locality) upsertById(SHEETS.LOCATIONS, body.locality);
      appendAudit('Broker', 'upsertLocality', body.locality?.name || 'Matrix updated');
      return jsonResponse({ ok: true });
    }

    if (action === 'upsertCustomer' && body.customer) {
      upsertById(SHEETS.CUSTOMERS, body.customer);
      appendAudit('Client/Broker', 'upsertCustomer', body.customer.name || body.customer.id);
      return jsonResponse({ ok: true });
    }

    if (action === 'createInquiry' && body.inquiry) {
      upsertById(SHEETS.INQUIRIES, body.inquiry);
      appendAudit('Client', 'createInquiry', body.inquiry.listingTitle || body.inquiry.id);
      return jsonResponse({ ok: true });
    }

    return jsonResponse({ ok: false, error: 'Unknown action: ' + action });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  }
}
