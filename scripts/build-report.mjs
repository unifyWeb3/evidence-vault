#!/usr/bin/env node
/**
 * Build the acceptance report and the factual claims registry from the saved
 * public evidence in ops/acceptance/public.
 *
 * This script does not contact the network. It only aggregates artifacts that
 * were captured from the deployed app and public Arc/Walrus endpoints, so the
 * report cannot drift from the evidence files it cites.
 *
 * Usage: node scripts/build-report.mjs
 */
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const publicDir = path.join(root, "ops", "acceptance", "public");

const REPOSITORY_URL = process.env.EV_REPOSITORY_URL ?? "https://github.com/unifyWeb3/evidence-vault";
const LIVE_URL = process.env.EV_BASE_URL ?? "https://evidence-vault-one.vercel.app";
const PUBLIC_ITEMS = [1, 3, 4, 5, 6, 7, 8, 9, 10];

function readJson(file, base = publicDir) {
  return JSON.parse(readFileSync(path.join(base, file), "utf8"));
}

const deployment = readJson("5042002.json", path.join(root, "contracts", "deployments"));
const contract = readJson("01-contract.json");
const itemPublish = readJson("02-item-10-collector-publish.json");
const preimages = readJson("03-preimages.json");
const linkage = readJson("04-linkage.json");
const receiptsCheck = readJson("05-receipts.json");
const unlock = readJson("06-unlock.json");
const stranger = readJson("07-stranger.json");
const tamper = readJson("08-tamper.json");
const morseFailure = readJson("09-morse-failure.json");
const restart = readJson("10-restart.json");
const cliCheck = readJson("cli-verification.json");
const uiVerification = readJson("ui-verification.json");
const proofPage = uiVerification.proofPage ?? null;

const receipts = new Map(
  PUBLIC_ITEMS.map((id) => [id, readJson(`receipt-${id}.json`)]),
);

const items = PUBLIC_ITEMS.map((id) => {
  const receipt = receipts.get(id);
  return {
    itemId: id,
    draftId: receipt.packet?.draftId ?? null,
    title: receipt.title,
    evidenceHash: receipt.arc?.evidenceHash ?? null,
    thesisHash: receipt.arc?.thesisHash ?? null,
    unlockPrice6: receipt.unlockPrice6,
    unlockCount: receipt.unlockCount,
    morseEntryId: receipt.morse?.entryId ?? null,
    morseRevisionId: receipt.morse?.revisionId ?? null,
    walrusBlobId: receipt.arc?.walrusBlobId ?? null,
    suiDigest: receipt.morse?.suiDigest ?? null,
    blobObjectId: receipt.morse?.blobObjectId ?? null,
    walrusBytes: receipt.walrus?.bytes ?? null,
    sourceCards: receipt.packet?.evidence?.length ?? 0,
    arcTxHash: receipt.arc?.txHash ?? null,
    arcBlock: receipt.arc?.blockNumber ?? null,
    readback: receipt.localPreimage ?? null,
    verdict: receipt.verdict,
  };
});

const itemById = new Map(items.map((item) => [item.itemId, item]));
const trackRecord = receipts.get(1)?.trackRecord ?? null;

const checks = [
  {
    id: 1,
    name: "Contract deployed and verified on Arc Testnet",
    passed:
      contract.passed === true &&
      contract.chainId === 5042002 &&
      contract.address.toLowerCase() === deployment.address.toLowerCase() &&
      contract.isVerified === true,
    evidence: ["01-contract.json"],
    detail: `chain ${contract.chainId}; contract ${contract.address}; ${contract.codeBytes} bytes of runtime code; verified ${contract.isVerified}; deploy tx ${contract.creationTx}`,
  },
  {
    id: 2,
    name: "Four research items published through the deployed Live Collector",
    passed:
      itemPublish.passed === true &&
      itemPublish.itemId === 10 &&
      itemPublish.verdict === "MATCH" &&
      Boolean(itemPublish.arcTxHash && itemPublish.walrusBlobId && itemPublish.morseEntryId) &&
      itemPublish.publishedItems?.length === 4 &&
      itemPublish.publishedItems.every(
        (item) => item.verdict === "MATCH" && Boolean(item.arcTxHash && item.walrusBlobId && item.morseEntryId),
      ) &&
      items.every((item) => item.verdict === "MATCH"),
    evidence: [
      "02-item-10-collector-publish.json",
      "ui/publish-live-filled.png",
      "ui/publish-live-success.png",
      "ui/receipt-new-verified.png",
    ],
    detail: `items ${itemPublish.publishedItems?.map((item) => item.itemId).join(", ")} published through the Live Collector: item ${itemPublish.itemId} draft ${itemPublish.draftId}, Walrus blob ${itemPublish.walrusBlobId}, Morse entry ${itemPublish.morseEntryId}, Arc tx ${itemPublish.arcTxHash} at block ${itemPublish.arcBlock}, ${itemPublish.sourceCards} captured sources, receipt ${itemPublish.verdict}`,
  },
  {
    id: 3,
    name: "Exact original preimage persisted and recoverable from Walrus",
    passed:
      preimages.passed === true &&
      preimages.items.length === PUBLIC_ITEMS.length &&
      preimages.items.every((entry) => entry.passed === true),
    evidence: ["03-preimages.json", ...PUBLIC_ITEMS.map((id) => `receipt-${id}.json`)],
    detail: preimages.items
      .map(
        (entry) =>
          `item ${entry.itemId}: ${entry.fetchedBytes} bytes, HTTP ${entry.httpStatus}, keccak ${entry.fetchedKeccak}`,
      )
      .join("; "),
  },
  {
    id: 4,
    name: "Morse entry, Walrus blob, and Sui digest linked to the Arc item",
    passed:
      linkage.passed === true &&
      linkage.items.length === PUBLIC_ITEMS.length &&
      linkage.items.every((entry) => entry.passed === true),
    evidence: ["04-linkage.json", ...PUBLIC_ITEMS.map((id) => `receipt-${id}.json`)],
    detail: linkage.items
      .map(
        (entry) =>
          `item ${entry.itemId}: entry ${entry.morseEntryId}, revision ${entry.revisionId}, blob ${entry.blobId}, Sui ${entry.suiDigest}`,
      )
      .join("; "),
  },
  {
    id: 5,
    name: "Live GET /api/receipts/[id] returns MATCH for every app item",
    passed:
      receiptsCheck.passed === true &&
      receiptsCheck.items.length === PUBLIC_ITEMS.length &&
      receiptsCheck.items.every((entry) => entry.verdict === "MATCH"),
    evidence: ["05-receipts.json", ...PUBLIC_ITEMS.map((id) => `receipt-${id}.json`)],
    detail: receiptsCheck.items
      .map((entry) => `item ${entry.itemId}: ${entry.verdict}, ${entry.sourceCards} source cards, ${entry.trackRecord?.published ?? "?"} creator publications`)
      .join("; "),
  },
  {
    id: 6,
    name: "Real Arc USDC unlock confirmed on chain",
    passed:
      unlock.passed === true &&
      unlock.status === "success" &&
      unlock.isUnlocked === true &&
      unlock.price6 === "200000" &&
      unlock.unlockCount >= 1,
    evidence: ["06-unlock.json", "receipt-4.json"],
    detail: `item ${unlock.itemId}: buyer ${unlock.buyer} paid ${unlock.price6} (6dp) in tx ${unlock.txHash} at block ${unlock.blockNumber}; isUnlocked ${unlock.isUnlocked}; unlockCount ${unlock.unlockCount}`,
  },
  {
    id: 7,
    name: "Unauthorized wallet blocked from the gated thesis",
    passed:
      stranger.passed === true &&
      stranger.thesisStatus === 403 &&
      stranger.response?.error === "NOT_UNLOCKED",
    evidence: ["07-stranger.json"],
    detail: `fresh wallet ${stranger.strangerAddress} received ${stranger.thesisStatus} ${stranger.response?.error}`,
  },
  {
    id: 8,
    name: "Tampered commitment produces HASH_MISMATCH",
    passed:
      tamper.passed === true &&
      tamper.verdict === "HASH_MISMATCH" &&
      tamper.committed !== tamper.fetchedKeccak,
    evidence: ["08-tamper.json", "08-tamper-receipt.json"],
    detail: `item 2 commits ${tamper.committed} while the Walrus preimage hashes to ${tamper.fetchedKeccak}; receipt verdict ${tamper.verdict}`,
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
    detail: `itemCount ${morseFailure.itemCountBefore} → ${morseFailure.itemCountAfter}; status ${morseFailure.job?.status}; arc step ${morseFailure.job?.arc?.state}; no Arc tx, no item id, no Morse blob`,
  },
  {
    id: 10,
    name: "Receipt verification re-run against the public deployment after restart",
    passed:
      restart.passed === true &&
      restart.item1?.verdict === "MATCH" &&
      restart.item3?.verdict === "MATCH" &&
      restart.item4?.verdict === "MATCH" &&
      restart.item7?.verdict === "MATCH" &&
      restart.item8?.verdict === "MATCH" &&
      restart.item9?.verdict === "MATCH" &&
      restart.item10?.verdict === "MATCH" &&
      restart.tamper?.verdict === "HASH_MISMATCH",
    evidence: ["10-restart.json"],
    detail: `after restart: items 1, 3, 4, 7, 8, 9, 10 ${[restart.item1, restart.item3, restart.item4, restart.item7, restart.item8, restart.item9, restart.item10].map((entry) => entry?.verdict).join("/")}, tamper item 2 ${restart.tamper?.verdict}`,
  },
  {
    id: 11,
    name: "Walletless proof sheet re-verifies without an account",
    passed:
      proofPage?.passed === true &&
      proofPage.itemId === 9 &&
      proofPage.verdict === "MATCH" &&
      proofPage.checks === 4 &&
      proofPage.checksPassed === 4 &&
      proofPage.sameOriginApiRequests === 0 &&
      proofPage.tamperVerdict === "HASH_MISMATCH",
    evidence: ["ui-verification.json", "ui/verify-9.png", "ui/verify-2-mismatch.png"],
    detail: proofPage
      ? `item ${proofPage.itemId}: ${proofPage.verdict} with ${proofPage.checksPassed}/${proofPage.checks} checks, ${proofPage.sameOriginApiRequests} same-origin API calls, ${proofPage.arcRpcRequests} Arc RPC calls, ${proofPage.walrusRequests} Walrus fetch; mismatch fixture item ${proofPage.tamperItemId} returned ${proofPage.tamperVerdict}`
      : "proof page evidence missing",
  },
];

const allPassed = checks.every((check) => check.passed);

const cliOk =
  cliCheck.passed === true &&
  ["1", "4", "5", "6", "7", "8", "9", "10"].every((id) => {
    const run = cliCheck.runs.find((entry) => entry.itemId === id);
    return run?.verdict === "MATCH" && run?.exitCode === 0;
  }) &&
  cliCheck.runs.find((entry) => entry.itemId === "2")?.verdict === "HASH_MISMATCH" &&
  cliCheck.runs.find((entry) => entry.itemId === "2")?.exitCode === 1 &&
  cliCheck.runs.find((entry) => entry.itemId === "999999")?.verdict === "ITEM_NOT_FOUND" &&
  cliCheck.runs.find((entry) => entry.itemId === "999999")?.exitCode === 1;

const uiResults = uiVerification.results ?? [];
const uiOk =
  uiVerification.passed === true &&
  uiResults.length >= 3 &&
  uiResults.every((entry) => {
    const expected = entry.itemId === 2 ? "HASH_MISMATCH" : "MATCH";
    return (
      entry.badge === expected &&
      entry.sameOriginApiRequestsDuringVerification === 0 &&
      entry.arcRpcRequests >= 1 &&
      entry.walrusRequests >= 1
    );
  }) &&
  uiVerification.collector?.collectorVisible === true &&
  uiVerification.collector?.rawTabVisible === true &&
  uiVerification.tamperLab?.passed === true &&
  proofPage?.passed === true;
const uiItem = (id) => uiResults.find((entry) => entry.itemId === id) ?? null;

const demoFile = path.join(root, "ops", "demo", "demo.json");
const demo = existsSync(demoFile) ? readJson("demo.json", path.join(root, "ops", "demo")) : null;

const claims = {
  generatedAt: new Date().toISOString(),
  phase: "3",
  links: {
    repository: REPOSITORY_URL,
    liveApp: LIVE_URL,
  },
  network: {
    name: "Arc Testnet",
    chainId: deployment.chainId,
    rpc: "https://rpc.testnet.arc.io",
    explorer: "https://explorer.testnet.arc.io",
    walrusAggregator: "https://aggregator.walrus-testnet.walrus.space",
    usdcErc20: deployment.constructorArgs.usdc,
  },
  contract: {
    address: deployment.address,
    deployTx: deployment.transactionHash,
    deployBlock: deployment.blockNumber,
    deployer: deployment.deployer,
    codeSizeBytes: deployment.codeSizeBytes,
    compiler: deployment.compiler,
    isContract: contract.isContract,
    isVerified: contract.isVerified,
  },
  publishedItems: items,
  creatorTrackRecord: trackRecord,
  tamperItem: {
    itemId: tamper.itemId,
    committedEvidenceHash: tamper.committed,
    fetchedKeccak: tamper.fetchedKeccak,
    verdict: tamper.verdict,
  },
  unlock: {
    itemId: unlock.itemId,
    buyer: unlock.buyer,
    txHash: unlock.txHash,
    blockNumber: unlock.blockNumber,
    price6: unlock.price6,
    unlockCount: unlock.unlockCount,
    onchainIsUnlocked: unlock.isUnlocked,
  },
  browserVerification: {
    itemId: 9,
    verdict: uiItem(9)?.badge ?? null,
    steps: uiItem(9)?.steps ?? null,
    ledgerRows: uiItem(9)?.ledgerRows ?? null,
    sourceCards: uiItem(9)?.sourceCards ?? null,
    sameOriginApiRequests: uiItem(9)?.sameOriginApiRequestsDuringVerification ?? null,
    arcRpcRequests: uiItem(9)?.arcRpcRequests ?? null,
    walrusRequests: uiItem(9)?.walrusRequests ?? null,
    rawJsonToggles: uiItem(9)?.rawToggle ?? null,
    tamperLab: uiVerification.tamperLab ?? null,
    results: uiResults.map((entry) => ({
      itemId: entry.itemId,
      verdict: entry.badge,
      steps: entry.steps,
      ledgerRows: entry.ledgerRows,
      sourceCards: entry.sourceCards,
      sameOriginApiRequests: entry.sameOriginApiRequestsDuringVerification,
      arcRpcRequests: entry.arcRpcRequests,
      walrusRequests: entry.walrusRequests,
    })),
    collector: uiVerification.collector ?? null,
    screenshots: [
      "ui/receipt9-verified.png",
      "ui/receipt9-tamper-mismatch.png",
      "ui/verify-9.png",
      "ui/home-phase3.png",
    ],
  },
  proofPage,
  cliVerification: {
    passed: cliOk,
    script: "scripts/verify-item.mjs",
    runs: cliCheck.runs.map((run) => ({
      itemId: run.itemId,
      verdict: run.verdict,
      exitCode: run.exitCode,
      output: run.output,
    })),
  },
  demo,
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
lines.push(
  `Generated ${claims.generatedAt} from public evidence captured against the deployed app, Arc RPC, the Walrus aggregator, and the Arc explorer. ${claims.acceptance.passed}/${checks.length} checks pass.`,
);
lines.push("");
lines.push("## Public identifiers");
lines.push("");
lines.push("| Field | Value |");
lines.push("| --- | --- |");
lines.push(`| Repository | ${REPOSITORY_URL} |`);
lines.push(`| Live app | ${LIVE_URL} |`);
lines.push(`| Arc chain ID | ${claims.network.chainId} |`);
lines.push(`| EvidenceVault | \`${claims.contract.address}\` |`);
lines.push(`| Deployment tx | \`${claims.contract.deployTx}\` |`);
lines.push(`| Deployment block | ${claims.contract.deployBlock} |`);
lines.push(`| Deployer / publisher | \`${claims.contract.deployer}\` |`);
lines.push(`| ERC-20 USDC | \`${claims.network.usdcErc20}\` |`);
lines.push(`| Contract verified | ${claims.contract.isVerified ? "yes" : "no"} |`);
lines.push(`| Independent CLI | ${cliOk ? "PASS" : "FAIL"} — \`scripts/verify-item.mjs\` |`);
lines.push(`| Browser verifier | ${uiOk ? "PASS" : "FAIL"} — ${claims.browserVerification.steps}/6 steps, ${claims.browserVerification.sameOriginApiRequests} same-origin API calls |`);
lines.push("");
lines.push("## Published items");
lines.push("");
lines.push("| Item | Title | Evidence hash | Morse | Walrus blob | Arc tx | Block | Price (6dp) | Sources |");
lines.push("| --- | --- | --- | --- | --- | --- | --- | --- | --- |");
for (const item of items) {
  lines.push(
    `| ${item.itemId} | ${item.title} | \`${item.evidenceHash}\` | ${item.morseEntryId} (rev ${item.morseRevisionId}) | \`${item.walrusBlobId}\` | \`${item.arcTxHash}\` | ${item.arcBlock} | ${item.unlockPrice6} | ${item.sourceCards} |`,
  );
}
lines.push("");
lines.push(
  "Item 2 is a deliberately inconsistent test item, published directly to Arc to exercise the mismatch path. It is not in the application feed.",
);
lines.push("");
if (trackRecord) {
  lines.push(
    `Creator track record read from vault state: ${trackRecord.published} published, ${trackRecord.unlocks} unlocks, ${trackRecord.earned6} earned (6dp). Latest items: ${trackRecord.latest.map((entry) => entry.itemId).join(", ")}.`,
  );
  lines.push("");
}
lines.push("## Checklist");
lines.push("");
lines.push("| # | Check | Status | Public evidence |");
lines.push("| --- | --- | --- | --- |");
for (const check of checks) {
  lines.push(
    `| ${check.id} | ${check.name} | ${check.passed ? "PASS" : "FAIL"} | ${check.evidence.map((file) => `\`ops/acceptance/public/${file}\``).join("<br>")} |`,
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
lines.push("## Independent CLI verification");
lines.push("");
lines.push(
  "`scripts/verify-item.mjs <itemId>` reads Arc and Walrus directly, recomputes `keccak256`, and requires no API keys or app server. Exit code is 0 only on `MATCH`.",
);
lines.push("");
lines.push("| Item | Verdict | Exit |");
lines.push("| --- | --- | --- |");
for (const run of cliCheck.runs) {
  lines.push(`| ${run.itemId} | ${run.verdict} | ${run.exitCode} |`);
}
lines.push("");
lines.push("## Browser-direct verification");
lines.push("");
lines.push(
  `“Re-verify Live” ran in the browser on the public deployment and never called the Evidence Vault backend.`,
);
lines.push("");
lines.push("| Item | Verdict | Steps | Same-origin API calls | Arc RPC | Walrus | Ledger rows | Source cards |");
lines.push("| --- | --- | --- | --- | --- | --- | --- | --- |");
for (const entry of claims.browserVerification.results) {
  lines.push(
    `| ${entry.itemId} | ${entry.verdict} | ${entry.steps} | ${entry.sameOriginApiRequests} | ${entry.arcRpcRequests} | ${entry.walrusRequests} | ${entry.ledgerRows} | ${entry.sourceCards} |`,
  );
}
lines.push("");
lines.push(
  `Evidence: \`ops/acceptance/public/ui-verification.json\`, ${claims.browserVerification.screenshots.map((file) => `\`ops/acceptance/public/${file}\``).join(", ")}.`,
);
lines.push("");
lines.push("## Walletless proof sheet");
lines.push("");
lines.push(
  "`/verify/<id>` renders outside the app shell: no wallet, no account, and no same-origin API call. It runs four named checks against Arc and Walrus and recomputes the hash in the browser.",
);
lines.push("");
if (proofPage) {
  lines.push("| Field | Value |");
  lines.push("| --- | --- |");
  lines.push(`| Item | ${proofPage.itemId} |`);
  lines.push(`| Verdict | ${proofPage.verdict} |`);
  lines.push(`| Checks passed | ${proofPage.checksPassed} / ${proofPage.checks} |`);
  lines.push(`| Same-origin API calls | ${proofPage.sameOriginApiRequests} |`);
  lines.push(`| Arc RPC calls | ${proofPage.arcRpcRequests} |`);
  lines.push(`| Walrus fetches | ${proofPage.walrusRequests} |`);
  lines.push(
    `| Mismatch fixture (item ${proofPage.tamperItemId}) | ${proofPage.tamperVerdict}, ${proofPage.tamperChecksPassed} / ${proofPage.checks} checks |`,
  );
} else {
  lines.push("Proof sheet evidence is missing from `ui-verification.json`.");
}
lines.push("");
lines.push("## Reproduce the verification");
lines.push("");
lines.push("```sh");
lines.push("export EV_BASE_URL=https://evidence-vault-one.vercel.app");
lines.push("node scripts/verify-item.mjs 1");
lines.push("node scripts/verify-item.mjs 4");
lines.push("node scripts/verify-item.mjs 5");
lines.push("node scripts/verify-item.mjs 6");
lines.push("node scripts/verify-item.mjs 7");
lines.push("node scripts/verify-item.mjs 8");
lines.push("node scripts/verify-item.mjs 9");
lines.push("node scripts/verify-item.mjs 10");
lines.push("node scripts/verify-item.mjs 2       # exits 1 with HASH_MISMATCH by design");
lines.push("node scripts/verify-item.mjs 999999  # exits 1 with ITEM_NOT_FOUND");
lines.push("node apps/web/scripts/acceptance-stranger.mjs 1");
lines.push("node apps/web/scripts/acceptance-morse-failure.mjs");
lines.push("node apps/web/scripts/acceptance-restart.mjs");
lines.push("node apps/web/scripts/capture-public-acceptance.mjs");
lines.push("node scripts/build-report.mjs        # regenerate ops/claims.json and this report");
lines.push("```");
lines.push("");
lines.push("## Notes and limitations");
lines.push("");
lines.push(
  "- Walrus testnet blobs are registered for 53 epochs (the maximum). They are not permanent, and this receipt does not claim permanence.",
);
lines.push(
  "- The gated thesis is encrypted at rest by the application and released only after the server verifies the on-chain unlock and a transaction receipt. Its bytes are not stored on Walrus; only `thesisHash` is committed on Arc.",
);
lines.push(
  "- The Arc commitment proves that the published preimage matches the recorded hash. It does not prove that the evidence is true.",
);
lines.push(
  "- The app persists SQLite snapshots to a private Vercel Blob so state survives cold starts and redeploys. It is still a single-writer testnet demonstration, not a horizontally scaled service.",
);
lines.push("- The tamper item is a test fixture. Do not treat it as evidence.");
lines.push("");

writeFileSync(path.join(root, "ops", "acceptance", "results.md"), lines.join("\n"));

// ---------------------------------------------------------------------------
// Submission sheet — every number below comes from the claims registry above.
// ---------------------------------------------------------------------------
const submission = [];
const short = (value) => (value ? `${value.slice(0, 10)}…${value.slice(-6)}` : "—");
const priceUsdc = (price6) => {
  const value = BigInt(price6);
  const whole = value / 1_000_000n;
  const frac = (value % 1_000_000n).toString().padStart(6, "0").replace(/0+$/, "");
  return frac.length > 0 ? `${whole}.${frac}` : `${whole}`;
};

submission.push("# Submission — Evidence Vault");
submission.push("");
submission.push(
  `Generated ${claims.generatedAt} from the public acceptance evidence in \`ops/acceptance/public/\`. Every identifier, hash, count, and duration below is copied from \`ops/claims.json\`.`,
);
submission.push("");
submission.push("## Fields");
submission.push("");
submission.push("| Field | Value |");
submission.push("| --- | --- |");
submission.push("| Project name | Evidence Vault |");
submission.push(
  "| Tagline | Research and market calls with a public preimage: exact evidence bytes on Walrus, `keccak256` commitment on Arc, USDC-gated thesis. |",
);
submission.push("| Challenge | Canteen Arc + Walrus Challenge |");
submission.push(`| Network | Arc Testnet (\`${claims.network.chainId}\`) + Walrus Testnet |`);
submission.push(`| Contract | \`${claims.contract.address}\` |`);
submission.push(`| Deployment tx | \`${claims.contract.deployTx}\` |`);
submission.push(
  `| Explorer | ${claims.network.explorer}/address/${claims.contract.address} |`,
);
submission.push(`| Contract verified | ${claims.contract.isVerified ? "yes" : "no"} (Blockscout) |`);
submission.push(`| Repository URL | ${REPOSITORY_URL} |`);
submission.push(`| Live app URL | ${LIVE_URL} |`);
submission.push(
  `| Proof sheet | ${LIVE_URL}/verify/9 (no wallet, no account, no same-origin API call) |`,
);
submission.push(
  `| Live-ingested items | items ${itemPublish.publishedItems?.map((item) => item.itemId).join(", ")} via the Live Collector; representative item ${itemPublish.itemId} — ${itemPublish.title} (Arc tx \`${itemPublish.arcTxHash}\`, Morse entry ${itemPublish.morseEntryId}) |`,
);
if (demo) {
  const codec = String(demo.codec ?? "").toUpperCase() === "H264" ? "H.264" : String(demo.codec ?? "").toUpperCase();
  const narration = demo.audio
    ? `, ${String(demo.audio.codec ?? "").toUpperCase()} narration (${demo.audio.channels} ch, ${Number(demo.audio.sampleRate) / 1000} kHz)`
    : "";
  submission.push(
    `| Demo video | \`${demo.file}\` — ${demo.durationSeconds} s, ${demo.width}×${demo.height}, ${codec}${narration}, ${demo.bytes.toLocaleString("en-US")} bytes |`,
  );
  submission.push(`| Demo video SHA-256 | \`${demo.sha256}\` |`);
} else {
  submission.push("| Demo video | `ops/demo/evidence-vault-demo.mp4` (metadata pending) |");
}
submission.push(`| Acceptance report | \`ops/acceptance/results.md\` — ${claims.acceptance.passed} / ${claims.acceptance.total} PASS |`);
submission.push("| Claims registry | `ops/claims.json` |");
submission.push("");
submission.push("## Published items");
submission.push("");
submission.push("| Item | Title | Evidence bytes | Price | Publish tx | Sources |");
submission.push("| --- | --- | --- | --- | --- | --- |");
for (const item of items) {
  submission.push(
    `| ${item.itemId} | ${item.title} | ${item.walrusBytes?.toLocaleString("en-US") ?? "—"} | ${priceUsdc(item.unlockPrice6)} USDC | \`${item.arcTxHash}\` | ${item.sourceCards} |`,
  );
}
submission.push("");
submission.push(
  `Item ${claims.tamperItem.itemId} is a tamper fixture with a deliberately wrong \`evidenceHash\`; the verifier returns \`${claims.tamperItem.verdict}\`. It is excluded from the application feed.`,
);
submission.push("");
submission.push(
  `A real unlock is on chain for item ${claims.unlock.itemId}: buyer \`${claims.unlock.buyer}\` paid ${priceUsdc(claims.unlock.price6)} USDC in tx \`${claims.unlock.txHash}\` at block ${claims.unlock.blockNumber}.`,
);
submission.push("");
submission.push("## What the demo shows");
submission.push("");
submission.push(
  "1. The Phase 3 landing page: contract-backed counters, the live vault table with category, source count, byte size, creator score, and a live `VERIFIED MATCH` badge.",
);
submission.push(
  "2. A receipt with the evidence source cards above the four-row cryptographic ledger, structured capture values, and the creator track record read from Arc state.",
);
submission.push(
  "3. **Re-verify Live** on a receipt and the standalone **proof sheet** at `/verify/9`: `eth_chainId`, `getItem`, the Walrus blob, a local `keccak256` recompute, and a `MATCH` verdict with no wallet, account, or backend call.",
);
submission.push(
  "4. The **Tamper Lab**: five named probes run locally. The control must match, four attacks must not, and the summary reads `4 / 4 attacks refused`. Then one byte of the fetched blob is edited in place, the browser recomputes `keccak256`, and the verdict flips to `HASH_MISMATCH`; reset restores `VERIFIED MATCH`.",
);
submission.push(
  "5. **Judge Demo Mode** on `/publish`: one click starts a custodial session, and the Live Collector turns an Arc transaction, an Arc address, or an HTTPS source into a structured packet. The demo shows items 7–10 already published through this path.",
);
submission.push(
  `6. Item ${itemPublish.itemId}, its ${itemPublish.sourceCards} captured sources, and the tamper fixture returning \`HASH_MISMATCH\`.`,
);
submission.push("7. The independent CLI verifier output for matching items and for the tampered item.");
submission.push("");
submission.push("## Zero-trust verification");
submission.push("");
submission.push(
  `Browser: ${claims.browserVerification.results.map((entry) => `item ${entry.itemId} ${entry.verdict} in ${entry.steps} steps`).join(", ")}. Same-origin \`/api/\` calls during verification: ${claims.browserVerification.results.map((entry) => entry.sameOriginApiRequests).join(", ")}.`,
);
if (proofPage) {
  submission.push(
    `Proof sheet: item ${proofPage.itemId} returned ${proofPage.verdict} across ${proofPage.checks} checks with ${proofPage.sameOriginApiRequests} same-origin \`/api/\` calls; the mismatch fixture item ${proofPage.tamperItemId} returned ${proofPage.tamperVerdict}.`,
  );
}
submission.push("");
submission.push("| CLI run | Verdict | Exit code |");
submission.push("| --- | --- | --- |");
for (const run of cliCheck.runs) {
  submission.push(`| \`node scripts/verify-item.mjs ${run.itemId}\` | ${run.verdict} | ${run.exitCode} |`);
}
submission.push("");
submission.push("## Phase 3 architecture");
submission.push("");
submission.push(
  "- **Persistent state.** SQLite lives on the function's local disk and is snapshotted to a private Vercel Blob after every mutation; each cold start hydrates the newest snapshot. This survives restarts and redeploys; it is still single-writer.",
);
submission.push(
  "- **Live collector.** `/publish` keeps the raw JSON mode and adds a *Collect Live Evidence* tab. The server fetches the target (Arc receipt, logs, balance, block number, or URL content), formats a canonical evidence packet with `capturedAt` timestamps and source URLs, and feeds the existing `serializeEvidence()` → Morse (`--epochs 53`) → Walrus readback → Arc `publishItem` pipeline.",
);
submission.push(
  "- **Wallet publish.** The server prepares and pins the evidence, returns the exact `publishItem` arguments, and the publisher's EVM wallet signs the transaction on Arc 5042002. `POST /api/publish { draftId, txHash }` confirms the receipt, checks the signer and hashes, and links the item.",
);
submission.push(
  "- **Judge Demo Mode.** `POST /api/auth/judge` is gated on `JUDGE_DEMO_MODE=1` and creates a custodial session on the publisher key, so a reviewer can run the full collector → Morse/Walrus → Arc pipeline without a wallet or testnet USDC.",
);
submission.push(
  "- **Browser verifier and Tamper Lab.** The receipt page's *Re-verify Live* button calls `https://rpc.testnet.arc.io` and `https://aggregator.walrus-testnet.walrus.space/v1/blobs/<blobId>` directly from the browser and recomputes `keccak256` locally. The Tamper Lab edits the fetched blob in place and recomputes again, with no backend call.",
);
submission.push(
  "- **CLI verifier.** `scripts/verify-item.mjs <itemId>` does the same reads with no API keys and no app server, printing `MATCH`, `HASH_MISMATCH`, or `ITEM_NOT_FOUND` and exiting non-zero on any failure.",
);
submission.push("");
submission.push("## Verification commands");
submission.push("");
submission.push("```sh");
submission.push(`export EV_BASE_URL=${LIVE_URL}`);
submission.push("node scripts/verify-item.mjs 1");
submission.push("node scripts/verify-item.mjs 4");
submission.push("node scripts/verify-item.mjs 5");
submission.push("node scripts/verify-item.mjs 6");
submission.push("node scripts/verify-item.mjs 7");
submission.push("node scripts/verify-item.mjs 8");
submission.push("node scripts/verify-item.mjs 9");
submission.push("node scripts/verify-item.mjs 10");
submission.push("node scripts/verify-item.mjs 2       # exits 1 with HASH_MISMATCH by design");
submission.push("node scripts/verify-item.mjs 999999  # exits 1 with ITEM_NOT_FOUND");
submission.push("node apps/web/scripts/acceptance-stranger.mjs 1");
submission.push("node apps/web/scripts/acceptance-morse-failure.mjs");
submission.push("node apps/web/scripts/acceptance-restart.mjs");
submission.push("node apps/web/scripts/capture-public-acceptance.mjs");
submission.push("node scripts/build-report.mjs        # regenerates ops/claims.json, this file, and the report");
submission.push("```");
submission.push("");
submission.push("## Scope and limitations");
submission.push("");
submission.push(
  "- Testnet only: Arc Testnet and Walrus Testnet. Nothing here is audited, and the tokens are worthless.",
);
submission.push(
  "- Walrus testnet blobs are registered for 53 epochs (the maximum). They are not permanent.",
);
submission.push(
  "- A `MATCH` proves the bytes match the commitment. It does not prove the evidence is true.",
);
submission.push(
  "- The gated thesis is encrypted at rest and released only after an on-chain unlock is confirmed for that wallet.",
);
submission.push("");

writeFileSync(path.join(root, "ops", "submission.md"), submission.join("\n"));

console.log(
  JSON.stringify(
    {
      allPassed,
      passed: claims.acceptance.passed,
      total: claims.acceptance.total,
      contract: claims.contract.address,
      items: items.map((item) => item.itemId),
      cliOk,
      uiOk,
      demo: demo ? `${demo.durationSeconds}s` : null,
      claims: "ops/claims.json",
      report: "ops/acceptance/results.md",
    },
    null,
    2,
  ),
);
process.exit(allPassed && cliOk && uiOk ? 0 : 1);
