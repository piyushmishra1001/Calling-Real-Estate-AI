import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // A pasted list of up to 5,000 leads travels inside the form post, which is larger than the 1 MB default.
  experimental: { serverActions: { bodySizeLimit: "8mb" } },
  // Every page here is per-user, authenticated data, so nothing is prerendered or cached across users.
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
