import { defineConfig } from "vitest/config";

// Separate from vite.config.ts: tests run in Node against an in-memory Postgres, not Cloudflare.
export default defineConfig({
  test: {
    include: ["src/**/*.test.ts", "scripts/**/*.test.mts"],
    environment: "node",
    testTimeout: 20_000,
  },
});
