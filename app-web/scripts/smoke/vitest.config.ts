import path from "node:path";
import { defineConfig } from "vitest/config";

/** Only for `npm run db:smoke` (scripts/db-smoke.ts), which decides the database first. Not part of `npm run test`. */
export default defineConfig({
  test: {
    root: path.resolve(__dirname, "../.."),
    environment: "node",
    include: ["scripts/smoke/*.smoke.ts"],
    globalSetup: ["./tests/global-setup.ts"],
    // Every step talks to the database, and sign-up and sign-in hash with scrypt at the production cost.
    testTimeout: 60_000,
    hookTimeout: 120_000,
    fileParallelism: false,
  },
  resolve: {
    alias: { "@": path.resolve(__dirname, "../..") },
  },
});
