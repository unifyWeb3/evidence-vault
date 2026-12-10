import {
  DEFAULT_CATEGORY,
  EVIDENCE_CATEGORIES,
  type DraftInput,
  type EvidenceCategory,
  type EvidenceKind,
  type JsonValue,
} from "./types";

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ValidationError";
  }
}

const KINDS: EvidenceKind[] = ["onchain-receipt", "document", "dataset", "url"];

function stringField(
  value: unknown,
  name: string,
  min: number,
  max: number,
  options: { multiline?: boolean } = {},
): string {
  if (typeof value !== "string") throw new ValidationError(`${name} must be a string`);
  const trimmed = value.trim();
  if (trimmed.length < min) throw new ValidationError(`${name} is required`);
  if (trimmed.length > max) throw new ValidationError(`${name} must be at most ${max} characters`);
  const control = options.multiline ? /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/ : /[\u0000-\u001F\u007F]/;
  if (control.test(trimmed)) throw new ValidationError(`${name} contains control characters`);
  return trimmed;
}

function optionalString(value: unknown, name: string, max: number): string | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  return stringField(value, name, 1, max);
}

function isoDate(value: unknown, name: string): string {
  const text = stringField(value, name, 4, 40);
  const parsed = new Date(text);
  if (Number.isNaN(parsed.getTime())) throw new ValidationError(`${name} must be an ISO date`);
  return parsed.toISOString();
}

function stringList(value: unknown, name: string): string[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) throw new ValidationError(`${name} must be an array`);
  if (value.length > 50) throw new ValidationError(`${name} supports at most 50 entries`);
  return value.map((item, index) => stringField(item, `${name}[${index}]`, 1, 500, { multiline: true }));
}

function jsonPayload(value: unknown, name: string): JsonValue | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  let parsed: unknown = value;
  if (typeof value === "string") {
    try {
      parsed = JSON.parse(value);
    } catch {
      throw new ValidationError(`${name} must be valid JSON`);
    }
  }
  const encoded = JSON.stringify(parsed);
  if (encoded.length > 32 * 1024) throw new ValidationError(`${name} exceeds 32 KB`);
  return parsed as JsonValue;
}

export function parseDraftInput(body: unknown): DraftInput {
  if (!body || typeof body !== "object") throw new ValidationError("Body must be an object");
  const input = body as Record<string, unknown>;

  const title = stringField(input.title, "title", 1, 120);
  if (Buffer.byteLength(title, "utf8") > 120) {
    throw new ValidationError("title must be at most 120 UTF-8 bytes");
  }
  const displayName = stringField(input.displayName ?? "Evidence Vault research desk", "displayName", 1, 80);
  const claim = stringField(input.claim, "claim", 1, 2000, { multiline: true });
  const horizon = isoDate(input.horizon, "horizon");
  const confidenceBps = Number(input.confidenceBps ?? 0);
  if (!Number.isInteger(confidenceBps) || confidenceBps < 0 || confidenceBps > 10000) {
    throw new ValidationError("confidenceBps must be an integer between 0 and 10000");
  }
  const thesisBody = stringField(input.thesisBody, "thesisBody", 1, 20000, { multiline: true });

  const category: EvidenceCategory =
    input.category === undefined || input.category === null || input.category === ""
      ? DEFAULT_CATEGORY
      : (EVIDENCE_CATEGORIES as readonly string[]).includes(String(input.category))
        ? (String(input.category) as EvidenceCategory)
        : (() => {
            throw new ValidationError(
              `category must be one of: ${EVIDENCE_CATEGORIES.join(", ")}`,
            );
          })();

  const priceText = String(input.unlockPrice6 ?? "");
  if (!/^[0-9]+$/.test(priceText)) throw new ValidationError("unlockPrice6 must be an integer string");
  const price = BigInt(priceText);
  if (price < 1n || price > 1_000_000_000n) {
    throw new ValidationError("unlockPrice6 must be between 1 and 1,000,000,000 (0.000001 to 1,000 USDC)");
  }

  if (!Array.isArray(input.evidence) || input.evidence.length === 0) {
    throw new ValidationError("At least one evidence item is required");
  }
  if (input.evidence.length > 20) throw new ValidationError("At most 20 evidence items are allowed");

  const evidence = input.evidence.map((raw, index) => {
    if (!raw || typeof raw !== "object") throw new ValidationError(`evidence[${index}] must be an object`);
    const item = raw as Record<string, unknown>;
    const kind = item.kind as EvidenceKind;
    if (!KINDS.includes(kind)) throw new ValidationError(`evidence[${index}].kind is invalid`);
    const url = optionalString(item.url, `evidence[${index}].url`, 500);
    if (url && !/^https:\/\//i.test(url)) throw new ValidationError(`evidence[${index}].url must be https`);
    return {
      kind,
      source: stringField(item.source, `evidence[${index}].source`, 1, 200),
      ...(url ? { url } : {}),
      observedAt: isoDate(item.observedAt, `evidence[${index}].observedAt`),
      finding: stringField(item.finding, `evidence[${index}].finding`, 1, 2000, { multiline: true }),
      ...(item.payload !== undefined
        ? { payload: jsonPayload(item.payload, `evidence[${index}].payload`) }
        : {}),
    };
  });

  return {
    displayName,
    title,
    claim,
    horizon,
    confidenceBps,
    thesisBody,
    unlockPrice6: price.toString(),
    category,
    evidence,
    methodology: stringList(input.methodology, "methodology"),
    limitations: stringList(input.limitations, "limitations"),
  };
}
