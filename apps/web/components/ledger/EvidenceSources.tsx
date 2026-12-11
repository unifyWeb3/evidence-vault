"use client";

import type { EvidenceItem, EvidencePacket, JsonValue } from "@/lib/types";

function kindLabel(kind: string): string {
  switch (kind) {
    case "onchain-receipt":
      return "On-chain receipt";
    case "dataset":
      return "Dataset";
    case "document":
      return "Document";
    default:
      return "HTTPS source";
  }
}

function isRecord(value: JsonValue | undefined): value is Record<string, JsonValue> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function readString(source: Record<string, JsonValue>, path: string[]): string | null {
  let current: JsonValue | undefined = source;
  for (const key of path) {
    if (!isRecord(current)) return null;
    current = current[key];
  }
  if (current === undefined || current === null) return null;
  if (typeof current === "string") return current;
  if (typeof current === "number" || typeof current === "boolean") return String(current);
  return null;
}

/**
 * The handful of observed values that matter to a reader, lifted out of the
 * raw payload so they are visible without opening the JSON.
 */
function observedValues(item: EvidenceItem): Array<{ label: string; value: string }> {
  const payload = item.payload;
  if (!isRecord(payload)) return [];
  const out: Array<{ label: string; value: string }> = [];
  const push = (label: string, value: string | null) => {
    if (value !== null && value.length > 0) out.push({ label, value });
  };

  if (item.kind === "onchain-receipt") {
    push("block", readString(payload, ["receipt", "blockNumber"]));
    push("status", readString(payload, ["receipt", "status"]));
    push("logs", readString(payload, ["receipt", "logCount"]));
    push("gas used", readString(payload, ["receipt", "gasUsed"]));
    push("from", readString(payload, ["transaction", "from"]));
    push("balance", readString(payload, ["balanceUsdc"]));
    push("nonce", readString(payload, ["transactionCount"]));
    push("is contract", readString(payload, ["isContract"]));
  } else {
    push("status", readString(payload, ["status"]));
    push("content type", readString(payload, ["contentType"]));
    push("bytes", readString(payload, ["bytes"]));
    push("sha-256", readString(payload, ["sha256"]));
    push("final url", readString(payload, ["finalUrl"]));
  }
  push("chain", readString(payload, ["chainId"]));
  push("observed block", readString(payload, ["latestBlock"]));
  return out.slice(0, 6);
}

export function EvidenceSources({ packet }: { packet: EvidencePacket | null }) {
  if (!packet) {
    return (
      <section className="evidence-sources" id="sources">
        <h2>Evidence sources</h2>
        <p className="hint">
          The Walrus preimage could not be parsed as an evidence packet, so the source cards are
          unavailable. The raw bytes and hash are still covered by the ledger below.
        </p>
      </section>
    );
  }

  return (
    <section className="evidence-sources" id="sources">
      <div className="section-head">
        <h2>Evidence sources</h2>
        <span className="micro">{packet.schema}</span>
      </div>
      <p className="hint" style={{ marginTop: 0 }}>
        Parsed from the exact bytes stored on Walrus and committed on Arc. Captured {packet.createdAt}.
        Draft <span className="mono">{packet.draftId}</span>.
      </p>

      <div className="claim-block">
        <span className="micro">Public claim</span>
        <p className="claim-text">{packet.thesis.claim}</p>
        <div className="claim-meta">
          {packet.thesis.category ? <span>desk {packet.thesis.category}</span> : null}
          <span>horizon {packet.thesis.horizon.slice(0, 10)}</span>
          <span>confidence {(packet.thesis.confidenceBps / 100).toFixed(2)}%</span>
          <span>author {packet.author.displayName}</span>
          <span className="mono">{packet.author.address}</span>
        </div>
      </div>

      <div className="source-cards">
        {packet.evidence.map((item) => {
          const observed = observedValues(item);
          return (
            <article key={item.id} className="source-card">
              <header>
                <span className="source-kind">{kindLabel(item.kind)}</span>
                <span className="micro">{item.id}</span>
              </header>
              <p className="source-finding">{item.finding}</p>
              {observed.length > 0 ? (
                <dl className="source-meta">
                  {observed.map((entry) => (
                    <div key={entry.label}>
                      <dt>{entry.label}</dt>
                      <dd className="mono">{entry.value}</dd>
                    </div>
                  ))}
                </dl>
              ) : null}
              <dl className="source-meta">
                <div>
                  <dt>source</dt>
                  <dd>
                    {item.url ? (
                      <a href={item.url} target="_blank" rel="noreferrer noopener">
                        {item.url}
                      </a>
                    ) : (
                      item.source
                    )}
                  </dd>
                </div>
                <div>
                  <dt>observed</dt>
                  <dd className="mono">{item.observedAt}</dd>
                </div>
              </dl>
              {item.payload !== undefined ? (
                <details className="source-raw">
                  <summary>Raw JSON</summary>
                  <pre>{JSON.stringify(item.payload, null, 2)}</pre>
                </details>
              ) : null}
            </article>
          );
        })}
      </div>

      {packet.methodology.length > 0 ? (
        <div className="packet-list">
          <h3>Methodology</h3>
          <ol>
            {packet.methodology.map((step, index) => (
              <li key={index}>{step}</li>
            ))}
          </ol>
        </div>
      ) : null}

      {packet.limitations.length > 0 ? (
        <div className="packet-list">
          <h3>Limitations</h3>
          <ul>
            {packet.limitations.map((item, index) => (
              <li key={index}>{item}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
