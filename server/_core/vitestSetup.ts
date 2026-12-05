import fs from "fs";
import os from "os";
import path from "path";
import { afterAll, vi } from "vitest";

const SQLITE_SUFFIXES = ["", "-wal", "-shm", "-journal"] as const;

const workspaceSqlitePath = path.resolve(process.cwd(), "local.sqlite");
const runTag = process.env.WAYPOINT_VITEST_RUN_ID
  ? `${process.env.WAYPOINT_VITEST_RUN_ID}-`
  : "";
const isolatedSqlitePath = path.join(
  os.tmpdir(),
  `waypoint-vitest-${runTag}${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.sqlite`
);

let isolatedDbMaterialized = false;
const trackedClients = new Set<{ close?: () => void }>();

function ensureIsolatedSqliteCopy(): void {
  if (isolatedDbMaterialized) return;
  isolatedDbMaterialized = true;
  try {
    if (fs.existsSync(workspaceSqlitePath)) {
      fs.copyFileSync(workspaceSqlitePath, isolatedSqlitePath);
    }
  } catch {
    // Ignore if copy fails; libsql will initialize a fresh isolated file at isolatedSqlitePath
  }
}

function closeTrackedClients(): void {
  trackedClients.forEach((client) => {
    try {
      client.close?.();
    } catch {
      // Ignore already-closed client errors
    }
  });
  trackedClients.clear();
}

function unlinkIsolatedFilesSync(): boolean {
  if (!isolatedDbMaterialized) return true;
  let allRemoved = true;
  for (const suffix of SQLITE_SUFFIXES) {
    const target = `${isolatedSqlitePath}${suffix}`;
    try {
      if (fs.existsSync(target)) {
        fs.unlinkSync(target);
      }
    } catch {
      allRemoved = false;
    }
  }
  return allRemoved;
}

async function cleanupIsolatedDb(): Promise<void> {
  closeTrackedClients();
  if (!isolatedDbMaterialized) return;

  // Retry briefly on Windows where native SQLite handles can take a few ms to release after close()
  for (let attempt = 0; attempt < 6; attempt++) {
    if (unlinkIsolatedFilesSync()) {
      isolatedDbMaterialized = false;
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 40));
  }
}

afterAll(async () => {
  await cleanupIsolatedDb();
});

process.on("exit", () => {
  closeTrackedClients();
  unlinkIsolatedFilesSync();
});

vi.mock("@libsql/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@libsql/client")>();
  return {
    ...actual,
    createClient: (config: Parameters<typeof actual.createClient>[0]) => {
      if (config && typeof config.url === "string" && config.url.includes("local.sqlite")) {
        ensureIsolatedSqliteCopy();
        const client = actual.createClient({
          ...config,
          url: `file:${isolatedSqlitePath}`,
        });
        trackedClients.add(client);
        return client;
      }
      return actual.createClient(config);
    },
  };
});
