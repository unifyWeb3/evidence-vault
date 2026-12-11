#!/usr/bin/env node
/**
 * Acceptance check 10: receipt verification still passes after the Next.js
 * production server is restarted. Run this immediately after starting a fresh
 * `next start`; it reads only the live API and Arc/Walrus.
 *
 * Usage: node scripts/acceptance-restart.mjs
 */
const base = process.env.EV_BASE_URL ?? "http://127.0.0.1:3000";

async function receipt(itemId) {
  const response = await fetch(`${base}/api/receipts/${itemId}`, { cache: "no-store" });
  const body = await response.json();
  return {
    httpStatus: response.status,
    verdict: body.verdict,
    arcTxHash: body.arc?.txHash ?? null,
    arcBlock: body.arc?.blockNumber ?? null,
    evidenceHash: body.arc?.evidenceHash ?? null,
    walrusHttpStatus: body.walrus?.httpStatus ?? null,
    walrusBytes: body.walrus?.bytes ?? null,
    recomputedHash: body.recompute?.hash ?? null,
    errorCode: body.error?.code ?? null,
  };
}

const item1 = await receipt(1);
const item3 = await receipt(3);
const item4 = await receipt(4);
const item7 = await receipt(7);
const item8 = await receipt(8);
const item9 = await receipt(9);
const item10 = await receipt(10);
const tamper = await receipt(2);

const passed =
  item1.verdict === "MATCH" &&
  item3.verdict === "MATCH" &&
  item4.verdict === "MATCH" &&
  item7.verdict === "MATCH" &&
  item8.verdict === "MATCH" &&
  item9.verdict === "MATCH" &&
  item10.verdict === "MATCH" &&
  tamper.verdict === "HASH_MISMATCH";

console.log(
  JSON.stringify(
    {
      check: "10 - receipt verification re-run after Next.js restart",
      passed,
      at: new Date().toISOString(),
      base,
      item1,
      item3,
      item4,
      item7,
      item8,
      item9,
      item10,
      tamper,
    },
    null,
    2,
  ),
);
process.exit(passed ? 0 : 1);
