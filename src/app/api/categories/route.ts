import { guard } from "@/lib/server/auth";
import { bad, getDB, json, readJson } from "@/lib/server/db";

export async function DELETE(req: Request) {
  const denied = await guard();
  if (denied) return denied;
  const b = await readJson<{ name?: string }>(req);
  const name = String(b?.name ?? "").trim();
  if (!name) return bad("Nama kategori kosong.");
  await (await getDB()).prepare("DELETE FROM categories WHERE name = ?").bind(name).run();
  return json({ ok: true });
}
