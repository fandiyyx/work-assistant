// JSON storage on Cloudflare R2.
//
// Layout in the bucket:
//   data/todos.json        Todo[]
//   data/categories.json   string[]            (custom task categories)
//   data/settings.json     Record<string,string>
//   data/overrides.json    Record<"personKey|YYYY-MM-DD", number>
//   recaps/index.json      RecapMeta[]         (newest first)
//   recaps/<id>.json       [name, date, times][]
//
// Every read-modify-write goes through `update`, which only writes when the object's
// ETag is unchanged since it was read and retries otherwise, so two devices saving
// at the same moment do not overwrite each other's changes.
import { getEnv } from "./db";

export type Todo = { id: number; text: string; category: string; due: string | null; done: boolean; created_at: string };
export type RecapMeta = { id: number; period_start: string; period_end: string; source: string; created_at: string };
export type Records = [string, string, string[]][];

export const KEYS = {
  todos: "data/todos.json",
  categories: "data/categories.json",
  settings: "data/settings.json",
  overrides: "data/overrides.json",
  recapIndex: "recaps/index.json",
  recap: (id: number) => `recaps/${id}.json`,
};

export async function bucket(): Promise<R2Bucket> {
  return (await getEnv()).BUCKET;
}

export async function getJSON<T>(key: string, fallback: T): Promise<T> {
  const obj = await (await bucket()).get(key);
  if (!obj) return fallback;
  try {
    return (await obj.json()) as T;
  } catch {
    return fallback;
  }
}

export async function putJSON(key: string, value: unknown) {
  await (await bucket()).put(key, JSON.stringify(value), { httpMetadata: { contentType: "application/json" } });
}

export class ConflictError extends Error {}

/** Read a JSON object, change it with `fn`, and write it back only if nobody changed it in between. */
export async function update<T>(key: string, fallback: T, fn: (current: T) => T): Promise<T> {
  const b = await bucket();
  for (let attempt = 0; attempt < 6; attempt++) {
    const obj = await b.get(key);
    let current = fallback;
    if (obj) {
      try {
        current = (await obj.json()) as T;
      } catch {}
    }
    const value = fn(structuredClone(current));
    const opts: R2PutOptions = { httpMetadata: { contentType: "application/json" } };
    if (obj) opts.onlyIf = { etagMatches: obj.etag };
    if (await b.put(key, JSON.stringify(value), opts)) return value;
    await new Promise((r) => setTimeout(r, 40 * (attempt + 1) + Math.random() * 60));
  }
  throw new ConflictError("Data sedang diubah dari perangkat lain. Coba lagi.");
}

export function newId() {
  return Date.now() * 1000 + Math.floor(Math.random() * 1000);
}

export const nowIso = () => new Date().toISOString().replace("T", " ").slice(0, 19);

/** Turns storage conflicts into a 409 response instead of a crash. */
export async function safely(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof ConflictError) return Response.json({ error: e.message }, { status: 409 });
    throw e;
  }
}

export async function loadRecap(id: number) {
  const index = await getJSON<RecapMeta[]>(KEYS.recapIndex, []);
  const meta = index.find((r) => r.id === id);
  if (!meta) return null;
  const [records, allOv] = await Promise.all([
    getJSON<Records>(KEYS.recap(id), []),
    getJSON<Record<string, number>>(KEYS.overrides, {}),
  ]);
  const overrides: Record<string, number> = {};
  for (const [k, v] of Object.entries(allOv)) {
    const date = k.slice(k.lastIndexOf("|") + 1);
    if (date >= meta.period_start && date <= meta.period_end) overrides[k] = v;
  }
  return { ...meta, records, overrides };
}
