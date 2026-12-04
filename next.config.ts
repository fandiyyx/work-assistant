import type { NextConfig } from "next";

// Static export: `next build` writes the site to out/, served by Cloudflare Pages.
// The API lives in functions/ (Pages Functions), not in Next.js.
// Note: Turbopack is not supported on Windows (win32/x64), so Webpack is used
// via `next dev --webpack` / `next build --webpack` in package.json scripts.
const nextConfig: NextConfig = {
  output: "export",
  images: { unoptimized: true },
};

export default nextConfig;
