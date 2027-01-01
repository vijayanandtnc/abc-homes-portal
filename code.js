const SHEETS = {
  LOCATIONS: 'Locations',
  LISTINGS: 'Listings',
  SUBMISSIONS: 'Submissions',
  CUSTOMERS: 'Customers',
  INQUIRIES: 'Inquiries',
  ASSOCIATIONS: 'Associations',
  AUDIT: 'AuditLog'
};

const HEADERS = {
  [SHEETS.LOCATIONS]: ['id', 'name', 'zone', 'baseRate', 'metro', 'commute', 'json'],
  [SHEETS.LISTINGS]: [
    'id', 'transactionType', 'title', 'location', 'bhk', 'area', 'floor', 'age',
    'isJodi', 'jodiConfig', 'jodiStatus', 'combinedCarpetArea',
    'priceCr', 'monthlyRent', 'depositMonths', 'leaseTermMonths', 'furnishing',
    'facing', 'ocReady', 'brokeragePct', 'cobrokePct', 'reraId', 'mandateExpiry',
    'status', 'json'
  ],
  [SHEETS.SUBMISSIONS]: [
    'id', 'transactionType', 'title', 'location', 'bhk', 'area', 'floor', 'age',
    'isJodi', 'jodiConfig', 'jodiStatus', 'combinedCarpetArea',
    'priceCr', 'monthlyRent', 'depositMonths', 'leaseTermMonths', 'furnishing',
    'facing', 'ocReady', 'reraId', 'status', 'json'
  ],
  [SHEETS.CUSTOMERS]: [
    'id', 'name', 'intent', 'budgetCr', 'maxMonthlyRent', 'minBhk', 'minCarpet',
    'jodiPreference', 'jodiRequireCombined',
    'phone', 'email', 'nationality', 'loanPlanning', 'json'
  ],
  [SHEETS.INQUIRIES]: ['id', 'listingId', 'buyerName', 'type', 'phone', 'note', 'createdAt', 'json'],
  [SHEETS.ASSOCIATIONS]: ['id', 'jodiMatchingMode', 'jodiConfigs', 'jodiBonusScore', 'json'],
  [SHEETS.AUDIT]: ['timestamp', 'action', 'actor', 'entityId', 'summary', 'json']
};

const MAX_BACKUPS_PER_SHEET = 5;

function getSpreadsheet_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('SHEET_ID');
  return id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
}

function ensureSheet_(ss, name) {
  let sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  const expected = HEADERS[name] || ['id', 'json'];
  if (sh.getLastRow() === 0) {
    sh.appendRow(expected);
  } else {
    const current = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
    if (expected.some((h, i) => current[i] !== h)) {
      sh.getRange(1, 1, 1, expected.length).setValues([expected]);
    }
  }
  return sh;
}

function readAllJson(sheetName) {
  const ss = getSpreadsheet_();
  const sh = ensureSheet_(ss, sheetName);
  const lastRow = sh.getLastRow();
  if (lastRow < 2) return [];
  const headers = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  const jsonIdx = headers.indexOf('json');
  const rows = sh.getRange(2, 1, lastRow - 1, headers.length).getValues();
  return rows
    .filter(r => r.some(v => v !== '' && v !== null))
    .map(r => {
      if (jsonIdx >= 0 && r[jsonIdx]) {
        try { return JSON.parse(r[jsonIdx]); } catch (e) {}
      }
      const obj = {};
      headers.forEach((h, i) => { if (h && h !== 'json') obj[h] = r[i]; });
      return obj;
    });
}

function rowFromObj_(sheetName, obj) {
  const headers = HEADERS[sheetName] || ['id', 'json'];
  return headers.map(h => {
    if (h === 'json') return JSON.stringify(obj || {});
    if (h === 'jodiConfigs' && Array.isArray(obj[h])) return obj[h].join(', ');
    const val = obj[h];
    return val === undefined || val === null ? '' : val;
  });
}

function upsertById_(sheetName, obj) {
  const ss = getSpreadsheet_();
  const sh = ensureSheet_(ss, sheetName);
  const headers = HEADERS[sheetName];
  const idIdx = headers.indexOf('id');
  const targetId = String(obj.id || '');
  const rowData = rowFromObj_(sheetName, obj);

  if (targetId && sh.getLastRow() >= 2) {
    const ids = sh.getRange(2, idIdx + 1, sh.getLastRow() - 1, 1).getValues().flat();
    const matchRow = ids.findIndex(v => String(v) === targetId);
    if (matchRow >= 0) {
      sh.getRange(matchRow + 2, 1, 1, headers.length).setValues([rowData]);
      return;
    }
  }
  sh.appendRow(rowData);
}

function deleteById_(sheetName, id) {
  const ss = getSpreadsheet_();
  const sh = ensureSheet_(ss, sheetName);
  const headers = HEADERS[sheetName];
  const idIdx = headers.indexOf('id');
  if (sh.getLastRow() < 2 || idIdx < 0) return;
  const ids = sh.getRange(2, idIdx + 1, sh.getLastRow() - 1, 1).getValues().flat();
  for (let i = ids.length - 1; i >= 0; i--) {
    if (String(ids[i]) === String(id)) sh.deleteRow(i + 2);
  }
}

function backupBeforeOverwrite_(ss, sheetName) {
  const sh = ss.getSheetByName(sheetName);
  if (!sh || sh.getLastRow() < 2) return;
  const stamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'Asia/Kolkata', 'yyyyMMdd_HHmmss');
  const backupName = `Backup_${sheetName}_${stamp}`.slice(0, 99);
  sh.copyTo(ss).setName(backupName);

  const prefix = `Backup_${sheetName}_`;
  const backups = ss.getSheets()
    .map(s => s.getName())
    .filter(n => n.startsWith(prefix))
    .sort()
    .reverse();
  backups.slice(MAX_BACKUPS_PER_SHEET).forEach(oldName => {
    const oldSh = ss.getSheetByName(oldName);
    if (oldSh) ss.deleteSheet(oldSh);
  });
}

function replaceAll(sheetName, items) {
  const ss = getSpreadsheet_();
  backupBeforeOverwrite_(ss, sheetName);
  const sh = ensureSheet_(ss, sheetName);
  const headers = HEADERS[sheetName];
  if (sh.getLastRow() >= 2) {
    sh.getRange(2, 1, sh.getLastRow() - 1, sh.getMaxColumns()).clearContent();
  }
  const list = Array.isArray(items) ? items : [];
  if (!list.length) return;
  const rows = list.map(item => rowFromObj_(sheetName, item));
  sh.getRange(2, 1, rows.length, headers.length).setValues(rows);
}

function appendAudit_(action, entityId, summary) {
  upsertById_(SHEETS.AUDIT, {
    id: 'aud_' + Date.now(),
    timestamp: new Date().toISOString(),
    action,
    actor: 'portal',
    entityId: entityId || '',
    summary: summary || ''
  });
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  const action = (e && e.parameter && e.parameter.action) || 'snapshot';
  if (action === 'snapshot') {
    return jsonResponse_({
      ok: true,
      associations: readAllJson(SHEETS.ASSOCIATIONS),
      locations: readAllJson(SHEETS.LOCATIONS),
      listings: readAllJson(SHEETS.LISTINGS),
      submissions: readAllJson(SHEETS.SUBMISSIONS),
      customers: readAllJson(SHEETS.CUSTOMERS),
      inquiries: readAllJson(SHEETS.INQUIRIES),
      auditLog: readAllJson(SHEETS.AUDIT)
    });
  }
  return jsonResponse_({ ok: false, error: 'Unknown action' });
}

function doPost(e) {
  try {
    const raw = (e && e.postData && e.postData.contents) || '{}';
    const body = JSON.parse(raw);
    const action = body.action || 'syncAll';

    if (action === 'syncAll') {
      if (!body.confirmOverwrite) {
        return jsonResponse_({ ok: false, error: 'confirmOverwrite required' });
      }
      if (body.associations) {
        const assocList = Array.isArray(body.associations)
          ? body.associations
          : [Object.assign({ id: 'default' }, body.associations)];
        replaceAll(SHEETS.ASSOCIATIONS, assocList);
      }
      if (body.locations) replaceAll(SHEETS.LOCATIONS, body.locations);
      if (body.listings) replaceAll(SHEETS.LISTINGS, body.listings);
      if (body.submissions) replaceAll(SHEETS.SUBMISSIONS, body.submissions);
      if (body.customers) replaceAll(SHEETS.CUSTOMERS, body.customers);
      if (body.inquiries) replaceAll(SHEETS.INQUIRIES, body.inquiries);
      appendAudit_('syncAll', 'snapshot', 'Full snapshot synced');
      return jsonResponse_({ ok: true });
    }

    if (action === 'upsertAssociations' && body.associations) {
      const item = Object.assign({ id: 'default' }, body.associations);
      upsertById_(SHEETS.ASSOCIATIONS, item);
      appendAudit_('upsertAssociations', item.id, 'Updated Jodi/association rules');
      return jsonResponse_({ ok: true });
    }

    if (action === 'upsertListing' && body.listing) {
      upsertById_(SHEETS.LISTINGS, body.listing);
      appendAudit_('upsertListing', body.listing.id, body.listing.title || '');
      return jsonResponse_({ ok: true });
    }

    if (action === 'deleteListing' && body.id) {
      deleteById_(SHEETS.LISTINGS, body.id);
      appendAudit_('deleteListing', body.id, 'Deleted listing');
      return jsonResponse_({ ok: true });
    }

    if (action === 'submitSellerListing' && body.submission) {
      upsertById_(SHEETS.SUBMISSIONS, body.submission);
      appendAudit_('submitSellerListing', body.submission.id, body.submission.title || '');
      return jsonResponse_({ ok: true });
    }

    if (action === 'approveSubmission' && body.submissionId) {
      const subs = readAllJson(SHEETS.SUBMISSIONS).map(s =>
        s.id === body.submissionId ? Object.assign({}, s, { status: 'approved' }) : s
      );
      replaceAll(SHEETS.SUBMISSIONS, subs);
      if (body.listing) upsertById_(SHEETS.LISTINGS, body.listing);
      appendAudit_('approveSubmission', body.submissionId, 'Approved submission');
      return jsonResponse_({ ok: true });
    }

    if (action === 'upsertCustomer' && body.customer) {
      upsertById_(SHEETS.CUSTOMERS, body.customer);
      appendAudit_('upsertCustomer', body.customer.id, body.customer.name || '');
      return jsonResponse_({ ok: true });
    }

    return jsonResponse_({ ok: false, error: 'Unsupported action' });
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err && err.message || err) });
  }
}
