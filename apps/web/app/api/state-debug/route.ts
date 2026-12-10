import { NextResponse } from "next/server";
import fs from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { get as blobGet, head as blobHead } from "@vercel/blob";
import { ensureHydrated, remoteStateEnabled } from "@/lib/persistence";
import { dbFilePath, listDrafts, listItems } from "@/lib/db";
import { getSession } from "@/lib/session";

export const dynamic = "force-dynamic";

const SNAPSHOT_PATH = "evidence-vault/state/evidence-vault.db";

export async function GET(req: Request) {
  const session = getSession(req);
  if (!session || session.kind !== "publisher") {
    return NextResponse.json({ error: "PUBLISHER_SESSION_REQUIRED" }, { status: 403 });
  }

  const file = dbFilePath();
  const local = fs.existsSync(file)
    ? { size: fs.statSync(file).size, mtime: fs.statSync(file).mtimeMs }
    : null;

  let headInfo: { size: number; uploadedAt: string } | null = null;
  try {
    const info = await blobHead(SNAPSHOT_PATH, { token: process.env.BLOB_READ_WRITE_TOKEN });
    headInfo = { size: info.size, uploadedAt: new Date(info.uploadedAt).toISOString() };
  } catch (error) {
    headInfo = { size: -1, uploadedAt: error instanceof Error ? error.message : "head failed" };
  }

  let download: Record<string, unknown> = {};
  try {
    const blob = await blobGet(SNAPSHOT_PATH, {
      access: "private",
      token: process.env.BLOB_READ_WRITE_TOKEN,
      useCache: false,
    });
    if (blob?.statusCode === 200) {
      const bytes = new Uint8Array(await new Response(blob.stream).arrayBuffer());
      const temp = "/tmp/state-debug.db";
      fs.writeFileSync(temp, bytes);
      const db = new DatabaseSync(temp, { readOnly: true });
      const drafts = db.prepare("SELECT id, status, item_id FROM drafts ORDER BY created_at").all();
      const items = db.prepare("SELECT item_id FROM items ORDER BY item_id").all();
      db.close();
      download = {
        status: blob.statusCode,
        bytes: bytes.length,
        uploadedAt: new Date(blob.blob.uploadedAt).toISOString(),
        etag: blob.blob.etag,
        items,
        drafts,
      };
    } else {
      download = { status: blob?.statusCode ?? "none" };
    }
  } catch (error) {
    download = { error: error instanceof Error ? error.message : "download failed" };
  }

  const before = { items: listItems().map((i) => i.item_id), drafts: listDrafts().length };
  let hydrateError: string | null = null;
  try {
    await ensureHydrated();
  } catch (error) {
    hydrateError = error instanceof Error ? error.message : "ensureHydrated failed";
  }
  const after = { items: listItems().map((i) => i.item_id), drafts: listDrafts().length };

  return NextResponse.json({
    dataDir: process.env.DATA_DIR ?? null,
    remoteStateEnabled: remoteStateEnabled(),
    file,
    local,
    headInfo,
    download,
    database: { before, after },
    hydrateError,
  });
}
