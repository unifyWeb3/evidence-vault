import { NextResponse } from "next/server";
import { getDraft, updateDraftContent } from "@/lib/db";
import { getSession, encryptThesis } from "@/lib/session";
import { keccak256Utf8 } from "@/lib/hash";
import { parseDraftInput, ValidationError } from "@/lib/validation";
import { ensureHydrated, flushState } from "@/lib/persistence";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  await ensureHydrated();
  const session = getSession(req);
  if (!session || session.kind !== "publisher") {
    return NextResponse.json({ error: "PUBLISHER_SESSION_REQUIRED" }, { status: 403 });
  }
  const { id } = await params;
  const draft = getDraft(id);
  if (!draft) return NextResponse.json({ error: "DRAFT_NOT_FOUND" }, { status: 404 });
  if (draft.status !== "draft") {
    return NextResponse.json(
      { error: "DRAFT_LOCKED", message: "The preimage is already fixed for this draft" },
      { status: 409 },
    );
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

  const { thesisBody: _thesisBody, ...stored } = input;
  updateDraftContent(id, {
    title: input.title,
    thesisBodyEncrypted: encryptThesis(input.thesisBody),
    thesisHash: keccak256Utf8(input.thesisBody),
    evidenceInput: JSON.stringify(stored),
    unlockPrice6: input.unlockPrice6,
  });
  await flushState();
  return NextResponse.json({ draftId: id, status: "draft" });
}
