#!/usr/bin/env node
/**
 * Independent item verifier.
 *
 *   node scripts/verify-item.mjs <itemId>
 *
 * Reads the item directly from Arc Testnet, fetches the preimage directly from
 * the Walrus aggregator, recomputes keccak256 and compares it with the on-chain
 * commitment. No private key, API key, or Evidence Vault server is involved.
 *
 * Optional overrides (defaults are the public testnet values):
 *   ARC_RPC_URL, ARC_VAULT_ADDRESS, WALRUS_AGGREGATOR
 */

import { createRequire } from "node:module";
import https from "node:https";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const requireFromApp = createRequire(path.join(here, "..", "apps", "web", "package.json"));
const { encodeFunctionData, decodeFunctionResult } = await import(
  pathToFileURL(requireFromApp.resolve("viem")).href
);
const { keccak_256 } = await import(pathToFileURL(requireFromApp.resolve("@noble/hashes/sha3.js")).href);

const RPC_URL = process.env.ARC_RPC_URL ?? "https://rpc.testnet.arc.io";
const VAULT = (process.env.ARC_VAULT_ADDRESS ?? "0xb3C39e0507c1F73dFC96fc3711724a246d82403B");
const AGGREGATOR = (process.env.WALRUS_AGGREGATOR ?? "https://aggregator.walrus-testnet.walrus.space").replace(
  /\/+$/,
  "",
);
const EXPECTED_CHAIN_ID = 5042002n;

const GET_ITEM_ABI = [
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

function fail(code, message, exitCode = 1) {
  console.log(`code:    ${code}`);
  if (message) console.log(`detail:  ${message}`);
  console.log(code);
  process.exit(exitCode);
}

function toHex(bytes) {
  let out = "0x";
  for (const byte of bytes) out += byte.toString(16).padStart(2, "0");
  return out;
}

async function rpc(method, params) {
  let lastError;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await fetch(RPC_URL, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
        signal: AbortSignal.timeout(20_000),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const payload = await response.json();
      if (payload.error) throw new Error(payload.error.message ?? "JSON-RPC error");
      return payload.result;
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)));
    }
  }
  throw lastError;
}

/**
 * Fetch the blob over IPv4 with retries. The aggregator is occasionally
 * unreachable over IPv6 from some hosts, and a single dropped connection must
 * not be reported as a missing preimage.
 */
function fetchBlobBytes(url, timeoutMs) {
  return new Promise((resolve, reject) => {
    const request = https.get(
      url,
      {
        family: 4,
        timeout: timeoutMs,
        headers: {
          accept: "application/octet-stream, application/json",
          "user-agent": "evidence-vault-verify/1.0",
        },
      },
      (response) => {
        const status = response.statusCode ?? 0;
        if (status < 200 || status >= 300) {
          response.resume();
          reject(Object.assign(new Error(`aggregator returned HTTP ${status}`), { httpStatus: status }));
          return;
        }
        const chunks = [];
        response.on("data", (chunk) => chunks.push(chunk));
        response.on("end", () => resolve({ status, bytes: new Uint8Array(Buffer.concat(chunks)) }));
        response.on("error", reject);
      },
    );
    request.on("timeout", () => request.destroy(new Error(`fetch timed out after ${timeoutMs}ms`)));
    request.on("error", reject);
  });
}

async function fetchBlobWithRetry(blobId, attempts = 5) {
  const url = `${AGGREGATOR}/v1/blobs/${encodeURIComponent(blobId)}`;
  const delays = [1_000, 2_000, 4_000, 8_000, 8_000];
  let lastError;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await fetchBlobBytes(url, 25_000);
    } catch (error) {
      lastError = error;
      if (attempt < attempts) {
        await new Promise((resolve) => setTimeout(resolve, delays[attempt - 1]));
      }
    }
  }
  throw lastError;
}

const rawId = process.argv[2];
if (rawId === undefined) {
  console.error("usage: node scripts/verify-item.mjs <itemId>");
  console.log("INVALID_ITEM_ID");
  process.exit(2);
}
const itemId = Number(rawId);
if (!Number.isInteger(itemId) || itemId < 1) {
  console.log(`item:    ${rawId}`);
  fail("INVALID_ITEM_ID", "itemId must be a positive integer", 2);
}

console.log("Evidence Vault — independent verification");
console.log(`item:    ${itemId}`);
console.log(`arc:     ${RPC_URL}`);
console.log(`vault:   ${VAULT}`);
console.log(`walrus:  ${AGGREGATOR}`);
console.log(`keys:    none (read-only public endpoints)`);
console.log("");

let chainId;
try {
  chainId = BigInt(await rpc("eth_chainId", []));
} catch (error) {
  fail("ARC_UNREACHABLE", `Arc RPC failed: ${error instanceof Error ? error.message : String(error)}`);
}
if (chainId !== EXPECTED_CHAIN_ID) {
  fail("WRONG_CHAIN", `expected chain ${EXPECTED_CHAIN_ID}, received ${chainId}`);
}

let item;
try {
  const data = encodeFunctionData({ abi: GET_ITEM_ABI, functionName: "getItem", args: [BigInt(itemId)] });
  const result = await rpc("eth_call", [{ to: VAULT, data }, "latest"]);
  item = decodeFunctionResult({ abi: GET_ITEM_ABI, functionName: "getItem", data: result });
} catch (error) {
  fail("ARC_UNREACHABLE", `getItem failed: ${error instanceof Error ? error.message : String(error)}`);
}

if (!item.creator || item.creator === "0x0000000000000000000000000000000000000000") {
  fail("ITEM_NOT_FOUND", `item ${itemId} does not exist on Arc`);
}

console.log(`chain:   ${chainId}`);
console.log(`creator: ${item.creator}`);
console.log(`title:   ${item.title}`);
console.log(`price6:  ${item.unlockPrice6}`);
console.log(`blob:    ${item.walrusBlobId}`);
console.log(`evidenceHash (Arc): ${item.evidenceHash}`);
console.log("");

let bytes;
let httpStatus;
try {
  const result = await fetchBlobWithRetry(item.walrusBlobId);
  httpStatus = result.status;
  bytes = result.bytes;
} catch (error) {
  fail(
    "PREIMAGE_UNAVAILABLE",
    `could not fetch the blob after 5 attempts: ${error instanceof Error ? error.message : String(error)}`,
    1,
  );
}

const computed = toHex(keccak_256(bytes));
console.log(`walrus HTTP ${httpStatus}, ${bytes.length} bytes`);
console.log(`keccak256 (local):   ${computed}`);
console.log("");

if (computed.toLowerCase() === item.evidenceHash.toLowerCase()) {
  console.log("MATCH");
  process.exit(0);
}

console.log(`arc:     ${item.evidenceHash}`);
console.log(`computed:${computed}`);
console.log("HASH_MISMATCH");
process.exit(1);
