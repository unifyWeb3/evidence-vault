// Fund the demo buyer on Arc Testnet.
// Sends native USDC (gas) and ERC-20 USDC (6dp) and prints all balances.
import { createPublicClient, createWalletClient, defineChain, http } from "viem";
import { privateKeyToAccount } from "viem/accounts";

const chain = defineChain({
  id: 5042002,
  name: "Arc Testnet",
  nativeCurrency: { name: "USD Coin", symbol: "USDC", decimals: 18 },
  rpcUrls: { default: { http: ["https://rpc.testnet.arc.io"] } },
});

const DEPLOYER_KEY = process.env.ARC_PRIVATE_KEY;
if (!DEPLOYER_KEY) {
  console.error("ARC_PRIVATE_KEY is required. Try: node --env-file=.env.local scripts/fund-buyer.mjs");
  process.exit(1);
}
const BUYER = "0x246C408BAe6103151981d1a329D4Aa39dE7CDb6e";
const USDC = "0x3600000000000000000000000000000000000000";
const GAS_PRICE = 20_000_000_000n;

const erc20Abi = [
  { type: "function", name: "balanceOf", stateMutability: "view", inputs: [{ name: "a", type: "address" }], outputs: [{ type: "uint256" }] },
  { type: "function", name: "transfer", stateMutability: "nonpayable", inputs: [{ name: "to", type: "address" }, { name: "amount", type: "uint256" }], outputs: [{ type: "bool" }] },
];

const pub = createPublicClient({ chain, transport: http("https://rpc.testnet.arc.io", { timeout: 30000 }) });
const account = privateKeyToAccount(DEPLOYER_KEY);
const DEPLOYER = account.address;
const wallet = createWalletClient({ account, chain, transport: http("https://rpc.testnet.arc.io", { timeout: 30000 }) });

const erc20Amount = 5_000_000n; // 5 USDC (6dp)
const nativeAmount = 2_000_000_000_000_000n; // 0.002 native USDC for gas

async function retry(fn, label, attempts = 6) {
  let lastError;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      console.error(`${label} attempt ${attempt} failed: ${error.shortMessage ?? error.message}`);
      await new Promise((resolve) => setTimeout(resolve, 2000 * attempt));
    }
  }
  throw lastError;
}

async function balances(label) {
  const rows = [];
  for (const address of [DEPLOYER, BUYER]) {
    const erc = await retry(
      () => pub.readContract({ address: USDC, abi: erc20Abi, functionName: "balanceOf", args: [address] }),
      `balanceOf ${address}`,
    );
    const nat = await retry(() => pub.getBalance({ address }), `getBalance ${address}`);
    rows.push({ address, erc20: erc.toString(), native: nat.toString() });
  }
  console.log(label, JSON.stringify(rows, null, 2));
}

await balances("before");

const ercHash = await retry(
  () =>
    wallet.writeContract({
      account, chain, address: USDC, abi: erc20Abi, functionName: "transfer", args: [BUYER, erc20Amount], gasPrice: GAS_PRICE,
    }),
  "erc20 transfer write",
);
const ercReceipt = await retry(
  () => pub.waitForTransactionReceipt({ hash: ercHash, timeout: 120000 }),
  "erc20 transfer receipt",
);
console.log("erc20 transfer", ercHash, ercReceipt.status, "block", ercReceipt.blockNumber.toString());

const nativeHash = await retry(
  () => wallet.sendTransaction({ account, chain, to: BUYER, value: nativeAmount, gasPrice: GAS_PRICE }),
  "native transfer write",
);
const nativeReceipt = await retry(
  () => pub.waitForTransactionReceipt({ hash: nativeHash, timeout: 120000 }),
  "native transfer receipt",
);
console.log("native transfer", nativeHash, nativeReceipt.status, "block", nativeReceipt.blockNumber.toString());

await balances("after");
