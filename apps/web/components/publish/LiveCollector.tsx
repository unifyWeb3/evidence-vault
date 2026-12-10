"use client";

import { useState } from "react";
import { CommitmentPipeline } from "./CommitmentPipeline";
import { formatUsdc, usePublishPipeline } from "./usePublishPipeline";
import { signAndLinkPublishedItem } from "./publishClient";
import { EVIDENCE_CATEGORIES, type EvidenceCategory } from "@/lib/types";

type TargetType = "arc-tx" | "arc-address" | "url";

type Target = { type: TargetType; value: string };

type CapturedSource = {
  type: TargetType;
  label: string;
  observedAt: string;
  url: string;
};

const TARGET_LABEL: Record<TargetType, string> = {
  "arc-tx": "Arc transaction",
  "arc-address": "Arc address",
  url: "HTTPS source",
};

const TARGET_PLACEHOLDER: Record<TargetType, string> = {
  "arc-tx": "0x… 32-byte transaction hash",
  "arc-address": "0x… 20-byte address",
  url: "https://example.com/report",
};

function defaultHorizon(): string {
  const date = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000);
  return date.toISOString().slice(0, 10);
}

export function LiveCollector({
  publisherAddress,
  publisherMode,
}: {
  publisherAddress: string;
  publisherMode: "server" | "wallet";
}) {
  const [title, setTitle] = useState("");
  const [claim, setClaim] = useState("");
  const [thesisBody, setThesisBody] = useState("");
  const [unlockPrice6, setUnlockPrice6] = useState("250000");
  const [horizon, setHorizon] = useState(defaultHorizon());
  const [category, setCategory] = useState<EvidenceCategory>("General");
  const [targets, setTargets] = useState<Target[]>([{ type: "arc-tx", value: "" }]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sources, setSources] = useState<CapturedSource[]>([]);
  const [draftId, setDraftId] = useState<string | null>(null);
  const [txHash, setTxHash] = useState<string | null>(null);
  const { snapshot, start, reset } = usePublishPipeline();

  const priceValid = /^[0-9]+$/.test(unlockPrice6);
  const priceInRange =
    priceValid && BigInt(unlockPrice6) >= 1n && BigInt(unlockPrice6) <= 1_000_000_000n;
  const horizonValid = horizon.length > 0 && !Number.isNaN(new Date(horizon).getTime());
  const targetsValid =
    targets.length > 0 && targets.length <= 6 && targets.every((target) => target.value.trim().length > 0);
  const canPublish =
    title.trim().length > 0 &&
    title.length <= 120 &&
    claim.trim().length > 0 &&
    thesisBody.trim().length > 0 &&
    priceInRange &&
    horizonValid &&
    targetsValid;

  function setTarget(index: number, patch: Partial<Target>) {
    setTargets((current) => current.map((target, i) => (i === index ? { ...target, ...patch } : target)));
  }

  async function captureAndPublish() {
    setBusy(true);
    setError(null);
    setSources([]);
    setDraftId(null);
    setTxHash(null);
    reset();
    try {
      const collectResponse = await fetch("/api/collect", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          title,
          claim,
          thesisBody,
          unlockPrice6,
          horizon: new Date(horizon).toISOString(),
          category,
          targets: targets.map((target) => ({ type: target.type, value: target.value.trim() })),
        }),
      });
      const collected = await collectResponse.json().catch(() => ({}));
      if (!collectResponse.ok) {
        setError(collected.message ?? collected.error ?? "Live capture failed.");
        return;
      }
      setSources((collected.sources ?? []) as CapturedSource[]);
      setDraftId(collected.draftId as string);

      if (publisherMode === "wallet") {
        const commit = collected.commit;
        if (!commit) {
          setError("The server did not return the commit arguments.");
          return;
        }
        setError("Waiting for your wallet to sign publishItem on Arc…");
        const signed = await signAndLinkPublishedItem({
          commit: {
            evidenceHash: commit.evidenceHash,
            thesisHash: commit.thesisHash,
            morseEntryId: commit.morseEntryId,
            walrusBlobId: commit.walrusBlobId,
            price6: commit.price6,
            title: commit.title,
          },
          draftId: collected.draftId as string,
          expectedAddress: publisherAddress,
        });
        setTxHash(signed.txHash);
        setError(null);
        start(collected.draftId as string);
        return;
      }

      const publishResponse = await fetch("/api/publish", {
        method: "POST",
        headers: { "content-type": "application/json", "idempotency-key": collected.draftId },
        body: JSON.stringify({ draftId: collected.draftId }),
      });
      const published = await publishResponse.json().catch(() => ({}));
      if (!publishResponse.ok) {
        setError(published.message ?? published.error ?? "Could not start the publish job.");
        return;
      }
      start(collected.draftId as string);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unexpected error.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="studio">
      <div>
        <section className="form-section">
          <header>
            <span className="idx">01</span>
            <h2>Live research call</h2>
          </header>

          <div className="field">
            <label htmlFor="live-title">Title</label>
            <input
              id="live-title"
              className="input"
              maxLength={120}
              placeholder="What did you observe?"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
            />
            <p className="hint">{title.length}/120 characters.</p>
          </div>

          <div className="field">
            <label htmlFor="live-category">Category</label>
            <select
              id="live-category"
              className="input"
              value={category}
              onChange={(event) => setCategory(event.target.value as EvidenceCategory)}
            >
              {EVIDENCE_CATEGORIES.map((entry) => (
                <option key={entry} value={entry}>
                  {entry}
                </option>
              ))}
            </select>
            <p className="hint">The category is part of the hashed preimage.</p>
          </div>

          <div className="field">
            <label htmlFor="live-claim">Public claim</label>
            <textarea
              id="live-claim"
              className="textarea"
              placeholder="The public, hashed claim. Keep the gated reasoning out of it."
              value={claim}
              onChange={(event) => setClaim(event.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="live-thesis">Gated thesis</label>
            <textarea
              id="live-thesis"
              className="textarea"
              style={{ minHeight: 130 }}
              placeholder="The reasoning buyers receive after unlocking with USDC."
              value={thesisBody}
              onChange={(event) => setThesisBody(event.target.value)}
            />
          </div>

          <div className="grid-2">
            <div className="field">
              <label htmlFor="live-horizon">Horizon</label>
              <input
                id="live-horizon"
                className="input mono"
                type="date"
                value={horizon}
                onChange={(event) => setHorizon(event.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="live-price">Unlock price (USDC, 6 decimals)</label>
              <input
                id="live-price"
                className="input mono"
                inputMode="numeric"
                value={unlockPrice6}
                onChange={(event) => setUnlockPrice6(event.target.value)}
              />
              <p className="hint">{priceValid ? `${formatUsdc(unlockPrice6)} USDC` : "Integer only."}</p>
            </div>
          </div>
        </section>

        <section className="form-section">
          <header>
            <span className="idx">02</span>
            <h2>Live targets</h2>
          </header>
          <p className="hint" style={{ marginTop: 0 }}>
            The server fetches each target at publish time. Arc transactions and addresses are read from
            the Arc RPC; HTTPS sources are fetched and hashed. Exact capture timestamps go into the
            preimage.
          </p>

          {targets.map((target, index) => (
            <div key={index} className="live-target-row">
              <select
                className="input mono"
                aria-label={`Target ${index + 1} type`}
                value={target.type}
                onChange={(event) => setTarget(index, { type: event.target.value as TargetType })}
              >
                <option value="arc-tx">Arc tx</option>
                <option value="arc-address">Arc address</option>
                <option value="url">HTTPS URL</option>
              </select>
              <input
                className="input mono"
                aria-label={`Target ${index + 1} value`}
                placeholder={TARGET_PLACEHOLDER[target.type]}
                value={target.value}
                onChange={(event) => setTarget(index, { value: event.target.value })}
              />
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setTargets((current) => current.filter((_, i) => i !== index))}
                disabled={targets.length === 1}
              >
                Remove
              </button>
            </div>
          ))}

          <div style={{ display: "flex", gap: 10, marginTop: 12, flexWrap: "wrap" }}>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setTargets((current) => [...current, { type: "url", value: "" }])}
              disabled={targets.length >= 6}
            >
              Add target
            </button>
            <span className="hint" style={{ margin: 0 }}>
              {targets.length}/6 targets
            </span>
          </div>
        </section>

        <section className="form-section">
          <header>
            <span className="idx">03</span>
            <h2>Commit</h2>
          </header>
          <p className="hint" style={{ marginTop: 0 }}>
            Capture → canonicalize once → store the exact bytes on Walrus → read them back → commit{" "}
            <span className="mono">keccak256(evidence)</span> on Arc. The capture happens inside the
            publish request; nothing is committed if a target fails.
          </p>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!canPublish || busy}
            onClick={() => void captureAndPublish()}
          >
            {busy
              ? publisherMode === "wallet"
                ? "Capturing and awaiting signature…"
                : "Capturing and publishing…"
              : publisherMode === "wallet"
                ? "Capture live evidence, then sign with your wallet"
                : "Capture live evidence and publish"}
          </button>
          {!canPublish ? (
            <p className="hint">
              Title, public claim, gated thesis, a price between 0.000001 and 1,000 USDC, and at least
              one complete target are required.
            </p>
          ) : null}
          {error ? <p className="error-text">{error}</p> : null}
          {draftId ? (
            <p className="hint">
              Draft <span className="mono">{draftId.slice(0, 8)}…</span> captured. Publishing to Walrus
              and Arc…
            </p>
          ) : null}
          {txHash ? (
            <p className="hint">
              Signed in your wallet · tx{" "}
              <a
                href={`https://explorer.testnet.arc.io/tx/${txHash}`}
                target="_blank"
                rel="noreferrer noopener"
              >
                {txHash.slice(0, 12)}…
              </a>
            </p>
          ) : null}
        </section>

        {sources.length > 0 ? (
          <section className="form-section">
            <header>
              <span className="idx">04</span>
              <h2>Captured sources</h2>
            </header>
            <ul className="pipeline-sub" style={{ borderLeft: 0, paddingLeft: 0 }}>
              {sources.map((source, index) => (
                <li key={index}>
                  <span>{TARGET_LABEL[source.type]}</span>
                  <span className="val">
                    {source.label} · {source.observedAt}
                    {source.url ? (
                      <a href={source.url} target="_blank" rel="noreferrer noopener" style={{ marginLeft: 8 }}>
                        open
                      </a>
                    ) : null}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>

      <div>
        <CommitmentPipeline snapshot={snapshot} />
        <div className="panel" style={{ padding: 20, marginTop: 20 }}>
          <div className="section-head" style={{ marginBottom: 12 }}>
            <h2>What is captured</h2>
          </div>
          <ul className="pipeline-sub" style={{ borderLeft: 0, paddingLeft: 0 }}>
            <li>
              <span>Arc tx</span>
              <span className="val">receipt, status, block, timestamp, gas, logs</span>
            </li>
            <li>
              <span>Arc address</span>
              <span className="val">balance, nonce, code, block number</span>
            </li>
            <li>
              <span>HTTPS URL</span>
              <span className="val">final URL, status, type, bytes, SHA-256, excerpt</span>
            </li>
            <li>
              <span>signer</span>
              <span className="val">{publisherAddress}</span>
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}
