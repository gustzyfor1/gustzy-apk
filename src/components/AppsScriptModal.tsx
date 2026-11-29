import { useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Database,
  ExternalLink,
  FileSpreadsheet,
  Link2,
  RefreshCw,
  ShieldCheck,
  Unplug,
  X,
} from 'lucide-react';
import type { ConnectionStatus } from '../types/suite.ts';
import {
  connectAppsScript,
  connectPublicGoogleSheet,
  disconnectDatabase,
  getGasTemplate,
  syncPublicGoogleSheet,
  type PublicSheetSyncResponse,
} from '../utils/apiClient.ts';
import { parseGoogleSheetsUrl, validateAppsScriptUrl } from '../utils/businessMath.ts';

interface AppsScriptModalProps {
  open: boolean;
  connection: ConnectionStatus;
  onClose: () => void;
  onConnected: (
    status: ConnectionStatus,
    infoName?: string,
    syncResult?: PublicSheetSyncResponse
  ) => void;
  onError: (msg: string) => void;
}

export function AppsScriptModal({
  open,
  connection,
  onClose,
  onConnected,
  onError,
}: AppsScriptModalProps) {
  const [tab, setTab] = useState<'sheets' | 'gas'>('sheets');
  const [sheetsUrl, setSheetsUrl] = useState(
    connection.spreadsheetUrl ||
      `https://docs.google.com/spreadsheets/d/${connection.spreadsheetId}/edit`
  );
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);

  const [gasUrl, setGasUrl] = useState('');
  const [secret, setSecret] = useState('');
  const [busy, setBusy] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [template, setTemplate] = useState<{
    spreadsheetId: string;
    doPostSnippet: string;
    guide: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTab('sheets');
    setSheetsUrl(
      connection.spreadsheetUrl ||
        `https://docs.google.com/spreadsheets/d/${connection.spreadsheetId}/edit`
    );
    setConfirmDisconnect(false);
    getGasTemplate()
      .then(setTemplate)
      .catch(() => {});
  }, [open, connection.mode, connection.spreadsheetId, connection.spreadsheetUrl]);

  if (!open) return null;

  async function handleConnectPublicSheet(e: FormEvent) {
    e.preventDefault();
    const parsed = parseGoogleSheetsUrl(sheetsUrl);
    if (!parsed.ok) {
      onError(parsed.error);
      return;
    }
    setBusy(true);
    try {
      const res = await connectPublicGoogleSheet(parsed.url);
      onConnected(res.connection, res.publicInfo?.name || res.summary.title, res);
      onClose();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Gagal menghubungkan ke URL Google Sheets.');
    } finally {
      setBusy(false);
    }
  }

  async function handleResyncNow() {
    setSyncing(true);
    try {
      const res = await syncPublicGoogleSheet();
      onConnected(res.connection, res.publicInfo?.name || res.summary.title, res);
      onClose();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Gagal menyinkronkan ulang Google Sheets.');
    } finally {
      setSyncing(false);
    }
  }

  async function handleConnectGas(e: FormEvent) {
    e.preventDefault();
    const check = validateAppsScriptUrl(gasUrl);
    if (!check.ok) {
      onError(check.error);
      return;
    }
    setBusy(true);
    try {
      const res = await connectAppsScript(check.url, secret);
      onConnected(res.connection, res.publicInfo?.name);
      onClose();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Gagal menghubungkan ke Apps Script.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDisconnect() {
    setBusy(true);
    try {
      const next = await disconnectDatabase();
      setConfirmDisconnect(false);
      onConnected(next);
      onClose();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Gagal memutus koneksi.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCopy() {
    if (!template) return;
    try {
      await navigator.clipboard.writeText(template.doPostSnippet);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      onError('Gagal menyalin ke clipboard.');
    }
  }

  const isPublicSheets = connection.mode === 'sheets-public';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="db-modal-title"
    >
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 bg-white px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0E1013] text-[#C9A02A]">
              <Database className="h-4 w-4" />
            </div>
            <div>
              <h3 id="db-modal-title" className="text-base font-bold text-slate-900">
                Hubungkan URL Google Sheets
              </h3>
              <p className="text-xs text-slate-500">
                Tempel URL Google Sheets langsung tanpa perlu login akun Google.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Tutup modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 p-6">
          {/* Current Status Banner */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-500">Status Database Saat Ini</div>
              <div className="mt-0.5 text-sm font-bold text-slate-900">
                {isPublicSheets
                  ? `Terhubung ke Google Sheets (${connection.spreadsheetTitle || connection.spreadsheetId})`
                  : connection.mode === 'gas'
                    ? `Terhubung ke Google Apps Script (${connection.appsScriptHost})`
                    : 'Mode Penyimpanan Lokal (.data/gustzy-db.json)'}
              </div>
              {isPublicSheets && connection.lastSyncedAt && (
                <div className="mt-0.5 text-[11px] text-slate-500">
                  Sinkronisasi terakhir: {connection.lastSyncedAt}
                  {connection.syncedTabs && connection.syncedTabs.length > 0
                    ? ` • ${connection.syncedTabs.length} tab aktif`
                    : ''}
                </div>
              )}
            </div>
            {(isPublicSheets || connection.mode === 'gas') && !connection.envManaged && (
              <div>
                {!confirmDisconnect ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDisconnect(true)}
                    disabled={busy || syncing}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 whitespace-nowrap"
                  >
                    <Unplug className="h-3.5 w-3.5" />
                    Putuskan &amp; Pakai Lokal
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmDisconnect(false)}
                      disabled={busy}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      onClick={handleDisconnect}
                      disabled={busy}
                      className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
                    >
                      {busy ? 'Memutus...' : 'Konfirmasi Putuskan'}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Mode Tabs */}
          <div className="grid grid-cols-2 gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1 text-xs font-bold">
            <button
              type="button"
              onClick={() => setTab('sheets')}
              className={`flex items-center justify-center gap-1.5 rounded-md px-2.5 py-2 text-center leading-snug transition ${
                tab === 'sheets'
                  ? 'bg-[#0E1013] text-[#C9A02A] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileSpreadsheet className="h-3.5 w-3.5 shrink-0" />
              <span>URL Google Sheets</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('gas')}
              className={`flex items-center justify-center gap-1.5 rounded-md px-2.5 py-2 text-center leading-snug transition ${
                tab === 'gas'
                  ? 'bg-[#0E1013] text-[#C9A02A] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Link2 className="h-3.5 w-3.5 shrink-0" />
              <span>Apps Script (Tulis-Balik)</span>
            </button>
          </div>

          {tab === 'sheets' ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs leading-relaxed text-emerald-950">
                <div className="flex items-center gap-2 font-bold text-emerald-900">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-700" />
                  Koneksi Langsung Tanpa Akun Google
                </div>
                <p className="mt-1 text-emerald-900/90">
                  Di Google Sheets klik <strong>Bagikan (Share)</strong> &rarr; ubah Akses Umum menjadi{' '}
                  <strong>Siapa saja yang memiliki link (Anyone with the link)</strong>, lalu tempel URL-nya di bawah. Data profil bisnis, layanan, klien, dokumen, dan akun pengguna langsung disinkronkan ke aplikasi.
                </p>
              </div>

              <form onSubmit={handleConnectPublicSheet} className="space-y-3">
                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <label htmlFor="sheets-url-input" className="text-xs font-bold text-slate-800">
                      URL atau ID Google Sheets
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setSheetsUrl(
                          `https://docs.google.com/spreadsheets/d/${template?.spreadsheetId || connection.spreadsheetId}/edit`
                        )
                      }
                      className="text-[11px] font-semibold text-[#9A7612] hover:underline"
                    >
                      Pakai URL Sheet Template
                    </button>
                  </div>
                  <input
                    id="sheets-url-input"
                    type="text"
                    required
                    placeholder="https://docs.google.com/spreadsheets/d/1ffS3smx.../edit"
                    value={sheetsUrl}
                    onChange={(e) => setSheetsUrl(e.target.value)}
                    disabled={busy || syncing}
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 font-mono text-xs text-slate-900 focus:border-[#C9A02A] focus:outline-none focus:ring-2 focus:ring-[#C9A02A]/20 disabled:bg-slate-100"
                  />
                  <p className="mt-1.5 text-[11px] text-slate-500">
                    Mendukung tautan <code className="font-mono text-slate-700">https://docs.google.com/spreadsheets/d/...</code> atau langsung Spreadsheet ID.
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <a
                    href={sheetsUrl.startsWith('https://') ? sheetsUrl : `https://docs.google.com/spreadsheets/d/${connection.spreadsheetId}/edit`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Buka Google Sheet di Tab Baru
                  </a>

                  <div className="flex flex-wrap items-center gap-2">
                    {isPublicSheets && (
                      <button
                        type="button"
                        onClick={handleResyncNow}
                        disabled={busy || syncing}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap"
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
                        {syncing ? 'Menyinkronkan...' : 'Sinkronkan Ulang'}
                      </button>
                    )}

                    <button
                      type="submit"
                      disabled={busy || syncing}
                      className="inline-flex items-center gap-2 rounded-lg bg-[#0E1013] px-4 py-2.5 text-xs font-bold text-[#C9A02A] hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {busy ? 'Menghubungkan & Menarik Data...' : 'Hubungkan & Sinkronkan Sheet'}
                    </button>
                  </div>
                </div>
              </form>

              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[11px] text-slate-600 leading-relaxed">
                <strong>Catatan Sinkronisasi:</strong> Mode URL langsung membaca dan menarik data terbaru dari Google Sheets tanpa akun Google. Edit atau pembuatan invoice baru di aplikasi tetap tersimpan aman secara lokal; jika ingin menulis otomatis balik ke Google Sheets, aktifkan tab <strong>Apps Script Web App</strong>.
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <form onSubmit={handleConnectGas} className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    URL Deployment Web App Google Apps Script
                  </label>
                  <input
                    type="url"
                    required
                    placeholder="https://script.google.com/macros/s/AKfycb.../exec"
                    value={gasUrl}
                    onChange={(e) => setGasUrl(e.target.value)}
                    disabled={connection.envManaged || busy}
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 font-mono text-xs text-slate-900 focus:border-[#C9A02A] focus:outline-none focus:ring-2 focus:ring-[#C9A02A]/20 disabled:bg-slate-100"
                  />
                  <p className="mt-1.5 text-[11px] text-slate-500">
                    Hanya menerima URL Web App resmi Google (
                    <code className="font-mono text-slate-700">
                      https://script.google.com/macros/.../exec
                    </code>
                    ).
                  </p>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Apps Script Secret (Opsional)
                  </label>
                  <input
                    type="password"
                    placeholder="Kosongkan jika tidak menyetel APPS_SCRIPT_SECRET di Script Properties"
                    value={secret}
                    onChange={(e) => setSecret(e.target.value)}
                    disabled={connection.envManaged || busy}
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-xs text-slate-900 focus:border-[#C9A02A] focus:outline-none focus:ring-2 focus:ring-[#C9A02A]/20 disabled:bg-slate-100"
                  />
                </div>

                {!connection.envManaged && (
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="submit"
                      disabled={busy}
                      className="inline-flex items-center gap-2 rounded-lg bg-[#0E1013] px-4 py-2.5 text-xs font-semibold text-[#C9A02A] hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap"
                    >
                      <Link2 className="h-3.5 w-3.5" />
                      {busy ? 'Menguji & Menghubungkan...' : 'Uji & Hubungkan Apps Script'}
                    </button>
                  </div>
                )}
              </form>

              {template && (
                <div className="rounded-xl border border-slate-200 bg-[#0E1013] p-4 text-slate-200">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold text-[#C9A02A]">
                        Tambahkan fungsi doPost(e) ke Code.gs Anda
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Tempel blok berikut ke Code.gs bila ingin memakai mode tulis-balik dua arah.
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleCopy}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20 whitespace-nowrap shrink-0"
                    >
                      {copied ? (
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {copied ? 'Disalin' : 'Salin doPost'}
                    </button>
                  </div>
                  <pre className="max-h-52 overflow-auto rounded-lg bg-black/50 p-3 font-mono text-[11px] leading-relaxed text-emerald-300">
                    {template.doPostSnippet}
                  </pre>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
