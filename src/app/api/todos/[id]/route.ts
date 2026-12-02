import { guard } from "@/lib/server/auth";
import { bad, getDB, json, readJson } from "@/lib/server/db";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await guard();
  if (denied) return denied;
  const id = Number((await params).id);
  if (!Number.isInteger(id)) return bad("ID tidak valid.");
  const b = await readJson<{ done?: boolean; text?: string; due?: string | null }>(req);
  if (!b) return bad("Data kosong.");

  const sets: string[] = [];
  const vals: (string | number | null)[] = [];
  if (typeof b.done === "boolean") { sets.push("done = ?"); vals.push(b.done ? 1 : 0); }
  if (typeof b.text === "string" && b.text.trim()) { sets.push("text = ?"); vals.push(b.text.trim().slice(0, 500)); }
  if (b.due === null || (typeof b.due === "string" && DATE.test(b.due))) { sets.push("due = ?"); vals.push(b.due); }
  if (!sets.length) return bad("Tidak ada yang diubah.");

  const row = await (await getDB())
    .prepare(`UPDATE todos SET ${sets.join(", ")} WHERE id = ? RETURNING id, text, category, due, done, created_at`)
    .bind(...vals, id)
    .first<Record<string, unknown>>();
  if (!row) return bad("Tugas tidak ditemukan.", 404);
  return json({ ...row, done: !!row.done });
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await guard();
  if (denied) return denied;
  const id = Number((await params).id);
  if (!Number.isInteger(id)) return bad("ID tidak valid.");
  await (await getDB()).prepare("DELETE FROM todos WHERE id = ?").bind(id).run();
  return json({ ok: true });
}
