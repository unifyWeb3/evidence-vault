import {
  createPublicClient,
  createWalletClient,
  decodeEventLog,
  defineChain,
  http,
  parseEventLogs,
  type Hash,
  type Log,
  type TransactionReceipt,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { evidenceVaultAbi, erc20Abi } from "./abi";
import { serverEnv } from "./env";

export const ARC_EXPLORER = "https://explorer.testnet.arc.io";
export const ARC_GAS_PRICE = 20_000_000_000n;

export const arcTestnet = defineChain({
  id: 5042002,
  name: "Arc Testnet",
  nativeCurrency: { name: "USD Coin", symbol: "USDC", decimals: 18 },
  rpcUrls: {
    default: { http: [serverEnv.arcRpcUrl] },
  },
  blockExplorers: {
    default: { name: "Arc Testnet Explorer", url: ARC_EXPLORER },
  },
  testnet: true,
});

export function arcPublicClient() {
  return createPublicClient({
    chain: arcTestnet,
    transport: http(serverEnv.arcRpcUrl, { timeout: 20_000, retryCount: 2 }),
  });
}

export function arcWallet(privateKey: `0x${string}`) {
  const account = privateKeyToAccount(privateKey);
  return {
    account,
    client: createWalletClient({
      account,
      chain: arcTestnet,
      transport: http(serverEnv.arcRpcUrl, { timeout: 30_000, retryCount: 1 }),
    }),
  };
}

export type ChainItem = {
  creator: `0x${string}`;
  evidenceHash: `0x${string}`;
  thesisHash: `0x${string}`;
  unlockPrice6: bigint;
  publishedAt: number;
  unlockCount: number;
  active: boolean;
  morseEntryId: string;
  walrusBlobId: string;
  title: string;
};

function normalizeItem(raw: unknown): ChainItem {
  const values = Array.isArray(raw) ? raw : null;
  const object = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : null;
  const pick = (index: number, key: string): unknown => (values ? values[index] : object?.[key]);
  return {
    creator: String(pick(0, "creator")) as `0x${string}`,
    evidenceHash: String(pick(1, "evidenceHash")) as `0x${string}`,
    thesisHash: String(pick(2, "thesisHash")) as `0x${string}`,
    unlockPrice6: BigInt(String(pick(3, "unlockPrice6"))),
    publishedAt: Number(pick(4, "publishedAt")),
    unlockCount: Number(pick(5, "unlockCount")),
    active: Boolean(pick(6, "active")),
    morseEntryId: String(pick(7, "morseEntryId")),
    walrusBlobId: String(pick(8, "walrusBlobId")),
    title: String(pick(9, "title")),
  };
}

export async function getItem(itemId: number): Promise<ChainItem | null> {
  const raw = await arcPublicClient().readContract({
    address: serverEnv.arcVaultAddress,
    abi: evidenceVaultAbi,
    functionName: "getItem",
    args: [BigInt(itemId)],
  });
  const item = normalizeItem(raw);
  if (item.creator === "0x0000000000000000000000000000000000000000") return null;
  return item;
}

export async function getItemCount(): Promise<number> {
  const value = await arcPublicClient().readContract({
    address: serverEnv.arcVaultAddress,
    abi: evidenceVaultAbi,
    functionName: "itemCount",
  });
  return Number(value);
}

export async function isUnlocked(itemId: number, address: `0x${string}`): Promise<boolean> {
  return await arcPublicClient().readContract({
    address: serverEnv.arcVaultAddress,
    abi: evidenceVaultAbi,
    functionName: "isUnlocked",
    args: [BigInt(itemId), address],
  });
}

export async function getBlockNumber(): Promise<number> {
  return Number(await arcPublicClient().getBlockNumber());
}

export async function getUsdcBalance(address: `0x${string}`): Promise<bigint> {
  return await arcPublicClient().readContract({
    address: serverEnv.usdcAddress,
    abi: erc20Abi,
    functionName: "balanceOf",
    args: [address],
  });
}

export async function getAllowance(owner: `0x${string}`, spender: `0x${string}`): Promise<bigint> {
  return await arcPublicClient().readContract({
    address: serverEnv.usdcAddress,
    abi: erc20Abi,
    functionName: "allowance",
    args: [owner, spender],
  });
}

export type PublishOnChainArgs = {
  evidenceHash: `0x${string}`;
  thesisHash: `0x${string}`;
  morseEntryId: string;
  walrusBlobId: string;
  price6: bigint;
  title: string;
};

export async function broadcastPublishItem(args: PublishOnChainArgs): Promise<Hash> {
  const { account, client } = arcWallet(serverEnv.arcPrivateKey);
  const call = {
    account,
    address: serverEnv.arcVaultAddress,
    abi: evidenceVaultAbi,
    functionName: "publishItem",
    args: [
      args.evidenceHash,
      args.thesisHash,
      args.morseEntryId,
      args.walrusBlobId,
      args.price6,
      args.title,
    ],
  } as const;

  // Simulate first: a simulation failure means no transaction is broadcast.
  await arcPublicClient().simulateContract(call);

  return await client.writeContract({
    ...call,
    chain: arcTestnet,
    gasPrice: ARC_GAS_PRICE,
  });
}

export type PublishReceiptResult = {
  receipt: TransactionReceipt;
  itemId: number;
  blockNumber: number;
  gasUsed: bigint;
  evidenceHash: `0x${string}`;
  thesisHash: `0x${string}`;
  creator: `0x${string}`;
};

export async function waitForPublishReceipt(hash: Hash): Promise<PublishReceiptResult> {
  const receipt = await arcPublicClient().waitForTransactionReceipt({
    hash,
    timeout: 180_000,
    pollingInterval: 2_000,
  });
  if (receipt.status !== "success") {
    throw new Error(`Arc transaction reverted in block ${receipt.blockNumber}`);
  }
  const logs = parseEventLogs({
    abi: evidenceVaultAbi,
    eventName: "ItemPublished",
    logs: receipt.logs as Log[],
  });
  if (logs.length === 0) {
    throw new Error("Arc receipt did not include an ItemPublished event");
  }
  const event = logs[0].args as {
    itemId: bigint;
    creator: `0x${string}`;
    evidenceHash: `0x${string}`;
    thesisHash: `0x${string}`;
  };
  return {
    receipt,
    itemId: Number(event.itemId),
    blockNumber: Number(receipt.blockNumber),
    gasUsed: receipt.gasUsed,
    evidenceHash: event.evidenceHash,
    thesisHash: event.thesisHash,
    creator: event.creator,
  };
}

export type UnlockVerification = {
  ok: boolean;
  error: string | null;
  price6: bigint | null;
  creator: `0x${string}` | null;
};

export async function verifyUnlockReceipt(
  txHash: Hash,
  itemId: number,
  buyer: `0x${string}`,
): Promise<UnlockVerification> {
  const receipt = await arcPublicClient().getTransactionReceipt({ hash: txHash });
  if (!receipt) return { ok: false, error: "Transaction not found", price6: null, creator: null };
  if (receipt.status !== "success") {
    return { ok: false, error: "Transaction reverted", price6: null, creator: null };
  }
  for (const log of receipt.logs as Log[]) {
    try {
      const decoded = decodeEventLog({ abi: evidenceVaultAbi, eventName: "ThesisUnlocked", data: log.data, topics: log.topics });
      const args = decoded.args as {
        itemId: bigint;
        buyer: `0x${string}`;
        creator: `0x${string}`;
        price6: bigint;
      };
      if (Number(args.itemId) === itemId && args.buyer.toLowerCase() === buyer.toLowerCase()) {
        return { ok: true, error: null, price6: args.price6, creator: args.creator };
      }
    } catch {
      // Not a ThesisUnlocked log.
    }
  }
  return { ok: false, error: "No matching ThesisUnlocked event", price6: null, creator: null };
}

export async function unlockWithKey(
  privateKey: `0x${string}`,
  itemId: number,
): Promise<{ txHash: Hash; price6: bigint }> {
  const item = await getItem(itemId);
  if (!item) throw new Error("Item not found on Arc");
  const { account, client } = arcWallet(privateKey);
  const allowance = await getAllowance(account.address, serverEnv.arcVaultAddress);
  if (allowance < item.unlockPrice6) {
    const approveHash = await client.writeContract({
      account,
      chain: arcTestnet,
      address: serverEnv.usdcAddress,
      abi: erc20Abi,
      functionName: "approve",
      args: [serverEnv.arcVaultAddress, item.unlockPrice6],
      gasPrice: ARC_GAS_PRICE,
    });
    await arcPublicClient().waitForTransactionReceipt({ hash: approveHash, timeout: 120_000 });
  }
  const txHash = await client.writeContract({
    account,
    chain: arcTestnet,
    address: serverEnv.arcVaultAddress,
    abi: evidenceVaultAbi,
    functionName: "unlockThesis",
    args: [BigInt(itemId)],
    gasPrice: ARC_GAS_PRICE,
  });
  await arcPublicClient().waitForTransactionReceipt({ hash: txHash, timeout: 120_000 });
  return { txHash, price6: item.unlockPrice6 };
}

export function explorerTx(hash: string): string {
  return `${ARC_EXPLORER}/tx/${hash}`;
}

export function explorerAddress(address: string): string {
  return `${ARC_EXPLORER}/address/${address}`;
}
