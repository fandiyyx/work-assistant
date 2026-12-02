import { guard } from "@/lib/server/auth";
import { bad, json, readJson } from "@/lib/server/db";
import { KEYS, safely, update } from "@/lib/server/store";

export async function DELETE(req: Request) {
  const denied = await guard();
  if (denied) return denied;
  const b = await readJson<{ name?: string }>(req);
  const name = String(b?.name ?? "").trim().toLowerCase();
  if (!name) return bad("Nama kategori kosong.");
  return safely(async () => {
    await update<string[]>(KEYS.categories, [], (cats) => cats.filter((c) => c.toLowerCase() !== name));
    return json({ ok: true });
  });
}
