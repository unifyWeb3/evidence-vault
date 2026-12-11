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
| Live app | **https://evidence-vault-one.vercel.app** |
| Repository | **https://github.com/unifyWeb3/evidence-vault** |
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
- **Item 4** — *Arc emits two USDC transfer logs for one payment* — published through the API, unlocked with 0.20 USDC on chain ([publish tx](https://explorer.testnet.arc.io/tx/0x4528cd349138db30a03e0054cfc18f73b97c2dceceb715c90746b1273863f7a5), [unlock tx](https://explorer.testnet.arc.io/tx/0xfa2db3861b268933ae3ba26219f39aede10abd44ebd1ace4e8a3b1855c23ce56)).
- **Item 5** — *Arc's 20 Gwei floor holds on a live block, at exactly 20 Gwei* — published through the deployed API after capturing a live block. [Receipt](https://evidence-vault-one.vercel.app/receipts/5)
- **Item 6** — *Walrus still serves item 5's preimage byte-for-byte, and it hashes to the Arc commitment* — **published through the deployed "Collect Live Evidence" tab** on `/publish`. [Receipt](https://evidence-vault-one.vercel.app/receipts/6) · [Arc tx](https://explorer.testnet.arc.io/tx/0x8820eca4d23d5139fb49644c3900b5b25b132e207e51fac71dc41da3721be400)
- **Item 7** — *Whale Liquidity Shift Brief: Arc's Largest Native USDC Balance Is the Token Contract* — three live Arc addresses, published through the Phase 3 collector. [Receipt](https://evidence-vault-one.vercel.app/receipts/7)
- **Item 8** — *Pre-Resolution Market Flow Dossier: January 2027 Fed Hold at 27.5%* — a live Polymarket snapshot, 49 days before resolution. [Receipt](https://evidence-vault-one.vercel.app/receipts/8)
- **Item 9** — *Arc USDC Dual-Emitter Accounting Anomaly* — a live unlock receipt with two Transfer logs for one payment. [Receipt](https://evidence-vault-one.vercel.app/receipts/9)
- **Item 10** — *Smart Contract Fee-Floor Audit: Arc's 20 Gwei Minimum in Practice* — a live `publishItem` receipt paired with the Arc fee docs. [Receipt](https://evidence-vault-one.vercel.app/receipts/10)
- **Item 2** — deliberately inconsistent tamper fixture, published directly to Arc. It is **not** in the application feed and is used to exercise `HASH_MISMATCH`.

---

## The invariant

> **The bytes are the artifact.**

Each published item has exactly one preimage: the UTF-8 bytes produced by a single serialization pass (`canon-json-1`). Those bytes are persisted locally (and snapshotted to a private Blob on the public deployment), uploaded to Walrus through Morse, fetched back, and hashed. The application broadcasts the Arc commitment **only if the fetched bytes and the persisted bytes are byte-identical and hash to the same `evidenceHash`**.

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

The job is asynchronous: `POST /api/publish` returns `202` with a poll URL. Each step and error is persisted, so a failed publish is visible rather than silently retried. On the public deployment the job runs synchronously (`SYNC_PUBLISH=1`) so the browser gets the mined receipt in the same response.

### Live Evidence Collector (`/publish`)

`/publish` keeps the original raw JSON mode and adds a **Collect Live Evidence** tab. The publisher gives the app a title, a public claim, a gated thesis, a USDC price, and one or more live targets:

| Target | What the server captures |
| --- | --- |
| Arc transaction hash | receipt status, block number, gas, logs, from/to/value, and the transaction's own JSON |
| Arc address or contract | balance, code size, and `eth_getCode`/`eth_getBalance` output |
| HTTPS URL | status, headers, content type, content length, body excerpt, and a SHA-256 of the fetched bytes |

The server formats those observations into the same canonical evidence packet shape used by the raw mode — exact `capturedAt` timestamps, source URLs, and a per-source finding — and feeds it through the unchanged `serializeEvidence()` → Morse (`--epochs 53`) → Walrus readback → Arc `publishItem` pipeline. Items 6–10 were published this way on the live deployment.

### Publish paths and Judge Demo Mode

There are three ways into the same pipeline, and all three end at the same canonical preimage and Arc commitment:

- **Publisher passphrase.** The server-held publisher key signs `publishItem`. This is the original path.
- **EVM wallet.** The server runs `prepareEvidence()` (serialize, Morse upload, Walrus readback) and returns the exact commit arguments. The browser wallet signs `publishItem` on Arc Testnet with a legacy transaction at the 20 Gwei floor. `POST /api/publish { draftId, txHash }` then confirms the receipt, checks the signer and both hashes, and links the item.
- **Judge Demo Mode.** With `JUDGE_DEMO_MODE=1`, `POST /api/auth/judge` creates a custodial `judge` session on the publisher key. A reviewer can exercise collector → Morse/Walrus → Arc with no wallet and no testnet USDC. Anything published becomes a real, public vault item.

### Interface

The Phase 3 UI is a light Swiss-grid editorial layout: off-white surfaces, hairline rules, bold sans display type, tabular mono for hashes and byte counts, emerald `VERIFIED MATCH`, and crimson `HASH_MISMATCH`. The landing page reads its counters and vault rows from Arc contract state rather than the local database. Receipt pages put the evidence sources above the four-row ledger and add a **Tamper Lab** that fetches the blob from the Walrus aggregator, lets the reader edit one byte in the browser, recomputes `keccak256`, and flips the verdict to `HASH_MISMATCH` without calling the app backend. `/docs` states the architecture and the trust boundaries: what the proof guarantees and what it does not.

### Persistent state on the public deployment

The serverless filesystem is ephemeral, so the deployment does not treat local disk as the source of truth. SQLite and the retained preimages are snapshotted to a **private Vercel Blob** (`evidence-vault/state/evidence-vault.db`) after every mutation; each cold start hydrates the newest snapshot, and warm instances re-check the snapshot's timestamp before serving reads. The snapshot is only readable with the blob token, which is never exposed to the browser. This keeps the single-writer model — it is not a multi-writer database — but it survives restarts, cold starts, and redeploys.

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

**Browser-direct re-verification.** The receipt page's **Re-verify Live** button runs the check entirely in the visitor's browser: `eth_chainId`, `eth_call getItem(itemId)` against `https://rpc.testnet.arc.io`, a `GET` on `https://aggregator.walrus-testnet.walrus.space/v1/blobs/<blobId>`, and a local `keccak256` recompute with `@noble/hashes`. Each step is shown as it completes. The page issues **zero same-origin `/api/` requests** during the check, so the verdict does not depend on this application being available or honest.

**Independent CLI.** `scripts/verify-item.mjs <itemId>` performs the same reads with no API keys, no app server, and no database:

```sh
node scripts/verify-item.mjs 1        # MATCH, exit 0
node scripts/verify-item.mjs 4        # MATCH, exit 0
node scripts/verify-item.mjs 2        # HASH_MISMATCH, exit 1
node scripts/verify-item.mjs 999999   # ITEM_NOT_FOUND, exit 1
```

The receipt page also renders the evidence as structured source cards — claim, source URL, observation timestamp, and a raw-JSON toggle — next to the four-row cryptographic ledger (Arc commitment, Morse entry, Walrus blob, live recompute), a storage runway that reads the current Walrus epoch against the blob's end epoch, and the creator track record read from vault state.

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
  lib/persistence.ts             private Blob snapshot + cold-start hydration
  lib/receipts.ts                live receipt verifier
  lib/walrus.ts                   IPv4-pinned aggregator reads with retries
  lib/morse.ts                    pinned Morse CLI subprocess
  lib/arc.ts                      viem clients, publish, unlock, receipt parsing
  lib/thesis.ts                   on-chain unlock gate + thesis decryption
  scripts/                        independent verifiers and acceptance harnesses
  data/                          SQLite DB and retained preimages (git-ignored)
scripts/
  verify-item.mjs                 keyless independent verifier (Arc + Walrus)
  capture-public-acceptance.mjs  re-capture the public acceptance evidence
  build-report.mjs                regenerate claims.json, results.md, submission.md
  build-demo-meta.mjs             record the demo file's duration and hash
ops/
  acceptance/public/             evidence captured from the public deployment
  claims.json                    generated factual registry
  demo/                          demo video and its generated metadata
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
| `JUDGE_DEMO_MODE` | set to `1` to expose one-click Judge Demo Mode on `/publish` |
| `DEMO_MODE`, `DEMO_PASSPHRASE`, `DEMO_BUYER_*` | optional server-custodied demo buyer |
| `ALLOW_TEST_HOOKS` | enables the simulated-Morse-failure test hook |
| `DATA_DIR` | SQLite database and preimage directory |
| `BLOB_READ_WRITE_TOKEN` | token for the private Vercel Blob state snapshot |
| `EVIDENCE_VAULT_REMOTE_STATE` | enables Blob snapshot persistence and hydration |
| `SYNC_PUBLISH` | run the publish job inline so the browser gets the mined receipt |

The database schema is created automatically on first request. Preimages are written to `$DATA_DIR/preimages/<draftId>.bin`. With `EVIDENCE_VAULT_REMOTE_STATE=1` and a `BLOB_READ_WRITE_TOKEN`, the database is also snapshotted to a private Blob after every mutation and hydrated back on each cold start.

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

# Keyless independent verifier: Arc + Walrus, keccak256 recomputed locally
node scripts/verify-item.mjs 1
node scripts/verify-item.mjs 4
node scripts/verify-item.mjs 7
node scripts/verify-item.mjs 9
node scripts/verify-item.mjs 10
node scripts/verify-item.mjs 2       # exits 1 with HASH_MISMATCH by design
node scripts/verify-item.mjs 999999  # exits 1 with ITEM_NOT_FOUND

# Independent receipt verification (Arc + Walrus + retained preimage)
node apps/web/scripts/verify-receipt.mjs 1
node apps/web/scripts/verify-receipt.mjs 3
node apps/web/scripts/verify-receipt.mjs 2   # exits 1 with HASH_MISMATCH by design

# Acceptance harnesses against the public deployment
export EV_BASE_URL=https://evidence-vault-one.vercel.app
node apps/web/scripts/acceptance-stranger.mjs 1
node apps/web/scripts/acceptance-morse-failure.mjs
node apps/web/scripts/acceptance-restart.mjs
node apps/web/scripts/capture-public-acceptance.mjs

# Regenerate ops/claims.json, ops/acceptance/results.md, and ops/submission.md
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

All ten checks pass **against the public deployment** at `https://evidence-vault-one.vercel.app`. The generated report maps each check to its evidence file and exact values:

- [`ops/acceptance/results.md`](ops/acceptance/results.md)
- [`ops/claims.json`](ops/claims.json)
- [`ops/acceptance/public/`](ops/acceptance/public/) — the raw evidence files

Summary:

| # | Check | Result |
| --- | --- | --- |
| 1 | Contract deployed and verified on Arc | PASS |
| 2 | Four research items published through the deployed Live Collector | PASS |
| 3 | Exact preimage persisted and recoverable | PASS |
| 4 | Morse entry, Walrus blob, Sui digest linked to Arc item | PASS |
| 5 | Live `GET /api/receipts/[id]` returns `MATCH` | PASS |
| 6 | Real Arc USDC unlock confirmed on chain | PASS |
| 7 | Unauthorized wallet blocked with `403` | PASS |
| 8 | Tampered payload produces `HASH_MISMATCH` | PASS |
| 9 | Simulated Morse failure produces no Arc transaction | PASS |
| 10 | Verification re-run after a Next.js restart | PASS |

Evidence includes explorer API responses, independent verifier output, the retained preimage hashes, the on-chain unlock transaction, the tamper transaction, the restart check, and the browser-direct verification record with its network trace (2 Arc RPC requests, 1 Walrus request, 0 same-origin API calls). UI screenshots are in [`ops/acceptance/public/ui/`](ops/acceptance/public/ui/) and [`ops/screenshots/`](ops/screenshots/). Submission fields and remaining external steps are listed in [`ops/submission.md`](ops/submission.md).

---

## Demo

The recorded walkthrough is at [`ops/demo/evidence-vault-demo.mp4`](ops/demo/evidence-vault-demo.mp4) — 99.6 seconds, 1280×720 H.264, under two minutes (metadata and SHA-256 in [`ops/demo/demo.json`](ops/demo/demo.json)). It shows the live vault on the public URL, a receipt with the four-row ledger and structured source cards, **Re-verify Live** running in the browser to a `MATCH` verdict, the **Collect Live Evidence** tab, the item published through that collector, the tamper `HASH_MISMATCH` state, and the keyless CLI verifier output.

---

## Limitations and deliberate non-goals

- **Walrus testnet is not permanent.** Blobs are registered for up to 53 epochs (the testnet maximum). Each receipt reads the current Walrus epoch from the system object and shows the remaining runway against the blob's end epoch, so expiry is visible rather than implied. Renewal is manual.
- **The gated thesis is server-released.** It is encrypted at rest and only released after the on-chain unlock check, but the contract cannot enforce that a server returns the promised text. `thesisHash` lets a buyer detect substitution after release; it does not guarantee availability.
- **The commitment proves integrity, not truth.** A `MATCH` means the bytes served by Walrus hash to the Arc commitment. It does not mean the evidence is accurate or complete.
- **Single-writer runtime.** SQLite, local preimages, and an in-process publish job target a testnet demonstration. There is no external queue or horizontal scaling. The public deployment keeps its state in a private Blob snapshot so cold starts and redeploys do not lose data, but concurrent writers would still race. A lost Morse response is reconciled by entry name before any Arc call; an ambiguous Arc broadcast is surfaced as `arc_unknown` for manual reconciliation.
- **Demo buyer is custodial.** `DEMO_MODE=1` uses a server-held funded testnet key behind a passphrase. It exists only to make the demo reproducible and must remain disabled outside the demo.
- **Publisher auth is a shared passphrase**, bound to the configured publisher address. It is not a multi-user role system.
- **Judge Demo Mode spends the publisher key.** When `JUDGE_DEMO_MODE=1`, anyone who can reach `/publish` can create a real item with the server-held key. It is a testnet demo affordance, not an authorization model for production.
- **The receipt verifier trusts its configured endpoints.** Arc RPC and the Walrus aggregator are single endpoints. The byte-level hash comparison is independent, but endpoint-level availability and censorship are not solved.
- **Item 2 is a test fixture.** It exists on Arc with a deliberately wrong `evidenceHash` and is excluded from the app feed. Do not treat it as evidence.

---

## Clean-room statement

This application was designed and built from the challenge requirements and a fresh architecture. It does not fork, clone, or copy source, interface, or presentation from any other submission. The competitor reviewed for positioning was used only to identify the broad category (post-payment invoice receipts) and to choose a different axis (pre-commitment research evidence and market-call preimages).
