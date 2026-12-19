import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    hookTimeout: 60_000,
    testTimeout: 60_000,
    pool: "forks",
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
      // The published package throws on import outside a React Server Component.
      // Server modules are exercised directly under Node, so the marker is stubbed.
      "server-only": path.resolve(__dirname, "tests/stubs/server-only.ts"),
    },
  },
});
