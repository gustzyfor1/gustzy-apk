import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import type { ConnectionStatus, SystemCheckItem } from './src/types/suite.ts';
import { parseGoogleSheetsUrl, validateAppsScriptUrl } from './src/utils/businessMath.ts';
import { GAS_DOPOST_SNIPPET, SPREADSHEET_ID, buildGasCodeGuide } from './server/gasTemplate.ts';
import { LocalBusinessDb } from './server/localDb.ts';
import { fetchPublicGoogleSheet } from './server/publicSheets.ts';

dotenv.config();

type StoredConnectionConfig =
  | {
      mode: 'sheets-public';
      spreadsheetId: string;
      spreadsheetTitle: string;
      spreadsheetUrl: string;
      lastSyncedAt: string;
      syncedTabs: string[];
      updatedAt: string;
    }
  | {
      mode?: 'gas';
      appsScriptUrl: string;
      appsScriptSecret?: string;
      updatedAt: string;
    };

const DATA_DIR = path.resolve(process.cwd(), '.data');
const CONNECTION_FILE = path.join(DATA_DIR, 'connection.json');
const PORT = Number(process.env.PORT) || 3000;
const ENV_GAS_URL = (process.env.APPS_SCRIPT_URL || '').trim();
const ENV_GAS_SECRET = (process.env.APPS_SCRIPT_SECRET || '').trim();

const localDb = new LocalBusinessDb(path.join(DATA_DIR, 'gustzy-db.json'));

function nowIsoLocal(): string {
  const d = new Date();
  const z = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())}:${z(d.getSeconds())}`;
}

function readRuntimeConnectionConfig(): StoredConnectionConfig | null {
  if (!fs.existsSync(CONNECTION_FILE)) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(CONNECTION_FILE, 'utf8')) as StoredConnectionConfig;
    if (!parsed || typeof parsed !== 'object') return null;
    if (parsed.mode === 'sheets-public' && parsed.spreadsheetId) return parsed;
    if ('appsScriptUrl' in parsed && parsed.appsScriptUrl) {
      return {
        mode: 'gas',
        appsScriptUrl: parsed.appsScriptUrl,
        appsScriptSecret: parsed.appsScriptSecret,
        updatedAt: parsed.updatedAt || new Date().toISOString(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

function saveRuntimeConnectionConfig(cfg: StoredConnectionConfig | null): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!cfg) {
    if (fs.existsSync(CONNECTION_FILE)) fs.unlinkSync(CONNECTION_FILE);
    return;
  }
  const tmp = `${CONNECTION_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(cfg, null, 2), 'utf8');
  fs.renameSync(tmp, CONNECTION_FILE);
}

function resolvePublicSheetsConfig(): {
  spreadsheetId: string;
  spreadsheetTitle: string;
  spreadsheetUrl: string;
  lastSyncedAt: string;
  syncedTabs: string[];
} | null {
  const saved = readRuntimeConnectionConfig();
  if (saved && saved.mode === 'sheets-public' && saved.spreadsheetId) {
    return {
      spreadsheetId: saved.spreadsheetId,
      spreadsheetTitle: saved.spreadsheetTitle || 'Google Spreadsheet',
      spreadsheetUrl:
        saved.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${saved.spreadsheetId}/edit`,
      lastSyncedAt: saved.lastSyncedAt || saved.updatedAt,
      syncedTabs: Array.isArray(saved.syncedTabs) ? saved.syncedTabs : [],
    };
  }
  return null;
}

function resolveGasEndpoint(): { url: string; secret: string; envManaged: boolean } | null {
  const saved = readRuntimeConnectionConfig();
  if (saved && saved.mode === 'gas' && 'appsScriptUrl' in saved && saved.appsScriptUrl) {
    const check = validateAppsScriptUrl(saved.appsScriptUrl);
    if (check.ok) {
      return {
        url: check.url,
        secret: saved.appsScriptSecret || ENV_GAS_SECRET,
        envManaged: false,
      };
    }
  }
  if (ENV_GAS_URL) {
    const check = validateAppsScriptUrl(ENV_GAS_URL);
    if (check.ok) {
      return { url: check.url, secret: ENV_GAS_SECRET, envManaged: true };
    }
  }
  return null;
}

function getConnectionStatus(): ConnectionStatus {
  const publicSheets = resolvePublicSheetsConfig();
  if (publicSheets) {
    return {
      mode: 'sheets-public',
      appsScriptConfigured: false,
      appsScriptHost: '',
      spreadsheetId: publicSheets.spreadsheetId,
      spreadsheetTitle: publicSheets.spreadsheetTitle,
      spreadsheetUrl: publicSheets.spreadsheetUrl,
      lastSyncedAt: publicSheets.lastSyncedAt,
      syncedTabs: publicSheets.syncedTabs,
      localAdminClaimed: localDb.hasLocalAdmin(),
      envManaged: false,
    };
  }

  const endpoint = resolveGasEndpoint();
  let host = '';
  if (endpoint) {
    try {
      host = new URL(endpoint.url).hostname;
    } catch {
      host = '';
    }
  }
  return {
    mode: endpoint ? 'gas' : 'local',
    appsScriptConfigured: Boolean(endpoint),
    appsScriptHost: host,
    spreadsheetId: SPREADSHEET_ID,
    spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${SPREADSHEET_ID}/edit`,
    localAdminClaimed: localDb.hasLocalAdmin(),
    envManaged: Boolean(endpoint?.envManaged),
  };
}

function extractBearerToken(req: express.Request, bodyToken?: unknown): string | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const t = authHeader.slice(7).trim();
    if (t) return t;
  }
  if (typeof bodyToken === 'string' && bodyToken.trim()) {
    return bodyToken.trim();
  }
  return null;
}

async function callAppsScript(
  endpointUrl: string,
  secret: string,
  action: string,
  token: string | null,
  payload: Record<string, unknown>
): Promise<{ ok: boolean; data?: unknown; error?: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const response = await fetch(endpointUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action,
        token: token || undefined,
        payload,
        secret: secret || undefined,
      }),
      redirect: 'follow',
      signal: controller.signal,
    });
    const text = await response.text();
    if (!response.ok) {
      return {
        ok: false,
        error: `Apps Script merespons HTTP ${response.status}. Pastikan Web App dideploy dengan akses "Anyone".`,
      };
    }
    try {
      const json = JSON.parse(text) as { ok?: boolean; data?: unknown; error?: string };
      if (typeof json.ok !== 'boolean') {
        return {
          ok: false,
          error:
            'Respons Apps Script tidak valid. Pastikan fungsi doPost(e) sudah ditambahkan ke Code.gs dan di-deploy ulang.',
        };
      }
      return { ok: json.ok, data: json.data, error: json.error };
    } catch {
      return {
        ok: false,
        error:
          'Apps Script mengembalikan HTML alih-alih JSON. Tambahkan fungsi doPost(e) di Code.gs lalu Deploy -> Manage deployments -> New version.',
      };
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('aborted')) {
      return { ok: false, error: 'Koneksi ke Google Apps Script timeout (melebihi 20 detik).' };
    }
    return { ok: false, error: `Gagal menghubungi Apps Script: ${msg}` };
  } finally {
    clearTimeout(timer);
  }
}

async function authorizeConnectionChange(
  req: express.Request,
  allowEnvGasInitialSwitch = false
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const status = getConnectionStatus();
  const token = extractBearerToken(req);

  if (status.mode === 'gas') {
    if (allowEnvGasInitialSwitch && status.envManaged && !readRuntimeConnectionConfig() && !localDb.hasLocalAdmin()) {
      return { ok: true };
    }
    if (!token) {
      return { ok: false, status: 401, error: 'Login sebagai Admin terlebih dahulu.' };
    }
    const endpoint = resolveGasEndpoint();
    if (endpoint) {
      const authCheck = await callAppsScript(endpoint.url, endpoint.secret, 'bootstrap', token, {});
      const u = (authCheck.data as { user?: { role?: string } } | undefined)?.user;
      if (!authCheck.ok || u?.role !== 'Admin') {
        return { ok: false, status: 403, error: 'Hanya Admin yang dapat mengubah koneksi database.' };
      }
    }
    return { ok: true };
  }

  if (status.localAdminClaimed) {
    if (!token) {
      return { ok: false, status: 401, error: 'Login sebagai Admin terlebih dahulu.' };
    }
    try {
      const session = localDb.verifySession(token);
      if (session.role !== 'Admin') {
        return { ok: false, status: 403, error: 'Hanya Admin yang dapat mengubah koneksi database.' };
      }
    } catch {
      return { ok: false, status: 401, error: 'Sesi berakhir. Silakan login sebagai Admin kembali.' };
    }
  }

  return { ok: true };
}

async function bootstrapServer() {
  const app = express();
  app.use(express.json({ limit: '3mb' }));

  app.get('/api/connection', (_req, res) => {
    res.json({ ok: true, data: getConnectionStatus() });
  });

  app.get('/api/gas-template', (_req, res) => {
    res.json({
      ok: true,
      data: {
        spreadsheetId: SPREADSHEET_ID,
        doPostSnippet: GAS_DOPOST_SNIPPET,
        guide: buildGasCodeGuide(),
      },
    });
  });

  app.post('/api/local-setup', (req, res) => {
    try {
      const body = (req.body || {}) as {
        username?: string;
        name?: string;
        email?: string;
        password?: string;
      };
      const result = localDb.claimFirstAdmin({
        username: body.username || '',
        name: body.name || '',
        email: body.email || '',
        password: body.password || '',
      });
      res.json({ ok: true, data: result });
    } catch (err) {
      res.status(400).json({
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });

  app.post('/api/connection/sheets/connect-public', async (req, res) => {
    try {
      const authz = await authorizeConnectionChange(req, true);
      if (!authz.ok) {
        res.status(authz.status).json({ ok: false, error: authz.error });
        return;
      }

      const body = (req.body || {}) as { url?: string };
      const parsed = parseGoogleSheetsUrl(String(body.url || ''));
      if (!parsed.ok) {
        res.status(400).json({ ok: false, error: parsed.error });
        return;
      }

      const snapshot = await fetchPublicGoogleSheet(parsed.spreadsheetId);
      const counts = localDb.importPublicSnapshot(snapshot);
      const lastSyncedAt = nowIsoLocal();

      saveRuntimeConnectionConfig({
        mode: 'sheets-public',
        spreadsheetId: snapshot.spreadsheetId,
        spreadsheetTitle: snapshot.title,
        spreadsheetUrl: snapshot.spreadsheetUrl,
        lastSyncedAt,
        syncedTabs: snapshot.syncedTabs,
        updatedAt: new Date().toISOString(),
      });

      res.json({
        ok: true,
        data: {
          connection: getConnectionStatus(),
          publicInfo: localDb.publicInfo(),
          summary: {
            title: snapshot.title,
            syncedTabs: snapshot.syncedTabs,
            missingTabs: snapshot.missingTabs,
            counts,
          },
        },
      });
    } catch (err) {
      res.status(400).json({
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });

  app.post('/api/connection/sheets/sync-public', async (req, res) => {
    try {
      const publicCfg = resolvePublicSheetsConfig();
      if (!publicCfg) {
        res.status(400).json({
          ok: false,
          error: 'Belum ada URL Google Sheets yang terhubung.',
        });
        return;
      }

      if (localDb.hasLocalAdmin()) {
        const token = extractBearerToken(req);
        try {
          localDb.verifySession(token);
        } catch {
          res.status(401).json({ ok: false, error: 'Silakan login terlebih dahulu untuk menyinkronkan ulang.' });
          return;
        }
      }

      const snapshot = await fetchPublicGoogleSheet(publicCfg.spreadsheetId);
      const counts = localDb.importPublicSnapshot(snapshot);
      const lastSyncedAt = nowIsoLocal();

      saveRuntimeConnectionConfig({
        mode: 'sheets-public',
        spreadsheetId: snapshot.spreadsheetId,
        spreadsheetTitle: snapshot.title,
        spreadsheetUrl: snapshot.spreadsheetUrl,
        lastSyncedAt,
        syncedTabs: snapshot.syncedTabs,
        updatedAt: new Date().toISOString(),
      });

      res.json({
        ok: true,
        data: {
          connection: getConnectionStatus(),
          publicInfo: localDb.publicInfo(),
          summary: {
            title: snapshot.title,
            syncedTabs: snapshot.syncedTabs,
            missingTabs: snapshot.missingTabs,
            counts,
          },
        },
      });
    } catch (err) {
      res.status(400).json({
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });

  app.post('/api/connection/apps-script', async (req, res) => {
    try {
      const authz = await authorizeConnectionChange(req, false);
      if (!authz.ok) {
        res.status(authz.status).json({ ok: false, error: authz.error });
        return;
      }

      const body = (req.body || {}) as { url?: string; secret?: string };
      const check = validateAppsScriptUrl(String(body.url || ''));
      if (!check.ok) {
        res.status(400).json({ ok: false, error: check.error });
        return;
      }

      const secret = String(body.secret || '').trim();
      const ping = await callAppsScript(check.url, secret, 'publicInfo', null, {});
      if (!ping.ok) {
        res.status(400).json({ ok: false, error: ping.error || 'Gagal uji koneksi Apps Script.' });
        return;
      }

      saveRuntimeConnectionConfig({
        mode: 'gas',
        appsScriptUrl: check.url,
        appsScriptSecret: secret || undefined,
        updatedAt: new Date().toISOString(),
      });

      res.json({
        ok: true,
        data: {
          connection: getConnectionStatus(),
          publicInfo: ping.data,
        },
      });
    } catch (err) {
      res.status(400).json({
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });

  app.post('/api/connection/disconnect', async (req, res) => {
    try {
      const authz = await authorizeConnectionChange(req, false);
      if (!authz.ok) {
        res.status(authz.status).json({ ok: false, error: authz.error });
        return;
      }
      saveRuntimeConnectionConfig(null);
      res.json({ ok: true, data: getConnectionStatus() });
    } catch (err) {
      res.status(400).json({
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });

  app.post('/api/rpc', async (req, res) => {
    const body = (req.body || {}) as {
      action?: string;
      token?: string;
      payload?: Record<string, unknown>;
    };
    const action = String(body.action || '').trim();
    if (!action) {
      res.status(400).json({ ok: false, error: 'Parameter action wajib diisi.' });
      return;
    }
    const token = extractBearerToken(req, body.token);
    const payload = body.payload && typeof body.payload === 'object' ? body.payload : {};

    const publicSheets = resolvePublicSheetsConfig();
    if (publicSheets) {
      try {
        const data = localDb.handle(action, token, payload);
        if (action === 'system.check' && Array.isArray(data)) {
          const items = (data as SystemCheckItem[]).map((item) =>
            item.name === 'Koneksi Google Apps Script'
              ? {
                  name: 'Sinkronisasi URL Google Sheets',
                  ok: true,
                  detail: `${publicSheets.spreadsheetTitle} (${publicSheets.syncedTabs.length} tab • ${publicSheets.lastSyncedAt})`,
                }
              : item
          );
          res.json({ ok: true, data: items });
          return;
        }
        res.json({ ok: true, data });
      } catch (err) {
        res.json({
          ok: false,
          error: err instanceof Error ? err.message : String(err),
        });
      }
      return;
    }

    const endpoint = resolveGasEndpoint();
    if (endpoint) {
      const gasResult = await callAppsScript(endpoint.url, endpoint.secret, action, token, payload);
      res.json(gasResult);
      return;
    }

    try {
      const data = localDb.handle(action, token, payload);
      res.json({ ok: true, data });
    } catch (err) {
      res.json({
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*all', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    const conn = getConnectionStatus();
    console.log(
      `[GUSTZY OFFICIAL SYSTEM] Server running on http://localhost:${PORT} (mode: ${conn.mode})`
    );
  });
}

bootstrapServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
