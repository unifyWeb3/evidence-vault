#!/usr/bin/env node
/**
 * Build the clean submission archive.
 *
 * The archive contains the public source tree and the safe demo fixtures. It
 * excludes every secret, the local database, retained preimages, build output,
 * dependencies, and the Vercel project metadata.
 *
 * Usage: node scripts/build-submission-archive.mjs [output.tar.gz]
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const output = path.resolve(root, process.argv[2] ?? "../evidence-vault-submission.tar.gz");
const stage = "/tmp/opencode/submission-stage";
const stageRoot = path.join(stage, "evidence-vault");

const EXCLUDES = [
  ".git",
  ".next",
  ".vercel",
  "node_modules",
  ".pnpm-store",
  "contracts/lib",
  "apps/web/data",
  "apps/web/.env.local",
  "apps/web/.env*.local",
  ".env",
  ".env.local",
  "*.log",
  ".DS_Store",
  "coverage",
];

rmSync(stage, { recursive: true, force: true });
mkdirSync(stageRoot, { recursive: true });

const args = ["-a", "--delete"];
for (const pattern of EXCLUDES) args.push("--exclude", pattern);
args.push(`${root}/`, `${stageRoot}/`);
execFileSync("rsync", args, { stdio: "inherit" });

function walk(dir, prefix = "") {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walk(full, rel));
    } else if (entry.isFile()) {
      out.push({ rel, full });
    }
  }
  return out;
}

const files = walk(stageRoot).sort((a, b) => a.rel.localeCompare(b.rel));
const manifest = [
  "# Evidence Vault — submission archive manifest",
  "# path  sha256  bytes",
  ...files.map((file) => {
    const bytes = readFileSync(file.full);
    const sha = createHash("sha256").update(bytes).digest("hex");
    return `${file.rel}  ${sha}  ${statSync(file.full).size}`;
  }),
  "",
].join("\n");
writeFileSync(path.join(stageRoot, "MANIFEST.txt"), manifest);

execFileSync("tar", ["-czf", output, "-C", stage, "evidence-vault"], { stdio: "inherit" });

const listing = execFileSync("tar", ["-tzf", output], { encoding: "utf8" })
  .split("\n")
  .filter(Boolean);
const suspicious = listing.filter((entry) => {
  const name = entry.split("/").pop() ?? "";
  if (name === ".env.example") return false; // placeholders only, safe to ship
  return /(^|\/)(\.env(\.|$)|node_modules|\.next|\.vercel|apps\/web\/data|\.git\/)/.test(entry);
});

console.log(
  JSON.stringify(
    {
      archive: output,
      bytes: statSync(output).size,
      entries: listing.length,
      files: files.length,
      suspiciousEntries: suspicious,
      manifest: "evidence-vault/MANIFEST.txt",
    },
    null,
    2,
  ),
);
if (suspicious.length > 0) process.exit(1);
