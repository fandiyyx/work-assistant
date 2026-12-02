import { cookies } from "next/headers";
import { COOKIE, checkPassword, isAuthed, makeToken } from "@/lib/server/auth";
import { bad, getEnv, json, readJson } from "@/lib/server/db";

export async function GET() {
  const { APP_PASSWORD } = await getEnv();
  return json({ configured: !!APP_PASSWORD, authed: await isAuthed() });
}

export async function POST(req: Request) {
  const body = await readJson<{ password?: string }>(req);
  const res = await checkPassword(String(body?.password ?? ""));
  if (!res.ok) {
    if (res.reason === "not_configured") return bad("APP_PASSWORD belum diatur di Cloudflare.", 503);
    await new Promise((r) => setTimeout(r, 600)); // slow down guessing
    return bad("Kata sandi salah.", 401);
  }
  const t = await makeToken(res.password);
  (await cookies()).set(COOKIE, t.value, {
    httpOnly: true,
    secure: new URL(req.url).protocol === "https:",
    sameSite: "lax",
    path: "/",
    maxAge: t.maxAge,
  });
  return json({ authed: true });
}

export async function DELETE() {
  (await cookies()).delete(COOKIE);
  return json({ authed: false });
}
