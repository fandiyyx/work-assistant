import { guard } from "@/lib/server/auth";
import { bad, json, readJson } from "@/lib/server/db";
import { KEYS, bucket, loadRecap, newId, nowIso, putJSON, safely, update, type RecapMeta, type Records } from "@/lib/server/store";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^\d{2}:\d{2}$/;

// Save a newly loaded attendance file. The same period loaded again replaces the old copy.
export async function POST(req: Request) {
  const denied = await guard();
  if (denied) return denied;
  const b = await readJson<{ source?: string; records?: Records }>(req);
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
  const meta: RecapMeta = {
    id: newId(),
    period_start: dates[0],
    period_end: dates[dates.length - 1],
    source: String(b?.source ?? "file").slice(0, 200),
    created_at: nowIso(),
  };

  return safely(async () => {
    await putJSON(KEYS.recap(meta.id), records.map((r) => [r[0].slice(0, 80), r[1], r[2].slice(0, 20)]));
    const replaced: number[] = [];
    await update<RecapMeta[]>(KEYS.recapIndex, [], (index) => {
      replaced.length = 0;
      const keep = index.filter((r) => {
        const same = r.period_start === meta.period_start && r.period_end === meta.period_end;
        if (same) replaced.push(r.id);
        return !same;
      });
      return [meta, ...keep];
    });
    if (replaced.length) await (await bucket()).delete(replaced.map(KEYS.recap));
    return json(await loadRecap(meta.id));
  });
}
