import { useEffect, useState, type FormEvent } from 'react';
import { CreditCard, X } from 'lucide-react';
import type { DocumentDetailResponse } from '../types/suite.ts';
import { formatRupiah, todayIso } from '../utils/businessMath.ts';

interface PaymentModalProps {
  detail: DocumentDetailResponse | null;
  symbol: string;
  onClose: () => void;
  onSave: (payload: {
    docId: string;
    date: string;
    amount: number;
    method: string;
    reference: string;
    note: string;
  }) => Promise<boolean | void>;
}

export function PaymentModal({ detail, symbol, onClose, onSave }: PaymentModalProps) {
  const [date, setDate] = useState(todayIso());
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('Transfer Bank');
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!detail) return;
    setDate(todayIso());
    setAmount(String(detail.doc.Balance || 0));
    setMethod('Transfer Bank');
    setReference('');
    setNote('');
  }, [detail]);

  if (!detail) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!detail) return;
    setBusy(true);
    try {
      const ok = await onSave({
        docId: detail.doc.ID,
        date,
        amount: Math.round(Number(amount) || 0),
        method,
        reference,
        note,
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
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-white">
              <CreditCard className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">Catat Pembayaran</h3>
              <p className="text-xs text-slate-500">
                {detail.doc.Number} • Sisa {formatRupiah(detail.doc.Balance, symbol)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Tutup modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Tanggal</label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Metode</label>
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              >
                <option value="Transfer Bank">Transfer Bank</option>
                <option value="QRIS">QRIS</option>
                <option value="Virtual Account">Virtual Account</option>
                <option value="Tunai">Tunai</option>
              </select>
            </div>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-700">Jumlah ({symbol})</label>
              <button
                type="button"
                onClick={() => setAmount(String(detail.doc.Balance))}
                className="text-[11px] font-bold text-emerald-700 hover:underline"
              >
                Isi Lunas Penuh
              </button>
            </div>
            <input
              type="number"
              required
              min="1"
              max={detail.doc.Balance}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold text-slate-900 tabular-nums"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              No. Referensi / Bukti (Opsional)
            </label>
            <input
              type="text"
              placeholder="mis. TRF-BCA-1029"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Catatan (Opsional)
            </label>
            <input
              type="text"
              placeholder="mis. DP Termin 1"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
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
              className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              {busy ? 'Menyimpan...' : 'Simpan Pembayaran'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
