import { spawn } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { promises as fsPromises } from "node:fs";
import { serverEnv } from "./env";

const requireFromApp = createRequire(path.join(process.cwd(), "package.json"));

// Never executed. This literal dynamic import lets Next's output file tracer
// discover the Morse CLI and its dependency graph (including the Walrus WASM
// binding) so they are present in a serverless function bundle. The CLI is
// still spawned as a child process by runMorse().
function traceMorsePackage(): Promise<unknown> {
  return import("@arcadiasystems/morse-cli/dist/index.js");
}
void traceMorsePackage;

function cliEntry(): string {
  // pnpm links the package through a symlink in the app's node_modules, which
  // Next's file tracer does not reproduce in the function bundle. Search the
  // pnpm virtual store instead, walking up from the function root.
  let dir = process.cwd();
  for (let depth = 0; depth < 6; depth += 1) {
    const store = path.join(dir, "node_modules", ".pnpm");
    if (fs.existsSync(store)) {
      for (const entry of fs.readdirSync(store)) {
        if (!entry.startsWith("@arcadiasystems+morse-cli@")) continue;
        const candidate = path.join(
          store,
          entry,
          "node_modules",
          "@arcadiasystems",
          "morse-cli",
          "dist",
          "index.js",
        );
        if (fs.existsSync(candidate)) return candidate;
      }
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }

  // Local development, where the app's node_modules link exists.
  const pkgPath = requireFromApp.resolve("@arcadiasystems/morse-cli/package.json");
  return path.join(path.dirname(pkgPath), "dist", "index.js");
}

export type MorseJsonResult = Record<string, unknown>;

export class MorseError extends Error {
  stdout: string;
  stderr: string;
  exitCode: number | null;
  constructor(message: string, stdout: string, stderr: string, exitCode: number | null) {
    super(message);
    this.name = "MorseError";
    this.stdout = stdout;
    this.stderr = stderr;
    this.exitCode = exitCode;
  }
}

function morseEnv(): NodeJS.ProcessEnv {
  const env = { ...process.env };
  env.MORSE_PRIVATE_KEY = serverEnv.morsePrivateKey;
  env.MORSE_NETWORK = serverEnv.morseNetwork;
  env.MORSE_PUBLICATION = serverEnv.morsePublicationId;
  env.MORSE_COLLECTION = serverEnv.morseCollection;
  env.MORSE_WALRUS_UPLOAD_RELAY = "auto";
  env.NO_COLOR = "1";
  delete env.MORSE_PROFILE;
  delete env.MORSE_ADDRESS;
  delete env.MORSE_KEYSTORE_PASSWORD;
  return env;
}

export async function runMorse(args: string[], timeoutMs = 240_000): Promise<MorseJsonResult> {
  const cli = cliEntry();
  return await new Promise<MorseJsonResult>((resolve, reject) => {
    const child = spawn(process.execPath, [cli, ...args], {
      env: morseEnv(),
      stdio: ["ignore", "pipe", "pipe"],
    });

    let stdout = "";
    let stderr = "";
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        child.kill("SIGKILL");
        reject(new MorseError(`Morse CLI timed out after ${timeoutMs}ms`, stdout, stderr, null));
      }
    }, timeoutMs);

    child.stdout.on("data", (chunk: Buffer) => {
      if (stdout.length < 2_000_000) stdout += chunk.toString("utf8");
    });
    child.stderr.on("data", (chunk: Buffer) => {
      if (stderr.length < 200_000) stderr += chunk.toString("utf8");
    });
    child.on("error", (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(new MorseError(error.message, stdout, stderr, null));
    });
    child.on("close", (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (code !== 0) {
        reject(new MorseError(`Morse CLI exited ${code}`, stdout, stderr, code));
        return;
      }
      try {
        resolve(JSON.parse(stdout.trim()) as MorseJsonResult);
      } catch {
        reject(new MorseError("Morse CLI returned invalid JSON", stdout, stderr, code));
      }
    });
  });
}

export type MorseUploadResult = {
  entryId: string;
  revisionId: number;
  blobId: string;
  blobObjectId: string | null;
  suiDigest: string | null;
  gasUsedMist: string | null;
};

function readString(value: unknown): string | null {
  if (typeof value === "string" && value.length > 0) return value;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return null;
}

export async function uploadPreimage(args: {
  entryName: string;
  bytes: Uint8Array;
}): Promise<MorseUploadResult> {
  const tmpDir = await fsPromises.mkdtemp(path.join(os.tmpdir(), "evidence-vault-"));
  const file = path.join(tmpDir, "preimage.json");
  try {
    await fsPromises.writeFile(file, args.bytes, { mode: 0o600 });
    const result = await runMorse([
      "--json",
      "--network",
      serverEnv.morseNetwork,
      "--upload-relay",
      "auto",
      "entry",
      "add",
      args.entryName,
      "--file",
      file,
      "--content-type",
      "application/json",
      "--epochs",
      serverEnv.morseEpochs,
      "-P",
      serverEnv.morsePublicationId,
      "-C",
      serverEnv.morseCollection,
    ]);
    const entryId = readString(result.entryId);
    const blobId = readString(result.blobId);
    if (!entryId || !blobId) {
      throw new Error("Morse CLI response did not include entryId and blobId");
    }
    return {
      entryId,
      revisionId: Number(result.revisionId ?? 0),
      blobId,
      blobObjectId: readString(result.blobObjectId),
      suiDigest: readString(result.digest),
      gasUsedMist: readString(result.gasUsedMist),
    };
  } finally {
    await fsPromises.rm(tmpDir, { recursive: true, force: true });
  }
}

export type MorseReconcileResult = {
  found: boolean;
  entryId?: string;
  revisionId?: number;
  blobObjectId?: string;
  fileName?: string;
};

export async function reconcileEntry(entryName: string): Promise<MorseReconcileResult> {
  const list = await runMorse([
    "--json",
    "--network",
    serverEnv.morseNetwork,
    "entry",
    "list",
    "--all",
    "-P",
    serverEnv.morsePublicationId,
    "-C",
    serverEnv.morseCollection,
  ]);
  const results = Array.isArray(list.results) ? (list.results as Array<Record<string, unknown>>) : [];
  const match = results.find((entry) => entry.name === entryName);
  if (!match) return { found: false };

  const entryId = readString(match.id);
  if (!entryId) return { found: false };

  const detail = await runMorse([
    "--json",
    "--network",
    serverEnv.morseNetwork,
    "entry",
    "get",
    entryId,
    "-P",
    serverEnv.morsePublicationId,
    "-C",
    serverEnv.morseCollection,
  ]);
  const revisions = Array.isArray(detail.revisions) ? (detail.revisions as Array<Record<string, unknown>>) : [];
  const last = revisions[revisions.length - 1];
  const blobRef = last && typeof last.blobRef === "object" ? (last.blobRef as Record<string, unknown>) : null;
  const blobObjectId = blobRef ? readString(blobRef.blobObjectId) : null;
  return {
    found: true,
    entryId,
    revisionId: revisions.length > 0 ? Number(last?.id ?? revisions.length - 1) : 0,
    ...(blobObjectId ? { blobObjectId } : {}),
    fileName: entryName,
  };
}
