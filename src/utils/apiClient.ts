import type { ConnectionStatus, PublicInfo, UserSession } from '../types/suite.ts';
import { StandaloneEngine } from './standaloneEngine.ts';

// Keep auth session token strictly in memory (never localStorage/sessionStorage)
let memoryToken: string | null = null;
let onSessionExpired: (() => void) | null = null;
let standaloneMode: boolean | null = null;
let standaloneInstance: StandaloneEngine | null = null;

function getStandalone(): StandaloneEngine {
  if (!standaloneInstance) {
    standaloneInstance = new StandaloneEngine();
  }
  return standaloneInstance;
}

function isForcedStandaloneOrigin(): boolean {
  if (typeof window === 'undefined') return false;
  const proto = window.location?.protocol || '';
  if (proto === 'file:' || proto === 'capacitor:') return true;
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('standalone') === '1') return true;
  } catch {
    // ignore
  }
  return false;
}

export function isStandaloneDeviceMode(): boolean {
  return standaloneMode === true;
}

export interface PublicSheetSyncResponse {
  connection: ConnectionStatus;
  publicInfo: PublicInfo;
  summary: {
    title: string;
    syncedTabs: string[];
    missingTabs: string[];
    counts: {
      clients: number;
      services: number;
      documents: number;
      items: number;
      payments: number;
      users: number;
    };
  };
}

export function setAuthToken(token: string | null): void {
  memoryToken = token;
}

export function getAuthToken(): string | null {
  return memoryToken;
}

export function registerSessionExpiredHandler(cb: () => void): void {
  onSessionExpired = cb;
}

function buildAuthHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const headers: Record<string, string> = { ...extra };
  if (memoryToken) {
    headers.Authorization = `Bearer ${memoryToken}`;
  }
  return headers;
}

async function parseJsonSafe<T>(res: Response): Promise<{ ok: boolean; data?: T; error?: string }> {
  const text = await res.text();
  try {
    return JSON.parse(text) as { ok: boolean; data?: T; error?: string };
  } catch {
    throw new Error(res.ok ? 'Respons server tidak valid.' : `Kesalahan server (${res.status}).`);
  }
}

async function ensureStandaloneDetected(): Promise<boolean> {
  if (standaloneMode !== null) return standaloneMode;
  await getConnectionStatus();
  return standaloneMode === true;
}

function handleSessionError(errMessage: string): never {
  if (errMessage === 'SESSION_EXPIRED') {
    memoryToken = null;
    if (onSessionExpired) onSessionExpired();
    throw new Error('Sesi berakhir. Silakan login kembali.');
  }
  throw new Error(errMessage);
}

export async function getConnectionStatus(): Promise<ConnectionStatus> {
  if (standaloneMode === true || isForcedStandaloneOrigin()) {
    standaloneMode = true;
    return getStandalone().getConnectionStatus();
  }

  try {
    const res = await fetch('/api/connection');
    if (!res.ok) {
      standaloneMode = true;
      return getStandalone().getConnectionStatus();
    }
    const json = await parseJsonSafe<ConnectionStatus>(res);
    if (!json.ok || !json.data) throw new Error(json.error || 'Gagal memeriksa status koneksi.');
    standaloneMode = false;
    return json.data;
  } catch {
    // No backend Express server reachable (e.g., static dist/ inside Android Capacitor APK)
    standaloneMode = true;
    return getStandalone().getConnectionStatus();
  }
}

export async function rpc<T = unknown>(
  action: string,
  payload: Record<string, unknown> = {}
): Promise<T> {
  if (await ensureStandaloneDetected()) {
    try {
      return (await getStandalone().rpc(action, memoryToken, payload)) as T;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      handleSessionError(msg);
    }
  }

  const res = await fetch('/api/rpc', {
    method: 'POST',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ action, payload }),
  });
  const json = await parseJsonSafe<T>(res);
  if (!json.ok) {
    handleSessionError(json.error || 'Terjadi kesalahan pada server.');
  }
  return json.data as T;
}

export async function getGasTemplate(): Promise<{
  spreadsheetId: string;
  doPostSnippet: string;
  guide: string;
}> {
  if (await ensureStandaloneDetected()) {
    return getStandalone().getGasTemplate();
  }

  const res = await fetch('/api/gas-template');
  const json = await parseJsonSafe<{
    spreadsheetId: string;
    doPostSnippet: string;
    guide: string;
  }>(res);
  if (!json.ok || !json.data) throw new Error(json.error || 'Gagal memuat panduan Apps Script.');
  return json.data;
}

export async function claimLocalAdmin(input: {
  username: string;
  name: string;
  email?: string;
  password: string;
}): Promise<{ token: string; user: UserSession }> {
  if (await ensureStandaloneDetected()) {
    const data = getStandalone().claimLocalAdmin(input);
    memoryToken = data.token;
    return data;
  }

  const res = await fetch('/api/local-setup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const json = await parseJsonSafe<{ token: string; user: UserSession }>(res);
  if (!json.ok || !json.data) throw new Error(json.error || 'Gagal mengaktifkan akun Admin.');
  memoryToken = json.data.token;
  return json.data;
}

export async function connectPublicGoogleSheet(url: string): Promise<PublicSheetSyncResponse> {
  if (await ensureStandaloneDetected()) {
    return getStandalone().connectPublicGoogleSheet(url, memoryToken);
  }

  const res = await fetch('/api/connection/sheets/connect-public', {
    method: 'POST',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ url }),
  });
  const json = await parseJsonSafe<PublicSheetSyncResponse>(res);
  if (!json.ok || !json.data) {
    throw new Error(json.error || 'Gagal menghubungkan ke URL Google Sheets.');
  }
  return json.data;
}

export async function syncPublicGoogleSheet(): Promise<PublicSheetSyncResponse> {
  if (await ensureStandaloneDetected()) {
    return getStandalone().syncPublicGoogleSheet(memoryToken);
  }

  const res = await fetch('/api/connection/sheets/sync-public', {
    method: 'POST',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
  });
  const json = await parseJsonSafe<PublicSheetSyncResponse>(res);
  if (!json.ok || !json.data) {
    throw new Error(json.error || 'Gagal menyinkronkan ulang data dari Google Sheets.');
  }
  return json.data;
}

export async function connectAppsScript(
  url: string,
  secret = ''
): Promise<{ connection: ConnectionStatus; publicInfo: PublicInfo }> {
  if (await ensureStandaloneDetected()) {
    return getStandalone().connectAppsScript(url, secret, memoryToken);
  }

  const res = await fetch('/api/connection/apps-script', {
    method: 'POST',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ url, secret }),
  });
  const json = await parseJsonSafe<{ connection: ConnectionStatus; publicInfo: PublicInfo }>(res);
  if (!json.ok || !json.data) throw new Error(json.error || 'Gagal menghubungkan ke Apps Script.');
  return json.data;
}

export async function disconnectDatabase(): Promise<ConnectionStatus> {
  if (await ensureStandaloneDetected()) {
    return getStandalone().disconnectDatabase(memoryToken);
  }

  const res = await fetch('/api/connection/disconnect', {
    method: 'POST',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
  });
  const json = await parseJsonSafe<ConnectionStatus>(res);
  if (!json.ok || !json.data) throw new Error(json.error || 'Gagal memutus koneksi database.');
  return json.data;
}
