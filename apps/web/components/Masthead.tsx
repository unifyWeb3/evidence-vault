"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const VAULT_ADDRESS = process.env.NEXT_PUBLIC_ARC_VAULT_ADDRESS ?? "0xb3C39e0507c1F73dFC96fc3711724a246d82403B";

function shortAddress(address: string): string {
  if (address.length < 12) return address;
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

export function Masthead() {
  const pathname = usePathname();
  const [address, setAddress] = useState<string | null>(null);
  const [kind, setKind] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled && data?.authenticated) {
          setAddress(data.address as string);
          setKind((data.kind as string) ?? null);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  return (
    <header className="masthead">
      <div className="masthead-inner">
        <Link className="brand" href="/">
          Evidence Vault <span>· Arc</span>
        </Link>
        <nav className="masthead-meta">
          <span className="micro">Arc Testnet · 5042002</span>
          <Link
            className="masthead-link"
            href="/publish"
            aria-current={pathname === "/publish" ? "page" : undefined}
          >
            Publish
          </Link>
          <Link
            className="masthead-link"
            href="/"
            aria-current={pathname === "/" ? "page" : undefined}
          >
            Vault
          </Link>
          <Link
            className="masthead-link"
            href="/docs"
            aria-current={pathname === "/docs" ? "page" : undefined}
          >
            Docs
          </Link>
          <a
            className="masthead-link"
            href={`https://explorer.testnet.arc.io/address/${VAULT_ADDRESS}`}
            target="_blank"
            rel="noreferrer noopener"
          >
            Vault {shortAddress(VAULT_ADDRESS)}
          </a>
          {address ? (
            <span className="masthead-link" title={address}>
              {kind === "publisher" ? "Publisher " : kind === "demo-buyer" ? "Demo " : ""}
              {shortAddress(address)}
            </span>
          ) : null}
        </nav>
      </div>
    </header>
  );
}
