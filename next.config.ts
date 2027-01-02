import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // A pasted list of up to 5,000 leads travels inside the form post, which is larger than the 1 MB default.
  experimental: { serverActions: { bodySizeLimit: "8mb" } },
  // Common ways people type the blog address. Redirects run before the sign-in check, so these never hit the login page.
  async redirects() {
    return [
      { source: "/blogs", destination: "/blog", permanent: true },
      { source: "/blogs/:slug*", destination: "/blog/:slug*", permanent: true },
      { source: "/guides", destination: "/blog", permanent: true },
      { source: "/articles", destination: "/blog", permanent: true },
    ];
  },
  // Browser safety headers on every response. Microphone stays allowed for our own pages (browser test calls and the website voice demo).
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "microphone=(self), camera=(), geolocation=(), payment=()" },
        ],
      },
    ];
  },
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
