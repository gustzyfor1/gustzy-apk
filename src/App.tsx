import { useCallback, useEffect, useState } from 'react';
import { AppShell } from './components/AppShell.tsx';
import { AppsScriptModal } from './components/AppsScriptModal.tsx';
import { AuthScreen } from './components/AuthScreen.tsx';
import { ChangePasswordModal } from './components/ChangePasswordModal.tsx';
import { ClientFormModal } from './components/ClientFormModal.tsx';
import { ClientsPage } from './components/ClientsPage.tsx';
import { ConfirmModal } from './components/ConfirmModal.tsx';
import { DashboardPage } from './components/DashboardPage.tsx';
import { DocumentDrawer } from './components/DocumentDrawer.tsx';
import { DocumentFormModal } from './components/DocumentFormModal.tsx';
import { DocumentsPage } from './components/DocumentsPage.tsx';
import { EmailModal } from './components/EmailModal.tsx';
import { LogsPage } from './components/LogsPage.tsx';
import { PaymentModal } from './components/PaymentModal.tsx';
import { PrintPreviewModal } from './components/PrintPreviewModal.tsx';
import { ReportsPage } from './components/ReportsPage.tsx';
import { ServiceFormModal } from './components/ServiceFormModal.tsx';
import { ServicesPage } from './components/ServicesPage.tsx';
import { SettingsPage } from './components/SettingsPage.tsx';
import { UserFormModal } from './components/UserFormModal.tsx';
import { UsersPage } from './components/UsersPage.tsx';
import type {
  ClientRecord,
  CompanySettings,
  ConnectionStatus,
  DashboardData,
  DocumentDetailResponse,
  DocumentStatus,
  DocumentSummary,
  DocumentType,
  LogRecord,
  PublicInfo,
  ReportSummary,
  ServiceRecord,
  SuitePage,
  SystemCheckItem,
  UserRecord,
  UserSession,
} from './types/suite.ts';
import {
  getConnectionStatus,
  registerSessionExpiredHandler,
  rpc,
  setAuthToken,
  syncPublicGoogleSheet,
  type PublicSheetSyncResponse,
} from './utils/apiClient.ts';
import { todayIso } from './utils/businessMath.ts';

interface ToastState {
  id: number;
  kind: 'success' | 'error';
  text: string;
}

interface ConfirmDialogState {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => Promise<void> | void;
  onCancel?: () => void;
}

const DEFAULT_CONNECTION: ConnectionStatus = {
  mode: 'local',
  appsScriptConfigured: false,
  appsScriptHost: '',
  spreadsheetId: '1ffS3smxKrQjGCUrJSfHpuqXlpbiSFM04CqammMWy5sE',
  localAdminClaimed: false,
  envManaged: false,
};

const DEFAULT_SETTINGS: CompanySettings = {
  CompanyName: 'Gustzy Official',
  Tagline: 'Web Development • Mobile App • POS System',
  Address: '',
  Phone: '',
  Email: '',
  Website: '',
  TaxId: '',
  BankName: '',
  BankAccount: '',
  BankHolder: '',
  InvoicePrefix: 'INV',
  QuotePrefix: 'QT',
  TaxPct: '11',
  DefaultDueDays: '14',
  QuoteValidDays: '14',
  CurrencySymbol: 'Rp',
  DefaultTerms: '',
  DefaultNotes: '',
  FooterNote: '',
  SignerName: '',
  SignerTitle: '',
};

export default function App() {
  const [connection, setConnection] = useState<ConnectionStatus>(DEFAULT_CONNECTION);
  const [publicInfo, setPublicInfo] = useState<PublicInfo>({
    name: 'Gustzy Official',
    tagline: 'Web Development • Mobile App • POS System',
    logo: '',
  });
  const [user, setUser] = useState<UserSession | null>(null);
  const [settings, setSettings] = useState<CompanySettings>(DEFAULT_SETTINGS);
  const [logo, setLogo] = useState('');
  const [page, setPage] = useState<SuitePage>('dashboard');
  const [booting, setBooting] = useState(true);
  const [busyBar, setBusyBar] = useState(false);

  // Page Data
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [invoices, setInvoices] = useState<{ rows: DocumentSummary[]; sumTotal: number; sumBalance: number }>({
    rows: [],
    sumTotal: 0,
    sumBalance: 0,
  });
  const [quotes, setQuotes] = useState<{ rows: DocumentSummary[]; sumTotal: number; sumBalance: number }>({
    rows: [],
    sumTotal: 0,
    sumBalance: 0,
  });
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [services, setServices] = useState<ServiceRecord[]>([]);
  const [report, setReport] = useState<ReportSummary | null>(null);
  const [usersList, setUsersList] = useState<UserRecord[]>([]);
  const [logsList, setLogsList] = useState<LogRecord[]>([]);
  const [systemChecks, setSystemChecks] = useState<SystemCheckItem[] | null>(null);

  // Modals & Drawers
  const [appsScriptOpen, setAppsScriptOpen] = useState(false);
  const [passwordModal, setPasswordModal] = useState<{ open: boolean; forced: boolean }>({
    open: false,
    forced: false,
  });
  const [docDrawer, setDocDrawer] = useState<DocumentDetailResponse | null>(null);
  const [docDrawerLoading, setDocDrawerLoading] = useState(false);
  const [docForm, setDocForm] = useState<{
    open: boolean;
    type: DocumentType;
    editing: DocumentDetailResponse | null;
  }>({ open: false, type: 'Invoice', editing: null });
  const [paymentModal, setPaymentModal] = useState<DocumentDetailResponse | null>(null);
  const [emailModal, setEmailModal] = useState<DocumentDetailResponse | null>(null);
  const [printPreview, setPrintPreview] = useState<DocumentDetailResponse | null>(null);
  const [clientModal, setClientModal] = useState<{ open: boolean; editing: ClientRecord | null }>({
    open: false,
    editing: null,
  });
  const [serviceModal, setServiceModal] = useState<{ open: boolean; editing: ServiceRecord | null }>({
    open: false,
    editing: null,
  });
  const [userModal, setUserModal] = useState<{ open: boolean; editing: UserRecord | null }>({
    open: false,
    editing: null,
  });
  const [confirmState, setConfirmState] = useState<ConfirmDialogState | null>(null);

  const [toast, setToast] = useState<ToastState | null>(null);

  const notify = useCallback((kind: 'success' | 'error', text: string) => {
    const id = Date.now();
    setToast({ id, kind, text });
    setTimeout(() => {
      setToast((cur) => (cur?.id === id ? null : cur));
    }, 4500);
  }, []);

  const loadEntryState = useCallback(async () => {
    setBooting(true);
    try {
      const conn = await getConnectionStatus();
      setConnection(conn);
      setBooting(false);
      rpc<PublicInfo>('publicInfo')
        .then((info) => {
          if (info) setPublicInfo(info);
        })
        .catch(() => {
          // ignore if GAS not yet authenticated
        });
    } catch {
      setBooting(false);
    }
  }, []);

  useEffect(() => {
    registerSessionExpiredHandler(() => {
      setUser(null);
      setDocDrawer(null);
      notify('error', 'Sesi Anda telah berakhir. Silakan login kembali.');
    });
    loadEntryState();
  }, [loadEntryState, notify]);

  const loadBootstrapAndPage = useCallback(
    async (targetPage: SuitePage) => {
      setBusyBar(true);
      try {
        const boot = await rpc<{ user: UserSession; settings: CompanySettings; logo: string }>(
          'bootstrap'
        );
        setUser(boot.user);
        setSettings(boot.settings);
        setLogo(boot.logo || '');

        // Preload clients & services for fast document creation
        const [cl, sv] = await Promise.all([
          rpc<ClientRecord[]>('clients.list'),
          rpc<ServiceRecord[]>('services.list'),
        ]);
        setClients(cl);
        setServices(sv);

        if (targetPage === 'dashboard') {
          setDashboard(await rpc<DashboardData>('dashboard'));
        } else if (targetPage === 'invoices') {
          setInvoices(await rpc('docs.list', { type: 'Invoice' }));
        } else if (targetPage === 'quotes') {
          setQuotes(await rpc('docs.list', { type: 'Quotation' }));
        } else if (targetPage === 'reports') {
          const yearStart = `${todayIso().slice(0, 4)}-01-01`;
          setReport(await rpc<ReportSummary>('reports.summary', { from: yearStart, to: todayIso() }));
        } else if (targetPage === 'users') {
          setUsersList(await rpc<UserRecord[]>('users.list'));
        } else if (targetPage === 'logs') {
          setLogsList(await rpc<LogRecord[]>('logs.list'));
        }
      } catch (err) {
        notify('error', err instanceof Error ? err.message : 'Gagal memuat data.');
        throw err;
      } finally {
        setBusyBar(false);
      }
    },
    [notify]
  );

  async function handleAuthenticated(nextUser: UserSession, weakPassword?: boolean) {
    setUser(nextUser);
    setPage('dashboard');
    await loadBootstrapAndPage('dashboard');
    if (weakPassword) {
      setPasswordModal({ open: true, forced: true });
    }
  }

  async function handleNavigate(nextPage: SuitePage) {
    setPage(nextPage);
    if (!user) return;
    setBusyBar(true);
    try {
      if (nextPage === 'dashboard') {
        setDashboard(await rpc<DashboardData>('dashboard'));
      } else if (nextPage === 'invoices') {
        setInvoices(await rpc('docs.list', { type: 'Invoice' }));
      } else if (nextPage === 'quotes') {
        setQuotes(await rpc('docs.list', { type: 'Quotation' }));
      } else if (nextPage === 'clients') {
        setClients(await rpc<ClientRecord[]>('clients.list'));
      } else if (nextPage === 'services') {
        setServices(await rpc<ServiceRecord[]>('services.list'));
      } else if (nextPage === 'reports') {
        const yearStart = `${todayIso().slice(0, 4)}-01-01`;
        setReport(await rpc<ReportSummary>('reports.summary', { from: yearStart, to: todayIso() }));
      } else if (nextPage === 'users') {
        setUsersList(await rpc<UserRecord[]>('users.list'));
      } else if (nextPage === 'logs') {
        setLogsList(await rpc<LogRecord[]>('logs.list'));
      }
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal memuat halaman.');
    } finally {
      setBusyBar(false);
    }
  }

  async function refreshActiveData(openDocId?: string) {
    await handleNavigate(page);
    if (page !== 'dashboard') {
      rpc<DashboardData>('dashboard').then(setDashboard).catch(() => {});
    }
    if (openDocId) {
      setDocDrawerLoading(true);
      try {
        setDocDrawer(await rpc<DocumentDetailResponse>('docs.get', { id: openDocId }));
      } finally {
        setDocDrawerLoading(false);
      }
    }
  }

  async function openDocumentDetail(id: string) {
    setDocDrawerLoading(true);
    try {
      const res = await rpc<DocumentDetailResponse>('docs.get', { id });
      setDocDrawer(res);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal membuka dokumen.');
    } finally {
      setDocDrawerLoading(false);
    }
  }

  async function handleLogout() {
    try {
      await rpc('logout');
    } catch {
      // ignore
    }
    setAuthToken(null);
    setUser(null);
    setDocDrawer(null);
    await loadEntryState();
  }

  async function handleAppsScriptChanged(
    nextConn: ConnectionStatus,
    infoName?: string,
    syncResult?: PublicSheetSyncResponse
  ) {
    setConnection(nextConn);
    setDocDrawer(null);
    setSystemChecks(null);

    if (syncResult?.publicInfo) {
      setPublicInfo(syncResult.publicInfo);
    }

    const syncDetail = syncResult
      ? ` — ${syncResult.summary.counts.services} layanan, ${syncResult.summary.counts.clients} klien, ${syncResult.summary.counts.documents} dokumen`
      : '';

    if (nextConn.mode === 'sheets-public' && user) {
      try {
        await loadBootstrapAndPage(page);
        notify(
          'success',
          `Google Sheets "${infoName || nextConn.spreadsheetTitle || 'Sheet'}" tersinkron${syncDetail}.`
        );
        return;
      } catch {
        // session may need re-login if users changed
      }
    }

    setAuthToken(null);
    setUser(null);
    await loadEntryState();
    notify(
      'success',
      nextConn.mode === 'sheets-public'
        ? `Terhubung ke Google Sheets "${infoName || nextConn.spreadsheetTitle || 'Sheet'}"${syncDetail}.`
        : nextConn.mode === 'gas'
          ? `Terhubung ke Google Apps Script${infoName ? ` (${infoName})` : ''}. Silakan login.`
          : 'Berhasil beralih kembali ke penyimpanan lokal.'
    );
  }

  async function handleSyncGoogleSheet() {
    try {
      const res = await syncPublicGoogleSheet();
      await handleAppsScriptChanged(res.connection, res.publicInfo?.name || res.summary.title, res);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal menyinkronkan ulang Google Sheets.');
    }
  }

  const symbol = settings.CurrencySymbol || 'Rp';

  return (
    <>
      {busyBar && (
        <div className="fixed inset-x-0 top-0 z-50 h-0.5 bg-[#C9A02A] animate-pulse" />
      )}

      {toast && (
        <div
          role="status"
          className={`fixed right-4 top-4 z-[70] max-w-sm rounded-xl border px-4 py-3 text-xs font-bold shadow-xl ${
            toast.kind === 'error'
              ? 'border-rose-200 bg-rose-50 text-rose-800'
              : 'border-emerald-200 bg-[#0E1013] text-[#C9A02A]'
          }`}
        >
          {toast.text}
        </div>
      )}

      {booting ? (
        <div className="min-h-screen bg-[#0E1013] flex items-center justify-center text-xs font-bold uppercase tracking-widest text-[#C9A02A]">
          Memuat GUSTZY OFFICIAL SYSTEM...
        </div>
      ) : !user ? (
        <AuthScreen
          publicInfo={publicInfo}
          connection={connection}
          onAuthenticated={handleAuthenticated}
          onOpenAppsScript={() => setAppsScriptOpen(true)}
          onError={(msg) => notify('error', msg)}
        />
      ) : (
        <AppShell
          page={page}
          onNavigate={handleNavigate}
          user={user}
          companyName={settings.CompanyName}
          logo={logo}
          connection={connection}
          onOpenAppsScript={() => setAppsScriptOpen(true)}
          onOpenChangePassword={() => setPasswordModal({ open: true, forced: false })}
          onLogout={handleLogout}
        >
          {page === 'dashboard' && (
            <DashboardPage
              data={dashboard}
              loading={busyBar}
              symbol={symbol}
              userName={user.name}
              onCreateDoc={(type) => setDocForm({ open: true, type, editing: null })}
              onOpenDoc={openDocumentDetail}
              onNavigate={handleNavigate}
            />
          )}

          {page === 'invoices' && (
            <DocumentsPage
              type="Invoice"
              rows={invoices.rows}
              sumTotal={invoices.sumTotal}
              sumBalance={invoices.sumBalance}
              loading={busyBar}
              symbol={symbol}
              onRefresh={() => handleNavigate('invoices')}
              onCreate={() => setDocForm({ open: true, type: 'Invoice', editing: null })}
              onOpenDoc={openDocumentDetail}
            />
          )}

          {page === 'quotes' && (
            <DocumentsPage
              type="Quotation"
              rows={quotes.rows}
              sumTotal={quotes.sumTotal}
              sumBalance={0}
              loading={busyBar}
              symbol={symbol}
              onRefresh={() => handleNavigate('quotes')}
              onCreate={() => setDocForm({ open: true, type: 'Quotation', editing: null })}
              onOpenDoc={openDocumentDetail}
            />
          )}

          {page === 'clients' && (
            <ClientsPage
              clients={clients}
              symbol={symbol}
              onAdd={() => setClientModal({ open: true, editing: null })}
              onEdit={(c) => setClientModal({ open: true, editing: c })}
              onDelete={(c) =>
                setConfirmState({
                  open: true,
                  danger: true,
                  title: 'Hapus Klien',
                  confirmLabel: 'Ya, Hapus Klien',
                  message: `Yakin ingin menghapus klien "${c.Company || c.Name}"?`,
                  onConfirm: async () => {
                    try {
                      await rpc('clients.delete', { id: c.ID });
                      setClients(await rpc<ClientRecord[]>('clients.list'));
                      notify('success', 'Klien berhasil dihapus.');
                    } catch (err) {
                      notify('error', err instanceof Error ? err.message : 'Gagal menghapus klien.');
                    }
                  },
                })
              }
            />
          )}

          {page === 'services' && (
            <ServicesPage
              services={services}
              symbol={symbol}
              onAdd={() => setServiceModal({ open: true, editing: null })}
              onEdit={(s) => setServiceModal({ open: true, editing: s })}
              onDelete={(s) =>
                setConfirmState({
                  open: true,
                  danger: true,
                  title: 'Hapus Layanan',
                  confirmLabel: 'Ya, Hapus Layanan',
                  message: `Hapus layanan "${s.Name}" dari katalog?`,
                  onConfirm: async () => {
                    try {
                      await rpc('services.delete', { id: s.ID });
                      setServices(await rpc<ServiceRecord[]>('services.list'));
                      notify('success', 'Layanan berhasil dihapus.');
                    } catch (err) {
                      notify('error', err instanceof Error ? err.message : 'Gagal menghapus layanan.');
                    }
                  },
                })
              }
            />
          )}

          {page === 'reports' && (
            <ReportsPage
              summary={report}
              loading={busyBar}
              symbol={symbol}
              onFilter={async (from, to) => {
                setBusyBar(true);
                try {
                  setReport(await rpc<ReportSummary>('reports.summary', { from, to }));
                } finally {
                  setBusyBar(false);
                }
              }}
              onExportCsv={async (from, to) => {
                try {
                  const res = await rpc<{
                    name: string;
                    csvContent?: string;
                    downloadUrl?: string;
                  }>('reports.export', { from, to });
                  if (res.csvContent) {
                    const blob = new Blob([res.csvContent], { type: 'text/csv;charset=utf-8;' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = res.name;
                    a.click();
                    URL.revokeObjectURL(url);
                  } else if (res.downloadUrl) {
                    const a = document.createElement('a');
                    a.href = res.downloadUrl;
                    a.target = '_blank';
                    a.rel = 'noreferrer';
                    a.click();
                  }
                  notify('success', `Laporan ${res.name} siap.`);
                } catch (err) {
                  notify('error', err instanceof Error ? err.message : 'Gagal mengekspor laporan.');
                }
              }}
            />
          )}

          {page === 'users' && (
            <UsersPage
              users={usersList}
              currentUserId={user.id}
              onAdd={() => setUserModal({ open: true, editing: null })}
              onEdit={(u) => setUserModal({ open: true, editing: u })}
              onDelete={(u) =>
                setConfirmState({
                  open: true,
                  danger: true,
                  title: 'Hapus Pengguna',
                  confirmLabel: 'Ya, Hapus Pengguna',
                  message: `Hapus akun "@${u.Username}"?`,
                  onConfirm: async () => {
                    try {
                      await rpc('users.delete', { id: u.ID });
                      setUsersList(await rpc<UserRecord[]>('users.list'));
                      notify('success', 'Pengguna dihapus.');
                    } catch (err) {
                      notify('error', err instanceof Error ? err.message : 'Gagal menghapus pengguna.');
                    }
                  },
                })
              }
            />
          )}

          {page === 'logs' && (
            <LogsPage
              logs={logsList}
              loading={busyBar}
              onRefresh={() => handleNavigate('logs')}
            />
          )}

          {page === 'settings' && (
            <SettingsPage
              settings={settings}
              logo={logo}
              connection={connection}
              systemChecks={systemChecks}
              onOpenAppsScript={() => setAppsScriptOpen(true)}
              onSyncGoogleSheet={handleSyncGoogleSheet}
              onSaveSettings={async (patch) => {
                try {
                  const updated = await rpc<CompanySettings>(
                    'settings.save',
                    patch as Record<string, unknown>
                  );
                  setSettings(updated);
                  notify('success', 'Pengaturan perusahaan disimpan.');
                } catch (err) {
                  notify('error', err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.');
                  throw err;
                }
              }}
              onUploadLogo={async (base64Png) => {
                try {
                  const res = await rpc<{ logo: string }>('settings.logo', { data: base64Png });
                  setLogo(res.logo);
                  notify('success', 'Logo berhasil diperbarui.');
                } catch (err) {
                  notify('error', err instanceof Error ? err.message : 'Gagal mengunggah logo.');
                }
              }}
              onRunSystemCheck={async () => {
                try {
                  setSystemChecks(await rpc<SystemCheckItem[]>('system.check'));
                } catch (err) {
                  notify('error', err instanceof Error ? err.message : 'Gagal menguji sistem.');
                }
              }}
              onError={(msg) => notify('error', msg)}
            />
          )}
        </AppShell>
      )}

      {/* Drawers & Modals */}
      <DocumentDrawer
        detail={docDrawer}
        loading={docDrawerLoading}
        symbol={symbol}
        userRole={user?.role || 'Staff'}
        connection={connection}
        onClose={() => setDocDrawer(null)}
        onEdit={(detail) =>
          setDocForm({ open: true, type: detail.doc.Type, editing: detail })
        }
        onPreviewPrint={(detail) => setPrintPreview(detail)}
        onRecordPayment={(detail) => setPaymentModal(detail)}
        onOpenEmail={(detail) => setEmailModal(detail)}
        onGenerateDrivePdf={async (id) => {
          try {
            const res = await rpc<{ name: string }>('docs.pdf', { id });
            await refreshActiveData(id);
            notify('success', `PDF ${res.name} tersimpan ke Google Drive.`);
          } catch (err) {
            notify('error', err instanceof Error ? err.message : 'Gagal membuat PDF Drive.');
          }
        }}
        onUpdateStatus={async (id, status: DocumentStatus) => {
          try {
            await rpc('docs.status', { id, status });
            await refreshActiveData(id);
            notify('success', 'Status dokumen diperbarui.');
          } catch (err) {
            notify('error', err instanceof Error ? err.message : 'Gagal memperbarui status.');
          }
        }}
        onConvertQuote={async (id) => {
          try {
            const res = await rpc<{ id: string; number: string }>('docs.convert', { id });
            notify('success', `Penawaran dikonversi menjadi Invoice ${res.number}.`);
            await refreshActiveData(res.id);
          } catch (err) {
            notify('error', err instanceof Error ? err.message : 'Gagal mengonversi penawaran.');
          }
        }}
        onDeleteDoc={(id, number) =>
          setConfirmState({
            open: true,
            danger: true,
            title: 'Hapus Dokumen',
            confirmLabel: 'Ya, Hapus Dokumen',
            message: `Yakin ingin menghapus dokumen ${number} beserta seluruh item & riwayat pembayarannya?`,
            onConfirm: async () => {
              try {
                await rpc('docs.delete', { id });
                setDocDrawer(null);
                await refreshActiveData();
                notify('success', `Dokumen ${number} dihapus.`);
              } catch (err) {
                notify('error', err instanceof Error ? err.message : 'Gagal menghapus dokumen.');
              }
            },
          })
        }
        onDeletePayment={(paymentId) =>
          setConfirmState({
            open: true,
            danger: true,
            title: 'Hapus Pembayaran',
            confirmLabel: 'Ya, Hapus Pembayaran',
            message: 'Yakin ingin menghapus catatan pembayaran ini? Saldo invoice akan dihitung ulang.',
            onConfirm: async () => {
              try {
                await rpc('payments.delete', { id: paymentId });
                if (docDrawer) await refreshActiveData(docDrawer.doc.ID);
                notify('success', 'Pembayaran dihapus.');
              } catch (err) {
                notify('error', err instanceof Error ? err.message : 'Gagal menghapus pembayaran.');
              }
            },
          })
        }
      />

      <DocumentFormModal
        open={docForm.open}
        type={docForm.type}
        editing={docForm.editing}
        clients={clients}
        services={services}
        settings={settings}
        onClose={() => setDocForm((prev) => ({ ...prev, open: false }))}
        onQuickAddClient={() => setClientModal({ open: true, editing: null })}
        onSave={async (payload) => {
          try {
            const res = await rpc<{ id: string; number: string }>('docs.save', payload);
            notify('success', `Dokumen ${res.number} disimpan.`);
            await refreshActiveData(res.id);
            return true;
          } catch (err) {
            notify('error', err instanceof Error ? err.message : 'Gagal menyimpan dokumen.');
            throw err;
          }
        }}
      />

      <PaymentModal
        detail={paymentModal}
        symbol={symbol}
        onClose={() => setPaymentModal(null)}
        onSave={async (payload) => {
          try {
            await rpc('payments.add', payload);
            notify('success', 'Pembayaran berhasil dicatat.');
            await refreshActiveData(payload.docId);
            return true;
          } catch (err) {
            notify('error', err instanceof Error ? err.message : 'Gagal mencatat pembayaran.');
            throw err;
          }
        }}
      />

      <EmailModal
        detail={emailModal}
        settings={settings}
        onClose={() => setEmailModal(null)}
        onSend={async (payload) => {
          try {
            await rpc('docs.email', payload);
            notify('success', `Email berhasil dikirim ke ${payload.to}.`);
            await refreshActiveData(payload.id);
          } catch (err) {
            notify('error', err instanceof Error ? err.message : 'Gagal mengirim email.');
            throw err;
          }
        }}
      />

      <PrintPreviewModal
        detail={printPreview}
        settings={settings}
        logo={logo}
        onClose={() => setPrintPreview(null)}
      />

      <ClientFormModal
        open={clientModal.open}
        editing={clientModal.editing}
        onClose={() => setClientModal({ open: false, editing: null })}
        onSave={async (payload) => {
          try {
            await rpc('clients.save', payload);
            setClients(await rpc<ClientRecord[]>('clients.list'));
            notify('success', 'Data klien disimpan.');
            return true;
          } catch (err) {
            notify('error', err instanceof Error ? err.message : 'Gagal menyimpan klien.');
            throw err;
          }
        }}
      />

      <ServiceFormModal
        open={serviceModal.open}
        editing={serviceModal.editing}
        onClose={() => setServiceModal({ open: false, editing: null })}
        onSave={async (payload) => {
          try {
            await rpc('services.save', payload);
            setServices(await rpc<ServiceRecord[]>('services.list'));
            notify('success', 'Layanan disimpan.');
            return true;
          } catch (err) {
            notify('error', err instanceof Error ? err.message : 'Gagal menyimpan layanan.');
            throw err;
          }
        }}
      />

      <UserFormModal
        open={userModal.open}
        editing={userModal.editing}
        onClose={() => setUserModal({ open: false, editing: null })}
        onSave={async (payload) => {
          try {
            await rpc('users.save', payload);
            setUsersList(await rpc<UserRecord[]>('users.list'));
            notify('success', 'Data pengguna disimpan.');
            return true;
          } catch (err) {
            notify('error', err instanceof Error ? err.message : 'Gagal menyimpan pengguna.');
            throw err;
          }
        }}
      />

      <ChangePasswordModal
        open={passwordModal.open}
        forced={passwordModal.forced}
        onClose={() => setPasswordModal({ open: false, forced: false })}
        onSuccess={(msg) => notify('success', msg)}
        onError={(msg) => notify('error', msg)}
      />

      <AppsScriptModal
        open={appsScriptOpen}
        connection={connection}
        onClose={() => setAppsScriptOpen(false)}
        onConnected={handleAppsScriptChanged}
        onError={(msg) => notify('error', msg)}
      />

      <ConfirmModal
        open={Boolean(confirmState?.open)}
        title={confirmState?.title || ''}
        message={confirmState?.message || ''}
        confirmLabel={confirmState?.confirmLabel}
        danger={confirmState?.danger ?? true}
        busy={confirmState?.busy}
        onCancel={() => {
          confirmState?.onCancel?.();
          setConfirmState(null);
        }}
        onConfirm={async () => {
          if (!confirmState) return;
          setConfirmState((prev) => (prev ? { ...prev, busy: true } : null));
          try {
            await confirmState.onConfirm();
          } finally {
            setConfirmState(null);
          }
        }}
      />
    </>
  );
}
