#!/usr/bin/env node
/**
 * Acceptance check 7: a signed-in wallet that has not unlocked the item must
 * receive 403 from the thesis endpoint.
 *
 * Usage: node scripts/acceptance-stranger.mjs <itemId>
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";

const here = path.dirname(fileURLToPath(import.meta.url));
const appDir = path.resolve(here, "..");
const base = process.env.EV_BASE_URL ?? "http://127.0.0.1:3000";

function loadEnv() {
  const file = path.join(appDir, ".env.local");
  if (!existsSync(file)) return;
  for (const raw of readFileSync(file, "utf8").split("\n")) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = value;
  }
}
loadEnv();

const itemId = Number(process.argv[2] ?? 1);
const account = privateKeyToAccount(generatePrivateKey());

const nonceResponse = await fetch(`${base}/api/auth/nonce`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ address: account.address }),
});
const nonce = await nonceResponse.json();
const signature = await account.signMessage({ message: nonce.message });
const verify = await fetch(`${base}/api/auth/verify`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ address: account.address, signature, nonceToken: nonce.nonceToken }),
});
const cookie = verify.headers.get("set-cookie")?.split(";")[0] ?? "";
const thesis = await fetch(`${base}/api/items/${itemId}/thesis`, { headers: { cookie } });
const body = await thesis.json();

const passed = thesis.status === 403 && body.error === "NOT_UNLOCKED";
console.log(
  JSON.stringify(
    {
      check: "7 - unauthorized wallet cannot read the gated thesis",
      passed,
      at: new Date().toISOString(),
      itemId,
      strangerAddress: account.address,
      sessionCreated: verify.status === 200 && cookie.length > 0,
      thesisStatus: thesis.status,
      response: body,
    },
    null,
    2,
  ),
);
process.exit(passed ? 0 : 1);
