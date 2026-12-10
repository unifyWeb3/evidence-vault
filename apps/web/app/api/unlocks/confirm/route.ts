import { NextResponse } from "next/server";
import type { Hash } from "viem";
import { getSession } from "@/lib/session";
import { verifyUnlockReceipt, isUnlocked, getItem } from "@/lib/arc";
import { upsertUnlock, getUnlock } from "@/lib/db";
import { releaseThesis } from "@/lib/thesis";
import { ensureHydrated, flushState } from "@/lib/persistence";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  await ensureHydrated();
  const session = getSession(req);
  if (!session) {
    return NextResponse.json({ error: "SESSION_REQUIRED" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
  }
  const { itemId, txHash } = body as { itemId?: unknown; txHash?: unknown };
  const numericItemId = Number(itemId);
  if (!Number.isInteger(numericItemId) || numericItemId < 1) {
    return NextResponse.json({ error: "INVALID_ITEM_ID" }, { status: 400 });
  }
  if (typeof txHash !== "string" || !/^0x[0-9a-fA-F]{64}$/.test(txHash)) {
    return NextResponse.json({ error: "INVALID_TX_HASH" }, { status: 400 });
  }

  const item = await getItem(numericItemId);
  if (!item) return NextResponse.json({ error: "ITEM_NOT_FOUND" }, { status: 404 });

  const verification = await verifyUnlockReceipt(txHash as Hash, numericItemId, session.address);
  if (!verification.ok) {
    return NextResponse.json(
      { error: "UNLOCK_NOT_VERIFIED", message: verification.error ?? "Unlock transaction not verified" },
      { status: 409 },
    );
  }
  if (verification.price6 !== item.unlockPrice6) {
    return NextResponse.json(
      { error: "PRICE_MISMATCH", message: "Unlock price does not match the published item" },
      { status: 409 },
    );
  }

  const unlockedOnChain = await isUnlocked(numericItemId, session.address);
  if (!unlockedOnChain) {
    return NextResponse.json(
      { error: "NOT_UNLOCKED", message: "Arc does not record an unlock for this wallet" },
      { status: 403 },
    );
  }

  upsertUnlock({
    itemId: numericItemId,
    buyerAddress: session.address,
    txHash,
    price6: verification.price6!.toString(),
  });
  await flushState();

  const release = await releaseThesis(numericItemId, session.address);
  if (!release.ok) {
    return NextResponse.json({ error: release.code, message: release.message }, { status: release.status });
  }

  const existing = getUnlock(numericItemId, session.address);
  return NextResponse.json(
    {
      itemId: String(numericItemId),
      thesis: release.thesis,
      thesisHash: release.thesisHash,
      txHash,
      unlockedAt: existing?.unlocked_at ?? new Date().toISOString(),
    },
    { headers: { "cache-control": "no-store" } },
  );
}
