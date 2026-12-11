"use client";

import { StatusMark } from "@/components/ui/StatusMark";
import type { PipelineSnapshot, PipelineStep } from "./usePublishPipeline";

function StepState({ state }: { state: PipelineStep["state"] }) {
  if (state === "done") return <StatusMark state="DONE" />;
  if (state === "failed") return <StatusMark state="FAILED" />;
  if (state === "active") return <StatusMark state="ACTIVE" />;
  return <StatusMark state="IDLE" label="WAITING" />;
}

function short(value: unknown, head = 10, tail = 6): string {
  if (typeof value !== "string" || value.length === 0) return "n/a";
  if (value.length <= head + tail + 1) return value;
  return `${value.slice(0, head)}…${value.slice(-tail)}`;
}

export function CommitmentPipeline({ snapshot }: { snapshot: PipelineSnapshot | null }) {
  const steps = snapshot?.steps ?? [];
  const serialize = steps.find((s) => s.id === "serialize");
  const morse = steps.find((s) => s.id === "morse");
  const readback = steps.find((s) => s.id === "readback");
  const arc = steps.find((s) => s.id === "arc");

  return (
    <aside className="pipeline" aria-label="Commitment pipeline">
      <h2>Commitment pipeline</h2>

      <div className="pipeline-step">
        <div className="pipeline-step-head">
          <span className="pipeline-step-title">01 Serialize</span>
          <StepState state={serialize?.state ?? "idle"} />
        </div>
        <ul className="pipeline-sub">
          <li>
            <span>bytes</span>
            <span className="val">
              {typeof serialize?.bytes === "number" ? serialize.bytes.toLocaleString("en-US") : "n/a"}
            </span>
          </li>
          <li>
            <span>keccak</span>
            <span className="val">{short(serialize?.keccak)}</span>
          </li>
        </ul>
      </div>

      <div className="pipeline-step">
        <div className="pipeline-step-head">
          <span className="pipeline-step-title">02 Morse / Walrus</span>
          <StepState state={morse?.state ?? "idle"} />
        </div>
        <ul className="pipeline-sub">
          <li>
            <span>upload</span>
            <span className="val">{morse?.blobId ? `entry ${morse.entryId}` : "n/a"}</span>
          </li>
          <li>
            <span>blob</span>
            <span className="val">{short(morse?.blobId)}</span>
          </li>
          <li>
            <span>sui digest</span>
            <span className="val">{short(morse?.suiDigest, 8, 5)}</span>
          </li>
          <li>
            <span>readback</span>
            <span className="val">
              {readback?.httpStatus ? `HTTP ${readback.httpStatus}` : "n/a"}
            </span>
          </li>
          <li>
            <span>bytes match</span>
            <span className="val">{readback?.matches === true ? "yes" : readback?.matches === false ? "no" : "n/a"}</span>
          </li>
        </ul>
      </div>

      <div className="pipeline-step">
        <div className="pipeline-step-head">
          <span className="pipeline-step-title">03 Arc</span>
          <StepState state={arc?.state ?? "idle"} />
        </div>
        <ul className="pipeline-sub">
          <li>
            <span>broadcast</span>
            <span className="val">{arc?.txHash ? short(arc.txHash, 10, 6) : "n/a"}</span>
          </li>
          <li>
            <span>item</span>
            <span className="val">
              {typeof arc?.itemId === "number" ? `#${arc.itemId}` : "n/a"}
            </span>
          </li>
          <li>
            <span>block</span>
            <span className="val">
              {typeof arc?.blockNumber === "number" ? arc.blockNumber.toLocaleString("en-US") : "n/a"}
            </span>
          </li>
        </ul>
      </div>

      {snapshot?.error ? (
        <div className="pipeline-error">
          {snapshot.error.code}
          {snapshot.error.detail ? `: ${snapshot.error.detail}` : ""}
        </div>
      ) : null}

      {snapshot?.status === "published" && typeof arc?.itemId === "number" ? (
        <div className="pipeline-success">
          Committed on Arc as item #{arc.itemId}. The preimage on Walrus hashes to the value recorded
          on chain.
          <div>
            <a className="btn btn-primary btn-sm" href={`/receipts/${arc.itemId}`}>
              Open receipt
            </a>
          </div>
        </div>
      ) : null}
    </aside>
  );
}
