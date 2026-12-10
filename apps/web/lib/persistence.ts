import { get as blobGet, head as blobHead, put as blobPut } from "@vercel/blob";
import fs from "node:fs";
import path from "node:path";
import { closeDb, dbFilePath, getDb } from "./db";

/**
 * Serverless persistence.
 *
 * Vercel functions get a fresh /tmp per cold start. The SQLite file is the
 * source of truth, so it is snapshotted to a private Vercel Blob after every
 * mutation that matters and hydrated back before the first query of a new
 * instance. This survives cold starts and redeploys; it is not a multi-writer
 * database, and the app is a single-publisher demo.
 *
 * Warm instances must not keep serving a snapshot from before another
 * instance's write, so every entry point checks the blob's uploadedAt and
 * re-downloads when it is newer than the copy in /tmp.
 */

const SNAPSHOT_PATH = "evidence-vault/state/evidence-vault.db";

function blobToken(): string | undefined {
  return process.env.BLOB_READ_WRITE_TOKEN;
}

export function remoteStateEnabled(): boolean {
  return Boolean(blobToken()) && process.env.EVIDENCE_VAULT_REMOTE_STATE !== "0";
}

let snapshotUploadedAt = 0;
let hydrating: Promise<void> | null = null;

function writeLocal(bytes: Uint8Array): void {
  const file = dbFilePath();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  // Replace the database under a closed handle: SQLite caches pages per
  // connection, so a live connection would keep answering from the old file.
  closeDb();
  for (const suffix of ["-wal", "-shm"]) {
    fs.rmSync(`${file}${suffix}`, { force: true });
  }
  fs.writeFileSync(file, bytes, { mode: 0o600 });
  console.log(`[state] hydrated ${bytes.length} bytes from ${SNAPSHOT_PATH}`);
}

async function downloadSnapshot(): Promise<{ bytes: Uint8Array; uploadedAt: number } | null> {
  const blob = await blobGet(SNAPSHOT_PATH, {
    access: "private",
    token: blobToken(),
    useCache: false,
  });
  if (!blob || blob.statusCode !== 200) return null;
  const bytes = new Uint8Array(await new Response(blob.stream).arrayBuffer());
  const uploadedAt = new Date(blob.blob.uploadedAt).getTime();
  return { bytes, uploadedAt };
}

async function initialHydrate(): Promise<void> {
  const file = dbFilePath();
  let localMtime = 0;
  if (fs.existsSync(file) && fs.statSync(file).size > 0) {
    localMtime = fs.statSync(file).mtimeMs;
  }

  try {
    const info = await blobHead(SNAPSHOT_PATH, { token: blobToken() });
    const uploadedAt = new Date(info.uploadedAt).getTime();
    if (localMtime > 0 && uploadedAt <= localMtime) {
      // The file on disk was written more recently than the snapshot.
      snapshotUploadedAt = uploadedAt;
      return;
    }
    const snapshot = await downloadSnapshot();
    if (!snapshot) {
      if (localMtime === 0) {
        console.log("[state] no snapshot yet; starting from an empty database");
      }
      return;
    }
    writeLocal(snapshot.bytes);
    snapshotUploadedAt = Math.max(snapshot.uploadedAt, fs.statSync(file).mtimeMs);
  } catch (error) {
    // A missing snapshot is normal on the first deploy. Any other failure is
    // logged but must not make the whole application unreachable.
    console.error("[state] hydration failed", error instanceof Error ? error.message : error);
  }
}

function ensureInitialHydration(): Promise<void> {
  if (!remoteStateEnabled()) return Promise.resolve();
  if (!hydrating) hydrating = initialHydrate();
  return hydrating;
}

/** Refresh from the snapshot when another instance has written since. */
export async function ensureHydrated(): Promise<void> {
  if (!remoteStateEnabled()) return;
  await ensureInitialHydration();

  try {
    const info = await blobHead(SNAPSHOT_PATH, { token: blobToken() });
    const uploadedAt = new Date(info.uploadedAt).getTime();
    if (uploadedAt > snapshotUploadedAt) {
      const snapshot = await downloadSnapshot();
      if (snapshot) {
        writeLocal(snapshot.bytes);
        snapshotUploadedAt = Math.max(snapshot.uploadedAt, fs.statSync(dbFilePath()).mtimeMs);
      }
    }
  } catch (error) {
    // Keep the current local copy; reads must still work if the store blips.
    console.error("[state] freshness check failed", error instanceof Error ? error.message : error);
  }
}

/**
 * Force a snapshot download even when the cached timestamp says otherwise.
 * Used as a recovery path when a write is missing from the local copy.
 */
export async function refreshState(): Promise<boolean> {
  if (!remoteStateEnabled()) return false;
  const snapshot = await downloadSnapshot();
  if (!snapshot) return false;
  writeLocal(snapshot.bytes);
  snapshotUploadedAt = Math.max(snapshot.uploadedAt, fs.statSync(dbFilePath()).mtimeMs);
  return true;
}

let queue: Promise<void> = Promise.resolve();

/**
 * Checkpoint WAL and upload the database. Calls are serialized so an older
 * snapshot can never overwrite a newer one from this instance. This never
 * re-downloads: the caller may have just written rows that are not in the
 * remote snapshot yet.
 */
export function flushState(): Promise<void> {
  if (!remoteStateEnabled()) return Promise.resolve();
  queue = queue.then(doFlush, doFlush);
  return queue;
}

async function doFlush(): Promise<void> {
  try {
    await ensureInitialHydration();
    const db = getDb();
    try {
      db.exec("PRAGMA wal_checkpoint(TRUNCATE)");
    } catch {
      // Best effort; the main file still contains all committed pages.
    }
    const file = dbFilePath();
    if (!fs.existsSync(file)) return;
    const bytes = fs.readFileSync(file);
    await blobPut(SNAPSHOT_PATH, bytes, {
      access: "private",
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: "application/vnd.sqlite3",
      token: blobToken(),
    });
    snapshotUploadedAt = Date.now();
    console.log(`[state] persisted ${bytes.length} bytes to ${SNAPSHOT_PATH}`);
  } catch (error) {
    console.error("[state] persistence failed", error instanceof Error ? error.message : error);
  }
}
