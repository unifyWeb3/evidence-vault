"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { BrandMark } from "@/components/ui/BrandMark";
import { useLiveVerification, type LiveStep, type LiveVerdict } from "./LiveVerifier";

const WALRUS_AGGREGATOR = "https://aggregator.walrus-testnet.walrus.space";
const ARC_VAULT_ADDRESS = "0xb3C39e0507c1F73dFC96fc3711724a246d82403B";
const ARC_EXPLORER = "https://explorer.testnet.arc.io";

const VERDICT_LABEL: Record<LiveVerdict, string> = {
  MATCH: "Match",
  HASH_MISMATCH: "Hash mismatch",
  PREIMAGE_UNAVAILABLE: "Preimage unavailable",
  ARC_UNREACHABLE: "Arc unreachable",
  ITEM_NOT_FOUND: "Item not found",
};

const VERDICT_NOTE: Record<LiveVerdict, string> = {
  MATCH:
    "All four checks pass. The exact bytes Walrus served hash to the commitment stored on Arc.",
  HASH_MISMATCH:
    "The bytes Walrus served do not hash to the commitment stored on Arc. Something changed, or this item was published as a mismatch fixture.",
  PREIMAGE_UNAVAILABLE:
    "Walrus did not return the preimage for the blob ID stored on Arc, so the commitment cannot be checked.",
  ARC_UNREACHABLE:
    "The Arc RPC could not be reached from this browser, so no verdict can be issued.",
  ITEM_NOT_FOUND: "The vault contract returned no item for this ID.",
};

const CHECKS: Array<{
  id: string;
  label: string;
  formula: (itemId: string) => string;
  steps: string[];
}> = [
  {
    id: "read",
    label: "Read the commitment from Arc",
    formula: (itemId) => `eth_chainId → 5042002 · eth_call getItem(${itemId})`,
    steps: ["chain", "arc", "decode"],
  },
  {
    id: "fetch",
    label: "Fetch the preimage from Walrus",
    formula: () => "GET /v1/blobs/<blobId> · direct, no proxy",
    steps: ["walrus"],
  },
  {
    id: "hash",
    label: "Recompute keccak256 locally",
    formula: () => "computed = keccak256(exact bytes)",
    steps: ["hash"],
  },
  {
    id: "compare",
    label: "Compare with the on-chain commitment",
    formula: () => "computed == evidenceHash",
    steps: ["compare"],
  },
];

function shortAddress(value: string): string {
  if (value.length <= 14) return value;
  return `${value.slice(0, 6)}…${value.slice(-4)}`;
}

function formatTimestamp(seconds: number): string {
  return new Date(seconds * 1000).toISOString().replace(".000Z", "Z");
}

function rollup(steps: LiveStep[], ids: string[]): LiveStep["state"] {
  const subset = steps.filter((step) => ids.includes(step.id));
  if (subset.some((step) => step.state === "failed")) return "failed";
  if (subset.length > 0 && subset.every((step) => step.state === "done")) return "done";
  if (subset.some((step) => step.state === "active")) return "active";
  return "idle";
}

export function ProofSheet({ itemId }: { itemId: string }) {
  const live = useLiveVerification(itemId);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void live.run();
  }, [live]);

  const { detail, verdict, running, error, checkedAt } = live;
  const compares =
    detail.computedHash !== null &&
    detail.evidenceHash !== null &&
    detail.computedHash.toLowerCase() === detail.evidenceHash.toLowerCase();

  const observed = (id: string): string => {
    if (id === "read") {
      if (detail.creator && detail.publishedAt !== null) {
        return `creator ${shortAddress(detail.creator)} · published ${formatTimestamp(detail.publishedAt)}`;
      }
      return "reading contract state";
    }
    if (id === "fetch") {
      return detail.bytes !== null
        ? `HTTP 200 · ${detail.bytes.toLocaleString("en-US")} bytes`
        : "fetching the blob";
    }
    if (id === "hash") {
      return detail.computedHash ?? "hashing the fetched bytes";
    }
    return detail.evidenceHash !== null && detail.computedHash !== null
      ? `${compares ? "true" : "false"} · ${compares ? "hashes agree" : "hashes differ"}`
      : "waiting for both hashes";
  };

  const label = verdict ? VERDICT_LABEL[verdict] : running ? "Verifying" : "Ready";
  const note = verdict ? VERDICT_NOTE[verdict] : "Four checks, run in this browser.";

  return (
    <div className="proof-page">
      <header className="proof-top">
        <Link className="proof-brand" href="/" aria-label="Evidence Vault home">
          <BrandMark />
          <span>Evidence Vault</span>
        </Link>
        <span className="proof-top-meta">Proof sheet · Arc Testnet 5042002</span>
      </header>

      <p className="proof-kicker">Independent verification</p>
      <h1 className="proof-title">
        {detail.title ?? `Evidence item #${itemId}`}
      </h1>
      <p className="proof-lede">
        No wallet. No account. No Evidence Vault API. This page reads the commitment from Arc and
        the preimage from Walrus in your browser, then recomputes <span className="mono">keccak256</span>{" "}
        from the exact bytes it received.
      </p>

      <section
        className={`proof-verdict${
          verdict === "MATCH" ? " is-match" : verdict ? " is-mismatch" : running ? " is-running" : ""
        }`}
        aria-live="polite"
      >
        <div className="proof-verdict-copy">
          <span className="proof-verdict-label">{label}</span>
          <p>{note}</p>
        </div>
        <span className="proof-verdict-raw mono" data-verdict={verdict ?? "RUNNING"}>
          {verdict ?? "RUNNING"}
        </span>
      </section>

      <ol className="proof-checks">
        {CHECKS.map((check, index) => {
          const state = rollup(live.steps, check.steps);
          return (
            <li key={check.id} className={`proof-check is-${state}`}>
              <span className="proof-check-index mono">{String(index + 1).padStart(2, "0")}</span>
              <div className="proof-check-body">
                <h2>{check.label}</h2>
                <p className="proof-check-formula mono">{check.formula(itemId)}</p>
                <p className="proof-check-observed mono">{observed(check.id)}</p>
              </div>
              <span className="proof-check-state">
                {state === "done"
                  ? "Pass"
                  : state === "failed"
                    ? "Fail"
                    : state === "active"
                      ? "Running"
                      : "Waiting"}
              </span>
            </li>
          );
        })}
      </ol>

      {error ? <p className="proof-error">{error}</p> : null}

      <div className="proof-actions">
        <button type="button" className="btn btn-primary" onClick={() => void live.run()} disabled={running}>
          {running ? "Verifying…" : "Run again"}
        </button>
        <Link className="btn" href={`/receipts/${itemId}`}>
          Full receipt
        </Link>
        <span className="proof-checked mono">
          {checkedAt ? `checked ${checkedAt}` : "not checked yet"}
        </span>
      </div>

      {detail.evidenceHash || detail.blobId ? (
        <dl className="proof-meta">
          {detail.evidenceHash ? (
            <div>
              <dt>Commitment on Arc</dt>
              <dd>{detail.evidenceHash}</dd>
            </div>
          ) : null}
          {detail.blobId ? (
            <div>
              <dt>Walrus blob</dt>
              <dd>{detail.blobId}</dd>
            </div>
          ) : null}
          {detail.bytes !== null ? (
            <div>
              <dt>Preimage size</dt>
              <dd>{detail.bytes.toLocaleString("en-US")} bytes</dd>
            </div>
          ) : null}
          {detail.creator ? (
            <div>
              <dt>Publisher</dt>
              <dd>{detail.creator}</dd>
            </div>
          ) : null}
        </dl>
      ) : null}

      <section className="proof-scope">
        <h2>What this page proves</h2>
        <p>
          The bytes served at this blob ID hash to the value committed on Arc, and the browser
          computed that hash itself. The commitment is over exact bytes, not a re-serialized form,
          so a single changed byte is enough to fail the check.
        </p>
        <h2>What it does not prove</h2>
        <p>
          It does not prove that the evidence is true, and it does not make the blob permanent.
          Walrus testnet storage is registered in epochs. The commitment proves integrity against
          the published bytes; it does not vouch for the claim inside them.
        </p>
      </section>

      <footer className="proof-links">
        {detail.blobId ? (
          <a
            className="text-link"
            href={`${WALRUS_AGGREGATOR}/v1/blobs/${encodeURIComponent(detail.blobId)}`}
            target="_blank"
            rel="noreferrer noopener"
          >
            Blob on Walrus
          </a>
        ) : null}
        <a
          className="text-link"
          href={`${ARC_EXPLORER}/address/${ARC_VAULT_ADDRESS}`}
          target="_blank"
          rel="noreferrer noopener"
        >
          Vault contract on Arc
        </a>
        <Link className="text-link" href="/docs#verify-path">
          How verification works
        </Link>
      </footer>
    </div>
  );
}
