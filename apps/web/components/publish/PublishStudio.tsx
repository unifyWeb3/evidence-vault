"use client";

import { useState } from "react";
import { EvidenceRepeater } from "./EvidenceRepeater";
import { CommitmentPipeline } from "./CommitmentPipeline";
import { LiveCollector } from "./LiveCollector";
import { signAndLinkPublishedItem } from "./publishClient";
import { EVIDENCE_CATEGORIES } from "@/lib/types";
import {
  EMPTY_FORM,
  formatUsdc,
  splitLines,
  usePublishPipeline,
  type PublishFormState,
} from "./usePublishPipeline";

export function PublishStudio({
  publisherAddress,
  publisherMode,
}: {
  publisherAddress: string;
  publisherMode: "server" | "wallet";
}) {
  const [form, setForm] = useState<PublishFormState>(EMPTY_FORM);
  const [mode, setMode] = useState<"raw" | "live">("raw");
  const [reviewing, setReviewing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { snapshot, start, reset } = usePublishPipeline();

  function set<K extends keyof PublishFormState>(key: K, value: PublishFormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  const priceValid = /^[0-9]+$/.test(form.unlockPrice6);
  const priceInRange =
    priceValid && BigInt(form.unlockPrice6) >= 1n && BigInt(form.unlockPrice6) <= 1_000_000_000n;
  const confidence = Number(form.confidenceBps || "0");
  const confidenceValid = Number.isInteger(confidence) && confidence >= 0 && confidence <= 10000;
  const horizonValid = form.horizon.length > 0 && !Number.isNaN(new Date(form.horizon).getTime());
  const evidenceValid = form.evidence.every(
    (item) =>
      item.source.trim().length > 0 &&
      item.finding.trim().length > 0 &&
      !Number.isNaN(new Date(item.observedAt).getTime()),
  );
  const canReview =
    form.title.trim().length > 0 &&
    form.title.length <= 120 &&
    form.claim.trim().length > 0 &&
    form.thesisBody.trim().length > 0 &&
    priceInRange &&
    confidenceValid &&
    horizonValid &&
    evidenceValid;

  async function publish() {
    setBusy(true);
    setError(null);
    reset();
    try {
      const draftResponse = await fetch("/api/drafts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          displayName: form.displayName,
          title: form.title,
          category: form.category,
          claim: form.claim,
          horizon: new Date(form.horizon).toISOString(),
          confidenceBps: confidence,
          thesisBody: form.thesisBody,
          unlockPrice6: form.unlockPrice6,
          evidence: form.evidence.map((item) => ({
            kind: item.kind,
            source: item.source,
            ...(item.url ? { url: item.url } : {}),
            observedAt: new Date(item.observedAt).toISOString(),
            finding: item.finding,
            ...(item.payload.trim()
              ? { payload: JSON.parse(item.payload) as unknown }
              : {}),
          })),
          methodology: splitLines(form.methodology),
          limitations: splitLines(form.limitations),
        }),
      });
      const draft = await draftResponse.json().catch(() => ({}));
      if (!draftResponse.ok) {
        setError(draft.message ?? draft.error ?? "Could not create the draft.");
        return;
      }

      if (publisherMode === "wallet") {
        const commit = draft.commit;
        if (!commit) {
          setError("The server did not return the commit arguments.");
          return;
        }
        setError("Waiting for your wallet to sign publishItem on Arc…");
        await signAndLinkPublishedItem({
          commit: {
            evidenceHash: commit.evidenceHash,
            thesisHash: commit.thesisHash,
            morseEntryId: commit.morseEntryId,
            walrusBlobId: commit.walrusBlobId,
            price6: commit.price6,
            title: commit.title,
          },
          draftId: draft.draftId as string,
          expectedAddress: publisherAddress,
        });
        setError(null);
        setReviewing(false);
        start(draft.draftId as string);
        return;
      }

      const publishResponse = await fetch("/api/publish", {
        method: "POST",
        headers: { "content-type": "application/json", "idempotency-key": draft.draftId },
        body: JSON.stringify({ draftId: draft.draftId }),
      });
      const published = await publishResponse.json().catch(() => ({}));
      if (!publishResponse.ok) {
        setError(published.message ?? published.error ?? "Could not start the publish job.");
        return;
      }
      setReviewing(false);
      start(draft.draftId as string);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unexpected error.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="mode-tabs" role="tablist" aria-label="Publish mode">
        <button
          type="button"
          role="tab"
          aria-selected={mode === "raw"}
          className={`mode-tab${mode === "raw" ? " active" : ""}`}
          onClick={() => setMode("raw")}
        >
          Raw evidence
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "live"}
          className={`mode-tab${mode === "live" ? " active" : ""}`}
          onClick={() => setMode("live")}
        >
          Collect Live Evidence
        </button>
      </div>

      {mode === "live" ? (
        <LiveCollector publisherAddress={publisherAddress} publisherMode={publisherMode} />
      ) : (
    <div className="studio">
      <div>
        <section className="form-section">
          <header>
            <span className="idx">01</span>
            <h2>Thesis</h2>
          </header>

          <div className="field">
            <label htmlFor="displayName">Display name</label>
            <input
              id="displayName"
              className="input"
              value={form.displayName}
              onChange={(event) => set("displayName", event.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="title">Title</label>
            <input
              id="title"
              className="input"
              maxLength={120}
              value={form.title}
              onChange={(event) => set("title", event.target.value)}
            />
            <p className="hint">{form.title.length}/120 characters.</p>
          </div>

          <div className="field">
            <label htmlFor="category">Category</label>
            <select
              id="category"
              className="input"
              value={form.category}
              onChange={(event) =>
                set("category", event.target.value as PublishFormState["category"])
              }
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
            <label htmlFor="claim">Public claim</label>
            <textarea
              id="claim"
              className="textarea"
              value={form.claim}
              onChange={(event) => set("claim", event.target.value)}
            />
            <p className="hint">
              The claim is public and is part of the hashed preimage. Keep the gated reasoning out of
              it.
            </p>
          </div>

          <div className="grid-2">
            <div className="field">
              <label htmlFor="horizon">Horizon</label>
              <input
                id="horizon"
                className="input mono"
                placeholder="2026-12-31"
                value={form.horizon}
                onChange={(event) => set("horizon", event.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="confidence">Confidence (basis points)</label>
              <input
                id="confidence"
                className="input mono"
                inputMode="numeric"
                value={form.confidenceBps}
                onChange={(event) => set("confidenceBps", event.target.value)}
              />
              <p className="hint">0 to 10000. Optional; recorded verbatim in the preimage.</p>
            </div>
          </div>

          <div className="field">
            <label htmlFor="thesisBody">Gated thesis body</label>
            <textarea
              id="thesisBody"
              className="textarea"
              style={{ minHeight: 160 }}
              value={form.thesisBody}
              onChange={(event) => set("thesisBody", event.target.value)}
            />
            <p className="hint hint-lock">
              Gated. Only unlockers receive this text. Its hash is committed on Arc. The server holds
              the ciphertext and releases it after verifying an on-chain USDC unlock.
            </p>
          </div>
        </section>

        <section className="form-section">
          <header>
            <span className="idx">02</span>
            <h2>Evidence</h2>
          </header>
          <EvidenceRepeater items={form.evidence} onChange={(items) => set("evidence", items)} />
        </section>

        <section className="form-section">
          <header>
            <span className="idx">03</span>
            <h2>Method & limits</h2>
          </header>
          <div className="field">
            <label htmlFor="methodology">Methodology (one step per line)</label>
            <textarea
              id="methodology"
              className="textarea"
              value={form.methodology}
              onChange={(event) => set("methodology", event.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="limitations">Limitations (one per line)</label>
            <textarea
              id="limitations"
              className="textarea"
              value={form.limitations}
              onChange={(event) => set("limitations", event.target.value)}
            />
          </div>
        </section>

        <section className="form-section">
          <header>
            <span className="idx">04</span>
            <h2>Price</h2>
          </header>
          <div className="field">
            <label htmlFor="price">Unlock price (USDC, 6 decimals)</label>
            <input
              id="price"
              className="input mono"
              inputMode="numeric"
              value={form.unlockPrice6}
              onChange={(event) => set("unlockPrice6", event.target.value)}
            />
            <p className="hint">
              {priceValid
                ? `${formatUsdc(form.unlockPrice6)} USDC`
                : "Enter an integer amount in 6-decimal units, for example 250000."}
            </p>
          </div>

          <button
            type="button"
            className="btn btn-primary"
            disabled={!canReview}
            onClick={() => setReviewing(true)}
          >
            Review commitment
          </button>
          {!canReview ? (
            <p className="hint">
              A title, public claim, gated thesis, valid horizon, at least one complete evidence item,
              and a price between 0.000001 and 1,000 USDC are required.
            </p>
          ) : null}
          {error ? <p className="error-text">{error}</p> : null}
        </section>
      </div>

      <div>
        <CommitmentPipeline snapshot={snapshot} />

        {reviewing ? (
          <div className="panel" style={{ padding: 20, marginTop: 20 }}>
            <div className="section-head" style={{ marginBottom: 12 }}>
              <h2>Review commitment</h2>
            </div>
            <ul className="pipeline-sub" style={{ borderLeft: 0, paddingLeft: 0 }}>
              <li>
                <span>title</span>
                <span className="val">{form.title}</span>
              </li>
              <li>
                <span>evidence items</span>
                <span className="val">{form.evidence.length}</span>
              </li>
              <li>
                <span>price</span>
                <span className="val">{formatUsdc(form.unlockPrice6)} USDC</span>
              </li>
              <li>
                <span>category</span>
                <span className="val">{form.category}</span>
              </li>
              <li>
                <span>signer</span>
                <span className="val">{publisherAddress}</span>
              </li>
            </ul>
            <p className="hint" style={{ marginTop: 14 }}>
              Publishing serializes the form once, stores those exact bytes on Walrus through Morse,
              fetches them back, and only then commits the hash on Arc. After the first serialization
              the preimage cannot be edited.
            </p>
            <p className="hint hint-lock" style={{ marginTop: 8 }}>
              This writes an irreversible on-chain record and spends testnet gas.
            </p>
            <div style={{ display: "flex", gap: 10, marginTop: 16, flexWrap: "wrap" }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void publish()}
                disabled={busy}
              >
                {busy
                  ? "Publishing…"
                  : publisherMode === "wallet"
                    ? "Store on Walrus and sign in your wallet"
                    : "Store on Walrus and commit on Arc"}
              </button>
              <button type="button" className="btn" onClick={() => setReviewing(false)} disabled={busy}>
                Cancel
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
      )}
    </div>
  );
}
