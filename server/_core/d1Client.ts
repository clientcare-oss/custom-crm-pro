import "dotenv/config";
import fs from 'fs';
import path from 'path';
import { createClient } from '@libsql/client';

let cachedToken: string | null = null;
let localClient: any = null;
let localTaskSchemaVerified = false;

async function ensureLocalTaskColumns(client: any): Promise<void> {
  if (localTaskSchemaVerified) return;
  localTaskSchemaVerified = true;
  const statements: Array<{ table: string; column: string; ddl: string }> = [
    { table: 'internalTasks', column: 'assignmentSource', ddl: "ALTER TABLE internalTasks ADD COLUMN assignmentSource TEXT DEFAULT 'manager'" },
    { table: 'internalTasks', column: 'assignedByUserId', ddl: 'ALTER TABLE internalTasks ADD COLUMN assignedByUserId INTEGER' },
    { table: 'internalTasks', column: 'assignedByName', ddl: 'ALTER TABLE internalTasks ADD COLUMN assignedByName TEXT' },
    { table: 'projectTasks', column: 'assignmentSource', ddl: "ALTER TABLE projectTasks ADD COLUMN assignmentSource TEXT DEFAULT 'manager'" },
    { table: 'projectTasks', column: 'assignedByUserId', ddl: 'ALTER TABLE projectTasks ADD COLUMN assignedByUserId INTEGER' },
    { table: 'projectTasks', column: 'assignedByName', ddl: 'ALTER TABLE projectTasks ADD COLUMN assignedByName TEXT' },
    { table: 'appointments', column: 'proposedMeetingId', ddl: 'ALTER TABLE appointments ADD COLUMN proposedMeetingId INTEGER' },
    { table: 'appointments', column: 'candidateSlotId', ddl: 'ALTER TABLE appointments ADD COLUMN candidateSlotId INTEGER' },
    { table: 'appointments', column: 'confirmedBy', ddl: 'ALTER TABLE appointments ADD COLUMN confirmedBy TEXT' },
    { table: 'appointments', column: 'confirmedAt', ddl: 'ALTER TABLE appointments ADD COLUMN confirmedAt TEXT' },
  ];
  for (const tbl of ['internalTasks', 'projectTasks', 'appointments']) {
    try {
      const info = await client.execute({ sql: `PRAGMA table_info(${tbl})`, args: [] });
      const existing = new Set((info.rows || []).map((r: any) => String(r.name ?? r[1] ?? '')));
      if (existing.size === 0) continue;
      for (const s of statements.filter((x) => x.table === tbl)) {
        if (!existing.has(s.column)) {
          await client.execute({ sql: s.ddl, args: [] }).catch(() => {});
        }
      }
    } catch {
      // Ignore if table does not exist yet in a fresh test DB
    }
  }
}

export function getLocalDbClient() {
  if (!localClient) {
    const dbPath = path.resolve(process.cwd(), 'local.sqlite');
    localClient = createClient({ url: `file:${dbPath}` });
  }
  return localClient;
}

export function getCloudflareToken(): string | null {
  const tokenFromEnv = process.env.CLOUDFLARE_API_TOKEN;
  if (tokenFromEnv && tokenFromEnv.trim()) {
    return tokenFromEnv.trim();
  }

  if (cachedToken) {
    return cachedToken;
  }

  const homeDir = process.env.HOME || process.env.USERPROFILE || '';
  const appDataDir = process.env.APPDATA || process.env.LOCALAPPDATA || '';

  const candidatePaths = [
    // macOS default location
    path.join(homeDir, 'Library/Preferences/.wrangler/config/default.toml'),
    // Windows default locations
    path.join(appDataDir, '.wrangler/config/default.toml'),
    path.join(homeDir, '.wrangler/config/default.toml'),
    // Linux / Unix standard locations
    path.join(homeDir, '.config/.wrangler/config/default.toml'),
  ].filter(Boolean);

  for (const wranglerConfigPath of candidatePaths) {
    try {
      if (fs.existsSync(wranglerConfigPath)) {
        const content = fs.readFileSync(wranglerConfigPath, 'utf8');
        const match = content.match(/oauth_token\s*=\s*"([^"]+)"/);
        if (match) {
          cachedToken = match[1];
          return cachedToken;
        }
      }
    } catch (err) {
      // Ignore reading errors on individual path
    }
  }

  return null;
}

export const PROD_D1_DATABASE_ID = 'f90072b5-4842-4423-a221-ab62a01a25a6';
export const DEV_D1_DATABASE_ID = 'b10b6b6c-8d2b-434a-809a-0e4e1c8c0cea';

export async function queryCloudflareD1(sql: string, params: any[] = []): Promise<any> {
  // Sanitize MySQL-specific constructs for SQLite / D1 compatibility
  let sanitizedSql = sql
    .replace(/\(now\(\)\)/gi, 'CURRENT_TIMESTAMP')
    .replace(/on duplicate key update/gi, 'ON CONFLICT DO UPDATE SET');

  const isWrite = /^\s*(insert|update|delete|replace)/i.test(sanitizedSql);
  const isDdl = /^\s*(create|alter|drop|pragma)/i.test(sanitizedSql);

  // 0. Inside Cloudflare Workers (or tests mounting a D1 binding), ALWAYS execute directly against env.DB
  const cfDb = (globalThis as any).__CF_ENV_DB__;
  if (cfDb) {
    const normalizedParams = params.map((p) => {
      if (p === undefined) return null;
      if (p instanceof Date) {
        return Number.isNaN(p.getTime())
          ? null
          : p.toISOString().replace("T", " ").replace("Z", "");
      }
      return p;
    });
    const stmt =
      normalizedParams.length > 0
        ? cfDb.prepare(sanitizedSql).bind(...normalizedParams)
        : cfDb.prepare(sanitizedSql);
    if (isWrite || isDdl) {
      const res = await stmt.run();
      const rows: any = [];
      if (res?.meta?.last_row_id !== undefined && res?.meta?.last_row_id !== null) {
        rows.insertId = Number(res.meta.last_row_id);
        rows.lastInsertRowid = Number(res.meta.last_row_id);
      }
      return rows;
    }
    const res = await stmt.all();
    return Array.isArray(res?.results) ? res.results : [];
  }
  const isProduction = process.env.NODE_ENV === 'production';
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID || 'fa65a33e99b08d8202d3afa0b305a1c4';
  
  // Database ID Resolution with strict safety guardrails
  let databaseId = process.env.CLOUDFLARE_DATABASE_ID;

  if (!databaseId) {
    databaseId = PROD_D1_DATABASE_ID;
  }

  const token = getCloudflareToken();

  // Default strictly to local SQLite during local Node.js development and tests unless ALLOW_REMOTE_D1 === 'true'
  const useLocalSqlite =
    process.env.LOCAL_DB_ONLY === 'true' ||
    process.env.ALLOW_REMOTE_D1 !== 'true' ||
    !token ||
    process.env.NODE_ENV === 'test' ||
    Boolean(process.env.VITEST);

  if (useLocalSqlite) {
    try {
      const client = getLocalDbClient();
      await ensureLocalTaskColumns(client);
      const res = await client.execute({ sql: sanitizedSql, args: params });
      const rows: any = res.rows ? [...res.rows] : [];
      if (res.lastInsertRowid !== undefined && res.lastInsertRowid !== null) {
        rows.insertId = Number(res.lastInsertRowid);
        rows.lastInsertRowid = Number(res.lastInsertRowid);
      }
      return rows;
    } catch (localErr: any) {
      console.warn(`[Local DB Fallback] Query failed:`, localErr.message);
      return [];
    }
  }

  const url = `https://api.cloudflare.com/client/v4/accounts/${accountId}/d1/database/${databaseId}/query`;
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ sql: sanitizedSql, params }),
    });

    const json = await response.json();
    if (json.success && json.result?.[0]?.results !== undefined) {
      if (isWrite) {
        getLocalDbClient().execute({ sql: sanitizedSql, args: params }).catch(() => {});
      }
      const remoteRows = json.result[0].results;
      if (remoteRows.length > 0 || isWrite) {
        return remoteRows;
      }
      // If remote returned 0 rows for a read query, check local SQLite so existing files and dossiers are never disconnected
      try {
        const localRes = await getLocalDbClient().execute({ sql: sanitizedSql, args: params });
        if (localRes.rows && localRes.rows.length > 0) {
          return localRes.rows;
        }
      } catch {}
      return remoteRows;
    }

    const errorMsg = json.errors?.map((e: any) => e.message).join('; ') || 'D1 returned unsuccessful status';
    console.warn(`[Cloudflare D1 Fallback] ${errorMsg}. Routing query to local SQLite database.`);
    const localRes = await getLocalDbClient().execute({ sql: sanitizedSql, args: params });
    return localRes.rows || [];
  } catch (err: any) {
    console.warn(`[Cloudflare D1 Network Error] ${err.message}. Routing query to local SQLite database.`);
    try {
      const localRes = await getLocalDbClient().execute({ sql: sanitizedSql, args: params });
      return localRes.rows || [];
    } catch (localErr: any) {
      console.error(`[Local DB Fallback Error]`, localErr.message);
      return [];
    }
  }
}

