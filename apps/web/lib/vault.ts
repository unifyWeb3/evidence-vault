import { getBlockNumber, getItem, getItemCount, type ChainItem } from "./arc";

/**
 * A snapshot of the vault's public on-chain state.
 *
 * The landing counters and the creator track record are read from the contract
 * rather than from the local database, so a cold start or a stale snapshot can
 * never inflate or hide a number. `eth_getLogs` is not used: Arc caps log
 * queries at 10,000 blocks, so the vault state is read item by item.
 */
export type VaultState = {
  reachable: boolean;
  itemCount: number;
  blockNumber: number | null;
  items: Map<number, ChainItem>;
  /** Total USDC (6 decimals) paid into unlocks across every vault item. */
  usdcUnlocked6: bigint;
  unlockCount: number;
  error: string | null;
};

const CACHE_TTL_MS = 30_000;
const cache = new Map<string, { at: number; value: VaultState }>();

function emptyState(error: string | null): VaultState {
  return {
    reachable: false,
    itemCount: 0,
    blockNumber: null,
    items: new Map(),
    usdcUnlocked6: 0n,
    unlockCount: 0,
    error,
  };
}

export async function readVaultState(): Promise<VaultState> {
  const cached = cache.get("vault");
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) return cached.value;

  let value: VaultState;
  try {
    // `itemCount` is the reachability probe: one successful read means the
    // chain answered. The block number is best-effort, because a single flaky
    // RPC call must not degrade the whole page.
    const count = await getItemCount();
    const items = new Map<number, ChainItem>();
    let usdcUnlocked6 = 0n;
    let unlockCount = 0;
    const ids = Array.from({ length: count }, (_, index) => index + 1);
    for (let i = 0; i < ids.length; i += 10) {
      const batch = await Promise.all(
        ids.slice(i, i + 10).map(async (id) => {
          try {
            return { id, item: await getItem(id) };
          } catch {
            return { id, item: null };
          }
        }),
      );
      for (const entry of batch) {
        if (!entry.item) continue;
        items.set(entry.id, entry.item);
        usdcUnlocked6 += entry.item.unlockPrice6 * BigInt(entry.item.unlockCount);
        unlockCount += entry.item.unlockCount;
      }
    }
    let blockNumber: number | null = null;
    try {
      blockNumber = await getBlockNumber();
    } catch {
      // The chain already answered; the block height is informational.
    }
    value = {
      reachable: true,
      itemCount: count,
      blockNumber,
      items,
      usdcUnlocked6,
      unlockCount,
      error: null,
    };
  } catch (error) {
    value = emptyState(error instanceof Error ? error.message : "Arc RPC unreachable");
  }

  cache.set("vault", { at: Date.now(), value });
  return value;
}
