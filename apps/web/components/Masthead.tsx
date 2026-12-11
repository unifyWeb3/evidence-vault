"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { BrandMark } from "@/components/ui/BrandMark";

const VAULT_ADDRESS = process.env.NEXT_PUBLIC_ARC_VAULT_ADDRESS ?? "0xb3C39e0507c1F73dFC96fc3711724a246d82403B";

function shortAddress(address: string): string {
  if (address.length < 12) return address;
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

export function Masthead() {
  const pathname = usePathname();
  const [address, setAddress] = useState<string | null>(null);
  const [kind, setKind] = useState<string | null>(null);
  // The proof sheet is deliberately walletless: it renders its own bare header
  // and must not call the session endpoint from the browser.
  const bare = pathname.startsWith("/verify/");

  useEffect(() => {
    if (bare) return;
    let cancelled = false;
    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled && data?.authenticated) {
          setAddress(data.address as string);
          setKind((data.kind as string) ?? null);
        } else if (!cancelled) {
          setAddress(null);
          setKind(null);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [pathname, bare]);

  if (bare) return null;

  const onVault = pathname === "/" || pathname.startsWith("/receipts");

  return (
    <header className="masthead">
      <div className="masthead-inner">
        <Link className="brand" href="/" aria-label="Evidence Vault home">
          <BrandMark className="brand-mark" />
          <span className="brand-name">Evidence Vault</span>
        </Link>

        <nav className="masthead-nav" aria-label="Primary">
          <Link className="masthead-link" href="/" aria-current={onVault ? "page" : undefined}>
            Vault
          </Link>
          <Link className="masthead-link" href="/#how-it-works">
            How it works
          </Link>
          <Link
            className="masthead-link"
            href="/docs"
            aria-current={pathname === "/docs" ? "page" : undefined}
          >
            Docs
          </Link>
          <a
            className="masthead-link masthead-contract"
            href={`https://explorer.testnet.arc.io/address/${VAULT_ADDRESS}`}
            target="_blank"
            rel="noreferrer noopener"
            title={VAULT_ADDRESS}
          >
            Contract {shortAddress(VAULT_ADDRESS)}
          </a>
        </nav>

        <div className="masthead-actions">
          <span className="network-pill">
            <span className="network-dot" aria-hidden="true" />
            Arc Testnet · 5042002
          </span>
          {address ? (
            <span className="session-chip" title={address}>
              {kind === "publisher" ? "Publisher" : kind === "demo-buyer" ? "Demo" : "Wallet"}{" "}
              {shortAddress(address)}
            </span>
          ) : null}
          <Link className="btn btn-primary btn-sm masthead-cta" href="/publish">
            Publish
          </Link>
        </div>
      </div>
    </header>
  );
}
