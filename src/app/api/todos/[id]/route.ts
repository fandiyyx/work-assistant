import { guard } from "@/lib/server/auth";
import { bad, json, readJson } from "@/lib/server/db";
import { KEYS, safely, update, type Todo } from "@/lib/server/store";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await guard();
  if (denied) return denied;
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id)) return bad("ID tidak valid.");
  const b = await readJson<{ done?: boolean; text?: string; due?: string | null }>(req);
  if (!b) return bad("Data kosong.");

  return safely(async () => {
    let found: Todo | null = null;
    await update<Todo[]>(KEYS.todos, [], (list) =>
      list.map((t) => {
        if (t.id !== id) return t;
        const n = { ...t };
        if (typeof b.done === "boolean") n.done = b.done;
        if (typeof b.text === "string" && b.text.trim()) n.text = b.text.trim().slice(0, 500);
        if (b.due === null || (typeof b.due === "string" && DATE.test(b.due))) n.due = b.due;
        found = n;
        return n;
      }),
    );
    return found ? json(found) : bad("Tugas tidak ditemukan.", 404);
  });
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await guard();
  if (denied) return denied;
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id)) return bad("ID tidak valid.");
  return safely(async () => {
    await update<Todo[]>(KEYS.todos, [], (list) => list.filter((t) => t.id !== id));
    return json({ ok: true });
  });
}
