import type {
  ClientRecord,
  CompanySettings,
  ConnectionStatus,
  DocumentDetailResponse,
  DocumentFull,
  DocumentItem,
  DocumentStatus,
  DocumentSummary,
  DocumentType,
  LogRecord,
  PaymentRecord,
  PublicInfo,
  ReportSummary,
  ServiceRecord,
  SystemCheckItem,
  UserRecord,
  UserRole,
  UserSession,
} from '../types/suite.ts';
import {
  addDaysIso,
  calculateDocumentTotals,
  formatDateId,
  formatRupiah,
  getEffectiveStatus,
  parseGoogleSheetsUrl,
  todayIso,
  validateAppsScriptUrl,
} from './businessMath.ts';
import { GAS_DOPOST_SNIPPET, SPREADSHEET_ID, buildGasCodeGuide } from './gasTemplateShared.ts';
import { constantTimeEqualHex, randomHex, sha256Hex } from './sha256.ts';
import {
  fetchPublicGoogleSheet,
  type FetchLike,
  type PublicSheetSnapshot,
} from './sheetSnapshot.ts';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

interface StoredUser {
  ID: string;
  Username: string;
  Name: string;
  Email: string;
  Role: UserRole;
  PasswordHash: string;
  Salt: string;
  Active: boolean;
  CreatedAt: string;
  LastLogin: string;
}

interface StoredDb {
  version: number;
  settings: Record<string, string>;
  users: StoredUser[];
  clients: ClientRecord[];
  services: ServiceRecord[];
  documents: DocumentFull[];
  items: DocumentItem[];
  payments: PaymentRecord[];
  logs: LogRecord[];
}

type StoredConnectionConfig =
  | {
      mode: 'sheets-public';
      spreadsheetId: string;
      spreadsheetTitle: string;
      spreadsheetUrl: string;
      lastSyncedAt: string;
      syncedTabs: string[];
      updatedAt: string;
    }
  | {
      mode: 'gas';
      appsScriptUrl: string;
      appsScriptSecret?: string;
      updatedAt: string;
    };

interface SessionEntry {
  user: UserSession;
  expiresAt: number;
}

interface FailEntry {
  count: number;
  lockedUntil: number;
}

const DB_STORAGE_KEY = 'gustzy_standalone_db_v1';
const CONN_STORAGE_KEY = 'gustzy_standalone_conn_v1';
const SESSION_TTL_MS = 6 * 60 * 60 * 1000;
const LOCK_TTL_MS = 10 * 60 * 1000;
const MAX_FAILS = 5;

const DEFAULTS: Record<string, string> = {
  CompanyName: 'Gustzy Official',
  Tagline: 'Web Development • Mobile App • POS System',
  Address: 'Jl. Kemang Raya No. 88, Jakarta Selatan',
  Phone: '+62 812-9000-4410',
  Email: 'billing@gustzyofficial.id',
  Website: 'https://gustzyofficial.id',
  TaxId: '01.234.567.8-012.000',
  BankName: 'Bank Central Asia (BCA)',
  BankAccount: '5420-8891-22',
  BankHolder: 'PT Gustzy Official Nusantara',
  InvoicePrefix: 'INV',
  QuotePrefix: 'QT',
  TaxPct: '11',
  DefaultDueDays: '14',
  QuoteValidDays: '14',
  CurrencySymbol: 'Rp',
  DefaultTerms:
    '1. Pembayaran dilakukan paling lambat pada tanggal jatuh tempo.\n' +
    '2. Pengerjaan dimulai setelah pembayaran uang muka (DP) diterima.\n' +
    '3. Pembayaran yang telah dilakukan tidak dapat dikembalikan.\n' +
    '4. Perubahan di luar lingkup yang disepakati dikenakan biaya tambahan.\n' +
    '5. Source code, akses, dan serah terima proyek diberikan setelah pelunasan.',
  DefaultNotes: 'Terima kasih atas kepercayaan Anda kepada Gustzy Official.',
  FooterNote: 'Dokumen ini diterbitkan secara elektronik dan sah tanpa tanda tangan basah.',
  SignerName: 'Gustzy Pratama',
  SignerTitle: 'Managing Director',
  LogoDataUri: '',
};

const EDITABLE_KEYS = Object.keys(DEFAULTS).filter((k) => k !== 'LogoDataUri');

const SERVICES_SEED: [string, string, string, string, number][] = [
  [
    'Website',
    'Website Company Profile',
    'Desain responsif hingga 8 halaman, CMS, SEO dasar, SSL, dan optimasi kecepatan',
    'paket',
    3500000,
  ],
  [
    'Website',
    'Landing Page',
    'Satu halaman konversi tinggi, formulir kontak, integrasi WhatsApp dan analytics',
    'paket',
    1500000,
  ],
  [
    'Website',
    'Toko Online (E-Commerce)',
    'Katalog produk, keranjang, checkout, payment gateway, dan manajemen pesanan',
    'paket',
    9000000,
  ],
  [
    'Aplikasi',
    'Web App Custom',
    'Analisis kebutuhan, desain sistem, pengembangan fullstack, dashboard admin, dan hak akses pengguna',
    'paket',
    15000000,
  ],
  [
    'Aplikasi',
    'Aplikasi Mobile Android',
    'Pengembangan aplikasi Android, integrasi API, dan publikasi Play Store',
    'paket',
    20000000,
  ],
  [
    'Aplikasi',
    'Aplikasi Mobile iOS & Android',
    'Pengembangan lintas platform, push notification, publikasi App Store dan Play Store',
    'paket',
    30000000,
  ],
  [
    'POS',
    'Aplikasi POS Retail / Kasir',
    'Kasir, manajemen stok, laporan penjualan, cetak struk thermal, multi-user dan multi-outlet',
    'paket',
    12500000,
  ],
  [
    'POS',
    'Aplikasi POS Restoran / F&B',
    'Order meja, kitchen display, split bill, stok bahan baku, dan laporan penjualan',
    'paket',
    15000000,
  ],
  [
    'Desain',
    'UI/UX Design',
    'Riset pengguna, wireframe, prototype interaktif, dan design system',
    'paket',
    3000000,
  ],
  [
    'Layanan',
    'Integrasi API & Payment Gateway',
    'Integrasi pembayaran, notifikasi, ekspedisi, atau layanan pihak ketiga',
    'paket',
    5000000,
  ],
  [
    'Layanan',
    'Maintenance & Support Bulanan',
    'Monitoring, backup, perbaikan bug, dan pembaruan keamanan',
    'bulan',
    750000,
  ],
  [
    'Layanan',
    'Domain & Hosting Tahunan',
    'Registrasi domain, hosting SSD, SSL, dan email bisnis',
    'tahun',
    1000000,
  ],
  [
    'Layanan',
    'Pelatihan & Onboarding',
    'Pelatihan penggunaan sistem untuk tim klien beserta dokumentasi',
    'sesi',
    1500000,
  ],
];

const VALID_STATUS: Record<DocumentType, DocumentStatus[]> = {
  Invoice: ['Draft', 'Sent', 'Partial', 'Paid', 'Cancelled'],
  Quotation: ['Draft', 'Sent', 'Accepted', 'Rejected', 'Converted'],
};

function nowStamp(): string {
  const d = new Date();
  const z = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())}:${z(d.getSeconds())}`;
}

function newId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${randomHex(2).toUpperCase()}`;
}

function hashPasswordSha256(password: string, salt: string): string {
  return sha256Hex(`${salt}:${password}`);
}

function verifyPassword(password: string, salt: string, expectedHex: string): boolean {
  const cleanHex = expectedHex.trim().toLowerCase();
  if (!/^[0-9a-f]+$/.test(cleanHex)) return false;
  if (cleanHex.length !== 64) return false;
  return constantTimeEqualHex(hashPasswordSha256(password, salt), cleanHex);
}

function monthKeys(count: number, today: string): string[] {
  const [y, m] = today.split('-').map(Number);
  const out: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(y, m - 1 - i, 1));
    out.push(d.toISOString().slice(0, 7));
  }
  return out;
}

function createInitialDb(): StoredDb {
  const today = todayIso();
  const stamp = nowStamp();
  const ym = today.slice(0, 7).replace('-', '');
  const prevMonthDate = addDaysIso(today, -32);
  const dueSoon = addDaysIso(today, 7);
  const quoteValid = addDaysIso(today, 14);

  const services: ServiceRecord[] = SERVICES_SEED.map((row, idx) => ({
    ID: `S-SEED-${String(idx + 1).padStart(2, '0')}`,
    Category: row[0],
    Name: row[1],
    Description: row[2],
    Unit: row[3],
    Price: row[4],
    Active: true,
  }));

  const clients: ClientRecord[] = [
    {
      ID: 'C-SEED-01',
      Name: 'Raka Mahendra',
      Company: 'PT Nusantara Kopi Sejahtera',
      Email: 'finance@nusantarakopi.co.id',
      Phone: '0812-8800-1122',
      Address: 'Jl. Senopati No. 45, Kebayoran Baru, Jakarta Selatan',
      NPWP: '02.451.889.1-011.000',
      Notes: 'Klien langganan POS Multi-Outlet',
      CreatedAt: stamp,
      UpdatedAt: stamp,
    },
    {
      ID: 'C-SEED-02',
      Name: 'Nadia Kusuma',
      Company: 'CV Arsitek Ruang Kreatif',
      Email: 'nadia@ruangkreatif.id',
      Phone: '0813-4421-7780',
      Address: 'Jl. Braga No. 19, Bandung',
      NPWP: '',
      Notes: 'Proyek Company Profile & Maintenance',
      CreatedAt: stamp,
      UpdatedAt: stamp,
    },
  ];

  const inv1Items: DocumentItem[] = [
    {
      DocID: 'D-SEED-01',
      Line: 1,
      Description: 'Aplikasi POS Restoran / F&B\nOrder meja, kitchen display, split bill, stok bahan baku',
      Qty: 1,
      Unit: 'paket',
      Price: 15000000,
      Amount: 15000000,
    },
    {
      DocID: 'D-SEED-01',
      Line: 2,
      Description: 'Pelatihan & Onboarding Tim Outlet',
      Qty: 2,
      Unit: 'sesi',
      Price: 1500000,
      Amount: 3000000,
    },
  ];

  const inv2Items: DocumentItem[] = [
    {
      DocID: 'D-SEED-02',
      Line: 1,
      Description: 'Website Company Profile\nDesain responsif hingga 8 halaman, CMS, SEO dasar, SSL',
      Qty: 1,
      Unit: 'paket',
      Price: 3500000,
      Amount: 3500000,
    },
    {
      DocID: 'D-SEED-02',
      Line: 2,
      Description: 'Domain & Hosting Tahunan',
      Qty: 1,
      Unit: 'tahun',
      Price: 1000000,
      Amount: 1000000,
    },
  ];

  const qt1Items: DocumentItem[] = [
    {
      DocID: 'D-SEED-03',
      Line: 1,
      Description: 'Web App Custom — Portal Mitra & Inventori',
      Qty: 1,
      Unit: 'paket',
      Price: 15000000,
      Amount: 15000000,
    },
  ];

  const documents: DocumentFull[] = [
    {
      ID: 'D-SEED-01',
      Number: `INV-${prevMonthDate.slice(0, 7).replace('-', '')}-0001`,
      Type: 'Invoice',
      Date: prevMonthDate,
      DueDate: dueSoon,
      ClientID: 'C-SEED-01',
      ClientName: 'PT Nusantara Kopi Sejahtera',
      Subject: 'Implementasi POS Restoran & Pelatihan Outlet',
      Subtotal: 18000000,
      DiscountPct: 0,
      DiscountAmt: 0,
      TaxPct: 11,
      TaxAmt: 1980000,
      Total: 19980000,
      Paid: 10000000,
      Balance: 9980000,
      Status: 'Partial',
      Notes: DEFAULTS.DefaultNotes,
      Terms: DEFAULTS.DefaultTerms,
      PdfUrl: '',
      PdfId: '',
      SourceID: '',
      CreatedBy: 'Sistem',
      CreatedAt: stamp,
      UpdatedAt: stamp,
    },
    {
      ID: 'D-SEED-02',
      Number: `INV-${ym}-0001`,
      Type: 'Invoice',
      Date: today,
      DueDate: addDaysIso(today, 14),
      ClientID: 'C-SEED-02',
      ClientName: 'CV Arsitek Ruang Kreatif',
      Subject: 'Pembuatan Website Company Profile & Domain',
      Subtotal: 4500000,
      DiscountPct: 0,
      DiscountAmt: 0,
      TaxPct: 11,
      TaxAmt: 495000,
      Total: 4995000,
      Paid: 4995000,
      Balance: 0,
      Status: 'Paid',
      Notes: DEFAULTS.DefaultNotes,
      Terms: DEFAULTS.DefaultTerms,
      PdfUrl: '',
      PdfId: '',
      SourceID: '',
      CreatedBy: 'Sistem',
      CreatedAt: stamp,
      UpdatedAt: stamp,
    },
    {
      ID: 'D-SEED-03',
      Number: `QT-${ym}-0001`,
      Type: 'Quotation',
      Date: today,
      DueDate: quoteValid,
      ClientID: 'C-SEED-01',
      ClientName: 'PT Nusantara Kopi Sejahtera',
      Subject: 'Pengembangan Portal Mitra Franchise',
      Subtotal: 15000000,
      DiscountPct: 0,
      DiscountAmt: 0,
      TaxPct: 11,
      TaxAmt: 1650000,
      Total: 16650000,
      Paid: 0,
      Balance: 16650000,
      Status: 'Sent',
      Notes: DEFAULTS.DefaultNotes,
      Terms: DEFAULTS.DefaultTerms,
      PdfUrl: '',
      PdfId: '',
      SourceID: '',
      CreatedBy: 'Sistem',
      CreatedAt: stamp,
      UpdatedAt: stamp,
    },
  ];

  const payments: PaymentRecord[] = [
    {
      ID: 'P-SEED-01',
      DocID: 'D-SEED-01',
      Date: prevMonthDate,
      Amount: 10000000,
      Method: 'Transfer Bank',
      Reference: 'TRF-BCA-90812',
      Note: 'Termin 1 DP 50%',
      CreatedBy: 'Sistem',
      CreatedAt: stamp,
    },
    {
      ID: 'P-SEED-02',
      DocID: 'D-SEED-02',
      Date: today,
      Amount: 4995000,
      Method: 'Transfer Bank',
      Reference: 'TRF-BCA-91004',
      Note: 'Pelunasan penuh',
      CreatedBy: 'Sistem',
      CreatedAt: stamp,
    },
  ];

  return {
    version: 1,
    settings: {
      ...DEFAULTS,
      [`Counter_INV_${ym}`]: '1',
      [`Counter_QT_${ym}`]: '1',
    },
    users: [],
    clients,
    services,
    documents,
    items: [...inv1Items, ...inv2Items, ...qt1Items],
    payments,
    logs: [
      {
        Time: stamp,
        User: 'system',
        Action: 'INIT_DEVICE_DB',
        Detail: 'Inisialisasi database lokal perangkat (mode mandiri tanpa server cloud)',
      },
    ],
  };
}

export function createMemoryStorage(): StorageLike {
  const store = new Map<string, string>();
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
    removeItem: (key) => {
      store.delete(key);
    },
  };
}

function getDefaultStorage(): StorageLike {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // ignore
  }
  return createMemoryStorage();
}

export class StandaloneEngine {
  private readonly storage: StorageLike;
  private readonly fetchImpl: FetchLike;
  private db: StoredDb;
  private sessions = new Map<string, SessionEntry>();
  private fails = new Map<string, FailEntry>();

  constructor(storage: StorageLike = getDefaultStorage(), fetchImpl: FetchLike = fetch) {
    this.storage = storage;
    this.fetchImpl = fetchImpl;
    this.db = this.loadDb();
  }

  private loadDb(): StoredDb {
    try {
      const raw = this.storage.getItem(DB_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as StoredDb;
        if (parsed && typeof parsed === 'object' && parsed.settings) {
          return parsed;
        }
      }
    } catch {
      // fallback to fresh seed
    }
    const fresh = createInitialDb();
    this.persistDb(fresh);
    return fresh;
  }

  private persistDb(target: StoredDb = this.db): void {
    this.storage.setItem(DB_STORAGE_KEY, JSON.stringify(target));
  }

  private readConnection(): StoredConnectionConfig | null {
    try {
      const raw = this.storage.getItem(CONN_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as StoredConnectionConfig;
      if (!parsed || typeof parsed !== 'object') return null;
      if (parsed.mode === 'sheets-public' && parsed.spreadsheetId) return parsed;
      if (parsed.mode === 'gas' && parsed.appsScriptUrl) return parsed;
      return null;
    } catch {
      return null;
    }
  }

  private saveConnection(cfg: StoredConnectionConfig | null): void {
    if (!cfg) {
      this.storage.removeItem(CONN_STORAGE_KEY);
      return;
    }
    this.storage.setItem(CONN_STORAGE_KEY, JSON.stringify(cfg));
  }

  private addLog(user: { username?: string } | null, action: string, detail: string): void {
    this.db.logs.push({
      Time: nowStamp(),
      User: user?.username || '-',
      Action: action,
      Detail: detail,
    });
    if (this.db.logs.length > 500) {
      this.db.logs = this.db.logs.slice(-500);
    }
  }

  hasLocalAdmin(): boolean {
    return this.db.users.some((u) => u.Role === 'Admin' && u.Active);
  }

  getConnectionStatus(): ConnectionStatus {
    const conn = this.readConnection();
    if (conn?.mode === 'sheets-public') {
      return {
        mode: 'sheets-public',
        appsScriptConfigured: false,
        appsScriptHost: '',
        spreadsheetId: conn.spreadsheetId,
        spreadsheetTitle: conn.spreadsheetTitle || 'Google Spreadsheet',
        spreadsheetUrl:
          conn.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${conn.spreadsheetId}/edit`,
        lastSyncedAt: conn.lastSyncedAt || conn.updatedAt,
        syncedTabs: Array.isArray(conn.syncedTabs) ? conn.syncedTabs : [],
        localAdminClaimed: this.hasLocalAdmin(),
        envManaged: false,
      };
    }

    if (conn?.mode === 'gas') {
      let host = '';
      try {
        host = new URL(conn.appsScriptUrl).hostname;
      } catch {
        host = '';
      }
      return {
        mode: 'gas',
        appsScriptConfigured: true,
        appsScriptHost: host,
        spreadsheetId: SPREADSHEET_ID,
        spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${SPREADSHEET_ID}/edit`,
        localAdminClaimed: this.hasLocalAdmin(),
        envManaged: false,
      };
    }

    return {
      mode: 'local',
      appsScriptConfigured: false,
      appsScriptHost: '',
      spreadsheetId: SPREADSHEET_ID,
      spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${SPREADSHEET_ID}/edit`,
      localAdminClaimed: this.hasLocalAdmin(),
      envManaged: false,
    };
  }

  getGasTemplate(): {
    spreadsheetId: string;
    doPostSnippet: string;
    guide: string;
  } {
    return {
      spreadsheetId: SPREADSHEET_ID,
      doPostSnippet: GAS_DOPOST_SNIPPET,
      guide: buildGasCodeGuide(),
    };
  }

  claimLocalAdmin(input: {
    username: string;
    name: string;
    email?: string;
    password: string;
  }): { token: string; user: UserSession } {
    if (this.hasLocalAdmin()) {
      throw new Error('Akun Admin awal sudah dibuat. Silakan login.');
    }
    const username = String(input.username || '').trim().toLowerCase();
    const name = String(input.name || '').trim();
    const email = String(input.email || '').trim();
    const password = String(input.password || '');
    if (!/^[a-z0-9._-]{3,30}$/.test(username)) {
      throw new Error('Username harus 3-30 karakter (huruf kecil, angka, titik, strip, garis bawah).');
    }
    if (!name) throw new Error('Nama lengkap wajib diisi.');
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      throw new Error('Format email tidak valid.');
    }
    if (password.length < 6) throw new Error('Password minimal 6 karakter.');
    if (password === 'admin' || password.toLowerCase() === username) {
      throw new Error('Gunakan password yang lebih kuat (tidak sama dengan username atau "admin").');
    }

    const salt = randomHex(16);
    const userRow: StoredUser = {
      ID: newId('U'),
      Username: username,
      Name: name,
      Email: email,
      Role: 'Admin',
      PasswordHash: hashPasswordSha256(password, salt),
      Salt: salt,
      Active: true,
      CreatedAt: nowStamp(),
      LastLogin: nowStamp(),
    };
    this.db.users.push(userRow);
    const sess: UserSession = {
      id: userRow.ID,
      username: userRow.Username,
      name: userRow.Name,
      role: userRow.Role,
    };
    const token = randomHex(32);
    this.sessions.set(token, { user: sess, expiresAt: Date.now() + SESSION_TTL_MS });
    this.addLog(sess, 'ADMIN_SETUP', `Aktivasi Admin awal (${username})`);
    this.persistDb();
    return { token, user: sess };
  }

  publicSettings(): CompanySettings {
    const out: Record<string, unknown> = {};
    for (const k of EDITABLE_KEYS) {
      out[k] = this.db.settings[k] ?? DEFAULTS[k] ?? '';
    }
    out.HasLogo = Boolean(this.db.settings.LogoDataUri);
    return out as unknown as CompanySettings;
  }

  publicInfo(): PublicInfo {
    return {
      name: this.db.settings.CompanyName || DEFAULTS.CompanyName,
      tagline: this.db.settings.Tagline || DEFAULTS.Tagline,
      logo: this.db.settings.LogoDataUri || '',
    };
  }

  verifySession(token: string | null | undefined): UserSession {
    if (!token) throw new Error('SESSION_EXPIRED');
    const entry = this.sessions.get(token);
    if (!entry || entry.expiresAt < Date.now()) {
      this.sessions.delete(token);
      throw new Error('SESSION_EXPIRED');
    }
    const row = this.db.users.find((u) => u.ID === entry.user.id && u.Active);
    if (!row) {
      this.sessions.delete(token);
      throw new Error('SESSION_EXPIRED');
    }
    entry.user.role = row.Role;
    entry.user.name = row.Name;
    return { ...entry.user };
  }

  importPublicSnapshot(snapshot: PublicSheetSnapshot): {
    clients: number;
    services: number;
    documents: number;
    items: number;
    payments: number;
    users: number;
  } {
    const synced = new Set(snapshot.syncedTabs);
    if (synced.has('Settings')) {
      const existingLogo = this.db.settings.LogoDataUri || '';
      this.db.settings = {
        ...DEFAULTS,
        ...snapshot.settings,
      };
      if (!this.db.settings.LogoDataUri && existingLogo) {
        this.db.settings.LogoDataUri = existingLogo;
      }
    }
    if (synced.has('Clients')) this.db.clients = snapshot.clients;
    if (synced.has('Services')) this.db.services = snapshot.services;
    if (synced.has('Documents')) this.db.documents = snapshot.documents;
    if (synced.has('Items')) this.db.items = snapshot.items;
    if (synced.has('Payments')) this.db.payments = snapshot.payments;
    if (synced.has('Logs')) this.db.logs = snapshot.logs.slice(-500);
    if (synced.has('Users')) {
      const sheetUsernames = new Set(snapshot.users.map((u) => u.Username.toLowerCase()));
      const preservedLocalAdmins = this.db.users.filter(
        (u) => u.Role === 'Admin' && u.Active && !sheetUsernames.has(u.Username.toLowerCase())
      );
      this.db.users = [...snapshot.users, ...preservedLocalAdmins];
    }

    this.addLog(
      { username: 'sync' },
      'SYNC_GOOGLE_SHEET',
      `${snapshot.title} (${snapshot.syncedTabs.length} tab)`
    );
    this.persistDb();

    return {
      clients: this.db.clients.length,
      services: this.db.services.length,
      documents: this.db.documents.length,
      items: this.db.items.length,
      payments: this.db.payments.length,
      users: this.db.users.length,
    };
  }

  private async callGasDirect(
    endpointUrl: string,
    secret: string,
    action: string,
    token: string | null,
    payload: Record<string, unknown>
  ): Promise<unknown> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    try {
      const response = await this.fetchImpl(endpointUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action,
          token: token || undefined,
          payload,
          secret: secret || undefined,
        }),
        redirect: 'follow',
        signal: controller.signal,
      });
      const text = await response.text();
      if (!response.ok) {
        throw new Error(
          `Apps Script merespons HTTP ${response.status}. Pastikan Web App dideploy dengan akses "Anyone".`
        );
      }
      let json: { ok?: boolean; data?: unknown; error?: string };
      try {
        json = JSON.parse(text) as { ok?: boolean; data?: unknown; error?: string };
      } catch {
        throw new Error(
          'Apps Script mengembalikan HTML alih-alih JSON. Tambahkan fungsi doPost(e) lalu deploy ulang Web App.'
        );
      }
      if (typeof json.ok !== 'boolean') {
        throw new Error('Respons Apps Script tidak valid.');
      }
      if (!json.ok) {
        throw new Error(json.error || 'Terjadi kesalahan pada Apps Script.');
      }
      return json.data;
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        throw new Error('Koneksi ke Google Apps Script timeout (melebihi 20 detik).');
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  private async authorizeConnectionChange(token: string | null): Promise<void> {
    const conn = this.readConnection();
    if (conn?.mode === 'gas') {
      if (!token) throw new Error('Login sebagai Admin terlebih dahulu.');
      const boot = (await this.callGasDirect(
        conn.appsScriptUrl,
        conn.appsScriptSecret || '',
        'bootstrap',
        token,
        {}
      )) as { user?: { role?: string } } | undefined;
      if (boot?.user?.role !== 'Admin') {
        throw new Error('Hanya Admin yang dapat mengubah koneksi database.');
      }
      return;
    }
    if (this.hasLocalAdmin()) {
      if (!token) throw new Error('Login sebagai Admin terlebih dahulu.');
      const sess = this.verifySession(token);
      if (sess.role !== 'Admin') {
        throw new Error('Hanya Admin yang dapat mengubah koneksi database.');
      }
    }
  }

  async connectPublicGoogleSheet(url: string, token: string | null) {
    await this.authorizeConnectionChange(token);
    const parsed = parseGoogleSheetsUrl(url);
    if (!parsed.ok) {
      throw new Error(parsed.error);
    }
    const snapshot = await fetchPublicGoogleSheet(parsed.spreadsheetId, this.fetchImpl);
    const counts = this.importPublicSnapshot(snapshot);
    const lastSyncedAt = nowStamp();
    this.saveConnection({
      mode: 'sheets-public',
      spreadsheetId: snapshot.spreadsheetId,
      spreadsheetTitle: snapshot.title,
      spreadsheetUrl: snapshot.spreadsheetUrl,
      lastSyncedAt,
      syncedTabs: snapshot.syncedTabs,
      updatedAt: new Date().toISOString(),
    });
    return {
      connection: this.getConnectionStatus(),
      publicInfo: this.publicInfo(),
      summary: {
        title: snapshot.title,
        syncedTabs: snapshot.syncedTabs,
        missingTabs: snapshot.missingTabs,
        counts,
      },
    };
  }

  async syncPublicGoogleSheet(token: string | null) {
    const conn = this.readConnection();
    if (conn?.mode !== 'sheets-public') {
      throw new Error('Belum ada URL Google Sheets yang terhubung.');
    }
    if (this.hasLocalAdmin()) {
      this.verifySession(token);
    }
    const snapshot = await fetchPublicGoogleSheet(conn.spreadsheetId, this.fetchImpl);
    const counts = this.importPublicSnapshot(snapshot);
    const lastSyncedAt = nowStamp();
    this.saveConnection({
      mode: 'sheets-public',
      spreadsheetId: snapshot.spreadsheetId,
      spreadsheetTitle: snapshot.title,
      spreadsheetUrl: snapshot.spreadsheetUrl,
      lastSyncedAt,
      syncedTabs: snapshot.syncedTabs,
      updatedAt: new Date().toISOString(),
    });
    return {
      connection: this.getConnectionStatus(),
      publicInfo: this.publicInfo(),
      summary: {
        title: snapshot.title,
        syncedTabs: snapshot.syncedTabs,
        missingTabs: snapshot.missingTabs,
        counts,
      },
    };
  }

  async connectAppsScript(url: string, secret: string, token: string | null) {
    await this.authorizeConnectionChange(token);
    const check = validateAppsScriptUrl(url);
    if (!check.ok) {
      throw new Error(check.error);
    }
    const publicInfo = (await this.callGasDirect(
      check.url,
      secret.trim(),
      'publicInfo',
      null,
      {}
    )) as PublicInfo;
    this.saveConnection({
      mode: 'gas',
      appsScriptUrl: check.url,
      appsScriptSecret: secret.trim() || undefined,
      updatedAt: new Date().toISOString(),
    });
    return {
      connection: this.getConnectionStatus(),
      publicInfo,
    };
  }

  async disconnectDatabase(token: string | null): Promise<ConnectionStatus> {
    await this.authorizeConnectionChange(token);
    this.saveConnection(null);
    return this.getConnectionStatus();
  }

  private nextNumber(type: DocumentType, dateStr: string): string {
    const prefix =
      (type === 'Invoice' ? this.db.settings.InvoicePrefix : this.db.settings.QuotePrefix) ||
      (type === 'Invoice' ? 'INV' : 'QT');
    const ym = dateStr.slice(0, 7).replace('-', '');
    const key = `Counter_${prefix}_${ym}`;
    const next = (parseInt(this.db.settings[key] || '0', 10) || 0) + 1;
    this.db.settings[key] = String(next);
    return `${prefix}-${ym}-${String(next).padStart(4, '0')}`;
  }

  private recalcDoc(docId: string): void {
    const doc = this.db.documents.find((d) => d.ID === docId);
    if (!doc) return;
    if (doc.Type !== 'Invoice') {
      doc.Paid = 0;
      doc.Balance = doc.Total;
      return;
    }
    const paid = this.db.payments
      .filter((p) => p.DocID === docId)
      .reduce((sum, p) => sum + p.Amount, 0);
    doc.Paid = paid;
    doc.Balance = Math.max(0, doc.Total - paid);
    if (doc.Status !== 'Cancelled') {
      if (doc.Total > 0 && paid >= doc.Total) doc.Status = 'Paid';
      else if (paid > 0) doc.Status = 'Partial';
      else if (doc.Status === 'Paid' || doc.Status === 'Partial') doc.Status = 'Sent';
    }
  }

  private isLiveInvoice(d: DocumentFull): boolean {
    return d.Type === 'Invoice' && d.Status !== 'Draft' && d.Status !== 'Cancelled';
  }

  async rpc(action: string, token: string | null, payload: Record<string, unknown> = {}): Promise<unknown> {
    const conn = this.readConnection();
    if (conn?.mode === 'gas') {
      return this.callGasDirect(conn.appsScriptUrl, conn.appsScriptSecret || '', action, token, payload);
    }
    return this.handleLocalRpc(action, token, payload, conn);
  }

  handleLocalRpc(
    action: string,
    token: string | null,
    payload: Record<string, unknown> = {},
    conn: StoredConnectionConfig | null = this.readConnection()
  ): unknown {
    if (action === 'publicInfo') return this.publicInfo();

    if (action === 'login') {
      if (!this.hasLocalAdmin()) {
        throw new Error('Akun Admin belum diaktifkan. Selesaikan aktivasi akun terlebih dahulu.');
      }
      const username = String(payload.username || '').trim().toLowerCase();
      const password = String(payload.password || '');
      if (!username || !password) throw new Error('Username dan password wajib diisi.');

      const fail = this.fails.get(username);
      if (fail && fail.lockedUntil > Date.now() && fail.count >= MAX_FAILS) {
        throw new Error('Terlalu banyak percobaan gagal. Coba lagi dalam 10 menit.');
      }

      const u = this.db.users.find((x) => x.Username.toLowerCase() === username && x.Active);
      if (!u || !verifyPassword(password, u.Salt, u.PasswordHash)) {
        const nextCount = (fail && fail.lockedUntil > Date.now() ? fail.count : 0) + 1;
        this.fails.set(username, { count: nextCount, lockedUntil: Date.now() + LOCK_TTL_MS });
        throw new Error('Username atau password salah.');
      }

      this.fails.delete(username);
      const tokenNew = randomHex(32);
      const sess: UserSession = { id: u.ID, username: u.Username, name: u.Name, role: u.Role };
      this.sessions.set(tokenNew, { user: sess, expiresAt: Date.now() + SESSION_TTL_MS });
      u.LastLogin = nowStamp();
      this.addLog(sess, 'LOGIN', '');
      this.persistDb();
      return {
        token: tokenNew,
        user: sess,
        weakPassword: password === 'admin' || password.toLowerCase() === u.Username.toLowerCase(),
      };
    }

    if (action === 'logout') {
      if (token) this.sessions.delete(token);
      return true;
    }

    const user = this.verifySession(token);
    const adminActions = new Set([
      'system.check',
      'docs.delete',
      'payments.delete',
      'settings.save',
      'settings.logo',
      'users.list',
      'users.save',
      'users.delete',
      'logs.list',
    ]);
    if (adminActions.has(action) && user.role !== 'Admin') {
      throw new Error('Akses ditolak. Fitur ini khusus Admin.');
    }

    switch (action) {
      case 'bootstrap':
        return {
          user,
          settings: this.publicSettings(),
          logo: this.db.settings.LogoDataUri || '',
        };

      case 'dashboard': {
        const today = todayIso();
        const inv = this.db.documents.filter((d) => this.isLiveInvoice(d));
        const invIds = new Set(inv.map((d) => d.ID));
        const billed = inv.reduce((s, d) => s + d.Total, 0);
        const received = this.db.payments
          .filter((p) => invIds.has(p.DocID))
          .reduce((s, p) => s + p.Amount, 0);
        const open = inv.filter((d) => d.Balance > 0);
        const overdue = open.filter((d) => getEffectiveStatus(d, today) === 'Overdue');
        const months = monthKeys(6, today).map((k) => ({
          key: k,
          billed: inv.filter((d) => d.Date.slice(0, 7) === k).reduce((s, d) => s + d.Total, 0),
          received: this.db.payments
            .filter((p) => invIds.has(p.DocID) && p.Date.slice(0, 7) === k)
            .reduce((s, p) => s + p.Amount, 0),
        }));
        const slim = (d: DocumentFull): DocumentSummary => ({
          ID: d.ID,
          Number: d.Number,
          Type: d.Type,
          Date: d.Date,
          DueDate: d.DueDate,
          ClientName: d.ClientName,
          Subject: d.Subject,
          Total: d.Total,
          Balance: d.Balance,
          Status: getEffectiveStatus(d, today),
        });
        const recent = [...this.db.documents]
          .sort((a, b) => `${b.CreatedAt}${b.Number}`.localeCompare(`${a.CreatedAt}${a.Number}`))
          .slice(0, 8)
          .map(slim);
        const upcoming = [...open]
          .sort((a, b) => a.DueDate.localeCompare(b.DueDate))
          .slice(0, 6)
          .map(slim);
        return {
          today,
          kpi: {
            billed,
            received,
            outstanding: open.reduce((s, d) => s + d.Balance, 0),
            overdueCount: overdue.length,
            overdueAmount: overdue.reduce((s, d) => s + d.Balance, 0),
            invoiceCount: this.db.documents.filter((d) => d.Type === 'Invoice').length,
            quoteOpen: this.db.documents.filter(
              (d) => d.Type === 'Quotation' && (d.Status === 'Draft' || d.Status === 'Sent')
            ).length,
            clientCount: this.db.clients.length,
          },
          months,
          recent,
          upcoming,
        };
      }

      case 'clients.list': {
        const agg: Record<string, { billed: number; due: number; invoices: number }> = {};
        for (const d of this.db.documents) {
          if (!this.isLiveInvoice(d)) continue;
          const entry = (agg[d.ClientID] ??= { billed: 0, due: 0, invoices: 0 });
          entry.billed += d.Total;
          entry.due += d.Balance;
          entry.invoices += 1;
        }
        return this.db.clients
          .map((c) => ({ ...c, ...(agg[c.ID] || { billed: 0, due: 0, invoices: 0 }) }))
          .sort((a, b) =>
            (a.Company || a.Name).toLowerCase().localeCompare((b.Company || b.Name).toLowerCase())
          );
      }

      case 'clients.save': {
        const name = String(payload.Name || '').trim();
        const company = String(payload.Company || '').trim();
        if (!name && !company) throw new Error('Nama kontak atau nama perusahaan wajib diisi.');
        const email = String(payload.Email || '').trim();
        if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
          throw new Error('Format email tidak valid.');
        }
        const stamp = nowStamp();
        const patch = {
          Name: name,
          Company: company,
          Email: email,
          Phone: String(payload.Phone || '').trim(),
          Address: String(payload.Address || '').trim(),
          NPWP: String(payload.NPWP || '').trim(),
          Notes: String(payload.Notes || '').trim(),
          UpdatedAt: stamp,
        };
        if (payload.ID) {
          const existing = this.db.clients.find((c) => c.ID === payload.ID);
          if (!existing) throw new Error('Klien tidak ditemukan.');
          Object.assign(existing, patch);
          const label = company || name;
          for (const d of this.db.documents) {
            if (d.ClientID === existing.ID) d.ClientName = label;
          }
          this.addLog(user, 'KLIEN_UBAH', label);
          this.persistDb();
          return { ID: existing.ID };
        }
        const id = newId('C');
        this.db.clients.push({ ID: id, ...patch, CreatedAt: stamp });
        this.addLog(user, 'KLIEN_BARU', company || name);
        this.persistDb();
        return { ID: id };
      }

      case 'clients.delete': {
        const idx = this.db.clients.findIndex((c) => c.ID === payload.id);
        if (idx === -1) throw new Error('Klien tidak ditemukan.');
        const client = this.db.clients[idx];
        if (this.db.documents.some((d) => d.ClientID === client.ID)) {
          throw new Error('Klien ini memiliki invoice/penawaran dan tidak dapat dihapus.');
        }
        this.db.clients.splice(idx, 1);
        this.addLog(user, 'KLIEN_HAPUS', client.Company || client.Name);
        this.persistDb();
        return true;
      }

      case 'services.list':
        return [...this.db.services].sort((a, b) =>
          `${a.Category}${a.Name}`.localeCompare(`${b.Category}${b.Name}`)
        );

      case 'services.save': {
        const name = String(payload.Name || '').trim();
        if (!name) throw new Error('Nama layanan wajib diisi.');
        const patch = {
          Category: String(payload.Category || 'Layanan').trim(),
          Name: name,
          Description: String(payload.Description || '').trim(),
          Unit: String(payload.Unit || 'paket').trim(),
          Price: Math.max(0, Number(payload.Price) || 0),
          Active: payload.Active !== false,
        };
        if (payload.ID) {
          const existing = this.db.services.find((s) => s.ID === payload.ID);
          if (!existing) throw new Error('Layanan tidak ditemukan.');
          Object.assign(existing, patch);
          this.addLog(user, 'LAYANAN_UBAH', name);
          this.persistDb();
          return { ID: existing.ID };
        }
        const id = newId('S');
        this.db.services.push({ ID: id, ...patch });
        this.addLog(user, 'LAYANAN_BARU', name);
        this.persistDb();
        return { ID: id };
      }

      case 'services.delete': {
        const idx = this.db.services.findIndex((s) => s.ID === payload.id);
        if (idx === -1) throw new Error('Layanan tidak ditemukan.');
        const [removed] = this.db.services.splice(idx, 1);
        this.addLog(user, 'LAYANAN_HAPUS', removed.Name);
        this.persistDb();
        return true;
      }

      case 'docs.list': {
        const today = todayIso();
        const type = payload.type === 'Quotation' ? 'Quotation' : 'Invoice';
        const q = String(payload.q || '').toLowerCase().trim();
        const statusFilter = String(payload.status || '');
        let rows = this.db.documents
          .filter((d) => d.Type === type)
          .map((d) => ({ ...d, Status: getEffectiveStatus(d, today) }));
        if (statusFilter) rows = rows.filter((d) => d.Status === statusFilter);
        if (q) {
          rows = rows.filter((d) =>
            `${d.Number} ${d.ClientName} ${d.Subject}`.toLowerCase().includes(q)
          );
        }
        rows.sort((a, b) => `${b.Date}${b.Number}`.localeCompare(`${a.Date}${a.Number}`));
        const lite: DocumentSummary[] = rows.slice(0, 300).map((d) => ({
          ID: d.ID,
          Number: d.Number,
          Type: d.Type,
          Date: d.Date,
          DueDate: d.DueDate,
          ClientName: d.ClientName,
          Subject: d.Subject,
          Total: d.Total,
          Paid: d.Paid,
          Balance: d.Balance,
          Status: d.Status,
        }));
        return {
          total: rows.length,
          rows: lite,
          sumTotal: rows.reduce((s, d) => s + d.Total, 0),
          sumBalance:
            type === 'Invoice'
              ? rows
                  .filter((d) => d.Status !== 'Cancelled' && d.Status !== 'Draft')
                  .reduce((s, d) => s + d.Balance, 0)
              : 0,
        };
      }

      case 'docs.get': {
        const doc = this.db.documents.find((d) => d.ID === payload.id);
        if (!doc) throw new Error('Dokumen tidak ditemukan.');
        const today = todayIso();
        const items = this.db.items
          .filter((i) => i.DocID === doc.ID)
          .sort((a, b) => a.Line - b.Line);
        const payments = this.db.payments
          .filter((p) => p.DocID === doc.ID)
          .sort((a, b) => `${a.Date}${a.CreatedAt || ''}`.localeCompare(`${b.Date}${b.CreatedAt || ''}`));
        const client = this.db.clients.find((c) => c.ID === doc.ClientID) || null;
        const result: DocumentDetailResponse = {
          doc: { ...doc, Status: getEffectiveStatus(doc, today) },
          items,
          payments,
          client,
        };
        return result;
      }

      case 'docs.save': {
        const type: DocumentType = payload.type === 'Quotation' ? 'Quotation' : 'Invoice';
        const client = this.db.clients.find((c) => c.ID === payload.clientId);
        if (!client) throw new Error('Pilih klien terlebih dahulu.');
        const date = String(payload.date || '');
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Tanggal dokumen tidak valid.');

        const c = calculateDocumentTotals(
          (payload.items as { description: string; qty: number; unit: string; price: number }[]) || [],
          payload.discountType === 'percent' ? 'percent' : 'nominal',
          (payload.discountValue as number) || 0,
          (payload.taxPct as number) || 0
        );
        if (!c.items.length) throw new Error('Tambahkan minimal satu item.');
        if (c.total < 0) throw new Error('Total tidak valid.');

        const rawStatus = String(payload.status || 'Draft') as DocumentStatus;
        const status: DocumentStatus = VALID_STATUS[type].includes(rawStatus) ? rawStatus : 'Draft';
        const dueDate = /^\d{4}-\d{2}-\d{2}$/.test(String(payload.dueDate || ''))
          ? String(payload.dueDate)
          : type === 'Invoice'
            ? date
            : '';
        if (dueDate && dueDate < date && type === 'Invoice') {
          throw new Error('Jatuh tempo tidak boleh sebelum tanggal invoice.');
        }

        const stamp = nowStamp();
        const base = {
          Date: date,
          DueDate: dueDate,
          ClientID: client.ID,
          ClientName: client.Company || client.Name,
          Subject: String(payload.subject || '').trim(),
          Subtotal: c.subtotal,
          DiscountPct: c.discountPct,
          DiscountAmt: c.discountAmt,
          TaxPct: c.taxPct,
          TaxAmt: c.taxAmt,
          Total: c.total,
          Notes: String(payload.notes || '').trim(),
          Terms: String(payload.terms || '').trim(),
          UpdatedAt: stamp,
        };

        let id: string;
        let number: string;
        if (payload.id) {
          const existing = this.db.documents.find((d) => d.ID === payload.id);
          if (!existing) throw new Error('Dokumen tidak ditemukan.');
          Object.assign(existing, base, { Status: status });
          this.db.items = this.db.items.filter((i) => i.DocID !== existing.ID);
          id = existing.ID;
          number = existing.Number;
          this.addLog(user, 'DOKUMEN_UBAH', number);
        } else {
          id = newId('D');
          number = this.nextNumber(type, date);
          this.db.documents.push({
            ID: id,
            Number: number,
            Type: type,
            Paid: 0,
            Balance: c.total,
            Status: status,
            PdfUrl: '',
            PdfId: '',
            SourceID: String(payload.sourceId || ''),
            CreatedBy: user.name,
            CreatedAt: stamp,
            ...base,
          });
          this.addLog(user, 'DOKUMEN_BARU', number);
        }

        for (const item of c.items) {
          this.db.items.push({ DocID: id, ...item });
        }
        this.recalcDoc(id);
        this.persistDb();
        return { id, number };
      }

      case 'docs.status': {
        const doc = this.db.documents.find((d) => d.ID === payload.id);
        if (!doc) throw new Error('Dokumen tidak ditemukan.');
        const status = String(payload.status || '') as DocumentStatus;
        if (!VALID_STATUS[doc.Type].includes(status)) throw new Error('Status tidak valid.');
        if (doc.Type === 'Invoice' && (status === 'Paid' || status === 'Partial')) {
          throw new Error('Status Lunas/Dibayar Sebagian otomatis berubah saat pembayaran dicatat.');
        }
        doc.Status = status;
        doc.UpdatedAt = nowStamp();
        this.recalcDoc(doc.ID);
        this.addLog(user, `STATUS_${status.toUpperCase()}`, doc.Number);
        this.persistDb();
        return true;
      }

      case 'docs.convert': {
        const q = this.db.documents.find((d) => d.ID === payload.id && d.Type === 'Quotation');
        if (!q) throw new Error('Penawaran tidak ditemukan.');
        if (q.Status === 'Converted') throw new Error('Penawaran ini sudah dikonversi menjadi invoice.');
        const items = this.db.items
          .filter((i) => i.DocID === q.ID)
          .sort((a, b) => a.Line - b.Line);
        const today = todayIso();
        const dueDays = parseInt(this.db.settings.DefaultDueDays || '14', 10) || 14;
        const created = this.handleLocalRpc('docs.save', token, {
          type: 'Invoice',
          clientId: q.ClientID,
          date: today,
          dueDate: addDaysIso(today, dueDays),
          subject: q.Subject,
          discountType: q.DiscountPct > 0 ? 'percent' : 'nominal',
          discountValue: q.DiscountPct > 0 ? q.DiscountPct : q.DiscountAmt,
          taxPct: q.TaxPct,
          notes: q.Notes,
          terms: this.db.settings.DefaultTerms || '',
          status: 'Draft',
          sourceId: q.ID,
          items: items.map((i) => ({
            description: i.Description,
            qty: i.Qty,
            unit: i.Unit,
            price: i.Price,
          })),
        }, conn) as { id: string; number: string };

        q.Status = 'Converted';
        q.UpdatedAt = nowStamp();
        this.addLog(user, 'KONVERSI', `${q.Number} -> ${created.number}`);
        this.persistDb();
        return created;
      }

      case 'docs.delete': {
        const idx = this.db.documents.findIndex((d) => d.ID === payload.id);
        if (idx === -1) throw new Error('Dokumen tidak ditemukan.');
        const [removed] = this.db.documents.splice(idx, 1);
        this.db.items = this.db.items.filter((i) => i.DocID !== removed.ID);
        this.db.payments = this.db.payments.filter((p) => p.DocID !== removed.ID);
        this.addLog(user, 'DOKUMEN_HAPUS', removed.Number);
        this.persistDb();
        return true;
      }

      case 'docs.pdf':
        throw new Error(
          'Simpan PDF ke Google Drive tersedia setelah terhubung ke Google Apps Script. Gunakan "Cetak atau PDF" untuk menyimpan PDF di perangkat.'
        );

      case 'docs.email':
        throw new Error(
          'Kirim email otomatis via MailApp tersedia setelah terhubung ke Google Apps Script.'
        );

      case 'payments.add': {
        const doc = this.db.documents.find((d) => d.ID === payload.docId && d.Type === 'Invoice');
        if (!doc) throw new Error('Invoice tidak ditemukan.');
        if (doc.Status === 'Cancelled') {
          throw new Error('Invoice yang dibatalkan tidak dapat menerima pembayaran.');
        }
        const amount = Math.round(Number(payload.amount) || 0);
        if (amount <= 0) throw new Error('Jumlah pembayaran harus lebih dari 0.');
        if (amount > doc.Balance) throw new Error('Jumlah melebihi sisa tagihan.');
        const date = String(payload.date || '');
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Tanggal pembayaran tidak valid.');
        this.db.payments.push({
          ID: newId('P'),
          DocID: doc.ID,
          Date: date,
          Amount: amount,
          Method: String(payload.method || 'Transfer Bank'),
          Reference: String(payload.reference || '').trim(),
          Note: String(payload.note || '').trim(),
          CreatedBy: user.name,
          CreatedAt: nowStamp(),
        });
        this.recalcDoc(doc.ID);
        this.addLog(user, 'PEMBAYARAN', `${doc.Number} ${formatRupiah(amount)}`);
        this.persistDb();
        return true;
      }

      case 'payments.delete': {
        const idx = this.db.payments.findIndex((p) => p.ID === payload.id);
        if (idx === -1) throw new Error('Pembayaran tidak ditemukan.');
        const [removed] = this.db.payments.splice(idx, 1);
        this.recalcDoc(removed.DocID);
        this.addLog(user, 'PEMBAYARAN_HAPUS', `${removed.DocID} ${removed.Amount}`);
        this.persistDb();
        return true;
      }

      case 'reports.summary': {
        const from = String(payload.from || '0000-00-00');
        const to = String(payload.to || '9999-99-99');
        const today = todayIso();
        const docs = this.db.documents.filter(
          (d) => this.isLiveInvoice(d) && d.Date >= from && d.Date <= to
        );
        const pays = this.db.payments.filter((p) => p.Date >= from && p.Date <= to);
        const byClient: Record<string, { name: string; billed: number; due: number; count: number }> = {};
        const byMonth: Record<string, { key: string; billed: number; received: number }> = {};
        const byMethod: Record<string, number> = {};

        for (const d of docs) {
          const c = (byClient[d.ClientName] ??= { name: d.ClientName, billed: 0, due: 0, count: 0 });
          c.billed += d.Total;
          c.due += d.Balance;
          c.count += 1;
          const m = (byMonth[d.Date.slice(0, 7)] ??= {
            key: d.Date.slice(0, 7),
            billed: 0,
            received: 0,
          });
          m.billed += d.Total;
        }
        for (const p of pays) {
          const m = (byMonth[p.Date.slice(0, 7)] ??= {
            key: p.Date.slice(0, 7),
            billed: 0,
            received: 0,
          });
          m.received += p.Amount;
          byMethod[p.Method] = (byMethod[p.Method] || 0) + p.Amount;
        }
        const open = docs.filter((d) => d.Balance > 0);
        const summary: ReportSummary = {
          count: docs.length,
          billed: docs.reduce((s, d) => s + d.Total, 0),
          tax: docs.reduce((s, d) => s + d.TaxAmt, 0),
          discount: docs.reduce((s, d) => s + d.DiscountAmt, 0),
          received: pays.reduce((s, p) => s + p.Amount, 0),
          outstanding: open.reduce((s, d) => s + d.Balance, 0),
          overdue: open
            .filter((d) => getEffectiveStatus(d, today) === 'Overdue')
            .reduce((s, d) => s + d.Balance, 0),
          clients: Object.values(byClient)
            .sort((a, b) => b.billed - a.billed)
            .slice(0, 10),
          months: Object.keys(byMonth)
            .sort()
            .map((k) => byMonth[k]),
          methods: Object.entries(byMethod)
            .map(([method, amount]) => ({ method, amount }))
            .sort((a, b) => b.amount - a.amount),
        };
        return summary;
      }

      case 'reports.export': {
        const from = String(payload.from || '0000-00-00');
        const to = String(payload.to || '9999-99-99');
        const today = todayIso();
        const docs = this.db.documents
          .filter((d) => this.isLiveInvoice(d) && d.Date >= from && d.Date <= to)
          .sort((a, b) => a.Date.localeCompare(b.Date));
        const csvCell = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
        const head = [
          'Nomor',
          'Tanggal',
          'Jatuh Tempo',
          'Klien',
          'Proyek',
          'Subtotal',
          'Diskon',
          'PPN',
          'Total',
          'Dibayar',
          'Sisa',
          'Status',
        ];
        const lines = [head.map(csvCell).join(',')];
        for (const d of docs) {
          lines.push(
            [
              d.Number,
              d.Date,
              d.DueDate,
              d.ClientName,
              d.Subject,
              d.Subtotal,
              d.DiscountAmt,
              d.TaxAmt,
              d.Total,
              d.Paid,
              d.Balance,
              getEffectiveStatus(d, today),
            ]
              .map(csvCell)
              .join(',')
          );
        }
        const filename = `Laporan-Invoice-${today}.csv`;
        this.addLog(user, 'EKSPOR_LAPORAN', filename);
        this.persistDb();
        return {
          name: filename,
          csvContent: `\ufeff${lines.join('\r\n')}`,
          url: '',
          downloadUrl: '',
        };
      }

      case 'settings.save': {
        for (const k of EDITABLE_KEYS) {
          if (payload[k] !== undefined) {
            const val = String(payload[k]);
            if (
              val.trim() === '' &&
              (k === 'TaxPct' || k === 'DefaultDueDays' || k === 'QuoteValidDays')
            ) {
              this.db.settings[k] = DEFAULTS[k];
            } else {
              this.db.settings[k] = val;
            }
          }
        }
        this.addLog(user, 'PENGATURAN', 'Pengaturan diperbarui');
        this.persistDb();
        return this.publicSettings();
      }

      case 'settings.logo': {
        const base64 = String(payload.data || '');
        if (!base64) throw new Error('File logo tidak ditemukan.');
        const approxBytes = Math.ceil((base64.length * 3) / 4);
        if (approxBytes > 1500000) throw new Error('Ukuran logo terlalu besar (maks 1,5 MB).');
        const uri = `data:image/png;base64,${base64}`;
        this.db.settings.LogoDataUri = uri;
        this.addLog(user, 'LOGO', 'Logo diperbarui');
        this.persistDb();
        return { logo: uri };
      }

      case 'users.list':
        return this.db.users.map<UserRecord>((u) => ({
          ID: u.ID,
          Username: u.Username,
          Name: u.Name,
          Email: u.Email,
          Role: u.Role,
          Active: u.Active,
          CreatedAt: u.CreatedAt,
          LastLogin: u.LastLogin,
        }));

      case 'users.save': {
        const username = String(payload.Username || '').trim().toLowerCase();
        const name = String(payload.Name || '').trim();
        const role: UserRole = payload.Role === 'Admin' ? 'Admin' : 'Staff';
        if (!/^[a-z0-9._-]{3,30}$/.test(username)) {
          throw new Error('Username 3-30 karakter (huruf kecil, angka, titik, strip, garis bawah).');
        }
        if (!name) throw new Error('Nama lengkap wajib diisi.');
        const dup = this.db.users.find(
          (u) => u.Username.toLowerCase() === username && u.ID !== payload.ID
        );
        if (dup) throw new Error('Username sudah digunakan.');

        const active = payload.Active !== false;
        const adminCountExcept = (exceptId: string) =>
          this.db.users.filter((u) => u.Role === 'Admin' && u.Active && u.ID !== exceptId).length;

        if (payload.ID) {
          const existing = this.db.users.find((u) => u.ID === payload.ID);
          if (!existing) throw new Error('Pengguna tidak ditemukan.');
          if (
            existing.Role === 'Admin' &&
            (role !== 'Admin' || !active) &&
            adminCountExcept(existing.ID) === 0
          ) {
            throw new Error('Minimal harus ada satu Admin aktif.');
          }
          existing.Username = username;
          existing.Name = name;
          existing.Email = String(payload.Email || '').trim();
          existing.Role = role;
          existing.Active = active;
          if (payload.password) {
            const pw = String(payload.password);
            if (pw.length < 6) throw new Error('Password minimal 6 karakter.');
            existing.Salt = randomHex(16);
            existing.PasswordHash = hashPasswordSha256(pw, existing.Salt);
          }
          this.addLog(user, 'PENGGUNA_UBAH', username);
          this.persistDb();
          return { ID: existing.ID };
        }

        const pw = String(payload.password || '');
        if (pw.length < 6) throw new Error('Password minimal 6 karakter.');
        const salt = randomHex(16);
        const id = newId('U');
        this.db.users.push({
          ID: id,
          Username: username,
          Name: name,
          Email: String(payload.Email || '').trim(),
          Role: role,
          PasswordHash: hashPasswordSha256(pw, salt),
          Salt: salt,
          Active: active,
          CreatedAt: nowStamp(),
          LastLogin: '',
        });
        this.addLog(user, 'PENGGUNA_BARU', username);
        this.persistDb();
        return { ID: id };
      }

      case 'users.delete': {
        const idx = this.db.users.findIndex((u) => u.ID === payload.id);
        if (idx === -1) throw new Error('Pengguna tidak ditemukan.');
        const target = this.db.users[idx];
        if (target.ID === user.id) {
          throw new Error('Anda tidak dapat menghapus akun yang sedang digunakan.');
        }
        const otherAdmins = this.db.users.filter(
          (u) => u.Role === 'Admin' && u.Active && u.ID !== target.ID
        ).length;
        if (target.Role === 'Admin' && otherAdmins === 0) {
          throw new Error('Minimal harus ada satu Admin aktif.');
        }
        this.db.users.splice(idx, 1);
        this.addLog(user, 'PENGGUNA_HAPUS', target.Username);
        this.persistDb();
        return true;
      }

      case 'account.password': {
        const u = this.db.users.find((x) => x.ID === user.id);
        if (!u) throw new Error('Pengguna tidak ditemukan.');
        if (!verifyPassword(String(payload.oldPassword || ''), u.Salt, u.PasswordHash)) {
          throw new Error('Password lama salah.');
        }
        const np = String(payload.newPassword || '');
        if (np.length < 6) throw new Error('Password baru minimal 6 karakter.');
        if (np === 'admin' || np.toLowerCase() === u.Username.toLowerCase()) {
          throw new Error('Password baru terlalu mudah ditebak.');
        }
        u.Salt = randomHex(16);
        u.PasswordHash = hashPasswordSha256(np, u.Salt);
        this.addLog(user, 'GANTI_PASSWORD', '');
        this.persistDb();
        return true;
      }

      case 'logs.list':
        return [...this.db.logs].reverse().slice(0, 300);

      case 'system.check': {
        const items: SystemCheckItem[] = [
          {
            name: 'Penyimpanan Lokal Perangkat (Offline)',
            ok: true,
            detail: `${this.db.clients.length} klien • ${this.db.services.length} layanan • ${this.db.documents.length} dokumen`,
          },
          conn?.mode === 'sheets-public'
            ? {
                name: 'Sinkronisasi URL Google Sheets',
                ok: true,
                detail: `${conn.spreadsheetTitle} (${conn.syncedTabs.length} tab • ${conn.lastSyncedAt})`,
              }
            : {
                name: 'Koneksi Google Apps Script',
                ok: false,
                detail: 'Berjalan mandiri di perangkat (tanpa server cloud)',
              },
          {
            name: 'Pratinjau & Cetak PDF Perangkat',
            ok: true,
            detail: `Siap digunakan (${formatDateId(todayIso())})`,
          },
        ];
        return items;
      }

      default:
        throw new Error(`Aksi tidak dikenal: ${action}`);
    }
  }
}
