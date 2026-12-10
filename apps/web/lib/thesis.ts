import { getDraftByItemId } from "./db";
import { getItem, isUnlocked } from "./arc";
import { decryptThesis } from "./session";
import { keccak256Utf8 } from "./hash";
import { ensureHydrated } from "./persistence";

export type ThesisRelease =
  | {
      ok: true;
      itemId: number;
      thesis: string;
      thesisHash: `0x${string}`;
    }
  | {
      ok: false;
      status: number;
      code: string;
      message: string;
    };

export async function releaseThesis(itemId: number, buyer: `0x${string}`): Promise<ThesisRelease> {
  await ensureHydrated();
  let item;
  try {
    item = await getItem(itemId);
  } catch (error) {
    return {
      ok: false,
      status: 503,
      code: "ARC_UNREACHABLE",
      message: error instanceof Error ? error.message : "Arc RPC unreachable",
    };
  }
  if (!item) {
    return { ok: false, status: 404, code: "ITEM_NOT_FOUND", message: "Item does not exist on Arc" };
  }

  let unlocked = false;
  try {
    unlocked = await isUnlocked(itemId, buyer);
  } catch (error) {
    return {
      ok: false,
      status: 503,
      code: "ARC_UNREACHABLE",
      message: error instanceof Error ? error.message : "Could not read unlock state",
    };
  }
  if (!unlocked) {
    return {
      ok: false,
      status: 403,
      code: "NOT_UNLOCKED",
      message: "This wallet has not unlocked the thesis on Arc",
    };
  }

  const draft = getDraftByItemId(itemId);
  if (!draft) {
    return {
      ok: false,
      status: 409,
      code: "THESIS_UNAVAILABLE",
      message: "The gated thesis for this item is not held by this server",
    };
  }

  let thesis: string;
  try {
    thesis = decryptThesis(draft.thesis_body);
  } catch (error) {
    return {
      ok: false,
      status: 500,
      code: "THESIS_DECRYPT_FAILED",
      message: error instanceof Error ? error.message : "Thesis decryption failed",
    };
  }

  const hash = keccak256Utf8(thesis);
  if (hash.toLowerCase() !== item.thesisHash.toLowerCase()) {
    return {
      ok: false,
      status: 500,
      code: "THESIS_HASH_MISMATCH",
      message: "The stored thesis does not hash to the commitment on Arc",
    };
  }

  return { ok: true, itemId, thesis, thesisHash: hash };
}
