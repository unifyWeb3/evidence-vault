#!/usr/bin/env node
/**
 * Record the demo video's metadata into ops/demo/demo.json so the claims
 * registry and the submission sheet can cite the exact file that was recorded.
 *
 * Usage: node scripts/build-demo-meta.mjs [path/to/demo.mp4]
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const target = path.resolve(root, process.argv[2] ?? "ops/demo/evidence-vault-demo.mp4");
const relative = path.relative(root, target);

const probe = JSON.parse(
  execFileSync(
    "ffprobe",
    [
      "-v",
      "error",
      "-show_entries",
      "format=duration,size:stream=codec_type,codec_name,width,height,r_frame_rate,channels,sample_rate",
      "-of",
      "json",
      target,
    ],
    { encoding: "utf8" },
  ),
);

const streams = probe.streams ?? [];
const stream = streams.find((s) => s.codec_type === "video") ?? streams[0] ?? {};
const audio = streams.find((s) => s.codec_type === "audio") ?? null;
const bytes = statSync(target).size;
const sha256 = createHash("sha256").update(readFileSync(target)).digest("hex");
const durationSeconds = Number(Number(probe.format?.duration ?? 0).toFixed(1));

const meta = {
  file: relative,
  bytes,
  sha256,
  durationSeconds,
  width: stream.width ?? null,
  height: stream.height ?? null,
  codec: stream.codec_name ?? null,
  frameRate: stream.r_frame_rate ?? null,
  audio: audio
    ? {
        codec: audio.codec_name ?? null,
        channels: audio.channels ?? null,
        sampleRate: audio.sample_rate ?? null,
      }
    : null,
  recordedAt: new Date().toISOString(),
};

if (!audio) {
  console.error("demo has no audio track; the submission requires narration");
  process.exit(1);
}

if (durationSeconds >= 120) {
  console.error(`demo is ${durationSeconds}s, which is not under the 2:00 limit`);
  process.exit(1);
}

writeFileSync(path.join(root, "ops", "demo", "demo.json"), JSON.stringify(meta, null, 2) + "\n");
console.log(JSON.stringify(meta, null, 2));
