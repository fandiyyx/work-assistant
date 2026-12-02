import { guard } from "@/lib/server/auth";
import { json } from "@/lib/server/db";
import { KEYS, getJSON, loadRecap, type RecapMeta, type Todo } from "@/lib/server/store";

// Everything the page needs on first load, in one round trip.
export async function GET(req: Request) {
  const denied = await guard();
  if (denied) return denied;
  const want = new URL(req.url).searchParams.get("recap");

  const [todos, categories, settings, index] = await Promise.all([
    getJSON<Todo[]>(KEYS.todos, []),
    getJSON<string[]>(KEYS.categories, []),
    getJSON<Record<string, string>>(KEYS.settings, {}),
    getJSON<RecapMeta[]>(KEYS.recapIndex, []),
  ]);
  const recaps = [...index].sort((a, b) => b.period_end.localeCompare(a.period_end) || b.id - a.id);
  const recapId = want ? Number(want) : recaps[0]?.id;
  const recap = recapId ? await loadRecap(recapId) : null;

  return json({ todos, categories, settings, recaps, recap });
}
