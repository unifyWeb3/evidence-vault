import crypto from "node:crypto";
import { serverEnv } from "./env";

export type SessionKind = "wallet" | "publisher" | "judge" | "demo-buyer";

export type SessionPayload = {
  address: `0x${string}`;
  kind: SessionKind;
  iat: number;
  exp: number;
};

export const SESSION_COOKIE = "ev_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;

function base64url(input: Buffer | string): string {
  return Buffer.from(input).toString("base64url");
}

function sign(value: string, secret: string): string {
  return crypto.createHmac("sha256", secret).update(value).digest("base64url");
}

export function createSession(payload: { address: `0x${string}`; kind: SessionKind }): string {
  const now = Math.floor(Date.now() / 1000);
  const body: SessionPayload = {
    address: payload.address.toLowerCase() as `0x${string}`,
    kind: payload.kind,
    iat: now,
    exp: now + SESSION_TTL_SECONDS,
  };
  const encoded = base64url(JSON.stringify(body));
  return `${encoded}.${sign(encoded, serverEnv.sessionSecret)}`;
}

export function verifySession(token: string | undefined): SessionPayload | null {
  if (!token) return null;
  const [encoded, signature] = token.split(".");
  if (!encoded || !signature) return null;
  const expected = sign(encoded, serverEnv.sessionSecret);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as SessionPayload;
    if (typeof payload.address !== "string" || typeof payload.exp !== "number") return null;
    if (payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

export function readCookie(req: Request, name: string): string | undefined {
  const header = req.headers.get("cookie");
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return undefined;
}

export function getSession(req: Request): SessionPayload | null {
  return verifySession(readCookie(req, SESSION_COOKIE));
}

/**
 * Sessions allowed to publish through the custodial publisher key: the
 * passphrase-gated publisher and the one-click Judge Demo Mode.
 */
export function canPublish(session: SessionPayload | null): session is SessionPayload {
  return Boolean(session && (session.kind === "publisher" || session.kind === "judge"));
}

export function sessionCookie(token: string): string {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_TTL_SECONDS}${secure}`;
}

export function clearSessionCookie(): string {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

export function safeEqual(a: string, b: string): boolean {
  const ha = crypto.createHash("sha256").update(a).digest();
  const hb = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

const NONCE_TTL_SECONDS = 10 * 60;

export type NoncePayload = {
  address: `0x${string}`;
  nonce: string;
  issuedAt: string;
  exp: number;
};

export function createNonce(address: `0x${string}`): { token: string; payload: NoncePayload } {
  const payload: NoncePayload = {
    address: address.toLowerCase() as `0x${string}`,
    nonce: crypto.randomBytes(16).toString("hex"),
    issuedAt: new Date().toISOString(),
    exp: Math.floor(Date.now() / 1000) + NONCE_TTL_SECONDS,
  };
  const encoded = base64url(JSON.stringify(payload));
  return { token: `${encoded}.${sign(encoded, serverEnv.sessionSecret)}`, payload };
}

export function readNonce(token: string): NoncePayload | null {
  const [encoded, signature] = token.split(".");
  if (!encoded || !signature) return null;
  const expected = sign(encoded, serverEnv.sessionSecret);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as NoncePayload;
    if (typeof payload.exp !== "number" || payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

export function signInMessage(address: `0x${string}`, nonce: string, issuedAt: string): string {
  return [
    "Evidence Vault wants you to sign in with your wallet:",
    address.toLowerCase(),
    "",
    "This signature proves control of the wallet. It does not move funds or publish anything.",
    "",
    `Nonce: ${nonce}`,
    `Issued At: ${issuedAt}`,
  ].join("\n");
}

export function thesisKey(): Buffer {
  const key = Buffer.from(serverEnv.thesisEncKey, "base64");
  if (key.length !== 32) {
    throw new Error("THESIS_ENC_KEY must be 32 bytes encoded as base64");
  }
  return key;
}

export function encryptThesis(plaintext: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", thesisKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1.${iv.toString("base64url")}.${tag.toString("base64url")}.${ciphertext.toString("base64url")}`;
}

export function decryptThesis(encoded: string): string {
  const [version, ivB64, tagB64, ciphertextB64] = encoded.split(".");
  if (version !== "v1" || !ivB64 || !tagB64 || !ciphertextB64) {
    throw new Error("Unknown thesis ciphertext format");
  }
  const decipher = crypto.createDecipheriv("aes-256-gcm", thesisKey(), Buffer.from(ivB64, "base64url"));
  decipher.setAuthTag(Buffer.from(tagB64, "base64url"));
  const plaintext = Buffer.concat([
    decipher.update(Buffer.from(ciphertextB64, "base64url")),
    decipher.final(),
  ]);
  return plaintext.toString("utf8");
}
