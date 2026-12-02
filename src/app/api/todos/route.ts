import { guard } from "@/lib/server/auth";
import { bad, json, readJson } from "@/lib/server/db";
import { BASE_CATEGORIES } from "@/lib/categories";
import { KEYS, newId, nowIso, safely, update, type Todo } from "@/lib/server/store";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export async function POST(req: Request) {
  const denied = await guard();
  if (denied) return denied;
  const b = await readJson<{ text?: string; category?: string; due?: string | null }>(req);
  const text = String(b?.text ?? "").trim().slice(0, 500);
  if (!text) return bad("Tugas kosong.");
  let category = String(b?.category ?? "").trim().replace(/\s+/g, " ").slice(0, 40) || "Lainnya";
  category = category.charAt(0).toUpperCase() + category.slice(1);
  const todo: Todo = { id: newId(), text, category, due: b?.due && DATE.test(b.due) ? b.due : null, done: false, created_at: nowIso() };

  return safely(async () => {
    await update<Todo[]>(KEYS.todos, [], (list) => [todo, ...list]);
    const isBase = BASE_CATEGORIES.some((c) => c.toLowerCase() === category.toLowerCase());
    if (!isBase)
      await update<string[]>(KEYS.categories, [], (cats) =>
        cats.some((c) => c.toLowerCase() === category.toLowerCase()) ? cats : [...cats, category],
      );
    return json(todo);
  });
}

// DELETE /api/todos?done=1 removes all finished tasks
export async function DELETE(req: Request) {
  const denied = await guard();
  if (denied) return denied;
  if (new URL(req.url).searchParams.get("done") !== "1") return bad("Parameter tidak dikenal.");
  return safely(async () => {
    let deleted = 0;
    await update<Todo[]>(KEYS.todos, [], (list) => {
      const keep = list.filter((t) => !t.done);
      deleted = list.length - keep.length;
      return keep;
    });
    return json({ deleted });
  });
}
