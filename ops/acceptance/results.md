# Acceptance results — Evidence Vault

Generated 2026-12-11T10:16:21.853Z from public evidence captured against the deployed app, Arc RPC, the Walrus aggregator, and the Arc explorer. 11/11 checks pass.

## Public identifiers

| Field | Value |
| --- | --- |
| Repository | https://github.com/unifyWeb3/evidence-vault |
| Live app | https://evidence-vault-one.vercel.app |
| Arc chain ID | 5042002 |
| EvidenceVault | `0xb3C39e0507c1F73dFC96fc3711724a246d82403B` |
| Deployment tx | `0xecf5cd9efd63b17e23df91534a08c03c875130d473c3444f0a4ec760754b03b4` |
| Deployment block | 76400624 |
| Deployer / publisher | `0x4B30b6d321eB6F4446E51D6cb025c30741c9f33D` |
| ERC-20 USDC | `0x3600000000000000000000000000000000000000` |
| Contract verified | yes |
| Independent CLI | PASS — `scripts/verify-item.mjs` |
| Browser verifier | PASS — 6/6 steps, 0 same-origin API calls |

## Published items

| Item | Title | Evidence hash | Morse | Walrus blob | Arc tx | Block | Price (6dp) | Sources |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Arc testnet enforces a 20 Gwei fee floor at the mempool | `0x2e82d27f466b4d9d0fb438e45390aa96211cc5345c5590efea604a101f400cb1` | 3 (rev 0) | `zGXNcgf-1tpDq7czfMqV_ArL_FxhmAG948ku8vPGIVQ` | `0x4750d2187ae3102fd3a76a2a397da19c31c460f4bb8ba75154a46f07d8c659b2` | 76485193 | 250000 | 3 |
| 3 | Walrus blob IDs encode a little-endian object ID | `0x7a4e43c50e62594b737caf02d3513909e2f77be9cdb9d6882c714e13ed848c9c` | 4 (rev 0) | `NKsgbS09bBPZZVbNdevW1_KAe5xTBzGAK_AmvGTB4B4` | `0xf43ab695074f047e123af06a6bd66a4f6d81177540aa6083724aeec70d91af37` | 76486492 | 300000 | 1 |
| 4 | Arc emits two USDC transfer logs for one payment | `0x88cba1dec09cf71ebd0cb440efa1504945b5190a68c5766b92568aa9f11934e1` | 5 (rev 0) | `mtOInnuXlg1rT9gUkPRuOJAZPNEnU4ydJq9bdf4pNGA` | `0x4528cd349138db30a03e0054cfc18f73b97c2dceceb715c90746b1273863f7a5` | 76490403 | 200000 | 3 |
| 5 | Arc's 20 Gwei floor holds on a live block, at exactly 20 Gwei | `0x9096f764cf846fc142f8c71ad5eadaa038522fd2b779c28aebeef2ef02d59cee` | 6 (rev 0) | `-X2Btm4Tg1IKJYnoBD69voAtQi3urw1vyLVtoA_fRDg` | `0x3d4f5bbefb940f67f9a77b39b43a25c4566a4dfb1e345ab4cd04795f9e149dd4` | 76516239 | 150000 | 2 |
| 6 | Walrus still serves item 5's preimage byte-for-byte, and it hashes to the Arc commitment | `0x5673c43603c44028518fbc62a6aec548cc06f9fd7e48705ad5162369c7cc810b` | 7 (rev 0) | `os24pffRwEYbB4n2CenXg1Br3VqDt3Ta_BmxibRYRPE` | `0x8820eca4d23d5139fb49644c3900b5b25b132e207e51fac71dc41da3721be400` | 76518040 | 150000 | 2 |
| 7 | Whale Liquidity Shift Brief: Arc's Largest Native USDC Balance Is the Token Contract | `0xfced28e1466174962871a58482978d32d84a905ecae59827fb7d0a55d5a0d55e` | 8 (rev 0) | `yPghqj3U6bvcXvoj4eV4Lq4CnmHnzNCAFJMxps0xUn4` | `0xceb93fd42457de87dd0201f97959065607ae3d0c260eb4697ed8237c852ed790` | 76638787 | 150000 | 3 |
| 8 | Pre-Resolution Market Flow Dossier: January 2027 Fed Hold at 27.5% | `0x7a9be35431bdf9abdf7a6615723b67e5b9f9d52308d4210c7081debf6a88a18a` | 9 (rev 0) | `03_UUCYUzEpp9qng9IcZoSSO2Ue7pFJ6-4uxHjhbjX4` | `0x1a3e499dfcb2d41fa6df4307bfb797a1d12649e48cb35f4fe60711451fc5129b` | 76638892 | 200000 | 1 |
| 9 | Arc USDC Dual-Emitter Accounting Anomaly | `0xca849fb9303f6fbf66266e745d6b005615e2fdac50c3a3c7dcc876629b8c5085` | 10 (rev 0) | `KmnkAWVjrstEMp9fkfIwfy4mTbWaffcgjpzT1HFB0g0` | `0x6702f870e2901c04123f1c41d8e99b4f23c8cf55e2945d3396d785e4b513abe7` | 76638964 | 250000 | 3 |
| 10 | Smart Contract Fee-Floor Audit: Arc's 20 Gwei Minimum in Practice | `0x6abd805de2ff42c785dd39c937572347503493a1528b1af15aec225d6586c769` | 11 (rev 0) | `XyEBklpMfXitPBphMc7prQWbML154zhUH8X7w97i8yU` | `0xce410584f0dffe1285e804156461061c5435deaa8b3c217c1dc50b1d12c5dfcc` | 76639048 | 100000 | 3 |

Item 2 is a deliberately inconsistent test item, published directly to Arc to exercise the mismatch path. It is not in the application feed.

Creator track record read from vault state: 10 published, 3 unlocks, 750000 earned (6dp). Latest items: 10, 9, 8, 7, 6.

## Checklist

| # | Check | Status | Public evidence |
| --- | --- | --- | --- |
| 1 | Contract deployed and verified on Arc Testnet | PASS | `ops/acceptance/public/01-contract.json` |
| 2 | Four research items published through the deployed Live Collector | PASS | `ops/acceptance/public/02-item-10-collector-publish.json`<br>`ops/acceptance/public/ui/publish-live-filled.png`<br>`ops/acceptance/public/ui/publish-live-success.png`<br>`ops/acceptance/public/ui/receipt-new-verified.png` |
| 3 | Exact original preimage persisted and recoverable from Walrus | PASS | `ops/acceptance/public/03-preimages.json`<br>`ops/acceptance/public/receipt-1.json`<br>`ops/acceptance/public/receipt-3.json`<br>`ops/acceptance/public/receipt-4.json`<br>`ops/acceptance/public/receipt-5.json`<br>`ops/acceptance/public/receipt-6.json`<br>`ops/acceptance/public/receipt-7.json`<br>`ops/acceptance/public/receipt-8.json`<br>`ops/acceptance/public/receipt-9.json`<br>`ops/acceptance/public/receipt-10.json` |
| 4 | Morse entry, Walrus blob, and Sui digest linked to the Arc item | PASS | `ops/acceptance/public/04-linkage.json`<br>`ops/acceptance/public/receipt-1.json`<br>`ops/acceptance/public/receipt-3.json`<br>`ops/acceptance/public/receipt-4.json`<br>`ops/acceptance/public/receipt-5.json`<br>`ops/acceptance/public/receipt-6.json`<br>`ops/acceptance/public/receipt-7.json`<br>`ops/acceptance/public/receipt-8.json`<br>`ops/acceptance/public/receipt-9.json`<br>`ops/acceptance/public/receipt-10.json` |
| 5 | Live GET /api/receipts/[id] returns MATCH for every app item | PASS | `ops/acceptance/public/05-receipts.json`<br>`ops/acceptance/public/receipt-1.json`<br>`ops/acceptance/public/receipt-3.json`<br>`ops/acceptance/public/receipt-4.json`<br>`ops/acceptance/public/receipt-5.json`<br>`ops/acceptance/public/receipt-6.json`<br>`ops/acceptance/public/receipt-7.json`<br>`ops/acceptance/public/receipt-8.json`<br>`ops/acceptance/public/receipt-9.json`<br>`ops/acceptance/public/receipt-10.json` |
| 6 | Real Arc USDC unlock confirmed on chain | PASS | `ops/acceptance/public/06-unlock.json`<br>`ops/acceptance/public/receipt-4.json` |
| 7 | Unauthorized wallet blocked from the gated thesis | PASS | `ops/acceptance/public/07-stranger.json` |
| 8 | Tampered commitment produces HASH_MISMATCH | PASS | `ops/acceptance/public/08-tamper.json`<br>`ops/acceptance/public/08-tamper-receipt.json` |
| 9 | Simulated Morse failure does not publish or mark verified | PASS | `ops/acceptance/public/09-morse-failure.json` |
| 10 | Receipt verification re-run against the public deployment after restart | PASS | `ops/acceptance/public/10-restart.json` |
| 11 | Walletless proof sheet re-verifies without an account | PASS | `ops/acceptance/public/ui-verification.json`<br>`ops/acceptance/public/ui/verify-9.png`<br>`ops/acceptance/public/ui/verify-2-mismatch.png` |

## Check details

### 1. Contract deployed and verified on Arc Testnet — PASS

chain 5042002; contract 0xb3C39e0507c1F73dFC96fc3711724a246d82403B; 4120 bytes of runtime code; verified true; deploy tx 0xecf5cd9efd63b17e23df91534a08c03c875130d473c3444f0a4ec760754b03b4

### 2. Four research items published through the deployed Live Collector — PASS

items 7, 8, 9, 10 published through the Live Collector: item 10 draft 9e5d2130-37c0-441c-9c74-00f6ff71a239, Walrus blob XyEBklpMfXitPBphMc7prQWbML154zhUH8X7w97i8yU, Morse entry 11, Arc tx 0xce410584f0dffe1285e804156461061c5435deaa8b3c217c1dc50b1d12c5dfcc at block 76639048, 3 captured sources, receipt MATCH

### 3. Exact original preimage persisted and recoverable from Walrus — PASS

item 1: 2788 bytes, HTTP 200, keccak 0x2e82d27f466b4d9d0fb438e45390aa96211cc5345c5590efea604a101f400cb1; item 3: 1506 bytes, HTTP 200, keccak 0x7a4e43c50e62594b737caf02d3513909e2f77be9cdb9d6882c714e13ed848c9c; item 4: 2858 bytes, HTTP 200, keccak 0x88cba1dec09cf71ebd0cb440efa1504945b5190a68c5766b92568aa9f11934e1; item 5: 5228 bytes, HTTP 200, keccak 0x9096f764cf846fc142f8c71ad5eadaa038522fd2b779c28aebeef2ef02d59cee; item 6: 10942 bytes, HTTP 200, keccak 0x5673c43603c44028518fbc62a6aec548cc06f9fd7e48705ad5162369c7cc810b; item 7: 4053 bytes, HTTP 200, keccak 0xfced28e1466174962871a58482978d32d84a905ecae59827fb7d0a55d5a0d55e; item 8: 12550 bytes, HTTP 200, keccak 0x7a9be35431bdf9abdf7a6615723b67e5b9f9d52308d4210c7081debf6a88a18a; item 9: 6617 bytes, HTTP 200, keccak 0xca849fb9303f6fbf66266e745d6b005615e2fdac50c3a3c7dcc876629b8c5085; item 10: 7119 bytes, HTTP 200, keccak 0x6abd805de2ff42c785dd39c937572347503493a1528b1af15aec225d6586c769

### 4. Morse entry, Walrus blob, and Sui digest linked to the Arc item — PASS

item 1: entry 3, revision 0, blob zGXNcgf-1tpDq7czfMqV_ArL_FxhmAG948ku8vPGIVQ, Sui AY7xKDoeJ9PKS42dZGVrwVrzoUEUKZaiDK8L8NZZLJom; item 3: entry 4, revision 0, blob NKsgbS09bBPZZVbNdevW1_KAe5xTBzGAK_AmvGTB4B4, Sui Dty1BnAY7JgRfmyWd9ocCt6DEu12j2xFy7MwvMdDKKqg; item 4: entry 5, revision 0, blob mtOInnuXlg1rT9gUkPRuOJAZPNEnU4ydJq9bdf4pNGA, Sui 6hJ8LL87CC1m8Qjhbsa838HHc1pSaCEVURPnQczdc9JG; item 5: entry 6, revision 0, blob -X2Btm4Tg1IKJYnoBD69voAtQi3urw1vyLVtoA_fRDg, Sui 7Tdz9FwnafCNWqFg6h9FsGe2EDpaW39v6yyDLp1BC9RJ; item 6: entry 7, revision 0, blob os24pffRwEYbB4n2CenXg1Br3VqDt3Ta_BmxibRYRPE, Sui 9iVQoL14Yf8r3Jg8EpnV2AJze5khwkAY4p2ekP1x7yYL; item 7: entry 8, revision 0, blob yPghqj3U6bvcXvoj4eV4Lq4CnmHnzNCAFJMxps0xUn4, Sui 9bHPjyQ6u3dF4wtHo6KBXYKcEq6SDe19dnRBxfKZf4J4; item 8: entry 9, revision 0, blob 03_UUCYUzEpp9qng9IcZoSSO2Ue7pFJ6-4uxHjhbjX4, Sui Dd3vgRWEZXPfsfw72iYDto4Xyh2jQhgKxfj33FvbNpiS; item 9: entry 10, revision 0, blob KmnkAWVjrstEMp9fkfIwfy4mTbWaffcgjpzT1HFB0g0, Sui 5pbRXuCqaWwJttznau5JrxrVDr661UoNgs8JHPRQky5i; item 10: entry 11, revision 0, blob XyEBklpMfXitPBphMc7prQWbML154zhUH8X7w97i8yU, Sui 4aT4J47h2GAcr4iRCkGPETFQ95KKc1BXbvLrxG7t9CVz

### 5. Live GET /api/receipts/[id] returns MATCH for every app item — PASS

item 1: MATCH, 3 source cards, 10 creator publications; item 3: MATCH, 1 source cards, 10 creator publications; item 4: MATCH, 3 source cards, 10 creator publications; item 5: MATCH, 2 source cards, 10 creator publications; item 6: MATCH, 2 source cards, 10 creator publications; item 7: MATCH, 3 source cards, 10 creator publications; item 8: MATCH, 1 source cards, 10 creator publications; item 9: MATCH, 3 source cards, 10 creator publications; item 10: MATCH, 3 source cards, 10 creator publications

### 6. Real Arc USDC unlock confirmed on chain — PASS

item 4: buyer 0x246C408BAe6103151981d1a329D4Aa39dE7CDb6e paid 200000 (6dp) in tx 0xfa2db3861b268933ae3ba26219f39aede10abd44ebd1ace4e8a3b1855c23ce56 at block 76491815; isUnlocked true; unlockCount 1

### 7. Unauthorized wallet blocked from the gated thesis — PASS

fresh wallet 0xf7C79AD40b932B0c88275aD231C98bEe7Bdb8fD9 received 403 NOT_UNLOCKED

### 8. Tampered commitment produces HASH_MISMATCH — PASS

item 2 commits 0x11491f2b3f0348445ada7f224867fc7e3a8c9dd20c32121b49bcc87fe0c119cd while the Walrus preimage hashes to 0x2e82d27f466b4d9d0fb438e45390aa96211cc5345c5590efea604a101f400cb1; receipt verdict HASH_MISMATCH

### 9. Simulated Morse failure does not publish or mark verified — PASS

itemCount 10 → 10; status upload_failed; arc step idle; no Arc tx, no item id, no Morse blob

### 10. Receipt verification re-run against the public deployment after restart — PASS

after restart: items 1, 3, 4, 7, 8, 9, 10 MATCH/MATCH/MATCH/MATCH/MATCH/MATCH/MATCH, tamper item 2 HASH_MISMATCH

### 11. Walletless proof sheet re-verifies without an account — PASS

item 9: MATCH with 4/4 checks, 0 same-origin API calls, 2 Arc RPC calls, 1 Walrus fetch; mismatch fixture item 2 returned HASH_MISMATCH

## Independent CLI verification

`scripts/verify-item.mjs <itemId>` reads Arc and Walrus directly, recomputes `keccak256`, and requires no API keys or app server. Exit code is 0 only on `MATCH`.

| Item | Verdict | Exit |
| --- | --- | --- |
| 1 | MATCH | 0 |
| 4 | MATCH | 0 |
| 5 | MATCH | 0 |
| 6 | MATCH | 0 |
| 7 | MATCH | 0 |
| 8 | MATCH | 0 |
| 9 | MATCH | 0 |
| 10 | MATCH | 0 |
| 2 | HASH_MISMATCH | 1 |
| 999999 | ITEM_NOT_FOUND | 1 |

## Browser-direct verification

“Re-verify Live” ran in the browser on the public deployment and never called the Evidence Vault backend.

| Item | Verdict | Steps | Same-origin API calls | Arc RPC | Walrus | Ledger rows | Source cards |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 5 | MATCH | 6 | 0 | 2 | 1 | 4 | 2 |
| 6 | MATCH | 6 | 0 | 2 | 1 | 4 | 2 |
| 7 | MATCH | 6 | 0 | 2 | 1 | 4 | 3 |
| 8 | MATCH | 6 | 0 | 2 | 1 | 4 | 1 |
| 9 | MATCH | 6 | 0 | 2 | 1 | 4 | 3 |
| 10 | MATCH | 6 | 0 | 2 | 1 | 4 | 3 |

Evidence: `ops/acceptance/public/ui-verification.json`, `ops/acceptance/public/ui/receipt9-verified.png`, `ops/acceptance/public/ui/receipt9-tamper-mismatch.png`, `ops/acceptance/public/ui/verify-9.png`, `ops/acceptance/public/ui/home-phase3.png`.

## Walletless proof sheet

`/verify/<id>` renders outside the app shell: no wallet, no account, and no same-origin API call. It runs four named checks against Arc and Walrus and recomputes the hash in the browser.

| Field | Value |
| --- | --- |
| Item | 9 |
| Verdict | MATCH |
| Checks passed | 4 / 4 |
| Same-origin API calls | 0 |
| Arc RPC calls | 2 |
| Walrus fetches | 1 |
| Mismatch fixture (item 2) | HASH_MISMATCH, 3 / 4 checks |

## Reproduce the verification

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
node scripts/build-report.mjs        # regenerate ops/claims.json and this report
```

## Notes and limitations

- Walrus testnet blobs are registered for 53 epochs (the maximum). They are not permanent, and this receipt does not claim permanence.
- The gated thesis is encrypted at rest by the application and released only after the server verifies the on-chain unlock and a transaction receipt. Its bytes are not stored on Walrus; only `thesisHash` is committed on Arc.
- The Arc commitment proves that the published preimage matches the recorded hash. It does not prove that the evidence is true.
- The app persists SQLite snapshots to a private Vercel Blob so state survives cold starts and redeploys. It is still a single-writer testnet demonstration, not a horizontally scaled service.
- The tamper item is a test fixture. Do not treat it as evidence.
