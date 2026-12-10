import { NextResponse } from "next/server";
import { canPublish, getSession } from "@/lib/session";
import { parseDraftInput, ValidationError } from "@/lib/validation";
import { createDraftRecord } from "@/lib/drafts";
import { ensureHydrated, flushState } from "@/lib/persistence";
import { prepareEvidence } from "@/lib/jobs/publish";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function POST(req: Request) {
  await ensureHydrated();
  const session = getSession(req);
  const walletMode = Boolean(session && session.kind === "wallet");
  if (!session || (!canPublish(session) && !walletMode)) {
    return NextResponse.json({ error: "PUBLISHER_SESSION_REQUIRED" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
  }

  let input;
  try {
    input = parseDraftInput(body);
  } catch (error) {
    if (error instanceof ValidationError) {
      return NextResponse.json({ error: "VALIDATION_ERROR", message: error.message }, { status: 400 });
    }
    throw error;
  }

  const { draftId, thesisHash } = createDraftRecord(input, session.address);
  await flushState();

  if (walletMode) {
    const commit = await prepareEvidence(draftId);
    return NextResponse.json(
      { draftId, status: "awaiting_signature", thesisHash, unlockPrice6: input.unlockPrice6, commit },
      { status: 201 },
    );
  }

  return NextResponse.json(
    { draftId, status: "draft", thesisHash, unlockPrice6: input.unlockPrice6 },
    { status: 201 },
  );
}
