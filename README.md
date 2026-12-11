<div align="center">

<img src="docs/media/home.png" alt="Evidence Vault landing page: contract-backed counters, a live commitment card, and the verified vault table" width="100%" />

# Evidence Vault

[![Live app](https://img.shields.io/badge/live-evidence--vault--one.vercel.app-111111?style=flat-square)](https://evidence-vault-one.vercel.app)
[![Arc Testnet](https://img.shields.io/badge/Arc-Testnet%205042002-2f6f4e?style=flat-square)](https://explorer.testnet.arc.io/address/0xb3C39e0507c1F73dFC96fc3711724a246d82403B)
[![Walrus Testnet](https://img.shields.io/badge/storage-Walrus%20Testnet-4da2ff?style=flat-square)](https://walrus.xyz)
[![Acceptance](https://img.shields.io/badge/acceptance-11%2F11%20PASS-2f6f4e?style=flat-square)](ops/acceptance/results.md)
[![Demo](https://img.shields.io/badge/demo-99s%20narrated-b3261e?style=flat-square)](https://youtu.be/SK9m3b3LHY0)

### The evidence is the artifact.

A market call is only as good as the evidence behind it. Evidence Vault stores the exact bytes on Walrus through Morse, commits `keccak256(bytes)` on Arc, and lets anyone re-verify the commitment without trusting the application. A gated thesis unlocks with USDC on Arc.

**[Watch the demo](https://youtu.be/SK9m3b3LHY0)** · **[Live app](https://evidence-vault-one.vercel.app)** · **[Proof sheet, no wallet](https://evidence-vault-one.vercel.app/verify/9)** · **[For judges](#for-judges)** · **[Verify it yourself](#verify-it-yourself)**

Built for the Canteen Arc + Walrus Challenge.

</div>

---

## Contents

- [For judges](#for-judges)
- [Judge path (about four minutes)](#judge-path-about-four-minutes)
- [The problem](#the-problem)
- [The invariant](#the-invariant)
- [What is live](#what-is-live)
- [How it works](#how-it-works)
- [Acceptance evidence](#acceptance-evidence)
- [What is real vs simplified](#what-is-real-vs-simplified)
- [Verify it yourself](#verify-it-yourself)
- [Repository layout](#repository-layout)
- [Run locally](#run-locally)
- [Deploy](#deploy)
- [Contract](#contract)
- [Demo](#demo)
- [Limits](#limits)
- [Clean-room statement](#clean-room-statement)

---

## For judges

| Question | Answer |
| --- | --- |
| Category | Verifiable research and market calls, with USDC-gated access on Arc. |
| Who uses it, and for what | A researcher or analyst publishing a thesis wants the evidence to survive scrutiny. A reader wants to check the claim without trusting the publisher, the server, or the application. |
| What works end to end | Publish structured evidence through raw JSON, an EVM wallet, or the Live Collector. The exact bytes are pinned to Walrus through Morse, fetched back, and only then committed on Arc. Anyone can re-verify from the browser or the CLI without a wallet, an account, or the app server. A real USDC unlock releases the gated thesis. |
| Why Arc + Walrus | Arc gives the commitment and the USDC unlock a deterministic, low-cost home. Walrus gives the evidence a content-addressed public preimage. Morse is the publishing path that ties the two together. |
| Evidence | 9 verified vaults, 4 of them published through the Live Collector. 11 of 11 acceptance checks pass against the public deployment. Item 4 has a confirmed 0.2 USDC unlock on Arc. The browser verifier passes 6 of 6 steps with 0 same-origin API calls, the walletless proof sheet passes 4 of 4, and the attack matrix passes 5 of 5 probes with all four attacks refused. |
| What is new | Built during the challenge. Clean-room implementation: no competitor code, interface, or presentation was copied. |

## Judge path (about four minutes)

1. **Open the live app.** https://evidence-vault-one.vercel.app. The counters and the vault rows come from Arc contract state. The badge on each row says `VERIFIED MATCH` only after the browser fetched the Walrus bytes and recomputed the hash.
2. **Open item 9** at https://evidence-vault-one.vercel.app/receipts/9. Read the source cards, then the four-row ledger: Arc commitment, Morse entry, Walrus blob, and a live `keccak256` check. Press **Re-verify Live**. The browser calls Arc RPC and the Walrus aggregator directly, with no same-origin `/api/` request.
3. **Open the proof sheet** at https://evidence-vault-one.vercel.app/verify/9 in a private window. There is no wallet and no account. Four named checks run, and all four pass.
4. **Open the deliberate mismatch** at https://evidence-vault-one.vercel.app/verify/2. The same four checks run, three pass, and the verdict is `HASH_MISMATCH`. This item is a fixture and is excluded from the app feed.
5. **Open the Tamper Lab** on item 9. Five probes run locally: a control that must match and four one-byte attacks that must not. The summary reads `4 / 4 attacks refused`. Edit one byte of the fetched payload and the verdict flips to `HASH_MISMATCH`; reset restores `VERIFIED MATCH`.
6. **Optional:** open item 4 to see the confirmed USDC unlock, or use **Judge Demo Mode** on `/publish` to run the full collector, Morse, Walrus, and Arc pipeline without a wallet or testnet USDC.

## The problem

A market call is only as good as the evidence behind it, yet the evidence usually lives in a screenshot, a deleted post, or a spreadsheet the author can still edit. A reader cannot tell whether the thesis was written before the outcome, whether the sources were real, or whether the file changed after publication.

Platforms ask for trust where they could offer proof. Evidence Vault makes the evidence itself the artifact: exact bytes, public before the thesis is sold, committed on chain, and re-verifiable by anyone without the application.

## The invariant

> **The bytes are the artifact.**

Each item has exactly one preimage: the UTF-8 bytes produced by a single serialization pass (`canon-json-1`). Those bytes are persisted, uploaded to Walrus through Morse, fetched back, and hashed. The application broadcasts the Arc commitment only if the fetched bytes and the persisted bytes are byte-identical and hash to the same `evidenceHash`.

There is no path where a Morse upload failure, a missing blob, a readback failure, or a readback mismatch produces an Arc transaction. The ordering is enforced in [`lib/jobs/publish.ts`](apps/web/lib/jobs/publish.ts) and exercised by acceptance check 9.

## What is live

The vault has 9 verified items, 10 on-chain items including the fixture, and 53,661 bytes pinned on Walrus. Representative examples:

| Item | What it demonstrates |
| --- | --- |
| [10](https://evidence-vault-one.vercel.app/receipts/10) | Published through the Live Collector from an Arc transaction and two live sources |
| [9](https://evidence-vault-one.vercel.app/receipts/9) | Returns `MATCH` on the walletless proof sheet with no same-origin API calls |
| [4](https://evidence-vault-one.vercel.app/receipts/4) | A real 0.2 USDC unlock on Arc, confirmed on chain |
| [2](https://evidence-vault-one.vercel.app/verify/2) | Deliberate mismatch fixture, excluded from the feed, returns `HASH_MISMATCH` |

| Deployment field | Value |
| --- | --- |
| Network | Arc Testnet, chain `5042002`, plus Walrus Testnet |
| EvidenceVault | [`0xb3C39e0507c1F73dFC96fc3711724a246d82403B`](https://explorer.testnet.arc.io/address/0xb3C39e0507c1F73dFC96fc3711724a246d82403B) |
| Deployment tx | [`0xecf5cd9e…754b03b4`](https://explorer.testnet.arc.io/tx/0xecf5cd9efd63b17e23df91534a08c03c875130d473c3444f0a4ec760754b03b4) |
| ERC-20 USDC | `0x3600000000000000000000000000000000000000` (6 decimals) |
| Contract source | Verified on Arc Blockscout |
| Acceptance report | [`ops/acceptance/results.md`](ops/acceptance/results.md), 11 / 11 PASS |
| Claims registry | [`ops/claims.json`](ops/claims.json), every number generated from the captured evidence |

The complete inventory of evidence hashes, Morse entry IDs, Walrus blob IDs, publish transactions, and unlock records is in the acceptance report.

## How it works

```mermaid
flowchart TD
    A["Draft<br/>evidence, methodology,<br/>limitations, thesis, price"] --> B["Serialize once<br/>canonical UTF-8 bytes<br/>canon-json-1"]
    B --> C["Persist bytes + keccak256<br/>before any network call"]
    C --> D["Morse entry add<br/>Walrus Testnet, 53 epochs"]
    D --> E["Read back from aggregator<br/>compare bytes and hash"]
    E --> F{"Byte-identical<br/>and same hash?"}
    F -->|no| G["Stop<br/>no Arc transaction"]
    F -->|yes| H["publishItem on Arc<br/>evidenceHash, thesisHash,<br/>morseEntryId, walrusBlobId, price6"]
    H --> I["ItemPublished<br/>itemId linked"]
    I --> J["Receipt, feed, proof sheet<br/>browser and CLI verification"]
```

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

The observations become a canonical evidence packet with exact `capturedAt` timestamps and source URLs, then pass through the unchanged serialize, Morse, Walrus readback, and Arc commit pipeline. Items 7 through 10 were published this way.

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

The thesis is encrypted at rest with AES-256-GCM, and the contract commits `thesisHash`, so a buyer can recompute `keccak256(utf8(thesis))` and detect a substituted text. The limitation is disclosed in the UI and in the table below.

### Persistent state

The serverless filesystem is ephemeral. SQLite and retained preimages are snapshotted to a private Vercel Blob after every mutation; each cold start hydrates the newest snapshot, and warm instances re-check its timestamp before serving reads. The blob token is never exposed to the browser. This keeps the single-writer model but survives restarts, cold starts, and redeploys.

## Acceptance evidence

The full suite was captured against the public deployment on 2026-12-11. Every check passes, and the generated report maps each one to its evidence file and exact values: [`ops/acceptance/results.md`](ops/acceptance/results.md).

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

### The real unlock

| Field | Value |
| --- | --- |
| Item | [4](https://evidence-vault-one.vercel.app/receipts/4) |
| Buyer | `0x246C408BAe6103151981d1a329D4Aa39dE7CDb6e` |
| Amount | 0.2 USDC (200000 in 6-decimal units) |
| Transaction | [`0xfa2db386…23ce56`](https://explorer.testnet.arc.io/tx/0xfa2db3861b268933ae3ba26219f39aede10abd44ebd1ace4e8a3b1855c23ce56) |
| Block | 76491815 |
| Contract state | `isUnlocked` true, `unlockCount` 1 |

### Browser and CLI

- **Receipt verifier:** 6 of 6 steps, `MATCH` for items 5 through 10, 0 same-origin API calls.
- **Proof sheet:** 4 of 4 checks for item 9; 3 of 4 and `HASH_MISMATCH` for item 2.
- **Attack matrix:** 5 of 5 probes, with 4 of 4 attacks refused.
- **Keyless CLI:** `MATCH` for items 1, 4, 5, 6, 7, 8, 9, and 10; `HASH_MISMATCH` for item 2; `ITEM_NOT_FOUND` for 999999.
- **Tests:** 19 Foundry tests, including fuzz, fee-on-transfer, and reentrancy cases.

## What is real vs simplified

| Part | Real | Simplified or limited, and why |
| --- | --- | --- |
| Evidence storage | Real Walrus Testnet blobs uploaded through Morse; the bytes are fetched back and hashed before the Arc commit | Testnet storage, 53 epochs, not permanent; renewal is manual |
| Arc commitment | Deployed immutable contract on Arc Testnet; real `publishItem` and `unlockThesis` transactions | Testnet USDC; unaudited code |
| USDC unlock | Real 6-decimal ERC-20 transfer; item 4 has a confirmed 0.2 USDC unlock | One unlock per buyer; testnet funds only |
| Live Collector | Real Arc receipts, balances, code, and HTTPS responses captured with timestamps and hashes | It records what an endpoint returned; it is not a truth oracle |
| Gated thesis | Encrypted at rest; release requires a valid session and an on-chain unlock check | The server releases the text; the contract cannot enforce delivery. `thesisHash` detects substitution after release |
| Publish runtime | Byte-exact state machine with persisted steps and errors; survives restarts through private Blob snapshots | Single writer, in-process job, no external queue or horizontal scaling |
| Verification | Browser and CLI read Arc and Walrus directly and recompute `keccak256` locally | Single configured RPC and aggregator; endpoint availability and censorship are not solved |
| Judge Demo Mode | Creates real public items through the full pipeline | Custodial publisher key; a testnet affordance, not production auth |
| Item 2 | A real Arc item with a deliberately wrong `evidenceHash` | A fixture, excluded from the feed; it must return `HASH_MISMATCH` |

A `MATCH` proves the bytes served by Walrus hash to the Arc commitment. It does not prove the evidence is accurate, complete, or from the identity it claims.

## Verify it yourself

### No clone, no wallet

- **Proof sheet:** https://evidence-vault-one.vercel.app/verify/9 runs four named checks with no wallet, no account, and no same-origin API call.
- **Receipt:** https://evidence-vault-one.vercel.app/receipts/9. Press **Re-verify Live**; the browser calls Arc RPC and the Walrus aggregator directly.
- **Mismatch:** https://evidence-vault-one.vercel.app/verify/2 returns `HASH_MISMATCH` by design.
- **Tamper Lab:** on item 9, run the five probes, then edit a byte of the fetched payload and watch the verdict flip.

### With a clone

```sh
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

# Contract tests and TypeScript
pnpm test:contracts
pnpm typecheck
```

## Repository layout

| Path | What is in it |
| --- | --- |
| `contracts/src/EvidenceVault.sol` | Immutable registry, commitments, and the USDC unlock |
| `contracts/test/EvidenceVault.t.sol` | 19 Foundry tests, including fuzz, fee-on-transfer, and reentrancy cases |
| `contracts/script/Deploy.s.sol` | Fresh deployment script |
| `contracts/deployments/5042002.json` | Arc deployment address, transaction, block, and compiler |
| `apps/web/app/` | Pages and API routes, including `/verify/[id]` and `/llms.txt` |
| `apps/web/components/` | Ledger, proof sheet, Tamper Lab, publish studio, and unlock panel |
| `apps/web/lib/jobs/publish.ts` | Byte-exact publish state machine |
| `apps/web/lib/persistence.ts` | Private Blob snapshot and cold-start hydration |
| `apps/web/lib/receipts.ts` | Live receipt verifier |
| `apps/web/lib/walrus.ts` | IPv4-pinned aggregator reads with retries |
| `apps/web/lib/morse.ts` | Pinned Morse CLI subprocess |
| `apps/web/lib/arc.ts` | viem clients, publish, unlock, and receipt parsing |
| `apps/web/lib/thesis.ts` | On-chain unlock gate and thesis decryption |
| `apps/web/scripts/` | Independent verifiers and acceptance harnesses |
| `scripts/verify-item.mjs` | Keyless independent verifier |
| `scripts/capture-public-acceptance.mjs` | Re-capture the public acceptance evidence |
| `scripts/build-report.mjs` | Regenerate `claims.json`, `results.md`, and `submission.md` |
| `scripts/build-demo-meta.mjs` | Record demo duration, codecs, size, and hash |
| `scripts/build-submission-archive.mjs` | Clean archive without secrets or build output |
| `ops/acceptance/public/` | Evidence captured from the public deployment |
| `ops/claims.json` | Generated factual registry |
| `ops/demo/` | Narrated demo and generated metadata |
| `docs/media/home.png` | README hero image, cropped from the live landing page |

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

## Demo

The narrated walkthrough is on YouTube: **https://youtu.be/SK9m3b3LHY0**

The source file is also in the repository at [`ops/demo/evidence-vault-demo.mp4`](ops/demo/evidence-vault-demo.mp4). It runs 99.4 seconds, 1280x720 H.264 with an AAC narration track:

1. The live vault with contract-backed counters and verification badges.
2. A receipt with source cards, the four-row ledger, and browser re-verification.
3. The walletless proof sheet at `/verify/9`.
4. The Tamper Lab and its five-probe attack matrix.
5. The three publish paths, Judge Demo Mode, and the Live Collector.
6. The trust boundaries in `/docs`, the keyless CLI verifier, and the closing card.

Exact duration, dimensions, codecs, byte size, and SHA-256 are in [`ops/demo/demo.json`](ops/demo/demo.json).

## Limits

- **Walrus Testnet is not permanent.** Blobs are registered for up to 53 epochs. Each receipt reads the current Walrus epoch and shows the remaining runway against the blob's end epoch. Renewal is manual.
- **The gated thesis is server-released.** The contract enforces the unlock, but it cannot enforce that a server returns the promised text. `thesisHash` lets a buyer detect substitution after release; it does not guarantee availability.
- **The commitment proves integrity, not truth.** A `MATCH` means the bytes served by Walrus hash to the Arc commitment. It does not mean the evidence is accurate or complete.
- **Single-writer runtime.** SQLite, local preimages, and an in-process publish job target a testnet demonstration. There is no external queue or horizontal scaling. A lost Morse response is reconciled by entry name before any Arc call; an ambiguous Arc broadcast is surfaced as `arc_unknown` for manual reconciliation.
- **Judge Demo Mode spends the publisher key.** Anyone who can reach `/publish` while `JUDGE_DEMO_MODE=1` can create a real item with the server-held key. It is a testnet affordance, not a production authorization model.
- **Publisher auth is a shared passphrase**, bound to the configured publisher address. It is not a multi-user role system.
- **The verifier trusts its configured endpoints.** Arc RPC and the Walrus aggregator are single endpoints. The byte-level comparison is independent, but endpoint availability and censorship are not solved.
- **Item 2 is a test fixture.** It exists on Arc with a deliberately wrong `evidenceHash` and is excluded from the app feed. Do not treat it as evidence.

No key material, `.env.local`, local database, or retained preimage directory is tracked in this repository. The submission archive script enforces the same rule.

## Clean-room statement

Evidence Vault was designed and built from the challenge requirements. Public hackathon entries were reviewed for structural insight only; no source code, interface, or presentation was copied. Third-party dependencies are used under their own licenses.
