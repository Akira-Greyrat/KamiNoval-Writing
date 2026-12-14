import type { NextConfig } from "next";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const currentDir = dirname(fileURLToPath(import.meta.url));
const configuredBuildCpus = Number.parseInt(
  process.env.KAMINOVAL_NEXT_BUILD_CPUS ?? "4",
  10,
);
const buildCpus = Number.isFinite(configuredBuildCpus)
  ? Math.min(4, Math.max(1, configuredBuildCpus))
  : 4;

const securityHeaders = [
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  {
    key: "Permissions-Policy",
    value: "camera=(), geolocation=(), microphone=(), payment=(), usb=()",
  },
];

const nextConfig: NextConfig = {
  output: "standalone",
  outputFileTracingRoot: join(currentDir, "../.."),
  // Native bindings must remain external to webpack and be copied into the
  // desktop sidecar's standalone runtime, including their platform prebuild.
  serverExternalPackages: ["better-sqlite3"],
  outputFileTracingIncludes: {
    "/*": [
      "../../packages/storage/node_modules/better-sqlite3/**/*",
      "../../packages/skills/definitions/**/*.md",
    ],
  },
  outputFileTracingExcludes: {
    "/*": [
      "../../data/**/*",
      "../../.tmp/**/*",
      "../../.git/**/*",
      "../../.local-private/**/*",
      "../../deploy/**/*",
      "./.env*",
      "../../.env*",
    ],
  },
  transpilePackages: [
    "@kaminoval/domain",
    "@kaminoval/export",
    "@kaminoval/ui",
  ],
  experimental: {
    // Some Windows hosts report a very high logical-core count. Keep Next's
    // static-generation worker pool bounded so a desktop release build stays
    // usable instead of spawning one worker per reported core.
    cpus: buildCpus,
    // Image controls advertise and validate a 5 MB limit. Match the Server
    // Action transport limit, with room for multipart fields, so browser
    // uploads do not fail before project asset validation runs.
    serverActions: {
      bodySizeLimit: "6mb",
    },
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
