import type { NextConfig } from "next";
import path from "node:path";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), payment=()",
          },
          {
            key: "Cross-Origin-Opener-Policy",
            value: "same-origin-allow-popups",
          },
        ],
      },
    ];
  },
  outputFileTracingRoot: path.join(process.cwd(), ".."),
  outputFileTracingIncludes: {
    "/market/*": [
      "../docs/valantyr/12-validation/runs/p1*.json",
      "../docs/valantyr/12-validation/runs/full-orbit*.json",
      "../docs/valantyr/12-validation/evidence/*.json",
    ],
    "/api/criteria/*": ["../docs/valantyr/12-validation/criteria/*.json"],
    "/api/evidence/*": ["../docs/valantyr/12-validation/evidence/*.json"],
  },
};

export default nextConfig;
