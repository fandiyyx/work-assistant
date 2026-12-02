import { guard } from "@/lib/server/auth";
import { bad, getDB, json, readJson } from "@/lib/server/db";

const ALLOWED = new Set(["jam", "siang", "pulang", "qrNo", "qrLabel", "tdLastCat"]);

export async function PUT(req: Request) {
  const denied = await guard();
  if (denied) return denied;
  const b = await readJson<{ key?: string; value?: string | null }>(req);
  const key = String(b?.key ?? "");
  if (!ALLOWED.has(key)) return bad("Pengaturan tidak dikenal.");
  const db = await getDB();
  if (b?.value === null || b?.value === "") {
    await db.prepare("DELETE FROM settings WHERE key = ?").bind(key).run();
  } else {
    await db
      .prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
      .bind(key, String(b?.value).slice(0, 300))
      .run();
  }
  return json({ ok: true });
}
