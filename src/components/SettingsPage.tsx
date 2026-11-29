import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { CheckCircle2, Database, ExternalLink, RefreshCw, ShieldCheck, Upload, XCircle } from 'lucide-react';
import type { CompanySettings, ConnectionStatus, SystemCheckItem } from '../types/suite.ts';

interface SettingsPageProps {
  settings: CompanySettings;
  logo: string;
  connection: ConnectionStatus;
  systemChecks: SystemCheckItem[] | null;
  onOpenAppsScript: () => void;
  onSyncGoogleSheet: () => Promise<void>;
  onSaveSettings: (patch: Partial<CompanySettings>) => Promise<void>;
  onUploadLogo: (base64Png: string) => Promise<void>;
  onRunSystemCheck: () => Promise<void>;
  onError: (msg: string) => void;
}

export function SettingsPage({
  settings,
  logo,
  connection,
  systemChecks,
  onOpenAppsScript,
  onSyncGoogleSheet,
  onSaveSettings,
  onUploadLogo,
  onRunSystemCheck,
  onError,
}: SettingsPageProps) {
  const [form, setForm] = useState<CompanySettings>(settings);
  const [saving, setSaving] = useState(false);
  const [checking, setChecking] = useState(false);
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  function updateField<K extends keyof CompanySettings>(key: K, val: CompanySettings[K]) {
    setForm((prev) => ({ ...prev, [key]: val }));
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveSettings(form);
    } finally {
      setSaving(false);
    }
  }

  async function handleLogoSelect(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      onError('Ukuran gambar terlalu besar (maks 4 MB sebelum kompresi).');
      return;
    }
    try {
      const img = new Image();
      const reader = new FileReader();
      reader.onload = () => {
        img.onload = async () => {
          const canvas = document.createElement('canvas');
          const maxDim = 256;
          const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          const ctx = canvas.getContext('2d');
          if (!ctx) return;
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const dataUri = canvas.toDataURL('image/png');
          const base64 = dataUri.split(',')[1] || '';
          await onUploadLogo(base64);
        };
        img.src = String(reader.result);
      };
      reader.readAsDataURL(file);
    } catch {
      onError('Gagal memproses file logo.');
    }
  }

  async function handleCheck() {
    setChecking(true);
    try {
      await onRunSystemCheck();
    } finally {
      setChecking(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-extrabold tracking-tight text-slate-900">
          Pengaturan Sistem &amp; Database
        </h1>
        <p className="mt-0.5 text-xs text-slate-500">
          Kelola koneksi Google Apps Script &amp; Google Sheets, profil perusahaan, bank, dan penomoran.
        </p>
      </div>

      {/* Database Connection Card */}
      <div className="rounded-xl border border-slate-200 bg-[#0E1013] p-6 text-white shadow-md">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#C9A02A] text-[#0E1013]">
              <Database className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-[#C9A02A]">
                Database Google Sheets
              </div>
              <div className="mt-1 text-base font-bold text-white">
                {connection.mode === 'sheets-public'
                  ? `Terhubung ke URL Google Sheets: ${connection.spreadsheetTitle || connection.spreadsheetId}`
                  : connection.mode === 'gas'
                    ? `Terhubung via Apps Script (${connection.appsScriptHost})`
                    : 'Saat ini menggunakan Database Lokal (.data/gustzy-db.json)'}
              </div>
              <div className="mt-1 text-xs text-slate-400">
                Target Spreadsheet ID:{' '}
                <span className="font-mono text-slate-200">{connection.spreadsheetId}</span>
                {connection.mode === 'sheets-public' && connection.lastSyncedAt && (
                  <span className="ml-2 text-slate-400">
                    • Sinkronisasi terakhir: <span className="text-slate-200">{connection.lastSyncedAt}</span>
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {connection.mode === 'sheets-public' && (
              <button
                type="button"
                disabled={syncing}
                onClick={async () => {
                  setSyncing(true);
                  try {
                    await onSyncGoogleSheet();
                  } finally {
                    setSyncing(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-3.5 py-2 text-xs font-bold text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-60 whitespace-nowrap"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
                {syncing ? 'Menyinkronkan...' : 'Sinkronkan Ulang dari Sheet'}
              </button>
            )}
            <a
              href={
                connection.spreadsheetUrl ||
                `https://docs.google.com/spreadsheets/d/${connection.spreadsheetId}/edit`
              }
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/10 whitespace-nowrap"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Buka Google Sheet
            </a>
            <button
              type="button"
              onClick={onOpenAppsScript}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#C9A02A] px-4 py-2 text-xs font-extrabold text-[#0E1013] hover:bg-[#d8af38] whitespace-nowrap"
            >
              {connection.mode === 'sheets-public'
                ? 'Kelola / Ganti URL Sheets'
                : connection.mode === 'gas'
                  ? 'Kelola Koneksi'
                  : 'Hubungkan URL Sheets'}
            </button>
          </div>
        </div>
      </div>

      {/* Logo & System Check */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-xl border border-slate-200 bg-white p-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            {logo ? (
              <img
                src={logo}
                alt={form.CompanyName}
                className="h-16 w-16 rounded-lg border border-slate-200 object-contain p-1"
              />
            ) : (
              <div className="cut-logo flex h-16 w-16 shrink-0 items-center justify-center bg-[#0E1013] font-display text-lg font-extrabold text-[#C9A02A]">
                GO
              </div>
            )}
            <div>
              <h2 className="text-sm font-bold text-slate-900">Logo Perusahaan</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Ditampilkan pada header Invoice, Penawaran, dan layar login.
              </p>
            </div>
          </div>
          <label className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50 whitespace-nowrap">
            <Upload className="h-3.5 w-3.5" />
            Unggah Logo
            <input type="file" accept="image/*" onChange={handleLogoSelect} className="hidden" />
          </label>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Uji Sistem &amp; Koneksi</h2>
              <p className="text-xs text-slate-500">
                Periksa kesiapan database, penyimpanan dokumen, dan pencetakan.
              </p>
            </div>
            <button
              type="button"
              onClick={handleCheck}
              disabled={checking}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0E1013] px-3.5 py-2 text-xs font-bold text-[#C9A02A] hover:bg-slate-800 whitespace-nowrap"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              {checking ? 'Memeriksa...' : 'Jalankan Uji'}
            </button>
          </div>
          {systemChecks && (
            <div className="space-y-1.5 pt-1 text-xs">
              {systemChecks.map((item) => (
                <div
                  key={item.name}
                  className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2"
                >
                  <span className="flex items-center gap-2 font-semibold text-slate-800">
                    {item.ok ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    ) : (
                      <XCircle className="h-4 w-4 text-amber-600" />
                    )}
                    {item.name}
                  </span>
                  <span className="text-slate-500">{item.detail}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Main Company Settings Form */}
      <form onSubmit={handleSubmit} className="rounded-xl border border-slate-200 bg-white p-6 space-y-6">
        <div>
          <h2 className="text-sm font-bold text-slate-900 mb-3">Profil Perusahaan</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Nama Bisnis</label>
              <input
                type="text"
                required
                value={form.CompanyName}
                onChange={(e) => updateField('CompanyName', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Tagline</label>
              <input
                type="text"
                value={form.Tagline}
                onChange={(e) => updateField('Tagline', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Telepon</label>
              <input
                type="text"
                value={form.Phone}
                onChange={(e) => updateField('Phone', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Email</label>
              <input
                type="email"
                value={form.Email}
                onChange={(e) => updateField('Email', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Website</label>
              <input
                type="text"
                value={form.Website}
                onChange={(e) => updateField('Website', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">NPWP</label>
              <input
                type="text"
                value={form.TaxId}
                onChange={(e) => updateField('TaxId', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>
            <div className="md:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">Alamat</label>
              <textarea
                rows={2}
                value={form.Address}
                onChange={(e) => updateField('Address', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>
          </div>
        </div>

        <div className="border-t border-slate-100 pt-5">
          <h2 className="text-sm font-bold text-slate-900 mb-3">Rekening Bank &amp; Penanda Tangan</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Nama Bank</label>
              <input
                type="text"
                value={form.BankName}
                onChange={(e) => updateField('BankName', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">No. Rekening</label>
              <input
                type="text"
                value={form.BankAccount}
                onChange={(e) => updateField('BankAccount', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Atas Nama</label>
              <input
                type="text"
                value={form.BankHolder}
                onChange={(e) => updateField('BankHolder', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Nama Penanda Tangan</label>
              <input
                type="text"
                value={form.SignerName}
                onChange={(e) => updateField('SignerName', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Jabatan</label>
              <input
                type="text"
                value={form.SignerTitle}
                onChange={(e) => updateField('SignerTitle', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Simbol Mata Uang</label>
              <input
                type="text"
                value={form.CurrencySymbol}
                onChange={(e) => updateField('CurrencySymbol', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>
          </div>
        </div>

        <div className="border-t border-slate-100 pt-5">
          <h2 className="text-sm font-bold text-slate-900 mb-3">Standar Penomoran &amp; Pajak</h2>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Prefix Invoice</label>
              <input
                type="text"
                value={form.InvoicePrefix}
                onChange={(e) => updateField('InvoicePrefix', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Prefix Penawaran</label>
              <input
                type="text"
                value={form.QuotePrefix}
                onChange={(e) => updateField('QuotePrefix', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">PPN Default (%)</label>
              <input
                type="number"
                value={form.TaxPct}
                onChange={(e) => updateField('TaxPct', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Tempo Inv (Hari)</label>
              <input
                type="number"
                value={form.DefaultDueDays}
                onChange={(e) => updateField('DefaultDueDays', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Masa Penawaran</label>
              <input
                type="number"
                value={form.QuoteValidDays}
                onChange={(e) => updateField('QuoteValidDays', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Catatan Default</label>
              <textarea
                rows={3}
                value={form.DefaultNotes}
                onChange={(e) => updateField('DefaultNotes', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Syarat &amp; Ketentuan Default
              </label>
              <textarea
                rows={3}
                value={form.DefaultTerms}
                onChange={(e) => updateField('DefaultTerms', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
              />
            </div>
          </div>
          <div className="mt-4">
            <label className="mb-1 block text-xs font-semibold text-slate-700">Footer Dokumen</label>
            <input
              type="text"
              value={form.FooterNote}
              onChange={(e) => updateField('FooterNote', e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
            />
          </div>
        </div>

        <div className="flex justify-end border-t border-slate-100 pt-4">
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-[#0E1013] px-5 py-2.5 text-xs font-bold text-[#C9A02A] hover:bg-slate-800 disabled:opacity-60"
          >
            {saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
          </button>
        </div>
      </form>
    </div>
  );
}
