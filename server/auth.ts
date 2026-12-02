// Simple shared-password login. The password lives in the APP_PASSWORD secret.
// Session cookie = "<expiryMs>.<hmac>", signed with a key derived from APP_PASSWORD,
// so changing the password logs everyone out.
import { bad, getCookie, type Env } from "./http";

export const COOKIE = "mk_session";
const DAYS = 30;
const enc = new TextEncoder();

async function key(password: string) {
  return crypto.subtle.importKey("raw", enc.encode("meja-kerja:" + password), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
}

const toHex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

async function sign(password: string, data: string) {
  return toHex(await crypto.subtle.sign("HMAC", await key(password), enc.encode(data)));
}

export async function passwordMatches(env: Env, input: string) {
  if (!env.APP_PASSWORD) return false;
  // compare HMACs so timing does not leak the password length
  return safeEqual(await sign(env.APP_PASSWORD, input), await sign(env.APP_PASSWORD, env.APP_PASSWORD));
}

export async function sessionCookie(env: Env, secure: boolean) {
  const exp = String(Date.now() + DAYS * 86400_000);
  const value = `${exp}.${await sign(env.APP_PASSWORD!, exp)}`;
  return `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${DAYS * 86400}${secure ? "; Secure" : ""}`;
}

export const clearCookie = `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;

export async function isAuthed(req: Request, env: Env) {
  if (!env.APP_PASSWORD) return false;
  const raw = getCookie(req, COOKIE);
  if (!raw) return false;
  const [exp, sig] = raw.split(".");
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  return safeEqual(sig, await sign(env.APP_PASSWORD, exp));
}

/** Returns a 401 response when the request is not logged in, otherwise null. */
export async function guard(req: Request, env: Env) {
  return (await isAuthed(req, env)) ? null : bad("Silakan masuk dulu.", 401);
}
