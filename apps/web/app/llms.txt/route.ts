import {
  ARC_CHAIN_ID,
  ARC_EXPLORER,
  ARC_VAULT_ADDRESS,
  WALRUS_AGGREGATOR,
} from "@/lib/constants";

export const dynamic = "force-dynamic";

/**
 * Agent-readable summary of the public app. Every claim here is enforced by the
 * contract or the verifier; none of it depends on a signed-in session.
 */
export function GET(request: Request) {
  const origin = new URL(request.url).origin;

  const body = `# Evidence Vault

> Research with a receipt: exact evidence bytes on Walrus, a keccak256 commitment on Arc, and a USDC-gated thesis.

Evidence Vault is a working testnet application, not a whitepaper. Each published item commits
keccak256 of a JSON evidence packet to an immutable contract on Arc Testnet. The packet itself is
stored on Walrus, so anyone can fetch the exact bytes and recompute the hash.

## Links

- App: ${origin}/
- Proof sheet: ${origin}/verify/10
- Receipt: ${origin}/receipts/10
- Docs: ${origin}/docs
- Contract: ${ARC_EXPLORER}/address/${ARC_VAULT_ADDRESS}
- Repository: https://github.com/unifyWeb3/evidence-vault

## Verify an item

- Web: ${origin}/verify/<id>
- CLI: node scripts/verify-item.mjs <id>
- Contract: ${ARC_VAULT_ADDRESS} on Arc Testnet, chain ${ARC_CHAIN_ID}
- Walrus aggregator: ${WALRUS_AGGREGATOR}

The web proof sheet and the CLI both read the item with eth_call, fetch the blob from the Walrus
aggregator, recompute keccak256 over the exact bytes, and compare the result to evidenceHash. The
web page makes no same-origin API calls and needs no wallet or account.

## What the proof establishes

- The bytes served at the blob ID hash to the value committed on Arc.
- The commitment is over exact bytes, not a canonicalized re-serialization. A single changed byte
  fails the check.
- capturedAt and observedAt live inside the hashed packet, so the recorded capture time is part of
  the commitment.
- Unlocking a gated thesis is a real USDC transfer on Arc, checked against the committed thesisHash.

## Limits

- Testnet only. Walrus blobs are registered for 53 epochs (about 53 days) and are not permanent.
- The commitment proves integrity against the published bytes, not the truth of the evidence.
- The gated thesis is encrypted at rest by the application; only its hash is committed on Arc.
- Item 2 is a deliberate mismatch fixture used to exercise the HASH_MISMATCH path.
`;

  return new Response(body, {
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "public, max-age=300",
    },
  });
}
