import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Keep each activated pilot on its own image. Earlier setup hops stay unchanged.
  async rewrites() {
    return {
      beforeFiles: [
        { source: "/", destination: "/welcome.html" },
        ...[53, 54, 55].map(build => ({
          source: "/firmware/trailhead/test.json",
          has: [{ type: "header" as const, key: "user-agent", value: "Trailhead/0[.]1[.]" + build }],
          destination: "/firmware/trailhead/pilot" + (build + 3) + ".json",
        })),
        {
        source: "/firmware/trailhead/test.json",
        has: [{ type: "header" as const, key: "user-agent", value: "Trailhead/0[.]1[.]50" }],
        destination: "/firmware/trailhead/pilot55.json",
      }, {
        source: "/firmware/trailhead/test.json",
        has: [{ type: "header" as const, key: "user-agent", value: "Trailhead/0[.]1[.]52" }],
        destination: "/firmware/trailhead/pilot53.json",
      }],
      afterFiles: [],
      fallback: [],
    };
  },
  async headers() {
    return [
      {
        source: "/firmware/trailhead/:channel.json",
        headers: [
          { key: "Vary", value: "User-Agent" },
          { key: "Cache-Control", value: "no-store, max-age=0" },
          { key: "X-Content-Type-Options", value: "nosniff" },
        ],
      },
      {
        source: "/firmware/trailhead/releases/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
          { key: "Content-Type", value: "application/octet-stream" },
          { key: "X-Content-Type-Options", value: "nosniff" },
        ],
      },
    ];
  },
};

export default nextConfig;
