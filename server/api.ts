// All /api/* endpoints. Called from functions/api/[[path]].ts (Cloudflare Pages Functions).
import { BASE_CATEGORIES } from "../src/lib/categories";
import { clearCookie, guard, isAuthed, isConfigured, passwordMatches, passwordProblem, savePassword, sessionCookie } from "./auth";
import { DEFAULT_ICON } from "./icon";
import { bad, json, readJson, type Env } from "./http";
import { ConflictError, KEYS, getJSON, loadRecap, newId, nowIso, putJSON, update, type RecapMeta, type Records, type Todo } from "./store";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^\d{2}:\d{2}$/;
const SETTINGS = new Set(["jam", "siang", "pulang", "qrNo", "qrLabel", "tdLastCat"]);

type Ctx = { req: Request; env: Env; b: R2Bucket; url: URL; id: number };
type Handler = (c: Ctx) => Promise<Response>;

export async function handleApi(req: Request, env: Env, path: string[]): Promise<Response> {
  if (!env.BUCKET) return bad("Binding R2 'BUCKET' belum dipasang di proyek Pages.", 500);
  const url = new URL(req.url);
  const [resource, sub] = path;
  const id = Number(sub);
  const ctx: Ctx = { req, env, b: env.BUCKET, url, id };

  if (resource === "session") return sub === "setup" ? setup(ctx) : session(ctx);
  if (resource === "favicon" && req.method === "GET") return getFavicon(ctx);

  const denied = await guard(req, env);
  if (denied) return denied;

  const route: Record<string, Handler | undefined> = {
    "GET state": state,
    "POST todos": addTodo,
    "DELETE todos": clearDoneTodos,
    "PATCH todos/:id": patchTodo,
    "DELETE todos/:id": deleteTodo,
    "DELETE categories": deleteCategory,
    "PUT settings": putSetting,
    "POST recaps": addRecap,
    "GET recaps/:id": getRecap,
    "DELETE recaps/:id": deleteRecap,
    "PUT overrides": putOverride,
    "GET backup": getBackup,
    "POST backup": restoreBackup,
    "PUT password": changePassword,
    "PUT favicon": putFavicon,
    "DELETE favicon": deleteFavicon,
  };
  const key = `${req.method} ${resource}${sub !== undefined ? "/:id" : ""}`;
  const fn = route[key];
  if (!fn) return bad("Tidak ditemukan.", 404);
  if (sub !== undefined && !Number.isSafeInteger(id)) return bad("ID tidak valid.");
  try {
    return await fn(ctx);
  } catch (e) {
    if (e instanceof ConflictError) return bad(e.message, 409);
    throw e;
  }
}

// ---------- session ----------
async function session({ req, env, url }: Ctx) {
  if (req.method === "GET") {
    return json({ configured: await isConfigured(env), authed: await isAuthed(req, env) });
  }
  if (req.method === "POST") {
    if (!(await isConfigured(env))) return bad("Kata sandi belum dibuat.", 409);
    const b = await readJson<{ password?: string }>(req);
    if (!(await passwordMatches(env, String(b?.password ?? "")))) {
      await new Promise((r) => setTimeout(r, 600)); // slow down guessing
      return bad("Kata sandi salah.", 401);
    }
    return json({ authed: true }, { headers: { "Set-Cookie": await sessionCookie(env, url.protocol === "https:") } });
  }
  if (req.method === "DELETE") return json({ authed: false }, { headers: { "Set-Cookie": clearCookie } });
  return bad("Metode tidak didukung.", 405);
}

// First run only: create the password when none exists yet.
async function setup({ req, env, url }: Ctx) {
  if (req.method !== "POST") return bad("Metode tidak didukung.", 405);
  if (await isConfigured(env)) return bad("Kata sandi sudah dibuat. Silakan masuk.", 409);
  const body = await readJson<{ password?: string }>(req);
  const pw = String(body?.password ?? "");
  const problem = passwordProblem(pw);
  if (problem) return bad(problem);
  await savePassword(env, pw);
  return json({ authed: true }, { headers: { "Set-Cookie": await sessionCookie(env, url.protocol === "https:") } });
}

async function changePassword({ req, env, url }: Ctx) {
  const body = await readJson<{ current?: string; next?: string }>(req);
  if (!(await passwordMatches(env, String(body?.current ?? "")))) {
    await new Promise((r) => setTimeout(r, 600));
    return bad("Kata sandi lama salah.", 403);
  }
  const next = String(body?.next ?? "");
  const problem = passwordProblem(next);
  if (problem) return bad(problem);
  await savePassword(env, next);
  // Old sessions are now invalid everywhere; give this device a fresh one.
  return json({ ok: true }, { headers: { "Set-Cookie": await sessionCookie(env, url.protocol === "https:") } });
}

// ---------- favicon ----------
const ICON_TYPES = new Set(["image/png", "image/svg+xml", "image/x-icon", "image/vnd.microsoft.icon", "image/jpeg", "image/webp"]);
const ICON_HEADERS = {
  "Cache-Control": "no-cache",
  "X-Content-Type-Options": "nosniff",
  // an uploaded SVG must never run scripts when opened directly
  "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'",
};

async function getFavicon({ b, req }: Ctx) {
  const obj = await b.get(KEYS.favicon, { onlyIf: req.headers });
  if (!obj) return new Response(DEFAULT_ICON, { headers: { ...ICON_HEADERS, "Content-Type": "image/svg+xml" } });
  const headers = new Headers(ICON_HEADERS);
  headers.set("Content-Type", obj.httpMetadata?.contentType || "image/png");
  headers.set("ETag", obj.httpEtag);
  if (!("body" in obj)) return new Response(null, { status: 304, headers });
  return new Response(obj.body, { headers });
}

async function putFavicon({ req, b }: Ctx) {
  const type = (req.headers.get("Content-Type") || "").split(";")[0].trim().toLowerCase();
  if (!ICON_TYPES.has(type)) return bad("Format ikon harus PNG, SVG, ICO, JPG atau WebP.");
  const data = await req.arrayBuffer();
  if (!data.byteLength) return bad("File ikon kosong.");
  if (data.byteLength > 256 * 1024) return bad("Ikon maksimal 256 KB.");
  await b.put(KEYS.favicon, data, { httpMetadata: { contentType: type } });
  return json({ ok: true });
}

async function deleteFavicon({ b }: Ctx) {
  await b.delete(KEYS.favicon);
  return json({ ok: true });
}

// ---------- state ----------
async function state({ b, url }: Ctx) {
  const [todos, categories, settings, index] = await Promise.all([
    getJSON<Todo[]>(b, KEYS.todos, []),
    getJSON<string[]>(b, KEYS.categories, []),
    getJSON<Record<string, string>>(b, KEYS.settings, {}),
    getJSON<RecapMeta[]>(b, KEYS.recapIndex, []),
  ]);
  const recaps = [...index].sort((x, y) => y.period_end.localeCompare(x.period_end) || y.id - x.id);
  const want = url.searchParams.get("recap");
  const recapId = want ? Number(want) : recaps[0]?.id;
  const recap = recapId ? await loadRecap(b, recapId) : null;
  return json({ todos, categories, settings, recaps, recap });
}

// ---------- todos ----------
async function addTodo({ req, b }: Ctx) {
  const body = await readJson<{ text?: string; category?: string; due?: string | null }>(req);
  const text = String(body?.text ?? "").trim().slice(0, 500);
  if (!text) return bad("Tugas kosong.");
  let category = String(body?.category ?? "").trim().replace(/\s+/g, " ").slice(0, 40) || "Lainnya";
  category = category.charAt(0).toUpperCase() + category.slice(1);
  const todo: Todo = { id: newId(), text, category, due: body?.due && DATE.test(body.due) ? body.due : null, done: false, created_at: nowIso() };
  await update<Todo[]>(b, KEYS.todos, [], (list) => [todo, ...list]);
  if (!BASE_CATEGORIES.some((c) => c.toLowerCase() === category.toLowerCase()))
    await update<string[]>(b, KEYS.categories, [], (cats) => (cats.some((c) => c.toLowerCase() === category.toLowerCase()) ? cats : [...cats, category]));
  return json(todo);
}

async function clearDoneTodos({ b, url }: Ctx) {
  if (url.searchParams.get("done") !== "1") return bad("Parameter tidak dikenal.");
  let deleted = 0;
  await update<Todo[]>(b, KEYS.todos, [], (list) => {
    const keep = list.filter((t) => !t.done);
    deleted = list.length - keep.length;
    return keep;
  });
  return json({ deleted });
}

async function patchTodo({ req, b, id }: Ctx) {
  const body = await readJson<{ done?: boolean; text?: string; due?: string | null }>(req);
  if (!body) return bad("Data kosong.");
  let found: Todo | null = null;
  await update<Todo[]>(b, KEYS.todos, [], (list) =>
    list.map((t) => {
      if (t.id !== id) return t;
      const n = { ...t };
      if (typeof body.done === "boolean") n.done = body.done;
      if (typeof body.text === "string" && body.text.trim()) n.text = body.text.trim().slice(0, 500);
      if (body.due === null || (typeof body.due === "string" && DATE.test(body.due))) n.due = body.due;
      found = n;
      return n;
    }),
  );
  return found ? json(found) : bad("Tugas tidak ditemukan.", 404);
}

async function deleteTodo({ b, id }: Ctx) {
  await update<Todo[]>(b, KEYS.todos, [], (list) => list.filter((t) => t.id !== id));
  return json({ ok: true });
}

async function deleteCategory({ req, b }: Ctx) {
  const body = await readJson<{ name?: string }>(req);
  const name = String(body?.name ?? "").trim().toLowerCase();
  if (!name) return bad("Nama kategori kosong.");
  await update<string[]>(b, KEYS.categories, [], (cats) => cats.filter((c) => c.toLowerCase() !== name));
  return json({ ok: true });
}

// ---------- settings ----------
async function putSetting({ req, b }: Ctx) {
  const body = await readJson<{ key?: string; value?: string | null }>(req);
  const key = String(body?.key ?? "");
  if (!SETTINGS.has(key)) return bad("Pengaturan tidak dikenal.");
  await update<Record<string, string>>(b, KEYS.settings, {}, (s) => {
    if (body?.value === null || body?.value === "") delete s[key];
    else s[key] = String(body?.value).slice(0, 300);
    return s;
  });
  return json({ ok: true });
}

// ---------- recaps ----------
async function addRecap({ req, b }: Ctx) {
  const body = await readJson<{ source?: string; records?: Records }>(req);
  const records = (body?.records ?? []).filter(
    (r) => Array.isArray(r) && typeof r[0] === "string" && DATE.test(r[1]) && Array.isArray(r[2]) && r[2].every((t) => typeof t === "string" && TIME.test(t)),
  );
  if (!records.length) return bad("Tidak ada data absen.");
  if (records.length > 5000) return bad("File terlalu besar.");
  const dates = records.map((r) => r[1]).sort();
  const meta: RecapMeta = {
    id: newId(),
    period_start: dates[0],
    period_end: dates[dates.length - 1],
    source: String(body?.source ?? "file").slice(0, 200),
    created_at: nowIso(),
  };
  await putJSON(b, KEYS.recap(meta.id), records.map((r) => [r[0].slice(0, 80), r[1], r[2].slice(0, 20)]));
  const replaced: number[] = [];
  await update<RecapMeta[]>(b, KEYS.recapIndex, [], (index) => {
    replaced.length = 0;
    const keep = index.filter((r) => {
      const same = r.period_start === meta.period_start && r.period_end === meta.period_end;
      if (same) replaced.push(r.id);
      return !same;
    });
    return [meta, ...keep];
  });
  if (replaced.length) await b.delete(replaced.map(KEYS.recap));
  return json(await loadRecap(b, meta.id));
}

async function getRecap({ b, id }: Ctx) {
  const recap = await loadRecap(b, id);
  return recap ? json(recap) : bad("Rekap tidak ditemukan.", 404);
}

async function deleteRecap({ b, id }: Ctx) {
  await update<RecapMeta[]>(b, KEYS.recapIndex, [], (index) => index.filter((r) => r.id !== id));
  await b.delete(KEYS.recap(id));
  return json({ ok: true });
}

async function putOverride({ req, b }: Ctx) {
  const body = await readJson<{ person_key?: string; date?: string; value?: number | null }>(req);
  const person = String(body?.person_key ?? "").slice(0, 80);
  const date = String(body?.date ?? "");
  if (!person || !DATE.test(date)) return bad("Data tidak valid.");
  const clear = body?.value === null || body?.value === undefined;
  if (!clear && ![0, 0.5, 1].includes(Number(body?.value))) return bad("Nilai harus 1, 0.5 atau 0.");
  await update<Record<string, number>>(b, KEYS.overrides, {}, (ov) => {
    const k = `${person}|${date}`;
    if (clear) delete ov[k];
    else ov[k] = Number(body?.value);
    return ov;
  });
  return json({ ok: true });
}

// ---------- backup ----------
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

async function getBackup({ b }: Ctx) {
  const [todos, categories, settings, overrides, index] = await Promise.all([
    getJSON<Todo[]>(b, KEYS.todos, []),
    getJSON<string[]>(b, KEYS.categories, []),
    getJSON<Record<string, string>>(b, KEYS.settings, {}),
    getJSON<Record<string, number>>(b, KEYS.overrides, {}),
    getJSON<RecapMeta[]>(b, KEYS.recapIndex, []),
  ]);
  const recaps = await Promise.all(index.map(async (m) => ({ ...m, records: await getJSON<Records>(b, KEYS.recap(m.id), []) })));
  const out: Backup = { app: "work-assistant", v: 3, created: new Date().toISOString(), data: { todos, categories, settings, overrides, recaps } };
  return json(out);
}

async function restoreBackup({ req, b }: Ctx) {
  const body = await readJson<Partial<Backup>>(req);
  const d = body?.data;
  if (body?.app !== "work-assistant" || !d) return bad("Bukan file backup Work Assistant.");
  const arr = <T,>(v: unknown) => (Array.isArray(v) ? (v as T[]) : []);
  const obj = <T,>(v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? (v as T) : ({} as T));
  const todos = arr<Todo>(d.todos).filter((t) => t && typeof t.text === "string" && Number.isSafeInteger(t.id));
  const recaps = arr<RecapMeta & { records: Records }>(d.recaps).filter((r) => r && Number.isSafeInteger(r.id) && Array.isArray(r.records));
  const old = await getJSON<RecapMeta[]>(b, KEYS.recapIndex, []);
  await Promise.all([
    putJSON(b, KEYS.todos, todos),
    putJSON(b, KEYS.categories, arr<string>(d.categories).filter((c) => typeof c === "string")),
    putJSON(b, KEYS.settings, obj<Record<string, string>>(d.settings)),
    putJSON(b, KEYS.overrides, obj<Record<string, number>>(d.overrides)),
    ...recaps.map((r) => putJSON(b, KEYS.recap(r.id), r.records)),
  ]);
  await putJSON(
    b,
    KEYS.recapIndex,
    recaps.map((r) => ({ id: r.id, period_start: r.period_start, period_end: r.period_end, source: r.source, created_at: r.created_at })),
  );
  const stale = old.map((m) => m.id).filter((id) => !recaps.some((r) => r.id === id));
  if (stale.length) await b.delete(stale.map(KEYS.recap));
  return json({ restored: todos.length + recaps.length });
}
