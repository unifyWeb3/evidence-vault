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

const ARC_CHAIN_PARAMS = {
  chainId: ARC_CHAIN_ID_HEX,
  chainName: "Arc Testnet",
  nativeCurrency: { name: "USD Coin", symbol: "USDC", decimals: 18 },
  rpcUrls: [ARC_RPC_URL],
  blockExplorerUrls: [ARC_EXPLORER],
};

export type Eip1193Provider = {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
  on?: (event: string, listener: (...args: unknown[]) => void) => void;
  removeListener?: (event: string, listener: (...args: unknown[]) => void) => void;
};

export type ArcNetworkProgress = "checking" | "switching" | "adding" | "confirming" | "ready";

export class ArcNetworkError extends Error {
  readonly code:
    | "ARC_SWITCH_CANCELLED"
    | "ARC_ADD_CANCELLED"
    | "ARC_ADD_FAILED"
    | "ARC_WRONG_NETWORK";

  constructor(code: ArcNetworkError["code"], message: string) {
    super(message);
    this.name = "ArcNetworkError";
    this.code = code;
  }
}

export function getInjectedProvider(): Eip1193Provider | null {
  if (typeof window === "undefined") return null;
  const eth = (window as unknown as { ethereum?: Eip1193Provider }).ethereum;
  return eth ?? null;
}

function errorCode(error: unknown): number | null {
  const code = (error as { code?: unknown })?.code;
  return typeof code === "number" ? code : null;
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  const message = (error as { message?: unknown })?.message;
  return typeof message === "string" ? message : String(error);
}

function isUnknownChainError(error: unknown): boolean {
  if (errorCode(error) === 4902) return true;
  return /unrecognized chain|unknown chain|chain .*not (?:added|found)|try adding the chain|add the chain/i.test(
    errorMessage(error),
  );
}

function isCancelled(error: unknown): boolean {
  return errorCode(error) === 4001 || /rejected|denied|cancelled|canceled/i.test(errorMessage(error));
}

function networkFailure(error: unknown, phase: "switch" | "add"): ArcNetworkError {
  if (isCancelled(error)) {
    return phase === "add"
      ? new ArcNetworkError(
          "ARC_ADD_CANCELLED",
          "Arc Testnet was not added. Approve the network request in your wallet to continue.",
        )
      : new ArcNetworkError(
          "ARC_SWITCH_CANCELLED",
          "The network switch was cancelled. Switch your wallet to Arc Testnet, chain 5042002, and try again.",
        );
  }
  return new ArcNetworkError(
    "ARC_ADD_FAILED",
    `Your wallet did not accept Arc Testnet automatically. Add chain 5042002 with RPC ${ARC_RPC_URL}, then retry.`,
  );
}

async function currentChainId(provider: Eip1193Provider): Promise<string> {
  return String(await provider.request({ method: "eth_chainId" })).toLowerCase();
}

async function isArcChain(provider: Eip1193Provider): Promise<boolean> {
  return (await currentChainId(provider)) === ARC_CHAIN_ID_HEX;
}

async function switchToArc(provider: Eip1193Provider): Promise<void> {
  await provider.request({
    method: "wallet_switchEthereumChain",
    params: [{ chainId: ARC_CHAIN_ID_HEX }],
  });
}

/**
 * Put the connected wallet on Arc Testnet.
 *
 * If the wallet already has the network, it is asked to switch. If the wallet
 * does not know the network, it is asked to add it, then switched once more in
 * case the wallet only added it without activating it.
 */
export async function ensureArcChain(
  provider: Eip1193Provider,
  onProgress?: (step: ArcNetworkProgress) => void,
): Promise<void> {
  onProgress?.("checking");
  if (await isArcChain(provider)) {
    onProgress?.("ready");
    return;
  }

  onProgress?.("switching");
  try {
    await switchToArc(provider);
  } catch (error) {
    if (!isUnknownChainError(error)) throw networkFailure(error, "switch");

    onProgress?.("adding");
    try {
      await provider.request({
        method: "wallet_addEthereumChain",
        params: [ARC_CHAIN_PARAMS],
      });
    } catch (addError) {
      throw networkFailure(addError, "add");
    }

    if (!(await isArcChain(provider))) {
      onProgress?.("confirming");
      try {
        await switchToArc(provider);
      } catch (switchError) {
        throw networkFailure(switchError, "switch");
      }
    }
  }

  if (!(await isArcChain(provider))) {
    throw new ArcNetworkError(
      "ARC_WRONG_NETWORK",
      "Your wallet is still on another network. Switch to Arc Testnet, chain 5042002, and try again.",
    );
  }
  onProgress?.("ready");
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
