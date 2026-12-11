import Link from "next/link";
import { buildFeed, type CreatorTrack } from "@/lib/feed";
import { StatusMark } from "@/components/ui/StatusMark";
import { HashSeal } from "@/components/ui/HashSeal";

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

const PROOF_PATH = [
  {
    index: "01",
    name: "Capture",
    copy: "Read an Arc transaction, an Arc address, or an HTTPS source at a recorded moment.",
    tech: "Arc RPC · HTTPS",
  },
  {
    index: "02",
    name: "Canonicalize",
    copy: "Serialize the evidence packet once into deterministic UTF-8 bytes. That is the preimage.",
    tech: "canon-json-1",
  },
  {
    index: "03",
    name: "Pin",
    copy: "Upload through Morse to Walrus, then fetch the blob back and compare it byte for byte.",
    tech: "Morse → Walrus",
  },
  {
    index: "04",
    name: "Commit",
    copy: "Write keccak256 of those exact bytes to the immutable vault contract on Arc.",
    tech: "keccak256 · Arc",
  },
  {
    index: "05",
    name: "Verify",
    copy: "Anyone recomputes the hash from the Walrus bytes, in a browser or from the CLI.",
    tech: "Browser · CLI",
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
  const listings = feed.items.slice(0, 5);
  const latest = feed.items[0] ?? null;
  const stats = feed.stats;
  const blockLabel = feed.asOfBlock ? feed.asOfBlock.toLocaleString("en-US") : "n/a";

  return (
    <>
      <section className="hero">
        <div className="hero-copy">
          <div className="hero-eyebrow">
            <span className="live-dot" aria-hidden="true" />
            <span className="micro">Proof-carried research · live on Arc</span>
          </div>

          <h1 className="hero-title">
            Research with a <em>receipt</em>
          </h1>

          <p className="hero-sub">
            Evidence Vault captures the source, pins the exact bytes on Walrus through Morse, and
            commits their <span className="mono">keccak256</span> on Arc. Buyers unlock the thesis
            only after the evidence can be checked, in their own browser, without trusting this
            application.
          </p>

          <div className="hero-actions">
            <a className="btn btn-primary btn-lg" href="#vault">
              Explore the vault
            </a>
            <Link className="btn btn-lg" href="/publish">
              Publish research
            </Link>
          </div>

          <p className="hero-trust">
            <span>No account</span>
            <span>No API key</span>
            <span>No trust in this app</span>
          </p>
        </div>

        <aside className="specimen" aria-label="Latest commitment">
          <div className="specimen-head">
            <span className="micro">Latest commitment</span>
            {latest ? <StatusMark state={latest.verdict} label={latest.verdict === "MATCH" ? "Verified" : undefined} /> : null}
          </div>

          {latest ? (
            <>
              <div className="specimen-body">
                <HashSeal hash={latest.evidenceHash} invert className="specimen-seal" />
                <div className="specimen-copy">
                  <span className="specimen-id">
                    Item #{latest.itemId} · {latest.category}
                  </span>
                  <h2>{latest.title}</h2>
                  <p>{relativeTime(latest.publishedAt)} · {latest.sourceCount} source{latest.sourceCount === 1 ? "" : "s"} captured</p>
                </div>
              </div>

              <dl className="specimen-facts">
                <div>
                  <dt>Arc block</dt>
                  <dd>{blockLabel}</dd>
                </div>
                <div>
                  <dt>Walrus bytes</dt>
                  <dd>{latest.bytes !== null ? latest.bytes.toLocaleString("en-US") : "n/a"}</dd>
                </div>
                <div>
                  <dt>Commitment</dt>
                  <dd className="mono">{latest.evidenceHash.slice(0, 10)}…{latest.evidenceHash.slice(-6)}</dd>
                </div>
                <div>
                  <dt>Unlock</dt>
                  <dd>{formatUsdc(latest.unlockPrice6)} USDC</dd>
                </div>
              </dl>

              <Link className="specimen-link" href={`/receipts/${latest.itemId}`}>
                Open the receipt <span aria-hidden="true">→</span>
              </Link>
            </>
          ) : (
            <div className="specimen-empty">
              <HashSeal invert className="specimen-seal" />
              <h2>Nothing committed yet</h2>
              <p>The first receipt appears after the evidence is on Walrus and the hash is on Arc.</p>
              <Link className="btn btn-invert" href="/publish">
                Publish the first item
              </Link>
            </div>
          )}
        </aside>
      </section>

      <section className="stats-band" aria-label="Live vault totals">
        <div className="stat">
          <span className="stat-value">{stats.verifiedVaults.toLocaleString("en-US")}</span>
          <span className="stat-label">Verified vaults</span>
          <span className="stat-note">{stats.vaultItems} on-chain items, rehashed now</span>
        </div>
        <div className="stat">
          <span className="stat-value">{stats.bytesPinned.toLocaleString("en-US")}</span>
          <span className="stat-label">Bytes pinned on Walrus</span>
          <span className="stat-note">fetched from the aggregator, never cached</span>
        </div>
        <div className="stat">
          <span className="stat-value">{formatUsdc(stats.usdcUnlocked6)}</span>
          <span className="stat-label">USDC unlocked on Arc</span>
          <span className="stat-note">
            {stats.unlocks} unlock{stats.unlocks === 1 ? "" : "s"} recorded by contract
          </span>
        </div>
        <div className="stat">
          <span className="stat-value">{blockLabel}</span>
          <span className="stat-label">Arc block observed</span>
          <span className="stat-note">{feed.arcReachable ? "Arc RPC reachable" : "Arc RPC unavailable"}</span>
        </div>
      </section>

      <section className="section-block" id="vault">
        <div className="section-head-row">
          <div>
            <p className="section-kicker">The live vault</p>
            <h2 className="section-title">Every item carries its evidence</h2>
            <p className="section-lede">
              Each row below is an on-chain commitment. The proof badge is not a server opinion: it is
              the result of fetching the Walrus bytes and recomputing{" "}
              <span className="mono">keccak256</span> against Arc.
            </p>
          </div>
          <span className="asof">{feed.asOfBlock ? `as of block ${blockLabel}` : "block unavailable"}</span>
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
          <div className="table-wrap">
            <table className="vault-table">
              <thead>
                <tr>
                  <th>Item</th>
                  <th>Research</th>
                  <th>Desk</th>
                  <th>Evidence</th>
                  <th>Unlock</th>
                  <th>Proof</th>
                  <th aria-label="Open" />
                </tr>
              </thead>
              <tbody>
                {listings.map((item) => {
                  const track = creatorTrack(feed.creators, item.creator);
                  return (
                    <tr key={item.itemId}>
                      <td data-label="Item">
                        <div className="vault-id">
                          <HashSeal hash={item.evidenceHash} cells={5} className="vault-seal" />
                          <span className="vault-id-text">#{item.itemId}</span>
                          <span className="vault-meta">{relativeTime(item.publishedAt)}</span>
                        </div>
                      </td>
                      <td data-label="Research">
                        <Link className="vault-title" href={`/receipts/${item.itemId}`}>
                          {item.title}
                        </Link>
                        <span className="vault-meta">
                          {shortAddress(item.creator)} ·{" "}
                          {track && track.score !== null
                            ? `${track.score}% verified`
                            : "no verified score"}
                        </span>
                      </td>
                      <td data-label="Desk">
                        <span className="category-badge">{item.category}</span>
                      </td>
                      <td data-label="Evidence">
                        <span className="vault-evidence">
                          {item.sourceCount} source{item.sourceCount === 1 ? "" : "s"}
                        </span>
                        <span className="vault-meta">
                          {item.bytes !== null
                            ? `${item.bytes.toLocaleString("en-US")} bytes`
                            : "size unavailable"}
                        </span>
                      </td>
                      <td data-label="Unlock">
                        <span className="vault-price">{formatUsdc(item.unlockPrice6)}</span>
                        <span className="vault-meta">USDC</span>
                      </td>
                      <td data-label="Proof">
                        <StatusMark
                          state={item.verdict}
                          label={item.verdict === "MATCH" ? "Verified match" : undefined}
                        />
                      </td>
                      <td className="cell-open">
                        <Link
                          className="row-arrow"
                          href={`/receipts/${item.itemId}`}
                          aria-label={`Open item ${item.itemId}`}
                        >
                          →
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="section-block" id="how-it-works">
        <div className="section-head-row">
          <div>
            <p className="section-kicker">The proof path</p>
            <h2 className="section-title">From source to receipt, in five moves</h2>
            <p className="section-lede">
              The publisher does the work once. The reader can verify it forever.
            </p>
          </div>
        </div>

        <ol className="proof-rail">
          {PROOF_PATH.map((step) => (
            <li className="proof-node" key={step.index}>
              <span className="proof-node-index">{step.index}</span>
              <h3>{step.name}</h3>
              <p>{step.copy}</p>
              <span className="proof-node-tech">{step.tech}</span>
            </li>
          ))}
        </ol>

        <div className="verify-strip">
          <div className="verify-copy">
            <p className="section-kicker">Independent by construction</p>
            <h3>Verify the page without us.</h3>
            <p>
              The browser check talks directly to the Arc RPC and the Walrus aggregator. The CLI does
              the same with no API keys, no account, and no Evidence Vault server in the loop.
            </p>
            <Link className="text-link" href="/docs#verify-path">
              Read the verification path <span aria-hidden="true">→</span>
            </Link>
          </div>

          <div className="terminal">
            <div className="terminal-head">
              <span className="terminal-dots" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
              <span>scripts/verify-item.mjs</span>
            </div>
            <pre className="terminal-body">
              <span className="t-prompt">$</span> node scripts/verify-item.mjs {latest?.itemId ?? "…"}
              {"\n"}
              <span className="t-muted">chain</span>      Arc Testnet · 5042002
              {"\n"}
              <span className="t-muted">item</span>       #{latest?.itemId ?? "n/a"} · {latest ? shortAddress(latest.creator) : "n/a"}
              {"\n"}
              <span className="t-muted">blob</span>       {latest ? `${latest.walrusBlobId.slice(0, 14)}…${latest.walrusBlobId.slice(-6)}` : "n/a"}
              {"\n"}
              <span className="t-muted">preimage</span>   {latest?.bytes !== null && latest?.bytes !== undefined ? `${latest.bytes.toLocaleString("en-US")} bytes` : "n/a"}
              {"\n"}
              <span className="t-muted">keccak</span>     {latest ? `${latest.evidenceHash.slice(0, 18)}…${latest.evidenceHash.slice(-4)}` : "n/a"}
              {"\n"}
              <span className="t-muted">arc</span>        {latest ? `${latest.evidenceHash.slice(0, 18)}…${latest.evidenceHash.slice(-4)}` : "n/a"}
              {"\n"}
              <span className="t-ok">verdict</span>    {latest?.verdict === "MATCH" ? "MATCH" : latest?.verdict ?? "n/a"}
            </pre>
          </div>
        </div>
      </section>

      <section className="section-block" id="comparison">
        <div className="section-head-row">
          <div>
            <p className="section-kicker">The difference</p>
            <h2 className="section-title">What a screenshot cannot do</h2>
            <p className="section-lede">
              The difference is not a better interface. It is whether a reader can check the claim
              without asking anyone.
            </p>
          </div>
        </div>

        <div className="compare-wrap">
          <table className="compare-table">
            <thead>
              <tr>
                <th />
                <th>Social screenshot</th>
                <th>Hash-only commit</th>
                <th className="is-winner">Evidence Vault</th>
              </tr>
            </thead>
            <tbody>
              {COMPARISON.map((row) => (
                <tr key={row.label}>
                  <th scope="row">{row.label}</th>
                  <td>{row.social}</td>
                  <td>{row.hashOnly}</td>
                  <td className="is-winner">{row.vault}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="trust-band">
        <div className="trust-band-copy">
          <p className="micro">The trust boundary</p>
          <h2>The application can disappear. The proof cannot</h2>
          <p>
            Evidence Vault is a reader and a publisher, not an authority. The commitment lives on
            Arc, the bytes live on Walrus, and the check runs wherever you are.
          </p>
          <Link className="btn btn-invert" href="/docs">
            Read the architecture
          </Link>
        </div>
        <ol className="trust-facts">
          <li>
            <span>01</span>
            <div>
              <h3>Public preimage</h3>
              <p>The evidence packet is readable by anyone. Only the thesis is gated.</p>
            </div>
          </li>
          <li>
            <span>02</span>
            <div>
              <h3>Immutable commitment</h3>
              <p>No admin call can change a stored evidence hash or Walrus blob ID.</p>
            </div>
          </li>
          <li>
            <span>03</span>
            <div>
              <h3>Two verifiers</h3>
              <p>The browser and the CLI implement the same check independently.</p>
            </div>
          </li>
        </ol>
      </section>
    </>
  );
}
