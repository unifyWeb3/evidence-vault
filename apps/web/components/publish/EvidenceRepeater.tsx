"use client";

import { useState } from "react";
import type { EvidenceDraft } from "./usePublishPipeline";

const KINDS: Array<{ value: EvidenceDraft["kind"]; label: string }> = [
  { value: "onchain-receipt", label: "On-chain receipt" },
  { value: "document", label: "Document" },
  { value: "dataset", label: "Dataset" },
  { value: "url", label: "URL" },
];

export function EvidenceRepeater({
  items,
  onChange,
}: {
  items: EvidenceDraft[];
  onChange: (items: EvidenceDraft[]) => void;
}) {
  function update(index: number, patch: Partial<EvidenceDraft>) {
    const next = items.map((item, i) => (i === index ? { ...item, ...patch } : item));
    onChange(next);
  }

  function move(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= items.length) return;
    const next = [...items];
    const [row] = next.splice(index, 1);
    next.splice(target, 0, row);
    onChange(next);
  }

  function remove(index: number) {
    onChange(items.filter((_, i) => i !== index));
  }

  function add() {
    onChange([
      ...items,
      {
        kind: "onchain-receipt",
        source: "",
        url: "",
        observedAt: new Date().toISOString(),
        finding: "",
        payload: "",
      },
    ]);
  }

  return (
    <div>
      {items.map((item, index) => (
        <div className="evidence-row" key={index}>
          <div className="evidence-row-head">
            <span className="idx">
              EV-{String(index + 1).padStart(2, "0")}
            </span>
            <div className="row-actions">
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => move(index, -1)}
                disabled={index === 0}
                aria-label={`Move evidence ${index + 1} up`}
              >
                Up
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => move(index, 1)}
                disabled={index === items.length - 1}
                aria-label={`Move evidence ${index + 1} down`}
              >
                Down
              </button>
              <button
                type="button"
                className="btn btn-sm btn-danger"
                onClick={() => remove(index)}
                disabled={items.length === 1}
                aria-label={`Remove evidence ${index + 1}`}
              >
                Remove
              </button>
            </div>
          </div>

          <div className="grid-2">
            <div className="field">
              <label htmlFor={`kind-${index}`}>Kind</label>
              <select
                id={`kind-${index}`}
                className="select"
                value={item.kind}
                onChange={(event) =>
                  update(index, { kind: event.target.value as EvidenceDraft["kind"] })
                }
              >
                {KINDS.map((kind) => (
                  <option key={kind.value} value={kind.value}>
                    {kind.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor={`observed-${index}`}>Observed at (UTC)</label>
              <input
                id={`observed-${index}`}
                className="input mono"
                value={item.observedAt}
                onChange={(event) => update(index, { observedAt: event.target.value })}
              />
            </div>
          </div>

          <div className="field">
            <label htmlFor={`source-${index}`}>Source</label>
            <input
              id={`source-${index}`}
              className="input"
              placeholder="Arc testnet RPC, research desk, dataset name…"
              value={item.source}
              onChange={(event) => update(index, { source: event.target.value })}
            />
          </div>

          <div className="field">
            <label htmlFor={`url-${index}`}>URL (optional, https only)</label>
            <input
              id={`url-${index}`}
              className="input mono"
              placeholder="https://…"
              value={item.url}
              onChange={(event) => update(index, { url: event.target.value })}
            />
          </div>

          <div className="field">
            <label htmlFor={`finding-${index}`}>Finding</label>
            <textarea
              id={`finding-${index}`}
              className="textarea"
              value={item.finding}
              onChange={(event) => update(index, { finding: event.target.value })}
            />
          </div>

          <div className="field">
            <label htmlFor={`payload-${index}`}>JSON payload (optional, max 32 KB)</label>
            <textarea
              id={`payload-${index}`}
              className="textarea"
              style={{ minHeight: 70 }}
              placeholder='{"transactionHash":"0x…"}'
              value={item.payload}
              onChange={(event) => update(index, { payload: event.target.value })}
            />
          </div>
        </div>
      ))}

      <button type="button" className="btn" onClick={add} disabled={items.length >= 20}>
        Add evidence item
      </button>
      <p className="hint">Order is part of the hash. Reordering changes the commitment.</p>
    </div>
  );
}
