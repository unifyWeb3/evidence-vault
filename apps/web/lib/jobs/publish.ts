import { promises as fs } from "node:fs";
import path from "node:path";
import { buildEvidencePacket, serializeEvidence } from "../canonical";
import { keccak256 } from "../hash";
import {
  createJob,
  getDraft,
  getJob,
  insertItem,
  updateDraft,
  updateJob,
  type DraftRow,
  type DraftStatus,
} from "../db";
import { fetchBlobWithRetry } from "../walrus";
import { getBlobMetadata } from "../sui";
import { MorseError, reconcileEntry, uploadPreimage } from "../morse";
import { broadcastPublishItem, waitForPublishReceipt } from "../arc";
import { flushState } from "../persistence";
import type { StoredDraftInput } from "../types";

export class JobFailure extends Error {
  code: DraftStatus;
  detail: string;
  constructor(code: DraftStatus, message: string, detail?: string) {
    super(message);
    this.name = "JobFailure";
    this.code = code;
    this.detail = detail ?? message;
  }
}

/**
 * The exact on-chain arguments for a prepared item. The server can broadcast
 * them with the custodial publisher key, or hand them to a browser so the
 * publisher's own wallet signs `publishItem`.
 */
export type PreparedCommit = {
  draftId: string;
  evidenceHash: `0x${string}`;
  thesisHash: `0x${string}`;
  morseEntryId: string;
  walrusBlobId: string;
  price6: string;
  title: string;
};

const running = new Set<string>();

export type PublishTestHook = {
  simulateMorseFailure?: boolean;
  simulateTamperReadback?: boolean;
};

const hooks = new Map<string, PublishTestHook>();

export function setPublishTestHook(draftId: string, hook: PublishTestHook): void {
  hooks.set(draftId, hook);
}

function takeHook(draftId: string): PublishTestHook {
  const hook = hooks.get(draftId) ?? {};
  hooks.delete(draftId);
  return hook;
}

export function isPublishRunning(draftId: string): boolean {
  return running.has(draftId);
}

export function startPublishJob(draftId: string): void {
  if (running.has(draftId)) return;
  running.add(draftId);
  void runPublishJob(draftId)
    .catch((error) => {
      console.error(`[publish ${draftId}] unhandled failure`, error);
    })
    .finally(() => {
      running.delete(draftId);
    });
}

async function persistPreimage(draftId: string, bytes: Uint8Array): Promise<void> {
  const dataDir = process.env.DATA_DIR ?? path.join(process.cwd(), "data");
  const dir = path.join(dataDir, "preimages");
  await fs.mkdir(dir, { recursive: true });
  const file = path.join(dir, `${draftId}.bin`);
  await fs.writeFile(file, bytes, { mode: 0o600 });
}

function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  return Buffer.from(a).equals(Buffer.from(b));
}

function fail(draftId: string, draft: DraftRow, failure: JobFailure, step: string): void {
  updateDraft(draftId, {
    status: failure.code,
    error_code: failure.code,
    error_detail: failure.detail.slice(0, 2000),
  });
  updateJob(draftId, failure.code, step, { code: failure.code, detail: failure.detail.slice(0, 2000) });
  console.error(`[publish ${draftId}] ${step}: ${failure.code} ${failure.detail}`);
}

/**
 * Steps 1 to 3 of the pipeline: serialize the preimage exactly once, upload
 * those bytes through Morse to Walrus, and read them back.
 *
 * Nothing is committed on Arc in this phase, so the caller can either broadcast
 * with the custodial key or hand the resulting `PreparedCommit` to a wallet.
 */
async function prepareEvidenceOrThrow(draftId: string, hook: PublishTestHook): Promise<PreparedCommit> {
  let draft = getDraft(draftId);
  if (!draft) throw new JobFailure("link_failed", `Draft not found: ${draftId}`);

  // 1. Serialize exactly once and persist the preimage.
  if (!draft.evidence_bytes || !draft.evidence_hash) {
    updateDraft(draftId, { status: "serializing", error_code: null, error_detail: null });
    const stored = JSON.parse(draft.evidence_input) as StoredDraftInput;
    const packet = buildEvidencePacket({
      draftId,
      createdAt: new Date().toISOString(),
      authorAddress: draft.author_address as `0x${string}`,
      input: { ...stored, thesisBody: "" },
    });
    const { bytes, hash } = serializeEvidence(packet);
    await persistPreimage(draftId, bytes);
    updateDraft(draftId, {
      status: "serialized",
      evidence_bytes: bytes,
      evidence_hash: hash,
      serialization_version: "canon-json-1",
      error_code: null,
      error_detail: null,
    });
    draft = getDraft(draftId)!;
    console.log(`[publish ${draftId}] serialized ${bytes.length} bytes ${hash}`);
  }

  // 2. Upload the persisted bytes to Morse/Walrus.
  if (!draft.morse_blob_id) {
    updateDraft(draftId, { status: "uploading", error_code: null, error_detail: null });
    try {
      if (hook.simulateMorseFailure) {
        throw new JobFailure(
          "upload_failed",
          "Simulated Morse upload failure",
          "Test hook: upload refused before any Arc transaction",
        );
      }
      const result = await uploadPreimage({ entryName: draftId, bytes: draft.evidence_bytes! });
      if (!/^[A-Za-z0-9_-]{43}$/.test(result.blobId)) {
        throw new JobFailure("upload_failed", "Morse returned an invalid blob ID", result.blobId);
      }
      updateDraft(draftId, {
        status: "uploaded",
        morse_entry_id: result.entryId,
        morse_revision_id: result.revisionId,
        morse_blob_id: result.blobId,
        morse_blob_object_id: result.blobObjectId,
        morse_sui_digest: result.suiDigest,
        error_code: null,
        error_detail: null,
      });
      draft = getDraft(draftId)!;
      console.log(`[publish ${draftId}] morse entry ${result.entryId} blob ${result.blobId}`);
    } catch (error) {
      if (error instanceof JobFailure) throw error;
      // Response may have been lost after the Sui transaction landed. Reconcile
      // by entry name before declaring failure; never call Arc in this branch.
      let reconciled = false;
      try {
        const rec = await reconcileEntry(draftId);
        if (rec.found && rec.blobObjectId) {
          const metadata = await getBlobMetadata(rec.blobObjectId);
          if (metadata?.blobId) {
            updateDraft(draftId, {
              status: "uploaded",
              morse_entry_id: rec.entryId ?? null,
              morse_revision_id: rec.revisionId ?? null,
              morse_blob_id: metadata.blobId,
              morse_blob_object_id: rec.blobObjectId,
              morse_sui_digest: null,
              error_code: null,
              error_detail: "Reconciled after a lost Morse response",
            });
            draft = getDraft(draftId)!;
            reconciled = true;
          }
        }
      } catch {
        // Fall through to upload_failed.
      }
      if (reconciled) {
        console.log(`[publish ${draftId}] reconciled lost Morse response to blob ${draft.morse_blob_id}`);
      } else {
        const detail =
          error instanceof MorseError
            ? `${error.message}\n${error.stderr.slice(-1500)}`
            : error instanceof Error
              ? error.message
              : String(error);
        throw new JobFailure("upload_failed", "Morse upload failed", detail);
      }
    }
  }

  // 3. Read back the blob and compare bytes and keccak before any Arc call.
  draft = getDraft(draftId)!;
  if (!draft.morse_blob_id || !draft.evidence_bytes || !draft.evidence_hash) {
    throw new JobFailure("upload_failed", "Missing preimage or blob ID before readback");
  }

  updateDraft(draftId, { status: "readback_pending", error_code: null, error_detail: null });
  try {
    const fetched = await fetchBlobWithRetry(draft.morse_blob_id, { attempts: 5, timeoutMs: 15_000 });
    if (!fetched.bytes) {
      throw new JobFailure(
        "readback_pending",
        "Aggregator did not return the blob",
        fetched.error ?? "No bytes returned",
      );
    }
    let fetchedBytes = fetched.bytes;
    if (hook.simulateTamperReadback) {
      fetchedBytes = new Uint8Array(fetchedBytes);
      fetchedBytes[0] = fetchedBytes[0] ^ 0xff;
    }
    const fetchedHash = keccak256(fetchedBytes);
    const matchesBytes = bytesEqual(fetchedBytes, draft.evidence_bytes);
    const matchesHash = fetchedHash === draft.evidence_hash && !hook.simulateTamperReadback;
    updateDraft(draftId, {
      readback_checked_at: fetched.fetchedAt,
      readback_bytes: fetchedBytes.length,
      readback_hash: fetchedHash,
      readback_http_status: fetched.httpStatus,
    });
    if (!matchesBytes || !matchesHash) {
      throw new JobFailure(
        "readback_mismatch",
        "Walrus bytes do not match the serialized preimage",
        `stored=${draft.evidence_hash} fetched=${fetchedHash} bytesEqual=${matchesBytes}`,
      );
    }
    updateDraft(draftId, { status: "verified", error_code: null, error_detail: null });
    console.log(`[publish ${draftId}] readback verified ${fetchedBytes.length} bytes ${fetchedHash}`);
  } catch (error) {
    if (error instanceof JobFailure) throw error;
    throw new JobFailure(
      "readback_pending",
      "Readback failed",
      error instanceof Error ? error.message : String(error),
    );
  }

  draft = getDraft(draftId)!;
  return {
    draftId,
    evidenceHash: draft.evidence_hash as `0x${string}`,
    thesisHash: draft.thesis_hash as `0x${string}`,
    morseEntryId: draft.morse_entry_id!,
    walrusBlobId: draft.morse_blob_id!,
    price6: draft.unlock_price6,
    title: draft.title,
  };
}

/**
 * Prepare the evidence without touching Arc. On failure the draft is marked
 * with the failure code and the error is rethrown to the caller.
 */
export async function prepareEvidence(
  draftId: string,
  hook: PublishTestHook = {},
): Promise<PreparedCommit> {
  const job = getJob(draftId);
  if (!job) createJob(draftId, "queued", "serialize");
  else updateJob(draftId, "running", "serialize");
  try {
    const commit = await prepareEvidenceOrThrow(draftId, hook);
    updateDraft(draftId, { status: "awaiting_signature", error_code: null, error_detail: null });
    updateJob(draftId, "prepared", "awaiting_signature");
    await flushState();
    return commit;
  } catch (error) {
    const draft = getDraft(draftId);
    const failure =
      error instanceof JobFailure
        ? error
        : new JobFailure(
            "upload_failed",
            "Evidence preparation failed",
            error instanceof Error ? error.message : String(error),
          );
    if (draft) fail(draftId, draft, failure, "prepare");
    throw failure;
  }
}

/**
 * Confirm a broadcast `publishItem` transaction and link the item id to the
 * draft. The transaction is never rebroadcast from here: the hash is the
 * single source of truth.
 */
export async function linkPublishedItem(
  draftId: string,
  txHash: `0x${string}`,
  expectedCreator?: string,
): Promise<number> {
  const draft = getDraft(draftId);
  if (!draft) throw new JobFailure("link_failed", `Draft not found: ${draftId}`);
  if (draft.status === "published" && draft.item_id) return draft.item_id;

  updateJob(draftId, "running", "confirm");
  try {
    const result = await waitForPublishReceipt(txHash);
    if (result.evidenceHash.toLowerCase() !== draft.evidence_hash!.toLowerCase()) {
      throw new JobFailure(
        "link_failed",
        "Arc event evidenceHash does not match the persisted preimage hash",
        `event=${result.evidenceHash} local=${draft.evidence_hash}`,
      );
    }
    if (result.thesisHash.toLowerCase() !== draft.thesis_hash.toLowerCase()) {
      throw new JobFailure(
        "link_failed",
        "Arc event thesisHash does not match the persisted thesis hash",
        `event=${result.thesisHash} local=${draft.thesis_hash}`,
      );
    }
    if (expectedCreator && result.creator.toLowerCase() !== expectedCreator.toLowerCase()) {
      throw new JobFailure(
        "link_failed",
        "The Arc transaction was signed by a different address than the connected wallet",
        `event=${result.creator} expected=${expectedCreator}`,
      );
    }
    let publishedAt = Math.floor(Date.now() / 1000);
    try {
      const block = await arcBlockTimestamp(result.blockNumber);
      if (block > 0) publishedAt = block;
    } catch {
      // Keep the wall-clock fallback.
    }
    insertItem({
      itemId: result.itemId,
      draftId,
      creatorAddress: result.creator,
      title: draft.title,
      evidenceHash: draft.evidence_hash!,
      thesisHash: draft.thesis_hash,
      morseEntryId: draft.morse_entry_id!,
      walrusBlobId: draft.morse_blob_id!,
      unlockPrice6: draft.unlock_price6,
      publishedAt,
      arcBlock: result.blockNumber,
    });
    updateDraft(draftId, {
      status: "published",
      item_id: result.itemId,
      arc_tx_hash: txHash,
      arc_block: result.blockNumber,
      error_code: null,
      error_detail: null,
    });
    updateJob(draftId, "published", "done");
    await flushState();
    console.log(`[publish ${draftId}] published item ${result.itemId} block ${result.blockNumber}`);
    return result.itemId;
  } catch (error) {
    if (error instanceof JobFailure) {
      fail(draftId, draft, error, "confirm");
      throw error;
    }
    // The transaction exists; never rebroadcast. Poll the persisted hash.
    updateDraft(draftId, {
      status: "arc_unknown",
      error_code: "ARC_UNKNOWN",
      error_detail: error instanceof Error ? error.message : String(error),
    });
    updateJob(draftId, "arc_unknown", "confirm", {
      code: "ARC_UNKNOWN",
      detail: error instanceof Error ? error.message : String(error),
    });
    console.error(`[publish ${draftId}] arc receipt unknown for ${txHash}`, error);
    throw new JobFailure(
      "arc_unknown",
      "The Arc receipt could not be confirmed",
      error instanceof Error ? error.message : String(error),
    );
  }
}

export async function runPublishJob(draftId: string): Promise<void> {
  const draft = getDraft(draftId);
  if (!draft) throw new Error(`Draft not found: ${draftId}`);
  const hook = takeHook(draftId);
  const job = getJob(draftId);
  if (job?.status === "published" || draft.status === "published") return;

  updateJob(draftId, "running", "serialize");

  // Steps 1 to 3: serialize, upload, read back.
  let commit: PreparedCommit;
  try {
    commit = await prepareEvidenceOrThrow(draftId, hook);
  } catch (error) {
    const current = getDraft(draftId);
    const failure =
      error instanceof JobFailure
        ? error
        : new JobFailure(
            "upload_failed",
            "Evidence preparation failed",
            error instanceof Error ? error.message : String(error),
          );
    if (current) fail(draftId, current, failure, "prepare");
    return;
  }

  // 4. Broadcast the Arc commitment, persisting the hash immediately.
  let current = getDraft(draftId)!;
  updateJob(draftId, "running", "arc");
  if (!current.arc_tx_hash) {
    updateDraft(draftId, { status: "broadcasting", error_code: null, error_detail: null });
    try {
      const txHash = await broadcastPublishItem({
        evidenceHash: commit.evidenceHash,
        thesisHash: commit.thesisHash,
        morseEntryId: commit.morseEntryId,
        walrusBlobId: commit.walrusBlobId,
        price6: BigInt(commit.price6),
        title: commit.title,
      });
      updateDraft(draftId, {
        status: "broadcast",
        arc_tx_hash: txHash,
        error_code: null,
        error_detail: null,
      });
      // Persist the tx hash before doing anything else: a retry must never
      // broadcast a second publishItem transaction.
      await flushState();
      console.log(`[publish ${draftId}] arc broadcast ${txHash}`);
    } catch (error) {
      fail(
        draftId,
        current,
        new JobFailure(
          "arc_broadcast_failed",
          "Arc publishItem was not broadcast",
          error instanceof Error ? error.message : String(error),
        ),
        "arc",
      );
      return;
    }
  }

  // 5. Confirm the receipt and link the item ID.
  current = getDraft(draftId)!;
  try {
    await linkPublishedItem(draftId, current.arc_tx_hash as `0x${string}`);
  } catch {
    // linkPublishedItem already recorded the failure state.
  }
}

async function arcBlockTimestamp(blockNumber: number): Promise<number> {
  const { arcPublicClient } = await import("../arc");
  const block = await arcPublicClient().getBlock({ blockNumber: BigInt(blockNumber) });
  return Number(block.timestamp);
}
