import { getDraftInputJson, listItems } from "./db";
import { fetchBlobWithRetry } from "./walrus";
import { keccak256 } from "./hash";
import { ensureHydrated } from "./persistence";
import { readVaultState } from "./vault";
import { DEFAULT_CATEGORY, type EvidenceCategory, type ReceiptVerdict } from "./types";

export type FeedItem = {
  itemId: number;
  title: string;
  creator: string;
  category: EvidenceCategory;
  publishedAt: number;
  unlockPrice6: string;
  evidenceHash: string;
  walrusBlobId: string;
  bytes: number | null;
  sourceCount: number;
  verdict: ReceiptVerdict;
  unlockCount: number;
};

export type CreatorTrack = {
  address: string;
  published: number;
  verified: number;
  unlocks: number;
  /** Share of the creator's vault items whose preimage still verifies. */
  score: number | null;
};

export type FeedData = {
  items: FeedItem[];
  asOfBlock: number | null;
  arcReachable: boolean;
  stats: {
    verifiedVaults: number;
    bytesPinned: number;
    usdcUnlocked6: string;
    vaultItems: number;
    unlocks: number;
  };
  creators: Map<string, CreatorTrack>;
};

type DraftMeta = { category?: EvidenceCategory; sourceCount?: number };

function readDraftMeta(draftId: string): DraftMeta {
  const raw = getDraftInputJson(draftId);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as { category?: string; evidence?: unknown[] };
    return {
      category: parsed.category as EvidenceCategory | undefined,
      sourceCount: Array.isArray(parsed.evidence) ? parsed.evidence.length : undefined,
    };
  } catch {
    return {};
  }
}

export async function buildFeed(): Promise<FeedData> {
  await ensureHydrated();
  const items = listItems();

  // The vault scan doubles as the reachability probe and the source of the
  // on-chain counters, so the page never depends on a second, separate RPC call.
  const vault = await readVaultState();
  const asOfBlock = vault.blockNumber;
  const arcReachable = vault.reachable;

  const checked = await Promise.all(
    items.map(async (item): Promise<FeedItem> => {
      let verdict: ReceiptVerdict;
      let bytes: number | null = null;
      if (!arcReachable) {
        verdict = "ARC_UNREACHABLE";
      } else {
        const blob = await fetchBlobWithRetry(item.walrus_blob_id, { attempts: 3, timeoutMs: 10_000 });
        if (!blob.bytes) {
          verdict = "PREIMAGE_UNAVAILABLE";
        } else {
          bytes = blob.bytes.length;
          const hash = keccak256(blob.bytes);
          verdict = hash.toLowerCase() === item.evidence_hash.toLowerCase() ? "MATCH" : "HASH_MISMATCH";
        }
      }
      const meta = readDraftMeta(item.draft_id);
      const chainItem = vault.items.get(item.item_id);
      return {
        itemId: item.item_id,
        title: item.title,
        creator: item.creator_address,
        category: meta.category ?? DEFAULT_CATEGORY,
        publishedAt: item.published_at,
        unlockPrice6: item.unlock_price6,
        evidenceHash: item.evidence_hash,
        walrusBlobId: item.walrus_blob_id,
        bytes,
        sourceCount: meta.sourceCount ?? 0,
        verdict,
        unlockCount: chainItem?.unlockCount ?? 0,
      };
    }),
  );

  const creators = new Map<string, CreatorTrack>();
  for (const item of checked) {
    const key = item.creator.toLowerCase();
    const track = creators.get(key) ?? {
      address: item.creator,
      published: 0,
      verified: 0,
      unlocks: 0,
      score: null,
    };
    track.published += 1;
    if (item.verdict === "MATCH") track.verified += 1;
    track.unlocks += item.unlockCount;
    creators.set(key, track);
  }
  for (const track of creators.values()) {
    track.score = track.published > 0 ? Math.round((track.verified / track.published) * 100) : null;
  }

  const verifiedVaults = checked.filter((item) => item.verdict === "MATCH").length;
  const bytesPinned = checked.reduce((sum, item) => sum + (item.bytes ?? 0), 0);

  return {
    items: checked,
    asOfBlock,
    arcReachable,
    stats: {
      verifiedVaults,
      bytesPinned,
      usdcUnlocked6: vault.usdcUnlocked6.toString(),
      vaultItems: vault.itemCount,
      unlocks: vault.unlockCount,
    },
    creators,
  };
}
