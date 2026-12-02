import { guard } from "@/lib/server/auth";
import { bad, json, readJson } from "@/lib/server/db";
import { KEYS, safely, update } from "@/lib/server/store";

// Set (value 1 / 0.5 / 0) or clear (value null) a manual day value.
export async function PUT(req: Request) {
  const denied = await guard();
  if (denied) return denied;
  const b = await readJson<{ person_key?: string; date?: string; value?: number | null }>(req);
  const person = String(b?.person_key ?? "").slice(0, 80);
  const date = String(b?.date ?? "");
  if (!person || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return bad("Data tidak valid.");
  const clear = b?.value === null || b?.value === undefined;
  if (!clear && ![0, 0.5, 1].includes(Number(b?.value))) return bad("Nilai harus 1, 0.5 atau 0.");
  return safely(async () => {
    await update<Record<string, number>>(KEYS.overrides, {}, (ov) => {
      const k = `${person}|${date}`;
      if (clear) delete ov[k];
      else ov[k] = Number(b?.value);
      return ov;
    });
    return json({ ok: true });
  });
}
