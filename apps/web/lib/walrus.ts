import { serverEnv } from "./env";
import https from "node:https";

const BLOB_ID_RE = /^[A-Za-z0-9_-]{43}$/;

export type BlobFetchResult = {
  url: string;
  httpStatus: number | null;
  bytes: Uint8Array | null;
  fetchedAt: string;
  error: string | null;
};

export function isValidBlobId(blobId: string): boolean {
  return BLOB_ID_RE.test(blobId);
}

export function blobUrl(blobId: string): string {
  if (!isValidBlobId(blobId)) throw new Error("Invalid Walrus blob ID");
  return `${serverEnv.walrusAggregator}/v1/blobs/${blobId}`;
}

type HttpsResult = { status: number; bytes: Uint8Array; finalUrl: string };

/**
 * Fetch over IPv4 explicitly. Node's global fetch occasionally picks an IPv6
 * address that this host cannot route (ENETUNREACH) and the whole lookup fails
 * even though the aggregator is reachable over IPv4.
 */
function httpsGetBytes(url: string, timeoutMs: number, redirects = 0): Promise<HttpsResult> {
  return new Promise((resolve, reject) => {
    const request = https.get(
      url,
      {
        family: 4,
        timeout: timeoutMs,
        headers: {
          accept: "application/octet-stream, application/json",
          "user-agent": "evidence-vault/1.0",
        },
      },
      (response) => {
        const status = response.statusCode ?? 0;
        if ([301, 302, 303, 307, 308].includes(status) && response.headers.location && redirects < 3) {
          response.resume();
          const next = new URL(response.headers.location, url).toString();
          resolve(httpsGetBytes(next, timeoutMs, redirects + 1));
          return;
        }
        if (status < 200 || status >= 300) {
          response.resume();
          reject(Object.assign(new Error(`Aggregator returned HTTP ${status}`), { httpStatus: status }));
          return;
        }
        const chunks: Buffer[] = [];
        let size = 0;
        response.on("data", (chunk: Buffer) => {
          size += chunk.length;
          if (size > 50 * 1024 * 1024) {
            request.destroy(new Error("Blob exceeds 50 MB limit"));
            return;
          }
          chunks.push(chunk);
        });
        response.on("end", () => {
          resolve({ status, bytes: new Uint8Array(Buffer.concat(chunks)), finalUrl: url });
        });
        response.on("error", reject);
      },
    );
    request.on("timeout", () => request.destroy(new Error(`Walrus fetch timed out after ${timeoutMs}ms`)));
    request.on("error", reject);
  });
}

export async function fetchBlob(blobId: string, timeoutMs = 15_000): Promise<BlobFetchResult> {
  const url = blobUrl(blobId);
  const fetchedAt = new Date().toISOString();
  try {
    const response = await httpsGetBytes(url, timeoutMs);
    return { url, httpStatus: response.status, bytes: response.bytes, fetchedAt, error: null };
  } catch (error) {
    const httpStatus = (error as { httpStatus?: number }).httpStatus ?? null;
    return {
      url,
      httpStatus,
      bytes: null,
      fetchedAt,
      error: error instanceof Error ? error.message : "Unknown fetch error",
    };
  }
}

export async function fetchBlobWithRetry(
  blobId: string,
  options: { attempts?: number; timeoutMs?: number; onAttempt?: (attempt: number, result: BlobFetchResult) => void } = {},
): Promise<BlobFetchResult> {
  const attempts = options.attempts ?? 5;
  const delays = [1_000, 2_000, 4_000, 8_000, 8_000];
  let last: BlobFetchResult = {
    url: blobUrl(blobId),
    httpStatus: null,
    bytes: null,
    fetchedAt: new Date().toISOString(),
    error: "No attempt made",
  };
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    last = await fetchBlob(blobId, options.timeoutMs ?? 15_000);
    options.onAttempt?.(attempt, last);
    if (last.bytes) return last;
    if (attempt < attempts) {
      await new Promise((resolve) => setTimeout(resolve, delays[Math.min(attempt - 1, delays.length - 1)]));
    }
  }
  return last;
}
