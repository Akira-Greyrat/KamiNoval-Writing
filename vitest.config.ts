import path from "node:path";

import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@kaminoval/export": path.resolve(__dirname, "packages/export/src/index.ts"),
      "@kaminoval/storage": path.resolve(__dirname, "packages/storage/src/index.ts"),
    },
  },
  test: {
    include: [
      "packages/**/test/**/*.test.ts",
      "packages/**/src/**/*.test.ts",
      "apps/**/lib/**/*.test.ts",
    ],
    exclude: [
      "**/node_modules/**",
      "**/.next/**",
      "**/src-tauri/binaries/**",
      "**/.tmp/**",
    ],
    environment: "node",
  },
});
