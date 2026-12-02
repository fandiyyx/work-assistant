import { guard } from "@/lib/server/auth";
import { bad, getDB, json, readJson } from "@/lib/server/db";

// Set (value 1 / 0.5 / 0) or clear (value null) a manual day value.
export async function PUT(req: Request) {
  const denied = await guard();
  if (denied) return denied;
  const b = await readJson<{ person_key?: string; date?: string; value?: number | null }>(req);
  const person = String(b?.person_key ?? "").slice(0, 80);
  const date = String(b?.date ?? "");
  if (!person || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return bad("Data tidak valid.");
  const db = await getDB();
  if (b?.value === null || b?.value === undefined) {
    await db.prepare("DELETE FROM overrides WHERE person_key = ? AND date = ?").bind(person, date).run();
  } else if ([0, 0.5, 1].includes(Number(b.value))) {
    await db
      .prepare("INSERT INTO overrides (person_key, date, value) VALUES (?, ?, ?) ON CONFLICT(person_key, date) DO UPDATE SET value = excluded.value")
      .bind(person, date, Number(b.value))
      .run();
  } else return bad("Nilai harus 1, 0.5 atau 0.");
  return json({ ok: true });
}
