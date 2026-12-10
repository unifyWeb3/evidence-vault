# Evidence Vault

**Evidence-backed research and market calls with a public preimage.**
Publish an evidence packet, store its exact bytes on Walrus, commit `keccak256(bytes)` on Arc, and let anyone re-verify the commitment without trusting the application. A gated thesis can be unlocked with USDC on Arc, and the receipt verifies both the evidence and the thesis commitment.

Built for the Canteen Arc + Walrus Challenge. Clean-room implementation; it does not fork, clone, or copy code from any other entry.

---

## The problem

A market call is only as good as the evidence behind it, yet the evidence usually lives in a screenshot, a deleted post, or a spreadsheet the author can still edit. A reader cannot tell whether the thesis was written before the outcome, whether the sources were real, or whether the file changed after publication. Platforms ask for trust where they could offer proof.

Evidence Vault makes the evidence itself the artifact: exact bytes, public before the thesis is sold, committed on-chain, and re-verifiable by anyone without the application.

---

## Live deployment (Arc Testnet)

| Field | Value |
| --- | --- |
| Chain | Arc Testnet · `5042002` |
| EvidenceVault | [`0xb3C39e0507c1F73dFC96fc3711724a246d82403B`](https://explorer.testnet.arc.io/address/0xb3C39e0507c1F73dFC96fc3711724a246d82403B) |
| Deployment tx | [`0xecf5cd9e…754b03b4`](https://explorer.testnet.arc.io/tx/0xecf5cd9efd63b17e23df91534a08c03c875130d473c3444f0a4ec760754b03b4) |
| ERC-20 USDC | `0x3600000000000000000000000000000000000000` (6 decimals) |
| Publisher / deployer | [`0x4B30b6d3…41c9f33D`](https://explorer.testnet.arc.io/address/0x4B30b6d321eB6F4446E51D6cb025c30741c9f33D) |
| Contract source | Verified on the Arc Blockscout explorer |

The exact addresses, transactions, hashes, and acceptance evidence are recorded in [`ops/claims.json`](ops/claims.json) and [`ops/acceptance/results.md`](ops/acceptance/results.md).

Live items:

- **Item 1** — *Arc testnet enforces a 20 Gwei fee floor at the mempool* — published through the API, unlocked with 0.25 USDC. [Receipt](https://explorer.testnet.arc.io/tx/0x4750d2187ae3102fd3a76a2a397da19c31c460f4bb8ba75154a46f07d8c659b2)
- **Item 3** — *Walrus blob IDs encode a little-endian object ID* — published through the Publish Studio UI. [Receipt](https://explorer.testnet.arc.io/tx/0xf43ab695074f047e123af06a6bd66a4f6d81177540aa6083724aeec70d91af37)
- **Item 4** — *Arc emits two USDC transfer logs for one payment* — published through the API, unlocked with 0.20 USDC in the demo ([publish tx](https://explorer.testnet.arc.io/tx/0x4528cd349138db30a03e0054cfc18f73b97c2dceceb715c90746b1273863f7a5), [unlock tx](https://explorer.testnet.arc.io/tx/0xfa2db3861b268933ae3ba26219f39aede10abd44ebd1ace4e8a3b1855c23ce56)).
- **Item 2** — deliberately inconsistent tamper fixture, published directly to Arc. It is **not** in the application feed and is used to exercise `HASH_MISMATCH`.

---

## The invariant

> **The bytes are the artifact.**

Each published item has exactly one preimage: the UTF-8 bytes produced by a single serialization pass (`canon-json-1`). Those bytes are persisted locally, uploaded to Walrus through Morse, fetched back, and hashed. The application broadcasts the Arc commitment **only if the fetched bytes and the persisted bytes are byte-identical and hash to the same `evidenceHash`**.

There is no path where a Morse upload failure, a missing blob, a readback failure, or a readback mismatch produces an Arc transaction. That ordering is enforced in [`lib/jobs/publish.ts`](apps/web/lib/jobs/publish.ts) and is exercised by acceptance check 9.

---

## How it works

### Publish pipeline

1. **Draft** — the publisher submits structured evidence, methodology, limitations, a gated thesis, and a price in 6-decimal USDC.
2. **Serialize once** — `serializeEvidence()` produces the canonical UTF-8 bytes. Bytes, keccak256, and serialization version are persisted before any network call.
3. **Store on Walrus** — the persisted file is uploaded through the pinned Morse CLI (`entry add`, `--epochs 53`, upload relay `auto`).
4. **Read back** — the aggregator is fetched over IPv4, then the bytes and keccak are compared with the persisted preimage.
5. **Commit on Arc** — only after the readback matches does the server sign `publishItem(evidenceHash, thesisHash, morseEntryId, walrusBlobId, price6, title)`. The transaction hash is persisted immediately after broadcast.
6. **Link** — the mined receipt's `ItemPublished` event supplies the `itemId`; the item becomes visible in the feed and at `/receipts/[id]`.

The job is asynchronous: `POST /api/publish` returns `202` with a poll URL. Each step and error is persisted, so a failed publish is visible rather than silently retried.

### Unlock and thesis release

The contract's `unlockThesis(itemId)` pulls the exact price in 6-decimal USDC from the buyer, records `unlockedBy[itemId][buyer] = true`, and emits `ThesisUnlocked`. The application releases the thesis only after:

1. the caller has a valid session (EIP-191 nonce signature or demo-buyer session), and
2. `unlockedBy(itemId, wallet)` reads `true` on Arc, and
3. for browser-wallet unlocks, the submitted transaction receipt contains a matching `ThesisUnlocked` event.

The thesis is encrypted at rest with AES-256-GCM. The contract also commits `thesisHash`, so a buyer can recompute `keccak256(utf8(thesis))` and detect a substituted text. The limitation is disclosed in the UI: the gated thesis is released by the application, not stored on Walrus.

### Receipt verification

`GET /api/receipts/[id]` and `/receipts/[id]`:

- read the item from the Arc contract,
- fetch the blob from the Walrus aggregator,
- recompute `keccak256(fetched bytes)`,
- compare it with the on-chain `evidenceHash`,
- compare with the locally retained preimage when available.

Verdicts are exactly `MATCH`, `HASH_MISMATCH`, `PREIMAGE_UNAVAILABLE`, and `ARC_UNREACHABLE`. The receipt page can re-run the check live, and the result survives server restarts because it is derived from Arc and Walrus, not from in-memory state.

The page displays this scope statement verbatim:

> This receipt verifies that the published evidence matches the cryptographic commitment recorded on Arc. It does not establish that the underlying evidence is truthful or permanent on testnet. Access to the full thesis is controlled by the application after verifying your on-chain USDC unlock.

---

## Repository layout

```
contracts/
  src/EvidenceVault.sol          immutable registry + USDC unlock
  test/EvidenceVault.t.sol       19 Foundry tests
  script/Deploy.s.sol            fresh deployment script
  deployments/5042002.json       deployed address, tx, block, compiler
apps/web/
  app/                           Next.js App Router pages and API routes
  components/                    ledger, receipt, publish studio, unlock panel
  lib/jobs/publish.ts            byte-exact publish state machine
  lib/receipts.ts                live receipt verifier
  lib/walrus.ts                   IPv4-pinned aggregator reads with retries
  lib/morse.ts                    pinned Morse CLI subprocess
  lib/arc.ts                      viem clients, publish, unlock, receipt parsing
  lib/thesis.ts                   on-chain unlock gate + thesis decryption
  scripts/                        independent verifiers and acceptance harnesses
  data/                          SQLite DB and retained preimages (git-ignored)
ops/
  acceptance/                    saved evidence for checks 1–10
  claims.json                    generated factual registry
```

---

## Run locally

### Prerequisites

- Node.js **24+** (the app uses the built-in `node:sqlite`)
- pnpm 10+
- Foundry 1.9+ (`forge`, `cast`)
- A Morse publication/collection on Walrus testnet and a funded Sui key
- An Arc Testnet key with testnet USDC for gas and publishing

### Install and configure

```sh
pnpm install

cd contracts
forge install foundry-rs/forge-std   # only if contracts/lib is missing
cd ..

cp apps/web/.env.example apps/web/.env.local
# fill in the values; never commit .env.local
```

Required environment variables are listed in [`apps/web/.env.example`](apps/web/.env.example). The important ones:

| Variable | Purpose |
| --- | --- |
| `ARC_RPC_URL`, `ARC_CHAIN_ID` | Arc Testnet RPC and chain ID |
| `ARC_VAULT_ADDRESS` | deployed EvidenceVault address |
| `ARC_PRIVATE_KEY`, `ARC_PUBLISHER_ADDRESS` | server signer for publishing |
| `USDC_ADDRESS` | 6-decimal ERC-20 USDC on Arc |
| `MORSE_PRIVATE_KEY` | Sui key used by the pinned Morse CLI |
| `MORSE_PUBLICATION_ID`, `MORSE_COLLECTION` | destination publication and collection |
| `MORSE_EPOCHS` | Walrus storage epochs (the deployment uses `53`) |
| `WALRUS_AGGREGATOR` | readback aggregator base URL |
| `THESIS_ENC_KEY` | 32-byte base64 key for thesis encryption |
| `SESSION_SECRET` | HMAC key for sessions and nonces |
| `PUBLISHER_PASSPHRASE` | gate for the publish studio |
| `DEMO_MODE`, `DEMO_PASSPHRASE`, `DEMO_BUYER_*` | optional server-custodied demo buyer |
| `ALLOW_TEST_HOOKS` | enables the simulated-Morse-failure test hook |
| `DATA_DIR` | SQLite database and preimage directory |

The database schema is created automatically on first request. Preimages are written to `$DATA_DIR/preimages/<draftId>.bin`.

### Build and run

```sh
pnpm build
pnpm --filter @evidence-vault/web start
# http://localhost:3000
```

The production server must stay alive while a publish job is running. This is a single-instance deployment; there is no external queue.

### Test and verify

```sh
# 19 contract tests, including fuzz, fee-on-transfer, and reentrancy cases
pnpm test:contracts

# TypeScript
pnpm typecheck

# Independent receipt verification (Arc + Walrus + retained preimage)
node apps/web/scripts/verify-receipt.mjs 1
node apps/web/scripts/verify-receipt.mjs 3
node apps/web/scripts/verify-receipt.mjs 2   # exits 1 with HASH_MISMATCH by design

# Acceptance harnesses
node apps/web/scripts/acceptance-stranger.mjs 1
node apps/web/scripts/acceptance-morse-failure.mjs
node apps/web/scripts/acceptance-restart.mjs

# Regenerate ops/claims.json and ops/acceptance/results.md
node scripts/build-report.mjs
```

### Deploy a fresh contract

```sh
cd contracts
USDC_ADDRESS=0x3600000000000000000000000000000000000000 \
ARC_PRIVATE_KEY=<hex> \
forge script script/Deploy.s.sol:DeployEvidenceVault \
  --rpc-url https://rpc.testnet.arc.io \
  --broadcast --legacy --gas-price 20000000000
```

Arc Testnet enforces a **20 Gwei** fee floor. All server-signed writes and the deployment pin `gasPrice` to `20_000_000_000` wei; viem's default EIP-1559 estimate can sit below the floor.

---

## Contract

[`EvidenceVault.sol`](contracts/src/EvidenceVault.sol) is immutable: no owner, no proxy, no upgrade path. It stores one `Item` per commitment:

```solidity
struct Item {
    address creator;
    bytes32 evidenceHash;
    bytes32 thesisHash;
    uint64 unlockPrice6;
    uint64 publishedAt;
    uint32 unlockCount;
    bool active;
    string morseEntryId;
    string walrusBlobId;
    string title;
}
```

Key functions:

- `publishItem(...)` — permissionless; the caller becomes the creator. Validates hashes, entry ID length, 43-character blob ID, price bounds, and title length.
- `unlockThesis(itemId)` — one unlock per buyer, effects before interaction, then `transferFrom`; verifies the creator's USDC balance increased by exactly the price.
- `setItemActive(itemId, bool)` — creator-only pause switch.
- `getItem`, `isUnlocked`, `unlockedBy`, `itemCount` — public reads used by the app and verifiers.

USDC is handled **only** through the 6-decimal ERC-20 interface. Arc also emits an 18-decimal system-emitter log for USDC transfers; the application deliberately ignores it so a single payment cannot be counted twice.

---

## Acceptance status

All ten checks pass. The generated report maps each check to its evidence file and exact values:

- [`ops/acceptance/results.md`](ops/acceptance/results.md)
- [`ops/claims.json`](ops/claims.json)

Summary:

| # | Check | Result |
| --- | --- | --- |
| 1 | Contract deployed and verified on Arc | PASS |
| 2 | Real item published through API and UI | PASS |
| 3 | Exact preimage persisted and recoverable | PASS |
| 4 | Morse entry, Walrus blob, Sui digest linked to Arc item | PASS |
| 5 | Live `GET /api/receipts/[id]` returns `MATCH` | PASS |
| 6 | Real Arc USDC unlock confirmed on chain | PASS |
| 7 | Unauthorized wallet blocked with `403` | PASS |
| 8 | Tampered payload produces `HASH_MISMATCH` | PASS |
| 9 | Simulated Morse failure produces no Arc transaction | PASS |
| 10 | Verification re-run after a Next.js restart | PASS |

Evidence includes explorer API responses, independent verifier output, the retained preimage hashes, both demo unlock transactions, the tamper transaction, and the restart check. UI screenshots are in [`ops/screenshots/`](ops/screenshots/); the publish-success frame is in [`ops/acceptance/`](ops/acceptance/). Submission fields and remaining external steps are listed in [`ops/submission.md`](ops/submission.md).

---

## Demo

The recorded walkthrough is at [`ops/demo/evidence-vault-demo.mp4`](ops/demo/evidence-vault-demo.mp4) (94 seconds, 1280×720 H.264, under two minutes). It shows the home ledger with all three live items, a live `MATCH` receipt with re-verification, a real 0.20 USDC unlock of item 4 and thesis release, the tamper `HASH_MISMATCH` state, and the receipt scope disclosure.

---

## Limitations and deliberate non-goals

- **Walrus testnet is not permanent.** Blobs are registered for 53 epochs (the testnet maximum). The receipt states this rather than claiming permanence.
- **The gated thesis is server-released.** It is encrypted at rest and only released after the on-chain unlock check, but the contract cannot enforce that a server returns the promised text. `thesisHash` lets a buyer detect substitution after release; it does not guarantee availability.
- **The commitment proves integrity, not truth.** A `MATCH` means the bytes served by Walrus hash to the Arc commitment. It does not mean the evidence is accurate or complete.
- **Single-instance runtime.** SQLite, local preimages, and an in-process publish job target a testnet demonstration. There is no external queue or horizontal scaling. A lost Morse response is reconciled by entry name before any Arc call; an ambiguous Arc broadcast is surfaced as `arc_unknown` for manual reconciliation.
- **Demo buyer is custodial.** `DEMO_MODE=1` uses a server-held funded testnet key behind a passphrase. It exists only to make the demo reproducible and must remain disabled outside the demo.
- **Publisher auth is a shared passphrase**, bound to the configured publisher address. It is not a multi-user role system.
- **The receipt verifier trusts its configured endpoints.** Arc RPC and the Walrus aggregator are single endpoints. The byte-level hash comparison is independent, but endpoint-level availability and censorship are not solved.
- **Item 2 is a test fixture.** It exists on Arc with a deliberately wrong `evidenceHash` and is excluded from the app feed. Do not treat it as evidence.

---

## Clean-room statement

This application was designed and built from the challenge requirements and a fresh architecture. It does not fork, clone, or copy source, interface, or presentation from any other submission. The competitor reviewed for positioning was used only to identify the broad category (post-payment invoice receipts) and to choose a different axis (pre-commitment research evidence and market-call preimages).
