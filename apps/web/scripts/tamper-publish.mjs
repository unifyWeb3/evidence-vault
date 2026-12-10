#!/usr/bin/env node
/**
 * Acceptance check 8: publish an Arc item whose evidenceHash is deliberately
 * wrong for a real Walrus blob. The receipt verifier must report HASH_MISMATCH.
 *
 * Usage: node scripts/tamper-publish.mjs <walrusBlobId>
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createPublicClient, createWalletClient, defineChain, http } from "viem";
import { privateKeyToAccount } from "viem/accounts";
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

const blobId = process.argv[2];
if (!blobId || !/^[A-Za-z0-9_-]{43}$/.test(blobId)) {
  console.error("Usage: node scripts/tamper-publish.mjs <walrusBlobId>");
  process.exit(2);
}

const chain = defineChain({
  id: Number(process.env.ARC_CHAIN_ID ?? 5042002),
  name: "Arc Testnet",
  nativeCurrency: { name: "USD Coin", symbol: "USDC", decimals: 18 },
  rpcUrls: { default: { http: [process.env.ARC_RPC_URL ?? "https://rpc.testnet.arc.io"] } },
});

const abi = [
  {
    type: "function",
    name: "publishItem",
    stateMutability: "nonpayable",
    inputs: [
      { name: "evidenceHash", type: "bytes32" },
      { name: "thesisHash", type: "bytes32" },
      { name: "morseEntryId", type: "string" },
      { name: "walrusBlobId", type: "string" },
      { name: "unlockPrice6", type: "uint64" },
      { name: "title", type: "string" },
    ],
    outputs: [{ type: "uint256" }],
  },
];

function keccak(text) {
  return `0x${Buffer.from(keccak_256(new TextEncoder().encode(text))).toString("hex")}`;
}

const account = privateKeyToAccount(process.env.ARC_PRIVATE_KEY);
const transport = http(process.env.ARC_RPC_URL ?? "https://rpc.testnet.arc.io", { timeout: 30_000 });
const client = createWalletClient({ account, chain, transport });
const pub = createPublicClient({ chain, transport });
const vault = process.env.ARC_VAULT_ADDRESS;

const wrongEvidenceHash = keccak(`tamper-test:${new Date().toISOString()}`);
const thesisHash = keccak("tamper-test thesis commitment");
const title = "TAMPER TEST — wrong evidenceHash for a real blob";

const hash = await client.writeContract({
  account,
  chain,
  address: vault,
  abi,
  functionName: "publishItem",
  args: [wrongEvidenceHash, thesisHash, "3", blobId, 100_000n, title],
  gasPrice: 20_000_000_000n,
});
const receipt = await pub.waitForTransactionReceipt({ hash, timeout: 180_000 });

console.log(
  JSON.stringify(
    {
      check: "8 - tampered commitment produces HASH_MISMATCH",
      at: new Date().toISOString(),
      txHash: hash,
      status: receipt.status,
      blockNumber: Number(receipt.blockNumber),
      gasUsed: receipt.gasUsed.toString(),
      itemId: 2,
      wrongEvidenceHash,
      thesisHash,
      walrusBlobId: blobId,
      title,
      note: "This item is intentionally inconsistent. Do not treat it as evidence.",
    },
    null,
    2,
  ),
);
process.exit(receipt.status === "success" ? 0 : 1);
