"use client";

import { useState } from "react";

export function PublisherGate({ onAuthorized }: { onAuthorized: (address: string) => void }) {
  const [passphrase, setPassphrase] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/auth/publisher", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ passphrase }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data.error === "PASSPHRASE_INVALID" ? "Passphrase rejected." : "Could not authorize.");
        return;
      }
      onAuthorized(data.address as string);
    } catch {
      setError("Network error.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="panel" style={{ padding: 20, marginBottom: 28 }} onSubmit={submit}>
      <div className="section-head" style={{ marginBottom: 12 }}>
        <h2>Publisher access</h2>
      </div>
      <p className="hint" style={{ marginTop: 0, marginBottom: 14 }}>
        The studio signs Arc transactions with the server-held publisher key. Authorize with the
        publisher passphrase to continue.
      </p>
      <div className="field">
        <label htmlFor="publisher-passphrase">Publisher passphrase</label>
        <input
          id="publisher-passphrase"
          className="input"
          type="password"
          autoComplete="current-password"
          value={passphrase}
          onChange={(event) => setPassphrase(event.target.value)}
          required
        />
        {error ? <p className="error-text">{error}</p> : null}
      </div>
      <button className="btn btn-primary" type="submit" disabled={busy || passphrase.length === 0}>
        {busy ? "Authorizing…" : "Authorize publisher"}
      </button>
    </form>
  );
}
