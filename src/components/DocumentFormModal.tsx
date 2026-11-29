import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import type {
  ClientRecord,
  CompanySettings,
  DocumentDetailResponse,
  DocumentItemInput,
  DocumentStatus,
  DocumentType,
  ServiceRecord,
} from '../types/suite.ts';
import {
  addDaysIso,
  calculateDocumentTotals,
  formatRupiah,
  todayIso,
} from '../utils/businessMath.ts';

interface DocumentFormModalProps {
  open: boolean;
  type: DocumentType;
  editing: DocumentDetailResponse | null;
  clients: ClientRecord[];
  services: ServiceRecord[];
  settings: CompanySettings;
  onClose: () => void;
  onQuickAddClient: () => void;
  onSave: (payload: Record<string, unknown>) => Promise<boolean | void>;
}

export function DocumentFormModal({
  open,
  type,
  editing,
  clients,
  services,
  settings,
  onClose,
  onQuickAddClient,
  onSave,
}: DocumentFormModalProps) {
  const [clientId, setClientId] = useState('');
  const [date, setDate] = useState(todayIso());
  const [dueDate, setDueDate] = useState(todayIso());
  const [subject, setSubject] = useState('');
  const [status, setStatus] = useState<DocumentStatus>('Draft');
  const [discountType, setDiscountType] = useState<'nominal' | 'percent'>('nominal');
  const [discountValue, setDiscountValue] = useState('0');
  const [taxPct, setTaxPct] = useState(settings.TaxPct || '11');
  const [notes, setNotes] = useState(settings.DefaultNotes || '');
  const [terms, setTerms] = useState(settings.DefaultTerms || '');
  const [items, setItems] = useState<DocumentItemInput[]>([
    { description: '', qty: 1, unit: 'paket', price: 0 },
  ]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      const d = editing.doc;
      setClientId(d.ClientID);
      setDate(d.Date);
      setDueDate(d.DueDate || d.Date);
      setSubject(d.Subject);
      setStatus(d.Status === 'Overdue' ? 'Sent' : d.Status);
      if (d.DiscountPct > 0) {
        setDiscountType('percent');
        setDiscountValue(String(d.DiscountPct));
      } else {
        setDiscountType('nominal');
        setDiscountValue(String(d.DiscountAmt));
      }
      setTaxPct(String(d.TaxPct));
      setNotes(d.Notes);
      setTerms(d.Terms);
      setItems(
        editing.items.length > 0
          ? editing.items.map((it) => ({
              description: it.Description,
              qty: it.Qty,
              unit: it.Unit,
              price: it.Price,
            }))
          : [{ description: '', qty: 1, unit: 'paket', price: 0 }]
      );
    } else {
      const t = todayIso();
      const days =
        type === 'Invoice'
          ? parseInt(settings.DefaultDueDays || '14', 10) || 14
          : parseInt(settings.QuoteValidDays || '14', 10) || 14;
      setClientId(clients[0]?.ID || '');
      setDate(t);
      setDueDate(addDaysIso(t, days));
      setSubject('');
      setStatus('Draft');
      setDiscountType('nominal');
      setDiscountValue('0');
      setTaxPct(settings.TaxPct || '11');
      setNotes(settings.DefaultNotes || '');
      setTerms(settings.DefaultTerms || '');
      setItems([{ description: '', qty: 1, unit: 'paket', price: 0 }]);
    }
  }, [open, editing, type, settings, clients]);

  const totals = useMemo(
    () => calculateDocumentTotals(items, discountType, discountValue, taxPct),
    [items, discountType, discountValue, taxPct]
  );

  if (!open) return null;

  const docType = editing ? editing.doc.Type : type;
  const symbol = settings.CurrencySymbol || 'Rp';

  function addServiceToItems(serviceId: string) {
    const sv = services.find((s) => s.ID === serviceId);
    if (!sv) return;
    const desc = sv.Description ? `${sv.Name}\n${sv.Description}` : sv.Name;
    const nextRow: DocumentItemInput = {
      description: desc,
      qty: 1,
      unit: sv.Unit || 'paket',
      price: sv.Price,
    };
    setItems((prev) => {
      if (prev.length === 1 && !String(prev[0].description).trim()) {
        return [nextRow];
      }
      return [...prev, nextRow];
    });
  }

  function updateItem(idx: number, patch: Partial<DocumentItemInput>) {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  }

  function removeItem(idx: number) {
    setItems((prev) =>
      prev.length <= 1 ? [{ description: '', qty: 1, unit: 'paket', price: 0 }] : prev.filter((_, i) => i !== idx)
    );
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const ok = await onSave({
        id: editing?.doc.ID,
        type: docType,
        clientId,
        date,
        dueDate,
        subject,
        status,
        discountType,
        discountValue: Number(discountValue) || 0,
        taxPct: Number(taxPct) || 0,
        notes,
        terms,
        items,
      });
      if (ok !== false) onClose();
    } catch {
      // App already notified error
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col rounded-xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <h3 className="text-base font-bold text-slate-900">
            {editing
              ? `Ubah ${docType === 'Invoice' ? 'Invoice' : 'Penawaran'} ${editing.doc.Number}`
              : docType === 'Invoice'
                ? 'Buat Invoice Baru'
                : 'Buat Penawaran Baru'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Tutup form"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-700">Klien</label>
                <button
                  type="button"
                  onClick={onQuickAddClient}
                  className="text-[11px] font-bold text-[#9A7612] hover:underline"
                >
                  + Klien Baru
                </button>
              </div>
              <select
                required
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#C9A02A] focus:outline-none"
              >
                <option value="">-- Pilih Klien --</option>
                {clients.map((c) => (
                  <option key={c.ID} value={c.ID}>
                    {c.Company ? `${c.Company} (${c.Name})` : c.Name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Status Awal
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as DocumentStatus)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#C9A02A] focus:outline-none"
              >
                <option value="Draft">Draft</option>
                <option value="Sent">Terkirim</option>
                {docType === 'Quotation' && <option value="Accepted">Disetujui</option>}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Tanggal Dokumen
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#C9A02A] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                {docType === 'Invoice' ? 'Jatuh Tempo' : 'Berlaku Sampai'}
              </label>
              <input
                type="date"
                required={docType === 'Invoice'}
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#C9A02A] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Perihal / Nama Proyek
              </label>
              <input
                type="text"
                placeholder="mis. Pengembangan Website & POS"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#C9A02A] focus:outline-none"
              />
            </div>
          </div>

          {/* Service picker + Items */}
          <div className="rounded-xl border border-slate-200 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Item Tagihan / Layanan
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  defaultValue=""
                  onChange={(e) => {
                    if (e.target.value) {
                      addServiceToItems(e.target.value);
                      e.target.value = '';
                    }
                  }}
                  className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-800"
                >
                  <option value="">+ Sisipkan dari Katalog Layanan...</option>
                  {services
                    .filter((s) => s.Active)
                    .map((s) => (
                      <option key={s.ID} value={s.ID}>
                        [{s.Category}] {s.Name} — {formatRupiah(s.Price, symbol)}
                      </option>
                    ))}
                </select>
                <button
                  type="button"
                  onClick={() =>
                    setItems((prev) => [...prev, { description: '', qty: 1, unit: 'paket', price: 0 }])
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Baris Baru
                </button>
              </div>
            </div>

            <div className="space-y-2.5">
              {items.map((item, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-1 md:grid-cols-12 gap-2.5 rounded-lg border border-slate-200 bg-slate-50/70 p-3"
                >
                  <div className="md:col-span-6">
                    <label className="mb-1 block text-[11px] font-semibold text-slate-500">
                      Deskripsi Item {idx + 1}
                    </label>
                    <textarea
                      rows={2}
                      required={idx === 0}
                      placeholder="Nama layanan / spesifikasi..."
                      value={item.description}
                      onChange={(e) => updateItem(idx, { description: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#C9A02A] focus:outline-none"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="mb-1 block text-[11px] font-semibold text-slate-500">Qty</label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={item.qty}
                      onChange={(e) => updateItem(idx, { qty: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                    />
                  </div>
                  <div className="md:col-span-1">
                    <label className="mb-1 block text-[11px] font-semibold text-slate-500">Unit</label>
                    <input
                      type="text"
                      value={item.unit}
                      onChange={(e) => updateItem(idx, { unit: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="mb-1 block text-[11px] font-semibold text-slate-500">
                      Harga Satuan
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={item.price}
                      onChange={(e) => updateItem(idx, { price: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 tabular-nums"
                    />
                  </div>
                  <div className="md:col-span-1 flex items-end justify-end">
                    <button
                      type="button"
                      onClick={() => removeItem(idx)}
                      className="rounded-lg border border-rose-200 bg-white p-2 text-rose-600 hover:bg-rose-50"
                      aria-label="Hapus baris"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Totals & Discounts */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
            <div className="md:col-span-7 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Catatan</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Syarat &amp; Ketentuan
                </label>
                <textarea
                  rows={3}
                  value={terms}
                  onChange={(e) => setTerms(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
                />
              </div>
            </div>

            <div className="md:col-span-5 rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                    Tipe Diskon
                  </label>
                  <select
                    value={discountType}
                    onChange={(e) => setDiscountType(e.target.value as 'nominal' | 'percent')}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  >
                    <option value="nominal">Nominal ({symbol})</option>
                    <option value="percent">Persen (%)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                    Nilai Diskon
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={discountValue}
                    onChange={(e) => setDiscountValue(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Pajak PPN (%)
                </label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="any"
                  value={taxPct}
                  onChange={(e) => setTaxPct(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs tabular-nums"
                />
              </div>

              <div className="border-t border-slate-200 pt-2.5 space-y-1 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal</span>
                  <span className="tabular-nums">{formatRupiah(totals.subtotal, symbol)}</span>
                </div>
                {totals.discountAmt > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>Diskon</span>
                    <span className="tabular-nums">-{formatRupiah(totals.discountAmt, symbol)}</span>
                  </div>
                )}
                {totals.taxAmt > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>PPN ({totals.taxPct}%)</span>
                    <span className="tabular-nums">{formatRupiah(totals.taxAmt, symbol)}</span>
                  </div>
                )}
                <div className="flex justify-between pt-2 border-t border-slate-200 text-sm font-extrabold text-slate-900">
                  <span>Total Akhir</span>
                  <span className="tabular-nums text-[#9A7612]">
                    {formatRupiah(totals.total, symbol)}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2.5 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-[#0E1013] px-5 py-2 text-xs font-bold text-[#C9A02A] hover:bg-slate-800 disabled:opacity-60"
            >
              {busy ? 'Menyimpan...' : editing ? 'Simpan Perubahan' : 'Terbitkan Dokumen'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
