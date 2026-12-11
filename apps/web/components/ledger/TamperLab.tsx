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
            The payload below is fetched from the Walrus aggregator in this browser. Edit one
            character and watch the locally computed <span className="mono">keccak256</span> stop
            matching the immutable commitment on Arc.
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
