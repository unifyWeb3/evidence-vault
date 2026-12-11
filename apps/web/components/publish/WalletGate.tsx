"use client";

import { useState } from "react";
import {
  ARC_RPC_URL,
  ensureArcChain,
  getInjectedProvider,
  type ArcNetworkProgress,
} from "@/lib/arc-client";

const NETWORK_COPY: Record<ArcNetworkProgress, string> = {
  checking: "Reading the connected network",
  switching: "Switch to Arc Testnet in your wallet",
  adding: "Add Arc Testnet to your wallet",
  confirming: "Confirm Arc Testnet in your wallet",
  ready: "Connected on Arc Testnet",
};

export function WalletGate({ onAuthorized }: { onAuthorized: (address: string) => void }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [phase, setPhase] = useState<"wallet" | "network" | "signature" | null>(null);
  const [network, setNetwork] = useState<ArcNetworkProgress | null>(null);

  async function connect() {
    setBusy(true);
    setError(null);
    setPhase("wallet");
    setNetwork(null);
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

      setPhase("network");
      await ensureArcChain(provider, setNetwork);

      setPhase("signature");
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
      setPhase(null);
      setNetwork(null);
    }
  }

  const label = busy
    ? phase === "wallet"
      ? "Waiting for wallet"
      : phase === "network"
        ? "Preparing Arc Testnet"
        : "Waiting for signature"
    : "Connect wallet";

  return (
    <div className="access-card">
      <div className="access-card-top">
        <span className="access-index">01</span>
      </div>
      <h2>Publish with your wallet</h2>
      <p>
        Your wallet signs the <span className="mono">publishItem</span> transaction on Arc Testnet.
        Evidence Vault prepares the preimage and stores it on Walrus. You need testnet gas, not USDC.
      </p>
      <p className="wallet-network-status" aria-live="polite">
        {phase === "network" && network
          ? NETWORK_COPY[network]
          : phase === "signature"
            ? "Sign the message to create the publisher session"
            : `Arc Testnet · chain 5042002 · ${ARC_RPC_URL.replace("https://", "")}`}
      </p>
      <button type="button" className="btn" onClick={() => void connect()} disabled={busy}>
        {label}
      </button>
      {error ? <p className="error-text">{error}</p> : null}
    </div>
  );
}
