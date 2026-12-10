const cache = new Map<string, string>();

function read(name: string): string | undefined {
  const value = process.env[name];
  return value && value.length > 0 ? value : undefined;
}

export function optionalEnv(name: string): string | undefined {
  return read(name);
}

export function requireEnv(name: string): string {
  const cached = cache.get(name);
  if (cached) return cached;
  const value = read(name);
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  cache.set(name, value);
  return value;
}

export function envFlag(name: string): boolean {
  return read(name) === "1" || read(name) === "true";
}

export const serverEnv = {
  get arcRpcUrl() {
    return requireEnv("ARC_RPC_URL");
  },
  get arcChainId() {
    return Number(requireEnv("ARC_CHAIN_ID"));
  },
  get arcVaultAddress() {
    return requireEnv("ARC_VAULT_ADDRESS") as `0x${string}`;
  },
  get arcPrivateKey() {
    return requireEnv("ARC_PRIVATE_KEY") as `0x${string}`;
  },
  get arcPublisherAddress() {
    return requireEnv("ARC_PUBLISHER_ADDRESS") as `0x${string}`;
  },
  get usdcAddress() {
    return requireEnv("USDC_ADDRESS") as `0x${string}`;
  },
  get morsePrivateKey() {
    return requireEnv("MORSE_PRIVATE_KEY");
  },
  get morseNetwork() {
    return process.env.MORSE_NETWORK ?? "testnet";
  },
  get morsePublicationId() {
    return requireEnv("MORSE_PUBLICATION_ID");
  },
  get morseCollection() {
    return process.env.MORSE_COLLECTION ?? "research-evidence";
  },
  get morseEpochs() {
    return process.env.MORSE_EPOCHS ?? "53";
  },
  get walrusAggregator() {
    return (process.env.WALRUS_AGGREGATOR ?? "https://aggregator.walrus-testnet.walrus.space").replace(/\/+$/, "");
  },
  get thesisEncKey() {
    return requireEnv("THESIS_ENC_KEY");
  },
  get sessionSecret() {
    return requireEnv("SESSION_SECRET");
  },
  get publisherPassphrase() {
    return requireEnv("PUBLISHER_PASSPHRASE");
  },
  get judgeDemoMode() {
    return envFlag("JUDGE_DEMO_MODE");
  },
  get demoMode() {
    return envFlag("DEMO_MODE");
  },
  get demoPassphrase() {
    return process.env.DEMO_PASSPHRASE ?? "";
  },
  get demoBuyerPrivateKey() {
    return (process.env.DEMO_BUYER_PRIVATE_KEY ?? "") as `0x${string}`;
  },
  get demoBuyerAddress() {
    return (process.env.DEMO_BUYER_ADDRESS ?? "") as `0x${string}`;
  },
  get dataDir() {
    return process.env.DATA_DIR ?? "data";
  },
};
