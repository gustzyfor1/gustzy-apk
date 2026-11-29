import {
  ArrowRightLeft,
  CheckCircle2,
  CreditCard,
  Edit3,
  ExternalLink,
  Mail,
  Printer,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import type {
  ConnectionStatus,
  DocumentDetailResponse,
  DocumentStatus,
  UserRole,
} from '../types/suite.ts';
import { formatDateId, formatRupiah } from '../utils/businessMath.ts';
import { StatusBadge } from './StatusBadge.tsx';

interface DocumentDrawerProps {
  detail: DocumentDetailResponse | null;
  loading: boolean;
  symbol: string;
  userRole: UserRole;
  connection: ConnectionStatus;
  onClose: () => void;
  onEdit: (detail: DocumentDetailResponse) => void;
  onPreviewPrint: (detail: DocumentDetailResponse) => void;
  onRecordPayment: (detail: DocumentDetailResponse) => void;
  onOpenEmail: (detail: DocumentDetailResponse) => void;
  onGenerateDrivePdf: (id: string) => void;
  onUpdateStatus: (id: string, status: DocumentStatus) => void;
  onConvertQuote: (id: string) => void;
  onDeleteDoc: (id: string, number: string) => void;
  onDeletePayment: (paymentId: string) => void;
}

export function DocumentDrawer({
  detail,
  loading,
  symbol,
  userRole,
  connection,
  onClose,
  onEdit,
  onPreviewPrint,
  onRecordPayment,
  onOpenEmail,
  onGenerateDrivePdf,
  onUpdateStatus,
  onConvertQuote,
  onDeleteDoc,
  onDeletePayment,
}: DocumentDrawerProps) {
  if (!detail && !loading) return null;

  const doc = detail?.doc;
  const isInv = doc?.Type === 'Invoice';
  const isGas = connection.mode === 'gas';

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-slate-950/50 backdrop-blur-xs">
      <div className="fixed inset-0" onClick={onClose} />
      <aside
        className="relative z-10 flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl"
        aria-label="Detail dokumen"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <span className="font-mono text-base font-extrabold text-slate-900">
                {doc?.Number || 'Memuat...'}
              </span>
              {doc && <StatusBadge status={doc.Status} />}
            </div>
            {doc && (
              <div className="mt-0.5 truncate text-xs text-slate-500">
                {doc.ClientName} • {formatDateId(doc.Date)}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Tutup panel"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        {loading || !detail || !doc ? (
          <div className="p-6 space-y-4 animate-pulse">
            <div className="h-24 rounded-xl bg-slate-100" />
            <div className="h-44 rounded-xl bg-slate-100" />
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {/* Action bar */}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onPreviewPrint(detail)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0E1013] px-3.5 py-2 text-xs font-bold text-[#C9A02A] hover:bg-slate-800 whitespace-nowrap"
              >
                <Printer className="h-3.5 w-3.5" />
                Cetak atau PDF
              </button>

              <button
                type="button"
                onClick={() => onEdit(detail)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Edit3 className="h-3.5 w-3.5" />
                Ubah
              </button>

              {isInv && doc.Status !== 'Cancelled' && doc.Balance > 0 && (
                <button
                  type="button"
                  onClick={() => onRecordPayment(detail)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700 whitespace-nowrap"
                >
                  <CreditCard className="h-3.5 w-3.5" />
                  Catat Pembayaran
                </button>
              )}

              {!isInv && doc.Status !== 'Converted' && (
                <button
                  type="button"
                  onClick={() => onConvertQuote(doc.ID)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-violet-700 whitespace-nowrap"
                >
                  <ArrowRightLeft className="h-3.5 w-3.5" />
                  Konversi ke Invoice
                </button>
              )}

              {isGas && (
                <>
                  <button
                    type="button"
                    onClick={() => onGenerateDrivePdf(doc.ID)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    Simpan ke Drive
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenEmail(detail)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    <Mail className="h-3.5 w-3.5" />
                    Kirim Email
                  </button>
                </>
              )}

              {doc.PdfUrl && (
                <a
                  href={doc.PdfUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  PDF Drive
                </a>
              )}
            </div>

            {/* Quick status buttons */}
            {(() => {
              const canMarkSent = doc.Status === 'Draft';
              const canAccept = !isInv && doc.Status !== 'Accepted' && doc.Status !== 'Converted';
              const canReject = !isInv && doc.Status !== 'Rejected' && doc.Status !== 'Converted';
              const canCancel = isInv && doc.Status !== 'Cancelled' && doc.Paid === 0;
              const canRestore = isInv && doc.Status === 'Cancelled';
              if (!canMarkSent && !canAccept && !canReject && !canCancel && !canRestore) {
                return null;
              }
              return (
                <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
                  <span className="font-semibold text-slate-500 mr-1">Ubah Status:</span>
                  {canMarkSent && (
                    <button
                      type="button"
                      onClick={() => onUpdateStatus(doc.ID, 'Sent')}
                      className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-700"
                    >
                      <CheckCircle2 className="h-3 w-3" />
                      Tandai Terkirim
                    </button>
                  )}
                  {canAccept && (
                    <button
                      type="button"
                      onClick={() => onUpdateStatus(doc.ID, 'Accepted')}
                      className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
                    >
                      Disetujui Klien
                    </button>
                  )}
                  {canReject && (
                    <button
                      type="button"
                      onClick={() => onUpdateStatus(doc.ID, 'Rejected')}
                      className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-50"
                    >
                      Ditolak
                    </button>
                  )}
                  {canCancel && (
                    <button
                      type="button"
                      onClick={() => onUpdateStatus(doc.ID, 'Cancelled')}
                      className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-50"
                    >
                      <XCircle className="h-3 w-3" />
                      Batalkan
                    </button>
                  )}
                  {canRestore && (
                    <button
                      type="button"
                      onClick={() => onUpdateStatus(doc.ID, 'Draft')}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      Pulihkan ke Draft
                    </button>
                  )}
                </div>
              );
            })()}

            {/* Summary cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="rounded-xl border border-slate-200 p-4">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  {isInv ? 'Ditagihkan Kepada' : 'Ditujukan Kepada'}
                </div>
                <div className="mt-1.5 text-sm font-bold text-slate-900">
                  {detail.client?.Company || detail.client?.Name || doc.ClientName}
                </div>
                {detail.client?.Company && detail.client?.Name && (
                  <div className="text-xs text-slate-600">u.p. {detail.client.Name}</div>
                )}
                {detail.client?.Email && (
                  <div className="mt-1 text-xs text-slate-500">{detail.client.Email}</div>
                )}
                {detail.client?.Phone && (
                  <div className="text-xs text-slate-500">{detail.client.Phone}</div>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 bg-[#0E1013] p-4 text-white">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Ringkasan Nilai
                </div>
                <div className="mt-1.5 font-display text-xl font-extrabold text-[#C9A02A] tabular-nums">
                  {formatRupiah(doc.Total, symbol)}
                </div>
                {isInv && (
                  <div className="mt-2 flex items-center justify-between text-xs text-slate-300">
                    <span>Dibayar: {formatRupiah(doc.Paid, symbol)}</span>
                    <span className="font-bold text-white">
                      Sisa: {formatRupiah(doc.Balance, symbol)}
                    </span>
                  </div>
                )}
                <div className="mt-1 text-[11px] text-slate-400">
                  {isInv ? 'Jatuh tempo' : 'Berlaku s/d'}: {formatDateId(doc.DueDate)}
                </div>
              </div>
            </div>

            {doc.Subject && (
              <div className="rounded-lg border border-[#C9A02A]/35 bg-[#FAF6E9] px-4 py-3">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#9A7612]">
                  Proyek / Perihal
                </div>
                <div className="mt-0.5 text-sm font-bold text-slate-900">{doc.Subject}</div>
              </div>
            )}

            {/* Items */}
            <div>
              <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                Rincian Item
              </h3>
              <div className="rounded-xl border border-slate-200 overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[11px] font-bold text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5">Deskripsi</th>
                      <th className="px-3 py-2.5 text-center">Qty</th>
                      <th className="px-3 py-2.5 text-right">Harga</th>
                      <th className="px-4 py-2.5 text-right">Jumlah</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {detail.items.map((it) => (
                      <tr key={it.Line}>
                        <td className="px-4 py-3 whitespace-pre-line text-slate-800">
                          {it.Description}
                        </td>
                        <td className="px-3 py-3 text-center text-slate-600 whitespace-nowrap">
                          {it.Qty} {it.Unit}
                        </td>
                        <td className="px-3 py-3 text-right text-slate-600 tabular-nums whitespace-nowrap">
                          {formatRupiah(it.Price, symbol)}
                        </td>
                        <td className="px-4 py-3 text-right font-bold text-slate-900 tabular-nums whitespace-nowrap">
                          {formatRupiah(it.Amount, symbol)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="border-t border-slate-200 bg-slate-50 px-4 py-3 space-y-1 text-xs">
                  <div className="flex justify-between text-slate-600">
                    <span>Subtotal</span>
                    <span className="tabular-nums">{formatRupiah(doc.Subtotal, symbol)}</span>
                  </div>
                  {doc.DiscountAmt > 0 && (
                    <div className="flex justify-between text-slate-600">
                      <span>Diskon {doc.DiscountPct > 0 ? `(${doc.DiscountPct}%)` : ''}</span>
                      <span className="tabular-nums">-{formatRupiah(doc.DiscountAmt, symbol)}</span>
                    </div>
                  )}
                  {doc.TaxAmt > 0 && (
                    <div className="flex justify-between text-slate-600">
                      <span>PPN ({doc.TaxPct}%)</span>
                      <span className="tabular-nums">{formatRupiah(doc.TaxAmt, symbol)}</span>
                    </div>
                  )}
                  <div className="flex justify-between pt-1.5 border-t border-slate-200 text-sm font-extrabold text-slate-900">
                    <span>Total</span>
                    <span className="tabular-nums">{formatRupiah(doc.Total, symbol)}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Payments History */}
            {isInv && (
              <div>
                <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                  Riwayat Pembayaran ({detail.payments.length})
                </h3>
                {detail.payments.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400">
                    Belum ada pembayaran tercatat.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                    {detail.payments.map((p) => (
                      <div key={p.ID} className="flex items-center justify-between gap-3 px-4 py-3 text-xs">
                        <div>
                          <div className="font-bold text-slate-900">
                            {p.Method} {p.Reference ? `• ${p.Reference}` : ''}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {formatDateId(p.Date)} {p.Note ? `— ${p.Note}` : ''}
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="font-bold text-emerald-700 tabular-nums">
                            {formatRupiah(p.Amount, symbol)}
                          </span>
                          {userRole === 'Admin' && (
                            <button
                              type="button"
                              onClick={() => onDeletePayment(p.ID)}
                              className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                              aria-label="Hapus pembayaran"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {userRole === 'Admin' && (
              <div className="border-t border-slate-200 pt-4 flex justify-end">
                <button
                  type="button"
                  onClick={() => onDeleteDoc(doc.ID, doc.Number)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Hapus Dokumen Ini
                </button>
              </div>
            )}
          </div>
        )}
      </aside>
    </div>
  );
}
