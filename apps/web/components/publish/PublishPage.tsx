"use client";

import { useEffect, useState } from "react";
import { PublishStudio } from "@/components/publish/PublishStudio";
import { PublisherGate } from "@/components/publish/PublisherGate";

export function PublishPage() {
  const [address, setAddress] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled) return;
        if (data?.authenticated && data.kind === "publisher") setAddress(data.address as string);
        setChecked(true);
      })
      .catch(() => {
        if (!cancelled) setChecked(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <>
      <div className="page-head">
        <h1>Publish</h1>
        <p>
          Compose a research item. The evidence preimage is public and immutable once stored; the
          thesis body is gated behind an on-chain USDC unlock.
        </p>
      </div>

      {!checked ? null : address ? (
        <PublishStudio publisherAddress={address} />
      ) : (
        <PublisherGate onAuthorized={setAddress} />
      )}
    </>
  );
}
