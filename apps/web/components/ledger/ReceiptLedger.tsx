"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { StatusMark } from "@/components/ui/StatusMark";
import { CopyButton } from "@/components/ui/CopyButton";
import { LiveVerifierPanel, useLiveVerification } from "./LiveVerifier";
import { EvidenceSources } from "./EvidenceSources";
import { TamperLab } from "./TamperLab";
import { TrackRecord, type TrackRecordData } from "./TrackRecord";
import type { EvidencePacket } from "@/lib/types";

export type ReceiptPayload = {
  itemId: string;
  title: string;
  creator: string;
  publishedAt: number;
  unlockPrice6: string;
  active: boolean;
  unlockCount: number;
  arc: {
    live: boolean;
    chainId: number;
    contract: string;
    txHash: string | null;
    blockNumber: number | null;
    evidenceHash: string;
    thesisHash: string;
    morseEntryId: string;
    walrusBlobId: string;
  };
  morse: {
    publicationId: string;
    entryId: string;
    revisionId: number | null;
    suiDigest: string | null;
    blobObjectId: string | null;
  };
  walrus: {
    url: string;
    httpStatus: number | null;
    bytes: number | null;
    fetchedAt: string;
    registeredEpoch: number | null;
    endEpoch: number | null;
    error: string | null;
  };
  localPreimage: {
    available: boolean;
    bytes: number | null;
    hash: string | null;
    matchesArc: boolean | null;
  };
  recompute: {
    algorithm: "keccak256";
    hash: string | null;
    matchesArc: boolean | null;
    checkedAt: string;
  };
  packet: EvidencePacket | null;
  trackRecord: TrackRecordData;
  verdict: "MATCH" | "PREIMAGE_UNAVAILABLE" | "HASH_MISMATCH" | "ARC_UNREACHABLE";
  error: { code: string; message: string } | null;
};

export const TRUST_DISCLOSURE =
  "This receipt verifies that the published evidence matches the cryptographic commitment recorded on Arc. It does not establish that the underlying evidence is truthful or permanent on testnet. Access to the full thesis is controlled by the application after verifying your on-chain USDC unlock.";

const VERDICT_COPY: Record<ReceiptPayload["verdict"], string> = {
  MATCH: "The bytes served by Walrus hash to the Arc commitment.",
  PREIMAGE_UNAVAILABLE:
    "The aggregator did not return the blob. The Arc commitment exists, but the bytes cannot be checked right now. Nothing on this page is proven until the blob is retrievable.",
  HASH_MISMATCH:
    "The bytes returned by Walrus do not hash to the Arc commitment. Do not trust this evidence.",
  ARC_UNREACHABLE:
    "The Arc testnet RPC could not be reached, so the on-chain commitment could not be read. Nothing on this page is proven right now.",
};

const VERDICT_CLASS: Record<ReceiptPayload["verdict"], string> = {
  MATCH: "verdict verdict-match",
  PREIMAGE_UNAVAILABLE: "verdict verdict-unavailable",
  HASH_MISMATCH: "verdict verdict-mismatch",
  ARC_UNREACHABLE: "verdict verdict-unreachable",
};

function formatUsdc(price6: string): string {
  if (!/^[0-9]+$/.test(price6)) return price6;
  const value = BigInt(price6);
  const whole = value / 1_000_000n;
  const frac = (value % 1_000_000n).toString().padStart(6, "0").replace(/0+$/, "");
  return frac.length > 0 ? `${whole}.${frac}` : `${whole}`;
}

function formatTime(seconds: number): string {
  if (!seconds) return "unknown";
  return new Date(seconds * 1000).toISOString().replace(".000Z", "Z");
}

function isStale(checkedAt: string): boolean {
  const timestamp = Date.parse(checkedAt);
  if (Number.isNaN(timestamp)) return true;
  return Date.now() - timestamp > 300_000;
}

export function ReceiptLedger({
  itemId,
  children,
}: {
  itemId: string;
  children?: ReactNode;
}) {
  const [data, setData] = useState<ReceiptPayload | null>(null);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const live = useLiveVerification(itemId);

  const load = useCallback(async () => {
    setChecking(true);
    try {
      const response = await fetch(`/api/receipts/${itemId}`, { cache: "no-store" });
      if (response.status === 404) {
        setError("No item with that ID exists on Arc.");
        setData(null);
        return;
      }
      const payload = (await response.json()) as ReceiptPayload;
      setData(payload);
    } catch {
      setError("Could not reach the verification service.");
    } finally {
      setChecking(false);
    }
  }, [itemId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (error && !data) {
    return <div className="toast toast-error">{error}</div>;
  }
  if (!data) {
    return <div className="toast">Reading the Arc commitment and fetching the preimage…</div>;
  }

  const stale = isStale(data.recompute.checkedAt);

  return (
    <>
      <div className={VERDICT_CLASS[data.verdict]}>
        <div className="verdict-label">
          <StatusMark
            state={data.verdict}
            label={data.verdict === "MATCH" ? "VERIFIED MATCH" : undefined}
          />
        </div>
        <p>{VERDICT_COPY[data.verdict]}</p>
        {data.error ? (
          <p className="hint" style={{ marginTop: 10 }}>
            {data.error.code}: {data.error.message}
          </p>
        ) : null}
      </div>

      <EvidenceSources packet={data.packet} />

      <div className="ledger">
        <div className="ledger-row">
          <div className="ledger-label">Arc Commitment</div>
          <div className="ledger-value">
            <span className="primary">keccak256(evidence) = {data.arc.evidenceHash}</span>
            <span className="secondary">contract {data.arc.contract}</span>
            <span className="secondary">
              tx {data.arc.txHash ?? "unavailable"} · block {data.arc.blockNumber ?? "unavailable"}
            </span>
            <span className="secondary">
              thesisHash {data.arc.thesisHash} · morseEntryId {data.arc.morseEntryId} · walrusBlobId{" "}
              {data.arc.walrusBlobId}
            </span>
          </div>
          <div className="ledger-action">
            {data.arc.txHash ? (
              <a
                className="btn btn-sm"
                href={`https://explorer.testnet.arc.io/tx/${data.arc.txHash}`}
                target="_blank"
                rel="noreferrer noopener"
              >
                View tx
              </a>
            ) : null}
            <CopyButton value={data.arc.evidenceHash} />
          </div>
        </div>

        <div className="ledger-row">
          <div className="ledger-label">Morse/Sui Entry</div>
          <div className="ledger-value">
            <span className="primary">
              entry {data.morse.entryId || "unavailable"}
              {data.morse.revisionId !== null ? ` · revision ${data.morse.revisionId}` : ""}
            </span>
            <span className="secondary">publication {data.morse.publicationId}</span>
            <span className="secondary">Sui digest {data.morse.suiDigest ?? "unavailable"}</span>
            <span className="secondary">blob object {data.morse.blobObjectId ?? "unavailable"}</span>
          </div>
          <div className="ledger-action">
            {data.morse.suiDigest ? (
              <a
                className="btn btn-sm"
                href={`https://suiscan.xyz/testnet/tx/${data.morse.suiDigest}`}
                target="_blank"
                rel="noreferrer noopener"
              >
                View on Sui
              </a>
            ) : null}
          </div>
        </div>

        <div className="ledger-row">
          <div className="ledger-label">Walrus Blob</div>
          <div className="ledger-value">
            <span className="primary">{data.arc.walrusBlobId || "unavailable"}</span>
            <span className="secondary">
              {data.walrus.bytes !== null
                ? `${data.walrus.bytes.toLocaleString("en-US")} bytes`
                : "size unavailable"}
              {data.walrus.httpStatus ? ` · HTTP ${data.walrus.httpStatus}` : ""}
            </span>
            <span className="secondary">
              {data.walrus.registeredEpoch !== null
                ? `epoch ${data.walrus.registeredEpoch} → ${data.walrus.endEpoch}`
                : "epoch metadata unavailable"}
            </span>
            <span className="secondary">
              local preimage {data.localPreimage.available ? "retained" : "not retained"}
              {data.localPreimage.hash ? ` · ${data.localPreimage.hash}` : ""}
            </span>
          </div>
          <div className="ledger-action">
            {data.walrus.url ? (
              <a
                className="btn btn-sm"
                href={data.walrus.url}
                target="_blank"
                rel="noreferrer noopener"
              >
                Open blob
              </a>
            ) : null}
          </div>
        </div>

        <div className="ledger-row">
          <div className="ledger-label">Live Keccak-256 Check</div>
          <div className="ledger-value">
            <span className="primary">keccak256(fetched bytes) = {data.recompute.hash ?? "unavailable"}</span>
            <span className="secondary">
              checked {data.recompute.checkedAt} ·{" "}
              {checking ? "CHECKING" : stale ? "STALE" : data.verdict}
            </span>
            <span className="secondary">
              {data.recompute.matchesArc === true
                ? "matches the Arc commitment"
                : data.recompute.matchesArc === false
                  ? "does not match the Arc commitment"
                  : "no comparison available"}
            </span>
          </div>
          <div className="ledger-action">
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => void live.run()}
              disabled={live.running}
              title="Runs eth_call against the Arc RPC and fetches the blob from Walrus directly in this browser"
            >
              {live.running ? "Verifying…" : "Re-verify Live"}
            </button>
            <button type="button" className="btn btn-sm" onClick={() => void load()} disabled={checking}>
              {checking ? "Checking…" : "Refresh"}
            </button>
          </div>
        </div>
      </div>

      <LiveVerifierPanel {...live} />

      <TamperLab blobId={data.arc.walrusBlobId} arcEvidenceHash={data.arc.evidenceHash} />

      {children}

      <TrackRecord creator={data.creator} record={data.trackRecord} />

      <div className="disclosure">
        <h2>Scope of this receipt</h2>
        <p>{TRUST_DISCLOSURE}</p>
        <p>
          <strong style={{ color: "var(--text)" }}>What this proves:</strong> the exact bytes served at
          this blob ID hash to the value committed on Arc, and the blob was registered for 53 epochs.
        </p>
        <p>
          <strong style={{ color: "var(--text)" }}>What this does not prove:</strong> that the evidence
          is true or complete, that the author controls the claimed identity, that Walrus will serve the
          blob after its end epoch, or that the gated thesis matches its hash until you recompute it.
        </p>
      </div>
    </>
  );
}
