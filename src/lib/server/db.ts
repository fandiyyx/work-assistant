import { getCloudflareContext } from "@opennextjs/cloudflare";

export type Env = {
  DB: D1Database;
  APP_PASSWORD?: string;
};

export async function getEnv(): Promise<Env> {
  const { env } = await getCloudflareContext({ async: true });
  return env as unknown as Env;
}

export async function getDB(): Promise<D1Database> {
  return (await getEnv()).DB;
}

export function json(data: unknown, init?: ResponseInit) {
  return Response.json(data, {
    ...init,
    headers: { "Cache-Control": "no-store", ...(init?.headers || {}) },
  });
}

export function bad(message: string, status = 400) {
  return json({ error: message }, { status });
}

export async function readJson<T>(req: Request): Promise<T | null> {
  try {
    return (await req.json()) as T;
  } catch {
    return null;
  }
}
