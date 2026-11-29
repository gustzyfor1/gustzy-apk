import { useEffect, useState, type FormEvent } from 'react';
import { Mail, X } from 'lucide-react';
import type { CompanySettings, DocumentDetailResponse } from '../types/suite.ts';
import { formatDateId, formatRupiah } from '../utils/businessMath.ts';

interface EmailModalProps {
  detail: DocumentDetailResponse | null;
  settings: CompanySettings;
  onClose: () => void;
  onSend: (payload: {
    id: string;
    to: string;
    cc: string;
    subject: string;
    message: string;
  }) => Promise<void>;
}

export function EmailModal({ detail, settings, onClose, onSend }: EmailModalProps) {
  const [to, setTo] = useState('');
  const [cc, setCc] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!detail) return;
    const d = detail.doc;
    const label = d.Type === 'Invoice' ? 'Invoice' : 'Penawaran';
    setTo(detail.client?.Email || '');
    setCc('');
    setSubject(`${label} ${d.Number} — ${settings.CompanyName}`);
    setMessage(
      `Yth. ${detail.client?.Name || d.ClientName},\n\nTerlampir kami kirimkan dokumen ${label} ${d.Number} dengan nilai ${formatRupiah(d.Total, settings.CurrencySymbol || 'Rp')} (jatuh tempo / berlaku s/d ${formatDateId(d.DueDate)}).\n\nTerima kasih atas kerja samanya.\n\nSalam,\n${settings.CompanyName}`
    );
  }, [detail, settings]);

  if (!detail) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!detail) return;
    setBusy(true);
    try {
      await onSend({ id: detail.doc.ID, to, cc, subject, message });
      onClose();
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
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0E1013] text-[#C9A02A]">
              <Mail className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">Kirim Dokumen via Email</h3>
              <p className="text-xs text-slate-500">Lampiran PDF otomatis dikirim via Apps Script MailApp</p>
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
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Email Penerima</label>
            <input
              type="email"
              required
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">CC (Opsional)</label>
            <input
              type="email"
              value={cc}
              onChange={(e) => setCc(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Subjek</label>
            <input
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Pesan</label>
            <textarea
              rows={5}
              required
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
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
              className="rounded-lg bg-[#0E1013] px-4 py-2 text-xs font-bold text-[#C9A02A] hover:bg-slate-800 disabled:opacity-60"
            >
              {busy ? 'Mengirim...' : 'Kirim Email + PDF'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
