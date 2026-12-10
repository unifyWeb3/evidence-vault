import { listItems } from "./db";
import { getBlockNumber } from "./arc";
import { fetchBlobWithRetry } from "./walrus";
import { keccak256 } from "./hash";
import { ensureHydrated } from "./persistence";
import type { ReceiptVerdict } from "./types";

export type FeedItem = {
  itemId: number;
  title: string;
  creator: string;
  publishedAt: number;
  unlockPrice6: string;
  evidenceHash: string;
  walrusBlobId: string;
  bytes: number | null;
  verdict: ReceiptVerdict;
};

export type FeedData = {
  items: FeedItem[];
  asOfBlock: number | null;
  arcReachable: boolean;
};

export async function buildFeed(): Promise<FeedData> {
  await ensureHydrated();
  const items = listItems();
  let asOfBlock: number | null = null;
  let arcReachable = true;
  try {
    asOfBlock = await getBlockNumber();
  } catch {
    arcReachable = false;
  }

  const checked = await Promise.all(
    items.map(async (item): Promise<FeedItem> => {
      let verdict: ReceiptVerdict;
      let bytes: number | null = null;
      if (!arcReachable) {
        verdict = "ARC_UNREACHABLE";
      } else {
        const blob = await fetchBlobWithRetry(item.walrus_blob_id, { attempts: 2, timeoutMs: 6_000 });
        if (!blob.bytes) {
          verdict = "PREIMAGE_UNAVAILABLE";
        } else {
          bytes = blob.bytes.length;
          const hash = keccak256(blob.bytes);
          verdict = hash.toLowerCase() === item.evidence_hash.toLowerCase() ? "MATCH" : "HASH_MISMATCH";
        }
      }
      return {
        itemId: item.item_id,
        title: item.title,
        creator: item.creator_address,
        publishedAt: item.published_at,
        unlockPrice6: item.unlock_price6,
        evidenceHash: item.evidence_hash,
        walrusBlobId: item.walrus_blob_id,
        bytes,
        verdict,
      };
    }),
  );

  return { items: checked, asOfBlock, arcReachable };
}
