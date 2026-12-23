import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Runs against the built app and the local database. See docs/testing-strategy.md.
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    include: ["tests/api/**/*.test.ts"],
    globalSetup: "./tests/api/server.ts",
    testTimeout: 20_000,
    maxConcurrency: 8,
  },
});
