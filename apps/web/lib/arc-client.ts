"use client";

import { createWalletClient, custom, defineChain, encodeFunctionData, type Hash } from "viem";
import { evidenceVaultAbi } from "./abi";
import { ARC_CHAIN_ID, ARC_EXPLORER, ARC_VAULT_ADDRESS } from "./constants";

/**
 * Client-side Arc helpers.
 *
 * This module never imports the server environment: it only uses the public
 * chain constants and the ABI, so it can be bundled into the browser.
 */
export const ARC_RPC_URL = "https://rpc.testnet.arc.io";
export const ARC_CHAIN_ID_HEX = "0x4cef52";
/** Arc Testnet's mempool floor. viem's EIP-1559 estimate is rejected by the chain. */
export const ARC_GAS_PRICE = 20_000_000_000n;

export const arcClientChain = defineChain({
  id: ARC_CHAIN_ID,
  name: "Arc Testnet",
  nativeCurrency: { name: "USD Coin", symbol: "USDC", decimals: 18 },
  rpcUrls: { default: { http: [ARC_RPC_URL] } },
  blockExplorers: { default: { name: "Arc Testnet Explorer", url: ARC_EXPLORER } },
  testnet: true,
});

export type Eip1193Provider = {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
  on?: (event: string, listener: (...args: unknown[]) => void) => void;
  removeListener?: (event: string, listener: (...args: unknown[]) => void) => void;
};

export function getInjectedProvider(): Eip1193Provider | null {
  if (typeof window === "undefined") return null;
  const eth = (window as unknown as { ethereum?: Eip1193Provider }).ethereum;
  return eth ?? null;
}

export async function ensureArcChain(provider: Eip1193Provider): Promise<void> {
  const chainId = (await provider.request({ method: "eth_chainId" })) as string;
  if (chainId === ARC_CHAIN_ID_HEX) return;
  try {
    await provider.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: ARC_CHAIN_ID_HEX }],
    });
  } catch (error) {
    const code = (error as { code?: number }).code;
    if (code !== 4902) throw error;
    await provider.request({
      method: "wallet_addEthereumChain",
      params: [
        {
          chainId: ARC_CHAIN_ID_HEX,
          chainName: "Arc Testnet",
          nativeCurrency: { name: "USD Coin", symbol: "USDC", decimals: 18 },
          rpcUrls: [ARC_RPC_URL],
          blockExplorerUrls: [ARC_EXPLORER],
        },
      ],
    });
  }
}

export type CommitArgs = {
  evidenceHash: `0x${string}`;
  thesisHash: `0x${string}`;
  morseEntryId: string;
  walrusBlobId: string;
  price6: string;
  title: string;
};

export function encodePublishItem(commit: CommitArgs): `0x${string}` {
  return encodeFunctionData({
    abi: evidenceVaultAbi,
    functionName: "publishItem",
    args: [
      commit.evidenceHash,
      commit.thesisHash,
      commit.morseEntryId,
      commit.walrusBlobId,
      BigInt(commit.price6),
      commit.title,
    ],
  });
}

/**
 * Ask the connected wallet to sign `publishItem` on Arc Testnet.
 *
 * The transaction is sent as a legacy transaction with an explicit 20 Gwei gas
 * price because Arc's mempool floor rejects the EIP-1559 fee viem would
 * otherwise estimate.
 */
export async function signPublishItem(
  provider: Eip1193Provider,
  account: `0x${string}`,
  commit: CommitArgs,
): Promise<Hash> {
  await ensureArcChain(provider);
  const client = createWalletClient({
    account,
    chain: arcClientChain,
    transport: custom(provider),
  });
  return await client.sendTransaction({
    account,
    chain: arcClientChain,
    to: ARC_VAULT_ADDRESS,
    data: encodePublishItem(commit),
    value: 0n,
    type: "legacy",
    gasPrice: ARC_GAS_PRICE,
  });
}
