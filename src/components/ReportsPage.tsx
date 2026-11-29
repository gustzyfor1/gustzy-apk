import { useState } from 'react';
import { Download, Filter } from 'lucide-react';
import type { ReportSummary } from '../types/suite.ts';
import { formatMonthLabel, formatRupiah, todayIso } from '../utils/businessMath.ts';

interface ReportsPageProps {
  summary: ReportSummary | null;
  loading: boolean;
  symbol: string;
  onFilter: (from: string, to: string) => void;
  onExportCsv: (from: string, to: string) => Promise<void>;
}

export function ReportsPage({ summary, loading, symbol, onFilter, onExportCsv }: ReportsPageProps) {
  const yearStart = `${todayIso().slice(0, 4)}-01-01`;
  const [from, setFrom] = useState(yearStart);
  const [to, setTo] = useState(todayIso());
  const [exporting, setExporting] = useState(false);

  async function handleExport() {
    setExporting(true);
    try {
      await onExportCsv(from, to);
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-slate-900">
            Laporan Keuangan
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Ringkasan omzet, pajak PPN, piutang, performa per bulan, dan ekspor CSV.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExport}
          disabled={exporting}
          className="inline-flex items-center gap-2 rounded-lg bg-[#0E1013] px-4 py-2.5 text-xs font-bold text-[#C9A02A] hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap"
        >
          <Download className="h-4 w-4" />
          {exporting ? 'Menyiapkan CSV...' : 'Ekspor Laporan CSV'}
        </button>
      </div>

      {/* Period Filter */}
      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-slate-500">Dari Tanggal</label>
          <input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-slate-500">Sampai</label>
          <input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
          />
        </div>
        <button
          type="button"
          onClick={() => onFilter(from, to)}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-4 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100"
        >
          <Filter className="h-3.5 w-3.5" />
          Terapkan Periode
        </button>
      </div>

      {summary && (
        <>
          {/* Stat cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs font-semibold text-slate-500">Omzet Tagihan ({summary.count})</div>
              <div className="mt-1.5 font-display text-lg font-extrabold text-slate-900 tabular-nums">
                {formatRupiah(summary.billed, symbol)}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs font-semibold text-slate-500">Pembayaran Masuk</div>
              <div className="mt-1.5 font-display text-lg font-extrabold text-emerald-700 tabular-nums">
                {formatRupiah(summary.received, symbol)}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs font-semibold text-slate-500">Piutang / Jatuh Tempo</div>
              <div className="mt-1.5 font-display text-lg font-extrabold text-[#9A7612] tabular-nums">
                {formatRupiah(summary.outstanding, symbol)}
              </div>
              {summary.overdue > 0 && (
                <div className="text-[11px] font-semibold text-rose-600 tabular-nums">
                  {formatRupiah(summary.overdue, symbol)} jatuh tempo
                </div>
              )}
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs font-semibold text-slate-500">Total Pajak (PPN)</div>
              <div className="mt-1.5 font-display text-lg font-extrabold text-slate-900 tabular-nums">
                {formatRupiah(summary.tax, symbol)}
              </div>
              <div className="text-[11px] text-slate-400 tabular-nums">
                Diskon {formatRupiah(summary.discount, symbol)}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Top clients */}
            <div className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="text-sm font-bold text-slate-900 mb-3">Klien Terbesar</h2>
              {summary.clients.length === 0 ? (
                <p className="text-xs text-slate-400">Belum ada data pada periode ini.</p>
              ) : (
                <div className="divide-y divide-slate-100 text-xs">
                  {summary.clients.map((c) => (
                    <div key={c.name} className="flex items-center justify-between py-2.5 gap-3">
                      <div>
                        <div className="font-bold text-slate-900">{c.name}</div>
                        <div className="text-[11px] text-slate-500">{c.count} invoice</div>
                      </div>
                      <div className="text-right tabular-nums">
                        <div className="font-bold text-slate-900">
                          {formatRupiah(c.billed, symbol)}
                        </div>
                        {c.due > 0 && (
                          <div className="text-[11px] text-[#9A7612]">
                            Sisa {formatRupiah(c.due, symbol)}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Monthly + Methods */}
            <div className="lg:col-span-6 space-y-5">
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <h2 className="text-sm font-bold text-slate-900 mb-3">Rekap Per Bulan</h2>
                {summary.months.length === 0 ? (
                  <p className="text-xs text-slate-400">Tidak ada transaksi pada periode ini.</p>
                ) : (
                  <div className="divide-y divide-slate-100 text-xs">
                    {summary.months.map((m) => (
                      <div key={m.key} className="flex items-center justify-between py-2">
                        <span className="font-semibold text-slate-700">
                          {formatMonthLabel(m.key)}
                        </span>
                        <div className="flex gap-4 tabular-nums">
                          <span className="text-slate-600">
                            Tagih: <b>{formatRupiah(m.billed, symbol)}</b>
                          </span>
                          <span className="text-emerald-700">
                            Masuk: <b>{formatRupiah(m.received, symbol)}</b>
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <h2 className="text-sm font-bold text-slate-900 mb-3">Metode Pembayaran</h2>
                {summary.methods.length === 0 ? (
                  <p className="text-xs text-slate-400">Belum ada pembayaran pada periode ini.</p>
                ) : (
                  <div className="divide-y divide-slate-100 text-xs">
                    {summary.methods.map((m) => (
                      <div key={m.method} className="flex items-center justify-between py-2">
                        <span className="font-semibold text-slate-700">{m.method}</span>
                        <span className="font-bold text-slate-900 tabular-nums">
                          {formatRupiah(m.amount, symbol)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
