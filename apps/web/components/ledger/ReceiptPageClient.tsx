"use client";

import { ReceiptLedger } from "@/components/ledger/ReceiptLedger";
import { UnlockPanel } from "@/components/ledger/UnlockPanel";

export function ReceiptPageClient({
  itemId,
  price6,
}: {
  itemId: string;
  price6: string;
}) {
  return (
    <>
      <ReceiptLedger itemId={itemId}>
        <UnlockPanel itemId={itemId} price6={price6} />
      </ReceiptLedger>
    </>
  );
}
