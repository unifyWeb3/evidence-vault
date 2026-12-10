import { NextResponse } from "next/server";
import { createSession, sessionCookie } from "@/lib/session";
import { serverEnv } from "@/lib/env";

export const dynamic = "force-dynamic";

/**
 * One-click Judge Demo Mode.
 *
 * Reviewers can exercise the full live collector -> Morse/Walrus -> Arc
 * publish flow without an Arc testnet wallet or testnet USDC. The session is
 * custodial: it publishes as the server-held publisher key, exactly like the
 * passphrase-gated publisher session, and it is only available when
 * `JUDGE_DEMO_MODE=1` is set on the deployment.
 */
export async function POST() {
  if (!serverEnv.judgeDemoMode) {
    return NextResponse.json({ error: "JUDGE_DEMO_MODE_DISABLED" }, { status: 404 });
  }
  const token = createSession({ address: serverEnv.arcPublisherAddress, kind: "judge" });
  const response = NextResponse.json({
    address: serverEnv.arcPublisherAddress,
    kind: "judge",
    demoMode: true,
  });
  response.headers.append("Set-Cookie", sessionCookie(token));
  return response;
}
