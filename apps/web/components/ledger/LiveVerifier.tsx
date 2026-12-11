"use client";

import { useCallback, useState } from "react";
import { decodeFunctionResult, encodeFunctionData } from "viem";
import { keccak_256 } from "@noble/hashes/sha3.js";
import { evidenceVaultAbi } from "@/lib/abi";

const ARC_RPC = "https://rpc.testnet.arc.io";
const WALRUS_AGGREGATOR = "https://aggregator.walrus-testnet.walrus.space";
const ARC_CHAIN_ID = 5042002;
const ARC_VAULT_ADDRESS = "0xb3C39e0507c1F73dFC96fc3711724a246d82403B" as const;

export type LiveVerdict =
  | "MATCH"
  | "HASH_MISMATCH"
  | "PREIMAGE_UNAVAILABLE"
  | "ARC_UNREACHABLE"
  | "ITEM_NOT_FOUND";

export type LiveStep = {
  id: string;
  label: string;
  state: "idle" | "active" | "done" | "failed";
  detail: string;
  ms: number | null;
};

const INITIAL_STEPS: LiveStep[] = [
  { id: "chain", label: "Arc chain id", state: "idle", detail: "eth_chainId", ms: null },
  { id: "arc", label: "Arc commitment", state: "idle", detail: "getItem(itemId)", ms: null },
  { id: "decode", label: "Decode on-chain item", state: "idle", detail: "creator · hashes · blob ID", ms: null },
  { id: "walrus", label: "Fetch Walrus preimage", state: "idle", detail: "aggregator /v1/blobs/<blobId>", ms: null },
  { id: "hash", label: "Recompute keccak256", state: "idle", detail: "in this browser", ms: null },
  { id: "compare", label: "Compare commitments", state: "idle", detail: "hash vs Arc", ms: null },
];

function toHex(bytes: Uint8Array): `0x${string}` {
  let out = "0x";
  for (const byte of bytes) out += byte.toString(16).padStart(2, "0");
  return out as `0x${string}`;
}

function now(): number {
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}

export function useLiveVerification(itemId: string) {
  const [steps, setSteps] = useState<LiveStep[]>(INITIAL_STEPS);
  const [running, setRunning] = useState(false);
  const [verdict, setVerdict] = useState<LiveVerdict | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [checkedAt, setCheckedAt] = useState<string | null>(null);
  const [detail, setDetail] = useState<{
    evidenceHash: string | null;
    computedHash: string | null;
    blobId: string | null;
    bytes: number | null;
    creator: string | null;
    publishedAt: number | null;
    title: string | null;
  }>({
    evidenceHash: null,
    computedHash: null,
    blobId: null,
    bytes: null,
    creator: null,
    publishedAt: null,
    title: null,
  });

  const update = useCallback((id: string, patch: Partial<LiveStep>) => {
    setSteps((current) => current.map((step) => (step.id === id ? { ...step, ...patch } : step)));
  }, []);

  const run = useCallback(async () => {
    setRunning(true);
    setVerdict(null);
    setError(null);
    setCheckedAt(null);
    setDetail({
      evidenceHash: null,
      computedHash: null,
      blobId: null,
      bytes: null,
      creator: null,
      publishedAt: null,
      title: null,
    });
    setSteps(INITIAL_STEPS.map((step) => ({ ...step, state: "idle", detail: step.detail, ms: null })));

    let chainId: number | null = null;
    let item: {
      creator: string;
      evidenceHash: string;
      walrusBlobId: string;
      title: string;
      unlockPrice6: bigint;
    } | null = null;

    try {
      const chainStarted = now();
      update("chain", { state: "active" });
      const chainResponse = await fetch(ARC_RPC, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_chainId", params: [] }),
      });
      if (!chainResponse.ok) throw new Error(`Arc RPC returned HTTP ${chainResponse.status}`);
      const chainPayload = (await chainResponse.json()) as { result?: string; error?: { message: string } };
      if (chainPayload.error) throw new Error(chainPayload.error.message);
      chainId = Number(BigInt(chainPayload.result ?? "0x0"));
      update("chain", { state: "done", detail: `chain ${chainId}`, ms: Math.round(now() - chainStarted) });
      if (chainId !== ARC_CHAIN_ID) throw new Error(`Expected Arc chain ${ARC_CHAIN_ID}, received ${chainId}`);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      update("chain", { state: "failed", detail: message, ms: null });
      setVerdict("ARC_UNREACHABLE");
      setError(message);
      setCheckedAt(new Date().toISOString());
      setRunning(false);
      return;
    }

    try {
      const started = now();
      update("arc", { state: "active" });
      const data = encodeFunctionData({
        abi: evidenceVaultAbi,
        functionName: "getItem",
        args: [BigInt(itemId)],
      });
      const response = await fetch(ARC_RPC, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "eth_call",
          params: [{ to: ARC_VAULT_ADDRESS, data }, "latest"],
        }),
      });
      if (!response.ok) throw new Error(`Arc RPC returned HTTP ${response.status}`);
      const payload = (await response.json()) as { result?: string; error?: { message: string } };
      if (payload.error) throw new Error(payload.error.message);
      if (!payload.result) throw new Error("Arc RPC returned no result");
      update("arc", {
        state: "done",
        detail: `eth_call ${ARC_VAULT_ADDRESS.slice(0, 10)}… · ${(payload.result.length - 2) / 2} bytes`,
        ms: Math.round(now() - started),
      });

      const decodeStarted = now();
      update("decode", { state: "active" });
      const decoded = decodeFunctionResult({
        abi: evidenceVaultAbi,
        functionName: "getItem",
        data: payload.result as `0x${string}`,
      }) as unknown as {
        creator: string;
        evidenceHash: string;
        thesisHash: string;
        unlockPrice6: bigint;
        publishedAt: bigint;
        unlockCount: number;
        active: boolean;
        morseEntryId: string;
        walrusBlobId: string;
        title: string;
      };
      if (!decoded.creator || decoded.creator === "0x0000000000000000000000000000000000000000") {
        update("decode", { state: "failed", detail: "creator is the zero address", ms: null });
        setVerdict("ITEM_NOT_FOUND");
        setError(`Item ${itemId} does not exist on Arc`);
        setCheckedAt(new Date().toISOString());
        setRunning(false);
        return;
      }
      item = decoded;
      setDetail((current) => ({
        ...current,
        evidenceHash: decoded.evidenceHash,
        blobId: decoded.walrusBlobId,
        creator: decoded.creator,
        publishedAt: Number(decoded.publishedAt),
        title: decoded.title,
      }));
      update("decode", {
        state: "done",
        detail: `${decoded.creator} · ${decoded.title}`,
        ms: Math.round(now() - decodeStarted),
      });

      const walrusStarted = now();
      update("walrus", { state: "active" });
      const blobUrl = `${WALRUS_AGGREGATOR}/v1/blobs/${encodeURIComponent(decoded.walrusBlobId)}`;
      const blobResponse = await fetch(blobUrl, { cache: "no-store", mode: "cors" });
      if (!blobResponse.ok) {
        update("walrus", { state: "failed", detail: `HTTP ${blobResponse.status}`, ms: null });
        setVerdict("PREIMAGE_UNAVAILABLE");
        setError(`Aggregator returned HTTP ${blobResponse.status} for blob ${decoded.walrusBlobId}`);
        setCheckedAt(new Date().toISOString());
        setRunning(false);
        return;
      }
      const bytes = new Uint8Array(await blobResponse.arrayBuffer());
      setDetail((current) => ({ ...current, bytes: bytes.length, blobId: decoded.walrusBlobId }));
      update("walrus", {
        state: "done",
        detail: `HTTP ${blobResponse.status} · ${bytes.length.toLocaleString("en-US")} bytes`,
        ms: Math.round(now() - walrusStarted),
      });

      const hashStarted = now();
      update("hash", { state: "active" });
      const hash = toHex(keccak_256(bytes));
      setDetail((current) => ({ ...current, computedHash: hash }));
      update("hash", { state: "done", detail: hash, ms: Math.round(now() - hashStarted) });

      const matches = hash.toLowerCase() === decoded.evidenceHash.toLowerCase();
      update("compare", {
        state: matches ? "done" : "failed",
        detail: matches ? "hash equals the Arc commitment" : "hash does not equal the Arc commitment",
        ms: null,
      });
      setVerdict(matches ? "MATCH" : "HASH_MISMATCH");
      setCheckedAt(new Date().toISOString());
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setVerdict("ARC_UNREACHABLE");
      setError(message);
      setCheckedAt(new Date().toISOString());
      setSteps((current) =>
        current.map((step) =>
          step.state === "active" ? { ...step, state: "failed", detail: message } : step,
        ),
      );
    } finally {
      setRunning(false);
    }
  }, [itemId, update]);

  return { steps, running, verdict, error, checkedAt, detail, run };
}

export function LiveVerifierPanel({
  steps,
  running,
  verdict,
  error,
  checkedAt,
  detail,
}: ReturnType<typeof useLiveVerification>) {
  const hasRun = steps.some((step) => step.state !== "idle");
  if (!hasRun && !running) return null;

  return (
    <section className="live-verify" aria-live="polite">
      <header className="live-verify-head">
        <div>
          <h2>Browser verification</h2>
          <p>
            Direct from this browser to <span className="mono">{ARC_RPC}</span> and the Walrus
            aggregator. No request is proxied through the Evidence Vault server.
          </p>
        </div>
        <span className={`live-badge live-badge-${(verdict ?? "running").toLowerCase()}`}>
          {running
            ? "Running"
            : verdict === "MATCH"
              ? "Match"
              : verdict
                ? verdict.replace(/_/g, " ").toLowerCase()
                : "Idle"}
        </span>
      </header>

      <ol className="live-steps">
        {steps.map((step) => (
          <li key={step.id} className={`live-step live-step-${step.state}`}>
            <span className="live-step-mark" aria-hidden="true">
              {step.state === "done" ? "✓" : step.state === "failed" ? "×" : step.state === "active" ? "…" : "·"}
            </span>
            <span className="live-step-label">{step.label}</span>
            <span className="live-step-detail mono">{step.detail}</span>
            <span className="live-step-ms mono">{step.ms !== null ? `${step.ms}ms` : ""}</span>
          </li>
        ))}
      </ol>

      {error ? <p className="error-text">{error}</p> : null}
      {verdict === "MATCH" ? (
        <p className="hint">
          <span className="mono">{detail.computedHash}</span> is the browser-computed keccak256 of the
          blob bytes and equals the commitment stored on Arc.
        </p>
      ) : null}
      {checkedAt ? <p className="hint">Checked {checkedAt} in this browser.</p> : null}
    </section>
  );
}
