#!/usr/bin/env node
/**
 * Build the acceptance report and the factual claims registry from the saved
 * evidence in ops/acceptance plus the local database and deployment record.
 *
 * This script does not contact the network. It only aggregates artifacts that
 * were captured from live checks, so the report cannot drift from the evidence
 * files it cites.
 *
 * Usage: node scripts/build-report.mjs
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const acceptanceDir = path.join(root, "ops", "acceptance");

function readJson(file) {
  return JSON.parse(readFileSync(path.join(acceptanceDir, file), "utf8"));
}

const deployment = JSON.parse(
  readFileSync(path.join(root, "contracts", "deployments", "5042002.json"), "utf8"),
);
const deployTx = readJson("01-deploy-tx.json");
const vaultAddress = readJson("01-vault-address.json");
const publishRecords = readJson("02-publish-records.json");
const item3Tx = readJson("02-item-3-tx.json");
const item4Tx = readJson("02-item-4-tx.json");
const preimage1 = readJson("03-preimage-1.json");
const preimage3 = readJson("03-preimage-3.json");
const preimage4 = readJson("03-preimage-4.json");
const linkage = readJson("04-linkage.json");
const receipt1 = readJson("05-receipt-1.json");
const receipt3 = readJson("05-receipt-3.json");
const receipt4 = readJson("05-receipt-4.json");
const unlock1 = readJson("06-unlock-item-1.json");
const unlockTx = readJson("06-unlock-tx.json");
const unlock4 = readJson("06-unlock-item-4.json");
const stranger = readJson("07-stranger-403.json");
const tamperPublish = readJson("08-tamper-publish.json");
const tamperVerify = readJson("08-hash-mismatch-independent.json");
const morseFailure = readJson("09-morse-failure.json");
const restart = readJson("10-restart-reverify.json");

const dbFile = path.join(root, "apps", "web", "data", "evidence-vault.db");
const db = new DatabaseSync(dbFile, { readOnly: true });
const drafts = db
  .prepare(
    `SELECT id, item_id, title, evidence_hash, thesis_hash, unlock_price6,
            morse_entry_id, morse_revision_id, morse_blob_id, morse_blob_object_id,
            morse_sui_digest, readback_http_status, readback_bytes, readback_hash,
            arc_tx_hash, arc_block
       FROM drafts WHERE item_id IS NOT NULL ORDER BY item_id`,
  )
  .all();
db.close();

const byItem = new Map(drafts.map((row) => [row.item_id, row]));
const item1 = byItem.get(1);
const item3 = byItem.get(3);
const item4 = byItem.get(4);

const checks = [
  {
    id: 1,
    name: "Contract deployed and verified on Arc Testnet",
    passed:
      deployTx.status === "ok" &&
      deployTx.created_contract?.hash?.toLowerCase() === deployment.address.toLowerCase() &&
      vaultAddress.is_contract === true &&
      vaultAddress.is_verified === true,
    evidence: ["01-deploy-tx.json", "01-vault-address.json", "01-deployment-record.json"],
    detail: `contract ${deployment.address}, deploy tx ${deployment.transactionHash}, block ${deployment.blockNumber}, code ${deployment.codeSizeBytes} bytes, verified ${vaultAddress.is_verified}`,
  },
  {
    id: 2,
    name: "Real end-to-end item published through the app API and UI",
    passed:
      Boolean(item1?.arc_tx_hash && item1?.morse_blob_id) &&
      Boolean(item3?.arc_tx_hash && item3?.morse_blob_id) &&
      Boolean(item4?.arc_tx_hash && item4?.morse_blob_id) &&
      item3Tx.status === "ok" &&
      item4Tx.status === "ok",
    evidence: [
      "02-item-1-publish-steps.json",
      "02-publish-records.json",
      "02-item-3-tx.json",
      "02-item-4-publish-steps.json",
      "02-item-4-tx.json",
      "ui-publish-success.png",
    ],
    detail: `item 1 via API (tx ${item1?.arc_tx_hash}); item 3 via Publish Studio (tx ${item3?.arc_tx_hash}, block ${item3?.arc_block}); item 4 via API (tx ${item4?.arc_tx_hash}, block ${item4?.arc_block})`,
  },
  {
    id: 3,
    name: "Exact original preimage persisted and recoverable",
    passed:
      preimage1.matchesArc === true &&
      preimage3.matchesArc === true &&
      preimage4.matchesArc === true &&
      preimage1.bytes === 2788 &&
      preimage3.bytes === 1506 &&
      preimage4.bytes === 2858,
    evidence: [
      "03-preimage-1.json",
      "03-preimage-1.bin",
      "03-preimage-3.json",
      "03-preimage-3.bin",
      "03-preimage-4.json",
      "03-preimage-4.bin",
      "03-item-1-independent.json",
      "03-item-3-independent.json",
    ],
    detail: `item 1 ${preimage1.bytes} bytes ${preimage1.keccak}; item 3 ${preimage3.bytes} bytes ${preimage3.keccak}; item 4 ${preimage4.bytes} bytes ${preimage4.keccak}`,
  },
  {
    id: 4,
    name: "Morse entry, Walrus blob, and Sui digest linked to the Arc item",
    passed:
      Boolean(item1?.morse_entry_id && item1?.morse_blob_id && item1?.morse_sui_digest) &&
      Boolean(item3?.morse_entry_id && item3?.morse_blob_id && item3?.morse_sui_digest) &&
      Boolean(item4?.morse_entry_id && item4?.morse_blob_id && item4?.morse_sui_digest) &&
      receipt1.morse?.entryId === item1?.morse_entry_id &&
      receipt3.morse?.entryId === item3?.morse_entry_id &&
      receipt4.morse?.entryId === item4?.morse_entry_id,
    evidence: ["04-linkage.json", "05-receipt-1.json", "05-receipt-3.json", "05-receipt-4.json"],
    detail: `item 1 entry ${item1?.morse_entry_id} · blob ${item1?.morse_blob_id} · Sui ${item1?.morse_sui_digest}; item 3 entry ${item3?.morse_entry_id} · blob ${item3?.morse_blob_id} · Sui ${item3?.morse_sui_digest}; item 4 entry ${item4?.morse_entry_id} · blob ${item4?.morse_blob_id} · Sui ${item4?.morse_sui_digest}`,
  },
  {
    id: 5,
    name: "Live GET /api/receipts/[id] returns MATCH",
    passed:
      receipt1.verdict === "MATCH" &&
      receipt3.verdict === "MATCH" &&
      receipt4.verdict === "MATCH",
    evidence: ["05-receipt-1.json", "05-receipt-3.json", "05-receipt-4.json"],
    detail: `item 1 ${receipt1.verdict} (${receipt1.walrus?.bytes} bytes, HTTP ${receipt1.walrus?.httpStatus}); item 3 ${receipt3.verdict} (${receipt3.walrus?.bytes} bytes, HTTP ${receipt3.walrus?.httpStatus}); item 4 ${receipt4.verdict} (${receipt4.walrus?.bytes} bytes, HTTP ${receipt4.walrus?.httpStatus})`,
  },
  {
    id: 6,
    name: "Real Arc USDC unlock confirmed on chain",
    passed:
      unlock1.txHash === "0xbebfb788523078ed9e6718ff34a71c98246c3d132b6c7828299d3564af52c201" &&
      unlockTx.status === "ok" &&
      receipt1.unlockCount >= 1 &&
      unlock4.txHash === "0xfa2db3861b268933ae3ba26219f39aede10abd44ebd1ace4e8a3b1855c23ce56" &&
      unlock4.status === "success" &&
      unlock4.price6 === "200000" &&
      receipt4.unlockCount >= 1,
    evidence: [
      "06-unlock-item-1.json",
      "06-unlock-tx.json",
      "06-unlock-item-4.json",
      "06-unlock-item-4-tx.json",
      "06-unlock-item-4-receipt.json",
      "06-onchain-unlock-check.txt",
      "05-receipt-1.json",
      "05-receipt-4.json",
    ],
    detail: `item 1 buyer 0x246C408BAe6103151981d1a329D4Aa39dE7CDb6e, price ${receipt1.unlockPrice6} (6dp), tx ${unlock1.txHash}, block ${unlockTx.block_number}; item 4 buyer ${unlock4.buyer}, price ${unlock4.price6} (6dp), tx ${unlock4.txHash}, block ${unlock4.blockNumber}`,
  },
  {
    id: 7,
    name: "Unauthorized wallet blocked from the gated thesis",
    passed: stranger.passed === true && stranger.thesisStatus === 403 && stranger.response?.error === "NOT_UNLOCKED",
    evidence: ["07-stranger-403.json"],
    detail: `fresh wallet ${stranger.strangerAddress} received ${stranger.thesisStatus} ${stranger.response?.error}`,
  },
  {
    id: 8,
    name: "Tampered commitment produces HASH_MISMATCH",
    passed:
      tamperPublish.status === "success" &&
      tamperVerify.verdict === "HASH_MISMATCH" &&
      tamperVerify.checks?.walrusMatchesArc === false,
    evidence: ["08-tamper-publish.json", "08-hash-mismatch-independent.json"],
    detail: `tamper item 2 tx ${tamperPublish.txHash}; committed ${tamperPublish.wrongEvidenceHash} while the real blob hashes to ${tamperVerify.walrus?.keccak}`,
  },
  {
    id: 9,
    name: "Simulated Morse failure does not publish or mark verified",
    passed:
      morseFailure.passed === true &&
      morseFailure.itemCountBefore === morseFailure.itemCountAfter &&
      morseFailure.draftRecord?.arcTxHash === null &&
      morseFailure.draftRecord?.itemId === null,
    evidence: ["09-morse-failure.json"],
    detail: `itemCount ${morseFailure.itemCountBefore} → ${morseFailure.itemCountAfter}; status ${morseFailure.job?.status}; arc step ${morseFailure.job?.arc?.state}; no arc tx, no item id, no blob`,
  },
  {
    id: 10,
    name: "Receipt verification re-run after a Next.js restart",
    passed:
      restart.passed === true &&
      restart.item1?.verdict === "MATCH" &&
      restart.item3?.verdict === "MATCH" &&
      restart.item4?.verdict === "MATCH" &&
      restart.tamper?.verdict === "HASH_MISMATCH",
    evidence: ["10-restart-reverify.json"],
    detail: `after restart: item 1 ${restart.item1?.verdict}, item 3 ${restart.item3?.verdict}, item 4 ${restart.item4?.verdict}, tamper item 2 ${restart.tamper?.verdict}`,
  },
];

const allPassed = checks.every((check) => check.passed);

const claims = {
  generatedAt: new Date().toISOString(),
  network: {
    name: "Arc Testnet",
    chainId: deployment.chainId,
    rpc: "https://rpc.testnet.arc.io",
    explorer: "https://explorer.testnet.arc.io",
    usdcErc20: deployment.constructorArgs.usdc,
  },
  contract: {
    address: deployment.address,
    deployTx: deployment.transactionHash,
    deployBlock: deployment.blockNumber,
    deployer: deployment.deployer,
    codeSizeBytes: deployment.codeSizeBytes,
    compiler: deployment.compiler,
    isContract: vaultAddress.is_contract,
    isVerified: vaultAddress.is_verified,
  },
  publishedItems: drafts.map((row) => ({
    itemId: row.item_id,
    draftId: row.id,
    title: row.title,
    evidenceHash: row.evidence_hash,
    thesisHash: row.thesis_hash,
    unlockPrice6: row.unlock_price6,
    morseEntryId: row.morse_entry_id,
    morseRevisionId: row.morse_revision_id,
    walrusBlobId: row.morse_blob_id,
    blobObjectId: row.morse_blob_object_id,
    suiDigest: row.morse_sui_digest,
    readback: {
      httpStatus: row.readback_http_status,
      bytes: row.readback_bytes,
      hash: row.readback_hash,
    },
    arcTxHash: row.arc_tx_hash,
    arcBlock: row.arc_block,
  })),
  tamperItem: {
    itemId: 2,
    title: tamperPublish.title,
    txHash: tamperPublish.txHash,
    blockNumber: tamperPublish.blockNumber,
    committedEvidenceHash: tamperPublish.wrongEvidenceHash,
    walrusBlobId: tamperPublish.walrusBlobId,
    fetchedKeccak: tamperVerify.walrus?.keccak ?? null,
    verdict: tamperVerify.verdict,
  },
  unlock: {
    itemId: 1,
    buyer: "0x246C408BAe6103151981d1a329D4Aa39dE7CDb6e",
    txHash: unlock1.txHash,
    blockNumber: unlockTx.block_number,
    price6: receipt1.unlockPrice6,
    onchainIsUnlocked: true,
  },
  demoUnlock: {
    itemId: 4,
    buyer: unlock4.buyer,
    txHash: unlock4.txHash,
    blockNumber: unlock4.blockNumber,
    price6: unlock4.price6,
    erc20Transfer6: unlock4.erc20Transfer6,
    systemEmitter18: unlock4.systemEmitter18,
    onchainIsUnlocked: unlock4.isUnlockedOnChain,
  },
  acceptance: {
    allPassed,
    passed: checks.filter((check) => check.passed).length,
    total: checks.length,
    checks,
  },
};

writeFileSync(path.join(root, "ops", "claims.json"), JSON.stringify(claims, null, 2) + "\n");

const lines = [];
lines.push("# Acceptance results — Evidence Vault");
lines.push("");
lines.push(`Generated ${claims.generatedAt} from the saved evidence files. All ${checks.length} checks ${allPassed ? "pass" : "did not pass"}.`);
lines.push("");
lines.push("## Live identifiers");
lines.push("");
lines.push("| Field | Value |");
lines.push("| --- | --- |");
lines.push(`| Arc chain ID | ${claims.network.chainId} |`);
lines.push(`| EvidenceVault | \`${claims.contract.address}\` |`);
lines.push(`| Deployment tx | \`${claims.contract.deployTx}\` |`);
lines.push(`| Deployment block | ${claims.contract.deployBlock} |`);
lines.push(`| Deployer / publisher | \`${claims.contract.deployer}\` |`);
lines.push(`| ERC-20 USDC | \`${claims.network.usdcErc20}\` |`);
lines.push(`| Contract verified | ${claims.contract.isVerified ? "yes" : "no"} |`);
lines.push("");
lines.push("## Published items");
lines.push("");
lines.push("| Item | Title | Morse entry | Walrus blob | Arc tx | Block | Price (6dp) |");
lines.push("| --- | --- | --- | --- | --- | --- | --- |");
for (const item of claims.publishedItems) {
  lines.push(
    `| ${item.itemId} | ${item.title} | ${item.morseEntryId} (rev ${item.morseRevisionId}) | \`${item.walrusBlobId}\` | \`${item.arcTxHash}\` | ${item.arcBlock} | ${item.unlockPrice6} |`,
  );
}
lines.push("");
lines.push("Item 2 is a deliberately inconsistent test item, published directly to Arc to exercise the mismatch path. It is not in the application feed.");
lines.push("");
lines.push("## Checklist");
lines.push("");
lines.push("| # | Check | Status | Evidence |");
lines.push("| --- | --- | --- | --- |");
for (const check of checks) {
  lines.push(
    `| ${check.id} | ${check.name} | ${check.passed ? "PASS" : "FAIL"} | ${check.evidence.map((file) => `\`ops/acceptance/${file}\``).join("<br>")} |`,
  );
}
lines.push("");
lines.push("## Check details");
for (const check of checks) {
  lines.push("");
  lines.push(`### ${check.id}. ${check.name} — ${check.passed ? "PASS" : "FAIL"}`);
  lines.push("");
  lines.push(check.detail);
}
lines.push("");
lines.push("## Reproduce the verification");
lines.push("");
lines.push("```sh");
lines.push("cd apps/web");
lines.push("node scripts/verify-receipt.mjs 1   # independent chain + Walrus + local preimage check");
lines.push("node scripts/verify-receipt.mjs 3");
lines.push("node scripts/verify-receipt.mjs 4");
lines.push("node scripts/verify-receipt.mjs 2   # exits 1 with HASH_MISMATCH by design");
lines.push("node scripts/acceptance-stranger.mjs 1");
lines.push("node scripts/acceptance-morse-failure.mjs");
lines.push("node scripts/acceptance-restart.mjs");
lines.push("cd ../..");
lines.push("node scripts/build-report.mjs       # regenerate ops/claims.json and this report");
lines.push("```");
lines.push("");
lines.push("## Notes and limitations");
lines.push("");
lines.push("- Walrus testnet blobs are registered for 53 epochs (the maximum). They are not permanent, and this receipt does not claim permanence.");
lines.push("- The gated thesis is encrypted at rest by the application and released only after the server verifies the on-chain unlock and a transaction receipt. Its bytes are not stored on Walrus; only `thesisHash` is committed on Arc.");
lines.push("- The Arc commitment proves that the published preimage matches the recorded hash. It does not prove that the evidence is true.");
lines.push("- The tamper item is a test fixture. Do not treat it as evidence.");
lines.push("- The app runs from a local SQLite database and a local preimage directory. This deployment is a testnet demonstration, not a production service.");
lines.push("");

writeFileSync(path.join(acceptanceDir, "results.md"), lines.join("\n"));

console.log(
  JSON.stringify(
    {
      allPassed,
      passed: claims.acceptance.passed,
      total: claims.acceptance.total,
      contract: claims.contract.address,
      items: claims.publishedItems.map((item) => item.itemId),
      claims: "ops/claims.json",
      report: "ops/acceptance/results.md",
    },
    null,
    2,
  ),
);
process.exit(allPassed ? 0 : 1);
