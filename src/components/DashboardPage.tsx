import {
  AlertCircle,
  ArrowUpRight,
  Clock,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  Users,
} from 'lucide-react';
import type { DashboardData, DocumentType, SuitePage } from '../types/suite.ts';
import {
  formatDateId,
  formatMonthLabel,
  formatRupiah,
  formatShortNumber,
  niceChartMax,
} from '../utils/businessMath.ts';
import { StatusBadge } from './StatusBadge.tsx';

interface DashboardPageProps {
  data: DashboardData | null;
  loading: boolean;
  symbol: string;
  userName: string;
  onCreateDoc: (type: DocumentType) => void;
  onOpenDoc: (id: string) => void;
  onNavigate: (page: SuitePage) => void;
}

export function DashboardPage({
  data,
  loading,
  symbol,
  userName,
  onCreateDoc,
  onOpenDoc,
  onNavigate,
}: DashboardPageProps) {
  if (loading && !data) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-44 rounded-xl bg-slate-200" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="h-24 rounded-xl bg-slate-200" />
          <div className="h-24 rounded-xl bg-slate-200" />
          <div className="h-24 rounded-xl bg-slate-200" />
          <div className="h-24 rounded-xl bg-slate-200" />
        </div>
      </div>
    );
  }

  const kpi = data?.kpi || {
    billed: 0,
    received: 0,
    outstanding: 0,
    overdueCount: 0,
    overdueAmount: 0,
    invoiceCount: 0,
    quoteOpen: 0,
    clientCount: 0,
  };
  const months = data?.months || [];
  const rawMax = Math.max(
    1000,
    ...months.map((m) => Math.max(m.billed || 0, m.received || 0))
  );
  const chartMax = niceChartMax(rawMax);
  const pctReceived = kpi.billed > 0 ? Math.min(100, Math.round((kpi.received / kpi.billed) * 100)) : 0;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Ringkasan Keuangan & Operasional
          </div>
          <h1 className="mt-0.5 font-display text-2xl font-extrabold tracking-tight text-slate-900">
            Halo, {userName}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onCreateDoc('Quotation')}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0 transition"
          >
            <FileSpreadsheet className="h-4 w-4 text-slate-600" />
            Penawaran Baru
          </button>
          <button
            type="button"
            onClick={() => onCreateDoc('Invoice')}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0E1013] px-4 py-2.5 text-xs font-bold text-[#C9A02A] hover:bg-slate-800 whitespace-nowrap shrink-0 transition"
          >
            <FilePlus2 className="h-4 w-4" />
            Buat Invoice
          </button>
        </div>
      </div>

      {/* Cut-corner Obsidian KPI Hero */}
      <section className="cut-corner relative overflow-hidden bg-[#0E1013] p-6 sm:p-7 text-white shadow-lg">
        <div
          className="pointer-events-none absolute right-0 top-0 h-56 w-56 opacity-20"
          style={{ background: 'radial-gradient(circle, #C9A02A 0%, transparent 70%)' }}
        />
        <div className="relative grid grid-cols-1 md:grid-cols-3 gap-6">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Total Tagihan Terbit
            </div>
            <div className="mt-1.5 font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-white tabular-nums">
              {formatRupiah(kpi.billed, symbol)}
            </div>
            <div className="mt-1 text-xs text-slate-400">
              Akumulasi invoice aktif &amp; terkirim
            </div>
          </div>

          <div className="md:border-l md:border-white/10 md:pl-6">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Pembayaran Diterima
            </div>
            <div className="mt-1.5 font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-emerald-400 tabular-nums">
              {formatRupiah(kpi.received, symbol)}
            </div>
            <div className="mt-1 text-xs text-slate-400">
              Rasio pelunasan <span className="font-bold text-white">{pctReceived}%</span>
            </div>
          </div>

          <div className="md:border-l md:border-white/10 md:pl-6">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Sisa Piutang Berjalan
            </div>
            <div className="mt-1.5 font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#C9A02A] tabular-nums">
              {formatRupiah(kpi.outstanding, symbol)}
            </div>
            {kpi.overdueCount > 0 ? (
              <div className="mt-1 inline-flex items-center gap-1.5 text-xs font-semibold text-rose-300">
                <AlertCircle className="h-3.5 w-3.5" />
                {kpi.overdueCount} invoice jatuh tempo ({formatRupiah(kpi.overdueAmount, symbol)})
              </div>
            ) : (
              <div className="mt-1 text-xs text-slate-400">Tidak ada invoice melewati jatuh tempo</div>
            )}
          </div>
        </div>
      </section>

      {/* 4 Stat Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('invoices')}
          className="rounded-xl border border-slate-200 bg-white p-4 text-left hover:border-[#C9A02A] transition"
        >
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Total Invoice</span>
            <FileText className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-2 font-display text-2xl font-extrabold text-slate-900 tabular-nums">
            {kpi.invoiceCount}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('quotes')}
          className="rounded-xl border border-slate-200 bg-white p-4 text-left hover:border-[#C9A02A] transition"
        >
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Penawaran Terbuka</span>
            <FileSpreadsheet className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-2 font-display text-2xl font-extrabold text-slate-900 tabular-nums">
            {kpi.quoteOpen}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('clients')}
          className="rounded-xl border border-slate-200 bg-white p-4 text-left hover:border-[#C9A02A] transition"
        >
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Klien Terdaftar</span>
            <Users className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-2 font-display text-2xl font-extrabold text-slate-900 tabular-nums">
            {kpi.clientCount}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('reports')}
          className="rounded-xl border border-slate-200 bg-white p-4 text-left hover:border-[#C9A02A] transition"
        >
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Kolektibilitas</span>
            <ArrowUpRight className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-2 font-display text-2xl font-extrabold text-slate-900 tabular-nums">
            {pctReceived}%
          </div>
        </button>
      </div>

      {/* Chart + Upcoming Dues */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Arus Tagihan 6 Bulan Terakhir</h2>
              <p className="text-xs text-slate-500">Perbandingan nominal ditagihkan vs pembayaran masuk</p>
            </div>
            <div className="flex items-center gap-4 text-xs font-semibold text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-[#0E1013]" />
                Tagihan
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-[#C9A02A]" />
                Masuk
              </span>
            </div>
          </div>

          <div className="w-full overflow-x-auto">
            <svg viewBox="0 0 600 220" className="w-full min-w-[440px] h-56" role="img" aria-label="Grafik tagihan dan pembayaran 6 bulan">
              {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                const y = 180 - ratio * 150;
                const val = chartMax * ratio;
                return (
                  <g key={ratio}>
                    <line x1="56" y1={y} x2="585" y2={y} stroke="#E2E8F0" strokeDasharray="3 3" />
                    <text
                      x="50"
                      y={y + 4}
                      textAnchor="end"
                      fontSize="10"
                      fill="#64748B"
                    >
                      {formatShortNumber(val)}
                    </text>
                  </g>
                );
              })}

              {months.map((m, idx) => {
                const slotW = (585 - 64) / Math.max(1, months.length);
                const centerX = 64 + slotW * idx + slotW / 2;
                const hBilled = (m.billed / chartMax) * 150;
                const hRec = (m.received / chartMax) * 150;
                return (
                  <g key={m.key}>
                    <rect
                      x={centerX - 18}
                      y={180 - hBilled}
                      width="15"
                      height={Math.max(2, hBilled)}
                      rx="3"
                      fill="#0E1013"
                    />
                    <rect
                      x={centerX + 2}
                      y={180 - hRec}
                      width="15"
                      height={Math.max(2, hRec)}
                      rx="3"
                      fill="#C9A02A"
                    />
                    <text
                      x={centerX}
                      y="202"
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight="600"
                      fill="#475569"
                    >
                      {formatMonthLabel(m.key)}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        {/* Upcoming Due Invoices */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Menunggu Pembayaran</h2>
              <p className="text-xs text-slate-500">Urutan jatuh tempo terdekat</p>
            </div>
            <Clock className="h-4 w-4 text-slate-400" />
          </div>
          {data?.upcoming && data.upcoming.length > 0 ? (
            <div className="divide-y divide-slate-100">
              {data.upcoming.map((doc) => (
                <button
                  key={doc.ID}
                  type="button"
                  onClick={() => onOpenDoc(doc.ID)}
                  className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50 px-2 -mx-2 rounded-lg transition"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-slate-900">{doc.Number}</span>
                      <StatusBadge status={doc.Status} />
                    </div>
                    <div className="mt-0.5 truncate text-xs text-slate-600">{doc.ClientName}</div>
                    <div className="text-[11px] text-slate-400">
                      Jatuh tempo {formatDateId(doc.DueDate)}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs font-bold text-slate-900 tabular-nums">
                      {formatRupiah(doc.Balance, symbol)}
                    </div>
                    <div className="text-[11px] text-slate-400">Sisa</div>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div className="flex-1 flex items-center justify-center py-10 text-xs text-slate-400">
              Semua invoice sudah lunas atau belum ada tagihan terbuka.
            </div>
          )}
        </div>
      </div>

      {/* Recent Documents */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Dokumen Terbaru</h2>
            <p className="text-xs text-slate-500">Klik baris dokumen untuk pratinjau, pembayaran, atau cetak PDF</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('invoices')}
            className="text-xs font-bold text-[#9A7612] hover:underline"
          >
            Lihat Semua
          </button>
        </div>
        {data?.recent && data.recent.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3">Nomor</th>
                  <th className="px-4 py-3">Jenis</th>
                  <th className="px-4 py-3">Klien</th>
                  <th className="px-4 py-3">Tanggal</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-5 py-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.recent.map((doc) => (
                  <tr
                    key={doc.ID}
                    onClick={() => onOpenDoc(doc.ID)}
                    className="cursor-pointer hover:bg-slate-50 transition"
                  >
                    <td className="px-5 py-3 font-mono font-bold text-slate-900 whitespace-nowrap">
                      {doc.Number}
                    </td>
                    <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                      {doc.Type === 'Invoice' ? 'Invoice' : 'Penawaran'}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-800">{doc.ClientName}</td>
                    <td className="px-4 py-3 text-slate-500 whitespace-nowrap">
                      {formatDateId(doc.Date)}
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-slate-900 tabular-nums whitespace-nowrap">
                      {formatRupiah(doc.Total, symbol)}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <StatusBadge status={doc.Status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-8 text-center text-xs text-slate-400">Belum ada dokumen tercatat.</div>
        )}
      </div>
    </div>
  );
}
