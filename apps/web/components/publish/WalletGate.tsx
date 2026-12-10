"use client";

import { useState } from "react";
import { ensureArcChain, getInjectedProvider } from "@/lib/arc-client";

export function WalletGate({ onAuthorized }: { onAuthorized: (address: string) => void }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function connect() {
    setBusy(true);
    setError(null);
    try {
      const provider = getInjectedProvider();
      if (!provider) {
        setError(
          "No browser wallet detected. Install an EVM wallet, or use Judge Demo Mode to review the full publish flow.",
        );
        return;
      }
      const accounts = (await provider.request({ method: "eth_requestAccounts" })) as string[];
      const address = accounts[0];
      if (!address) throw new Error("No account selected");

      await ensureArcChain(provider);

      const nonceResponse = await fetch("/api/auth/nonce", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ address }),
      });
      const nonce = await nonceResponse.json();
      if (!nonceResponse.ok) {
        throw new Error(nonce.message ?? nonce.error ?? "Could not start the sign-in handshake.");
      }

      const signature = (await provider.request({
        method: "personal_sign",
        params: [nonce.message, address],
      })) as string;

      const verifyResponse = await fetch("/api/auth/verify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ address, signature, nonceToken: nonce.nonceToken }),
      });
      const verified = await verifyResponse.json().catch(() => ({}));
      if (!verifyResponse.ok) {
        throw new Error(verified.error ?? "Signature rejected.");
      }
      onAuthorized(verified.address as string);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Wallet connection failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="access-card">
      <h2>Publish with your wallet</h2>
      <p>
        Connect an EVM wallet on Arc Testnet. Evidence Vault prepares the preimage, stores it on
        Walrus, and your wallet signs the <span className="mono">publishItem</span> transaction
        itself. You need testnet gas, not USDC.
      </p>
      <button type="button" className="btn" onClick={() => void connect()} disabled={busy}>
        {busy ? "Connecting…" : "Connect wallet on Arc"}
      </button>
      {error ? <p className="error-text">{error}</p> : null}
    </div>
  );
}
