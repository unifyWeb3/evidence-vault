import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";

export type DraftStatus =
  | "draft"
  | "serializing"
  | "serialized"
  | "uploading"
  | "uploaded"
  | "readback_pending"
  | "verified"
  | "awaiting_signature"
  | "broadcasting"
  | "broadcast"
  | "published"
  | "upload_failed"
  | "upload_unknown"
  | "readback_mismatch"
  | "arc_sign_failed"
  | "arc_broadcast_failed"
  | "arc_unknown"
  | "arc_reverted"
  | "link_failed";

export type DraftRow = {
  id: string;
  author_address: string;
  status: DraftStatus;
  title: string;
  thesis_body: string;
  thesis_hash: string;
  evidence_input: string;
  evidence_bytes: Uint8Array | null;
  evidence_hash: string | null;
  serialization_version: string | null;
  unlock_price6: string;
  morse_entry_id: string | null;
  morse_revision_id: number | null;
  morse_blob_id: string | null;
  morse_blob_object_id: string | null;
  morse_sui_digest: string | null;
  readback_checked_at: string | null;
  readback_bytes: number | null;
  readback_hash: string | null;
  readback_http_status: number | null;
  arc_tx_hash: string | null;
  arc_nonce: number | null;
  arc_block: number | null;
  item_id: number | null;
  error_code: string | null;
  error_detail: string | null;
  created_at: string;
  updated_at: string;
};

export type ItemRow = {
  item_id: number;
  draft_id: string;
  creator_address: string;
  title: string;
  evidence_hash: string;
  thesis_hash: string;
  morse_entry_id: string;
  walrus_blob_id: string;
  unlock_price6: string;
  published_at: number;
  arc_block: number;
  active: number;
};

export type UnlockRow = {
  item_id: number;
  buyer_address: string;
  tx_hash: string;
  price6: string;
  unlocked_at: string;
};

export type JobRow = {
  draft_id: string;
  status: string;
  step: string;
  started_at: string;
  updated_at: string;
  error_code: string | null;
  error_detail: string | null;
};

const SCHEMA = `
PRAGMA journal_mode = WAL;
PRAGMA busy_timeout = 5000;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS drafts (
  id TEXT PRIMARY KEY,
  author_address TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft',
  title TEXT NOT NULL,
  thesis_body TEXT NOT NULL,
  thesis_hash TEXT NOT NULL,
  evidence_input TEXT NOT NULL,
  evidence_bytes BLOB,
  evidence_hash TEXT,
  serialization_version TEXT,
  unlock_price6 TEXT NOT NULL,
  morse_entry_id TEXT,
  morse_revision_id INTEGER,
  morse_blob_id TEXT,
  morse_blob_object_id TEXT,
  morse_sui_digest TEXT,
  readback_checked_at TEXT,
  readback_bytes INTEGER,
  readback_hash TEXT,
  readback_http_status INTEGER,
  arc_tx_hash TEXT,
  arc_nonce INTEGER,
  arc_block INTEGER,
  item_id INTEGER,
  error_code TEXT,
  error_detail TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE UNIQUE INDEX IF NOT EXISTS drafts_evidence_hash_idx
  ON drafts(evidence_hash) WHERE evidence_hash IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS drafts_arc_tx_idx
  ON drafts(arc_tx_hash) WHERE arc_tx_hash IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS drafts_item_idx
  ON drafts(item_id) WHERE item_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS publish_jobs (
  draft_id TEXT PRIMARY KEY REFERENCES drafts(id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  step TEXT NOT NULL,
  started_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  error_code TEXT,
  error_detail TEXT
);

CREATE TABLE IF NOT EXISTS items (
  item_id INTEGER PRIMARY KEY,
  draft_id TEXT NOT NULL REFERENCES drafts(id),
  creator_address TEXT NOT NULL,
  title TEXT NOT NULL,
  evidence_hash TEXT NOT NULL,
  thesis_hash TEXT NOT NULL,
  morse_entry_id TEXT NOT NULL,
  walrus_blob_id TEXT NOT NULL,
  unlock_price6 TEXT NOT NULL,
  published_at INTEGER NOT NULL,
  arc_block INTEGER NOT NULL,
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS unlocks (
  item_id INTEGER NOT NULL,
  buyer_address TEXT NOT NULL,
  tx_hash TEXT NOT NULL UNIQUE,
  price6 TEXT NOT NULL,
  unlocked_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (item_id, buyer_address)
);

CREATE INDEX IF NOT EXISTS unlocks_item_idx ON unlocks(item_id);
CREATE INDEX IF NOT EXISTS items_created_idx ON items(published_at DESC);
`;

type GlobalWithDb = typeof globalThis & { __evidenceVaultDb?: DatabaseSync };

export function dbFilePath(): string {
  const dataDir = process.env.DATA_DIR ?? path.join(process.cwd(), "data");
  fs.mkdirSync(dataDir, { recursive: true });
  return process.env.DATABASE_PATH ?? path.join(dataDir, "evidence-vault.db");
}

export function getDb(): DatabaseSync {
  const globalRef = globalThis as GlobalWithDb;
  if (globalRef.__evidenceVaultDb) return globalRef.__evidenceVaultDb;
  const db = new DatabaseSync(dbFilePath());
  db.exec(SCHEMA);
  globalRef.__evidenceVaultDb = db;
  return db;
}

/**
 * Drop the cached connection so the file on disk can be replaced safely.
 * SQLite keeps its own page cache per connection; overwriting the file under
 * an open handle leaves that handle serving the old database.
 */
export function closeDb(): void {
  const globalRef = globalThis as GlobalWithDb;
  if (!globalRef.__evidenceVaultDb) return;
  try {
    globalRef.__evidenceVaultDb.close();
  } catch {
    // Already closed or failed mid-query; the file is replaced next anyway.
  }
  delete globalRef.__evidenceVaultDb;
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function insertDraft(row: {
  id: string;
  authorAddress: string;
  title: string;
  thesisBodyEncrypted: string;
  thesisHash: string;
  evidenceInput: string;
  unlockPrice6: string;
}): void {
  getDb()
    .prepare(
      `INSERT INTO drafts
        (id, author_address, status, title, thesis_body, thesis_hash, evidence_input, unlock_price6)
       VALUES (?, ?, 'draft', ?, ?, ?, ?, ?)`,
    )
    .run(
      row.id,
      row.authorAddress,
      row.title,
      row.thesisBodyEncrypted,
      row.thesisHash,
      row.evidenceInput,
      row.unlockPrice6,
    );
}

export function getDraft(id: string): DraftRow | undefined {
  return getDb().prepare("SELECT * FROM drafts WHERE id = ?").get(id) as DraftRow | undefined;
}

export function getDraftByItemId(itemId: number): DraftRow | undefined {
  return getDb().prepare("SELECT * FROM drafts WHERE item_id = ?").get(itemId) as DraftRow | undefined;
}

/**
 * The stored collector input for a draft. It is the same JSON that was
 * serialized into the hashed preimage, so fields read from it (for example the
 * category) are covered by the on-chain commitment.
 */
export function getDraftInputJson(draftId: string): string | null {
  const row = getDb()
    .prepare("SELECT evidence_input FROM drafts WHERE id = ?")
    .get(draftId) as { evidence_input: string } | undefined;
  return row?.evidence_input ?? null;
}

export function listDrafts(limit = 50): DraftRow[] {
  return getDb()
    .prepare("SELECT * FROM drafts ORDER BY created_at DESC LIMIT ?")
    .all(limit) as DraftRow[];
}

export function updateDraftContent(
  id: string,
  row: {
    title: string;
    thesisBodyEncrypted: string;
    thesisHash: string;
    evidenceInput: string;
    unlockPrice6: string;
  },
): void {
  getDb()
    .prepare(
      `UPDATE drafts SET
         title = ?, thesis_body = ?, thesis_hash = ?, evidence_input = ?, unlock_price6 = ?, updated_at = ?
       WHERE id = ?`,
    )
    .run(
      row.title,
      row.thesisBodyEncrypted,
      row.thesisHash,
      row.evidenceInput,
      row.unlockPrice6,
      nowIso(),
      id,
    );
}

export function updateDraft(
  id: string,
  fields: Partial<
    Pick<
      DraftRow,
      | "status"
      | "title"
      | "evidence_input"
      | "evidence_bytes"
      | "evidence_hash"
      | "serialization_version"
      | "unlock_price6"
      | "morse_entry_id"
      | "morse_revision_id"
      | "morse_blob_id"
      | "morse_blob_object_id"
      | "morse_sui_digest"
      | "readback_checked_at"
      | "readback_bytes"
      | "readback_hash"
      | "readback_http_status"
      | "arc_tx_hash"
      | "arc_nonce"
      | "arc_block"
      | "item_id"
      | "error_code"
      | "error_detail"
    >
  >,
): void {
  const keys = Object.keys(fields) as Array<keyof typeof fields>;
  if (keys.length === 0) return;
  const assignments = keys.map((key) => `${key} = ?`).join(", ");
  const values = keys.map((key) => fields[key] as string | number | Uint8Array | null);
  getDb()
    .prepare(`UPDATE drafts SET ${assignments}, updated_at = ? WHERE id = ?`)
    .run(...values, nowIso(), id);
}

export function insertItem(row: {
  itemId: number;
  draftId: string;
  creatorAddress: string;
  title: string;
  evidenceHash: string;
  thesisHash: string;
  morseEntryId: string;
  walrusBlobId: string;
  unlockPrice6: string;
  publishedAt: number;
  arcBlock: number;
}): void {
  getDb()
    .prepare(
      `INSERT INTO items
        (item_id, draft_id, creator_address, title, evidence_hash, thesis_hash,
         morse_entry_id, walrus_blob_id, unlock_price6, published_at, arc_block)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(item_id) DO UPDATE SET
         draft_id = excluded.draft_id,
         creator_address = excluded.creator_address,
         title = excluded.title,
         evidence_hash = excluded.evidence_hash,
         thesis_hash = excluded.thesis_hash,
         morse_entry_id = excluded.morse_entry_id,
         walrus_blob_id = excluded.walrus_blob_id,
         unlock_price6 = excluded.unlock_price6,
         published_at = excluded.published_at,
         arc_block = excluded.arc_block`,
    )
    .run(
      row.itemId,
      row.draftId,
      row.creatorAddress,
      row.title,
      row.evidenceHash,
      row.thesisHash,
      row.morseEntryId,
      row.walrusBlobId,
      row.unlockPrice6,
      row.publishedAt,
      row.arcBlock,
    );
}

export function getItem(itemId: number): ItemRow | undefined {
  return getDb().prepare("SELECT * FROM items WHERE item_id = ?").get(itemId) as ItemRow | undefined;
}

export function listItems(): ItemRow[] {
  return getDb().prepare("SELECT * FROM items ORDER BY published_at DESC, item_id DESC").all() as ItemRow[];
}

export function setItemActive(itemId: number, active: boolean): void {
  getDb().prepare("UPDATE items SET active = ? WHERE item_id = ?").run(active ? 1 : 0, itemId);
}

export function upsertUnlock(row: {
  itemId: number;
  buyerAddress: string;
  txHash: string;
  price6: string;
}): void {
  getDb()
    .prepare(
      `INSERT INTO unlocks (item_id, buyer_address, tx_hash, price6, unlocked_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(item_id, buyer_address) DO UPDATE SET
         tx_hash = excluded.tx_hash,
         price6 = excluded.price6,
         unlocked_at = excluded.unlocked_at`,
    )
    .run(row.itemId, row.buyerAddress, row.txHash, row.price6, nowIso());
}

export function getUnlock(itemId: number, buyerAddress: string): UnlockRow | undefined {
  return getDb()
    .prepare("SELECT * FROM unlocks WHERE item_id = ? AND buyer_address = ?")
    .get(itemId, buyerAddress) as UnlockRow | undefined;
}

export function countUnlocks(itemId: number): number {
  const row = getDb()
    .prepare("SELECT COUNT(*) AS n FROM unlocks WHERE item_id = ?")
    .get(itemId) as { n: number };
  return Number(row.n);
}

export function createJob(draftId: string, status = "queued", step = "serialize"): void {
  getDb()
    .prepare(
      `INSERT INTO publish_jobs (draft_id, status, step)
       VALUES (?, ?, ?)
       ON CONFLICT(draft_id) DO UPDATE SET
         status = excluded.status,
         step = excluded.step,
         updated_at = ?`,
    )
    .run(draftId, status, step, nowIso());
}

export function getJob(draftId: string): JobRow | undefined {
  return getDb().prepare("SELECT * FROM publish_jobs WHERE draft_id = ?").get(draftId) as JobRow | undefined;
}

export function updateJob(
  draftId: string,
  status: string,
  step: string,
  error?: { code?: string; detail?: string },
): void {
  getDb()
    .prepare(
      `UPDATE publish_jobs
       SET status = ?, step = ?, error_code = ?, error_detail = ?, updated_at = ?
       WHERE draft_id = ?`,
    )
    .run(status, step, error?.code ?? null, error?.detail ?? null, nowIso(), draftId);
}

export function isRetryableStatus(status: DraftStatus): boolean {
  return (
    status === "upload_failed" ||
    status === "upload_unknown" ||
    status === "readback_pending" ||
    status === "arc_sign_failed" ||
    status === "arc_broadcast_failed"
  );
}
