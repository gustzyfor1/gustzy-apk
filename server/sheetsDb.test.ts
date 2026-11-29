import test from 'node:test';
import assert from 'node:assert/strict';
import { SHEETS_SCHEMA, SheetsBusinessDb, type FetchLike } from './sheetsDb.ts';

function createMockSheetsServer() {
  const spreadsheetTitle = 'Gustzy Billing Master';
  const tabs: Record<string, { sheetId: number; rows: unknown[][] }> = {};
  let nextSheetId = 100;

  const mockFetch: FetchLike = async (input, init) => {
    const url = new URL(input);
    const method = (init?.method || 'GET').toUpperCase();
    const body = init?.body ? JSON.parse(String(init.body)) : null;

    const jsonResponse = (status: number, data: unknown) =>
      new Response(JSON.stringify(data), {
        status,
        headers: { 'Content-Type': 'application/json' },
      });

    // Metadata inspection
    if (method === 'GET' && url.pathname.match(/\/spreadsheets\/[^/]+$/)) {
      return jsonResponse(200, {
        properties: { title: spreadsheetTitle },
        sheets: Object.entries(tabs).map(([title, info]) => ({
          properties: { sheetId: info.sheetId, title },
        })),
      });
    }

    // batchUpdate (addSheet / deleteDimension)
    if (method === 'POST' && url.pathname.endsWith(':batchUpdate') && !url.pathname.endsWith('/values:batchUpdate')) {
      for (const req of body.requests || []) {
        if (req.addSheet) {
          const title = req.addSheet.properties.title;
          if (!tabs[title]) {
            tabs[title] = { sheetId: nextSheetId++, rows: [] };
          }
        } else if (req.deleteDimension) {
          const { sheetId, startIndex, endIndex } = req.deleteDimension.range;
          const entry = Object.values(tabs).find((t) => t.sheetId === sheetId);
          if (entry) {
            entry.rows.splice(startIndex, endIndex - startIndex);
          }
        }
      }
      return jsonResponse(200, { replies: [] });
    }

    // values:batchGet
    if (method === 'GET' && url.pathname.endsWith('/values:batchGet')) {
      const ranges = url.searchParams.getAll('ranges');
      return jsonResponse(200, {
        valueRanges: ranges.map((r) => {
          const match = r.match(/^'(.+)'!/);
          const tab = match ? match[1].replace(/''/g, "'") : r.split('!')[0];
          return { range: r, values: tabs[tab]?.rows || [] };
        }),
      });
    }

    // values:batchUpdate
    if (method === 'POST' && url.pathname.endsWith('/values:batchUpdate')) {
      for (const item of body.data || []) {
        const match = item.range.match(/^'(.+)'!([A-Z]+)(\d+)/);
        if (match) {
          const tab = match[1].replace(/''/g, "'");
          const startRow = Number(match[3]) - 1;
          const target = tabs[tab];
          if (target) {
            item.values.forEach((row: unknown[], idx: number) => {
              target.rows[startRow + idx] = row;
            });
          }
        }
      }
      return jsonResponse(200, { responses: [] });
    }

    // values append
    if (method === 'POST' && url.pathname.includes('/values/') && url.pathname.endsWith(':append')) {
      const rawRange = decodeURIComponent(url.pathname.split('/values/')[1].replace(':append', ''));
      const match = rawRange.match(/^'(.+)'!/);
      const tab = match ? match[1].replace(/''/g, "'") : rawRange.split('!')[0];
      if (!tabs[tab]) tabs[tab] = { sheetId: nextSheetId++, rows: [] };
      for (const row of body.values || []) {
        tabs[tab].rows.push(row);
      }
      return jsonResponse(200, { updates: {} });
    }

    // values PUT (single row update)
    if (method === 'PUT' && url.pathname.includes('/values/')) {
      const rawRange = decodeURIComponent(url.pathname.split('/values/')[1]);
      const match = rawRange.match(/^'(.+)'!([A-Z]+)(\d+)/);
      if (match) {
        const tab = match[1].replace(/''/g, "'");
        const rowIdx = Number(match[3]) - 1;
        if (tabs[tab] && body.values?.[0]) {
          tabs[tab].rows[rowIdx] = body.values[0];
        }
      }
      return jsonResponse(200, {});
    }

    return jsonResponse(404, { error: { message: 'Not found' } });
  };

  return { tabs, mockFetch };
}

test('SheetsBusinessDb inspects empty sheet, initializes tabs & seeds, saves client, invoice, and payment', async () => {
  const { tabs, mockFetch } = createMockSheetsServer();
  tabs.Sheet1 = { sheetId: 0, rows: [] };

  const db = new SheetsBusinessDb(mockFetch);
  const spreadsheetId = '1ffS3smxKrQjGCUrJSfHpuqXlpbiSFM04CqammMWy5sE';
  const token = 'fake-oauth-token';
  const googleUser = { sub: 'g-1', email: 'gustzy@example.com', name: 'Gustzy Pratama' };

  const inspectBefore = await db.inspectSpreadsheet(spreadsheetId, token);
  assert.equal(inspectBefore.title, 'Gustzy Billing Master');
  assert.equal(inspectBefore.missingTabs.length, Object.keys(SHEETS_SCHEMA).length);

  const inspectAfter = await db.initializeSpreadsheet(spreadsheetId, token);
  assert.equal(inspectAfter.missingTabs.length, 0);
  assert.ok(tabs.Services.rows.length > 5);
  assert.ok(tabs.Settings.rows.length > 5);

  // Save a client
  const clientRes = (await db.handle('clients.save', spreadsheetId, token, googleUser, {
    Name: 'Sinta Wijaya',
    Company: 'PT Sinar Digital',
    Email: 'sinta@sinardigital.id',
  })) as { ID: string };
  assert.ok(clientRes.ID);

  // Save an invoice
  const docRes = (await db.handle('docs.save', spreadsheetId, token, googleUser, {
    type: 'Invoice',
    clientId: clientRes.ID,
    date: '2026-11-29',
    dueDate: '2026-12-13',
    subject: 'Pengembangan Sistem Kasir',
    discountType: 'nominal',
    discountValue: 0,
    taxPct: 11,
    status: 'Sent',
    items: [{ description: 'POS System', qty: 1, unit: 'paket', price: 10000000 }],
  })) as { id: string; number: string };
  assert.match(docRes.number, /^INV-202611-\d{4}$/);

  // Partial payment
  await db.handle('payments.add', spreadsheetId, token, googleUser, {
    docId: docRes.id,
    date: '2026-11-29',
    amount: 5000000,
    method: 'Transfer Bank',
    reference: 'BCA-001',
  });

  const detail = (await db.handle('docs.get', spreadsheetId, token, googleUser, {
    id: docRes.id,
  })) as {
    doc: { Total: number; Paid: number; Balance: number; Status: string };
    items: { Description: string }[];
    payments: { Amount: number }[];
  };
  assert.equal(detail.doc.Total, 11100000);
  assert.equal(detail.doc.Paid, 5000000);
  assert.equal(detail.doc.Balance, 6100000);
  assert.equal(detail.doc.Status, 'Partial');
  assert.equal(detail.items.length, 1);
  assert.equal(detail.payments.length, 1);

  // Dashboard reflects live data
  const dash = (await db.handle('dashboard', spreadsheetId, token, googleUser, {})) as {
    kpi: { billed: number; received: number; outstanding: number; clientCount: number };
  };
  assert.equal(dash.kpi.billed, 11100000);
  assert.equal(dash.kpi.received, 5000000);
  assert.equal(dash.kpi.outstanding, 6100000);
  assert.equal(dash.kpi.clientCount, 1);
});
