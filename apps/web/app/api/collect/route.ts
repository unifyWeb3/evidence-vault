import { NextResponse } from "next/server";
import { canPublish, getSession } from "@/lib/session";
import { collectLiveEvidence, CollectorError, type LiveTarget } from "@/lib/collector";
import { parseDraftInput, ValidationError } from "@/lib/validation";
import { createDraftRecord } from "@/lib/drafts";
import { ensureHydrated, flushState } from "@/lib/persistence";
import { prepareEvidence } from "@/lib/jobs/publish";
import { EVIDENCE_CATEGORIES, type EvidenceCategory } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const TARGET_TYPES = new Set(["arc-tx", "arc-address", "url"]);

function parseTargets(value: unknown): LiveTarget[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new CollectorError("TARGET_REQUIRED", "Add at least one live target");
  }
  return value.map((raw, index) => {
    if (!raw || typeof raw !== "object") {
      throw new CollectorError("TARGET_INVALID", `Target ${index + 1} must be an object`);
    }
    const entry = raw as Record<string, unknown>;
    const type = String(entry.type ?? "");
    const target = String(entry.value ?? "").trim();
    if (!TARGET_TYPES.has(type)) {
      throw new CollectorError("TARGET_INVALID", `Target ${index + 1} has an unknown type`);
    }
    if (target.length === 0 || target.length > 1000) {
      throw new CollectorError("TARGET_INVALID", `Target ${index + 1} is empty or too long`);
    }
    return { type: type as LiveTarget["type"], value: target };
  });
}

function parseCategory(value: unknown): EvidenceCategory | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  const text = String(value);
  if (!(EVIDENCE_CATEGORIES as readonly string[]).includes(text)) {
    throw new CollectorError("CATEGORY_INVALID", `Unknown category: ${text}`);
  }
  return text as EvidenceCategory;
}

export async function POST(req: Request) {
  await ensureHydrated();
  const session = getSession(req);
  const walletMode = Boolean(session && session.kind === "wallet");
  if (!session || (!canPublish(session) && !walletMode)) {
    return NextResponse.json({ error: "PUBLISHER_SESSION_REQUIRED" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
  }
  const input = body as Record<string, unknown>;

  try {
    const targets = parseTargets(input.targets);
    const { draft, sources } = await collectLiveEvidence({
      displayName: typeof input.displayName === "string" ? input.displayName : undefined,
      title: String(input.title ?? "").trim(),
      claim: String(input.claim ?? input.title ?? "").trim(),
      thesisBody: String(input.thesisBody ?? "").trim(),
      unlockPrice6: String(input.unlockPrice6 ?? "").trim(),
      horizon: typeof input.horizon === "string" && input.horizon.length > 0 ? input.horizon : undefined,
      confidenceBps:
        input.confidenceBps === undefined || input.confidenceBps === ""
          ? undefined
          : Number(input.confidenceBps),
      category: parseCategory(input.category),
      targets,
    });

    const parsed = parseDraftInput(draft);
    const { draftId, thesisHash } = createDraftRecord(parsed, session.address);
    await flushState();

    // Wallet mode stops before the Arc call: the evidence is pinned on Walrus
    // and the exact commit arguments are returned so the publisher's wallet can
    // sign `publishItem` itself.
    if (walletMode) {
      const commit = await prepareEvidence(draftId);
      return NextResponse.json(
        {
          draftId,
          thesisHash,
          unlockPrice6: parsed.unlockPrice6,
          category: parsed.category,
          sources,
          capturedAt: new Date().toISOString(),
          commit,
          pollUrl: `/api/publish/${draftId}`,
        },
        { status: 201 },
      );
    }

    return NextResponse.json(
      {
        draftId,
        thesisHash,
        unlockPrice6: parsed.unlockPrice6,
        category: parsed.category,
        sources,
        capturedAt: new Date().toISOString(),
        pollUrl: `/api/publish/${draftId}`,
      },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof CollectorError) {
      return NextResponse.json({ error: error.code, message: error.message }, { status: 400 });
    }
    if (error instanceof ValidationError) {
      return NextResponse.json({ error: "VALIDATION_ERROR", message: error.message }, { status: 400 });
    }
    console.error("[collect] failed", error);
    return NextResponse.json(
      { error: "COLLECT_FAILED", message: error instanceof Error ? error.message : "Live capture failed" },
      { status: 500 },
    );
  }
}
