// Login with one shared password.
//
// Where the password comes from, in order:
//   1. data/auth.json in R2 — created from the app (first-run setup or Pengaturan → Kata sandi),
//      stored as a PBKDF2-SHA256 hash, never in plain text.
//   2. The optional APP_PASSWORD variable of the Pages project (fallback / emergency reset:
//      delete data/auth.json in R2 and the variable is used again).
//   3. Neither: the app shows the "create password" screen.
//
// Session cookie = "<expiryMs>.<hmac>", signed with a key derived from the current credential,
// so changing the password logs every device out.
import { bad, getCookie, type Env } from "./http";
import { KEYS, getJSON, putJSON } from "./store";

export const COOKIE = "mk_session";
const DAYS = 30;
const ITER = 100_000; // maximum PBKDF2 iterations allowed on Cloudflare
const enc = new TextEncoder();

type Stored = { v: 1; salt: string; hash: string; iter: number; updated: string };
type Cred = { kind: "stored"; rec: Stored } | { kind: "env"; pw: string } | null;

const toHex = (buf: ArrayBuffer | Uint8Array) =>
  [...(buf instanceof Uint8Array ? buf : new Uint8Array(buf))].map((b) => b.toString(16).padStart(2, "0")).join("");
const fromHex = (h: string) => new Uint8Array((h.match(/../g) || []).map((x) => parseInt(x, 16)));

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

async function hmac(secret: string, data: string) {
  const k = await crypto.subtle.importKey("raw", enc.encode("meja-kerja:" + secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return toHex(await crypto.subtle.sign("HMAC", k, enc.encode(data)));
}

async function pbkdf2(password: string, salt: Uint8Array, iter: number) {
  const k = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  return toHex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: iter }, k, 256));
}

async function credential(env: Env): Promise<Cred> {
  const rec = await getJSON<Stored | null>(env.BUCKET, KEYS.auth, null);
  if (rec?.hash && rec.salt) return { kind: "stored", rec };
  if (env.APP_PASSWORD) return { kind: "env", pw: env.APP_PASSWORD };
  return null;
}

const signingSecret = (c: NonNullable<Cred>) => (c.kind === "stored" ? c.rec.hash : c.pw);

export async function isConfigured(env: Env) {
  return (await credential(env)) !== null;
}

export async function passwordMatches(env: Env, input: string) {
  const c = await credential(env);
  if (!c) return false;
  if (c.kind === "stored") return safeEqual(await pbkdf2(input, fromHex(c.rec.salt), c.rec.iter), c.rec.hash);
  // compare HMACs so timing does not leak the password length
  return safeEqual(await hmac(c.pw, input), await hmac(c.pw, c.pw));
}

export const passwordProblem = (pw: string) => (pw.length < 6 ? "Kata sandi minimal 6 karakter." : pw.length > 200 ? "Kata sandi terlalu panjang." : null);

export async function savePassword(env: Env, password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const rec: Stored = { v: 1, salt: toHex(salt), hash: await pbkdf2(password, salt, ITER), iter: ITER, updated: new Date().toISOString() };
  await putJSON(env.BUCKET, KEYS.auth, rec);
}

export async function sessionCookie(env: Env, secure: boolean) {
  const c = await credential(env);
  if (!c) throw new Error("no credential");
  const exp = String(Date.now() + DAYS * 86400_000);
  const value = `${exp}.${await hmac(signingSecret(c), exp)}`;
  return `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${DAYS * 86400}${secure ? "; Secure" : ""}`;
}

export const clearCookie = `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;

export async function isAuthed(req: Request, env: Env) {
  const raw = getCookie(req, COOKIE);
  if (!raw) return false;
  const [exp, sig] = raw.split(".");
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  const c = await credential(env);
  return !!c && safeEqual(sig, await hmac(signingSecret(c), exp));
}

/** Returns a 401 response when the request is not logged in, otherwise null. */
export async function guard(req: Request, env: Env) {
  return (await isAuthed(req, env)) ? null : bad("Silakan masuk dulu.", 401);
}
