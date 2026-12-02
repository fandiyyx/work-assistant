import { guard } from "@/lib/server/auth";
import { bad, getDB, json, readJson } from "@/lib/server/db";

const TABLES = {
  todos: ["id", "text", "category", "due", "done", "created_at"],
  categories: ["name", "created_at"],
  settings: ["key", "value"],
  recaps: ["id", "period_start", "period_end", "source", "records", "created_at"],
  overrides: ["person_key", "date", "value"],
} as const;
type Table = keyof typeof TABLES;

export async function GET() {
  const denied = await guard();
  if (denied) return denied;
  const db = await getDB();
  const names = Object.keys(TABLES) as Table[];
  const res = await db.batch(names.map((t) => db.prepare(`SELECT ${TABLES[t].join(", ")} FROM ${t}`)));
  const data: Record<string, unknown[]> = {};
  names.forEach((t, i) => (data[t] = res[i].results));
  return json({ app: "work-assistant", v: 2, created: new Date().toISOString(), data });
}

// Replace everything with the content of a backup file.
export async function POST(req: Request) {
  const denied = await guard();
  if (denied) return denied;
  const b = await readJson<{ app?: string; data?: Record<string, Record<string, unknown>[]> }>(req);
  if (b?.app !== "work-assistant" || !b.data) return bad("Bukan file backup Work Assistant.");
  const db = await getDB();
  const stmts: D1PreparedStatement[] = [];
  let count = 0;
  for (const t of Object.keys(TABLES) as Table[]) {
    stmts.push(db.prepare(`DELETE FROM ${t}`));
    const cols = TABLES[t];
    for (const row of b.data[t] ?? []) {
      if (!row || typeof row !== "object") continue;
      const vals = cols.map((c) => {
        const v = row[c];
        return v === undefined ? null : typeof v === "object" && v !== null ? JSON.stringify(v) : (v as string | number | null);
      });
      if (t === "todos" && !vals[1]) continue;
      stmts.push(db.prepare(`INSERT OR REPLACE INTO ${t} (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`).bind(...vals));
      count++;
    }
  }
  await db.batch(stmts);
  return json({ restored: count });
}
