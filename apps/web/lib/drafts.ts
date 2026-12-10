import { randomUUID } from "node:crypto";
import { insertDraft } from "./db";
import { keccak256Utf8 } from "./hash";
import { encryptThesis } from "./session";
import type { DraftInput } from "./types";

export function createDraftRecord(
  input: DraftInput,
  authorAddress: string,
): { draftId: string; thesisHash: `0x${string}` } {
  const draftId = randomUUID();
  const thesisHash = keccak256Utf8(input.thesisBody);
  const { thesisBody: _thesisBody, ...stored } = input;
  insertDraft({
    id: draftId,
    authorAddress,
    title: input.title,
    thesisBodyEncrypted: encryptThesis(input.thesisBody),
    thesisHash,
    evidenceInput: JSON.stringify(stored),
    unlockPrice6: input.unlockPrice6,
  });
  return { draftId, thesisHash };
}
