import type { Metadata } from "next";
import Link from "next/link";
import { ARC_CHAIN_ID, ARC_VAULT_ADDRESS, MORSE_PUBLICATION_ID } from "@/lib/constants";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Architecture | Evidence Vault",
  description:
    "How Evidence Vault pins evidence on Walrus through Morse, commits keccak256 on Arc, and what that proof does and does not guarantee.",
};

const NAV = [
  { href: "#architecture", label: "Architecture" },
  { href: "#publish-path", label: "Publish path" },
  { href: "#verify-path", label: "Verify path" },
  { href: "#trust", label: "Trust boundaries" },
  { href: "#contract", label: "Contract" },
  { href: "#limits", label: "Limits" },
];

const GUARANTEES = [
  {
    claim: "The bytes served for a blob ID hash to the value committed on Arc.",
    proof: "keccak256(fetched bytes) == evidenceHash read from the contract",
    via: "Browser (Re-verify Live) or CLI (scripts/verify-item.mjs)",
  },
  {
    claim: "The evidence was captured before the thesis was sold.",
    proof: "capturedAt and observedAt are inside the hashed preimage",
    via: "Receipt source cards, read from the bytes on Walrus",
  },
  {
    claim: "The gated thesis released after an unlock is the thesis that was committed.",
    proof: "keccak256(thesis text) == thesisHash on Arc",
    via: "Unlock panel, after the on-chain unlock is confirmed",
  },
  {
    claim: "The publisher paid USDC to unlock the item.",
    proof: "ThesisUnlocked event with the buyer's address and price",
    via: "Arc explorer and the receipt's unlock confirmation",
  },
  {
    claim: "The publisher is the wallet that signed the commitment.",
    proof: "the ItemPublished event's creator field",
    via: "Arc contract state",
  },
];

const NOT_GUARANTEES = [
  {
    claim: "That the evidence is true, complete, or in good faith.",
    why: "A hash proves a file is unchanged since publication. It says nothing about what the file contains.",
  },
  {
    claim: "That the publisher is who they claim to be.",
    why: "The contract stores an address. There is no identity layer on top of it.",
  },
  {
    claim: "That the evidence will still be retrievable.",
    why: "Walrus testnet blobs are registered for up to 53 epochs, and the receipt shows the remaining runway. After the end epoch the aggregator may not serve them, and renewal is manual.",
  },
  {
    claim: "That the thesis is good.",
    why: "A correct thesis hash proves the text is the one that was committed, not that the reasoning pays off.",
  },
  {
    claim: "That this application is honest.",
    why: "The browser verifier reads Arc and Walrus directly and never calls the Evidence Vault backend. The receipt itself can be wrong; the chain cannot.",
  },
  {
    claim: "That a live capture was complete at capture time.",
    why: "The collector records the block number and timestamp it observed. Chain state moves on.",
  },
];

export default function DocsPage() {
  return (
    <>
      <div className="page-head docs-head">
        <div className="receipt-header">
          <div>
            <span className="item-id">Documentation</span>
            <h1 className="page-display">How Evidence Vault proves what it claims</h1>
            <p className="page-standfirst">
              The exact Arc, Morse, and Walrus architecture, the bytes that move between them, and an
              explicit list of what the cryptography guarantees and what it does not.
            </p>
          </div>
          <span className="asof">Arc Testnet · {ARC_CHAIN_ID}</span>
        </div>
      </div>

      <div className="docs-summary">
        <div>
          <span className="micro">The short version</span>
          <p>
            Evidence bytes are pinned on Walrus and their <span className="mono">keccak256</span> is
            committed on Arc. Anyone can recompute the hash without this application.
          </p>
        </div>
        <div>
          <span className="micro">What you can check</span>
          <p>
            The bytes, the hash, the capture time inside the preimage, the publisher, and the USDC
            unlock. All of it is public chain or blob data.
          </p>
        </div>
        <div>
          <span className="micro">What it cannot prove</span>
          <p>
            That the evidence is true, that the author is who they claim, or that testnet storage
            lasts forever. Those limits are listed below in full.
          </p>
        </div>
      </div>

      <div className="docs-layout">
        <nav className="docs-nav" aria-label="Documentation sections">
          <span className="micro docs-nav-label">On this page</span>
          {NAV.map((entry) => (
            <a key={entry.href} href={entry.href}>
              {entry.label}
            </a>
          ))}
        </nav>

        <div className="docs-content">
          <section className="docs-section" id="architecture">
            <h2>Architecture</h2>
            <p>
              Four systems cooperate, and each one is deliberately narrow. The application is the
              least trusted of them: it can disappear entirely and the proof still works.
            </p>
            <table className="docs-table">
              <thead>
                <tr>
                  <th>System</th>
                  <th>Role</th>
                  <th>What it holds</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>
                    <span className="mono">Arc Testnet</span>
                  </td>
                  <td>EVM chain, chain id {ARC_CHAIN_ID}</td>
                  <td>
                    The commitment: <span className="mono">evidenceHash</span>,{" "}
                    <span className="mono">thesisHash</span>,{" "}
                    <span className="mono">morseEntryId</span>,{" "}
                    <span className="mono">walrusBlobId</span>, price, title, creator.
                  </td>
                </tr>
                <tr>
                  <td>
                    <span className="mono">Morse</span>
                  </td>
                  <td>Publication client on Sui</td>
                  <td>
                    The publication <span className="mono">{MORSE_PUBLICATION_ID.slice(0, 10)}…</span>{" "}
                    and the entry that points at the stored blob, with a Sui digest.
                  </td>
                </tr>
                <tr>
                  <td>
                    <span className="mono">Walrus</span>
                  </td>
                  <td>Blob storage</td>
                  <td>
                    The evidence preimage, byte for byte, at a content-addressed blob ID, registered
                    for up to 53 Walrus epochs. Each receipt reads the Walrus system object and
                    shows the current epoch against the blob's end epoch, so the remaining runway
                    is explicit rather than implied.
                  </td>
                </tr>
                <tr>
                  <td>
                    <span className="mono">Evidence Vault</span>
                  </td>
                  <td>This web application</td>
                  <td>
                    A local copy of the preimage, the collector, the read-back check, and the gated
                    thesis ciphertext. It is replaceable.
                  </td>
                </tr>
              </tbody>
            </table>
          </section>

          <section className="docs-section" id="publish-path">
            <h2>The publish path</h2>
            <ol className="docs-steps">
              <li>
                <strong>Capture.</strong> The collector reads each target live: an Arc transaction
                receipt and its block, an Arc address balance and code, or an HTTPS response with its
                byte length and SHA-256. Every observation carries its own timestamp.
              </li>
              <li>
                <strong>Serialize once.</strong> The evidence packet is written with{" "}
                <span className="mono">canon-json-1</span>: UTF-8, sorted keys, no insignificant
                whitespace, no trailing newline. Those exact bytes are the preimage. They are written
                once and never regenerated.
              </li>
              <li>
                <strong>Store.</strong> The preimage is uploaded through Morse to Walrus, which
                returns a blob ID, a Morse entry ID, and a Sui digest.
              </li>
              <li>
                <strong>Read back.</strong> The blob is fetched from the Walrus aggregator and
                compared byte for byte with the stored preimage. A mismatch aborts the publish; the
                Arc chain is never touched.
              </li>
              <li>
                <strong>Commit.</strong>{" "}
                <span className="mono">keccak256(preimage)</span> is sent to the vault contract as{" "}
                <span className="mono">publishItem</span>, together with the entry ID, blob ID, price,
                and title. The contract assigns the item ID.
              </li>
              <li>
                <strong>Link.</strong> The receipt of that transaction is read back, the event's
                hashes are compared with the local preimage, and only then is the item linked into
                the application index.
              </li>
            </ol>
          </section>

          <section className="docs-section" id="verify-path">
            <h2>The verify path</h2>
            <p>
              Verification is a read-only operation with no server in the loop. It is implemented
              twice, independently, and the two agree.
            </p>
            <table className="docs-table">
              <thead>
                <tr>
                  <th>Surface</th>
                  <th>Reads</th>
                  <th>Verdict</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>
                    <Link className="mono" href="/verify/10">
                      /verify/&lt;id&gt;
                    </Link>{" "}
                    proof sheet
                  </td>
                  <td>
                    The same Arc RPC and Walrus aggregator, with no wallet, no account, and no
                    application shell
                  </td>
                  <td>Four named checks and a readable verdict</td>
                </tr>
                <tr>
                  <td>
                    <span className="mono">Re-verify Live</span> on a receipt
                  </td>
                  <td>
                    <span className="mono">eth_chainId</span>,{" "}
                    <span className="mono">eth_call getItem</span>, then a direct GET on the Walrus
                    aggregator
                  </td>
                  <td>
                    <span className="mono">MATCH</span> or{" "}
                    <span className="mono">HASH_MISMATCH</span>
                  </td>
                </tr>
                <tr>
                  <td>
                    <span className="mono">scripts/verify-item.mjs</span>
                  </td>
                  <td>The same Arc RPC and aggregator, with no API keys and no application server
                  </td>
                  <td>
                    <span className="mono">MATCH</span>,{" "}
                    <span className="mono">HASH_MISMATCH</span>, or{" "}
                    <span className="mono">ITEM_NOT_FOUND</span>
                  </td>
                </tr>
                <tr>
                  <td>
                    <span className="mono">Tamper lab</span> on a receipt
                  </td>
                  <td>The blob in the browser, run through five named probes, then edited in place
                    and hashed locally
                  </td>
                  <td>
                    <span className="mono">VERIFIED MATCH</span> or{" "}
                    <span className="mono">HASH_MISMATCH</span>
                  </td>
                </tr>
              </tbody>
            </table>
            <div className="docs-callout">
              <span className="micro">Zero same-origin requests</span>
              <p>
                The browser check makes <strong>zero</strong> same-origin requests to this
                application. It talks to the Arc RPC and the Walrus aggregator directly, so a
                compromised or unavailable backend cannot change the verdict. The tamper lab uses
                the same rule: its first probe is a control that must match, and the remaining
                probes must not.
              </p>
            </div>
          </section>

          <section className="docs-section" id="trust">
            <h2>Trust boundaries</h2>
            <p>
              This is the part that matters. A proof you cannot state precisely is not a proof.
            </p>

            <h3>What the cryptography guarantees</h3>
            <table className="docs-table">
              <thead>
                <tr>
                  <th>Guarantee</th>
                  <th>How it is checked</th>
                  <th>Where</th>
                </tr>
              </thead>
              <tbody>
                {GUARANTEES.map((row) => (
                  <tr key={row.claim}>
                    <td className="is-guarantee">{row.claim}</td>
                    <td>
                      <span className="mono">{row.proof}</span>
                    </td>
                    <td>{row.via}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <h3>What it does not guarantee</h3>
            <table className="docs-table">
              <thead>
                <tr>
                  <th>Not guaranteed</th>
                  <th>Why</th>
                </tr>
              </thead>
              <tbody>
                {NOT_GUARANTEES.map((row) => (
                  <tr key={row.claim}>
                    <td className="is-not">{row.claim}</td>
                    <td>{row.why}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section className="docs-section" id="contract">
            <h2>The contract</h2>
            <p>
              <span className="mono">EvidenceVault</span> is immutable. It stores one record per
              item, credits unlocks, and never lets a stored hash change.
            </p>
            <table className="docs-table">
              <tbody>
                <tr>
                  <td>Address</td>
                  <td>
                    <span className="mono">{ARC_VAULT_ADDRESS}</span>
                  </td>
                </tr>
                <tr>
                  <td>Chain</td>
                  <td>
                    Arc Testnet, chain id <span className="mono">{ARC_CHAIN_ID}</span>, RPC{" "}
                    <span className="mono">https://rpc.testnet.arc.io</span>
                  </td>
                </tr>
                <tr>
                  <td>
                    <span className="mono">publishItem</span>
                  </td>
                  <td>
                    Takes the evidence hash, thesis hash, Morse entry ID, Walrus blob ID, price, and
                    title. Emits <span className="mono">ItemPublished</span>.
                  </td>
                </tr>
                <tr>
                  <td>
                    <span className="mono">unlockThesis</span>
                  </td>
                  <td>
                    Pulls the USDC price to the creator and emits{" "}
                    <span className="mono">ThesisUnlocked</span> with the buyer and the amount.
                  </td>
                </tr>
                <tr>
                  <td>
                    <span className="mono">setItemActive</span>
                  </td>
                  <td>
                    Pauses or resumes an item. It can never alter the stored hash, the blob ID, or the
                    thesis hash.
                  </td>
                </tr>
              </tbody>
            </table>
          </section>

          <section className="docs-section" id="limits">
            <h2>Limits and scope</h2>
            <p>
              Evidence Vault is a testnet demonstration. It runs on Arc Testnet and Walrus Testnet,
              uses worthless testnet USDC, and its storage is temporary. The pipeline is
              single-writer: one publish job at a time against one local database.
            </p>
            <p>
              The interesting part is not the deployment. It is that the verification path does not
              depend on the deployment at all.
            </p>
          </section>
        </div>
      </div>
    </>
  );
}
