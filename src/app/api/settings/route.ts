import { guard } from "@/lib/server/auth";
import { bad, json, readJson } from "@/lib/server/db";
import { KEYS, safely, update } from "@/lib/server/store";

const ALLOWED = new Set(["jam", "siang", "pulang", "qrNo", "qrLabel", "tdLastCat"]);

export async function PUT(req: Request) {
  const denied = await guard();
  if (denied) return denied;
  const b = await readJson<{ key?: string; value?: string | null }>(req);
  const key = String(b?.key ?? "");
  if (!ALLOWED.has(key)) return bad("Pengaturan tidak dikenal.");
  return safely(async () => {
    await update<Record<string, string>>(KEYS.settings, {}, (s) => {
      if (b?.value === null || b?.value === "") delete s[key];
      else s[key] = String(b?.value).slice(0, 300);
      return s;
    });
    return json({ ok: true });
  });
}
