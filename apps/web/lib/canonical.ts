import { keccak256 } from "./hash";
import { DEFAULT_CATEGORY, type DraftInput, type EvidencePacket } from "./types";

/**
 * canon-json-1: deterministic JSON used as the single hashed preimage.
 *
 * - UTF-8, no BOM, no trailing newline.
 * - Object keys sorted ascending by UTF-16 code unit at every depth.
 * - No insignificant whitespace.
 * - Strings NFC-normalized.
 * - Only null, booleans, safe integers, strings, arrays, and plain objects.
 */
export function canonicalStringify(value: unknown): string {
  return writeValue(value, []);
}

function writeValue(value: unknown, path: string[]): string {
  if (value === null) return "null";
  if (value === true) return "true";
  if (value === false) return "false";

  if (typeof value === "string") {
    return JSON.stringify(value.normalize("NFC"));
  }

  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new TypeError(`Non-finite number at ${label(path)}`);
    if (!Number.isSafeInteger(value)) throw new TypeError(`Non-integer or unsafe number at ${label(path)}`);
    return String(value);
  }

  if (Array.isArray(value)) {
    return `[${value.map((item, index) => writeValue(item, [...path, String(index)])).join(",")}]`;
  }

  if (typeof value === "object") {
    const proto = Object.getPrototypeOf(value);
    if (proto !== Object.prototype && proto !== null) {
      throw new TypeError(`Non-plain object at ${label(path)}`);
    }
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record).sort();
    const parts: string[] = [];
    for (const key of keys) {
      const entry = record[key];
      if (entry === undefined) throw new TypeError(`Undefined value at ${label([...path, key])}`);
      parts.push(`${JSON.stringify(key.normalize("NFC"))}:${writeValue(entry, [...path, key])}`);
    }
    return `{${parts.join(",")}}`;
  }

  throw new TypeError(`Unsupported value of type ${typeof value} at ${label(path)}`);
}

function label(path: string[]): string {
  return path.length ? path.join(".") : "$";
}

export function serializeEvidence(packet: EvidencePacket): {
  bytes: Uint8Array;
  hash: `0x${string}`;
  canonical: string;
} {
  const canonical = canonicalStringify(packet);
  const bytes = new TextEncoder().encode(canonical);
  return { bytes, hash: keccak256(bytes), canonical };
}

export function buildEvidencePacket(args: {
  draftId: string;
  createdAt: string;
  authorAddress: `0x${string}`;
  input: DraftInput;
}): EvidencePacket {
  const { draftId, createdAt, authorAddress, input } = args;

  return {
    schema: "evidence-vault/v1",
    draftId,
    createdAt,
    author: {
      address: authorAddress,
      displayName: input.displayName,
    },
    thesis: {
      title: input.title,
      claim: input.claim,
      horizon: input.horizon,
      confidenceBps: input.confidenceBps,
      category: input.category ?? DEFAULT_CATEGORY,
    },
    evidence: input.evidence.map((item, index) => {
      const base = {
        id: `ev-${index + 1}`,
        kind: item.kind,
        source: item.source,
        observedAt: item.observedAt,
        finding: item.finding,
      };
      return {
        ...base,
        ...(item.url ? { url: item.url } : {}),
        ...(item.payload !== undefined ? { payload: item.payload } : {}),
      };
    }),
    methodology: input.methodology,
    limitations: input.limitations,
  };
}
