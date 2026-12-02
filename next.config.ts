import type { NextConfig } from "next";

// Static export: `next build` writes the site to out/, served by Cloudflare Pages.
// The API lives in functions/ (Pages Functions), not in Next.js.
const nextConfig: NextConfig = {
  output: "export",
  images: { unoptimized: true },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
