import fs from "fs";
import os from "os";
import path from "path";

const SIDECAR_SUFFIXES = ["", "-wal", "-shm", "-journal"];

function removeRunTempFiles(runPrefix: string): void {
  const tmpDir = os.tmpdir();
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(tmpDir, { withFileTypes: true });
  } catch {
    return;
  }

  for (const entry of entries) {
    if (!entry.isFile()) continue;
    if (!entry.name.startsWith(runPrefix)) continue;
    if (!SIDECAR_SUFFIXES.some((s) => entry.name.endsWith(`.sqlite${s}`))) continue;

    try {
      fs.unlinkSync(path.join(tmpDir, entry.name));
    } catch {
      // Best-effort cleanup; ignore if locked by another process
    }
  }
}

/**
 * Vitest globalSetup: tags each test run with a unique run ID and sweeps any
 * temporary `waypoint-vitest-<runId>-*.sqlite*` files after all worker processes
 * have completely exited (guaranteeing OS file locks are released on Windows).
 */
export default function vitestGlobalSetup(): () => void {
  const runId = `${process.pid}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  process.env.WAYPOINT_VITEST_RUN_ID = runId;
  const runPrefix = `waypoint-vitest-${runId}-`;

  return () => {
    removeRunTempFiles(runPrefix);
  };
}
