"use client";

import { useCallback, useEffect, useState } from "react";
import { PublishStudio } from "@/components/publish/PublishStudio";
import { PublisherGate } from "@/components/publish/PublisherGate";
import { WalletGate } from "@/components/publish/WalletGate";
import { JudgeGate } from "@/components/publish/JudgeGate";

type Session = {
  kind: string;
  address: string;
};

export function PublishPage() {
  const [session, setSession] = useState<Session | null>(null);
  const [checked, setChecked] = useState(false);
  const [judgeAvailable, setJudgeAvailable] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/api/auth/me", { cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (data?.authenticated) {
        setSession({ kind: String(data.kind), address: String(data.address) });
      } else {
        setSession(null);
      }
      setJudgeAvailable(data?.judgeDemoMode === true);
    } catch {
      setSession(null);
    } finally {
      setChecked(true);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const walletMode = session?.kind === "wallet";
  const judgeMode = session?.kind === "judge";
  const publisherMode = session?.kind === "publisher" || judgeMode;

  return (
    <>
      <div className="page-head">
        <div className="receipt-header">
          <div>
            <h1>Publish</h1>
            <p>
              Compose a research item. The evidence preimage is public and immutable once stored; the
              thesis body is gated behind an on-chain USDC unlock.
            </p>
          </div>
          <span className="asof">Arc Testnet · 5042002</span>
        </div>
      </div>

      {!checked ? null : session ? (
        <>
          <div className={`mode-banner${judgeMode ? " is-judge" : ""}`}>
            <p>
              {walletMode ? (
                <>
                  Connected wallet <span className="mono">{session.address}</span> signs the Arc
                  commitment. Evidence Vault stores the preimage; your wallet publishes it.
                </>
              ) : judgeMode ? (
                <>
                  <strong>Judge Demo Mode</strong> — custodial publisher key. Items published in this
                  session are real Arc commitments, not simulations.
                </>
              ) : (
                <>
                  Publisher session <span className="mono">{session.address}</span> — the custodial
                  publisher key signs the Arc commitment.
                </>
              )}
            </p>
            {walletMode ? <span className="wallet-chip">wallet connected</span> : null}
            {judgeMode ? <span className="wallet-chip">judge session</span> : null}
          </div>
          <PublishStudio
            publisherAddress={session.address}
            publisherMode={walletMode ? "wallet" : "server"}
          />
        </>
      ) : (
        <>
          <div className="access-grid">
            <WalletGate
              onAuthorized={(address) => setSession({ kind: "wallet", address })}
            />
            {judgeAvailable ? (
              <JudgeGate
                onAuthorized={(address) => setSession({ kind: "judge", address })}
              />
            ) : null}
            <PublisherGate
              onAuthorized={(address) => setSession({ kind: "publisher", address })}
            />
          </div>
          <p className="hint">
            Every path ends in the same place: the same canonical preimage, the same Walrus blob, and
            the same <span className="mono">keccak256</span> commitment on Arc. Only the signer
            changes.
          </p>
        </>
      )}
    </>
  );
}
