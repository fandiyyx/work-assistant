import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// No incremental cache needed: every page and API route here is dynamic.
export default defineCloudflareConfig({});
