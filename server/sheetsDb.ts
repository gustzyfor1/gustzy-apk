import crypto from 'node:crypto';
import type {
  ClientRecord,
  CompanySettings,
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
} from '../src/types/suite.ts';
import {
  addDaysIso,
  calculateDocumentTotals,
  formatDateId,
  formatRupiah,
  getEffectiveStatus,
  todayIso,
} from '../src/utils/businessMath.ts';

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface GoogleTokenUser {
  sub?: string;
  email: string;
  name?: string;
}

export interface SheetInspectionResult {
  spreadsheetId: string;
  spreadsheetUrl: string;
  title: string;
  sheetMap: Record<string, number>;
  existingTabs: string[];
  missingTabs: string[];
}

export const SHEETS_SCHEMA: Record<string, string[]> = {
  Settings: ['Key', 'Value'],
  Users: ['ID', 'Username', 'Name', 'Email', 'Role', 'PasswordHash', 'Salt', 'Active', 'CreatedAt', 'LastLogin'],
  Clients: ['ID', 'Name', 'Company', 'Email', 'Phone', 'Address', 'NPWP', 'Notes', 'CreatedAt', 'UpdatedAt'],
  Services: ['ID', 'Category', 'Name', 'Description', 'Unit', 'Price', 'Active'],
  Documents: [
    'ID',
    'Number',
    'Type',
    'Date',
    'DueDate',
    'ClientID',
    'ClientName',
    'Subject',
    'Subtotal',
    'DiscountPct',
    'DiscountAmt',
    'TaxPct',
    'TaxAmt',
    'Total',
    'Paid',
    'Balance',
    'Status',
    'Notes',
    'Terms',
    'PdfUrl',
    'PdfId',
    'SourceID',
    'CreatedBy',
    'CreatedAt',
    'UpdatedAt',
  ],
  Items: ['DocID', 'Line', 'Description', 'Qty', 'Unit', 'Price', 'Amount'],
  Payments: ['ID', 'DocID', 'Date', 'Amount', 'Method', 'Reference', 'Note', 'CreatedBy', 'CreatedAt'],
  Logs: ['Time', 'User', 'Action', 'Detail'],
};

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

const REQUIRED_TABS = Object.keys(SHEETS_SCHEMA);

function colLetter(zeroIndex: number): string {
  let n = zeroIndex + 1;
  let out = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

function sheetRange(tab: string, range: string): string {
  const escaped = tab.replace(/'/g, "''");
  return `'${escaped}'!${range}`;
}

function nowStamp(): string {
  const d = new Date();
  const z = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())}:${z(d.getSeconds())}`;
}

function newId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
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

function numVal(v: unknown): number {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  const s = String(v ?? '').trim();
  if (!s) return 0;
  const n = Number(s.replace(/,/g, ''));
  return Number.isFinite(n) ? n : 0;
}

function boolVal(v: unknown, defaultTrue = true): boolean {
  if (v === undefined || v === null || v === '') return defaultTrue;
  if (typeof v === 'boolean') return v;
  const s = String(v).trim().toLowerCase();
  return s !== 'false' && s !== '0' && s !== 'no';
}

function normalizeDateCell(v: unknown): string {
  if (typeof v === 'number' && v > 20000) {
    // Google Sheets serial date epoch: 1899-12-30
    const ms = Math.round((v - 25569) * 86400 * 1000);
    return new Date(ms).toISOString().slice(0, 10);
  }
  const s = String(v ?? '').trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const dmy = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  return s;
}

interface ParsedTable<T> {
  headers: string[];
  rows: (T & { _rowNum: number })[];
}

export class SheetsBusinessDb {
  private readonly fetchFn: FetchLike;

  constructor(fetchImpl: FetchLike = fetch) {
    this.fetchFn = fetchImpl;
  }

  private async sheetsRequest<T>(
    url: string,
    accessToken: string,
    init: RequestInit = {}
  ): Promise<T> {
    const res = await this.fetchFn(url, {
      ...init,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
        ...(init.headers || {}),
      },
    });
    const text = await res.text();
    let parsed: Record<string, unknown> = {};
    try {
      parsed = text ? (JSON.parse(text) as Record<string, unknown>) : {};
    } catch {
      parsed = {};
    }
    if (!res.ok) {
      const apiErr = (parsed.error as { message?: string; status?: string } | undefined)?.message;
      if (res.status === 401) {
        throw new Error('GOOGLE_TOKEN_EXPIRED');
      }
      if (res.status === 403) {
        throw new Error(
          apiErr
            ? `Akses ke Google Sheets ditolak (${apiErr}). Pastikan akun Google Anda memiliki izin Editor pada spreadsheet ini dan Google Sheets API aktif.`
            : 'Akun Google Anda tidak memiliki izin untuk membaca/mengedit spreadsheet ini.'
        );
      }
      if (res.status === 404) {
        throw new Error('Spreadsheet tidak ditemukan. Periksa kembali URL Google Sheets Anda.');
      }
      throw new Error(apiErr || `Google Sheets API merespons HTTP ${res.status}.`);
    }
    return parsed as T;
  }

  async inspectSpreadsheet(
    spreadsheetId: string,
    accessToken: string
  ): Promise<SheetInspectionResult> {
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}?fields=properties.title,sheets.properties(sheetId,title)`;

    const meta = await this.sheetsRequest<{
      properties?: { title?: string };
      sheets?: { properties?: { sheetId?: number; title?: string } }[];
    }>(url, accessToken);

    const sheetMap: Record<string, number> = {};
    const existingTabs: string[] = [];
    for (const s of meta.sheets || []) {
      const title = s.properties?.title;
      const sheetId = s.properties?.sheetId;
      if (title !== undefined && sheetId !== undefined) {
        sheetMap[title] = sheetId;
        existingTabs.push(title);
      }
    }
    const missingTabs = REQUIRED_TABS.filter((tab) => !(tab in sheetMap));
    return {
      spreadsheetId,
      spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
      title: meta.properties?.title || 'Google Spreadsheet',
      sheetMap,
      existingTabs,
      missingTabs,
    };
  }

  async initializeSpreadsheet(
    spreadsheetId: string,
    accessToken: string
  ): Promise<SheetInspectionResult> {
    let info = await this.inspectSpreadsheet(spreadsheetId, accessToken);

    if (info.missingTabs.length > 0) {
      await this.sheetsRequest(
        `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
        accessToken,
        {
          method: 'POST',
          body: JSON.stringify({
            requests: info.missingTabs.map((title) => ({
              addSheet: { properties: { title } },
            })),
          }),
        }
      );

      // Write row headers for newly created tabs
      await this.sheetsRequest(
        `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`,
        accessToken,
        {
          method: 'POST',
          body: JSON.stringify({
            valueInputOption: 'RAW',
            data: info.missingTabs.map((tab) => ({
              range: sheetRange(tab, 'A1'),
              values: [SHEETS_SCHEMA[tab]],
            })),
          }),
        }
      );

      info = await this.inspectSpreadsheet(spreadsheetId, accessToken);
    }

    // Ensure headers exist on any empty existing tabs & seed defaults if Settings/Services are empty
    const tables = await this.batchReadRaw(spreadsheetId, accessToken, info, ['Settings', 'Services']);
    const settingsValues = tables.Settings || [];
    const servicesValues = tables.Services || [];

    const headerUpdates: { range: string; values: unknown[][] }[] = [];
    for (const tab of REQUIRED_TABS) {
      if (info.existingTabs.includes(tab) && !info.missingTabs.includes(tab)) {
        // Leave existing populated tabs untouched; Settings & Services checked below
      }
    }

    if (settingsValues.length === 0) {
      headerUpdates.push({
        range: sheetRange('Settings', 'A1'),
        values: [
          SHEETS_SCHEMA.Settings,
          ...Object.entries(DEFAULTS).map(([k, v]) => [k, v]),
        ],
      });
    } else if (settingsValues.length === 1) {
      headerUpdates.push({
        range: sheetRange('Settings', 'A2'),
        values: Object.entries(DEFAULTS).map(([k, v]) => [k, v]),
      });
    }

    if (servicesValues.length <= 1) {
      const startRow = servicesValues.length === 0 ? 1 : 2;
      const rows = SERVICES_SEED.map((s, idx) => [
        `S-${String(idx + 1).padStart(3, '0')}`,
        s[0],
        s[1],
        s[2],
        s[3],
        s[4],
        true,
      ]);
      headerUpdates.push({
        range: sheetRange('Services', `A${startRow}`),
        values: servicesValues.length === 0 ? [SHEETS_SCHEMA.Services, ...rows] : rows,
      });
    }

    if (headerUpdates.length > 0) {
      await this.sheetsRequest(
        `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`,
        accessToken,
        {
          method: 'POST',
          body: JSON.stringify({
            valueInputOption: 'RAW',
            data: headerUpdates,
          }),
        }
      );
    }

    return info;
  }

  private async batchReadRaw(
    spreadsheetId: string,
    accessToken: string,
    info: SheetInspectionResult,
    tabs: string[]
  ): Promise<Record<string, unknown[][]>> {
    const validTabs = tabs.filter((t) => t in info.sheetMap);
    const out: Record<string, unknown[][]> = {};
    for (const t of tabs) out[t] = [];
    if (validTabs.length === 0) return out;

    const query = validTabs
      .map((t) => `ranges=${encodeURIComponent(sheetRange(t, 'A1:Z'))}`)
      .join('&');
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values:batchGet?${query}&valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=FORMATTED_STRING`;

    const resp = await this.sheetsRequest<{
      valueRanges?: { range?: string; values?: unknown[][] }[];
    }>(url, accessToken);

    (resp.valueRanges || []).forEach((vr, idx) => {
      const tab = validTabs[idx];
      if (tab) out[tab] = vr.values || [];
    });
    return out;
  }

  private mapTable(raw: unknown[][], defaultHeaders: string[]): ParsedTable<Record<string, unknown>> {
    if (!raw || raw.length === 0) {
      return { headers: defaultHeaders, rows: [] };
    }
    const headers = raw[0].map((h, i) => String(h || defaultHeaders[i] || `Col${i}`).trim());
    const rows: (Record<string, unknown> & { _rowNum: number })[] = [];
    for (let r = 1; r < raw.length; r++) {
      const rowArr = raw[r] || [];
      if (rowArr.every((c) => c === '' || c === undefined || c === null)) continue;
      const obj: Record<string, unknown> & { _rowNum: number } = { _rowNum: r + 1 };
      headers.forEach((h, cIdx) => {
        obj[h] = rowArr[cIdx] !== undefined ? rowArr[cIdx] : '';
      });
      rows.push(obj);
    }
    return { headers, rows };
  }

  private toRowArray(headers: string[], record: Record<string, unknown>): unknown[] {
    return headers.map((h) => (record[h] !== undefined && record[h] !== null ? record[h] : ''));
  }

  private async ensureTab(
    spreadsheetId: string,
    accessToken: string,
    info: SheetInspectionResult,
    tab: string
  ): Promise<SheetInspectionResult> {
    if (tab in info.sheetMap) return info;
    await this.sheetsRequest(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({
          requests: [{ addSheet: { properties: { title: tab } } }],
        }),
      }
    );
    await this.sheetsRequest(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(
        sheetRange(tab, 'A1')
      )}?valueInputOption=RAW`,
      accessToken,
      {
        method: 'PUT',
        body: JSON.stringify({ values: [SHEETS_SCHEMA[tab]] }),
      }
    );
    return this.inspectSpreadsheet(spreadsheetId, accessToken);
  }

  private async appendRows(
    spreadsheetId: string,
    accessToken: string,
    tab: string,
    rows: unknown[][]
  ): Promise<void> {
    if (rows.length === 0) return;
    await this.sheetsRequest(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(
        sheetRange(tab, 'A1')
      )}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({ values: rows }),
      }
    );
  }

  private async updateRow(
    spreadsheetId: string,
    accessToken: string,
    tab: string,
    rowNum: number,
    headers: string[],
    record: Record<string, unknown>
  ): Promise<void> {
    const endCol = colLetter(Math.max(0, headers.length - 1));
    await this.sheetsRequest(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(
        sheetRange(tab, `A${rowNum}:${endCol}${rowNum}`)
      )}?valueInputOption=RAW`,
      accessToken,
      {
        method: 'PUT',
        body: JSON.stringify({ values: [this.toRowArray(headers, record)] }),
      }
    );
  }

  private async deleteRows(
    spreadsheetId: string,
    accessToken: string,
    sheetId: number,
    rowNumbers1Based: number[]
  ): Promise<void> {
    if (rowNumbers1Based.length === 0) return;
    const sorted = [...rowNumbers1Based].sort((a, b) => b - a);
    await this.sheetsRequest(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({
          requests: sorted.map((rowNum) => ({
            deleteDimension: {
              range: {
                sheetId,
                dimension: 'ROWS',
                startIndex: rowNum - 1,
                endIndex: rowNum,
              },
            },
          })),
        }),
      }
    );
  }

  private parseSettingsMap(raw: unknown[][]): {
    headers: string[];
    map: Record<string, string>;
    rowByKey: Record<string, number>;
  } {
    const tbl = this.mapTable(raw, SHEETS_SCHEMA.Settings);
    const map: Record<string, string> = {};
    const rowByKey: Record<string, number> = {};
    for (const r of tbl.rows) {
      const k = String(r.Key || '').trim();
      if (!k) continue;
      map[k] = String(r.Value ?? '');
      rowByKey[k] = r._rowNum;
    }
    return { headers: tbl.headers, map, rowByKey };
  }

  private async upsertSettings(
    spreadsheetId: string,
    accessToken: string,
    info: SheetInspectionResult,
    settingsRaw: unknown[][],
    pairs: Record<string, string>
  ): Promise<void> {
    const activeInfo = await this.ensureTab(spreadsheetId, accessToken, info, 'Settings');
    const parsed = this.parseSettingsMap(settingsRaw);
    const updates: { range: string; values: unknown[][] }[] = [];
    const appends: unknown[][] = [];

    if (settingsRaw.length === 0) {
      appends.push(SHEETS_SCHEMA.Settings);
    }

    for (const [k, v] of Object.entries(pairs)) {
      const existingRow = parsed.rowByKey[k];
      if (existingRow) {
        updates.push({
          range: sheetRange('Settings', `A${existingRow}:B${existingRow}`),
          values: [[k, v]],
        });
      } else {
        appends.push([k, v]);
      }
    }

    if (updates.length > 0) {
      await this.sheetsRequest(
        `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`,
        accessToken,
        {
          method: 'POST',
          body: JSON.stringify({ valueInputOption: 'RAW', data: updates }),
        }
      );
    }
    if (appends.length > 0 && activeInfo.sheetMap.Settings !== undefined) {
      await this.appendRows(spreadsheetId, accessToken, 'Settings', appends);
    }
  }

  private parseClients(raw: unknown[][]): {
    headers: string[];
    items: (ClientRecord & { _rowNum: number })[];
  } {
    const tbl = this.mapTable(raw, SHEETS_SCHEMA.Clients);
    return {
      headers: tbl.headers,
      items: tbl.rows.map((r) => ({
        _rowNum: r._rowNum,
        ID: String(r.ID || ''),
        Name: String(r.Name || ''),
        Company: String(r.Company || ''),
        Email: String(r.Email || ''),
        Phone: String(r.Phone || ''),
        Address: String(r.Address || ''),
        NPWP: String(r.NPWP || ''),
        Notes: String(r.Notes || ''),
        CreatedAt: String(r.CreatedAt || ''),
        UpdatedAt: String(r.UpdatedAt || ''),
      })),
    };
  }

  private parseServices(raw: unknown[][]): {
    headers: string[];
    items: (ServiceRecord & { _rowNum: number })[];
  } {
    const tbl = this.mapTable(raw, SHEETS_SCHEMA.Services);
    return {
      headers: tbl.headers,
      items: tbl.rows.map((r) => ({
        _rowNum: r._rowNum,
        ID: String(r.ID || ''),
        Category: String(r.Category || 'Layanan'),
        Name: String(r.Name || ''),
        Description: String(r.Description || ''),
        Unit: String(r.Unit || 'paket'),
        Price: numVal(r.Price),
        Active: boolVal(r.Active, true),
      })),
    };
  }

  private parseDocuments(raw: unknown[][]): {
    headers: string[];
    items: (DocumentFull & { _rowNum: number })[];
  } {
    const tbl = this.mapTable(raw, SHEETS_SCHEMA.Documents);
    return {
      headers: tbl.headers,
      items: tbl.rows.map((r) => ({
        _rowNum: r._rowNum,
        ID: String(r.ID || ''),
        Number: String(r.Number || ''),
        Type: String(r.Type || '') === 'Quotation' ? 'Quotation' : 'Invoice',
        Date: normalizeDateCell(r.Date),
        DueDate: normalizeDateCell(r.DueDate),
        ClientID: String(r.ClientID || ''),
        ClientName: String(r.ClientName || ''),
        Subject: String(r.Subject || ''),
        Subtotal: numVal(r.Subtotal),
        DiscountPct: numVal(r.DiscountPct),
        DiscountAmt: numVal(r.DiscountAmt),
        TaxPct: numVal(r.TaxPct),
        TaxAmt: numVal(r.TaxAmt),
        Total: numVal(r.Total),
        Paid: numVal(r.Paid),
        Balance: numVal(r.Balance),
        Status: (String(r.Status || 'Draft') as DocumentStatus) || 'Draft',
        Notes: String(r.Notes || ''),
        Terms: String(r.Terms || ''),
        PdfUrl: String(r.PdfUrl || ''),
        PdfId: String(r.PdfId || ''),
        SourceID: String(r.SourceID || ''),
        CreatedBy: String(r.CreatedBy || ''),
        CreatedAt: String(r.CreatedAt || ''),
        UpdatedAt: String(r.UpdatedAt || ''),
      })),
    };
  }

  private parseItems(raw: unknown[][]): {
    headers: string[];
    items: (DocumentItem & { _rowNum: number })[];
  } {
    const tbl = this.mapTable(raw, SHEETS_SCHEMA.Items);
    return {
      headers: tbl.headers,
      items: tbl.rows.map((r) => ({
        _rowNum: r._rowNum,
        DocID: String(r.DocID || ''),
        Line: numVal(r.Line),
        Description: String(r.Description || ''),
        Qty: numVal(r.Qty),
        Unit: String(r.Unit || ''),
        Price: numVal(r.Price),
        Amount: numVal(r.Amount),
      })),
    };
  }

  private parsePayments(raw: unknown[][]): {
    headers: string[];
    items: (PaymentRecord & { _rowNum: number })[];
  } {
    const tbl = this.mapTable(raw, SHEETS_SCHEMA.Payments);
    return {
      headers: tbl.headers,
      items: tbl.rows.map((r) => ({
        _rowNum: r._rowNum,
        ID: String(r.ID || ''),
        DocID: String(r.DocID || ''),
        Date: normalizeDateCell(r.Date),
        Amount: numVal(r.Amount),
        Method: String(r.Method || 'Transfer Bank'),
        Reference: String(r.Reference || ''),
        Note: String(r.Note || ''),
        CreatedBy: String(r.CreatedBy || ''),
        CreatedAt: String(r.CreatedAt || ''),
      })),
    };
  }

  private parseUsers(raw: unknown[][]): {
    headers: string[];
    items: (UserRecord & { PasswordHash: string; Salt: string; _rowNum: number })[];
  } {
    const tbl = this.mapTable(raw, SHEETS_SCHEMA.Users);
    return {
      headers: tbl.headers,
      items: tbl.rows.map((r) => ({
        _rowNum: r._rowNum,
        ID: String(r.ID || ''),
        Username: String(r.Username || ''),
        Name: String(r.Name || ''),
        Email: String(r.Email || ''),
        Role: String(r.Role || '') === 'Staff' ? 'Staff' : 'Admin',
        PasswordHash: String(r.PasswordHash || ''),
        Salt: String(r.Salt || ''),
        Active: boolVal(r.Active, true),
        CreatedAt: String(r.CreatedAt || ''),
        LastLogin: String(r.LastLogin || ''),
      })),
    };
  }

  private parseLogs(raw: unknown[][]): LogRecord[] {
    const tbl = this.mapTable(raw, SHEETS_SCHEMA.Logs);
    return tbl.rows.map((r) => ({
      Time: String(r.Time || ''),
      User: String(r.User || ''),
      Action: String(r.Action || ''),
      Detail: String(r.Detail || ''),
    }));
  }

  private resolveGoogleSessionUser(
    googleUser: GoogleTokenUser,
    usersRaw: unknown[][]
  ): UserSession {
    const emailLower = (googleUser.email || '').trim().toLowerCase();
    const { items } = this.parseUsers(usersRaw);
    const matched = items.find((u) => u.Email.trim().toLowerCase() === emailLower);
    if (matched) {
      if (!matched.Active) {
        throw new Error('Akun Anda dinonaktifkan oleh Admin pada sheet Users.');
      }
      return {
        id: matched.ID || googleUser.sub || emailLower,
        username: matched.Username || emailLower.split('@')[0] || 'user',
        name: matched.Name || googleUser.name || googleUser.email,
        role: matched.Role,
      };
    }
    return {
      id: googleUser.sub || emailLower || 'google-user',
      username: (emailLower.split('@')[0] || 'owner').toLowerCase(),
      name: googleUser.name || googleUser.email || 'Pemilik Google Sheet',
      role: 'Admin',
    };
  }

  private async appendLog(
    spreadsheetId: string,
    accessToken: string,
    info: SheetInspectionResult,
    user: UserSession,
    action: string,
    detail: string
  ): Promise<void> {
    try {
      await this.ensureTab(spreadsheetId, accessToken, info, 'Logs');
      await this.appendRows(spreadsheetId, accessToken, 'Logs', [
        [nowStamp(), user.username || '-', action, detail],
      ]);
    } catch {
      // Do not fail primary business operation if audit log append has transient failure
    }
  }

  private publicSettings(map: Record<string, string>): CompanySettings {
    const out: Record<string, unknown> = {};
    for (const k of EDITABLE_KEYS) {
      out[k] = map[k] !== undefined && map[k] !== '' ? map[k] : DEFAULTS[k] ?? '';
    }
    out.HasLogo = Boolean(map.LogoDataUri);
    return out as unknown as CompanySettings;
  }

  private isLiveInvoice(d: DocumentFull): boolean {
    return d.Type === 'Invoice' && d.Status !== 'Draft' && d.Status !== 'Cancelled';
  }

  private async recalcDocRow(
    spreadsheetId: string,
    accessToken: string,
    info: SheetInspectionResult,
    docId: string
  ): Promise<void> {
    const tables = await this.batchReadRaw(spreadsheetId, accessToken, info, ['Documents', 'Payments']);
    const docs = this.parseDocuments(tables.Documents);
    const pays = this.parsePayments(tables.Payments);
    const doc = docs.items.find((d) => d.ID === docId);
    if (!doc) return;

    let paid = 0;
    let balance = doc.Total;
    let status = doc.Status;

    if (doc.Type === 'Invoice') {
      paid = pays.items.filter((p) => p.DocID === docId).reduce((s, p) => s + p.Amount, 0);
      balance = Math.max(0, doc.Total - paid);
      if (doc.Status !== 'Cancelled') {
        if (doc.Total > 0 && paid >= doc.Total) status = 'Paid';
        else if (paid > 0) status = 'Partial';
        else if (doc.Status === 'Paid' || doc.Status === 'Partial') status = 'Sent';
      }
    } else {
      paid = 0;
      balance = doc.Total;
    }

    const updated = { ...doc, Paid: paid, Balance: balance, Status: status, UpdatedAt: nowStamp() };
    await this.updateRow(spreadsheetId, accessToken, 'Documents', doc._rowNum, docs.headers, updated);
  }

  async handle(
    action: string,
    spreadsheetId: string,
    accessToken: string,
    googleUser: GoogleTokenUser,
    payload: Record<string, unknown> = {}
  ): Promise<unknown> {
    const info = await this.inspectSpreadsheet(spreadsheetId, accessToken);

    if (action === 'publicInfo') {
      const tables = await this.batchReadRaw(spreadsheetId, accessToken, info, ['Settings']);
      const { map } = this.parseSettingsMap(tables.Settings);
      const res: PublicInfo = {
        name: map.CompanyName || info.title || DEFAULTS.CompanyName,
        tagline: map.Tagline || DEFAULTS.Tagline,
        logo: map.LogoDataUri || '',
      };
      return res;
    }

    // Read Users & resolve role
    const usersTables = await this.batchReadRaw(spreadsheetId, accessToken, info, ['Users']);
    const user = this.resolveGoogleSessionUser(googleUser, usersTables.Users);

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
      case 'bootstrap': {
        const tables = await this.batchReadRaw(spreadsheetId, accessToken, info, ['Settings']);
        const { map } = this.parseSettingsMap(tables.Settings);
        return {
          user,
          settings: this.publicSettings(map),
          logo: map.LogoDataUri || '',
        };
      }

      case 'dashboard': {
        const today = todayIso();
        const tables = await this.batchReadRaw(spreadsheetId, accessToken, info, [
          'Documents',
          'Payments',
          'Clients',
        ]);
        const docs = this.parseDocuments(tables.Documents).items;
        const pays = this.parsePayments(tables.Payments).items;
        const clients = this.parseClients(tables.Clients).items;

        const inv = docs.filter((d) => this.isLiveInvoice(d));
        const invIds = new Set(inv.map((d) => d.ID));
        const billed = inv.reduce((s, d) => s + d.Total, 0);
        const received = pays.filter((p) => invIds.has(p.DocID)).reduce((s, p) => s + p.Amount, 0);
        const open = inv.filter((d) => d.Balance > 0);
        const overdue = open.filter((d) => getEffectiveStatus(d, today) === 'Overdue');
        const months = monthKeys(6, today).map((k) => ({
          key: k,
          billed: inv.filter((d) => d.Date.slice(0, 7) === k).reduce((s, d) => s + d.Total, 0),
          received: pays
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
        const recent = [...docs]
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
            invoiceCount: docs.filter((d) => d.Type === 'Invoice').length,
            quoteOpen: docs.filter(
              (d) => d.Type === 'Quotation' && (d.Status === 'Draft' || d.Status === 'Sent')
            ).length,
            clientCount: clients.length,
          },
          months,
          recent,
          upcoming,
        };
      }

      case 'clients.list': {
        const tables = await this.batchReadRaw(spreadsheetId, accessToken, info, ['Clients', 'Documents']);
        const clients = this.parseClients(tables.Clients).items;
        const docs = this.parseDocuments(tables.Documents).items;
        const agg: Record<string, { billed: number; due: number; invoices: number }> = {};
        for (const d of docs) {
          if (!this.isLiveInvoice(d)) continue;
          const entry = (agg[d.ClientID] ??= { billed: 0, due: 0, invoices: 0 });
          entry.billed += d.Total;
          entry.due += d.Balance;
          entry.invoices += 1;
        }
        return clients
          .map(({ _rowNum: _r, ...c }) => ({ ...c, ...(agg[c.ID] || { billed: 0, due: 0, invoices: 0 }) }))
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

        const activeInfo = await this.ensureTab(spreadsheetId, accessToken, info, 'Clients');
        const tables = await this.batchReadRaw(spreadsheetId, accessToken, activeInfo, ['Clients', 'Documents']);
        const parsedClients = this.parseClients(tables.Clients);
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
          const existing = parsedClients.items.find((c) => c.ID === payload.ID);
          if (!existing) throw new Error('Klien tidak ditemukan.');
          const updated = { ...existing, ...patch };
          await this.updateRow(
            spreadsheetId,
            accessToken,
            'Clients',
            existing._rowNum,
            parsedClients.headers,
            updated
          );
          const label = company || name;
          const parsedDocs = this.parseDocuments(tables.Documents);
          for (const d of parsedDocs.items) {
            if (d.ClientID === existing.ID && d.ClientName !== label) {
              await this.updateRow(spreadsheetId, accessToken, 'Documents', d._rowNum, parsedDocs.headers, {
                ...d,
                ClientName: label,
              });
            }
          }
          await this.appendLog(spreadsheetId, accessToken, activeInfo, user, 'KLIEN_UBAH', label);
          return { ID: existing.ID };
        }

        const id = newId('C');
        const created: ClientRecord = { ID: id, ...patch, CreatedAt: stamp };
        await this.appendRows(spreadsheetId, accessToken, 'Clients', [
          this.toRowArray(parsedClients.headers, created as unknown as Record<string, unknown>),
        ]);
        await this.appendLog(spreadsheetId, accessToken, activeInfo, user, 'KLIEN_BARU', company || name);
        return { ID: id };
      }

      case 'clients.delete': {
        const tables = await this.batchReadRaw(spreadsheetId, accessToken, info, ['Clients', 'Documents']);
        const parsedClients = this.parseClients(tables.Clients);
        const parsedDocs = this.parseDocuments(tables.Documents);
        const existing = parsedClients.items.find((c) => c.ID === payload.id);
        if (!existing) throw new Error('Klien tidak ditemukan.');
        if (parsedDocs.items.some((d) => d.ClientID === existing.ID)) {
          throw new Error('Klien ini memiliki invoice/penawaran dan tidak dapat dihapus.');
        }
        const sheetId = info.sheetMap.Clients;
        if (sheetId === undefined) throw new Error('Tab Clients tidak ditemukan.');
        await this.deleteRows(spreadsheetId, accessToken, sheetId, [existing._rowNum]);
        await this.appendLog(
          spreadsheetId,
          accessToken,
          info,
          user,
          'KLIEN_HAPUS',
          existing.Company || existing.Name
        );
        return true;
      }

      case 'services.list': {
        const tables = await this.batchReadRaw(spreadsheetId, accessToken, info, ['Services']);
        return this.parseServices(tables.Services)
          .items.map(({ _rowNum: _r, ...s }) => s)
          .sort((a, b) => `${a.Category}${a.Name}`.localeCompare(`${b.Category}${b.Name}`));
      }

      case 'services.save': {
        const name = String(payload.Name || '').trim();
        if (!name) throw new Error('Nama layanan wajib diisi.');
        const activeInfo = await this.ensureTab(spreadsheetId, accessToken, info, 'Services');
        const tables = await this.batchReadRaw(spreadsheetId, accessToken, activeInfo, ['Services']);
        const parsed = this.parseServices(tables.Services);
        const patch = {
          Category: String(payload.Category || 'Layanan').trim(),
          Name: name,
          Description: String(payload.Description || '').trim(),
          Unit: String(payload.Unit || 'paket').trim(),
          Price: Math.max(0, Number(payload.Price) || 0),
          Active: payload.Active !== false,
        };
        if (payload.ID) {
          const existing = parsed.items.find((s) => s.ID === payload.ID);
          if (!existing) throw new Error('Layanan tidak ditemukan.');
          await this.updateRow(spreadsheetId, accessToken, 'Services', existing._rowNum, parsed.headers, {
            ...existing,
            ...patch,
          });
          await this.appendLog(spreadsheetId, accessToken, activeInfo, user, 'LAYANAN_UBAH', name);
          return { ID: existing.ID };
        }
        const id = newId('S');
        await this.appendRows(spreadsheetId, accessToken, 'Services', [
          this.toRowArray(parsed.headers, { ID: id, ...patch }),
        ]);
        await this.appendLog(spreadsheetId, accessToken, activeInfo, user, 'LAYANAN_BARU', name);
        return { ID: id };
      }

      case 'services.delete': {
        const tables = await this.batchReadRaw(spreadsheetId, accessToken, info, ['Services']);
        const parsed = this.parseServices(tables.Services);
        const existing = parsed.items.find((s) => s.ID === payload.id);
        if (!existing) throw new Error('Layanan tidak ditemukan.');
        const sheetId = info.sheetMap.Services;
        if (sheetId === undefined) throw new Error('Tab Services tidak ditemukan.');
        await this.deleteRows(spreadsheetId, accessToken, sheetId, [existing._rowNum]);
        await this.appendLog(spreadsheetId, accessToken, info, user, 'LAYANAN_HAPUS', existing.Name);
        return true;
      }

      case 'docs.list': {
        const today = todayIso();
        const type: DocumentType = payload.type === 'Quotation' ? 'Quotation' : 'Invoice';
        const q = String(payload.q || '').toLowerCase().trim();
        const statusFilter = String(payload.status || '');
        const tables = await this.batchReadRaw(spreadsheetId, accessToken, info, ['Documents']);
        let rows = this.parseDocuments(tables.Documents)
          .items.filter((d) => d.Type === type)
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
        const tables = await this.batchReadRaw(spreadsheetId, accessToken, info, [
          'Documents',
          'Items',
          'Payments',
          'Clients',
        ]);
        const docRow = this.parseDocuments(tables.Documents).items.find((d) => d.ID === payload.id);
        if (!docRow) throw new Error('Dokumen tidak ditemukan.');
        const { _rowNum: _r, ...doc } = docRow;
        const today = todayIso();
        const items = this.parseItems(tables.Items)
          .items.filter((i) => i.DocID === doc.ID)
          .map(({ _rowNum: _ir, ...i }) => i)
          .sort((a, b) => a.Line - b.Line);
        const payments = this.parsePayments(tables.Payments)
          .items.filter((p) => p.DocID === doc.ID)
          .map(({ _rowNum: _pr, ...p }) => p)
          .sort((a, b) => `${a.Date}${a.CreatedAt || ''}`.localeCompare(`${b.Date}${b.CreatedAt || ''}`));
        const clientRow = this.parseClients(tables.Clients).items.find((c) => c.ID === doc.ClientID);
        const client = clientRow ? (({ _rowNum: _cr, ...c }) => c)(clientRow) : null;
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
        let activeInfo = await this.ensureTab(spreadsheetId, accessToken, info, 'Documents');
        activeInfo = await this.ensureTab(spreadsheetId, accessToken, activeInfo, 'Items');

        const tables = await this.batchReadRaw(spreadsheetId, accessToken, activeInfo, [
          'Settings',
          'Clients',
          'Documents',
          'Items',
        ]);
        const clients = this.parseClients(tables.Clients).items;
        const client = clients.find((c) => c.ID === payload.clientId);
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

        const parsedDocs = this.parseDocuments(tables.Documents);
        const parsedItems = this.parseItems(tables.Items);
        let id: string;
        let number: string;

        if (payload.id) {
          const existing = parsedDocs.items.find((d) => d.ID === payload.id);
          if (!existing) throw new Error('Dokumen tidak ditemukan.');
          id = existing.ID;
          number = existing.Number;
          await this.updateRow(spreadsheetId, accessToken, 'Documents', existing._rowNum, parsedDocs.headers, {
            ...existing,
            ...base,
            Status: status,
          });
          const oldItemRows = parsedItems.items
            .filter((i) => i.DocID === existing.ID)
            .map((i) => i._rowNum);
          if (oldItemRows.length > 0 && activeInfo.sheetMap.Items !== undefined) {
            await this.deleteRows(spreadsheetId, accessToken, activeInfo.sheetMap.Items, oldItemRows);
          }
          await this.appendLog(spreadsheetId, accessToken, activeInfo, user, 'DOKUMEN_UBAH', number);
        } else {
          const settingsParsed = this.parseSettingsMap(tables.Settings);
          const prefix =
            (type === 'Invoice' ? settingsParsed.map.InvoicePrefix : settingsParsed.map.QuotePrefix) ||
            (type === 'Invoice' ? 'INV' : 'QT');
          const ym = date.slice(0, 7).replace('-', '');
          const counterKey = `Counter_${prefix}_${ym}`;
          const nextNum = (parseInt(settingsParsed.map[counterKey] || '0', 10) || 0) + 1;
          await this.upsertSettings(spreadsheetId, accessToken, activeInfo, tables.Settings, {
            [counterKey]: String(nextNum),
          });
          number = `${prefix}-${ym}-${String(nextNum).padStart(4, '0')}`;
          id = newId('D');

          const newDoc: DocumentFull = {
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
          };
          await this.appendRows(spreadsheetId, accessToken, 'Documents', [
            this.toRowArray(parsedDocs.headers, newDoc as unknown as Record<string, unknown>),
          ]);
          await this.appendLog(spreadsheetId, accessToken, activeInfo, user, 'DOKUMEN_BARU', number);
        }

        const itemRows = c.items.map((item) =>
          this.toRowArray(parsedItems.headers, { DocID: id, ...item })
        );
        await this.appendRows(spreadsheetId, accessToken, 'Items', itemRows);
        await this.recalcDocRow(spreadsheetId, accessToken, activeInfo, id);
        return { id, number };
      }

      case 'docs.status': {
        const tables = await this.batchReadRaw(spreadsheetId, accessToken, info, ['Documents']);
        const parsed = this.parseDocuments(tables.Documents);
        const doc = parsed.items.find((d) => d.ID === payload.id);
        if (!doc) throw new Error('Dokumen tidak ditemukan.');
        const status = String(payload.status || '') as DocumentStatus;
        if (!VALID_STATUS[doc.Type].includes(status)) throw new Error('Status tidak valid.');
        if (doc.Type === 'Invoice' && (status === 'Paid' || status === 'Partial')) {
          throw new Error('Status Lunas/Dibayar Sebagian otomatis berubah saat pembayaran dicatat.');
        }
        await this.updateRow(spreadsheetId, accessToken, 'Documents', doc._rowNum, parsed.headers, {
          ...doc,
          Status: status,
          UpdatedAt: nowStamp(),
        });
        await this.recalcDocRow(spreadsheetId, accessToken, info, doc.ID);
        await this.appendLog(
          spreadsheetId,
          accessToken,
          info,
          user,
          `STATUS_${status.toUpperCase()}`,
          doc.Number
        );
        return true;
      }

      case 'docs.convert': {
        const tables = await this.batchReadRaw(spreadsheetId, accessToken, info, [
          'Documents',
          'Items',
          'Settings',
        ]);
        const parsedDocs = this.parseDocuments(tables.Documents);
        const q = parsedDocs.items.find((d) => d.ID === payload.id && d.Type === 'Quotation');
        if (!q) throw new Error('Penawaran tidak ditemukan.');
        if (q.Status === 'Converted') {
          throw new Error('Penawaran ini sudah dikonversi menjadi invoice.');
        }
        const items = this.parseItems(tables.Items)
          .items.filter((i) => i.DocID === q.ID)
          .sort((a, b) => a.Line - b.Line);
        const settingsMap = this.parseSettingsMap(tables.Settings).map;
        const today = todayIso();
        const dueDays = parseInt(settingsMap.DefaultDueDays || '14', 10) || 14;

        const created = (await this.handle('docs.save', spreadsheetId, accessToken, googleUser, {
          type: 'Invoice',
          clientId: q.ClientID,
          date: today,
          dueDate: addDaysIso(today, dueDays),
          subject: q.Subject,
          discountType: q.DiscountPct > 0 ? 'percent' : 'nominal',
          discountValue: q.DiscountPct > 0 ? q.DiscountPct : q.DiscountAmt,
          taxPct: q.TaxPct,
          notes: q.Notes,
          terms: settingsMap.DefaultTerms || DEFAULTS.DefaultTerms,
          status: 'Draft',
          sourceId: q.ID,
          items: items.map((i) => ({
            description: i.Description,
            qty: i.Qty,
            unit: i.Unit,
            price: i.Price,
          })),
        })) as { id: string; number: string };

        // Re-read quote row index in case anything shifted, then mark Converted
        const refreshedDocs = this.parseDocuments(
          (await this.batchReadRaw(spreadsheetId, accessToken, info, ['Documents'])).Documents
        );
        const qRef = refreshedDocs.items.find((d) => d.ID === q.ID);
        if (qRef) {
          await this.updateRow(
            spreadsheetId,
            accessToken,
            'Documents',
            qRef._rowNum,
            refreshedDocs.headers,
            { ...qRef, Status: 'Converted', UpdatedAt: nowStamp() }
          );
        }
        await this.appendLog(
          spreadsheetId,
          accessToken,
          info,
          user,
          'KONVERSI',
          `${q.Number} -> ${created.number}`
        );
        return created;
      }

      case 'docs.delete': {
        const tables = await this.batchReadRaw(spreadsheetId, accessToken, info, [
          'Documents',
          'Items',
          'Payments',
        ]);
        const doc = this.parseDocuments(tables.Documents).items.find((d) => d.ID === payload.id);
        if (!doc) throw new Error('Dokumen tidak ditemukan.');
        const itemRows = this.parseItems(tables.Items)
          .items.filter((i) => i.DocID === doc.ID)
          .map((i) => i._rowNum);
        const payRows = this.parsePayments(tables.Payments)
          .items.filter((p) => p.DocID === doc.ID)
          .map((p) => p._rowNum);

        if (info.sheetMap.Documents !== undefined) {
          await this.deleteRows(spreadsheetId, accessToken, info.sheetMap.Documents, [doc._rowNum]);
        }
        if (itemRows.length > 0 && info.sheetMap.Items !== undefined) {
          await this.deleteRows(spreadsheetId, accessToken, info.sheetMap.Items, itemRows);
        }
        if (payRows.length > 0 && info.sheetMap.Payments !== undefined) {
          await this.deleteRows(spreadsheetId, accessToken, info.sheetMap.Payments, payRows);
        }
        await this.appendLog(spreadsheetId, accessToken, info, user, 'DOKUMEN_HAPUS', doc.Number);
        return true;
      }

      case 'docs.pdf':
        throw new Error(
          'Gunakan tombol "Cetak atau PDF" untuk menyimpan PDF dari browser saat terhubung langsung ke Google Sheets.'
        );

      case 'docs.email':
        throw new Error(
          'Kirim email otomatis membutuhkan Google Apps Script Web App. Anda dapat mengunduh PDF via "Cetak atau PDF" terlebih dahulu.'
        );

      case 'payments.add': {
        const activeInfo = await this.ensureTab(spreadsheetId, accessToken, info, 'Payments');
        const tables = await this.batchReadRaw(spreadsheetId, accessToken, activeInfo, [
          'Documents',
          'Payments',
        ]);
        const doc = this.parseDocuments(tables.Documents).items.find(
          (d) => d.ID === payload.docId && d.Type === 'Invoice'
        );
        if (!doc) throw new Error('Invoice tidak ditemukan.');
        if (doc.Status === 'Cancelled') {
          throw new Error('Invoice yang dibatalkan tidak dapat menerima pembayaran.');
        }
        const amount = Math.round(Number(payload.amount) || 0);
        if (amount <= 0) throw new Error('Jumlah pembayaran harus lebih dari 0.');
        if (amount > doc.Balance) throw new Error('Jumlah melebihi sisa tagihan.');
        const date = String(payload.date || '');
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Tanggal pembayaran tidak valid.');

        const parsedPays = this.parsePayments(tables.Payments);
        const rec: PaymentRecord = {
          ID: newId('P'),
          DocID: doc.ID,
          Date: date,
          Amount: amount,
          Method: String(payload.method || 'Transfer Bank'),
          Reference: String(payload.reference || '').trim(),
          Note: String(payload.note || '').trim(),
          CreatedBy: user.name,
          CreatedAt: nowStamp(),
        };
        await this.appendRows(spreadsheetId, accessToken, 'Payments', [
          this.toRowArray(parsedPays.headers, rec as unknown as Record<string, unknown>),
        ]);
        await this.recalcDocRow(spreadsheetId, accessToken, activeInfo, doc.ID);
        await this.appendLog(
          spreadsheetId,
          accessToken,
          activeInfo,
          user,
          'PEMBAYARAN',
          `${doc.Number} ${formatRupiah(amount)}`
        );
        return true;
      }

      case 'payments.delete': {
        const tables = await this.batchReadRaw(spreadsheetId, accessToken, info, ['Payments']);
        const pay = this.parsePayments(tables.Payments).items.find((p) => p.ID === payload.id);
        if (!pay) throw new Error('Pembayaran tidak ditemukan.');
        if (info.sheetMap.Payments !== undefined) {
          await this.deleteRows(spreadsheetId, accessToken, info.sheetMap.Payments, [pay._rowNum]);
        }
        await this.recalcDocRow(spreadsheetId, accessToken, info, pay.DocID);
        await this.appendLog(
          spreadsheetId,
          accessToken,
          info,
          user,
          'PEMBAYARAN_HAPUS',
          `${pay.DocID} ${pay.Amount}`
        );
        return true;
      }

      case 'reports.summary': {
        const from = String(payload.from || '0000-00-00');
        const to = String(payload.to || '9999-99-99');
        const today = todayIso();
        const tables = await this.batchReadRaw(spreadsheetId, accessToken, info, [
          'Documents',
          'Payments',
        ]);
        const docs = this.parseDocuments(tables.Documents).items.filter(
          (d) => this.isLiveInvoice(d) && d.Date >= from && d.Date <= to
        );
        const pays = this.parsePayments(tables.Payments).items.filter(
          (p) => p.Date >= from && p.Date <= to
        );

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
        const tables = await this.batchReadRaw(spreadsheetId, accessToken, info, ['Documents']);
        const docs = this.parseDocuments(tables.Documents)
          .items.filter((d) => this.isLiveInvoice(d) && d.Date >= from && d.Date <= to)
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
        await this.appendLog(spreadsheetId, accessToken, info, user, 'EKSPOR_LAPORAN', filename);
        return {
          name: filename,
          csvContent: `\ufeff${lines.join('\r\n')}`,
          url: '',
          downloadUrl: '',
        };
      }

      case 'settings.save': {
        const tables = await this.batchReadRaw(spreadsheetId, accessToken, info, ['Settings']);
        const pairs: Record<string, string> = {};
        for (const k of EDITABLE_KEYS) {
          if (payload[k] !== undefined) {
            const val = String(payload[k]);
            if (
              val.trim() === '' &&
              (k === 'TaxPct' || k === 'DefaultDueDays' || k === 'QuoteValidDays')
            ) {
              pairs[k] = DEFAULTS[k];
            } else {
              pairs[k] = val;
            }
          }
        }
        await this.upsertSettings(spreadsheetId, accessToken, info, tables.Settings, pairs);
        await this.appendLog(spreadsheetId, accessToken, info, user, 'PENGATURAN', 'Pengaturan diperbarui');
        const nextTables = await this.batchReadRaw(spreadsheetId, accessToken, info, ['Settings']);
        return this.publicSettings(this.parseSettingsMap(nextTables.Settings).map);
      }

      case 'settings.logo': {
        const base64 = String(payload.data || '');
        if (!base64) throw new Error('File logo tidak ditemukan.');
        const bytes = Buffer.from(base64, 'base64');
        if (bytes.length > 1500000) throw new Error('Ukuran logo terlalu besar (maks 1,5 MB).');
        const uri = `data:image/png;base64,${base64}`;
        const tables = await this.batchReadRaw(spreadsheetId, accessToken, info, ['Settings']);
        await this.upsertSettings(spreadsheetId, accessToken, info, tables.Settings, {
          LogoDataUri: uri,
        });
        await this.appendLog(spreadsheetId, accessToken, info, user, 'LOGO', 'Logo diperbarui');
        return { logo: uri };
      }

      case 'users.list':
        return this.parseUsers(usersTables.Users).items.map<UserRecord>((u) => ({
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
        const activeInfo = await this.ensureTab(spreadsheetId, accessToken, info, 'Users');
        const parsed = this.parseUsers(
          (await this.batchReadRaw(spreadsheetId, accessToken, activeInfo, ['Users'])).Users
        );
        const username = String(payload.Username || '').trim().toLowerCase();
        const name = String(payload.Name || '').trim();
        const role: UserRole = payload.Role === 'Admin' ? 'Admin' : 'Staff';
        if (!/^[a-z0-9._-]{3,30}$/.test(username)) {
          throw new Error('Username 3-30 karakter (huruf kecil, angka, titik, strip, garis bawah).');
        }
        if (!name) throw new Error('Nama lengkap wajib diisi.');
        if (parsed.items.some((u) => u.Username.toLowerCase() === username && u.ID !== payload.ID)) {
          throw new Error('Username sudah digunakan.');
        }
        const active = payload.Active !== false;

        if (payload.ID) {
          const existing = parsed.items.find((u) => u.ID === payload.ID);
          if (!existing) throw new Error('Pengguna tidak ditemukan.');
          let pwHash = existing.PasswordHash;
          let salt = existing.Salt;
          if (payload.password) {
            const pw = String(payload.password);
            if (pw.length < 6) throw new Error('Password minimal 6 karakter.');
            salt = crypto.randomBytes(16).toString('hex');
            pwHash = hashPassword(pw, salt);
          }
          await this.updateRow(spreadsheetId, accessToken, 'Users', existing._rowNum, parsed.headers, {
            ...existing,
            Username: username,
            Name: name,
            Email: String(payload.Email || '').trim(),
            Role: role,
            Active: active,
            PasswordHash: pwHash,
            Salt: salt,
          });
          await this.appendLog(spreadsheetId, accessToken, activeInfo, user, 'PENGGUNA_UBAH', username);
          return { ID: existing.ID };
        }

        const pw = String(payload.password || 'google-oauth-user');
        if (pw.length < 6) throw new Error('Password minimal 6 karakter.');
        const salt = crypto.randomBytes(16).toString('hex');
        const id = newId('U');
        await this.appendRows(spreadsheetId, accessToken, 'Users', [
          this.toRowArray(parsed.headers, {
            ID: id,
            Username: username,
            Name: name,
            Email: String(payload.Email || '').trim(),
            Role: role,
            PasswordHash: hashPassword(pw, salt),
            Salt: salt,
            Active: active,
            CreatedAt: nowStamp(),
            LastLogin: '',
          }),
        ]);
        await this.appendLog(spreadsheetId, accessToken, activeInfo, user, 'PENGGUNA_BARU', username);
        return { ID: id };
      }

      case 'users.delete': {
        const parsed = this.parseUsers(usersTables.Users);
        const target = parsed.items.find((u) => u.ID === payload.id);
        if (!target) throw new Error('Pengguna tidak ditemukan.');
        if (target.ID === user.id) {
          throw new Error('Anda tidak dapat menghapus akun yang sedang digunakan.');
        }
        if (info.sheetMap.Users !== undefined) {
          await this.deleteRows(spreadsheetId, accessToken, info.sheetMap.Users, [target._rowNum]);
        }
        await this.appendLog(spreadsheetId, accessToken, info, user, 'PENGGUNA_HAPUS', target.Username);
        return true;
      }

      case 'account.password':
        throw new Error(
          'Anda masuk menggunakan akun Google. Pengaturan kata sandi dikelola melalui akun Google Anda.'
        );

      case 'logs.list': {
        const tables = await this.batchReadRaw(spreadsheetId, accessToken, info, ['Logs']);
        return this.parseLogs(tables.Logs).reverse().slice(0, 300);
      }

      case 'system.check': {
        const tables = await this.batchReadRaw(spreadsheetId, accessToken, info, [
          'Clients',
          'Services',
          'Documents',
        ]);
        const clients = this.parseClients(tables.Clients).items;
        const services = this.parseServices(tables.Services).items;
        const docs = this.parseDocuments(tables.Documents).items;
        const items: SystemCheckItem[] = [
          {
            name: 'Koneksi Langsung Google Sheets API',
            ok: true,
            detail: `Terhubung ke "${info.title}" (${info.existingTabs.length} tab)`,
          },
          {
            name: 'Kelengkapan Tab Struktur Bisnis',
            ok: info.missingTabs.length === 0,
            detail:
              info.missingTabs.length === 0
                ? `${clients.length} klien • ${services.length} layanan • ${docs.length} dokumen`
                : `Tab belum dibuat: ${info.missingTabs.join(', ')}`,
          },
          {
            name: 'Pratinjau & Cetak PDF Browser',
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
