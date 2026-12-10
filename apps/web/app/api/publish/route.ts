import { NextResponse } from "next/server";
import { getDraft, getJob } from "@/lib/db";
import { getSession } from "@/lib/session";
import { createJob, updateJob } from "@/lib/db";
import {
  isPublishRunning,
  runPublishJob,
  setPublishTestHook,
  startPublishJob,
} from "@/lib/jobs/publish";
import { ensureHydrated, flushState } from "@/lib/persistence";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(req: Request) {
  await ensureHydrated();
  const session = getSession(req);
  if (!session || session.kind !== "publisher") {
    return NextResponse.json({ error: "PUBLISHER_SESSION_REQUIRED" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
  }
  const { draftId, simulate } = body as { draftId?: unknown; simulate?: unknown };
  if (typeof draftId !== "string" || draftId.length === 0) {
    return NextResponse.json({ error: "DRAFT_ID_REQUIRED" }, { status: 400 });
  }

  const draft = getDraft(draftId);
  if (!draft) return NextResponse.json({ error: "DRAFT_NOT_FOUND" }, { status: 404 });
  if (draft.author_address.toLowerCase() !== session.address.toLowerCase()) {
    return NextResponse.json({ error: "NOT_DRAFT_OWNER" }, { status: 403 });
  }
  if (draft.status === "published") {
    return NextResponse.json({
      draftId,
      jobStatus: "published",
      itemId: draft.item_id,
      pollUrl: `/api/publish/${draftId}`,
    });
  }

  if (simulate !== undefined && process.env.ALLOW_TEST_HOOKS !== "1") {
    return NextResponse.json({ error: "TEST_HOOKS_DISABLED" }, { status: 400 });
  }
  if (simulate === "morse-failure") {
    setPublishTestHook(draftId, { simulateMorseFailure: true });
  }
  if (simulate === "tamper-readback") {
    setPublishTestHook(draftId, { simulateTamperReadback: true });
  }

  const job = getJob(draftId);
  if (!job) {
    createJob(draftId, "queued", "serialize");
  } else {
    updateJob(draftId, "queued", job.step);
  }

  // Serverless functions freeze once the response is sent, so on Vercel the
  // pipeline runs inline and the client polls the final state. Local dev keeps
  // the asynchronous 202 behavior.
  if (process.env.SYNC_PUBLISH === "1") {
    try {
      await runPublishJob(draftId);
    } finally {
      await flushState();
    }
    const current = getDraft(draftId);
    return NextResponse.json({
      draftId,
      jobStatus: current?.status ?? "unknown",
      itemId: current?.item_id ?? null,
      pollUrl: `/api/publish/${draftId}`,
    });
  }

  if (!isPublishRunning(draftId)) {
    startPublishJob(draftId);
  }

  return NextResponse.json(
    {
      draftId,
      jobStatus: "queued",
      pollUrl: `/api/publish/${draftId}`,
    },
    { status: 202 },
  );
}
