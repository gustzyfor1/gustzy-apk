import type { DocumentItemInput, DocumentStatus, DocumentType } from '../types/suite.ts';

export const MONTHS_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
] as const;

export const STATUS_LABELS: Record<DocumentStatus, string> = {
  Draft: 'Draft',
  Sent: 'Terkirim',
  Partial: 'Dibayar sebagian',
  Paid: 'Lunas',
  Overdue: 'Jatuh tempo',
  Cancelled: 'Dibatalkan',
  Accepted: 'Disetujui',
  Rejected: 'Ditolak',
  Converted: 'Jadi invoice',
};

export function formatRupiah(amount: number | string | null | undefined, symbol = 'Rp'): string {
  const n = Math.round(Number(amount) || 0);
  const abs = Math.abs(n);
  const formatted = String(abs).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${n < 0 ? '-' : ''}${symbol} ${formatted}`;
}

export function formatShortNumber(amount: number): string {
  const n = Math.round(amount);
  if (n >= 1e9) return `${Number((n / 1e9).toFixed(1))} M`;
  if (n >= 1e6) return `${Number((n / 1e6).toFixed(1))} jt`;
  if (n >= 1e3) return `${Math.round(n / 1e3)} rb`;
  return String(n);
}

export function formatDateId(isoDate: string | null | undefined): string {
  if (!isoDate) return '-';
  const parts = String(isoDate).slice(0, 10).split('-');
  if (parts.length !== 3) return String(isoDate);
  const monthIdx = Number(parts[1]) - 1;
  if (monthIdx < 0 || monthIdx > 11) return String(isoDate);
  return `${Number(parts[2])} ${MONTHS_ID[monthIdx].slice(0, 3)} ${parts[0]}`;
}

export function formatMonthLabel(ymKey: string): string {
  const parts = ymKey.split('-');
  if (parts.length !== 2) return ymKey;
  const monthIdx = Number(parts[1]) - 1;
  if (monthIdx < 0 || monthIdx > 11) return ymKey;
  return `${MONTHS_ID[monthIdx].slice(0, 3)} '${parts[0].slice(2)}`;
}

export function todayIso(): string {
  const d = new Date();
  const z = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}

export function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

export function getEffectiveStatus(
  doc: { Type: DocumentType; Status: DocumentStatus; Balance: number; DueDate?: string },
  today: string
): DocumentStatus {
  if (
    doc.Type === 'Invoice' &&
    (doc.Status === 'Sent' || doc.Status === 'Partial') &&
    doc.Balance > 0 &&
    doc.DueDate &&
    doc.DueDate < today
  ) {
    return 'Overdue';
  }
  return doc.Status;
}

export interface CalculatedTotals {
  items: { Line: number; Description: string; Qty: number; Unit: string; Price: number; Amount: number }[];
  subtotal: number;
  discountPct: number;
  discountAmt: number;
  taxPct: number;
  taxAmt: number;
  total: number;
}

export function calculateDocumentTotals(
  items: DocumentItemInput[],
  discountType: 'nominal' | 'percent',
  discountValue: number | string,
  taxPctInput: number | string
): CalculatedTotals {
  const parseNum = (val: unknown) => {
    const n = Number(String(val ?? 0).replace(/,/g, ''));
    return Number.isFinite(n) ? n : 0;
  };
  const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

  let subtotal = 0;
  const cleanItems = (items || [])
    .filter((item) => String(item.description || '').trim().length > 0)
    .map((item, idx) => {
      const qty = Math.max(0, parseNum(item.qty));
      const price = Math.max(0, parseNum(item.price));
      const amount = Math.round(qty * price);
      subtotal += amount;
      return {
        Line: idx + 1,
        Description: String(item.description).trim(),
        Qty: qty,
        Unit: String(item.unit || '').trim(),
        Price: price,
        Amount: amount,
      };
    });

  let discountPct = 0;
  let discountAmt = 0;
  if (discountType === 'percent') {
    discountPct = clamp(parseNum(discountValue), 0, 100);
    discountAmt = Math.round((subtotal * discountPct) / 100);
  } else {
    discountAmt = clamp(Math.round(parseNum(discountValue)), 0, subtotal);
  }

  const taxable = subtotal - discountAmt;
  const taxPct = clamp(parseNum(taxPctInput), 0, 100);
  const taxAmt = Math.round((taxable * taxPct) / 100);

  return {
    items: cleanItems,
    subtotal,
    discountPct,
    discountAmt,
    taxPct,
    taxAmt,
    total: taxable + taxAmt,
  };
}

export function validateAppsScriptUrl(
  rawUrl: string
): { ok: true; url: string } | { ok: false; error: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { ok: false, error: 'URL Web App Apps Script wajib diisi.' };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return { ok: false, error: 'URL Apps Script harus menggunakan protokol https://.' };
    }
    const allowedHosts = ['script.google.com', 'script.googleusercontent.com'];
    if (!allowedHosts.includes(parsed.hostname)) {
      return {
        ok: false,
        error: 'Host harus berasal dari script.google.com (URL Web App Deployment).',
      };
    }
    if (!parsed.pathname.includes('/macros/') || !parsed.pathname.endsWith('/exec')) {
      return {
        ok: false,
        error: 'Gunakan URL deployment Web App yang berakhiran /exec.',
      };
    }
    return { ok: true, url: parsed.toString() };
  } catch {
    return { ok: false, error: 'Format URL Apps Script tidak valid.' };
  }
}

export function parseGoogleSheetsUrl(
  rawInput: string
): { ok: true; spreadsheetId: string; url: string } | { ok: false; error: string } {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { ok: false, error: 'URL atau ID Google Sheets wajib diisi.' };
  }

  // Raw spreadsheet ID support
  if (/^[a-zA-Z0-9_-]{20,100}$/.test(trimmed) && !trimmed.includes('://')) {
    return {
      ok: true,
      spreadsheetId: trimmed,
      url: `https://docs.google.com/spreadsheets/d/${trimmed}/edit`,
    };
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return { ok: false, error: 'URL Google Sheets harus menggunakan protokol https://.' };
    }
    if (parsed.hostname !== 'docs.google.com') {
      return {
        ok: false,
        error: 'URL harus berasal dari docs.google.com/spreadsheets/d/...',
      };
    }
    const match = parsed.pathname.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]{15,100})/);
    if (!match) {
      return {
        ok: false,
        error: 'ID Google Sheets tidak ditemukan pada URL tersebut.',
      };
    }
    const spreadsheetId = match[1];
    return {
      ok: true,
      spreadsheetId,
      url: `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
    };
  } catch {
    return { ok: false, error: 'Format URL Google Sheets tidak valid.' };
  }
}

export function niceChartMax(value: number): number {
  const safe = Math.max(1000, value);
  const power = Math.pow(10, Math.floor(Math.log10(safe)));
  const fraction = safe / power;
  const step = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10;
  return step * power;
}
