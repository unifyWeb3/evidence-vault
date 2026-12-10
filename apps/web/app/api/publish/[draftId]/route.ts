import { NextResponse } from "next/server";
import { getDraft, getJob } from "@/lib/db";
import { canPublish, getSession } from "@/lib/session";
import { explorerTx } from "@/lib/arc";
import { ensureHydrated, refreshState } from "@/lib/persistence";

export async function GET(req: Request, { params }: { params: Promise<{ draftId: string }> }) {
  await ensureHydrated();
  const session = getSession(req);
  const walletMode = Boolean(session && session.kind === "wallet");
  if (!session || (!canPublish(session) && !walletMode)) {
    return NextResponse.json({ error: "PUBLISHER_SESSION_REQUIRED" }, { status: 403 });
  }
  const { draftId } = await params;
  let draft = getDraft(draftId);
  if (!draft) {
    // A freshly published draft can be missing from a warm instance that has
    // not seen the newest snapshot yet. Force one download and retry once.
    if (await refreshState()) draft = getDraft(draftId);
  }
  if (!draft) return NextResponse.json({ error: "DRAFT_NOT_FOUND" }, { status: 404 });
  if (draft.author_address.toLowerCase() !== session.address.toLowerCase()) {
    return NextResponse.json({ error: "NOT_DRAFT_OWNER" }, { status: 403 });
  }

  const job = getJob(draftId);
  const failed = draft.status.endsWith("_failed") || draft.status === "readback_mismatch" || draft.status === "arc_reverted" || draft.status === "arc_unknown" || draft.status === "link_failed";

  const steps = [
    {
      id: "serialize",
      state: draft.evidence_hash ? "done" : draft.status === "serializing" ? "active" : "idle",
      bytes: draft.evidence_bytes ? draft.evidence_bytes.length : null,
      keccak: draft.evidence_hash,
      serializationVersion: draft.serialization_version,
    },
    {
      id: "morse",
      state: draft.morse_blob_id ? "done" : draft.status === "uploading" ? "active" : "idle",
      entryId: draft.morse_entry_id,
      blobId: draft.morse_blob_id,
      suiDigest: draft.morse_sui_digest,
      blobObjectId: draft.morse_blob_object_id,
    },
    {
      id: "readback",
      state: draft.readback_hash
        ? draft.status === "verified" || draft.status === "published" || draft.status === "broadcast" || draft.status === "broadcasting"
          ? "done"
          : failed
            ? "failed"
            : "active"
        : draft.status === "readback_pending"
          ? "active"
          : "idle",
      httpStatus: draft.readback_http_status,
      bytes: draft.readback_bytes,
      hash: draft.readback_hash,
      matches: draft.readback_hash && draft.evidence_hash ? draft.readback_hash === draft.evidence_hash : null,
      checkedAt: draft.readback_checked_at,
    },
    {
      id: "arc",
      state: draft.item_id ? "done" : draft.arc_tx_hash ? "active" : draft.status === "broadcasting" ? "active" : "idle",
      txHash: draft.arc_tx_hash,
      blockNumber: draft.arc_block,
      itemId: draft.item_id,
      explorerUrl: draft.arc_tx_hash ? explorerTx(draft.arc_tx_hash) : null,
    },
  ];

  return NextResponse.json({
    draftId,
    status: draft.status,
    jobStatus: job?.status ?? "queued",
    step: job?.step ?? "serialize",
    steps,
    error: draft.error_code
      ? { code: draft.error_code, detail: draft.error_detail }
      : job?.error_code
        ? { code: job.error_code, detail: job.error_detail }
        : null,
  });
}
