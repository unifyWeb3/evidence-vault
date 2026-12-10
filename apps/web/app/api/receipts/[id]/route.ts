import { NextResponse } from "next/server";
import { buildReceipt } from "@/lib/receipts";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const itemId = Number(id);
  if (!Number.isInteger(itemId) || itemId < 1) {
    return NextResponse.json({ error: "INVALID_ITEM_ID" }, { status: 400 });
  }

  const receipt = await buildReceipt(itemId);
  if (!receipt) {
    return NextResponse.json({ error: "ITEM_NOT_FOUND" }, { status: 404 });
  }

  return NextResponse.json(receipt, {
    status: 200,
    headers: { "cache-control": "no-store" },
  });
}
