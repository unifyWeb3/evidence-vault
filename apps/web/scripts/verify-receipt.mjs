#!/usr/bin/env node
/**
 * Independent receipt verifier.
 *
 * Reads the commitment from Arc, fetches the preimage from Walrus, recomputes
 * keccak256, and compares it with the local preimage retained by the app.
 * Does not call the Evidence Vault web API, so it still works when Next.js is
 * stopped.
 *
 * Usage: node scripts/verify-receipt.mjs <itemId>
 */
import { existsSync, readFileSync } from "node:fs";
import https from "node:https";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";
import { createPublicClient, defineChain, http } from "viem";
import { keccak_256 } from "@noble/hashes/sha3.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const appDir = path.resolve(here, "..");

function loadEnv() {
  const file = path.join(appDir, ".env.local");
  if (!existsSync(file)) return;
  for (const raw of readFileSync(file, "utf8").split("\n")) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = value;
  }
}
loadEnv();

const itemId = Number(process.argv[2]);
if (!Number.isInteger(itemId) || itemId < 1) {
  console.error("Usage: node scripts/verify-receipt.mjs <itemId>");
  process.exit(2);
}

const rpcUrl = process.env.ARC_RPC_URL ?? "https://rpc.testnet.arc.io";
const vault = process.env.ARC_VAULT_ADDRESS;
const aggregator = (process.env.WALRUS_AGGREGATOR ?? "https://aggregator.walrus-testnet.walrus.space").replace(/\/+$/, "");
const dataDir = path.resolve(appDir, process.env.DATA_DIR ?? "data");

if (!vault) {
  console.error("ARC_VAULT_ADDRESS is required");
  process.exit(2);
}

const chain = defineChain({
  id: Number(process.env.ARC_CHAIN_ID ?? 5042002),
  name: "Arc Testnet",
  nativeCurrency: { name: "USD Coin", symbol: "USDC", decimals: 18 },
  rpcUrls: { default: { http: [rpcUrl] } },
});

const itemAbi = [
  {
    type: "function",
    name: "getItem",
    stateMutability: "view",
    inputs: [{ name: "itemId", type: "uint256" }],
    outputs: [
      {
        name: "",
        type: "tuple",
        components: [
          { name: "creator", type: "address" },
          { name: "evidenceHash", type: "bytes32" },
          { name: "thesisHash", type: "bytes32" },
          { name: "unlockPrice6", type: "uint64" },
          { name: "publishedAt", type: "uint64" },
          { name: "unlockCount", type: "uint32" },
          { name: "active", type: "bool" },
          { name: "morseEntryId", type: "string" },
          { name: "walrusBlobId", type: "string" },
          { name: "title", type: "string" },
        ],
      },
    ],
  },
];

function keccak(bytes) {
  return `0x${Buffer.from(keccak_256(bytes)).toString("hex")}`;
}

function readLocalRecord(id) {
  const dbFile = path.join(dataDir, "evidence-vault.db");
  if (!existsSync(dbFile)) return null;
  const db = new DatabaseSync(dbFile, { readOnly: true });
  try {
    const draft = db
      .prepare(
        `SELECT id, evidence_bytes, evidence_hash, morse_entry_id, morse_blob_id,
                arc_tx_hash, arc_block, morse_sui_digest, morse_blob_object_id
           FROM drafts WHERE item_id = ?`,
      )
      .get(id);
    if (!draft) return null;
    return {
      draftId: draft.id,
      bytes: draft.evidence_bytes ? Buffer.from(draft.evidence_bytes) : null,
      evidenceHash: draft.evidence_hash,
      morseEntryId: draft.morse_entry_id,
      walrusBlobId: draft.morse_blob_id,
      arcTxHash: draft.arc_tx_hash,
      arcBlock: draft.arc_block,
      suiDigest: draft.morse_sui_digest,
      blobObjectId: draft.morse_blob_object_id,
    };
  } finally {
    db.close();
  }
}

function httpsGetBytes(url, timeoutMs, redirects = 0) {
  return new Promise((resolve, reject) => {
    const request = https.get(
      url,
      {
        family: 4,
        timeout: timeoutMs,
        headers: { accept: "application/octet-stream, application/json", "user-agent": "evidence-vault-verifier/1.0" },
      },
      (response) => {
        const status = response.statusCode ?? 0;
        if ([301, 302, 303, 307, 308].includes(status) && response.headers.location && redirects < 3) {
          response.resume();
          resolve(httpsGetBytes(new URL(response.headers.location, url).toString(), timeoutMs, redirects + 1));
          return;
        }
        if (status < 200 || status >= 300) {
          response.resume();
          reject(Object.assign(new Error(`HTTP ${status}`), { httpStatus: status }));
          return;
        }
        const chunks = [];
        response.on("data", (chunk) => chunks.push(chunk));
        response.on("end", () => resolve({ status, bytes: new Uint8Array(Buffer.concat(chunks)) }));
        response.on("error", reject);
      },
    );
    request.on("timeout", () => request.destroy(new Error("timeout")));
    request.on("error", reject);
  });
}

async function fetchBlob(blobId) {
  const url = `${aggregator}/v1/blobs/${blobId}`;
  let lastError = null;
  for (let attempt = 1; attempt <= 5; attempt += 1) {
    try {
      const response = await httpsGetBytes(url, 20_000);
      return { url, httpStatus: response.status, bytes: response.bytes };
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    }
    if (attempt < 5) await new Promise((resolve) => setTimeout(resolve, 1_000 * attempt));
  }
  return { url, httpStatus: null, bytes: null, error: lastError };
}

const client = createPublicClient({ chain, transport: http(rpcUrl, { timeout: 20_000, retryCount: 2 }) });
const item = await client.readContract({ address: vault, abi: itemAbi, functionName: "getItem", args: [BigInt(itemId)] });

const report = {
  itemId,
  contract: vault,
  chainId: chain.id,
  title: item.title,
  creator: item.creator,
  arc: {
    evidenceHash: item.evidenceHash,
    thesisHash: item.thesisHash,
    morseEntryId: item.morseEntryId,
    walrusBlobId: item.walrusBlobId,
    unlockPrice6: item.unlockPrice6.toString(),
    publishedAt: Number(item.publishedAt),
    unlockCount: Number(item.unlockCount),
    active: item.active,
  },
  local: null,
  walrus: null,
  checks: {},
  verdict: null,
};

if (item.creator === "0x0000000000000000000000000000000000000000") {
  report.verdict = "ITEM_NOT_FOUND";
  console.log(JSON.stringify(report, null, 2));
  process.exit(1);
}

const local = readLocalRecord(itemId);
if (local) {
  const localHash = local.bytes ? keccak(local.bytes) : null;
  report.local = {
    draftId: local.draftId,
    arcTxHash: local.arcTxHash,
    arcBlock: local.arcBlock,
    suiDigest: local.suiDigest,
    blobObjectId: local.blobObjectId,
    retainedBytes: local.bytes?.length ?? null,
    retainedKeccak: localHash,
  };
  report.checks.localPreimageMatchesArc =
    localHash !== null && localHash.toLowerCase() === item.evidenceHash.toLowerCase();
  report.checks.chainRecordMatchesApp =
    local.morseEntryId === item.morseEntryId &&
    local.walrusBlobId === item.walrusBlobId &&
    local.evidenceHash?.toLowerCase() === item.evidenceHash.toLowerCase();
}

const blob = await fetchBlob(item.walrusBlobId);
if (!blob.bytes) {
  report.walrus = { url: blob.url, httpStatus: blob.httpStatus, error: blob.error };
  report.verdict = "PREIMAGE_UNAVAILABLE";
} else {
  const fetchedHash = keccak(blob.bytes);
  report.walrus = {
    url: blob.url,
    httpStatus: blob.httpStatus,
    bytes: blob.bytes.length,
    keccak: fetchedHash,
  };
  report.checks.walrusMatchesArc = fetchedHash.toLowerCase() === item.evidenceHash.toLowerCase();
  report.verdict = report.checks.walrusMatchesArc ? "MATCH" : "HASH_MISMATCH";
}

console.log(JSON.stringify(report, null, 2));
process.exit(report.verdict === "MATCH" ? 0 : 1);
