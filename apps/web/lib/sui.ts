import { SuiGrpcClient } from "@mysten/sui/grpc";

export const SUI_GRPC_URL = process.env.SUI_GRPC_URL ?? "https://fullnode.testnet.sui.io:443";
export const SUI_EXPLORER = "https://suiscan.xyz/testnet";
export const WALRUS_SYSTEM_OBJECT =
  process.env.WALRUS_SYSTEM_OBJECT ??
  "0x6c2547cbbc38025cf3adac45f63cb0a8d12ecf777cdc75a4971612bf97fdf6af";

let client: SuiGrpcClient | null = null;

function suiClient(): SuiGrpcClient {
  if (!client) {
    client = new SuiGrpcClient({ network: "testnet", baseUrl: SUI_GRPC_URL });
  }
  return client;
}

const WALRUS_EPOCH_CACHE_MS = 60_000;
let walrusEpochCache: { at: number; epoch: number } | null = null;

/**
 * Walrus counts storage in its own epoch sequence, which advances with Sui but
 * does not share Sui's genesis. The system object's inner state carries the
 * current Walrus epoch used to price and expire blobs.
 */
export async function getWalrusEpoch(timeoutMs = 4_000): Promise<number | null> {
  if (walrusEpochCache && Date.now() - walrusEpochCache.at < WALRUS_EPOCH_CACHE_MS) {
    return walrusEpochCache.epoch;
  }

  const work = (async (): Promise<number | null> => {
    const fields = await suiClient().listDynamicFields({
      parentId: WALRUS_SYSTEM_OBJECT,
      limit: 50,
    });
    const inner = fields.dynamicFields.find((field) =>
      field.valueType.endsWith("::system_state_inner::SystemStateInnerV1"),
    );
    if (!inner) return null;
    const response = await suiClient().getObject({
      objectId: inner.fieldId,
      include: { json: true },
    });
    const json = response.object?.json as Record<string, unknown> | undefined;
    const value =
      json?.value && typeof json.value === "object"
        ? (json.value as Record<string, unknown>)
        : {};
    const committee =
      value.committee && typeof value.committee === "object"
        ? (value.committee as Record<string, unknown>)
        : {};
    const epoch = Number(committee.epoch);
    return Number.isFinite(epoch) ? epoch : null;
  })().catch(() => null);

  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), timeoutMs);
  });
  try {
    const epoch = await Promise.race([work, timeout]);
    if (epoch !== null) walrusEpochCache = { at: Date.now(), epoch };
    return epoch;
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export type BlobMetadata = {
  objectId: string;
  blobId: string;
  registeredEpoch: number | null;
  startEpoch: number | null;
  endEpoch: number | null;
  size: number | null;
};

export function isValidSuiObjectId(value: string): boolean {
  return /^0x[0-9a-fA-F]{64}$/.test(value);
}

function decimalToBlobId(value: unknown): string {
  const decimal = BigInt(String(value));
  const hex = decimal.toString(16).padStart(64, "0");
  return Buffer.from(hex, "hex").toString("base64url");
}

export async function getBlobMetadata(objectId: string, timeoutMs = 5_000): Promise<BlobMetadata | null> {
  if (!isValidSuiObjectId(objectId)) return null;
  const work = (async (): Promise<BlobMetadata | null> => {
    const response = await suiClient().getObject({
      objectId,
      include: { json: true, type: true },
    });
    const json = response.object?.json as Record<string, unknown> | undefined;
    if (!json || json.blob_id === undefined) return null;
    const storage =
      json.storage && typeof json.storage === "object"
        ? (json.storage as Record<string, unknown>)
        : {};
    return {
      objectId,
      blobId: decimalToBlobId(json.blob_id),
      registeredEpoch: json.registered_epoch === undefined ? null : Number(json.registered_epoch),
      startEpoch: storage.start_epoch === undefined ? null : Number(storage.start_epoch),
      endEpoch: storage.end_epoch === undefined ? null : Number(storage.end_epoch),
      size: json.size === undefined ? null : Number(json.size),
    };
  })();

  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), timeoutMs);
  });
  try {
    return await Promise.race([work, timeout]);
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}
