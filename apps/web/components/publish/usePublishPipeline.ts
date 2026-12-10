"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_CATEGORY, type EvidenceCategory } from "@/lib/types";

export type EvidenceDraft = {
  kind: "onchain-receipt" | "document" | "dataset" | "url";
  source: string;
  url: string;
  observedAt: string;
  finding: string;
  payload: string;
};

export type PublishFormState = {
  displayName: string;
  title: string;
  category: EvidenceCategory;
  claim: string;
  horizon: string;
  confidenceBps: string;
  thesisBody: string;
  unlockPrice6: string;
  evidence: EvidenceDraft[];
  methodology: string;
  limitations: string;
};

export type PipelineStep = {
  id: string;
  state: "idle" | "active" | "done" | "failed";
  [key: string]: unknown;
};

export type PipelineSnapshot = {
  draftId: string;
  status: string;
  jobStatus: string;
  step: string;
  steps: PipelineStep[];
  error: { code: string; detail: string | null } | null;
};

export const EMPTY_FORM: PublishFormState = {
  displayName: "Evidence Vault research desk",
  title: "",
  category: DEFAULT_CATEGORY,
  claim: "",
  horizon: "",
  confidenceBps: "7000",
  thesisBody: "",
  unlockPrice6: "250000",
  evidence: [
    {
      kind: "onchain-receipt",
      source: "",
      url: "",
      observedAt: new Date().toISOString(),
      finding: "",
      payload: "",
    },
  ],
  methodology: "",
  limitations: "",
};

export function usePublishPipeline() {
  const [snapshot, setSnapshot] = useState<PipelineSnapshot | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const stop = useCallback(() => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  }, []);

  const poll = useCallback(
    async (draftId: string) => {
      try {
        const response = await fetch(`/api/publish/${draftId}`, { cache: "no-store" });
        if (!response.ok) {
          stop();
          return;
        }
        const data = (await response.json()) as PipelineSnapshot;
        setSnapshot(data);
        const terminal = ["published", "upload_failed", "readback_mismatch", "arc_reverted", "link_failed"];
        if (terminal.includes(data.status) || terminal.includes(data.jobStatus)) {
          stop();
          return;
        }
        timer.current = setTimeout(() => void poll(draftId), 1200);
      } catch {
        timer.current = setTimeout(() => void poll(draftId), 2500);
      }
    },
    [stop],
  );

  useEffect(() => stop, [stop]);

  return { snapshot, start: poll, stop, reset: () => setSnapshot(null) };
}

export function splitLines(value: string): string[] {
  return value
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

export function formatUsdc(price6: string): string {
  if (!/^[0-9]+$/.test(price6)) return price6;
  const value = BigInt(price6);
  const whole = value / 1_000_000n;
  const frac = (value % 1_000_000n).toString().padStart(6, "0").replace(/0+$/, "");
  return frac.length > 0 ? `${whole}.${frac}` : `${whole}`;
}

export function useStableCallback<T extends (...args: never[]) => unknown>(fn: T): T {
  const ref = useRef(fn);
  ref.current = fn;
  return useMemo(() => ((...args: never[]) => ref.current(...args)) as T, []);
}
