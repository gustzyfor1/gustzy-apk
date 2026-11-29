import { useEffect } from 'react';
import { Printer, X } from 'lucide-react';
import type { CompanySettings, DocumentDetailResponse } from '../types/suite.ts';
import { formatDateId, formatRupiah, STATUS_LABELS } from '../utils/businessMath.ts';

interface PrintPreviewModalProps {
  detail: DocumentDetailResponse | null;
  settings: CompanySettings;
  logo: string;
  onClose: () => void;
}

export function PrintPreviewModal({ detail, settings, logo, onClose }: PrintPreviewModalProps) {
  useEffect(() => {
    if (!detail) return;
    document.body.classList.add('pv-open');
    return () => {
      document.body.classList.remove('pv-open');
    };
  }, [detail]);

  if (!detail) return null;

  const { doc, items, payments, client } = detail;
  const isInv = doc.Type === 'Invoice';
  const sym = settings.CurrencySymbol || 'Rp';
  const contactLine = [settings.Phone, settings.Email].filter(Boolean).join('  |  ');

  return (
    <div
      className="pv-overlay fixed inset-0 z-50 flex flex-col bg-slate-900/90"
      role="dialog"
      aria-modal="true"
    >
      {/* Toolbar */}
      <div className="pv-toolbar flex items-center justify-between border-b border-white/10 bg-[#0E1013] px-4 sm:px-6 py-3 text-white">
        <div className="min-w-0">
          <div className="truncate text-sm font-bold text-white">
            Pratinjau Cetak • {doc.Number}
          </div>
          <div className="pv-tip text-[11px] text-slate-400">
            Pilih tujuan &ldquo;Save as PDF&rdquo; pada dialog cetak browser untuk mengunduh PDF A4.
          </div>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#C9A02A] px-4 py-2 text-xs font-extrabold text-[#0E1013] hover:bg-[#d8af38]"
          >
            <Printer className="h-3.5 w-3.5" />
            Cetak / Simpan PDF
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-white hover:bg-white/10"
          >
            <X className="h-3.5 w-3.5" />
            Tutup
          </button>
        </div>
      </div>

      {/* Scrollable Paper */}
      <div className="pv-scroll flex-1 overflow-y-auto p-4 sm:p-8">
        <div className="pv-paper mx-auto w-full max-w-[794px] bg-white text-slate-900 shadow-2xl">
          {/* Top Obsidian Banner */}
          <div className="flex flex-wrap items-center justify-between gap-4 bg-[#0E1013] px-7 py-6 text-white">
            <div className="flex items-center gap-4 min-w-0">
              {logo ? (
                <img src={logo} alt={settings.CompanyName} className="h-16 w-16 rounded bg-white/10 object-contain p-1" />
              ) : (
                <div className="flex h-16 w-16 shrink-0 items-center justify-center bg-[#C9A02A] font-display text-2xl font-extrabold text-[#0E1013]">
                  GO
                </div>
              )}
              <div className="text-xs leading-relaxed text-slate-300">
                <div className="text-base font-extrabold text-white">{settings.CompanyName}</div>
                {settings.Tagline && (
                  <div className="font-semibold text-[#C9A02A]">{settings.Tagline}</div>
                )}
                {settings.Address && <div>{settings.Address}</div>}
                {contactLine && <div>{contactLine}</div>}
                {settings.TaxId && <div>NPWP: {settings.TaxId}</div>}
              </div>
            </div>
            <div className="font-display text-2xl font-extrabold tracking-[0.14em] text-[#C9A02A]">
              {isInv ? 'INVOICE' : 'PENAWARAN'}
            </div>
          </div>

          <div className="h-1.5 bg-[#C9A02A]" />

          <div className="p-7 sm:p-8 space-y-6 text-xs">
            {/* Client & Meta */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {isInv ? 'Ditagihkan Kepada' : 'Ditujukan Kepada'}
                </div>
                <div className="mt-1.5 space-y-0.5 leading-relaxed">
                  <div className="text-sm font-bold text-slate-900">
                    {client?.Company || client?.Name || doc.ClientName}
                  </div>
                  {client?.Company && client?.Name && <div>u.p. {client.Name}</div>}
                  {client?.Address && <div className="whitespace-pre-line">{client.Address}</div>}
                  {client?.Phone && <div>Telp: {client.Phone}</div>}
                  {client?.Email && <div>{client.Email}</div>}
                  {client?.NPWP && <div>NPWP: {client.NPWP}</div>}
                </div>
              </div>

              <div className="sm:justify-self-end space-y-2">
                <table className="text-xs">
                  <tbody>
                    <tr>
                      <td className="pr-5 py-0.5 text-slate-500">Nomor</td>
                      <td className="py-0.5 font-mono font-bold text-slate-900">{doc.Number}</td>
                    </tr>
                    <tr>
                      <td className="pr-5 py-0.5 text-slate-500">Tanggal</td>
                      <td className="py-0.5">{formatDateId(doc.Date)}</td>
                    </tr>
                    <tr>
                      <td className="pr-5 py-0.5 text-slate-500">
                        {isInv ? 'Jatuh Tempo' : 'Berlaku s/d'}
                      </td>
                      <td className="py-0.5">{formatDateId(doc.DueDate)}</td>
                    </tr>
                  </tbody>
                </table>
                <div>
                  <span className="inline-block border-2 border-slate-800 px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-800">
                    {STATUS_LABELS[doc.Status] || doc.Status}
                  </span>
                </div>
              </div>
            </div>

            {doc.Subject && (
              <div className="rounded-lg border border-[#C9A02A]/40 bg-[#FAF6E9] px-4 py-2.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Proyek / Perihal
                </div>
                <div className="mt-0.5 text-sm font-bold text-slate-900">{doc.Subject}</div>
              </div>
            )}

            {/* Items */}
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="bg-[#0E1013] text-[#C9A02A]">
                  <th className="w-10 px-2.5 py-2.5 text-center">NO</th>
                  <th className="px-3 py-2.5 text-left">DESKRIPSI</th>
                  <th className="w-24 px-2.5 py-2.5 text-center">QTY</th>
                  <th className="w-28 px-2.5 py-2.5 text-right">HARGA</th>
                  <th className="w-32 px-3 py-2.5 text-right">JUMLAH</th>
                </tr>
              </thead>
              <tbody>
                {items.map((it, idx) => (
                  <tr key={it.Line} className="border-b border-slate-200 align-top">
                    <td className="px-2.5 py-2.5 text-center text-slate-500">{idx + 1}</td>
                    <td className="px-3 py-2.5 whitespace-pre-line text-slate-900">{it.Description}</td>
                    <td className="px-2.5 py-2.5 text-center whitespace-nowrap">
                      {it.Qty} {it.Unit}
                    </td>
                    <td className="px-2.5 py-2.5 text-right tabular-nums whitespace-nowrap">
                      {formatRupiah(it.Price, sym)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-bold tabular-nums whitespace-nowrap">
                      {formatRupiah(it.Amount, sym)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Bottom Bank + Totals */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-6">
              <div className="sm:col-span-6 space-y-3 text-slate-700">
                {isInv && (settings.BankName || settings.BankAccount) && (
                  <div>
                    <div className="font-bold text-slate-900">Informasi Pembayaran</div>
                    <div className="mt-1 leading-relaxed">
                      <div>{settings.BankName}</div>
                      <div>
                        No. Rekening: <span className="font-bold">{settings.BankAccount}</span>
                      </div>
                      {settings.BankHolder && <div>a.n. {settings.BankHolder}</div>}
                    </div>
                  </div>
                )}
                {doc.Notes && (
                  <div>
                    <div className="font-bold text-slate-900">Catatan</div>
                    <div className="mt-1 whitespace-pre-line leading-relaxed">{doc.Notes}</div>
                  </div>
                )}
              </div>

              <div className="sm:col-span-6">
                <table className="w-full text-xs">
                  <tbody>
                    <tr>
                      <td className="py-1 text-slate-600">Subtotal</td>
                      <td className="py-1 text-right tabular-nums">{formatRupiah(doc.Subtotal, sym)}</td>
                    </tr>
                    {doc.DiscountAmt > 0 && (
                      <tr>
                        <td className="py-1 text-slate-600">
                          Diskon {doc.DiscountPct > 0 ? `(${doc.DiscountPct}%)` : ''}
                        </td>
                        <td className="py-1 text-right tabular-nums">
                          -{formatRupiah(doc.DiscountAmt, sym)}
                        </td>
                      </tr>
                    )}
                    {doc.TaxAmt > 0 && (
                      <tr>
                        <td className="py-1 text-slate-600">PPN ({doc.TaxPct}%)</td>
                        <td className="py-1 text-right tabular-nums">{formatRupiah(doc.TaxAmt, sym)}</td>
                      </tr>
                    )}
                    <tr className="bg-[#0E1013] text-[#C9A02A] font-bold">
                      <td className="px-3 py-2.5">TOTAL</td>
                      <td className="px-3 py-2.5 text-right text-sm tabular-nums">
                        {formatRupiah(doc.Total, sym)}
                      </td>
                    </tr>
                    {isInv && doc.Paid > 0 && (
                      <>
                        <tr>
                          <td className="pt-2 pb-1 text-slate-600">Telah Dibayar</td>
                          <td className="pt-2 pb-1 text-right tabular-nums">
                            -{formatRupiah(doc.Paid, sym)}
                          </td>
                        </tr>
                        <tr className="font-bold text-slate-900">
                          <td className="py-1">Sisa Tagihan</td>
                          <td className="py-1 text-right tabular-nums">
                            {formatRupiah(doc.Balance, sym)}
                          </td>
                        </tr>
                      </>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {isInv && payments.length > 0 && (
              <div>
                <div className="font-bold text-slate-900 mb-1.5">Riwayat Pembayaran</div>
                <table className="w-full text-[11px]">
                  <tbody>
                    {payments.map((p) => (
                      <tr key={p.ID} className="border-b border-slate-100">
                        <td className="py-1.5 w-28">{formatDateId(p.Date)}</td>
                        <td className="py-1.5">
                          {p.Method} {p.Reference ? `— ${p.Reference}` : ''}
                        </td>
                        <td className="py-1.5 text-right font-semibold tabular-nums">
                          {formatRupiah(p.Amount, sym)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {doc.Terms && (
              <div>
                <div className="font-bold text-slate-900">Syarat &amp; Ketentuan</div>
                <div className="mt-1 whitespace-pre-line text-[11px] leading-relaxed text-slate-600">
                  {doc.Terms}
                </div>
              </div>
            )}

            {/* Signature */}
            <div className="flex justify-end pt-4">
              <div className="w-52 text-center">
                <div>Hormat Kami,</div>
                <div className="h-14" />
                <div className="font-bold text-slate-900">
                  {settings.SignerName || settings.CompanyName}
                </div>
                {settings.SignerTitle && (
                  <div className="text-[11px] text-slate-500">{settings.SignerTitle}</div>
                )}
              </div>
            </div>

            {settings.FooterNote && (
              <div className="border-t border-[#C9A02A] pt-3 text-center text-[10px] text-slate-500">
                {settings.FooterNote}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
