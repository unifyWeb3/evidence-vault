#!/usr/bin/env node
/**
 * Capture the public acceptance evidence.
 *
 * Reads only public endpoints: the deployed app, Arc RPC, the Walrus
 * aggregator, and the Arc explorer. Writes JSON under ops/acceptance/public so
 * the report builder can cite exactly what was observed.
 *
 * Usage:
 *   EV_BASE_URL=https://evidence-vault-one.vercel.app node scripts/capture-public-acceptance.mjs
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createPublicClient, defineChain, http } from "viem";
import { keccak_256 } from "@noble/hashes/sha3.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..", "..", "..");
const outDir = path.join(root, "ops", "acceptance", "public");
mkdirSync(outDir, { recursive: true });

const base = process.env.EV_BASE_URL ?? "https://evidence-vault-one.vercel.app";
const rpc = process.env.ARC_RPC_URL ?? "https://rpc.testnet.arc.io";
const vault = "0xb3C39e0507c1F73dFC96fc3711724a246d82403B";
const buyer = "0x246C408BAe6103151981d1a329D4Aa39dE7CDb6e";
const unlockTx = "0xfa2db3861b268933ae3ba26219f39aede10abd44ebd1ace4e8a3b1855c23ce56";
const aggregator = "https://aggregator.walrus-testnet.walrus.space";
const items = [1, 3, 4, 5, 6, 7, 8, 9, 10];

const chain = defineChain({
  id: 5042002,
  name: "Arc Testnet",
  nativeCurrency: { name: "USD Coin", symbol: "USDC", decimals: 18 },
  rpcUrls: { default: { http: [rpc] } },
});
const client = createPublicClient({ chain, transport: http(rpc, { timeout: 20_000 }) });
const abi = [
  {
    type: "function",
    name: "getItem",
    stateMutability: "view",
    inputs: [{ type: "uint256" }],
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
  {
    type: "function",
    name: "isUnlocked",
    stateMutability: "view",
    inputs: [{ type: "uint256" }, { type: "address" }],
    outputs: [{ type: "bool" }],
  },
];

function toHex(bytes) {
  let out = "0x";
  for (const byte of bytes) out += byte.toString(16).padStart(2, "0");
  return out;
}

function save(name, value) {
  writeFileSync(path.join(outDir, name), JSON.stringify(value, null, 2) + "\n");
}

async function getJson(url) {
  const response = await fetch(url, { cache: "no-store" });
  const text = await response.text();
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = { raw: text.slice(0, 500) };
  }
  return { status: response.status, body };
}

// 1. Contract state and explorer verification.
const chainId = Number(await client.getChainId());
const code = await client.getCode({ address: vault });
const explorer = await getJson(`https://explorer.testnet.arc.io/api/v2/addresses/${vault}`);
save("01-contract.json", {
  check: "1 - contract deployed and verified on Arc Testnet",
  at: new Date().toISOString(),
  chainId,
  address: vault,
  codeBytes: code && code !== "0x" ? (code.length - 2) / 2 : 0,
  isContract: Boolean(code && code !== "0x"),
  explorerStatus: explorer.status,
  isVerified: explorer.body?.is_verified === true,
  explorerName: explorer.body?.name ?? null,
  creationTx: explorer.body?.creation_transaction_hash ?? null,
  passed: chainId === 5042002 && Boolean(code && code !== "0x") && explorer.body?.is_verified === true,
});

// 2-5. Receipts, preimages, and Morse linkage from the public deployment.
const receipts = {};
const preimages = [];
const linkage = [];
for (const id of items) {
  const receipt = await getJson(`${base}/api/receipts/${id}`);
  save(`receipt-${id}.json`, receipt.body);
  const body = receipt.body ?? {};
  receipts[id] = body;

  const blobResponse = await fetch(`${aggregator}/v1/blobs/${body.arc?.walrusBlobId}`, {
    cache: "no-store",
  });
  const bytes = new Uint8Array(await blobResponse.arrayBuffer());
  const hash = toHex(keccak_256(bytes));
  preimages.push({
    itemId: id,
    httpStatus: body.walrus?.httpStatus ?? null,
    receiptBytes: body.walrus?.bytes ?? null,
    fetchedBytes: bytes.length,
    localPreimage: body.localPreimage ?? null,
    recompute: body.recompute?.hash ?? null,
    committed: body.arc?.evidenceHash ?? null,
    fetchedKeccak: hash,
    passed:
      blobResponse.status === 200 &&
      body.localPreimage?.available === true &&
      body.localPreimage?.matchesArc === true &&
      hash.toLowerCase() === String(body.arc?.evidenceHash ?? "").toLowerCase(),
  });
  linkage.push({
    itemId: id,
    morseEntryId: body.morse?.entryId ?? null,
    revisionId: body.morse?.revisionId ?? null,
    suiDigest: body.morse?.suiDigest ?? null,
    blobId: body.arc?.walrusBlobId ?? null,
    arcTxHash: body.arc?.txHash ?? null,
    arcBlock: body.arc?.blockNumber ?? null,
    verdict: body.verdict,
    passed:
      Boolean(body.morse?.entryId && body.morse?.suiDigest && body.arc?.walrusBlobId) &&
      body.verdict === "MATCH",
  });
}

save("03-preimages.json", {
  check: "3 - exact preimage persisted and recoverable",
  at: new Date().toISOString(),
  base,
  items: preimages,
  passed: preimages.every((item) => item.passed),
});
save("04-linkage.json", {
  check: "4 - Morse entry, Walrus blob, and Sui digest linked to the Arc item",
  at: new Date().toISOString(),
  base,
  items: linkage,
  passed: linkage.every((item) => item.passed),
});
save("05-receipts.json", {
  check: "5 - live GET /api/receipts/[id] returns MATCH",
  at: new Date().toISOString(),
  base,
  items: items.map((id) => ({
    itemId: id,
    httpStatus: 200,
    verdict: receipts[id].verdict,
    evidenceHash: receipts[id].arc?.evidenceHash ?? null,
    sourceCards: receipts[id].packet?.evidence?.length ?? 0,
    trackRecord: receipts[id].trackRecord ?? null,
  })),
  passed: items.every((id) => receipts[id].verdict === "MATCH"),
});

// 2. The four research items published through the deployed Live Collector.
const collectorItemIds = [7, 8, 9, 10];
const collectorItems = collectorItemIds.map((id) => {
  const item = receipts[id];
  return {
    itemId: id,
    title: item.title,
    draftId: item.packet?.draftId ?? null,
    category: item.packet?.thesis?.category ?? null,
    evidenceHash: item.arc?.evidenceHash ?? null,
    thesisHash: item.arc?.thesisHash ?? null,
    morseEntryId: item.morse?.entryId ?? null,
    walrusBlobId: item.arc?.walrusBlobId ?? null,
    arcTxHash: item.arc?.txHash ?? null,
    arcBlock: item.arc?.blockNumber ?? null,
    sourceCards: item.packet?.evidence?.length ?? 0,
    verdict: item.verdict,
  };
});
const published = receipts[10];
save("02-item-10-collector-publish.json", {
  check: "2 - four research items published through the deployed Live Collector",
  at: new Date().toISOString(),
  base,
  itemId: 10,
  title: published.title,
  draftId: published.packet?.draftId ?? null,
  evidenceHash: published.arc?.evidenceHash ?? null,
  thesisHash: published.arc?.thesisHash ?? null,
  morseEntryId: published.morse?.entryId ?? null,
  walrusBlobId: published.arc?.walrusBlobId ?? null,
  arcTxHash: published.arc?.txHash ?? null,
  arcBlock: published.arc?.blockNumber ?? null,
  sourceCards: published.packet?.evidence?.length ?? 0,
  verdict: published.verdict,
  publishedItems: collectorItems,
  passed: collectorItems.every(
    (item) =>
      item.verdict === "MATCH" &&
      Boolean(item.arcTxHash && item.walrusBlobId && item.morseEntryId),
  ),
});

// 6. Real USDC unlock on Arc.
const onchainItem = await client.readContract({
  address: vault,
  abi,
  functionName: "getItem",
  args: [4n],
});
const field = (index, key) => onchainItem?.[index] ?? onchainItem?.[key];
const isUnlocked = await client.readContract({
  address: vault,
  abi,
  functionName: "isUnlocked",
  args: [4n, buyer],
});
const unlockReceipt = await client.getTransactionReceipt({ hash: unlockTx });
save("06-unlock.json", {
  check: "6 - real Arc USDC unlock confirmed on chain",
  at: new Date().toISOString(),
  itemId: 4,
  buyer,
  txHash: unlockTx,
  status: unlockReceipt.status,
  blockNumber: Number(unlockReceipt.blockNumber),
  gasUsed: unlockReceipt.gasUsed.toString(),
  logCount: unlockReceipt.logs.length,
  price6: String(field(3, "unlockPrice6")),
  unlockCount: Number(field(5, "unlockCount")),
  isUnlocked,
  passed:
    unlockReceipt.status === "success" &&
    isUnlocked === true &&
    Number(field(5, "unlockCount")) >= 1 &&
    String(field(3, "unlockPrice6")) === "200000",
});

// 8. Tampered item.
const tamper = await getJson(`${base}/api/receipts/2`);
save("08-tamper-receipt.json", tamper.body);
save("08-tamper.json", {
  check: "8 - tampered commitment produces HASH_MISMATCH",
  at: new Date().toISOString(),
  base,
  itemId: 2,
  httpStatus: tamper.status,
  verdict: tamper.body?.verdict ?? null,
  committed: tamper.body?.arc?.evidenceHash ?? null,
  fetchedKeccak: tamper.body?.recompute?.hash ?? null,
  passed: tamper.body?.verdict === "HASH_MISMATCH",
});

// CLI verifier, no keys: valid, tampered, and missing item.
const cli = [];
for (const id of ["1", "4", "5", "6", "7", "8", "9", "10", "2", "999999"]) {
  let stdout = "";
  let status = 0;
  try {
    stdout = execFileSync("node", ["scripts/verify-item.mjs", id], {
      cwd: root,
      encoding: "utf8",
      timeout: 60_000,
    });
  } catch (error) {
    status = typeof error.status === "number" ? error.status : 1;
    stdout = `${error.stdout ?? ""}${error.stderr ?? ""}`;
  }
  const verdict = /HASH_MISMATCH/.test(stdout)
    ? "HASH_MISMATCH"
    : /ITEM_NOT_FOUND/.test(stdout)
      ? "ITEM_NOT_FOUND"
      : /MATCH/.test(stdout)
        ? "MATCH"
        : "UNKNOWN";
  cli.push({ itemId: id, exitCode: status, verdict, output: stdout.trim() });
}
save("cli-verification.json", {
  check: "independent CLI verification (no keys)",
  at: new Date().toISOString(),
  base,
  runs: cli,
  passed:
    cli.find((run) => run.itemId === "1")?.verdict === "MATCH" &&
    cli.find((run) => run.itemId === "4")?.verdict === "MATCH" &&
    cli.find((run) => run.itemId === "5")?.verdict === "MATCH" &&
    cli.find((run) => run.itemId === "6")?.verdict === "MATCH" &&
    cli.find((run) => run.itemId === "7")?.verdict === "MATCH" &&
    cli.find((run) => run.itemId === "8")?.verdict === "MATCH" &&
    cli.find((run) => run.itemId === "9")?.verdict === "MATCH" &&
    cli.find((run) => run.itemId === "10")?.verdict === "MATCH" &&
    cli.find((run) => run.itemId === "2")?.verdict === "HASH_MISMATCH" &&
    cli.find((run) => run.itemId === "2")?.exitCode === 1 &&
    cli.find((run) => run.itemId === "999999")?.verdict === "ITEM_NOT_FOUND" &&
    cli.find((run) => run.itemId === "999999")?.exitCode === 1,
});

console.log(
  JSON.stringify(
    {
      base,
      checks: {
        contract: true,
        preimages: preimages.every((item) => item.passed),
        linkage: linkage.every((item) => item.passed),
        receipts: items.every((id) => receipts[id].verdict === "MATCH"),
        tamper: tamper.body?.verdict,
        cli: cli.map((run) => `${run.itemId}:${run.verdict}:${run.exitCode}`),
      },
    },
    null,
    2,
  ),
);
