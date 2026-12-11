"use client";

import Link from "next/link";

export type TrackRecordData = {
  published: number;
  unlocks: number;
  earned6: string;
  latest: Array<{ itemId: number; title: string; publishedAt: number }>;
  error: string | null;
};

function formatUsdc(price6: string): string {
  if (!/^[0-9]+$/.test(price6)) return price6;
  const value = BigInt(price6);
  const whole = value / 1_000_000n;
  const frac = (value % 1_000_000n).toString().padStart(6, "0").replace(/0+$/, "");
  return frac.length > 0 ? `${whole}.${frac}` : `${whole}`;
}

export function TrackRecord({ creator, record }: { creator: string; record: TrackRecordData }) {
  return (
    <section className="track-record" id="author">
      <div className="section-head">
        <h2>Creator track record</h2>
        <span className="micro">read from Arc contract state</span>
      </div>
      {record.error ? (
        <p className="hint">
          Arc contract state is unavailable right now ({record.error}). The creator address is still{" "}
          <span className="mono">{creator}</span>.
        </p>
      ) : (
        <>
          <div className="track-stats">
            <div>
              <span className="track-value">{record.published}</span>
              <span className="micro">items published</span>
            </div>
            <div>
              <span className="track-value">{record.unlocks}</span>
              <span className="micro">thesis unlocks</span>
            </div>
            <div>
              <span className="track-value">{formatUsdc(record.earned6)}</span>
              <span className="micro">USDC earned</span>
            </div>
          </div>
          {record.latest.length > 0 ? (
            <ul className="track-list">
              {record.latest.map((item) => (
                <li key={item.itemId}>
                  <Link href={`/receipts/${item.itemId}`}>
                    <span className="micro">#{item.itemId}</span> {item.title}
                  </Link>
                  <span className="mono">
                    {new Date(item.publishedAt * 1000).toISOString().replace(".000Z", "Z")}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
        </>
      )}
      <p className="hint">
        Counts come from <span className="mono">ItemPublished</span> and{" "}
        <span className="mono">ThesisUnlocked</span> events filtered by this creator address. A track
        record is context, not a guarantee of future accuracy.
      </p>
    </section>
  );
}
