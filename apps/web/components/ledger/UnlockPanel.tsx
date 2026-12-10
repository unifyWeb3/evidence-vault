"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CopyButton } from "@/components/ui/CopyButton";

type WalletProvider = {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
};

type SessionInfo = {
  authenticated: boolean;
  address?: string;
  kind?: string;
  demoMode?: boolean;
};

type UnlockState = "IDLE" | "AWAITING_SIGNATURE" | "CONFIRMING" | "UNLOCKED" | "FAILED";

const ARC_CHAIN_ID = "0x4cef52";
const ARC_RPC_URL = "https://rpc.testnet.arc.io";
const USDC_ADDRESS = "0x3600000000000000000000000000000000000000";
const VAULT_ADDRESS = process.env.NEXT_PUBLIC_ARC_VAULT_ADDRESS ?? "0xb3C39e0507c1F73dFC96fc3711724a246d82403B";
const ARC_GAS_PRICE_HEX = "0x4a817c800"; // 20 Gwei, the Arc Testnet mempool floor

function getProvider(): WalletProvider | null {
  if (typeof window === "undefined") return null;
  const eth = (window as unknown as { ethereum?: WalletProvider }).ethereum;
  return eth ?? null;
}

async function ensureArcChain(provider: WalletProvider): Promise<void> {
  const chainId = (await provider.request({ method: "eth_chainId" })) as string;
  if (chainId === ARC_CHAIN_ID) return;
  try {
    await provider.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: ARC_CHAIN_ID }],
    });
  } catch (error) {
    const code = (error as { code?: number }).code;
    if (code !== 4902) throw error;
    await provider.request({
      method: "wallet_addEthereumChain",
      params: [
        {
          chainId: ARC_CHAIN_ID,
          chainName: "Arc Testnet",
          nativeCurrency: { name: "USD Coin", symbol: "USDC", decimals: 18 },
          rpcUrls: [ARC_RPC_URL],
          blockExplorerUrls: ["https://explorer.testnet.arc.io"],
        },
      ],
    });
  }
}

function formatUsdc(price6: string): string {
  if (!/^[0-9]+$/.test(price6)) return price6;
  const value = BigInt(price6);
  const whole = value / 1_000_000n;
  const frac = (value % 1_000_000n).toString().padStart(6, "0").replace(/0+$/, "");
  return frac.length > 0 ? `${whole}.${frac}` : `${whole}`;
}

export function UnlockPanel({ itemId, price6 }: { itemId: string; price6: string }) {
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [state, setState] = useState<UnlockState>("IDLE");
  const [error, setError] = useState<string | null>(null);
  const [thesis, setThesis] = useState<string | null>(null);
  const [thesisHash, setThesisHash] = useState<string | null>(null);
  const [txHash, setTxHash] = useState<string | null>(null);
  const [passphrase, setPassphrase] = useState("");
  const unlockingRef = useRef(false);

  const refreshSession = useCallback(async () => {
    const response = await fetch("/api/auth/me", { cache: "no-store" });
    const data = (await response.json()) as SessionInfo;
    setSession(data);
    return data;
  }, []);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  const loadThesis = useCallback(async () => {
    if (unlockingRef.current) return;
    const response = await fetch(`/api/items/${itemId}/thesis`, { cache: "no-store" });
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      if (data.error === "NOT_UNLOCKED") {
        // A connected wallet that has not paid yet is a normal state, not an
        // error. Keep the unlock action available without a red toast.
        setState("IDLE");
        return;
      }
      setError(data.message ?? data.error ?? "The thesis could not be released.");
      setState("FAILED");
      return;
    }
    const data = await response.json();
    setError(null);
    setThesis(data.thesis as string);
    setThesisHash(data.thesisHash as string);
    setState("UNLOCKED");
  }, [itemId]);

  useEffect(() => {
    if (session?.authenticated) {
      void loadThesis().catch(() => undefined);
    }
  }, [session?.authenticated, loadThesis]);

  async function connectWallet() {
    setError(null);
    setState("AWAITING_SIGNATURE");
    try {
      const provider = getProvider();
      if (!provider) {
        setError("No browser wallet detected. Use the demo buyer path on this deployment.");
        setState("FAILED");
        return;
      }
      const accounts = (await provider.request({ method: "eth_requestAccounts" })) as string[];
      const address = accounts[0];
      if (!address) throw new Error("No account selected");

      const chainId = (await provider.request({ method: "eth_chainId" })) as string;
      if (chainId !== ARC_CHAIN_ID) {
        await ensureArcChain(provider);
      }

      const nonceResponse = await fetch("/api/auth/nonce", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ address }),
      });
      const nonce = await nonceResponse.json();
      const signature = (await provider.request({
        method: "personal_sign",
        params: [nonce.message, address],
      })) as string;

      const verifyResponse = await fetch("/api/auth/verify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ address, signature, nonceToken: nonce.nonceToken }),
      });
      if (!verifyResponse.ok) {
        const data = await verifyResponse.json().catch(() => ({}));
        throw new Error(data.error ?? "Signature rejected");
      }
      await refreshSession();
      setState("CONFIRMING");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Wallet connection failed.");
      setState("FAILED");
    }
  }

  async function unlockWithWallet() {
    setError(null);
    setState("AWAITING_SIGNATURE");
    unlockingRef.current = true;
    try {
      const provider = getProvider();
      if (!provider) throw new Error("No browser wallet detected");
      const accounts = (await provider.request({ method: "eth_requestAccounts" })) as string[];
      const from = accounts[0];
      const amount = BigInt(price6);
      const toHex = (value: bigint) => `0x${value.toString(16).padStart(64, "0")}`;

      const approve = await provider.request({
        method: "eth_sendTransaction",
        params: [
          {
            from,
            to: USDC_ADDRESS,
            data: `0x095ea7b3${VAULT_ADDRESS.slice(2).padStart(64, "0")}${toHex(amount)}`,
            value: "0x0",
            gasPrice: ARC_GAS_PRICE_HEX,
          },
        ],
      });
      await waitForReceipt(provider, approve as string);

      const unlock = await provider.request({
        method: "eth_sendTransaction",
        params: [
          {
            from,
            to: VAULT_ADDRESS,
            data: `0x6e1ac541${toHex(BigInt(itemId))}`,
            value: "0x0",
            gasPrice: ARC_GAS_PRICE_HEX,
          },
        ],
      });
      setTxHash(unlock as string);
      setState("CONFIRMING");

      const response = await fetch("/api/unlocks/confirm", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ itemId, txHash: unlock }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.message ?? data.error ?? "The unlock could not be confirmed");
      }
      setError(null);
      setThesis(data.thesis as string);
      setThesisHash(data.thesisHash as string);
      setState("UNLOCKED");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unlock failed.");
      setState("FAILED");
    } finally {
      unlockingRef.current = false;
    }
  }

  async function unlockAsDemoBuyer() {
    setError(null);
    setState("AWAITING_SIGNATURE");
    unlockingRef.current = true;
    try {
      const authResponse = await fetch("/api/auth/demo-buyer", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ passphrase }),
      });
      if (!authResponse.ok) {
        const data = await authResponse.json().catch(() => ({}));
        throw new Error(data.error === "PASSPHRASE_INVALID" ? "Passphrase rejected." : "Demo buyer unavailable.");
      }
      await refreshSession();
      const response = await fetch("/api/unlocks/demo", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ itemId }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.message ?? data.error ?? "The unlock could not be completed.");
      }
      setError(null);
      setTxHash((data.txHash as string) ?? null);
      setThesis(data.thesis as string);
      setThesisHash(data.thesisHash as string);
      setState("UNLOCKED");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Demo unlock failed.");
      setState("FAILED");
    } finally {
      unlockingRef.current = false;
    }
  }

  const connected = Boolean(session?.authenticated);
  const isDemoBuyer = session?.kind === "demo-buyer";

  return (
    <section className="unlock-panel" aria-label="Unlock thesis">
      <div className="unlock-head">
        <h2>Unlock thesis</h2>
        <span className="price">{formatUsdc(price6)} USDC</span>
      </div>

      {!connected ? (
        <>
          <p className="hint" style={{ marginTop: 0 }}>
            Paying USDC on Arc Testnet records the unlock on chain. The thesis is released only after
            the server reads your wallet from the contract.
          </p>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 14 }}>
            <button type="button" className="btn btn-primary" onClick={() => void connectWallet()}>
              Connect wallet and unlock
            </button>
          </div>
          {session?.demoMode ? (
            <div style={{ marginTop: 18, borderTop: "1px solid var(--line)", paddingTop: 16 }}>
              <p className="hint" style={{ marginTop: 0 }}>
                Demo buyer: a server-held funded wallet on Arc Testnet signs the same contract call.
              </p>
              <div className="field" style={{ marginBottom: 10 }}>
                <label htmlFor="demo-passphrase">Demo passphrase</label>
                <input
                  id="demo-passphrase"
                  className="input"
                  type="password"
                  autoComplete="off"
                  value={passphrase}
                  onChange={(event) => setPassphrase(event.target.value)}
                />
              </div>
              <button
                type="button"
                className="btn"
                onClick={() => void unlockAsDemoBuyer()}
                disabled={passphrase.length === 0}
              >
                Unlock with demo buyer
              </button>
            </div>
          ) : null}
        </>
      ) : null}

      {connected && !isDemoBuyer ? (
        <>
          <p className="hint" style={{ marginTop: 0 }}>
            Connected as <span className="num">{session?.address}</span>. The unlock is a USDC transfer
            from your wallet to the creator.
          </p>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 14 }}>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void unlockWithWallet()}
              disabled={state === "AWAITING_SIGNATURE" || state === "CONFIRMING"}
            >
              {state === "AWAITING_SIGNATURE"
                ? "Awaiting signature…"
                : state === "CONFIRMING"
                  ? "Confirming…"
                  : "Unlock thesis"}
            </button>
          </div>
        </>
      ) : null}

      {isDemoBuyer && state !== "UNLOCKED" ? (
        <>
          <p className="hint" style={{ marginTop: 0 }}>
            Signed in as the demo buyer <span className="num">{session?.address}</span>.
          </p>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 14 }}>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void unlockAsDemoBuyer()}
              disabled={state === "AWAITING_SIGNATURE" || state === "CONFIRMING"}
            >
              {state === "AWAITING_SIGNATURE"
                ? "Awaiting signature…"
                : state === "CONFIRMING"
                  ? "Confirming…"
                  : "Pay and unlock"}
            </button>
          </div>
        </>
      ) : null}

      {state === "UNLOCKED" && thesis ? (
        <>
          <p className="hint" style={{ marginTop: 0 }}>
            Released after verifying the on-chain unlock for{" "}
            <span className="num">{session?.address}</span>.
          </p>
          <pre className="thesis-body">{thesis}</pre>
          <div className="thesis-hash-row">
            <span className="micro">Thesis hash</span>
            <span className="hash">{thesisHash}</span>
            <CopyButton value={thesisHash ?? ""} />
            {txHash ? (
              <a
                className="btn btn-sm"
                href={`https://explorer.testnet.arc.io/tx/${txHash}`}
                target="_blank"
                rel="noreferrer noopener"
              >
                View unlock tx
              </a>
            ) : null}
          </div>
          <p className="hint">
            Recompute keccak256 over the UTF-8 bytes of the text above. It must equal the thesisHash
            committed on Arc.
          </p>
        </>
      ) : null}

      {error ? <div className="toast toast-error" style={{ marginTop: 14 }}>{error}</div> : null}
    </section>
  );
}

async function waitForReceipt(provider: WalletProvider, hash: string): Promise<void> {
  for (let attempt = 0; attempt < 90; attempt += 1) {
    const receipt = (await provider.request({
      method: "eth_getTransactionReceipt",
      params: [hash],
    })) as { status?: string } | null;
    if (receipt && receipt.status) {
      if (receipt.status !== "0x1") throw new Error("The transaction reverted.");
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 1200));
  }
  throw new Error("Timed out waiting for the transaction receipt.");
}
