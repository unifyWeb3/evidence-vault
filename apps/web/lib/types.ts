export type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | JsonValue[] | { [key: string]: JsonValue };

export type EvidenceKind = "onchain-receipt" | "document" | "dataset" | "url";

/**
 * Editorial desks used to group vault items. The value is hash-committed with
 * the rest of the packet, so a category cannot be swapped after publication.
 */
export const EVIDENCE_CATEGORIES = [
  "On-Chain Accounting",
  "Market Structure",
  "Flow Research",
  "Protocol Security",
  "General",
] as const;

export type EvidenceCategory = (typeof EVIDENCE_CATEGORIES)[number];

export const DEFAULT_CATEGORY: EvidenceCategory = "General";

export type EvidenceItem = {
  id: string;
  kind: EvidenceKind;
  source: string;
  url?: string;
  observedAt: string;
  finding: string;
  payload?: JsonValue;
};

export type EvidencePacket = {
  schema: "evidence-vault/v1";
  draftId: string;
  createdAt: string;
  author: {
    address: `0x${string}`;
    displayName: string;
  };
  thesis: {
    title: string;
    claim: string;
    horizon: string;
    confidenceBps: number;
    category?: EvidenceCategory;
  };
  evidence: EvidenceItem[];
  methodology: string[];
  limitations: string[];
};

export type DraftInput = {
  displayName: string;
  title: string;
  claim: string;
  horizon: string;
  confidenceBps: number;
  thesisBody: string;
  unlockPrice6: string;
  category?: EvidenceCategory;
  evidence: Array<{
    kind: EvidenceKind;
    source: string;
    url?: string;
    observedAt: string;
    finding: string;
    payload?: JsonValue;
  }>;
  methodology: string[];
  limitations: string[];
};

export type StoredDraftInput = Omit<DraftInput, "thesisBody">;

export type DraftStatus =
  | "draft"
  | "serializing"
  | "serialized"
  | "uploading"
  | "uploaded"
  | "verifying"
  | "verified"
  | "awaiting_signature"
  | "broadcasting"
  | "broadcast"
  | "published"
  | "upload_failed"
  | "upload_unknown"
  | "readback_pending"
  | "readback_mismatch"
  | "arc_sign_failed"
  | "arc_broadcast_failed"
  | "arc_unknown"
  | "arc_reverted"
  | "link_failed";

export type ReceiptVerdict =
  | "MATCH"
  | "PREIMAGE_UNAVAILABLE"
  | "HASH_MISMATCH"
  | "ARC_UNREACHABLE";
