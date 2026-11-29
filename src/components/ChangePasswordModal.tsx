import { useState, type FormEvent } from 'react';
import { KeyRound, X } from 'lucide-react';
import { rpc } from '../utils/apiClient.ts';

interface ChangePasswordModalProps {
  open: boolean;
  forced?: boolean;
  onClose: () => void;
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
}

export function ChangePasswordModal({
  open,
  forced = false,
  onClose,
  onSuccess,
  onError,
}: ChangePasswordModalProps) {
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      onError('Konfirmasi password baru tidak sama.');
      return;
    }
    setBusy(true);
    try {
      await rpc('account.password', { oldPassword, newPassword });
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
      onSuccess('Password berhasil diperbarui.');
      onClose();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Gagal mengubah password.');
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
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0E1013] text-[#C9A02A]">
              <KeyRound className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">Ganti Password</h3>
              <p className="text-xs text-slate-500">
                {forced
                  ? 'Demi keamanan akun, segera ganti password bawaan Anda.'
                  : 'Minimal 6 karakter dan berbeda dari username.'}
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
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Password Lama
            </label>
            <input
              type="password"
              required
              value={oldPassword}
              onChange={(e) => setOldPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#C9A02A] focus:outline-none focus:ring-2 focus:ring-[#C9A02A]/20"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Password Baru
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#C9A02A] focus:outline-none focus:ring-2 focus:ring-[#C9A02A]/20"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Ulangi Password Baru
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#C9A02A] focus:outline-none focus:ring-2 focus:ring-[#C9A02A]/20"
            />
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              Nanti Saja
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-[#0E1013] px-4 py-2 text-xs font-semibold text-[#C9A02A] hover:bg-slate-800 disabled:opacity-60"
            >
              {busy ? 'Menyimpan...' : 'Simpan Password'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
