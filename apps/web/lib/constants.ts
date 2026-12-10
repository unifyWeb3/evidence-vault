export const ARC_CHAIN_ID = Number(process.env.NEXT_PUBLIC_ARC_CHAIN_ID ?? "5042002");

export const ARC_VAULT_ADDRESS = (process.env.NEXT_PUBLIC_ARC_VAULT_ADDRESS ??
  "0xb3C39e0507c1F73dFC96fc3711724a246d82403B") as `0x${string}`;

export const USDC_ADDRESS = (process.env.NEXT_PUBLIC_USDC_ADDRESS ??
  "0x3600000000000000000000000000000000000000") as `0x${string}`;

export const ARC_DEPLOY_BLOCK = 76400624;
export const ARC_EXPLORER = "https://explorer.testnet.arc.io";
export const WALRUS_AGGREGATOR = "https://aggregator.walrus-testnet.walrus.space";
export const MORSE_PUBLICATION_ID = "0x0a74c7526ec3e2c6a40e7fc45953c11852b4d4a79cfe5f478f3e5088dfaf3122";
export const MORSE_COLLECTION = "research-evidence";
export const STORAGE_EPOCHS = 53;
export const STALE_AFTER_SECONDS = 300;

export const USDC_DECIMALS = 6;
export const MAX_PRICE6 = 1_000_000_000n; // 1,000 USDC
