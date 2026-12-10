import { createHash } from "node:crypto";
import dns from "node:dns/promises";
import { serverEnv } from "./env";
import { ARC_EXPLORER } from "./arc";
import { DEFAULT_CATEGORY, type DraftInput, type EvidenceCategory, type JsonValue } from "./types";

export class CollectorError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = "CollectorError";
    this.code = code;
  }
}

export type LiveTarget =
  | { type: "arc-tx"; value: string }
  | { type: "arc-address"; value: string }
  | { type: "url"; value: string };

export type CapturedSource = {
  type: LiveTarget["type"];
  label: string;
  observedAt: string;
  url: string;
};

export type CollectorInput = {
  displayName?: string;
  title: string;
  claim: string;
  thesisBody: string;
  unlockPrice6: string;
  horizon?: string;
  confidenceBps?: number;
  category?: EvidenceCategory;
  targets: LiveTarget[];
};

const TX_RE = /^0x[0-9a-fA-F]{64}$/;
const ADDRESS_RE = /^0x[0-9a-fA-F]{40}$/;

async function rpc<T>(method: string, params: unknown[]): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await fetch(serverEnv.arcRpcUrl, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
        signal: AbortSignal.timeout(15_000),
      });
      if (!response.ok) throw new CollectorError("ARC_HTTP_ERROR", `Arc RPC returned HTTP ${response.status}`);
      const payload = (await response.json()) as { result?: T; error?: { code: number; message: string } };
      if (payload.error) {
        throw new CollectorError("ARC_RPC_ERROR", `Arc RPC ${method}: ${payload.error.message}`);
      }
      return payload.result as T;
    } catch (error) {
      lastError = error;
      if (error instanceof CollectorError && error.code === "ARC_RPC_ERROR") break;
      await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)));
    }
  }
  throw new CollectorError(
    "ARC_UNREACHABLE",
    `Arc RPC ${method} failed: ${lastError instanceof Error ? lastError.message : String(lastError)}`,
  );
}

function hexNumber(value: string | null | undefined): number | null {
  if (!value) return null;
  const parsed = Number(BigInt(value));
  return Number.isSafeInteger(parsed) ? parsed : null;
}

function isoFromSeconds(seconds: number): string {
  return new Date(seconds * 1000).toISOString();
}

function short(value: string, max = 180): string {
  return value.length > max ? `${value.slice(0, max)}…` : value;
}

async function captureTx(hash: string): Promise<{ evidence: DraftInput["evidence"][number]; source: CapturedSource }> {
  const tx = await rpc<{
    hash: string;
    from: string;
    to: string | null;
    value: string;
    nonce: string;
    gas: string;
    gasPrice?: string;
    maxFeePerGas?: string;
    maxPriorityFeePerGas?: string;
    blockNumber: string | null;
    input: string;
  } | null>("eth_getTransactionByHash", [hash]);
  if (!tx) throw new CollectorError("TARGET_NOT_FOUND", `Arc transaction ${hash} was not found`);

  const receipt = await rpc<{
    status: string;
    blockNumber: string;
    gasUsed: string;
    cumulativeGasUsed: string;
    effectiveGasPrice?: string;
    contractAddress: string | null;
    logs: Array<{ address: string; topics: string[]; data: string; logIndex: string }>;
  } | null>("eth_getTransactionReceipt", [hash]);
  if (!receipt) {
    throw new CollectorError(
      "TARGET_PENDING",
      `Arc transaction ${hash} exists but has no receipt yet; wait for it to be mined and retry`,
    );
  }

  const blockNumber = hexNumber(receipt.blockNumber);
  const block = blockNumber
    ? await rpc<{ timestamp: string; number: string } | null>("eth_getBlockByNumber", [
        `0x${blockNumber.toString(16)}`,
        false,
      ])
    : null;
  const chainId = await rpc<string>("eth_chainId", []);
  const latestBlock = await rpc<string>("eth_blockNumber", []);
  const publishedAt = block ? isoFromSeconds(hexNumber(block.timestamp) ?? 0) : new Date().toISOString();

  const logs = receipt.logs.slice(0, 20).map((log) => ({
    address: log.address,
    topics: log.topics,
    data: short(log.data, 400),
  }));

  const effectiveGasPriceWei = receipt.effectiveGasPrice ? BigInt(receipt.effectiveGasPrice) : null;
  const gasPriceGwei = effectiveGasPriceWei !== null ? Number(effectiveGasPriceWei) / 1e9 : null;

  const payload: JsonValue = {
    chainId: Number(BigInt(chainId)),
    rpc: serverEnv.arcRpcUrl,
    capturedAt: new Date().toISOString(),
    latestBlock: hexNumber(latestBlock),
    transaction: {
      hash: tx.hash,
      from: tx.from,
      to: tx.to,
      valueWei: tx.value,
      nonce: hexNumber(tx.nonce),
      gas: tx.gas,
      gasPriceWei: tx.gasPrice ?? null,
      maxFeePerGasWei: tx.maxFeePerGas ?? null,
      maxPriorityFeePerGasWei: tx.maxPriorityFeePerGas ?? null,
      inputBytes: Math.max(0, (tx.input.length - 2) / 2),
    },
    receipt: {
      status: hexNumber(receipt.status),
      blockNumber,
      blockTimestamp: publishedAt,
      gasUsed: receipt.gasUsed,
      cumulativeGasUsed: receipt.cumulativeGasUsed,
      effectiveGasPriceWei: effectiveGasPriceWei?.toString() ?? null,
      contractAddress: receipt.contractAddress,
      logCount: receipt.logs.length,
      logs,
    },
  };

  const success = hexNumber(receipt.status) === 1;
  return {
    source: {
      type: "arc-tx",
      label: `Arc tx ${short(hash, 18)}`,
      observedAt: publishedAt,
      url: `${ARC_EXPLORER}/tx/${hash}`,
    },
    evidence: {
      kind: "onchain-receipt",
      source: `Arc Testnet transaction ${hash}`,
      url: `${ARC_EXPLORER}/tx/${hash}`,
      observedAt: publishedAt,
      finding: `Arc transaction ${short(hash, 18)} was mined in block ${
        blockNumber ?? "unknown"
      } with status ${success ? "success" : "failure"}, ${receipt.logs.length} log(s), and an effective gas price of ${
        gasPriceGwei === null ? "unknown" : `${gasPriceGwei} Gwei`
      }. Captured live at block ${hexNumber(latestBlock) ?? "unknown"}.`,
      payload,
    },
  };
}

async function captureAddress(address: string): Promise<{
  evidence: DraftInput["evidence"][number];
  source: CapturedSource;
}> {
  const [balance, nonce, code, chainId, latestBlock] = await Promise.all([
    rpc<string>("eth_getBalance", [address, "latest"]),
    rpc<string>("eth_getTransactionCount", [address, "latest"]),
    rpc<string>("eth_getCode", [address, "latest"]),
    rpc<string>("eth_chainId", []),
    rpc<string>("eth_blockNumber", []),
  ]);

  const balanceWei = BigInt(balance);
  const whole = balanceWei / 10n ** 18n;
  const frac = (balanceWei % 10n ** 18n).toString().padStart(18, "0").replace(/0+$/, "");
  const balanceUsdc = frac.length > 0 ? `${whole}.${frac}` : `${whole}`;
  const isContract = code !== "0x" && code.length > 2;
  const capturedAt = new Date().toISOString();

  const payload: JsonValue = {
    chainId: Number(BigInt(chainId)),
    rpc: serverEnv.arcRpcUrl,
    capturedAt,
    latestBlock: hexNumber(latestBlock),
    address,
    balanceWei: balance,
    balanceUsdc,
    transactionCount: hexNumber(nonce),
    isContract,
    codeBytes: Math.max(0, (code.length - 2) / 2),
    codePrefix: short(code, 138),
  };

  return {
    source: {
      type: "arc-address",
      label: `Arc address ${short(address, 12)}`,
      observedAt: capturedAt,
      url: `${ARC_EXPLORER}/address/${address}`,
    },
    evidence: {
      kind: "onchain-receipt",
      source: `Arc Testnet address ${address}`,
      url: `${ARC_EXPLORER}/address/${address}`,
      observedAt: capturedAt,
      finding: `Arc address ${short(address, 12)} holds ${balanceUsdc} USDC (native 18-decimal balance), has sent ${
        hexNumber(nonce) ?? "unknown"
      } transaction(s), and is ${isContract ? `a contract (${(code.length - 2) / 2} bytes of code)` : "an externally owned account"}. Captured live at block ${
        hexNumber(latestBlock) ?? "unknown"
      }.`,
      payload,
    },
  };
}

function isPrivateAddress(address: string): boolean {
  if (address.includes(":")) {
    const value = address.toLowerCase();
    if (value === "::1" || value === "::") return true;
    if (value.startsWith("fc") || value.startsWith("fd")) return true;
    if (value.startsWith("fe8") || value.startsWith("fe9") || value.startsWith("fea") || value.startsWith("feb")) {
      return true;
    }
    if (value.startsWith("ff")) return true;
    if (value.startsWith("::ffff:")) return isPrivateAddress(value.slice(7));
    return false;
  }
  const parts = address.split(".").map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return true;
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 192 && b === 0) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a >= 224) return true;
  return false;
}

async function assertPublicUrl(url: URL): Promise<void> {
  const host = url.hostname.toLowerCase();
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) {
    throw new CollectorError("URL_BLOCKED", "URL target resolves to a private host");
  }
  let addresses: Array<{ address: string }>;
  try {
    addresses = await dns.lookup(host, { all: true, verbatim: true });
  } catch {
    throw new CollectorError("URL_UNRESOLVED", `URL host ${host} did not resolve`);
  }
  if (addresses.length === 0) throw new CollectorError("URL_UNRESOLVED", `URL host ${host} did not resolve`);
  if (addresses.some((entry) => isPrivateAddress(entry.address))) {
    throw new CollectorError("URL_BLOCKED", "URL target resolves to a private or reserved address");
  }
}

async function readCapped(response: Response, limit: number): Promise<Uint8Array> {
  if (!response.body) return new Uint8Array();
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (total < limit) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    const remaining = limit - total;
    const chunk = value.length > remaining ? value.slice(0, remaining) : value;
    chunks.push(chunk);
    total += chunk.length;
    if (total >= limit) {
      await reader.cancel().catch(() => undefined);
      break;
    }
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  return bytes;
}

function decodeEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&#x27;/gi, "'");
}

function extractTitle(html: string): string | null {
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (!match) return null;
  const title = decodeEntities(match[1].replace(/\s+/g, " ").trim());
  return title.length > 0 ? short(title, 300) : null;
}

function extractExcerpt(html: string): string {
  const withoutScripts = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ");
  const text = decodeEntities(withoutScripts.replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
  return short(text, 700);
}

async function captureUrl(raw: string): Promise<{ evidence: DraftInput["evidence"][number]; source: CapturedSource }> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new CollectorError("URL_INVALID", `URL target ${raw} is not a valid URL`);
  }
  if (url.protocol !== "https:") throw new CollectorError("URL_INVALID", "URL targets must use https://");
  await assertPublicUrl(url);

  const startedAt = new Date().toISOString();
  let response: Response;
  try {
    response = await fetch(url, {
      redirect: "follow",
      headers: { "user-agent": "EvidenceVaultCollector/1.0 (+https://github.com/unifyWeb3/evidence-vault)" },
      signal: AbortSignal.timeout(15_000),
    });
  } catch (error) {
    throw new CollectorError(
      "URL_UNREACHABLE",
      `URL target failed: ${error instanceof Error ? error.message : String(error)}`,
    );
  }

  const bytes = await readCapped(response, 512 * 1024);
  const capturedAt = new Date().toISOString();
  const contentType = response.headers.get("content-type") ?? "unknown";
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const text = bytes.length <= 200 * 1024 ? new TextDecoder("utf-8", { fatal: false }).decode(bytes) : "";
  const isHtml = /html/i.test(contentType) || /^\s*<!doctype html/i.test(text);
  const isJson = /json/i.test(contentType);
  const title = isHtml ? extractTitle(text) : null;
  const excerpt = isHtml ? extractExcerpt(text) : short(text.replace(/\s+/g, " ").trim(), 700);

  const payload: JsonValue = {
    requestedUrl: raw,
    finalUrl: response.url,
    status: response.status,
    ok: response.ok,
    contentType,
    contentLength: response.headers.get("content-length"),
    etag: response.headers.get("etag"),
    lastModified: response.headers.get("last-modified"),
    bytes: bytes.length,
    truncated: bytes.length >= 512 * 1024,
    sha256,
    capturedAt,
    ...(title ? { title } : {}),
    ...(excerpt ? { excerpt } : {}),
    ...(isJson && bytes.length <= 16 * 1024 ? { body: text } : {}),
  };

  return {
    source: {
      type: "url",
      label: `${url.host} HTTP ${response.status}`,
      observedAt: capturedAt,
      url: response.url,
    },
    evidence: {
      kind: "url",
      source: `HTTPS source ${url.host}`,
      url: response.url,
      observedAt: capturedAt,
      finding: `${url.href} returned HTTP ${response.status} (${contentType}, ${bytes.length.toLocaleString(
        "en-US",
      )} bytes) at ${capturedAt}${title ? `, titled “${title}”` : ""}. SHA-256 of the captured bytes: ${sha256}.`,
      payload,
    },
  };
}

export async function collectLiveEvidence(
  input: CollectorInput,
): Promise<{ draft: DraftInput; sources: CapturedSource[] }> {
  if (!Array.isArray(input.targets) || input.targets.length === 0) {
    throw new CollectorError("TARGET_REQUIRED", "At least one live target is required");
  }
  if (input.targets.length > 6) {
    throw new CollectorError("TOO_MANY_TARGETS", "At most six live targets are supported");
  }

  const captured: Array<{ evidence: DraftInput["evidence"][number]; source: CapturedSource }> = [];
  for (const target of input.targets) {
    const value = target.value.trim();
    if (target.type === "arc-tx") {
      if (!TX_RE.test(value)) throw new CollectorError("TARGET_INVALID", "Arc transaction hash must be 32 bytes");
      captured.push(await captureTx(value));
    } else if (target.type === "arc-address") {
      if (!ADDRESS_RE.test(value)) throw new CollectorError("TARGET_INVALID", "Arc address must be 20 bytes");
      captured.push(await captureAddress(value));
    } else if (target.type === "url") {
      captured.push(await captureUrl(value));
    } else {
      throw new CollectorError("TARGET_INVALID", "Unknown target type");
    }
  }

  const horizon = input.horizon ?? new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString();
  const draft: DraftInput = {
    displayName: input.displayName?.trim() || "Evidence Vault live collector",
    title: input.title,
    claim: input.claim,
    horizon,
    confidenceBps: input.confidenceBps ?? 7000,
    thesisBody: input.thesisBody,
    unlockPrice6: input.unlockPrice6,
    category: input.category ?? DEFAULT_CATEGORY,
    evidence: captured.map((entry) => entry.evidence),
    methodology: [
      `Live targets were fetched server-side at capture time and encoded once with canon-json-1.`,
      `Arc targets were read directly from ${serverEnv.arcRpcUrl} with eth_getTransactionByHash, eth_getTransactionReceipt, eth_getBlockByNumber, eth_getBalance, eth_getTransactionCount and eth_getCode.`,
      `The packet records the Arc chain id, the block number observed at capture, and the block timestamp for each on-chain target.`,
      `HTTPS targets record the final URL, HTTP status, content type, byte length, capture timestamp and SHA-256 of the bytes read (first 512 KiB).`,
    ],
    limitations: [
      "A live capture reflects only the state at the recorded block or timestamp; later chain or web state may differ.",
      "The URL body is not stored in full; its SHA-256 and an excerpt are recorded, so the exact page bytes cannot be re-read from the packet alone.",
      "Testnet data is not production evidence and Walrus storage expires after the committed epoch count.",
    ],
  };

  return { draft, sources: captured.map((entry) => entry.source) };
}
