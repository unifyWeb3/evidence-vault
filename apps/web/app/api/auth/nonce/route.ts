import { NextResponse } from "next/server";
import { createNonce, signInMessage } from "@/lib/session";

const ADDRESS_RE = /^0x[0-9a-fA-F]{40}$/;

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
  }
  const address = (body as { address?: unknown }).address;
  if (typeof address !== "string" || !ADDRESS_RE.test(address)) {
    return NextResponse.json({ error: "INVALID_ADDRESS" }, { status: 400 });
  }
  const normalized = address.toLowerCase() as `0x${string}`;
  const { token, payload } = createNonce(normalized);
  return NextResponse.json({
    address: normalized,
    nonceToken: token,
    message: signInMessage(normalized, payload.nonce, payload.issuedAt),
  });
}
