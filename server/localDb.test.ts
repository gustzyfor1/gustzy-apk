import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { LocalBusinessDb } from './localDb.ts';

function withTempDb(fn: (db: LocalBusinessDb) => void): void {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gustzy-test-'));
  const file = path.join(dir, 'db.json');
  try {
    const db = new LocalBusinessDb(file);
    fn(db);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test('first-run admin claim unlocks session and enforces one-time claim', () => {
  withTempDb((db) => {
    assert.equal(db.hasLocalAdmin(), false);

    assert.throws(() => {
      db.claimFirstAdmin({ username: 'admin', name: 'Owner', password: 'admin' });
    }, /minimal 6 karakter/);

    assert.throws(() => {
      db.claimFirstAdmin({ username: 'gustzy.owner', name: 'Owner', password: 'gustzy.owner' });
    }, /lebih kuat/);

    const { token, user } = db.claimFirstAdmin({
      username: 'gustzy.owner',
      name: 'Gustzy Pratama',
      email: 'owner@gustzy.id',
      password: 'StrongPassword99!',
    });

    assert.equal(user.role, 'Admin');
    assert.equal(db.hasLocalAdmin(), true);
    assert.equal(db.verifySession(token).username, 'gustzy.owner');

    assert.throws(() => {
      db.claimFirstAdmin({
        username: 'attacker',
        name: 'Attacker',
        password: 'AnotherPassword123',
      });
    }, /sudah dibuat/);
  });
});

test('document creation, partial payment, full payment, and quotation conversion work end-to-end', () => {
  withTempDb((db) => {
    const { token } = db.claimFirstAdmin({
      username: 'owner',
      name: 'Owner',
      password: 'SecurePassword#1',
    });

    const client = db.handle('clients.save', token, {
      Name: 'Budi Santoso',
      Company: 'PT Maju Jaya',
      Email: 'budi@majujaya.co.id',
    }) as { ID: string };

    const inv = db.handle('docs.save', token, {
      type: 'Invoice',
      clientId: client.ID,
      date: '2026-11-29',
      dueDate: '2026-12-13',
      subject: 'Pembuatan Website',
      discountType: 'nominal',
      discountValue: 0,
      taxPct: 11,
      status: 'Sent',
      items: [{ description: 'Company Profile', qty: 1, unit: 'paket', price: 1000000 }],
    }) as { id: string; number: string };

    assert.match(inv.number, /^INV-202611-\d{4}$/);

    // Record partial payment (Rp 500.000 of Rp 1.110.000)
    db.handle('payments.add', token, {
      docId: inv.id,
      date: '2026-11-29',
      amount: 500000,
      method: 'Transfer Bank',
      reference: 'TRF-01',
    });

    let detail = db.handle('docs.get', token, { id: inv.id }) as {
      doc: { Status: string; Paid: number; Balance: number; Total: number };
    };
    assert.equal(detail.doc.Total, 1110000);
    assert.equal(detail.doc.Paid, 500000);
    assert.equal(detail.doc.Balance, 610000);
    assert.equal(detail.doc.Status, 'Partial');

    // Record remaining payment
    db.handle('payments.add', token, {
      docId: inv.id,
      date: '2026-11-30',
      amount: 610000,
      method: 'QRIS',
    });

    detail = db.handle('docs.get', token, { id: inv.id }) as {
      doc: { Status: string; Paid: number; Balance: number; Total: number };
    };
    assert.equal(detail.doc.Balance, 0);
    assert.equal(detail.doc.Status, 'Paid');

    // Quotation conversion
    const qt = db.handle('docs.save', token, {
      type: 'Quotation',
      clientId: client.ID,
      date: '2026-11-29',
      dueDate: '2026-12-13',
      subject: 'Penawaran POS',
      discountType: 'nominal',
      discountValue: 0,
      taxPct: 11,
      status: 'Accepted',
      items: [{ description: 'POS Retail', qty: 1, unit: 'paket', price: 2000000 }],
    }) as { id: string };

    const converted = db.handle('docs.convert', token, { id: qt.id }) as { id: string; number: string };
    assert.match(converted.number, /^INV-/);
    const qtAfter = db.handle('docs.get', token, { id: qt.id }) as { doc: { Status: string } };
    assert.equal(qtAfter.doc.Status, 'Converted');
  });
});

test('importPublicSnapshot loads Sheet data and verifies Code.gs SHA-256 passwords', () => {
  withTempDb((db) => {
    const salt = 'test-salt-123';
    const sha256Hex = crypto
      .createHash('sha256')
      .update(`${salt}:SheetPass#2026`, 'utf8')
      .digest('hex');
    const counts = db.importPublicSnapshot({
      spreadsheetId: '1ffS3smxKrQjGCUrJSfHpuqXlpbiSFM04CqammMWy5sE',
      spreadsheetUrl: 'https://docs.google.com/spreadsheets/d/1ffS3smxKrQjGCUrJSfHpuqXlpbiSFM04CqammMWy5sE/edit',
      title: 'Gustzy',
      syncedTabs: ['Settings', 'Users', 'Clients', 'Services', 'Documents', 'Items', 'Payments', 'Logs'],
      missingTabs: [],
      settings: {
        CompanyName: 'Gustzy Official',
        Address: 'KOTA SERANG, BANTEN 42115',
        Phone: '085199809374',
      },
      users: [
        {
          ID: 'U-SHEET-1',
          Username: 'muhamad gusti',
          Name: 'Pemilik Gustzy',
          Email: '',
          Role: 'Admin',
          PasswordHash: sha256Hex,
          Salt: salt,
          Active: true,
          CreatedAt: '2026-11-26 11:59:50',
          LastLogin: '',
        },
      ],
      clients: [],
      services: [
        {
          ID: 'SE1',
          Category: 'Website',
          Name: 'Landing Page',
          Description: '1 halaman',
          Unit: 'paket',
          Price: 150000,
          Active: true,
        },
      ],
      documents: [],
      items: [],
      payments: [],
      logs: [],
    });

    assert.equal(counts.services, 1);
    assert.equal(counts.users, 1);
    assert.equal(db.hasLocalAdmin(), true);
    assert.equal(db.publicInfo().name, 'Gustzy Official');
    assert.equal(db.publicSettings().Address, 'KOTA SERANG, BANTEN 42115');

    const loginRes = db.handle('login', null, {
      username: 'Muhamad Gusti',
      password: 'SheetPass#2026',
    }) as { token: string; user: { name: string; role: string } };
    assert.equal(loginRes.user.name, 'Pemilik Gustzy');
    assert.equal(loginRes.user.role, 'Admin');
  });
});

