import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addDaysIso,
  calculateDocumentTotals,
  formatDateId,
  formatRupiah,
  getEffectiveStatus,
  parseGoogleSheetsUrl,
  validateAppsScriptUrl,
} from './businessMath.ts';

test('formatRupiah formats positive and negative IDR amounts with dot separators', () => {
  assert.equal(formatRupiah(3500000), 'Rp 3.500.000');
  assert.equal(formatRupiah(-125000), '-Rp 125.000');
  assert.equal(formatRupiah(0), 'Rp 0');
});

test('calculateDocumentTotals computes subtotal, percent/nominal discount, PPN, and total', () => {
  const res = calculateDocumentTotals(
    [
      { description: 'Website Company Profile', qty: 1, unit: 'paket', price: 3500000 },
      { description: 'Domain & Hosting', qty: 2, unit: 'tahun', price: 1000000 },
      { description: '', qty: 1, unit: 'paket', price: 500000 },
    ],
    'percent',
    10,
    11
  );

  assert.equal(res.items.length, 2);
  assert.equal(res.subtotal, 5500000);
  assert.equal(res.discountPct, 10);
  assert.equal(res.discountAmt, 550000);
  assert.equal(res.taxPct, 11);
  assert.equal(res.taxAmt, 544500);
  assert.equal(res.total, 5494500);
});

test('getEffectiveStatus flags unpaid past-due sent/partial invoices as Overdue', () => {
  assert.equal(
    getEffectiveStatus(
      { Type: 'Invoice', Status: 'Sent', Balance: 500000, DueDate: '2026-11-01' },
      '2026-11-29'
    ),
    'Overdue'
  );
  assert.equal(
    getEffectiveStatus(
      { Type: 'Invoice', Status: 'Paid', Balance: 0, DueDate: '2026-11-01' },
      '2026-11-29'
    ),
    'Paid'
  );
});

test('formatDateId and addDaysIso handle Indonesian dates reliably', () => {
  assert.equal(formatDateId('2026-11-29'), '29 Nov 2026');
  assert.equal(addDaysIso('2026-11-29', 14), '2026-12-13');
});

test('validateAppsScriptUrl enforces https and script.google.com /exec allowlist', () => {
  const valid = validateAppsScriptUrl(
    'https://script.google.com/macros/s/AKfycbxTestDeployment123/exec'
  );
  assert.equal(valid.ok, true);

  const ssrf = validateAppsScriptUrl('http://127.0.0.1:8080/macros/s/abc/exec');
  assert.equal(ssrf.ok, false);

  const wrongHost = validateAppsScriptUrl('https://evil.example.com/macros/s/abc/exec');
  assert.equal(wrongHost.ok, false);

  const nonExec = validateAppsScriptUrl('https://script.google.com/macros/s/abc/dev');
  assert.equal(nonExec.ok, false);
});

test('parseGoogleSheetsUrl extracts spreadsheet ID safely and rejects invalid hosts', () => {
  const full = parseGoogleSheetsUrl(
    'https://docs.google.com/spreadsheets/d/1ffS3smxKrQjGCUrJSfHpuqXlpbiSFM04CqammMWy5sE/edit#gid=0'
  );
  assert.equal(full.ok, true);
  if (full.ok) {
    assert.equal(full.spreadsheetId, '1ffS3smxKrQjGCUrJSfHpuqXlpbiSFM04CqammMWy5sE');
  }

  const rawId = parseGoogleSheetsUrl('1ffS3smxKrQjGCUrJSfHpuqXlpbiSFM04CqammMWy5sE');
  assert.equal(rawId.ok, true);

  const evil = parseGoogleSheetsUrl('https://evil.example.com/spreadsheets/d/1ffS3smxKrQjGCUrJSfHpuqXlpbiSFM04CqammMWy5sE/edit');
  assert.equal(evil.ok, false);

  const http = parseGoogleSheetsUrl('http://docs.google.com/spreadsheets/d/1ffS3smxKrQjGCUrJSfHpuqXlpbiSFM04CqammMWy5sE/edit');
  assert.equal(http.ok, false);
});
