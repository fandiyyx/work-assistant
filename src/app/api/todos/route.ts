import { guard } from "@/lib/server/auth";
import { bad, getDB, json, readJson } from "@/lib/server/db";
import { BASE_CATEGORIES } from "@/lib/categories";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export async function POST(req: Request) {
  const denied = await guard();
  if (denied) return denied;
  const b = await readJson<{ text?: string; category?: string; due?: string | null }>(req);
  const text = String(b?.text ?? "").trim().slice(0, 500);
  if (!text) return bad("Tugas kosong.");
  let category = String(b?.category ?? "").trim().replace(/\s+/g, " ").slice(0, 40) || "Lainnya";
  category = category.charAt(0).toUpperCase() + category.slice(1);
  const due = b?.due && DATE.test(b.due) ? b.due : null;

  const db = await getDB();
  const isBase = BASE_CATEGORIES.some((c) => c.toLowerCase() === category.toLowerCase());
  const stmts = [
    db.prepare("INSERT INTO todos (text, category, due) VALUES (?, ?, ?) RETURNING id, text, category, due, done, created_at").bind(text, category, due),
  ];
  if (!isBase) stmts.push(db.prepare("INSERT OR IGNORE INTO categories (name) VALUES (?)").bind(category));
  const [ins] = await db.batch(stmts);
  const row = ins.results[0] as Record<string, unknown>;
  return json({ ...row, done: !!row.done });
}

// DELETE /api/todos?done=1 removes all finished tasks
export async function DELETE(req: Request) {
  const denied = await guard();
  if (denied) return denied;
  if (new URL(req.url).searchParams.get("done") !== "1") return bad("Parameter tidak dikenal.");
  const r = await (await getDB()).prepare("DELETE FROM todos WHERE done = 1").run();
  return json({ deleted: r.meta.changes });
}
