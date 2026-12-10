import { keccak_256 } from "@noble/hashes/sha3.js";

export function keccak256(bytes: Uint8Array): `0x${string}` {
  return `0x${Buffer.from(keccak_256(bytes)).toString("hex")}`;
}

export function keccak256Utf8(text: string): `0x${string}` {
  return keccak256(new TextEncoder().encode(text));
}
