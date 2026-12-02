import { guard } from "@/lib/server/auth";
import { bad, json, readJson } from "@/lib/server/db";
import { KEYS, bucket, getJSON, putJSON, type RecapMeta, type Records, type Todo } from "@/lib/server/store";

type Backup = {
  app: "work-assistant";
  v: 3;
  created: string;
  data: {
    todos: Todo[];
    categories: string[];
    settings: Record<string, string>;
    overrides: Record<string, number>;
    recaps: (RecapMeta & { records: Records })[];
  };
};

export async function GET() {
  const denied = await guard();
  if (denied) return denied;
  const [todos, categories, settings, overrides, index] = await Promise.all([
    getJSON<Todo[]>(KEYS.todos, []),
    getJSON<string[]>(KEYS.categories, []),
    getJSON<Record<string, string>>(KEYS.settings, {}),
    getJSON<Record<string, number>>(KEYS.overrides, {}),
    getJSON<RecapMeta[]>(KEYS.recapIndex, []),
  ]);
  const recaps = await Promise.all(index.map(async (m) => ({ ...m, records: await getJSON<Records>(KEYS.recap(m.id), []) })));
  const out: Backup = { app: "work-assistant", v: 3, created: new Date().toISOString(), data: { todos, categories, settings, overrides, recaps } };
  return json(out);
}

// Replace everything with the content of a backup file.
export async function POST(req: Request) {
  const denied = await guard();
  if (denied) return denied;
  const b = await readJson<Partial<Backup>>(req);
  const d = b?.data;
  if (b?.app !== "work-assistant" || !d) return bad("Bukan file backup Work Assistant.");
  const arr = <T,>(v: unknown) => (Array.isArray(v) ? (v as T[]) : []);
  const obj = <T,>(v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? (v as T) : ({} as T));

  const todos = arr<Todo>(d.todos).filter((t) => t && typeof t.text === "string" && Number.isSafeInteger(t.id));
  const recaps = arr<RecapMeta & { records: Records }>(d.recaps).filter((r) => r && Number.isSafeInteger(r.id) && Array.isArray(r.records));

  const b2 = await bucket();
  const old = await getJSON<RecapMeta[]>(KEYS.recapIndex, []);
  await Promise.all([
    putJSON(KEYS.todos, todos),
    putJSON(KEYS.categories, arr<string>(d.categories).filter((c) => typeof c === "string")),
    putJSON(KEYS.settings, obj<Record<string, string>>(d.settings)),
    putJSON(KEYS.overrides, obj<Record<string, number>>(d.overrides)),
    ...recaps.map((r) => putJSON(KEYS.recap(r.id), r.records)),
  ]);
  await putJSON(
    KEYS.recapIndex,
    recaps.map((r) => ({ id: r.id, period_start: r.period_start, period_end: r.period_end, source: r.source, created_at: r.created_at })),
  );
  const stale = old.map((m) => m.id).filter((id) => !recaps.some((r) => r.id === id));
  if (stale.length) await b2.delete(stale.map(KEYS.recap));
  return json({ restored: todos.length + recaps.length });
}
