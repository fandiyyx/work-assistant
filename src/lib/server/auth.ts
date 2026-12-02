// Simple shared-password login. The password lives in the APP_PASSWORD secret.
// Session cookie = "<expiryMs>.<hmac>", signed with a key derived from APP_PASSWORD,
// so changing the password logs everyone out.
import { cookies } from "next/headers";
import { getEnv, bad } from "./db";

export const COOKIE = "mk_session";
const DAYS = 30;

const enc = new TextEncoder();

async function key(password: string) {
  return crypto.subtle.importKey(
    "raw",
    enc.encode("meja-kerja:" + password),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

function toHex(buf: ArrayBuffer) {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

export async function makeToken(password: string) {
  const exp = String(Date.now() + DAYS * 86400_000);
  const sig = toHex(await crypto.subtle.sign("HMAC", await key(password), enc.encode(exp)));
  return { value: `${exp}.${sig}`, maxAge: DAYS * 86400 };
}

export async function checkPassword(input: string) {
  const { APP_PASSWORD } = await getEnv();
  if (!APP_PASSWORD) return { ok: false as const, reason: "not_configured" as const };
  // compare HMACs so timing does not leak the password length
  const k = await key(APP_PASSWORD);
  const a = toHex(await crypto.subtle.sign("HMAC", k, enc.encode(input)));
  const b = toHex(await crypto.subtle.sign("HMAC", k, enc.encode(APP_PASSWORD)));
  return safeEqual(a, b) ? { ok: true as const, password: APP_PASSWORD } : { ok: false as const, reason: "wrong" as const };
}

export async function isAuthed() {
  const { APP_PASSWORD } = await getEnv();
  if (!APP_PASSWORD) return false;
  const raw = (await cookies()).get(COOKIE)?.value;
  if (!raw) return false;
  const [exp, sig] = raw.split(".");
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  const expect = toHex(await crypto.subtle.sign("HMAC", await key(APP_PASSWORD), enc.encode(exp)));
  return safeEqual(sig, expect);
}

/** Returns a 401 response when the request is not logged in, otherwise null. */
export async function guard() {
  return (await isAuthed()) ? null : bad("Silakan masuk dulu.", 401);
}
