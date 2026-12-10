import { NextResponse } from "next/server";
import { createSession, safeEqual, sessionCookie } from "@/lib/session";
import { serverEnv } from "@/lib/env";

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
  }
  const passphrase = (body as { passphrase?: unknown }).passphrase;
  if (typeof passphrase !== "string" || passphrase.length === 0) {
    return NextResponse.json({ error: "PASSPHRASE_REQUIRED" }, { status: 400 });
  }
  if (!safeEqual(passphrase, serverEnv.publisherPassphrase)) {
    return NextResponse.json({ error: "PASSPHRASE_INVALID" }, { status: 401 });
  }
  const token = createSession({ address: serverEnv.arcPublisherAddress, kind: "publisher" });
  const response = NextResponse.json({ address: serverEnv.arcPublisherAddress, kind: "publisher" });
  response.headers.append("Set-Cookie", sessionCookie(token));
  return response;
}
