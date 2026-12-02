import { guard } from "@/lib/server/auth";
import { getDB, json } from "@/lib/server/db";
import { loadRecap } from "@/lib/server/queries";

// Everything the page needs on first load, in one round trip.
export async function GET(req: Request) {
  const denied = await guard();
  if (denied) return denied;
  const db = await getDB();
  const want = new URL(req.url).searchParams.get("recap");

  const [todos, cats, settings, recaps] = await db.batch([
    db.prepare("SELECT id, text, category, due, done, created_at FROM todos ORDER BY id DESC"),
    db.prepare("SELECT name FROM categories ORDER BY created_at"),
    db.prepare("SELECT key, value FROM settings"),
    db.prepare("SELECT id, period_start, period_end, source, created_at FROM recaps ORDER BY period_end DESC, id DESC LIMIT 60"),
  ]);

  const list = recaps.results as { id: number }[];
  const recapId = want ? Number(want) : list[0]?.id;
  const recap = recapId ? await loadRecap(db, recapId) : null;

  return json({
    todos: (todos.results as Record<string, unknown>[]).map((t) => ({ ...t, done: !!t.done })),
    categories: (cats.results as { name: string }[]).map((c) => c.name),
    settings: Object.fromEntries((settings.results as { key: string; value: string }[]).map((s) => [s.key, s.value])),
    recaps: list,
    recap,
  });
}
