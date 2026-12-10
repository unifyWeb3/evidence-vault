import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { releaseThesis } from "@/lib/thesis";

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = getSession(req);
  if (!session) {
    return NextResponse.json(
      { error: "SESSION_REQUIRED", message: "Connect a wallet to read the gated thesis" },
      { status: 403 },
    );
  }

  const { id } = await params;
  const itemId = Number(id);
  if (!Number.isInteger(itemId) || itemId < 1) {
    return NextResponse.json({ error: "INVALID_ITEM_ID" }, { status: 400 });
  }

  const result = await releaseThesis(itemId, session.address);
  if (!result.ok) {
    return NextResponse.json({ error: result.code, message: result.message }, { status: result.status });
  }

  return NextResponse.json(
    {
      itemId: String(result.itemId),
      thesis: result.thesis,
      thesisHash: result.thesisHash,
      buyer: session.address,
    },
    { headers: { "cache-control": "no-store" } },
  );
}
