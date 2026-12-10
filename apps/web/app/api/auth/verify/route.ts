import { NextResponse } from "next/server";
import { verifyMessage } from "viem";
import { createSession, readNonce, sessionCookie, signInMessage } from "@/lib/session";

const ADDRESS_RE = /^0x[0-9a-fA-F]{40}$/;

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
  }
  const { address, signature, nonceToken } = body as {
    address?: unknown;
    signature?: unknown;
    nonceToken?: unknown;
  };
  if (typeof address !== "string" || !ADDRESS_RE.test(address)) {
    return NextResponse.json({ error: "INVALID_ADDRESS" }, { status: 400 });
  }
  if (typeof signature !== "string" || !signature.startsWith("0x")) {
    return NextResponse.json({ error: "INVALID_SIGNATURE" }, { status: 400 });
  }
  if (typeof nonceToken !== "string") {
    return NextResponse.json({ error: "INVALID_NONCE" }, { status: 400 });
  }
  const nonce = readNonce(nonceToken);
  if (!nonce) {
    return NextResponse.json({ error: "NONCE_EXPIRED" }, { status: 400 });
  }
  if (nonce.address.toLowerCase() !== address.toLowerCase()) {
    return NextResponse.json({ error: "NONCE_ADDRESS_MISMATCH" }, { status: 400 });
  }
  const message = signInMessage(nonce.address, nonce.nonce, nonce.issuedAt);
  let valid = false;
  try {
    valid = await verifyMessage({
      address: nonce.address,
      message,
      signature: signature as `0x${string}`,
    });
  } catch {
    valid = false;
  }
  if (!valid) {
    return NextResponse.json({ error: "SIGNATURE_INVALID" }, { status: 401 });
  }
  const token = createSession({ address: nonce.address, kind: "wallet" });
  const response = NextResponse.json({ address: nonce.address, kind: "wallet" });
  response.headers.append("Set-Cookie", sessionCookie(token));
  return response;
}
