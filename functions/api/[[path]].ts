// Cloudflare Pages Function: every request to /api/* lands here.
import { handleApi } from "../../server/api";
import type { Env } from "../../server/http";

export const onRequest: PagesFunction<Env, "path"> = (ctx) => {
  const p = ctx.params.path;
  const path = Array.isArray(p) ? p : p ? [p] : [];
  return handleApi(ctx.request, ctx.env, path);
};
