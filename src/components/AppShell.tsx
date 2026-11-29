import { useState, type ReactNode } from 'react';
import {
  Activity,
  BarChart3,
  Briefcase,
  Database,
  FileSpreadsheet,
  FileText,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import type { ConnectionStatus, SuitePage, UserSession } from '../types/suite.ts';

interface AppShellProps {
  page: SuitePage;
  onNavigate: (page: SuitePage) => void;
  user: UserSession;
  companyName: string;
  logo: string;
  connection: ConnectionStatus;
  onOpenAppsScript: () => void;
  onOpenChangePassword: () => void;
  onLogout: () => void;
  children: ReactNode;
}

interface NavItem {
  id: SuitePage;
  label: string;
  icon: typeof LayoutDashboard;
  adminOnly?: boolean;
}

const NAV_GROUPS: { title: string; items: NavItem[] }[] = [
  {
    title: 'Utama',
    items: [{ id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard }],
  },
  {
    title: 'Transaksi & Dokumen',
    items: [
      { id: 'invoices', label: 'Invoice', icon: FileText },
      { id: 'quotes', label: 'Penawaran', icon: FileSpreadsheet },
    ],
  },
  {
    title: 'Data & Analitik',
    items: [
      { id: 'clients', label: 'Klien', icon: Users },
      { id: 'services', label: 'Katalog Layanan', icon: Briefcase },
      { id: 'reports', label: 'Laporan', icon: BarChart3 },
    ],
  },
  {
    title: 'Administrasi',
    items: [
      { id: 'users', label: 'Pengguna', icon: UserCog, adminOnly: true },
      { id: 'logs', label: 'Log Aktivitas', icon: Activity, adminOnly: true },
      { id: 'settings', label: 'Pengaturan', icon: Settings, adminOnly: true },
    ],
  },
];

const MOBILE_TABS: NavItem[] = [
  { id: 'dashboard', label: 'Beranda', icon: LayoutDashboard },
  { id: 'invoices', label: 'Invoice', icon: FileText },
  { id: 'quotes', label: 'Penawaran', icon: FileSpreadsheet },
  { id: 'clients', label: 'Klien', icon: Users },
  { id: 'reports', label: 'Laporan', icon: BarChart3 },
];

export function AppShell({
  page,
  onNavigate,
  user,
  companyName,
  logo,
  connection,
  onOpenAppsScript,
  onOpenChangePassword,
  onLogout,
  children,
}: AppShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const initials = (user.name || user.username || 'GU')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  function selectPage(next: SuitePage) {
    onNavigate(next);
    setMobileMenuOpen(false);
  }

  const sidebarBody = (
    <div className="flex h-full flex-col justify-between bg-[#0E1013] text-slate-300">
      <div>
        {/* Brand */}
        <div className="flex items-center gap-3 border-b border-white/10 px-4 py-5">
          {logo ? (
            <img
              src={logo}
              alt={companyName}
              className="h-10 w-10 rounded-lg object-contain bg-white/10 p-1 shrink-0"
            />
          ) : (
            <div className="cut-logo flex h-10 w-10 shrink-0 items-center justify-center bg-[#C9A02A] font-display text-sm font-extrabold text-[#0E1013]">
              GO
            </div>
          )}
          <div className="min-w-0">
            <div className="text-[9.5px] font-bold uppercase tracking-[0.06em] text-[#C9A02A]">
              GUSTZY OFFICIAL SYSTEM
            </div>
            <div className="truncate text-sm font-bold text-white">{companyName || 'Gustzy Official'}</div>
          </div>
        </div>

        {/* DB Status Switcher */}
        <div className="px-4 pt-4">
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              onOpenAppsScript();
            }}
            className={`w-full flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs transition ${
              connection.mode === 'sheets-public' || connection.mode === 'gas'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200 hover:bg-emerald-500/15'
                : 'border-amber-500/30 bg-amber-500/10 text-amber-200 hover:bg-amber-500/15'
            }`}
          >
            <span className="flex items-center gap-2 min-w-0">
              <Database className="h-3.5 w-3.5 shrink-0 text-[#C9A02A]" />
              <span className="truncate font-semibold">
                {connection.mode === 'sheets-public'
                  ? connection.spreadsheetTitle || 'Google Sheets URL'
                  : connection.mode === 'gas'
                    ? 'Apps Script DB'
                    : 'DB Lokal (Hubungkan)'}
              </span>
            </span>
            <span className="text-[10px] font-bold uppercase tracking-wider text-white/75 shrink-0">
              {connection.mode === 'sheets-public'
                ? 'Sync'
                : connection.mode === 'gas'
                  ? 'Sheets'
                  : 'Setup'}
            </span>
          </button>
        </div>

        {/* Navigation Groups */}
        <nav className="mt-4 space-y-5 px-3 pb-6" aria-label="Navigasi utama">
          {NAV_GROUPS.map((group) => {
            const visibleItems = group.items.filter(
              (item) => !item.adminOnly || user.role === 'Admin'
            );
            if (visibleItems.length === 0) return null;
            return (
              <div key={group.title}>
                <div className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500">
                  {group.title}
                </div>
                <div className="space-y-0.5">
                  {visibleItems.map((item) => {
                    const Icon = item.icon;
                    const active = page === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => selectPage(item.id)}
                        className={`w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                          active
                            ? 'bg-[#C9A02A] font-bold text-[#0E1013]'
                            : 'text-slate-300 hover:bg-white/5 hover:text-white'
                        }`}
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>
      </div>

      {/* User Footer */}
      <div className="border-t border-white/10 p-4 space-y-2.5">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/10 text-xs font-bold text-[#C9A02A]">
            {initials}
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-xs font-bold text-white">{user.name}</div>
            <div className="truncate text-[11px] text-slate-400">
              @{user.username} • {user.role}
            </div>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              onOpenChangePassword();
            }}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:bg-white/10"
          >
            <KeyRound className="h-3 w-3" />
            Password
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-[11px] font-semibold text-rose-300 hover:bg-rose-500/15"
          >
            <LogOut className="h-3 w-3" />
            Keluar
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div id="app-shell" className="min-h-screen bg-[#F3F4F6] text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-64">
        {sidebarBody}
      </aside>

      {/* Mobile Header */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-white/10 bg-[#0E1013] px-4 py-3 text-white lg:hidden">
        <div className="flex items-center gap-2.5 min-w-0">
          {logo ? (
            <img src={logo} alt={companyName} className="h-8 w-8 rounded object-contain bg-white/10 p-0.5 shrink-0" />
          ) : (
            <div className="cut-logo flex h-8 w-8 shrink-0 items-center justify-center bg-[#C9A02A] font-display text-xs font-extrabold text-[#0E1013]">
              GO
            </div>
          )}
          <div className="min-w-0">
            <div className="truncate text-xs font-bold tracking-wide text-white">
              GUSTZY OFFICIAL SYSTEM
            </div>
            <div className="truncate text-[10px] text-[#C9A02A]">
              {connection.mode === 'sheets-public'
                ? 'Google Sheets URL Sync'
                : connection.mode === 'gas'
                  ? 'Apps Script Sheets'
                  : 'Mode Database Lokal'}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className="rounded-lg border border-white/15 bg-white/5 p-2 text-white hover:bg-white/10 shrink-0"
          aria-label="Buka menu navigasi"
        >
          <Menu className="h-4 w-4" />
        </button>
      </header>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 w-72 max-w-[85vw] h-full overflow-y-auto">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="absolute right-3 top-4 z-20 rounded-lg bg-white/10 p-1.5 text-white hover:bg-white/20"
              aria-label="Tutup menu"
            >
              <X className="h-4 w-4" />
            </button>
            {sidebarBody}
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="lg:pl-64 pb-20 lg:pb-10">
        <div className="mx-auto max-w-[1360px] p-4 sm:p-6 lg:p-8">{children}</div>
      </main>

      {/* Mobile Bottom Nav */}
      <nav
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-slate-200 bg-white/95 backdrop-blur-sm lg:hidden"
        aria-label="Navigasi cepat"
      >
        {MOBILE_TABS.map((item) => {
          const Icon = item.icon;
          const active = page === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => selectPage(item.id)}
              className={`flex flex-col items-center justify-center py-2 text-[10px] font-semibold transition ${
                active ? 'text-[#9A7612]' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <Icon className={`h-4 w-4 mb-0.5 ${active ? 'text-[#C9A02A]' : ''}`} />
              <span className="truncate max-w-full px-1">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
