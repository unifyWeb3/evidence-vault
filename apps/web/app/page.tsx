import Link from "next/link";
import { buildFeed } from "@/lib/feed";
import { StatusMark } from "@/components/ui/StatusMark";

export const dynamic = "force-dynamic";

function shortHash(value: string): string {
  if (value.length <= 18) return value;
  return `${value.slice(0, 10)}…${value.slice(-6)}`;
}

function shortAddress(value: string): string {
  if (value.length <= 14) return value;
  return `${value.slice(0, 6)}…${value.slice(-4)}`;
}

function formatUsdc(price6: string): string {
  const value = BigInt(price6);
  const whole = value / 1_000_000n;
  const frac = (value % 1_000_000n).toString().padStart(6, "0").replace(/0+$/, "");
  return frac.length > 0 ? `${whole}.${frac}` : `${whole}`;
}

function relativeTime(seconds: number): string {
  if (!seconds) return "unknown";
  const delta = Math.max(0, Math.floor(Date.now() / 1000) - seconds);
  if (delta < 60) return `${delta}s ago`;
  if (delta < 3600) return `${Math.floor(delta / 60)}m ago`;
  if (delta < 86400) return `${Math.floor(delta / 3600)}h ago`;
  return `${Math.floor(delta / 86400)}d ago`;
}

export default async function VaultPage() {
  const feed = await buildFeed();

  return (
    <>
      <div className="page-head">
        <div className="receipt-header">
          <div>
            <h1>Vault</h1>
            <p>
              Research and market calls with a public preimage. Every item stores its evidence bytes on
              Walrus and commits the keccak256 hash on Arc, so a reader can recompute the commitment
              without trusting this application.
            </p>
          </div>
          <span className="asof">
            {feed.asOfBlock ? `as of block ${feed.asOfBlock.toLocaleString("en-US")}` : "block unavailable"}
          </span>
        </div>
      </div>

      {feed.items.length === 0 ? (
        <div className="empty-state">
          <h2>No items yet</h2>
          <p>
            The first item appears after its evidence is stored on Walrus and committed on Arc. Nothing
            is listed before the on-chain commitment exists.
          </p>
          <Link className="btn btn-primary" href="/publish">
            Publish the first item
          </Link>
        </div>
      ) : (
        <table className="vault-table">
          <thead>
            <tr>
              <th>Item</th>
              <th>Creator</th>
              <th>Evidence</th>
              <th>Price</th>
              <th>State</th>
            </tr>
          </thead>
          <tbody>
            {feed.items.map((item) => (
              <tr key={item.itemId}>
                <td data-label="Item">
                  <Link className="vault-title" href={`/receipts/${item.itemId}`}>
                    {item.title}
                  </Link>
                  <span className="vault-meta">
                    item #{item.itemId} · {relativeTime(item.publishedAt)}
                  </span>
                </td>
                <td data-label="Creator">
                  <span className="num" style={{ fontSize: 12.5 }}>
                    {shortAddress(item.creator)}
                  </span>
                </td>
                <td data-label="Evidence">
                  <span className="hash">{shortHash(item.evidenceHash)}</span>
                  <span className="vault-meta">
                    {item.bytes !== null ? `${item.bytes.toLocaleString("en-US")} bytes` : "size unavailable"}
                  </span>
                </td>
                <td data-label="Price">
                  <span className="num">{formatUsdc(item.unlockPrice6)}</span>
                  <span className="vault-meta">USDC</span>
                </td>
                <td data-label="State">
                  <StatusMark state={item.verdict} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
