export type RecapRow = {
  id: number;
  period_start: string;
  period_end: string;
  source: string;
  created_at: string;
  records: [string, string, string[]][];
  overrides: Record<string, number>; // "personKey|YYYY-MM-DD" -> value
};

export async function loadRecap(db: D1Database, id: number): Promise<RecapRow | null> {
  const row = await db
    .prepare("SELECT id, period_start, period_end, source, created_at, records FROM recaps WHERE id = ?")
    .bind(id)
    .first<Omit<RecapRow, "records" | "overrides"> & { records: string }>();
  if (!row) return null;
  const ov = await db
    .prepare("SELECT person_key, date, value FROM overrides WHERE date BETWEEN ? AND ?")
    .bind(row.period_start, row.period_end)
    .all<{ person_key: string; date: string; value: number }>();
  const overrides: Record<string, number> = {};
  for (const o of ov.results) overrides[`${o.person_key}|${o.date}`] = o.value;
  let records: RecapRow["records"] = [];
  try {
    records = JSON.parse(row.records);
  } catch {}
  return { ...row, records, overrides };
}
