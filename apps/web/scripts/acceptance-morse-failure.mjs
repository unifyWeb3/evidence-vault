#!/usr/bin/env node
/**
 * Acceptance check 9: a simulated Morse failure must not publish on Arc and
 * must not mark the draft verified.
 *
 * Usage: node scripts/acceptance-morse-failure.mjs
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";
import { createPublicClient, defineChain, http } from "viem";

const here = path.dirname(fileURLToPath(import.meta.url));
const appDir = path.resolve(here, "..");
const base = process.env.EV_BASE_URL ?? "http://127.0.0.1:3000";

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

const rpcUrl = process.env.ARC_RPC_URL ?? "https://rpc.testnet.arc.io";
const vault = process.env.ARC_VAULT_ADDRESS;
const chain = defineChain({
  id: Number(process.env.ARC_CHAIN_ID ?? 5042002),
  name: "Arc Testnet",
  nativeCurrency: { name: "USD Coin", symbol: "USDC", decimals: 18 },
  rpcUrls: { default: { http: [rpcUrl] } },
});
const countAbi = [
  { type: "function", name: "itemCount", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },
];
const client = createPublicClient({ chain, transport: http(rpcUrl, { timeout: 20_000 }) });

async function itemCount() {
  return Number(await client.readContract({ address: vault, abi: countAbi, functionName: "itemCount" }));
}

async function jsonFetch(url, init = {}) {
  const response = await fetch(url, init);
  const text = await response.text();
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = { raw: text };
  }
  return { status: response.status, body, cookie: response.headers.get("set-cookie")?.split(";")[0] ?? null };
}

const before = await itemCount();
const auth = await jsonFetch(`${base}/api/auth/publisher`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ passphrase: process.env.PUBLISHER_PASSPHRASE }),
});
if (auth.status !== 200 || !auth.cookie) throw new Error(`publisher auth failed: ${auth.status}`);

const stamp = new Date().toISOString();
const draftInput = {
  displayName: "Evidence Vault acceptance run",
  title: "Morse failure test — no Arc transaction",
  claim: "A failed Walrus upload must never produce an Arc commitment.",
  horizon: "2026-12-31T00:00:00.000Z",
  confidenceBps: 10000,
  thesisBody: `Acceptance check 9 at ${stamp}. This thesis is deliberately never published: the Morse upload is forced to fail before Arc is called.`,
  unlockPrice6: "100000",
  evidence: [
    {
      kind: "document",
      source: "Acceptance harness",
      observedAt: stamp,
      finding: "The publish job refuses to broadcast when Morse fails.",
    },
  ],
  methodology: ["Force the test hook, then inspect the job and itemCount."],
  limitations: ["Test-only path, gated by ALLOW_TEST_HOOKS."],
};

const draft = await jsonFetch(`${base}/api/drafts`, {
  method: "POST",
  headers: { "content-type": "application/json", cookie: auth.cookie },
  body: JSON.stringify(draftInput),
});
if (draft.status !== 201) throw new Error(`draft failed: ${draft.status} ${JSON.stringify(draft.body)}`);
const draftId = draft.body.draftId;

const started = await jsonFetch(`${base}/api/publish`, {
  method: "POST",
  headers: { "content-type": "application/json", cookie: auth.cookie },
  body: JSON.stringify({ draftId, simulate: "morse-failure" }),
});
if (started.status !== 202 && started.status !== 200) throw new Error(`publish start failed: ${started.status} ${JSON.stringify(started.body)}`);

let snapshot = null;
for (let attempt = 0; attempt < 60; attempt += 1) {
  await new Promise((resolve) => setTimeout(resolve, 500));
  const poll = await jsonFetch(`${base}/api/publish/${draftId}`, { headers: { cookie: auth.cookie } });
  snapshot = poll.body;
  if (["upload_failed", "published", "readback_mismatch", "arc_reverted", "arc_unknown", "link_failed"].includes(snapshot.status)) break;
}

const after = await itemCount();
const serialize = snapshot?.steps?.find((step) => step.id === "serialize");
const morse = snapshot?.steps?.find((step) => step.id === "morse");
const arc = snapshot?.steps?.find((step) => step.id === "arc");

// A remote deployment keeps its database in serverless storage, so the status
// endpoint is the authoritative record there. Fall back to the local database
// only when it exists (the local acceptance run).
let row = null;
try {
  const db = new DatabaseSync(path.join(appDir, process.env.DATA_DIR ?? "data", "evidence-vault.db"), {
    readOnly: true,
  });
  row = db
    .prepare("SELECT status, arc_tx_hash, item_id, morse_blob_id, evidence_hash FROM drafts WHERE id = ?")
    .get(draftId);
  db.close();
} catch {
  row = null;
}

const draftRecord = row
  ? {
      status: row.status,
      arcTxHash: row.arc_tx_hash,
      itemId: row.item_id,
      morseBlobId: row.morse_blob_id,
      evidenceHash: row.evidence_hash,
    }
  : {
      status: snapshot?.status ?? null,
      arcTxHash: arc?.txHash ?? null,
      itemId: arc?.itemId ?? null,
      morseBlobId: morse?.blobId ?? null,
      evidenceHash: serialize?.keccak ?? null,
    };

const passed =
  before === after &&
  snapshot?.status === "upload_failed" &&
  draftRecord.arcTxHash === null &&
  draftRecord.itemId === null &&
  arc?.state === "idle" &&
  Boolean(draftRecord.evidenceHash) &&
  (draftRecord.morseBlobId ?? null) === null;

const report = {
  check: "9 - simulated Morse failure produces no Arc transaction",
  passed,
  at: new Date().toISOString(),
  base,
  draftId,
  itemCountBefore: before,
  itemCountAfter: after,
  job: {
    status: snapshot?.status,
    jobStatus: snapshot?.jobStatus,
    step: snapshot?.step,
    serialize: serialize ?? null,
    morse: morse ?? null,
    arc: arc ?? null,
    error: snapshot?.error ?? null,
  },
  draftRecord,
};
console.log(JSON.stringify(report, null, 2));
process.exit(passed ? 0 : 1);
