import { NextResponse } from "next/server";
import type { Hash } from "viem";
import { getSession } from "@/lib/session";
import { serverEnv } from "@/lib/env";
import { unlockWithKey, verifyUnlockReceipt, isUnlocked, getItem } from "@/lib/arc";
import { upsertUnlock } from "@/lib/db";
import { releaseThesis } from "@/lib/thesis";
import { ensureHydrated, flushState } from "@/lib/persistence";

export const dynamic = "force-dynamic";

/**
 * Demo-only unlock path. The server holds the funded demo buyer key, signs the
 * real Arc `unlockThesis` transaction, and waits for the receipt. It is gated
 * behind DEMO_MODE and a signed-in demo-buyer session.
 */
export async function POST(req: Request) {
  await ensureHydrated();
  if (!serverEnv.demoMode || !serverEnv.demoBuyerPrivateKey) {
    return NextResponse.json({ error: "DEMO_DISABLED" }, { status: 404 });
  }
  const session = getSession(req);
  if (!session || session.kind !== "demo-buyer") {
    return NextResponse.json({ error: "DEMO_SESSION_REQUIRED" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
  }
  const itemId = Number((body as { itemId?: unknown }).itemId);
  if (!Number.isInteger(itemId) || itemId < 1) {
    return NextResponse.json({ error: "INVALID_ITEM_ID" }, { status: 400 });
  }

  const item = await getItem(itemId);
  if (!item) return NextResponse.json({ error: "ITEM_NOT_FOUND" }, { status: 404 });

  const alreadyUnlocked = await isUnlocked(itemId, session.address);
  if (alreadyUnlocked) {
    const release = await releaseThesis(itemId, session.address);
    if (!release.ok) {
      return NextResponse.json({ error: release.code, message: release.message }, { status: release.status });
    }
    return NextResponse.json({
      itemId: String(itemId),
      thesis: release.thesis,
      thesisHash: release.thesisHash,
      txHash: null,
      alreadyUnlocked: true,
    });
  }

  const { txHash, price6 } = await unlockWithKey(serverEnv.demoBuyerPrivateKey, itemId);
  const verification = await verifyUnlockReceipt(txHash as Hash, itemId, session.address);
  if (!verification.ok) {
    return NextResponse.json(
      { error: "UNLOCK_NOT_VERIFIED", message: verification.error ?? "Unlock transaction not verified" },
      { status: 409 },
    );
  }

  upsertUnlock({
    itemId,
    buyerAddress: session.address,
    txHash,
    price6: price6.toString(),
  });
  await flushState();

  const release = await releaseThesis(itemId, session.address);
  if (!release.ok) {
    return NextResponse.json({ error: release.code, message: release.message }, { status: release.status });
  }

  return NextResponse.json({
    itemId: String(itemId),
    thesis: release.thesis,
    thesisHash: release.thesisHash,
    txHash,
    alreadyUnlocked: false,
  });
}
