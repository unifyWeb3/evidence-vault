"use client";

import { useState } from "react";

export function JudgeGate({
  onAuthorized,
  index = "02",
}: {
  onAuthorized: (address: string) => void;
  index?: string;
}) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function start() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/auth/judge", { method: "POST" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.message ?? data.error ?? "Judge Demo Mode is not enabled on this deployment.");
      }
      onAuthorized(data.address as string);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Judge Demo Mode could not start.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="access-card access-card-featured">
      <div className="access-card-top">
        <span className="access-index">{index}</span>
      </div>
      <h2>Judge Demo Mode</h2>
      <p>
        One click, no wallet and no testnet USDC. The full pipeline runs on the custodial publisher
        key: live collector → Morse → Walrus → Arc commitment. Anything you publish here becomes a
        real vault item, verifiable by anyone.
      </p>
      <button type="button" className="btn btn-primary" onClick={() => void start()} disabled={busy}>
        {busy ? "Starting…" : "Start Judge Demo Mode"}
      </button>
      {error ? <p className="error-text">{error}</p> : null}
    </div>
  );
}
