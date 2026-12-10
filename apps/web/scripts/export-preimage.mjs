#!/usr/bin/env node
/**
 * Export the exact preimage bytes retained for a published item.
 *
 * Usage: node scripts/export-preimage.mjs <itemId> [outputPath]
 *
 * Defaults to data/exports/item-<id>.bin. Prints the keccak256 of the exported
 * bytes and compares it with the Arc commitment.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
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
  console.error("Usage: node scripts/export-preimage.mjs <itemId> [outputPath]");
  process.exit(2);
}

const dataDir = path.resolve(appDir, process.env.DATA_DIR ?? "data");
const output = process.argv[3]
  ? path.resolve(process.argv[3])
  : path.join(dataDir, "exports", `item-${itemId}.bin`);

const dbFile = path.join(dataDir, "evidence-vault.db");
if (!existsSync(dbFile)) {
  console.error(`No database at ${dbFile}`);
  process.exit(1);
}

const db = new DatabaseSync(dbFile, { readOnly: true });
const draft = db
  .prepare(
    `SELECT id, evidence_bytes, evidence_hash, arc_tx_hash, arc_block,
            morse_entry_id, morse_blob_id, morse_sui_digest, readback_hash
       FROM drafts WHERE item_id = ?`,
  )
  .get(itemId);
db.close();

if (!draft || !draft.evidence_bytes) {
  console.error(`No retained preimage for item ${itemId}`);
  process.exit(1);
}

const bytes = Buffer.from(draft.evidence_bytes);
mkdirSync(path.dirname(output), { recursive: true });
writeFileSync(output, bytes, { mode: 0o600 });
const hash = `0x${Buffer.from(keccak_256(bytes)).toString("hex")}`;

const rpcUrl = process.env.ARC_RPC_URL ?? "https://rpc.testnet.arc.io";
const vault = process.env.ARC_VAULT_ADDRESS;
const chain = defineChain({
  id: Number(process.env.ARC_CHAIN_ID ?? 5042002),
  name: "Arc Testnet",
  nativeCurrency: { name: "USD Coin", symbol: "USDC", decimals: 18 },
  rpcUrls: { default: { http: [rpcUrl] } },
});
const abi = [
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
const client = createPublicClient({ chain, transport: http(rpcUrl, { timeout: 20_000 }) });
const item = await client.readContract({ address: vault, abi, functionName: "getItem", args: [BigInt(itemId)] });

console.log(
  JSON.stringify(
    {
      itemId,
      draftId: draft.id,
      output,
      bytes: bytes.length,
      keccak: hash,
      retainedKeccak: draft.evidence_hash,
      readbackHash: draft.readback_hash,
      arcEvidenceHash: item.evidenceHash,
      arcTxHash: draft.arc_tx_hash,
      arcBlock: draft.arc_block,
      morseEntryId: draft.morse_entry_id,
      walrusBlobId: draft.morse_blob_id,
      suiDigest: draft.morse_sui_digest,
      matchesArc: hash.toLowerCase() === item.evidenceHash.toLowerCase(),
    },
    null,
    2,
  ),
);
process.exit(hash.toLowerCase() === item.evidenceHash.toLowerCase() ? 0 : 1);
