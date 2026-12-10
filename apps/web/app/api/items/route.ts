import { NextResponse } from "next/server";
import { buildFeed } from "@/lib/feed";

export const dynamic = "force-dynamic";

export async function GET() {
  const feed = await buildFeed();
  return NextResponse.json(feed, {
    headers: { "cache-control": "no-store" },
  });
}
