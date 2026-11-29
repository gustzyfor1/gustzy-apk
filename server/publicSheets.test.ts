import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchPublicGoogleSheet, parseCsv, type FetchLike } from './publicSheets.ts';

test('parseCsv handles multi-line quoted cells and escaped double quotes', () => {
  const csv = [
    '"Key","Value"',
    '"CompanyName","Gustzy ""Official"""',
    '"Address","KOTA SERANG, BANTEN 42115\nJL KOLONEL TUBAGUS SUWANDI"',
  ].join('\n');

  const rows = parseCsv(csv);
  assert.equal(rows.length, 3);
  assert.deepEqual(rows[0], ['Key', 'Value']);
  assert.deepEqual(rows[1], ['CompanyName', 'Gustzy "Official"']);
  assert.equal(rows[2][1], 'KOTA SERANG, BANTEN 42115\nJL KOLONEL TUBAGUS SUWANDI');
});

test('fetchPublicGoogleSheet imports valid tabs and ignores gviz fallback on missing tabs', async () => {
  const tabCsv: Record<string, string> = {
    Settings: '"Key","Value"\n"CompanyName","Gustzy Official"\n"Phone","085199809374"',
    Users:
      '"ID","Username","Name","Email","Role","PasswordHash","Salt","Active","CreatedAt","LastLogin"\n"U1","admin","Administrator","","Admin","abc","salt1","TRUE","2026-01-01 00:00:00",""',
    Clients:
      '"ID","Name","Company","Email","Phone","Address","NPWP","Notes","CreatedAt","UpdatedAt"\n"C1","Budi","PT Maju","budi@maju.id","0812","","01.2","","",""',
    Services:
      '"ID","Category","Name","Description","Unit","Price","Active"\n"S1","Website","Landing Page","1 halaman","paket","150000","TRUE"',
    Documents:
      '"ID","Number","Type","Date","DueDate","ClientID","ClientName","Subject","Subtotal","DiscountPct","DiscountAmt","TaxPct","TaxAmt","Total","Paid","Balance","Status","Notes","Terms","PdfUrl","PdfId","SourceID","CreatedBy","CreatedAt","UpdatedAt"\n"D1","INV-001","Invoice","2026-11-01","2026-11-15","C1","PT Maju","Web","150000","0","0","11","16500","166500","0","166500","Sent","","","","","","admin","",""',
    Items:
      '"DocID","Line","Description","Qty","Unit","Price","Amount"\n"D1","1","Landing Page","1","paket","150000","150000"',
    Payments:
      '"ID","DocID","Date","Amount","Method","Reference","Note","CreatedBy","CreatedAt"\n',
    // Simulate Google gviz/tq fallback returning Settings CSV when Logs tab is missing
    Logs: '"Key","Value"\n"CompanyName","Gustzy Official"',
  };

  const mockFetch: FetchLike = async (input) => {
    const url = new URL(input);
    if (url.pathname.endsWith('/htmlview')) {
      return new Response('<html><head><title>Gustzy - Google Sheets</title></head></html>', {
        status: 200,
        headers: { 'content-type': 'text/html' },
      });
    }
    const sheet = url.searchParams.get('sheet') || '';
    return new Response(tabCsv[sheet] || '', {
      status: 200,
      headers: { 'content-type': 'text/csv; charset=utf-8' },
    });
  };

  const snap = await fetchPublicGoogleSheet('1ffS3smxKrQjGCUrJSfHpuqXlpbiSFM04CqammMWy5sE', mockFetch);
  assert.equal(snap.title, 'Gustzy');
  assert.equal(snap.settings.CompanyName, 'Gustzy Official');
  assert.equal(snap.users.length, 1);
  assert.equal(snap.clients.length, 1);
  assert.equal(snap.services[0].Price, 150000);
  assert.equal(snap.documents[0].Total, 166500);
  assert.equal(snap.items.length, 1);
  assert.equal(snap.payments.length, 0);
  assert.ok(snap.syncedTabs.includes('Payments'));
  assert.ok(snap.missingTabs.includes('Logs'));
});

test('fetchPublicGoogleSheet rejects private spreadsheet redirects', async () => {
  const mockFetch: FetchLike = async () => {
    return new Response('<html><head><title>Sign in - Google Accounts</title></head></html>', {
      status: 200,
      headers: { 'content-type': 'text/html' },
    });
  };

  await assert.rejects(
    () => fetchPublicGoogleSheet('1ffS3smxKrQjGCUrJSfHpuqXlpbiSFM04CqammMWy5sE', mockFetch),
    /Pribadi/
  );
});

test('fetchPublicGoogleSheet rejects incompatible spreadsheet with no Gustzy tabs', async () => {
  const mockFetch: FetchLike = async (input) => {
    const url = new URL(input);
    if (url.pathname.endsWith('/htmlview')) {
      return new Response('<html><head><title>Random Budget - Google Sheets</title></head></html>', {
        status: 200,
        headers: { 'content-type': 'text/html' },
      });
    }
    return new Response('"Month","Expense"\n"Jan","500"', {
      status: 200,
      headers: { 'content-type': 'text/csv' },
    });
  };

  await assert.rejects(
    () => fetchPublicGoogleSheet('1ffS3smxKrQjGCUrJSfHpuqXlpbiSFM04CqammMWy5sE', mockFetch),
    /skema Gustzy Official/
  );
});
