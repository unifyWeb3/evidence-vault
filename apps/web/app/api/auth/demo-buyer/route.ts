import { NextResponse } from "next/server";
import { createSession, safeEqual, sessionCookie } from "@/lib/session";
import { serverEnv } from "@/lib/env";

export async function POST(req: Request) {
  if (!serverEnv.demoMode || !serverEnv.demoBuyerAddress || !serverEnv.demoBuyerPrivateKey) {
    return NextResponse.json({ error: "DEMO_DISABLED" }, { status: 404 });
  }
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
  }
  const passphrase = (body as { passphrase?: unknown }).passphrase;
  if (typeof passphrase !== "string" || !serverEnv.demoPassphrase || !safeEqual(passphrase, serverEnv.demoPassphrase)) {
    return NextResponse.json({ error: "PASSPHRASE_INVALID" }, { status: 401 });
  }
  const token = createSession({ address: serverEnv.demoBuyerAddress, kind: "demo-buyer" });
  const response = NextResponse.json({ address: serverEnv.demoBuyerAddress, kind: "demo-buyer" });
  response.headers.append("Set-Cookie", sessionCookie(token));
  return response;
}
