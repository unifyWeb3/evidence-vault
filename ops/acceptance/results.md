# Acceptance results — Evidence Vault

Generated 2026-12-09T22:27:20.437Z from the saved evidence files. All 10 checks pass.

## Live identifiers

| Field | Value |
| --- | --- |
| Arc chain ID | 5042002 |
| EvidenceVault | `0xb3C39e0507c1F73dFC96fc3711724a246d82403B` |
| Deployment tx | `0xecf5cd9efd63b17e23df91534a08c03c875130d473c3444f0a4ec760754b03b4` |
| Deployment block | 76400624 |
| Deployer / publisher | `0x4B30b6d321eB6F4446E51D6cb025c30741c9f33D` |
| ERC-20 USDC | `0x3600000000000000000000000000000000000000` |
| Contract verified | yes |

## Published items

| Item | Title | Morse entry | Walrus blob | Arc tx | Block | Price (6dp) |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Arc testnet enforces a 20 Gwei fee floor at the mempool | 3 (rev 0) | `zGXNcgf-1tpDq7czfMqV_ArL_FxhmAG948ku8vPGIVQ` | `0x4750d2187ae3102fd3a76a2a397da19c31c460f4bb8ba75154a46f07d8c659b2` | 76485193 | 250000 |
| 3 | Walrus blob IDs encode a little-endian object ID | 4 (rev 0) | `NKsgbS09bBPZZVbNdevW1_KAe5xTBzGAK_AmvGTB4B4` | `0xf43ab695074f047e123af06a6bd66a4f6d81177540aa6083724aeec70d91af37` | 76486492 | 300000 |
| 4 | Arc emits two USDC transfer logs for one payment | 5 (rev 0) | `mtOInnuXlg1rT9gUkPRuOJAZPNEnU4ydJq9bdf4pNGA` | `0x4528cd349138db30a03e0054cfc18f73b97c2dceceb715c90746b1273863f7a5` | 76490403 | 200000 |

Item 2 is a deliberately inconsistent test item, published directly to Arc to exercise the mismatch path. It is not in the application feed.

## Checklist

| # | Check | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Contract deployed and verified on Arc Testnet | PASS | `ops/acceptance/01-deploy-tx.json`<br>`ops/acceptance/01-vault-address.json`<br>`ops/acceptance/01-deployment-record.json` |
| 2 | Real end-to-end item published through the app API and UI | PASS | `ops/acceptance/02-item-1-publish-steps.json`<br>`ops/acceptance/02-publish-records.json`<br>`ops/acceptance/02-item-3-tx.json`<br>`ops/acceptance/02-item-4-publish-steps.json`<br>`ops/acceptance/02-item-4-tx.json`<br>`ops/acceptance/ui-publish-success.png` |
| 3 | Exact original preimage persisted and recoverable | PASS | `ops/acceptance/03-preimage-1.json`<br>`ops/acceptance/03-preimage-1.bin`<br>`ops/acceptance/03-preimage-3.json`<br>`ops/acceptance/03-preimage-3.bin`<br>`ops/acceptance/03-preimage-4.json`<br>`ops/acceptance/03-preimage-4.bin`<br>`ops/acceptance/03-item-1-independent.json`<br>`ops/acceptance/03-item-3-independent.json` |
| 4 | Morse entry, Walrus blob, and Sui digest linked to the Arc item | PASS | `ops/acceptance/04-linkage.json`<br>`ops/acceptance/05-receipt-1.json`<br>`ops/acceptance/05-receipt-3.json`<br>`ops/acceptance/05-receipt-4.json` |
| 5 | Live GET /api/receipts/[id] returns MATCH | PASS | `ops/acceptance/05-receipt-1.json`<br>`ops/acceptance/05-receipt-3.json`<br>`ops/acceptance/05-receipt-4.json` |
| 6 | Real Arc USDC unlock confirmed on chain | PASS | `ops/acceptance/06-unlock-item-1.json`<br>`ops/acceptance/06-unlock-tx.json`<br>`ops/acceptance/06-unlock-item-4.json`<br>`ops/acceptance/06-unlock-item-4-tx.json`<br>`ops/acceptance/06-unlock-item-4-receipt.json`<br>`ops/acceptance/06-onchain-unlock-check.txt`<br>`ops/acceptance/05-receipt-1.json`<br>`ops/acceptance/05-receipt-4.json` |
| 7 | Unauthorized wallet blocked from the gated thesis | PASS | `ops/acceptance/07-stranger-403.json` |
| 8 | Tampered commitment produces HASH_MISMATCH | PASS | `ops/acceptance/08-tamper-publish.json`<br>`ops/acceptance/08-hash-mismatch-independent.json` |
| 9 | Simulated Morse failure does not publish or mark verified | PASS | `ops/acceptance/09-morse-failure.json` |
| 10 | Receipt verification re-run after a Next.js restart | PASS | `ops/acceptance/10-restart-reverify.json` |

## Check details

### 1. Contract deployed and verified on Arc Testnet — PASS

contract 0xb3C39e0507c1F73dFC96fc3711724a246d82403B, deploy tx 0xecf5cd9efd63b17e23df91534a08c03c875130d473c3444f0a4ec760754b03b4, block 76400624, code 4120 bytes, verified true

### 2. Real end-to-end item published through the app API and UI — PASS

item 1 via API (tx 0x4750d2187ae3102fd3a76a2a397da19c31c460f4bb8ba75154a46f07d8c659b2); item 3 via Publish Studio (tx 0xf43ab695074f047e123af06a6bd66a4f6d81177540aa6083724aeec70d91af37, block 76486492); item 4 via API (tx 0x4528cd349138db30a03e0054cfc18f73b97c2dceceb715c90746b1273863f7a5, block 76490403)

### 3. Exact original preimage persisted and recoverable — PASS

item 1 2788 bytes 0x2e82d27f466b4d9d0fb438e45390aa96211cc5345c5590efea604a101f400cb1; item 3 1506 bytes 0x7a4e43c50e62594b737caf02d3513909e2f77be9cdb9d6882c714e13ed848c9c; item 4 2858 bytes 0x88cba1dec09cf71ebd0cb440efa1504945b5190a68c5766b92568aa9f11934e1

### 4. Morse entry, Walrus blob, and Sui digest linked to the Arc item — PASS

item 1 entry 3 · blob zGXNcgf-1tpDq7czfMqV_ArL_FxhmAG948ku8vPGIVQ · Sui AY7xKDoeJ9PKS42dZGVrwVrzoUEUKZaiDK8L8NZZLJom; item 3 entry 4 · blob NKsgbS09bBPZZVbNdevW1_KAe5xTBzGAK_AmvGTB4B4 · Sui Dty1BnAY7JgRfmyWd9ocCt6DEu12j2xFy7MwvMdDKKqg; item 4 entry 5 · blob mtOInnuXlg1rT9gUkPRuOJAZPNEnU4ydJq9bdf4pNGA · Sui 6hJ8LL87CC1m8Qjhbsa838HHc1pSaCEVURPnQczdc9JG

### 5. Live GET /api/receipts/[id] returns MATCH — PASS

item 1 MATCH (2788 bytes, HTTP 200); item 3 MATCH (1506 bytes, HTTP 200); item 4 MATCH (2858 bytes, HTTP 200)

### 6. Real Arc USDC unlock confirmed on chain — PASS

item 1 buyer 0x246C408BAe6103151981d1a329D4Aa39dE7CDb6e, price 250000 (6dp), tx 0xbebfb788523078ed9e6718ff34a71c98246c3d132b6c7828299d3564af52c201, block 76485406; item 4 buyer 0x246C408BAe6103151981d1a329D4Aa39dE7CDb6e, price 200000 (6dp), tx 0xfa2db3861b268933ae3ba26219f39aede10abd44ebd1ace4e8a3b1855c23ce56, block 76491815

### 7. Unauthorized wallet blocked from the gated thesis — PASS

fresh wallet 0xfD97e7d2316616a78e3E11a04f64848eceb5a82d received 403 NOT_UNLOCKED

### 8. Tampered commitment produces HASH_MISMATCH — PASS

tamper item 2 tx 0x5f49f0af7286c4bf06149e7f63a14c47d637edf4bfc81ee735a07992f587de55; committed 0x11491f2b3f0348445ada7f224867fc7e3a8c9dd20c32121b49bcc87fe0c119cd while the real blob hashes to 0x2e82d27f466b4d9d0fb438e45390aa96211cc5345c5590efea604a101f400cb1

### 9. Simulated Morse failure does not publish or mark verified — PASS

itemCount 1 → 1; status upload_failed; arc step idle; no arc tx, no item id, no blob

### 10. Receipt verification re-run after a Next.js restart — PASS

after restart: item 1 MATCH, item 3 MATCH, item 4 MATCH, tamper item 2 HASH_MISMATCH

## Reproduce the verification

```sh
cd apps/web
node scripts/verify-receipt.mjs 1   # independent chain + Walrus + local preimage check
node scripts/verify-receipt.mjs 3
node scripts/verify-receipt.mjs 4
node scripts/verify-receipt.mjs 2   # exits 1 with HASH_MISMATCH by design
node scripts/acceptance-stranger.mjs 1
node scripts/acceptance-morse-failure.mjs
node scripts/acceptance-restart.mjs
cd ../..
node scripts/build-report.mjs       # regenerate ops/claims.json and this report
```

## Notes and limitations

- Walrus testnet blobs are registered for 53 epochs (the maximum). They are not permanent, and this receipt does not claim permanence.
- The gated thesis is encrypted at rest by the application and released only after the server verifies the on-chain unlock and a transaction receipt. Its bytes are not stored on Walrus; only `thesisHash` is committed on Arc.
- The Arc commitment proves that the published preimage matches the recorded hash. It does not prove that the evidence is true.
- The tamper item is a test fixture. Do not treat it as evidence.
- The app runs from a local SQLite database and a local preimage directory. This deployment is a testnet demonstration, not a production service.
