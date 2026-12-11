# Submission — Evidence Vault

Generated 2026-12-11T10:16:21.853Z from the public acceptance evidence in `ops/acceptance/public/`. Every identifier, hash, count, and duration below is copied from `ops/claims.json`.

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
| Proof sheet | https://evidence-vault-one.vercel.app/verify/9 (no wallet, no account, no same-origin API call) |
| Live-ingested items | items 7, 8, 9, 10 via the Live Collector; representative item 10 — Smart Contract Fee-Floor Audit: Arc's 20 Gwei Minimum in Practice (Arc tx `0xce410584f0dffe1285e804156461061c5435deaa8b3c217c1dc50b1d12c5dfcc`, Morse entry 11) |
| Demo video | `ops/demo/evidence-vault-demo.mp4` — 99.4 s, 1280×720, H.264, AAC narration (2 ch, 48 kHz), 6,047,250 bytes |
| Demo video SHA-256 | `25505340c0260cf1ad5042e4ac48abf30eae4ad118a33479c19412a304d16c3e` |
| Acceptance report | `ops/acceptance/results.md` — 11 / 11 PASS |
| Claims registry | `ops/claims.json` |

## Published items

| Item | Title | Evidence bytes | Price | Publish tx | Sources |
| --- | --- | --- | --- | --- | --- |
| 1 | Arc testnet enforces a 20 Gwei fee floor at the mempool | 2,788 | 0.25 USDC | `0x4750d2187ae3102fd3a76a2a397da19c31c460f4bb8ba75154a46f07d8c659b2` | 3 |
| 3 | Walrus blob IDs encode a little-endian object ID | 1,506 | 0.3 USDC | `0xf43ab695074f047e123af06a6bd66a4f6d81177540aa6083724aeec70d91af37` | 1 |
| 4 | Arc emits two USDC transfer logs for one payment | 2,858 | 0.2 USDC | `0x4528cd349138db30a03e0054cfc18f73b97c2dceceb715c90746b1273863f7a5` | 3 |
| 5 | Arc's 20 Gwei floor holds on a live block, at exactly 20 Gwei | 5,228 | 0.15 USDC | `0x3d4f5bbefb940f67f9a77b39b43a25c4566a4dfb1e345ab4cd04795f9e149dd4` | 2 |
| 6 | Walrus still serves item 5's preimage byte-for-byte, and it hashes to the Arc commitment | 10,942 | 0.15 USDC | `0x8820eca4d23d5139fb49644c3900b5b25b132e207e51fac71dc41da3721be400` | 2 |
| 7 | Whale Liquidity Shift Brief: Arc's Largest Native USDC Balance Is the Token Contract | 4,053 | 0.15 USDC | `0xceb93fd42457de87dd0201f97959065607ae3d0c260eb4697ed8237c852ed790` | 3 |
| 8 | Pre-Resolution Market Flow Dossier: January 2027 Fed Hold at 27.5% | 12,550 | 0.2 USDC | `0x1a3e499dfcb2d41fa6df4307bfb797a1d12649e48cb35f4fe60711451fc5129b` | 1 |
| 9 | Arc USDC Dual-Emitter Accounting Anomaly | 6,617 | 0.25 USDC | `0x6702f870e2901c04123f1c41d8e99b4f23c8cf55e2945d3396d785e4b513abe7` | 3 |
| 10 | Smart Contract Fee-Floor Audit: Arc's 20 Gwei Minimum in Practice | 7,119 | 0.1 USDC | `0xce410584f0dffe1285e804156461061c5435deaa8b3c217c1dc50b1d12c5dfcc` | 3 |

Item 2 is a tamper fixture with a deliberately wrong `evidenceHash`; the verifier returns `HASH_MISMATCH`. It is excluded from the application feed.

A real unlock is on chain for item 4: buyer `0x246C408BAe6103151981d1a329D4Aa39dE7CDb6e` paid 0.2 USDC in tx `0xfa2db3861b268933ae3ba26219f39aede10abd44ebd1ace4e8a3b1855c23ce56` at block 76491815.

## What the demo shows

1. The Phase 3 landing page: contract-backed counters, the live vault table with category, source count, byte size, creator score, and a live `VERIFIED MATCH` badge.
2. A receipt with the evidence source cards above the four-row cryptographic ledger, structured capture values, and the creator track record read from Arc state.
3. **Re-verify Live** on a receipt and the standalone **proof sheet** at `/verify/9`: `eth_chainId`, `getItem`, the Walrus blob, a local `keccak256` recompute, and a `MATCH` verdict with no wallet, account, or backend call.
4. The **Tamper Lab**: five named probes run locally. The control must match, four attacks must not, and the summary reads `4 / 4 attacks refused`. Then one byte of the fetched blob is edited in place, the browser recomputes `keccak256`, and the verdict flips to `HASH_MISMATCH`; reset restores `VERIFIED MATCH`.
5. **Judge Demo Mode** on `/publish`: one click starts a custodial session, and the Live Collector turns an Arc transaction, an Arc address, or an HTTPS source into a structured packet. The demo shows items 7–10 already published through this path.
6. Item 10, its 3 captured sources, and the tamper fixture returning `HASH_MISMATCH`.
7. The independent CLI verifier output for matching items and for the tampered item.

## Zero-trust verification

Browser: item 5 MATCH in 6 steps, item 6 MATCH in 6 steps, item 7 MATCH in 6 steps, item 8 MATCH in 6 steps, item 9 MATCH in 6 steps, item 10 MATCH in 6 steps. Same-origin `/api/` calls during verification: 0, 0, 0, 0, 0, 0.
Proof sheet: item 9 returned MATCH across 4 checks with 0 same-origin `/api/` calls; the mismatch fixture item 2 returned HASH_MISMATCH.

| CLI run | Verdict | Exit code |
| --- | --- | --- |
| `node scripts/verify-item.mjs 1` | MATCH | 0 |
| `node scripts/verify-item.mjs 4` | MATCH | 0 |
| `node scripts/verify-item.mjs 5` | MATCH | 0 |
| `node scripts/verify-item.mjs 6` | MATCH | 0 |
| `node scripts/verify-item.mjs 7` | MATCH | 0 |
| `node scripts/verify-item.mjs 8` | MATCH | 0 |
| `node scripts/verify-item.mjs 9` | MATCH | 0 |
| `node scripts/verify-item.mjs 10` | MATCH | 0 |
| `node scripts/verify-item.mjs 2` | HASH_MISMATCH | 1 |
| `node scripts/verify-item.mjs 999999` | ITEM_NOT_FOUND | 1 |

## Phase 3 architecture

- **Persistent state.** SQLite lives on the function's local disk and is snapshotted to a private Vercel Blob after every mutation; each cold start hydrates the newest snapshot. This survives restarts and redeploys; it is still single-writer.
- **Live collector.** `/publish` keeps the raw JSON mode and adds a *Collect Live Evidence* tab. The server fetches the target (Arc receipt, logs, balance, block number, or URL content), formats a canonical evidence packet with `capturedAt` timestamps and source URLs, and feeds the existing `serializeEvidence()` → Morse (`--epochs 53`) → Walrus readback → Arc `publishItem` pipeline.
- **Wallet publish.** The server prepares and pins the evidence, returns the exact `publishItem` arguments, and the publisher's EVM wallet signs the transaction on Arc 5042002. `POST /api/publish { draftId, txHash }` confirms the receipt, checks the signer and hashes, and links the item.
- **Judge Demo Mode.** `POST /api/auth/judge` is gated on `JUDGE_DEMO_MODE=1` and creates a custodial session on the publisher key, so a reviewer can run the full collector → Morse/Walrus → Arc pipeline without a wallet or testnet USDC.
- **Browser verifier and Tamper Lab.** The receipt page's *Re-verify Live* button calls `https://rpc.testnet.arc.io` and `https://aggregator.walrus-testnet.walrus.space/v1/blobs/<blobId>` directly from the browser and recomputes `keccak256` locally. The Tamper Lab edits the fetched blob in place and recomputes again, with no backend call.
- **CLI verifier.** `scripts/verify-item.mjs <itemId>` does the same reads with no API keys and no app server, printing `MATCH`, `HASH_MISMATCH`, or `ITEM_NOT_FOUND` and exiting non-zero on any failure.

## Verification commands

```sh
export EV_BASE_URL=https://evidence-vault-one.vercel.app
node scripts/verify-item.mjs 1
node scripts/verify-item.mjs 4
node scripts/verify-item.mjs 5
node scripts/verify-item.mjs 6
node scripts/verify-item.mjs 7
node scripts/verify-item.mjs 8
node scripts/verify-item.mjs 9
node scripts/verify-item.mjs 10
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
