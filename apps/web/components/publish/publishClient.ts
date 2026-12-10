"use client";

import { getInjectedProvider, signPublishItem, type CommitArgs } from "@/lib/arc-client";

/**
 * Sign `publishItem` in the publisher's own wallet and hand the mined
 * transaction back to the server so it can link the item id to the draft.
 */
export async function signAndLinkPublishedItem(params: {
  commit: CommitArgs;
  draftId: string;
  expectedAddress: string;
}): Promise<{ txHash: string; itemId: number | null }> {
  const provider = getInjectedProvider();
  if (!provider) {
    throw new Error("No browser wallet detected. Reconnect the wallet and try again.");
  }
  const accounts = (await provider.request({ method: "eth_requestAccounts" })) as string[];
  const account = accounts[0] as `0x${string}`;
  if (!account) throw new Error("No account selected in the wallet.");
  if (account.toLowerCase() !== params.expectedAddress.toLowerCase()) {
    throw new Error("The connected wallet is not the wallet that authorized this session.");
  }

  const txHash = await signPublishItem(provider, account, params.commit);

  const response = await fetch("/api/publish", {
    method: "POST",
    headers: { "content-type": "application/json", "idempotency-key": params.draftId },
    body: JSON.stringify({ draftId: params.draftId, txHash }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.message ?? data.error ?? "The transaction could not be linked to the item.");
  }
  return { txHash, itemId: (data.itemId as number | null) ?? null };
}
