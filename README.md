# Evidence Vault

**Research and market calls with a public preimage.**

Evidence Vault makes the evidence behind a claim the artifact. The exact bytes are stored on Walrus through Morse, `keccak256(bytes)` is committed on Arc, and anyone can re-verify the commitment without trusting the application. A gated thesis unlocks with USDC on Arc, and the receipt verifies both the evidence and the thesis commitment.

Built for the Canteen Arc + Walrus Challenge.

## Start here

| What | Where |
| --- | --- |
| Live app | **https://evidence-vault-one.vercel.app** |
| Demo video (99 seconds, narrated) | **https://youtu.be/SK9m3b3LHY0** |
| Proof sheet, no wallet or account | **https://evidence-vault-one.vercel.app/verify/9** |
| Acceptance report | [`ops/acceptance/results.md`](ops/acceptance/results.md) |
| Submission sheet | [`ops/submission.md`](ops/submission.md) |
| Repository | **https://github.com/unifyWeb3/evidence-vault** |

The deployment runs on Arc Testnet (`5042002`) and Walrus Testnet. The full acceptance suite passes against the public deployment. Exact addresses, hashes, counts, and durations live in the generated [claims registry](ops/claims.json), not in this prose.

| Field | Value |
| --- | --- |
| EvidenceVault contract | [`0xb3C39e0507c1F73dFC96fc3711724a246d82403B`](https://explorer.testnet.arc.io/address/0xb3C39e0507c1F73dFC96fc3711724a246d82403B) |
| Deployment tx | [`0xecf5cd9e…754b03b4`](https://explorer.testnet.arc.io/tx/0xecf5cd9efd63b17e23df91534a08c03c875130d473c3444f0a4ec760754b03b4) |
| ERC-20 USDC | `0x3600000000000000000000000000000000000000` (6 decimals) |
| Contract source | Verified on Arc Blockscout |

## The problem

A market call is only as good as the evidence behind it, yet the evidence usually lives in a screenshot, a deleted post, or a spreadsheet the author can still edit. A reader cannot tell whether the thesis was written before the outcome, whether the sources were real, or whether the file changed after publication.

Evidence Vault makes the evidence itself the artifact: exact bytes, public before the thesis is sold, committed on chain, and re-verifiable by anyone without the application.

## The invariant

> **The bytes are the artifact.**

Each item has exactly one preimage: the UTF-8 bytes produced by a single serialization pass (`canon-json-1`). Those bytes are persisted, uploaded to Walrus through Morse, fetched back, and hashed. The application broadcasts the Arc commitment only if the fetched bytes and the persisted bytes are byte-identical and hash to the same `evidenceHash`.

There is no path where a Morse upload failure, a missing blob, a readback failure, or a readback mismatch produces an Arc transaction. The ordering is enforced in [`lib/jobs/publish.ts`](apps/web/lib/jobs/publish.ts) and exercised by acceptance check 9.

## What is live

The vault contains research items published through the API, the Publish Studio, and the Live Collector. Representative examples:

| Item | What it demonstrates |
| --- | --- |
| [10](https://evidence-vault-one.vercel.app/receipts/10) | Published through the Live Collector from an Arc transaction and two live sources |
| [9](https://evidence-vault-one.vercel.app/receipts/9) | Returns `MATCH` on the walletless proof sheet with no same-origin API calls |
| [4](https://evidence-vault-one.vercel.app/receipts/4) | A real USDC unlock on Arc, confirmed on chain |
| [2](https://evidence-vault-one.vercel.app/verify/2) | Deliberate mismatch fixture, excluded from the feed, returns `HASH_MISMATCH` |

The complete inventory, evidence hashes, Morse entry IDs, Walrus blob IDs, publish transactions, and unlock records are in [`ops/acceptance/results.md`](ops/acceptance/results.md).

## How it works

### Publish pipeline

1. **Draft.** The publisher submits structured evidence, methodology, limitations, a gated thesis, and a price in 6-decimal USDC.
2. **Serialize once.** `serializeEvidence()` produces the canonical UTF-8 bytes. Bytes, `keccak256`, and the serialization version are persisted before any network call.
3. **Store on Walrus.** The persisted file is uploaded through the pinned Morse CLI (`entry add`, `--epochs 53`, upload relay `auto`).
4. **Read back.** The aggregator is fetched over IPv4, then the bytes and hash are compared with the persisted preimage.
5. **Commit on Arc.** Only after the readback matches does the server sign `publishItem(evidenceHash, thesisHash, morseEntryId, walrusBlobId, price6, title)`.
6. **Link.** The mined receipt's `ItemPublished` event supplies the `itemId`; the item becomes visible in the feed and at `/receipts/[id]`.

The publish job is asynchronous by default: `POST /api/publish` returns `202` with a poll URL, and every step and error is persisted. The public deployment runs the job inline (`SYNC_PUBLISH=1`) so the browser receives the mined receipt in the same response.

### Live Evidence Collector

`/publish` keeps the raw JSON mode and adds a **Collect Live Evidence** tab. The publisher supplies a title, a public claim, a gated thesis, a price, and one or more targets:

| Target | What the server captures |
| --- | --- |
| Arc transaction hash | Receipt status, block, gas, logs, from/to/value, and the transaction JSON |
| Arc address or contract | Balance, code size, and `eth_getCode` / `eth_getBalance` output |
| HTTPS URL | Status, headers, content type, content length, body excerpt, and a SHA-256 of the fetched bytes |

The observations become a canonical evidence packet with exact `capturedAt` timestamps and source URLs, then pass through the unchanged serialize, Morse, Walrus readback, and Arc commit pipeline.

### Three publish paths

All three end at the same canonical preimage and Arc commitment:

- **Publisher passphrase.** The server-held publisher key signs `publishItem`.
- **EVM wallet.** The server prepares and pins the evidence, returns the exact commit arguments, and the wallet signs on Arc Testnet. `POST /api/publish { draftId, txHash }` confirms the receipt, checks the signer and both hashes, and links the item.
- **Judge Demo Mode.** `POST /api/auth/judge` creates a custodial judge session on the publisher key, so a reviewer can run the full collector, Morse, Walrus, and Arc pipeline without a wallet or testnet USDC. Published items are real and public.

### Unlock and thesis release

`unlockThesis(itemId)` pulls the exact price in 6-decimal USDC from the buyer, records `unlockedBy[itemId][buyer] = true`, and emits `ThesisUnlocked`. The application releases the thesis only after:

1. the caller has a valid session, and
2. `unlockedBy(itemId, wallet)` reads `true` on Arc, and
3. for browser-wallet unlocks, the submitted receipt contains a matching `ThesisUnlocked` event.

The thesis is encrypted at rest with AES-256-GCM, and the contract commits `thesisHash`, so a buyer can recompute `keccak256(utf8(thesis))` and detect a substituted text. The limitation is disclosed in the UI.

### Verification

- **Receipt Re-verify Live.** The browser calls the Arc RPC and the Walrus aggregator directly, recomputes `keccak256` locally, and issues zero same-origin `/api/` requests.
- **Proof sheet.** `/verify/<id>` runs four named checks with no wallet, no account, and no application API: read the commitment, fetch the preimage, recompute the hash, compare.
- **Tamper Lab.** Five probes run locally: a control that must match and four one-byte attacks that must not. The reader can then edit the fetched payload in place and watch the verdict flip to `HASH_MISMATCH`.
- **Independent CLI.** `node scripts/verify-item.mjs <itemId>` reads Arc and Walrus with no keys and no app server, recomputes the hash, and exits non-zero on any mismatch.

### Persistent state

The serverless filesystem is ephemeral. SQLite and retained preimages are snapshotted to a private Vercel Blob after every mutation; each cold start hydrates the newest snapshot, and warm instances re-check its timestamp before serving reads. The blob token is never exposed to the browser. This keeps the single-writer model but survives restarts, cold starts, and redeploys.

## Interface

The interface is a light editorial grid: warm paper surfaces, hairline rules, display type for headings, and tabular mono for hashes and byte counts. Receipt pages put evidence sources above the four-row cryptographic ledger and include a storage runway that reads the Walrus system object. The landing page reads counters and rows from Arc contract state. `/docs` states the architecture and the trust boundaries. `/llms.txt` gives agents a readable map of the public surfaces.

## Repository layout

```
contracts/
  src/EvidenceVault.sol          immutable registry and USDC unlock
  test/EvidenceVault.t.sol       19 Foundry tests
  script/Deploy.s.sol            fresh deployment script
  deployments/5042002.json       address, tx, block, compiler
apps/web/
  app/                           pages and API routes, including /verify/[id] and /llms.txt
  components/                    ledger, proof sheet, publish studio, unlock panel
  lib/jobs/publish.ts            byte-exact publish state machine
  lib/persistence.ts             private Blob snapshot and cold-start hydration
  lib/receipts.ts                live receipt verifier
  lib/walrus.ts                  IPv4-pinned aggregator reads with retries
  lib/morse.ts                   pinned Morse CLI subprocess
  lib/arc.ts                     viem clients, publish, unlock, receipt parsing
  lib/thesis.ts                  on-chain unlock gate and thesis decryption
  scripts/                       independent verifiers and acceptance harnesses
  data/                          SQLite database and preimages (git-ignored)
scripts/
  verify-item.mjs                keyless independent verifier
  capture-public-acceptance.mjs  re-capture the public acceptance evidence
  build-report.mjs               regenerate claims.json, results.md, submission.md
  build-demo-meta.mjs            record demo duration, codecs, hash
  build-submission-archive.mjs   clean archive without secrets or build output
ops/
  acceptance/public/             evidence captured from the public deployment
  claims.json                    generated factual registry
  demo/                          narrated demo and generated metadata
```

## Run locally

### Prerequisites

- Node.js 24 or newer (the app uses the built-in `node:sqlite`)
- pnpm 10 or newer
- Foundry 1.9 or newer (`forge`, `cast`)
- A Morse publication and collection on Walrus Testnet, plus a funded Sui key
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

The complete variable list is in [`apps/web/.env.example`](apps/web/.env.example). The essentials:

| Variable | Purpose |
| --- | --- |
| `ARC_RPC_URL`, `ARC_CHAIN_ID` | Arc Testnet RPC and chain ID |
| `ARC_VAULT_ADDRESS` | Deployed EvidenceVault address |
| `ARC_PRIVATE_KEY`, `ARC_PUBLISHER_ADDRESS` | Server signer for publishing |
| `USDC_ADDRESS` | 6-decimal ERC-20 USDC on Arc |
| `MORSE_PRIVATE_KEY` | Sui key used by the pinned Morse CLI |
| `MORSE_PUBLICATION_ID`, `MORSE_COLLECTION` | Destination publication and collection |
| `MORSE_EPOCHS` | Walrus storage epochs (the deployment uses `53`) |
| `WALRUS_AGGREGATOR` | Readback aggregator base URL |
| `THESIS_ENC_KEY` | 32-byte base64 key for thesis encryption |
| `SESSION_SECRET` | HMAC key for sessions and nonces |
| `PUBLISHER_PASSPHRASE` | Gate for the publish studio |
| `JUDGE_DEMO_MODE` | Set to `1` to expose Judge Demo Mode on `/publish` |

The database schema is created on first request. Preimages are written to `$DATA_DIR/preimages/<draftId>.bin`. With `EVIDENCE_VAULT_REMOTE_STATE=1` and a `BLOB_READ_WRITE_TOKEN`, the database is also snapshotted to a private Blob after every mutation and hydrated on each cold start.

### Build and run

```sh
pnpm build
pnpm start
# http://localhost:3000
```

The production server must stay alive while a publish job is running. This is a single-instance deployment; there is no external queue.

## Test and verify

```sh
# 19 contract tests, including fuzz, fee-on-transfer, and reentrancy cases
pnpm test:contracts

# TypeScript
pnpm typecheck

# Keyless independent verifier: Arc and Walrus, hash recomputed locally
node scripts/verify-item.mjs 1
node scripts/verify-item.mjs 4
node scripts/verify-item.mjs 9
node scripts/verify-item.mjs 10
node scripts/verify-item.mjs 2       # exits 1 with HASH_MISMATCH by design
node scripts/verify-item.mjs 999999  # exits 1 with ITEM_NOT_FOUND

# Receipt verification against Arc, Walrus, and the retained preimage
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

# Record the demo file's exact duration, codecs, byte size, and SHA-256
node scripts/build-demo-meta.mjs
```

`node scripts/build-submission-archive.mjs` writes a clean archive outside the repository. It excludes `.env` files, local data, build output, dependencies, and Vercel metadata, and it fails if a suspicious entry is found.

## Deploy

### Contract

```sh
cd contracts
USDC_ADDRESS=0x3600000000000000000000000000000000000000 \
ARC_PRIVATE_KEY=<hex> \
forge script script/Deploy.s.sol:DeployEvidenceVault \
  --rpc-url https://rpc.testnet.arc.io \
  --broadcast --legacy --gas-price 20000000000
```

Arc Testnet enforces a **20 Gwei** fee floor. Server-signed writes and deployment pin `gasPrice` to 20,000,000,000 wei; viem's default EIP-1559 estimate can sit below the floor.

### Web app

Import the repository into Vercel, set the variables from `apps/web/.env.example`, and build with `pnpm build`. For the public demo deployment:

- `SYNC_PUBLISH=1` returns the mined publish receipt in the same request.
- `JUDGE_DEMO_MODE=1` exposes the one-click judge path on `/publish`.
- `EVIDENCE_VAULT_REMOTE_STATE=1` with a `BLOB_READ_WRITE_TOKEN` enables the private state snapshot.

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

- `publishItem(...)` is permissionless; the caller becomes the creator. It validates hashes, entry ID length, the 43-character blob ID, price bounds, and title length.
- `unlockThesis(itemId)` allows one unlock per buyer, applies effects before the interaction, then calls `transferFrom` and verifies the creator's balance increased by exactly the price.
- `setItemActive(itemId, bool)` is the creator-only pause switch.
- `getItem`, `isUnlocked`, `unlockedBy`, and `itemCount` are the public reads used by the app and verifiers.

USDC is handled only through the 6-decimal ERC-20 interface. Arc also emits an 18-decimal system-emitter log for USDC transfers; the application deliberately ignores it so one payment cannot be counted twice.

## Acceptance status

Every check passes against the public deployment. The generated report maps each check to its evidence file and exact values:

- [`ops/acceptance/results.md`](ops/acceptance/results.md)
- [`ops/claims.json`](ops/claims.json)
- [`ops/acceptance/public/`](ops/acceptance/public/), the captured evidence and UI screenshots

| # | Check | Result |
| --- | --- | --- |
| 1 | Contract deployed and verified on Arc Testnet | PASS |
| 2 | Four research items published through the deployed Live Collector | PASS |
| 3 | Exact original preimage persisted and recoverable from Walrus | PASS |
| 4 | Morse entry, Walrus blob, and Sui digest linked to the Arc item | PASS |
| 5 | Live `GET /api/receipts/[id]` returns `MATCH` for every app item | PASS |
| 6 | Real Arc USDC unlock confirmed on chain | PASS |
| 7 | Unauthorized wallet blocked from the gated thesis | PASS |
| 8 | Tampered commitment produces `HASH_MISMATCH` | PASS |
| 9 | Simulated Morse failure does not publish or mark verified | PASS |
| 10 | Receipt verification re-run against the public deployment after restart | PASS |
| 11 | Walletless proof sheet re-verifies without an account | PASS |

## Demo

The narrated walkthrough is on YouTube: **https://youtu.be/SK9m3b3LHY0**

The source file is also in the repository at [`ops/demo/evidence-vault-demo.mp4`](ops/demo/evidence-vault-demo.mp4). It runs 99 seconds, 1280x720 H.264 with an AAC narration track, and it covers:

1. The live vault with contract-backed counters and verification badges.
2. A receipt with source cards, the four-row ledger, and browser re-verification.
3. The walletless proof sheet at `/verify/9`.
4. The Tamper Lab and its five-probe attack matrix.
5. The three publish paths, Judge Demo Mode, and the Live Collector.
6. The trust boundaries in `/docs`.
7. The keyless CLI verifier.
8. The closing card with the live URL and acceptance status.

Exact duration, dimensions, codecs, byte size, and SHA-256 are in [`ops/demo/demo.json`](ops/demo/demo.json).

## Limits and deliberate non-goals

- **Walrus Testnet is not permanent.** Blobs are registered for up to 53 epochs. Each receipt reads the current Walrus epoch and shows the remaining runway against the blob's end epoch. Renewal is manual.
- **The gated thesis is server-released.** It is encrypted at rest and released only after the on-chain unlock check, but the contract cannot enforce that a server returns the promised text. `thesisHash` lets a buyer detect substitution after release; it does not guarantee availability.
- **The commitment proves integrity, not truth.** A `MATCH` means the bytes served by Walrus hash to the Arc commitment. It does not mean the evidence is accurate or complete.
- **Single-writer runtime.** SQLite, local preimages, and an in-process publish job target a testnet demonstration. There is no external queue or horizontal scaling. A lost Morse response is reconciled by entry name before any Arc call; an ambiguous Arc broadcast is surfaced as `arc_unknown` for manual reconciliation.
- **Judge Demo Mode spends the publisher key.** Anyone who can reach `/publish` while `JUDGE_DEMO_MODE=1` can create a real item with the server-held key. It is a testnet affordance, not a production authorization model.
- **Publisher auth is a shared passphrase**, bound to the configured publisher address. It is not a multi-user role system.
- **The verifier trusts its configured endpoints.** Arc RPC and the Walrus aggregator are single endpoints. The byte-level comparison is independent, but endpoint availability and censorship are not solved.
- **Item 2 is a test fixture.** It exists on Arc with a deliberately wrong `evidenceHash` and is excluded from the app feed. Do not treat it as evidence.

No key material, `.env.local`, local database, or retained preimage directory is tracked in this repository. The submission archive script enforces the same rule.

## Clean-room statement

Evidence Vault was designed and built from the challenge requirements. Public hackathon entries were reviewed for structural insight only; no source code, interface, or presentation was copied. Third-party dependencies are used under their own licenses.
