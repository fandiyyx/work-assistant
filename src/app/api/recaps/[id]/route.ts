import { guard } from "@/lib/server/auth";
import { bad, json } from "@/lib/server/db";
import { KEYS, bucket, loadRecap, safely, update, type RecapMeta } from "@/lib/server/store";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await guard();
  if (denied) return denied;
  const id = Number((await params).id);
  const recap = Number.isSafeInteger(id) ? await loadRecap(id) : null;
  return recap ? json(recap) : bad("Rekap tidak ditemukan.", 404);
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await guard();
  if (denied) return denied;
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id)) return bad("ID tidak valid.");
  return safely(async () => {
    await update<RecapMeta[]>(KEYS.recapIndex, [], (index) => index.filter((r) => r.id !== id));
    await (await bucket()).delete(KEYS.recap(id));
    return json({ ok: true });
  });
}
