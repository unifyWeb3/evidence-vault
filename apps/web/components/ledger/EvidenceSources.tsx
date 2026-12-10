"use client";

import type { EvidencePacket } from "@/lib/types";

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

export function EvidenceSources({ packet }: { packet: EvidencePacket | null }) {
  if (!packet) {
    return (
      <section className="evidence-sources">
        <h2>Evidence sources</h2>
        <p className="hint">
          The Walrus preimage could not be parsed as an evidence packet, so the source cards are
          unavailable. The raw bytes and hash are still covered by the ledger above.
        </p>
      </section>
    );
  }

  return (
    <section className="evidence-sources">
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
          <span>horizon {packet.thesis.horizon.slice(0, 10)}</span>
          <span>confidence {(packet.thesis.confidenceBps / 100).toFixed(2)}%</span>
          <span>author {packet.author.displayName}</span>
          <span className="mono">{packet.author.address}</span>
        </div>
      </div>

      <div className="source-cards">
        {packet.evidence.map((item) => (
          <article key={item.id} className="source-card">
            <header>
              <span className="source-kind">{kindLabel(item.kind)}</span>
              <span className="micro">{item.id}</span>
            </header>
            <p className="source-finding">{item.finding}</p>
            <dl className="source-meta">
              <div>
                <dt>source</dt>
                <dd>{item.url ? <a href={item.url} target="_blank" rel="noreferrer noopener">{item.url}</a> : item.source}</dd>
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
        ))}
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
