import { getDraftByItemId, getItem as getItemRow } from "./db";
import { getItem as getItemOnChain, getItemCount, type ChainItem } from "./arc";
import { fetchBlobWithRetry } from "./walrus";
import { keccak256 } from "./hash";
import { getBlobMetadata, getWalrusEpoch } from "./sui";
import {
  ARC_CHAIN_ID,
  ARC_VAULT_ADDRESS,
  MORSE_PUBLICATION_ID,
} from "./constants";
import { ensureHydrated } from "./persistence";
import type { EvidencePacket, ReceiptVerdict } from "./types";

export type ReceiptData = {
  itemId: string;
  title: string;
  creator: string;
  publishedAt: number;
  unlockPrice6: string;
  active: boolean;
  unlockCount: number;
  arc: {
    live: boolean;
    chainId: number;
    contract: string;
    txHash: string | null;
    blockNumber: number | null;
    evidenceHash: string;
    thesisHash: string;
    morseEntryId: string;
    walrusBlobId: string;
  };
  morse: {
    publicationId: string;
    entryId: string;
    revisionId: number | null;
    suiDigest: string | null;
    blobObjectId: string | null;
  };
  walrus: {
    url: string;
    httpStatus: number | null;
    bytes: number | null;
    fetchedAt: string;
    registeredEpoch: number | null;
    endEpoch: number | null;
    currentEpoch: number | null;
    error: string | null;
  };
  localPreimage: {
    available: boolean;
    bytes: number | null;
    hash: string | null;
    matchesArc: boolean | null;
  };
  recompute: {
    algorithm: "keccak256";
    hash: string | null;
    matchesArc: boolean | null;
    checkedAt: string;
  };
  packet: EvidencePacket | null;
  trackRecord: {
    published: number;
    unlocks: number;
    earned6: string;
    latest: Array<{ itemId: number; title: string; publishedAt: number }>;
    error: string | null;
  };
  verdict: ReceiptVerdict;
  error: { code: string; message: string } | null;
};

const TRACK_CACHE_MS = 60_000;
const trackRecordCache = new Map<string, { at: number; value: ReceiptData["trackRecord"] }>();

async function buildTrackRecord(creator: `0x${string}`): Promise<ReceiptData["trackRecord"]> {
  const cacheKey = creator.toLowerCase();
  const cached = trackRecordCache.get(cacheKey);
  if (cached && Date.now() - cached.at < TRACK_CACHE_MS) return cached.value;

  try {
    // Read the vault's public state instead of scanning event history: the
    // Arc RPC caps eth_getLogs at 10,000 blocks and rate-limits a full scan.
    // getItem carries the creator, price, timestamp, and unlock count.
    const count = await getItemCount();
    const ids = Array.from({ length: count }, (_, index) => index + 1);
    const wanted = creator.toLowerCase();
    const mine: Array<{ id: number; item: ChainItem }> = [];
    for (let i = 0; i < ids.length; i += 10) {
      const batch = await Promise.all(
        ids.slice(i, i + 10).map(async (id) => {
          try {
            return { id, item: await getItemOnChain(id) };
          } catch {
            return { id, item: null };
          }
        }),
      );
      for (const entry of batch) {
        if (entry.item && entry.item.creator.toLowerCase() === wanted) {
          mine.push({ id: entry.id, item: entry.item });
        }
      }
    }

    const unlocks = mine.reduce((sum, entry) => sum + entry.item.unlockCount, 0);
    const earned = mine.reduce(
      (sum, entry) => sum + entry.item.unlockPrice6 * BigInt(entry.item.unlockCount),
      0n,
    );
    const latest = mine
      .slice()
      .sort((a, b) => b.item.publishedAt - a.item.publishedAt)
      .slice(0, 5)
      .map((entry) => ({
        itemId: entry.id,
        title: entry.item.title,
        publishedAt: entry.item.publishedAt,
      }));

    const value = { published: mine.length, unlocks, earned6: earned.toString(), latest, error: null };
    trackRecordCache.set(cacheKey, { at: Date.now(), value });
    return value;
  } catch (error) {
    return {
      published: 0,
      unlocks: 0,
      earned6: "0",
      latest: [],
      error: error instanceof Error ? error.message : "Arc contract state unavailable",
    };
  }
}

function fromDbRow(itemId: number, row: NonNullable<ReturnType<typeof getItemRow>>): ChainItem {
  return {
    creator: row.creator_address as `0x${string}`,
    evidenceHash: row.evidence_hash as `0x${string}`,
    thesisHash: row.thesis_hash as `0x${string}`,
    unlockPrice6: BigInt(row.unlock_price6),
    publishedAt: row.published_at,
    unlockCount: 0,
    active: Boolean(row.active),
    morseEntryId: row.morse_entry_id,
    walrusBlobId: row.walrus_blob_id,
    title: row.title,
  };
}

export async function buildReceipt(itemId: number): Promise<ReceiptData | null> {
  await ensureHydrated();
  const dbRow = getItemRow(itemId);
  const draft = getDraftByItemId(itemId);

  let item: ChainItem | null = null;
  let arcLive = true;
  let arcError: string | null = null;
  try {
    item = await getItemOnChain(itemId);
  } catch (error) {
    arcLive = false;
    arcError = error instanceof Error ? error.message : "Arc RPC unreachable";
    if (dbRow) item = fromDbRow(itemId, dbRow);
  }

  if (!item) {
    if (!arcLive) {
      return {
        itemId: String(itemId),
        title: "",
        creator: "",
        publishedAt: 0,
        unlockPrice6: "0",
        active: false,
        unlockCount: 0,
        arc: {
          live: false,
          chainId: ARC_CHAIN_ID,
          contract: ARC_VAULT_ADDRESS,
          txHash: null,
          blockNumber: null,
          evidenceHash: "0x",
          thesisHash: "0x",
          morseEntryId: "",
          walrusBlobId: "",
        },
        morse: {
          publicationId: MORSE_PUBLICATION_ID,
          entryId: "",
          revisionId: null,
          suiDigest: null,
          blobObjectId: null,
        },
        walrus: {
          url: "",
          httpStatus: null,
          bytes: null,
          fetchedAt: new Date().toISOString(),
          registeredEpoch: null,
          endEpoch: null,
          currentEpoch: null,
          error: "Arc is unreachable and no local record exists",
        },
        localPreimage: { available: false, bytes: null, hash: null, matchesArc: null },
        recompute: { algorithm: "keccak256", hash: null, matchesArc: null, checkedAt: new Date().toISOString() },
        packet: null,
        trackRecord: { published: 0, unlocks: 0, earned6: "0", latest: [], error: arcError },
        verdict: "ARC_UNREACHABLE",
        error: { code: "ARC_UNREACHABLE", message: arcError ?? "Arc RPC unreachable" },
      };
    }
    return null;
  }

  const checkedAt = new Date().toISOString();
  const blob = item.walrusBlobId
    ? await fetchBlobWithRetry(item.walrusBlobId, { attempts: 3, timeoutMs: 10_000 })
    : null;
  const fetchedHash = blob?.bytes ? keccak256(blob.bytes) : null;

  let localPreimageHash: string | null = null;
  let localBytes: number | null = null;
  if (draft?.evidence_bytes) {
    localBytes = draft.evidence_bytes.length;
    localPreimageHash = keccak256(draft.evidence_bytes);
  }

  let verdict: ReceiptVerdict;
  let error: ReceiptData["error"] = null;
  if (!arcLive) {
    verdict = "ARC_UNREACHABLE";
    error = { code: "ARC_UNREACHABLE", message: arcError ?? "Arc RPC unreachable" };
  } else if (!blob || !blob.bytes || !fetchedHash) {
    verdict = "PREIMAGE_UNAVAILABLE";
    error = {
      code: "PREIMAGE_UNAVAILABLE",
      message: blob?.error ?? "Walrus aggregator did not return the blob",
    };
  } else if (fetchedHash.toLowerCase() !== item.evidenceHash.toLowerCase()) {
    verdict = "HASH_MISMATCH";
    error = {
      code: "HASH_MISMATCH",
      message: "Fetched bytes do not hash to the evidenceHash committed on Arc",
    };
  } else {
    verdict = "MATCH";
  }

  const blobMeta = draft?.morse_blob_object_id ? await getBlobMetadata(draft.morse_blob_object_id, 4_000) : null;
  const currentEpoch = blobMeta ? await getWalrusEpoch(4_000) : null;

  let blockNumber: number | null = draft?.arc_block ?? null;

  let packet: EvidencePacket | null = null;
  if (blob?.bytes) {
    try {
      const parsed = JSON.parse(new TextDecoder().decode(blob.bytes)) as EvidencePacket;
      if (parsed && parsed.schema === "evidence-vault/v1" && Array.isArray(parsed.evidence)) {
        packet = parsed;
      }
    } catch {
      // The raw bytes are still covered by the hash; only the source cards are lost.
    }
  }

  const trackRecord = await buildTrackRecord(item.creator);

  return {
    itemId: String(itemId),
    title: item.title,
    creator: item.creator,
    publishedAt: item.publishedAt,
    unlockPrice6: item.unlockPrice6.toString(),
    active: item.active,
    unlockCount: item.unlockCount,
    arc: {
      live: arcLive,
      chainId: ARC_CHAIN_ID,
      contract: ARC_VAULT_ADDRESS,
      txHash: draft?.arc_tx_hash ?? null,
      blockNumber,
      evidenceHash: item.evidenceHash,
      thesisHash: item.thesisHash,
      morseEntryId: item.morseEntryId,
      walrusBlobId: item.walrusBlobId,
    },
    morse: {
      publicationId: MORSE_PUBLICATION_ID,
      entryId: item.morseEntryId,
      revisionId: draft?.morse_revision_id ?? null,
      suiDigest: draft?.morse_sui_digest ?? null,
      blobObjectId: draft?.morse_blob_object_id ?? null,
    },
    walrus: {
      url: blob?.url ?? "",
      httpStatus: blob?.httpStatus ?? null,
      bytes: blob?.bytes?.length ?? null,
      fetchedAt: blob?.fetchedAt ?? checkedAt,
      registeredEpoch: blobMeta?.registeredEpoch ?? null,
      endEpoch: blobMeta?.endEpoch ?? null,
      currentEpoch,
      error: blob?.error ?? null,
    },
    localPreimage: {
      available: Boolean(draft?.evidence_bytes),
      bytes: localBytes,
      hash: localPreimageHash,
      matchesArc: localPreimageHash ? localPreimageHash.toLowerCase() === item.evidenceHash.toLowerCase() : null,
    },
    recompute: {
      algorithm: "keccak256",
      hash: fetchedHash,
      matchesArc: fetchedHash ? fetchedHash.toLowerCase() === item.evidenceHash.toLowerCase() : null,
      checkedAt,
    },
    packet,
    trackRecord,
    verdict,
    error,
  };
}
