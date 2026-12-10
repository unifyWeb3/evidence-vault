import Link from "next/link";
import { buildFeed, type CreatorTrack } from "@/lib/feed";
import { StatusMark } from "@/components/ui/StatusMark";

export const dynamic = "force-dynamic";

function shortAddress(value: string): string {
  if (value.length <= 14) return value;
  return `${value.slice(0, 6)}…${value.slice(-4)}`;
}

function formatUsdc(price6: string): string {
  if (!/^[0-9]+$/.test(price6)) return price6;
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

function creatorTrack(
  creators: Map<string, CreatorTrack>,
  address: string,
): CreatorTrack | null {
  return creators.get(address.toLowerCase()) ?? null;
}

const PIPELINE = [
  {
    index: "01",
    name: "Capture Live Evidence",
    copy: "Point the collector at an Arc transaction, an Arc address, or an HTTPS source. The server reads it live and records the receipt, the block, and the exact capture timestamp.",
    tech: "Arc RPC · HTTPS fetch",
  },
  {
    index: "02",
    name: "Pin Immutable Preimage via Morse/Walrus",
    copy: "The evidence packet is serialized once into canonical bytes, uploaded through Morse to Walrus, and read back. Nothing reaches the chain unless the fetched bytes are identical.",
    tech: "canon-json-1 · Morse · Walrus",
  },
  {
    index: "03",
    name: "Commit Hash & Unlock with USDC on Arc",
    copy: "keccak256 of those bytes is committed on Arc with the item ID, title, and unlock price. Buyers pay USDC on Arc and the thesis hash is verified before release.",
    tech: "keccak256 · EvidenceVault · USDC",
  },
];

const COMPARISON: Array<{
  label: string;
  social: string;
  hashOnly: string;
  vault: string;
}> = [
  {
    label: "Evidence artifact",
    social: "A screenshot or post that can be edited or deleted",
    hashOnly: "A hash with no retrievable bytes behind it",
    vault: "The exact evidence bytes, stored and served from Walrus",
  },
  {
    label: "Tamper evidence",
    social: "None. The author controls the file after publication",
    hashOnly: "The commitment cannot be checked against anything",
    vault: "Any reader can recompute keccak256 and see HASH_MISMATCH",
  },
  {
    label: "Who verifies",
    social: "The platform, or nobody",
    hashOnly: "The publisher",
    vault: "Anyone, in a browser or from the CLI, with no keys",
  },
  {
    label: "Time-stamped source",
    social: "Platform-assigned, and reversible",
    hashOnly: "Absent",
    vault: "The observed block or capture time is inside the hashed bytes",
  },
  {
    label: "Paid research",
    social: "Paywall on a promise",
    hashOnly: "Paywall on a hash",
    vault: "USDC unlock on Arc, with the thesis hash committed in advance",
  },
];

export default async function VaultPage() {
  const feed = await buildFeed();
  const listings = feed.items.slice(0, 4);
  const stats = feed.stats;

  return (
    <>
      <section className="hero">
        <div className="hero-eyebrow">
          <span className="micro">Arc Testnet · 5042002 · Walrus testnet</span>
        </div>
        <h1 className="hero-title">
          Pay for alpha only when the evidence is <em className="nowrap">proven on-chain.</em>
        </h1>
        <p className="hero-sub">
          Evidence Vault pins the exact evidence bytes on Walrus through Morse, commits their{" "}
          <span className="mono">keccak256</span> hash on Arc, and lets any reader recompute the
          commitment in their own browser — no account, no API key, no trust in this application.
        </p>
        <div className="hero-actions">
          <a className="btn btn-primary" href="#vault">
            Explore Vaults
          </a>
          <Link className="btn" href="/publish">
            Publish Research
          </Link>
        </div>

        <div className="hero-stats">
          <div className="hero-stat">
            <span className="hero-stat-value">{stats.verifiedVaults.toLocaleString("en-US")}</span>
            <span className="hero-stat-label">Verified Vaults</span>
            <span className="hero-stat-note">
              {stats.vaultItems > 0 ? `${stats.vaultItems} on-chain items · ` : ""}
              preimage still matches the Arc commitment
            </span>
          </div>
          <div className="hero-stat">
            <span className="hero-stat-value">{stats.bytesPinned.toLocaleString("en-US")}</span>
            <span className="hero-stat-label">Bytes Pinned on Walrus</span>
            <span className="hero-stat-note">
              fetched from the aggregator and hashed locally
            </span>
          </div>
          <div className="hero-stat">
            <span className="hero-stat-value">{formatUsdc(stats.usdcUnlocked6)}</span>
            <span className="hero-stat-label">USDC Unlocked on Arc</span>
            <span className="hero-stat-note">
              {stats.unlocks} unlock{stats.unlocks === 1 ? "" : "s"} recorded by the vault contract
            </span>
          </div>
        </div>
      </section>

      <section className="section-block" id="vault">
        <div className="section-head-row">
          <div>
            <p className="section-kicker">Live intelligence vault</p>
            <h2 className="section-title">Published research, each one verifiable</h2>
            <p className="section-lede">
              Every listing below is an item committed on Arc. The proof badge is not a server
              opinion: it is the result of recomputing <span className="mono">keccak256</span> over the
              bytes Walrus serves right now.
            </p>
          </div>
          <span className="asof">
            {feed.asOfBlock
              ? `as of block ${feed.asOfBlock.toLocaleString("en-US")}`
              : "block unavailable"}
          </span>
        </div>

        {listings.length === 0 ? (
          <div className="empty-state">
            <h2>No items yet</h2>
            <p>
              The first item appears after its evidence is stored on Walrus and committed on Arc.
              Nothing is listed before the on-chain commitment exists.
            </p>
            <Link className="btn btn-primary" href="/publish">
              Publish the first item
            </Link>
          </div>
        ) : (
          <table className="vault-table">
            <thead>
              <tr>
                <th>Desk</th>
                <th>Title</th>
                <th>Evidence</th>
                <th>Creator</th>
                <th>Price</th>
                <th>Proof</th>
              </tr>
            </thead>
            <tbody>
              {listings.map((item) => {
                const track = creatorTrack(feed.creators, item.creator);
                return (
                  <tr key={item.itemId}>
                    <td data-label="Desk">
                      <span className="category-badge">{item.category}</span>
                    </td>
                    <td data-label="Title">
                      <Link className="vault-title" href={`/receipts/${item.itemId}`}>
                        {item.title}
                      </Link>
                      <span className="vault-meta">
                        item #{item.itemId} · {relativeTime(item.publishedAt)}
                      </span>
                    </td>
                    <td data-label="Evidence">
                      <span className="num" style={{ fontSize: 13 }}>
                        {item.sourceCount} source{item.sourceCount === 1 ? "" : "s"}
                      </span>
                      <span className="vault-meta">
                        {item.bytes !== null
                          ? `${item.bytes.toLocaleString("en-US")} bytes on Walrus`
                          : "size unavailable"}
                      </span>
                    </td>
                    <td data-label="Creator">
                      <div className="score-cell">
                        <span className="score-value">
                          {shortAddress(item.creator)}
                        </span>
                        <span className="score-note">
                          {track && track.score !== null
                            ? `verified score ${track.score}%`
                            : "no verified score"}
                        </span>
                        <span className="score-note">
                          {track ? `${track.published} published · ${track.unlocks} unlocks` : ""}
                        </span>
                      </div>
                    </td>
                    <td data-label="Price">
                      <span className="vault-price">{formatUsdc(item.unlockPrice6)}</span>
                      <span className="vault-meta">USDC</span>
                    </td>
                    <td data-label="Proof">
                      <StatusMark
                        state={item.verdict}
                        label={item.verdict === "MATCH" ? "VERIFIED MATCH" : undefined}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      <section className="section-block" id="how-it-works">
        <div className="section-head-row">
          <div>
            <p className="section-kicker">How it works</p>
            <h2 className="section-title">Three steps between a claim and a receipt</h2>
            <p className="section-lede">
              The publisher does the work once. The reader does the verification forever.
            </p>
          </div>
        </div>

        <div className="pipeline-grid">
          {PIPELINE.map((step) => (
            <article className="pipeline-card" key={step.index}>
              <span className="pipeline-index">{step.index}</span>
              <h3 className="pipeline-name">{step.name}</h3>
              <p className="pipeline-copy">{step.copy}</p>
              <span className="pipeline-tech">{step.tech}</span>
            </article>
          ))}
        </div>
      </section>

      <section className="section-block" id="comparison">
        <div className="section-head-row">
          <div>
            <p className="section-kicker">Comparison</p>
            <h2 className="section-title">What a screenshot cannot do</h2>
            <p className="section-lede">
              The difference is not a better UI. It is whether a reader can check the claim without
              asking anyone.
            </p>
          </div>
        </div>

        <div className="compare-wrap">
          <table className="compare-table">
            <thead>
              <tr>
                <th />
                <th>Social Screenshots</th>
                <th>On-Chain Hash Only</th>
                <th className="is-winner">Evidence Vault</th>
              </tr>
            </thead>
            <tbody>
              {COMPARISON.map((row) => (
                <tr key={row.label}>
                  <th scope="row">{row.label}</th>
                  <td>
                    <span className="compare-mark">— </span>
                    {row.social}
                  </td>
                  <td>
                    <span className="compare-mark">— </span>
                    {row.hashOnly}
                  </td>
                  <td className="is-winner">
                    <span className="compare-mark">✓ </span>
                    {row.vault}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
