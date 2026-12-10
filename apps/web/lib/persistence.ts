import { get as blobGet, put as blobPut } from "@vercel/blob";
import fs from "node:fs";
import path from "node:path";
import { dbFilePath, getDb } from "./db";

/**
 * Serverless persistence.
 *
 * Vercel functions get a fresh /tmp per cold start. The SQLite file is the
 * source of truth, so it is snapshotted to a private Vercel Blob after every
 * mutation that matters and hydrated back before the first query of a new
 * instance. This survives cold starts and redeploys; it is not a multi-writer
 * database, and the app is a single-publisher demo.
 */

const SNAPSHOT_PATH = "evidence-vault/state/evidence-vault.db";

function blobToken(): string | undefined {
  return process.env.BLOB_READ_WRITE_TOKEN;
}

export function remoteStateEnabled(): boolean {
  return Boolean(blobToken()) && process.env.EVIDENCE_VAULT_REMOTE_STATE !== "0";
}

let hydration: Promise<void> | null = null;

export function ensureHydrated(): Promise<void> {
  if (!remoteStateEnabled()) return Promise.resolve();
  if (!hydration) hydration = hydrate();
  return hydration;
}

async function hydrate(): Promise<void> {
  const file = dbFilePath();
  if (fs.existsSync(file) && fs.statSync(file).size > 0) return;

  try {
    const blob = await blobGet(SNAPSHOT_PATH, {
      access: "private",
      token: blobToken(),
      useCache: false,
    });
    if (!blob || blob.statusCode !== 200) {
      console.log("[state] no snapshot yet; starting from an empty database");
      return;
    }
    const bytes = new Uint8Array(await new Response(blob.stream).arrayBuffer());
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, bytes, { mode: 0o600 });
    console.log(`[state] hydrated ${bytes.length} bytes from ${SNAPSHOT_PATH}`);
  } catch (error) {
    // A missing snapshot is normal on the first deploy. Any other failure is
    // logged but must not make the whole application unreachable.
    console.error("[state] hydration failed", error instanceof Error ? error.message : error);
  }
}

let queue: Promise<void> = Promise.resolve();

/**
 * Checkpoint WAL and upload the database. Calls are serialized so an older
 * snapshot can never overwrite a newer one.
 */
export function flushState(): Promise<void> {
  if (!remoteStateEnabled()) return Promise.resolve();
  queue = queue.then(doFlush, doFlush);
  return queue;
}

async function doFlush(): Promise<void> {
  try {
    await ensureHydrated();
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
    console.log(`[state] persisted ${bytes.length} bytes to ${SNAPSHOT_PATH}`);
  } catch (error) {
    console.error("[state] persistence failed", error instanceof Error ? error.message : error);
  }
}
