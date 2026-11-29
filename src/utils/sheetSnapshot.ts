import type {
  ClientRecord,
  DocumentFull,
  DocumentItem,
  DocumentStatus,
  DocumentType,
  LogRecord,
  PaymentRecord,
  ServiceRecord,
  UserRole,
} from '../types/suite.ts';

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface PublicSheetUserRow {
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

export interface PublicSheetSnapshot {
  spreadsheetId: string;
  spreadsheetUrl: string;
  title: string;
  syncedTabs: string[];
  missingTabs: string[];
  settings: Record<string, string>;
  users: PublicSheetUserRow[];
  clients: ClientRecord[];
  services: ServiceRecord[];
  documents: DocumentFull[];
  items: DocumentItem[];
  payments: PaymentRecord[];
  logs: LogRecord[];
}

const SHEET_TABS = [
  'Settings',
  'Users',
  'Clients',
  'Services',
  'Documents',
  'Items',
  'Payments',
  'Logs',
] as const;

type SheetTabName = (typeof SHEET_TABS)[number];

const REQUIRED_HEADERS: Record<SheetTabName, string[]> = {
  Settings: ['key', 'value'],
  Users: ['id', 'username', 'role'],
  Clients: ['id', 'name', 'company'],
  Services: ['id', 'category', 'name', 'price'],
  Documents: ['id', 'number', 'type', 'total'],
  Items: ['docid', 'description', 'qty', 'price'],
  Payments: ['id', 'docid', 'amount'],
  Logs: ['time', 'action'],
};

const VALID_DOC_TYPES: DocumentType[] = ['Invoice', 'Quotation'];
const VALID_DOC_STATUSES: DocumentStatus[] = [
  'Draft',
  'Sent',
  'Partial',
  'Paid',
  'Overdue',
  'Cancelled',
  'Accepted',
  'Rejected',
  'Converted',
];

/**
 * RFC-4180 compliant CSV parser supporting UTF-8 BOM, CRLF/LF/CR,
 * escaped double quotes (""), and multi-line quoted cell values.
 */
export function parseCsv(rawText: string): string[][] {
  const text = rawText.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows.filter((r) => r.some((cell) => cell.trim() !== ''));
}

function parseNumberCell(raw: unknown): number {
  const cleaned = String(raw ?? '')
    .trim()
    .replace(/,/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

function parseBoolCell(raw: unknown, defaultVal = true): boolean {
  const s = String(raw ?? '')
    .trim()
    .toLowerCase();
  if (!s) return defaultVal;
  if (s === 'false' || s === '0' || s === 'no' || s === 'tidak') return false;
  if (s === 'true' || s === '1' || s === 'yes' || s === 'ya') return true;
  return defaultVal;
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'");
}

function extractSheetTitle(html: string): string {
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (!match) return 'Google Spreadsheet';
  const raw = decodeHtmlEntities(match[1]).replace(/\s+/g, ' ').trim();
  const stripped = raw.replace(/\s*-\s*Google\s+.*$/i, '').trim();
  return stripped || 'Google Spreadsheet';
}

function headerIndexMap(headers: string[]): Record<string, number> {
  const map: Record<string, number> = {};
  headers.forEach((h, idx) => {
    const key = h.trim().toLowerCase();
    if (key && map[key] === undefined) {
      map[key] = idx;
    }
  });
  return map;
}

function matchesTabHeaders(tab: SheetTabName, headers: string[]): boolean {
  const map = headerIndexMap(headers);
  return REQUIRED_HEADERS[tab].every((req) => map[req] !== undefined);
}

function rowsToObjects(rows: string[][]): Record<string, string>[] {
  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.trim());
  const out: Record<string, string>[] = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r.some((c) => c.trim() !== '')) continue;
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      if (h) obj[h] = r[idx] ?? '';
    });
    out.push(obj);
  }
  return out;
}

async function fetchWithTimeout(
  fetchImpl: FetchLike,
  url: string,
  timeoutMs = 12000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchPublicGoogleSheet(
  spreadsheetId: string,
  fetchImpl: FetchLike = fetch
): Promise<PublicSheetSnapshot> {
  if (!/^[a-zA-Z0-9_-]{15,100}$/.test(spreadsheetId)) {
    throw new Error('ID Google Sheets tidak valid.');
  }

  const encodedId = encodeURIComponent(spreadsheetId);
  const spreadsheetUrl = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;
  const htmlUrl = `https://docs.google.com/spreadsheets/d/${encodedId}/htmlview`;

  let title = 'Google Spreadsheet';
  try {
    const htmlResp = await fetchWithTimeout(fetchImpl, htmlUrl);
    const finalUrl = htmlResp.url || '';
    const html = await htmlResp.text();

    if (htmlResp.status === 404) {
      throw new Error('Spreadsheet tidak ditemukan. Periksa kembali URL Google Sheets Anda.');
    }
    if (
      htmlResp.status === 401 ||
      htmlResp.status === 403 ||
      finalUrl.includes('accounts.google.com') ||
      /<title[^>]*>[^<]*(Sign in|Masuk|Request access|Minta akses)/i.test(html)
    ) {
      throw new Error(
        'Spreadsheet masih bersifat Pribadi. Di Google Sheets klik "Bagikan (Share)" -> ubah Akses Umum menjadi "Siapa saja yang memiliki link (Anyone with the link)".'
      );
    }
    title = extractSheetTitle(html);
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.includes('Pribadi') || err.message.includes('tidak ditemukan'))
    ) {
      throw err;
    }
    // Proceed to gviz CSV checks if htmlview probe hit transient error
  }

  const csvResults = await Promise.all(
    SHEET_TABS.map(async (tab) => {
      const url = `https://docs.google.com/spreadsheets/d/${encodedId}/gviz/tq?tqx=out:csv&headers=1&sheet=${encodeURIComponent(tab)}`;
      const resp = await fetchWithTimeout(fetchImpl, url);
      const ctype = (resp.headers.get('content-type') || '').toLowerCase();
      const body = await resp.text();
      return { tab, status: resp.status, url: resp.url || '', ctype, body };
    })
  );

  for (const res of csvResults) {
    if (res.status === 404) {
      throw new Error('Spreadsheet tidak ditemukan. Periksa kembali URL Google Sheets Anda.');
    }
    if (
      res.status === 401 ||
      res.status === 403 ||
      res.url.includes('accounts.google.com') ||
      (res.ctype.includes('text/html') &&
        /(accounts\.google\.com|ServiceLogin|Request access|Sign in)/i.test(res.body))
    ) {
      throw new Error(
        'Spreadsheet masih bersifat Pribadi. Di Google Sheets klik "Bagikan (Share)" -> ubah Akses Umum menjadi "Siapa saja yang memiliki link (Anyone with the link)".'
      );
    }
  }

  const syncedTabs: string[] = [];
  const missingTabs: string[] = [];
  const settings: Record<string, string> = {};
  const users: PublicSheetUserRow[] = [];
  const clients: ClientRecord[] = [];
  const services: ServiceRecord[] = [];
  const documents: DocumentFull[] = [];
  const items: DocumentItem[] = [];
  const payments: PaymentRecord[] = [];
  const logs: LogRecord[] = [];

  for (const res of csvResults) {
    if (res.status < 200 || res.status >= 300 || res.ctype.includes('text/html')) {
      missingTabs.push(res.tab);
      continue;
    }

    const rows = parseCsv(res.body);
    if (rows.length === 0 || !matchesTabHeaders(res.tab, rows[0])) {
      missingTabs.push(res.tab);
      continue;
    }

    syncedTabs.push(res.tab);
    const objects = rowsToObjects(rows);

    switch (res.tab) {
      case 'Settings':
        for (const r of objects) {
          const k = (r.Key || '').trim();
          if (k) settings[k] = r.Value ?? '';
        }
        break;

      case 'Users':
        for (const r of objects) {
          const id = (r.ID || '').trim();
          const username = (r.Username || '').trim().toLowerCase();
          if (!id || !username) continue;
          users.push({
            ID: id,
            Username: username,
            Name: (r.Name || r.Username || '').trim(),
            Email: (r.Email || '').trim(),
            Role: r.Role === 'Admin' ? 'Admin' : 'Staff',
            PasswordHash: (r.PasswordHash || '').trim(),
            Salt: (r.Salt || '').trim(),
            Active: parseBoolCell(r.Active, true),
            CreatedAt: (r.CreatedAt || '').trim(),
            LastLogin: (r.LastLogin || '').trim(),
          });
        }
        break;

      case 'Clients':
        for (const r of objects) {
          const id = (r.ID || '').trim();
          if (!id) continue;
          clients.push({
            ID: id,
            Name: (r.Name || '').trim(),
            Company: (r.Company || '').trim(),
            Email: (r.Email || '').trim(),
            Phone: (r.Phone || '').trim(),
            Address: (r.Address || '').trim(),
            NPWP: (r.NPWP || '').trim(),
            Notes: (r.Notes || '').trim(),
            CreatedAt: (r.CreatedAt || '').trim(),
            UpdatedAt: (r.UpdatedAt || '').trim(),
          });
        }
        break;

      case 'Services':
        for (const r of objects) {
          const id = (r.ID || '').trim();
          const name = (r.Name || '').trim();
          if (!id || !name) continue;
          services.push({
            ID: id,
            Category: (r.Category || 'Layanan').trim(),
            Name: name,
            Description: (r.Description || '').trim(),
            Unit: (r.Unit || 'paket').trim(),
            Price: Math.max(0, parseNumberCell(r.Price)),
            Active: parseBoolCell(r.Active, true),
          });
        }
        break;

      case 'Documents':
        for (const r of objects) {
          const id = (r.ID || '').trim();
          if (!id) continue;
          const docType: DocumentType = VALID_DOC_TYPES.includes(r.Type as DocumentType)
            ? (r.Type as DocumentType)
            : 'Invoice';
          const status: DocumentStatus = VALID_DOC_STATUSES.includes(r.Status as DocumentStatus)
            ? (r.Status as DocumentStatus)
            : 'Draft';
          documents.push({
            ID: id,
            Number: (r.Number || id).trim(),
            Type: docType,
            Date: (r.Date || '').trim(),
            DueDate: (r.DueDate || '').trim(),
            ClientID: (r.ClientID || '').trim(),
            ClientName: (r.ClientName || '').trim(),
            Subject: (r.Subject || '').trim(),
            Subtotal: parseNumberCell(r.Subtotal),
            DiscountPct: parseNumberCell(r.DiscountPct),
            DiscountAmt: parseNumberCell(r.DiscountAmt),
            TaxPct: parseNumberCell(r.TaxPct),
            TaxAmt: parseNumberCell(r.TaxAmt),
            Total: parseNumberCell(r.Total),
            Paid: parseNumberCell(r.Paid),
            Balance: parseNumberCell(r.Balance),
            Status: status,
            Notes: (r.Notes || '').trim(),
            Terms: (r.Terms || '').trim(),
            PdfUrl: (r.PdfUrl || '').trim(),
            PdfId: (r.PdfId || '').trim(),
            SourceID: (r.SourceID || '').trim(),
            CreatedBy: (r.CreatedBy || '').trim(),
            CreatedAt: (r.CreatedAt || '').trim(),
            UpdatedAt: (r.UpdatedAt || '').trim(),
          });
        }
        break;

      case 'Items':
        for (const r of objects) {
          const docId = (r.DocID || '').trim();
          if (!docId) continue;
          items.push({
            DocID: docId,
            Line: Math.max(1, Math.round(parseNumberCell(r.Line)) || 1),
            Description: (r.Description || '').trim(),
            Qty: parseNumberCell(r.Qty),
            Unit: (r.Unit || '').trim(),
            Price: parseNumberCell(r.Price),
            Amount: parseNumberCell(r.Amount),
          });
        }
        break;

      case 'Payments':
        for (const r of objects) {
          const id = (r.ID || '').trim();
          const docId = (r.DocID || '').trim();
          if (!id || !docId) continue;
          payments.push({
            ID: id,
            DocID: docId,
            Date: (r.Date || '').trim(),
            Amount: parseNumberCell(r.Amount),
            Method: (r.Method || 'Transfer Bank').trim(),
            Reference: (r.Reference || '').trim(),
            Note: (r.Note || '').trim(),
            CreatedBy: (r.CreatedBy || '').trim(),
            CreatedAt: (r.CreatedAt || '').trim(),
          });
        }
        break;

      case 'Logs':
        for (const r of objects) {
          const time = (r.Time || '').trim();
          const action = (r.Action || '').trim();
          if (!time && !action) continue;
          logs.push({
            Time: time,
            User: (r.User || '-').trim(),
            Action: action,
            Detail: (r.Detail || '').trim(),
          });
        }
        break;
    }
  }

  if (syncedTabs.length === 0) {
    throw new Error(
      'Spreadsheet dapat diakses, namun tidak ditemukan tab skema Gustzy Official (Settings, Users, Clients, Services, Documents, Items, Payments, Logs).'
    );
  }

  return {
    spreadsheetId,
    spreadsheetUrl,
    title: settings.CompanyName ? `${title}` : title,
    syncedTabs,
    missingTabs,
    settings,
    users,
    clients,
    services,
    documents,
    items,
    payments,
    logs,
  };
}
