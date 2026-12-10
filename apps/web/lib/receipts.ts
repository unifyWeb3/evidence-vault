import { parseAbiItem } from "viem";
import { getDraftByItemId, getItem as getItemRow } from "./db";
import { arcPublicClient, getItem as getItemOnChain, type ChainItem } from "./arc";
import { fetchBlobWithRetry } from "./walrus";
import { keccak256 } from "./hash";
import { getBlobMetadata } from "./sui";
import {
  ARC_CHAIN_ID,
  ARC_DEPLOY_BLOCK,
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

const ITEM_PUBLISHED = parseAbiItem(
  "event ItemPublished(uint256 indexed itemId, address indexed creator, bytes32 evidenceHash, bytes32 thesisHash, string morseEntryId, string walrusBlobId, uint64 unlockPrice6, string title)",
);
const THESIS_UNLOCKED = parseAbiItem(
  "event ThesisUnlocked(uint256 indexed itemId, address indexed buyer, address indexed creator, uint64 price6)",
);

// Arc's RPC rejects eth_getLogs ranges larger than 10,000 blocks.
const LOG_RANGE = 9_000n;
const TRACK_CACHE_MS = 60_000;
const trackRecordCache = new Map<string, { at: number; value: ReceiptData["trackRecord"] }>();

async function buildTrackRecord(creator: `0x${string}`): Promise<ReceiptData["trackRecord"]> {
  const cacheKey = creator.toLowerCase();
  const cached = trackRecordCache.get(cacheKey);
  if (cached && Date.now() - cached.at < TRACK_CACHE_MS) return cached.value;

  try {
    const client = arcPublicClient();
    const latestBlock = await client.getBlockNumber();
    const first = BigInt(ARC_DEPLOY_BLOCK);
    const ranges: Array<{ from: bigint; to: bigint }> = [];
    for (let from = first; from <= latestBlock; from += LOG_RANGE) {
      const to = from + LOG_RANGE - 1n;
      ranges.push({ from, to: to > latestBlock ? latestBlock : to });
    }

    const published: Array<{ args: { itemId?: bigint; title?: string }; blockNumber: bigint | null }> = [];
    const unlocks: Array<{ args: { price6?: bigint } }> = [];
    // Query in bounded batches so the public RPC is not overwhelmed.
    for (let i = 0; i < ranges.length; i += 6) {
      const batch = ranges.slice(i, i + 6);
      const [publishBatch, unlockBatch] = await Promise.all([
        Promise.all(
          batch.map((range) =>
            client.getLogs({
              address: ARC_VAULT_ADDRESS,
              event: ITEM_PUBLISHED,
              args: { creator },
              fromBlock: range.from,
              toBlock: range.to,
            }),
          ),
        ),
        Promise.all(
          batch.map((range) =>
            client.getLogs({
              address: ARC_VAULT_ADDRESS,
              event: THESIS_UNLOCKED,
              args: { creator },
              fromBlock: range.from,
              toBlock: range.to,
            }),
          ),
        ),
      ]);
      for (const logs of publishBatch) published.push(...logs);
      for (const logs of unlockBatch) unlocks.push(...logs);
    }

    const earned = unlocks.reduce((sum, log) => sum + (log.args.price6 ?? 0n), 0n);
    const latestLogs = published.slice(-5).reverse();
    const latest = await Promise.all(
      latestLogs.map(async (log) => {
        let publishedAt = 0;
        if (log.blockNumber !== null) {
          try {
            const block = await client.getBlock({ blockNumber: log.blockNumber });
            publishedAt = Number(block.timestamp);
          } catch {
            // Keep zero; the title and item link are still correct.
          }
        }
        return {
          itemId: Number(log.args.itemId ?? 0n),
          title: log.args.title ?? "",
          publishedAt,
        };
      }),
    );

    const value = { published: published.length, unlocks: unlocks.length, earned6: earned.toString(), latest, error: null };
    trackRecordCache.set(cacheKey, { at: Date.now(), value });
    return value;
  } catch (error) {
    return {
      published: 0,
      unlocks: 0,
      earned6: "0",
      latest: [],
      error: error instanceof Error ? error.message : "Arc event history unavailable",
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
