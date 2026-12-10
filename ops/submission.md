# Submission — Evidence Vault

Prepared 2026-12-09. Facts below are compiled from the live deployment and the acceptance evidence; fill the marked fields before submitting.

## Fields

| Field | Value |
| --- | --- |
| Project name | Evidence Vault |
| Tagline | Research and market calls with a public preimage: exact evidence bytes on Walrus, `keccak256` commitment on Arc, USDC-gated thesis. |
| Challenge | Canteen Arc + Walrus Challenge |
| Network | Arc Testnet (`5042002`) + Walrus Testnet |
| Contract | `0xb3C39e0507c1F73dFC96fc3711724a246d82403B` |
| Deployment tx | `0xecf5cd9efd63b17e23df91534a08c03c875130d473c3444f0a4ec760754b03b4` |
| Explorer | https://explorer.testnet.arc.io/address/0xb3C39e0507c1F73dFC96fc3711724a246d82403B |
| Contract verified | Yes (Blockscout) |
| Demo video | `ops/demo/evidence-vault-demo.mp4` — 94.3 s, 1280×720, H.264, 3,154,462 bytes |
| Demo video SHA-256 | `c7308ccda510ad885c10f67c4791aef6327b962e3d660242bda9becd3519f63b` |
| Acceptance report | `ops/acceptance/results.md` — 10 / 10 PASS |
| Claims registry | `ops/claims.json` |
| Repository URL | **TO FILL** — this directory is not currently a Git repository and has no remote |
| Live app URL | **TO FILL** — the app currently runs locally at `http://localhost:3000`; no public deployment exists |
| Team / contact | **TO FILL** |

## Demo items

| Item | Title | Evidence bytes | Price | Publish tx | Unlock tx |
| --- | --- | --- | --- | --- | --- |
| 1 | Arc testnet enforces a 20 Gwei fee floor at the mempool | 2,788 | 0.25 USDC | `0x4750d218…d8c659b2` | `0xbebfb788…4af52c201` |
| 3 | Walrus blob IDs encode a little-endian object ID | 1,506 | 0.30 USDC | `0xf43ab695…d91af37` | — (not used in the final demo) |
| 4 | Arc emits two USDC transfer logs for one payment | 2,858 | 0.20 USDC | `0x4528cd34…3863f7a5` | `0xfa2db386…c23ce56` |

Item 2 is a tamper fixture with a deliberately wrong `evidenceHash`; the verifier returns `HASH_MISMATCH`. It is excluded from the application feed.

## What the demo shows

1. Home ledger with three live items, each returning `MATCH`.
2. Receipt page: Arc commitment, Morse entry, Walrus blob, local preimage, live recompute.
3. `Re-verify Live` re-reads Arc and Walrus and recomputes the hash.
4. Real 0.20 USDC unlock of item 4 on Arc, then thesis release with `thesisHash`.
5. Tamper item: `HASH_MISMATCH`.
6. Verbatim scope disclosure: integrity is proven; truth and permanence are not.

## Verification commands

```sh
cd apps/web
node scripts/verify-receipt.mjs 1
node scripts/verify-receipt.mjs 3
node scripts/verify-receipt.mjs 4
node scripts/verify-receipt.mjs 2   # exits 1 with HASH_MISMATCH by design
node scripts/acceptance-stranger.mjs 1
node scripts/acceptance-morse-failure.mjs
node scripts/acceptance-restart.mjs
cd ../..
node scripts/build-report.mjs       # regenerates claims.json and results.md
```

## Before submitting

- [ ] Publish the source to the repository URL required by the event.
- [ ] Provide a public app URL, or confirm the event accepts the recorded demo and local run instructions.
- [ ] Confirm the demo video URL is reachable without authentication.
- [ ] Do not upload `apps/web/.env.local`, `apps/web/data/`, or any key material. They are excluded by `.gitignore`.
