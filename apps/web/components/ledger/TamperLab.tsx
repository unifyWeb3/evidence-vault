"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { keccak_256 } from "@noble/hashes/sha3.js";

const WALRUS_AGGREGATOR = "https://aggregator.walrus-testnet.walrus.space";

function toHex(bytes: Uint8Array): `0x${string}` {
  let out = "0x";
  for (const byte of bytes) out += byte.toString(16).padStart(2, "0");
  return out as `0x${string}`;
}

/**
 * Change exactly one byte of the payload without changing its length: a digit
 * inside a JSON string is incremented, or a letter changes case. The result is
 * still valid JSON, so the only difference between the original blob and the
 * edited payload is that single byte.
 */
function tamperOneByte(text: string): string {
  const chars = [...text];
  let inString = false;
  let escaped = false;
  for (let i = 0; i < chars.length; i += 1) {
    const ch = chars[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === "\\") {
      escaped = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (!inString) continue;
    if (/[0-9]/.test(ch)) {
      chars[i] = ch === "9" ? "8" : String(Number(ch) + 1);
      return chars.join("");
    }
    if (/[a-zA-Z]/.test(ch)) {
      chars[i] = ch === ch.toUpperCase() ? ch.toLowerCase() : ch.toUpperCase();
      return chars.join("");
    }
  }
  if (chars.length === 0) return text;
  const last = chars.length - 1;
  chars[last] = chars[last] === "}" ? "]" : "}";
  return chars.join("");
}

export function TamperLab({
  blobId,
  arcEvidenceHash,
}: {
  blobId: string;
  arcEvidenceHash: string;
}) {
  const [state, setState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const [originalText, setOriginalText] = useState("");
  const [originalBytes, setOriginalBytes] = useState<Uint8Array | null>(null);
  const [originalHash, setOriginalHash] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [tampered, setTampered] = useState(false);

  const load = useCallback(async () => {
    setState("loading");
    setError(null);
    try {
      const response = await fetch(`${WALRUS_AGGREGATOR}/v1/blobs/${encodeURIComponent(blobId)}`, {
        cache: "no-store",
        mode: "cors",
      });
      if (!response.ok) {
        setError(`Aggregator returned HTTP ${response.status}`);
        setState("error");
        return;
      }
      const bytes = new Uint8Array(await response.arrayBuffer());
      const decoded = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
      setOriginalBytes(bytes);
      setOriginalText(decoded);
      setText(decoded);
      setOriginalHash(toHex(keccak_256(bytes)));
      setTampered(false);
      setState("ready");
    } catch (err) {
      setError(err instanceof Error ? err.message : "The blob could not be fetched.");
      setState("error");
    }
  }, [blobId]);

  useEffect(() => {
    if (!blobId) return;
    void load();
  }, [blobId, load]);

  const computedHash = useMemo(() => {
    if (state !== "ready") return null;
    // The untouched payload is hashed from the bytes the aggregator served, so
    // a decoding round-trip can never invent a mismatch.
    const bytes =
      text === originalText && originalBytes
        ? originalBytes
        : new TextEncoder().encode(text);
    return toHex(keccak_256(bytes));
  }, [text, originalText, originalBytes, state]);

  const matches =
    computedHash !== null &&
    arcEvidenceHash.length > 2 &&
    computedHash.toLowerCase() === arcEvidenceHash.toLowerCase();

  const probes = useMemo(() => {
    if (state !== "ready" || !originalBytes) return [];
    const encoder = new TextEncoder();
    const extension = new Uint8Array(originalBytes.length + 1);
    extension.set(originalBytes);
    extension[extension.length - 1] = 0x20;
    const brace = originalText.indexOf("{");
    const reformatted = encoder.encode(
      brace >= 0
        ? `${originalText.slice(0, brace + 1)} ${originalText.slice(brace + 1)}`
        : `${originalText} `,
    );

    const candidates = [
      {
        id: "control",
        name: "Control: pristine preimage",
        attack: "No change. This row must match, or the harness cannot be trusted.",
        expected: true,
        bytes: originalBytes,
      },
      {
        id: "substitution",
        name: "Single-byte substitution",
        attack: "One character changed inside a JSON string, same length.",
        expected: false,
        bytes: encoder.encode(tamperOneByte(originalText)),
      },
      {
        id: "truncation",
        name: "One-byte truncation",
        attack: "The final byte is removed.",
        expected: false,
        bytes: originalBytes.slice(0, -1),
      },
      {
        id: "extension",
        name: "One-byte extension",
        attack: "A single trailing space is appended.",
        expected: false,
        bytes: extension,
      },
      {
        id: "reformat",
        name: "Whitespace injection",
        attack: "One space after the opening brace. Same JSON value, different bytes.",
        expected: false,
        bytes: reformatted,
      },
    ];

    return candidates.map((probe) => {
      const hash = toHex(keccak_256(probe.bytes));
      const rowMatches =
        arcEvidenceHash.length > 2 && hash.toLowerCase() === arcEvidenceHash.toLowerCase();
      return {
        ...probe,
        matches: rowMatches,
        asExpected: probe.expected ? rowMatches : !rowMatches,
      };
    });
  }, [state, originalBytes, originalText, arcEvidenceHash]);

  const control = probes[0] ?? null;
  const attacks = probes.slice(1);
  const attacksRefused = attacks.filter((probe) => probe.asExpected).length;

  const edited = text !== originalText;
  const byteDelta = useMemo(() => {
    if (!edited || !originalBytes) return 0;
    return new TextEncoder().encode(text).length - originalBytes.length;
  }, [edited, text, originalBytes]);

  if (!blobId) return null;

  return (
    <section className="tamper-lab" id="tamper" aria-label="Tamper lab">
      <header className="tamper-head">
        <div>
          <h2>Tamper lab</h2>
          <p>
            Five probes run locally against the fetched blob. The first is a control that must
            match; the rest change one thing and must not. Then edit the payload yourself and watch
            the locally computed <span className="mono">keccak256</span> stop matching the immutable
            commitment on Arc.
          </p>
        </div>
        <span
          className={`tamper-verdict${
            state === "ready" ? (matches ? " is-match" : " is-mismatch") : ""
          }`}
        >
          {state === "loading"
            ? "Loading"
            : state === "error"
              ? "Unavailable"
              : matches
                ? "Verified match"
                : "HASH_MISMATCH"}
        </span>
      </header>

      <div className="tamper-body">
        {state === "loading" ? (
          <p className="hint">Fetching the blob from the Walrus aggregator…</p>
        ) : null}

        {state === "error" ? (
          <>
            <p className="error-text">{error}</p>
            <button type="button" className="btn btn-sm" onClick={() => void load()}>
              Retry fetch
            </button>
          </>
        ) : null}

        {state === "ready" ? (
          <>
            <div className="tamper-matrix">
              <div className="tamper-matrix-head">
                <span className="tamper-matrix-title">Attack matrix</span>
                <span className="tamper-score mono">
                  {control
                    ? control.matches
                      ? `${attacksRefused} / ${attacks.length} attacks refused · control passed`
                      : "Control failed · attacks not scored"
                    : "Computing"}
                </span>
              </div>
              <ol className="tamper-probes">
                {probes.map((probe) => (
                  <li
                    key={probe.id}
                    className={`tamper-probe${probe.asExpected ? " is-pass" : " is-fail"}`}
                  >
                    <span className="tamper-probe-mark" aria-hidden="true">
                      {probe.asExpected ? "✓" : "×"}
                    </span>
                    <span className="tamper-probe-name">{probe.name}</span>
                    <span className="tamper-probe-attack">{probe.attack}</span>
                    <span className="tamper-probe-values mono">
                      expected {probe.expected ? "Match" : "Mismatch"} · observed{" "}
                      {probe.matches ? "Match" : "Mismatch"}
                    </span>
                  </li>
                ))}
              </ol>
            </div>

            <p className="hint tamper-matrix-note">
              {control && !control.matches
                ? "The control row failed, so the attack rows are not scored. This item's commitment already disagrees with its preimage."
                : "Every row is hashed in this browser from the bytes the aggregator serves. The control proves the harness can produce a match; the attack rows prove that changed bytes cannot."}
            </p>

            <h3 className="tamper-subhead">Edit the payload yourself</h3>

            <textarea
              className="tamper-textarea"
              aria-label="Walrus payload, editable"
              spellCheck={false}
              value={text}
              onChange={(event) => {
                setText(event.target.value);
                setTampered(event.target.value !== originalText);
              }}
            />

            <div className="tamper-actions">
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setText(tamperOneByte(originalText));
                  setTampered(true);
                }}
                disabled={tampered}
              >
                Simulate one-byte tamper
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setText(originalText);
                  setTampered(false);
                }}
                disabled={!edited}
              >
                Reset to original
              </button>
              <span className="hint" style={{ margin: 0, alignSelf: "center" }}>
                {edited
                  ? `payload edited${byteDelta === 0 ? " (same length)" : ` (${byteDelta > 0 ? "+" : ""}${byteDelta} bytes)`}`
                  : "payload is byte-identical to the blob on Walrus"}
              </span>
            </div>

            <dl className="tamper-meta">
              <div>
                <dt>Arc commitment</dt>
                <dd>{arcEvidenceHash}</dd>
              </div>
              <div>
                <dt>Computed in this browser</dt>
                <dd>{computedHash}</dd>
              </div>
              <div>
                <dt>Original blob hash</dt>
                <dd>{originalHash}</dd>
              </div>
              <div>
                <dt>Blob</dt>
                <dd>
                  {blobId} · {originalBytes?.length.toLocaleString("en-US") ?? "n/a"} bytes
                </dd>
              </div>
            </dl>

            <p className="hint">
              {matches
                ? "The edited payload still hashes to the value committed on Arc. This blob is unmodified."
                : "The edited payload does not hash to the Arc commitment. The chain still holds the original hash, so the edited bytes are provably not the published evidence."}
            </p>
          </>
        ) : null}
      </div>
    </section>
  );
}
