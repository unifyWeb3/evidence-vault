import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { insertDraft } from "@/lib/db";
import { getSession } from "@/lib/session";
import { encryptThesis } from "@/lib/session";
import { keccak256Utf8 } from "@/lib/hash";
import { parseDraftInput, ValidationError } from "@/lib/validation";

export async function POST(req: Request) {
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

  const draftId = randomUUID();
  const thesisHash = keccak256Utf8(input.thesisBody);
  const { thesisBody: _thesisBody, ...stored } = input;
  insertDraft({
    id: draftId,
    authorAddress: session.address,
    title: input.title,
    thesisBodyEncrypted: encryptThesis(input.thesisBody),
    thesisHash,
    evidenceInput: JSON.stringify(stored),
    unlockPrice6: input.unlockPrice6,
  });

  return NextResponse.json(
    { draftId, status: "draft", thesisHash, unlockPrice6: input.unlockPrice6 },
    { status: 201 },
  );
}
