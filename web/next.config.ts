import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The app is client-driven (installable, works on weak venue signal); data
  // comes from Route Handlers that run as the signed-in user.
  serverExternalPackages: ["@electric-sql/pglite", "postgres"],
  poweredByHeader: false,
  experimental: {
    // Screens already opened stay ready for 5 minutes, so moving back and
    // forth between tabs never waits for the server (the data itself refreshes
    // in the background from the app's own cache).
    staleTimes: { dynamic: 300, static: 600 },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
        ],
      },
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }, { key: "Service-Worker-Allowed", value: "/" }] },
    ];
  },
};

export default nextConfig;
