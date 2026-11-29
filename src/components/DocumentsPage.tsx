import { useMemo, useState } from 'react';
import { FilePlus2, Search } from 'lucide-react';
import type { DocumentStatus, DocumentSummary, DocumentType } from '../types/suite.ts';
import { formatDateId, formatRupiah } from '../utils/businessMath.ts';
import { StatusBadge } from './StatusBadge.tsx';

interface DocumentsPageProps {
  type: DocumentType;
  rows: DocumentSummary[];
  sumTotal: number;
  sumBalance: number;
  loading: boolean;
  symbol: string;
  onRefresh: (q: string, status: string) => void;
  onCreate: () => void;
  onOpenDoc: (id: string) => void;
}

const INVOICE_FILTERS: { value: '' | DocumentStatus; label: string }[] = [
  { value: '', label: 'Semua' },
  { value: 'Draft', label: 'Draft' },
  { value: 'Sent', label: 'Terkirim' },
  { value: 'Partial', label: 'Sebagian' },
  { value: 'Paid', label: 'Lunas' },
  { value: 'Overdue', label: 'Jatuh Tempo' },
  { value: 'Cancelled', label: 'Dibatalkan' },
];

const QUOTE_FILTERS: { value: '' | DocumentStatus; label: string }[] = [
  { value: '', label: 'Semua' },
  { value: 'Draft', label: 'Draft' },
  { value: 'Sent', label: 'Terkirim' },
  { value: 'Accepted', label: 'Disetujui' },
  { value: 'Rejected', label: 'Ditolak' },
  { value: 'Converted', label: 'Jadi Invoice' },
];

export function DocumentsPage({
  type,
  rows,
  sumTotal,
  sumBalance,
  loading,
  symbol,
  onCreate,
  onOpenDoc,
}: DocumentsPageProps) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'' | DocumentStatus>('');

  const filters = type === 'Invoice' ? INVOICE_FILTERS : QUOTE_FILTERS;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((d) => {
      if (statusFilter && d.Status !== statusFilter) return false;
      if (q && !`${d.Number} ${d.ClientName} ${d.Subject}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [rows, query, statusFilter]);

  const title = type === 'Invoice' ? 'Daftar Invoice' : 'Daftar Penawaran';
  const ctaLabel = type === 'Invoice' ? 'Buat Invoice' : 'Buat Penawaran';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-slate-900">
            {title}
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            {filtered.length} dokumen • Total nilai{' '}
            <span className="font-bold text-slate-800">{formatRupiah(sumTotal, symbol)}</span>
            {type === 'Invoice' && (
              <>
                {' '}
                • Sisa piutang{' '}
                <span className="font-bold text-[#9A7612]">
                  {formatRupiah(sumBalance, symbol)}
                </span>
              </>
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={onCreate}
          className="inline-flex items-center gap-2 rounded-lg bg-[#0E1013] px-4 py-2.5 text-xs font-bold text-[#C9A02A] hover:bg-slate-800 whitespace-nowrap shrink-0 transition"
        >
          <FilePlus2 className="h-4 w-4" />
          {ctaLabel}
        </button>
      </div>

      {/* Filters + Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {filters.map((f) => {
            const active = statusFilter === f.value;
            return (
              <button
                key={f.label}
                type="button"
                onClick={() => setStatusFilter(f.value)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition whitespace-nowrap ${
                  active
                    ? 'bg-[#0E1013] text-[#C9A02A]'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari nomor, klien, proyek..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs text-slate-900 focus:border-[#C9A02A] focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      {/* List */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        {loading && rows.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">Memuat dokumen...</div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center">
            <div className="text-sm font-bold text-slate-800">Tidak ada dokumen ditemukan</div>
            <p className="mt-1 text-xs text-slate-500">
              Ubah filter pencarian atau buat {type === 'Invoice' ? 'invoice' : 'penawaran'} baru.
            </p>
          </div>
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Nomor</th>
                    <th className="px-4 py-3">Klien &amp; Perihal</th>
                    <th className="px-4 py-3">Tanggal</th>
                    <th className="px-4 py-3">
                      {type === 'Invoice' ? 'Jatuh Tempo' : 'Berlaku s/d'}
                    </th>
                    <th className="px-4 py-3 text-right">Total</th>
                    {type === 'Invoice' && <th className="px-4 py-3 text-right">Sisa</th>}
                    <th className="px-5 py-3 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((doc) => (
                    <tr
                      key={doc.ID}
                      onClick={() => onOpenDoc(doc.ID)}
                      className="cursor-pointer hover:bg-slate-50 transition"
                    >
                      <td className="px-5 py-3.5 font-mono font-bold text-slate-900 whitespace-nowrap">
                        {doc.Number}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="font-bold text-slate-900">{doc.ClientName}</div>
                        <div className="truncate max-w-xs text-[11px] text-slate-500">
                          {doc.Subject || '-'}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-slate-600 whitespace-nowrap">
                        {formatDateId(doc.Date)}
                      </td>
                      <td className="px-4 py-3.5 text-slate-600 whitespace-nowrap">
                        {formatDateId(doc.DueDate)}
                      </td>
                      <td className="px-4 py-3.5 text-right font-bold text-slate-900 tabular-nums whitespace-nowrap">
                        {formatRupiah(doc.Total, symbol)}
                      </td>
                      {type === 'Invoice' && (
                        <td className="px-4 py-3.5 text-right font-semibold text-slate-700 tabular-nums whitespace-nowrap">
                          {formatRupiah(doc.Balance, symbol)}
                        </td>
                      )}
                      <td className="px-5 py-3.5 text-right">
                        <StatusBadge status={doc.Status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile cards */}
            <div className="divide-y divide-slate-100 md:hidden">
              {filtered.map((doc) => (
                <button
                  key={doc.ID}
                  type="button"
                  onClick={() => onOpenDoc(doc.ID)}
                  className="w-full p-4 text-left hover:bg-slate-50 transition"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-slate-900">{doc.Number}</span>
                    <StatusBadge status={doc.Status} />
                  </div>
                  <div className="mt-1.5 text-sm font-bold text-slate-900">{doc.ClientName}</div>
                  {doc.Subject && (
                    <div className="mt-0.5 truncate text-xs text-slate-500">{doc.Subject}</div>
                  )}
                  <div className="mt-2.5 flex items-center justify-between text-xs">
                    <span className="text-slate-500">{formatDateId(doc.Date)}</span>
                    <span className="font-bold text-slate-900 tabular-nums">
                      {formatRupiah(doc.Total, symbol)}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
