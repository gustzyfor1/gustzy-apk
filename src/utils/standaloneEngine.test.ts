import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { sha256Hex } from './sha256';
import { StandaloneEngine, createMemoryStorage } from './standaloneEngine';

test('pure TS sha256Hex matches Node crypto SHA-256 across edge cases', () => {
  const vectors = [
    '',
    'abc',
    'salt123:rahasiaKu#2026',
    'Halo Gustzy Official — Web & Mobile 🚀',
    'a'.repeat(200),
  ];
  for (const v of vectors) {
    const expected = crypto.createHash('sha256').update(v, 'utf8').digest('hex');
    assert.equal(sha256Hex(v), expected);
  }
});

test('StandaloneEngine runs full business lifecycle offline without any cloud server', async () => {
  const storage = createMemoryStorage();
  const engine = new StandaloneEngine(storage);

  assert.equal(engine.getConnectionStatus().mode, 'local');
  assert.equal(engine.hasLocalAdmin(), false);

  const setup = engine.claimLocalAdmin({
    username: 'gusti.admin',
    name: 'Muhamad Gusti',
    email: 'gusti@example.com',
    password: 'PasswordKuat#99',
  });
  assert.equal(setup.user.role, 'Admin');
  assert.ok(setup.token.length >= 32);

  // Reload from same localStorage backing store (simulates reopening mobile APK)
  const reopened = new StandaloneEngine(storage);
  assert.equal(reopened.hasLocalAdmin(), true);

  const loginRes = (await reopened.rpc('login', null, {
    username: 'gusti.admin',
    password: 'PasswordKuat#99',
  })) as { token: string; user: { username: string; role: string } };
  assert.equal(loginRes.user.username, 'gusti.admin');

  const clientRes = (await reopened.rpc('clients.save', loginRes.token, {
    Name: 'Budi Santoso',
    Company: 'PT Mandiri Maju',
    Email: 'budi@mandirimaju.id',
  })) as { ID: string };
  assert.ok(clientRes.ID.startsWith('C-'));

  const clients = (await reopened.rpc('clients.list', loginRes.token, {})) as { Company: string }[];
  assert.ok(clients.some((c) => c.Company === 'PT Mandiri Maju'));

  const docRes = (await reopened.rpc('docs.save', loginRes.token, {
    type: 'Invoice',
    clientId: clientRes.ID,
    date: '2026-11-29',
    dueDate: '2026-12-13',
    subject: 'Pengembangan Aplikasi APK',
    discountType: 'nominal',
    discountValue: 0,
    taxPct: 11,
    status: 'Sent',
    items: [{ description: 'Build Android APK', qty: 1, unit: 'paket', price: 10000000 }],
  })) as { id: string; number: string };
  assert.ok(docRes.id.startsWith('D-'));

  await reopened.rpc('payments.add', loginRes.token, {
    docId: docRes.id,
    date: '2026-11-29',
    amount: 11100000,
    method: 'Transfer Bank',
  });

  const detail = (await reopened.rpc('docs.get', loginRes.token, { id: docRes.id })) as {
    doc: { Status: string; Balance: number };
  };
  assert.equal(detail.doc.Status, 'Paid');
  assert.equal(detail.doc.Balance, 0);
});

test('StandaloneEngine connects directly to public Google Sheet and verifies Code.gs SHA-256 user', async () => {
  const storage = createMemoryStorage();
  const salt = 'sheetSalt99';
  const pwHash = crypto.createHash('sha256').update(`${salt}:SheetPass123`, 'utf8').digest('hex');

  const mockFetch = async (url: string) => {
    if (url.includes('/htmlview')) {
      return new Response('<html><title>Gustzy Official - Google Sheets</title></html>', {
        status: 200,
        headers: { 'content-type': 'text/html' },
      });
    }
    const sheet = new URL(url).searchParams.get('sheet');
    if (sheet === 'Settings') {
      return new Response('"Key","Value"\n"CompanyName","Gustzy Mobile Sheet"', {
        status: 200,
        headers: { 'content-type': 'text/csv' },
      });
    }
    if (sheet === 'Users') {
      return new Response(
        `"ID","Username","Name","Email","Role","PasswordHash","Salt","Active","CreatedAt","LastLogin"\n` +
          `"U-1","owner.sheet","Owner Sheet","owner@gustzy.id","Admin","${pwHash}","${salt}","true","2026-01-01",""`,
        { status: 200, headers: { 'content-type': 'text/csv' } }
      );
    }
    return new Response('"Key","Value"\n"CompanyName","Gustzy Mobile Sheet"', {
      status: 200,
      headers: { 'content-type': 'text/csv' },
    });
  };

  const engine = new StandaloneEngine(storage, mockFetch as typeof fetch);
  const res = await engine.connectPublicGoogleSheet(
    'https://docs.google.com/spreadsheets/d/1ffS3smxKrQjGCUrJSfHpuqXlpbiSFM04CqammMWy5sE/edit',
    null
  );
  assert.equal(res.connection.mode, 'sheets-public');
  assert.equal(res.publicInfo.name, 'Gustzy Mobile Sheet');

  const login = (await engine.rpc('login', null, {
    username: 'owner.sheet',
    password: 'SheetPass123',
  })) as { token: string; user: { role: string } };
  assert.equal(login.user.role, 'Admin');
});
