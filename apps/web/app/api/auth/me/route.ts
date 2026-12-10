import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { serverEnv } from "@/lib/env";

export async function GET(req: Request) {
  const session = getSession(req);
  if (!session) {
    return NextResponse.json({ authenticated: false, demoMode: serverEnv.demoMode });
  }
  return NextResponse.json({
    authenticated: true,
    address: session.address,
    kind: session.kind,
    demoMode: serverEnv.demoMode,
  });
}
