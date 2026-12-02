import { guard } from "@/lib/server/auth";
import { bad, getDB, json } from "@/lib/server/db";
import { loadRecap } from "@/lib/server/queries";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await guard();
  if (denied) return denied;
  const id = Number((await params).id);
  const recap = Number.isInteger(id) ? await loadRecap(await getDB(), id) : null;
  return recap ? json(recap) : bad("Rekap tidak ditemukan.", 404);
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await guard();
  if (denied) return denied;
  const id = Number((await params).id);
  if (!Number.isInteger(id)) return bad("ID tidak valid.");
  await (await getDB()).prepare("DELETE FROM recaps WHERE id = ?").bind(id).run();
  return json({ ok: true });
}
