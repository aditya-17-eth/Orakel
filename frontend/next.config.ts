import type { NextConfig } from "next";
import path from "node:path";

const nextConfig: NextConfig = {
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
