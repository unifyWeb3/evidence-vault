import { SuiGrpcClient } from "@mysten/sui/grpc";

export const SUI_GRPC_URL = process.env.SUI_GRPC_URL ?? "https://fullnode.testnet.sui.io:443";
export const SUI_EXPLORER = "https://suiscan.xyz/testnet";

let client: SuiGrpcClient | null = null;

function suiClient(): SuiGrpcClient {
  if (!client) {
    client = new SuiGrpcClient({ network: "testnet", baseUrl: SUI_GRPC_URL });
  }
  return client;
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
