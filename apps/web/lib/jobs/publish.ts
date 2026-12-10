import { promises as fs } from "node:fs";
import path from "node:path";
import { buildEvidencePacket, serializeEvidence } from "../canonical";
import { keccak256 } from "../hash";
import { getDraft, getJob, insertItem, updateDraft, updateJob, type DraftRow, type DraftStatus } from "../db";
import { serverEnv } from "../env";
import { fetchBlobWithRetry } from "../walrus";
import { getBlobMetadata } from "../sui";
import { MorseError, reconcileEntry, uploadPreimage } from "../morse";
import { broadcastPublishItem, waitForPublishReceipt } from "../arc";
import { flushState } from "../persistence";
import type { StoredDraftInput } from "../types";

class JobFailure extends Error {
  code: DraftStatus;
  detail: string;
  constructor(code: DraftStatus, message: string, detail?: string) {
    super(message);
    this.name = "JobFailure";
    this.code = code;
    this.detail = detail ?? message;
  }
}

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

export async function runPublishJob(draftId: string): Promise<void> {
  let draft = getDraft(draftId);
  if (!draft) throw new Error(`Draft not found: ${draftId}`);
  const hook = takeHook(draftId);
  const job = getJob(draftId);
  if (job?.status === "published" || draft.status === "published") return;

  updateJob(draftId, "running", "serialize");

  // 1. Serialize exactly once and persist the preimage.
  try {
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
  } catch (error) {
    fail(
      draftId,
      draft,
      new JobFailure("upload_failed", "Serialization failed", error instanceof Error ? error.message : String(error)),
      "serialize",
    );
    return;
  }

  // 2. Upload the persisted bytes to Morse/Walrus.
  if (!draft.morse_blob_id) {
    updateJob(draftId, "running", "morse");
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
      if (error instanceof JobFailure) {
        fail(draftId, draft, error, "morse");
        return;
      }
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
        fail(draftId, draft, new JobFailure("upload_failed", "Morse upload failed", detail), "morse");
        return;
      }
    }
  }

  // 3. Read back the blob and compare bytes and keccak before any Arc call.
  draft = getDraft(draftId)!;
  if (!draft.morse_blob_id || !draft.evidence_bytes || !draft.evidence_hash) {
    fail(draftId, draft, new JobFailure("upload_failed", "Missing preimage or blob ID before readback"), "readback");
    return;
  }

  updateJob(draftId, "running", "readback");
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
    if (error instanceof JobFailure) {
      fail(draftId, draft, error, "readback");
    } else {
      fail(
        draftId,
        draft,
        new JobFailure(
          "readback_pending",
          "Readback failed",
          error instanceof Error ? error.message : String(error),
        ),
        "readback",
      );
    }
    return;
  }

  // 4. Broadcast the Arc commitment, persisting the hash immediately.
  draft = getDraft(draftId)!;
  updateJob(draftId, "running", "arc");
  if (!draft.arc_tx_hash) {
    updateDraft(draftId, { status: "broadcasting", error_code: null, error_detail: null });
    try {
      const txHash = await broadcastPublishItem({
        evidenceHash: draft.evidence_hash as `0x${string}`,
        thesisHash: draft.thesis_hash as `0x${string}`,
        morseEntryId: draft.morse_entry_id!,
        walrusBlobId: draft.morse_blob_id!,
        price6: BigInt(draft.unlock_price6),
        title: draft.title,
      });
      updateDraft(draftId, {
        status: "broadcast",
        arc_tx_hash: txHash,
        error_code: null,
        error_detail: null,
      });
      draft = getDraft(draftId)!;
      // Persist the tx hash before doing anything else: a retry must never
      // broadcast a second publishItem transaction.
      await flushState();
      console.log(`[publish ${draftId}] arc broadcast ${txHash}`);
    } catch (error) {
      fail(
        draftId,
        draft,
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
  draft = getDraft(draftId)!;
  updateJob(draftId, "running", "confirm");
  try {
    const result = await waitForPublishReceipt(draft.arc_tx_hash as `0x${string}`);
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
      arc_block: result.blockNumber,
      error_code: null,
      error_detail: null,
    });
    updateJob(draftId, "published", "done");
    await flushState();
    console.log(`[publish ${draftId}] published item ${result.itemId} block ${result.blockNumber}`);
  } catch (error) {
    if (error instanceof JobFailure) {
      fail(draftId, draft, error, "confirm");
      return;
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
    console.error(`[publish ${draftId}] arc receipt unknown for ${draft.arc_tx_hash}`, error);
  }
}

async function arcBlockTimestamp(blockNumber: number): Promise<number> {
  const { arcPublicClient } = await import("../arc");
  const block = await arcPublicClient().getBlock({ blockNumber: BigInt(blockNumber) });
  return Number(block.timestamp);
}
