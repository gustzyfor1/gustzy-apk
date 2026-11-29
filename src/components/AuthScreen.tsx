import { useState, type FormEvent } from 'react';
import { Database, FileSpreadsheet, Lock, ShieldCheck, UserPlus } from 'lucide-react';
import type { ConnectionStatus, PublicInfo, UserSession } from '../types/suite.ts';
import { claimLocalAdmin, rpc, setAuthToken } from '../utils/apiClient.ts';

interface AuthScreenProps {
  publicInfo: PublicInfo;
  connection: ConnectionStatus;
  onAuthenticated: (user: UserSession, weakPassword?: boolean) => void;
  onOpenAppsScript: () => void;
  onError: (msg: string) => void;
}

export function AuthScreen({
  publicInfo,
  connection,
  onAuthenticated,
  onOpenAppsScript,
  onError,
}: AuthScreenProps) {
  const needsSetup = connection.mode !== 'gas' && !connection.localAdminClaimed;
  const isPublicSheets = connection.mode === 'sheets-public';

  const [username, setUsername] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await rpc<{ token: string; user: UserSession; weakPassword?: boolean }>(
        'login',
        { username, password }
      );
      setAuthToken(res.token);
      onAuthenticated(res.user, res.weakPassword);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Login gagal.');
    } finally {
      setBusy(false);
    }
  }

  async function handleFirstSetup(e: FormEvent) {
    e.preventDefault();
    if (password !== confirmPassword) {
      onError('Konfirmasi password tidak sama.');
      return;
    }
    setBusy(true);
    try {
      const res = await claimLocalAdmin({ username, name, email, password });
      onAuthenticated(res.user, false);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Gagal membuat akun Admin.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F3F4F6] text-slate-900 flex flex-col justify-center p-4 sm:p-6">
      <div className="mx-auto w-full max-w-4xl grid grid-cols-1 md:grid-cols-12 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
        {/* Left brand panel */}
        <div className="md:col-span-5 bg-[#0E1013] p-7 sm:p-8 text-white flex flex-col justify-between relative overflow-hidden">
          <div
            className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full opacity-20"
            style={{ background: 'radial-gradient(circle, #C9A02A 0%, transparent 70%)' }}
          />
          <div>
            <div className="flex items-center gap-3.5">
              {publicInfo.logo ? (
                <img
                  src={publicInfo.logo}
                  alt={publicInfo.name}
                  className="h-12 w-12 rounded-lg object-contain bg-white/5 p-1"
                />
              ) : (
                <div className="cut-logo flex h-12 w-12 shrink-0 items-center justify-center bg-[#C9A02A] font-display text-lg font-extrabold text-[#0E1013]">
                  GO
                </div>
              )}
              <div>
                <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#C9A02A]">
                  GUSTZY OFFICIAL SYSTEM
                </div>
                <div className="text-lg font-bold tracking-tight text-white">
                  {publicInfo.name || 'Gustzy Official'}
                </div>
              </div>
            </div>

            <h1 className="mt-8 font-display text-2xl font-extrabold leading-tight tracking-tight text-white">
              Business Suite
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-slate-400">
              {publicInfo.tagline ||
                'Invoice, Penawaran, Katalog Layanan, Pembayaran, dan Laporan Terintegrasi Google Sheets.'}
            </p>
          </div>

          <div className="mt-8 space-y-3 border-t border-white/10 pt-5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Koneksi Database
                </div>
                <div className="mt-1 text-xs font-semibold text-white">
                  {isPublicSheets
                    ? 'URL Google Sheets (Terhubung)'
                    : connection.mode === 'gas'
                      ? 'Google Apps Script & Sheets'
                      : 'Penyimpanan Lokal (Siap Dihubungkan)'}
                </div>
                {isPublicSheets && (
                  <div className="mt-0.5 truncate font-mono text-[11px] text-[#C9A02A]">
                    {connection.spreadsheetTitle || connection.spreadsheetId}
                  </div>
                )}
                {connection.mode === 'gas' && (
                  <div className="mt-0.5 truncate font-mono text-[11px] text-[#C9A02A]">
                    {connection.appsScriptHost}
                  </div>
                )}
              </div>
              <Database className="h-4 w-4 shrink-0 text-[#C9A02A]" />
            </div>

            <button
              type="button"
              onClick={onOpenAppsScript}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-[#C9A02A]/40 bg-[#C9A02A]/10 px-3.5 py-2.5 text-xs font-bold text-[#C9A02A] hover:bg-[#C9A02A]/20 transition"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              {isPublicSheets
                ? 'Kelola / Sinkronkan URL Sheets'
                : connection.mode === 'gas'
                  ? 'Ganti ke URL Google Sheets'
                  : 'Hubungkan URL Google Sheets'}
            </button>
          </div>
        </div>

        {/* Right form panel */}
        <div className="md:col-span-7 p-7 sm:p-9 flex flex-col justify-center">
          {needsSetup ? (
            <form onSubmit={handleFirstSetup} className="space-y-4">
              {!isPublicSheets ? (
                <div className="rounded-xl border border-[#C9A02A]/40 bg-[#FAF6E9] px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800">
                    Punya URL Google Sheets? Tarik data langsung tanpa login akun Google.
                  </span>
                  <button
                    type="button"
                    onClick={onOpenAppsScript}
                    className="rounded-lg bg-[#0E1013] px-3 py-1.5 text-[11px] font-bold text-[#C9A02A] hover:bg-slate-800 whitespace-nowrap"
                  >
                    Hubungkan URL Google Sheets
                  </button>
                </div>
              ) : (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900">
                  <strong>Google Sheets terhubung ({connection.spreadsheetTitle || connection.spreadsheetId}).</strong>{' '}
                  Aktifkan akun Administrator untuk mulai mengelola data.
                </div>
              )}

              <div className="flex items-center gap-2.5 pt-1">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#C9A02A]/15 text-[#9A7612]">
                  <UserPlus className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-lg font-extrabold text-slate-900">
                    Aktivasi Akun Admin Pertama
                  </h2>
                  <p className="text-xs text-slate-500">
                    Buat akun Administrator untuk masuk ke Dashboard Gustzy Official.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Username Admin
                  </label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    placeholder="mis. gustzy.admin"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#C9A02A] focus:outline-none focus:ring-2 focus:ring-[#C9A02A]/20"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Nama Lengkap
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Nama Anda"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#C9A02A] focus:outline-none focus:ring-2 focus:ring-[#C9A02A]/20"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Email (Opsional)
                </label>
                <input
                  type="email"
                  placeholder="admin@gustzyofficial.id"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#C9A02A] focus:outline-none focus:ring-2 focus:ring-[#C9A02A]/20"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Password (min. 6 karakter)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#C9A02A] focus:outline-none focus:ring-2 focus:ring-[#C9A02A]/20"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Konfirmasi Password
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
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-lg bg-[#0E1013] px-4 py-2.5 text-sm font-bold text-[#C9A02A] hover:bg-slate-800 disabled:opacity-60 transition"
              >
                {busy ? 'Mengaktifkan...' : 'Aktifkan & Masuk Dashboard'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleLogin} className="space-y-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0E1013] text-[#C9A02A]">
                  <Lock className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-lg font-extrabold text-slate-900">Masuk ke Sistem</h2>
                  <p className="text-xs text-slate-500">
                    {isPublicSheets
                      ? `Terhubung ke Sheet "${connection.spreadsheetTitle || connection.spreadsheetId}". Login dengan akun tab Users atau Admin lokal.`
                      : connection.mode === 'gas'
                        ? 'Login menggunakan akun pengguna pada Google Sheet Anda.'
                        : 'Login dengan akun Administrator yang telah diaktifkan.'}
                  </p>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Username
                </label>
                <input
                  type="text"
                  required
                  autoComplete="username"
                  placeholder="Username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#C9A02A] focus:outline-none focus:ring-2 focus:ring-[#C9A02A]/20"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Password
                </label>
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#C9A02A] focus:outline-none focus:ring-2 focus:ring-[#C9A02A]/20"
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-lg bg-[#0E1013] px-4 py-2.5 text-sm font-bold text-[#C9A02A] hover:bg-slate-800 disabled:opacity-60 transition"
              >
                {busy ? 'Memverifikasi...' : 'Masuk'}
              </button>

              <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                <span>Sesi dilindungi dengan token acak per login dan penguncian otomatis.</span>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
