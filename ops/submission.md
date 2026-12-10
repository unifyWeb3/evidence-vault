# Submission — Evidence Vault

Generated 2026-12-10T07:17:12.403Z from the public acceptance evidence in `ops/acceptance/public/`. Every identifier, hash, count, and duration below is copied from `ops/claims.json`.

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
| Contract verified | yes (Blockscout) |
| Repository URL | https://github.com/unifyWeb3/evidence-vault |
| Live app URL | https://evidence-vault-one.vercel.app |
| Live-ingested item | item 6 — Walrus still serves item 5's preimage byte-for-byte, and it hashes to the Arc commitment (Arc tx `0x8820eca4d23d5139fb49644c3900b5b25b132e207e51fac71dc41da3721be400`, Morse entry 7) |
| Demo video | `ops/demo/evidence-vault-demo.mp4` — 99.6 s, 1280×720, H.264, 2,880,022 bytes |
| Demo video SHA-256 | `07daf854750b6062e2decc9b4f12808776d6f676824077e4a52ef3d7a409f1d7` |
| Acceptance report | `ops/acceptance/results.md` — 10 / 10 PASS |
| Claims registry | `ops/claims.json` |

## Published items

| Item | Title | Evidence bytes | Price | Publish tx | Sources |
| --- | --- | --- | --- | --- | --- |
| 1 | Arc testnet enforces a 20 Gwei fee floor at the mempool | 2,788 | 0.25 USDC | `0x4750d2187ae3102fd3a76a2a397da19c31c460f4bb8ba75154a46f07d8c659b2` | 3 |
| 3 | Walrus blob IDs encode a little-endian object ID | 1,506 | 0.3 USDC | `0xf43ab695074f047e123af06a6bd66a4f6d81177540aa6083724aeec70d91af37` | 1 |
| 4 | Arc emits two USDC transfer logs for one payment | 2,858 | 0.2 USDC | `0x4528cd349138db30a03e0054cfc18f73b97c2dceceb715c90746b1273863f7a5` | 3 |
| 5 | Arc's 20 Gwei floor holds on a live block, at exactly 20 Gwei | 5,228 | 0.15 USDC | `0x3d4f5bbefb940f67f9a77b39b43a25c4566a4dfb1e345ab4cd04795f9e149dd4` | 2 |
| 6 | Walrus still serves item 5's preimage byte-for-byte, and it hashes to the Arc commitment | 10,942 | 0.15 USDC | `0x8820eca4d23d5139fb49644c3900b5b25b132e207e51fac71dc41da3721be400` | 2 |

Item 2 is a tamper fixture with a deliberately wrong `evidenceHash`; the verifier returns `HASH_MISMATCH`. It is excluded from the application feed.

A real unlock is on chain for item 4: buyer `0x246C408BAe6103151981d1a329D4Aa39dE7CDb6e` paid 0.2 USDC in tx `0xfa2db3861b268933ae3ba26219f39aede10abd44ebd1ace4e8a3b1855c23ce56` at block 76491815.

## What the demo shows

1. The live vault at the public URL: every item stores its evidence bytes on Walrus and commits `keccak256` on Arc.
2. A receipt with the four-row cryptographic ledger, structured source cards (claim, URL, timestamp, raw JSON toggle), and the creator track record.
3. **Re-verify Live** running in the browser: `eth_chainId`, `getItem`, the Walrus blob, a local `keccak256` recompute, and a `MATCH` verdict with no backend call.
4. The **Collect Live Evidence** tab: an Arc tx hash, an Arc address, or an HTTPS source become a structured evidence packet with exact capture timestamps.
5. The item published through that collector (item 6), its receipt, and its two captured sources.
6. The tamper fixture returning `HASH_MISMATCH`.
7. The independent CLI verifier output for a matching item and for the tampered item.

## Zero-trust verification

Browser: item 5 MATCH in 6 steps, item 6 MATCH in 6 steps, item 2 HASH_MISMATCH in 5 steps. Same-origin `/api/` calls during verification: 0, 0, 0.

| CLI run | Verdict | Exit code |
| --- | --- | --- |
| `node scripts/verify-item.mjs 1` | MATCH | 0 |
| `node scripts/verify-item.mjs 4` | MATCH | 0 |
| `node scripts/verify-item.mjs 5` | MATCH | 0 |
| `node scripts/verify-item.mjs 6` | MATCH | 0 |
| `node scripts/verify-item.mjs 2` | HASH_MISMATCH | 1 |
| `node scripts/verify-item.mjs 999999` | ITEM_NOT_FOUND | 1 |

## Phase 2.1 architecture

- **Persistent state.** SQLite lives on the function's local disk and is snapshotted to a private Vercel Blob after every mutation; each cold start hydrates the newest snapshot. This survives restarts and redeploys; it is still single-writer.
- **Live collector.** `/publish` keeps the raw JSON mode and adds a *Collect Live Evidence* tab. The server fetches the target (Arc receipt, logs, balance, block number, or URL content), formats a canonical evidence packet with `capturedAt` timestamps and source URLs, and feeds the existing `serializeEvidence()` → Morse (`--epochs 53`) → Walrus readback → Arc `publishItem` pipeline.
- **Browser verifier.** The receipt page's *Re-verify Live* button calls `https://rpc.testnet.arc.io` and `https://aggregator.walrus-testnet.walrus.space/v1/blobs/<blobId>` directly from the browser and recomputes `keccak256` locally.
- **CLI verifier.** `scripts/verify-item.mjs <itemId>` does the same reads with no API keys and no app server, printing `MATCH`, `HASH_MISMATCH`, or `ITEM_NOT_FOUND` and exiting non-zero on any failure.

## Verification commands

```sh
export EV_BASE_URL=https://evidence-vault-one.vercel.app
node scripts/verify-item.mjs 1
node scripts/verify-item.mjs 4
node scripts/verify-item.mjs 5
node scripts/verify-item.mjs 6
node scripts/verify-item.mjs 2       # exits 1 with HASH_MISMATCH by design
node scripts/verify-item.mjs 999999  # exits 1 with ITEM_NOT_FOUND
node apps/web/scripts/acceptance-stranger.mjs 1
node apps/web/scripts/acceptance-morse-failure.mjs
node apps/web/scripts/acceptance-restart.mjs
node apps/web/scripts/capture-public-acceptance.mjs
node scripts/build-report.mjs        # regenerates ops/claims.json, this file, and the report
```

## Scope and limitations

- Testnet only: Arc Testnet and Walrus Testnet. Nothing here is audited, and the tokens are worthless.
- Walrus testnet blobs are registered for 53 epochs (the maximum). They are not permanent.
- A `MATCH` proves the bytes match the commitment. It does not prove the evidence is true.
- The gated thesis is encrypted at rest and released only after an on-chain unlock is confirmed for that wallet.

## Before submitting

- [x] Source published to a public repository.
- [x] Public app URL serving the same build as the tested artifact.
- [ ] Upload the demo video to the event's video field (the file is in this repository).
- [x] No `.env.local`, key material, `apps/web/data/`, `.vercel`, or `node_modules` in the repository or the archive.
