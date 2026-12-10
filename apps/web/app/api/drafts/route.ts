import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { parseDraftInput, ValidationError } from "@/lib/validation";
import { createDraftRecord } from "@/lib/drafts";
import { ensureHydrated, flushState } from "@/lib/persistence";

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

  return NextResponse.json(
    { draftId, status: "draft", thesisHash, unlockPrice6: input.unlockPrice6 },
    { status: 201 },
  );
}
