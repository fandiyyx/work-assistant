import { guard } from "@/lib/server/auth";
import { bad, getDB, json, readJson } from "@/lib/server/db";
import { loadRecap } from "@/lib/server/queries";

type Rec = [string, string, string[]];
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^\d{2}:\d{2}$/;

// Save a newly loaded attendance file. The same period loaded again replaces the old copy.
export async function POST(req: Request) {
  const denied = await guard();
  if (denied) return denied;
  const b = await readJson<{ source?: string; records?: Rec[] }>(req);
  const records = (b?.records ?? []).filter(
    (r) =>
      Array.isArray(r) &&
      typeof r[0] === "string" &&
      DATE.test(r[1]) &&
      Array.isArray(r[2]) &&
      r[2].every((t) => typeof t === "string" && TIME.test(t)),
  );
  if (!records.length) return bad("Tidak ada data absen.");
  if (records.length > 5000) return bad("File terlalu besar.");
  const dates = records.map((r) => r[1]).sort();
  const start = dates[0];
  const end = dates[dates.length - 1];
  const source = String(b?.source ?? "file").slice(0, 200);

  const db = await getDB();
  const [, ins] = await db.batch([
    db.prepare("DELETE FROM recaps WHERE period_start = ? AND period_end = ?").bind(start, end),
    db
      .prepare("INSERT INTO recaps (period_start, period_end, source, records) VALUES (?, ?, ?, ?) RETURNING id")
      .bind(start, end, source, JSON.stringify(records.map((r) => [r[0].slice(0, 80), r[1], r[2].slice(0, 20)]))),
  ]);
  const id = (ins.results[0] as { id: number }).id;
  return json(await loadRecap(db, id));
}
