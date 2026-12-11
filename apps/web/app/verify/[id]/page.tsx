import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProofSheet } from "@/components/ledger/ProofSheet";

export const metadata: Metadata = {
  title: "Proof sheet | Evidence Vault",
  description:
    "Verify an Evidence Vault item with no wallet: read the commitment from Arc, fetch the preimage from Walrus, and recompute keccak256 in the browser.",
};

export default async function VerifyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const itemId = Number(id);
  if (!Number.isInteger(itemId) || itemId < 1) notFound();

  return <ProofSheet itemId={String(itemId)} />;
}
